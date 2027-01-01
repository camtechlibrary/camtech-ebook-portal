// api/portal.mjs  -- Vercel serverless function (project ROOT, next to package.json)
// Storage: Upstash Redis (Vercel -> Storage -> Upstash for Redis)
// Env vars: AUTH_SECRET, optional BOOKCLUB_URL + BOOKCLUB_KEY (Book Club import) and CRON_SECRET (daily import) (+ Redis vars added automatically by Vercel)
import crypto from 'node:crypto';
import { siteOnly, FILE_DAYS } from '../src/fileRules.js';
import { EARLY, EBOOK, KINDS, LIB, kindOf, libPoints, matcher, notPerson } from '../src/libraryRules.js';

// ---------- Rules (change here) ----------
const DOMAIN = 'camtech.edu.kh';
// Admin emails. Set ADMIN_EMAILS in Vercel (comma-separated) to change them without editing code.
const ADMINS = (process.env.ADMIN_EMAILS || 'camtech.library@camtech.edu.kh,sp6026010074@camtech.edu.kh,sopheaneary.neuy@camtech.edu.kh')
  .split(',').map((e) => e.trim().toLowerCase()).filter(Boolean);
const MIN_READ_SECONDS = 30 * 60;    // minimum active reading time before "Finish" unlocks
const DAY_CAP_SECONDS = 3 * 3600;    // max countable time per book per day
const MIN_ANSWER_CHARS = 80;         // per answer (works for Khmer too: no word-splitting)
const QUESTION_COUNT = 10;

// ---------- Reading Challenge: two tracks (Reader / Researcher) ----------
const CH = {
  READER_TARGET_SEC: 15 * 60,        // Reader: 15 active minutes on ONE book
  RESEARCH_MIN_BOOK_SEC: 2 * 60,     // Researcher: a book counts only after 2 active minutes (tab-hopping = 0)
  RESEARCH_BOOKS: 3,                 // Researcher: 3 or more different books...
  RESEARCH_TARGET_SEC: 12 * 60,      // ...totalling 12 active minutes (counting only qualifying books)
  READ_PTS: 100,                     // earned by itself when the daily target is reached
  BASE_PTS: 100,                     // more, for the quick Q&A check after it
  STREAK_EVERY: 3, STREAK_BONUS: 50, // +50 for every 3 valid days in a streak
  MAX_REST_PER_WEEK: 2, MAX_GAP_DAYS: 2,   // streak forgiveness: up to 2 rest days per week, never more than 2 days in a row
  ALL_ROUNDER_DAYS: 2, ALL_ROUNDER_BONUS: 200,  // 2 Reader days + 2 Researcher days in one week
  LEVELS: [['Starter', 10], ['Regular', 30], ['Devoted', 60], ['Master', 100]],   // total valid reading days (Bronze to Platinum are the challenge awards for books)
  READER_IDEA_MIN: 40, RESEARCH_FOUND_MIN: 60,   // quick-check answers: minimum characters
  BOOK_CLUB_PTS: 1000,               // points for attending one in-person Book Club session (added to Overall only)
};

// On 30 December 2026 every number was made 10 times bigger, for old and new days, so nobody's rank changed (see readScore).
// Extra points after the daily goal. Old days are counted again from their records, so every rule keeps its first day:
// to change the numbers, ADD a line at the top with a new start date and leave the older lines as they are.
// max = most extra points a day, pts = points per step, sec = Reader step (active seconds), books = Researcher step (more books, 2 active minutes each)
const EXTRA = [
  { from: '2026-12-28', max: 200, pts: 10, sec: 2 * 60, books: 1 },     // 400 points a day in total
  { from: '', max: 100, pts: 20, sec: 10 * 60, books: 2 },             // 300 points a day in total
];
const extraRule = (date) => EXTRA.find((r) => String(date || '') >= r.from);

const REDIS_URL = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
const REDIS_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
const SECRET = process.env.AUTH_SECRET;

// ---------- Redis (REST) ----------
async function redis(...cmd) {
  const res = await fetch(REDIS_URL, { method: 'POST', headers: { Authorization: `Bearer ${REDIS_TOKEN}` }, body: JSON.stringify(cmd) });
  const j = await res.json();
  if (j.error) throw new Error(j.error);
  return j.result;
}
const hgetall = async (key) => {
  const flat = (await redis('HGETALL', key)) || [];
  const out = {};
  for (let i = 0; i < flat.length; i += 2) out[flat[i]] = flat[i + 1];
  return out;
};

// ---------- Auth ----------
// A token carries the account's token version (tv). Changing or resetting a password raises tv, so every older token stops working.
const b64 = (s) => Buffer.from(s).toString('base64url');
const sign = (d) => crypto.createHmac('sha256', SECRET).update(d).digest('base64url');
const makeToken = (user) => { const p = b64(JSON.stringify({ email: user.email, tv: user.tv || 0, exp: Date.now() + 30 * 86400000 })); return `${p}.${sign(p)}`; };
function readToken(req) {
  const [p, sig] = (req.headers.authorization || '').replace('Bearer ', '').split('.');
  if (!p || !sig) return null;
  const good = sign(p);
  if (sig.length !== good.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(good))) return null;
  try { const d = JSON.parse(Buffer.from(p, 'base64url').toString()); return d.exp > Date.now() ? { email: d.email, tv: d.tv || 0 } : null; } catch { return null; }
}
const hashPw = (pw, salt) => crypto.scryptSync(pw, salt, 32).toString('hex');
const pwMatches = (user, pw) => { const a = Buffer.from(hashPw(String(pw || ''), user.salt)), b = Buffer.from(user.hash || ''); return a.length === b.length && crypto.timingSafeEqual(a, b); };
const MIN_PASSWORD = 8;              // for new passwords (older 6-character passwords still sign in)
const isAdminEmail = (e) => ADMINS.includes(e);
const TYPES = ['student', 'staff'];
const userType = (u) => (isAdminEmail(u.email) ? 'staff' : TYPES.includes(u.type) ? u.type : 'student');
const publicUser = (u) => ({
  name: u.name, email: u.email, role: isAdminEmail(u.email) ? 'admin' : userType(u), type: userType(u),
  registeredAt: u.registeredAt, mustChange: !!u.mustChange, cohort: u.cohort || '', department: u.department || '', bio: u.bio || '',
  major: u.major || '', interests: u.interests || [], prefsSet: !!u.prefsAt, theme: u.theme || '',
  mode: u.mode || 'auto', verified: !!u.verified, photoV: u.photoV || 0, showMe: !!u.showMe,
  freshGoogle: Date.now() - (u.googleAt || 0) < GOOGLE_PW_WINDOW,      // just signed in with Google: may set a new password without the old one
});
const GOOGLE_PW_WINDOW = 15 * 60 * 1000;

// ---------- Google sign-in (proves the person owns the school email) ----------
const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || process.env.VITE_GOOGLE_CLIENT_ID || '';
async function verifyGoogle(credential) {
  if (!GOOGLE_CLIENT_ID) { const e = new Error('Google sign-in is not set up on the server (GOOGLE_CLIENT_ID).'); e.code = 503; throw e; }
  const r = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(String(credential || '').slice(0, 4000))}`);
  const t = await r.json().catch(() => ({}));
  const bad = (msg) => { const e = new Error(msg); e.code = 401; return e; };
  if (!r.ok || !t.email) throw bad('Google sign-in failed. Please try again.');
  if (t.aud !== GOOGLE_CLIENT_ID || !['accounts.google.com', 'https://accounts.google.com'].includes(t.iss)) throw bad('Google sign-in failed (wrong app).');
  if (Number(t.exp) * 1000 < Date.now()) throw bad('Google sign-in expired. Please try again.');
  if (String(t.email_verified) !== 'true') throw bad('Google has not verified this email address.');
  const email = String(t.email).toLowerCase();
  if (!email.endsWith('@' + DOMAIN)) throw bad(`Please use your @${DOMAIN} Google account.`);
  return { email, name: String(t.name || '').slice(0, 60) };
}

// ---------- Rate limits (Redis counters that expire) ----------
const clientIp = (req) => String(req.headers['x-real-ip'] || String(req.headers['x-forwarded-for'] || '').split(',')[0] || 'unknown').trim().slice(0, 64);
async function overLimit(key, max) { const n = Number(await redis('GET', key)) || 0; return n >= max; }
async function bump(key, windowSec) { const n = await redis('INCR', key); if (n === 1) await redis('EXPIRE', key, windowSec); return n; }
const LIMITS = { emailFails: 8, ipFails: 40, window: 15 * 60, ipRegister: 15, registerWindow: 60 * 60 };
const tooMany = (res) => res.status(429).json({ error: 'Too many attempts. Please wait 15 minutes and try again.' });

// ---------- Scoring: Reading Challenge ----------
const addDays = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
const dayDiff = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000);
const mondayOf = (d) => addDays(d, -((new Date(d + 'T00:00:00Z').getUTCDay() + 6) % 7));
// Terms: admins set each term's name, first day and last day. Points are never reset:
// the All-time board keeps every point, and each term has its own board counting only the days inside it.
const DATE_RE = /^\d{4}-\d\d-\d\d$/;
async function getTerms() {
  try {
    const raw = await redis('HGET', 'settings', 'terms');
    const t = raw ? JSON.parse(raw) : [];
    return Array.isArray(t) ? t.filter((x) => x && x.id && DATE_RE.test(x.start) && DATE_RE.test(x.end)) : [];
  } catch { return []; }
}
const termsKey = (terms) => terms.map((t) => `${t.id}:${t.start}:${t.end}`).join('|');
const currentTerm = (terms, today = localDay()) => terms.filter((t) => today >= t.start && today <= t.end).sort((a, b) => dayDiff(a.start, a.end) - dayDiff(b.start, b.end))[0] || null;      // "Term 1" before "2027"
const currentYear = (terms, today = localDay()) => terms.filter((t) => today >= t.start && today <= t.end).sort((a, b) => dayDiff(b.start, b.end) - dayDiff(a.start, a.end))[0] || null;      // the longest one: "2027" before "Term 1"

const emptyDay = (date) => ({ date, books: {}, track: null, baseDone: false, ready: null, qa: null });
async function getDay(email, date) { const r = await redis('HGET', `day:${email}`, date); return r ? JSON.parse(r) : emptyDay(date); }
const saveDay = (email, d) => redis('HSET', `day:${email}`, d.date, JSON.stringify(d));

// One daily quick check for Admin -> Answers
const dailyRow = (d) => ({ at: Date.parse(d.qa.at) || 0, track: d.qa.track, text: d.qa.idea || d.qa.found || '', books: d.qa.sources || [d.qa.bookId].filter(Boolean), sec: Object.values(d.books || {}).reduce((a, v) => a + v, 0), ...(d.qa.rejected ? { x: 1 } : {}) });
// The first time an admin opens Answers: collects the answers that were saved before this page existed
async function seedAnswers() {
  const [a, b] = (await redis('HMGET', 'settings', 'reviewSeeded', 'answersSeeded')) || [];
  if (a && b) return;
  const emails = (await redis('HKEYS', 'users')) || [], cmds = [], have = new Set((await redis('HKEYS', 'toreview')) || []), from = localDay(Date.now() - 45 * 86400000);
  let n = 0;
  for (let i = 0; i < emails.length; i += 20) {
    const part = emails.slice(i, i + 20);
    const [progs, days] = await Promise.all([Promise.all(part.map((e) => hgetall(`progress:${e}`))), Promise.all(part.map((e) => hgetall(`day:${e}`)))]);
    part.forEach((e, k) => {
      for (const [id, raw] of Object.entries(progs[k])) {
        let p; try { p = JSON.parse(raw); } catch { continue; }
        if (!p.isFinished || !p.quiz?.answers || p.quiz.revoked) continue;
        const key = `${e}|${id}`, row = JSON.stringify({ title: '', at: Date.parse(p.finishedAt) || Date.now() });
        if (typeof p.quiz.score === 'number') cmds.push(['HSET', 'reviewed', key, row]); else if (!have.has(key)) cmds.push(['HSET', 'toreview', key, row]);
      }
      for (const [date, raw] of Object.entries(days[k])) {
        let d; try { d = JSON.parse(raw); } catch { continue; }
        if (d.qa && date >= from) { cmds.push(['HSET', 'dailyqa', `${date}|${e}`, JSON.stringify(dailyRow(d))]); n++; }
      }
    });
  }
  for (let i = 0; i < cmds.length; i += 100) await pipeline(cmds.slice(i, i + 100));
  await pipeline([['HSET', 'qanews', 'n', String(n)], ['HSET', 'settings', 'reviewSeeded', '1'], ['HSET', 'settings', 'answersSeeded', '1']]);
}

// What a day's reading adds up to (deterministic from the day record, so it can be recomputed any time)
function evalDay(d) {
  const X = extraRule(d.date);
  const entries = Object.entries(d.books || {});
  const secs = entries.map(([, v]) => v);
  const totalSec = secs.reduce((a, v) => a + v, 0);
  const bestSec = secs.length ? Math.max(...secs) : 0;
  const bestBookId = entries.slice().sort((x, y) => y[1] - x[1])[0]?.[0] || '';
  const qual = entries.filter(([, v]) => v >= CH.RESEARCH_MIN_BOOK_SEC);
  const qualSec = qual.reduce((a, [, v]) => a + v, 0);
  const readerReady = bestSec >= CH.READER_TARGET_SEC;
  const researcherReady = qual.length >= CH.RESEARCH_BOOKS && qualSec >= CH.RESEARCH_TARGET_SEC;
  const maxBlocks = X.max / X.pts;
  const readerOtSecTotal = Math.max(0, totalSec - CH.READER_TARGET_SEC);
  const researcherExtraBooks = Math.max(0, qual.length - CH.RESEARCH_BOOKS);
  let overtimePts = 0;
  if (d.baseDone) {
    const blocks = d.track === 'reader'
      ? Math.floor(readerOtSecTotal / X.sec)
      : Math.floor(researcherExtraBooks / X.books);
    overtimePts = X.pts * Math.min(maxBlocks, blocks);
  }
  const readPts = d.baseDone || readerReady || researcherReady ? CH.READ_PTS : 0, basePts = readPts + (d.baseDone ? CH.BASE_PTS : 0);
  return {
    totalSec, bestSec, bestBookId, qual, qualSec, readerReady, researcherReady, readPts, basePts, overtimePts,
    pts: basePts + overtimePts,
    readerOtSec: readerOtSecTotal % X.sec,
    researcherExtra: researcherExtraBooks % X.books,
  };
}
// Which track's quick check is open right now (null = none). Reader/Researcher mode can pin one track.
function qaTrackFor(d, ev, mode) {
  if (d.baseDone) return null;
  const opts = [];
  if (ev.readerReady && mode !== 'researcher') opts.push('reader');
  if (ev.researcherReady && mode !== 'reader') opts.push('researcher');
  if (!opts.length) return null;
  return opts.includes(d.ready) ? d.ready : opts[0];
}
const levelOf = (days) => {
  let cur = null, next = null;
  for (const [name, at] of CH.LEVELS) { if (days >= at) cur = { name, at }; else if (!next) next = { name, at }; }
  return { name: cur ? cur.name : '', days, nextName: next ? next.name : '', nextAt: next ? next.at : 0 };
};

// Points, streaks and bonuses from a list of days [{date, track, pts, half}] sorted by date. half = the goal was reached but the quick check was not answered: reading points only, not a day of the streak
function summarize(all) {
  const valid = all.filter((d) => !d.half);
  let reader = 0, researcher = 0, readerDays = 0, researcherDays = 0, chain = 0, best = 0, prev = null, missed = {};
  const weeks = {};
  for (const d of valid) {
    if (d.track === 'reader') { reader += d.pts; readerDays++; } else { researcher += d.pts; researcherDays++; }
    const wk = (weeks[mondayOf(d.date)] = weeks[mondayOf(d.date)] || { r: 0, s: 0 });
    wk[d.track === 'reader' ? 'r' : 's']++;
    if (prev) {                                           // streak with forgiveness
      const gap = dayDiff(prev, d.date) - 1;
      let ok = gap <= CH.MAX_GAP_DAYS;
      for (let k = 1; ok && k <= gap; k++) { const w = mondayOf(addDays(prev, k)); missed[w] = (missed[w] || 0) + 1; if (missed[w] > CH.MAX_REST_PER_WEEK) ok = false; }
      if (!ok) { chain = 0; missed = {}; }
    }
    chain++; best = Math.max(best, chain);
    if (chain % CH.STREAK_EVERY === 0) { if (d.track === 'reader') reader += CH.STREAK_BONUS; else researcher += CH.STREAK_BONUS; }   // bonus goes to the track of the 3rd day
    prev = d.date;
  }
  for (const d of all) if (d.half) { if (d.track === 'reader') reader += d.pts; else researcher += d.pts; }
  const allWeeks = Object.values(weeks).filter((w) => w.r >= CH.ALL_ROUNDER_DAYS && w.s >= CH.ALL_ROUNDER_DAYS).length;
  return { reader, researcher, allr: allWeeks * CH.ALL_ROUNDER_BONUS, weeks: allWeeks, days: valid.length, readerDays, researcherDays, streak: chain, best, lastDate: prev };
}
const liveStreak = (sum, today) => (sum.lastDate && dayDiff(sum.lastDate, today) - 1 <= CH.MAX_GAP_DAYS ? sum.streak : 0);
const validDaysFrom = (daysRaw) => Object.values(daysRaw)
  .map((r) => { try { return JSON.parse(r); } catch { return null; } })
  .map((d) => { if (!d) return null; if (d.baseDone && d.track) return { date: d.date, track: d.track, pts: evalDay(d).pts }; const ev = evalDay(d); return ev.readPts ? { date: d.date, track: ev.readerReady ? 'reader' : 'researcher', pts: ev.readPts, half: true } : null; })
  .filter(Boolean)
  .sort((a, b) => a.date.localeCompare(b.date));
// bcDates: dates of the Book Club sessions the person attended (recorded by an admin)
// lib: library books with a checked answer sheet [{ d: day, p: points }]
function buildCh(valid, terms, bcDates = [], lib = []) {
  const withBc = (sum, dates, books) => ({ ...sum, bcSessions: dates.length, bookclub: dates.length * CH.BOOK_CLUB_PTS, libBooks: books.filter((x) => !x.g && !x.o).length, library: books.reduce((a, x) => a + (x.o ? 0 : x.p), 0), ebooks: books.reduce((a, x) => a + (x.o ? x.p : 0), 0) });
  const ch = { termsKey: termsKey(terms), terms: {}, all: withBc(summarize(valid), bcDates, lib) };
  for (const t of terms) ch.terms[t.id] = withBc(summarize(valid.filter((d) => d.date >= t.start && d.date <= t.end)), bcDates.filter((d) => d >= t.start && d <= t.end), lib.filter((x) => x.d >= t.start && x.d <= t.end));
  return ch;
}
const bcDatesFrom = (raw) => Object.values(raw || {}).filter((d) => DATE_RE.test(d)).sort();
const parseLib = (raw) => { try { return JSON.parse(raw || '{}') || {}; } catch { return {}; } };            // id -> { t: title, p: points, s: score, late, d: day, by, g: 1 = returned before the answer sheets, o: 1 = e-book finished on the site }
const libFrom = (raw) => Object.values(parseLib(raw)).filter((x) => x && DATE_RE.test(x.d) && x.p > 0);
const overallOf = (x) => (x ? x.reader + x.researcher + x.allr + (x.bookclub || 0) + (x.library || 0) + (x.ebooks || 0) : 0);
// A score record's points for one term (null if the record was made before the terms last changed)
const termOf = (ch, terms, id) => (ch && ch.termsKey === termsKey(terms) && ch.terms ? ch.terms[id] || null : null);

function calcScore(user, progress) {
  const s = { name: user.name, email: user.email, type: userType(user), inProgress: 0, finished: 0, seconds: 0, points: 0 };
  for (const raw of Object.values(progress)) {
    const p = JSON.parse(raw);
    s.seconds += Math.floor(p.seconds || 0);
    if (p.isFinished) s.finished++; else if ((p.seconds || 0) >= MIN_READ_SECONDS) s.inProgress++;
  }
  return s;
}
// Saved totals from before 30 December 2026 have the small numbers (no v): make them 10 times bigger when they are read.
// Before 1 January 2027 (v 2) a finished day gave 100 points, not 100 + 100: add the reading points. rebuildAll then counts the days without an answer too.
const SCORE_V = 3;
// Book Club and All-Rounder points always follow the number of sessions and weeks, so a new number in CH counts at once for everyone.
function readScore(raw) {
  const s = oldScore(raw), club = (x) => (x ? { ...x, bookclub: (x.bcSessions || 0) * CH.BOOK_CLUB_PTS, allr: (x.weeks || 0) * CH.ALL_ROUNDER_BONUS } : x);
  return s.ch ? { ...s, ch: { ...s.ch, all: club(s.ch.all), terms: Object.fromEntries(Object.entries(s.ch.terms || {}).map(([k, x]) => [k, club(x)])) } } : s;
}
function oldScore(raw) {
  const s = JSON.parse(raw);
  if (s.v === SCORE_V) return s;
  const m = s.v === 2 ? 1 : 10, big = (x) => (x ? { ...x, ...Object.fromEntries(['reader', 'researcher', 'allr', 'bookclub'].map((k) => [k, (x[k] || 0) * m])), reader: (x.reader || 0) * m + (x.readerDays || 0) * CH.READ_PTS, researcher: (x.researcher || 0) * m + (x.researcherDays || 0) * CH.READ_PTS } : x);
  return { ...s, v: SCORE_V, points: (s.points || 0) * m + (s.ch?.all?.days || 0) * CH.READ_PTS, ...(s.ch ? { ch: { ...s.ch, all: big(s.ch.all), terms: Object.fromEntries(Object.entries(s.ch.terms || {}).map(([k, x]) => [k, big(x)])) } } : {}) };
}
async function refreshScore(user) {
  const [prog, daysRaw, terms, bcRaw, libRaw] = await Promise.all([hgetall(`progress:${user.email}`), hgetall(`day:${user.email}`), getTerms(), hgetall(`bc:${user.email}`), redis('HGET', 'library', user.email)]);
  const base = calcScore(user, prog);
  const ch = buildCh(validDaysFrom(daysRaw), terms, bcDatesFrom(bcRaw), libFrom(libRaw));
  base.ch = ch; base.v = SCORE_V;
  base.points = overallOf(ch.all);
  await redis('HSET', 'scores', user.email, JSON.stringify(base));
}
// After a change of the rules: counts everyone again, one time, when an admin is on the site
async function rebuildAll() {
  if (Number(await redis('HGET', 'settings', 'scoreRule')) >= SCORE_V) return;
  const users = parseUsers(await hgetall('users'));
  for (let i = 0; i < users.length; i += 25) await Promise.all(users.slice(i, i + 25).map(refreshScore));
  await redis('HSET', 'settings', 'scoreRule', String(SCORE_V));
}
// Names are shown to every signed-in reader. Photo and profile (class, About me, totals) only when the person chose "Show my profile"; admins and the person themself see everything.
const readerId = (email) => crypto.createHmac('sha256', String(SECRET)).update('reader:' + email).digest('hex').slice(0, 20);     // stands for a person without giving away the email
const parseUsers = (raw) => Object.values(raw).map((x) => { try { return JSON.parse(x); } catch { return null; } }).filter(Boolean);
const canSee = (u, me, asAdmin) => asAdmin || u.email === me || !!u.showMe;
// board: reader | researcher | overall      scope: all (all-time, never resets) | a term id
// group: student | staff | all (all = students and staff together on one board)
async function leaderboard(me, asAdmin, board, scope, group, terms) {
  const withOld = scope === 'all' && board === 'overall';
  const [raw, usersRaw, oldRaw] = await Promise.all([hgetall('scores'), hgetall('users'), withOld ? redis('GET', 'koha:board') : null]);
  const people = new Map(parseUsers(usersRaw).map((u) => [u.email, u]));
  const today = localDay();
  const rows = [];
  for (const r of Object.values(raw)) {
    let rec; try { rec = readScore(r); } catch { continue; }
    const ch = rec.ch; if (!ch) continue;
    if (group !== 'all' && (rec.type || 'student') !== group) continue;
    const s = scope === 'all' ? ch.all : termOf(ch, terms, scope);
    if (!s) continue;
    const pts = board === 'researcher' ? s.researcher : board === 'overall' ? overallOf(s) : s.reader;
    if (pts <= 0) continue;
    rows.push({
      email: rec.email, name: rec.name, type: rec.type || 'student', points: pts, reader: s.reader, researcher: s.researcher, allRounderWeeks: s.weeks, allr: s.allr || 0, bookclub: s.bookclub || 0, bcSessions: s.bcSessions || 0, library: s.library || 0, ebooks: s.ebooks || 0,
      days: board === 'reader' ? s.readerDays : board === 'researcher' ? s.researcherDays : s.days,
      streak: liveStreak(ch.all, today), level: levelOf(ch.all.days).name, totalDays: ch.all.days,
    });
  }
  let old = []; try { old = JSON.parse(oldRaw || '[]'); } catch { /* not made yet */ }
  for (const x of old) {                            // library readers without an account (makeBoard)
    const type = x.k === 'staff' ? 'staff' : 'student';
    if (group === 'all' || group === type) rows.push({ email: '', name: x.n, tag: KINDS[x.k], type, points: x.c * EARLY.PTS, reader: 0, researcher: 0, allRounderWeeks: 0, bookclub: 0, bcSessions: 0, library: x.c * EARLY.PTS, oldBooks: x.c, days: 0, streak: 0, level: '', totalDays: 0 });
  }
  rows.sort((a, b) => b.points - a.points || b.days - a.days || a.name.localeCompare(b.name));
  let last = null, rank = 0;
  return rows.map((x, i) => {
    if (x.points !== last) { rank = i + 1; last = x.points; }          // equal points share a rank
    const mine = x.email === me;
    const { email: _email, ...rest } = x, u = people.get(x.email), open = !!u && canSee(u, me, asAdmin);
    return { rank, ...rest, isMe: mine, ...(open ? { id: readerId(x.email), photoV: u.photoV || 0 } : {}) };
  });
}

// Today's challenge state for the student (progress bars, quick-check readiness, streak, level...)
function dayState(user, d) {
  const ev = evalDay(d), mode = user.mode || 'auto', X = extraRule(d.date);
  const opts = [];
  if (!d.baseDone) { if (ev.readerReady && mode !== 'researcher') opts.push('reader'); if (ev.researcherReady && mode !== 'reader') opts.push('researcher'); }
  return {
    date: d.date, mode, track: d.track, baseDone: !!d.baseDone, qaReady: qaTrackFor(d, ev, mode), qaOptions: opts,
    basePts: ev.basePts, overtimePts: ev.overtimePts, pts: ev.pts, cap: CH.READ_PTS + CH.BASE_PTS + X.max, baseMax: CH.READ_PTS + CH.BASE_PTS, readPts: ev.readPts, answerMax: CH.BASE_PTS, overtimeMax: X.max,
    reader: { bestSec: ev.bestSec, bestBookId: ev.bestBookId, targetSec: CH.READER_TARGET_SEC },
    researcher: { qualified: ev.qual.length, qualSec: ev.qualSec, needBooks: CH.RESEARCH_BOOKS, targetSec: CH.RESEARCH_TARGET_SEC, minBookSec: CH.RESEARCH_MIN_BOOK_SEC },
    overtime: { readerSec: ev.readerOtSec, readerBlockSec: X.sec, researcherExtra: ev.researcherExtra, researcherPerBlock: X.books, pts: X.pts },
    books: d.books || {},
  };
}
function statsFrom(daysRaw, terms, bcRaw, libRaw) {
  const today = localDay();
  const valid = validDaysFrom(daysRaw), ch = buildCh(valid, terms, bcDatesFrom(bcRaw), libFrom(libRaw));
  const lv = levelOf(ch.all.days), mon = mondayOf(today);
  const wk = { readerDays: 0, researcherDays: 0 };
  valid.filter((d) => !d.half && d.date >= mon && d.date <= addDays(mon, 6)).forEach((d) => { wk[d.track === 'reader' ? 'readerDays' : 'researcherDays']++; });
  const cur = liveStreak(ch.all, today);
  const tot = overallOf;
  return {
    level: lv, totalDays: ch.all.days, readerDays: ch.all.readerDays, researcherDays: ch.all.researcherDays,
    streak: { current: cur, best: ch.all.best, nextBonusIn: cur ? CH.STREAK_EVERY - (cur % CH.STREAK_EVERY) : CH.STREAK_EVERY, bonus: CH.STREAK_BONUS, every: CH.STREAK_EVERY },
    week: { ...wk, need: CH.ALL_ROUNDER_DAYS, done: wk.readerDays >= CH.ALL_ROUNDER_DAYS && wk.researcherDays >= CH.ALL_ROUNDER_DAYS, bonus: CH.ALL_ROUNDER_BONUS },
    allRounderWeeks: ch.all.weeks,
    allTime: { reader: ch.all.reader, researcher: ch.all.researcher, allr: ch.all.allr, bookclub: ch.all.bookclub, bcSessions: ch.all.bcSessions, library: ch.all.library, libBooks: ch.all.libBooks, ebooks: ch.all.ebooks, total: tot(ch.all), days: ch.all.days },
    terms: terms.map((t) => ({ id: t.id, name: t.name, start: t.start, end: t.end, current: today >= t.start && today <= t.end, total: tot(ch.terms[t.id]), days: ch.terms[t.id].days, bcSessions: ch.terms[t.id].bcSessions })),
    levels: CH.LEVELS.map(([name, at]) => ({ name, at })),
  };
}
async function fullChallenge(user, email = user.email) {
  const [d, daysRaw, terms, bcRaw, libRaw] = await Promise.all([getDay(email, localDay()), hgetall(`day:${email}`), getTerms(), hgetall(`bc:${email}`), redis('HGET', 'library', email)]);
  return { ...dayState(user, d), stats: statsFrom(daysRaw, terms, bcRaw, libRaw) };
}
const log = (email, action, bookTitle) =>
  redis('LPUSH', 'logs', JSON.stringify({ email, action, bookTitle, ts: Date.now() })).then(() => redis('LTRIM', 'logs', 0, 199));

// ---------- Analytics counters (Redis hashes st:*, daily, active:<day> sets) ----------
const localDay = (t = Date.now()) => new Date(t + 7 * 3600 * 1000).toISOString().slice(0, 10);   // Phnom Penh day (UTC+7)
const ST = ['readers', 'finished', 'seconds', 'fsec', 'subm', 'rej', 'qsum', 'qcount'];
const stInc = (field, bookId, n) => (n ? redis('HINCRBY', `st:${field}`, bookId, n) : Promise.resolve());
async function touchActive(email) {
  const key = `active:${localDay()}`;
  if ((await redis('SADD', key, email)) === 1) await redis('EXPIRE', key, 60 * 60 * 24 * 100);
  await redis('HSET', 'seen', email, Date.now());
}
// ---------- Last active ("seen": email -> time). Older activity is filled in once from the reading records. ----------
async function seedSeen() {
  if (await redis('HGET', 'settings', 'seenSeeded')) return;
  const emails = (await redis('HKEYS', 'users')) || [], have = await hgetall('seen'), cmds = [];
  for (let i = 0; i < emails.length; i += 40) {
    const part = emails.slice(i, i + 40), rows = await pipeline(part.flatMap((e) => [['HKEYS', `day:${e}`], ['HGETALL', `progress:${e}`]]));
    part.forEach((e, n) => {
      const times = (rows[n * 2] || []).map((x) => Date.parse(x)), flat = rows[n * 2 + 1] || [];
      for (let k = 1; k < flat.length; k += 2) { try { const p = JSON.parse(flat[k]); times.push(Date.parse(p.lastRead), Number(p.lastBeat)); } catch {} }
      const t = Math.max(0, ...times.filter((x) => x > 0));
      if (t > (Number(have[e]) || 0)) cmds.push(['HSET', 'seen', e, t]);
    });
  }
  await pipeline(cmds);
  await redis('HSET', 'settings', 'seenSeeded', '1');
}
// ---------- File requests: a reader asks for the file of a book, an admin approves, then only that person can download it for FILE_DAYS days ----------
const fileState = (r) => (r.state === 'approved' && r.until <= Date.now() ? 'expired' : r.state);
async function fileView(me, admin) {
  const all = Object.values(await hgetall('files')).map((x) => { try { return JSON.parse(x); } catch { return null; } }).filter(Boolean).map((r) => ({ ...r, state: fileState(r) }));
  const mine = all.filter((r) => r.email === me).sort((a, b) => b.at - a.at).map(({ bookId, title, format, state, reply, at, until, doneAt, got }) => ({ bookId, title, format, state, reply, at, until, doneAt, got }));
  if (!admin) return { mine };
  const list = all.sort((a, b) => (a.state === 'waiting' ? 0 : 1) - (b.state === 'waiting' ? 0 : 1) || (a.state === 'waiting' ? a.at - b.at : (b.doneAt || 0) - (a.doneAt || 0)));
  return { mine, list: list.slice(0, 300) };
}
// The real file name in Google Drive (null when Drive does not answer)
async function driveName(id) {
  const key = process.env.VITE_GDRIVE_API_KEY, site = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  if (!key || !/^[\w-]{10,100}$/.test(id)) return null;
  try {
    const r = await fetch(`https://www.googleapis.com/drive/v3/files/${id}?fields=name,originalFilename,size&key=${key}`, { headers: site ? { Referer: `https://${site}/` } : {}, signal: AbortSignal.timeout(6000) });
    return r.ok ? await r.json() : null;
  } catch { return null; }
}
// Optional message to the library's private Telegram group
async function tellLibrary(text) {
  const token = process.env.TELEGRAM_BOT_TOKEN, chat = process.env.TELEGRAM_LIBRARY_CHAT;
  if (!token || !chat) return;
  try {
    const r = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chat_id: chat, text }), signal: AbortSignal.timeout(5000) });
    if (!r.ok) console.error('Telegram did not accept the message', r.status);
  } catch { console.error('Telegram did not answer'); }
}

// ---------- Removing an account: it waits in "removed" for 30 days and can come back; after that everything about the person is erased ----------
const REMOVED_DAYS = 30;
async function removeUser(email, by) {
  const raw = await redis('HGET', 'users', email);
  if (!raw || isAdminEmail(email)) return false;
  const review = Object.fromEntries(Object.entries(await hgetall('toreview')).filter(([k]) => k.startsWith(`${email}|`)));
  await redis('HSET', 'removed', email, JSON.stringify({ user: JSON.parse(raw), review, by, at: Date.now() }));      // saved first, so nothing is lost if the next step fails
  await pipeline([['HDEL', 'users', email], ['HDEL', 'scores', email], ...Object.keys(review).map((k) => ['HDEL', 'toreview', k])]);
  await log(email, `Account removed by ${by}`, `Can come back for ${REMOVED_DAYS} days`);
  return true;
}
async function restoreUser(email, by) {
  const r = JSON.parse((await redis('HGET', 'removed', email)) || 'null');
  if (!r) return null;
  if (!(await redis('HGET', 'users', email))) await redis('HSET', 'users', email, JSON.stringify(r.user));
  await pipeline([...Object.entries(r.review || {}).map(([k, v]) => ['HSET', 'toreview', k, v]), ['HSET', 'seen', email, Date.now()], ['HDEL', 'removed', email]]);
  await refreshScore(r.user);
  try { await claimBookClub(r.user); } catch (e) { console.error('book club claim', e); }
  await log(email, by ? `Account brought back by ${by}` : 'Came back and signed in: account restored', 'Account Setup');
  return r.user;
}
async function eraseUser(email) {
  const parse = (x) => { try { return JSON.parse(x); } catch { return null; } };
  const [reqs, clubs, logs] = await Promise.all([hgetall('requests'), hgetall('bookclub'), redis('LRANGE', 'logs', 0, 199)]);
  const cmds = ['progress', 'day', 'bc', 'saved', 'notes'].map((k) => ['DEL', `${k}:${email}`]);
  ['photos', 'scores', 'seen', 'library'].forEach((k) => cmds.push(['HDEL', k, email]));
  for (const [id, x] of Object.entries(reqs)) { const r = parse(x); if (r && (r.by === email || r.votes?.includes(email))) cmds.push(['HSET', 'requests', id, JSON.stringify({ ...r, by: r.by === email ? '' : r.by, votes: (r.votes || []).filter((e) => e !== email) })]); }
  for (const k of (await redis('HKEYS', 'dailyqa')) || []) if (k.endsWith(`|${email}`)) cmds.push(['HDEL', 'dailyqa', k]);
  for (const k of (await redis('HKEYS', 'reviewed')) || []) if (k.startsWith(`${email}|`)) cmds.push(['HDEL', 'reviewed', k]);
  for (const x of readLoans(await hgetall('koha'))) if (x.e === email) cmds.push(['HDEL', 'koha', x.id]);
  for (const x of readLoans(await hgetall('kohagift'))) if (x.e === email) cmds.push(['HDEL', 'kohagift', x.id], ['HDEL', 'kohaedit', `${x.e}|${x.n}`]);
  for (const id of (await redis('HKEYS', 'files')) || []) if (id.startsWith(`${email}|`)) cmds.push(['HDEL', 'files', id]);
  for (const [id, x] of Object.entries(clubs)) { const c = parse(x); if (c?.attendees?.includes(email)) cmds.push(['HSET', 'bookclub', id, JSON.stringify({ ...c, attendees: c.attendees.filter((e) => e !== email), auto: c.auto?.filter((e) => e !== email) })]); }
  (logs || []).filter((x) => parse(x)?.email === email).forEach((x) => cmds.push(['LREM', 'logs', 0, x]));
  for (let i = 0; i <= 100; i++) cmds.push(['SREM', `active:${localDay(Date.now() - i * 86400000)}`, email]);
  await pipeline(cmds);
  await redis('HDEL', 'removed', email);         // last, so a failed attempt is tried again
}
async function removedList() {                    // also erases the ones whose 30 days are over
  const out = [];
  for (const [email, x] of Object.entries(await hgetall('removed'))) {
    let r; try { r = JSON.parse(x); } catch { continue; }
    const left = Math.ceil((r.at + REMOVED_DAYS * 86400000 - Date.now()) / 86400000);
    if (left <= 0) await eraseUser(email); else out.push({ email, name: r.user.name, type: userType(r.user), at: r.at, daysLeft: left });
  }
  return out.sort((a, b) => b.at - a.at);
}
async function pipeline(cmds) {
  if (!cmds.length) return [];
  const res = await fetch(`${REDIS_URL}/pipeline`, { method: 'POST', headers: { Authorization: `Bearer ${REDIS_TOKEN}` }, body: JSON.stringify(cmds) });
  const j = await res.json();
  if (!Array.isArray(j)) throw new Error('Redis pipeline failed');
  return j.map((x) => { if (x.error) throw new Error(x.error); return x.result; });
}
const cleanCohort = (x) => String(x || '').trim().toUpperCase().replace(/\s+/g, '-').slice(0, 30);
const str = (x, n) => String(x == null ? '' : x).trim().slice(0, n);
const evt = (type, bookId, title, detail) => JSON.stringify({ ts: Date.now(), type, bookId, title, detail });

// ---------- Answer checks (language independent) ----------
const norm = (t) => t.toLowerCase().replace(/[\s\p{P}\p{S}]+/gu, '');
const grams = (t) => { const s = norm(t), g = new Set(); for (let i = 0; i <= s.length - 4; i++) g.add(s.slice(i, i + 4)); return g; };
const jaccard = (a, b) => { if (!a.size || !b.size) return 0; let n = 0; for (const x of a) if (b.has(x)) n++; return n / (a.size + b.size - n); };

// ---------- Book Club: save a session, and import check-ins from the Book Club site ----------
// attendees = everyone who gets the points. auto = the ones confirmed on the Book Club dashboard (the rest were added by hand here).
async function saveBcSession({ id, date, title, note, attendees, usersRaw, by, auto, uid }) {
  const old = id ? JSON.parse((await redis('HGET', 'bookclub', id)) || 'null') : null;
  if (!id) id = 'bc' + (uid ? crypto.createHash('sha256').update(uid).digest('hex').slice(0, 10) : crypto.randomBytes(5).toString('hex'));   // same Book Club session = same id
  const session = { id, date, title, note, attendees, by, at: Date.now(), uid: uid ?? old?.uid, auto: (auto ?? old?.auto)?.filter((e) => attendees.includes(e)) };
  const removed = (old?.attendees || []).filter((e) => !attendees.includes(e));
  const cmds = [['HSET', 'bookclub', id, JSON.stringify(session)]];
  removed.forEach((e) => cmds.push(['HDEL', `bc:${e}`, id]));
  attendees.forEach((e) => cmds.push(['HSET', `bc:${e}`, id, date]));
  await pipeline(cmds);
  await Promise.all([...new Set([...removed, ...attendees])].filter((e) => usersRaw[e]).map((e) => refreshScore(JSON.parse(usersRaw[e]))));
  return { session, old };
}
const nameWords = (n) => String(n || '').toLowerCase().normalize('NFKC').split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean);
const personKey = (n) => nameWords(n).join('');
// Cambodian names are often written surname first, the portal usually has the surname last: "Taing Kimhak" = "Kimhak Taing".
const anyOrderKey = (n) => nameWords(n).sort().join(' ');
// Makes the points match the Book Club dashboard for one track: Attended gives them, changing to Absent takes them back.
// People an admin added by hand on the portal are kept. A session deleted on the Book Club site keeps its points.
// Only one update at a time, and an older list never replaces a newer one (two admins, the daily import and "Import now" can overlap).
const bcListKey = (track) => `bclast:${track}`;
async function applyBookClub(data) {
  const lock = 'lock:bookclub', mine = crypto.randomBytes(8).toString('hex');
  let got = false;
  for (let i = 0; i < 20 && !got; i++) { got = !!(await redis('SET', lock, mine, 'NX', 'EX', 30)); if (!got) await new Promise((r) => setTimeout(r, 300)); }
  try {
    const raw = await redis('GET', bcListKey(data.track));
    let last = null; try { last = JSON.parse(raw || 'null'); } catch {}
    const at = Number(data.at) || Date.now();
    const use = last && last.at > at ? { ...last, by: data.by } : { ...data, at };
    const out = await applyBookClubList(use);
    if (use.at === at) await redis('SET', bcListKey(data.track), JSON.stringify({ track: data.track, at, sessions: data.sessions, checkins: data.checkins })).catch(() => {});
    return out;
  } finally { if (got && (await redis('GET', lock)) === mine) await redis('DEL', lock); }
}
// Someone who came to the Book Club before making a portal account gets the points as soon as they register.
async function claimBookClub(user) {
  for (const track of ['student', 'staff']) {
    let last = null; try { last = JSON.parse((await redis('GET', bcListKey(track))) || 'null'); } catch {}
    if (last?.checkins?.some((c) => { const m = String(c?.email || '').trim().toLowerCase(); return m ? m === user.email : true; })) await applyBookClub({ ...last, by: 'New account' });
  }
}
async function applyBookClubList({ track, sessions, checkins, by }) {
  const usersRaw = await hgetall('users');
  const users = Object.values(usersRaw).map((x) => { try { return JSON.parse(x); } catch { return null; } }).filter(Boolean);
  const byName = new Map(), byWords = new Map();         // null = two people share the name, so nobody is guessed
  users.forEach((u) => [[byName, personKey(u.name)], [byWords, anyOrderKey(u.name)]].forEach(([m, k]) => { if (k) m.set(k, m.has(k) ? null : u.email); }));
  const findEmail = (c) => {
    const mail = String(c.email || '').trim().toLowerCase();
    if (mail) return usersRaw[mail] ? mail : null;      // the school email decides; never guess someone else
    const id = String(c.memberId || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    if (id.length >= 5) { const m = users.filter((x) => x.email.split('@')[0].toLowerCase().replace(/[^a-z0-9]/g, '').endsWith(id)); if (m.length === 1) return m[0].email; }
    const words = anyOrderKey(c.user);
    return (byWords.has(words) ? byWords.get(words) : byName.get(personKey(c.user))) || null;
  };
  const stored = Object.values(await hgetall('bookclub')).map((x) => { try { return JSON.parse(x); } catch { return null; } }).filter(Boolean);
  const today = localDay();
  const status = {}, unmatched = [];
  let changed = 0, added = 0, removed = 0;
  for (const s of sessions) {
    const date = String(s?.date || ''), came = checkins.filter((c) => c && c.session === s?.session);
    if (!DATE_RE.test(date) || date > today) { came.forEach((c) => { status[c.id] = 'later'; }); continue; }
    const found = [];
    came.forEach((c) => {
      const e = findEmail(c);
      status[c.id] = e ? 'ok' : 'none';
      if (e) found.push(e); else unmatched.push({ name: str(c.user, 80), memberId: str(c.memberId, 30), email: str(c.email, 100), track, date });
    });
    const uid = `${track}:${str(s.createdAt, 40) || str(s.session, 60)}`;
    // same session as before; else one saved earlier for that day (by hand or by the old import), so nobody is paid twice
    let old = stored.find((x) => x.uid === uid);
    if (!old) { old = stored.find((x) => !x.uid && x.date === date); if (old) old.uid = uid; }
    if (!old && !found.length) continue;
    const auto = [...new Set(found)];
    const byHand = (old?.attendees || []).filter((e) => !(old.auto || []).includes(e) && !auto.includes(e));
    const attendees = [...auto, ...byHand];
    const title = str(s.title || s.session, 120);
    const before = old?.attendees || [];
    const plus = attendees.filter((e) => !before.includes(e)).length, minus = before.filter((e) => !attendees.includes(e)).length;
    if (old?.auto && !plus && !minus && old.date === date && old.title === title && old.auto.length === auto.length) continue;
    await saveBcSession({ id: old?.id, date, title, note: old?.note || `From the Book Club site (${track} reading)`, attendees, usersRaw, by, auto, uid });
    changed++; added += plus; removed += minus;
  }
  if (added || removed) await log(by, `Book Club (${track}): ${added} attendance(s) added, ${removed} removed`, unmatched.length ? `${unmatched.length} without a portal account` : '');
  return { sessions: changed, matched: added, removed, unmatched: unmatched.slice(0, 200), status };
}
async function importBookClub(by) {
  const url = process.env.BOOKCLUB_URL, key = process.env.BOOKCLUB_KEY;
  if (!url || !key) return { error: 'Book Club import is not set up: add BOOKCLUB_URL and BOOKCLUB_KEY in Vercel.' };
  const out = { sessions: 0, matched: 0, removed: 0, unmatched: [] };
  for (const track of ['student', 'staff']) {
    let j;
    const at = Date.now();
    try {
      const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ action: 'list', track, key }), redirect: 'follow' });
      j = await r.json();
    } catch { return { error: 'Could not reach the Book Club site. Check BOOKCLUB_URL.' }; }
    if (!j || j.ok !== true) return { error: 'Book Club site said: ' + String(j?.error || 'unknown error').slice(0, 120) };
    const r = await applyBookClub({ track, at, sessions: j.sessions || [], checkins: j.checkins || [], by });
    out.sessions += r.sessions; out.matched += r.matched; out.removed += r.removed; out.unmatched.push(...r.unmatched);
  }
  return out;
}

// ---------- Backup: everything except passwords, photos, covers and people's private notes ----------
const BACKUP_SHARED = ['settings', 'meta', 'views', 'bookclub', 'maglinks', 'requests', 'files', 'library', 'koha', 'kohagift', 'kohaedit', 'scores', 'daily', ...['readers', 'finished', 'seconds', 'fsec', 'subm', 'rej', 'qsum', 'qcount'].map((f) => `st:${f}`)];
const BACKUP_PERSON = ['progress', 'day', 'bc', 'saved'];
async function backupPart(offset) {
  const STEP = 25, emails = ((await redis('HKEYS', 'users')) || []).sort();
  const hashes = {};
  if (offset === 0) for (const k of BACKUP_SHARED) hashes[k] = await hgetall(k);
  const batch = emails.slice(offset, offset + STEP);
  const rows = batch.length ? await redis('HMGET', 'users', ...batch) : [];
  hashes.users = {};
  batch.forEach((e, i) => { try { const { hash: _h, salt: _s, ...u } = JSON.parse(rows[i]); hashes.users[e] = JSON.stringify(u); } catch {} });
  await Promise.all(batch.flatMap((e) => BACKUP_PERSON.map(async (k) => { const h = await hgetall(`${k}:${e}`); if (Object.keys(h).length) hashes[`${k}:${e}`] = h; })));
  return { hashes, next: offset + STEP < emails.length ? offset + STEP : null, people: emails.length };
}
const sameSecret = (a, b) => { const h = (v) => crypto.createHash('sha256').update(String(v || '')).digest(); return !!b && crypto.timingSafeEqual(h(a), h(b)); };

// The next Book Club session for one track, from the Book Club site (kept 10 minutes)
async function nextClub(track) {
  const url = process.env.BOOKCLUB_URL;
  if (!url) return null;
  const key = `cache:bcnext:${track}`, kept = await redis('GET', key);
  let s = kept ? JSON.parse(kept) : undefined, keep = 600;
  if (s === undefined) {
    try {
      const r = await fetch(`${url}?track=${track}`, { redirect: 'follow', signal: AbortSignal.timeout(8000) });
      const j = await r.json(), x = (j.sessions || []).find((v) => v.session === j.activeSession);
      s = x && DATE_RE.test(x.date || '') ? { track, number: x.number, title: str(x.title, 200), author: str(x.author, 120), reading: [x.chapter, x.pages && `p. ${x.pages}`].filter(Boolean).join(', ').slice(0, 120), date: x.date, time: str(x.time, 60), location: str(x.location, 120) } : null;
    } catch { s = null; keep = 60; }          // no answer: try again in a minute
    await redis('SET', key, JSON.stringify(s), 'EX', keep);
  }
  return s && s.date >= localDay() ? s : null;
}
const REQUEST_STATUS = ['open', 'planned', 'added', 'declined'];
const titleKey = (t) => String(t || '').toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{M}\p{N}]+/gu, '');

// ---------- Books that came back in Koha (sent by koha/koha-sync.py). They only fill in the form on Admin -> Library Books; points still need a checked answer sheet.
// Redis hash "koha": loan number -> { e: school email, n: name, t: title, due, d: day it came back, x: 1 = checked or hidden } ----------
const readLoans = (raw) => Object.entries(raw).map(([id, x]) => { try { return { id, ...JSON.parse(x) }; } catch { return null; } }).filter(Boolean);
// Redis hash "kohagift": loan number -> { e: school email, n: name, t: title, d: day } = waits for an account or for an admin, { d, x: 1 } = points given
async function giftBooks(list, email, by) {
  const books = parseLib(await redis('HGET', 'library', email)), have = new Set(Object.values(books).map((x) => titleKey(x.t)));
  delete books.early;                               // v23 and v24 gave 300 for a person, now it is for each book
  let n = 0;
  for (const x of list) {
    const k = titleKey(x.t);
    if (k && have.has(k)) continue;                 // the same book two times gives points once
    have.add(k); n++;
    books[`g${x.id}`] = { t: x.t || 'Library book', s: EARLY.PTS, late: false, p: EARLY.PTS, d: x.d, by, g: 1 };
  }
  await redis('HSET', 'library', email, JSON.stringify(books));
  await redis('HSET', 'kohagift', ...list.flatMap((x) => [x.id, JSON.stringify({ d: x.d, x: 1 })]));
  if (n) await log(email, `Library books returned before the answer sheets: ${n} x ${EARLY.PTS} points (${by})`, '');
  return n;
}
// Gives the points to everyone who is found without doubt: by email, or by a name that only one account has. The rest waits.
// One line for each person whose books wait. Hash "kohaedit": "email|name in Koha" -> { n: corrected name, k: kind, h: hidden on the leaderboard }
function waitingPeople(raw, editsRaw, users) {
  const match = matcher(users), groups = new Map();
  for (const x of readLoans(raw)) {
    if (x.x) continue;
    const id = `${x.e}|${x.n}`;
    let g = groups.get(id);
    if (!g) {
      let ed = {}; try { ed = JSON.parse(editsRaw[id] || '{}'); } catch { /* no change */ }
      const koha = ed.n || x.n;
      g = { id, ids: [], books: [], email: x.e, koha, kind: KINDS[ed.k] ? ed.k : kindOf(x.e), hide: ed.h === undefined ? notPerson(x.e, koha) : !!ed.h, ...match(x.e, koha) };
      groups.set(id, g);
    }
    g.ids.push(x.id); g.books.push({ t: x.t, d: x.d });
  }
  for (const g of groups.values()) { g.count = g.ids.length; g.give = new Set(g.books.map((b, i) => titleKey(b.t) || i)).size; }      // the same book two times counts once
  return [...groups.values()];
}
// Prepared list for the leaderboard: only names and numbers of books, never titles or emails. Empty until an admin turns it on
async function makeBoard() {
  const [raw, edits, users, show] = await Promise.all([hgetall('kohagift'), hgetall('kohaedit'), hgetall('users'), redis('HGET', 'settings', 'oldReaders')]);
  const max = show === 'all' ? 5000 : Number(show) || 0;
  const list = max ? waitingPeople(raw, edits, parseUsers(users)).filter((g) => !g.hide && !g.to && g.koha).sort((a, b) => b.give - a.give || a.koha.localeCompare(b.koha)).slice(0, max).map((g) => ({ n: g.koha, k: g.kind, c: g.give })) : [];
  await redis('SET', 'koha:board', JSON.stringify(list));
}
async function settleGifts(users, by, pick = (x, m) => m.how === 'email' || m.how === 'name') {
  const [raw, edits] = await Promise.all([hgetall('kohagift'), hgetall('kohaedit')]), byMail = new Map(), byId = new Map(readLoans(raw).map((x) => [x.id, x]));
  const people = waitingPeople(raw, edits, users), wait = people.flatMap((g) => g.ids);
  for (const g of people) for (const id of g.ids) if (g.to && pick(byId.get(id), g)) byMail.set(g.to, [...(byMail.get(g.to) || []), byId.get(id)]);
  let given = 0, done = 0;
  for (const [email, list] of byMail) { given += await giftBooks(list, email, by); done += list.length; await refreshScore(users.find((u) => u.email === email)); }
  await makeBoard();
  return { given, waiting: wait.length - done };
}
// When EARLY.PTS changes (300 -> 1000 on 30 December 2026), books that already have points get the new number
async function updateGifts(users) {
  for (const [email, raw] of Object.entries(await hgetall('library'))) {
    const books = parseLib(raw), old = Object.values(books).filter((x) => x?.g && x.p !== EARLY.PTS);
    if (!old.length) continue;
    for (const x of old) x.p = x.s = EARLY.PTS;
    await redis('HSET', 'library', email, JSON.stringify(books));
    const u = users.find((v) => v.email === email);
    if (u) await refreshScore(u);
    await log(email, `Library books returned before 2027 now give ${EARLY.PTS} points: ${old.length} books`, '');
  }
}
async function saveLoans(rows) {
  const have = new Map(readLoans(await hgetall('koha')).map((x) => [x.id, x])), cmds = [], old = new Date(Date.now() - 120 * 86400000).toISOString().slice(0, 10);
  // Returns up to EARLY.TO have no answer sheet: they give points by themselves
  const users = parseUsers(await hgetall('users'));
  const gifts = new Map(readLoans(await hgetall('kohagift')).map((x) => [x.id, x])), older = new Date(Date.now() - 365 * 86400000).toISOString().slice(0, 10);
  let added = 0;
  for (const row of rows) {
    const [id, mail, title, due, day, borrower, name] = (Array.isArray(row) ? row : []).map((v) => String(v ?? '').trim()), email = String(mail || '').toLowerCase(), was = have.get(id);
    if (!/^\d{1,12}$/.test(id || '') || !DATE_RE.test(day || '') || (day > EARLY.TO && (day < old || was?.x))) continue;
    const x = { e: /^[^\s@|]{1,64}@[^\s@|]+$/.test(email) && email.endsWith(`@${DOMAIN}`) ? email : '', n: str(name, 80), t: str(title, 200), due: DATE_RE.test(due || '') ? due : '', d: day };
    if (day <= EARLY.TO) {
      if (was) cmds.push(['HDEL', 'koha', id]);
      const g = gifts.get(id), y = { e: x.e, n: x.n || (!x.e && /^\d{1,12}$/.test(borrower || '') ? `Library number ${borrower}` : ''), t: x.t, d: day, a: g?.a || localDay() };
      if (!g?.x && (y.e || y.n) && !(g && g.e === y.e && g.n === y.n && g.t === y.t && g.d === day)) cmds.push(['HSET', 'kohagift', id, JSON.stringify(y)]);
      continue;
    }
    if (!was) added++; else if (was.e === x.e && was.n === x.n && was.t === x.t && was.due === x.due && was.d === x.d) continue;
    cmds.push(['HSET', 'koha', id, JSON.stringify(x)]);
  }
  for (const x of gifts.values()) if (!x.x && (x.a || x.d) < older) cmds.push(['HDEL', 'kohagift', x.id]);
  cmds.push(['DEL', 'kohaold', 'kohaolder']);                    // from v23 and v24
  for (const x of have.values()) if (x.d < old) cmds.push(['HDEL', 'koha', x.id]);
  for (let i = 0; i < cmds.length; i += 100) await pipeline(cmds.slice(i, i + 100));
  await redis('SET', 'koha:last', String(Date.now()));
  await updateGifts(users);
  return { added, ...(await settleGifts(users, 'from Koha')) };
}

// ---------- Handler ----------
export default async function handler(req, res) {
  // Daily Book Club import, called by the Vercel cron in vercel.json (Vercel sends "Bearer CRON_SECRET")
  if (req.method === 'GET' && String(req.query?.cron || '') === 'bookclub') {
    if (!process.env.CRON_SECRET || req.headers.authorization !== `Bearer ${process.env.CRON_SECRET}`) return res.status(401).json({ error: 'Not allowed' });
    try { return res.json(await importBookClub('daily import')); } catch { return res.status(500).json({ error: 'Import failed' }); }
  }
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  if (!REDIS_URL || !REDIS_TOKEN || !SECRET) return res.status(500).json({ error: 'Server not configured (Redis or AUTH_SECRET missing)' });
  const fail = (code, error) => res.status(code).json({ error });

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
    const { action } = body;

    // ----- Book Club dashboard -> portal: sent by the Book Club Apps Script right after an organiser confirms attendance -----
    if (action === 'bcPush') {
      const want = process.env.BOOKCLUB_KEY, ip = clientIp(req);
      if (!want) return fail(503, 'BOOKCLUB_KEY is not set in the portal (Vercel).');
      if (await overLimit(`rl:bcpush:${ip}`, LIMITS.ipFails)) return tooMany(res);
      const h = (v) => crypto.createHash('sha256').update(String(v || '')).digest();
      if (!crypto.timingSafeEqual(h(body.key), h(want))) { await bump(`rl:bcpush:${ip}`, LIMITS.window); return fail(401, 'BOOKCLUB_KEY in Vercel is not the same as ADMIN_KEY in the Book Club script.'); }
      if (!['student', 'staff'].includes(body.track) || !Array.isArray(body.sessions) || !Array.isArray(body.checkins)) return fail(400, 'Bad Book Club data.');
      const r = await applyBookClub({ track: body.track, at: Math.min(Number(body.at) || Date.now(), Date.now()), sessions: body.sessions.slice(0, 500), checkins: body.checkins.slice(0, 20000), by: 'Book Club dashboard' });
      await redis('DEL', `cache:bcnext:${body.track}`);          // a new or changed session shows on the home page at once
      return res.json({ ok: true, points: CH.BOOK_CLUB_PTS, ...r });
    }

    // ----- Koha -> portal: books that came back (needs KOHA_KEY) -----
    if (action === 'kohaPush') {
      const ip = clientIp(req);
      if (!process.env.KOHA_KEY) return fail(503, 'KOHA_KEY is not set in the portal (Vercel).');
      if (await overLimit(`rl:koha:${ip}`, LIMITS.ipFails)) return tooMany(res);
      if (!sameSecret(body.key, process.env.KOHA_KEY)) { await bump(`rl:koha:${ip}`, LIMITS.window); return fail(401, 'KOHA_KEY in Vercel is not the same as on this computer.'); }
      if (!Array.isArray(body.rows) || body.rows.length > 1000) return fail(400, 'Send up to 1000 books at a time.');
      return res.json({ ok: true, ...(await saveLoans(body.rows)) });
    }

    // ----- weekly backup, asked for by the Backup Apps Script (needs BACKUP_KEY) -----
    if (action === 'backupAuto') {
      const ip = clientIp(req);
      if (!process.env.BACKUP_KEY) return fail(503, 'BACKUP_KEY is not set in the portal (Vercel).');
      if (await overLimit(`rl:backup:${ip}`, LIMITS.ipFails)) return tooMany(res);
      if (!sameSecret(body.key, process.env.BACKUP_KEY)) { await bump(`rl:backup:${ip}`, LIMITS.window); return fail(401, 'Wrong BACKUP_KEY.'); }
      return res.json(await backupPart(Math.max(0, parseInt(body.offset, 10) || 0)));
    }

    // ----- create an account: the person first proves the school email is theirs with Google sign-in -----
    if (action === 'register') {
      const ip = clientIp(req);
      if (await overLimit(`rl:reg:${ip}`, LIMITS.ipRegister)) return tooMany(res);
      await bump(`rl:reg:${ip}`, LIMITS.registerWindow);
      const g = await verifyGoogle(body.credential);
      const email = g.email;
      const name = String(body.name || '').trim().slice(0, 60) || g.name || email.split('@')[0];
      const pw = String(body.password || '');
      const type = TYPES.includes(body.type) ? body.type : 'student';
      if (pw.length < MIN_PASSWORD) return fail(400, `Password must be at least ${MIN_PASSWORD} characters.`);
      if ((await redis('HGET', 'users', email)) || (await restoreUser(email))) return fail(409, 'Account already exists. Please sign in (you can use "Sign in with Google").');
      const salt = crypto.randomBytes(16).toString('hex');
      const user = {
        name, email, salt, hash: hashPw(pw, salt), registeredAt: new Date().toISOString().slice(0, 10), verified: true, tv: 0, type,
        cohort: type === 'student' ? cleanCohort(body.cohort) : '', department: type === 'staff' ? str(body.department, 80) : '',
      };
      await redis('HSET', 'users', email, JSON.stringify(user));
      await settleGifts([user], 'new account', (x, m) => m.how === 'email');      // never by name here: people type their own name
      await refreshScore(user);
      try { await claimBookClub(user); } catch (e) { console.error('book club claim', e); }
      await log(email, `Registered ${type} account`, 'Account Setup');
      return res.json({ token: makeToken(user), user: publicUser(user) });
    }
    if (action === 'login') {
      const email = String(body.email || '').toLowerCase().trim().slice(0, 100);
      const ip = clientIp(req);
      if (await overLimit(`rl:ip:${ip}`, LIMITS.ipFails) || await overLimit(`rl:em:${email}`, LIMITS.emailFails)) return tooMany(res);
      const raw = await redis('HGET', 'users', email);
      const user = raw ? JSON.parse(raw) : null;
      if (!user || !pwMatches(user, body.password)) {
        await Promise.all([bump(`rl:ip:${ip}`, LIMITS.window), bump(`rl:em:${email}`, LIMITS.window)]);
        return fail(401, 'Wrong email or password. No account yet? Use "Sign up with Google".');
      }
      await redis('DEL', `rl:em:${email}`);
      user.lastLogin = new Date().toISOString(); user.loginCount = (user.loginCount || 0) + 1;
      await redis('HSET', 'users', email, JSON.stringify(user));
      await log(email, 'Signed in', 'Portal Session');
      return res.json({ token: makeToken(user), user: publicUser(user) });
    }
    // Sign in with Google. If the account was made before email checks existed and was never verified, the real owner takes it back:
    // other sessions are signed out and they choose a new password.
    if (action === 'googleLogin') {
      const ip = clientIp(req);
      if (await overLimit(`rl:ip:${ip}`, LIMITS.ipFails)) return tooMany(res);
      const g = await verifyGoogle(body.credential);
      let raw = await redis('HGET', 'users', g.email);
      if (!raw && (await restoreUser(g.email))) raw = await redis('HGET', 'users', g.email);      // removed less than 30 days ago: welcome back
      if (!raw) return res.json({ needRegister: true, email: g.email, name: g.name });
      const user = JSON.parse(raw);
      if (!user.verified) { user.verified = true; user.tv = (user.tv || 0) + 1; user.mustChange = true; await log(g.email, 'Verified email with Google (other sessions signed out)', 'Account Security'); }
      user.lastLogin = new Date().toISOString(); user.loginCount = (user.loginCount || 0) + 1; user.googleAt = Date.now();
      await redis('HSET', 'users', g.email, JSON.stringify(user));
      await log(g.email, 'Signed in with Google', 'Portal Session');
      return res.json({ token: makeToken(user), user: publicUser(user) });
    }

    // ----- session required below -----
    const session = readToken(req);
    if (!session) return fail(401, 'Please sign in.');
    const me = session.email;
    const rawMe = await redis('HGET', 'users', me);
    if (!rawMe) return fail(401, 'Account no longer exists.');
    const user = JSON.parse(rawMe);
    if ((user.tv || 0) !== session.tv) return fail(401, 'Your session has ended. Please sign in again.');
    const admin = isAdminEmail(me);
    const getProg = async (email, bookId) => { const r = await redis('HGET', `progress:${email}`, bookId); return r ? JSON.parse(r) : null; };
    const bookIdOf = () => String(body.bookId || '').slice(0, 100);

    if (action === 'init') {
      await redis('HSET', 'seen', me, Date.now());
      if (admin && !(await redis('HGET', 'scores', me))) await refreshScore(user);   // library admins take part as staff: count what they read before
      const [views, prog, lb, metaRaw, catRaw, challenge, terms, advRaw, photo] = await Promise.all([hgetall('views'), hgetall(`progress:${me}`), Promise.resolve([]), hgetall('meta'), redis('HGET', 'settings', 'categories'), fullChallenge(user), getTerms(), redis('HGET', 'settings', 'advisors'), user.photoV ? redis('HGET', 'photos', me) : null]);
      const progress = {}, viewsNum = {}, meta = {};
      for (const [k, v] of Object.entries(metaRaw)) { try { meta[k] = JSON.parse(v); } catch {} }
      for (const [k, v] of Object.entries(prog)) progress[k] = JSON.parse(v);
      for (const [k, v] of Object.entries(views)) viewsNum[k] = Number(v);
      let categories = null; try { categories = catRaw ? JSON.parse(catRaw) : null; } catch {}
      let advisors = null; try { advisors = advRaw ? JSON.parse(advRaw) : null; } catch {}
      const links = Object.values(await hgetall('maglinks')).map((x) => { try { return JSON.parse(x); } catch { return null; } }).filter(Boolean);
      const saved = await hgetall(`saved:${me}`);
      const newBooks = Object.fromEntries(Object.entries(await hgetall('newbooks')).map(([k, v]) => [k, Number(v)]).sort((a, b) => b[1] - a[1]).slice(0, 200));
      const week = await Promise.all([...Array(7)].map((_, i) => hgetall(`vw:${localDay(Date.now() - i * 86400000)}`).catch(() => ({}))));
      const weekViews = {};
      week.forEach((d) => { for (const [k, v] of Object.entries(d || {})) weekViews[k] = (weekViews[k] || 0) + Number(v); });
      return res.json({ user: publicUser(user), photo: photo || '', views: viewsNum, newBooks, weekViews, links, saved: Object.keys(saved).sort((a, b) => saved[b] - saved[a]), progress, leaderboard: lb, meta, categories, advisors, challenge, terms });
    }

    if (action === 'open') {
      const bookId = bookIdOf(); if (!bookId) return fail(400, 'bookId required');
      const p = (await getProg(me, bookId)) || { seconds: 0, isFinished: false, opens: 0 };
      const views = p.viewDay === localDay()                            // one view per person per book per day
        ? Number(await redis('HGET', 'views', bookId)) || 0
        : await redis('HINCRBY', 'views', bookId, 1);
      if (p.viewDay !== localDay()) pipeline([['HINCRBY', `vw:${localDay()}`, bookId, 1], ['EXPIRE', `vw:${localDay()}`, 60 * 60 * 24 * 9]]).catch(() => {});   // views per day, for "Trending this week"
      p.viewDay = localDay();
      const firstOpen = (p.opens || 0) === 0;
      p.opens = (p.opens || 0) + 1; p.lastBeat = Date.now(); p.lastRead = new Date().toISOString();
      const dayNow = localDay();
      const newDay = p.activeDay !== dayNow; p.activeDay = dayNow;
      await redis('HSET', `progress:${me}`, bookId, JSON.stringify(p));
      if (firstOpen) await stInc('readers', bookId, 1);
      if (newDay) await touchActive(me);
      await log(me, 'Opened book', String(body.title || bookId).slice(0, 120));
      return res.json({ views, progress: p });
    }

    // The reader sends the ACTIVE seconds it counted (tab visible + interaction in the last 90 s). The server never credits
    // more than the real time since the previous beat, and the per-book daily limit still applies.
    if (action === 'heartbeat') {
      const bookId = bookIdOf();
      const p = await getProg(me, bookId);
      if (!p) return fail(400, 'Open the book first.');
      const now = Date.now();
      const gap = (now - (p.lastBeat || 0)) / 1000;
      const reported = Math.max(0, Math.min(70, Math.floor(Number(body.active) || 0)));
      const today = localDay();                                         // the 3-hour limit resets at midnight Cambodia time
      if (p.dayKey !== today) { p.dayKey = today; p.daySeconds = 0; }
      let credited = p.lastBeat ? Math.min(reported, Math.floor(gap) + 2) : 0;
      credited = Math.max(0, Math.min(credited, DAY_CAP_SECONDS - (p.daySeconds || 0)));
      p.seconds = (p.seconds || 0) + credited; p.daySeconds = (p.daySeconds || 0) + credited;
      p.lastBeat = now; p.lastRead = new Date().toISOString();
      const dayNow = localDay();
      const newDay = p.activeDay !== dayNow; p.activeDay = dayNow;
      await redis('HSET', `progress:${me}`, bookId, JSON.stringify(p));
      if (newDay) await touchActive(me);
      if (credited) { await stInc('seconds', bookId, credited); await redis('HINCRBY', 'daily', dayNow, credited); }
      // Reading Challenge
      const d = await getDay(me, dayNow);
      const before = evalDay(d).pts, readyBefore = d.ready;
      if (credited) d.books[bookId] = (d.books[bookId] || 0) + credited;
      const ev = evalDay(d);
      if (!d.baseDone && !d.ready) { const t = qaTrackFor(d, ev, 'auto'); if (t) d.ready = t; }
      if (credited || d.ready !== readyBefore) await saveDay(me, d);
      if (ev.pts !== before) await refreshScore(user);            // overtime points changed
      return res.json({ seconds: Math.floor(p.seconds || 0), challenge: dayState(user, d) });
    }

    // ----- Reading Challenge actions -----
    if (action === 'challenge') return res.json({ challenge: await fullChallenge(user) });
    if (action === 'setMode') {
      const m = String(body.mode || '');
      if (!['auto', 'reader', 'researcher'].includes(m)) return fail(400, 'Unknown mode.');
      user.mode = m; await redis('HSET', 'users', me, JSON.stringify(user));
      return res.json({ challenge: await fullChallenge(user), user: publicUser(user) });
    }
    // The quick check that unlocks the 100 base points
    if (action === 'challengeQa') {
      const today = localDay();
      const d = await getDay(me, today);
      if (d.baseDone) return fail(409, "Today's goal is already complete.");
      const ev = evalDay(d), mode = user.mode || 'auto';
      const open = []; if (ev.readerReady && mode !== 'researcher') open.push('reader'); if (ev.researcherReady && mode !== 'reader') open.push('researcher');
      if (!open.length) return fail(400, "Keep reading: the quick check opens when you reach today's target.");
      const track = open.includes(body.track) ? body.track : qaTrackFor(d, ev, mode);
      const a = body.answers && typeof body.answers === 'object' ? body.answers : {};
      let text, qa;
      if (track === 'reader') {
        text = str(a.idea, 1000);
        if (text.length < CH.READER_IDEA_MIN || grams(text).size < 12) return fail(400, `Write at least ${CH.READER_IDEA_MIN} characters about one key idea from the book.`);
        qa = { track, idea: text, bookId: ev.bestBookId };
      } else {
        const qualified = new Set(ev.qual.map(([id]) => id));
        const sources = [...new Set((Array.isArray(a.sources) ? a.sources : []).map((x) => str(x, 100)))];
        if (sources.length !== 2 || !sources.every((x) => qualified.has(x))) return fail(400, "Choose 2 different books you used today (books you read for at least 2 active minutes).");
        text = str(a.found, 1000);
        if (text.length < CH.RESEARCH_FOUND_MIN || grams(text).size < 15) return fail(400, `Write at least ${CH.RESEARCH_FOUND_MIN} characters about what you found.`);
        qa = { track, sources, found: text };
      }
      const prevDays = Object.values(await hgetall(`day:${me}`)).map((r) => { try { return JSON.parse(r); } catch { return null; } }).filter((x) => x && x.qa).sort((x, y) => y.date.localeCompare(x.date)).slice(0, 60);
      const mine = grams(text);
      for (const o of prevDays) { const t = o.qa.idea || o.qa.found || ''; if (t && jaccard(mine, grams(t)) > 0.7) return fail(400, 'This is almost the same as an earlier answer. Write something new about what you read today.'); }
      d.baseDone = true; d.track = track; d.qa = { ...qa, at: new Date().toISOString() };
      await saveDay(me, d);
      await pipeline([['HSET', 'dailyqa', `${today}|${me}`, JSON.stringify(dailyRow(d))], ['HINCRBY', 'qanews', 'n', 1]]);
      await refreshScore(user);
      await log(me, `Reading Challenge: ${track} goal complete (+${CH.BASE_PTS})`, 'Daily goal');
      return res.json({ challenge: await fullChallenge(user), earned: CH.BASE_PTS });
    }
    // Admin sets the list of terms: [{ id?, name, start, end }]. Run rebuildChallenge afterwards.
    if (action === 'setTerms') {
      if (!admin) return fail(403, 'Admins only.');
      if (!Array.isArray(body.terms) || body.terms.length > 40) return fail(400, 'Send a list of up to 40 terms.');
      const used = new Set(), terms = [];
      for (const [i, t] of body.terms.entries()) {
        const name = str(t && t.name, 40), start = str(t && t.start, 10), end = str(t && t.end, 10);
        if (!name) return fail(400, `Term ${i + 1}: enter a name.`);
        if (!DATE_RE.test(start) || !DATE_RE.test(end)) return fail(400, `"${name}": enter a first day and a last day.`);
        if (end < start) return fail(400, `"${name}": the last day is before the first day.`);
        let id = /^t[a-z0-9]{2,20}$/.test(String(t.id || '')) ? String(t.id) : '';
        while (!id || used.has(id)) id = 't' + crypto.randomBytes(5).toString('hex');
        used.add(id); terms.push({ id, name, start, end });
      }
      const year = (t) => dayDiff(t.start, t.end) > 300;                             // a whole year (2027) stands before its terms
      terms.sort((a, b) => (year(a) || year(b) ? year(b) - year(a) : 0) || a.start.localeCompare(b.start) || b.end.localeCompare(a.end));
      await redis('HSET', 'settings', 'terms', JSON.stringify(terms));
      await log(me, 'Updated the terms', terms.map((t) => `${t.name} ${t.start}..${t.end}`).join(', ').slice(0, 300) || '(none)');
      return res.json({ terms });
    }
    // ----- Library books: the score of a paper answer sheet. Redis hash "library": email -> books. People without an account are kept too,
    // so their points are ready when they register (refreshScore reads this hash). -----
    if (['libList', 'libSave', 'libDelete', 'libHide', 'libEarly', 'libName', 'libShow'].includes(action)) {
      if (!admin) return fail(403, 'Admins only.');
      const hideLoans = async (ids) => {            // checked, or no answer sheet: the book leaves the list and stays away
        const list = ids.map(String).filter((x) => /^\d{1,12}$/.test(x)).slice(0, 1000), raws = list.length ? await redis('HMGET', 'koha', ...list) : [];
        const cmds = list.flatMap((id, i) => { try { return raws[i] ? [['HSET', 'koha', id, JSON.stringify({ ...JSON.parse(raws[i]), e: '', n: '', t: '', x: 1 })]] : []; } catch { return []; } });
        for (let i = 0; i < cmds.length; i += 100) await pipeline(cmds.slice(i, i + 100));
      };
      if (action === 'libHide') await hideLoans(Array.isArray(body.ids) ? body.ids : []);
      if (action === 'libName') {                  // correct the name of a reader without an account, or hide this person on the leaderboard
        const id = str(body.id, 200), name = str(body.name, 80);
        if (!id.includes('|') || !name) return fail(400, 'Type a name.');
        if (!KINDS[body.kind]) return fail(400, 'Choose Senior, Student, Staff or Reader.');
        await redis('HSET', 'kohaedit', id, JSON.stringify({ n: name, k: body.kind, h: body.hide ? 1 : 0 }));
        await makeBoard();
      }
      if (action === 'libShow') {
        const show = ['0', '20', '50', 'all'].includes(String(body.show)) ? String(body.show) : '0';
        await redis('HSET', 'settings', 'oldReaders', show);
        await makeBoard();
        await log(me, 'Library readers without an account on the leaderboard', show === '0' ? 'off' : show);
      }
      if (action === 'libEarly') {                 // an admin looked at the email and the name, and agrees
        const ids = new Set(Array.isArray(body.ids) ? body.ids.map(String) : []);
        await settleGifts(parseUsers(await hgetall('users')), me, (x) => ids.has(x.id));
      }
      if (['libSave', 'libDelete'].includes(action)) {
        const email = str(body.email, 120).toLowerCase(), books = parseLib(await redis('HGET', 'library', email));
        let what = '';
        if (action === 'libSave') {
          const title = str(body.title, 200), date = str(body.date, 10), score = Number(body.score), late = body.late === true;
          if (email === me) return fail(403, 'You cannot score your own answer sheet. Ask another admin.');
          if (!/^[^\s@|]{1,64}@[^\s@|]+$/.test(email) || !email.endsWith(`@${DOMAIN}`)) return fail(400, `Use the school email (name@${DOMAIN}).`);
          if (!titleKey(title)) return fail(400, 'Write the book title.');
          if (!DATE_RE.test(date) || Number.isNaN(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date || date > localDay()) return fail(400, 'Choose the day the book came back. It cannot be in the future.');
          if (!Number.isInteger(score) || score < LIB.STEP || score > LIB.MAX || score % LIB.STEP) return fail(400, `The score must be from ${LIB.STEP} to ${LIB.MAX}.`);
          const all = Object.values(books);
          if (all.some((x) => titleKey(x.t) === titleKey(title))) return fail(409, 'This person already has points for this book.');
          if (all.filter((x) => !x.g && !x.o && x.d.slice(0, 7) === date.slice(0, 7)).length >= LIB.MAX_MONTH) return fail(409, `This person already has points for ${LIB.MAX_MONTH} books in this month.`);
          const p = libPoints(score, late);
          books[crypto.randomBytes(5).toString('hex')] = { t: title, s: score, late, p, d: date, by: me };
          what = `Library book checked by ${me}: +${p}`;
        } else {
          const x = books[body.id];
          if (!x) return fail(404, 'This book was already removed.');
          delete books[body.id]; what = `Library book points taken back by ${me}: -${x.p}`; body.title = x.t;
        }
        if (Object.keys(books).length) await redis('HSET', 'library', email, JSON.stringify(books)); else await redis('HDEL', 'library', email);
        const u = await redis('HGET', 'users', email);
        if (u) await refreshScore(JSON.parse(u));
        if (action === 'libSave' && body.loan) await hideLoans([body.loan]);
        await log(email, what, str(body.title, 200));
      }
      const [all, users, koha, last, old, edits, show] = await Promise.all([hgetall('library'), hgetall('users'), hgetall('koha'), redis('GET', 'koha:last'), hgetall('kohagift'), hgetall('kohaedit'), redis('HGET', 'settings', 'oldReaders')]);
      const people = parseUsers(users).map((u) => ({ email: u.email, name: u.name, type: userType(u) })), names = new Map(people.map((p) => [p.email, p.name]));
      const books = Object.entries(all).flatMap(([email, raw]) => Object.entries(parseLib(raw)).map(([id, x]) => ({ id, email, name: names.get(email) || '', title: x.t, score: x.s, late: !!x.late, points: x.p, date: x.d, gift: !!x.g, ebook: !!x.o }))).sort((a, b) => b.date.localeCompare(a.date) || a.email.localeCompare(b.email));
      const loans = readLoans(koha).filter((x) => !x.x && x.d > EARLY.TO).map((x) => ({ id: x.id, email: x.e, koha: x.n || '', title: x.t, due: x.due, date: x.d, late: !!x.due && x.d > x.due })).sort((a, b) => b.date.localeCompare(a.date) || Number(b.id) - Number(a.id));
      const match = matcher(people);
      const early = waitingPeople(old, edits, people).map((x) => ({ ...x, books: x.books.sort((a, b) => b.d.localeCompare(a.d)), name: names.get(x.to) || '' })).sort((a, b) => !!b.to - !!a.to || b.count - a.count || (a.koha || a.email).localeCompare(b.koha || b.email));
      for (const x of loans) { Object.assign(x, match(x.email, x.koha)); x.name = names.get(x.to) || ''; }
      return res.json({ books, people, loans, early, oldReaders: show || '0', kohaLast: Number(last) || 0 });
    }
    // ----- Book Club (in-person sessions): an admin records who attended; each session = CH.BOOK_CLUB_PTS on Overall -----
    if (action === 'bcSessions') {
      if (!admin) return fail(403, 'Admins only.');
      const raw = await hgetall('bookclub');
      const sessions = Object.values(raw).map((x) => { try { return JSON.parse(x); } catch { return null; } }).filter(Boolean).sort((a, b) => b.date.localeCompare(a.date) || b.at - a.at);
      return res.json({ sessions, points: CH.BOOK_CLUB_PTS });
    }
    if (action === 'bcSave') {
      if (!admin) return fail(403, 'Admins only.');
      const date = str(body.date, 10), title = str(body.title, 120), note = str(body.note, 200);
      if (!DATE_RE.test(date)) return fail(400, 'Choose the date of the session.');
      if (date > localDay()) return fail(400, 'The date cannot be in the future.');
      if (!title) return fail(400, 'Enter the book or topic of the session.');
      const wanted = [...new Set((Array.isArray(body.attendees) ? body.attendees : []).map((e) => String(e || '').trim().toLowerCase()).filter(Boolean))].slice(0, 500);
      const usersRaw = await hgetall('users');
      const unknown = wanted.filter((e) => !usersRaw[e]);
      const attendees = wanted.filter((e) => usersRaw[e]);
      const id = /^bc[a-z0-9]{6,20}$/.test(String(body.id || '')) ? String(body.id) : '';
      if (id && !(await redis('HEXISTS', 'bookclub', id))) return fail(404, 'Session not found.');
      const { session } = await saveBcSession({ id, date, title, note, attendees, usersRaw, by: me });
      await log(me, `Book Club session saved: ${attendees.length} attended`, `${date} ${title}`);
      return res.json({ session, unknown });
    }
    // ----- Magazine links: the library adds a link (title + web address); students click to open the source -----
    if (action === 'linkSave') {
      if (!admin) return fail(403, 'Admins only.');
      const title = str(body.title, 160), magazine = str(body.magazine, 60) || 'Magazines', note = str(body.note, 300);
      let url = str(body.url, 1000);
      if (url && !/^[a-z][a-z0-9+.-]*:/i.test(url)) url = 'https://' + url;
      let u = null; try { u = new URL(url); } catch {}
      if (!u || !/^https?:$/.test(u.protocol) || !u.hostname.includes('.')) return fail(400, 'Enter a full web address, like https://www.technologyreview.com/...');
      if (!title) return fail(400, 'Enter a title.');
      const id = /^ln[a-f0-9]{10}$/.test(String(body.id || '')) ? String(body.id) : 'ln' + crypto.randomBytes(5).toString('hex');
      const old = JSON.parse((await redis('HGET', 'maglinks', id)) || 'null');
      const link = { id, title, url: u.href, magazine, note, by: me, at: old?.at || Date.now(), updated: Date.now() };
      await redis('HSET', 'maglinks', id, JSON.stringify(link));
      await log(me, old ? 'Magazine link edited' : 'Magazine link added', title);
      return res.json({ link });
    }
    if (action === 'linkDelete') {
      if (!admin) return fail(403, 'Admins only.');
      const id = String(body.id || '');
      const old = JSON.parse((await redis('HGET', 'maglinks', id)) || 'null');
      if (!old) return fail(404, 'Link not found.');
      await redis('HDEL', 'maglinks', id);
      await log(me, 'Magazine link deleted', old.title);
      return res.json({ ok: true });
    }
    if (action === 'bcImport') {
      if (!admin) return fail(403, 'Admins only.');
      const r = await importBookClub(me);
      return r.error ? fail(400, r.error) : res.json(r);
    }
    if (action === 'bcDelete') {
      if (!admin) return fail(403, 'Admins only.');
      const id = String(body.id || '');
      const old = JSON.parse((await redis('HGET', 'bookclub', id)) || 'null');
      if (!old) return fail(404, 'Session not found.');
      await pipeline([['HDEL', 'bookclub', id], ...old.attendees.map((e) => ['HDEL', `bc:${e}`, id])]);
      const usersRaw = await hgetall('users');
      await Promise.all(old.attendees.filter((e) => usersRaw[e]).map((e) => refreshScore(JSON.parse(usersRaw[e]))));
      await log(me, 'Book Club session deleted', `${old.date} ${old.title}`);
      return res.json({ ok: true });
    }
    // Recalculate everyone's challenge totals (run after changing the terms)
    if (action === 'rebuildChallenge') {
      if (!admin) return fail(403, 'Admins only.');
      const offset = Math.max(0, parseInt(body.offset, 10) || 0), CHK = 25;
      const emails = ((await redis('HKEYS', 'users')) || []).sort();
      await Promise.all(emails.slice(offset, offset + CHK).map(async (e) => { const raw = await redis('HGET', 'users', e); if (raw) await refreshScore(JSON.parse(raw)); }));
      return res.json({ done: offset + CHK >= emails.length, next: offset + CHK, total: emails.length });
    }

    // Remember the real page the student reached (sent by the in-site PDF reader), so Resume opens there.
    if (action === 'page') {
      const bookId = bookIdOf();
      const p = await getProg(me, bookId);
      if (!p) return fail(400, 'Open the book first.');
      const total = Math.floor(Number(body.total)), page = Math.floor(Number(body.page));
      if (!(total >= 1 && total <= 20000 && page >= 1 && page <= total)) return fail(400, 'Invalid page.');
      p.page = page; p.totalPages = total; p.lastRead = new Date().toISOString();
      await redis('HSET', `progress:${me}`, bookId, JSON.stringify(p));
      return res.json({ progress: p });
    }

    // Finish a book = submit the 10 written answers (needs minimum reading time).
    if (action === 'finish') {
      const bookId = bookIdOf();
      const p = await getProg(me, bookId);
      if (!p) return fail(400, 'Open the book first.');
      if (p.isFinished) return fail(409, 'You already completed this book.');
      if ((p.seconds || 0) < MIN_READ_SECONDS)
        return fail(400, `Read at least ${MIN_READ_SECONDS / 60} minutes first (you have ${Math.floor((p.seconds || 0) / 60)} min).`);
      const answers = Array.isArray(body.answers) ? body.answers.map((a) => String(a || '').trim().slice(0, 2000)) : [];
      if (answers.length !== QUESTION_COUNT) return fail(400, `Please answer all ${QUESTION_COUNT} questions.`);
      for (let i = 0; i < answers.length; i++)
        if (answers[i].length < MIN_ANSWER_CHARS || grams(answers[i]).size < 20)
          return fail(400, `Answer ${i + 1} is too short. Write at least ${MIN_ANSWER_CHARS} characters in your own words.`);
      // duplicate check: against other answers in this form and against this student's answers on other books
      const mine = answers.map(grams);
      for (let i = 0; i < mine.length; i++)
        for (let j = i + 1; j < mine.length; j++)
          if (jaccard(mine[i], mine[j]) > 0.7) return fail(400, `Answers ${i + 1} and ${j + 1} are too similar. Write each one differently.`);
      const old = [];
      for (const [k, raw] of Object.entries(await hgetall(`progress:${me}`))) {
        if (k === bookId) continue;
        const q = JSON.parse(raw).quiz;
        if (q?.answers) old.push(...q.answers.map(grams));
      }
      for (let i = 0; i < mine.length; i++)
        for (const o of old.slice(-300))
          if (jaccard(mine[i], o) > 0.7) return fail(400, `Answer ${i + 1} is almost the same as an answer you wrote for another book. Use your own words for this book.`);
      p.isFinished = true; p.finishedAt = new Date().toISOString(); p.lastRead = p.finishedAt;
      p.quiz = { answers, submittedAt: p.finishedAt, points: 0, revoked: false, ...(Number.isInteger(body.qv) && body.qv > 1 && body.qv < 100 ? { qv: body.qv } : {}) };      // qv: which list of questions (src/questions.js)
      await redis('HSET', `progress:${me}`, bookId, JSON.stringify(p));
      await stInc('finished', bookId, 1); await stInc('fsec', bookId, Math.round(p.seconds || 0)); await stInc('subm', bookId, 1);
      await refreshScore(user);
      await redis('HSET', 'toreview', `${me}|${bookId}`, JSON.stringify({ title: str(body.title, 200), at: Date.now() }));   // admins see it under "Answers to check"
      await log(me, 'Finished book + submitted answers', String(body.title || bookId).slice(0, 120));
      return res.json({ progress: p });
    }

    if (action === 'leaderboard') {
      const board = ['reader', 'researcher', 'overall'].includes(body.board) ? body.board : 'reader';
      const group = ['staff', 'student'].includes(body.group) ? body.group : 'all';
      const terms = await getTerms();
      const scope = terms.some((t) => t.id === body.scope) ? body.scope : body.scope === 'auto' ? currentYear(terms)?.id || 'all' : 'all';
      const rows = await leaderboard(me, admin, board, scope, group, terms);
      return res.json({ leaderboard: rows, board, scope, group, terms, current: currentTerm(terms)?.id || '' });
    }

    // Photos and profile of people on the leaderboard: only those who chose to show them (admins see everyone)
    if (action === 'lbPhotos') {
      const ids = new Set((Array.isArray(body.ids) ? body.ids : []).slice(0, 24).map(String));
      const list = parseUsers(await hgetall('users')).filter((u) => u.photoV && canSee(u, me, admin) && ids.has(readerId(u.email)));
      const pics = list.length ? await redis('HMGET', 'photos', ...list.map((u) => u.email)) : [];
      return res.json({ photos: Object.fromEntries(list.map((u, i) => [readerId(u.email), pics[i] || '']).filter(([, x]) => x)) });
    }
    if (action === 'lbProfile') {
      const id = String(body.id || ''), u = parseUsers(await hgetall('users')).find((x) => readerId(x.email) === id);
      if (!u || !canSee(u, me, admin)) return fail(404, 'This person does not show a profile.');
      const [photo, sc] = await Promise.all([u.photoV ? redis('HGET', 'photos', u.email) : '', redis('HGET', 'scores', u.email)]);
      const rec = sc ? readScore(sc) : {}, all = rec.ch?.all || {};
      return res.json({ profile: { photo: photo || '', group: (userType(u) === 'staff' ? u.department : u.cohort) || '', bio: u.bio || '', points: rec.ch ? overallOf(all) : 0, days: all.days || 0, best: all.best || 0,
        level: levelOf(all.days || 0).name, allRounderWeeks: all.weeks || 0, bcSessions: all.bcSessions || 0, libBooks: all.libBooks || 0, finished: rec.finished || 0 } });
    }
    if (action === 'setShowMe') {
      user.showMe = body.on === true;
      await redis('HSET', 'users', me, JSON.stringify(user));
      return res.json({ user: publicUser(user) });
    }

    // Top 3 students and top 3 staff between two dates (all points earned on those days)
    if (action === 'winners') {
      if (!admin) return fail(403, 'Admins only.');
      const from = str(body.from, 10), to = str(body.to, 10);
      if (!DATE_RE.test(from) || !DATE_RE.test(to) || from > to) return fail(400, 'Choose a first day and a last day.');
      const span = [{ id: 'w', start: from, end: to }], users = parseUsers(await hgetall('users')), out = { student: [], staff: [] };
      for (let i = 0; i < users.length; i += 30) {
        await Promise.all(users.slice(i, i + 30).map(async (u) => {
          const [days, bc, lib] = await Promise.all([hgetall(`day:${u.email}`), hgetall(`bc:${u.email}`), redis('HGET', 'library', u.email)]);
          const points = overallOf(buildCh(validDaysFrom(days), span, bcDatesFrom(bc), libFrom(lib)).terms.w), type = userType(u);
          if (points > 0) out[type].push({ email: u.email, name: u.name, points, group: (type === 'staff' ? u.department : u.cohort) || '', photoV: u.photoV || 0 });
        }));
      }
      for (const k of Object.keys(out)) {
        const l = out[k].sort((a, b) => b.points - a.points || a.name.localeCompare(b.name));
        out[k] = l.map((x) => ({ ...x, rank: 1 + l.filter((y) => y.points > x.points).length })).filter((x) => x.rank <= 3).slice(0, 12);
        const pics = await Promise.all(out[k].map((x) => (x.photoV ? redis('HGET', 'photos', x.email) : '')));
        out[k] = out[k].map(({ photoV: _v, ...x }, i) => ({ ...x, photo: pics[i] || '' }));
      }
      return res.json(out);
    }

    // ----- admin only (enforced here on the server) -----
    if (action === 'admin') {
      if (!admin) return fail(403, 'Admins only.');
      await seedSeen();
      const removed = await removedList();
      const [users, scores, logs, views, seen, clubs] = await Promise.all([hgetall('users'), hgetall('scores'), redis('LRANGE', 'logs', 0, 49), hgetall('views'), hgetall('seen'), hgetall('bookclub')]);
      const came = {};                                   // coming to the Book Club counts as active too
      Object.values(clubs).forEach((x) => { try { const c = JSON.parse(x), t = Date.parse(c.date); c.attendees.forEach((e) => { came[e] = Math.max(came[e] || 0, t); }); } catch {} });
      const students = Object.values(users).map((u) => JSON.parse(u)).filter((u) => !isAdminEmail(u.email)).map((u) => {
        const s = scores[u.email] ? readScore(scores[u.email]) : { inProgress: 0, finished: 0, points: 0, seconds: 0 };
        return { name: u.name, email: u.email, type: userType(u), verified: !!u.verified, hasPhoto: !!u.photoV, cohort: u.cohort || '', department: u.department || '', major: u.major || '', interests: u.interests || [], registeredAt: u.registeredAt, lastLogin: u.lastLogin || '', lastActive: Math.max(Number(seen[u.email]) || 0, Date.parse(u.lastLogin) || 0, came[u.email] || 0), loginCount: u.loginCount || 0, inProgress: s.inProgress, finished: s.finished, points: s.points, seconds: s.seconds };
      });
      return res.json({ students, removed, logs: logs.map((l) => JSON.parse(l)), totalViews: Object.values(views).reduce((a, v) => a + Number(v), 0), adminCount: Object.keys(users).filter(isAdminEmail).length });
    }
    if (action === 'student') {
      if (!admin) return fail(403, 'Admins only.');
      const email = String(body.email || '').toLowerCase();
      const raw = await redis('HGET', 'users', email);
      if (!raw) return fail(404, 'Not found');
      const progress = {};
      for (const [k, v] of Object.entries(await hgetall(`progress:${email}`))) progress[k] = JSON.parse(v);
      const su = JSON.parse(raw);
      const sc = await redis('HGET', 'scores', email); let chal = null;
      try { const rec = sc ? readScore(sc) : null; if (rec?.ch) chal = { days: rec.ch.all.days, readerDays: rec.ch.all.readerDays, researcherDays: rec.ch.all.researcherDays, reader: rec.ch.all.reader, researcher: rec.ch.all.researcher, allRounderWeeks: rec.ch.all.weeks, best: rec.ch.all.best, level: levelOf(rec.ch.all.days).name }; } catch {}
      const photo = su.photoV ? await redis('HGET', 'photos', email) : '';
      return res.json({ student: { ...publicUser(su), lastLogin: su.lastLogin || '', loginCount: su.loginCount || 0 }, photo: photo || '', progress, challenge: chal });
    }
    if (action === 'removeUsers' || action === 'restoreUser' || action === 'eraseUser') {
      if (!admin) return fail(403, 'Admins only.');
      if (action === 'removeUsers') {
        const emails = [...new Set((Array.isArray(body.emails) ? body.emails : []).map((e) => String(e).toLowerCase()))].slice(0, 25);
        if (!emails.length) return fail(400, 'Choose at least one account.');
        if (emails.some(isAdminEmail)) return fail(400, 'Library admin accounts cannot be removed here.');
        let count = 0; for (const e of emails) if (await removeUser(e, me)) count++;
        return res.json({ count });
      }
      const email = String(body.email || '').toLowerCase();
      if (action === 'restoreUser') return (await restoreUser(email, me)) ? res.json({ ok: true }) : fail(404, 'This account is no longer in the removed list.');
      if (!(await redis('HEXISTS', 'removed', email))) return fail(404, 'This account is no longer in the removed list.');
      await eraseUser(email);
      await log(me, 'Deleted a removed account forever', '');
      return res.json({ ok: true });
    }
    // Admin rejects low-quality answers: book becomes "not finished", done + quiz points removed, student can redo it.
    if (action === 'revoke') {
      if (!admin) return fail(403, 'Admins only.');
      const email = String(body.email || '').toLowerCase();
      const bookId = bookIdOf();
      const rawU = await redis('HGET', 'users', email);
      const p = await getProg(email, bookId);
      if (!rawU || !p) return fail(404, 'Not found');
      const wasFinished = !!p.isFinished;
      const oldScore = typeof p.quiz?.score === 'number' ? p.quiz.score : null;
      p.isFinished = false;
      p.quiz = { ...(p.quiz || {}), revoked: true, points: 0 };
      delete p.quiz.score;
      await redis('HSET', `progress:${email}`, bookId, JSON.stringify(p));
      if (wasFinished) {
        await stInc('finished', bookId, -1); await stInc('fsec', bookId, -Math.round(p.seconds || 0)); await stInc('rej', bookId, 1);
        if (oldScore != null) { await stInc('qsum', bookId, -oldScore); await stInc('qcount', bookId, -1); }
      }
      const books = parseLib(await redis('HGET', 'library', email));
      if (books[`o${bookId}`]) { delete books[`o${bookId}`]; await redis('HSET', 'library', email, JSON.stringify(books)); }
      await refreshScore(JSON.parse(rawU));
      await pipeline([['HDEL', 'toreview', `${email}|${bookId}`], ['HDEL', 'reviewed', `${email}|${bookId}`]]);
      await log(email, `Answers rejected by ${me}`, String(body.title || bookId).slice(0, 120));
      return res.json({ ok: true });
    }

    // ----- passwords: stored only as hashes, so nobody (not even admins) can read them. Admin can issue a temporary one. -----
    if (action === 'resetPassword') {
      if (!admin) return fail(403, 'Admins only.');
      const email = String(body.email || '').toLowerCase();
      if (email === me) return fail(400, 'Use Change password for your own account.');
      const rawU = await redis('HGET', 'users', email);
      if (!rawU) return fail(404, 'Student not found.');
      const u = JSON.parse(rawU);
      const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
      const temp = Array.from({ length: 10 }, () => chars[crypto.randomInt(chars.length)]).join('');
      u.salt = crypto.randomBytes(16).toString('hex'); u.hash = hashPw(temp, u.salt); u.mustChange = true; u.tv = (u.tv || 0) + 1;   // signs the person out everywhere
      await redis('HSET', 'users', email, JSON.stringify(u));
      await log(email, `Temporary password issued by ${me}`, 'Account Support');
      return res.json({ tempPassword: temp });
    }
    if (action === 'changePassword') {
      const next = String(body.newPassword || '');
      if (next.length < MIN_PASSWORD) return fail(400, `New password must be at least ${MIN_PASSWORD} characters.`);
      if (!user.mustChange && !(Date.now() - (user.googleAt || 0) < GOOGLE_PW_WINDOW)) {
        const key = `rl:pw:${me}`;
        if (await overLimit(key, LIMITS.emailFails)) return tooMany(res);
        if (!pwMatches(user, body.currentPassword)) { await bump(key, LIMITS.window); return fail(401, 'Current password is wrong.'); }
      }
      user.salt = crypto.randomBytes(16).toString('hex'); user.hash = hashPw(next, user.salt); user.mustChange = false; user.googleAt = 0;
      user.tv = (user.tv || 0) + 1;                       // other devices are signed out; this one gets a fresh token
      await redis('HSET', 'users', me, JSON.stringify(user));
      await log(me, 'Changed password (other sessions signed out)', 'Account Security');
      return res.json({ user: publicUser(user), token: makeToken(user) });
    }
    if (action === 'signOutEverywhere') {
      user.tv = (user.tv || 0) + 1;
      await redis('HSET', 'users', me, JSON.stringify(user));
      return res.json({ ok: true });
    }
    // An account made before email checks existed: confirm it with Google
    if (action === 'verifyEmail') {
      const g = await verifyGoogle(body.credential);
      if (g.email !== me) return fail(400, `That Google account is ${g.email}. Sign in to Google as ${me} instead.`);
      user.verified = true;
      await redis('HSET', 'users', me, JSON.stringify(user));
      return res.json({ user: publicUser(user) });
    }

    // ----- profile (every student and staff member) -----
    if (action === 'profile') {
      const [photo, prog, daysRaw, terms, bcRaw, libRaw] = await Promise.all([redis('HGET', 'photos', me), hgetall(`progress:${me}`), hgetall(`day:${me}`), getTerms(), hgetall(`bc:${me}`), redis('HGET', 'library', me)]);
      const progress = {}; for (const [k, v] of Object.entries(prog)) { try { progress[k] = JSON.parse(v); } catch {} }
      return res.json({ user: publicUser(user), photo: photo || '', progress, stats: statsFrom(daysRaw, terms, bcRaw, libRaw) });
    }
    if (action === 'updateProfile') {
      const name = str(body.name, 60);
      if (name.length < 2) return fail(400, 'Please enter your name.');
      user.name = name;
      user.bio = str(body.bio, 300);
      if (userType(user) === 'student') user.cohort = cleanCohort(body.cohort); else user.department = str(body.department, 80);
      await redis('HSET', 'users', me, JSON.stringify(user));
      await refreshScore(user);
      return res.json({ user: publicUser(user) });
    }
    // ----- Want to read -----
    if (action === 'save') {
      const bookId = bookIdOf(); if (!bookId) return fail(400, 'bookId required');
      if (body.on) await redis('HSET', `saved:${me}`, bookId, Date.now()); else await redis('HDEL', `saved:${me}`, bookId);
      const saved = await hgetall(`saved:${me}`);
      return res.json({ saved: Object.keys(saved).sort((a, b) => saved[b] - saved[a]) });
    }
    // ----- bookmarks and notes on a page: private, only the person sees them -----
    if (action === 'notes' || action === 'noteSave' || action === 'noteDelete') {
      const bookId = bookIdOf(); if (!bookId) return fail(400, 'bookId required');
      const key = `notes:${me}`, all = await hgetall(key);
      if (action === 'noteDelete') { const f = `${bookId}:${str(body.id, 20)}`; await redis('HDEL', key, f); delete all[f]; }
      if (action === 'noteSave') {
        const page = Math.max(1, Math.min(100000, parseInt(body.page, 10) || 1));
        const known = /^[a-f0-9]{8}$/.test(String(body.id || '')) && all[`${bookId}:${body.id}`];
        if (!known && Object.keys(all).length >= 2000) return fail(400, 'You have 2,000 notes. Delete some first.');
        const id = known ? String(body.id) : crypto.randomBytes(4).toString('hex');
        const v = JSON.stringify({ id, page, text: str(body.text, 1000), at: Date.now() });
        await redis('HSET', key, `${bookId}:${id}`, v); all[`${bookId}:${id}`] = v;
      }
      const notes = Object.entries(all).filter(([k]) => k.startsWith(`${bookId}:`)).map(([, v]) => JSON.parse(v)).sort((a, b) => a.page - b.page || a.at - b.at);
      return res.json({ notes });
    }
    // ----- Request the file of a book: ask, approve, download -----
    if (['files', 'fileAsk', 'fileCancel', 'fileAnswer', 'fileGet'].includes(action)) {
      const bookId = bookIdOf(), id = action === 'fileAnswer' ? str(body.id, 300) : `${me}|${bookId}`;
      const old = action === 'files' ? null : JSON.parse((await redis('HGET', 'files', id)) || 'null'), state = old && fileState(old);
      const put = (r) => redis('HSET', 'files', id, JSON.stringify(r));
      if (action === 'fileAsk') {
        const reason = str(body.reason, 300);
        if (!bookId) return fail(400, 'bookId required');
        if (reason.length < 5) return fail(400, 'Please write why you need the file.');
        if (state === 'waiting') return fail(400, 'You already asked for this file. The library will answer soon.');
        if (state === 'approved') return fail(400, 'This file is already approved. You can download it.');
        if ((await fileView(me, false)).mine.filter((r) => r.state === 'waiting').length >= 5) return fail(400, 'You already have 5 file requests waiting. Please wait for the library to answer.');
        if (await overLimit(`rl:file:${me}`, 15)) return fail(429, 'Too many requests today. Please try again tomorrow.');
        await bump(`rl:file:${me}`, 86400);
        const f = await driveName(bookId), title = str(body.title, 200) || str(f?.name, 200);
        if (siteOnly(f?.name, f?.originalFilename, title, str(body.fileName, 300))) return fail(400, 'This book can only be read on the site.');
        await put({ id, email: me, name: user.name, bookId, title, format: body.format === 'EPUB' ? 'EPUB' : 'PDF', fileName: str(f?.originalFilename || f?.name || body.fileName, 300), size: f?.size ? `${(f.size / 1048576).toFixed(1)} MB` : '', reason, state: 'waiting', at: Date.now() });
        await log(me, 'Requested a file', title);
        await tellLibrary(`File request\n${user.name} asks for: ${title}\nAnswer it in Admin, Dashboard: https://${process.env.VERCEL_PROJECT_PRODUCTION_URL || 'camtech-ebook-portal.vercel.app'}`);
      }
      if (action === 'fileCancel') {
        if (state !== 'waiting') return fail(400, 'This request was already answered.');
        await redis('HDEL', 'files', id);
      }
      if (action === 'fileAnswer') {
        if (!admin) return fail(403, 'Admins only.');
        if (!old || (body.at && old.at !== Number(body.at))) return fail(404, 'This request changed. Please refresh the page.');
        if (state !== 'waiting' && !(state === 'approved' && body.ok !== true)) return fail(400, `Already answered by ${old.by}.`);
        if (body.ok === true && siteOnly(old.fileName, old.title)) return fail(400, 'This book can only be read on the site.');
        await put({ ...old, state: body.ok === true ? 'approved' : 'declined', until: body.ok === true ? Date.now() + FILE_DAYS * 86400000 : 0, reply: str(body.reply, 300), by: me, doneAt: Date.now() });
        await log(old.email, body.ok === true ? `File approved by ${me}` : `File declined by ${me}`, old.title);
      }
      if (action === 'fileGet') {
        if (state !== 'approved') return fail(403, state === 'expired' ? 'The download time is over. You can request it again.' : 'The library has not approved this file.');
        await put({ ...old, got: (old.got || 0) + 1, gotAt: Date.now() });
        if (!old.got) await log(me, 'Downloaded a file', old.title);
      }
      return res.json(await fileView(me, admin));
    }
    // ----- Request a book: ask, vote, and the library answers -----
    if (['requests', 'requestAdd', 'requestVote', 'requestStatus', 'requestDelete'].includes(action)) {
      const all = Object.values(await hgetall('requests')).map((x) => JSON.parse(x));
      const put = async (r) => { await redis('HSET', 'requests', r.id, JSON.stringify(r)); const i = all.findIndex((x) => x.id === r.id); if (i < 0) all.push(r); else all[i] = r; };
      const one = all.find((x) => x.id === String(body.id || ''));
      if (action === 'requestAdd') {
        const title = str(body.title, 200), author = str(body.author, 120), note = str(body.note, 300);
        if (title.length < 2) return fail(400, 'Enter the title of the book.');
        const same = all.find((x) => titleKey(x.title) === titleKey(title));
        if (same) { if (!same.votes.includes(me)) await put({ ...same, votes: [...same.votes, me] }); }
        else {
          if (!admin && all.filter((x) => x.by === me && x.status === 'open').length >= 10) return fail(400, 'You already have 10 open requests. Please wait for the library to answer some.');
          await put({ id: 'rq' + crypto.randomBytes(5).toString('hex'), title, author, note, by: me, votes: [me], status: 'open', reply: '', at: Date.now() });
          await log(me, 'Requested a book', title);
        }
      } else if (action !== 'requests') {
        if (!one) return fail(404, 'Request not found.');
        if (action === 'requestVote') await put({ ...one, votes: one.votes.includes(me) ? one.votes.filter((e) => e !== me) : [...one.votes, me] });
        if (action === 'requestStatus') {
          if (!admin) return fail(403, 'Admins only.');
          if (!REQUEST_STATUS.includes(body.status)) return fail(400, 'Unknown status.');
          await put({ ...one, status: body.status, reply: str(body.reply, 300) });
        }
        if (action === 'requestDelete') {
          if (!admin && !(one.by === me && one.votes.every((e) => e === me))) return fail(403, 'Other people want this book too, so only the library can delete it.');
          await redis('HDEL', 'requests', one.id); all.splice(all.indexOf(one), 1);
        }
      }
      const order = { open: 0, planned: 1, added: 2, declined: 3 };
      return res.json({ requests: all.sort((a, b) => order[a.status] - order[b.status] || b.votes.length - a.votes.length || b.at - a.at)
        .map(({ votes, by, ...r }) => ({ ...r, votes: votes.length, voted: votes.includes(me), mine: by === me, ...(admin ? { by } : {}) })) });
    }
    if (action === 'nextClub') {
      return res.json({ sessions: (await Promise.all((admin ? ['student', 'staff'] : [userType(user)]).map(nextClub))).filter(Boolean).sort((a, b) => a.date.localeCompare(b.date)) });
    }
    if (action === 'backup') {
      if (!admin) return fail(403, 'Admins only.');
      const offset = Math.max(0, parseInt(body.offset, 10) || 0);
      if (!offset) await log(me, 'Downloaded a backup', '');
      return res.json(await backupPart(offset));
    }
    // ----- one month in numbers, for the head of library (from each person's daily reading record) -----
    if (action === 'monthReport') {
      if (!admin) return fail(403, 'Admins only.');
      const month = String(body.month || '');
      if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return fail(400, 'Choose a month.');
      const users = Object.values(await hgetall('users')).map((x) => JSON.parse(x)).filter((u) => !isAdminEmail(u.email));
      const groups = { type: {}, major: {} }, books = {}, days = {};
      let readers = 0, seconds = 0, points = 0;
      for (let i = 0; i < users.length; i += 40) {
        const part = users.slice(i, i + 40), recs = await Promise.all(part.map((u) => hgetall(`day:${u.email}`)));
        part.forEach((u, k) => {
          let mine = 0;
          for (const [date, raw] of Object.entries(recs[k])) {
            if (!date.startsWith(month)) continue;
            let d; try { d = JSON.parse(raw); } catch { continue; }
            const ev = evalDay(d);
            if (!ev.totalSec) continue;
            mine += ev.totalSec; points += ev.pts; (days[date] ||= { readers: 0, seconds: 0 }).readers++; days[date].seconds += ev.totalSec;
            for (const [id, sec] of Object.entries(d.books || {})) { const b = (books[id] ||= { readers: new Set(), seconds: 0 }); b.readers.add(u.email); b.seconds += sec; }
          }
          for (const [g, name] of [['type', userType(u)], ['major', u.major || 'Not chosen']]) {
            const x = (groups[g][name] ||= { name, people: 0, readers: 0, seconds: 0 }); x.people++; if (mine) { x.readers++; x.seconds += mine; }
          }
          if (mine) { readers++; seconds += mine; }
        });
      }
      const clubs = Object.values(await hgetall('bookclub')).map((x) => JSON.parse(x)).filter((x) => x.date.startsWith(month)).sort((a, b) => a.date.localeCompare(b.date));
      const list = (o) => Object.values(o).sort((a, b) => b.seconds - a.seconds || b.people - a.people);
      return res.json({
        month, accounts: users.length, newAccounts: users.filter((u) => String(u.registeredAt || '').startsWith(month)).length, readers, seconds, points,
        days: Object.entries(days).map(([date, v]) => ({ date, ...v })).sort((a, b) => a.date.localeCompare(b.date)),
        types: list(groups.type), majors: list(groups.major),
        books: Object.entries(books).map(([id, b]) => ({ id, readers: b.readers.size, seconds: b.seconds })).sort((a, b) => b.readers - a.readers || b.seconds - a.seconds).slice(0, 20),
        clubs: clubs.map((c) => ({ date: c.date, title: c.title, attended: c.attendees.length })),
      });
    }
    // Major + interests (category names): only used to show those books first
    if (action === 'setInterests') {
      user.major = str(body.major, 40);
      user.interests = [...new Set((Array.isArray(body.interests) ? body.interests : []).map((x) => str(x, 40)).filter((x) => x && x !== user.major))].slice(0, 30);
      user.prefsAt = Date.now();
      await redis('HSET', 'users', me, JSON.stringify(user));
      return res.json({ user: publicUser(user) });
    }
    // Favourite theme: kept with the account, so every device shows the same one (ids must match THEMES in src/themes.js)
    if (action === 'setTheme') {
      if (!['light', 'dark', 'engineer', 'khmer', 'halloween', 'christmas'].includes(body.theme)) return fail(400, 'Please choose a theme from the list.');
      user.theme = body.theme;
      await redis('HSET', 'users', me, JSON.stringify(user));
      return res.json({ user: publicUser(user) });
    }
    // Profile photo: the browser crops and shrinks it to a small square JPEG before sending it
    if (action === 'setPhoto') {
      const img = String(body.image || '');
      if (!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(img) || img.length > 90000) return fail(400, 'Please choose a photo (it is resized automatically).');
      user.photoV = Date.now();
      await redis('HSET', 'photos', me, img);
      await redis('HSET', 'users', me, JSON.stringify(user));
      return res.json({ user: publicUser(user), photo: img });
    }
    if (action === 'removePhoto') {
      user.photoV = 0;
      await redis('HDEL', 'photos', me);
      await redis('HSET', 'users', me, JSON.stringify(user));
      return res.json({ user: publicUser(user) });
    }
    // Admin: change a person's type, remove an unsuitable photo
    if (action === 'setUserType') {
      if (!admin) return fail(403, 'Admins only.');
      const email = String(body.email || '').toLowerCase();
      const type = TYPES.includes(body.type) ? body.type : null;
      const rawU = await redis('HGET', 'users', email);
      if (!rawU || !type) return fail(404, 'Not found.');
      const u = JSON.parse(rawU); u.type = type;
      await redis('HSET', 'users', email, JSON.stringify(u));
      await refreshScore(u);
      await log(email, `Account type set to ${type} by ${me}`, 'Account Support');
      return res.json({ type });
    }
    if (action === 'removeUserPhoto') {
      if (!admin) return fail(403, 'Admins only.');
      const email = String(body.email || '').toLowerCase();
      const rawU = await redis('HGET', 'users', email);
      if (!rawU) return fail(404, 'Not found.');
      const u = JSON.parse(rawU); u.photoV = 0;
      await redis('HDEL', 'photos', email);
      await redis('HSET', 'users', email, JSON.stringify(u));
      await log(email, `Profile photo removed by ${me}`, 'Account Support');
      return res.json({ ok: true });
    }

    // ----- book covers generated by the admin tool (stored as small JPEGs, shared by everyone) -----
    if (action === 'covers') {
      const ids = (Array.isArray(body.ids) ? body.ids : []).slice(0, 120).map((x) => String(x).slice(0, 100));
      if (!ids.length) return res.json({ covers: {} });
      const vals = await redis('HMGET', 'covers', ...ids);
      const covers = {};
      ids.forEach((id, i) => { if (vals[i] && vals[i] !== 'none') covers[id] = vals[i]; });
      return res.json({ covers });
    }
    if (action === 'coverStatus') {
      if (!admin) return fail(403, 'Admins only.');
      return res.json({ ids: (await redis('HKEYS', 'covers')) || [] });
    }
    if (action === 'setCover') {
      if (!admin) return fail(403, 'Admins only.');
      const bookId = bookIdOf();
      const img = String(body.image || '');
      if (!bookId) return fail(400, 'bookId required');
      if (img !== 'none' && !(img.startsWith('data:image/jpeg;base64,') && img.length < 80000)) return fail(400, 'Invalid image.');
      await redis('HSET', 'covers', bookId, img);
      return res.json({ ok: true });
    }
    if (action === 'resetCovers') {
      if (!admin) return fail(403, 'Admins only.');
      await redis('DEL', 'covers');
      return res.json({ ok: true });
    }

    // ----- cohort (class group) used for "Required reading" -----
    if (action === 'setCohort') {
      user.cohort = cleanCohort(body.cohort);
      await redis('HSET', 'users', me, JSON.stringify(user));
      return res.json({ user: publicUser(user) });
    }
    if (action === 'setStudentCohort') {
      if (!admin) return fail(403, 'Admins only.');
      const email = String(body.email || '').toLowerCase();
      const rawU = await redis('HGET', 'users', email);
      if (!rawU) return fail(404, 'Student not found.');
      const u = JSON.parse(rawU);
      if (userType(u) === 'staff') u.department = str(body.cohort, 80); else u.cohort = cleanCohort(body.cohort);
      await redis('HSET', 'users', email, JSON.stringify(u));
      return res.json({ cohort: userType(u) === 'staff' ? u.department : u.cohort });
    }

    // ----- catalogue editor: title / author / category / tags / featured / required-for-cohorts (stored here, Drive is untouched) -----
    if (action === 'setMeta') {
      if (!admin) return fail(403, 'Admins only.');
      const bookId = bookIdOf(); if (!bookId) return fail(400, 'bookId required');
      const m = body.meta || {}, clean = {};
      if (str(m.title, 200)) clean.title = str(m.title, 200);
      if (str(m.author, 120)) clean.author = str(m.author, 120);
      if (str(m.category, 40)) clean.category = str(m.category, 40);
      const tags = [...new Set((Array.isArray(m.tags) ? m.tags : []).map((t) => str(t, 30)).filter(Boolean))].slice(0, 10);
      if (tags.length) clean.tags = tags;
      if (m.featured) clean.featured = true;
      const required = [...new Set((Array.isArray(m.required) ? m.required : []).map(cleanCohort).filter(Boolean))].slice(0, 20);
      if (required.length) clean.required = required;
      const advisors = [...new Set((Array.isArray(m.advisors) ? m.advisors : []).map((t) => str(t, 60)).filter(Boolean))].slice(0, 10);
      if (advisors.length) clean.advisors = advisors;
      if (m.hidden) clean.hidden = true;                       // a second copy of the same book: not shown in the catalog
      if (Object.keys(clean).length) await redis('HSET', 'meta', bookId, JSON.stringify(clean));
      else await redis('HDEL', 'meta', bookId);
      await log(me, 'Edited catalogue details', str(body.title, 120) || bookId);
      return res.json({ meta: Object.keys(clean).length ? clean : null });
    }

    if (action === 'bulkSetMeta') {
      if (!admin) return fail(403, 'Admins only.');
      const updates = Array.isArray(body.updates) ? body.updates.slice(0, 100) : [];
      if (!updates.length) return res.json({ saved: 0, meta: {} });
      const ids = updates.map((u) => str(u.bookId, 100)).filter(Boolean);
      const existingRaw = await redis('HMGET', 'meta', ...ids);
      const cmds = [];
      const savedMeta = {};
      updates.forEach((u, idx) => {
        const id = str(u.bookId, 100);
        const title = str(u.title, 200), category = str(u.category, 40);
        const author = str(u.author, 120), hide = typeof u.hidden === 'boolean';
        if (!id || (!title && !category && !author && !hide)) return;
        let prev = {};
        try { if (existingRaw[idx]) prev = JSON.parse(existingRaw[idx]); } catch {}
        const next = { ...prev };
        if (title) next.title = title;
        if (category) next.category = category;   // bulk "Move to category" from the catalog
        if (author && !next.author) next.author = author;
        if (hide) { if (u.hidden) next.hidden = true; else delete next.hidden; }
        savedMeta[id] = next;
        cmds.push(['HSET', 'meta', id, JSON.stringify(next)]);
      });
      if (cmds.length) await pipeline(cmds);
      return res.json({ saved: cmds.length, meta: savedMeta });
    }

    // ----- category list (add / rename / remove / reorder) -----
    // list = categories shown as buttons, in order. alias = old name -> current name (a renamed or removed category),
    // so books keep following their category without rewriting every book.
    if (action === 'setCategories') {
      if (!admin) return fail(403, 'Admins only.');
      const seen = new Set(), list = [];
      (Array.isArray(body.list) ? body.list : []).forEach((x) => { const n = str(x, 40); if (n && !seen.has(n.toLowerCase())) { seen.add(n.toLowerCase()); list.push(n); } });
      if (!list.length) return fail(400, 'Keep at least one category.');
      if (list.length > 40) return fail(400, 'At most 40 categories.');
      const alias = {};
      Object.entries(body.alias && typeof body.alias === 'object' ? body.alias : {}).slice(0, 500).forEach(([k, v]) => {
        const from = str(k, 40), to = str(v, 40);
        if (from && to && from.toLowerCase() !== to.toLowerCase()) alias[from] = to;
      });
      await redis('HSET', 'settings', 'categories', JSON.stringify({ list, alias }));
      await log(me, 'Edited categories', list.join(', ').slice(0, 120));
      return res.json({ config: { list, alias } });
    }

    // ----- advisor list (the professor buttons in "CamTech Advisor"): add / rename / remove / reorder -----
    // alias = old name -> new name (renamed or merged), hidden = names removed from the advisor collection.
    // Drive folders are not renamed; the portal only changes how the names are shown.
    if (action === 'setAdvisors') {
      if (!admin) return fail(403, 'Admins only.');
      const seen = new Set(), list = [];
      (Array.isArray(body.list) ? body.list : []).forEach((x) => { const n = str(x, 60); if (n && !seen.has(n.toLowerCase())) { seen.add(n.toLowerCase()); list.push(n); } });
      if (list.length > 200) return fail(400, 'At most 200 advisors.');
      const alias = {};
      Object.entries(body.alias && typeof body.alias === 'object' ? body.alias : {}).slice(0, 1000).forEach(([k, v]) => {
        const from = str(k, 60), to = str(v, 60);
        if (from && to && from.toLowerCase() !== to.toLowerCase()) alias[from] = to;
      });
      const hidden = [...new Set((Array.isArray(body.hidden) ? body.hidden : []).map((x) => str(x, 60)).filter((x) => x && !seen.has(x.toLowerCase())))].slice(0, 500);
      await redis('HSET', 'settings', 'advisors', JSON.stringify({ list, alias, hidden }));
      await log(me, 'Edited advisors', list.join(', ').slice(0, 120) || '(none)');
      return res.json({ config: { list, alias, hidden } });
    }

    // ----- quiz rating (0-10) by library staff, used for "average quiz score" -----
    if (action === 'rateQuiz') {
      if (!admin) return fail(403, 'Admins only.');
      const email = String(body.email || '').toLowerCase(), bookId = bookIdOf(), score = Number(body.score);
      if (!Number.isInteger(score) || score < 0 || score > 10) return fail(400, 'Score must be a whole number from 0 to 10.');
      const p = await getProg(email, bookId);
      if (!p || !p.isFinished || !p.quiz || p.quiz.revoked) return fail(400, 'There are no active answers to rate.');
      const old = typeof p.quiz.score === 'number' ? p.quiz.score : null;
      if (email === me) return fail(403, 'You cannot score your own answers. Ask another admin.');
      p.quiz.score = score; p.quiz.ratedBy = me;
      await redis('HSET', `progress:${email}`, bookId, JSON.stringify(p));
      await stInc('qsum', bookId, score - (old || 0));
      if (old == null) await stInc('qcount', bookId, 1);
      let title = str(body.title, 200);
      if (!title) { try { title = str(JSON.parse(await redis('HGET', 'toreview', `${email}|${bookId}`)).title, 200); } catch { /* not in the list */ } }
      await redis('HDEL', 'toreview', `${email}|${bookId}`);
      await redis('HSET', 'reviewed', `${email}|${bookId}`, JSON.stringify({ title, at: Date.parse(p.finishedAt) || Date.now() }));
      // Points for the finished e-book, on the day it was finished
      const books = parseLib(await redis('HGET', 'library', email)), id = `o${bookId}`, day = localDay(Date.parse(p.finishedAt) || Date.now()), k = titleKey(title);
      delete books[id];
      const others = Object.values(books), same = !!k && others.some((x) => titleKey(x.t) === k), full = others.filter((x) => x.o && x.d.slice(0, 7) === day.slice(0, 7)).length >= EBOOK.MAX_MONTH;
      const points = same || full ? 0 : score * EBOOK.EACH;
      if (points) books[id] = { t: title || 'E-book', s: score * 100, late: false, p: points, d: day, by: me, o: 1 };
      await redis('HSET', 'library', email, JSON.stringify(books));
      const rawU = await redis('HGET', 'users', email);
      if (rawU) await refreshScore(JSON.parse(rawU));
      await log(email, `E-book answers scored ${score}/10 by ${me}: +${points}`, title);
      return res.json({ ok: true, score, points, why: same ? 'This person already has points for this book.' : full ? `This person already has points for ${EBOOK.MAX_MONTH} e-books in this month.` : '' });
    }

    // ----- answers waiting for an admin (finished, not scored yet) -----
    // Hash "toreview": "<email>|<bookId>" -> { title, at }. Books finished before this list existed are added once.
    // ----- Admin -> Answers. Finished books: hash "toreview" (no score yet) and "reviewed" (scored), key "email|book id".
    // Daily quick checks: hash "dailyqa", key "date|email" (the last 45 days; the record itself is in day:<email>). "qanews": n = number sent so far, <admin email> = n when that admin last looked -----
    if (['reviewCount', 'reviews', 'dailyAnswers', 'dailyReject'].includes(action)) {
      if (!admin) return fail(403, 'Admins only.');
      await seedAnswers();
      if (action === 'reviewCount') await rebuildAll();
      const fresh = async () => { const [n, seen] = (await redis('HMGET', 'qanews', 'n', me)) || []; return Math.max(0, (Number(n) || 0) - (Number(seen) || 0)); };
      if (action === 'reviewCount') return res.json({ count: ((await redis('HKEYS', 'toreview')) || []).length, daily: await fresh() });
      if (action === 'dailyReject') {               // takes the points of that day away, or gives them back
        const key = str(body.key, 120), cut = key.indexOf('|'), date = key.slice(0, cut), email = key.slice(cut + 1), rawU = DATE_RE.test(date) ? await redis('HGET', 'users', email) : null;
        if (!rawU) return fail(404, 'Not found');
        if (email === me) return fail(403, 'You cannot change your own answers. Ask another admin.');
        const d = await getDay(email, date), on = body.on !== false;
        if (!d.qa || !!d.qa.rejected === on) return fail(409, 'This answer was already changed. Refresh the page.');
        d.baseDone = !on; if (on) d.qa.rejected = me; else delete d.qa.rejected;
        await saveDay(email, d);
        await redis('HSET', 'dailyqa', key, JSON.stringify(dailyRow(d)));
        await refreshScore(JSON.parse(rawU));
        await log(email, on ? `Daily answer of ${date} rejected by ${me}` : `Daily answer of ${date} accepted again by ${me}`, 'Daily goal');
        return res.json({ ok: true });
      }
      if (action === 'dailyAnswers') {
        const [raw, users, news, n] = await Promise.all([hgetall('dailyqa'), hgetall('users'), fresh(), redis('HGET', 'qanews', 'n')]), old = localDay(Date.now() - 45 * 86400000);
        const names = new Map(parseUsers(users).map((u) => [u.email, u])), gone = [], list = [];
        for (const [key, v] of Object.entries(raw)) {
          const cut = key.indexOf('|'), date = key.slice(0, cut), email = key.slice(cut + 1), u = names.get(email);
          if (date < old) { gone.push(key); continue; }
          if (u) { try { list.push({ key, date, email, name: u.name, type: userType(u), ...JSON.parse(v) }); } catch { /* skip */ } }
        }
        if (gone.length) await redis('HDEL', 'dailyqa', ...gone);
        list.sort((a, b) => b.at - a.at);
        if (body.seen) await redis('HSET', 'qanews', me, String(Number(n) || 0));
        return res.json({ list: list.slice(0, 300), count: list.length, fresh: news });
      }
      const done = body.done === true, hash = done ? 'reviewed' : 'toreview';
      const waiting = Object.entries(await hgetall(hash)).map(([key, v]) => { let d = {}; try { d = JSON.parse(v); } catch {} const cut = key.indexOf('|'); return { key, email: key.slice(0, cut), bookId: key.slice(cut + 1), title: d.title || '', at: d.at || 0 }; }).sort((a, b) => (done ? b.at - a.at : a.at - b.at));
      const list = [], gone = [];
      for (const w of waiting) {
        if (list.length >= 50) break;                        // to check: the oldest 50, the next ones follow when these are checked. Checked: the newest 50
        const [rawU, p, lib] = await Promise.all([redis('HGET', 'users', w.email), getProg(w.email, w.bookId), done ? redis('HGET', 'library', w.email) : null]);
        const scored = typeof p?.quiz?.score === 'number';
        if (!rawU || !p?.isFinished || !p.quiz?.answers || p.quiz.revoked || scored !== done) { gone.push(w.key); continue; }
        const u = JSON.parse(rawU);
        list.push({ email: w.email, name: u.name, type: userType(u), bookId: w.bookId, title: w.title, at: w.at, seconds: p.seconds || 0, page: p.page || 0, totalPages: p.totalPages || 0, answers: p.quiz.answers, qv: p.quiz.qv || 1,
          ...(done ? { score: p.quiz.score, by: p.quiz.ratedBy || '', points: parseLib(lib)[`o${w.bookId}`]?.p || 0 } : {}) });
      }
      if (gone.length) await redis('HDEL', hash, ...gone);
      return res.json({ list, count: waiting.length - gone.length });
    }

    // ----- analytics (admin) -----
    if (action === 'analytics') {
      if (!admin) return fail(403, 'Admins only.');
      const days = Array.from({ length: 30 }, (_, i) => localDay(Date.now() - (29 - i) * 86400000));
      const [hashes, dayCounts, emails] = await Promise.all([
        Promise.all([...ST.map((f) => hgetall(`st:${f}`)), hgetall('views'), hgetall('daily')]),
        Promise.all(days.map((d) => redis('SCARD', `active:${d}`))),
        redis('HKEYS', 'users'),
      ]);
      const union = async (n) => {
        const tmp = `tmp:u${n}:${crypto.randomBytes(4).toString('hex')}`;
        await redis('SUNIONSTORE', tmp, ...days.slice(-n).map((d) => `active:${d}`));
        const c = await redis('SCARD', tmp); await redis('EXPIRE', tmp, 60);
        return c;
      };
      const [wau, mau] = await Promise.all([union(7), union(30)]);
      const byField = {}; ST.forEach((f, i) => { byField[f] = hashes[i]; });
      const views = hashes[ST.length], daily = hashes[ST.length + 1];
      const ids = new Set([...Object.keys(views), ...ST.flatMap((f) => Object.keys(byField[f]))]);
      const books = {};
      ids.forEach((id) => {
        const o = { views: Number(views[id] || 0) };
        ST.forEach((f) => { o[f] = Number(byField[f][id] || 0); });
        books[id] = o;
      });
      const dayKeys = Object.keys(daily).sort();
      return res.json({
        days: days.map((d, i) => ({ date: d, active: Number(dayCounts[i] || 0), seconds: Number(daily[d] || 0) })),
        dau: Number(dayCounts[29] || 0), wau: Number(wau || 0), mau: Number(mau || 0),
        totalSeconds: Object.values(byField.seconds).reduce((a, v) => a + Number(v), 0),
        trackingSince: dayKeys[0] || '',
        students: (emails || []).filter((e) => !isAdminEmail(e)).length,
        books,
      });
    }
    // Rebuild the per-book counters from every student's saved progress (run once after installing analytics; works in chunks).
    if (action === 'rebuildStats') {
      if (!admin) return fail(403, 'Admins only.');
      const offset = Math.max(0, parseInt(body.offset, 10) || 0), CH = 40;
      const emails = ((await redis('HKEYS', 'users')) || []).filter((e) => !isAdminEmail(e)).sort();
      if (offset === 0) await redis('DEL', ...ST.map((f) => `st:${f}`));
      const progs = await Promise.all(emails.slice(offset, offset + CH).map((e) => hgetall(`progress:${e}`)));
      const acc = {};
      const add = (f, id, n) => { if (!n) return; acc[f] = acc[f] || {}; acc[f][id] = (acc[f][id] || 0) + n; };
      progs.forEach((prog) => {
        for (const [id, raw] of Object.entries(prog)) {
          const p = JSON.parse(raw), secs = Math.round(p.seconds || 0);
          if ((p.opens || 0) > 0 || secs > 0) add('readers', id, 1);
          add('seconds', id, secs);
          if (p.isFinished) { add('finished', id, 1); add('fsec', id, secs); }
          if (p.quiz && p.quiz.answers) add('subm', id, 1);
          if (p.quiz && p.quiz.revoked) add('rej', id, 1);
          if (p.isFinished && p.quiz && !p.quiz.revoked && typeof p.quiz.score === 'number') { add('qsum', id, p.quiz.score); add('qcount', id, 1); }
        }
      });
      const cmds = [];
      Object.keys(acc).forEach((f) => Object.entries(acc[f]).forEach(([id, n]) => cmds.push(['HINCRBY', `st:${f}`, id, n])));
      await pipeline(cmds);
      return res.json({ done: offset + CH >= emails.length, next: offset + CH, total: emails.length });
    }
    // Leaderboard with e-mail + cohort, for CSV/Excel export (all-time and every term)
    if (action === 'exportLeaderboard') {
      if (!admin) return fail(403, 'Admins only.');
      const [scoresRaw, usersRaw, terms] = await Promise.all([hgetall('scores'), hgetall('users'), getTerms()]);
      const cohortOf = {}; Object.values(usersRaw).forEach((u) => { const x = JSON.parse(u); cohortOf[x.email] = x.cohort || ''; });
      const today = localDay(), zero = { reader: 0, researcher: 0, allr: 0, weeks: 0, days: 0, bookclub: 0, bcSessions: 0 };
      const rows = Object.values(scoresRaw).map((x) => readScore(x)).filter((x) => x.ch && (x.ch.all.days > 0 || x.ch.all.bcSessions > 0 || overallOf(x.ch.all) > 0)).map((x) => ({
        name: x.name, email: x.email, type: x.type || 'student', cohort: cohortOf[x.email] || '',
        all: x.ch.all, terms: terms.map((t) => termOf(x.ch, terms, t.id) || zero),
        level: levelOf(x.ch.all.days).name, totalDays: x.ch.all.days, streak: liveStreak(x.ch.all, today), seconds: x.seconds,
      }));
      return res.json({ terms, rows });
    }

    // ----- a book uploaded from the portal into Google Drive -----
    if (action === 'logUpload') {
      if (!admin) return fail(403, 'Admins only.');
      const id = str(body.bookId, 100), title = str(body.title, 120), where = str(body.destination, 120);
      if (!id) return fail(400, 'bookId required');
      const snapRaw = await redis('GET', 'sync:snapshot');
      const cmds = [['LPUSH', 'synclog', evt('new', id, title, `Uploaded from the portal by ${me} → ${where}`)], ['LTRIM', 'synclog', 0, 499]];
      if (snapRaw) { const snap = JSON.parse(snapRaw); snap[id] = title.slice(0, 80); cmds.push(['SET', 'sync:snapshot', JSON.stringify(snap)]); }
      await pipeline(cmds);
      await log(me, 'Uploaded book', title || id);
      return res.json({ ok: true });
    }

    // ----- Drive sync status, new/removed books, and problem files -----
    if (action === 'syncReport') {
      if (!admin) return fail(403, 'Admins only.');
      const books = Array.isArray(body.books) ? body.books.slice(0, 20000) : [];
      const skipped = Array.isArray(body.skipped) ? body.skipped.slice(0, 500) : [];
      const errors = (Array.isArray(body.errors) ? body.errors : []).map((e) => str(e, 300)).slice(0, 20);
      const cur = {}; books.forEach((b) => { if (Array.isArray(b) && b[0]) cur[str(b[0], 100)] = str(b[1], 80); });
      const curIds = Object.keys(cur);
      const prevRaw = await redis('GET', 'sync:snapshot');
      const prev = prevRaw ? JSON.parse(prevRaw) : null;
      const events = []; const cmds = []; let newIds = [], removedIds = [];
      let removedSet = new Set();
      if (!curIds.length) {
        if (errors.length) errors.forEach((e) => events.push(evt('error', '', 'Drive scan failed', e)));
        else events.push(evt('error', '', 'Drive scan found no books', ''));
      } else {
        if (prev) {
          newIds = curIds.filter((id) => !(id in prev));
          if (!errors.length) { removedIds = Object.keys(prev).filter((id) => !(id in cur)); removedSet = new Set(removedIds); }
        } else events.push(evt('baseline', '', `First scan saved: ${curIds.length} books`, ''));
        newIds.slice(0, 100).forEach((id) => events.push(evt('new', id, cur[id], 'New book found in Google Drive')));
        if (newIds.length > 100) events.push(evt('new', '', `${newIds.length - 100} more new books`, ''));
        removedIds.slice(0, 100).forEach((id) => events.push(evt('removed', id, prev[id], 'No longer found in Google Drive')));
        if (removedIds.length > 100) events.push(evt('removed', '', `${removedIds.length - 100} more books removed`, ''));
        errors.forEach((e) => events.push(evt('error', '', 'Some folders could not be read', e)));
        // "New arrivals": when a book was first seen here. Google Drive keeps the old date of a file that was moved in from another folder.
        for (let i = 0; i < newIds.length; i += 300) cmds.push(['HSET', 'newbooks', ...newIds.slice(i, i + 300).flatMap((id) => [id, Date.now()])]);
        for (let i = 0; i < removedIds.length; i += 300) cmds.push(['HDEL', 'newbooks', ...removedIds.slice(i, i + 300)]);
        cmds.push(['SET', 'sync:snapshot', JSON.stringify(errors.length && prev ? { ...prev, ...cur } : cur)]);
      }
      const issuesNow = await hgetall('issues');
      const skipIds = new Set();
      skipped.forEach((x) => {
        const id = str(x.id, 100); if (!id) return;
        skipIds.add(id);
        const old = issuesNow[id] ? JSON.parse(issuesNow[id]) : null;
        if (!old || old.type !== 'skipped') events.push(evt('skipped', id, str(x.title, 120), str(x.reason, 200)));
        cmds.push(['HSET', 'issues', id, JSON.stringify({ type: 'skipped', title: str(x.title, 120), reason: str(x.reason, 200), ts: Date.now() })]);
      });
      for (const [id, raw] of Object.entries(issuesNow)) {
        const it = JSON.parse(raw);
        if ((it.type === 'skipped' && curIds.length && !skipIds.has(id)) || removedSet.has(id)) cmds.push(['HDEL', 'issues', id]);
      }
      // Covers are kept only for books that are still in Drive (only after a complete scan with no errors)
      let coversRemoved = 0;
      if (curIds.length && !errors.length) {
        const coverIds = (await redis('HKEYS', 'covers')) || [];
        const gone = coverIds.filter((id) => !(id in cur));
        for (let i = 0; i < gone.length; i += 500) cmds.push(['HDEL', 'covers', ...gone.slice(i, i + 500)]);
        coversRemoved = gone.length;
        if (gone.length) events.push(evt('cleanup', '', `Removed ${gone.length} saved covers of books no longer in Drive`, ''));
      }
      const last = { ts: Date.now(), total: curIds.length, newCount: newIds.length, removedCount: removedIds.length, skippedCount: skipped.length, errorCount: errors.length, coversRemoved };
      cmds.push(['SET', 'sync:last', JSON.stringify(last)]);
      events.forEach((e) => cmds.push(['LPUSH', 'synclog', e]));
      cmds.push(['LTRIM', 'synclog', 0, 499]);
      await pipeline(cmds);
      return res.json({ last, newCount: newIds.length, removedCount: removedIds.length });
    }
    if (action === 'syncStatus') {
      if (!admin) return fail(403, 'Admins only.');
      const [last, logs, issues] = await Promise.all([redis('GET', 'sync:last'), redis('LRANGE', 'synclog', 0, 199), hgetall('issues')]);
      return res.json({
        last: last ? JSON.parse(last) : null,
        log: (logs || []).map((l) => JSON.parse(l)),
        issues: Object.entries(issues).map(([id, r]) => ({ id, ...JSON.parse(r) })).sort((a, b) => b.ts - a.ts),
      });
    }
    // Problems found by the admin tools (unreadable file, broken link) - and the ones that are fixed now
    if (action === 'reportIssues') {
      if (!admin) return fail(403, 'Admins only.');
      const list = (Array.isArray(body.issues) ? body.issues : []).slice(0, 300);
      const resolve = (Array.isArray(body.resolve) ? body.resolve : []).slice(0, 1000).map((x) => str(x, 100));
      const issuesNow = await hgetall('issues');
      const cmds = [];
      list.forEach((x) => {
        const id = str(x.id, 100); if (!id) return;
        const type = ['parse', 'broken', 'skipped'].includes(x.type) ? x.type : 'parse';
        const old = issuesNow[id] ? JSON.parse(issuesNow[id]) : null;
        if (!old || old.type !== type) cmds.push(['LPUSH', 'synclog', evt(type, id, str(x.title, 120), str(x.reason, 200))]);
        cmds.push(['HSET', 'issues', id, JSON.stringify({ type, title: str(x.title, 120), reason: str(x.reason, 200), ts: Date.now() })]);
      });
      let fixed = 0;
      resolve.forEach((id) => { if (issuesNow[id]) { fixed++; cmds.push(['HDEL', 'issues', id]); } });
      if (fixed) cmds.push(['LPUSH', 'synclog', evt('sync', '', `${fixed} problem(s) fixed`, '')]);
      cmds.push(['LTRIM', 'synclog', 0, 499]);
      await pipeline(cmds);
      return res.json({ ok: true });
    }
    if (action === 'clearIssues') {
      if (!admin) return fail(403, 'Admins only.');
      const ids = Array.isArray(body.ids) ? body.ids.map((x) => str(x, 100)) : null;
      if (ids && ids.length) await redis('HDEL', 'issues', ...ids); else await redis('DEL', 'issues');
      return res.json({ ok: true });
    }

    return fail(400, 'Unknown action');
  } catch (e) {
    if (e && e.code && e.code < 500) return fail(e.code, e.message);          // our own, safe messages (e.g. Google sign-in)
    console.error('portal error', e);                                          // details stay in the Vercel logs
    return fail(e && e.code === 503 ? 503 : 500, e && e.code === 503 ? e.message : 'Server error. Please try again.');
  }
}

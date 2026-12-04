// readingChallenge.mjs
export const CHALLENGE_CONFIG = {
  TIMEZONE: 'Asia/Phnom_Penh',
  IDLE_TIMEOUT_SEC: 90,
  MAX_HEARTBEAT_DELTA_SEC: 35, // Reject/clamp spoofed heartbeat jumps

  // Base targets
  BASE_POINTS: 10,
  READER_TARGET_SEC: 15 * 60,        // 15 active min on 1 book
  RESEARCHER_MIN_DWELL_SEC: 2 * 60,  // < 2 min counts as 0 (anti tab-hopping)
  RESEARCHER_MIN_BOOKS: 3,           // 3+ unique qualifying books
  RESEARCHER_TARGET_SEC: 12 * 60,    // 12+ total active min across qualifying books

  // Overtime & Daily Cap
  OVERTIME_BLOCK_POINTS: 2,
  MAX_OVERTIME_POINTS: 10,
  DAILY_CAP_POINTS: 20,              // 10 base + 10 max overtime
  READER_OVERTIME_BLOCK_SEC: 10 * 60, // +2 pts per 10 extra active min
  RESEARCHER_OVERTIME_BLOCK_BOOKS: 2, // +2 pts per 2 extra unique qualifying books

  // Streaks & Bonuses
  STREAK_BONUS_INTERVAL: 3,          // +5 pts every 3 valid days
  STREAK_BONUS_POINTS: 5,
  MAX_REST_DAYS_PER_WEEK: 2,         // 1-2 rest days/week forgiveness
  ALL_ROUNDER_MIN_READER_DAYS: 2,
  ALL_ROUNDER_MIN_RESEARCHER_DAYS: 2,
  ALL_ROUNDER_BONUS_POINTS: 5,

  // Milestone Levels (total valid days)
  LEVELS: [
    { name: 'Platinum', minDays: 100 },
    { name: 'Gold', minDays: 60 },
    { name: 'Silver', minDays: 30 },
    { name: 'Bronze', minDays: 10 },
  ],
};

// --- Date, Week & Season Helpers ---

export function getTodayKey(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: CHALLENGE_CONFIG.TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date); // YYYY-MM-DD
}

export function shiftDateKey(dateStr, deltaDays) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return dt.toISOString().slice(0, 10);
}

export function getIsoWeekKey(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const dayNum = dt.getUTCDay() || 7;
  dt.setUTCDate(dt.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(dt.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil((((dt - yearStart) / 86400000) + 1) / 7);
  return `${dt.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export function getSeasonInfo(dateStr) {
  const [y, m] = dateStr.split('-').map(Number);
  // Semester 1: Jan-Jun, Semester 2: Jul-Dec (adjust months to match CamTech academic calendar)
  const term = m <= 6 ? 1 : 2;
  return {
    seasonId: `${y}-S${term}`,
    seasonLabel: `Semester ${term}, ${y}`,
    yearId: String(y),
  };
}

export function getLevelInfo(totalValidDays) {
  const levels = CHALLENGE_CONFIG.LEVELS;
  const current = levels.find((l) => totalValidDays >= l.minDays) || { name: 'Starter', minDays: 0 };
  const next = [...levels].reverse().find((l) => totalValidDays < l.minDays) || null;
  return {
    name: current.name,
    totalValidDays,
    nextLevel: next ? next.name : null,
    daysToNext: next ? next.minDays - totalValidDays : 0,
    nextMinDays: next ? next.minDays : current.minDays,
  };
}

// --- State Schema Initialization ---

export function ensureChallengeStore(db) {
  if (!db.readingChallenge) {
    db.readingChallenge = {
      users: {}, // { [userId]: { preferredMode, days: { [YYYY-MM-DD]: DayRecord }, weeklyBonuses: { [YYYY-Www]: { allRounderAwarded, awardedTrack, awardedAt } }, lastHeartbeatAt } }
    };
  }
  return db.readingChallenge;
}

function ensureUserRecord(store, userId) {
  if (!store.users[userId]) {
    store.users[userId] = {
      preferredMode: 'auto', // 'auto' | 'reader' | 'researcher'
      days: {},
      weeklyBonuses: {},
      lastHeartbeatAt: 0,
    };
  }
  return store.users[userId];
}

function ensureDayRecord(userRec, dateKey) {
  if (!userRec.days[dateKey]) {
    userRec.days[dateKey] = {
      date: dateKey,
      mode: userRec.preferredMode === 'auto' ? 'reader' : userRec.preferredMode,
      modeLockedByUser: userRec.preferredMode !== 'auto',
      bookDwell: {}, // { [bookId]: activeSeconds }
      baseCompleted: false,
      completedTrack: null, // 'reader' | 'researcher'
      basePts: 0,
      overtimePts: 0,
      dailyPts: 0,
      streakBonusPts: 0,
      quickCheck: null,
      completedAt: null,
    };
  }
  return userRec.days[dateKey];
}

// --- Core Two-Track Scoring & Dwell Floor ---

export function evaluateDayMetrics(day) {
  const cfg = CHALLENGE_CONFIG;
  const entries = Object.entries(day.bookDwell || {});

  // Reader: best single book active seconds
  let readerBestSec = 0;
  let readerBestBookId = null;
  let totalRawActiveSec = 0;

  // Researcher: strictly enforce 2-minute (120s) dwell floor
  const qualifyingBooks = [];
  let qualifyingTotalSec = 0;

  for (const [bookId, sec] of entries) {
    totalRawActiveSec += sec;
    if (sec > readerBestSec) {
      readerBestSec = sec;
      readerBestBookId = bookId;
    }
    if (sec >= cfg.RESEARCHER_MIN_DWELL_SEC) {
      qualifyingBooks.push(bookId);
      qualifyingTotalSec += sec;
    }
  }

  // Auto-detect track before base completion if user didn't lock mode manually
  if (!day.baseCompleted && !day.modeLockedByUser) {
    if (qualifyingBooks.length >= 2 && readerBestSec < cfg.READER_TARGET_SEC) {
      day.mode = 'researcher';
    } else if (readerBestSec >= cfg.READER_TARGET_SEC) {
      day.mode = 'reader';
    }
  }

  const activeTrack = day.completedTrack || day.mode;
  const readerBaseMet = readerBestSec >= cfg.READER_TARGET_SEC;
  const researcherBaseMet =
    qualifyingBooks.length >= cfg.RESEARCHER_MIN_BOOKS &&
    qualifyingTotalSec >= cfg.RESEARCHER_TARGET_SEC;

  const baseTargetMet = activeTrack === 'reader' ? readerBaseMet : researcherBaseMet;
  const quickCheckReady = !day.baseCompleted && baseTargetMet;

  // Overtime only unlocks AFTER base goal + Quick Check are passed
  let readerOvertimeBlocks = 0;
  let researcherOvertimeBlocks = 0;
  let readerNextOvertimeSec = cfg.READER_OVERTIME_BLOCK_SEC;
  let overtimePts = 0;

  if (day.baseCompleted) {
    if (activeTrack === 'reader') {
      // Additional active reading beyond the 15-minute base
      const extraSec = Math.max(0, totalRawActiveSec - cfg.READER_TARGET_SEC);
      readerOvertimeBlocks = Math.floor(extraSec / cfg.READER_OVERTIME_BLOCK_SEC);
      overtimePts = Math.min(cfg.MAX_OVERTIME_POINTS, readerOvertimeBlocks * cfg.OVERTIME_BLOCK_POINTS);
      readerNextOvertimeSec =
        overtimePts >= cfg.MAX_OVERTIME_POINTS
          ? 0
          : cfg.READER_OVERTIME_BLOCK_SEC - (extraSec % cfg.READER_OVERTIME_BLOCK_SEC);
    } else {
      // Every 2 additional unique qualifying books (>= 2 min each) beyond the base 3
      const extraBooks = Math.max(0, qualifyingBooks.length - cfg.RESEARCHER_MIN_BOOKS);
      researcherOvertimeBlocks = Math.floor(extraBooks / cfg.RESEARCHER_OVERTIME_BLOCK_BOOKS);
      overtimePts = Math.min(cfg.MAX_OVERTIME_POINTS, researcherOvertimeBlocks * cfg.OVERTIME_BLOCK_POINTS);
    }
  }

  day.basePts = day.baseCompleted ? cfg.BASE_POINTS : 0;
  day.overtimePts = overtimePts;
  day.dailyPts = Math.min(cfg.DAILY_CAP_POINTS, day.basePts + day.overtimePts);

  return {
    date: day.date,
    mode: activeTrack,
    modeLockedByUser: day.modeLockedByUser,
    bookDwell: day.bookDwell,
    totalActiveSec: totalRawActiveSec,
    readerBestSec,
    readerBestBookId,
    qualifyingBooks,
    qualifyingTotalSec,
    readerBaseMet,
    researcherBaseMet,
    quickCheckReady,
    baseCompleted: day.baseCompleted,
    completedTrack: day.completedTrack,
    basePts: day.basePts,
    overtimePts: day.overtimePts,
    dailyPts: day.dailyPts,
    dailyCap: cfg.DAILY_CAP_POINTS,
    readerOvertimeBlocks,
    researcherOvertimeBlocks,
    readerNextOvertimeSec,
  };
}

// --- Streak Engine with 1-2 Rest Days/Week Forgiveness ---

export function computeStreak(userRec, todayStr = getTodayKey()) {
  const validDates = new Set(
    Object.values(userRec.days)
      .filter((d) => d.baseCompleted)
      .map((d) => d.date)
  );

  if (validDates.size === 0) {
    return {
      current: 0,
      longest: 0,
      forgivenessUsed: 0,
      forgivenessMax: CHALLENGE_CONFIG.MAX_REST_DAYS_PER_WEEK,
      nextBonusIn: CHALLENGE_CONFIG.STREAK_BONUS_INTERVAL,
    };
  }

  const sorted = [...validDates].sort();
  const earliest = sorted[0];

  // Walk backwards from today (or yesterday if today isn't completed yet)
  let cursor = validDates.has(todayStr) ? todayStr : shiftDateKey(todayStr, -1);
  let current = 0;
  const restByWeek = {};

  while (cursor >= earliest) {
    const wk = getIsoWeekKey(cursor);
    if (validDates.has(cursor)) {
      current += 1;
    } else {
      restByWeek[wk] = (restByWeek[wk] || 0) + 1;
      if (restByWeek[wk] > CHALLENGE_CONFIG.MAX_REST_DAYS_PER_WEEK) {
        break;
      }
    }
    cursor = shiftDateKey(cursor, -1);
  }

  // Walk forwards for all-time longest streak
  let longest = 0;
  let run = 0;
  const fwdRestByWeek = {};
  let d = earliest;
  while (d <= todayStr) {
    const wk = getIsoWeekKey(d);
    if (validDates.has(d)) {
      run += 1;
      if (run > longest) longest = run;
    } else {
      fwdRestByWeek[wk] = (fwdRestByWeek[wk] || 0) + 1;
      if (fwdRestByWeek[wk] > CHALLENGE_CONFIG.MAX_REST_DAYS_PER_WEEK) {
        run = 0;
      }
    }
    d = shiftDateKey(d, 1);
  }

  const currentWeek = getIsoWeekKey(todayStr);
  const forgivenessUsed = Math.min(
    CHALLENGE_CONFIG.MAX_REST_DAYS_PER_WEEK,
    restByWeek[currentWeek] || 0
  );
  const mod = current % CHALLENGE_CONFIG.STREAK_BONUS_INTERVAL;
  const nextBonusIn = current === 0 ? CHALLENGE_CONFIG.STREAK_BONUS_INTERVAL : CHALLENGE_CONFIG.STREAK_BONUS_INTERVAL - mod;

  return {
    current,
    longest: Math.max(longest, current),
    forgivenessUsed,
    forgivenessMax: CHALLENGE_CONFIG.MAX_REST_DAYS_PER_WEEK,
    nextBonusIn,
  };
}

// --- Weekly All-Rounder Computation ---

export function computeWeeklyProgress(userRec, todayStr = getTodayKey()) {
  const weekKey = getIsoWeekKey(todayStr);
  let readerDays = 0;
  let researcherDays = 0;

  for (const day of Object.values(userRec.days)) {
    if (!day.baseCompleted) continue;
    if (getIsoWeekKey(day.date) !== weekKey) continue;
    if (day.completedTrack === 'reader') readerDays += 1;
    if (day.completedTrack === 'researcher') researcherDays += 1;
  }

  const bonusRec = userRec.weeklyBonuses[weekKey];
  return {
    weekKey,
    readerDays,
    researcherDays,
    targetReaderDays: CHALLENGE_CONFIG.ALL_ROUNDER_MIN_READER_DAYS,
    targetResearcherDays: CHALLENGE_CONFIG.ALL_ROUNDER_MIN_RESEARCHER_DAYS,
    allRounderAwarded: Boolean(bonusRec?.allRounderAwarded),
  };
}

// --- Mutations: Heartbeat, Mode Switch, Quick Check ---

export function recordActiveHeartbeat(db, userId, { bookId, deltaSec, isVisible, isIdle }) {
  const store = ensureChallengeStore(db);
  const userRec = ensureUserRecord(store, userId);
  const todayStr = getTodayKey();
  const day = ensureDayRecord(userRec, todayStr);

  // Strict server-side anti-idle validation
  if (!bookId || !isVisible || isIdle) {
    return { accepted: false, reason: 'inactive_or_missing_book', today: evaluateDayMetrics(day) };
  }

  const now = Date.now();
  const elapsedRealSec = userRec.lastHeartbeatAt
    ? Math.max(0, Math.floor((now - userRec.lastHeartbeatAt) / 1000))
    : CHALLENGE_CONFIG.MAX_HEARTBEAT_DELTA_SEC;

  // Clamp delta to real wall-clock elapsed time (+2s network jitter buffer) and max heartbeat ceiling
  const safeDelta = Math.max(
    0,
    Math.min(
      Math.floor(Number(deltaSec) || 0),
      elapsedRealSec + 2,
      CHALLENGE_CONFIG.MAX_HEARTBEAT_DELTA_SEC
    )
  );

  userRec.lastHeartbeatAt = now;

  if (safeDelta > 0) {
    day.bookDwell[bookId] = (day.bookDwell[bookId] || 0) + safeDelta;
  }

  return { accepted: true, creditedSec: safeDelta, today: evaluateDayMetrics(day) };
}

export function setReadingMode(db, userId, mode) {
  if (!['reader', 'researcher', 'auto'].includes(mode)) {
    throw new Error('Invalid mode. Expected reader, researcher, or auto.');
  }
  const store = ensureChallengeStore(db);
  const userRec = ensureUserRecord(store, userId);
  const todayStr = getTodayKey();
  const day = ensureDayRecord(userRec, todayStr);

  userRec.preferredMode = mode;
  if (!day.baseCompleted) {
    day.modeLockedByUser = mode !== 'auto';
    if (mode !== 'auto') day.mode = mode;
  }

  return evaluateDayMetrics(day);
}

export function submitQuickCheck(db, userId, payload) {
  const store = ensureChallengeStore(db);
  const userRec = ensureUserRecord(store, userId);
  const todayStr = getTodayKey();
  const day = ensureDayRecord(userRec, todayStr);
  const metrics = evaluateDayMetrics(day);

  if (day.baseCompleted) {
    return { passed: true, alreadyCompleted: true, today: metrics };
  }

  const track = payload.track || metrics.mode;
  if (track === 'reader') {
    if (!metrics.readerBaseMet) {
      return { passed: false, error: 'Complete 15 active minutes on 1 book before taking the Reader check.' };
    }
    const keyIdea = String(payload.keyIdea || '').trim();
    if (keyIdea.length < 15) {
      return { passed: false, error: 'Please write a brief summary (at least 15 characters) of one key idea.' };
    }
    day.quickCheck = { track: 'reader', keyIdea, bookId: metrics.readerBestBookId, submittedAt: new Date().toISOString() };
  } else if (track === 'researcher') {
    if (!metrics.researcherBaseMet) {
      return { passed: false, error: 'Read at least 3 books for 2+ active minutes each (12+ min total) first.' };
    }
    const sources = Array.isArray(payload.sources) ? [...new Set(payload.sources)] : [];
    const validSources = sources.filter((id) => metrics.qualifyingBooks.includes(id));
    const finding = String(payload.finding || '').trim();
    if (validSources.length < 2) {
      return { passed: false, error: 'Select at least 2 books you read for 2+ active minutes today.' };
    }
    if (finding.length < 15) {
      return { passed: false, error: 'Please describe what you found across your sources (at least 15 characters).' };
    }
    day.quickCheck = { track: 'researcher', sources: validSources, finding, submittedAt: new Date().toISOString() };
  } else {
    return { passed: false, error: 'Unknown track.' };
  }

  // Mark base complete & award +10 base points
  day.baseCompleted = true;
  day.completedTrack = track;
  day.mode = track;
  day.completedAt = new Date().toISOString();

  // Check 3-Day Streak Bonus (+5 pts)
  const streak = computeStreak(userRec, todayStr);
  let streakBonusAwarded = 0;
  if (streak.current > 0 && streak.current % CHALLENGE_CONFIG.STREAK_BONUS_INTERVAL === 0 && !day.streakBonusPts) {
    day.streakBonusPts = CHALLENGE_CONFIG.STREAK_BONUS_POINTS;
    streakBonusAwarded = CHALLENGE_CONFIG.STREAK_BONUS_POINTS;
  }

  // Check Weekly All-Rounder Bonus (+5 pts + badge)
  const weekly = computeWeeklyProgress(userRec, todayStr);
  let allRounderAwardedNow = false;
  if (
    !weekly.allRounderAwarded &&
    weekly.readerDays >= CHALLENGE_CONFIG.ALL_ROUNDER_MIN_READER_DAYS &&
    weekly.researcherDays >= CHALLENGE_CONFIG.ALL_ROUNDER_MIN_RESEARCHER_DAYS
  ) {
    userRec.weeklyBonuses[weekly.weekKey] = {
      allRounderAwarded: true,
      awardedTrack: track,
      awardedDate: todayStr,
      bonusPts: CHALLENGE_CONFIG.ALL_ROUNDER_BONUS_POINTS,
    };
    allRounderAwardedNow = true;
  }

  const updatedToday = evaluateDayMetrics(day);
  return {
    passed: true,
    today: updatedToday,
    streak: computeStreak(userRec, todayStr),
    weekly: computeWeeklyProgress(userRec, todayStr),
    bonusesEarnedNow: {
      basePts: CHALLENGE_CONFIG.BASE_POINTS,
      streakBonusPts: streakBonusAwarded,
      allRounderBonusPts: allRounderAwardedNow ? CHALLENGE_CONFIG.ALL_ROUNDER_BONUS_POINTS : 0,
    },
  };
}

// --- Separate Reader & Researcher Leaderboards (Season & All-Year) ---

export function buildLeaderboards(db, userDirectory = {}, todayStr = getTodayKey()) {
  const store = ensureChallengeStore(db);
  const { seasonId, seasonLabel, yearId } = getSeasonInfo(todayStr);

  const scopes = {
    season: { readers: [], researchers: [] },
    allYear: { readers: [], researchers: [] },
  };

  for (const [userId, userRec] of Object.entries(store.users)) {
    const profile = userDirectory[userId] || { id: userId, name: `Student ${userId}` };
    const allValidDays = Object.values(userRec.days).filter((d) => d.baseCompleted);
    const level = getLevelInfo(allValidDays.length);
    const hasAllRounderEver = Object.values(userRec.weeklyBonuses).some((b) => b.allRounderAwarded);

    const tally = {
      season: { readerPts: 0, readerDays: 0, researcherPts: 0, researcherDays: 0, allRounder: false },
      allYear: { readerPts: 0, readerDays: 0, researcherPts: 0, researcherDays: 0, allRounder: false },
    };

    for (const day of allValidDays) {
      const sInfo = getSeasonInfo(day.date);
      const pts = (day.dailyPts || 0) + (day.streakBonusPts || 0);
      const isReader = day.completedTrack === 'reader';

      if (sInfo.seasonId === seasonId) {
        if (isReader) { tally.season.readerPts += pts; tally.season.readerDays += 1; }
        else { tally.season.researcherPts += pts; tally.season.researcherDays += 1; }
      }
      if (sInfo.yearId === yearId) {
        if (isReader) { tally.allYear.readerPts += pts; tally.allYear.readerDays += 1; }
        else { tally.allYear.researcherPts += pts; tally.allYear.researcherDays += 1; }
      }
    }

    // Credit weekly All-Rounder +5 bonus to the track/scope where it was unlocked
    for (const bonus of Object.values(userRec.weeklyBonuses)) {
      if (!bonus.allRounderAwarded || !bonus.awardedDate) continue;
      const sInfo = getSeasonInfo(bonus.awardedDate);
      const bPts = bonus.bonusPts || CHALLENGE_CONFIG.ALL_ROUNDER_BONUS_POINTS;
      const isReader = bonus.awardedTrack === 'reader';

      if (sInfo.seasonId === seasonId) {
        tally.season.allRounder = true;
        if (isReader) tally.season.readerPts += bPts; else tally.season.researcherPts += bPts;
      }
      if (sInfo.yearId === yearId) {
        tally.allYear.allRounder = true;
        if (isReader) tally.allYear.readerPts += bPts; else tally.allYear.researcherPts += bPts;
      }
    }

    for (const scopeKey of ['season', 'allYear']) {
      const t = tally[scopeKey];
      if (t.readerPts > 0 || t.readerDays > 0) {
        scopes[scopeKey].readers.push({
          userId,
          name: profile.name,
          points: t.readerPts,
          validDays: t.readerDays,
          level: level.name,
          allRounder: t.allRounder || hasAllRounderEver,
        });
      }
      if (t.researcherPts > 0 || t.researcherDays > 0) {
        scopes[scopeKey].researchers.push({
          userId,
          name: profile.name,
          points: t.researcherPts,
          validDays: t.researcherDays,
          level: level.name,
          allRounder: t.allRounder || hasAllRounderEver,
        });
      }
    }
  }

  const sortBoard = (arr) =>
    arr.sort((a, b) => b.points - a.points || b.validDays - a.validDays || a.name.localeCompare(b.name));

  return {
    seasonId,
    seasonLabel,
    yearId,
    season: {
      readers: sortBoard(scopes.season.readers),
      researchers: sortBoard(scopes.season.researchers),
    },
    allYear: {
      readers: sortBoard(scopes.allYear.readers),
      researchers: sortBoard(scopes.allYear.researchers),
    },
  };
}

// --- Full Payload for ChallengePanel.jsx ---

export function getChallengeSummary(db, userId, userDirectory = {}) {
  const store = ensureChallengeStore(db);
  const userRec = ensureUserRecord(store, userId);
  const todayStr = getTodayKey();
  const day = ensureDayRecord(userRec, todayStr);
  const totalValidDays = Object.values(userRec.days).filter((d) => d.baseCompleted).length;

  return {
    today: evaluateDayMetrics(day),
    streak: computeStreak(userRec, todayStr),
    weekly: computeWeeklyProgress(userRec, todayStr),
    level: getLevelInfo(totalValidDays),
    leaderboards: buildLeaderboards(db, userDirectory, todayStr),
  };
}

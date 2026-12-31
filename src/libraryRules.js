// Points for library (paper) books: the reader fills in the A5 answer sheet (the same 10 questions as on the site),
// the library checks it when the book comes back and types the score in Admin -> Library Books. Used by the page and by api/portal.mjs.
export const LIB = {
  QUESTIONS: 10, EACH: 100, MAX: 1000,     // 10 answers, up to 100 points each
  STEP: 50,                                // an answer gets 0, 50 or 100
  MAX_MONTH: 4,                            // at most this many books a month for one person
};
// Books that came back before the answer sheets: PTS for each book, added by itself when the list comes from Koha (api/portal.mjs, giftBooks).
// Dated on the day of the return, so they count in that term and in All time, not in the challenge that starts on 1 January 2027.
// Every return up to TO counts. People without an account wait in the list on Admin -> Library Books.
export const EARLY = { TO: '2026-12-31', PTS: 1000 };
// An e-book finished on the site: an admin gives 0 to 10 for the 10 answers, each step is EACH points.
export const EBOOK = { EACH: 50, MAX: 500, MAX_MONTH: 4 };
export const libPoints = (score, late) => (late ? Math.round(score / 2) : score);      // a late book gives half

// Who is this Koha reader on the site? First the school email, then the name: same words in any order ("Pich Soksovann" = "SOKSOVANN Pich").
const words = (n) => [...new Set(String(n || '').normalize('NFKC').toLowerCase().split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean))].sort();
export const nameKey = (n) => { const k = words(n).join(''); return k.length >= 6 ? k : ''; };      // too short is not safe to match
// people: [{ email, name }] -> (email, name in Koha) -> { to: account email or '', how: 'email' | 'name' | 'check' (email and name do not agree) | 'many' | '' }
export function matcher(people) {
  const mails = new Map(people.map((p) => [p.email, p.name])), byName = new Map();
  for (const p of people) { const k = nameKey(p.name); if (k) byName.set(k, [...(byName.get(k) || []), p.email]); }
  return (email, name) => {
    const same = byName.get(nameKey(name)) || [];
    if (mails.has(email)) {
      const mine = words(mails.get(email));
      if (!words(name).length || same.includes(email) || words(name).some((w) => w.length > 1 && mine.includes(w))) return { to: email, how: 'email' };
      return { to: same.length === 1 ? same[0] : email, how: 'check' };
    }
    return same.length === 1 ? { to: same[0], how: 'name' } : { to: '', how: same.length ? 'many' : '' };
  };
}

// Readers without an account on the All time board: "Senior Un Reaksmey", "Staff Sopheak Yeng". An admin can change the name and the word.
export const KINDS = { senior: 'Senior', student: 'Student', staff: 'Staff', reader: 'Reader' };
// 6023010015@ or b227998ur@ = student (6026... and later: still a new student), name.surname@ = staff, no school email = reader
export function kindOf(email) {
  const id = String(email || '').split('@')[0];
  if (!id) return 'reader';
  if (!/\d{4}/.test(id)) return 'staff';
  const y = id.match(/60(\d\d)\d{6}/);
  return y && Number(y[1]) >= 26 ? 'student' : 'senior';
}
export const notPerson = (email, name) => /library/i.test(`${String(email).split('@')[0]} ${name}`);      // the library's own card is not shown

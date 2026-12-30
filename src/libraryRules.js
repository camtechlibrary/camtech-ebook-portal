// Points for library (paper) books: the reader fills in the A5 answer sheet (the same 10 questions as on the site),
// the library checks it when the book comes back and types the score in Admin -> Library Books. Used by the page and by api/portal.mjs.
export const LIB = {
  QUESTIONS: 10, EACH: 100, MAX: 1000,     // 10 answers, up to 100 points each
  STEP: 50,                                // an answer gets 0, 50 or 100
  MAX_MONTH: 4,                            // at most this many books a month for one person
};
// Books that came back before the answer sheets existed: one thank-you of PTS for each person (not for each book), given once by an admin.
// It is dated on the day of the last return, so it counts in that term and in All time, not in the challenge that starts on 1 January 2027.
export const EARLY = { FROM: '2026-10-20', TO: '2026-12-31', PTS: 300, ID: 'early', TITLE: 'Books returned before the answer sheets' };
export const libPoints = (score, late) => (late ? Math.round(score / 2) : score);      // a late book gives half

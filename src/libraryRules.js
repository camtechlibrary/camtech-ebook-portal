// Points for library (paper) books: the reader fills in the A5 answer sheet (the same 10 questions as on the site),
// the library checks it when the book comes back and types the score in Admin -> Library Books. Used by the page and by api/portal.mjs.
export const LIB = {
  QUESTIONS: 10, EACH: 100, MAX: 1000,     // 10 answers, up to 100 points each
  STEP: 50,                                // an answer gets 0, 50 or 100
  MAX_MONTH: 4,                            // at most this many books a month for one person
};
export const libPoints = (score, late) => (late ? Math.round(score / 2) : score);      // a late book gives half

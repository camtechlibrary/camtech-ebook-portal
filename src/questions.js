// The same 10 questions for every book, on the site and on the paper answer sheet (public/answer-sheet-a5-*.pdf and -a4-*.pdf).
// If you change them: make new sheets, keep the older list below, and raise QV, so old answers stay with the questions they answered.
export const QV = 2;
export const QUESTIONS = [
  'What is this book about? Write the main idea, or the story, in 2 or 3 sentences.',
  'Choose one sentence, example or scene that stayed with you. Give the page number and say why.',
  'What are the three most important things you learned from this book?',
  'Which chapter or section did you find most useful, and why?',
  'What is one idea in the book that you agree with, and why?',
  'What is one idea that you disagree with or question, and why?',
  'How can you apply what you learned to your studies, work or daily life?',
  'How does this book connect to something you studied, or did at work or in your life?',
  'What was difficult or confusing in this book, and how did you handle it?',
  'Who would you recommend this book to, and why? If nobody, why not?',
];
// Until 31 December 2026
const FIRST = [
  'What is the main topic or central idea of this book?',
  'Who is the intended audience, and who would benefit most from reading it?',
  'What are the three most important things you learned from this book?',
  'Which chapter or section did you find most useful, and why?',
  'What is one idea in the book that you agree with, and why?',
  'What is one idea that you disagree with or question, and why?',
  'How can you apply what you learned to your studies, work or daily life?',
  'How does this book connect to something you learned in class or experienced before?',
  'What was difficult or confusing in this book, and how did you handle it?',
  'Would you recommend this book to a classmate? Explain your opinion.',
];
export const questionsOf = (qv) => (qv === QV ? QUESTIONS : FIRST);

import React from 'react';
import { X } from 'lucide-react';

// The rules in simple words. The numbers must match CH at the top of api/portal.mjs.
const RULES = [
  ['Reader', '100 points', 'Read one book for 15 minutes in a day, then answer the quick check.'],
  ['Researcher', '100 points', 'Read 3 different books in a day, at least 2 minutes each and 12 minutes in total, then answer the quick check.'],
  ['Extra points', 'up to 200 more', 'After your daily goal: +10 for every 2 more minutes (Reader), or +10 for every new book you read for 2 minutes (Researcher).'],
  ['Streak', '+50', 'For every 3 reading days in a row. You may rest up to 2 days a week without losing it.'],
  ['All-Rounder', '+200 a week', 'Do 2 Reader days and 2 Researcher days in the same week (Monday to Sunday).'],
  ['Finished e-book', 'up to 500 a book', 'Finish an e-book here (at least 30 minutes of reading) and answer the 10 questions. The library checks your answers. Up to 4 e-books a month. The same book counts once.'],
  ['Library books', 'up to 1000 a book', 'Borrow a paper book from the library and answer the 10 questions on the answer sheet. The library checks it when you return the book. A late book gives half. Up to 4 books a month.'],
  ['Library books before 2027', '1000 a book', 'Every library book returned before 1 January 2027 gives 1000 points, only in All time. From 1 January 2027, a book needs an answer sheet.'],
  ['Book Club', '+1000 a session', 'Come to a Book Club session in person. The organiser confirms you were there. Absent gives 0.'],
];
export default function HowPoints({ onClose }) {
  return (
    <section className="bg-slate-900 border border-amber-500/40 rounded-2xl p-5 space-y-3">
      <div className="flex items-center justify-between"><h3 className="font-bold text-slate-100 font-serif">How points work</h3>{onClose && <button onClick={onClose} aria-label="Close" className="p-1 text-slate-400 hover:text-slate-100"><X className="w-4 h-4" /></button>}</div>
      <dl className="divide-y divide-slate-800">
        {RULES.map(([name, pts, text]) => (
          <div key={name} className="py-2.5 grid sm:grid-cols-[110px_120px_1fr] gap-x-4 gap-y-0.5 text-sm">
            <dt className="font-bold text-slate-100">{name}</dt><dd className="font-mono text-amber-400 font-semibold">{pts}</dd><dd className="text-slate-300">{text}</dd>
          </div>))}
      </dl>
      <p className="text-xs text-slate-400">Each day counts as Reader or Researcher, not both, with at most 300 points a day from reading. Time counts only while a book is open and you are reading it. Points never reset.</p>
      <p className="text-xs text-slate-400">On 30 December 2026 all points became 10 times bigger, for everyone. The ranking did not change.</p>
    </section>
  );
}

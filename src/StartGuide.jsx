import { BoxSnow } from './coverArt.jsx';
import React, { useState } from 'react';
import { CheckCircle, X } from 'lucide-react';

// "Start here": three steps that tick themselves off. Shown until the first reading day is done, or until the person closes it.
const KEY = 'camtech_guide_closed';
const wasClosed = (email) => { try { return localStorage.getItem(KEY) === email; } catch { return false; } };
export default function StartGuide({ user, challenge: c, opened, onBrowse, onContinue, onQa, onHelp }) {
  const [closed, setClosed] = useState(() => wasClosed(user.email));
  if (closed || !c?.stats || c.stats.totalDays > 0) return null;
  const min = Math.floor(c.reader.targetSec / 60), read = c.reader.bestSec >= c.reader.targetSec || !!c.qaReady, done = Math.min(min, Math.floor(c.reader.bestSec / 60));
  const steps = [
    [opened, 'Choose a book', 'Search by title or subject, or pick one from the list below.', <button key="b" onClick={onBrowse}>Find a book</button>],
    [read, `Read it for ${min} minutes`, read ? 'Well done!' : `You have read ${done} of ${min} minutes today. The timer runs only while the book is open and you are turning or scrolling pages.`, opened && !read ? <button key="c" onClick={onContinue}>Continue reading</button> : null],
    [false, 'Answer the quick check', `Write one idea you learned. Then you get ${c.baseMax} points and appear on the leaderboard.`, read ? <button key="q" onClick={onQa}>Answer now</button> : null],
  ];
  const now = steps.findIndex(([ok]) => !ok);
  const close = () => { try { localStorage.setItem(KEY, user.email); } catch {} setClosed(true); };
  return (
    <section aria-labelledby="start-title" className="snowy has-snow relative bg-slate-900 border border-blue-500/40 rounded-2xl p-5 shadow-lg"><BoxSnow />
      <button onClick={close} aria-label="Close the guide" className="absolute top-4 right-4 p-1 text-slate-400 hover:text-slate-100"><X className="w-4 h-4" /></button>
      <h3 id="start-title" className="font-bold text-slate-100 font-serif pr-8">New here? Get your first {c.baseMax} points today</h3>
      <ol className="mt-4 grid md:grid-cols-3 gap-x-8 gap-y-5">
        {steps.map(([ok, name, text, action], i) => (
          <li key={name} className="flex gap-3">
            {ok ? <CheckCircle className="w-6 h-6 text-emerald-400 shrink-0" /> : <span className={`w-6 h-6 rounded-full shrink-0 flex items-center justify-center text-xs font-bold ${i === now ? 'bg-amber-500 text-[#020617]' : 'bg-slate-800 text-slate-300'}`}>{i + 1}</span>}
            <div className="min-w-0"><div className="text-sm font-bold text-slate-100">{name}{ok && <span className="sr-only"> (done)</span>}</div><p className="text-xs text-slate-300 mt-0.5">{text}</p>
              {i === now && action && React.cloneElement(action, { className: 'mt-2.5 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#020617] text-xs font-bold' })}</div>
          </li>))}
      </ol>
      <button onClick={onHelp} className="mt-4 text-xs font-semibold text-amber-400 hover:underline">More help</button>
    </section>
  );
}

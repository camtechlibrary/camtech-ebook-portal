import React, { useEffect, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';

const MAX = 200;
export const norm = (s) => s.toLowerCase().replace(/\s+/g, ' ');
// Search inside the open book. getText(n) gives the text of page or part n (1, 2, 3...).
export default function BookSearch({ total, unit, getText, onGo, onQuery }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [hits, setHits] = useState([]);
  const [state, setState] = useState(null);     // null | { at } while searching | { done, empty }
  const run = useRef(0);
  const box = useRef(null);
  useEffect(() => () => { run.current++; }, []);
  const search = async (e) => {
    e.preventDefault();
    const want = norm(q.trim()); if (want.length < 2) return;
    const me = ++run.current, found = []; let letters = 0;
    setHits([]); onQuery?.(want); setState({ at: 0 });
    for (let n = 1; n <= total && found.length < MAX; n++) {
      let text = ''; try { text = norm(await getText(n)); } catch { /* unreadable page */ }
      if (run.current !== me) return;
      letters += text.trim().length;
      for (let i = text.indexOf(want); i >= 0 && found.length < MAX; i = text.indexOf(want, i + want.length)) found.push({ page: n, before: text.slice(Math.max(0, i - 40), i), match: text.slice(i, i + want.length), after: text.slice(i + want.length, i + want.length + 60) });
      if (n % 10 === 0 || n === total) { setHits([...found]); setState({ at: n }); }
    }
    setHits(found); setState({ done: true, empty: letters < total * 5 });
  };
  const close = () => { run.current++; setOpen(false); setHits([]); setState(null); onQuery?.(''); };
  if (!open) return <button onClick={() => { setOpen(true); setTimeout(() => box.current?.focus(), 0); }} disabled={!total} title="Search inside this book" aria-label="Search inside this book" className="p-1.5 rounded-md bg-slate-800 hover:bg-slate-700 disabled:opacity-40"><Search className="w-4 h-4" /></button>;
  return (
    <div className="relative">
      <form onSubmit={search} className="flex items-center gap-1">
        <input ref={box} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search in this book" aria-label="Search in this book" className="w-36 sm:w-48 bg-slate-950 border border-slate-700 rounded-md py-1 px-2 text-slate-100" />
        <button aria-label="Search" className="p-1.5 rounded-md bg-amber-500 text-[#020617]"><Search className="w-4 h-4" /></button>
        <button type="button" onClick={close} aria-label="Close search" className="p-1.5 rounded-md bg-slate-800 hover:bg-slate-700"><X className="w-4 h-4" /></button>
      </form>
      {state && (
        <div className="absolute right-0 top-full mt-2 z-30 w-72 sm:w-80 max-h-[60vh] overflow-y-auto bg-slate-900 border border-slate-700 rounded-xl shadow-2xl text-left">
          <div className="sticky top-0 bg-slate-900 px-3 py-2 border-b border-slate-800 text-[11px] text-slate-400" role="status">
            {!state.done ? `Searching ${unit.toLowerCase()} ${state.at} of ${total}… ${hits.length} found` : state.empty ? 'This book is made of scanned pictures, so its text cannot be searched.' : `${hits.length >= MAX ? `First ${MAX}` : hits.length} found`}
          </div>
          {hits.map((h, i) => <button key={i} onClick={() => onGo(h.page)} className="block w-full text-left px-3 py-2 hover:bg-slate-800 border-b border-slate-800/60"><span className="text-[11px] font-bold text-amber-400">{unit} {h.page}</span><span className="block text-xs text-slate-300 break-words">…{h.before}<mark className="bg-amber-400 text-[#020617] rounded-sm">{h.match}</mark>{h.after}…</span></button>)}
        </div>)}
    </div>
  );
}

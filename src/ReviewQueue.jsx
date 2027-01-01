import React, { useCallback, useEffect, useState } from 'react';
import { questionsOf } from './questions.js';
import { ClipboardCheck, RefreshCw } from 'lucide-react';

const time = (s) => { const m = Math.round((s || 0) / 60); return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`; };

// Admin -> Answers: finished books. done = false: no score yet, oldest first. done = true: already scored, newest first.
export default function ReviewQueue({ api, books, flash, onCount, onOpenPerson, refreshKey, done = false }) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState('');
  const [sure, setSure] = useState('');
  const load = useCallback(async () => {
    setErr('');
    try { const d = await api('reviews', { done }); setData(d); if (!done) onCount(d.count); } catch (e) { setErr(e.message); }
  }, [api, onCount, done]);
  useEffect(() => { load(); }, [load, refreshKey]);
  const saved = (d) => (d.why ? `Score saved, no points: ${d.why}` : `Score saved: +${d.points} points.`);
  const act = async (r, action, extra, msg) => {
    setBusy(`${r.email}|${r.bookId}`);
    try { const d = await api(action, { email: r.email, bookId: r.bookId, ...extra }); setSure(''); flash(msg || saved(d)); await load(); } catch (e) { flash(e.message); }
    setBusy('');
  };
  return (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4 shadow-xl">
      <div className="flex items-center justify-between gap-3">
        <h3 className="font-bold text-slate-100 text-lg font-serif flex items-center gap-2"><ClipboardCheck className="w-5 h-5 text-amber-400" /> {done ? 'Checked answers' : 'Answers to check'}{data ? ` (${data.count})` : ''}</h3>
        <button onClick={load} className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold flex items-center gap-1.5"><RefreshCw className="w-3.5 h-3.5" /> Refresh</button>
      </div>
      <p className="text-xs text-slate-400">Same rule for everyone: 10 = own words with details from the book, 5 = short or general, 0 = copied or written by AI. Each step gives 50 points, up to 4 e-books a month.</p>
      {err && <p className="text-xs text-rose-400">{err}</p>}
      {!data && !err && <p className="text-xs text-slate-400">Loading...</p>}
      {data && data.list.length === 0 && <p className="text-xs text-slate-400">{done ? 'No checked answers yet.' : 'Nothing to check. When someone finishes a book and answers the 10 questions, it appears here.'}</p>}
      {data && data.list.length > 0 && <div className="space-y-3 max-h-[70vh] overflow-y-auto">{data.list.map((r) => {
        const key = `${r.email}|${r.bookId}`, title = books.find((b) => b.id === r.bookId)?.title || r.title || 'Untitled book';
        const part = r.page && r.totalPages ? Math.round((r.page / r.totalPages) * 100) : null;
        return (
          <div key={key} className="bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-2 text-xs">
            <div className="flex justify-between gap-3 flex-wrap">
              <div className="min-w-0"><div className="font-bold text-sm text-slate-100 break-words">{title}</div>
                <button onClick={() => onOpenPerson(r.email)} className="text-amber-400 hover:underline">{r.name}</button><span className="text-slate-400"> ({r.type})</span></div>
              <span className="text-slate-400 shrink-0">{new Date(r.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
            </div>
            <div className="text-slate-400">Read time {time(r.seconds)}{part !== null && <> • <span className={part < 50 ? 'text-amber-400 font-semibold' : ''}>last page {r.page} of {r.totalPages} ({part}%)</span></>}</div>
            <details open={!done}><summary className="cursor-pointer text-amber-400 font-semibold">Read the 10 answers</summary>
              <div className="mt-2 space-y-2">{r.answers.map((a, i) => <div key={i}><div className="text-slate-400 text-[11px]">{i + 1}. {questionsOf(r.qv)[i]}</div><div className="text-slate-200 whitespace-pre-wrap break-words">{a}</div></div>)}</div></details>
            <div className="flex items-center gap-2 flex-wrap pt-1">
              <label className="flex items-center gap-2 text-slate-300">Score
                <select value={done ? r.score : ''} disabled={busy === key} onChange={(e) => act(r, 'rateQuiz', { score: Number(e.target.value), title })} className="px-2 py-1.5 bg-slate-900 border border-slate-800 rounded-lg text-slate-200 text-xs">
                  <option value="" disabled>Choose 0–10</option>{Array.from({ length: 11 }, (_, n) => <option key={n} value={n}>{n} (+{n * 50} points)</option>)}</select></label>
              {sure === key ? <><span className="text-slate-300">Reject? The book becomes unfinished.</span>
                <button disabled={busy === key} onClick={() => act(r, 'revoke', { title }, 'Answers rejected.')} className="px-3 py-1.5 rounded-lg bg-rose-600 text-white font-bold">Yes, reject</button>
                <button onClick={() => setSure('')} className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-300">Cancel</button></>
                : <button onClick={() => setSure(key)} className="px-3 py-1.5 rounded-lg bg-rose-600/20 text-rose-400 hover:bg-rose-600 hover:text-white font-bold">Reject answers</button>}
              {done && <span className={r.points ? 'text-emerald-400 font-semibold' : 'text-amber-400'}>{r.points ? `+${r.points} points` : 'No points'}</span>}
              {done && !r.points && r.score > 0 && <button disabled={busy === key} onClick={() => act(r, 'rateQuiz', { score: r.score, title })} className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold">Add points for {r.score}/10</button>}
              {done && r.by && <span className="text-slate-400">Checked by {r.by}</span>}
            </div>
          </div>);
      })}</div>}
      {data && data.count > data.list.length && <p className="text-xs text-slate-400">Showing the {done ? 'newest' : 'oldest'} {data.list.length} of {data.count}.</p>}
    </div>
  );
}

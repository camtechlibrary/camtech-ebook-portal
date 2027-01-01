import React, { useState } from 'react';
import { X, HelpCircle, Check, AlertCircle } from 'lucide-react';

const inputCls = 'w-full px-4 py-3 bg-slate-950 border border-slate-800 rounded-xl text-slate-100 placeholder-slate-500 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500';
// The quick check after the daily goal: 100 more points
export default function ChallengeQA({ challenge: c, books, api, onClose, onDone }) {
  const opts = c.qaOptions?.length ? c.qaOptions : c.qaReady ? [c.qaReady] : [];
  const [track, setTrack] = useState(c.qaReady || opts[0] || 'reader');
  const [idea, setIdea] = useState('');
  const [found, setFound] = useState('');
  const [sources, setSources] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const title = (id) => books.find((b) => b.id === id)?.title || 'Untitled book';
  const qualified = Object.entries(c.books || {}).filter(([, s]) => s >= c.researcher.minBookSec).sort((a, b) => b[1] - a[1]);
  const toggle = (id) => setSources((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : cur.length >= 2 ? [cur[1], id] : [...cur, id]));
  const submit = async (e) => {
    e.preventDefault(); setError(''); setBusy(true);
    try {
      const answers = track === 'reader' ? { idea } : { sources, found };
      const d = await api('challengeQa', { track, answers });
      onDone(d.challenge, d.earned); onClose();
    } catch (err) { setError(err.message); }
    setBusy(false);
  };
  return (
    <div className="fixed inset-0 z-[75] bg-slate-950/90 backdrop-blur-sm flex items-center justify-center p-4">
      <form onSubmit={submit} className="bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-8 max-w-lg w-full space-y-4 shadow-2xl relative max-h-[92vh] overflow-y-auto">
        <button type="button" onClick={onClose} className="absolute top-5 right-5 text-slate-400 hover:text-slate-100"><X className="w-5 h-5" /></button>
        <div><h3 className="text-lg font-bold text-slate-100 font-serif flex items-center gap-2"><HelpCircle className="w-5 h-5 text-amber-400" /> Quick check: get +{c.answerMax} points</h3>
          <p className="text-[11px] text-slate-400 mt-1">You reached today's {track === 'reader' ? 'Reader' : 'Researcher'} goal and have 100 points. Answer in your own words to get 100 more. You can also close this and answer later today.</p></div>
        {opts.length > 1 && (
          <div className="flex bg-slate-950 p-1 rounded-xl border border-slate-800">
            {opts.map((t) => <button type="button" key={t} onClick={() => { setTrack(t); setError(''); }} className={`flex-1 py-2 rounded-lg text-xs font-bold ${track === t ? 'bg-amber-500 text-[#020617]' : 'text-slate-400'}`}>{t === 'reader' ? 'Reader check' : 'Researcher check'}</button>)}
          </div>)}
        {track === 'reader' ? (
          <label className="block space-y-1.5">
            <span className="text-sm font-semibold text-slate-200">What was one key idea from <i className="text-amber-400 not-italic">{title(c.reader.bestBookId)}</i>?</span>
            <textarea rows={4} className={inputCls} value={idea} onChange={(e) => setIdea(e.target.value)} placeholder="Explain one idea you learned, in your own words…" />
            <span className={`block text-[11px] text-right font-mono ${idea.trim().length >= 40 ? 'text-emerald-400' : 'text-slate-500'}`}>{idea.trim().length} / 40</span>
          </label>
        ) : (
          <>
            <div className="space-y-1.5">
              <span className="text-sm font-semibold text-slate-200">Which 2 sources did you use?</span>
              <div className="space-y-1.5">{qualified.map(([id, s]) => (
                <label key={id} className={`flex items-center gap-2 p-2.5 rounded-xl border cursor-pointer text-xs ${sources.includes(id) ? 'border-amber-500 bg-amber-500/10' : 'border-slate-800 bg-slate-950'}`}>
                  <input type="checkbox" checked={sources.includes(id)} onChange={() => toggle(id)} className="accent-amber-500" /><span className="flex-1 text-slate-100 line-clamp-1">{title(id)}</span><span className="font-mono text-slate-400">{Math.floor(s / 60)} min</span></label>))}</div>
              <span className="block text-[11px] text-slate-500">Choose exactly 2 of the books you read for at least 2 minutes today.</span>
            </div>
            <label className="block space-y-1.5">
              <span className="text-sm font-semibold text-slate-200">What did you find?</span>
              <textarea rows={4} className={inputCls} value={found} onChange={(e) => setFound(e.target.value)} placeholder="What did you learn about your topic?" />
              <span className={`block text-[11px] text-right font-mono ${found.trim().length >= 60 ? 'text-emerald-400' : 'text-slate-500'}`}>{found.trim().length} / 60</span>
            </label>
          </>)}
        {error && <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs flex items-center gap-2"><AlertCircle className="w-4 h-4 shrink-0" /> {error}</div>}
        <button disabled={busy} type="submit" className="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-[#020617] font-bold text-sm flex items-center justify-center gap-2"><Check className="w-4 h-4" /> {busy ? 'Checking…' : `Send and get +${c.answerMax}`}</button>
      </form>
    </div>
  );
}

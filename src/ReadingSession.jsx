import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Timer, PauseCircle, Play, CheckCircle, HelpCircle, EyeOff } from 'lucide-react';

export const IDLE_MS = 90 * 1000;     // no scroll / click / key / page change for 90 s = idle (timer pauses)
export const fmtClock = (sec) => { const s = Math.max(0, Math.floor(sec || 0)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

// Counts ACTIVE reading time for the open book: tab visible + window focused + an interaction in the last 90 s.
// Every minute it tells the server how many active seconds it counted (the server never accepts more than real elapsed time).
export default function ReadingSession({ api, bookId, enabled, opening = false, big = false, senses, challenge, onResult, onOpenQa }) {
  const [status, setStatus] = useState('active');
  const [acc, setAcc] = useState(0);
  const lastInt = useRef(Date.now());
  const accrued = useRef(0);
  const lastTick = useRef(Date.now());
  const sending = useRef(false);
  const cb = useRef(onResult); cb.current = onResult;
  const mark = useCallback(() => { lastInt.current = Date.now(); }, []);

  useEffect(() => {
    if (!enabled) return undefined;
    lastInt.current = Date.now(); lastTick.current = Date.now(); accrued.current = 0;
    const flush = async (min) => {
      const sec = Math.floor(accrued.current);
      if (sec < min || sending.current) return;
      sending.current = true; accrued.current -= sec;
      try { const d = await api('heartbeat', { bookId, active: Math.min(sec, 70) }); cb.current?.(d); }
      catch { accrued.current += sec; }
      sending.current = false;
    };
    const tick = setInterval(() => {
      const now = Date.now(), dt = Math.min(2000, now - lastTick.current); lastTick.current = now;
      const visible = document.visibilityState === 'visible' && document.hasFocus();
      const fresh = now - lastInt.current <= IDLE_MS;
      const st = !visible ? 'hidden' : fresh ? 'active' : 'idle';
      setStatus((p) => (p === st ? p : st));
      if (visible && fresh) accrued.current += dt / 1000;
      setAcc(Math.floor(accrued.current));
    }, 1000);
    const beat = setInterval(() => flush(5), 60000);
    const onHide = () => { if (document.visibilityState !== 'visible') flush(3); };
    const events = ['keydown', 'pointerdown', 'wheel', 'touchstart', 'touchmove'];
    events.forEach((e) => window.addEventListener(e, mark, { passive: true }));
    window.addEventListener('scroll', mark, true);                       // scrolling inside the reader (capture: any element)
    const onBlur = () => setTimeout(() => { if (document.activeElement && document.activeElement.tagName === 'IFRAME') mark(); }, 0);   // a click inside the basic viewer
    window.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onHide);
    return () => {
      clearInterval(tick); clearInterval(beat);
      events.forEach((e) => window.removeEventListener(e, mark));
      window.removeEventListener('scroll', mark, true); window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onHide);
      flush(3);
    };
  }, [enabled, bookId, api, mark]);

  const c = challenge;
  // live numbers = what the server knows + the seconds counted since the last beat
  const base = c ? (c.books?.[bookId] || 0) : 0;
  const cur = base + acc;
  const readerBest = c ? Math.max(c.reader.bestSec, cur) : cur;
  const crossed = c && base < 120 && cur >= 120;
  const resQual = c ? c.researcher.qualified + (crossed ? 1 : 0) : 0;
  const resSec = c ? c.researcher.qualSec + (base >= 120 ? acc : crossed ? cur : 0) : 0;
  const pct = (a, b) => Math.min(100, Math.round((a / b) * 100));

  const pill = !enabled
    ? { cls: 'bg-slate-800 text-slate-400', Icon: EyeOff, text: opening ? 'The timer starts when the book is open' : 'Time counts only while a book is open in the portal viewer' }
    : status === 'active' ? { cls: 'bg-emerald-500/15 text-emerald-400', Icon: Timer, text: 'Counting your reading time' }
    : status === 'idle' ? { cls: 'bg-amber-500/15 text-amber-400', Icon: PauseCircle, text: senses ? 'Paused: scroll or click to continue' : 'Paused: click here to continue' }
    : { cls: 'bg-slate-700/50 text-slate-300', Icon: PauseCircle, text: 'Paused: this tab is not active' };
  const Bar = ({ value, max, color }) => <div className="w-24 sm:w-32 bg-slate-800 h-1.5 rounded-full overflow-hidden"><div className={`h-full ${color}`} style={{ width: `${pct(value, max)}%` }} /></div>;

  // full screen: only what the reader must know (the timer stopped, or the quick check is ready)
  if (big) return !enabled || (status !== 'idle' && !c?.qaReady) ? null : (
    <div className="absolute bottom-4 left-4 z-20 flex flex-wrap gap-2 text-[11px]">
      {status === 'idle' && <button onClick={mark} className="px-3 py-1.5 rounded-full bg-slate-900 border border-slate-700 text-amber-400 font-semibold flex items-center gap-1.5 shadow-lg"><PauseCircle className="w-3.5 h-3.5" /> {pill.text}</button>}
      {c?.qaReady && <button onClick={onOpenQa} className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-[#020617] font-bold flex items-center gap-1.5 shadow-lg"><HelpCircle className="w-3.5 h-3.5" /> Quick check ready: get +{c.answerMax}</button>}
    </div>
  );

  return (
    <div className="bg-slate-900/90 border-b border-slate-800 px-4 py-2 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[11px]">
      <div className="flex items-center gap-2">
        <span className={`px-2.5 py-1 rounded-full font-semibold flex items-center gap-1.5 ${pill.cls}`}><pill.Icon className="w-3.5 h-3.5" /> {pill.text}</span>
        {enabled && status === 'idle' && !senses && <button onClick={mark} className="px-2.5 py-1 rounded-full bg-amber-500 text-[#020617] font-bold flex items-center gap-1"><Play className="w-3 h-3" /> Continue</button>}
      </div>
      {enabled && c && (<>
        <span className="font-mono text-slate-300">This book today: <b className="text-slate-100">{fmtClock(cur)}</b></span>
        <span className="flex items-center gap-2 text-slate-400">Reader <Bar value={readerBest} max={c.reader.targetSec} color="bg-blue-500" /> <b className="font-mono text-slate-200">{fmtClock(readerBest)}/{fmtClock(c.reader.targetSec)}</b></span>
        <span className="flex items-center gap-2 text-slate-400">Researcher <Bar value={Math.min(resQual, 3) + Math.min(resSec / c.researcher.targetSec, 1)} max={4} color="bg-purple-500" /> <b className="font-mono text-slate-200">{Math.min(resQual, 3)}/3 books · {Math.floor(resSec / 60)}/{c.researcher.targetSec / 60} min</b></span>
        <span className="flex items-center gap-1.5 text-slate-400">Today <b className="font-mono text-slate-100">{c.pts}/{c.cap} pts</b> <span className="text-slate-500">(goal {c.basePts}/{c.baseMax}, extra {c.overtimePts}/{c.overtimeMax})</span></span>
        {c.baseDone && <span className="flex items-center gap-1 text-emerald-400 font-semibold"><CheckCircle className="w-3.5 h-3.5" /> {c.track === 'reader' ? 'Reader' : 'Researcher'} goal complete</span>}
        {c.qaReady && <button onClick={onOpenQa} className="ml-auto px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-[#020617] font-bold flex items-center gap-1.5"><HelpCircle className="w-3.5 h-3.5" /> Quick check ready: get +{c.answerMax}</button>}
      </>)}
    </div>
  );
}

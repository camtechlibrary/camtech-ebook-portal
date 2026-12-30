import React, { useEffect, useRef, useState } from 'react';
import { X, RefreshCw } from 'lucide-react';
import { Avatar, TypeBadge } from './Profile.jsx';
import { LevelBadge } from './ChallengePanel.jsx';

// One reader's profile, opened from the leaderboard. No email and no list of books: only what the person agreed to show.
export default function ReaderCard({ api, row, photo, onClose }) {
  const [p, setP] = useState(null);
  const [err, setErr] = useState('');
  const box = useRef(null);
  useEffect(() => { api('lbProfile', { id: row.id }).then((d) => setP(d.profile)).catch((e) => setErr(e.message)); }, [api, row.id]);
  useEffect(() => {
    const before = document.activeElement; box.current?.focus();
    const key = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', key);
    return () => { window.removeEventListener('keydown', key); before?.focus?.(); };
  }, [onClose]);
  const n = (v, one, many = `${one}s`) => `${v} ${v === 1 ? one : many}`;
  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4" onClick={onClose}>
      <div ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label={`Profile of ${row.name}`} onClick={(e) => e.stopPropagation()} className="relative w-full max-w-sm max-h-[90vh] overflow-y-auto bg-slate-900 border border-slate-700 rounded-3xl p-6 text-center shadow-2xl focus:outline-none">
        <button onClick={onClose} aria-label="Close" className="absolute top-4 right-4 p-1.5 text-slate-400 hover:text-slate-100"><X className="w-5 h-5" /></button>
        <Avatar name={row.name} photo={p?.photo || photo} size={112} className="mx-auto ring-4 ring-slate-800" />
        <h3 className="mt-3 text-lg font-bold text-slate-100 font-serif break-words">{row.name}{row.isMe && <span className="text-amber-400 text-sm font-sans"> (you)</span>}</h3>
        <div className="mt-1.5 flex flex-wrap items-center justify-center gap-2"><TypeBadge role={row.type} />{p?.group && <span className="text-xs text-slate-300">{p.group}</span>}</div>
        {err && <p className="mt-4 text-sm text-rose-400">{err}</p>}
        {!p && !err && <p className="mt-5 text-sm text-slate-400 flex items-center justify-center gap-2"><RefreshCw className="w-4 h-4 animate-spin" /> Loading…</p>}
        {p && (<>
          {p.bio && <p className="mt-3 text-sm text-slate-300 whitespace-pre-line break-words">{p.bio}</p>}
          <p className="mt-4 text-3xl font-extrabold font-mono text-amber-400">{Number(p.points || 0).toLocaleString('en-US')}<span className="ml-1.5 text-xs font-sans font-normal text-slate-400">points, all time</span></p>
          <ul className="mt-3 text-sm text-slate-300 space-y-1">
            <li>{n(p.days, 'reading day')}, best streak {p.best}</li>
            <li>{n(p.finished, 'book')} finished</li>
            {p.bcSessions > 0 && <li>{n(p.bcSessions, 'Book Club session')} attended</li>}
            {p.libBooks > 0 && <li>{n(p.libBooks, 'library book')} read</li>}
          </ul>
          {(p.level || p.allRounderWeeks > 0) && <div className="mt-4 flex flex-wrap justify-center gap-2"><LevelBadge name={p.level} />{p.allRounderWeeks > 0 && <span className="px-3 py-1 rounded-full text-xs font-bold bg-purple-500/20 text-purple-300 border border-purple-500/40">All-Rounder ×{p.allRounderWeeks}</span>}</div>}
        </>)}
      </div>
    </div>
  );
}

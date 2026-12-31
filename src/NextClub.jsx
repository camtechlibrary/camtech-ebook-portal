import { BoxSnow } from './coverArt.jsx';
import React, { useEffect, useState } from 'react';
import { CalendarDays, ExternalLink } from 'lucide-react';

const SITE = 'https://camtech-bookclub.vercel.app/';
const when = (d) => new Date(d + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
// The next in-person Book Club session, with the link to register. Shows nothing when no session is planned.
export default function NextClub({ api }) {
  const [list, setList] = useState([]);
  useEffect(() => { api('nextClub').then((d) => setList(d.sessions || [])).catch(() => {}); }, [api]);
  if (!list.length) return null;
  return list.map((s) => (
    <div key={s.track} className="snowy has-snow bg-slate-900 border border-slate-800 rounded-2xl px-5 py-4 flex flex-wrap items-center gap-x-4 gap-y-3 shadow-lg"><BoxSnow />
      <div className="p-2 rounded-xl bg-emerald-500/15 text-emerald-400 shrink-0"><CalendarDays className="w-5 h-5" /></div>
      <div className="min-w-0 flex-1 basis-56">
        <div className="text-[11px] text-slate-400">Next Book Club · {s.track === 'staff' ? 'Staff' : 'Students'} · <b className="text-amber-400">+1000 points</b></div>
        <div className="font-bold text-slate-100 text-sm font-serif">{s.title}{s.author ? <span className="font-normal text-slate-400"> by {s.author}</span> : null}</div>
        <div className="text-xs text-slate-300">{[when(s.date), s.time, s.location].filter(Boolean).join(' · ')}{s.reading ? ` · Read: ${s.reading}` : ''}</div>
      </div>
      <a href={`${SITE}?track=${s.track}`} target="_blank" rel="noopener noreferrer" className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1.5">Register <ExternalLink className="w-3.5 h-3.5" /></a>
    </div>
  ));
}

import React, { useCallback, useEffect, useState } from 'react';
import { X, Printer, RefreshCw, Medal } from 'lucide-react';
import { Avatar } from './Profile.jsx';
import { RC } from './ReadingChallenge.jsx';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const nice = (d) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const year = RC.readFrom.slice(0, 4);
const PRESETS = [['March', RC.readFrom, `${year}-03-31`], ['June', RC.readFrom, `${year}-06-30`], ['August (final)', RC.readFrom, RC.readUntil]];
const PLACE = { 1: ['1st', 'text-amber-400'], 2: ['2nd', 'text-slate-300'], 3: ['3rd', 'text-orange-400'] };

// Admin: top 3 students and top 3 staff between two dates, ready to print. Equal points share a place.
export default function Winners({ api, onClose, flash }) {
  const [from, setFrom] = useState(PRESETS[0][1]);
  const [to, setTo] = useState(PRESETS[0][2]);
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  const load = useCallback(async () => {
    setD(null); setErr('');
    if (!from || !to || from > to) { setErr('Choose a first day and a last day.'); return; }
    try { setD(await api('winners', { from, to })); } catch (e) { setErr(e.message); }
  }, [api, from, to]);
  useEffect(() => { load(); }, [load]);
  const groups = d ? [['Students', d.student], ['Staff', d.staff]] : [];
  const print = () => {
    const w = window.open('', '_blank'); if (!w) { flash?.('Allow pop-ups for this site to print the winners.'); return; }
    w.document.write(`<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(RC.title)} winners</title><style>body{font:16px/1.5 Georgia,'Noto Serif Khmer',serif;color:#111;max-width:760px;margin:48px auto;padding:0 24px;text-align:center}h1{font-size:30px;margin:0}h2{font-size:20px;margin:36px 0 14px}.row{display:flex;justify-content:center;gap:28px;flex-wrap:wrap}.p{width:190px;break-inside:avoid}.p img,.p .i{width:110px;height:110px;border-radius:50%;object-fit:cover;margin:0 auto 10px;display:flex;align-items:center;justify-content:center;background:#183b70;color:#fff;font-size:38px;-webkit-print-color-adjust:exact;print-color-adjust:exact}b{display:block}small{color:#555}</style></head><body><h1>${esc(RC.title)}</h1><p>${esc(nice(from))} to ${esc(nice(to))}</p>${groups.filter(([, l]) => l.length).map(([t, l]) => `<h2>${t}</h2><div class="row">${l.map((x) => `<div class="p">${x.photo ? `<img alt="" src="${esc(x.photo)}">` : `<div class="i">${esc(x.name.split(/\s+/).slice(0, 2).map((n) => n[0]).join('').toUpperCase())}</div>`}<b>${PLACE[x.rank][0]} place</b><b>${esc(x.name)}</b><small>${esc(x.group)}${x.group ? '<br>' : ''}${x.points} points</small></div>`).join('')}</div>`).join('')}</body></html>`);
    w.document.close(); w.focus(); setTimeout(() => w.print(), 500);
  };
  const inp = 'bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-100';
  return (
    <section className="bg-slate-900 border border-amber-500/40 rounded-2xl p-5 space-y-5">
      <div className="flex items-center justify-between"><h3 className="font-bold text-slate-100 font-serif">Winners</h3><button onClick={onClose} aria-label="Close" className="p-1 text-slate-400 hover:text-slate-100"><X className="w-4 h-4" /></button></div>
      <div className="flex flex-wrap items-center gap-2">
        {PRESETS.map(([n, a, b]) => <button key={n} onClick={() => { setFrom(a); setTo(b); }} className={`px-3 py-2 rounded-lg text-xs font-bold ${from === a && to === b ? 'bg-amber-500 text-[#020617]' : 'bg-slate-800 hover:bg-slate-700 text-slate-200'}`}>{n}</button>)}
        <label className="text-xs text-slate-400 flex items-center gap-1.5">From <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={inp} /></label>
        <label className="text-xs text-slate-400 flex items-center gap-1.5">To <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className={inp} /></label>
        <button onClick={print} disabled={!d || !(d.student.length + d.staff.length)} className="ml-auto px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5"><Printer className="w-3.5 h-3.5" /> Print or save as PDF</button>
      </div>
      {err && <p className="text-sm text-rose-400">{err}</p>}
      {!d && !err && <p className="text-sm text-slate-400 flex items-center gap-2"><RefreshCw className="w-4 h-4 animate-spin" /> Counting…</p>}
      {d && groups.map(([t, l]) => (
        <div key={t}><h4 className="text-sm font-bold text-slate-200 mb-3">{t}</h4>
          {!l.length ? <p className="text-sm text-slate-400">No points between these dates.</p> : (
            <ul className="grid sm:grid-cols-3 gap-4">{l.map((x) => (
              <li key={x.email} className="flex items-center gap-3"><Avatar name={x.name} photo={x.photo} size={52} /><div className="min-w-0"><div className={`text-xs font-bold flex items-center gap-1 ${PLACE[x.rank][1]}`}><Medal className="w-3.5 h-3.5" />{PLACE[x.rank][0]}</div><div className="font-bold text-slate-100 text-sm break-words">{x.name}</div><div className="text-xs text-slate-400">{x.points} points{x.group ? `, ${x.group}` : ''}</div></div></li>))}</ul>)}
        </div>))}
      <p className="text-xs text-slate-400">Points here come from reading, finished e-books, library books, the Book Club and bonuses between the two dates. Ask the winners before you share their photo outside the university.</p>
    </section>
  );
}

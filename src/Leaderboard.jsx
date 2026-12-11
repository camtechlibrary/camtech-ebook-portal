import React, { useCallback, useEffect, useState } from 'react';
import { Trophy, Medal, Flame, RefreshCw, Award, Settings2, AlertCircle } from 'lucide-react';
import { LevelBadge } from './ChallengePanel.jsx';

const BOARDS = [['reader', 'Top Readers'], ['researcher', 'Top Researchers'], ['overall', 'Overall']];
const medal = ['text-amber-400', 'text-slate-300', 'text-orange-400'];
const todayLocal = () => new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10);

// Two boards (Readers / Researchers) + Overall, each for the current Season (term) or the whole year
export default function Leaderboard({ api, isAdmin, myType = 'student', season: seasonProp, flash }) {
  const [board, setBoard] = useState('reader');
  const [group, setGroup] = useState(myType === 'staff' && !isAdmin ? 'staff' : 'student');   // students and staff have separate boards
  const [scope, setScope] = useState('season');
  const [rows, setRows] = useState(null);
  const [season, setSeason] = useState(seasonProp);
  const [err, setErr] = useState('');
  const [adm, setAdm] = useState(false);
  const [sName, setSName] = useState('');
  const [sStart, setSStart] = useState(todayLocal());
  const [busy, setBusy] = useState('');

  const load = useCallback(async () => {
    try { const d = await api('leaderboard', { board, scope, group }); setRows(d.leaderboard); setSeason(d.season); setErr(''); } catch (e) { setErr(e.message); }
  }, [api, board, scope, group]);
  useEffect(() => { setRows(null); load(); }, [load]);

  const startSeason = async () => {
    if (!window.confirm(`Start "${sName}" on ${sStart}? The Season board will count only points from that date. (All-Year points are kept.)`)) return;
    try {
      setBusy('Saving…'); await api('setSeason', { name: sName, start: sStart });
      let off = 0, r;
      do { r = await api('rebuildChallenge', { offset: off }); off = r.next; setBusy(`Recalculating students… ${Math.min(off, r.total)} / ${r.total}`); } while (!r.done);
      setBusy(''); flash?.('New season started.'); load();
    } catch (e) { setBusy(''); flash?.(e.message); }
  };

  const me = rows?.find((r) => r.isMe);
  const tab = (active) => `px-4 py-2 rounded-lg text-xs font-bold transition ${active ? 'bg-amber-500 text-[#020617]' : 'text-slate-400 hover:text-slate-100'}`;
  const label = BOARDS.find((b) => b[0] === board)[1];

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-800 pb-5 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-100 font-serif flex items-center gap-2"><Trophy className="w-6 h-6 text-amber-400" /> Leaderboards</h2>
          <p className="text-slate-400 text-sm">Points come from the Daily Reading Challenge: up to 20 a day, plus streak and All-Rounder bonuses.</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <div className="flex bg-slate-900 p-1 rounded-xl border border-slate-800">{[['student', 'Students'], ['staff', 'Staff'], ['all', 'All']].map(([id, t]) => <button key={id} onClick={() => setGroup(id)} className={tab(group === id)}>{t}</button>)}</div>
          <div className="flex bg-slate-900 p-1 rounded-xl border border-slate-800">{BOARDS.map(([id, t]) => <button key={id} onClick={() => setBoard(id)} className={tab(board === id)}>{t}</button>)}</div>
          <div className="flex bg-slate-900 p-1 rounded-xl border border-slate-800">
            <button onClick={() => setScope('season')} className={tab(scope === 'season')}>{season?.name || 'This season'}</button>
            <button onClick={() => setScope('year')} className={tab(scope === 'year')}>All-Year</button>
          </div>
        </div>
      </div>
      <p className="text-[11px] text-slate-500 -mt-3">{scope === 'season' ? `The season board resets every semester${season ? ` — "${season.name}" counts points since ${season.start}` : ''}.` : `All-Year counts every point earned this calendar year.`} {board === 'overall' ? 'Overall = Reader + Researcher points + All-Rounder bonuses.' : `${label} counts only ${board === 'reader' ? 'Reader' : 'Researcher'}-day points (streak bonuses go to the track of the 3rd day).`}</p>

      {isAdmin && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl">
          <button onClick={() => setAdm(!adm)} className="w-full px-5 py-3 flex items-center gap-2 text-xs font-bold text-slate-200"><Settings2 className="w-4 h-4 text-amber-400" /> Season settings (admin)</button>
          {adm && (
            <div className="px-5 pb-5 space-y-3 border-t border-slate-800 pt-4">
              <p className="text-[11px] text-slate-400">The board starts a new season by itself each semester (Jan–Jun, Jul–Dec). Use this to start one earlier, for example for a midterm sprint.</p>
              <div className="flex flex-wrap gap-2 items-end">
                <label className="space-y-1"><span className="text-[11px] text-slate-400 block">Season name</span><input value={sName} onChange={(e) => setSName(e.target.value)} placeholder="e.g. Midterm sprint" className="px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-slate-100 text-xs w-56 focus:outline-none focus:ring-2 focus:ring-amber-500" /></label>
                <label className="space-y-1"><span className="text-[11px] text-slate-400 block">Starts on</span><input type="date" value={sStart} max={todayLocal()} onChange={(e) => setSStart(e.target.value)} className="px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-slate-100 text-xs focus:outline-none focus:ring-2 focus:ring-amber-500" /></label>
                <button onClick={startSeason} disabled={!sName.trim() || !!busy} className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-[#020617] font-bold text-xs">{busy || 'Start season'}</button>
              </div>
            </div>)}
        </div>
      )}

      {err && <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs flex items-center gap-2"><AlertCircle className="w-4 h-4" /> {err}</div>}
      {!rows && !err && <div className="p-8 text-center text-slate-400 text-sm flex items-center justify-center gap-2"><RefreshCw className="w-4 h-4 animate-spin text-amber-400" /> Loading…</div>}

      {rows && !isAdmin && (group === 'all' || group === (myType === 'staff' ? 'staff' : 'student')) && (
        <div className="bg-slate-900 border border-amber-500/30 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
          {me ? (<>
            <div><div className="text-xs text-slate-400">Your rank · {label}</div><div className="text-3xl font-extrabold text-amber-400 font-mono">#{me.rank}</div></div>
            <div className="flex gap-6 text-center font-mono flex-wrap">
              <div><div className="text-xl font-bold text-slate-100">{me.points}</div><div className="text-[11px] text-slate-400">points</div></div>
              <div><div className="text-xl font-bold text-slate-100">{me.days}</div><div className="text-[11px] text-slate-400">valid days</div></div>
              <div><div className="text-xl font-bold text-orange-400 flex items-center justify-center gap-1"><Flame className="w-4 h-4" />{me.streak}</div><div className="text-[11px] text-slate-400">streak</div></div>
            </div>
            <div className="flex items-center gap-2"><LevelBadge name={me.level} />{me.allRounderWeeks > 0 && <span className="px-3 py-1 rounded-full text-xs font-bold bg-purple-500/20 text-purple-300 border border-purple-500/40">All-Rounder ×{me.allRounderWeeks}</span>}</div>
          </>) : <p className="text-sm text-slate-300">You are not on the {label} board yet. Complete a daily goal (and its quick check) to appear here.</p>}
        </div>
      )}

      {rows && rows.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {rows.slice(0, 3).map((r) => (
            <div key={r.rank + r.name} className={`rounded-2xl border p-5 text-center space-y-1 ${r.rank === 1 ? 'bg-amber-500/10 border-amber-500/40' : 'bg-slate-900 border-slate-800'}`}>
              <div className="flex justify-center"><Medal className={`w-7 h-7 ${medal[Math.min(r.rank, 3) - 1]}`} /></div>
              <div className="font-bold text-slate-100 truncate">{r.name}{r.isMe && <span className="text-amber-400 text-xs"> (you)</span>}</div>
              <div className="text-2xl font-extrabold font-mono text-amber-400">{r.points}</div>
              <div className="text-[11px] text-slate-400">{r.days} valid days · 🔥 {r.streak}</div>
              <div className="flex justify-center gap-1.5 pt-1"><LevelBadge name={r.level} small />{r.allRounderWeeks > 0 && <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-500/20 text-purple-300 border border-purple-500/40">All-Rounder ×{r.allRounderWeeks}</span>}</div>
            </div>))}
        </div>
      )}

      {rows && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-x-auto shadow-xl">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-950 text-slate-400 border-b border-slate-800 uppercase font-mono text-[11px]">
              <tr><th className="p-3 w-14">Rank</th><th className="p-3">{group === 'staff' ? 'Staff member' : group === 'all' ? 'Name' : 'Student'}</th><th className="p-3">Points</th>{board === 'overall' && <th className="p-3">Reader / Researcher / All-Rounder</th>}<th className="p-3">{board === 'overall' ? 'Valid days' : board === 'reader' ? 'Reader days' : 'Researcher days'}</th><th className="p-3">Streak</th><th className="p-3">Level</th><th className="p-3">Badges</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {rows.map((r, i) => (
                <tr key={i} className={r.isMe ? 'bg-amber-500/10' : 'hover:bg-slate-800/50'}>
                  <td className="p-3 font-mono font-bold text-slate-100">#{r.rank}</td>
                  <td className="p-3 font-bold text-slate-100">{r.name}{r.isMe && <span className="text-amber-400 font-normal"> (you)</span>}{group === 'all' && <span className={`ml-2 px-1.5 py-0.5 rounded text-[10px] font-bold uppercase align-middle ${r.type === 'staff' ? 'bg-purple-600/20 text-purple-300' : 'bg-blue-600/20 text-blue-300'}`}>{r.type === 'staff' ? 'Staff' : 'Student'}</span>}</td>
                  <td className="p-3 font-mono font-bold text-amber-400 text-sm">{r.points}</td>
                  {board === 'overall' && <td className="p-3 font-mono text-slate-300">{r.reader} / {r.researcher} / {r.allRounderWeeks * 5}</td>}
                  <td className="p-3 font-mono">{r.days}</td>
                  <td className="p-3 font-mono text-orange-400">{r.streak ? `🔥 ${r.streak}` : '—'}</td>
                  <td className="p-3"><LevelBadge name={r.level} small />{!r.level && <span className="text-slate-500">—</span>}</td>
                  <td className="p-3">{r.allRounderWeeks > 0 ? <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-500/20 text-purple-300 border border-purple-500/40 inline-flex items-center gap-1"><Award className="w-3 h-3" />All-Rounder ×{r.allRounderWeeks}</span> : <span className="text-slate-500">—</span>}</td>
                </tr>))}
              {!rows.length && <tr><td colSpan={8} className="p-8 text-center text-slate-500">No one on this board yet. Finish a daily goal to get on it.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

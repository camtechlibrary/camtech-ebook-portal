import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Trophy, Medal, Flame, RefreshCw, Award, AlertCircle, CalendarDays, Plus, Trash2, X, Save } from 'lucide-react';
import HowPoints from './HowPoints.jsx';
import ReaderCard from './ReaderCard.jsx';
import Winners from './Winners.jsx';
import { Avatar } from './Profile.jsx';
import { RC, challengeOn, challengeDates, ChallengeLinks } from './ReadingChallenge.jsx';
import { LevelBadge } from './ChallengePanel.jsx';

const BOARDS = [['overall', 'Overall'], ['reader', 'Top Readers'], ['researcher', 'Top Researchers']];
const num = (n) => Number(n || 0).toLocaleString('en-US');      // 1,250
// Where the Overall points come from: one column each
const PARTS = [['Reader', (r) => r.reader || 0], ['Researcher', (r) => r.researcher || 0], ['Book Club', (r) => r.bookclub || 0], ['Library books', (r) => r.library || 0], ['E-books finished', (r) => r.ebooks || 0], ['All-Rounder', (r) => r.allr || 0]];
const medal = ['text-amber-400', 'text-slate-300', 'text-orange-400'];

const fmtDate = (d) => { try { return new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }); } catch { return d; } };

// CamTech academic calendar 2026-2027. The year board is for the award at the end of the year
const CALENDAR = [['2027', '2027-01-01', '2027-12-31'], ['Term 1', '2026-10-20', '2027-01-30'], ['Term 2', '2027-02-15', '2027-05-29'], ['Term 3', '2027-06-14', '2027-09-04']];
// Admin: add, change or remove terms (name, first day, last day). Saving recalculates everyone's term points.
function TermEditor({ api, terms, onClose, onSaved, flash }) {
  const [list, setList] = useState(() => terms.map((t) => ({ ...t })));
  const [busy, setBusy] = useState('');
  const set = (i, k, v) => setList((l) => l.map((t, j) => (j === i ? { ...t, [k]: v } : t)));
  const add = () => setList((l) => [...l, { name: '', start: '', end: '' }]);
  // Boards with the same name (also "Term 1 2027") get the calendar dates; other boards stay
  const fill = () => setList((l) => {
    const same = (t, name) => t.name.trim() === name || t.name.trim() === `${name} 2027`;
    const made = CALENDAR.map(([name, start, end]) => ({ ...(l.find((t) => same(t, name)) || {}), name, start, end }));
    return [...made, ...l.filter((t) => (t.name || t.start || t.end) && !CALENDAR.some(([name]) => same(t, name)))];
  });
  const save = async () => {
    try {
      setBusy('Saving…');
      await api('setTerms', { terms: list });
      let off = 0, r;
      do { r = await api('rebuildChallenge', { offset: off }); off = r.next; setBusy(`Recalculating points… ${Math.min(off, r.total)} / ${r.total}`); } while (!r.done);
      setBusy(''); flash?.('Terms saved.'); onSaved();
    } catch (e) { setBusy(''); flash?.(e.message); }
  };
  const inp = 'bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-amber-500';
  return (
    <div className="bg-slate-900 border border-amber-500/30 rounded-2xl p-5 space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="font-bold text-slate-100 flex items-center gap-2"><CalendarDays className="w-4 h-4 text-amber-400" /> Terms</h3>
        <button onClick={onClose} className="text-slate-400 hover:text-slate-100" aria-label="Close"><X className="w-4 h-4" /></button>
      </div>
      <p className="text-[11px] text-slate-400">Each term gets its own board (you can also add a year, e.g. 2027) with only the points earned between its first and last day. All-time points are never reset.</p>
      <div className="space-y-2">
        {list.map((t, i) => (
          <div key={i} className="flex flex-wrap items-center gap-2">
            <input value={t.name} onChange={(e) => set(i, 'name', e.target.value)} placeholder="Term name, e.g. Term 1 2027" maxLength={40} className={`${inp} flex-1 min-w-[160px]`} />
            <label className="text-[11px] text-slate-400 flex items-center gap-1">From <input type="date" value={t.start} onChange={(e) => set(i, 'start', e.target.value)} className={inp} /></label>
            <label className="text-[11px] text-slate-400 flex items-center gap-1">To <input type="date" value={t.end} onChange={(e) => set(i, 'end', e.target.value)} className={inp} /></label>
            <button onClick={() => setList((l) => l.filter((_, j) => j !== i))} className="p-2 rounded-lg text-rose-400 hover:bg-rose-500/10" aria-label="Remove term"><Trash2 className="w-4 h-4" /></button>
          </div>))}
        {!list.length && <p className="text-xs text-slate-500">No terms yet. Add the first one.</p>}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button onClick={add} className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold inline-flex items-center gap-1.5"><Plus className="w-3.5 h-3.5" /> Add term</button>
        <button onClick={fill} disabled={!!busy} className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold inline-flex items-center gap-1.5"><CalendarDays className="w-3.5 h-3.5" /> Use the CamTech calendar 2026-2027</button>
        <button onClick={save} disabled={!!busy} className="px-3 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-[#020617] text-xs font-bold inline-flex items-center gap-1.5"><Save className="w-3.5 h-3.5" /> Save terms</button>
        {busy && <span className="text-xs text-amber-300 flex items-center gap-1.5"><RefreshCw className="w-3.5 h-3.5 animate-spin" /> {busy}</span>}
      </div>
    </div>
  );
}

// Three boards (Overall / Readers / Researchers), for All time (never resets) or one term
export default function Leaderboard({ api, isAdmin, myType = 'student', flash, user, setUser }) {
  const [board, setBoard] = useState('overall');   // opens on Overall
  const [group, setGroup] = useState('all');   // opens on All (students and staff together)
  const [pick, setScope] = useState('');       // '' = let the server choose (this year's board, or All time), 'all' = all time, or a term id
  const [auto, setAuto] = useState('all');
  const scope = pick || auto;
  const [terms, setTerms] = useState([]);
  const [editing, setEditing] = useState(false);
  const [showHow, setShowHow] = useState(false);
  const [winners, setWinners] = useState(false);
  const [rows, setRows] = useState(null);
  const [photos, setPhotos] = useState({});          // reader id + photo version -> picture
  const [card, setCard] = useState(null);            // the reader whose profile is open
  const [sharing, setSharing] = useState(false);
  const asked = useRef(new Set());
  const [err, setErr] = useState('');

  const load = useCallback(async () => {
    try {
      const d = await api('leaderboard', { board, scope: pick || 'auto', group });
      setRows(d.leaderboard); setTerms(d.terms || []); setErr('');
      if (!pick) setAuto(d.scope); else if (d.scope !== pick) setScope(d.scope);                        // a term that was removed falls back to All time
    } catch (e) { setErr(e.message); }
  }, [api, board, pick, group]);
  useEffect(() => { setRows(null); load(); }, [load]);
  const phone = typeof window !== 'undefined' && window.innerWidth < 640;
  const picKey = (r) => `${r.id}:${r.photoV}`;
  // Photos come after the ranking, 24 at a time, so the board itself opens fast
  useEffect(() => {
    const need = (rows || []).filter((r) => r.id && r.photoV && !asked.current.has(picKey(r))).slice(0, 240);
    if (!need.length) return;
    need.forEach((r) => asked.current.add(picKey(r)));
    (async () => {
      for (let i = 0; i < need.length; i += 24) {
        const part = need.slice(i, i + 24);
        try { const d = await api('lbPhotos', { ids: part.map((r) => r.id) }); setPhotos((p) => ({ ...p, ...Object.fromEntries(part.filter((r) => d.photos[r.id]).map((r) => [picKey(r), d.photos[r.id]])) })); }
        catch { part.forEach((r) => asked.current.delete(picKey(r))); return; }
      }
    })();
  }, [rows, api]);
  const photoOf = (r) => (r.id ? photos[picKey(r)] || '' : '');
  const closeCard = useCallback(() => setCard(null), []);
  const share = async (on) => {
    setSharing(true);
    try { const d = await api('setShowMe', { on }); setUser?.(d.user); flash?.(on ? 'Your profile is now shown on the leaderboard.' : 'Your profile is hidden again.'); await load(); } catch (e) { flash?.(e.message); }
    setSharing(false);
  };

  const me = rows?.find((r) => r.isMe);
  const tab = (active) => `px-4 py-2 rounded-lg text-xs font-bold transition ${active ? 'bg-amber-500 text-[#020617]' : 'text-slate-400 hover:text-slate-100'}`;
  const label = BOARDS.find((b) => b[0] === board)[1];
  const term = terms.find((t) => t.id === scope);
  const today = new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10);   // Cambodia time

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-800 pb-5 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-100 font-serif flex items-center gap-2"><Trophy className="w-6 h-6 text-amber-400 shrink-0" /> {challengeOn() ? `${RC.title}: Leaderboard` : 'Leaderboards'}</h2>
          {challengeOn() && <p className="text-slate-200 text-sm">This leaderboard is the ranking of the Reading Challenge. Read here every day, borrow library books and join the Book Club to move up. {challengeDates()}</p>}
          <p className="hidden sm:block text-slate-400 text-sm">Reading gives up to 300 points a day, plus streak and All-Rounder bonuses.</p>
          {today <= '2027-01-15' && <p className="text-amber-400 text-sm">New points: a Book Club session 1000, a library book up to 1000, a finished e-book up to 500. Click "How points work" to see all the rules.</p>}
          {challengeOn() && <div className="flex flex-wrap items-center gap-2 mt-3"><ChallengeLinks /></div>}
        </div>
        <div className="flex flex-wrap gap-3">
          <div className="flex bg-slate-900 p-1 rounded-xl border border-slate-800">{[['all', 'All'], ['student', 'Students'], ['staff', 'Staff']].map(([id, t]) => <button key={id} onClick={() => setGroup(id)} className={tab(group === id)}>{t}</button>)}</div>
          <div className="flex bg-slate-900 p-1 rounded-xl border border-slate-800">{BOARDS.map(([id, t]) => <button key={id} onClick={() => setBoard(id)} className={tab(board === id)}>{t}</button>)}</div>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 -mt-2">
        <div className="flex flex-wrap bg-slate-900 p-1 rounded-xl border border-slate-800">
          <button onClick={() => setScope('all')} className={tab(scope === 'all')}>All time</button>
          {terms.map((t) => <button key={t.id} onClick={() => setScope(t.id)} className={tab(scope === t.id)}>{t.name}{today >= t.start && today <= t.end ? ' •' : ''}</button>)}
        </div>
        <button onClick={() => setShowHow(!showHow)} aria-expanded={showHow} className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold">How points work</button>
        {isAdmin && !winners && <button onClick={() => setWinners(true)} className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold inline-flex items-center gap-1.5"><Medal className="w-3.5 h-3.5" /> Winners</button>}
        {isAdmin && !editing && <button onClick={() => setEditing(true)} className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold inline-flex items-center gap-1.5"><CalendarDays className="w-3.5 h-3.5" /> Edit terms</button>}
      </div>
      {winners && isAdmin && <Winners api={api} flash={flash} onClose={() => setWinners(false)} />}
      {showHow && <HowPoints onClose={() => setShowHow(false)} />}
      {editing && <TermEditor api={api} terms={terms} flash={flash} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); load(); }} />}
      <p className="hidden sm:block text-[11px] text-slate-500 -mt-3">{term ? `${term.name}: points earned from ${fmtDate(term.start)} to ${fmtDate(term.end)}.` : 'All time: every point since the portal started, and 1000 points for every library book returned before 2027. It never resets.'} {board === 'overall' ? 'Overall = Reader + Researcher points + library books + finished e-books + Book Club sessions attended in person + All-Rounder bonuses.' : `${label} counts only ${board === 'reader' ? 'Reader' : 'Researcher'}-day points (streak bonuses go to the track of the 3rd day).`}</p>


      {err && <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs flex items-center gap-2"><AlertCircle className="w-4 h-4" /> {err}</div>}
      {!rows && !err && <div className="p-8 text-center text-slate-400 text-sm flex items-center justify-center gap-2"><RefreshCw className="w-4 h-4 animate-spin text-amber-400" /> Loading…</div>}

      {rows && (group === 'all' || group === (myType === 'staff' ? 'staff' : 'student')) && (
        <div className="bg-slate-900 border border-amber-500/30 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
          {me ? (<>
            <div><div className="text-xs text-slate-400">Your rank · {label}</div><div className="text-3xl font-extrabold text-amber-400 font-mono">#{me.rank}</div></div>
            <div className="flex gap-6 text-center font-mono flex-wrap">
              <div><div className="text-xl font-bold text-slate-100">{num(me.points)}</div><div className="text-[11px] text-slate-400">points</div></div>
              <div><div className="text-xl font-bold text-slate-100">{me.days}</div><div className="text-[11px] text-slate-400">reading days</div></div>
              <div><div className="text-xl font-bold text-orange-400 flex items-center justify-center gap-1"><Flame className="w-4 h-4" />{me.streak}</div><div className="text-[11px] text-slate-400">streak</div></div>
            </div>
            <div className="flex items-center gap-2"><LevelBadge name={me.level} />{me.allRounderWeeks > 0 && <span className="px-3 py-1 rounded-full text-xs font-bold bg-purple-500/20 text-purple-300 border border-purple-500/40">All-Rounder ×{me.allRounderWeeks}</span>}</div>
          </>) : <p className="text-sm text-slate-300">You are not on the {label} board yet. Complete a daily goal (and its quick check) to appear here.</p>}
        </div>
      )}

      {rows && user && (
        <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-900 border border-slate-800 rounded-2xl px-5 py-4">
          <p className="text-sm text-slate-300 flex-1 basis-64">{user.showMe ? 'Other readers can see your name, photo, class or department, About me and reading totals.' : 'Other readers see your name and points. Your photo, class or department, About me and reading totals stay hidden until you show your profile.'}</p>
          <button onClick={() => share(!user.showMe)} disabled={sharing} className={`px-4 py-2.5 rounded-xl text-xs font-bold disabled:opacity-60 ${user.showMe ? 'bg-slate-800 hover:bg-slate-700 text-slate-200' : 'bg-amber-500 hover:bg-amber-400 text-[#020617]'}`}>{user.showMe ? 'Hide my profile' : 'Show my profile'}</button>
        </div>
      )}

      {rows && rows.length > 0 && (
        <div className="grid grid-cols-3 gap-2 sm:gap-4">
          {rows.slice(0, 3).map((r) => (
            <div key={r.rank + r.name} className={`min-w-0 rounded-2xl border p-3 sm:p-5 text-center space-y-1 ${r.rank === 1 ? 'bg-amber-500/10 border-amber-500/40' : 'bg-slate-900 border-slate-800'}`}>
              <div className="relative w-fit mx-auto mb-2"><Avatar name={r.name} photo={photoOf(r)} size={phone ? 48 : 72} /><span className="absolute -bottom-1 -right-2 p-0.5 sm:p-1 rounded-full bg-slate-900 border border-slate-700"><Medal className={`w-5 h-5 ${medal[Math.min(r.rank, 3) - 1]}`} /></span></div>
              <div className="font-bold text-slate-100 text-xs sm:text-base truncate">{r.id ? <button onClick={() => setCard(r)} className="max-w-full truncate align-bottom hover:text-amber-400 hover:underline">{r.name}</button> : <>{r.tag && <span>{r.tag}</span>} <span translate="no">{r.name}</span></>}{r.isMe && <span className="text-amber-400 text-xs"> (you)</span>}</div>
              <div className="text-xl sm:text-2xl font-extrabold font-mono text-amber-400">{num(r.points)}</div>
              <div className="hidden sm:block text-[11px] text-slate-400">{r.tag ? `${r.oldBooks} library books` : <>{r.days} reading days · 🔥 {r.streak}</>}</div>
              <div className="hidden sm:flex justify-center gap-1.5 pt-1"><LevelBadge name={r.level} small />{r.allRounderWeeks > 0 && <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-500/20 text-purple-300 border border-purple-500/40">All-Rounder ×{r.allRounderWeeks}</span>}</div>
            </div>))}
        </div>
      )}

      {rows && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-x-auto shadow-xl">
          <table className="w-full min-w-[1180px] text-left text-xs">
            <thead className="bg-slate-950 text-slate-400 border-b border-slate-800 uppercase font-mono text-[11px]">
              <tr><th className="p-3 w-14">Rank</th><th className="p-3">{group === 'staff' ? 'Staff member' : group === 'all' ? 'Name' : 'Student'}</th><th className="p-3">Points</th>{board === 'overall' && PARTS.map(([t]) => <th key={t} className="p-3 text-center whitespace-nowrap">{t}</th>)}<th className="p-3">{board === 'overall' ? 'Reading days' : board === 'reader' ? 'Reader days' : 'Researcher days'}</th><th className="p-3">Streak</th><th className="p-3">Level</th><th className="p-3">Badges</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {rows.map((r, i) => (
                <tr key={i} className={r.isMe ? 'bg-amber-500/10' : 'hover:bg-slate-800/50'}>
                  <td className="p-3 font-mono font-bold text-slate-100">#{r.rank}</td>
                  <td className="p-3 font-bold text-slate-100 whitespace-nowrap"><Avatar name={r.name} photo={photoOf(r)} size={32} className="!inline-flex align-middle mr-3" />{r.id ? <button onClick={() => setCard(r)} title={`See the profile of ${r.name}`} className="hover:text-amber-400 hover:underline">{r.name}</button> : <>{r.tag && <span>{r.tag}</span>} <span translate="no">{r.name}</span></>}{r.isMe && <span className="text-amber-400 font-normal"> (you)</span>}{r.tag ? <span className="ml-2 px-1.5 py-0.5 rounded text-[10px] font-bold uppercase align-middle bg-slate-800 text-slate-300">{r.oldBooks === 1 ? '1 library book' : `${r.oldBooks} library books`}</span> : group === 'all' && <span className={`ml-2 px-1.5 py-0.5 rounded text-[10px] font-bold uppercase align-middle ${r.type === 'staff' ? 'bg-purple-600/20 text-purple-300' : 'bg-blue-600/20 text-blue-300'}`}>{r.type === 'staff' ? 'Staff' : 'Student'}</span>}</td>
                  <td className="p-3 font-mono font-bold text-amber-400 text-sm">{num(r.points)}</td>
                  {board === 'overall' && PARTS.map(([t, get]) => { const v = get(r); return <td key={t} className={`p-3 text-center font-mono ${v ? 'text-slate-100' : 'text-slate-500'}`}>{num(v)}</td>; })}
                  <td className="p-3 font-mono">{r.days}</td>
                  <td className="p-3 font-mono text-orange-400">{r.streak ? `🔥 ${r.streak}` : '—'}</td>
                  <td className="p-3"><LevelBadge name={r.level} small />{!r.level && <span className="text-slate-500">—</span>}</td>
                  <td className="p-3">{r.allRounderWeeks > 0 ? <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-500/20 text-purple-300 border border-purple-500/40 inline-flex items-center gap-1"><Award className="w-3 h-3" />All-Rounder ×{r.allRounderWeeks}</span> : <span className="text-slate-500">—</span>}</td>
                </tr>))}
              {!rows.length && <tr><td colSpan={13} className="p-8 text-center text-slate-500">No one on this board yet. Finish a daily goal to get on it.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
      {card && <ReaderCard api={api} row={card} photo={photoOf(card)} onClose={closeCard} />}
    </div>
  );
}

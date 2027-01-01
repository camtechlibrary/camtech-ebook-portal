import React, { useCallback, useEffect, useState } from 'react';
import { MessageSquareText, RefreshCw } from 'lucide-react';
import ReviewQueue from './ReviewQueue.jsx';

const Dot = ({ n }) => (n > 0 ? <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold inline-flex items-center justify-center">{n > 99 ? '99+' : n}</span> : null);
const day = (d) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
const clock = (t) => new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

// The questions of the quick check, the same words as in ChallengeQA.jsx, each with its answer
const asked = (r, title) => (r.track === 'reader'
  ? [[`What was one key idea from "${title(r.books[0])}"?`, r.text]]
  : [['Which 2 sources did you use?', r.books.map(title).join('\n')], ['What did you find?', r.text]]);

// The daily quick check (after 15 minutes of reading, or 3 books). Points are given at once, so an admin only has to read them.
function Daily({ api, books, flash, onOpenPerson, onSeen }) {
  const [data, setData] = useState(null);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const load = useCallback(async () => { setErr(''); try { const d = await api('dailyAnswers', { seen: true }); setData((was) => ({ ...d, fresh: Math.max(d.fresh, was?.fresh || 0) })); onSeen(); } catch (e) { setErr(e.message); } }, [api, onSeen]);
  useEffect(() => { load(); }, [load]);
  const title = (id) => books.find((b) => b.id === id)?.title || 'A book that is not in the library now';
  const act = async (r, on) => {
    if (on && !window.confirm(`Reject this answer? ${r.name} keeps the 100 points for reading, but loses the 100 for the answer and the extra points of that day.`)) return;
    setBusy(r.key);
    try { await api('dailyReject', { key: r.key, on }); flash(on ? 'Rejected. The reading points stay, the answer points are gone.' : 'Accepted again. The points are back.'); await load(); } catch (e) { flash(e.message); }
    setBusy('');
  };
  const words = q.trim().toLowerCase(), list = (data?.list || []).filter((r) => !words || `${r.name} ${r.email} ${r.text} ${r.books.map(title).join(' ')}`.toLowerCase().includes(words));
  return (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4 shadow-xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex-1 basis-72"><h3 className="font-bold text-slate-100 text-lg font-serif flex items-center gap-2"><MessageSquareText className="w-5 h-5 text-amber-400" /> Daily answers{data ? ` (${data.count})` : ''}</h3>
          <p className="text-xs text-slate-400">What readers wrote in the quick check after their daily goal, in the last 45 days. Each answer already gave 100 points, and the reading gave 100 more. Reject an answer only if it is copied, or not about the book.</p></div>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a person, a book or a word" aria-label="Search the daily answers" className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-slate-100 w-full sm:w-72" />
        <button onClick={load} className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold flex items-center gap-1.5"><RefreshCw className="w-3.5 h-3.5" /> Refresh</button>
      </div>
      {err && <p className="text-xs text-rose-400">{err}</p>}
      {!data && !err && <p className="text-xs text-slate-400">Loading...</p>}
      {data && !list.length && <p className="text-xs text-slate-400">{words ? 'Nothing found.' : 'No daily answers yet.'}</p>}
      <div className="space-y-3">{list.map((r, i) => (
        <React.Fragment key={r.key}>
          {(i === 0 || list[i - 1].date !== r.date) && <h4 className="text-xs font-bold text-slate-300 pt-2">{day(r.date)}</h4>}
          <div className={`bg-slate-950 border rounded-xl p-4 space-y-2 text-xs ${!words && i < data.fresh ? 'border-rose-500/50' : 'border-slate-800'}`}>
            <div className="flex flex-wrap items-center gap-2">
              <button onClick={() => onOpenPerson(r.email)} className="text-sm font-bold text-amber-400 hover:underline">{r.name}</button>
              <span className="text-slate-400">{r.type}, {r.track === 'reader' ? 'Reader' : 'Researcher'}, {Math.round(r.sec / 60)} min, {clock(r.at)}</span>
              {!words && i < data.fresh && <span className="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[10px] font-bold">New</span>}
              {r.x && <span className="px-1.5 py-0.5 rounded bg-slate-800 text-rose-400 text-[10px] font-bold">Rejected</span>}
              <span className={r.x ? 'text-slate-400' : 'text-emerald-400 font-semibold'}>{r.x ? 'Reading +100, answer 0' : 'Reading +100, answer +100'}</span>
              <span className="flex-1" />
              <button disabled={busy === r.key} onClick={() => act(r, !r.x)} className={`font-semibold hover:underline ${r.x ? 'text-emerald-400' : 'text-slate-400 hover:text-rose-400'}`}>{r.x ? 'Accept again' : 'Reject'}</button>
            </div>
            {asked(r, title).map(([ask, text], k) => (
              <div key={ask}><div className="text-slate-400 text-[11px]">{k + 1}. {ask}</div>
                <p className={`text-sm whitespace-pre-wrap break-words ${r.x ? 'text-slate-400 line-through' : 'text-slate-100'}`}>{text}</p></div>))}
          </div>
        </React.Fragment>))}</div>
      {data && data.count > data.list.length && <p className="text-xs text-slate-400">Showing the newest {data.list.length} of {data.count}.</p>}
    </div>
  );
}

// Admin -> Answers: everything readers write, in one place
export default function Answers({ api, books, flash, count, daily, onCount, onSeen, onOpenPerson, refreshKey }) {
  const [tab, setTab] = useState(() => (count === 0 && daily > 0 ? 'daily' : 'check'));
  const same = { api, books, flash, onCount, onOpenPerson, refreshKey };
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">{[['check', 'Finished books to check', count], ['daily', 'Daily answers', daily], ['done', 'Finished books, checked', 0]].map(([id, t, n]) => (
        <button key={id} onClick={() => setTab(id)} className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-2 ${tab === id ? 'bg-amber-500 text-[#020617]' : 'bg-slate-900 border border-slate-800 text-slate-300 hover:bg-slate-800'}`}>{t} <Dot n={n} /></button>))}</div>
      {tab === 'daily' ? <Daily api={api} books={books} flash={flash} onOpenPerson={onOpenPerson} onSeen={onSeen} /> : <ReviewQueue key={tab} {...same} done={tab === 'done'} />}
    </div>
  );
}

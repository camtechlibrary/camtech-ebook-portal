import React, { useEffect, useState } from 'react';
import { X, ThumbsUp, Trash2, Search } from 'lucide-react';

const STATUS = { open: ['Waiting', 'bg-slate-800 text-slate-300'], planned: ['Planned', 'bg-blue-600 text-white'], added: ['Added', 'bg-emerald-600 text-white'], declined: ['Not possible', 'bg-rose-600 text-white'] };
// Request a book: anyone can ask or vote; the library answers. Asking for a book that is already on the list adds a vote.
export default function Requests({ api, isAdmin, startTitle = '', onFind, onClose, flash }) {
  const [list, setList] = useState(null);
  const [form, setForm] = useState({ title: startTitle, author: '', note: '' });
  const [answer, setAnswer] = useState(null);     // admin: { id, status, reply }
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const run = async (action, body, msg) => {
    setBusy(true); setError('');
    try { const d = await api(action, body); setList(d.requests); if (msg) flash(msg); setBusy(false); return true; } catch (e) { setError(e.message); setBusy(false); return false; }
  };
  useEffect(() => { run('requests'); }, []);
  const inp = 'w-full px-3 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-slate-100 text-sm placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500';
  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="req-title">
      <div className="w-full max-w-2xl max-h-[92vh] overflow-y-auto bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-8 space-y-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div><h2 id="req-title" className="text-xl font-bold text-slate-100 font-serif">Request a book</h2><p className="text-sm text-slate-400 mt-1">Ask for a book the library does not have, or vote for one you also want.</p></div>
          <button onClick={onClose} aria-label="Close" className="p-1.5 text-slate-400 hover:text-slate-100"><X className="w-5 h-5" /></button>
        </div>
        <form onSubmit={async (e) => { e.preventDefault(); if (await run('requestAdd', form, 'Your request was sent to the library.')) setForm({ title: '', author: '', note: '' }); }} className="grid sm:grid-cols-2 gap-3">
          <input className={`${inp} sm:col-span-2`} value={form.title} maxLength={200} required onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Title of the book" aria-label="Title" />
          <input className={inp} value={form.author} maxLength={120} onChange={(e) => setForm({ ...form, author: e.target.value })} placeholder="Author (optional)" aria-label="Author" />
          <input className={inp} value={form.note} maxLength={300} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="Why you need it (optional)" aria-label="Why you need it" />
          <button disabled={busy} className="sm:col-span-2 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-[#020617] font-bold text-sm">Send request</button>
        </form>
        {error && <p className="text-xs text-rose-400">{error}</p>}
        <div className="divide-y divide-slate-800">
          {!list && !error && <p className="text-sm text-slate-400 py-4">Loading…</p>}
          {list && !list.length && <p className="text-sm text-slate-500 py-4">No requests yet. Yours can be the first.</p>}
          {(list || []).map((r) => (
            <div key={r.id} className="py-3 space-y-2">
              <div className="flex items-start gap-3">
                <button onClick={() => run('requestVote', { id: r.id })} disabled={busy} aria-pressed={r.voted} title={r.voted ? 'Take back your vote' : 'I want this too'} className={`shrink-0 w-12 py-1.5 rounded-xl border text-xs font-bold flex flex-col items-center gap-0.5 ${r.voted ? 'bg-amber-500 border-amber-500 text-[#020617]' : 'bg-slate-950 border-slate-700 text-slate-300 hover:border-amber-500'}`}><ThumbsUp className="w-3.5 h-3.5" />{r.votes}</button>
                <div className="flex-1 min-w-0">
                  <div className="font-bold text-sm text-slate-100">{r.title}{r.author && <span className="font-normal text-slate-400"> by {r.author}</span>}</div>
                  {r.note && <div className="text-xs text-slate-400">{r.note}</div>}
                  {r.reply && <div className="text-xs text-slate-300 mt-1"><b>Library:</b> {r.reply}</div>}
                  {isAdmin && <div className="text-[11px] text-slate-500 font-mono">{r.by}</div>}
                </div>
                <div className="flex flex-col items-end gap-1.5 shrink-0">
                  <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${STATUS[r.status][1]}`}>{STATUS[r.status][0]}</span>
                  {r.status === 'added' && <button onClick={() => onFind(r.title)} className="text-[11px] font-semibold text-blue-400 hover:underline inline-flex items-center gap-1"><Search className="w-3 h-3" /> Find it</button>}
                  <div className="flex gap-2">
                    {isAdmin && <button onClick={() => setAnswer(answer?.id === r.id ? null : { id: r.id, status: r.status, reply: r.reply || '' })} className="text-[11px] font-semibold text-amber-400 hover:underline">Answer</button>}
                    {(isAdmin || (r.mine && r.votes <= 1)) && <button onClick={() => { if (window.confirm(`Delete the request "${r.title}"?`)) run('requestDelete', { id: r.id }); }} title="Delete request" className="text-slate-500 hover:text-rose-400"><Trash2 className="w-3.5 h-3.5" /></button>}
                  </div>
                </div>
              </div>
              {answer?.id === r.id && (
                <div className="flex flex-wrap gap-2 pl-14">
                  <select value={answer.status} onChange={(e) => setAnswer({ ...answer, status: e.target.value })} aria-label="Status" className="px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-100 text-xs">{Object.entries(STATUS).map(([k, [t]]) => <option key={k} value={k}>{t}</option>)}</select>
                  <input value={answer.reply} maxLength={300} onChange={(e) => setAnswer({ ...answer, reply: e.target.value })} placeholder="Message (optional)" className="flex-1 min-w-[160px] px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-100 text-xs" />
                  <button onClick={async () => { if (await run('requestStatus', answer, 'Answer saved.')) setAnswer(null); }} disabled={busy} className="px-3 py-1.5 rounded-lg bg-amber-500 text-[#020617] text-xs font-bold">Save</button>
                </div>)}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BookDown, Gift, Library, Printer, Save, Trash2, X } from 'lucide-react';
import { EARLY, KINDS, LIB, libPoints } from './libraryRules.js';

// Admin -> Library Books: when a paper book comes back with its answer sheet, type the score here. The points are added at once.
const today = () => new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10);      // Cambodia time
const input = 'w-full px-3 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-slate-100 text-sm placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500';
const btn = 'px-4 py-2.5 rounded-xl text-sm font-bold inline-flex items-center justify-center gap-2 disabled:opacity-50';
const empty = () => Array(LIB.QUESTIONS).fill(null);
const CHOICES = Array.from({ length: LIB.EACH / LIB.STEP + 1 }, (_, i) => i * LIB.STEP);

// How a Koha reader was found on the site
function Found({ x }) {
  const koha = <>In Koha: <span translate="no">{[x.koha, x.email].filter(Boolean).join(', ') || 'no name, no school email'}</span></>;
  if (x.how === 'email') return <span className="block text-xs text-slate-400"><span translate="no">{x.to}</span> (same email)</span>;
  if (x.how === 'name') return <span className="block text-xs text-slate-400"><span translate="no">{x.to}</span> <b className="text-amber-400">(found by name)</b> {koha}</span>;
  if (x.how === 'check') return <span className="block text-xs text-slate-400"><span translate="no">{x.to}</span> <b className="text-rose-400">Please check: the email and the name in Koha do not fit together.</b> {koha}</span>;
  if (x.how === 'many') return <span className="block text-xs text-slate-400"><b className="text-rose-400">More than one account has this name. Correct the email in Koha.</b> {koha}</span>;
  return <span className="block text-xs text-slate-400">No account yet. {koha}</span>;
}

export default function LibraryAdmin({ api, flash, questions }) {
  const [data, setData] = useState(null);
  const [who, setWho] = useState('');             // what is typed: a name or an email
  const [email, setEmail] = useState('');         // the chosen person
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(today);
  const [late, setLate] = useState(false);
  const [marks, setMarks] = useState(empty);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [q, setQ] = useState('');
  const [loan, setLoan] = useState('');           // the Koha loan that filled in the form
  const form = useRef(null);
  useEffect(() => { api('libList').then(setData).catch((e) => setErr(e.message)); }, [api]);
  const people = useMemo(() => data?.people || [], [data]), books = data?.books || [];
  const person = people.find((p) => p.email === email), typed = who.trim().toLowerCase();
  const found = useMemo(() => (typed.length < 2 || email ? [] : people.filter((p) => p.name.toLowerCase().includes(typed) || p.email.includes(typed)).slice(0, 6)), [people, typed, email]);
  const isMail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(typed), target = email || (isMail ? typed : '');
  const score = marks.reduce((a, m) => a + (m || 0), 0), left = marks.filter((m) => m === null).length, ready = target && title.trim() && !left && score > 0;
  const send = useCallback(async (action, body) => { setBusy(true); setErr(''); try { setData(await api(action, body)); setBusy(false); return true; } catch (e) { setErr(e.message); setBusy(false); return false; } }, [api]);
  const save = async (e) => {
    e.preventDefault();
    if (ready && await send('libSave', { email: target, title, date, late, score, loan })) {
      flash?.(`Saved: +${libPoints(score, late)} points${person ? ` for ${person.name}` : '. They are added when this person registers'}.`);
      setWho(''); setEmail(''); setTitle(''); setLate(false); setMarks(empty()); setDate(today()); setLoan('');
    }
  };
  const remove = async (b) => { if (window.confirm(`Take back ${b.points} points for "${b.title}" from ${b.name || b.email}?`) && await send('libDelete', { email: b.email, id: b.id })) flash?.('Points taken back.'); };
  const loans = data?.loans || [];
  const check = (l) => {
    setErr(''); setLoan(l.id); setEmail(l.to); setWho(l.to ? '' : l.email || l.koha); setTitle(l.title); setDate(l.date); setLate(l.late); setMarks(empty());
    form.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };
  const hide = async (ids) => { if (ids.length > 1 && !window.confirm(`Remove all ${ids.length} books from this list? Nobody loses points.`)) return; if (await send('libHide', { ids })) flash?.('Removed from the list.'); };
  const early = data?.early || [];
  const [find, setFind] = useState('');
  const waiting = early.filter((p) => `${p.name} ${p.koha} ${p.email} ${p.to} ${p.books.map((b) => b.t).join(' ')}`.toLowerCase().includes(find.trim().toLowerCase())), waitBooks = early.reduce((n, p) => n + p.count, 0), gifted = books.filter((b) => b.gift), gifts = gifted.length, giftPeople = new Set(gifted.map((b) => b.email)).size;
  const [edit, setEdit] = useState(null);        // { id, name, kind, hide } of the person whose name is open
  const saveName = async (e) => { e.preventDefault(); if (await send('libName', edit)) { setEdit(null); flash?.('Saved.'); } };
  const showOld = async (show) => {
    if (show !== '0' && data.oldReaders === '0' && !window.confirm('Everyone who signs in will see the names of these readers and how many books they returned. Did the head of library agree?')) return;
    if (await send('libShow', { show })) flash?.(show === '0' ? 'These readers are not on the leaderboard now.' : 'These readers are now on the All time leaderboard.');
  };
  const giveEarly = async (p) => { if (window.confirm(`Give ${p.ids.length * EARLY.PTS} points to ${p.name} (${p.to})?`) && await send('libEarly', { ids: p.ids })) flash?.('The points are added.'); };
  const shown = books.filter((b) => !q.trim() || `${b.name} ${b.email} ${b.title}`.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <div className="space-y-6">
      <div><h2 className="text-2xl font-bold text-slate-100 font-serif flex items-center gap-2"><Library className="w-6 h-6 text-amber-400" /> Library Books</h2>
        <p className="text-slate-400 text-sm">From 1 January 2027, give the answer sheet with the book. When both come back, check the answers and type the score here. A book gives up to {LIB.MAX} points, a late book half. At most {LIB.MAX_MONTH} books a month for one person.</p>
        <p className="text-slate-400 text-sm mt-1">Same rule for everyone: 100 = own words with details from the book, 50 = short or general, 0 = copied or written by AI. An admin cannot score their own sheet.</p>
        <div className="flex flex-wrap gap-2 mt-3">{[['a5-english', 'English A5'], ['a5-khmer', 'Khmer A5'], ['a4-english', 'English A4'], ['a4-khmer', 'Khmer A4']].map(([k, t]) => <a key={k} href={`/answer-sheet-${k}.pdf`} target="_blank" rel="noreferrer" className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold inline-flex items-center gap-1.5"><Printer className="w-4 h-4" /> Print {t}</a>)}</div></div>
      {early.length > 0 && <section className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-3">
        <div><h3 className="font-bold text-slate-100 flex items-center gap-2"><Gift className="w-5 h-5 text-amber-400" /> Waiting for {EARLY.PTS} points a book ({early.length} people)</h3>
          <p className="text-xs text-slate-400">Books returned before 1 January 2027 give {EARLY.PTS} points each in All time, by themselves. These people are not added yet, because they have no account or the email needs a check. With a correct school email in Koha, the points come when they register.</p>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-slate-300"><b className="font-mono text-amber-400">{waitBooks.toLocaleString('en-US')}</b> books wait here. <b className="font-mono text-amber-400">{gifts.toLocaleString('en-US')}</b> books of {giftPeople} people already have points.</p>
            <input value={find} onChange={(e) => setFind(e.target.value)} placeholder="Search a person or a book" aria-label="Search a person or a book in the waiting list" className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-slate-100 w-full sm:w-64" />
          </div>
          <label className="mt-3 flex flex-wrap items-center gap-2 text-sm text-slate-300">Show on the All time leaderboard
            <select value={data.oldReaders || '0'} onChange={(e) => showOld(e.target.value)} disabled={busy} className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-100"><option value="0">Nobody</option><option value="20">Top 20</option><option value="50">Top 50</option><option value="all">Everyone</option></select>
            <span className="text-xs text-slate-400">Only the name and the number of books. Never the titles or the email.</span></label></div>
        <div className="max-h-96 overflow-y-auto divide-y divide-slate-800">{waiting.map((p) => <div key={p.id} className="py-2 flex flex-wrap items-center gap-3 text-sm">
          <div className="flex-1 basis-64 min-w-0"><span translate="no" className="block text-slate-100 font-semibold">{!p.to && `${KINDS[p.kind]} `}{p.name || p.koha || p.email}{p.hide && <span className="ml-2 text-xs font-normal text-slate-400">(hidden on the leaderboard)</span>}</span><Found x={p} /></div>
          <span className="font-mono text-xs text-slate-400">{p.count} {p.count === 1 ? 'book' : 'books'}, {(p.give * EARLY.PTS).toLocaleString('en-US')} points</span>
          <button type="button" onClick={() => setEdit(edit?.id === p.id ? null : { id: p.id, name: p.koha, kind: p.kind, hide: p.hide })} className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold">Edit name</button>
          {p.to && <button type="button" onClick={() => giveEarly(p)} disabled={busy} className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-[#020617] text-xs font-bold">Give</button>}
          {edit?.id === p.id && <form onSubmit={saveName} className="basis-full flex flex-wrap items-center gap-2 bg-slate-950 border border-slate-800 rounded-xl p-3">
            <select value={edit.kind} onChange={(e) => setEdit({ ...edit, kind: e.target.value })} aria-label="Word before the name" className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-2 text-sm text-slate-100">{Object.entries(KINDS).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select>
            <input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} maxLength={80} required aria-label="Name" className="flex-1 basis-48 bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-100" />
            <label className="flex items-center gap-2 text-xs text-slate-300"><input type="checkbox" checked={edit.hide} onChange={(e) => setEdit({ ...edit, hide: e.target.checked })} className="w-4 h-4 accent-amber-500" /> Hide on the leaderboard</label>
            <button disabled={busy} className="px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold">Save</button></form>}
          <details className="basis-full"><summary className="text-xs font-semibold text-slate-300 cursor-pointer w-fit">Show the titles</summary>
            <ul translate="no" className="mt-1.5 space-y-1 text-xs text-slate-300">{p.books.map((b, i) => <li key={i} className="flex gap-3"><span className="font-mono text-slate-400 shrink-0">{b.d}</span><span>{b.t || 'No title'}</span></li>)}</ul></details></div>)}</div>
      </section>}
      {data?.kohaLast > 0 && <section className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div><h3 className="font-bold text-slate-100 flex items-center gap-2"><BookDown className="w-5 h-5 text-amber-400" /> Came back, from Koha ({loans.length})</h3>
            <p className="text-xs text-slate-400">Click Check when you have the answer sheet. Click No sheet if there is none. New books come once a week. Last update from Koha: {new Date(data.kohaLast).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}.</p></div>
          {loans.length > 1 && <button type="button" onClick={() => hide(loans.map((l) => l.id))} disabled={busy} className="text-xs font-semibold text-slate-400 hover:text-slate-100 hover:underline">Remove all from the list</button>}
        </div>
        {!loans.length ? <p className="text-sm text-slate-400">No books are waiting.</p> : <div className="divide-y divide-slate-800 max-h-96 overflow-y-auto">{loans.slice(0, 300).map((l) => <div key={l.id} className={`py-2.5 flex flex-wrap items-center gap-3 ${loan === l.id ? 'bg-amber-500/10' : ''}`}>
          <div className="flex-1 basis-64 min-w-0"><div translate="no" className="text-sm font-semibold text-slate-100">{l.title || 'No title'}</div>{l.name && <div translate="no" className="text-xs text-slate-300">{l.name}</div>}<Found x={l} /></div>
          <div className="text-xs font-mono text-slate-400">{l.date}{l.late && <b className="ml-2 font-sans text-rose-400">late</b>}</div>
          <button type="button" onClick={() => check(l)} className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-[#020617] text-xs font-bold">Check</button>
          <button type="button" onClick={() => hide([l.id])} disabled={busy} className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold">No sheet</button></div>)}</div>}
      </section>}
      <form ref={form} onSubmit={save} className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-5">
        <div className="grid md:grid-cols-2 gap-4">
          <div className="space-y-1.5"><label htmlFor="lib-who" className="text-sm font-semibold text-slate-300">Person</label>
            {email ? <div className={`${input} flex items-center justify-between gap-2`}><span translate="no"><b>{person?.name}</b> <span className="text-xs text-slate-400">{email}</span></span><button type="button" onClick={() => { setEmail(''); setWho(''); }} aria-label="Choose another person" className="text-slate-400 hover:text-slate-100"><X className="w-4 h-4" /></button></div>
              : <input id="lib-who" value={who} onChange={(e) => setWho(e.target.value)} autoComplete="off" placeholder="Name or school email" className={input} />}
            {found.length > 0 && <div className="rounded-xl border border-slate-700 bg-slate-950 divide-y divide-slate-800">{found.map((p) => <button key={p.email} type="button" onClick={() => setEmail(p.email)} className="w-full text-left px-3 py-2 text-sm hover:bg-slate-800"><b translate="no" className="text-slate-100">{p.name}</b> <span className="text-xs text-slate-400">{p.email}</span></button>)}</div>}
            {!email && isMail && !found.length && <p className="text-xs text-slate-400">No account yet. The points are kept and added when this person registers with this email.</p>}
            {!email && !isMail && typed.length > 1 && !found.length && data && <p className="text-xs text-slate-400">Not found. If this person has no account, type the school email.</p>}</div>
          <div className="space-y-1.5"><label htmlFor="lib-title" className="text-sm font-semibold text-slate-300">Book title</label><input id="lib-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} className={input} /></div>
          <div className="space-y-1.5"><label htmlFor="lib-date" className="text-sm font-semibold text-slate-300">Came back on</label><input id="lib-date" type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value)} required className={input} /></div>
          <label className="flex items-center gap-2 text-sm text-slate-300 md:pt-7"><input type="checkbox" checked={late} onChange={(e) => setLate(e.target.checked)} className="w-4 h-4 accent-amber-500" /> It came back late (half points)</label>
        </div>
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2"><span className="text-sm font-semibold text-slate-300">Score for each answer</span><button type="button" onClick={() => setMarks(Array(LIB.QUESTIONS).fill(LIB.EACH))} className="text-xs font-semibold text-blue-400 hover:underline">All {LIB.EACH}</button></div>
          <div className="grid lg:grid-cols-2 gap-x-8">
            {marks.map((m, i) => <div key={i} className="flex items-center gap-3 py-1.5 border-b border-slate-800" role="group" aria-label={`Answer ${i + 1}`}><span className="flex-1 min-w-0 text-xs text-slate-300">{i + 1}. {questions[i]}</span>
              <span className="flex gap-1 shrink-0">{CHOICES.map((c) => <button key={c} type="button" aria-pressed={m === c} onClick={() => setMarks(marks.map((x, j) => (j === i ? c : x)))} className={`w-11 py-1.5 rounded-lg text-xs font-bold font-mono ${m === c ? 'bg-amber-500 text-[#020617]' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'}`}>{c}</button>)}</span></div>)}
          </div>
        </div>
        {err && <p role="alert" className="text-sm text-rose-400">{err}</p>}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-slate-300 text-sm"><b className="text-2xl font-mono text-amber-400">{libPoints(score, late)}</b> points{left > 0 && left < LIB.QUESTIONS && <span className="text-slate-400"> ({left} answers left)</span>}</p>
          <button disabled={!ready || busy} className={`${btn} bg-emerald-600 hover:bg-emerald-500 text-white`}><Save className="w-4 h-4" /> Save the points</button>
        </div>
      </form>
      {data && <section className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3"><h3 className="font-bold text-slate-100">Books with points ({books.length})</h3>{books.length > 5 && <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a person or a book" aria-label="Search a person or a book" className={`${input} max-w-xs`} />}</div>
        {!books.length ? <p className="text-sm text-slate-400">No books yet.</p> :
          <div className="overflow-auto max-h-[480px]"><table className="w-full min-w-[720px] text-left text-xs">
            <thead className="text-slate-400 border-b border-slate-800"><tr>{['Date', 'Person', 'Book', 'Points', ''].map((h, i) => <th key={i} className="p-2">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-slate-800">{shown.slice(0, 300).map((b) => <tr key={b.id}><td className="p-2 font-mono text-slate-400 whitespace-nowrap">{b.date}</td><td className="p-2"><div translate="no" className="text-slate-100 font-semibold">{b.name || b.email}</div>{b.name ? <div className="text-[11px] text-slate-400">{b.email}</div> : <div className="text-[11px] text-slate-400">No account yet</div>}</td><td translate="no" className="p-2 text-slate-300">{b.title}</td><td className="p-2 font-mono font-bold text-amber-400">{b.points}{b.ebook && <span className="text-slate-400 font-sans font-normal"> (e-book)</span>}{b.gift && <span className="text-slate-400 font-sans font-normal"> (no sheet)</span>}{b.late && <span className="text-slate-400 font-sans font-normal"> (late)</span>}</td><td className="p-2 text-right"><button onClick={() => remove(b)} disabled={busy} title="Take back" aria-label="Take back" className="p-1.5 text-slate-400 hover:text-rose-400"><Trash2 className="w-4 h-4" /></button></td></tr>)}</tbody>
          </table></div>}
      </section>}
    </div>
  );
}

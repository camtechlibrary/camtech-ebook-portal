import React, { useEffect, useState } from 'react';
import { X, FileDown, Clock, Check, ExternalLink, RefreshCw } from 'lucide-react';
import { loadBook } from './bookCache.js';
import { FILE_DAYS, siteOnly } from './fileRules.js';

export const driveLink = (id) => `https://drive.google.com/file/d/${id}/view`;
const day = (ts) => new Date(ts).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });
const btn = 'px-3 py-2 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-60';

// Asks the server first (it checks that this person may have this file), then saves the book on the computer.
export function useDownload({ api, urlOf, onFiles, flash }) {
  const [busy, setBusy] = useState('');           // id of the book being downloaded
  const [pct, setPct] = useState(0);
  const get = async (r) => {
    if (busy) return;
    setBusy(r.bookId); setPct(0);
    try {
      const d = await api('fileGet', { bookId: r.bookId });
      const bytes = await loadBook(...(await urlOf(r.bookId)), (n, all) => all && setPct(Math.round((n / all) * 100)));
      const epub = r.format === 'EPUB', url = URL.createObjectURL(new Blob([bytes], { type: epub ? 'application/epub+zip' : 'application/pdf' }));
      const a = document.createElement('a');
      a.href = url; a.download = `${r.title.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120) || 'book'}.${epub ? 'epub' : 'pdf'}`;
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
      onFiles(d); flash('The file is in your Downloads folder.');
    } catch (e) { flash(e.message); }
    setBusy('');
  };
  return { get, busy, pct };
}
const DownloadBtn = ({ r, dl, className = '' }) => <button onClick={() => dl.get(r)} disabled={!!dl.busy} className={`${btn} bg-emerald-600 hover:bg-emerald-500 text-white ${className}`}>{dl.busy === r.bookId ? <><RefreshCw className="w-4 h-4 animate-spin" /> {dl.pct ? `Downloading ${dl.pct}%` : 'Downloading…'}</> : <><FileDown className="w-4 h-4" /> Download file</>}</button>;

// The button in the reader. Admins open the file in Google Drive; everyone else asks for it.
export function FileButton({ book, isAdmin, files, dl, onAsk }) {
  const cls = `${btn} bg-slate-800 text-slate-300 hover:text-amber-400`;
  if (isAdmin) return <a href={driveLink(book.driveFileId)} target="_blank" rel="noreferrer" title="Open in Google Drive" aria-label="Open in Google Drive" className={cls}><ExternalLink className="w-4 h-4" /> <span className="hidden xl:inline">Open in Drive</span></a>;
  if (siteOnly(book.rawFileName, book.title)) return null;
  const r = files.mine.find((x) => x.bookId === book.id);
  if (r?.state === 'approved') return <DownloadBtn r={r} dl={dl} />;
  if (r?.state === 'waiting') return <button onClick={onAsk} title="The library will answer soon" className={cls}><Clock className="w-4 h-4" /> <span className="hidden lg:inline">File requested</span></button>;
  return <button onClick={onAsk} title="Request file" aria-label="Request file" className={cls}><FileDown className="w-4 h-4" /> <span className="hidden lg:inline">Request file</span></button>;
}

export function AskFile({ book, files, api, onFiles, onClose, flash }) {
  const r = files.mine.find((x) => x.bookId === book.id), waiting = r?.state === 'waiting';
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { const k = (e) => { if (e.key === 'Escape') onClose(); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onClose]);
  const send = async (action, body, msg) => { setBusy(true); setError(''); try { onFiles(await api(action, { bookId: book.id, ...body })); flash(msg); onClose(); } catch (e) { setError(e.message); setBusy(false); } };
  return (
    <div className="fixed inset-0 z-[56] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="file-title">
      <form onSubmit={(e) => { e.preventDefault(); if (!waiting) send('fileAsk', { title: book.title, format: book.format, fileName: book.rawFileName, reason }, 'Your request was sent to the library.'); }} className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-6 space-y-4 shadow-2xl">
        <div className="flex items-start justify-between gap-3"><h2 id="file-title" className="text-xl font-bold text-slate-100 font-serif">{waiting ? 'File requested' : 'Request file'}</h2><button type="button" onClick={onClose} aria-label="Close" className="p-1.5 text-slate-400 hover:text-slate-100"><X className="w-5 h-5" /></button></div>
        <p translate="no" className="text-sm font-bold text-slate-200">{book.title}</p>
        {waiting ? <p className="text-sm text-slate-300">The library has your request. When it is approved, the Download button appears here and on the home page.</p> : <>
          {r?.state === 'declined' && <p className="text-xs text-slate-300">The library did not approve your last request.{r.reply && <span translate="no"> {r.reply}</span>}</p>}
          <label className="block space-y-1.5"><span className="text-sm text-slate-300">Why do you need the file?</span>
            <textarea autoFocus value={reason} onChange={(e) => setReason(e.target.value)} required minLength={5} maxLength={300} rows={3} placeholder="Example: to study at home without internet" className="w-full px-3 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-slate-100 text-sm placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500" /></label>
          <p className="text-xs text-slate-400">For your own study only. Please do not share the file.</p>
        </>}
        {error && <p className="text-xs text-rose-400" role="alert">{error}</p>}
        <div className="flex justify-end gap-2">
          {waiting ? <button type="button" disabled={busy} onClick={() => send('fileCancel', {}, 'Request cancelled.')} className={`${btn} bg-slate-800 text-slate-300`}>Cancel request</button>
            : <button disabled={busy} className={`${btn} bg-amber-500 hover:bg-amber-400 text-[#020617]`}>Send request</button>}
        </div>
      </form>
    </div>
  );
}

// Home page: only news (ready or declined). My Bookshelf (all): every request of this person.
const SEEN = 'camtech_files_seen';
export function MyFiles({ files, dl, all = false }) {
  const [seen, setSeen] = useState(() => { try { return JSON.parse(localStorage.getItem(SEEN) || '[]'); } catch { return []; } });
  const hide = (r) => { const v = [...seen, `${r.bookId}|${r.doneAt}`].slice(-100); setSeen(v); try { localStorage.setItem(SEEN, JSON.stringify(v)); } catch { /* only a convenience */ } };
  const list = files.mine.filter((r) => all || ((r.state === 'approved' ? !r.got : r.state === 'declined') && !seen.includes(`${r.bookId}|${r.doneAt}`)));
  if (!list.length) return null;
  return (
    <div className={all ? 'space-y-4' : 'mb-6 space-y-2'}>
      {all && <h3 className="font-bold text-lg flex items-center gap-2 text-emerald-400"><FileDown className="w-5 h-5" /> My file requests</h3>}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl divide-y divide-slate-800" role={all ? undefined : 'status'}>
        {list.map((r) => (
          <div key={r.bookId} className="flex flex-wrap items-center gap-3 px-5 py-3">
            <div className="flex-1 basis-56 min-w-0">
              <div translate="no" className="text-sm font-bold text-slate-100 line-clamp-1">{r.title}</div>
              <div className="text-xs text-slate-400">{r.state === 'approved' ? `Your file is ready. Download it before ${day(r.until)}.` : r.state === 'waiting' ? 'Waiting for the library' : r.state === 'expired' ? 'The download time is over. You can request it again.' : 'The library did not approve this request.'}</div>
              {r.reply && <div translate="no" className="text-xs text-slate-300">{r.reply}</div>}
            </div>
            {r.state === 'approved' && <DownloadBtn r={r} dl={dl} />}
            {!all && r.state === 'declined' && <button onClick={() => hide(r)} aria-label="Close" className="p-1.5 text-slate-400 hover:text-slate-100"><X className="w-4 h-4" /></button>}
          </div>
        ))}
      </div>
    </div>
  );
}

// Admin -> Dashboard: approve or decline.
const STATE = { approved: ['Approved', 'bg-emerald-600 text-white'], expired: ['Time is over', 'bg-slate-700 text-slate-200'], declined: ['Declined', 'bg-rose-600 text-white'] };
export function FileAdmin({ api, files, onFiles, flash }) {
  const [reply, setReply] = useState({});
  const [busy, setBusy] = useState('');
  const [old, setOld] = useState(false);
  const list = files.list || [], waiting = list.filter((r) => r.state === 'waiting'), done = list.filter((r) => r.state !== 'waiting');
  if (!list.length) return null;
  const answer = async (r, ok) => { setBusy(r.id); try { onFiles(await api('fileAnswer', { id: r.id, ok, at: r.at, reply: reply[r.id] || '' })); flash(ok ? 'Approved. The reader can download it now.' : 'Declined.'); } catch (e) { flash(e.message); } setBusy(''); };
  const Who = ({ r }) => <><div className="text-sm text-slate-200"><b translate="no">{r.name}</b> <span className="text-xs text-slate-400">{r.email}</span></div>
    <a href={driveLink(r.bookId)} target="_blank" rel="noreferrer" title="Open in Google Drive" className="text-sm font-semibold text-amber-400 hover:underline inline-flex items-center gap-1"><span translate="no">{r.title}</span> <ExternalLink className="w-3 h-3 shrink-0" /></a></>;
  return (
    <section className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4 shadow-xl" aria-labelledby="files-h">
      <div><h3 id="files-h" className="font-bold text-lg text-slate-100 flex items-center gap-2"><FileDown className="w-5 h-5 text-amber-400" /> File requests ({waiting.length})</h3>
        <p className="text-xs text-slate-400">Approve lets this person download this book for {FILE_DAYS} days. Check that the library may share the file.</p></div>
      {!waiting.length && <p className="text-sm text-slate-500">No requests are waiting.</p>}
      <div className="divide-y divide-slate-800">
        {waiting.map((r) => (
          <div key={r.id} className="py-4 flex flex-col lg:flex-row lg:items-center gap-3">
            <div className="flex-1 min-w-0 space-y-1"><Who r={r} />
              <p translate="no" className="text-sm text-slate-300 break-words">{r.reason}</p>
              <p translate="no" className="text-[11px] text-slate-500 font-mono break-all">{r.fileName}{r.size ? `, ${r.size}` : ''}</p></div>
            <div className="flex flex-wrap items-center gap-2">
              <input value={reply[r.id] || ''} onChange={(e) => setReply({ ...reply, [r.id]: e.target.value })} maxLength={300} placeholder="Message (optional)" aria-label="Message (optional)" className="w-48 px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-slate-100 text-xs" />
              <button onClick={() => answer(r, true)} disabled={busy === r.id} className={`${btn} bg-emerald-600 hover:bg-emerald-500 text-white`}><Check className="w-4 h-4" /> Approve</button>
              <button onClick={() => answer(r, false)} disabled={busy === r.id} className={`${btn} bg-slate-800 hover:bg-rose-600 text-slate-200 hover:text-white`}><X className="w-4 h-4" /> Decline</button>
            </div>
          </div>))}
      </div>
      {done.length > 0 && <button onClick={() => setOld(!old)} aria-expanded={old} className="text-xs font-semibold text-blue-400 hover:underline">{old ? 'Hide answered requests' : `Show answered requests (${done.length})`}</button>}
      {old && <div className="divide-y divide-slate-800 max-h-96 overflow-y-auto">
        {done.map((r) => (
          <div key={r.id} className="py-3 flex flex-wrap items-center gap-3"><div className="flex-1 basis-56 min-w-0"><Who r={r} /><p translate="no" className="text-[11px] text-slate-500">{r.by}, {new Date(r.doneAt).toLocaleDateString('en-GB')}</p></div>
            {r.got > 0 && <span className="text-xs text-slate-300">Downloaded</span>}
            <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${STATE[r.state][1]}`}>{STATE[r.state][0]}</span>
            {r.state === 'approved' && <button onClick={() => answer(r, false)} disabled={busy === r.id} className="text-xs font-semibold text-rose-400 hover:underline">Take back</button>}
          </div>))}
      </div>}
    </section>
  );
}

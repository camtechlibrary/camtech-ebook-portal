import React, { useMemo, useRef, useState } from 'react';
import { Copy, ExternalLink, Search, Trash2, Undo2 } from 'lucide-react';
import { findDuplicates } from './bookTools.js';

const SHOW = 100;
// Admin → Drive Sync: finds copies of the same book in Google Drive and puts the extra ones in the Drive bin.
export default function Duplicates({ books, views, drive, flash, onBinned, onBack }) {
  const [auth, setAuth] = useState(null);
  const [info, setInfo] = useState(null);         // file id -> { md5, size, canTrash }
  const [ticks, setTicks] = useState({});         // file id -> chosen by hand
  const [kind, setKind] = useState('same');
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const [last, setLast] = useState([]);           // ids of the last clean-up, for Undo
  const [show, setShow] = useState(SHOW);
  const stop = useRef(false);

  const groups = useMemo(() => (info ? findDuplicates(books, info, views) : []), [books, info, views]);
  const shown = groups.filter((g) => g.kind === kind);
  const extra = (k) => groups.filter((g) => g.kind === k).reduce((n, g) => n + g.list.length - 1, 0);
  // Exact copies are ticked at first, unless somebody opened that copy. Similar ones are never ticked by themselves.
  const isOn = (g, b, i) => i > 0 && info.get(b.id).canTrash && (ticks[b.id] ?? (g.kind === 'same' && !(views[b.id] > 0)));
  const chosen = shown.flatMap((g) => g.list.filter((b, i) => isOn(g, b, i)).map((b) => b.id));
  const size = chosen.reduce((n, id) => n + info.get(id).size, 0);

  const run = async (text, f) => { setBusy(text); setErr(''); stop.current = false; try { await f(); } catch (e) { setErr(e.message); } setBusy(''); };
  const sign = async () => {
    const d = await import('./driveAccess.js');
    const a = auth && auth.expires - Date.now() > 120000 ? auth : await d.connectDrive(drive);
    setAuth(a); return [d, a.token];
  };
  const find = () => run('Looking at Google Drive...', async () => {
    const [d, token] = await sign();
    const files = await d.driveFiles(token, (n) => setBusy(`Looking at Google Drive... ${n.toLocaleString('en-US')} files`));
    setInfo(files); setTicks({}); setShow(SHOW);
    if (!books.some((b) => files.has(b.id))) setErr('This Google account cannot see the library files. Sign in with the library account.');
  });
  const bin = () => {
    if (!window.confirm(`Put ${chosen.length} files in the Google Drive bin? One copy of every book stays. You can bring them back for 30 days.`)) return;
    run('Moving to the bin...', async () => {
      const [d, token] = await sign(), ids = chosen;
      const r = await d.setBin(token, ids, true, (n) => setBusy(`Moving to the bin... ${n} of ${ids.length}`), stop);
      if (r.ok.length) { setLast(r.ok); onBinned(r.ok); }
      if (r.failed.length) setErr(`${r.failed.length} files could not be removed: ${r.failed[0].error}`);
      flash(`${r.ok.length} duplicate files are in the Drive bin.`);
    });
  };
  const undo = () => run('Bringing them back...', async () => {
    const [d, token] = await sign(), r = await d.setBin(token, last, false, (n) => setBusy(`Bringing them back... ${n} of ${last.length}`), stop);
    setLast(last.filter((id) => !r.ok.includes(id))); flash(`${r.ok.length} files are back.`); onBack();
  });
  const tickAll = (on) => setTicks((t) => ({ ...t, ...Object.fromEntries(shown.flatMap((g) => g.list.slice(1).map((b) => [b.id, on]))) }));

  const btn = 'px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50';
  return (
    <section className="bg-slate-900 border border-slate-800 rounded-2xl p-6 sm:p-8 space-y-4 shadow-xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex-1 basis-80"><h3 className="text-xl font-bold text-slate-100 font-serif flex items-center gap-2"><Copy className="w-5 h-5 text-amber-400" /> Duplicate files in Google Drive</h3>
          <p className="text-slate-400 text-xs">Finds copies of the same book. Sign in with the library Google account, because only the owner can remove files. Removed files stay in the Drive bin for 30 days. Magazines, and copies in different advisor folders, are left alone.</p></div>
        <button type="button" onClick={find} disabled={!!busy || !books.length} className={`${btn} bg-amber-500 hover:bg-amber-400 text-[#020617]`}><Search className="w-4 h-4" /> {info ? 'Look again' : 'Find duplicates'}</button>
      </div>
      {busy && <p className="text-sm text-amber-400 flex items-center gap-3">{busy} {/bin/.test(busy) && <button type="button" onClick={() => { stop.current = true; }} className="text-xs font-bold text-rose-400 hover:underline">Stop</button>}</p>}
      {err && <p className="text-sm text-rose-400">{err}</p>}
      {last.length > 0 && !busy && <button type="button" onClick={undo} className={`${btn} bg-slate-800 hover:bg-slate-700 text-slate-200`}><Undo2 className="w-4 h-4" /> Undo: bring back the last {last.length} files</button>}
      {info && <>
        <div className="flex flex-wrap items-center gap-2">
          {[['same', `Exactly the same file (${extra('same')})`], ['like', `Same title, similar size (${extra('like')})`]].map(([k, t]) => <button key={k} type="button" onClick={() => { setKind(k); setShow(SHOW); }} className={`px-3 py-2 rounded-lg text-xs font-bold ${kind === k ? 'bg-amber-500 text-[#020617]' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'}`}>{t}</button>)}
          <span className="flex-1" />
          <button type="button" onClick={() => tickAll(true)} className="text-xs font-semibold text-slate-400 hover:text-slate-100 hover:underline">Tick all</button>
          <button type="button" onClick={() => tickAll(false)} className="text-xs font-semibold text-slate-400 hover:text-slate-100 hover:underline">Untick all</button>
          <button type="button" onClick={bin} disabled={!!busy || !chosen.length} className={`${btn} bg-rose-600 hover:bg-rose-500 text-white`}><Trash2 className="w-4 h-4" /> Put {chosen.length} files in the bin ({(size / 1073741824).toFixed(1)} GB)</button>
        </div>
        <p className="text-xs text-slate-400">{kind === 'same' ? 'These files are 100% the same. The first one in each group stays.' : 'These may be two scans of one book, or two different editions. Open both before you tick one. The first one in each group stays.'}</p>
        {!shown.length ? <p className="text-sm text-emerald-400">No duplicates here.</p> : <div className="max-h-[32rem] overflow-y-auto divide-y divide-slate-800">{shown.slice(0, show).map((g) => <div key={g.list[0].id} className="py-3 space-y-1.5">{g.list.map((b, i) => <label key={b.id} className="flex items-center gap-3 text-xs">
          {i === 0 ? <span className="w-12 text-center font-bold text-emerald-400">Keep</span> : <span className="w-12 text-center"><input type="checkbox" checked={isOn(g, b, i)} disabled={!!busy || !info.get(b.id).canTrash} onChange={(e) => setTicks({ ...ticks, [b.id]: e.target.checked })} className="w-4 h-4 accent-rose-500" /></span>}
          <span className="flex-1 min-w-0"><span className={`block font-semibold ${isOn(g, b, i) ? 'text-slate-400 line-through' : 'text-slate-100'}`}>{b.title}</span><span className="text-slate-400">{b.category}, {(info.get(b.id).size / 1048576).toFixed(1)} MB{views[b.id] > 0 && `, opened ${views[b.id]} times`}{b.hidden && ', hidden on the site'}{!info.get(b.id).canTrash && ', this account may not remove it'}</span></span>
          <a href={`https://drive.google.com/file/d/${b.id}/view`} target="_blank" rel="noreferrer" title="Open in Google Drive" className="p-1.5 text-slate-400 hover:text-amber-400"><ExternalLink className="w-4 h-4" /></a></label>)}</div>)}
          {shown.length > show && <button type="button" onClick={() => setShow(show + SHOW)} className="w-full py-3 text-xs font-bold text-amber-400 hover:underline">Show more ({shown.length - show} groups)</button>}</div>}
      </>}
    </section>
  );
}

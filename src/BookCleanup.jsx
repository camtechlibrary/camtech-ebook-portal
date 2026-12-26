import React, { useMemo, useRef, useState } from 'react';
import { UserCheck, Copy, RotateCcw } from 'lucide-react';
import { authorFromFile, authorFromOpenLibrary, findCopies } from './bookTools.js';

// Admin: fill in author names and hide second copies of the same book. Google Drive is never changed; both can be undone.
const TRIED = 'camtech_author_tried';
export default function BookCleanup({ books, views, api, onSaved, flash }) {
  const [found, setFound] = useState(null);          // authors waiting for a yes: [{ id, title, author }]
  const [busy, setBusy] = useState('');
  const [showCopies, setShowCopies] = useState(false);
  const stop = useRef(false);
  const need = useMemo(() => books.filter((b) => !b.author && !b.hidden && b.zone !== 'magazine'), [books]);
  const copies = useMemo(() => findCopies(books, views), [books, views]);
  const extra = copies.reduce((n, g) => n + g.length - 1, 0), hidden = books.filter((b) => b.hidden);

  const save = async (updates, done) => {
    setBusy('Saving...');
    try {
      for (let i = 0; i < updates.length; i += 100) {
        const d = await api('bulkSetMeta', { updates: updates.slice(i, i + 100) });
        Object.entries(d.meta || {}).forEach(([id, m]) => onSaved(id, m));
        setBusy(`Saving... ${Math.min(i + 100, updates.length)} of ${updates.length}`);
      }
      flash?.(done);
    } catch (e) { flash?.(e.message); }
    setBusy('');
  };
  const fromFiles = () => {
    const list = need.map((b) => ({ id: b.id, title: b.title, author: authorFromFile(b.rawFileName) })).filter((x) => x.author);
    if (!list.length) flash?.('No clear author names in the file names. Try "Look up online".'); else setFound(list);
  };
  const online = async () => {
    let tried = new Set(); try { tried = new Set(JSON.parse(localStorage.getItem(TRIED) || '[]')); } catch {}
    const todo = need.filter((b) => !tried.has(b.id)).slice(0, 200), list = [];
    if (!todo.length) { flash?.('Every book without an author was already looked up.'); return; }
    stop.current = false; let n = 0, slow = 0;
    for (const b of todo) {
      if (stop.current) break;
      setBusy(`Looking up ${++n} of ${todo.length}, ${list.length} found`);
      try { const author = await authorFromOpenLibrary(b.title); tried.add(b.id); if (author) list.push({ id: b.id, title: b.title, author }); slow = 0; }
      catch { if (++slow >= 3) { flash?.('Open Library is busy. Please try again later.'); break; } await new Promise((r) => setTimeout(r, 5000)); }
      await new Promise((r) => setTimeout(r, 1000));                // one question a second: a free public service
    }
    try { localStorage.setItem(TRIED, JSON.stringify([...tried])); } catch {}
    setBusy(''); if (list.length) setFound(list); else flash?.('No sure matches in this group. You can look up the next 200.');
  };
  const drop = (id) => setFound((l) => l.filter((x) => x.id !== id));
  const btn = 'px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-100 text-xs font-semibold inline-flex items-center gap-1.5';
  return (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 grid lg:grid-cols-2 gap-x-10 gap-y-6">
      <section className="space-y-3 min-w-0">
        <div><h3 className="font-bold text-slate-100 flex items-center gap-2"><UserCheck className="w-4 h-4 text-amber-400" /> Author names</h3><p className="text-xs text-slate-400 mt-1">{need.length.toLocaleString()} books have no author. You check the list before anything is saved.</p></div>
        <div className="flex flex-wrap gap-2">
          <button onClick={fromFiles} disabled={!!busy} className={btn}>Find in file names</button>
          <button onClick={online} disabled={!!busy} title="Uses Open Library, about 3 to 5 minutes for 200 books. Keep this page open." className={btn}>Look up online (200 at a time)</button>
          {busy.startsWith('Looking') && <button onClick={() => { stop.current = true; }} className="px-3 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold">Stop</button>}
        </div>
        {busy && <p className="text-xs text-amber-400" role="status">{busy}</p>}
        {found && !busy && (
          <div className="space-y-2">
            <p className="text-sm text-slate-200 font-semibold">{found.length} author name(s) found. Remove any that look wrong.</p>
            <ul className="max-h-64 overflow-y-auto divide-y divide-slate-800 border border-slate-800 rounded-xl">{found.slice(0, 400).map((x) => (
              <li key={x.id} className="px-3 py-2 text-xs flex items-start gap-3"><span className="flex-1 min-w-0"><span className="block text-slate-300 truncate">{x.title}</span><b className="text-slate-100">{x.author}</b></span><button onClick={() => drop(x.id)} className="text-rose-400 hover:underline shrink-0">Remove</button></li>))}</ul>
            <div className="flex gap-2"><button onClick={async () => { await save(found.map((x) => ({ bookId: x.id, author: x.author })), `${found.length} author names saved.`); setFound(null); }} disabled={!found.length} className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-[#020617] text-xs font-bold">Save {found.length}</button><button onClick={() => setFound(null)} className={btn}>Cancel</button></div>
          </div>)}
      </section>
      <section className="space-y-3 min-w-0">
        <div><h3 className="font-bold text-slate-100 flex items-center gap-2"><Copy className="w-4 h-4 text-amber-400" /> Copies of the same book</h3><p className="text-xs text-slate-400 mt-1">{copies.length ? `${copies.length} book${copies.length === 1 ? ' appears' : 's appear'} more than once (${extra} extra cop${extra === 1 ? 'y' : 'ies'}): same title, type and file size.` : 'No extra copies found.'}{hidden.length ? ` ${hidden.length} hidden now.` : ''} Hiding keeps the file in Google Drive.</p></div>
        <div className="flex flex-wrap gap-2">
          {extra > 0 && <button onClick={() => setShowCopies(!showCopies)} className={btn}>{showCopies ? 'Close the list' : 'See the list'}</button>}
          {extra > 0 && <button disabled={!!busy} onClick={() => window.confirm(`Hide ${extra} extra copies? One copy of each book stays. You can undo this.`) && save(copies.flatMap((g) => g.slice(1).map((b) => ({ bookId: b.id, hidden: true }))), `${extra} extra copies hidden.`)} className="px-3 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-[#020617] text-xs font-bold">Hide {extra} extra {extra === 1 ? 'copy' : 'copies'}</button>}
          {hidden.length > 0 && <button disabled={!!busy} onClick={() => save(hidden.map((b) => ({ bookId: b.id, hidden: false })), 'All copies are shown again.')} className={btn}><RotateCcw className="w-3.5 h-3.5" /> Show hidden copies again</button>}
        </div>
        {showCopies && <ul className="max-h-64 overflow-y-auto divide-y divide-slate-800 border border-slate-800 rounded-xl">{copies.slice(0, 400).map((g) => <li key={g[0].id} className="px-3 py-2 text-xs text-slate-300 flex gap-3"><span className="flex-1 min-w-0 truncate" title={g[0].title}>{g[0].title}</span><span className="shrink-0 text-slate-400">{g.length} copies, {g[0].fileSize}</span></li>)}</ul>}
      </section>
    </div>
  );
}

import React, { useMemo, useState } from 'react';
import { Copy, RotateCcw } from 'lucide-react';
import { findCopies } from './bookTools.js';

// Admin: hide second copies of the same book. Google Drive is never changed, and it can be undone.
export default function BookCleanup({ books, views, api, onSaved, flash }) {
  const [busy, setBusy] = useState('');
  const [showCopies, setShowCopies] = useState(false);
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
  const btn = 'px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-100 text-xs font-semibold inline-flex items-center gap-1.5';
  return (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
      <section className="space-y-3 min-w-0">
        <div><h3 className="font-bold text-slate-100 flex items-center gap-2"><Copy className="w-4 h-4 text-amber-400" /> Copies of the same book</h3><p className="text-xs text-slate-400 mt-1">{copies.length ? `${copies.length} book${copies.length === 1 ? ' appears' : 's appear'} more than once (${extra} extra cop${extra === 1 ? 'y' : 'ies'}): same title, type and file size.` : 'No extra copies found.'}{hidden.length ? ` ${hidden.length} hidden now.` : ''} Hiding keeps the file in Google Drive.</p></div>
        {busy && <p className="text-xs text-amber-400" role="status">{busy}</p>}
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

import React, { useEffect, useState } from 'react';
import { X, Trash2, Bookmark, Pencil } from 'lucide-react';

// Bookmarks and notes for the open book. Private: only the person who wrote them can see them.
export default function BookNotes({ api, bookId, page, unit, onGo, onClose, onCount }) {
  const [notes, setNotes] = useState(null);
  const [text, setText] = useState('');
  const [edit, setEdit] = useState(null);       // the note being changed
  const [error, setError] = useState('');
  const run = async (action, body) => { setError(''); try { const d = await api(action, { bookId, ...body }); setNotes(d.notes); onCount?.(d.notes.length); return true; } catch (e) { setError(e.message); return false; } };
  useEffect(() => { run('notes'); }, [bookId]);
  const add = async (e) => {
    e.preventDefault();
    if (await run('noteSave', edit ? { id: edit.id, page: edit.page, text } : { page, text })) { setText(''); setEdit(null); }
  };
  return (
    <aside className="absolute right-0 top-0 bottom-0 z-20 w-full sm:w-80 bg-slate-900 border-l border-slate-800 flex flex-col shadow-2xl" aria-label="Bookmarks and notes">
      <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800"><h4 className="font-bold text-sm text-slate-100">Bookmarks &amp; notes</h4><button onClick={onClose} aria-label="Close notes" className="p-1 text-slate-400 hover:text-slate-100"><X className="w-4 h-4" /></button></div>
      <form onSubmit={add} className="p-4 space-y-2 border-b border-slate-800">
        <textarea value={text} maxLength={1000} rows={3} onChange={(e) => setText(e.target.value)} placeholder={`Note for ${unit.toLowerCase()} ${edit ? edit.page : page} (leave empty for a bookmark)`} aria-label="Note" className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-slate-100 text-sm placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500" />
        <div className="flex gap-2">
          <button className="flex-1 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#020617] text-xs font-bold">{edit ? 'Save changes' : text.trim() ? `Save note on ${unit.toLowerCase()} ${page}` : `Bookmark ${unit.toLowerCase()} ${page}`}</button>
          {edit && <button type="button" onClick={() => { setEdit(null); setText(''); }} className="px-3 rounded-xl bg-slate-800 text-slate-200 text-xs font-semibold">Cancel</button>}
        </div>
        {error && <p className="text-xs text-rose-400">{error}</p>}
      </form>
      <div className="flex-1 overflow-y-auto divide-y divide-slate-800">
        {notes && !notes.length && <p className="p-4 text-xs text-slate-500">Nothing here yet. Only you can see what you save.</p>}
        {(notes || []).map((n) => (
          <div key={n.id} className="p-4 flex gap-2">
            <button onClick={() => onGo(n.page)} className="flex-1 min-w-0 text-left group">
              <div className="text-xs font-bold text-amber-400 flex items-center gap-1.5 group-hover:underline"><Bookmark className="w-3 h-3" /> {unit} {n.page}</div>
              {n.text && <p className="text-sm text-slate-200 whitespace-pre-wrap break-words mt-1">{n.text}</p>}
            </button>
            <button onClick={() => { setEdit(n); setText(n.text); }} title="Edit" className="self-start p-1 text-slate-500 hover:text-amber-400"><Pencil className="w-3.5 h-3.5" /></button>
            <button onClick={() => run('noteDelete', { id: n.id })} title="Delete" className="self-start p-1 text-slate-500 hover:text-rose-400"><Trash2 className="w-3.5 h-3.5" /></button>
          </div>))}
      </div>
    </aside>
  );
}

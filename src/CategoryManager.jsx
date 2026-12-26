import React, { useMemo, useState } from 'react';
import { X, Plus, Trash2, ArrowUp, ArrowDown, Check, AlertCircle, Undo2, Tag, GraduationCap, FolderPlus } from 'lucide-react';

const inputCls = 'w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-slate-100 placeholder-slate-500 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500';

const NONE = '__none__';

// Add / rename / remove / reorder a list of buttons (categories, or advisors in "CamTech Advisor").
// names = the buttons shown now, counts = books per name. With allowNone, a removed name can also be taken off every book.
function NameListManager({ names, counts, alias: oldAlias, hidden: oldHidden = [], onSave, onClose, allowNone = false, minOne = true, maxLen = 40, text, extra = null }) {
  const [rows, setRows] = useState(() => names.map((n, i) => ({ key: `r${i}`, orig: n, name: n, removed: false, moveKey: '' })));
  const [newName, setNewName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const active = rows.filter((r) => !r.removed);
  const patch = (key, p) => setRows((cur) => cur.map((r) => (r.key === key ? { ...r, ...p } : r)));
  const countOf = (r) => (r.orig ? counts[String(r.orig).trim().toLowerCase()] || 0 : 0);

  const move = (key, dir) => setRows((cur) => {
    const list = cur.slice(); const i = list.findIndex((r) => r.key === key);
    let j = i + dir; while (list[j] && list[j].removed) j += dir;
    if (!list[j]) return cur;
    [list[i], list[j]] = [list[j], list[i]]; return list;
  });
  const add = () => {
    const n = newName.trim();
    if (!n) return;
    if (n.length > maxLen) { setError(`A name can have at most ${maxLen} characters.`); return; }
    if (active.some((r) => r.name.trim().toLowerCase() === n.toLowerCase())) { setError(`"${n}" already exists.`); return; }
    setRows((cur) => [...cur, { key: `n${Date.now()}`, orig: null, name: n, removed: false, moveKey: '' }]);
    setNewName(''); setError('');
  };
  const remove = (r) => {
    if (minOne && active.length <= 1) { setError(`Keep at least one ${text.noun}.`); return; }
    const target = allowNone ? null : active.find((x) => x.key !== r.key);
    patch(r.key, { removed: true, moveKey: target ? target.key : NONE }); setError('');
  };

  const save = async () => {
    setError('');
    const list = active.map((r) => r.name.trim());
    if (list.some((n) => !n)) return setError('A name cannot be empty.');
    if (list.some((n) => n.length > maxLen)) return setError(`A name can have at most ${maxLen} characters.`);
    if (new Set(list.map((n) => n.toLowerCase())).size !== list.length) return setError('Two rows have the same name.');
    if (minOne && !list.length) return setError(`Keep at least one ${text.noun}.`);
    const alias = { ...oldAlias };
    const hidden = new Set(oldHidden);
    rows.forEach((r) => { if (r.orig && !r.removed && r.name.trim() !== r.orig) alias[r.orig] = r.name.trim(); });             // renamed
    rows.forEach((r) => {                                                                                                          // removed: books move (or lose it)
      if (!r.orig || !r.removed) return;
      const t = rows.find((x) => x.key === r.moveKey && !x.removed);
      if (t) alias[r.orig] = t.name.trim(); else if (allowNone) { delete alias[r.orig]; hidden.add(r.orig); } else alias[r.orig] = active[0].name.trim();
    });
    list.forEach((n) => { delete alias[n]; hidden.delete(n); });                                                                   // a listed name is never an alias
    const resolve = (n, d = 0) => (alias[n] && d < 8 ? resolve(alias[n], d + 1) : n);
    const out = {};
    Object.keys(alias).forEach((k) => { const t = resolve(k); if (t !== k && (list.includes(t) || hidden.has(t))) out[k] = t; });
    setBusy(true);
    try { await onSave(allowNone ? { list, alias: out, hidden: [...hidden] } : { list, alias: out }); onClose(); } catch (e) { setError(e.message); }
    setBusy(false);
  };

  return (
    <div className="fixed inset-0 z-[65] bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-8 max-w-xl w-full space-y-4 shadow-2xl relative max-h-[92vh] overflow-y-auto">
        <button onClick={onClose} className="absolute top-5 right-5 text-slate-400 hover:text-slate-100"><X className="w-5 h-5" /></button>
        <div><h3 className="text-lg font-bold text-slate-100 font-serif flex items-center gap-2">{text.icon} {text.title}</h3>
          <p className="text-[11px] text-slate-400 mt-1">{text.intro}</p></div>

        <div className="space-y-2">
          {rows.map((r, idx) => r.removed ? (
            <div key={r.key} className="rounded-xl border border-rose-500/30 bg-rose-500/5 p-3 space-y-2">
              <div className="flex items-center justify-between gap-2"><span className="text-sm text-slate-400 line-through">{r.orig}</span>
                <button onClick={() => patch(r.key, { removed: false })} className="text-xs text-slate-300 hover:text-amber-400 flex items-center gap-1"><Undo2 className="w-3.5 h-3.5" /> Undo</button></div>
              <div className="flex items-center gap-2 text-xs text-slate-300 flex-wrap">
                {countOf(r)} book(s) move to
                <select value={r.moveKey} onChange={(e) => patch(r.key, { moveKey: e.target.value })} className="px-2 py-1.5 bg-slate-950 border border-slate-800 rounded-lg text-slate-100 text-xs">
                  {allowNone && <option value={NONE}>{text.noneLabel}</option>}
                  {active.map((x) => <option key={x.key} value={x.key}>{x.name || '(unnamed)'}</option>)}</select>
              </div>
            </div>
          ) : (
            <div key={r.key} className="flex items-center gap-2">
              <div className="flex flex-col">
                <button onClick={() => move(r.key, -1)} disabled={idx === 0} className="text-slate-500 hover:text-amber-400 disabled:opacity-30"><ArrowUp className="w-3.5 h-3.5" /></button>
                <button onClick={() => move(r.key, 1)} className="text-slate-500 hover:text-amber-400"><ArrowDown className="w-3.5 h-3.5" /></button>
              </div>
              <input className={inputCls} value={r.name} onChange={(e) => patch(r.key, { name: e.target.value })} />
              <span className="shrink-0 text-[11px] font-mono text-slate-400 w-20 text-right">{r.orig ? `${countOf(r)} ${countOf(r) === 1 ? 'book' : 'books'}` : 'new'}</span>
              <button onClick={() => remove(r)} title={`Remove this ${text.noun}`} className="p-2 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10"><Trash2 className="w-4 h-4" /></button>
            </div>
          ))}
        </div>

        <div className="flex gap-2 pt-1">
          <input className={inputCls} placeholder={`New ${text.noun} name`} value={newName} onChange={(e) => setNewName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} />
          <button onClick={add} className="px-4 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap"><Plus className="w-4 h-4" /> Add</button>
        </div>
        <p className="text-[10px] text-slate-500">{text.foot}</p>

        {extra}
        {error && <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs flex items-center gap-2"><AlertCircle className="w-4 h-4 shrink-0" /> {error}</div>}
        <div className="flex gap-2">
          <button onClick={save} disabled={busy} className="flex-1 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-[#020617] font-bold text-sm flex items-center justify-center gap-2"><Check className="w-4 h-4" /> {busy ? 'Saving...' : text.save}</button>
          <button onClick={onClose} className="px-5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold">Cancel</button>
        </div>
      </div>
    </div>
  );
}

// Category buttons under the search bar
export default function CategoryManager({ config, books, onSave, onClose }) {
  const counts = useMemo(() => { const m = {}; books.forEach((b) => { const k = String(b.category || '').trim().toLowerCase(); m[k] = (m[k] || 0) + 1; }); return m; }, [books]);
  return <NameListManager names={config.list} counts={counts} alias={config.alias} onSave={onSave} onClose={onClose} text={{
    noun: 'category', icon: <Tag className="w-5 h-5 text-amber-400" />, title: 'Manage categories', save: 'Save categories',
    intro: 'These are the buttons under the search bar. Rename a category, add a new one, change the order, or remove one (its books move to another category).',
    foot: 'New books are sorted into a category automatically by their file name. A book can always be moved with its own Edit button.',
  }} />;
}

// Makes a Google Drive folder for every saved advisor who does not have one. It shows the list first and never changes or deletes a folder.
function DriveFolders({ names, alias, drive }) {
  const [state, setState] = useState({ step: 'start' });   // start | busy | ready | done
  const [err, setErr] = useState('');
  const [off, setOff] = useState(() => new Set());
  const run = async (fn) => { setErr(''); const before = state; setState({ step: 'busy' }); try { setState(await fn(before)); } catch (e) { setErr(e.message); setState(before.step === 'ready' ? before : { step: 'start' }); } };
  const check = () => run(async () => {
    const { connectDrive, missingAdvisorFolders } = await import('./driveAccess.js');
    const auth = await connectDrive(drive); setOff(new Set());
    return { step: 'ready', token: auth.token, ...(await missingAdvisorFolders(auth.token, drive.rootFolderId, drive.advisorFolderName, names, alias)) };
  });
  const picked = (state.missing || []).filter((n) => !off.has(n));
  const create = () => run(async (s) => {
    const { createAdvisorFolders } = await import('./driveAccess.js');
    await createAdvisorFolders(s.token, drive.rootFolderId, drive.advisorFolderName, s.parentId, picked);
    return { step: 'done', made: picked };
  });
  const btn = 'px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-60 text-slate-100 text-xs font-bold flex items-center gap-1.5';
  return (
    <div className="rounded-xl border border-slate-800 p-3 space-y-2 text-xs text-slate-300">
      <p className="font-semibold text-slate-100">Google Drive folders</p>
      {state.step === 'start' && <><p>Make a folder in {drive.advisorFolderName} for each saved advisor who does not have one. Save new names first.</p>
        <button type="button" onClick={check} className={btn}><FolderPlus className="w-4 h-4" /> Check Drive folders</button></>}
      {state.step === 'busy' && <p>Working with Google Drive...</p>}
      {state.step === 'ready' && (state.missing.length === 0 ? <p>Every advisor already has a folder.</p> : <>
        <p>These advisors have no folder. Untick a name to skip it.</p>
        <div className="space-y-1 max-h-40 overflow-y-auto">{state.missing.map((n) => (
          <label key={n} className="flex items-center gap-2"><input type="checkbox" checked={!off.has(n)} onChange={() => setOff((cur) => { const x = new Set(cur); if (x.has(n)) x.delete(n); else x.add(n); return x; })} /> {n}</label>))}</div>
        <button type="button" onClick={create} disabled={!picked.length} className={btn}><FolderPlus className="w-4 h-4" /> Create {picked.length} {picked.length === 1 ? 'folder' : 'folders'}</button></>)}
      {state.step === 'done' && <p>Done. {state.made.length} {state.made.length === 1 ? 'folder' : 'folders'} created: {state.made.join(', ')}. Now put each advisor's books in their folder.</p>}
      {err && <p className="text-rose-400">{err}</p>}
    </div>
  );
}

// Advisor (professor) buttons in the "CamTech Advisor" collection. names = the advisors shown now, in order.
export function AdvisorManager({ config, names, books, onSave, onClose, drive }) {
  const counts = useMemo(() => { const m = {}; books.forEach((b) => (b.advisors || []).forEach((a) => { const k = String(a).trim().toLowerCase(); m[k] = (m[k] || 0) + 1; })); return m; }, [books]);
  return <NameListManager names={names} counts={counts} alias={config.alias} hidden={config.hidden} onSave={onSave} onClose={onClose} extra={drive?.clientId ? <DriveFolders names={names} alias={config.alias} drive={drive} /> : null} allowNone minOne={false} maxLen={60} text={{
    noun: 'advisor', icon: <GraduationCap className="w-5 h-5 text-amber-400" />, title: 'Manage advisors', save: 'Save advisors', noneLabel: 'no advisor (remove from CamTech Advisor)',
    intro: 'These are the professor buttons in "CamTech Advisor". Rename an advisor (for example fix a spelling), add one, change the order, or remove one: move their books to another advisor, or take the books out of the advisor list.',
    foot: 'Names come from the sub-folders of the CamTech Advisor folder in Google Drive. Changes here only change what the portal shows; Drive folders are not renamed. To add a single book to an advisor, use the book\'s Edit button.',
  }} />;
}

import React, { useState } from 'react';
import { Undo2, Trash2 } from 'lucide-react';

// Admin: accounts removed in the last 30 days. Bring one back, or delete it forever now.
export default function RemovedAccounts({ list, api, flash, reload }) {
  const [busy, setBusy] = useState('');
  if (!list?.length) return null;
  const run = async (action, x, done) => {
    setBusy(x.email);
    try { await api(action, { email: x.email }); flash(done); } catch (e) { flash(e.message); }
    setBusy(''); reload().catch(() => {});
  };
  const erase = (x) => window.confirm(`Delete ${x.name} (${x.email}) forever?\n\nTheir points, reading history, answers, notes and photo are deleted now. This cannot be undone.`) && run('eraseUser', x, 'Account deleted forever.');
  return (
    <details className="rounded-xl border border-slate-800 bg-slate-950/60">
      <summary className="cursor-pointer px-4 py-3 text-sm font-bold text-slate-200">Removed accounts ({list.length})</summary>
      <ul className="border-t border-slate-800 divide-y divide-slate-800">
        {list.map((x) => (
          <li key={x.email} className="px-4 py-3 flex flex-wrap items-center gap-3 text-xs">
            <div className="min-w-0 flex-1 basis-56"><b className="text-slate-100">{x.name}</b> <span className="font-mono text-amber-400 break-all">{x.email}</span><div className="text-[11px] text-slate-400">Deleted forever in {x.daysLeft} {x.daysLeft === 1 ? 'day' : 'days'}</div></div>
            <button disabled={busy === x.email} onClick={() => run('restoreUser', x, `${x.name} is back.`)} className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-[#020617] font-bold inline-flex items-center gap-1.5"><Undo2 className="w-3.5 h-3.5" /> Bring back</button>
            <button disabled={busy === x.email} onClick={() => erase(x)} className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-rose-600 hover:text-white disabled:opacity-60 text-slate-300 font-semibold inline-flex items-center gap-1.5"><Trash2 className="w-3.5 h-3.5" /> Delete forever</button>
          </li>
        ))}
      </ul>
    </details>
  );
}

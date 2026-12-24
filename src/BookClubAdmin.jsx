import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Users, Save, Trash2, Pencil, RefreshCw, Search, X, Plus } from 'lucide-react';

// Admin: record who attended an in-person Book Club session. Each attendee gets the Book Club points on the Overall board.
const todayLocal = () => new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10);   // Cambodia time
const empty = () => ({ id: '', date: todayLocal(), title: '', note: '', attendees: [] });

export default function BookClubAdmin({ api, flash }) {
  const [sessions, setSessions] = useState(null);
  const [points, setPoints] = useState(20);
  const [people, setPeople] = useState([]);
  const [form, setForm] = useState(empty);
  const [q, setQ] = useState('');
  const [paste, setPaste] = useState('');
  const [busy, setBusy] = useState(false);
  const [unknown, setUnknown] = useState([]);
  const [imp, setImp] = useState(null);   // result of the last import from the Book Club site

  const load = useCallback(async () => {
    const [s, a] = await Promise.all([api('bcSessions'), api('admin')]);
    setSessions(s.sessions); setPoints(s.points);
    setPeople((a.students || []).map((p) => ({ email: p.email, name: p.name, type: p.type || 'student', group: (p.type === 'staff' ? p.department : p.cohort) || '' })).sort((x, y) => x.name.localeCompare(y.name)));
  }, [api]);
  useEffect(() => { load().catch((e) => flash?.(e.message)); }, [load, flash]);

  const chosen = useMemo(() => new Set(form.attendees), [form.attendees]);
  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    return people.filter((p) => !t || p.name.toLowerCase().includes(t) || p.email.includes(t) || p.group.toLowerCase().includes(t)).slice(0, 200);
  }, [people, q]);
  const nameOf = (e) => people.find((p) => p.email === e)?.name || e;
  const toggle = (e) => setForm((f) => ({ ...f, attendees: chosen.has(e) ? f.attendees.filter((x) => x !== e) : [...f.attendees, e] }));
  const addPasted = () => {
    const found = paste.split(/[\s,;]+/).map((x) => x.trim().toLowerCase()).filter((x) => x.includes('@'));
    setForm((f) => ({ ...f, attendees: [...new Set([...f.attendees, ...found])] }));
    setPaste('');
  };

  const save = async () => {
    setBusy(true); setUnknown([]);
    try {
      const d = await api('bcSave', form);
      setUnknown(d.unknown || []);
      flash?.(`Saved: ${d.session.attendees.length} people get +${points} points.`);
      setForm(empty()); await load();
    } catch (e) { flash?.(e.message); }
    setBusy(false);
  };
  const remove = async (s) => {
    if (!window.confirm(`Delete the session "${s.title}" on ${s.date}? The ${s.attendees.length} attendees lose its ${points} points.`)) return;
    try { await api('bcDelete', { id: s.id }); flash?.('Session deleted.'); if (form.id === s.id) setForm(empty()); await load(); } catch (e) { flash?.(e.message); }
  };

  const inp = 'w-full px-3 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-slate-100 text-sm placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500';
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-100 font-serif flex items-center gap-2"><Users className="w-6 h-6 text-amber-400" /> Book Club attendance</h2>
        <p className="text-slate-400 text-sm">Record who came to an in-person Book Club session. Each person gets <b className="text-amber-400">+{points} points</b> on the Overall leaderboard (All time, and the term the session falls in).</p>
      </div>

      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-bold text-slate-100">Connected to the Book Club site</h3>
            <p className="text-xs text-slate-400">When an organiser presses Attended on the Book Club dashboard, that person gets the points here by itself. Absent takes them back. To change someone who came from there, change it on that dashboard. Import now checks everything again.</p>
          </div>
          <button disabled={busy} onClick={async () => {
            setBusy(true);
            try { const d = await api('bcImport'); setImp(d); flash?.(`Imported: ${d.matched} attendance(s) in ${d.sessions} session(s).`); await load(); }
            catch (e) { flash?.(e.message); }
            setBusy(false);
          }} className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-sm font-semibold flex items-center gap-2"><RefreshCw className={`w-4 h-4 ${busy ? 'animate-spin' : ''}`} /> Import now</button>
        </div>
        {imp && (
          <div className="text-xs text-slate-300 space-y-1">
            <div>Last import: <b>{imp.matched}</b> new attendance(s) in <b>{imp.sessions}</b> session(s).</div>
            {imp.unmatched.length > 0 && (
              <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-3 space-y-1">
                <div className="font-semibold text-amber-300">{imp.unmatched.length} check-in(s) did not match a portal account</div>
                <div className="text-slate-400">They may not have a portal account yet, or their email is wrong. Ask them to register on the portal with the same school email, or correct the email with Edit on the Book Club dashboard. The points then arrive with the next import.</div>
                <ul className="max-h-40 overflow-y-auto list-disc pl-5">{imp.unmatched.map((u, i) => <li key={i}>{u.name}{u.email ? ` (${u.email})` : u.memberId ? ` (ID ${u.memberId})` : ''} · {u.track} · {u.date}</li>)}</ul>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
        <h3 className="font-bold text-slate-100">{form.id ? 'Edit session' : 'Record a session'}</h3>
        <div className="grid sm:grid-cols-[170px_1fr] gap-3">
          <label className="text-xs text-slate-400 space-y-1"><span>Date</span><input type="date" value={form.date} max={todayLocal()} onChange={(e) => setForm({ ...form, date: e.target.value })} className={inp} /></label>
          <label className="text-xs text-slate-400 space-y-1"><span>Book or topic</span><input value={form.title} maxLength={120} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. Atomic Habits, chapters 1-3" className={inp} /></label>
        </div>
        <label className="text-xs text-slate-400 space-y-1 block"><span>Note (optional)</span><input value={form.note} maxLength={200} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="e.g. Library room 2, staff track" className={inp} /></label>

        <div className="grid lg:grid-cols-2 gap-4">
          <div className="space-y-2">
            <div className="text-xs font-semibold text-slate-300">Tick who came</div>
            <div className="relative"><Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, email, class or department" className={`${inp} pl-9`} /></div>
            <div className="max-h-72 overflow-y-auto border border-slate-800 rounded-xl divide-y divide-slate-800">
              {!sessions && <div className="p-4 text-xs text-slate-400 flex items-center gap-2"><RefreshCw className="w-3.5 h-3.5 animate-spin" /> Loading people…</div>}
              {shown.map((p) => (
                <label key={p.email} className={`flex items-center gap-3 px-3 py-2 cursor-pointer text-xs ${chosen.has(p.email) ? 'bg-amber-500/10' : 'hover:bg-slate-800/60'}`}>
                  <input type="checkbox" checked={chosen.has(p.email)} onChange={() => toggle(p.email)} className="accent-amber-500" />
                  <span className="flex-1 min-w-0"><span className="text-slate-100 font-semibold">{p.name}</span> <span className="text-slate-500">{p.email}</span></span>
                  <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${p.type === 'staff' ? 'bg-purple-600/20 text-purple-300' : 'bg-blue-600/20 text-blue-300'}`}>{p.type}</span>
                </label>))}
              {sessions && !shown.length && <div className="p-4 text-xs text-slate-500">No one matches.</div>}
            </div>
            <div className="text-xs font-semibold text-slate-300 pt-2">Or paste emails (from a sign-in sheet)</div>
            <div className="flex gap-2"><textarea value={paste} onChange={(e) => setPaste(e.target.value)} rows={2} placeholder="name1@camtech.edu.kh, name2@camtech.edu.kh" className={inp} />
              <button onClick={addPasted} disabled={!paste.trim()} className="px-3 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-200 text-xs font-bold inline-flex items-center gap-1"><Plus className="w-3.5 h-3.5" /> Add</button></div>
          </div>
          <div className="space-y-2">
            <div className="text-xs font-semibold text-slate-300">Attended ({form.attendees.length})</div>
            <div className="min-h-[120px] max-h-80 overflow-y-auto border border-slate-800 rounded-xl p-2 flex flex-wrap gap-1.5 content-start">
              {form.attendees.map((e) => (
                <span key={e} className="inline-flex items-center gap-1 pl-2.5 pr-1 py-1 rounded-full bg-amber-500/15 text-amber-300 text-xs">{nameOf(e)}<button onClick={() => toggle(e)} className="p-0.5 rounded-full hover:bg-amber-500/30" aria-label={`Remove ${e}`}><X className="w-3 h-3" /></button></span>))}
              {!form.attendees.length && <span className="text-xs text-slate-500 p-1">No one yet.</span>}
            </div>
            {unknown.length > 0 && <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs">These emails have no portal account, so they got no points: {unknown.join(', ')}. They can register, then you can edit the session to add them.</div>}
            <div className="flex gap-2 pt-1">
              <button onClick={save} disabled={busy || !form.title.trim() || !form.date} className="flex-1 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-[#020617] font-bold text-sm inline-flex items-center justify-center gap-2"><Save className="w-4 h-4" /> {busy ? 'Saving…' : form.id ? 'Save changes' : 'Save session'}</button>
              {form.id && <button onClick={() => { setForm(empty()); setUnknown([]); }} className="px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm">Cancel</button>}
            </div>
          </div>
        </div>
      </div>

      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-950 text-slate-400 border-b border-slate-800 uppercase font-mono text-[11px]"><tr><th className="p-3">Date</th><th className="p-3">Book or topic</th><th className="p-3">Attended</th><th className="p-3">Recorded by</th><th className="p-3 text-right">Actions</th></tr></thead>
          <tbody className="divide-y divide-slate-800">
            {(sessions || []).map((s) => (
              <tr key={s.id} className={form.id === s.id ? 'bg-amber-500/10' : ''}>
                <td className="p-3 font-mono text-slate-300">{s.date}</td>
                <td className="p-3 text-slate-100 font-semibold">{s.title}{s.note && <div className="text-slate-500 font-normal">{s.note}</div>}</td>
                <td className="p-3 font-mono">{s.attendees.length}</td>
                <td className="p-3 text-slate-500">{s.by}</td>
                <td className="p-3 text-right whitespace-nowrap">
                  <button onClick={() => { setForm({ id: s.id, date: s.date, title: s.title, note: s.note || '', attendees: s.attendees }); setUnknown([]); window.scrollTo({ top: 0, behavior: 'smooth' }); }} className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 inline-flex items-center gap-1 mr-1"><Pencil className="w-3 h-3" /> Edit</button>
                  <button onClick={() => remove(s)} className="px-2.5 py-1.5 rounded-lg bg-rose-600/20 text-rose-400 hover:bg-rose-600 hover:text-white inline-flex items-center gap-1"><Trash2 className="w-3 h-3" /> Delete</button>
                </td>
              </tr>))}
            {sessions && !sessions.length && <tr><td colSpan={5} className="p-6 text-center text-slate-500">No sessions recorded yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}

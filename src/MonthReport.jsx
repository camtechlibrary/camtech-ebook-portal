import React, { useEffect, useState } from 'react';
import { Download, Printer, DatabaseBackup } from 'lucide-react';
import { toCsv, downloadText } from './csv.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const hours = (s) => (s / 3600).toFixed(1);
const thisMonth = () => new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 7);
const nameOf = (m) => new Date(m + '-15T12:00:00').toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });

// One month in numbers, ready to print for the head of library. Also: download a full backup.
export default function MonthReport({ api, books, flash }) {
  const [month, setMonth] = useState(thisMonth());
  const [r, setR] = useState(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState('');
  useEffect(() => {
    let live = true; setR(null); setError('');
    if (/^\d{4}-\d\d$/.test(month)) api('monthReport', { month }).then((d) => live && setR(d)).catch((e) => live && setError(e.message));
    return () => { live = false; };
  }, [month, api]);
  const title = (id) => books.find((b) => b.id === id)?.title || 'A book no longer in the library';
  const tables = r ? [
    ['Summary', ['', ''], [['Active readers', r.readers], ['Hours read', hours(r.seconds)], ['Reading points earned', r.points], ['New accounts', r.newAccounts], ['Accounts in total', r.accounts]]],
    ['Students and staff', ['Group', 'Accounts', 'Active readers', 'Hours'], r.types.map((t) => [t.name === 'staff' ? 'Staff' : 'Students', t.people, t.readers, hours(t.seconds)])],
    ['By major or field', ['Major', 'Accounts', 'Active readers', 'Hours'], r.majors.map((t) => [t.name, t.people, t.readers, hours(t.seconds)])],
    ['Most read books', ['Book', 'Readers', 'Hours'], r.books.map((b) => [title(b.id), b.readers, hours(b.seconds)])],
    ['Book Club', ['Date', 'Session', 'Attended'], r.clubs.map((c) => [c.date, c.title, c.attended])],
  ] : [];
  const csv = () => downloadText(`library-report-${month}.csv`, tables.map(([t, head, rows]) => toCsv([t, ...head.slice(1).map(() => '')], [head, ...rows, []])).join('\r\n'));
  const print = () => {
    const w = window.open('', '_blank'); if (!w) { flash('Allow pop-ups for this site to print the report.'); return; }
    w.document.write(`<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Library report ${esc(nameOf(month))}</title><style>body{font:14px/1.5 Georgia,'Noto Serif Khmer',serif;color:#111;max-width:760px;margin:40px auto;padding:0 24px}h1{font-size:26px;margin:0}h2{font-size:17px;margin:28px 0 8px;break-after:avoid}table{width:100%;border-collapse:collapse}th,td{text-align:left;padding:5px 8px 5px 0;border-bottom:1px solid #ddd;vertical-align:top}td:not(:first-child),th:not(:first-child){font-variant-numeric:tabular-nums}tr{break-inside:avoid}p{color:#555}</style></head><body><h1>CamTech Digital Library: ${esc(nameOf(month))}</h1><p>Library report. Admin accounts are not counted.</p>${tables.filter(([, , rows]) => rows.length).map(([t, head, rows]) => `<h2>${esc(t)}</h2><table>${head.some(Boolean) ? `<tr>${head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr>` : ''}${rows.map((x) => `<tr>${x.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</table>`).join('')}</body></html>`);
    w.document.close(); w.focus(); setTimeout(() => w.print(), 300);
  };
  const backup = async () => {
    setSaving('Reading…');
    try {
      const hashes = {}; let offset = 0;
      while (offset !== null) { const d = await api('backup', { offset }); for (const [k, h] of Object.entries(d.hashes)) hashes[k] = { ...(hashes[k] || {}), ...h }; offset = d.next; setSaving(`${offset ?? d.people} of ${d.people} people`); }
      const url = URL.createObjectURL(new Blob([JSON.stringify({ made: new Date().toISOString(), hashes })], { type: 'application/json' }));
      const a = document.createElement('a'); a.href = url; a.download = `portal-backup-${new Date().toISOString().slice(0, 10)}.json`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1500);
      flash('Backup downloaded. Keep it private: it has names and emails.');
    } catch (e) { flash(`Backup failed: ${e.message}`); }
    setSaving('');
  };
  const btn = 'px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5';
  return (
    <section className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-5 shadow-lg">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-bold text-slate-100 text-lg font-serif mr-auto">Monthly report</h3>
        <input type="month" value={month} max={thisMonth()} onChange={(e) => setMonth(e.target.value)} aria-label="Month" className="px-3 py-1.5 bg-slate-950 border border-slate-700 rounded-lg text-slate-100 text-xs" />
        <button onClick={print} disabled={!r} className={btn}><Printer className="w-3.5 h-3.5" /> Print or save as PDF</button>
        <button onClick={csv} disabled={!r} className={btn}><Download className="w-3.5 h-3.5" /> CSV</button>
        <button onClick={backup} disabled={!!saving} className={btn} title="Accounts, points, progress and settings. No passwords, photos or private notes."><DatabaseBackup className="w-3.5 h-3.5" /> {saving || 'Download backup'}</button>
      </div>
      {error && <p className="text-xs text-rose-400">{error}</p>}
      {!r && !error && <p className="text-sm text-slate-400">Loading…</p>}
      {r && <div className="grid lg:grid-cols-2 gap-x-8 gap-y-6">
        {tables.map(([t, head, rows]) => (
          <div key={t} className={`min-w-0 ${t === 'Most read books' ? 'lg:row-span-2' : ''}`}>
            <h4 className="text-xs font-bold text-slate-300 mb-1.5">{t}</h4>
            {!rows.length ? <p className="text-xs text-slate-500">Nothing this month.</p> : (
              <table className="w-full text-xs text-left"><tbody>
                {head.some(Boolean) && <tr className="text-slate-500">{head.map((h, i) => <th key={h} className={`font-semibold py-1 ${i ? 'text-right pl-3 whitespace-nowrap' : ''}`}>{h}</th>)}</tr>}
                {rows.map((x, i) => <tr key={i} className="border-t border-slate-800">{x.map((c, k) => <td key={k} className={`py-1.5 ${k === 0 ? 'text-slate-200 break-words' : typeof c === 'number' || /^[\d.]+$/.test(c) ? 'text-right pl-3 font-mono text-slate-100' : 'pl-3 text-slate-300'}`}>{c}</td>)}</tr>)}
              </tbody></table>)}
          </div>))}
      </div>}
    </section>
  );
}

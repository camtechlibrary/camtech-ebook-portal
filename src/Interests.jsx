import React, { useState } from 'react';
import { Check, X, BookOpen } from 'lucide-react';

// "Your subjects": one major (or field, for staff) + any number of interests. Their books come first in the catalog.
// Opens once after registering (and once for older accounts), and again from Profile or the catalog.
const NOT_A_MAJOR = ['General Education', 'Khmer'];

export default function Interests({ user, categories, major: major0, interests: interests0, api, onSaved, onClose, flash }) {
  const [major, setMajor] = useState(major0 || '');
  const [interests, setInterests] = useState(interests0 || []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const isStaff = user.type === 'staff';
  const majors = categories.filter((c) => !NOT_A_MAJOR.includes(c));
  const chip = (on) => `px-3.5 py-2 rounded-xl text-xs font-semibold border transition inline-flex items-center gap-1.5 ${on ? 'bg-amber-500 border-amber-500 text-[#020617]' : 'bg-slate-950 border-slate-700 text-slate-300 hover:border-amber-500/60'}`;
  const send = async (m, list) => {
    setBusy(true); setError('');
    try { const d = await api('setInterests', { major: m, interests: list.filter((c) => c !== m) }); onSaved(d.user); return true; }
    catch (e) { setError(e.message); setBusy(false); return false; }
  };
  const save = async () => { if (await send(major, interests)) flash(major || interests.length ? 'Saved. Your books now come first.' : 'Saved.'); };
  // "Not now" on the first visit is remembered, so nobody is asked again and again
  const later = () => { if (user.prefsSet) onClose(); else send('', []); };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="subjects-title">
      <div className="w-full max-w-xl max-h-[92vh] overflow-y-auto bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-8 space-y-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="subjects-title" className="text-xl font-bold text-slate-100 font-serif flex items-center gap-2"><BookOpen className="w-5 h-5 text-amber-400" /> Your subjects</h2>
            <p className="text-slate-400 text-sm mt-1">Books for your subjects are shown first in the catalog. You can still see every book, and change this any time in Profile.</p>
          </div>
          {user.prefsSet && <button onClick={onClose} aria-label="Close" className="p-1.5 text-slate-400 hover:text-slate-100"><X className="w-5 h-5" /></button>}
        </div>
        <fieldset className="space-y-2.5">
          <legend className="text-sm font-bold text-slate-200 mb-2">{isStaff ? 'Your field' : 'Your major'} <span className="font-normal text-slate-500">(choose one)</span></legend>
          <div className="flex flex-wrap gap-2">
            {majors.map((c) => <button key={c} type="button" aria-pressed={major === c} onClick={() => setMajor(major === c ? '' : c)} className={chip(major === c)}>{major === c && <Check className="w-3.5 h-3.5" />}{c}</button>)}
            <button type="button" aria-pressed={!major} onClick={() => setMajor('')} className={chip(!major)}>{!major && <Check className="w-3.5 h-3.5" />}{isStaff ? 'Other' : 'Other / not decided'}</button>
          </div>
        </fieldset>
        <fieldset className="space-y-2.5">
          <legend className="text-sm font-bold text-slate-200 mb-2">Also interested in <span className="font-normal text-slate-500">(as many as you like)</span></legend>
          <div className="flex flex-wrap gap-2">
            {categories.filter((c) => c !== major).map((c) => { const on = interests.includes(c); return (
              <button key={c} type="button" aria-pressed={on} onClick={() => setInterests(on ? interests.filter((x) => x !== c) : [...interests, c])} className={chip(on)}>{on && <Check className="w-3.5 h-3.5" />}{c}</button>); })}
          </div>
        </fieldset>
        {error && <p className="text-xs text-rose-400">{error}</p>}
        <div className="flex gap-2 justify-end">
          <button onClick={later} disabled={busy} className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm font-semibold">{user.prefsSet ? 'Cancel' : 'Not now'}</button>
          <button onClick={save} disabled={busy} className="px-6 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-[#020617] text-sm font-bold">{busy ? 'Saving…' : 'Save'}</button>
        </div>
      </div>
    </div>
  );
}

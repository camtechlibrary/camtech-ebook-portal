import React, { useEffect, useRef, useState } from 'react';
import {
  Camera, Trash2, Check, AlertCircle, BadgeCheck, ShieldAlert, GraduationCap, Briefcase, Shield, KeyRound, LogOut,
  Flame, Clock, CheckCircle, BookOpen, CalendarDays, RefreshCw, Award,
} from 'lucide-react';
import { GoogleButton } from './googleId.jsx';
import { LevelBadge } from './ChallengePanel.jsx';

const inputCls = 'w-full px-4 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-slate-100 placeholder-slate-500 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500';
const fmtTime = (sec = 0) => { const m = Math.floor(sec / 60), h = Math.floor(m / 60); return h > 0 ? `${h}h ${m % 60}m` : `${m}m`; };
const TINTS = ['bg-blue-600', 'bg-emerald-600', 'bg-amber-600', 'bg-purple-600', 'bg-rose-600', 'bg-cyan-700'];

// Round picture of a person: their photo, or their initials on a colour.
export function Avatar({ name = '', photo = '', size = 40, className = '' }) {
  const initials = String(name).trim().split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('') || '?';
  const tint = TINTS[[...String(name)].reduce((a, c) => a + c.charCodeAt(0), 0) % TINTS.length];
  const style = { width: size, height: size, fontSize: Math.max(10, size * 0.38) };
  return photo
    ? <img src={photo} alt={name} style={style} className={`rounded-full object-cover shrink-0 ${className}`} />
    : <div style={style} className={`rounded-full shrink-0 flex items-center justify-center font-bold text-white ${tint} ${className}`}>{initials}</div>;
}

export const TypeBadge = ({ role }) => {
  const map = { admin: ['Admin', 'bg-amber-500 text-[#020617]', Shield], staff: ['Staff', 'bg-purple-600 text-white', Briefcase], student: ['Student', 'bg-blue-600 text-white', GraduationCap] };
  const [label, cls, Icon] = map[role] || map.student;
  return <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase inline-flex items-center gap-1 ${cls}`}><Icon className="w-3 h-3" />{label}</span>;
};

// Crop the middle square of a picture and shrink it to a small JPEG (about 10-40 KB).
export async function photoToJpeg(file, size = 256) {
  if (!file || !/^image\//.test(file.type || 'image/')) throw new Error('Please choose a picture file (JPG or PNG).');
  if (file.size > 15 * 1048576) throw new Error('That picture is too large (over 15 MB).');
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => { const i = new Image(); i.onload = () => resolve(i); i.onerror = () => reject(new Error('This picture format cannot be opened here. Please use a JPG or PNG.')); i.src = url; });
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    const c = document.createElement('canvas'); c.width = size; c.height = size;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, size, size);
    ctx.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, size, size);
    for (const q of [0.85, 0.75, 0.6, 0.45]) { const out = c.toDataURL('image/jpeg', q); if (out.length < 85000) return out; }
    throw new Error('Could not make this picture small enough. Please try another one.');
  } finally { URL.revokeObjectURL(url); }
}

export default function Profile({ api, user, setUser, photo, setPhoto, books, googleClientId, flash, subjects = [], onSubjects, onChangePassword, onSignedOutEverywhere }) {
  const [data, setData] = useState(null);
  const [name, setName] = useState(user.name);
  const [group, setGroup] = useState(user.type === 'staff' ? user.department : user.cohort);
  const [bio, setBio] = useState(user.bio || '');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const fileRef = useRef(null);
  const isStaff = user.type === 'staff';

  useEffect(() => { api('profile').then(setData).catch((e) => setError(e.message)); }, [api]);
  useEffect(() => { setName(user.name); setGroup(user.type === 'staff' ? user.department : user.cohort); setBio(user.bio || ''); }, [user]);

  const save = async (e) => {
    e.preventDefault(); setError(''); setBusy('save');
    try { const d = await api('updateProfile', { name, bio, cohort: group, department: group }); setUser(d.user); flash('Profile saved.'); }
    catch (err) { setError(err.message); }
    setBusy('');
  };
  const pickPhoto = async (e) => {
    const file = e.target.files?.[0]; e.target.value = '';
    if (!file) return;
    setError(''); setBusy('photo');
    try { const image = await photoToJpeg(file); const d = await api('setPhoto', { image }); setUser(d.user); setPhoto(d.photo); flash('Photo updated.'); }
    catch (err) { setError(err.message); }
    setBusy('');
  };
  const removePhoto = async () => {
    if (!window.confirm('Remove your profile photo?')) return;
    setBusy('photo');
    try { const d = await api('removePhoto'); setUser(d.user); setPhoto(''); flash('Photo removed.'); } catch (err) { setError(err.message); }
    setBusy('');
  };
  const verify = async (credential) => {
    setError('');
    try { const d = await api('verifyEmail', { credential }); setUser(d.user); flash('Email confirmed.'); } catch (err) { setError(err.message); }
  };
  const outEverywhere = async () => {
    if (!window.confirm('Sign out on every device, including this one?')) return;
    try { await api('signOutEverywhere'); onSignedOutEverywhere(); } catch (err) { setError(err.message); }
  };

  const prog = data?.progress || {};
  const vals = Object.values(prog);
  const finished = Object.entries(prog).filter(([, p]) => p.isFinished).sort((a, b) => String(b[1].finishedAt || '').localeCompare(String(a[1].finishedAt || '')));
  const totalSec = vals.reduce((a, p) => a + (p.seconds || 0), 0);
  const st = data?.stats;
  const titleOf = (id) => books.find((b) => b.id === id)?.title || 'A book no longer in the library';

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div className="border-b border-slate-800 pb-5"><h2 className="text-2xl font-bold text-slate-100 font-serif">My Profile</h2><p className="text-slate-400 text-sm">{user.showMe ? 'Other readers can open your profile from the leaderboard. They never see your email or which books you read.' : 'Other readers see your name and points on the leaderboard. Your photo and details are seen by you and the library admins only.'}</p></div>
      {error && <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs flex items-center gap-2"><AlertCircle className="w-4 h-4 shrink-0" /> {error}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* photo + identity */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 flex flex-col items-center text-center gap-3">
          <div className="relative">
            <Avatar name={user.name} photo={photo} size={132} className="ring-4 ring-slate-800" />
            <button onClick={() => fileRef.current?.click()} disabled={!!busy} title="Change photo" className="absolute bottom-1 right-1 p-2.5 rounded-full bg-amber-500 hover:bg-amber-400 text-[#020617] shadow-lg disabled:opacity-60">
              {busy === 'photo' ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Camera className="w-4 h-4" />}
            </button>
            <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="hidden" onChange={pickPhoto} />
          </div>
          <div>
            <div className="text-lg font-bold text-slate-100">{user.name}</div>
            <div className="text-xs font-mono text-amber-400 break-all">{user.email}</div>
          </div>
          <div className="flex flex-wrap gap-2 justify-center">
            <TypeBadge role={user.role} />
            {user.verified
              ? <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase inline-flex items-center gap-1 bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"><BadgeCheck className="w-3 h-3" /> Email confirmed</span>
              : <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase inline-flex items-center gap-1 bg-rose-500/15 text-rose-400 border border-rose-500/30"><ShieldAlert className="w-3 h-3" /> Not confirmed</span>}
          </div>
          {photo && <button onClick={removePhoto} disabled={!!busy} className="text-[11px] text-slate-400 hover:text-rose-400 inline-flex items-center gap-1"><Trash2 className="w-3 h-3" /> Remove photo</button>}
          <p className="text-[11px] text-slate-500">Use a clear photo of your face. It is cropped to a square.</p>
          <div className="text-[11px] text-slate-400 flex items-center gap-1.5"><CalendarDays className="w-3.5 h-3.5" /> Joined {user.registeredAt || '—'}</div>
          {!user.verified && (
            <div className="w-full mt-2 p-3 rounded-xl bg-rose-500/5 border border-rose-500/30 space-y-2">
              <p className="text-[11px] text-slate-300">This account was made before email checks. Confirm it is yours with Google:</p>
              <GoogleButton clientId={googleClientId} onCredential={verify} text="continue_with" hint={user.email} />
            </div>
          )}
        </div>

        {/* details */}
        <form onSubmit={save} className="lg:col-span-2 bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
          <h3 className="font-bold text-slate-100 font-serif">Details</h3>
          <label className="block space-y-1"><span className="text-xs font-semibold text-slate-300">Full name</span><input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} maxLength={60} required /></label>
          <label className="block space-y-1">
            <span className="text-xs font-semibold text-slate-300">{isStaff ? 'Department or office' : 'Class / cohort'} <span className="font-normal text-slate-500">{isStaff ? '' : '(shows your required reading)'}</span></span>
            <input className={inputCls} value={group || ''} onChange={(e) => setGroup(e.target.value)} maxLength={isStaff ? 80 : 30} placeholder={isStaff ? 'e.g. School of Engineering' : 'e.g. CS-Y1'} />
          </label>
          <label className="block space-y-1"><span className="text-xs font-semibold text-slate-300">About me <span className="font-normal text-slate-500">(optional)</span></span>
            <textarea className={inputCls} rows={3} value={bio} onChange={(e) => setBio(e.target.value)} maxLength={300} placeholder={isStaff ? 'What you teach or work on' : 'What you study or like to read'} />
            <span className="block text-right text-[11px] text-slate-500 font-mono">{bio.length} / 300</span></label>
          <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs text-slate-300"><b>My subjects</b> <span className="text-slate-500">(shown first in the catalog)</span><div className="mt-0.5 text-slate-400">{subjects.length ? subjects.join(', ') : 'Not chosen yet'}</div></div>
            <button type="button" onClick={onSubjects} className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold">Change</button>
          </div>
          {user.role !== 'admin' && <label className="flex items-start gap-3 p-3 rounded-xl bg-slate-950 border border-slate-800 cursor-pointer">
            <input type="checkbox" checked={!!user.showMe} disabled={!!busy} onChange={async (e) => { const on = e.target.checked; setBusy('show'); try { const d = await api('setShowMe', { on }); setUser({ ...user, showMe: d.user.showMe }); flash(on ? 'Your profile is now shown on the leaderboard.' : 'Your profile is hidden again.'); } catch (x) { setError(x.message); } setBusy(''); }} className="mt-0.5 w-4 h-4 accent-amber-500" />
            <span className="text-xs text-slate-300"><b>Show my profile on the leaderboard</b><span className="block text-slate-400">Other readers see your name, photo, class or department, About me and reading totals.</span></span>
          </label>}
          <div className="text-[11px] text-slate-500">Account type: <b className="text-slate-300">{user.role === 'admin' ? 'Admin (staff)' : isStaff ? 'Staff' : 'Student'}</b>. Ask the library if this is wrong.</div>
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={!!busy} className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-[#020617] font-bold text-sm inline-flex items-center gap-2"><Check className="w-4 h-4" /> {busy === 'save' ? 'Saving...' : 'Save details'}</button>
            <button type="button" onClick={onChangePassword} className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold inline-flex items-center gap-2"><KeyRound className="w-4 h-4" /> Change password</button>
            <button type="button" onClick={outEverywhere} className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold inline-flex items-center gap-2"><LogOut className="w-4 h-4" /> Sign out on all devices</button>
          </div>
        </form>
      </div>

      {/* reading summary */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
        <h3 className="font-bold text-slate-100 font-serif flex items-center gap-2"><Award className="w-5 h-5 text-amber-400" /> Reading summary</h3>
        {!data ? <div className="text-slate-400 text-sm flex items-center gap-2"><RefreshCw className="w-4 h-4 animate-spin text-amber-400" /> Loading...</div> : (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              {[['Read time', fmtTime(totalSec), Clock, 'text-amber-400'], ['Books opened', vals.length, BookOpen, 'text-slate-100'], ['Finished', finished.length, CheckCircle, 'text-emerald-400'],
                ['Reading days', st?.totalDays ?? 0, CalendarDays, 'text-slate-100'], ['Streak', `${st?.streak?.current ?? 0} (best ${st?.streak?.best ?? 0})`, Flame, 'text-orange-400'], ['All-time points', (st?.allTime?.total ?? 0).toLocaleString('en-US'), Award, 'text-amber-400']].map(([l, v, Icon, c]) => (
                <div key={l} className="bg-slate-950 border border-slate-800 rounded-xl p-3"><div className="text-[10px] uppercase font-bold text-slate-400 flex items-center gap-1"><Icon className="w-3 h-3" />{l}</div><div className={`text-lg font-extrabold font-mono ${c}`}>{v}</div></div>
              ))}
            </div>
            {st?.allTime?.bcSessions > 0 && <div className="text-xs text-slate-300 flex items-center gap-2"><span className="px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-300 border border-purple-500/40 font-bold">Book Club</span> Attended {st.allTime.bcSessions} {st.allTime.bcSessions > 1 ? 'sessions' : 'session'} in person: +{st.allTime.bookclub.toLocaleString('en-US')} points</div>}
            {st?.allTime?.ebooks > 0 && <div className="text-xs text-slate-300 flex items-center gap-2"><span className="px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-400 border border-blue-500/40 font-bold">E-books finished</span> {`+${st.allTime.ebooks.toLocaleString('en-US')} points`}</div>}
            {st?.allTime?.library > 0 && <div className="text-xs text-slate-300 flex items-center gap-2"><span className="px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/40 font-bold">Library books</span> {st.allTime.libBooks > 0 ? `${st.allTime.libBooks} checked: +${st.allTime.library.toLocaleString('en-US')} points` : `+${st.allTime.library.toLocaleString('en-US')} points`}</div>}
            {st?.terms?.length > 0 && (
              <div>
                <div className="text-xs font-semibold text-slate-300 mb-2">Points by term</div>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">{st.terms.slice().reverse().map((t) => (
                  <div key={t.id} className={`rounded-xl border p-3 ${t.current ? 'bg-amber-500/10 border-amber-500/40' : 'bg-slate-950 border-slate-800'}`}>
                    <div className="text-[11px] font-bold text-slate-300 line-clamp-1">{t.name}{t.current && <span className="text-amber-400"> · now</span>}</div>
                    <div className="text-lg font-extrabold font-mono text-amber-400">{t.total.toLocaleString('en-US')} <span className="text-[10px] text-slate-400 font-normal">pts · {t.days} days{t.bcSessions ? ` · ${t.bcSessions} Book Club` : ''}</span></div>
                    <div className="text-[10px] text-slate-500 font-mono">{t.start} → {t.end}</div>
                  </div>))}</div>
              </div>)}
            {st?.level?.name ? <div className="flex items-center gap-2 text-xs text-slate-300"><LevelBadge name={st.level.name} /> {st.level.nextName ? `${st.level.nextAt - st.totalDays} more reading days to ${st.level.nextName}` : 'Top level reached'}</div>
              : <div className="text-xs text-slate-400">{st?.level?.nextName ? `${st.level.nextAt - (st.totalDays || 0)} reading days to reach ${st.level.nextName}.` : ''}</div>}
            <div>
              <div className="text-xs font-semibold text-slate-300 mb-2">Recently finished</div>
              {finished.length === 0 ? <p className="text-xs text-slate-500">No finished books yet.</p> : (
                <ul className="space-y-1.5">{finished.slice(0, 8).map(([id, p]) => (
                  <li key={id} className="text-xs text-slate-300 flex justify-between gap-3 bg-slate-950 border border-slate-800 rounded-lg px-3 py-2"><span className="line-clamp-1">{titleOf(id)}</span><span className="text-slate-500 font-mono shrink-0">{p.finishedAt ? p.finishedAt.slice(0, 10) : ''}</span></li>
                ))}</ul>)}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

import WaterBank from './WaterBank.jsx';
import SnowBank, { useBank } from './SnowBank.jsx';
import { BoxSnow } from './coverArt.jsx';
import React, { useState } from 'react';
import { Flame, Trophy, ChevronDown, ChevronUp, CheckCircle, BookOpen, Search, HelpCircle, Award, Calendar } from 'lucide-react';

const fmtMin = (sec) => `${Math.floor((sec || 0) / 60)}:${String(Math.floor((sec || 0) % 60)).padStart(2, '0')}`;
const pct = (a, b) => Math.min(100, Math.round(((a || 0) / b) * 100));
export const LEVEL_STYLE = {
  Starter: 'bg-orange-700/25 text-orange-300 border-orange-600/40', Regular: 'bg-slate-400/20 text-slate-200 border-slate-400/40',
  Devoted: 'bg-yellow-500/20 text-yellow-300 border-yellow-500/40', Master: 'bg-cyan-400/20 text-cyan-300 border-cyan-400/40',
};
export const LevelBadge = ({ name, small }) => name ? <span className={`inline-flex items-center gap-1 border rounded-full font-bold ${small ? 'px-2 py-0.5 text-[10px]' : 'px-3 py-1 text-xs'} ${LEVEL_STYLE[name] || ''}`}><Award className={small ? 'w-3 h-3' : 'w-3.5 h-3.5'} />{name}</span> : null;

function Bar({ value, max, color = 'bg-amber-500', h = 'h-2' }) {
  return <div className={`w-full bg-slate-800 ${h} rounded-full overflow-hidden`}><div className={`h-full ${color} transition-all`} style={{ width: `${pct(value, max)}%` }} /></div>;
}

// Today's Reading Challenge: goals, base points, overtime, streak, weekly All-Rounder, level
export default function ChallengePanel({ challenge: c, books, onMode, onOpenQa, defaultOpen = false }) {
  const bank = useBank();
  const [open, setOpen] = useState(defaultOpen);
  if (!c) return null;
  const st = c.stats;
  const title = (id) => books.find((b) => b.id === id)?.title || 'a book';
  const locked = (t) => c.baseDone && c.track !== t;
  const readerDone = c.baseDone && c.track === 'reader';
  const resDone = c.baseDone && c.track === 'researcher';
  const goalCard = (t, Icon, name, desc, children, done) => (
    <div className={`rounded-xl border p-4 space-y-3 ${done ? 'border-emerald-500/40 bg-emerald-500/5' : locked(t) ? 'border-slate-800 bg-slate-950/40 opacity-60' : 'border-slate-800 bg-slate-950'}`}>
      <div className="flex items-start justify-between gap-2">
        <div><div className="font-bold text-slate-100 text-sm flex items-center gap-2"><Icon className={`w-4 h-4 ${t === 'reader' ? 'text-blue-400' : 'text-purple-400'}`} /> {name}</div><div className="text-[11px] text-slate-400">{desc}</div></div>
        {done && <span className="text-emerald-400 text-[11px] font-bold flex items-center gap-1"><CheckCircle className="w-4 h-4" /> Done</span>}
      </div>
      {children}
    </div>
  );
  const summary = `${c.pts}/${c.cap} pts today${c.baseDone ? ` · ${c.track === 'reader' ? 'Reader' : 'Researcher'} goal done` : ''}${st?.streak?.current ? ` · 🔥 ${st.streak.current}-day streak` : ''}`;

  return (
    <div className={bank ? "pt-7" : undefined}><div className="relative">{bank === 'khmer' ? <WaterBank figure="lantern" start={0.7} seed={4} /> : bank && <SnowBank key={bank} skin={bank} figure={bank === 'christmas' ? 'penguin' : bank === 'halloween' ? 'pumpkin' : 'rover'} start={0.8} seed={4} />}<div className="banked has-snow bg-slate-900 border border-slate-800 rounded-2xl shadow-lg overflow-hidden"><BoxSnow />
      <button onClick={() => setOpen(!open)} className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-slate-800/40 transition">
        <div className="flex items-center gap-3 min-w-0">
          <div className="p-2 rounded-xl bg-amber-500/15 text-amber-400 shrink-0"><Flame className="w-5 h-5" /></div>
          <div className="min-w-0"><div className="font-bold text-slate-100 text-sm font-serif">Daily Reading Challenge</div><div className="text-[11px] text-slate-400 truncate">{summary}</div></div>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          {c.qaReady && <span onClick={(e) => { e.stopPropagation(); onOpenQa?.(); }} className="px-3 py-1.5 rounded-lg bg-amber-500 text-[#020617] font-bold text-xs flex items-center gap-1.5"><HelpCircle className="w-3.5 h-3.5" /> Quick check ready</span>}
          <LevelBadge name={st?.level?.name} small />
          {open ? <ChevronUp className="w-5 h-5 text-slate-400" /> : <ChevronDown className="w-5 h-5 text-slate-400" />}
        </div>
      </button>

      {open && (
        <div className="px-5 pb-5 space-y-5 border-t border-slate-800 pt-4">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-xs font-semibold text-slate-300">Today I want to be a</span>
            <div className="flex bg-slate-950 p-1 rounded-xl border border-slate-800">
              {[['auto', 'Auto-detect'], ['reader', 'Reader'], ['researcher', 'Researcher']].map(([id, label]) => (
                <button key={id} onClick={() => onMode?.(id)} className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${c.mode === id ? 'bg-amber-500 text-[#020617]' : 'text-slate-400 hover:text-slate-100'}`}>{label}</button>))}
            </div>
            <span className="text-[11px] text-slate-500">Time counts only while the tab is open and you scroll, click or turn pages (it pauses after 90 seconds without activity).</span>
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            {goalCard('reader', BookOpen, 'Reader: one book', 'Read 1 book for 15 minutes, then answer the quick check.', (
              <div className="space-y-1.5">
                <Bar value={c.reader.bestSec} max={c.reader.targetSec} color="bg-blue-500" />
                <div className="flex justify-between text-[11px] text-slate-400"><span>{c.reader.bestSec ? `Best: ${title(c.reader.bestBookId)}` : 'Open a book to start'}</span><b className="font-mono text-slate-200">{fmtMin(c.reader.bestSec)} / {fmtMin(c.reader.targetSec)}</b></div>
              </div>), readerDone)}
            {goalCard('researcher', Search, 'Researcher: many books', 'Read 3 different books, at least 2 minutes each and 12 minutes in total, then answer the quick check.', (
              <div className="space-y-2">
                <div><div className="flex justify-between text-[11px] text-slate-400 mb-1"><span>Books read for 2 minutes</span><b className="font-mono text-slate-200">{Math.min(c.researcher.qualified, c.researcher.needBooks)} / {c.researcher.needBooks}</b></div><Bar value={c.researcher.qualified} max={c.researcher.needBooks} color="bg-purple-500" h="h-1.5" /></div>
                <div><div className="flex justify-between text-[11px] text-slate-400 mb-1"><span>Reading minutes in those books</span><b className="font-mono text-slate-200">{fmtMin(c.researcher.qualSec)} / {fmtMin(c.researcher.targetSec)}</b></div><Bar value={c.researcher.qualSec} max={c.researcher.targetSec} color="bg-purple-500" h="h-1.5" /></div>
                <div className="text-[10px] text-slate-500">A book read for less than 2 minutes does not count.</div>
              </div>), resDone)}
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-950 p-4 space-y-3">
            <div className="flex items-center justify-between"><div className="text-sm font-bold text-slate-100">Today's points</div><div className="font-mono font-extrabold text-amber-400 text-lg">{c.pts} <span className="text-slate-500 text-sm">/ {c.cap}</span></div></div>
            <div className="grid sm:grid-cols-2 gap-4">
              <div><div className="flex justify-between text-[11px] text-slate-400 mb-1"><span>Daily goal and quick check</span><b className="font-mono text-slate-200">{c.basePts} / {c.baseMax}</b></div><Bar value={c.basePts} max={c.baseMax} color="bg-emerald-500" />
                <div className="text-[10px] text-slate-500 mt-1">{c.baseDone ? 'You have these points.' : c.qaReady ? 'You have 100 points for reading. Answer the quick check to get 100 more.' : 'Reach a goal above for 100 points, then answer the quick check for 100 more.'}</div></div>
              <div><div className="flex justify-between text-[11px] text-slate-400 mb-1"><span>Extra points (+{c.overtime.pts} each time)</span><b className="font-mono text-slate-200">{c.overtimePts} / {c.overtimeMax}</b></div><Bar value={c.overtimePts} max={c.overtimeMax} color="bg-amber-500" />
                <div className="text-[10px] text-slate-500 mt-1">{!c.baseDone ? 'Starts after the quick check.' : c.pts >= c.cap ? 'You have all points for today. See you tomorrow!' : c.track === 'reader' ? `Next +${c.overtime.pts}: ${fmtMin(c.overtime.readerSec)} / ${fmtMin(c.overtime.readerBlockSec)} more minutes` : `Next +${c.overtime.pts}: ${c.overtime.researcherExtra} / ${c.overtime.researcherPerBlock} more books (2 min each)`}</div></div>
            </div>
            {c.qaReady && <button onClick={onOpenQa} className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#020617] font-bold text-sm flex items-center justify-center gap-2"><HelpCircle className="w-4 h-4" /> Answer the quick check (+{c.answerMax})</button>}
          </div>

          {st && (
            <div className="grid sm:grid-cols-3 gap-4">
              <div className="rounded-xl border border-slate-800 bg-slate-950 p-4 space-y-1"><div className="text-[11px] text-slate-400 flex items-center gap-1.5"><Flame className="w-3.5 h-3.5 text-orange-400" /> Streak</div>
                <div className="text-2xl font-extrabold font-mono text-slate-100">{st.streak.current} <span className="text-xs text-slate-500 font-sans">{st.streak.current === 1 ? 'day' : 'days'}</span></div>
                <div className="text-[10px] text-slate-500">+{st.streak.bonus} bonus in {st.streak.nextBonusIn} {st.streak.nextBonusIn === 1 ? 'more day' : 'more days'} · best {st.streak.best}. You can rest up to 2 days a week.</div></div>
              <div className="rounded-xl border border-slate-800 bg-slate-950 p-4 space-y-1.5"><div className="text-[11px] text-slate-400 flex items-center gap-1.5"><Calendar className="w-3.5 h-3.5 text-blue-400" /> This week · All-Rounder</div>
                <div className="flex items-center gap-2 text-xs text-slate-300"><span className="w-20">Reader days</span><Bar value={st.week.readerDays} max={st.week.need} color="bg-blue-500" h="h-1.5" /><b className="font-mono w-8 text-right">{Math.min(st.week.readerDays, st.week.need)}/{st.week.need}</b></div>
                <div className="flex items-center gap-2 text-xs text-slate-300"><span className="w-20">Researcher</span><Bar value={st.week.researcherDays} max={st.week.need} color="bg-purple-500" h="h-1.5" /><b className="font-mono w-8 text-right">{Math.min(st.week.researcherDays, st.week.need)}/{st.week.need}</b></div>
                <div className="text-[10px] text-slate-500">{st.week.done ? `All-Rounder earned this week (+${st.week.bonus})!` : `Do both to earn +${st.week.bonus} and the All-Rounder badge.`}{st.allRounderWeeks > 0 ? ` Badges so far: ${st.allRounderWeeks}.` : ''}</div></div>
              <div className="rounded-xl border border-slate-800 bg-slate-950 p-4 space-y-1.5"><div className="text-[11px] text-slate-400 flex items-center gap-1.5"><Trophy className="w-3.5 h-3.5 text-amber-400" /> Level</div>
                <div className="flex items-center gap-2"><LevelBadge name={st.level.name} />{!st.level.name && <span className="text-xs text-slate-400">No level yet</span>}<span className="text-xs text-slate-400 font-mono">{st.totalDays} reading days</span></div>
                {st.level.nextName ? <><Bar value={st.totalDays} max={st.level.nextAt} color="bg-yellow-500" h="h-1.5" /><div className="text-[10px] text-slate-500">{st.level.nextAt - st.totalDays} more reading day(s) to {st.level.nextName}</div></> : <div className="text-[10px] text-emerald-400">Top level reached!</div>}</div>
            </div>
          )}
          {st && <div className="text-[11px] text-slate-400 flex flex-wrap gap-x-6 gap-y-1"><span>All time: <b className="text-slate-200 font-mono">{(st.allTime?.total ?? 0).toLocaleString('en-US')}</b> pts</span>{(st.terms || []).filter((t) => t.current).map((t) => <span key={t.id}>{t.name}: <b className="text-slate-200 font-mono">{t.total.toLocaleString('en-US')}</b> pts</span>)}</div>}
        </div>
      )}
    </div></div></div>
  );
}

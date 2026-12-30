import WaterBank from './WaterBank.jsx';
import SnowBank, { useBank } from './SnowBank.jsx';
import { BoxSnow } from './coverArt.jsx';
import React from 'react';
import { Trophy, ExternalLink, PenLine } from 'lucide-react';

// CamTech Reading Challenge 2027. The Leaderboard page IS the challenge ranking. Change next year's name, dates and links here.
export const RC = {
  title: 'CamTech Reading Challenge 2027', slogan: 'Read Like a Scientist',
  registerUntil: '2027-01-10', readFrom: '2027-01-01', readUntil: '2027-08-15', showUntil: '2027-09-30',
  registerUrl: 'https://forms.gle/X9Q3dDUJxGRMXTXZA', reviewUrl: 'https://forms.gle/A2qFVtNB4oDK6NQc7',
};
const today = () => new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10);   // Cambodia time
const nice = (d) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });
const left = (d) => { const n = Math.round((Date.parse(d) - Date.parse(today())) / 86400000); return n === 0 ? 'last day today' : n === 1 ? '1 day left' : `${n} days left`; };
export const challengeOn = () => today() <= RC.showUntil;

const btn = 'px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5';
// Register and review buttons, each shown only on its dates
export function ChallengeLinks() {
  const now = today();
  return (<>
    {now <= RC.registerUntil && <a href={RC.registerUrl} target="_blank" rel="noopener noreferrer" className={`${btn} bg-amber-500 hover:bg-amber-400 text-[#020617]`}>Register <ExternalLink className="w-3.5 h-3.5" /></a>}
    {now >= RC.readFrom && now <= RC.readUntil && <a href={RC.reviewUrl} target="_blank" rel="noopener noreferrer" className={`${btn} bg-emerald-600 hover:bg-emerald-500 text-white`}><PenLine className="w-3.5 h-3.5" /> Send a book review</a>}
  </>);
}
export function challengeDates() {
  const now = today();
  if (now <= RC.registerUntil) return `Register by ${nice(RC.registerUntil)} (${left(RC.registerUntil)}). Read from ${nice(RC.readFrom)} to ${nice(RC.readUntil)}.`;
  if (now <= RC.readUntil) return `Read and send your reviews by ${nice(RC.readUntil)} (${left(RC.readUntil)}).`;
  return 'The reading period is over. Awards are given at Reading Day in September.';
}

// Home page card
export default function ReadingChallenge({ onLeaderboard }) {
  const bank = useBank();
  if (!challengeOn()) return null;
  return (
    <div className={bank ? "pt-7" : undefined}><div className="relative">{bank === 'khmer' ? <WaterBank figure="boat" start={0.4} seed={1} /> : bank && <SnowBank key={bank} skin={bank} figure={bank === 'christmas' ? 'snowman' : bank === 'halloween' ? 'ghost' : 'bot'} start={0.62} seed={1} />}<section className="banked has-snow bg-slate-900 border border-amber-500/40 rounded-2xl shadow-lg px-5 py-4 flex flex-wrap items-center gap-x-4 gap-y-3"><BoxSnow />
      <div className="p-2 rounded-xl bg-amber-500/15 text-amber-400 shrink-0"><Trophy className="w-5 h-5" /></div>
      <div className="min-w-0 flex-1 basis-64">
        <h3 className="font-bold text-slate-100 text-sm font-serif">{RC.title}: {RC.slogan}</h3>
        <p className="text-xs text-slate-300">{challengeDates()}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <ChallengeLinks />
        <button onClick={onLeaderboard} className={`${btn} bg-slate-800 hover:bg-slate-700 text-slate-100`}><Trophy className="w-3.5 h-3.5" /> See the leaderboard</button>
      </div>
    </section></div></div>
  );
}

import React, { useEffect, useRef } from 'react';

// Engineering theme: a small robot that sits on a book card. What it holds shows the subject. Original drawing; movement is in index.html (.sit-bot).
const HAT = <g><path d="M31 19 Q32 2 52 2 Q72 2 73 19 Z" fill="#ffc94d" /><path d="M46 3 H58 V19 H46 Z" fill="#ffdf8f" /><rect x="25" y="17" width="54" height="6" rx="3" fill="#f0ad2c" /></g>;
const THING = {
  engineering: <g><path d="M36 64 H68 V84 H36 Z" fill="#1d5fa8" stroke="#d6ecff" strokeWidth="2" /><circle cx="52" cy="74" r="5.5" fill="none" stroke="#d6ecff" strokeWidth="2.6" strokeDasharray="2.6 1.7" /><path d="M40 69 H44 M60 79 H64" stroke="#d6ecff" strokeWidth="1.6" /></g>,
  ai: <g><rect x="34" y="62" width="36" height="24" rx="3" fill="#0a2436" stroke="#dfe9f1" strokeWidth="2.4" /><path d="M39 82 V75 H43 V82 Z M46 82 V70 H50 V82 Z M53 82 V73 H57 V82 Z M60 82 V66 H64 V82 Z" fill="currentColor" /></g>,
  robot: <g><path d="M39 82 L61 68" stroke="currentColor" strokeWidth="6" strokeLinecap="round" /><path d="M69 58 A8 8 0 1 0 72 68 L64 67 L62 62 Z" fill="currentColor" /><circle cx="38" cy="82" r="4.6" fill="currentColor" /><circle cx="38" cy="82" r="1.8" fill="#0a2436" /></g>,
  cyber: <g><path d="M52 58 C57 62 63 63 68 63 V73 C68 81 60 86 52 89 C44 86 36 81 36 73 V63 C41 63 47 62 52 58 Z" fill="#3a1420" stroke="currentColor" strokeWidth="3" /><circle cx="52" cy="71" r="3.6" fill="currentColor" /><path d="M50.5 72 H53.5 L55 80 H49 Z" fill="currentColor" /></g>,
  software: <g><rect x="33" y="60" width="38" height="24" rx="3" fill="#0b2a20" stroke="#dfe9f1" strokeWidth="2.4" /><path d="M45 67 L40 72 L45 77 M59 67 L64 72 L59 77 M54 65 L50 79" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /><rect x="29" y="83" width="46" height="5" rx="2.5" fill="#b9cddc" /></g>,
  book: <g><path d="M30 65 L51 70 V88 L30 83 Z M74 65 L53 70 V88 L74 83 Z" fill="#2a86c9" /><path d="M33 63 Q44 62 52 68 Q60 62 71 63 V66 L52 72 L33 66 Z" fill="#fff" /></g>,
};
const Leg = ({ side }) => <svg className={`leg ${side}`} viewBox="0 0 28 44"><path d="M14 9 V30" stroke="#0a1c2b" strokeWidth="11" strokeLinecap="round" /><path d="M14 9 V30" stroke="#dfe9f1" strokeWidth="8" strokeLinecap="round" /><path d="M4 41 Q3 28 14 28 Q25 28 24 41 Z" fill="#f7fafc" stroke="#0a1c2b" strokeWidth="1.6" /><path d="M5 41 H23" stroke="currentColor" strokeWidth="3.6" strokeLinecap="round" /></svg>;

// Robots take turns: every 2 seconds, two robots on the screen swing their legs or wave. The others rest, so slow computers can follow.
const seen = new Set(); let watcher, near, timer = 0;
const turn = () => {
  if (document.hidden) return;
  const rest = [...seen].filter((el) => !el.dataset.go);
  for (let k = 0; k < 2 && rest.length; k++) {
    const el = rest.splice(Math.floor(Math.random() * rest.length), 1)[0];
    el.dataset.go = Math.random() < .3 ? 'wave' : 'swing'; setTimeout(() => { delete el.dataset.go; }, 4200);
  }
};
export const watch = (el) => {
  watcher ||= new IntersectionObserver((list) => list.forEach((e) => (e.isIntersecting ? seen.add(e.target) : seen.delete(e.target))));
  near ||= new IntersectionObserver((list) => list.forEach((e) => e.target.toggleAttribute('data-near', e.isIntersecting)), { rootMargin: '400px' });      // books far from the screen are not drawn (index.html)
  const card = el.parentElement;
  watcher.observe(el); near.observe(card); if (!timer) timer = setInterval(turn, 2000);
  return () => { watcher.unobserve(el); near.unobserve(card); card.removeAttribute('data-near'); seen.delete(el); if (!document.querySelector('.sit-bot, .kb-shine')) { clearInterval(timer); timer = 0; } };
};

export default function SittingBot({ kind }) {
  const ref = useRef(null);
  useEffect(() => watch(ref.current), []);
  const hat = kind === 'engineering';
  return (
    <span ref={ref} className="sit-bot" aria-hidden="true">
      <Leg side="l" /><Leg side="r" />
      <svg className="body" viewBox="0 0 104 100" width="62" height="60">
        {!hat && <g><path d="M52 6 V16" stroke="#8aa3b8" strokeWidth="3" /><circle cx="52" cy="5.5" r="4.5" fill="currentColor" /></g>}
        <rect x="33" y="50" width="38" height="39" rx="13" fill="#eef4f8" stroke="#0a1c2b" strokeWidth="1.6" />
        <rect x="16" y="28" width="9" height="16" rx="4" fill="currentColor" /><rect x="79" y="28" width="9" height="16" rx="4" fill="currentColor" />
        <rect x="21" y="14" width="62" height="42" rx="19" fill="#f7fafc" stroke="#0a1c2b" strokeWidth="1.6" /><path d="M82 34 V38 Q80 55 63 55 H41 Q70 52 75 19 Q82 25 82 34 Z" fill="#c6d8e5" />
        <rect x="28" y="22" width="48" height="27" rx="12.5" fill="#0a2436" stroke="currentColor" strokeWidth="2.6" />
        <g className="calm" fill="#c9f8ff"><rect x="39" y="29" width="6" height="12" rx="3" /><rect x="59" y="29" width="6" height="12" rx="3" /></g>
        <path className="happy" d="M37 38 Q42 29 47 38 M57 38 Q62 29 67 38" fill="none" stroke="#c9f8ff" strokeWidth="3.6" strokeLinecap="round" />
        <g fill="#eef4f8" stroke="#0a1c2b" strokeWidth="1.6"><rect x="24" y="78" width="27" height="20" rx="10" /><rect x="53" y="78" width="27" height="20" rx="10" /></g><g fill="currentColor"><circle cx="37.5" cy="89" r="3.4" /><circle cx="66.5" cy="89" r="3.4" /></g>
        {hat && HAT}<g transform="translate(0 -6)">{THING[kind] || THING.book}</g>
        <path d="M34 60 Q22 68 33 77" fill="none" stroke="#0a1c2b" strokeWidth="9" strokeLinecap="round" /><path d="M34 60 Q22 68 33 77" fill="none" stroke="#dfe9f1" strokeWidth="6.5" strokeLinecap="round" />
      </svg>
      <svg className="arm" viewBox="0 0 36 20"><path d="M5 10 H27" stroke="#0a1c2b" strokeWidth="9.5" strokeLinecap="round" /><path d="M5 10 H27" stroke="#dfe9f1" strokeWidth="7" strokeLinecap="round" /><circle cx="29" cy="10" r="4.5" fill="currentColor" /></svg>
    </span>
  );
}

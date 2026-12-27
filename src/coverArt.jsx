import React from 'react';

// Line drawings used on books that have no cover picture, and in the theme banners.
// One drawing per subject; colours come from the theme (stroke = currentColor).

export function motifFor(category = '') {
  const c = String(category).toLowerCase();
  if (/robot|mechatron/.test(c)) return 'robot';
  if (/cyber|security/.test(c)) return 'cyber';
  if (/software|programm|computer/.test(c)) return 'software';
  if (/business|finance|econom|manage/.test(c)) return 'business';
  if (/data|\bai\b|artificial|machine|intelligence/.test(c)) return 'ai';
  if (/architect|urban|design/.test(c)) return 'architecture';
  if (/khmer|cambod/.test(c)) return 'khmer';
  if (/engineer/.test(c)) return 'engineering';
  return 'general';
}

const gearPath = (cx, cy, r, teeth = 8) => {
  let d = '';
  for (let i = 0; i < teeth * 2; i++) {
    const a = (Math.PI * i) / teeth, rr = i % 2 ? r : r + 6;
    const a1 = a - Math.PI / teeth / 2, a2 = a + Math.PI / teeth / 2;
    d += `${i ? 'L' : 'M'}${(cx + rr * Math.cos(a1)).toFixed(1)} ${(cy + rr * Math.sin(a1)).toFixed(1)} L${(cx + rr * Math.cos(a2)).toFixed(1)} ${(cy + rr * Math.sin(a2)).toFixed(1)} `;
  }
  return d + 'Z';
};

const DRAW = {
  ai: (
    <g>
      {[[20, 30], [20, 50], [20, 70], [50, 22], [50, 40], [50, 60], [50, 78], [80, 40], [80, 60]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="4.5" />)}
      {[30, 50, 70].flatMap((y1) => [22, 40, 60, 78].map((y2) => <line key={`a${y1}${y2}`} x1="24" y1={y1} x2="46" y2={y2} opacity=".55" />))}
      {[22, 40, 60, 78].flatMap((y1) => [40, 60].map((y2) => <line key={`b${y1}${y2}`} x1="54" y1={y1} x2="76" y2={y2} opacity=".55" />))}
    </g>
  ),
  robot: (
    <g>
      <rect x="18" y="80" width="34" height="8" rx="2" />
      <circle cx="35" cy="74" r="6" />
      <path d="M35 68 L50 40" strokeWidth="6" strokeLinecap="round" />
      <circle cx="50" cy="40" r="5" />
      <path d="M50 40 L74 30" strokeWidth="5" strokeLinecap="round" />
      <path d="M74 30 l8 -8 M74 30 l9 4" strokeWidth="3" strokeLinecap="round" />
      <path d={gearPath(72, 70, 9, 8)} />
      <circle cx="72" cy="70" r="3.5" />
    </g>
  ),
  cyber: (
    <g>
      <path d="M50 14 L78 24 V48 C78 66 66 78 50 86 C34 78 22 66 22 48 V24 Z" />
      <circle cx="50" cy="44" r="7" />
      <path d="M50 51 V64" strokeWidth="4" strokeLinecap="round" />
      <path d="M8 30 H18 M8 60 H18 M82 36 H92 M82 66 H92" opacity=".6" />
      <circle cx="8" cy="30" r="2" /><circle cx="8" cy="60" r="2" /><circle cx="92" cy="36" r="2" /><circle cx="92" cy="66" r="2" />
    </g>
  ),
  software: (
    <g>
      <path d="M32 30 L14 50 L32 70" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M68 30 L86 50 L68 70" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M57 24 L43 76" strokeWidth="5" strokeLinecap="round" />
      <path d="M20 86 H48 M54 86 H80 M20 14 H40" opacity=".55" strokeLinecap="round" />
    </g>
  ),
  engineering: (
    <g>
      <path d={gearPath(40, 46, 18, 10)} />
      <circle cx="40" cy="46" r="7" />
      <path d={gearPath(72, 70, 10, 8)} />
      <circle cx="72" cy="70" r="3.5" />
      <path d="M12 88 H88 M20 84 V88 M30 85 V88 M40 84 V88 M50 85 V88 M60 84 V88 M70 85 V88 M80 84 V88" opacity=".6" />
    </g>
  ),
  architecture: (
    <g>
      <path d="M14 86 H86" />
      <path d="M22 86 V40 H48 V86 M30 50 h4 v6 h-4 z M38 50 h4 v6 h-4 z M30 64 h4 v6 h-4 z M38 64 h4 v6 h-4 z" />
      <path d="M54 86 V58 Q54 44 68 44 Q82 44 82 58 V86" />
      <path d="M62 86 V66 H74 V86" />
      <path d="M22 40 L35 24 L48 40" />
      <path d="M60 18 L84 18 M84 18 L72 34" opacity=".55" />
    </g>
  ),
  khmer: (
    <g>
      <path d="M50 10 C47 16 47 20 50 24 C53 20 53 16 50 10 Z" />
      <path d="M44 24 H56 L58 32 H42 Z" />
      <path d="M40 32 H60 L63 44 H37 Z" />
      <path d="M35 44 H65 L68 58 H32 Z" />
      <path d="M28 58 H72 V66 H28 Z" />
      <path d="M22 66 H78 V88 H22 Z" />
      <path d="M44 88 V76 Q50 70 56 76 V88" />
      <path d="M14 88 H86" />
    </g>
  ),
  business: (
    <g>
      <path d="M14 86 H86 M14 86 V16" />
      <rect x="22" y="62" width="10" height="24" /><rect x="38" y="50" width="10" height="36" /><rect x="54" y="56" width="10" height="30" /><rect x="70" y="34" width="10" height="52" />
      <path d="M22 50 L42 34 L58 42 L82 18" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M74 18 H82 V26" strokeWidth="3" strokeLinecap="round" />
    </g>
  ),
  general: (
    <g>
      <path d="M50 30 C40 22 26 22 14 26 V78 C26 74 40 74 50 82 C60 74 74 74 86 78 V26 C74 22 60 22 50 30 Z" />
      <path d="M50 30 V82" />
      <path d="M22 38 H42 M22 48 H42 M22 58 H40 M58 38 H78 M58 48 H78 M58 58 H76" opacity=".55" />
    </g>
  ),
};

// Snow inside a box: shown only in the Christmas theme (the box needs the class has-snow)
export const BoxSnow = () => <span className="box-snow" aria-hidden="true"><i /></span>;

export function Motif({ kind, className = '' }) {
  return (
    <svg viewBox="0 0 100 100" className={className} fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
      {DRAW[kind] || DRAW.general}
    </svg>
  );
}

// Engineering theme: the five majors. key, label, drawing (also finds the category it opens)
const MAJORS = [['data', 'Data science', 'ai', 'business'], ['net', 'AI engineering', 'ai', 'ai'], ['robot', 'Robotics', 'robot', 'robot'], ['software', 'Software engineering', 'software', 'software'], ['cyber', 'Cybersecurity', 'cyber', 'cyber']];
function MajorButtons({ categories, selected, onPick }) {
  return (
    <div className="theme-only theme-engineer majors">
      {MAJORS.map(([key, label, find, icon]) => { const cat = categories.find((c) => motifFor(c) === find); return (
        <button key={key} type="button" data-major={key} disabled={!cat} aria-pressed={!!cat && selected === cat} title={cat ? `Show ${cat} books` : undefined} onClick={() => onPick(cat)}><Motif kind={icon} className="w-5 h-5" />{label}</button>); })}
    </div>
  );
}

// Engineering theme: a robot reads a book and the five majors rise from its pages. Original picture (public/hero-robot.webp) and drawings.
const BRAIN = [[-34, 8], [-30, -14], [-16, -30], [-4, -34], [-6, -12], [-20, 0], [-14, 18], [-4, 28], [34, 8], [30, -14], [16, -30], [4, -34], [6, -12], [20, 0], [14, 18], [4, 28]];
const LINKS = BRAIN.flatMap((a, i) => BRAIN.slice(i + 1).filter((b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 24).map((b) => [a, b]));
const SPARKS = [[150, 372, 3], [178, 330, 2], [196, 392, 2.4], [300, 352, 3], [326, 384, 2], [284, 310, 2], [128, 330, 2], [352, 340, 2.6], [222, 300, 1.8], [262, 372, 2.2]];
export function HeroScene() {
  return (
    <div className="scene" aria-hidden="true">
      <svg viewBox="0 0 480 520" preserveAspectRatio="xMidYMid meet">
        <defs>
          <radialGradient id="sc-a"><stop offset="0" stopColor="#1fb6d6" stopOpacity=".55" /><stop offset=".55" stopColor="#1468a0" stopOpacity=".2" /><stop offset="1" stopColor="#0b2038" stopOpacity="0" /></radialGradient>
          <radialGradient id="sc-b"><stop offset="0" stopColor="#8b5cf6" stopOpacity=".5" /><stop offset="1" stopColor="#8b5cf6" stopOpacity="0" /></radialGradient>
          <linearGradient id="sc-beam" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stopColor="#8ff0ff" stopOpacity=".5" /><stop offset="1" stopColor="#8ff0ff" stopOpacity="0" /></linearGradient>
          <linearGradient id="sc-glass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#17486c" stopOpacity=".78" /><stop offset="1" stopColor="#081a2e" stopOpacity=".82" /></linearGradient>
        </defs>
        <circle cx="240" cy="250" r="270" fill="url(#sc-a)" /><circle cx="400" cy="110" r="170" fill="url(#sc-b)" />
        {/* rings on the floor */}
        <g className="ring" fill="none">
          <ellipse cx="240" cy="436" rx="226" ry="52" strokeOpacity=".35" /><ellipse cx="240" cy="436" rx="196" ry="44" strokeDasharray="2 9" strokeWidth="5" strokeOpacity=".45" />
          <ellipse className="flow" cx="240" cy="436" rx="164" ry="36" strokeDasharray="70 34" strokeWidth="2" /><ellipse cx="240" cy="436" rx="120" ry="25" strokeOpacity=".6" />
        </g>
        <path d="M150 392 L70 60 H410 L330 392 Z" fill="url(#sc-beam)" opacity=".34" />
        {/* light from the book to each major */}
        <g className="wires" fill="none">
          <path data-major="data" d="M205 396 C150 360 130 220 104 150" /><path data-major="software" d="M196 404 C140 396 116 340 96 300" />
          <path data-major="net" d="M262 392 C330 320 372 220 396 142" /><path data-major="robot" d="M276 398 C340 370 370 320 396 268" /><path data-major="cyber" d="M284 408 C330 410 356 402 378 392" />
        </g>
        <image className="float" href="/hero-robot.webp" x="13" y="18" width="454" height="506" />
        <g className="holo h1" data-major="data"><g transform="translate(4 74) skewY(7)">
          <rect width="112" height="78" rx="5" /><g className="fillm"><rect x="12" y="44" width="9" height="22" /><rect x="26" y="32" width="9" height="34" /><rect x="40" y="38" width="9" height="28" opacity=".6" /><rect x="54" y="20" width="9" height="46" /></g>
          <path d="M12 34 L30 22 L45 28 L62 10" /><circle cx="88" cy="28" r="13" strokeWidth="6" strokeOpacity=".35" /><path d="M88 15 A13 13 0 0 1 100 33" strokeWidth="6" /><path d="M76 54 H102 M76 62 H94" strokeOpacity=".6" /></g></g>
        <g className="holo h2" data-major="net" ><g transform="translate(404 92)">
          <circle r="54" className="glass" /><circle r="48" strokeDasharray="3 7" strokeOpacity=".6" />{LINKS.map(([a, b], n) => <line key={n} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} strokeWidth="1" strokeOpacity=".75" />)}
          <g className="fillm">{BRAIN.map(([x, y]) => <circle key={`${x}${y}`} cx={x} cy={y} r="2.8" />)}</g></g></g>
        <g className="holo h3" data-major="software"><g transform="translate(0 224) skewY(5)">
          <rect width="104" height="74" rx="5" /><path d="M0 15 H104" strokeOpacity=".5" /><g className="fillm"><circle cx="9" cy="8" r="2" /><circle cx="16" cy="8" r="2" /></g>
          <path d="M12 27 H40 M20 37 H64 M20 47 H50 M12 57 H32" strokeWidth="3" /><path d="M46 27 H72 M56 47 H82" strokeWidth="3" strokeOpacity=".4" /><path d="M78 54 L72 60 L78 66 M88 54 L94 60 L88 66" strokeWidth="2" /></g></g>
        <g className="holo h4" data-major="robot"><g transform="translate(372 200) skewY(-6)">
          <rect width="104" height="78" rx="5" /><g transform="translate(16 -2) scale(.8)"><Gears /></g></g></g>
        <g className="holo h5" data-major="cyber"><g transform="translate(414 366)">
          <path className="glass" d="M0 -48 C14 -38 28 -35 40 -35 V-4 C40 22 22 38 0 48 C-22 38 -40 22 -40 -4 V-35 C-28 -35 -14 -38 0 -48 Z" strokeWidth="2.6" />
          <path d="M-40 -16 H-22 L-14 -24 M40 -12 H22 L15 -4 M-34 14 H-20 L-12 22 M34 16 H20" strokeOpacity=".5" /><g className="fillm"><circle cy="-8" r="9" /><path d="M-4 -4 H4 L7 17 H-7 Z" /></g></g></g>
        <g className="sparks">{SPARKS.map(([x, y, r], n) => <path key={n} style={{ '--n': n }} className={n % 3 ? '' : 'warm'} d={`M${x} ${y - r * 1.8} L${x + r} ${y} L${x} ${y + r * 1.8} L${x - r} ${y} Z`} />)}</g>
      </svg>
    </div>
  );
}
const Gears = () => DRAW.robot;

// Banners shown only in some themes (CSS in index.html decides which one is visible)
export function ThemeBanners({ categories = [], selected = '', onPick }) {
  return (
    <>
      <MajorButtons categories={categories} selected={selected} onPick={onPick} />
      <p className="theme-only theme-christmas xmas-note">Merry Christmas and happy reading!</p>
      <div className="theme-only theme-khmer khmer-sub items-center gap-3 pt-1">
        <span className="kbach-dot" aria-hidden="true" />
        <span lang="km">បណ្ណាល័យឌីជីថល · អានរៀងរាល់ថ្ងៃ</span>
        <span className="kbach-dot" aria-hidden="true" />
      </div>
    </>
  );
}

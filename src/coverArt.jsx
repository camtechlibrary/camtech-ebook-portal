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

export function Motif({ kind, className = '' }) {
  return (
    <svg viewBox="0 0 100 100" className={className} fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
      {DRAW[kind] || DRAW.general}
    </svg>
  );
}

// Banner strips shown only in some themes (CSS in index.html decides which one is visible)
export function ThemeBanners() {
  return (
    <>
      <div className="theme-only theme-engineer flex-wrap gap-2 pt-1">
        {[['ai', 'Data & AI'], ['robot', 'Robotics'], ['cyber', 'Cybersecurity'], ['software', 'Software'], ['engineering', 'Engineering']].map(([k, label]) => (
          <span key={k} className="eng-badge inline-flex items-center gap-2 px-3 py-1.5 text-xs font-semibold">
            <Motif kind={k} className="w-5 h-5" /> {label}
          </span>))}
      </div>
      <div className="theme-only theme-khmer khmer-sub items-center gap-3 pt-1">
        <span className="kbach-dot" aria-hidden="true" />
        <span lang="km">បណ្ណាល័យឌីជីថល · អានរៀងរាល់ថ្ងៃ</span>
        <span className="kbach-dot" aria-hidden="true" />
      </div>
    </>
  );
}

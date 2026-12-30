import React, { useEffect, useRef } from 'react';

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

// Snow (Christmas) or leaves (Halloween) inside a box; the box needs the class has-snow
export const BoxSnow = () => <span className="box-snow" aria-hidden="true"><i /></span>;

export function Motif({ kind, className = '' }) {
  return (
    <svg viewBox="0 0 100 100" className={className} fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
      {DRAW[kind] || DRAW.general}
    </svg>
  );
}

// Engineering theme: the five majors. key (colour), short name, drawing (also finds the category it opens)
const MAJORS = [['engineering', 'Engineering', 'engineering'], ['data', 'Data Science & AI', 'ai'], ['robot', 'Robotic', 'robot'], ['cyber', 'Cybersecurity', 'cyber'], ['software', 'Software', 'software']];
const majorCat = (categories, kind) => categories.find((c) => motifFor(c) === kind);
function MajorButtons({ categories, selected, onPick }) {
  return (
    <div className="theme-only theme-engineer majors">
      {MAJORS.map(([key, label, kind]) => { const cat = majorCat(categories, kind); return (
        <button key={key} type="button" data-major={key} disabled={!cat} aria-pressed={!!cat && selected === cat} title={cat ? `Show ${cat} books` : undefined} onClick={() => onPick(cat)}><Motif kind={kind} className="w-5 h-5" />{label}</button>); })}
    </div>
  );
}

// Engineering theme: a robot reads a book, with one dashboard for each major around it.
// The numbers are real: books in the category, times opened, how many of the books were opened, and the most opened books.
export function majorStats(books, views, categories) {
  const stem = books.filter((b) => b.zone === 'stem');
  return Object.fromEntries(MAJORS.map(([key, , kind]) => {
    const cat = majorCat(categories, kind), mine = cat ? stem.filter((b) => b.category === cat) : [];
    const opens = mine.map((b) => views[b.id] || 0).sort((x, y) => y - x);
    return [key, { cat, books: mine.length, opens: opens.reduce((x, y) => x + y, 0), used: mine.length ? opens.filter(Boolean).length / mine.length : 0, share: stem.length ? mine.length / stem.length : 0, top: opens.slice(0, 7) }];
  }));
}
const EMPTY = { books: 0, opens: 0, used: 0, share: 0, top: [] };
const num = (n) => n.toLocaleString('en-US');
const pct = (x) => (x > 0 && x < 0.01 ? '<1%' : `${Math.round(x * 100)}%`);
const bars = (top, n) => { const max = Math.max(1, ...top); return Array.from({ length: n }, (_, i) => (top[i] || 0) / max); };
const polar = (cx, cy, r, deg) => [cx + r * Math.cos((deg * Math.PI) / 180), cy + r * Math.sin((deg * Math.PI) / 180)].map((v) => +v.toFixed(1));
const SPARKS = [[220, 372, 3], [248, 330, 2], [266, 392, 2.4], [370, 352, 3], [396, 384, 2], [354, 310, 2], [198, 330, 2], [422, 340, 2.6], [292, 300, 1.8], [332, 372, 2.2]];

// One glass screen: title bar, picture, then the two numbers
function Screen({ n, major, x, y, h, tilt, title, data, onPick, children }) {
  const w = 178;
  return (
    <g className={`holo h${n}`} data-major={major} onClick={data.cat ? () => onPick(data.cat) : undefined}>
      <g transform={`translate(${x} ${y}) skewY(${tilt})`}>
        <rect className="back" x="5" y="6" width={w} height={h} rx="7" /><rect className="glass" width={w} height={h} rx="7" />
        <path className="shine" d={`M7 0 H${w * 0.62} L${w * 0.3} ${h} H7 Q0 ${h} 0 ${h - 7} V7 Q0 0 7 0 Z`} />
        <path className="bar" d={`M0 26 V7 Q0 0 7 0 H${w - 7} Q${w} 0 ${w} 7 V26 Z`} />
        <text className="ttl" x="10" y="18">{title}</text><circle className="live" cx={w - 13} cy="13" r="3.4" />
        {children}
        <path className="rule" d={`M10 ${h - 32} H${w - 10}`} />
        <text className="big" x="10" y={h - 9}>{num(data.books)}<tspan className="unit" dx="5">books</tspan></text>
        <text className="unit" x={w - 10} y={h - 9} textAnchor="end"><tspan className="mid">{num(data.opens)}</tspan><tspan dx="4">opens</tspan></text>
        <path className="corner" d={`M0 14 V7 Q0 0 7 0 H14 M${w - 14} ${h} H${w - 7} Q${w} ${h} ${w} ${h - 7} V${h - 14}`} />
      </g>
    </g>
  );
}

export function HeroScene({ stats = {}, onPick = () => {} }) {
  const box = useRef(null);
  useEffect(() => { const o = new IntersectionObserver(([e]) => box.current?.classList.toggle('rest', !e.isIntersecting)); o.observe(box.current); return () => o.disconnect(); }, []);      // rests when scrolled away
  const S = (k) => stats[k] || EMPTY;
  const data = S('data'), soft = S('software'), eng = S('engineering'), rob = S('robot'), cyb = S('cyber');
  const db = bars(data.top, 7), cb = bars(cyb.top, 4), C = 2 * Math.PI * 21;
  const pt = (v, i) => `${17 + i * 13} ${(117 - 4 - v * 62).toFixed(1)}`;
  return (
    <div ref={box} className="scene" aria-hidden="true">
      <svg viewBox="0 0 620 520" preserveAspectRatio="xMidYMid meet">
        <defs>
          <radialGradient id="sc-a"><stop offset="0" stopColor="#1fb6d6" stopOpacity=".55" /><stop offset=".55" stopColor="#1468a0" stopOpacity=".2" /><stop offset="1" stopColor="#0b2038" stopOpacity="0" /></radialGradient>
          <linearGradient id="sc-beam" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stopColor="#8ff0ff" stopOpacity=".5" /><stop offset="1" stopColor="#8ff0ff" stopOpacity="0" /></linearGradient>
          <linearGradient id="sc-glass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#123a5a" stopOpacity=".93" /><stop offset="1" stopColor="#06131f" stopOpacity=".95" /></linearGradient>
          <linearGradient id="sc-shine" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#fff" stopOpacity=".16" /><stop offset=".6" stopColor="#fff" stopOpacity=".02" /></linearGradient>
        </defs>
        <circle cx="310" cy="250" r="280" fill="url(#sc-a)" />
        {/* rings on the floor */}
        <g className="ring" fill="none">
          <ellipse cx="310" cy="446" rx="226" ry="50" strokeOpacity=".35" /><ellipse cx="310" cy="446" rx="196" ry="42" strokeDasharray="2 9" strokeWidth="5" strokeOpacity=".45" />
          <ellipse className="flow" cx="310" cy="446" rx="164" ry="34" strokeDasharray="70 34" strokeWidth="2" /><ellipse cx="310" cy="446" rx="120" ry="24" strokeOpacity=".6" />
        </g>
        <path d="M225 404 L150 80 H470 L395 404 Z" fill="url(#sc-beam)" opacity=".3" />
        {/* light from the book to each dashboard */}
        <g className="wires" fill="none">
          <path data-major="data" d="M270 402 C220 370 214 250 180 150" /><path data-major="software" d="M262 412 C226 404 204 370 180 346" />
          <path data-major="engineering" d="M340 400 C404 330 414 190 442 90" /><path data-major="robot" d="M346 406 C400 380 414 300 442 246" /><path data-major="cyber" d="M352 414 C392 416 416 404 442 396" />
        </g>
        <image className="float" href="/hero-robot.webp" x="110" y="58" width="400" height="446" />

        <Screen n="1" major="data" x={0} y={22} h={176} tilt={4} title="Data Science & AI" data={data} onPick={onPick}>
          <path className="gridl" d="M12 51 H106 M12 73 H106 M12 95 H106" /><path className="rule" d="M12 117 H106" />
          <g className="grow" style={{ transformOrigin: '0 117px' }}>{db.map((v, i) => <rect key={i} className={i % 3 === 1 ? 'c2' : i % 3 === 2 ? 'c3' : 'c1'} x={13 + i * 13} y={(117 - 3 - v * 62).toFixed(1)} width="8" height={(3 + v * 62).toFixed(1)} rx="1.5" />)}</g>
          <path className="trend" d={`M${db.map(pt).join(' L')}`} /><g className="dots">{db.map((v, i) => { const [x, y] = pt(v, i).split(' '); return <circle key={i} cx={x} cy={y} r="2.2" />; })}</g>
          <text className="tiny" x="12" y="133">most opened books</text>
          <circle className="track" cx="142" cy="76" r="21" /><circle className="arc" cx="142" cy="76" r="21" strokeDasharray={`${data.share * C} ${C}`} transform="rotate(-90 142 76)" />
          <text className="pct" x="142" y="81" textAnchor="middle">{pct(data.share)}</text><text className="tiny" x="142" y="117" textAnchor="middle">of STEM</text>
        </Screen>

        <Screen n="3" major="software" x={0} y={252} h={164} tilt={3} title="Software Engineering" data={soft} onPick={onPick}>
          <path className="gridl" d="M26 32 V126" />
          <g className="code">{[1, 2, 3, 4, 5].map((l) => <text key={l} className="ln" x="19" y={27 + l * 18} textAnchor="end">{l}</text>)}
            <text x="33" y="45"><tspan className="kw">const</tspan> books = <tspan className="nu">{soft.books}</tspan>;</text>
            <text x="33" y="63"><tspan className="kw">let</tspan> opens = <tspan className="nu">{soft.opens}</tspan>;</text>
            <text x="33" y="81"><tspan className="kw">while</tspan> (<tspan className="fn">reading</tspan>()) {'{'}</text>
            <text x="43" y="99"><tspan className="fn">learn</tspan>(<tspan className="st">&quot;code&quot;</tspan>);</text>
            <text x="33" y="117">{'}'}</text></g>
          <rect className="caret" x="42" y="106" width="6" height="13" />
        </Screen>

        <Screen n="2" major="engineering" x={442} y={12} h={150} tilt={-4} title="Engineering" data={eng} onPick={onPick}>
          <path className="track" d="M20 98 A34 34 0 0 1 88 98" /><path className="arc" d="M20 98 A34 34 0 0 1 88 98" pathLength="100" strokeDasharray={`${eng.used * 100} 200`} />
          {Array.from({ length: 11 }, (_, i) => { const [x1, y1] = polar(54, 98, 24, 180 + i * 18), [x2, y2] = polar(54, 98, 20, 180 + i * 18); return <path key={i} className="tick" d={`M${x1} ${y1} L${x2} ${y2}`} />; })}
          <g transform={`rotate(${(eng.used * 180 - 90).toFixed(1)} 54 98)`}><path className="needle" d="M51.8 98 L54 70 L56.2 98 Z" /></g><circle className="hub" cx="54" cy="98" r="4" />
          <text className="tiny" x="54" y="113" textAnchor="middle">{pct(eng.used)} opened</text>
          <g className="gears"><g transform="translate(125 64)"><g className="spin"><path d={gearPath(0, 0, 14, 10)} /><circle r="6" /></g></g><g transform="translate(152 87)"><g className="spin back2"><path d={gearPath(0, 0, 7, 7)} /><circle r="3" /></g></g></g>
        </Screen>

        <Screen n="4" major="robot" x={442} y={180} h={150} tilt={-3} title="Robotic Engineering" data={rob} onPick={onPick}>
          <path className="gridl" d="M12 106 H92 M12 88 H92 M12 70 H92 M12 52 H92 M32 34 V106 M52 34 V106 M72 34 V106" /><path className="tick" d="M37 45 A44 44 0 0 1 88 84" strokeDasharray="3 4" />
          <g className="arm"><path className="solid" d="M18 106 H46 V99 H18 Z" /><path className="limb" d="M32 97 L40 66" /><g className="fore" style={{ transformOrigin: '40px 66px' }}><path className="limb thin" d="M40 66 L68 58" /><path className="grip" d="M68 58 L78 53 M68 58 L78 65 M78 53 L83 56 M78 65 L83 62" /><circle className="hub" cx="68" cy="58" r="3.6" /></g><circle className="hub" cx="40" cy="66" r="5" /><circle className="hub" cx="32" cy="97" r="4.4" /></g>
          <rect className="part" x="76" y="96" width="11" height="10" rx="1.5" />
          <text className="tiny" x="102" y="46">opened</text><text className="pct" x="102" y="63">{pct(rob.used)}</text><rect className="trackf" x="102" y="69" width="64" height="5" rx="2.5" /><rect className="c1" x="102" y="69" width={(64 * rob.used).toFixed(1)} height="5" rx="2.5" />
          <text className="tiny" x="102" y="89">of STEM</text><text className="pct" x="102" y="106">{pct(rob.share)}</text>
        </Screen>

        <Screen n="5" major="cyber" x={442} y={346} h={150} tilt={-2} title="Cybersecurity" data={cyb} onPick={onPick}>
          <g transform="translate(46 72)"><circle className="tick" r="37" strokeDasharray="2 6" /><g className="spin slow"><path className="scan" d="M0 -37 A37 37 0 0 1 32 -18.5 M0 37 A37 37 0 0 1 -32 18.5" /></g>
            <path className="shield" d="M0 -27 C8 -21 16 -19 23 -19 V-2 C23 12 13 21 0 27 C-13 21 -23 12 -23 -2 V-19 C-16 -19 -8 -21 0 -27 Z" /><g className="c1"><circle cy="-5" r="5.4" /><path d="M-2.6 -3 H2.6 L4.6 10 H-4.6 Z" /></g></g>
          <text className="tiny" x="94" y="43">most opened</text>
          {cb.map((v, i) => <g key={i}><circle className="c1" cx="97" cy={54 + i * 15} r="2.4" /><rect className="trackf" x="104" y={51 + i * 15} width="62" height="6" rx="3" /><rect className="c1" x="104" y={51 + i * 15} width={(62 * v).toFixed(1)} height="6" rx="3" /></g>)}
        </Screen>
        <g className="sparks">{SPARKS.map(([x, y, r], n) => <path key={n} style={{ '--n': n }} className={n % 3 ? '' : 'warm'} d={`M${x} ${y - r * 1.8} L${x + r} ${y} L${x} ${y + r * 1.8} L${x - r} ${y} Z`} />)}</g>
      </svg>
    </div>
  );
}

// Banners shown only in some themes (CSS in index.html decides which one is visible)
export function ThemeBanners({ categories = [], selected = '', onPick }) {
  return (
    <>
      <MajorButtons categories={categories} selected={selected} onPick={onPick} />
      <p className="theme-only theme-christmas xmas-note">Merry Christmas and happy reading!</p>
      <p className="theme-only theme-halloween hw-note">Happy Halloween! Read a book, if you dare.</p>
      <div className="theme-only theme-khmer khmer-sub items-center gap-3 pt-1">
        <span className="kbach-dot" aria-hidden="true" />
        <span lang="km">ចេះមកពីរៀន មានមកពីរក</span>
        <span className="kbach-dot" aria-hidden="true" />
      </div>
    </>
  );
}

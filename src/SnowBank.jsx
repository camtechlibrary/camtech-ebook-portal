import React, { useEffect, useRef, useState } from 'react';

// Christmas theme: a thick bank of snow on top of a long box. Push the snow with the mouse or a finger; it slowly fills up again.
// Engineering theme: the same bank, drawn as a row of light bars in the colours of the five majors.
// Halloween theme: a pile of autumn leaves with a ghost or a pumpkin on it.
// Khmer theme: water with a boat or a lantern instead (WaterBank.jsx).
// A small figure stands on the snow and can be dragged (or moved with the arrow keys). Nothing is saved, and nothing runs while it is still.
export function useBank() {      // the theme that has a bank now, or ''
  const read = () => ['christmas', 'engineer', 'khmer', 'halloween'].find((c) => document.documentElement.classList.contains(c)) || '';
  const [on, setOn] = useState(read);
  useEffect(() => {
    const o = new MutationObserver(() => setOn(read()));
    o.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => o.disconnect();
  }, []);
  return on;
}

const STEP = 3, TOP = 78, BASE = 58, MAX = 40;          // px: width of one snow column, canvas height, where the box edge lies, highest pile
const FIG_W = 48, FIG_H = 62;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function Snowman() {
  return (
    <svg viewBox="0 0 96 124" width={FIG_W} height={FIG_H} aria-hidden="true">
      <g fill="none" stroke="#7a5236" strokeWidth="3.2" strokeLinecap="round"><path d="M24 80 L6 66 M12 71 L6 76 M72 80 L90 64 M84 69 L91 74" /></g>
      <circle cx="48" cy="95" r="28" fill="#eef4f7" /><path d="M73 107 A28 28 0 0 1 28 115 A34 34 0 0 0 73 107 Z" fill="#c9dbe4" />
      <circle cx="48" cy="52" r="21" fill="#f8fbfc" /><path d="M67 61 A21 21 0 0 1 33 67 A26 26 0 0 0 67 61 Z" fill="#d3e2ea" />
      <path d="M29 66 Q48 80 67 66 L69 74 Q48 88 27 74 Z" fill="#c92f3f" /><path d="M58 76 L70 99 L60 103 L51 79 Z" fill="#a82131" />
      <circle cx="40" cy="49" r="2.8" fill="#23303a" /><circle cx="57" cy="49" r="2.8" fill="#23303a" /><path d="M48 54 L68 59 L48 61 Z" fill="#ee8434" />
      <path d="M40 63 Q47 68 54 64" fill="none" stroke="#23303a" strokeWidth="2" strokeLinecap="round" />
      <circle cx="46" cy="93" r="2.6" fill="#23303a" /><circle cx="46" cy="105" r="2.6" fill="#23303a" />
      <path d="M30 29 H66 V39 Q48 45 30 39 Z" fill="#1d4e8f" /><path d="M48 12 L84 25 L48 38 L12 25 Z" fill="#2a66b5" /><path d="M48 25 L78 28 V42" fill="none" stroke="#f3c14e" strokeWidth="2.6" /><circle cx="78" cy="44" r="3.6" fill="#f3c14e" />
    </svg>
  );
}
function Penguin() {
  return (
    <svg viewBox="0 0 96 124" width={FIG_W} height={FIG_H} aria-hidden="true">
      <ellipse cx="36" cy="118" rx="13" ry="5" fill="#f0a03c" /><ellipse cx="60" cy="118" rx="13" ry="5" fill="#f0a03c" />
      <path d="M48 28 C72 28 78 52 78 78 C78 104 66 117 48 117 C30 117 18 104 18 78 C18 52 24 28 48 28 Z" fill="#22384a" />
      <path d="M48 62 C64 60 67 78 66 90 C65 106 58 112 48 112 C38 112 31 106 30 90 C29 78 32 60 48 62 Z" fill="#f6fafb" />
      <path d="M48 47 C54 37 68 41 66 54 C65 64 55 67 48 67 C41 67 31 64 30 54 C28 41 42 37 48 47 Z" fill="#f6fafb" />
      <circle cx="39" cy="52" r="3" fill="#1a2730" /><circle cx="57" cy="52" r="3" fill="#1a2730" /><path d="M42 58 H54 L48 65 Z" fill="#f0a03c" />
      <path d="M26 33 C30 14 66 14 70 33 Z" fill="#c92f3f" /><rect x="22" y="30" width="52" height="9" rx="4.5" fill="#f8fbfc" /><circle cx="48" cy="15" r="6" fill="#f8fbfc" />
      <path d="M28 84 L47 89 V110 L28 104 Z M68 84 L49 89 V110 L68 104 Z" fill="#2f8f62" /><path d="M32 82 L48 87 L64 82 V85 L48 90 L32 85 Z" fill="#fff6df" />
      <path d="M19 70 C13 80 20 92 31 95 M77 70 C83 80 76 92 65 95" fill="none" stroke="#1a2c3a" strokeWidth="9" strokeLinecap="round" />
    </svg>
  );
}

// Engineering theme: a small robot with a book, and a rover that carries books
function Bot() {
  return (
    <svg viewBox="0 0 96 124" width={FIG_W} height={FIG_H} aria-hidden="true">
      <path d="M48 14 V26" stroke="#8aa3b8" strokeWidth="3" /><circle cx="48" cy="11" r="5" fill="#ffd27a" />
      <path d="M36 104 V116 M60 104 V116" stroke="#39506a" strokeWidth="9" /><path d="M24 121 Q24 113 34 113 H44 V121 Z M52 121 V113 H62 Q72 113 72 121 Z" fill="#dfe9f1" />
      <rect x="28" y="72" width="40" height="36" rx="14" fill="#eef4f8" /><path d="M68 84 V96 Q67 108 54 108 H42 Q60 104 62 74 Q68 77 68 84 Z" fill="#b9cddc" />
      <rect x="15" y="25" width="66" height="46" rx="21" fill="#f7fafc" /><path d="M81 46 V52 Q80 71 60 71 H36 Q66 68 72 29 Q81 35 81 46 Z" fill="#c6d8e5" />
      <rect x="8" y="40" width="9" height="18" rx="4" fill="#ffb45e" /><rect x="79" y="40" width="9" height="18" rx="4" fill="#ffb45e" />
      <rect x="22" y="33" width="52" height="30" rx="14" fill="#0a2436" stroke="#5fe3f7" strokeWidth="3" /><rect x="35" y="41" width="6" height="13" rx="3" fill="#8ff0ff" /><rect x="55" y="41" width="6" height="13" rx="3" fill="#8ff0ff" />
      <path d="M28 80 Q15 84 25 95 M68 80 Q81 84 71 95" fill="none" stroke="#dfe9f1" strokeWidth="8" strokeLinecap="round" />
      <path d="M24 88 L47 93 V108 L24 103 Z M72 88 L49 93 V108 L72 103 Z" fill="#2a86c9" /><path d="M28 86 Q40 85 48 90 Q56 85 68 86 V89 L48 94 L28 89 Z" fill="#fff" />
    </svg>
  );
}
function Rover() {
  return (
    <svg viewBox="0 0 96 124" width={FIG_W} height={FIG_H} aria-hidden="true">
      <path d="M72 82 L78 50" stroke="#dfe9f1" strokeWidth="6" strokeLinecap="round" /><path d="M78 50 L56 34" stroke="#dfe9f1" strokeWidth="5" strokeLinecap="round" /><path d="M56 34 L46 36 M56 34 L52 45 M46 36 L44 41 M52 45 L48 46" fill="none" stroke="#ffb45e" strokeWidth="3.4" strokeLinecap="round" />
      <circle cx="78" cy="50" r="5.5" fill="#ffb45e" /><circle cx="56" cy="34" r="4.5" fill="#ffb45e" />
      <rect x="14" y="74" width="44" height="9" rx="2" fill="#2a86c9" /><path d="M20 78.5 H52" stroke="#fff" strokeWidth="2" /><rect x="18" y="64" width="38" height="10" rx="2" fill="#2f9d68" /><path d="M23 69 H51" stroke="#fff" strokeWidth="2" /><rect x="15" y="55" width="36" height="9" rx="2" fill="#d9566a" /><path d="M20 59.5 H46" stroke="#fff" strokeWidth="2" />
      <rect x="8" y="83" width="80" height="22" rx="9" fill="#f4f8fb" /><path d="M88 92 V96 Q88 105 79 105 H17 Q10 105 8 98 Q60 102 88 92 Z" fill="#bfd2e0" /><rect x="14" y="88" width="24" height="10" rx="5" fill="#0a2436" /><circle cx="21" cy="93" r="2.5" fill="#8ff0ff" /><circle cx="31" cy="93" r="2.5" fill="#8ff0ff" />
      {[22, 48, 74].map((x) => <g key={x}><circle cx={x} cy="110" r="11" fill="#22384c" /><circle cx={x} cy="110" r="5" fill="#5fe3f7" /></g>)}
    </svg>
  );
}

// Halloween theme: a ghost that reads, and a pumpkin with a witch hat
function GhostReader() {
  return (
    <svg viewBox="0 0 96 124" width={FIG_W} height={FIG_H} aria-hidden="true">
      <path d="M14 120 V58 C14 14 82 14 82 58 V120 L71 111 L60 121 L48 112 L36 121 L25 111 Z" fill="#f6f1fc" /><path d="M68 28 Q82 38 82 60 V120 L72 112 Q80 64 60 24 Z" fill="#d3c2e8" />
      <ellipse cx="37" cy="54" rx="5" ry="7.4" fill="#1d1030" /><ellipse cx="59" cy="54" rx="5" ry="7.4" fill="#1d1030" /><circle cx="38.8" cy="51" r="1.9" fill="#fff" /><circle cx="60.8" cy="51" r="1.9" fill="#fff" /><ellipse cx="27" cy="65" rx="5" ry="3" fill="#f3a7b8" /><ellipse cx="69" cy="65" rx="5" ry="3" fill="#f3a7b8" /><path d="M42 66 Q48 72 54 66" fill="none" stroke="#1d1030" strokeWidth="2.6" strokeLinecap="round" />
      <path d="M22 82 L47 88 V107 L22 101 Z M74 82 L49 88 V107 L74 101 Z" fill="#c4540f" /><path d="M26 80 Q39 79 48 86 Q57 79 70 80 V84 L48 91 L26 84 Z" fill="#fff6e4" /><path d="M16 88 Q22 82 28 90 M80 88 Q74 82 68 90" fill="none" stroke="#f6f1fc" strokeWidth="8" strokeLinecap="round" />
    </svg>
  );
}
function PumpkinHat() {
  return (
    <svg viewBox="0 0 96 124" width={FIG_W} height={FIG_H} aria-hidden="true">
      <ellipse cx="26" cy="90" rx="21" ry="30" fill="#c95a0c" /><ellipse cx="70" cy="90" rx="21" ry="30" fill="#c95a0c" /><ellipse cx="48" cy="90" rx="23" ry="33" fill="#f5862a" /><path d="M71 62 Q93 72 89 98 Q84 118 68 120 Q84 100 71 62 Z" fill="#a8460a" />
      <path d="M19 86 L38 88 L28 71 Z M77 86 L58 88 L68 71 Z M48 88 L52 95 H44 Z" fill="#ffe9a0" /><path d="M17 97 Q48 128 79 97 L68 103 L62 98 L55 106 H43 L36 98 L30 103 Z" fill="#ffe9a0" />
      <path d="M24 57 Q34 42 38 24 Q42 8 60 5 Q53 14 58 27 Q63 44 74 57 Z" fill="#5b2a91" /><path d="M66 45 Q70 52 74 57 H52 Q62 42 52 14 Q55 8 60 5 Q53 14 58 27 Z" fill="#44206e" /><path d="M25 55 Q48 64 73 55 L67 45 Q48 53 31 45 Z" fill="#f78e2a" /><rect x="42" y="47" width="13" height="11" rx="2" fill="none" stroke="#ffe08a" strokeWidth="3" /><ellipse cx="48" cy="60" rx="43" ry="7.6" fill="#6d36ab" />
    </svg>
  );
}
const FIGURES = { ghost: ['Ghost', GhostReader], pumpkin: ['Pumpkin', PumpkinHat], snowman: ['Snowman', Snowman], penguin: ['Penguin', Penguin], bot: ['Robot', Bot], rover: ['Rover', Rover] };

export default function SnowBank({ skin = 'christmas', figure = 'snowman', start = 0.2, seed = 1 }) {
  const cv = useRef(null), fig = useRef(null), sim = useRef(null);
  useEffect(() => {
    const canvas = cv.current, man = fig.current, ctx = canvas.getContext('2d');
    const tech = skin === 'engineer', leafy = skin === 'halloween', calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const S = { w: 0, h: [], rest: [], low: [], bits: [], x: 0, y: 0, vy: 0, held: false, air: false, tilt: 0, raf: 0, last: 0, until: 0, px: null, py: 0 };
    sim.current = S;
    // paper-like grain
    const grain = document.createElement('canvas'); grain.width = grain.height = 96;
    { const g = grain.getContext('2d'); let r = 7 + seed; const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647); for (let i = 0; i < 1500; i++) { g.fillStyle = rnd() > .5 ? `rgba(255,255,255,${rnd() * .5})` : `rgba(120,150,170,${rnd() * .17})`; g.fillRect(rnd() * 96, rnd() * 96, 1.3, 1.3); } }
    // autumn leaves: a few ready-made pictures, placed all over the pile
    const TINT = ['#e8701a', '#f29a2e', '#c8431a', '#f6bd4a', '#a83214', '#d9822b', '#8d3f1c', '#7a4a9c'], art = [], lay = [], K = 28;
    if (leafy) TINT.forEach((c, n) => {
      const e = document.createElement('canvas'); e.width = e.height = K * 2; const g = e.getContext('2d'); g.scale(2, 2); g.translate(K / 2, K / 2);
      const p = n % 2 ? new Path2D('M0 -11 C7 -7 7 3 0 9 C-7 3 -7 -7 0 -11 Z') : new Path2D('M0 -10 L2.4 -5.4 L7.2 -7 L5.8 -2.2 L10 .4 L5.2 2.4 L5 6.6 L1 4.6 L.6 10.6 L-.6 10.6 L-1 4.6 L-5 6.6 L-5.2 2.4 L-10 .4 L-5.8 -2.2 L-7.2 -7 L-2.4 -5.4 Z');
      g.shadowColor = 'rgba(20,6,10,.55)'; g.shadowBlur = 3; g.shadowOffsetY = 1.5; g.fillStyle = c; g.fill(p); g.shadowColor = 'transparent';
      g.save(); g.clip(p); g.fillStyle = 'rgba(255,230,160,.22)'; g.fillRect(-12, -12, 12, 24); g.restore();
      g.strokeStyle = 'rgba(70,20,10,.55)'; g.lineWidth = .9; g.beginPath(); g.moveTo(0, -8); g.lineTo(0, 10.5); if (n % 2 === 0) { g.moveTo(0, 2); g.lineTo(6, 0); g.moveTo(0, 2); g.lineTo(-6, 0); } g.stroke(); art.push(e);
    });
    const leaf = (n, x, y, a, k) => { ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.drawImage(art[n], -K / 2 * k, -K / 2 * k, K * k, K * k); ctx.restore(); };
    const wave = (x, a, b, c) => Math.sin(x * .011 + a + seed) * b + Math.sin(x * .027 + a * 2.3 + seed * 1.7) * c + Math.sin(x * .061 + seed * 3.1) * 1.1;
    const size = () => {
      const w = canvas.clientWidth; if (!w || w === S.w) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1); canvas.width = Math.round(w * dpr); canvas.height = Math.round(TOP * dpr); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const keep = S.w ? S.x / S.w : start; S.w = w; const n = Math.ceil(w / STEP) + 1; S.rest = []; S.low = [];
      for (let i = 0; i < n; i++) { const x = i * STEP, end = Math.min(x, w - x), round = Math.sqrt(clamp(1 - (1 - clamp(end / 20, 0, 1)) ** 2, 0, 1)); S.rest.push(tech ? (end < 8 ? 0 : 18 + wave(x, 0, 6, 4.5)) : (17 + wave(x, 0, 3.2, 2)) * round); S.low.push((8 + wave(x, 2, 1.6, 1.4) + (end < 26 ? (26 - end) * .32 : 0)) * Math.min(1, round * 1.3)); }
      if (leafy) { lay.length = 0; let r = 31 + seed * 17; const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647); for (let i = 0; i < 12; i++) rnd(); for (let k = 0; k < 7; k++) for (let x = 6 + rnd() * 9; x < w - 5; x += 9 + rnd() * 8) lay.push([x, 1.02 - k / 6 * 1.12, Math.floor(rnd() * 8), rnd() * 6.3, .56 + rnd() * .34]); }
      S.h = S.rest.slice(); S.x = clamp(keep * w, FIG_W / 2, w - FIG_W / 2); S.y = floor(S.x); place(); draw();
    };
    const at = (x) => { const i = clamp(x / STEP, 0, S.h.length - 1), a = Math.floor(i), f = i - a; return S.h[a] * (1 - f) + (S.h[Math.min(a + 1, S.h.length - 1)] || 0) * f; };
    const floor = (x) => BASE - (at(x - 9) + at(x) + at(x + 9)) / 3 + (tech ? 1 : leafy ? 6 : 5);        // feet a little inside the snow
    const place = () => { man.style.transform = `translate(${S.x - FIG_W / 2}px, ${S.y - FIG_H}px) rotate(${S.tilt}deg)`; };
    // light bars: small blocks, brighter at the top, coloured from left to right like the five majors
    const HUES = [[196, 178, 255], [125, 190, 255], [255, 176, 112], [255, 158, 172], [134, 224, 160]];
    const drawTech = () => {
      const { w, h } = S; ctx.clearRect(0, 0, w, TOP);
      for (let i = 3; i < h.length - 3; i += 2) {
        const x = i * STEP, k = clamp(x / w, 0, .999) * 4, a = HUES[Math.floor(k)], b = HUES[Math.floor(k) + 1], f = k % 1, rgb = a.map((v, j) => Math.round(v * (1 - f) + b[j] * f)).join(','), mid = (h[i] + h[i + 1]) / 2, n = Math.max(1, Math.round((mid + Math.sin(i * 2.4 + seed) * Math.sin(i * .9) * mid * .42) / 4));
        for (let j = 0; j < n; j++) { ctx.fillStyle = `rgba(${rgb},${j === n - 1 ? 1 : (.4 + .4 * j / n).toFixed(2)})`; ctx.fillRect(x, BASE - 3 - j * 4, 4.6, 3); }
      }
      for (const b of S.bits) { ctx.globalAlpha = clamp(b.t * 2, 0, 1); ctx.fillStyle = b.r > 1.7 ? '#ffd27a' : '#8ff0ff'; ctx.fillRect(b.x - b.r, b.y - b.r, b.r * 2, b.r * 2); } ctx.globalAlpha = 1;
    };
    const drawLeaves = () => {
      const { w, h, low } = S, n = h.length; ctx.clearRect(0, 0, w, TOP);
      ctx.fillStyle = '#4a1c12'; ctx.beginPath(); ctx.moveTo(6, BASE); for (let i = 2; i < n - 2; i++) ctx.lineTo(i * STEP, BASE - Math.max(0, h[i] - 5)); ctx.lineTo(w - 6, BASE); ctx.closePath(); ctx.fill();
      for (const [x, f, c, a, k] of lay) { const i = Math.min(n - 1, Math.round(x / STEP)), t = h[i]; if (t < 3 && f > .3) continue; const y = f >= 0 ? BASE - t * f + 4 * f : BASE - f * low[i] * 3; leaf(c, x, y, a + (t - S.rest[i]) * .06, k); }
      for (const b of S.bits) { ctx.globalAlpha = clamp(b.t * 2, 0, 1); leaf(Math.floor(b.r * 9) % 8, b.x, b.y, b.x * .05 + b.y * .07, .34 + b.r * .14); } ctx.globalAlpha = 1;
    };
    const draw = () => {
      if (tech) { drawTech(); return; }
      if (leafy) { drawLeaves(); return; }
      const { w, h, low } = S, n = h.length; ctx.clearRect(0, 0, w, TOP);
      const path = () => { ctx.beginPath(); ctx.moveTo(0, BASE); for (let i = 0; i < n - 1; i++) { const x = i * STEP; ctx.quadraticCurveTo(x, BASE - h[i], x + STEP / 2, BASE - (h[i] + h[i + 1]) / 2); } ctx.lineTo(w, BASE); for (let i = n - 1; i > 0; i--) { const x = i * STEP, k = Math.min(1, h[i] / 6), k2 = Math.min(1, h[i - 1] / 6); ctx.quadraticCurveTo(x, BASE + low[i] * k, x - STEP / 2, BASE + (low[i] * k + low[i - 1] * k2) / 2); } ctx.closePath(); };
      ctx.save(); ctx.shadowColor = 'rgba(0,14,20,.45)'; ctx.shadowBlur = 5; ctx.shadowOffsetY = 2; const g = ctx.createLinearGradient(0, BASE - 26, 0, BASE + 12); g.addColorStop(0, '#ffffff'); g.addColorStop(.55, '#f0f5f7'); g.addColorStop(1, '#c8dae3'); ctx.fillStyle = g; path(); ctx.fill(); ctx.restore();
      ctx.save(); path(); ctx.clip(); ctx.fillStyle = ctx.createPattern(grain, 'repeat'); ctx.fillRect(0, 0, w, TOP); ctx.restore();
      ctx.fillStyle = '#fff'; for (const b of S.bits) { ctx.globalAlpha = clamp(b.t * 2, 0, 1); ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, 7); ctx.fill(); } ctx.globalAlpha = 1;
    };
    const puff = (x, y, n, dir = 0) => { if (calm) return; for (let i = 0; i < n && S.bits.length < 90; i++) S.bits.push({ x: x + (Math.random() - .5) * 16, y, vx: dir * 60 * Math.random() + (Math.random() - .5) * 70, vy: (-40 - Math.random() * 90) * (leafy ? .6 : 1), r: .8 + Math.random() * 1.8, t: .5 + Math.random() * .5 }); };
    const wake = () => { S.until = performance.now() + 16000; if (!S.raf) { S.last = performance.now(); S.raf = requestAnimationFrame(tick); } };
    // cut a bowl under the hand and pile that snow up in front of it
    const push = (x, y, dir, reach = 15) => {
      const c = x / STEP, r = reach / STEP; let got = 0;
      for (let i = Math.max(0, Math.floor(c - r)); i <= Math.min(S.h.length - 1, Math.ceil(c + r)); i++) { const d = Math.abs(i - c) / r; if (d > 1) continue; const lim = Math.max(1.5, BASE - y - 3 + d * d * reach * .8); if (S.h[i] > lim) { got += S.h[i] - lim; S.h[i] = lim; } }
      if (got > 0) { const side = dir >= 0 ? 1 : -1, m = 18; for (let k = 0; k < m; k++) { const i = Math.round(c + side * (r * .6 + k)); if (i > 5 && i < S.h.length - 6) S.h[i] = Math.min(MAX - 4, S.h[i] + got * (1 - Math.cos((k + .5) / m * 2 * Math.PI)) / m); } if (got > 3) puff(x, BASE - at(x) - 4, 2, side); }
      return got;
    };
    const tick = (now) => {
      const dt = Math.min(.04, (now - S.last) / 1000); S.last = now; const h = S.h; let moving = false;
      for (let p = 0; p < 4; p++) for (let i = 3; i < h.length - 4; i++) { const d = h[i] - h[i + 1]; if (Math.abs(d) > 1.7) { const m = (Math.abs(d) - 1.7) * .4 * Math.sign(d); h[i] -= m; h[i + 1] += m; } }      // steep piles slide
      if (S.px === null) for (let i = 0; i < h.length; i++) { const d = S.rest[i] - h[i]; if (Math.abs(d) > .15) { h[i] += d * dt * .32; moving = true; } }                                                       // new snow fills it again
      S.bits = S.bits.filter((b) => { b.vy += 260 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.t -= dt; return b.t > 0 && b.y < BASE + 2; });
      if (!S.held) {
        const f = floor(S.x);
        if (S.air) { S.vy += 1500 * dt; S.y += S.vy * dt; if (S.y >= f) { const hard = S.vy; S.y = f; S.vy = 0; S.air = false; if (hard > 160) { puff(S.x, f - 4, 14); push(S.x, f - 1, 1, 13); } } moving = true; } else S.y += (f - S.y) * Math.min(1, dt * 12);
        S.tilt += -S.tilt * Math.min(1, dt * 9); if (Math.abs(S.tilt) > .2) moving = true;
      }
      place(); draw();
      if ((moving || S.held || S.bits.length || S.px !== null) && now < S.until) S.raf = requestAnimationFrame(tick); else { S.raf = 0; if (!S.held) S.tilt = 0; place(); }
    };
    const pos = (e) => { const b = canvas.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
    const over = (e) => { if (S.held) return; const [x, y] = pos(e), old = S.px; S.px = x; const oy = S.py; S.py = y; if (old === null) { wake(); return; } const n = Math.max(1, Math.ceil(Math.abs(x - old) / 5)); for (let i = 1; i <= n; i++) push(old + (x - old) * i / n, oy + (y - oy) * i / n, x - old); wake(); };
    const out = () => { S.px = null; wake(); };
    let grab = [0, 0];
    const down = (e) => { if (e.button) return; e.preventDefault(); man.setPointerCapture(e.pointerId); const [x, y] = pos(e); grab = [x - S.x, y - S.y]; S.held = true; S.air = false; man.style.cursor = 'grabbing'; wake(); };
    const drag = (e) => { if (!S.held) return; const [x, y] = pos(e), nx = clamp(x - grab[0], FIG_W / 2, S.w - FIG_W / 2), dx = nx - S.x; S.x = nx; const f = floor(nx); S.y = clamp(y - grab[1], -34, f); S.tilt = clamp(S.tilt * .7 + dx * 1.1, -18, 18); if (S.y > f - 6 && Math.abs(dx) > .5) push(nx, f - 3, dx, 12); wake(); };
    const drop = () => { if (!S.held) return; S.held = false; S.air = true; S.vy = 0; man.style.cursor = ''; wake(); };
    const key = (e) => { const d = { ArrowLeft: -14, ArrowRight: 14 }[e.key]; if (d) { e.preventDefault(); S.x = clamp(S.x + d, FIG_W / 2, S.w - FIG_W / 2); S.tilt = d * .6; wake(); } else if (e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowUp') { e.preventDefault(); if (!S.air) { S.air = true; S.vy = -330; wake(); } } };
    canvas.addEventListener('pointermove', over); canvas.addEventListener('pointerleave', out); canvas.addEventListener('pointercancel', out);
    man.addEventListener('pointerdown', down); man.addEventListener('pointermove', drag); man.addEventListener('pointerup', drop); man.addEventListener('pointercancel', drop); man.addEventListener('keydown', key);
    const ro = new ResizeObserver(size); ro.observe(canvas); size();
    return () => { ro.disconnect(); cancelAnimationFrame(S.raf); };       // the listeners go away with their elements
  }, [seed, start, skin]);
  const [name, Figure] = FIGURES[figure];
  return (
    <div className="absolute z-10 pointer-events-none" style={{ left: -5, right: -5, top: -BASE, height: TOP }}>
      <canvas ref={cv} aria-hidden="true" className="absolute left-0 bottom-0 w-full pointer-events-auto" style={{ height: TOP, touchAction: 'pan-y', clipPath: `inset(${BASE - MAX}px 0 0 0)` }} />
      <button ref={fig} type="button" title="Drag me" aria-label={`${name}: drag to move, or use the left and right arrow keys`}
        className="absolute left-0 top-0 p-0 pointer-events-auto cursor-grab select-none rounded-lg" style={{ width: FIG_W, height: FIG_H, touchAction: 'none', transformOrigin: '50% 100%' }}><Figure /></button>
    </div>
  );
}

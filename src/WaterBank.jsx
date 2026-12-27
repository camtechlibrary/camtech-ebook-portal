import React, { useEffect, useRef } from 'react';

// Khmer theme: water on top of a long box, like the river at the Water Festival. Touch it and waves run along it.
// A racing boat (or a floating lantern) rides on the waves and can be dragged, or moved with the arrow keys. Nothing runs while the water is still.
const STEP = 4, TOP = 84, BASE = 64, DEEP = 15;          // px: width of one water column, canvas height, where the box edge lies, depth of the water
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function Boat() {
  return (
    <svg viewBox="0 0 150 58" width="129" height="50" aria-hidden="true">
      <g strokeLinecap="round">{[38, 54, 70, 86, 102].map((x) => <g key={x}>
        <path d={`M${x - 5} 38 Q${x - 5} 25 ${x + 1} 24 Q${x + 7} 25 ${x + 6} 38 Z`} fill="#c8202f" /><path d={`M${x - 3} 27 L${x + 6} 31`} stroke="#fff" strokeWidth="2.2" />
        <circle cx={x + 3} cy="18.5" r="5" fill="#a8683f" /><path d={`M${x - 2} 17 Q${x + 3} 10 ${x + 8} 17 Z`} fill="#ffd27a" />
        <g className="oar" style={{ transformOrigin: `${x + 5}px 33px` }}><path d={`M${x + 5} 30 L${x - 4} 52`} stroke="#ffe2a0" strokeWidth="2" /><path d={`M${x - 3} 49 L${x - 6} 56`} stroke="#e2ab3f" strokeWidth="5" /></g></g>)}</g>
      <path d="M8 22 Q10 34 26 36 H116 Q132 35 137 20 Q141 10 134 6 Q146 6 147 17 Q148 34 126 45 Q118 48 108 48 H34 Q12 46 5 26 Q3 18 8 14 Q6 18 8 22 Z" fill="#7a1420" stroke="#f0c15c" strokeWidth="1.8" />
      <path d="M22 41 H122" stroke="#f0c15c" strokeWidth="1.6" strokeDasharray="5 3.5" fill="none" /><path d="M134 6 Q129 9 131 15 L137 13 M137 7 L141 2 L142 8" fill="#f0c15c" stroke="#f0c15c" strokeWidth="1.4" /><circle cx="139.5" cy="12" r="1.5" fill="#fff" />
    </svg>
  );
}
function Lantern() {
  return (
    <svg viewBox="0 0 72 66" width="55" height="50" aria-hidden="true">
      <circle className="glow" cx="36" cy="24" r="23" fill="#ffc65c" opacity=".3" />
      <path d="M33.5 24 H38.5 V44 H33.5 Z" fill="#fff4d6" /><path className="flame" style={{ transformOrigin: '36px 24px' }} d="M36 8 Q43 17 36 24 Q29 17 36 8 Z" fill="#ffb02e" /><path d="M36 14 Q39 19 36 23 Q33 19 36 14 Z" fill="#fff6c8" />
      <path d="M26 20 V42 M46 24 V42" stroke="#d9a531" strokeWidth="1.6" /><circle cx="26" cy="19" r="1.8" fill="#ff7a3c" /><circle cx="46" cy="23" r="1.8" fill="#ff7a3c" />
      <path d="M6 48 Q36 36 66 48 Q60 60 36 60 Q12 60 6 48 Z" fill="#3f7a45" />
      <path d="M9 45 Q8 35 14 32 Q24 38 25 50 Z M63 45 Q64 35 58 32 Q48 38 47 50 Z" fill="#e0709a" /><path d="M18 50 Q14 34 23 28 Q32 36 32 51 Z M54 50 Q58 34 49 28 Q40 36 40 51 Z" fill="#ef8db0" /><path d="M36 30 Q46 41 40 54 H32 Q26 41 36 30 Z" fill="#ffc0d6" />
    </svg>
  );
}
const FIGURES = { boat: ['Racing boat', Boat, 129, 50, 9], lantern: ['Floating lantern', Lantern, 55, 50, 8] };       // name, drawing, width, height, how deep it sits

export default function WaterBank({ figure = 'boat', start = 0.5, seed = 1 }) {
  const cv = useRef(null), fig = useRef(null), [name, Figure, W, H, SINK] = FIGURES[figure];
  useEffect(() => {
    const canvas = cv.current, man = fig.current, ctx = canvas.getContext('2d'), calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const S = { w: 0, h: [], v: [], deep: [], drops: [], x: 0, y: 0, vy: 0, vx: 0, tilt: 0, held: false, air: false, row: 0, dir: 1, raf: 0, last: 0, px: null, py: 0 };
    const size = () => {
      const w = canvas.clientWidth; if (!w || w === S.w) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1); canvas.width = Math.round(w * dpr); canvas.height = Math.round(TOP * dpr); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const keep = S.w ? S.x / S.w : start; S.w = w; const n = Math.ceil(w / STEP) + 1;
      S.h = Array(n).fill(0); S.v = Array(n).fill(0); S.deep = S.h.map((_, i) => { const e = Math.min(i * STEP, w - i * STEP) - 16; const x = i * STEP; return (DEEP + Math.sin(x * .05 + seed) * 1.1 + Math.sin(x * .113 + seed * 2) * .8) * Math.sqrt(clamp(1 - (1 - clamp(e / 34, 0, 1)) ** 2, 0, 1)); });
      S.x = limit(keep * w); S.y = level(S.x); place(); draw(0);
    };
    const limit = (x) => clamp(x, W / 2 + 34, Math.max(W / 2 + 34, S.w - W / 2 - 34));
    const at = (x) => { const i = clamp(x / STEP, 0, S.h.length - 1.001), a = Math.floor(i), f = i - a, q = (k) => S.deep[k] + S.h[k]; return q(a) * (1 - f) + q(a + 1) * f; };
    const level = (x) => BASE - (at(x - W * .3) + at(x) + at(x + W * .3)) / 3 + SINK;
    const place = () => { man.style.transform = `translate(${S.x - W / 2}px, ${S.y - H}px) rotate(${S.tilt}deg)${figure === 'boat' && S.dir < 0 ? ' scaleX(-1)' : ''}`; };
    const draw = (now) => {
      const { w, h, deep } = S, n = h.length, Y = (i) => BASE - Math.max(0, deep[i] + h[i]); ctx.clearRect(0, 0, w, TOP);
      const line = (d) => { for (let i = 0; i < n - 1; i++) ctx.quadraticCurveTo(i * STEP, Y(i) + d, (i + .5) * STEP, (Y(i) + Y(i + 1)) / 2 + d); };
      const g = ctx.createLinearGradient(0, BASE - DEEP - 4, 0, BASE); g.addColorStop(0, '#7fd6c4'); g.addColorStop(.3, '#2f9f98'); g.addColorStop(.7, '#17636b'); g.addColorStop(1, '#0b3540');
      ctx.beginPath(); ctx.moveTo(0, BASE); line(0); ctx.lineTo(w, BASE); ctx.closePath(); ctx.fillStyle = g; ctx.fill();
      ctx.save(); ctx.clip();
      // two softer waves under the surface, then sparks of sunset light
      [[5, 26, .021, '150,236,214', .2], [9, -19, .034, '4,34,46', .42]].forEach(([low, speed, k, rgb, a]) => {
        ctx.beginPath(); ctx.moveTo(0, BASE); for (let i = 0; i < n; i++) { const x = i * STEP; ctx.lineTo(x, Y(i) + low + Math.sin((x + now * speed / 1000) * k + seed) * 1.9 + Math.sin(x * k * 2.3 - now / 1400) * .9 - h[i] * .35); } ctx.lineTo(w, BASE); ctx.closePath(); ctx.fillStyle = `rgba(${rgb},${a})`; ctx.fill();
      });
      ctx.lineCap = 'round'; ctx.lineWidth = 1.2;
      for (let i = 8; i < n - 10; i += 13) { const k = (i * 7 + seed * 5) % 10, x = i * STEP + Math.sin(now / 900 + i) * 5, y = Y(i) + 3.5 + k * .8, L = 5 + k; ctx.strokeStyle = `rgba(255,226,150,${.25 + .5 * Math.abs(Math.sin(i * 1.7 + now / 650))})`; ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + L / 2, y - 2, x + L, y); ctx.quadraticCurveTo(x + L * 1.5, y + 1.6, x + L * 2, y); ctx.stroke(); }
      ctx.restore();
      ctx.beginPath(); ctx.moveTo(0, BASE); line(.7); ctx.strokeStyle = 'rgba(214,250,238,.95)'; ctx.lineWidth = 1.5; ctx.stroke(); ctx.clearRect(0, BASE, w, TOP - BASE);
      for (const d of S.drops) { ctx.globalAlpha = clamp(d.t * 3, 0, 1); ctx.fillStyle = '#c9f7ea'; ctx.beginPath(); ctx.arc(d.x, d.y, d.r, 0, 7); ctx.fill(); } ctx.globalAlpha = 1;
    };
    const splash = (x, n) => { if (!calm) for (let i = 0; i < n && S.drops.length < 60; i++) S.drops.push({ x: x + (Math.random() - .5) * 26, y: BASE - at(x), vx: (Math.random() - .5) * 120, vy: -60 - Math.random() * 110, r: .8 + Math.random() * 1.4, t: .7 }); };
    const poke = (x, force, reach = 5) => { const c = Math.round(x / STEP); for (let i = c - reach; i <= c + reach; i++) if (S.v[i] !== undefined) S.v[i] += force * (.5 + .5 * Math.cos((i - c) / reach * Math.PI)); };
    const wake = () => { if (!S.raf) { S.last = performance.now(); S.raf = requestAnimationFrame(tick); } };
    const tick = (now) => {
      const dt = Math.min(.033, (now - S.last) / 1000), { h, v, deep } = S, n = h.length; S.last = now; let live = 0;
      for (let p = 0; p < 4; p++) {                                   // waves: every column follows its neighbours
        const t = dt / 4;
        for (let i = 1; i < n - 1; i++) v[i] += ((h[i - 1] + h[i + 1] - 2 * h[i]) * 900 - h[i] * 14 - v[i] * 1.5) * t;
        for (let i = 1; i < n - 1; i++) { h[i] = clamp(h[i] + v[i] * t, -deep[i] * .75, 17); if (deep[i] < 3) h[i] *= .9; }
      }
      for (let i = 0; i < n; i++) live = Math.max(live, Math.abs(h[i]), Math.abs(v[i]) * .06);
      S.drops = S.drops.filter((d) => { d.vy += 330 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.t -= dt; return d.t > 0 && d.y < BASE; });
      if (S.row > 0 && !S.held) { S.row -= dt; S.vx += (S.dir * 46 - S.vx) * dt * 1.6; if (Math.random() < dt * 6) poke(S.x - S.dir * W * .3, -26, 4); }
      if (!S.held) {
        const nx = limit(S.x + S.vx * dt); if (nx !== S.x + S.vx * dt) { S.vx = 0; if (S.row > 0) S.dir *= -1; } S.x = nx; S.vx *= 1 - dt * (S.row > 0 ? .1 : 1.3);
        const f = level(S.x), slope = (at(S.x - W * .35) - at(S.x + W * .35)) / (W * .7) * 57;
        if (S.air) { S.vy += 1300 * dt; S.y += S.vy * dt; if (S.y >= f) { splash(S.x, 16); poke(S.x, -Math.min(230, S.vy * .5), 9); S.air = false; S.y = f; } } else S.y += (f - S.y) * Math.min(1, dt * 14);
        S.tilt += (clamp(slope, -14, 14) - S.tilt) * Math.min(1, dt * 8);
      }
      man.classList.toggle('rowing', !S.held && S.row > 0); place(); draw(now);
      if (live > .12 || S.held || S.air || S.drops.length || S.row > 0 || Math.abs(S.vx) > 1) S.raf = requestAnimationFrame(tick); else { S.raf = 0; man.classList.remove('rowing'); h.fill(0); v.fill(0); S.vx = 0; S.y = level(S.x); S.tilt = 0; place(); draw(now); }
    };
    const pos = (e) => { const b = canvas.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
    const over = (e) => { if (S.held) return; const [x, y] = pos(e); if (S.px !== null) { const dx = x - S.px, dy = y - S.py; if (y > BASE - at(x) - 8) poke(x, clamp(-Math.abs(dx) * 2.2 - dy * 3, -70, 70), 4); } S.px = x; S.py = y; wake(); };
    const tap = (e) => { const [x] = pos(e); poke(x, -190, 6); splash(x, 9); wake(); }, out = () => { S.px = null; };
    let grab = [0, 0];
    const down = (e) => { if (e.button) return; e.preventDefault(); man.setPointerCapture(e.pointerId); const [x, y] = pos(e); grab = [x - S.x, y - S.y]; S.held = true; S.air = false; S.row = 0; S.vx = 0; man.style.cursor = 'grabbing'; wake(); };
    const drag = (e) => { if (!S.held) return; const [x, y] = pos(e), nx = limit(x - grab[0]), dx = nx - S.x; if (Math.abs(dx) > 1) S.dir = Math.sign(dx); S.x = nx; const f = level(nx); S.y = clamp(y - grab[1], -26, f + 3); S.tilt = clamp(S.tilt * .7 + dx * .6, -14, 14); S.vx = clamp(dx * 14, -160, 160); if (S.y > f - 7) poke(nx + S.dir * W * .35, clamp(Math.abs(dx) * 5, 0, 60), 5); wake(); };
    const drop = () => { if (!S.held) return; S.held = false; S.air = S.y < level(S.x) - 3; S.vy = 0; man.style.cursor = ''; wake(); };
    const key = (e) => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); S.dir = d; S.vx = clamp(S.vx + d * 70, -190, 190); poke(S.x - d * W * .3, -40, 4); wake(); } else if (e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowUp') { e.preventDefault(); if (!S.air) { S.air = true; S.vy = -270; wake(); } } };
    canvas.addEventListener('pointermove', over); canvas.addEventListener('pointerdown', tap); canvas.addEventListener('pointerleave', out); canvas.addEventListener('pointercancel', out);
    man.addEventListener('pointerdown', down); man.addEventListener('pointermove', drag); man.addEventListener('pointerup', drop); man.addEventListener('pointercancel', drop); man.addEventListener('keydown', key);
    const ro = new ResizeObserver(size); ro.observe(canvas); size();
    // when it comes on the screen, the boat rows for a few seconds and the lantern drifts, then the water rests
    const io = new IntersectionObserver(([e]) => { if (!e.isIntersecting) { S.row = 0; return; } if (calm) return; if (figure === 'boat') S.row = 9; else { S.vx = 26; poke(S.x, -70, 8); } wake(); }, { threshold: .2 }); io.observe(canvas);
    return () => { ro.disconnect(); io.disconnect(); cancelAnimationFrame(S.raf); };
  }, [figure, start, seed, W, H, SINK]);
  return (
    <div className="absolute z-10 pointer-events-none" style={{ left: 0, right: 0, top: -BASE, height: TOP }}>
      <canvas ref={cv} aria-hidden="true" className="absolute left-0 bottom-0 w-full pointer-events-auto" style={{ height: TOP, touchAction: 'pan-y', clipPath: `inset(${BASE - DEEP - 20}px 0 ${TOP - BASE}px 0)` }} />
      <button ref={fig} type="button" title="Drag me" aria-label={`${name}: drag to move, or use the left and right arrow keys`}
        className="water-toy absolute left-0 top-0 p-0 pointer-events-auto cursor-grab select-none rounded-lg" style={{ width: W, height: H, touchAction: 'none', transformOrigin: '50% 85%' }}><Figure /></button>
    </div>
  );
}

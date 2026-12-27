import React, { useEffect, useRef } from 'react';
import { watch } from './SittingBot.jsx';

// Khmer theme, top picture: birds fly past the sun, the sun glows, and light moves on the water. It rests when scrolled away. Movement is in index.html (.life).
const BIRDS = [[0, 0, 1], [26, 13, .8], [30, -12, .75], [54, 22, .65], [60, -20, .6]];
const GLINTS = [[66, 74, 7], [72, 80, 10], [77, 71, 6], [81, 77, 12], [85, 84, 9], [89, 73, 7], [93, 80, 8], [79, 88, 11], [70, 87, 8], [96, 88, 6]];
export function KhmerLife() {
  const box = useRef(null);
  useEffect(() => { const o = new IntersectionObserver(([e]) => box.current?.classList.toggle('rest', !e.isIntersecting)); o.observe(box.current); return () => o.disconnect(); }, []);
  return (
    <div ref={box} className="life">
      <i className="sun" />
      {GLINTS.map(([x, y, w], n) => <i key={n} className="glint" style={{ left: `${x}%`, top: `${y}%`, width: `${w / 2}%`, animationDelay: `${-n * 1.3}s` }} />)}
      <div className="sky">{[0, 1].map((k) => <div key={k} className={`flock f${k}`}>{BIRDS.slice(0, k ? 3 : 5).map(([x, y, s], n) => <svg key={n} viewBox="0 0 30 16" style={{ left: x, top: y + 24, width: 24 * s, animationDelay: `${-n * .17}s` }}><path d="M1 5 Q8 1 15 10 Q22 1 29 5 Q21 5 15 14 Q9 5 1 5 Z" /></svg>)}</div>)}</div>
    </div>
  );
}

// Khmer theme, books: now and then the flame crest lights up on two of the books you can see. It also lights up when you point at a book.
export function KbachShine() {
  const ref = useRef(null);
  useEffect(() => watch(ref.current), []);
  return <span ref={ref} className="kb-shine" aria-hidden="true"><i className="rays" /><i className="crest"><i /></i></span>;
}

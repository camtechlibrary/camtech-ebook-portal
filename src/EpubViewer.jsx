import React, { useEffect, useRef, useState } from 'react';
import { loadBook } from './bookCache.js';
import BookSearch, { norm } from './BookSearch.jsx';
import { unzipSync, strFromU8 } from 'fflate';
import { ChevronLeft, ChevronRight, Plus, Minus, RefreshCw } from 'lucide-react';

// In-site EPUB reader. The book is opened in this browser only: no download button.
// Each part of the book (one file of the EPUB "spine") is shown in a frame where the book's own scripts cannot run.
// "Page" = part number, so Resume and the reading timer work the same way as for PDFs.

const dirOf = (p) => (p.includes('/') ? p.slice(0, p.lastIndexOf('/') + 1) : '');
function resolvePath(base, rel) {
  const clean = decodeURIComponent(String(rel || '').split('#')[0].split('?')[0]);
  if (!clean) return '';
  const parts = (clean.startsWith('/') ? clean.slice(1) : dirOf(base) + clean).split('/');
  const out = [];
  for (const x of parts) { if (x === '..') out.pop(); else if (x && x !== '.') out.push(x); }
  return out.join('/');
}
const MIME = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml', css: 'text/css', ttf: 'font/ttf', otf: 'font/otf', woff: 'font/woff', woff2: 'font/woff2' };
const extOf = (p) => (p.match(/\.([a-z0-9]+)$/i) || [])[1]?.toLowerCase() || '';

// Read the EPUB: list of parts in reading order, labels from the table of contents, and the files
export function parseEpub(bytes) {
  const files = unzipSync(bytes);
  const text = (p) => (files[p] ? strFromU8(files[p]) : '');
  const container = new DOMParser().parseFromString(text('META-INF/container.xml'), 'application/xml');
  const opfPath = container.querySelector('rootfile')?.getAttribute('full-path');
  if (!opfPath || !files[opfPath]) throw new Error('This EPUB file is damaged (no package file).');
  const opf = new DOMParser().parseFromString(text(opfPath), 'application/xml');
  const manifest = {};
  opf.querySelectorAll('manifest > item').forEach((it) => {
    manifest[it.getAttribute('id')] = { href: resolvePath(opfPath, it.getAttribute('href')), type: it.getAttribute('media-type') || '', props: it.getAttribute('properties') || '' };
  });
  const spine = [...opf.querySelectorAll('spine > itemref')]
    .filter((r) => r.getAttribute('linear') !== 'no')
    .map((r) => manifest[r.getAttribute('idref')])
    .filter((m) => m && files[m.href] && /html|xml/i.test(m.type));
  if (!spine.length) throw new Error('This EPUB file has no readable pages.');
  // table of contents labels (EPUB 3 nav, or EPUB 2 NCX)
  const labels = {};
  const navItem = Object.values(manifest).find((m) => /\bnav\b/.test(m.props));
  if (navItem && files[navItem.href]) {
    const nav = new DOMParser().parseFromString(text(navItem.href), 'application/xhtml+xml');
    nav.querySelectorAll('a[href]').forEach((a) => { const p = resolvePath(navItem.href, a.getAttribute('href')); if (p && !labels[p]) labels[p] = a.textContent.trim().replace(/\s+/g, ' '); });
  }
  const ncxItem = Object.values(manifest).find((m) => /ncx/.test(m.type));
  if (ncxItem && files[ncxItem.href]) {
    const ncx = new DOMParser().parseFromString(text(ncxItem.href), 'application/xml');
    ncx.querySelectorAll('navPoint').forEach((np) => {
      const src = np.querySelector('content')?.getAttribute('src'); const label = np.querySelector('navLabel > text')?.textContent?.trim();
      const p = src && resolvePath(ncxItem.href, src); if (p && label && !labels[p]) labels[p] = label.replace(/\s+/g, ' ');
    });
  }
  const title = opf.querySelector('metadata > title, metadata > *|title')?.textContent?.trim() || '';
  return { files, spine: spine.map((m, i) => ({ href: m.href, label: labels[m.href] || `Part ${i + 1}` })), title };
}

// Make one part safe to show: no scripts, no outside resources, book images and styles from the EPUB itself
export function buildPart(epub, index, urlFor) {
  const { files, spine } = epub;
  const href = spine[index].href;
  const doc = new DOMParser().parseFromString(strFromU8(files[href]), /\.x?html?$/i.test(href) && !/\.xhtml$/i.test(href) ? 'text/html' : 'application/xhtml+xml');
  const root = doc.querySelector('parsererror') ? new DOMParser().parseFromString(strFromU8(files[href]), 'text/html') : doc;
  root.querySelectorAll('script, iframe, object, embed, form, base, meta[http-equiv]').forEach((n) => n.remove());
  root.querySelectorAll('*').forEach((el) => {
    for (const a of [...el.attributes]) if (/^on/i.test(a.name) || /^\s*javascript:/i.test(a.value)) el.removeAttribute(a.name);
  });
  const cssUrls = (css, base) => css.replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/g, (m, q, u) => (/^(data:|blob:)/.test(u) ? m : `url("${urlFor(resolvePath(base, u)) || ''}")`))
    .replace(/@import[^;]+;/g, '');
  const styles = [];
  root.querySelectorAll('link[rel~="stylesheet"][href]').forEach((l) => {
    const p = resolvePath(href, l.getAttribute('href'));
    if (files[p]) styles.push(cssUrls(strFromU8(files[p]), p));
    l.remove();
  });
  root.querySelectorAll('style').forEach((st) => { styles.push(cssUrls(st.textContent, href)); st.remove(); });
  root.querySelectorAll('[style]').forEach((el) => el.setAttribute('style', cssUrls(el.getAttribute('style'), href)));
  root.querySelectorAll('img[src], img[srcset], source, video, audio').forEach((el) => {
    el.removeAttribute('srcset');
    const src = el.getAttribute('src');
    if (!src) return;
    const u = /^data:/.test(src) ? src : urlFor(resolvePath(href, src));
    if (u) el.setAttribute('src', u); else el.removeAttribute('src');
  });
  root.querySelectorAll('image').forEach((el) => {       // pictures inside SVG
    const v = el.getAttribute('xlink:href') || el.getAttribute('href');
    const u = v && (/^data:/.test(v) ? v : urlFor(resolvePath(href, v)));
    el.removeAttribute('xlink:href'); el.removeAttribute('href');
    if (u) el.setAttribute('href', u);
  });
  const body = root.body || root.querySelector('body') || root.documentElement;
  return { styles, html: body ? body.innerHTML : '', href };
}

const READER_CSS = `
  html { background: #fff; }
  body { margin: 0 auto; padding: 28px 24px 80px; max-width: 46em; color: #111; line-height: 1.65; font-family: Georgia, 'Noto Serif Khmer', 'Khmer OS', serif; word-wrap: break-word; }
  img, svg, video { max-width: 100% !important; height: auto !important; }
  pre { white-space: pre-wrap; }
  a { color: #1d4ed8; }
  table { max-width: 100%; }
`;

export default function EpubViewer({ url, startPage = 1, goTo, onLive, onSave, onError }) {
  const frameRef = useRef(null);
  const epubRef = useRef(null);
  const blobs = useRef({});
  const cb = useRef({ onLive, onSave, onError });
  cb.current = { onLive, onSave, onError };
  const [parts, setParts] = useState([]);
  const [index, setIndex] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [loading, setLoading] = useState(true);
  const savedRef = useRef(0);
  const zoomRef = useRef(1);
  zoomRef.current = zoom;

  const queryRef = useRef('');
  const getText = async (n) => {
    const { files, spine } = epubRef.current;
    const d = new DOMParser().parseFromString(strFromU8(files[spine[n - 1].href]), 'text/html');
    d.querySelectorAll('script, style, title').forEach((x) => x.remove());
    return d.body?.textContent || '';
  };
  // go to the first place on this part that has the searched words
  const showHit = () => {
    const doc = frameRef.current?.contentDocument, q = queryRef.current;
    if (!doc?.body || !q) return;
    const w = doc.createTreeWalker(doc.body, 4);
    while (w.nextNode()) if (norm(w.currentNode.data).includes(q)) { const el = w.currentNode.parentElement; el.scrollIntoView({ block: 'center' }); el.style.backgroundColor = '#fde68a'; return; }
  };

  const urlFor = (path) => {
    const epub = epubRef.current;
    if (!path || !epub || !epub.files[path]) return '';
    if (!blobs.current[path]) blobs.current[path] = URL.createObjectURL(new Blob([epub.files[path]], { type: MIME[extOf(path)] || 'application/octet-stream' }));
    return blobs.current[path];
  };

  // ---- download and open the book (in this browser only) ----
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    (async () => {
      const epub = parseEpub(await loadBook(url));   // downloaded once, then kept in this browser
      if (cancelled) return;
      epubRef.current = epub;
      setParts(epub.spine.map((s) => s.label));
      setIndex(Math.min(Math.max(1, startPage), epub.spine.length) - 1);
      setLoading(false);
    })().catch((e) => { if (!cancelled) cb.current.onError?.(e); });
    const made = blobs.current;
    return () => { cancelled = true; Object.values(made).forEach((u) => URL.revokeObjectURL(u)); blobs.current = {}; };
  }, [url]);

  // ---- show the current part ----
  useEffect(() => {
    const epub = epubRef.current, frame = frameRef.current;
    if (!epub || !frame || loading) return undefined;
    const part = buildPart(epub, index, urlFor);
    frame.srcdoc = `<!doctype html><html><head><meta charset="utf-8"><style>${part.styles.join('\n')}</style><style>${READER_CSS} body { zoom: ${zoomRef.current}; }</style></head><body>${part.html}</body></html>`;
    const total = epub.spine.length;
    cb.current.onLive?.(index + 1, total);
    const t = setTimeout(() => { if (savedRef.current !== index + 1) { savedRef.current = index + 1; cb.current.onSave?.(index + 1, total); } }, 2500);
    return () => clearTimeout(t);
  }, [index, loading]);
  // text size changes without reloading the part (keeps the place)
  useEffect(() => { const b = frameRef.current?.contentDocument?.body; if (b) b.style.zoom = String(zoom); }, [zoom]);

  // reading activity inside the frame counts for the reading timer; links inside the book move between parts
  const onFrameLoad = () => {
    const win = frameRef.current?.contentWindow, doc = frameRef.current?.contentDocument;
    if (!win || !doc) return;
    if (doc.body?.childNodes.length) showHit();
    const ping = () => window.dispatchEvent(new Event('pointerdown'));
    ['scroll', 'wheel', 'keydown', 'pointerdown', 'touchstart', 'touchmove'].forEach((ev) => win.addEventListener(ev, ping, { passive: true }));
    const near = (e) => window.dispatchEvent(new MouseEvent('pointermove', { screenX: e.screenX || 0, screenY: e.screenY || 0 }));      // brings the bar back in full screen
    win.addEventListener('mousemove', near, { passive: true }); win.addEventListener('touchstart', () => window.dispatchEvent(new Event('touchstart')), { passive: true });
    win.addEventListener('keydown', (e) => { if (e.key === 'Escape') window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); });
    win.addEventListener('keydown', (e) => { if (e.key === 'ArrowRight') next(); if (e.key === 'ArrowLeft') prev(); });
    doc.addEventListener('click', (e) => {
      const a = e.target.closest && e.target.closest('a[href]');
      if (!a) return;
      e.preventDefault();
      const raw = a.getAttribute('href') || '';
      if (/^https?:/i.test(raw)) { window.open(raw, '_blank', 'noopener,noreferrer'); return; }
      const cur = epubRef.current.spine[index].href;
      const target = resolvePath(cur, raw), hash = raw.includes('#') ? raw.split('#')[1] : '';
      const i = epubRef.current.spine.findIndex((s) => s.href === target);
      if (i >= 0 && i !== index) setIndex(i);
      else if (hash) doc.getElementById(hash)?.scrollIntoView();
    });
  };

  const next = () => setIndex((i) => Math.min(parts.length - 1, i + 1));
  const prev = () => setIndex((i) => Math.max(0, i - 1));
  useEffect(() => { frameRef.current?.contentWindow?.scrollTo(0, 0); }, [index]);

  useEffect(() => { if (goTo && parts.length) setIndex(Math.min(parts.length, goTo.page) - 1); }, [goTo]);

  const btn = 'p-1.5 rounded-md bg-slate-800 hover:bg-slate-700 disabled:opacity-40';
  return (
    <div className="flex-1 flex flex-col min-h-0 bg-slate-950">
      <div className="reader-bar flex flex-wrap items-center justify-center gap-2 py-2 px-2 bg-slate-900 border-b border-slate-800 text-xs text-slate-300">
        <button onClick={prev} disabled={index === 0 || loading} className={btn} aria-label="Previous part"><ChevronLeft className="w-4 h-4" /></button>
        <select value={index} onChange={(e) => setIndex(Number(e.target.value))} disabled={loading} className="max-w-[55vw] sm:max-w-md bg-slate-950 border border-slate-700 rounded-md py-1 px-2 text-slate-100">
          {parts.map((label, i) => <option key={i} value={i}>{i + 1}. {label.slice(0, 80)}</option>)}
        </select>
        <span className="font-mono">/ {parts.length || '…'}</span>
        <button onClick={next} disabled={index >= parts.length - 1 || loading} className={btn} aria-label="Next part"><ChevronRight className="w-4 h-4" /></button>
        <span className="text-slate-600">|</span>
        <button onClick={() => setZoom((z) => Math.max(0.7, +(z - 0.1).toFixed(2)))} className={btn} aria-label="Smaller text"><Minus className="w-4 h-4" /></button>
        <span className="font-mono w-10 text-center">{Math.round(zoom * 100)}%</span>
        <button onClick={() => setZoom((z) => Math.min(2, +(z + 0.1).toFixed(2)))} className={btn} aria-label="Bigger text"><Plus className="w-4 h-4" /></button>
        <BookSearch total={parts.length} unit="Part" getText={getText} onQuery={(q) => { queryRef.current = q; }} onGo={(n) => { if (n - 1 === index) showHit(); else setIndex(n - 1); }} />
      </div>
      <div className="flex-1 relative min-h-0">
        {loading && <div className="absolute inset-0 flex items-center justify-center text-slate-400 text-sm gap-2"><RefreshCw className="w-4 h-4 animate-spin text-amber-400" /> Opening book...</div>}
        <iframe ref={frameRef} title="Book" sandbox="allow-same-origin" onLoad={onFrameLoad} className={`w-full h-full border-0 bg-white ${loading ? 'invisible' : ''}`} />
      </div>
      {!loading && parts.length > 1 && (
        <div className="flex items-center justify-between gap-3 px-3 py-2 bg-slate-900 border-t border-slate-800 text-xs">
          <button onClick={prev} disabled={index === 0} className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 inline-flex items-center gap-1"><ChevronLeft className="w-4 h-4" /> Previous</button>
          <span className="text-slate-400">Part {index + 1} of {parts.length}</span>
          <button onClick={next} disabled={index >= parts.length - 1} className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-[#020617] font-bold inline-flex items-center gap-1">Next <ChevronRight className="w-4 h-4" /></button>
        </div>
      )}
    </div>
  );
}

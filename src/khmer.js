import WORDS from './khmerWords.js';

// Khmer theme only: shows the site in Khmer. React keeps writing English; this file swaps the words on the page
// (text, hints and labels) as they appear, and puts the English back when another theme is chosen.
const exact = new Map(), rules = [];
for (const line of WORDS.trim().split('\n')) {
  const [en, km] = line.split(' ⇒ ');
  if (!/\{[n*]\}/.test(en)) { exact.set(en, km); continue; }
  const re = en.split(/(\{n\}|\{\*\})/).map((x) => (x === '{n}' ? '(\\d[\\d,]*)' : x === '{*}' ? '(.+?)' : x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))).join('');
  rules.push([new RegExp(`^${re}$`), km, en.replace(/\{[n*]\}/g, '').length]);
}
rules.sort((a, b) => b[2] - a[2]);                      // the most exact rule first
const MONTHS = { January: 'មករា', February: 'កុម្ភៈ', March: 'មីនា', April: 'មេសា', May: 'ឧសភា', June: 'មិថុនា', July: 'កក្កដា', August: 'សីហា', September: 'កញ្ញា', October: 'តុលា', November: 'វិច្ឆិកា', December: 'ធ្នូ' };
const SHORT = Object.fromEntries(Object.entries(MONTHS).map(([k, v]) => [k.slice(0, 3), v])); SHORT.Sept = MONTHS.September;
const DAYS = { Monday: 'ចន្ទ', Tuesday: 'អង្គារ', Wednesday: 'ពុធ', Thursday: 'ព្រហស្បតិ៍', Friday: 'សុក្រ', Saturday: 'សៅរ៍', Sunday: 'អាទិត្យ' };
const DATE = /^(?:([A-Z][a-z]+),? )?(\d{1,2}) ([A-Z][a-z]+)( \d{4})?$/;
const date = (s) => { const m = DATE.exec(s), mon = m && (MONTHS[m[3]] || SHORT[m[3]]); if (!mon) return null; const day = m[1] && (DAYS[m[1]] || DAYS[Object.keys(DAYS).find((d) => d.startsWith(m[1]))]); return m[1] && !day ? null : `${day ? `ថ្ងៃ${day} ` : ''}${m[2]} ${mon}${m[4] || ''}`; };

const memo = new Map();
function one(s) {                                       // one text without outer spaces; null = no Khmer for it
  if (exact.has(s)) return exact.get(s);
  const d = date(s); if (d) return d;
  for (const [re, km] of rules) { const m = re.exec(s); if (m) return km.replace(/\{(\d+)\}/g, (_, i) => one(m[i]) ?? m[i]); }
  if (s.includes(', ')) { const list = s.split(', '); if (list.every((x) => exact.has(x))) return list.map((x) => exact.get(x)).join(', '); }      // a list of subjects
  return null;
}
export function khmer(text) {
  if (!text || !/[A-Za-z]/.test(text)) return null;
  if (memo.has(text)) return memo.get(text);
  const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(text), k = one(m[2].replace(/\s+/g, ' ')), out = k == null ? null : m[1] + k + m[3];
  if (memo.size > 20000) memo.clear();
  memo.set(text, out); return out;
}

const SKIP = '[translate="no"], .textLayer, textarea, script, style, code, .code, .sit-bot', ATTRS = ['placeholder', 'title', 'aria-label'];
const texts = new Map(), attrs = new Map();             // what was changed: node -> [English, Khmer]
function doText(n) {
  const v = n.nodeValue, was = texts.get(n);
  if (was && was[1] === v) return;
  const k = khmer(v);
  if (k == null || n.parentElement?.closest(SKIP)) { texts.delete(n); return; }
  texts.set(n, [v, k]); n.nodeValue = k;
}
function doAttrs(el) {
  for (const a of ATTRS) {
    const v = el.getAttribute(a); if (!v) continue;
    const was = attrs.get(el)?.[a]; if (was && was[1] === v) continue;
    const k = khmer(v); if (k == null) continue;
    attrs.set(el, { ...attrs.get(el), [a]: [v, k] }); el.setAttribute(a, k);
  }
}
function walk(root) {
  if (root.nodeType === 3) { doText(root); return; }
  if (root.nodeType !== 1) return;
  doAttrs(root); root.querySelectorAll('[placeholder], [title], [aria-label]').forEach(doAttrs);
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), list = [];
  while (w.nextNode()) list.push(w.currentNode);
  list.forEach(doText);
}
function forget(root) { if (root.nodeType === 3) texts.delete(root); else if (root.nodeType === 1) { attrs.delete(root); if (texts.size) { const w = document.createTreeWalker(root, NodeFilter.SHOW_ALL); while (w.nextNode()) { texts.delete(w.currentNode); attrs.delete(w.currentNode); } } } }

let watcher = null;
const english = window.confirm.bind(window);            // questions in a browser window, line by line
const askKhmer = (m) => english(String(m).split('\n').map((l) => khmer(l) ?? l).join('\n'));
export function start() {
  if (watcher) return;
  document.documentElement.lang = 'km'; window.confirm = askKhmer;
  watcher = new MutationObserver((list) => {
    for (const r of list) {
      if (r.type === 'characterData') doText(r.target);
      else if (r.type === 'attributes') doAttrs(r.target);
      else { r.removedNodes.forEach((n) => !n.isConnected && forget(n)); r.addedNodes.forEach((n) => n.isConnected && walk(n)); }
    }
  });
  walk(document.body);
  watcher.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
}
export function stop() {
  if (!watcher) return;
  watcher.disconnect(); watcher = null;
  document.documentElement.lang = 'en'; window.confirm = english;
  texts.forEach(([en, km], n) => { if (n.nodeValue === km) n.nodeValue = en; });
  attrs.forEach((o, el) => Object.entries(o).forEach(([a, [en, km]]) => { if (el.getAttribute(a) === km) el.setAttribute(a, en); }));
  texts.clear(); attrs.clear();
}

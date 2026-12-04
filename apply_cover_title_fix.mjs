import fs from 'fs';

// 1. Inspect coverTools.js to reuse the exact pdfjs-dist setup in this repo
const coverTools = fs.existsSync('src/coverTools.js') ? fs.readFileSync('src/coverTools.js', 'utf8') : '';
const pdfImportLine = coverTools.split('\n').find(l => l.includes('pdfjs-dist')) || "import * as pdfjsLib from 'pdfjs-dist';";
const workerLine = coverTools.split('\n').find(l => l.includes('workerSrc')) || '';

// 2. Patch api/portal.mjs to add bulkSetMeta for saving resolved cover titles
let portal = fs.readFileSync('api/portal.mjs', 'utf8');
const setMetaAnchor = `      await log(me, 'Edited catalogue details', str(body.title, 120) || bookId);
      return res.json({ meta: Object.keys(clean).length ? clean : null });
    }`;

if (!portal.includes("action === 'bulkSetMeta'")) {
  if (!portal.includes(setMetaAnchor)) throw new Error('Could not locate setMeta in api/portal.mjs');
  const bulkMetaHandler = `${setMetaAnchor}

    if (action === 'bulkSetMeta') {
      if (!admin) return fail(403, 'Admins only.');
      const updates = Array.isArray(body.updates) ? body.updates.slice(0, 100) : [];
      if (!updates.length) return res.json({ saved: 0, meta: {} });
      const ids = updates.map((u) => str(u.bookId, 100)).filter(Boolean);
      const existingRaw = await redis('HMGET', 'meta', ...ids);
      const cmds = [];
      const savedMeta = {};
      updates.forEach((u, idx) => {
        const id = str(u.bookId, 100);
        const title = str(u.title, 200);
        if (!id || !title) return;
        let prev = {};
        try { if (existingRaw[idx]) prev = JSON.parse(existingRaw[idx]); } catch {}
        const next = { ...prev, title };
        if (str(u.author, 120) && !next.author) next.author = str(u.author, 120);
        savedMeta[id] = next;
        cmds.push(['HSET', 'meta', id, JSON.stringify(next)]);
      });
      if (cmds.length) await pipeline(cmds);
      return res.json({ saved: cmds.length, meta: savedMeta });
    }`;
  portal = portal.replace(setMetaAnchor, bulkMetaHandler);
  fs.writeFileSync('api/portal.mjs', portal);
  console.log('✅ Updated api/portal.mjs (added bulkSetMeta)');
}

// 3. Patch src/App.jsx to strip leading DOI/ISBN/numeric code prefixes automatically
let app = fs.readFileSync('src/App.jsx', 'utf8');
const guessCatAnchor = 'const guessCategory = (n) => {';
if (!app.includes('const cleanDriveTitle =')) {
  if (!app.includes(guessCatAnchor)) throw new Error('Could not locate guessCategory in src/App.jsx');
  const titleCleaner = `const cleanDriveTitle = (rawFileName) => {
  let base = String(rawFileName || '').replace(/\\.(pdf|epub)$/i, '').trim();
  const original = base.replace(/[_.-]+/g, ' ').replace(/\\s+/g, ' ').trim();
  base = base.replace(/^10[\\.\\s_-]\\d{4,5}[/\\.\\s_-][\\d\\.\\s_-]+/i, '');
  base = base.replace(/^[\\[\\(]?(?:978|979)[\\s_-]*\\d[\\d\\s_-]{8,16}[\\]\\)]?[\\s._:-]+/i, '');
  base = base.replace(/^(?:isbn|doi|id|book|doc|code|no)[\\s._:-]*[\\dXx-]{3,}[\\s._:-]+/i, '');
  base = base.replace(/^[\\[\\(]?\\d{5,}[\\]\\)]?[\\s._:-]+/, '');
  base = base.replace(/^[\\[\\(]\\d{1,6}[\\]\\)]\\s*/, '');
  const cleaned = base.replace(/[_.-]+/g, ' ').replace(/\\s+/g, ' ').trim();
  return /[a-zA-Z]{2,}/.test(cleaned) ? cleaned : original;
};
${guessCatAnchor}`;
  app = app.replace(guessCatAnchor, titleCleaner);
}

const rawTitleLine = "title: f.name.replace(/\\.(pdf|epub)$/i, '').replace(/[_.-]+/g, ' ').trim(),";
if (app.includes(rawTitleLine)) {
  app = app.replace(rawTitleLine, "title: cleanDriveTitle(f.name), rawFileName: f.name,");
}

// Pass driveKey and onBulkSaved to CatalogManager
if (app.includes('<CatalogManager') && !app.includes('driveKey={DRIVE_KEY}')) {
  app = app.replace(
    '<CatalogManager',
    '<CatalogManager driveKey={DRIVE_KEY} onBulkSaved={(savedMap) => setMeta((prev) => ({ ...prev, ...savedMap }))}'
  );
}
fs.writeFileSync('src/App.jsx', app);
console.log('✅ Updated src/App.jsx (auto-strips leading codes & passes driveKey to CatalogManager)');

// 4. Create src/titleExtractor.js to extract real book titles from Page 1 (cover) + Crossref/OpenLibrary
const titleExtractorCode = `${pdfImportLine}
${workerLine}

export function isCodeOnlyTitle(title) {
  const t = String(title || '').trim();
  if (!t) return true;
  const withoutLabels = t
    .replace(/\\b(?:isbn|doi|pdf|epub|vol|volume|ed|edition|no|id|book|doc|part|pt|ch|chapter|v\\d+)\\b/gi, '')
    .replace(/[^a-zA-Z]/g, '');
  return withoutLabels.length < 3 && /\\d{3,}/.test(t);
}

async function lookupExternalTitle(rawName) {
  const raw = String(rawName || '').replace(/\\.(pdf|epub)$/i, '');
  const doiMatch =
    raw.match(/(10\\.\\d{4,9}\\/[-._;()/:A-Z0-9]+)/i) ||
    raw.replace(/[\\s_]+/g, '/').match(/(10\\.\\d{4,9}\\/[^\\s]+)/i);
  if (doiMatch) {
    try {
      const res = await fetch(\`https://api.crossref.org/works/\${encodeURIComponent(doiMatch[1])}\`);
      if (res.ok) {
        const data = await res.json();
        const t = data?.message?.title?.[0];
        if (t && !isCodeOnlyTitle(t) && t.length > 3) return t.trim();
      }
    } catch {}
  }

  const digits = raw.replace(/[^0-9X]/gi, '');
  const isbnMatch = digits.match(/(97[89]\\d{10}|\\d{9}[\\dX])/i);
  if (isbnMatch) {
    try {
      const isbn = isbnMatch[1];
      const res = await fetch(\`https://openlibrary.org/api/books?bibkeys=ISBN:\${isbn}&format=json&jscmd=data\`);
      if (res.ok) {
        const data = await res.json();
        const t = data?.[\`ISBN:\${isbn}\`]?.title;
        if (t && !isCodeOnlyTitle(t) && t.length > 3) return t.trim();
      }
    } catch {}
  }
  return null;
}

async function extractPdfCoverPageTitle(url) {
  const loadingTask = pdfjsLib.getDocument({ url, rangeChunkSize: 65536, disableAutoFetch: true, disableStream: true });
  const pdf = await loadingTask.promise;
  try {
    // 1. Check embedded PDF Title metadata if valid
    const meta = await pdf.getMetadata().catch(() => null);
    const metaTitle = String(meta?.info?.Title || '').trim();
    if (
      metaTitle.length >= 4 &&
      metaTitle.length <= 160 &&
      !isCodeOnlyTitle(metaTitle) &&
      !/^(untitled|microsoft word|adobe|document|book|cover|page|doi|10\\.\\d+)/i.test(metaTitle)
    ) {
      return metaTitle.replace(/\\s+/g, ' ').trim();
    }

    // 2. Read Page 1 (the Cover Page) text items and pick the largest font-size title lines
    const page = await pdf.getPage(1);
    const textContent = await page.getTextContent();
    const skip = /^(https?:\\/\\/|www\\.|isbn|doi|copyright|all rights reserved|springer|elsevier|wiley|palgrave|cambridge university press|oxford university press|pearson|mcgraw|oreilly|o'reilly|apress|packt|manning|crc press|routledge|volume|vol\\.|edition|issn|printed in)/i;

    const items = (textContent.items || [])
      .map((it) => {
        const str = String(it.str || '').replace(/\\s+/g, ' ').trim();
        const fontSize = Math.abs(it.transform?.[0] || it.height || 0);
        const y = it.transform?.[5] || 0;
        return { str, fontSize, y };
      })
      .filter((it) => it.str.length >= 2 && /[a-zA-Z]{2,}/.test(it.str) && !skip.test(it.str));

    if (!items.length) return null;

    const maxFont = Math.max(...items.map((i) => i.fontSize));
    // Keep prominent cover text (>= 68% of the largest title font on the cover)
    const headlineItems = items.filter((i) => i.fontSize >= maxFont * 0.68);
    // Sort top-to-bottom on the cover page
    headlineItems.sort((a, b) => b.y - a.y);

    const joined = headlineItems
      .map((i) => i.str)
      .join(' ')
      .replace(/\\s+/g, ' ')
      .trim()
      .slice(0, 150);

    if (joined.length >= 4 && !isCodeOnlyTitle(joined)) return joined;
  } finally {
    await pdf.destroy().catch(() => {});
  }
  return null;
}

export async function resolveCoverTitle(book, driveKey) {
  const rawName = book.rawFileName || book.orig?.title || book.title;
  const fromApi = await lookupExternalTitle(rawName);
  if (fromApi) return fromApi;

  if (book.format === 'PDF' && book.driveFileId && driveKey) {
    const url = \`https://www.googleapis.com/drive/v3/files/\${book.driveFileId}?alt=media&key=\${driveKey}\`;
    const fromCover = await extractPdfCoverPageTitle(url).catch(() => null);
    if (fromCover) return fromCover;
  }
  return null;
}
`;
fs.writeFileSync('src/titleExtractor.js', titleExtractorCode);
console.log('✅ Created src/titleExtractor.js (Cover Page + DOI/ISBN title resolver)');

// 5. Patch src/CatalogManager.jsx to add "Auto-Extract Cover Titles" & code-only filter
let cm = fs.readFileSync('src/CatalogManager.jsx', 'utf8');
if (!cm.includes('isCodeOnlyTitle')) {
  cm = cm.replace(
    "import React, { useMemo, useState } from 'react';",
    "import React, { useMemo, useRef, useState } from 'react';\nimport { isCodeOnlyTitle, resolveCoverTitle } from './titleExtractor.js';"
  );
  cm = cm.replace(
    'export default function CatalogManager({ books, categories, cohorts, professors = [], onEditCategories, api, onSaved, flash }) {',
    'export default function CatalogManager({ books, categories, cohorts, professors = [], driveKey = "", onEditCategories, api, onSaved, onBulkSaved, flash }) {'
  );
  cm = cm.replace(
    'const [edit, setEdit] = useState(null);',
    `const [edit, setEdit] = useState(null);
  const [fixingTitles, setFixingTitles] = useState({ running: false, done: 0, total: 0, fixed: 0, current: '' });
  const stopFixRef = useRef(false);
  const codeOnlyBooks = useMemo(() => books.filter((b) => isCodeOnlyTitle(b.title)), [books]);

  const runCoverTitleFix = async () => {
    const todo = [...codeOnlyBooks];
    if (!todo.length) { flash?.('All books already have readable titles!'); return; }
    stopFixRef.current = false;
    setFixingTitles({ running: true, done: 0, total: todo.length, fixed: 0, current: '' });
    let idx = 0, done = 0, fixed = 0;
    const pendingBatch = [];

    const flushBatch = async () => {
      if (!pendingBatch.length) return;
      const chunk = pendingBatch.splice(0, pendingBatch.length);
      try {
        const res = await api('bulkSetMeta', { updates: chunk });
        if (res?.meta && onBulkSaved) onBulkSaved(res.meta);
      } catch {}
    };

    const worker = async () => {
      while (!stopFixRef.current) {
        const b = todo[idx++];
        if (!b) break;
        setFixingTitles((s) => ({ ...s, current: b.title }));
        const realTitle = await resolveCoverTitle(b, driveKey).catch(() => null);
        if (realTitle && !isCodeOnlyTitle(realTitle)) {
          fixed++;
          pendingBatch.push({ bookId: b.id, title: realTitle });
          if (pendingBatch.length >= 15) await flushBatch();
        }
        done++;
        setFixingTitles((s) => ({ ...s, done, fixed }));
      }
    };

    await Promise.all([worker(), worker(), worker()]);
    await flushBatch();
    setFixingTitles((s) => ({ ...s, running: false, current: '' }));
    flash?.(\`Updated \${fixed} book titles from their cover pages!\`);
  };`
  );

  // Add the Fix Cover Titles banner button next to Add / rename / remove categories
  cm = cm.replace(
    '{onEditCategories && <button onClick={onEditCategories} className="mt-3 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-semibold inline-flex items-center gap-1.5"><Tag className="w-3.5 h-3.5 text-amber-400" /> Add / rename / remove categories</button>}',
    `<div className="mt-3 flex flex-wrap items-center gap-2">
          {onEditCategories && <button onClick={onEditCategories} className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-semibold inline-flex items-center gap-1.5"><Tag className="w-3.5 h-3.5 text-amber-400" /> Add / rename / remove categories</button>}
          {!fixingTitles.running ? (
            <button onClick={runCoverTitleFix} className="px-3 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5">
              Fix Cover Titles ({codeOnlyBooks.length} code/number-only)
            </button>
          ) : (
            <button onClick={() => { stopFixRef.current = true; }} className="px-3 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold inline-flex items-center gap-1.5">
              Stop ({fixingTitles.done}/{fixingTitles.total} checked • {fixingTitles.fixed} fixed)
            </button>
          )}
        </div>
        {fixingTitles.running && (
          <p className="mt-2 text-xs text-amber-400 font-mono truncate">Reading cover page: {fixingTitles.current}</p>
        )}`
  );

  // Add filter option for code-only titles
  cm = cm.replace(
    '<option value="all">All books</option>',
    '<option value="all">All books</option><option value="codeonly">Number / code-only titles</option>'
  );
  cm = cm.replace(
    "flag === 'all' ||",
    "flag === 'all' || (flag === 'codeonly' && isCodeOnlyTitle(b.title)) ||"
  );

  fs.writeFileSync('src/CatalogManager.jsx', cm);
  console.log('✅ Updated src/CatalogManager.jsx (added Fix Cover Titles batch extractor)');
}

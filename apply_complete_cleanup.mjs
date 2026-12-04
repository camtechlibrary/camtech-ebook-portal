import fs from 'fs';
import path from 'path';

// 1. Upgrade src/titleExtractor.js (Crossref DOI + ISBN, OpenLibrary, Google Books, PDF Metadata + Pages 1-5)
const ct = fs.existsSync('src/coverTools.js') ? fs.readFileSync('src/coverTools.js', 'utf8') : '';
const workerImport = ct.split('\n').find((l) => l.trim().startsWith('import ') && l.includes('?url')) || '';

const extractorCode = workerImport + `

export function isCodeOnlyTitle(title) {
  const t = String(title || '').trim();
  if (!t) return true;
  const withoutLabels = t
    .replace(/\\b(?:isbn|doi|pdf|epub|vol|volume|ed|edition|no|id|book|doc|part|pt|ch|chapter|v\\d+)\\b/gi, '')
    .replace(/[^a-zA-Z]/g, '');
  return withoutLabels.length < 3 && /\\d{3,}/.test(t);
}

async function lookupExternalTitle(rawName) {
  const raw = String(rawName || '').replace(/\\.(pdf|epub)$/i, '').trim();
  const digits = raw.replace(/[^0-9X]/gi, '');

  const isbn13Match = digits.match(/(97[89]\\d{10})/);
  const isbn10Match = !isbn13Match ? raw.match(/(?:^|[^0-9])(\\d{9}[\\dX])(?:[^0-9]|$)/i) : null;
  const isbn = isbn13Match ? isbn13Match[1] : isbn10Match ? isbn10Match[1] : null;

  let doi = null;
  const standardDoi = raw.match(/(10\\.\\d{4,9}\\/[-._;()/:A-Z0-9]+)/i);
  if (standardDoi) {
    doi = standardDoi[1];
  } else {
    const mangledDoi = raw.match(/^10[\\.\\s_-](\\d{4,9})[%\\/\\s_-]+(.+)$/);
    if (mangledDoi) {
      const registrant = mangledDoi[1];
      let suffix = mangledDoi[2].trim();
      suffix = /^97[89][\\s_-]*\\d/.test(suffix)
        ? suffix.replace(/[\\s_]+/g, '-')
        : suffix.replace(/[\\s_]+/g, '/');
      doi = '10.' + registrant + '/' + suffix;
    }
  }

  if (doi) {
    try {
      const res = await fetch('https://api.crossref.org/works/' + encodeURIComponent(doi));
      if (res.ok) {
        const data = await res.json();
        const t = data?.message?.title?.[0];
        if (t && !isCodeOnlyTitle(t) && t.length > 3) return t.replace(/\\s+/g, ' ').trim();
      }
    } catch {}
  }

  if (isbn) {
    try {
      const res = await fetch('https://api.crossref.org/works?filter=isbn:' + isbn + '&rows=1');
      if (res.ok) {
        const data = await res.json();
        const t = data?.message?.items?.[0]?.title?.[0];
        if (t && !isCodeOnlyTitle(t) && t.length > 3) return t.replace(/\\s+/g, ' ').trim();
      }
    } catch {}

    try {
      const res = await fetch('https://openlibrary.org/api/books?bibkeys=ISBN:' + isbn + '&format=json&jscmd=data');
      if (res.ok) {
        const data = await res.json();
        const t = data?.['ISBN:' + isbn]?.title;
        if (t && !isCodeOnlyTitle(t) && t.length > 3) return t.replace(/\\s+/g, ' ').trim();
      }
    } catch {}

    try {
      const res = await fetch('https://www.googleapis.com/books/v1/volumes?q=isbn:' + isbn);
      if (res.ok) {
        const data = await res.json();
        const t = data?.items?.[0]?.volumeInfo?.title;
        if (t && !isCodeOnlyTitle(t) && t.length > 3) return t.replace(/\\s+/g, ' ').trim();
      }
    } catch {}
  }

  return null;
}

async function extractPdfCoverPageTitle(url) {
  const pdfjsLib = await import('pdfjs-dist');
  const workerVar = typeof workerUrl !== 'undefined' ? workerUrl : (typeof pdfWorker !== 'undefined' ? pdfWorker : null);
  if (workerVar && pdfjsLib.GlobalWorkerOptions) {
    pdfjsLib.GlobalWorkerOptions.workerSrc = workerVar;
  }

  let pdf;
  try {
    pdf = await pdfjsLib.getDocument({ url, rangeChunkSize: 65536, disableAutoFetch: true, disableStream: true }).promise;
  } catch {
    pdf = await pdfjsLib.getDocument(url).promise;
  }

  try {
    const meta = await pdf.getMetadata().catch(() => null);
    const metaTitle = String(meta?.info?.Title || '').trim();
    if (
      metaTitle.length >= 4 &&
      metaTitle.length <= 160 &&
      !isCodeOnlyTitle(metaTitle) &&
      !/^(untitled|microsoft word|adobe|document|book|cover|page|doi|10\\.\\d+|\\d+[-_\\s]*\\d+)/i.test(metaTitle)
    ) {
      return metaTitle.replace(/\\s+/g, ' ').trim();
    }

    const skip = /^(https?:\\/\\/|www\\.|isbn|doi|copyright|all rights reserved|springer|elsevier|wiley|palgrave|cambridge university press|oxford university press|pearson|mcgraw|oreilly|o'reilly|apress|packt|manning|crc press|routledge|volume|vol\\.|edition|issn|printed in|library of congress|editorial|preface|contents|table of contents|first published|british library)/i;
    const maxPages = Math.min(pdf.numPages || 1, 5);

    for (let pageNum = 1; pageNum <= maxPages; pageNum++) {
      const page = await pdf.getPage(pageNum);
      const textContent = await page.getTextContent();
      const items = (textContent.items || [])
        .map((it) => {
          const str = String(it.str || '').replace(/\\s+/g, ' ').trim();
          const fontSize = Math.abs(it.transform?.[0] || it.height || 0);
          const y = it.transform?.[5] || 0;
          return { str, fontSize, y };
        })
        .filter((it) => it.str.length >= 2 && /[a-zA-Z]{2,}/.test(it.str) && !skip.test(it.str));

      if (!items.length) continue;

      const maxFont = Math.max(...items.map((i) => i.fontSize));
      const headlineItems = items.filter((i) => i.fontSize >= maxFont * 0.65);
      headlineItems.sort((a, b) => b.y - a.y);

      const joined = headlineItems
        .map((i) => i.str)
        .join(' ')
        .replace(/\\s+/g, ' ')
        .trim()
        .slice(0, 150);

      if (joined.length >= 4 && !isCodeOnlyTitle(joined)) return joined;
    }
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
    const url = 'https://www.googleapis.com/drive/v3/files/' + book.driveFileId + '?alt=media&key=' + driveKey;
    const fromCover = await extractPdfCoverPageTitle(url).catch(() => null);
    if (fromCover) return fromCover;
  }
  return null;
}
`;
fs.writeFileSync('src/titleExtractor.js', extractorCode);
console.log('✅ Updated src/titleExtractor.js');

// 2. Patch src/App.jsx
let app = fs.readFileSync('src/App.jsx', 'utf8');

const exactCleaner = `const cleanDriveTitle = (rawFileName) => {
  let base = String(rawFileName || '').replace(/\\.(pdf|epub)$/i, '').trim();
  const original = base.replace(/[_.-]+/g, ' ').replace(/\\s+/g, ' ').trim();
  base = base.replace(/^10[\\.\\s_-]\\d{4,9}[%\\/\\.\\s_-]+[\\d%\\/\\.\\s_-]+(?=\\S)/i, '');
  base = base.replace(/^[\\[\\(]?(?:978|979)[\\s_-]*\\d[\\d\\s_-]{8,16}[\\]\\)]?[\\s._:-]+(?=\\S)/i, '');
  base = base.replace(/^(?:isbn|doi|id|book|doc|code|no)[\\s._:-]*[\\dXx-]{3,}[\\s._:-]+(?=\\S)/i, '');
  base = base.replace(/^(?:[\\[\\(]?\\d{5,}[\\]\\)]?[\\s._:-]+)+(?=\\S)/, '');
  base = base.replace(/^(?:0\\d{2,4}[\\s._:-]+)+(?=[a-zA-Z])/, '');
  base = base.replace(/^(?:[\\[\\(]\\d{1,6}[\\]\\)]\\s*)+(?=\\S)/, '');
  const cleaned = base.replace(/[_.-]+/g, ' ').replace(/\\s+/g, ' ').trim();
  return /[a-zA-Z]/.test(cleaned) ? cleaned : original;
};`;

const startIdx = app.indexOf('const cleanDriveTitle =');
const endIdx = app.indexOf('const guessCategory =');
if (startIdx !== -1 && endIdx !== -1) {
  app = app.slice(0, startIdx) + exactCleaner + '\n' + app.slice(endIdx);
  console.log('✅ Updated cleanDriveTitle in src/App.jsx');
}

// Hide "CamTech Academic Press" in merged books even if saved in Redis meta
app = app.replace(
  'author: b.author,',
  "author: b.author === 'CamTech Academic Press' ? '' : b.author,"
);

// Add visible progress banner for background cover-title resolution
if (!app.includes('titleSyncStatus')) {
  app = app.replace(
    'const autoTitleRanRef = useRef(false);',
    'const autoTitleRanRef = useRef(false);\n  const [titleSyncStatus, setTitleSyncStatus] = useState(null);'
  );
  app = app.replace(
    'autoTitleRanRef.current = true;\n    let cancelled = false;\n    (async () => {\n      let idx = 0;\n      const batch = [];',
    'autoTitleRanRef.current = true;\n    let cancelled = false;\n    setTitleSyncStatus({ done: 0, total: todo.length, fixed: 0 });\n    (async () => {\n      let idx = 0, done = 0, fixed = 0;\n      const batch = [];'
  );
  app = app.replace(
    'if (realTitle && !isCodeOnlyTitle(realTitle)) {\n            batch.push({ bookId: b.id, title: realTitle });\n            if (batch.length >= 10) await flush();\n          }',
    'if (realTitle && !isCodeOnlyTitle(realTitle)) {\n            fixed++;\n            batch.push({ bookId: b.id, title: realTitle });\n            if (batch.length >= 10) await flush();\n          }\n          done++;\n          if (!cancelled) setTitleSyncStatus({ done, total: todo.length, fixed });'
  );
  app = app.replace(
    'await Promise.all([worker(), worker(), worker()]);\n      await flush();',
    'await Promise.all([worker(), worker(), worker()]);\n      await flush();\n      if (!cancelled) setTitleSyncStatus(null);'
  );

  const hubBannerAnchor = 'CamTech Digital Library & Textbook Hub';
  if (app.includes(hubBannerAnchor)) {
    app = app.replace(
      hubBannerAnchor,
      'CamTech Digital Library & Textbook Hub\n          {titleSyncStatus && (\n            <div className="mt-2 inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-300 text-xs font-mono">\n              Resolving number-only book titles from covers: {titleSyncStatus.done}/{titleSyncStatus.total} ({titleSyncStatus.fixed} fixed)\n            </div>\n          )}'
    );
  }
}

fs.writeFileSync('src/App.jsx', app);

// 3. Remove "CamTech Academic Press" across all files in src/
for (const file of fs.readdirSync('src')) {
  const full = path.join('src', file);
cd ~/Downloads/camtech-ebook-portal-main && cat << 'EOF' > update_extractor.mjs
import fs from 'fs';
const ct = fs.existsSync('src/coverTools.js') ? fs.readFileSync('src/coverTools.js', 'utf8') : '';
const wImp = ct.split('\n').find((l) => l.trim().startsWith('import ') && l.includes('?url')) || '';
fs.writeFileSync('src/titleExtractor.js', `${wImp}
export function isCodeOnlyTitle(title) {
  const t = String(title || '').trim();
  if (!t) return true;
  const clean = t.replace(/\\b(?:isbn|doi|pdf|epub|vol|volume|ed|edition|no|id|book|doc|part|pt|ch|chapter|v\\d+)\\b/gi, '').replace(/[^a-zA-Z]/g, '');
  return clean.length < 3 && /\\d{3,}/.test(t);
}
async function lookupExternalTitle(rawName) {
  const raw = String(rawName || '').replace(/\\.(pdf|epub)$/i, '').trim();
  const digits = raw.replace(/[^0-9X]/gi, '');
  const isbn = (digits.match(/(97[89]\\d{10})/) || raw.match(/(?:^|[^0-9])(\\d{9}[\\dX])(?:[^0-9]|$)/i) || [])[1];
  let doi = (raw.match(/(10\\.\\d{4,9}\\/[-._;()/:A-Z0-9]+)/i) || [])[1];
  if (!doi) {
    const m = raw.match(/^10[\\.\\s_-](\\d{4,9})[%\\/\\s_-]+(.+)$/);
    if (m) doi = '10.' + m[1] + '/' + (/^97[89][\\s_-]*\\d/.test(m[2]) ? m[2].trim().replace(/[\\s_]+/g, '-') : m[2].trim().replace(/[\\s_]+/g, '/'));
  }
  const urls = [
    doi && 'https://api.crossref.org/works/' + encodeURIComponent(doi),
    isbn && 'https://api.crossref.org/works?filter=isbn:' + isbn + '&rows=1',
    isbn && 'https://openlibrary.org/api/books?bibkeys=ISBN:' + isbn + '&format=json&jscmd=data',
    isbn && 'https://www.googleapis.com/books/v1/volumes?q=isbn:' + isbn
  ].filter(Boolean);
  for (const u of urls) {
    try {
      const r = await fetch(u);
      if (!r.ok) continue;
      const d = await r.json();
      const t = d?.message?.title?.[0] || d?.message?.items?.[0]?.title?.[0] || d?.['ISBN:' + isbn]?.title || d?.items?.[0]?.volumeInfo?.title;
      if (t && !isCodeOnlyTitle(t) && t.length > 3) return t.replace(/\\s+/g, ' ').trim();
    } catch {}
  }
  return null;
}
async function extractPdfCoverPageTitle(url) {
  const pdfjsLib = await import('pdfjs-dist');
  const w = typeof workerUrl !== 'undefined' ? workerUrl : (typeof pdfWorker !== 'undefined' ? pdfWorker : null);
  if (w && pdfjsLib.GlobalWorkerOptions) pdfjsLib.GlobalWorkerOptions.workerSrc = w;
  let pdf;
  try { pdf = await pdfjsLib.getDocument({ url, rangeChunkSize: 65536, disableAutoFetch: true, disableStream: true }).promise; }
  catch { pdf = await pdfjsLib.getDocument(url).promise; }
  try {
    const meta = await pdf.getMetadata().catch(() => null);
    const mt = String(meta?.info?.Title || '').trim();
    if (mt.length >= 4 && mt.length <= 160 && !isCodeOnlyTitle(mt) && !/^(untitled|microsoft word|adobe|document|book|cover|page|doi|10\\.\\d+|\\d+[-_\\s]*\\d+)/i.test(mt)) return mt.replace(/\\s+/g, ' ').trim();
    const skip = /^(https?:\\/\\/|www\\.|isbn|doi|copyright|all rights reserved|springer|elsevier|wiley|palgrave|cambridge university press|oxford university press|pearson|mcgraw|oreilly|o'reilly|apress|packt|manning|crc press|routledge|volume|vol\\.|edition|issn|printed in|library of congress|editorial|preface|contents|table of contents|first published|british library)/i;
    for (let p = 1; p <= Math.min(pdf.numPages || 1, 5); p++) {
      const page = await pdf.getPage(p);
      const tc = await page.getTextContent();
      const items = (tc.items || []).map((it) => ({ str: String(it.str || '').replace(/\\s+/g, ' ').trim(), fs: Math.abs(it.transform?.[0] || it.height || 0), y: it.transform?.[5] || 0 })).filter((it) => it.str.length >= 2 && /[a-zA-Z]{2,}/.test(it.str) && !skip.test(it.str));
      if (!items.length) continue;
      const maxFs = Math.max(...items.map((i) => i.fs));
      const joined = items.filter((i) => i.fs >= maxFs * 0.65).sort((a, b) => b.y - a.y).map((i) => i.str).join(' ').replace(/\\s+/g, ' ').trim().slice(0, 150);
      if (joined.length >= 4 && !isCodeOnlyTitle(joined)) return joined;
    }
  } finally { await pdf.destroy().catch(() => {}); }
  return null;
}
export async function resolveCoverTitle(book, driveKey) {
  const fromApi = await lookupExternalTitle(book.rawFileName || book.orig?.title || book.title);
  if (fromApi) return fromApi;
  if (book.format === 'PDF' && book.driveFileId && driveKey) return await extractPdfCoverPageTitle('https://www.googleapis.com/drive/v3/files/' + book.driveFileId + '?alt=media&key=' + driveKey).catch(() => null);
  return null;
}
`);
console.log('✅ Step 1 complete');

import fs from 'fs';

// 1. Upgrade src/titleExtractor.js (Crossref ISBN filter + Pages 1-3 text extraction + full PDF fallback)
const ct = fs.existsSync('src/coverTools.js') ? fs.readFileSync('src/coverTools.js', 'utf8') : '';
const workerImport = ct.split('\n').find((l) => l.trim().startsWith('import ') && l.includes('?url')) || '';

const extractorCode = `${workerImport}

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
      if (/^97[89][\\s_-]*\\d/.test(suffix)) {
        suffix = suffix.replace(/[\\s_]+/g, '-');
      } else {
        suffix = suffix.replace(/[\\s_]+/g, '/');
      }
      doi = \`10.\${registrant}/\${suffix}\`;
    }
  }

  // 1. Crossref by DOI
  if (doi) {
    try {
      const res = await fetch(\`https://api.crossref.org/works/\${encodeURIComponent(doi)}\`);
      if (res.ok) {
        const data = await res.json();
        const t = data?.message?.title?.[0];
        if (t && !isCodeOnlyTitle(t) && t.length > 3) return t.replace(/\\s+/g, ' ').trim();
      }
    } catch {}
  }

  // 2. Crossref by ISBN filter (catches Springer/Elsevier books even without 10.1007 prefix)
  if (isbn) {
    try {
      const res = await fetch(\`https://api.crossref.org/works?filter=isbn:\${isbn}&rows=1\`);
      if (res.ok) {
        const data = await res.json();
        const t = data?.message?.items?.[0]?.title?.[0];
        if (t && !isCodeOnlyTitle(t) && t.length > 3) return t.replace(/\\s+/g, ' ').trim();
      }
    } catch {}

    // 3. OpenLibrary by ISBN
    try {
      const res = await fetch(\`https://openlibrary.org/api/books?bibkeys=ISBN:\${isbn}&format=json&jscmd=data\`);
      if (res.ok) {
        const data = await res.json();
        const t = data?.[\`ISBN:\${isbn}\`]?.title;
        if (t && !isCodeOnlyTitle(t) && t.length > 3) return t.replace(/\\s+/g, ' ').trim();
      }
    } catch {}

    // 4. Google Books by ISBN
    try {
      const res = await fetch(\`https://www.googleapis.com/books/v1/volumes?q=isbn:\${isbn}\`);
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

    const skip = /^(https?:\\/\\/|www\\.|isbn|doi|copyright|all rights reserved|springer|elsevier|wiley|palgrave|cambridge university press|oxford university press|pearson|mcgraw|oreilly|o'reilly|apress|packt|manning|crc press|routledge|volume|vol\\.|edition|issn|printed in|library of congress|editorial|preface|contents|table of contents)/i;
    const maxPages = Math.min(pdf.numPages || 1, 3);

    // Check Page 1 (cover), then Page 2 & Page 3 (inside title page if Page 1 is an image-only cover)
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
    const url = \`https://www.googleapis.com/drive/v3/files/\${book.driveFileId}?alt=media&key=\${driveKey}\`;
    const fromCover = await extractPdfCoverPageTitle(url).catch(() => null);
    if (fromCover) return fromCover;
  }
  return null;
}
`;
fs.writeFileSync('src/titleExtractor.js', extractorCode);
console.log('✅ Updated src/titleExtractor.js (Crossref ISBN filter + Pages 1-3 cover/title-page scan)');

// 2. Patch src/App.jsx:
//    a) Fix cleanDriveTitle for titles starting with "A ", "5G", "2020", "2050", etc. after 5+ digit IDs
//    b) Remove "CamTech Academic Press" default author
let app = fs.readFileSync('src/App.jsx', 'utf8');

const exactCleaner = `const cleanDriveTitle = (rawFileName) => {
  let base = String(rawFileName || '').replace(/\\.(pdf|epub)$/i, '').trim();
  const original = base.replace(/[_.-]+/g, ' ').replace(/\\s+/g, ' ').trim();
  // Strip leading DOI prefix when followed by title text
  base = base.replace(/^10[\\.\\s_-]\\d{4,9}[%\\/\\.\\s_-]+[\\d%\\/\\.\\s_-]+(?=\\S)/i, '');
  // Strip leading ISBN-13 (978/979...) followed by separator and remaining title
  base = base.replace(/^[\\[\\(]?(?:978|979)[\\s_-]*\\d[\\d\\s_-]{8,16}[\\]\\)]?[\\s._:-]+(?=\\S)/i, '');
  // Strip explicit code/id labels (e.g. ISBN_1234_Title, ID-123-Title)
  base = base.replace(/^(?:isbn|doi|id|book|doc|code|no)[\\s._:-]*[\\dXx-]{3,}[\\s._:-]+(?=\\S)/i, '');
  // Strip ONE OR MORE consecutive 5+ digit catalog/ID numbers at the start (e.g. "2167875895 10040 5G..." or "2167875895 10120 A Buddha...")
  base = base.replace(/^(?:[\\[\\(]?\\d{5,}[\\]\\)]?[\\s._:-]+)+(?=\\S)/, '');
  // Strip leading-zero 3-4 digit codes (e.g. "0123 Title") without touching 100, 1000, 1984, 2020, 2050
  base = base.replace(/^(?:0\\d{2,4}[\\s._:-]+)+(?=[a-zA-Z])/, '');
  // Strip bracketed numbers [123] Title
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

// Remove "CamTech Academic Press" across the entire codebase
app = app.replace(/['"]CamTech Academic Press['"]/g, "''");
fs.writeFileSync('src/App.jsx', app);
console.log('✅ Removed CamTech Academic Press from src/App.jsx');

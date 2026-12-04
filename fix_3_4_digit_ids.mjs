import fs from 'fs';

let app = fs.readFileSync('src/App.jsx', 'utf8');

// 1. Strip 3- and 4-digit catalog IDs (985, 986, 9836, 9838...) while preserving years (1900-2099) & quantity titles (100, 1000, 125 Problems...)
const newCleaner = `const cleanDriveTitle = (rawFileName) => {
  let base = String(rawFileName || '').replace(/\\.(pdf|epub)$/i, '').trim();
  const original = base.replace(/[_.-]+/g, ' ').replace(/\\s+/g, ' ').trim();
  base = base.replace(/^10[\\.\\s_-]\\d{4,9}[%\\/\\.\\s_-]+[\\d%\\/\\.\\s_-]+(?=\\S)/i, '');
  base = base.replace(/^[\\[\\(]?(?:978|979)[\\s_-]*\\d[\\d\\s_-]{8,16}[\\]\\)]?[\\s._:-]+(?=\\S)/i, '');
  base = base.replace(/^(?:isbn|doi|id|book|doc|code|no)[\\s._:-]*[\\dXx-]{3,}[\\s._:-]+(?=\\S)/i, '');
  base = base.replace(/^(?:[\\[\\(]\\d{1,6}[\\]\\)]\\s*)+(?=\\S)/, '');
  while (true) {
    const m = base.match(/^(\\d+)[\\s._:-]+(?=\\S)/);
    if (!m) break;
    const numStr = m[1];
    const num = Number(numStr);
    const rest = base.slice(m[0].length);
    const isLeadingZero = numStr.length > 1 && numStr.startsWith('0');
    const is5Plus = numStr.length >= 5;
    const isYear = num >= 1900 && num <= 2099;
    const isQtyWord = /^(?:problems|tips|tricks|ways|rules|steps|days|ideas|projects|questions|puzzles|exercises|examples|facts|things|lessons|secrets|mistakes|words|models)\\b/i.test(rest);
    const is3or4Id = (numStr.length === 3 || numStr.length === 4) && !isYear && num !== 100 && num !== 1000 && !isQtyWord;
    if ((isLeadingZero || is5Plus || is3or4Id) && /[a-zA-Z]/.test(rest)) {
      base = rest;
      continue;
    }
    break;
  }
  const cleaned = base.replace(/[_.-]+/g, ' ').replace(/\\s+/g, ' ').trim();
  return /[a-zA-Z]/.test(cleaned) ? cleaned : original;
};`;

const s = app.indexOf('const cleanDriveTitle =');
const e = app.indexOf('const guessCategory =');
if (s !== -1 && e !== -1) {
  app = app.slice(0, s) + newCleaner + '\n' + app.slice(e);
  console.log('✅ Updated cleanDriveTitle to strip 3-4 digit catalog IDs');
}

// 2. Also fetch originalFilename & description from Google Drive for number-only files (16336, 100037790553, etc.)
app = app.replace(
  "fields: 'nextPageToken,files(id,name,mimeType,size,thumbnailLink,createdTime)'",
  "fields: 'nextPageToken,files(id,name,mimeType,size,thumbnailLink,createdTime,description,originalFilename)'"
);
app = app.replace(
  'title: cleanDriveTitle(f.name), rawFileName: f.name,',
  'title: (() => { const t = cleanDriveTitle(f.name); if (!isCodeOnlyTitle(t)) return t; const alt = cleanDriveTitle(f.originalFilename || f.description || ""); return !isCodeOnlyTitle(alt) ? alt : t; })(), rawFileName: f.originalFilename || f.name,'
);

// 3. Show live progress pill while Admin background worker resolves remaining number-only PDFs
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
  app = app.replace(
    'CamTech Digital Library & Textbook Hub',
    'CamTech Digital Library & Textbook Hub\n          {titleSyncStatus && (\n            <div className="mt-2 inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-300 text-xs font-mono">\n              Resolving number-only titles: {titleSyncStatus.done}/{titleSyncStatus.total} ({titleSyncStatus.fixed} fixed)\n            </div>\n          )}'
  );
}

fs.writeFileSync('src/App.jsx', app);
console.log('✅ Updated src/App.jsx');

import fs from 'fs';

let app = fs.readFileSync('src/App.jsx', 'utf8');

// 1. Ensure isCodeOnlyTitle and resolveCoverTitle are imported in src/App.jsx
if (!app.includes('./titleExtractor.js')) {
  app = app.replace(
    "import CategoryManager from './CategoryManager.jsx';",
    "import CategoryManager from './CategoryManager.jsx';\nimport { isCodeOnlyTitle, resolveCoverTitle } from './titleExtractor.js';"
  );
}

// 2. Upgrade cleanDriveTitle to strip ANY chain of 1, 2, or 3+ leading numeric IDs (e.g. "2167875895 10000 Managing Distributed...")
const multiPrefixCleaner = `const cleanDriveTitle = (rawFileName) => {
  let base = String(rawFileName || '').replace(/\\.(pdf|epub)$/i, '').trim();
  const original = base.replace(/[_.-]+/g, ' ').replace(/\\s+/g, ' ').trim();
  // Strip leading DOI prefix when followed by title words
  base = base.replace(/^10[\\.\\s_-]\\d{4,9}[%\\/\\.\\s_-]+[\\d%\\/\\.\\s_-]+(?=[a-zA-Z]{3,})/i, '');
  // Strip leading ISBN-13 (978/979...) followed by separator and title words
  base = base.replace(/^[\\[\\(]?(?:978|979)[\\s_-]*\\d[\\d\\s_-]{8,16}[\\]\\)]?[\\s._:-]+(?=[a-zA-Z]{2,})/i, '');
  // Strip explicit code/id labels (e.g. ISBN_1234_Title, ID-123-Title)
  base = base.replace(/^(?:isbn|doi|id|book|doc|code|no)[\\s._:-]*[\\dXx-]{3,}[\\s._:-]+(?=[a-zA-Z]{2,})/i, '');
  // Strip ONE OR MORE consecutive 5+ digit catalog/ID numbers at the start (e.g. "2167875895 10000 Managing..." -> "Managing...")
  base = base.replace(/^(?:[\\[\\(]?\\d{5,}[\\]\\)]?[\\s._:-]+)+(?=[a-zA-Z]{2,})/, '');
  // Strip leading-zero or separator-delimited 3-4 digit codes (e.g. "0123 Title" or "1004_Title"), preserving "1000 Useful Words"
  base = base.replace(/^(?:(?:0\\d{2,4}|\\d{3,4}[_-])[\\s._:-]*)+(?=[a-zA-Z]{2,})/, '');
  // Strip bracketed numbers [123] Title
  base = base.replace(/^(?:[\\[\\(]\\d{1,6}[\\]\\)]\\s*)+(?=[a-zA-Z]{2,})/, '');
  const cleaned = base.replace(/[_.-]+/g, ' ').replace(/\\s+/g, ' ').trim();
  return /[a-zA-Z]{2,}/.test(cleaned) ? cleaned : original;
};`;

const startIdx = app.indexOf('const cleanDriveTitle =');
const endIdx = app.indexOf('const guessCategory =');
if (startIdx !== -1 && endIdx !== -1) {
  app = app.slice(0, startIdx) + multiPrefixCleaner + '\n' + app.slice(endIdx);
  console.log('✅ Updated cleanDriveTitle to strip multi-number prefixes (e.g. 2167875895 10000 ...)');
}

// 3. Auto-resolve number-only books in the background whenever an Admin views the catalog
const metaSetterMatch = app.match(/const\s*\[\s*meta\s*,\s*(set[A-Za-z0-9_]+)\s*\]/);
const setMetaName = metaSetterMatch ? metaSetterMatch[1] : null;
const loadCoversAnchor = '  const runCoverGen = async () => {';

if (setMetaName && app.includes(loadCoversAnchor) && !app.includes('autoTitleRanRef')) {
  const autoResolverEffect = `  const autoTitleRanRef = useRef(false);
  useEffect(() => {
    if (!isAdmin || !DRIVE_KEY || !books.length || autoTitleRanRef.current) return;
    const todo = books.filter((b) => isCodeOnlyTitle(b.title));
    if (!todo.length) return;
    autoTitleRanRef.current = true;
    let cancelled = false;
    (async () => {
      let idx = 0;
      const batch = [];
      const flush = async () => {
        if (!batch.length) return;
        const chunk = batch.splice(0, batch.length);
        try {
          const res = await api('bulkSetMeta', { updates: chunk });
          if (res?.meta) ${setMetaName}((prev) => ({ ...prev, ...res.meta }));
        } catch {}
      };
      const worker = async () => {
        while (!cancelled) {
          const b = todo[idx++];
          if (!b) break;
          const realTitle = await resolveCoverTitle(b, DRIVE_KEY).catch(() => null);
          if (realTitle && !isCodeOnlyTitle(realTitle)) {
            batch.push({ bookId: b.id, title: realTitle });
            if (batch.length >= 10) await flush();
          }
        }
      };
      await Promise.all([worker(), worker(), worker()]);
      await flush();
    })();
    return () => { cancelled = true; };
  }, [isAdmin, books]);

${loadCoversAnchor}`;
  app = app.replace(loadCoversAnchor, autoResolverEffect);
  console.log('✅ Added automatic background cover-title resolver for Admin sessions');
}

fs.writeFileSync('src/App.jsx', app);

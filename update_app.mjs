import fs from 'fs';
let app = fs.readFileSync('src/App.jsx', 'utf8');
const cleaner = `const cleanDriveTitle = (rawFileName) => {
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
const s = app.indexOf('const cleanDriveTitle ='), e = app.indexOf('const guessCategory =');
if (s !== -1 && e !== -1) app = app.slice(0, s) + cleaner + '\n' + app.slice(e);
app = app.replace(/['"]CamTech Academic Press['"]/g, "''");
app = app.replace('author: b.author,', "author: b.author === 'CamTech Academic Press' ? '' : b.author,");
fs.writeFileSync('src/App.jsx', app);
for (const f of fs.readdirSync('src')) {
  const p = 'src/' + f;
  if (fs.statSync(p).isFile() && /\.(js|jsx)$/.test(f)) {
    const c = fs.readFileSync(p, 'utf8');
    if (c.includes('CamTech Academic Press')) fs.writeFileSync(p, c.replace(/['"]CamTech Academic Press['"]/g, "''"));
  }
}
console.log('✅ Step 2 complete');

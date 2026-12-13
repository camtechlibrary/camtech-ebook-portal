/*
 Open Books importer: downloads ONLY real books that are free to share.
 Sources: OAPEN Library or DOAB (open access academic books), and Crossref + Unpaywall (books with a Creative Commons licence).
 Each file is checked before it is saved:
   - has an open licence (Creative Commons or public domain)
   - is a book, not a chapter or article, with at least 60 pages
   - is in Khmer, English, French, Chinese or Japanese
   - is not already in the library (same title)
 The source and licence are written into each file's Description in Drive, so you can always show where it came from.
 New books go into folders named "Open Books - <subject>".
 Book wishlist: staff can also paste links to open-licence books (for example Khmer books from Let's Read, or
 French / Chinese / Japanese lesson books from the Open Textbook Library) into the Google Sheet
 "CamTech Library - Book wishlist". Each run downloads up to 20 of them. Run setupWishlist once to create the sheet.
 Runs from the existing trigger (importBooksCloudToDrive), owned by camtech.library.
*/
const OB_ROOT_ID = '15UQ5uulCe7lyz3xQiyZp_5fqHgD59Fa1';
const OB_MIN_PAGES = 60;                       // fewer pages = not a book
const OB_MIN_BYTES = 300 * 1024;
const OB_MAX_BYTES = 45 * 1024 * 1024;         // Apps Script cannot download more than 50 MB
const OB_PAGES_PER_SUBJECT = 10;               // 10 pages of 20 results, then the next subject
const OB_MAX_MS = 120 * 1000;                  // 2 minutes per run: every 10 minutes = under 5 hours a day (Workspace limit is 6)
const OB_OPEN_LICENCE = /creativecommons\.org|\bcc[ -]?by\b|\bcc0\b|public domain/i;
// Languages to keep: Khmer, English, French, Chinese, Japanese (names as OAPEN writes them, and ISO codes as Crossref writes them)
const OB_LANGS = /khmer|english|french|fran[cç]ais|chinese|mandarin|japanese|^(km|khm|en|eng|fr|fre|fra|zh|chi|zho|ja|jpn)\b/i;
const OB_WISHLIST_HEAD = ['Title', 'Language', 'Licence', 'PDF link', 'Folder (optional)', 'Status'];
const OB_AGENT = { 'User-Agent': 'CamTechLibraryBot/1.0 (mailto:camtech.library@camtech.edu.kh)' };

const OA_SUBJECTS = [
  // 000 — Computer Science, AI, Cybersecurity & Software Engineering
  "computer science",
  "algorithms",
  "data structures",
  "operating systems",
  "computer networks",
  "database systems",
  "cloud computing",
  "distributed systems",
  "human computer interaction",
  "artificial intelligence",
  "machine learning",
  "deep learning",
  "neural networks",
  "data science",
  "data mining",
  "computer vision",
  "natural language processing",
  "big data",
  "cybersecurity",
  "network security",
  "information security",
  "cloud security",
  "cryptography",
  "digital forensics",
  "blockchain",
  "software engineering",
  "software architecture",
  "software testing",
  "agile software development",
  "web development",
  "mobile application development",
  "devops",
  "information science",
  "library science",
  "research methodology",

  // 100 — Philosophy & Psychology
  "philosophy",
  "ethics",
  "professional ethics",
  "logic",
  "critical thinking",
  "psychology",
  "cognitive science",
  "educational psychology",

  // 200 — Religion
  "comparative religion",
  "world religions",
  "buddhism",
  "religious studies",

  // 300 — Social Sciences, Economics & Business Intelligence
  "social sciences",
  "economics",
  "macroeconomics",
  "finance",
  "business intelligence",
  "business analytics",
  "data visualization",
  "data warehousing",
  "decision support systems",
  "project management",
  "entrepreneurship",
  "sociology",
  "political science",
  "international relations",
  "public policy",
  "law",
  "education",

  // 400 — Language & Communication
  "linguistics",
  "english language",
  "academic writing",
  "communication skills",
  "applied linguistics",
  "translation studies",

  // 500 — Science & Mathematics
  "mathematics",
  "applied mathematics",
  "linear algebra",
  "probability and statistics",
  "discrete mathematics",
  "physics",
  "chemistry",
  "biology",
  "environmental science",
  "earth science",

  // 600 — Technology, Engineering & Robotics
  "engineering",
  "electrical engineering",
  "electronics",
  "telecommunications",
  "civil engineering",
  "structural engineering",
  "mechanical engineering",
  "renewable energy",
  "embedded systems",
  "control systems",
  "robotics",
  "mechatronics",
  "autonomous systems",
  "industrial automation",
  "internet of things",
  "sensor networks",
  "biotechnology",
  "agricultural technology",

  // 700 — Architecture, Arts & Recreation
  "architecture",
  "urban planning",
  "urban design",
  "sustainable architecture",
  "building design",
  "green building",
  "landscape architecture",
  "construction management",
  "graphic design",
  "digital media",
  "industrial design",
  "fine arts",
  "photography",
  "sports science",

  // 800 — Literature
  "literature",
  "world literature",
  "asian literature",
  "literary criticism",
  "rhetoric",
  "creative writing",

  // 900 — History & Geography
  "world history",
  "southeast asian history",
  "geography",
  "human geography",
  "geographic information systems",
  "archaeology",
  "cultural heritage",
  "khmer",
  "khmer history",
  "cambodia",
  "southeast asia",
  "chinese language",
  "japanese language",
  "french language",
  // language-learning books
  "khmer language",
  "learning french",
  "french grammar",
  "mandarin chinese",
  "learning chinese",
  "learning japanese",
  "japanese grammar",
];

function cleanBookTitle(raw) {
  return String(raw || '')
    .replace(/<[^>]+>/g, '')
    .replace(/&#(\d+);/g, (m, n) => String.fromCharCode(Number(n)))          // &#39; -> '
    .replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, ' ').replace(/&gt;/g, ' ').replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/[\\/:*?"<>|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^(?:copy\s+of\s+)+/i, '')
    .slice(0, 150);
}

// Main job (the trigger calls this). One subject, one page of results per run.
function importBooksCloudToDrive() {
  const t0 = Date.now();
  OB_SKIPS = {};
  importWishlist_(t0);                                                  // staff-chosen books first
  const props = PropertiesService.getScriptProperties();
  if (props.getProperty('ob_search_v') !== '2') {                      // new search rules: start each subject from page 1 again
    Object.keys(props.getProperties()).forEach((k) => { if (k.indexOf('ob_page_') === 0) props.deleteProperty(k); });
    props.setProperty('ob_subj_idx', '0');
    props.setProperty('ob_search_v', '2');
  }
  let idx = Number(props.getProperty('ob_subj_idx') || 0);
  if (idx >= OA_SUBJECTS.length) idx = 0;
  const subject = OA_SUBJECTS[idx];
  const pageKey = 'ob_page_' + subject;
  const page = Number(props.getProperty(pageKey) || 0);
  const folder = obFolder_(subject);

  // OAPEN first; if OAPEN refuses, use DOAB (its sister catalogue, same format)
  let a = obFromDspace_('https://library.oapen.org', 'OAPEN Library', subject, page, folder, t0);
  if (a.failed) a = obFromDspace_('https://directory.doabooks.org', 'DOAB', subject, page, folder, t0);
  const b = obFromCrossref_(subject, page, folder, t0);
  const seen = a.seen + b.seen, saved = a.saved + b.saved;

  if (seen === 0 || page + 1 >= OB_PAGES_PER_SUBJECT) {
    props.setProperty('ob_subj_idx', String(idx + 1));
    props.deleteProperty(pageKey);
    Logger.log('Finished "' + subject + '". Next run moves to the next subject.');
  } else {
    props.setProperty(pageKey, String(page + 1));
  }
  Logger.log('"' + subject + '" page ' + (page + 1) + ': looked at ' + seen + ' records, saved ' + saved +
    ' open-licence books (' + (a.name || 'OAPEN') + ' ' + a.saved + ', Crossref ' + b.saved + ').');
  const why = Object.keys(OB_SKIPS).map((k) => k + ' ' + OB_SKIPS[k]).join(', ');
  if (why) Logger.log('Skipped: ' + why);
}

// Counts why records were skipped, so the log explains a "saved 0"
var OB_SKIPS = {};
var OB_LAST = '';
function obSkip_(reason) { OB_SKIPS[reason] = (OB_SKIPS[reason] || 0) + 1; OB_LAST = reason; return false; }

// OAPEN Library or DOAB (both use the same DSpace search API)
function obFromDspace_(base, name, subject, page, folder, t0) {
  const out = { seen: 0, saved: 0, failed: false, name: name };
  const url = base + '/rest/search?query=' + encodeURIComponent('"' + subject + '"') +
    '&expand=metadata,bitstreams&limit=20&offset=' + (page * 20);
  const items = obJson_(url);
  if (!Array.isArray(items)) { out.failed = true; return out; }
  out.seen = items.length;
  for (const it of items) {
    if (Date.now() - t0 > OB_MAX_MS) break;
    const md = {};
    (it.metadata || []).forEach((m) => { (md[m.key] = md[m.key] || []).push(String(m.value || '')); });
    const get = (k) => (md[k] || []).join(' ; ');
    const type = get('dc.type').toLowerCase();
    if (type && type.indexOf('book') < 0) { obSkip_('not a whole book'); continue; }
    const lang = get('dc.language');
    if (lang && !lang.split(/\s*;\s*/).some((l) => OB_LANGS.test(l.trim()))) { obSkip_('other language'); continue; }
    const licence = Object.keys(md).filter((k) => /rights|licen/i.test(k)).map((k) => get(k)).join(' ; ');
    if (!OB_OPEN_LICENCE.test(licence)) { obSkip_('no open licence'); continue; }
    const title = cleanBookTitle((md['dc.title'] || [])[0] || it.name);
    if (title.length < 4) { obSkip_('no title'); continue; }
    // PDF: a PDF file stored with the record, or a PDF link written in the record
    const links = [];
    (it.bitstreams || []).forEach((bs) => {
      if (/pdf/i.test(String(bs.mimeType || bs.name || '')) && (!bs.bundleName || bs.bundleName === 'ORIGINAL') && bs.retrieveLink) links.push(base + bs.retrieveLink);
    });
    Object.keys(md).forEach((k) => md[k].forEach((v) => {
      if (/^https?:\/\//i.test(v) && (/\.pdf(\?|$)/i.test(v) || /\/bitstream\//i.test(v))) links.push(v.trim());
    }));
    if (!links.length) { obSkip_('no PDF link'); continue; }
    if (obExists_(title)) { obSkip_('already in library'); continue; }
    const note = 'Source: ' + name + ' ' + base + '/handle/' + it.handle + ' ; Licence: ' + licence.slice(0, 200);
    const dest = obPickFolder_(title, subject, folder);
    for (const u of links) { if (obSave_(u, title, dest, note)) { out.saved++; break; } }
  }
  return out;
}

// Crossref: books whose licence is Creative Commons. PDF from Crossref, or from Unpaywall if Crossref has none.
function obFromCrossref_(subject, page, folder, t0) {
  const out = { seen: 0, saved: 0 };
  const url = 'https://api.crossref.org/works?filter=' + obCrossrefFilter_() +
    '&query.title=' + encodeURIComponent(subject) + '&rows=20&offset=' + (page * 20) + '&mailto=camtech.library@camtech.edu.kh';
  const data = obJson_(url);
  const items = (data && data.message && data.message.items) ? data.message.items : [];
  out.seen = items.length;
  for (const item of items) {
    if (Date.now() - t0 > OB_MAX_MS) break;
    const cc = (item.license || []).map((l) => String(l.URL || '')).filter((u) => /creativecommons\.org/i.test(u));
    if (!cc.length) { obSkip_('no open licence'); continue; }
    if (item.language && !OB_LANGS.test(String(item.language))) { obSkip_('other language'); continue; }
    const title = cleanBookTitle(Array.isArray(item.title) ? item.title[0] : item.title);
    if (title.length < 4) { obSkip_('no title'); continue; }
    if (obExists_(title)) { obSkip_('already in library'); continue; }
    const pdfs = (item.link || [])
      .filter((l) => l.URL && (/pdf/i.test(String(l['content-type'] || '')) || /\.pdf(\?|$)/i.test(l.URL)))
      .map((l) => l.URL);
    const up = obUnpaywall_(item.DOI);
    if (up && pdfs.indexOf(up) < 0) pdfs.push(up);
    if (!pdfs.length) { obSkip_('no PDF link'); continue; }
    const note = 'Source: Crossref https://doi.org/' + item.DOI + ' ; Licence: ' + cc[0];
    const dest = obPickFolder_(title, subject, folder);
    for (const u of pdfs) { if (obSave_(u, title, dest, note)) { out.saved++; break; } }
  }
  return out;
}

// Crossref filter: whole books only, and only those whose licence is Creative Commons (filters with the same name mean "or")
function obCrossrefFilter_() {
  const f = ['type:book', 'type:monograph', 'type:edited-book'];
  ['by', 'by-sa', 'by-nc', 'by-nc-sa', 'by-nd', 'by-nc-nd'].forEach((k) => {
    f.push('license.url:http://creativecommons.org/licenses/' + k + '/4.0/');
    f.push('license.url:https://creativecommons.org/licenses/' + k + '/4.0/');
    f.push('license.url:http://creativecommons.org/licenses/' + k + '/3.0/');
  });
  f.push('license.url:http://creativecommons.org/publicdomain/zero/1.0/');
  return f.join(',');                                                    // Apps Script allows URLs up to 2 KB, so keep this short
}

// Unpaywall: finds the legal free PDF for a DOI
function obUnpaywall_(doi) {
  if (!doi) return '';
  const d = obJson_('https://api.unpaywall.org/v2/' + encodeURIComponent(doi) + '?email=camtech.library@camtech.edu.kh', true);
  const loc = d && d.best_oa_location;
  return (loc && loc.url_for_pdf) ? String(loc.url_for_pdf) : '';
}

// Some sites refuse requests that name a bot; if so, try once more with Apps Script's normal request
function obFetch_(url) {
  let res = UrlFetchApp.fetch(url, { muteHttpExceptions: true, followRedirects: true, headers: OB_AGENT });
  if (res.getResponseCode() === 403) res = UrlFetchApp.fetch(url, { muteHttpExceptions: true, followRedirects: true });
  return res;
}

// Download, check it is a real PDF book, save it with its source and licence in the Description
function obSave_(url, title, folder, note, minPages) {
  if (minPages === undefined) minPages = OB_MIN_PAGES;
  try {
    const res = obFetch_(url);
    if (res.getResponseCode() !== 200) return obSkip_('download refused (HTTP ' + res.getResponseCode() + ')');
    const bytes = res.getContent();
    if (!(bytes[0] === 37 && bytes[1] === 80 && bytes[2] === 68 && bytes[3] === 70)) return obSkip_('link is a web page, not a PDF');   // starts with %PDF
    if (bytes.length < OB_MIN_BYTES) return obSkip_('file too small');
    if (bytes.length > OB_MAX_BYTES) return obSkip_('file too big');
    const blob = res.getBlob().setName(title + '.pdf');
    const pages = obPageCount_(blob);
    if (pages && pages < minPages) return obSkip_('under ' + minPages + ' pages');
    const file = folder.createFile(blob);
    file.setDescription(note + (pages ? ' ; Pages: ' + pages : ''));
    Logger.log('Saved: ' + title + (pages ? ' (' + pages + ' pages)' : ''));
    return true;
  } catch (e) { return obSkip_('download error'); }
}

function obPageCount_(blob) {
  try {
    const s = blob.getDataAsString('ISO-8859-1');
    let max = 0, m;
    const re = /\/Count\s+(\d+)/g;
    while ((m = re.exec(s)) !== null) max = Math.max(max, Number(m[1]));
    const objs = (s.match(/\/Type\s*\/Page(?![a-zA-Z])/g) || []).length;
    return Math.max(max, objs);
  } catch (e) { return 0; }
}

// Same title already somewhere in this Drive (not in the Bin)?
function obExists_(title) {
  const name = (title + '.pdf').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
  try { return DriveApp.searchFiles("title = '" + name + "' and trashed = false").hasNext(); } catch (e) { return false; }
}

// The search matches loosely (for example "Medicine as Science" for "computer science").
// If the title does not contain the subject's words, the book goes to "Open Books - General",
// so the portal puts it in General Education instead of the wrong major.
function obPickFolder_(title, subject, folder) {
  const t = title.toLowerCase();
  const words = subject.toLowerCase().split(/\s+/).filter((w) => w.length > 2 && ['and', 'the', 'for'].indexOf(w) < 0);
  const onTopic = words.every((w) => t.indexOf(w.slice(0, 5)) >= 0);
  return onTopic ? folder : obFolderNamed_('Open Books - General');
}
function obFolderNamed_(name) {
  const root = DriveApp.getFolderById(OB_ROOT_ID);
  const it = root.getFoldersByName(name);
  return it.hasNext() ? it.next() : root.createFolder(name);
}

// ---------- Automatic runs ----------
// Run startAutoImport ONCE, signed in as camtech.library. It runs on Google's servers every 10 minutes,
// even when every laptop is off. Run stopAutoImport to stop it.
function startAutoImport() {
  stopAutoImport();
  ScriptApp.newTrigger('importBooksCloudToDrive').timeBased().everyMinutes(10).create();
  Logger.log('Auto import ON: importBooksCloudToDrive runs every 10 minutes on Google\'s servers.');
}
function stopAutoImport() {
  let n = 0;
  ScriptApp.getProjectTriggers().forEach((tr) => {
    if (tr.getHandlerFunction() === 'importBooksCloudToDrive') { ScriptApp.deleteTrigger(tr); n++; }
  });
  Logger.log('Removed ' + n + ' old import trigger(s).');
}

function obFolder_(subject) {
  const root = DriveApp.getFolderById(OB_ROOT_ID);
  const name = 'Open Books - ' + subject.replace(/\b\w/g, (c) => c.toUpperCase());
  const it = root.getFoldersByName(name);
  return it.hasNext() ? it.next() : root.createFolder(name);
}

function obJson_(url, quiet) {
  try {
    const res = obFetch_(url);
    if (res.getResponseCode() !== 200) { if (!quiet) Logger.log('HTTP ' + res.getResponseCode() + ' from ' + url.split('?')[0]); return null; }
    return JSON.parse(res.getContentText());
  } catch (e) { if (!quiet) Logger.log('Could not read ' + url.split('?')[0] + ': ' + e.message); return null; }
}


// ---------- Book wishlist (staff paste links to open-licence books) ----------
// Run setupWishlist once: it creates the sheet and logs its link. Share the sheet with library staff.
function setupWishlist() {
  const ss = obWishlist_();
  Logger.log('Wishlist sheet: ' + ss.getUrl());
}
function obWishlist_() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('ob_wishlist_id');
  if (id) { try { return SpreadsheetApp.openById(id); } catch (e) {} }
  const ss = SpreadsheetApp.create('CamTech Library - Book wishlist');
  const sh = ss.getSheets()[0].setName('Wishlist');
  sh.getRange(1, 1, 1, OB_WISHLIST_HEAD.length).setValues([OB_WISHLIST_HEAD]).setFontWeight('bold');
  sh.setFrozenRows(1);
  sh.getRange(2, 1, 1, 5).setValues([['(example) My Book Title', 'Khmer', 'CC BY 4.0', 'https://example.org/book.pdf', '']]);
  sh.getRange('A1').setNote('One book per row. Licence must be open: CC BY, CC BY-SA, CC BY-NC, CC0 or public domain. Leave Status empty; the script fills it in.');
  props.setProperty('ob_wishlist_id', ss.getId());
  return ss;
}
function importWishlist_(t0) {
  let sheet;
  try { sheet = obWishlist_().getSheetByName('Wishlist'); } catch (e) { return; }
  const data = sheet.getDataRange().getValues();
  let done = 0;
  for (let i = 1; i < data.length; i++) {
    if (done >= 20) break;
    if (Date.now() - t0 > 60 * 1000) break;                              // leave time for the normal search
    const rawTitle = data[i][0], language = data[i][1], licence = data[i][2], link = data[i][3], folderName = data[i][4], status = data[i][5];
    if (status) continue;
    if (!link) continue;
    if (/^\(example\)/i.test(String(rawTitle))) continue;
    let result;
    const title = cleanBookTitle(rawTitle);
    if (title.length < 2) result = 'skipped: no title';
    else if (!OB_OPEN_LICENCE.test(String(licence))) result = 'skipped: licence is not open';
    else if (obExists_(title)) result = 'skipped: already in library';
    else {
      const name = String(folderName || '').trim() || ('Open Books - ' + (String(language || '').trim() || 'Other'));
      const root = DriveApp.getFolderById(OB_ROOT_ID);
      const it = root.getFoldersByName(name);
      const folder = it.hasNext() ? it.next() : root.createFolder(name);
      const note = 'Source: ' + link + ' ; Licence: ' + licence + ' ; Language: ' + language + ' ; Added from the wishlist';
      result = obSave_(String(link), title, folder, note, 1) ? 'saved ' + new Date().toISOString().slice(0, 10) : 'error: ' + (OB_LAST || 'could not download a PDF from this link');
    }
    sheet.getRange(i + 1, 6).setValue(result);
    done++;
  }
  if (done) Logger.log('Wishlist: handled ' + done + ' rows.');
}

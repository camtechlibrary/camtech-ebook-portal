/*
 CamTech Library clean-up: find files that are NOT books (research papers, articles, reports, hearings,
 very short or non-English documents) and move them OUT of the library folder so the portal stops showing them.
 Nothing is deleted.
   1. startAutoScan -> writes a list to the Google Sheet "CamTech Library - Not books review" (runs every 10 min until FINISHED)
   2. keepThese     -> marks the groups we want to keep as KEEP
   3. startAutoMove -> moves MOVE rows to the folder "CamTech Library - Not books (review)" in My Drive (outside the library)
   4. Check that folder, then move the files to Bin yourself.   restoreMoved = undo.
 The "CamTech Advisor" folder is skipped.
*/
const CLEAN_ROOT_ID = '15UQ5uulCe7lyz3xQiyZp_5fqHgD59Fa1';
const CLEAN_REVIEW_FOLDER = 'CamTech Library - Not books (review)';
const CLEAN_SKIP_FOLDERS = ['camtech advisor'];
const CLEAN_MAX_MS = 5 * 60 * 1000;
const CLEAN_READ_LIMIT = 3 * 1024 * 1024;
const CLEAN_MIN_PAGES = 40;
const CLEAN_HEAD = ['Action', 'Reason', 'Pages', 'Size MB', 'Name', 'Folder', 'Link', 'File ID', 'From folder ID', 'Status'];
const PAPER_WORDS = /\b(arxiv|journal|proceedings|conference|symposium|workshop|preprint|working paper|technical report|white ?paper|thesis|dissertation|editorial|et al|hearing|congress|senate|h ?a ?s ?c|scoping review|systematic review|literature review|meta ?analysis|a review of|review of the|case study|we propose|a novel|vol ?\d+ ?(no|issue|n) ?\d+|issue ?\d+)\b/i;
const FOREIGN_WORDS = /\b(los|las|del|para|una|el|la|les|des|une|und|der|die|das|não|com|uma|della|degli)\b/gi;

function scanLibrary() {
  const t0 = Date.now();
  const sheet = cleanSheet_().getSheetByName('Not books');
  const st = cleanLoadState_();
  if (st.done) { Logger.log('Scan already FINISHED. Open the sheet: ' + cleanSheet_().getUrl()); cleanStopTriggers_('scanLibrary'); return; }
  const rows = [];
  while (Date.now() - t0 < CLEAN_MAX_MS) {
    if (!st.cur) {
      if (!st.queue.length) { st.done = true; break; }
      const next = st.queue.shift();
      const subs = DriveApp.getFolderById(next.id).getFolders();
      while (subs.hasNext()) {
        const s = subs.next();
        if (CLEAN_SKIP_FOLDERS.indexOf(s.getName().trim().toLowerCase()) >= 0) continue;
        st.queue.push({ id: s.getId(), path: (next.path + ' / ' + s.getName()).slice(-120) });
      }
      st.cur = { id: next.id, path: next.path, token: null };
    }
    const it = st.cur.token ? DriveApp.continueFileIterator(st.cur.token) : DriveApp.getFolderById(st.cur.id).getFiles();
    while (it.hasNext() && Date.now() - t0 < CLEAN_MAX_MS) {
      const file = it.next();
      st.scanned++;
      const row = cleanCheck_(file, st.cur.path, st.cur.id);
      if (row) rows.push(row);
    }
    if (it.hasNext()) { st.cur.token = it.getContinuationToken(); break; }
    st.cur = null;
  }
  if (rows.length) sheet.getRange(sheet.getLastRow() + 1, 1, rows.length, CLEAN_HEAD.length).setValues(rows);
  st.found += rows.length;
  cleanSaveState_(st);
  if (st.done) {
    cleanStopTriggers_('scanLibrary');
    Logger.log('Scan FINISHED: ' + st.scanned + ' files checked, ' + st.found + ' look like non-books. Review them here: ' + cleanSheet_().getUrl());
  } else {
    Logger.log('Paused: ' + st.scanned + ' files checked so far, ' + st.found + ' non-books found. It will continue automatically.');
  }
}

function cleanCheck_(file, path, parentId) {
  const name = file.getName();
  if (!/\.(pdf|epub)$/i.test(name)) return null;
  const text = name.replace(/\.(pdf|epub)$/i, '').replace(/[_.\-–—()[\]{},;:]+/g, ' ').replace(/\s+/g, ' ');
  const reasons = [];
  let pages = '';
  if (/scientific american/i.test(path)) reasons.push('Magazine article (Scientific American folder)');
  if (PAPER_WORDS.test(text)) reasons.push('Title looks like a paper / report / hearing');
  if ((text.match(FOREIGN_WORDS) || []).length >= 2 && !/[\u1780-\u17ff]/.test(text)) reasons.push('Title not in English');
  const size = file.getSize();
  if (/\.pdf$/i.test(name) && size > 0 && size <= CLEAN_READ_LIMIT) {
    const n = cleanPageCount_(file);
    if (n) { pages = n; if (n < CLEAN_MIN_PAGES) reasons.push('Only ' + n + ' pages'); }
    else if (size < 400 * 1024) reasons.push('Very small file (' + Math.round(size / 1024) + ' KB)');
  }
  if (!reasons.length) return null;
  return ['MOVE', reasons.join('; '), pages, +(size / 1048576).toFixed(2), name, path || '/', file.getUrl(), file.getId(), parentId, ''];
}

function cleanPageCount_(file) {
  try {
    const s = file.getBlob().getDataAsString('ISO-8859-1');
    let max = 0, m;
    const re = /\/Count\s+(\d+)/g;
    while ((m = re.exec(s)) !== null) max = Math.max(max, Number(m[1]));
    const pageObjs = (s.match(/\/Type\s*\/Page(?![a-zA-Z])/g) || []).length;
    return Math.max(max, pageObjs);
  } catch (e) { return 0; }
}

function moveMarked() {
  const t0 = Date.now();
  const sheet = cleanSheet_().getSheetByName('Not books');
  const dest = cleanReviewFolder_();
  const data = sheet.getDataRange().getValues();
  let moved = 0, failed = 0;
  for (let i = 1; i < data.length; i++) {
    if (Date.now() - t0 > CLEAN_MAX_MS) { Logger.log('Paused: moved ' + moved + '. Run moveMarked again.'); return; }
    const action = String(data[i][0]).trim().toUpperCase(), id = data[i][7], status = String(data[i][9]);
    if (action !== 'MOVE' || status) continue;
    try { DriveApp.getFileById(id).moveTo(dest); sheet.getRange(i + 1, 10).setValue('moved ' + new Date().toISOString().slice(0, 16)); moved++; }
    catch (e) { sheet.getRange(i + 1, 10).setValue('error: ' + String(e.message).slice(0, 90)); failed++; }
  }
  Logger.log('Move FINISHED: ' + moved + ' moved, ' + failed + ' failed (see the Status column). Folder: ' + dest.getUrl());
}

function restoreMoved() {
  const t0 = Date.now();
  const sheet = cleanSheet_().getSheetByName('Not books');
  const data = sheet.getDataRange().getValues();
  let restored = 0;
  for (let i = 1; i < data.length; i++) {
    if (Date.now() - t0 > CLEAN_MAX_MS) { Logger.log('Paused: restored ' + restored + '. Run restoreMoved again.'); return; }
    if (!/^moved/.test(String(data[i][9]))) continue;
    try { DriveApp.getFileById(data[i][7]).moveTo(DriveApp.getFolderById(data[i][8])); sheet.getRange(i + 1, 10).setValue('restored'); restored++; }
    catch (e) { sheet.getRange(i + 1, 10).setValue('restore error: ' + String(e.message).slice(0, 80)); }
  }
  Logger.log('Restore FINISHED: ' + restored + ' files put back.');
}

function startAutoScan() {
  cleanStopTriggers_('scanLibrary');
  ScriptApp.newTrigger('scanLibrary').timeBased().everyMinutes(10).create();
  Logger.log('scanLibrary will now run every 10 minutes and stop by itself when FINISHED.');
  scanLibrary();
}
function resetScan() {
  cleanStopTriggers_('scanLibrary');
  const props = PropertiesService.getScriptProperties();
  const sheet = cleanSheet_().getSheetByName('Not books');
  if (sheet.getLastRow() > 1) sheet.getRange(2, 1, sheet.getLastRow() - 1, CLEAN_HEAD.length).clearContent();
  props.deleteProperty('clean_state_file');
  Logger.log('Scan reset. Run startAutoScan again.');
}

function cleanStopTriggers_(fn) {
  ScriptApp.getProjectTriggers().forEach((t) => { if (t.getHandlerFunction() === fn) ScriptApp.deleteTrigger(t); });
}
function cleanReviewFolder_() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('clean_review_id');
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) {} }
  const f = DriveApp.createFolder(CLEAN_REVIEW_FOLDER);
  props.setProperty('clean_review_id', f.getId());
  return f;
}
function cleanSheet_() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('clean_sheet_id');
  if (id) { try { return SpreadsheetApp.openById(id); } catch (e) {} }
  const ss = SpreadsheetApp.create('CamTech Library - Not books review');
  const sh = ss.getSheets()[0].setName('Not books');
  sh.getRange(1, 1, 1, CLEAN_HEAD.length).setValues([CLEAN_HEAD]).setFontWeight('bold');
  sh.setFrozenRows(1);
  sh.getRange('A2:A').setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['MOVE', 'KEEP']).build());
  props.setProperty('clean_sheet_id', ss.getId());
  return ss;
}
function cleanLoadState_() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('clean_state_file');
  if (id) { try { return JSON.parse(DriveApp.getFileById(id).getBlob().getDataAsString()); } catch (e) {} }
  return { queue: [{ id: CLEAN_ROOT_ID, path: '' }], cur: null, done: false, scanned: 0, found: 0 };
}
function cleanSaveState_(st) {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('clean_state_file');
  const json = JSON.stringify(st);
  if (id) { try { DriveApp.getFileById(id).setContent(json); return; } catch (e) {} }
  const f = cleanReviewFolder_().createFile('cleanup-progress.json', json, 'application/json');
  props.setProperty('clean_state_file', f.getId());
}

// ---------- Extra tools ----------
function summarizeList() {
  const data = cleanSheet_().getSheetByName('Not books').getDataRange().getValues().slice(1).filter((r) => r[7]);
  const byReason = {}, byFolder = {};
  data.forEach((r) => {
    const reason = String(r[1]).split(';')[0].replace(/Only \d+ pages/, 'Fewer than 40 pages').replace(/\(\d+ KB\)/, '').trim();
    byReason[reason] = (byReason[reason] || 0) + 1;
    const top = String(r[5]).split(' / ').filter(Boolean)[0] || '(library top folder)';
    byFolder[top] = (byFolder[top] || 0) + 1;
  });
  const fmt = (o) => Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, v]) => '  ' + v + '  ' + k).join('\n');
  Logger.log('TOTAL rows: ' + data.length + '  (KEEP: ' + data.filter((r) => String(r[0]).toUpperCase() === 'KEEP').length + ')');
  Logger.log('BY REASON:\n' + fmt(byReason));
  Logger.log('BY FOLDER:\n' + fmt(byFolder));
}
function keepThese() {
  keepWhere_('MIT Technology');   // chosen by the head of library
  keepWhere_('Science American'); // the 1 magazine issue
  keepExact_('/');                // files directly in the library folder (uploaded by staff)
}
function keepExact_(folder) {
  const sheet = cleanSheet_().getSheetByName('Not books');
  const data = sheet.getDataRange().getValues();
  let n = 0;
  const actions = data.map((r, i) => {
    if (i > 0 && !r[9] && String(r[5]).trim() === folder) { n++; return ['KEEP']; }
    return [r[0]];
  });
  sheet.getRange(1, 1, actions.length, 1).setValues(actions);
  Logger.log(n + ' rows in folder "' + folder + '" set to KEEP.');
}
function keepWhere_(text) {
  const sheet = cleanSheet_().getSheetByName('Not books');
  const data = sheet.getDataRange().getValues();
  const t = String(text).toLowerCase();
  let n = 0;
  const actions = data.map((r, i) => {
    if (i > 0 && !r[9] && (String(r[5]).toLowerCase().includes(t) || String(r[4]).toLowerCase().includes(t))) { n++; return ['KEEP']; }
    return [r[0]];
  });
  sheet.getRange(1, 1, actions.length, 1).setValues(actions);
  Logger.log(n + ' rows containing "' + text + '" set to KEEP.');
}
function startAutoMove() {
  cleanStopTriggers_('moveStep');
  ScriptApp.newTrigger('moveStep').timeBased().everyMinutes(10).create();
  Logger.log('Moving will now run every 10 minutes and stop by itself when FINISHED.');
  moveStep();
}
function moveStep() {
  const t0 = Date.now();
  const sheet = cleanSheet_().getSheetByName('Not books');
  const dest = cleanReviewFolder_();
  const data = sheet.getDataRange().getValues();
  const status = data.map((r) => [r[9]]);
  let moved = 0, failed = 0, left = 0;
  for (let i = 1; i < data.length; i++) {
    const action = String(data[i][0]).trim().toUpperCase();
    if (action !== 'MOVE' || data[i][9] || !data[i][7]) continue;
    if (Date.now() - t0 > CLEAN_MAX_MS) { left++; continue; }
    try { DriveApp.getFileById(data[i][7]).moveTo(dest); status[i][0] = 'moved ' + new Date().toISOString().slice(0, 16); moved++; }
    catch (e) { status[i][0] = 'error: ' + String(e.message).slice(0, 90); failed++; }
  }
  sheet.getRange(1, 10, status.length, 1).setValues(status);
  if (left === 0) {
    cleanStopTriggers_('moveStep');
    Logger.log('Move FINISHED. This run: ' + moved + ' moved, ' + failed + ' failed. Folder: ' + dest.getUrl());
  } else {
    Logger.log('Paused: ' + moved + ' moved this run, ' + failed + ' failed, ' + left + ' still to move. It continues every 10 minutes.');
  }
}
// ---------- Remove: put every MOVE file straight into the Bin (run as the files' owner, the "C" account) ----------
function startAutoBin() {
  cleanStopTriggers_('moveStep');
  cleanStopTriggers_('binStep');
  ScriptApp.newTrigger('binStep').timeBased().everyMinutes(10).create();
  Logger.log('Putting files in the Bin every 10 minutes until FINISHED.');
  binStep();
}
function binStep() {
  const t0 = Date.now();
  const sheet = cleanSheet_().getSheetByName('Not books');
  const data = sheet.getDataRange().getValues();
  const status = data.map((r) => [r[9]]);
  let done = 0, failed = 0, left = 0;
  for (let i = 1; i < data.length; i++) {
    const action = String(data[i][0]).trim().toUpperCase(), st = String(data[i][9]);
    if (action !== 'MOVE') continue;
    if (!data[i][7]) continue;
    if (st.indexOf('in Bin') === 0) continue;
    if (st.indexOf('bin error') === 0) continue;
    if (Date.now() - t0 > CLEAN_MAX_MS) { left++; continue; }
    try { DriveApp.getFileById(data[i][7]).setTrashed(true); status[i][0] = 'in Bin ' + new Date().toISOString().slice(0, 10); done++; }
    catch (e) { status[i][0] = 'bin error: ' + String(e.message).slice(0, 80); failed++; }
  }
  sheet.getRange(1, 10, status.length, 1).setValues(status);
  if (left === 0) {
    cleanStopTriggers_('binStep');
    Logger.log('Bin FINISHED: ' + done + ' put in Bin this run, ' + failed + ' failed.');
  } else {
    Logger.log('Paused: ' + done + ' put in Bin this run, ' + failed + ' failed, ' + left + ' left. It continues every 10 minutes.');
  }
}

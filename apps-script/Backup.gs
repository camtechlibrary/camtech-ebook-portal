/*
 Weekly backup of the e-book portal (accounts, points, reading progress, book edits, Book Club, requests).
 Saved as a file in a PRIVATE folder "Portal backups (private)" in My Drive of the account that runs this.
 Not in the backup: passwords, photos, covers and people's private notes.

 Setup (once):
   1. Vercel -> camtech-ebook-portal -> Environment Variables: add BACKUP_KEY (a long random password), then redeploy.
   2. Here: Project Settings -> Script Properties: add BACKUP_KEY with the same value.
   3. Run backupNow and check the log. Then run startWeeklyBackup.
 To put a backup back: see restore_backup.mjs in the portal's GitHub repo.
*/
const BACKUP_SITE = 'https://camtech-ebook-portal.vercel.app';
const BACKUP_FOLDER = 'Portal backups (private)';
const BACKUP_KEEP = 12;      // keep the newest 12 files (about 3 months)

function backupNow() {
  const key = PropertiesService.getScriptProperties().getProperty('BACKUP_KEY');
  if (!key) throw new Error('Add BACKUP_KEY in Project Settings > Script Properties first.');
  const hashes = {};
  let offset = 0, people = 0;
  while (offset !== null) {
    const res = UrlFetchApp.fetch(BACKUP_SITE + '/api/portal', { method: 'post', contentType: 'application/json', muteHttpExceptions: true,
      payload: JSON.stringify({ action: 'backupAuto', key: key, offset: offset }) });
    let d = {}; try { d = JSON.parse(res.getContentText()); } catch (e) { /* not JSON */ }
    if (res.getResponseCode() !== 200 || !d.hashes) throw new Error('The portal said: ' + (d.error || 'HTTP ' + res.getResponseCode()));
    Object.keys(d.hashes).forEach((k) => { hashes[k] = Object.assign(hashes[k] || {}, d.hashes[k]); });
    people = d.people; offset = d.next;
  }
  if (!people || Object.keys(hashes.users || {}).length < people) throw new Error('The backup is not complete, so nothing was saved.');
  const it = DriveApp.getRootFolder().getFoldersByName(BACKUP_FOLDER);
  const folder = it.hasNext() ? it.next() : DriveApp.createFolder(BACKUP_FOLDER);
  const name = 'portal-backup-' + Utilities.formatDate(new Date(), 'Asia/Phnom_Penh', 'yyyy-MM-dd-HHmm') + '.json';
  folder.createFile(name, JSON.stringify({ made: new Date().toISOString(), hashes: hashes }), 'application/json');
  Logger.log('Saved ' + name + ' (' + people + ' people) in "' + BACKUP_FOLDER + '".');
  const files = [], all = folder.getFiles();
  while (all.hasNext()) { const f = all.next(); if (/^portal-backup-.*\.json$/.test(f.getName())) files.push(f); }
  files.sort((a, b) => (a.getName() < b.getName() ? 1 : -1)).slice(BACKUP_KEEP).forEach((f) => f.setTrashed(true));
}

function startWeeklyBackup() {
  stopWeeklyBackup();
  ScriptApp.newTrigger('backupNow').timeBased().onWeekDay(ScriptApp.WeekDay.SUNDAY).atHour(3).create();
  Logger.log('Weekly backup is on: every Sunday at about 3 AM.');
}
function stopWeeklyBackup() {
  ScriptApp.getProjectTriggers().filter((t) => t.getHandlerFunction() === 'backupNow').forEach((t) => ScriptApp.deleteTrigger(t));
}

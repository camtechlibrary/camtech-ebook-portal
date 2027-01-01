// Google Drive with the admin's own Google sign-in (used by Upload books and by "Create folders" in Edit advisors).
import { loadGsi } from './googleId.jsx';

const SCOPE = 'https://www.googleapis.com/auth/drive';
const FOLDER_MIME = 'application/vnd.google-apps.folder';
const API = 'https://www.googleapis.com/drive/v3/files';
const q = (s) => String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'");

export async function driveJson(token, url, init = {}) {
  const r = await fetch(url, { ...init, headers: { Authorization: `Bearer ${token}`, ...(init.headers || {}) } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error?.message || `Google Drive error (HTTP ${r.status})`);
  return j;
}

export async function connectDrive({ clientId, rootFolderId, userEmail }) {
  await loadGsi();
  const resp = await new Promise((resolve, reject) => {
    const client = window.google.accounts.oauth2.initTokenClient({
      client_id: clientId, scope: SCOPE, hint: userEmail,
      callback: (r) => (r.error ? reject(new Error(r.error_description || r.error)) : resolve(r)),
      error_callback: (e) => reject(new Error(e?.message || e?.type || 'Google sign-in was closed')),
    });
    client.requestAccessToken({ prompt: '' });
  });
  const token = resp.access_token;
  const about = await driveJson(token, 'https://www.googleapis.com/drive/v3/about?fields=user(emailAddress,displayName)');
  const folder = await driveJson(token, `${API}/${rootFolderId}?fields=id,name,capabilities(canAddChildren)&supportsAllDrives=true`).catch(() => null);
  if (!folder) throw new Error(`${about.user.emailAddress} cannot open the library folder. Sign in with the library account, or share the folder with this account as an Editor.`);
  if (!folder.capabilities?.canAddChildren) throw new Error(`${about.user.emailAddress} can only view the library folder. Share it with this account as an Editor.`);
  return { token, expires: Date.now() + (Number(resp.expires_in) || 3600) * 1000, email: about.user.emailAddress, name: about.user.displayName };
}

const makeFolder = (token, parentId, name) => driveJson(token, `${API}?supportsAllDrives=true&fields=id`, {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, mimeType: FOLDER_MIME, parents: [parentId] }),
});

// find a sub-folder by name, or create it
export async function ensureFolder(token, parentId, name) {
  const list = await driveJson(token, `${API}?q=${encodeURIComponent(`'${parentId}' in parents and name='${q(name)}' and mimeType='${FOLDER_MIME}' and trashed=false`)}&fields=files(id,name)&supportsAllDrives=true&includeItemsFromAllDrives=true`);
  if (list.files?.length) return list.files[0].id;
  return (await makeFolder(token, parentId, name)).id;
}

async function folderNames(token, parentId) {
  const out = []; let page = '';
  do {
    const d = await driveJson(token, `${API}?q=${encodeURIComponent(`'${parentId}' in parents and mimeType='${FOLDER_MIME}' and trashed=false`)}&fields=nextPageToken,files(id,name)&pageSize=1000&supportsAllDrives=true&includeItemsFromAllDrives=true${page ? `&pageToken=${encodeURIComponent(page)}` : ''}`);
    out.push(...(d.files || [])); page = d.nextPageToken || '';
  } while (page);
  return out;
}

const same = (s) => String(s).trim().replace(/\s+/g, ' ').toLowerCase();

// Which advisor names have no folder yet? A folder that was only renamed on the portal (alias) counts as existing.
export async function missingAdvisorFolders(token, rootFolderId, advisorFolderName, names, alias = {}) {
  const top = (await folderNames(token, rootFolderId)).find((f) => same(f.name) === same(advisorFolderName));
  const have = new Set(), folders = {};                      // folders: advisor name -> Drive folder id
  if (top) {
    const subs = await folderNames(token, top.id);
    const all = subs.map((f) => f.name.trim());
    for (const g of subs.filter((f) => /^professors?$/i.test(f.name.trim()))) (await folderNames(token, g.id)).forEach((f) => all.push(`Professor: ${f.name.trim()}`, f.name.trim()));
    subs.forEach((f) => { folders[same(f.name)] = f.id; });
    subs.forEach((f) => Object.keys(alias).forEach((k) => { if (same(k) === same(f.name) && !folders[same(alias[k])]) folders[same(alias[k])] = f.id; }));
    all.forEach((n) => { have.add(same(n)); Object.keys(alias).forEach((k) => { if (same(k) === same(n)) have.add(same(alias[k])); }); });
  }
  return { parentId: top?.id || '', folders, missing: names.filter((n) => n.trim() && n !== 'Unassigned' && !/^professor: /i.test(n) && !have.has(same(n))) };
}

export async function createAdvisorFolders(token, rootFolderId, advisorFolderName, parentId, names) {
  const parent = parentId || await ensureFolder(token, rootFolderId, advisorFolderName);
  for (const n of names) await ensureFolder(token, parent, n.trim());
}

// Books given to an advisor with the Edit button whose file is still outside the advisor's folder.
// A file has one place in Drive, so a book with two advisors goes to the first one. Magazines stay where they are.
export function booksToMove(books, folders) {
  return books.filter((b) => b.zone === 'stem' || (b.zone === 'advisor' && b.folderProf === 'Unassigned')).map((b) => {
    const to = (b.advisors || []).find((a) => a !== b.folderAdv && a !== 'Unassigned' && folders[same(a)]);
    return to ? { id: b.driveFileId || b.id, bookId: b.id, title: b.title, category: b.category, to, toId: folders[same(to)] } : null;
  }).filter(Boolean);
}

const moveFile = (token, id, from, to) => driveJson(token, `${API}/${id}?addParents=${to}&removeParents=${from}&supportsAllDrives=true&fields=id`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: '{}' });

// Moves one by one. A file that is already in the folder as an exact copy is left where it is. Nothing is renamed or deleted.
export async function moveBooks(token, list, onProgress) {
  const moved = [], copies = [], failed = [], inFolder = {};
  for (const [i, b] of list.entries()) {
    onProgress?.(i, list.length);
    try {
      if (!inFolder[b.toId]) {
        const sums = new Set(); let page = '';
        const queue = [b.toId];                              // the folder and its sub-folders
        while (queue.length) {
          const id = queue.shift(); page = '';
          do {
            const d = await driveJson(token, `${API}?q=${encodeURIComponent(`'${id}' in parents and trashed=false`)}&fields=nextPageToken,files(id,mimeType,md5Checksum)&pageSize=1000&supportsAllDrives=true&includeItemsFromAllDrives=true${page ? `&pageToken=${encodeURIComponent(page)}` : ''}`);
            (d.files || []).forEach((f) => { if (f.mimeType === FOLDER_MIME) queue.push(f.id); else if (f.md5Checksum) sums.add(f.md5Checksum); });
            page = d.nextPageToken || '';
          } while (page);
        }
        inFolder[b.toId] = sums;
      }
      const f = await driveJson(token, `${API}/${b.id}?fields=id,parents,md5Checksum,capabilities(canMoveItemWithinDrive)&supportsAllDrives=true`);
      const from = (f.parents || [])[0];
      if (from === b.toId) continue;
      if (f.md5Checksum && inFolder[b.toId].has(f.md5Checksum)) { copies.push(b); continue; }
      if (!from || f.capabilities?.canMoveItemWithinDrive === false) throw new Error('this Google account may not move it');
      await moveFile(token, b.id, from, b.toId);
      if (f.md5Checksum) inFolder[b.toId].add(f.md5Checksum);
      moved.push({ ...b, from });
    } catch (e) { failed.push({ ...b, error: e.message }); }
  }
  return { moved, copies, failed };
}
export async function undoMoves(token, moved) {
  const left = [];
  for (const b of moved) { try { await moveFile(token, b.id, b.toId, b.from); } catch { left.push(b); } }
  return left;
}

// ---------- Duplicate files ----------
// Every PDF and EPUB this account can see, with its checksum (the same checksum = exactly the same file)
export async function driveFiles(token, onProgress) {
  const out = new Map(); let page = '';
  do {
    const d = await driveJson(token, `${API}?q=${encodeURIComponent("trashed=false and (mimeType='application/pdf' or mimeType='application/epub+zip' or mimeType='application/octet-stream')")}&fields=nextPageToken,files(id,md5Checksum,size,capabilities(canTrash))&pageSize=1000&supportsAllDrives=true&includeItemsFromAllDrives=true${page ? `&pageToken=${encodeURIComponent(page)}` : ''}`);
    (d.files || []).forEach((f) => out.set(f.id, { md5: f.md5Checksum || '', size: Number(f.size) || 0, canTrash: f.capabilities?.canTrash !== false }));
    page = d.nextPageToken || ''; onProgress?.(out.size);
  } while (page);
  return out;
}
// Puts files in the Drive bin (or brings them back), 4 at a time. Google keeps the bin for 30 days.
export async function setBin(token, ids, trashed, onProgress, stop) {
  const ok = [], failed = []; let i = 0;
  const worker = async () => {
    while (i < ids.length && !stop?.current) {
      const id = ids[i++];
      for (let t = 0; ; t++) {
        try { await driveJson(token, `${API}/${id}?supportsAllDrives=true&fields=id`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ trashed }) }); ok.push(id); break; }
        catch (e) { if (t < 3 && /rate|quota|limit|backend|HTTP 5/i.test(e.message)) { await new Promise((r) => setTimeout(r, 1000 * 2 ** t)); continue; } failed.push({ id, error: e.message }); break; }
      }
      onProgress?.(ok.length + failed.length);
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
  return { ok, failed };
}

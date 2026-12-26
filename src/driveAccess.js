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
  const have = new Set();
  if (top) {
    const subs = await folderNames(token, top.id);
    const all = subs.map((f) => f.name.trim());
    for (const g of subs.filter((f) => /^professors?$/i.test(f.name.trim()))) (await folderNames(token, g.id)).forEach((f) => all.push(`Professor: ${f.name.trim()}`, f.name.trim()));
    all.forEach((n) => { have.add(same(n)); Object.keys(alias).forEach((k) => { if (same(k) === same(n)) have.add(same(alias[k])); }); });
  }
  return { parentId: top?.id || '', missing: names.filter((n) => n.trim() && !/^professor: /i.test(n) && !have.has(same(n))) };
}

export async function createAdvisorFolders(token, rootFolderId, advisorFolderName, parentId, names) {
  const parent = parentId || await ensureFolder(token, rootFolderId, advisorFolderName);
  for (const n of names) await ensureFolder(token, parent, n.trim());
}

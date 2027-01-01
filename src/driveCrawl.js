// Reads the Drive library folder. Used by the server (api/catalog.mjs, one scan shared by everyone) and by the browser
// (admins, and as a fallback when the server list is not available).
import { guessCategory } from './categorize.js';

// "Advances in applied mathematics Advances in applied mathematics" -> the half that repeats, otherwise ''.
// It is a series name printed twice, not the title of the book.
export function repeatedHalf(title) {
  const w = String(title || '').trim().split(/\s+/), n = w.length / 2;
  if (w.length < 4 || w.length % 2) return '';
  const a = w.slice(0, n).join(' ');
  return a.toLowerCase() === w.slice(n).join(' ').toLowerCase() ? a : '';
}
export function isCodeOnlyTitle(title) {
  const t = String(title || '').trim();
  if (!t || repeatedHalf(t)) return true;
  const bare = t.replace(/[\s_-]/g, '');
  if (/^[0-9a-f]{16,}$/i.test(bare) && /\d.*\d.*\d/.test(bare)) return true;                                 // file codes: 0391EAD2 B545 43AE 9A81EE2BBF706696
  if (!/\s/.test(t) && bare.length >= 20 && /\d.*\d.*\d/.test(bare) && /[a-z][A-Z0-9]+[a-z]/.test(bare) && !/[a-z]{6}/i.test(bare.replace(/\d+/g, ' '))) return true;   // random file names
  const clean = t.replace(/\b(?:isbn|doi|pdf|epub|vol|volume|ed|edition|no|id|book|doc|part|pt|ch|chapter|v\d+)\b/gi, '').replace(/[^a-zA-Z]/g, '');
  return clean.length < 3 && /\d{3,}/.test(t);
}

// Magazines: a top-level folder called "Magazine" (its sub-folders = one per magazine), or any folder whose name looks like a magazine
export const isMagazineName = (n) => /magazine|scientific american|science american|technology review/i.test(n);
export const cleanDriveTitle = (rawFileName) => {
  let base = String(rawFileName || '').replace(/\.(pdf|epub)$/i, '').trim();
  const original = base.replace(/[_.-]+/g, ' ').replace(/\s+/g, ' ').trim();
  base = base.replace(/^10[\.\s_-]\d{4,9}[%\/\.\s_-]+[\d%\/\.\s_-]+(?=\S)/i, '');
  base = base.replace(/^[\[\(]?(?:978|979)[\s_-]*\d[\d\s_-]{8,16}[\]\)]?[\s._:-]+(?=\S)/i, '');
  base = base.replace(/^(?:isbn|doi|id|book|doc|code|no)[\s._:-]*[\dXx-]{3,}[\s._:-]+(?=\S)/i, '');
  base = base.replace(/^(?:[\[\(]\d{1,6}[\]\)]\s*)+(?=\S)/, '');
  while (true) {
    const m = base.match(/^(\d+)[\s._:-]+(?=\S)/);
    if (!m) break;
    const numStr = m[1];
    const num = Number(numStr);
    const rest = base.slice(m[0].length);
    const isLeadingZero = numStr.length > 1 && numStr.startsWith('0');
    const is5Plus = numStr.length >= 5;
    const isYear = num >= 1900 && num <= 2099;
    const isQtyWord = /^(?:problems|tips|tricks|ways|rules|steps|days|ideas|projects|questions|puzzles|exercises|examples|facts|things|lessons|secrets|mistakes|words|models)\b/i.test(rest);
    const is3or4Id = (numStr.length === 3 || numStr.length === 4) && !isYear && num !== 100 && num !== 1000 && !isQtyWord;
    if ((isLeadingZero || is5Plus || is3or4Id) && /[a-zA-Z]/.test(rest)) {
      base = rest;
      continue;
    }
    break;
  }
  const cleaned = base.replace(/[_.-]+/g, ' ').replace(/\s+/g, ' ').trim();
  return /[a-zA-Z]/.test(cleaned) ? cleaned : original;
};
const COLORS = ['from-blue-700 to-indigo-900', 'from-emerald-700 to-teal-900', 'from-amber-600 to-red-800',
  'from-purple-700 to-[#1e1b4b]', 'from-[#1e293b] to-cyan-950', 'from-rose-700 to-pink-900'];
const colorOf = (id) => COLORS[[...id].reduce((a, c) => a + c.charCodeAt(0), 0) % COLORS.length];

// Folders are read 8 at a time. Returns { books, skipped, errors }; throws when the main folder cannot be read.
export async function crawlDrive({ driveKey, folderId, advisorFolder = 'CamTech Advisor', headers }) {
  const all = [], skipped = [], errors = [];
  const listFolder = async (folder) => {
    const out = []; let pageToken = '';
    do {
      const params = new URLSearchParams({
        q: `'${folder}' in parents and trashed=false`, pageSize: '1000', key: driveKey,
        fields: 'nextPageToken,files(id,name,mimeType,size,thumbnailLink,createdTime,description,originalFilename)',
      });
      if (pageToken) params.set('pageToken', pageToken);
      let res, data, tries = 0;
      for (;;) {                                                     // Google may ask us to slow down (403/429): wait and retry
        res = await fetch(`https://www.googleapis.com/drive/v3/files?${params}`, headers ? { headers } : undefined);
        data = await res.json().catch(() => ({}));
        if ((res.status === 429 || res.status === 403 && /rate|quota/i.test(data.error?.message || '')) && tries < 4) { tries++; await new Promise((r) => setTimeout(r, 800 * 2 ** tries)); continue; }
        break;
      }
      if (!res.ok) throw new Error(data.error?.message || `Google Drive request failed (HTTP ${res.status})`);
      out.push(...(data.files || []));
      pageToken = data.nextPageToken || '';
    } while (pageToken);
    return out;
  };
    const queue = [{ id: folderId, zone: 'stem', prof: '', mag: '', depth: 0, path: '', stemRoot: false, cat: '' }];
    let active = 0, fatal = null;
    await new Promise((resolve) => {
      const pump = () => {
        if (fatal || (!queue.length && !active)) { resolve(); return; }
        while (queue.length && active < 8) {
          const cur = queue.shift(); active++;
          listFolder(cur.id).then((files) => {
            for (const f of files) {
              if (f.mimeType === 'application/vnd.google-apps.folder') {
                if (/^not books/i.test(f.name.trim())) continue;   // removed files waiting to be deleted: never shown
                let zone = cur.zone, prof = cur.prof, mag = cur.mag, stemRoot = false, cat = cur.cat;
                const fname = f.name.trim();
                // "STEM Resources / <Category> / book.pdf": the folder name is the book's category
                if (cur.depth === 0 && /^stem( resources)?$/i.test(fname)) stemRoot = true;
                else if (cur.stemRoot) cat = fname;
                if (cur.depth === 0 && fname.toLowerCase() === advisorFolder.toLowerCase()) { zone = 'advisor'; prof = ''; }
                else if (cur.depth === 0 && /^magazines?$/i.test(fname)) { zone = 'magazine'; prof = ''; mag = ''; }
                else if (cur.zone === 'magazine' && !cur.mag) mag = fname;
                else if ((cur.depth === 0 || (cur.zone === 'advisor' && cur.depth === 1)) && isMagazineName(fname)) { zone = 'magazine'; prof = ''; mag = fname; }
                else if (cur.zone === 'advisor' && cur.depth === 1) prof = fname;
                else if (cur.zone === 'advisor' && cur.depth === 2 && /^professors?$/i.test(cur.prof)) prof = `Professor: ${fname}`;   // "Professor" only groups folders: its sub-folders are the buttons
                queue.push({ id: f.id, zone, prof, mag, depth: cur.depth + 1, path: `${cur.path} / ${f.name}`, stemRoot, cat }); continue;
              }
              if (f.mimeType.startsWith('application/vnd.google-apps')) continue;
              const n = f.name.toLowerCase();
              const isPdf = f.mimeType === 'application/pdf' || n.endsWith('.pdf');
              const isEpub = f.mimeType === 'application/epub+zip' || n.endsWith('.epub');
              if (!isPdf && !isEpub) skipped.push({ id: f.id, title: f.name, reason: `Unsupported file type (${(n.match(/\.([a-z0-9]{1,5})$/) || [])[1] || f.mimeType})` });
              else if (f.size === '0') skipped.push({ id: f.id, title: f.name, reason: 'Empty file (0 bytes)' });
              if (!isPdf && !isEpub) continue;                          // only PDF and EPUB books can be read on the site
              const category = cur.cat || guessCategory(f.name, cur.path);   // category folder first, else guessed from the file name
              all.push({
                id: f.id, driveFileId: f.id, added: (f.createdTime || '').slice(0, 16),      // day and time (UTC)
                title: (() => { const t = cleanDriveTitle(f.name); if (!isCodeOnlyTitle(t)) return t; const alt = cleanDriveTitle(f.originalFilename || f.description || ""); return !isCodeOnlyTitle(alt) ? alt : t; })(), rawFileName: f.originalFilename || f.name,
                author: '', category, zone: cur.zone, folderProf: cur.zone === 'advisor' ? (cur.prof || 'Unassigned') : '', magazine: cur.zone === 'magazine' ? (cur.mag || 'Magazines') : '', format: isPdf ? 'PDF' : 'EPUB',
                fileSize: f.size ? (Number(f.size) / 1048576).toFixed(1) + ' MB' : '',
                thumbnail: f.thumbnailLink ? f.thumbnailLink.replace(/=s\d+$/, '=s400') : '',
                coverColor: colorOf(f.id),
              });
            }
          }).catch((e) => {
            if (cur.id === folderId) fatal = e;                     // main folder unreadable: nothing to show
            else errors.push(`Sub-folder ${cur.id.slice(0, 10)}…: ${e.message}`);   // keep going with the other folders
          }).finally(() => { active--; pump(); });
        }
      };
      pump();
    });
    if (fatal) throw fatal;
  all.sort((a, b) => a.title.localeCompare(b.title));
  return { books: all, skipped, errors };
}

// Small form of the list, for sending and for keeping in the browser (about a third of the size).
const THUMB = 'https://lh3.googleusercontent.com/';
export const packBooks = (books) => books.map((b) => [
  b.id, b.title, b.rawFileName === b.title ? 0 : b.rawFileName, b.category, b.zone === 'stem' ? 0 : b.zone, b.folderProf || 0, b.magazine || 0,
  b.format === 'PDF' ? 0 : 1, b.fileSize ? b.fileSize.replace(' MB', '') : 0, b.thumbnail ? b.thumbnail.replace(THUMB, '~') : 0, b.added || 0,
]);
export const unpackBooks = (rows) => rows.map((r) => ({
  id: r[0], driveFileId: r[0], title: r[1], rawFileName: r[2] || r[1], author: '', category: r[3], zone: r[4] || 'stem', folderProf: r[5] || '', magazine: r[6] || '',
  format: r[7] ? 'EPUB' : 'PDF', fileSize: r[8] ? `${r[8]} MB` : '', thumbnail: r[9] ? r[9].replace(/^~/, THUMB).replace(/=s600$/, '=s400') : '', added: r[10] || '', coverColor: colorOf(r[0]),
}));

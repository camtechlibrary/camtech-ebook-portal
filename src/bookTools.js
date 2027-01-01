// Catalog Manager helper: copies of the same book.
const plain = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/\p{M}(?<![\u1780-\u17ff])/gu, '').replace(/&/g, ' and ').replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();

// Copies of one book: the same title, format and file size. Magazines are left out. The first in each group is the one to keep.
export function findCopies(books, views = {}) {
  const groups = new Map();
  for (const b of books) {
    if (b.hidden || b.zone === 'magazine' || !b.fileSize || parseFloat(b.fileSize) === 0) continue;
    const t = plain(b.title); if (t.length < 6 || !/\p{L}{3}/u.test(t)) continue;
    const k = `${t}|${b.format}|${b.fileSize}`; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(b);
  }
  const worth = (b) => (b.edited ? 1e6 : 0) + ((b.advisors || []).length ? 1e5 : 0) + (views[b.id] || 0) * 10;
  return [...groups.values()].filter((g) => g.length > 1).map((g) => g.sort((a, b) => worth(b) - worth(a) || a.id.localeCompare(b.id)));
}

// Duplicate files in Google Drive. info: file id -> { md5, size, canTrash }
// 'same' = exactly the same file. 'like' = the same title and format, and nearly the same size (5%): look at them before removing.
// Copies in different advisors' folders, or in an advisor folder and STEM, are kept on purpose. Magazines are left out.
export function findDuplicates(books, info, views = {}) {
  const place = (b) => `${b.zone}|${b.folderProf || ''}`, rows = books.filter((b) => b.zone !== 'magazine' && info.get(b.id));
  const worth = (b) => (b.hidden ? -1e9 : 0) + (b.featured || (b.required || []).length ? 1e7 : 0) + (b.edited ? 1e6 : 0) + (views[b.id] || 0) * 1e3 + ((b.advisors || []).length ? 500 : 0) + (b.category && b.category !== 'General Education' ? 100 : 0);
  const order = (g) => g.sort((a, b) => worth(b) - worth(a) || info.get(b.id).size - info.get(a.id).size || a.id.localeCompare(b.id));
  const group = (list, key) => { const m = new Map(); for (const b of list) { const k = key(b); if (!k) continue; if (!m.has(k)) m.set(k, []); m.get(k).push(b); } return [...m.values()].filter((g) => g.length > 1).map(order); };
  const same = group(rows, (b) => info.get(b.id).md5 && `${place(b)}|${info.get(b.id).md5}`);
  const gone = new Set(same.flatMap((g) => g.slice(1).map((b) => b.id))), like = [];
  for (const g of group(rows.filter((b) => !gone.has(b.id)), (b) => { const t = plain(b.title); return t.length >= 6 && /\p{L}{3}/u.test(t) && `${place(b)}|${b.format}|${t}`; })) {
    const close = g.filter((b) => { const x = info.get(b.id).size, y = info.get(g[0].id).size; return Math.abs(x - y) <= 0.05 * Math.max(x, y); });
    if (close.length > 1) like.push(close);
  }
  return [...same.map((g) => ({ kind: 'same', list: g })), ...like.map((g) => ({ kind: 'like', list: g }))];
}

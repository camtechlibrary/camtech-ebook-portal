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

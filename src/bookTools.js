// Catalog Manager helpers: author names from file names or Open Library, and copies of the same book.
const SOURCE = /\s*[([]\s*(?:z-?\s?lib(?:rary)?|1lib|b-ok|welib|libgen|anna)[^)\]]*[)\]]\s*$/i;
const NOT_A_NAME = /\b(edition|ed|press|series|publish\w*|university|guide|vol(ume)?|book|books|library|collection|handbook|introduction|programming|engineering|dummies|version|chapter|part|week|month|day|year|science|sciences|computer|computing|data|machine|learning|systems?|networks?|design|business|management|math\w*|physics|chemistry|biology|software|hardware|theory|modern|analysis|advanced|applied|practical|complete|international|global|student|students|teacher|answers|solutions|manual|notes|language|english|khmer|economics?|finance|marketing|architecture|robotics|security|artificial|intelligence|technology|digital|review|journal|magazine|texts?|graduate|undergraduate|addison|wesley|wiley|springer|mcgraw|hill|pearson|prentice|reilly|oreilly|packt|apress|manning|elsevier|cambridge|oxford|routledge|penguin|harvard|mit|ieee|isbn|pdf|epub|the|of|for|with|and the|in|on|to)\b|\d/i;
const WORD = /^(?:\p{Lu}[\p{L}\p{M}'’.-]*|de|van|von|der|den|la|le|di|da|del|bin|al|el)$/u;

// "Brian R. Binger", "Tan, Pang-Ning" -> true. Subjects, publishers and series -> false.
export function looksLikeName(s) {
  const t = String(s || '').replace(/[,;&]/g, ' ').replace(/\s+/g, ' ').trim(), w = t.split(' ');
  return w.length >= 2 && w.length <= 5 && t.length <= 60 && !NOT_A_NAME.test(t) && w.every((x) => WORD.test(x)) && w.some((x) => x.replace(/[^\p{L}]/gu, '').length > 2) && !w.some((x) => /^\p{Lu}{3,}$/u.test(x));
}
const people = (s) => s.split(s.includes(';') ? /\s*;\s*/ : /\s*(?:&|\band\b|(?<=\p{Ll}),\s*(?=\p{Lu}[\p{Ll}.]+ \p{Lu}))\s*/u).map((x) => x.replace(/,?\s*\d{4}-?(\d{4})?.*$/, '').replace(/\(.*?\)/g, '').replace(/[_\s]+/g, ' ').replace(/^[\s,.-]+|[\s,-]+$/g, '')).filter(Boolean);
const listOf = (s) => { const p = people(s); return p.length && p.every(looksLikeName) ? p.slice(0, 4).map((x) => (/^[^,]+, [^,]+$/.test(x) ? x.replace(/^([^,]+), (.+)$/, '$2 $1') : x)).join(', ') : ''; };

// Only clear patterns: "Title (Author) (source).pdf", "Title -- Author -- ...", "Title by Author.pdf". Unclear names are left alone.
export function authorFromFile(fileName) {
  const raw = String(fileName || '').replace(/\.(pdf|epub)$/i, '').replace(/_/g, ' ').trim();
  const dash = raw.split(/\s+--\s+/);
  if (dash.length >= 3) { const a = listOf(dash[1]); if (a) return a; }
  const base = raw.replace(SOURCE, '');
  if (base !== raw) { const m = base.match(/\(([^()]{4,120})\)\s*$/), a = m && listOf(m[1]); if (a) return a; }
  const by = base.match(/\bby\s+(.{4,80})$/i);
  return (by && listOf(by[1])) || '';
}

const plain = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/\p{M}(?<![\u1780-\u17ff])/gu, '').replace(/&/g, ' and ').replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();
const mainTitle = (s) => plain(String(s || '').replace(/\([^)]*\)|\[[^\]]*\]/g, ' ').replace(/\b\d+(st|nd|rd|th)\s+ed(ition)?\b/gi, ' ').split(/\s*[:;]\s*/)[0]);
// Asks Open Library. Accepts only the same title, and only when every match has the same first author.
export async function authorFromOpenLibrary(title) {
  const want = mainTitle(title), full = plain(title);
  if (want.split(' ').length < 3) return '';                          // short titles such as "Calculus" have many authors
  const r = await fetch(`https://openlibrary.org/search.json?fields=title,subtitle,author_name&limit=10&title=${encodeURIComponent(want)}`);
  if (r.status === 429 || r.status >= 500) throw new Error('BUSY');
  if (!r.ok) return '';
  const same = ((await r.json()).docs || []).filter((d) => d.author_name?.length && (mainTitle(d.title) === want || plain(`${d.title} ${d.subtitle || ''}`) === full));
  const first = new Set(same.map((d) => plain(d.author_name[0]).split(' ').sort().join(' ')));
  return first.size === 1 ? same[0].author_name.slice(0, 3).join(', ').slice(0, 120) : '';
}

// Copies of one book: the same title, format and file size. Magazines are left out. The first in each group is the one to keep.
export function findCopies(books, views = {}) {
  const groups = new Map();
  for (const b of books) {
    if (b.hidden || b.zone === 'magazine' || !b.fileSize || parseFloat(b.fileSize) === 0) continue;
    const t = plain(b.title); if (t.length < 6 || !/\p{L}{3}/u.test(t)) continue;
    const k = `${t}|${b.format}|${b.fileSize}`; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(b);
  }
  const worth = (b) => (b.edited ? 1e6 : 0) + ((b.advisors || []).length ? 1e5 : 0) + (views[b.id] || 0) * 10 + (b.author ? 1 : 0);
  return [...groups.values()].filter((g) => g.length > 1).map((g) => g.sort((a, b) => worth(b) - worth(a) || a.id.localeCompare(b.id)));
}

// Downloads a book file once and keeps it in the browser (Cache Storage), so opening it again is instant.
// Keeps the most recent MAX_BOOKS books; older ones are removed.
const CACHE = 'camtech-books-v1';
const LIST = 'camtech_book_cache_list';
const MAX_BOOKS = 25;
const keyOf = (url) => url.replace(/([?&])key=[^&]*/, '$1').replace(/[?&]$/, '');

function touch(key) {
  let list = [];
  try { list = JSON.parse(localStorage.getItem(LIST) || '[]'); } catch {}
  list = [key, ...list.filter((k) => k !== key)];
  const old = list.slice(MAX_BOOKS);
  try { localStorage.setItem(LIST, JSON.stringify(list.slice(0, MAX_BOOKS))); } catch {}
  if (old.length && 'caches' in window) caches.open(CACHE).then((c) => old.forEach((k) => c.delete(k))).catch(() => {});
}

const pending = new Map();   // same book requested twice (prefetch + open) = one download

// onProgress(loadedBytes, totalBytes) while downloading. Returns a Uint8Array.
export function loadBook(url, onProgress) {
  const key = keyOf(url);
  if (!pending.has(key)) {
    const listeners = new Set();
    const job = (async () => {
      const cache = 'caches' in window ? await caches.open(CACHE).catch(() => null) : null;
      const hit = cache && await cache.match(key).catch(() => null);
      if (hit) { touch(key); return new Uint8Array(await hit.arrayBuffer()); }
      const res = await fetch(url);
      if (!res.ok) throw new Error(`Download failed (${res.status})`);
      const total = Number(res.headers.get('content-length')) || 0;
      let bytes;
      if (res.body && res.body.getReader) {
        const reader = res.body.getReader();
        const parts = []; let loaded = 0;
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          parts.push(value); loaded += value.length;
          listeners.forEach((f) => f(loaded, total));
        }
        bytes = new Uint8Array(loaded); let off = 0;
        for (const p of parts) { bytes.set(p, off); off += p.length; }
      } else bytes = new Uint8Array(await res.arrayBuffer());
      if (cache) cache.put(key, new Response(bytes.slice(), { headers: { 'content-type': res.headers.get('content-type') || 'application/octet-stream' } })).then(() => touch(key)).catch(() => {});
      return bytes;
    })();
    job.listeners = listeners;
    pending.set(key, job);
    job.finally(() => setTimeout(() => pending.delete(key), 0)).catch(() => {});
  }
  const job = pending.get(key);
  if (onProgress) job.listeners.add(onProgress);
  return job.then((b) => b.slice());   // each caller gets its own copy (pdf.js takes ownership of the buffer)
}

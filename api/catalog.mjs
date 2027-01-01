// GET /api/catalog: the list of books in the Drive library folder.
// Vercel's edge cache keeps the answer for 15 minutes, so Drive is scanned once for everyone instead of once per visitor.
// The browser keeps it for 10 minutes, so opening the site again does not download 10,000 books again.
// If this fails, the site scans Drive from the browser as before.
import { gzipSync } from 'node:zlib';
import { crawlDrive, packBooks } from '../src/driveCrawl.js';

export const config = { maxDuration: 60 };

export default async function handler(req, res) {
  const driveKey = process.env.VITE_GDRIVE_API_KEY, folderId = process.env.VITE_GDRIVE_FOLDER_ID || '15UQ5uulCe7lyz3xQiyZp_5fqHgD59Fa1';
  const fail = (code, error) => { res.setHeader('Cache-Control', 'no-store'); return res.status(code).json({ error }); };
  if (req.method !== 'GET') return fail(405, 'GET only');
  if (!driveKey) return fail(503, 'VITE_GDRIVE_API_KEY is not set');
  try {
    const site = process.env.VERCEL_PROJECT_PRODUCTION_URL || req.headers.host || '';
    const { books, errors } = await crawlDrive({
      driveKey, folderId, advisorFolder: (process.env.VITE_ADVISOR_FOLDER_NAME || 'CamTech Advisor').trim(),
      headers: site ? { Referer: `https://${site}/` } : undefined,          // the API key may be limited to this website
    });
    if (errors.length || !books.length) return fail(502, 'The Drive scan was not complete');   // never keep a partial list
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Encoding', 'gzip');
    res.setHeader('Cache-Control', 'public, max-age=600, s-maxage=900, stale-while-revalidate=900');
    return res.status(200).send(gzipSync(JSON.stringify({ at: Date.now(), rows: packBooks(books) })));
  } catch (e) {
    console.error('catalog error', e);
    return fail(502, 'Could not read Google Drive');
  }
}

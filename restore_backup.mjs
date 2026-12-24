// Puts a portal backup back into the database. Only needed if the data was lost.
//   node restore_backup.mjs portal-backup-2026-12-24.json            shows what would be written (changes nothing)
//   node restore_backup.mjs portal-backup-2026-12-24.json --write    writes it
// Needs KV_REST_API_URL and KV_REST_API_TOKEN (Vercel -> Settings -> Environment Variables) in the terminal.
// A person who still has an account keeps their password. A restored person signs in with Google and can set a new password.
import { readFileSync } from 'node:fs';
const [file, flag] = process.argv.slice(2);
const URL_ = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL, TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
if (!file) { console.log('Usage: node restore_backup.mjs <backup file> [--write]'); process.exit(1); }
const { hashes, made } = JSON.parse(readFileSync(file, 'utf8').replace(/^\ufeff/, ''));
const count = Object.values(hashes).reduce((a, h) => a + Object.keys(h).length, 0);
console.log(`Backup from ${made}: ${Object.keys(hashes.users || {}).length} people, ${count} records.`);
if (flag !== '--write') { console.log('Nothing was changed. Add --write to restore it.'); process.exit(0); }
if (!URL_ || !TOKEN) { console.log('Set KV_REST_API_URL and KV_REST_API_TOKEN first.'); process.exit(1); }
const call = async (path, body) => { const r = await fetch(URL_ + path, { method: 'POST', headers: { Authorization: `Bearer ${TOKEN}` }, body: JSON.stringify(body) }); const j = await r.json(); if (j.error) throw new Error(j.error); return j; };
let batch = [], done = 0;
const flush = async () => { if (!batch.length) return; const out = await call('/pipeline', batch); const bad = out.find((x) => x.error); if (bad) throw new Error(bad.error); done += batch.length; batch = []; };
for (const [key, fields] of Object.entries(hashes)) for (const [f, v] of Object.entries(fields)) {
  let value = v;
  if (key === 'users') { const now = (await call('', ['HGET', 'users', f])).result; const { hash = '', salt = 'restored' } = now ? JSON.parse(now) : {}; value = JSON.stringify({ ...JSON.parse(v), hash, salt }); }
  batch.push(['HSET', key, f, value]);
  if (batch.length >= 200) await flush();
}
await flush();
console.log(`Restored ${done} records.`);

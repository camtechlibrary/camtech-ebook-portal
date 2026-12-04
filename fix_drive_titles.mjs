import zlib from 'zlib';
import dotenv from 'dotenv';
import { google } from 'googleapis';

dotenv.config({ path: '.env.production' });
dotenv.config({ path: '.env.local' });
dotenv.config();

async function getDriveClient() {
  const scopes = ['https://www.googleapis.com/auth/drive'];

  // 1. Service Account JSON (plain or base64)
  const rawJson = process.env.GOOGLE_SERVICE_ACCOUNT_JSON || process.env.GOOGLE_CREDENTIALS;
  if (rawJson) {
    const decoded = rawJson.trim().startsWith('{')
      ? rawJson
      : Buffer.from(rawJson, 'base64').toString('utf8');
    const auth = new google.auth.GoogleAuth({ credentials: JSON.parse(decoded), scopes });
    return google.drive({ version: 'v3', auth });
  }

  // 2. Service Account Email + Private Key
  const clientEmail = process.env.GOOGLE_CLIENT_EMAIL || process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL;
  const privateKey = (process.env.GOOGLE_PRIVATE_KEY || process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY || '').replace(/\\n/g, '\n');
  if (clientEmail && privateKey) {
    const auth = new google.auth.GoogleAuth({
      credentials: { client_email: clientEmail, private_key: privateKey },
      scopes
    });
    return google.drive({ version: 'v3', auth });
  }

  // 3. OAuth Refresh Token (from env or Vercel KV)
  let refreshToken = process.env.GOOGLE_REFRESH_TOKEN;
  if (!refreshToken && process.env.KV_REST_API_URL && process.env.KV_REST_API_TOKEN) {
    try {
      const kvRes = await fetch(`${process.env.KV_REST_API_URL}/get/gdrive_refresh_token`, {
        headers: { Authorization: `Bearer ${process.env.KV_REST_API_TOKEN}` }
      });
      const kvData = await kvRes.json();
      if (kvData?.result) refreshToken = kvData.result;
    } catch {}
  }

  if (process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET && refreshToken) {
    const oauth2 = new google.auth.OAuth2(
      process.env.GOOGLE_CLIENT_ID,
      process.env.GOOGLE_CLIENT_SECRET
    );
    oauth2.setCredentials({ refresh_token: refreshToken });
    return google.drive({ version: 'v3', auth: oauth2 });
  }

  const foundKeys = Object.keys(process.env).filter(k => /GOOGLE|GDRIVE|DRIVE|KV_|SUPABASE/i.test(k));
  throw new Error(`Missing Drive write credentials. Found keys: ${foundKeys.join(', ') || 'none'}`);
}

function stripCodePrefix(rawName) {
  return rawName
    .replace(/^10[\.\s_]\d{4,5}[/\.\s_\-][\d\.\s_\-]+/gi, '')
    .replace(/^(?:978|979)[\s_\-]*[\d\s_\-]{9,17}/g, '')
    .replace(/^\d{4,}[\s_\-]+\d+[\s_\-]*/g, '')
    .replace(/^\d{4,}[\s_\-]+/g, '')
    .replace(/^[_\-\s]+/, '')
    .trim();
}

async function lookupByCode(rawName) {
  const doiMatch = rawName.match(/(10\.\d{4,9}\/[-._;()/:A-Z0-9]+)/i) ||
                   rawName.replace(/[\s_]+/g, '/').match(/(10\.\d{4,9}\/[^\s]+)/i);
  if (doiMatch) {
    try {
      const res = await fetch(`https://api.crossref.org/works/${encodeURIComponent(doiMatch[1])}`);
      if (res.ok) {
        const data = await res.json();
        const title = data?.message?.title?.[0];
        if (title && title.length > 3) return title;
      }
    } catch {}
  }

  const digits = rawName.replace(/[^0-9X]/gi, '');
  const isbnMatch = digits.match(/(97[89]\d{10}|\d{9}[\dX])/i);
  if (isbnMatch) {
    try {
      const isbn = isbnMatch[1];
      const res = await fetch(`https://openlibrary.org/api/books?bibkeys=ISBN:${isbn}&format=json&jscmd=data`);
      if (res.ok) {
        const data = await res.json();
        const title = data?.[`ISBN:${isbn}`]?.title;
        if (title && title.length > 3) return title;
      }
    } catch {}
  }
  return null;
}

async function extractCoverTitleFromDrive(drive, fileId) {
  try {
    const res = await drive.files.get(
      { fileId, alt: 'media' },
      { responseType: 'arraybuffer', headers: { Range: 'bytes=0-800000' } }
    );
    const buf = Buffer.from(res.data);
    const rawText = buf.toString('latin1');

    const metaMatch = rawText.match(/\/Title\s*\(([^()]{4,120})\)/);
    if (metaMatch && /[a-zA-Z]{4,}/.test(metaMatch[1]) && !/untitled|microsoft|adobe|doi|10\.\d+/i.test(metaMatch[1])) {
      return metaMatch[1].trim();
    }

    const chunks = [];
    const streamRegex = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
    let m;
    while ((m = streamRegex.exec(rawText)) !== null && chunks.length < 12) {
      try {
        const compressed = buf.subarray(m.index + m[0].indexOf('\n') + 1, m.index + m[0].lastIndexOf('endstream') - 1);
        chunks.push(zlib.inflateSync(compressed).toString('latin1'));
      } catch {}
    }

    const joined = chunks.join('\n');
    const textTokens = [...joined.matchAll(/\(([^()]{3,100})\)/g)].map(x => x[1].trim());
    const skip = /http|www|isbn|doi|copyright|page|pdf|font|stream|obj|catalog|type|xml|adobe|rights|reserved|springer|nature|elsevier|wiley|palgrave|cambridge|oxford|edition|vol\.|volume/i;
    const candidates = textTokens.filter(t => t.length > 4 && /[a-zA-Z]{3,}/.test(t) && !skip.test(t));

    if (candidates.length > 0) {
      return candidates.slice(0, 6).join(' ').replace(/\s+/g, ' ').trim().slice(0, 110);
    }
  } catch {}
  return null;
}

async function main() {
  const drive = await getDriveClient();
  const folderId =
    process.env.GOOGLE_DRIVE_FOLDER_ID ||
    process.env.VITE_GDRIVE_FOLDER_ID ||
    process.env.GDRIVE_FOLDER_ID ||
    process.env.DRIVE_FOLDER_ID;

  const query = folderId
    ? `'${folderId}' in parents and mimeType='application/pdf' and trashed=false`
    : `mimeType='application/pdf' and trashed=false`;

  let pageToken = null;
  let fixed = 0;
  let checked = 0;

  console.log('🔍 Scanning Google Drive PDFs for code-prefixed and number-only titles...\n');

  do {
    const res = await drive.files.list({
      q: query,
      fields: 'nextPageToken, files(id, name)',
      pageSize: 500,
      pageToken
    });

    for (const file of res.data.files || []) {
      checked++;
      const nameNoExt = file.name.replace(/\.pdf$/i, '');
      let newTitle = stripCodePrefix(nameNoExt);

      if (!newTitle || !/[a-zA-Z]{3,}/.test(newTitle)) {
        newTitle = (await lookupByCode(nameNoExt)) || (await extractCoverTitleFromDrive(drive, file.id));
      }

      if (newTitle && newTitle !== nameNoExt && /[a-zA-Z]{3,}/.test(newTitle)) {
        const cleanFilename = `${newTitle.replace(/[/\\?%*:|"<>]/g, '-').trim()}.pdf`;
        try {
          await drive.files.update({
            fileId: file.id,
            requestBody: { name: cleanFilename }
          });
          fixed++;
          console.log(`✅ [${fixed}] "${file.name}" ➔ "${cleanFilename}"`);
        } catch (err) {
          console.error(`❌ Could not rename "${file.name}": ${err.message}`);
        }
      }
    }
    pageToken = res.data.nextPageToken;
  } while (pageToken);

  console.log(`\n🎉 Done! Checked ${checked} books and fixed ${fixed} titles in Google Drive.`);
}

main();

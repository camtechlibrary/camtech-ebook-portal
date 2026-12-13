const ROOT_FOLDER_ID = '15UQ5uulCe7lyz3xQiyZp_5fqHgD59Fa1';

function myFunction() {
  cleanCamTechDriveFiles();
}

function cleanCamTechDriveFiles() {
  const startTime = Date.now();
  const props = PropertiesService.getScriptProperties();
  const root = DriveApp.getFolderById(ROOT_FOLDER_ID);
  const queue = [root];
  let scanned = 0, renamed = 0;

  while (queue.length > 0) {
    if (Date.now() - startTime > 300000) {
      Logger.log(`Paused at 5 mins: scanned ${scanned}, renamed ${renamed}. Click Run again to continue.`);
      return;
    }

    const folder = queue.shift();
    const subfolders = folder.getFolders();
    while (subfolders.hasNext()) queue.push(subfolders.next());

    const files = folder.getFiles();
    while (files.hasNext()) {
      const file = files.next();
      const oldName = file.getName();
      if (!/\.(pdf|epub)$/i.test(oldName)) continue;
      scanned++;

      let newName = stripLeadingNumbers(oldName);

      // If filename is still number/DOI-only (e.g. "10.1007@978-3-319-....pdf" or "-168037790553.pdf")
      if (isCodeOnly(newName)) {
        const fileId = file.getId();
        if (!props.getProperty('skip_' + fileId)) {
          const resolved = lookupRealTitle(oldName);
          if (resolved) {
            const ext = (oldName.match(/\.(pdf|epub)$/i) || ['', '.pdf'])[0];
            const safeTitle = resolved.replace(/[\\/:*?"<>|]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 150);
            newName = safeTitle + ext;
          } else {
            props.setProperty('skip_' + fileId, '1');
          }
        }
      }

      if (newName && newName !== oldName) {
        file.setName(newName);
        renamed++;
        if (renamed % 25 === 0) Logger.log(`Renamed ${renamed}: ${oldName} -> ${newName}`);
      }
    }
  }
  Logger.log(`FINISHED! Scanned ${scanned} files, renamed ${renamed} files in Google Drive.`);
}

function stripLeadingNumbers(filename) {
  const extMatch = filename.match(/\.(pdf|epub)$/i);
  const ext = extMatch ? extMatch[0] : '';
  let base = ext ? filename.slice(0, -ext.length) : filename;

  base = base.replace(/^[\s._-]+/, '');
  base = base.replace(/^10[\.\s_-]\d{4,9}[@%/\.\s_-]+[\d@%/\.\s_-]+(?=\S)/i, '');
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
    const isQtyWord = /^(?:problems|tips|tricks|ways|rules|steps|days|ideas|projects|questions|puzzles|exercises|examples|facts|things|lessons|secrets|mistakes|words|models|books|degrees)\b/i.test(rest);
    const is3or4Id = (numStr.length === 3 || numStr.length === 4) && !isYear && num !== 100 && num !== 1000 && !isQtyWord;

    if ((isLeadingZero || is5Plus || is3or4Id) && /[a-zA-Z]/.test(rest)) {
      base = rest;
      continue;
    }
    break;
  }

  base = base.replace(/\s+/g, ' ').trim();
  return /[a-zA-Z]/.test(base) ? base + ext : filename;
}

function isCodeOnly(name) {
  const base = name.replace(/\.(pdf|epub)$/i, '');
  const letters = base.replace(/\b(?:isbn|doi|vol|ed|no|id|book|doc|part|pt|ch)\b/gi, '').replace(/[^a-zA-Z]/g, '');
  return letters.length < 3 && /\d{3,}/.test(base);
}

function lookupRealTitle(rawName) {
  const raw = rawName.replace(/\.(pdf|epub)$/i, '').replace(/^[\s._-]+/, '');
  const digits = raw.replace(/[^0-9X]/gi, '');
  const isbnMatch = digits.match(/(97[89]\d{10})/) || raw.match(/(?:^|[^0-9])(\d{9}[\dX])(?:[^0-9]|$)/i);
  const isbn = isbnMatch ? isbnMatch[1] : null;

  let doi = null;
  const doiMatch = raw.match(/^(10\.\d{4,9})[@%/\s_-]+(.+)$/);
  if (doiMatch) {
    const suffix = /^97[89][\s_-]*\d/.test(doiMatch[2])
      ? doiMatch[2].trim().replace(/[\s_]+/g, '-')
      : doiMatch[2].trim().replace(/[\s_]+/g, '/');
    doi = doiMatch[1] + '/' + suffix;
  }

  const urls = [];
  if (doi) urls.push('https://api.crossref.org/works/' + encodeURIComponent(doi));
  if (isbn) {
    urls.push('https://api.crossref.org/works?filter=isbn:' + isbn + '&rows=1');
    urls.push('https://openlibrary.org/api/books?bibkeys=ISBN:' + isbn + '&format=json&jscmd=data');
    urls.push('https://www.googleapis.com/books/v1/volumes?q=isbn:' + isbn);
  }

  for (const url of urls) {
    try {
      const res = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
      if (res.getResponseCode() !== 200) continue;
      const data = JSON.parse(res.getContentText());
      const title =
        (data.message && data.message.title && data.message.title[0]) ||
        (data.message && data.message.items && data.message.items[0] && data.message.items[0].title && data.message.items[0].title[0]) ||
        (isbn && data['ISBN:' + isbn] && data['ISBN:' + isbn].title) ||
        (data.items && data.items[0] && data.items[0].volumeInfo && data.items[0].volumeInfo.title);
      if (title && !isCodeOnly(title) && title.length > 3) return title;
    } catch (e) {}
  }
  return null;
}
// Used by the site and by api/portal.mjs. Files that carry the mark of a website sharing books without permission are for reading on the site only:
// the library may not hand them out, so they cannot be requested or approved.
const MARK = /z-lib|zlibrary|zlib\.(org|is|pub)|z[-_ ]library|\b1lib\.|ocean[-_ ]?of[-_ ]?pdf|anna.?s[-_ ]archive|libgen|library[-_ ]genesis|pdfdrive/i;
export const siteOnly = (...names) => names.some((n) => MARK.test(String(n || '')));
export const FILE_DAYS = 7;                       // how long an approved file can be downloaded

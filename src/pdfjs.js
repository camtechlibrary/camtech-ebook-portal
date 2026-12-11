// One shared pdf.js setup for the whole site.
// isEvalSupported: false blocks the font-code attack in CVE-2024-4367 (a crafted PDF running JavaScript),
// and is kept as a second layer of safety even on the fixed pdf.js version.
import * as pdfjsLib from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;

export function openPdf(src) {
  const opts = typeof src === 'string' ? { url: src } : { ...src };
  return pdfjsLib.getDocument({ ...opts, isEvalSupported: false });
}
export default pdfjsLib;

// Gets a file ready in the browser and sends it to /api/xray.
// Small PDFs go up as-is so the AI can see tables and layout. Large PDFs are compressed here:
// pages are redrawn as lighter images (money pages first) into a small PDF, sent with the text of
// every page. Excel and CSV are turned into text. Nothing is saved anywhere.

const MAX_FILE = 150 * 1024 * 1024;     // 150 MB
const MAX_RAW_PDF = 3 * 1024 * 1024;    // up to 3 MB, send the PDF itself (fits the server's upload limit)
const PDF_BUDGET = 2.6 * 1024 * 1024;   // a compressed PDF stays under this, so the upload fits the 4.5 MB limit
const MAX_IMG_PAGES = 100;              // the AI reads at most 100 PDF pages
const TEXT_WITH_PDF = 150000;           // text sent alongside a compressed PDF
const MAX_TEXT = 350000;                // about 90k tokens of text

export class XrayError extends Error { constructor(msg, code) { super(msg); this.code = code || ''; } }

const toBase64 = (buf) => {
  let bin = '';
  const bytes = new Uint8Array(buf);
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(bin);
};

const extOf = (name) => (String(name).toLowerCase().match(/\.([a-z0-9]+)$/) || [])[1] || '';

export async function openPdf(buf) {
  const pdfjs = await import('pdfjs-dist');
  const worker = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
  pdfjs.GlobalWorkerOptions.workerSrc = worker;
  return pdfjs.getDocument({ data: new Uint8Array(buf) }).promise;
}

// Rebuild lines from text positions so tables keep their rows.
async function pageText(page) {
  const tc = await page.getTextContent();
  const rows = new Map();
  tc.items.forEach((it) => {
    if (!it.str || !it.str.trim()) return;
    const y = Math.round(it.transform[5] / 2) * 2;
    if (!rows.has(y)) rows.set(y, []);
    rows.get(y).push({ x: it.transform[4], s: it.str });
  });
  return [...rows.entries()].sort((a, b) => b[0] - a[0]).map(([, items]) => items.sort((a, b) => a.x - b.x).map((i) => i.s.trim()).join(' | ')).join('\n');
}

export async function pdfToText(buf, maxPages = 150) {
  const doc = await openPdf(buf);
  const pages = Math.min(doc.numPages, maxPages);
  let out = '';
  for (let p = 1; p <= pages && out.length < MAX_TEXT; p++) {
    out += `\n\n--- Page ${p} ---\n` + await pageText(await doc.getPage(p));
  }
  if (out.replace(/[\s|-]|Page \d+/g, '').length < 200) {
    throw new XrayError('This PDF looks like a scan with no readable text. Try a PDF exported from the original system, or an Excel version.');
  }
  return { text: out.slice(0, MAX_TEXT), note: doc.numPages > pages ? `Only the first ${pages} of ${doc.numPages} pages were read.` : '' };
}

// Pages that usually hold the numbers an X-Ray needs.
const MONEY = /rent roll|unit mix|operating|income|expense|net operating|\bnoi\b|pro ?forma|t-?12|trailing|cap rate|asking price|offering price|price per|financial|summary|occupan|rent comp|sales comp|highlights|valuation|debt|loan|\$\s?\d/gi;

async function renderJpeg(page, width, quality) {
  const v1 = page.getViewport({ scale: 1 });
  const scale = Math.min(width / v1.width, 3);
  const vp = page.getViewport({ scale });
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(vp.width)); canvas.height = Math.max(1, Math.round(vp.height));
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: ctx, viewport: vp }).promise;
  const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', quality));
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const out = { bytes, w: v1.width, h: v1.height };
  canvas.width = 0; canvas.height = 0;
  return out;
}

async function compressPdf(buf, onStage, bytes) {
  const say = (m) => { try { onStage && onStage(m); } catch (e) { /* ignore */ } };
  const doc = await openPdf(buf);
  const n = Math.min(doc.numPages, 400);
  // 1. Text of every page, and a score for how likely each page holds the numbers.
  let text = '';
  const scores = [];
  for (let p = 1; p <= n; p++) {
    if (p === 1 || p % 5 === 0) say(`Compressing your large PDF: reading page ${p} of ${n}`);
    const page = await doc.getPage(p);
    const t = await pageText(page);
    if (text.length < MAX_TEXT) text += `\n\n--- Page ${p} ---\n` + t;
    scores.push({ p, s: (t.match(MONEY) || []).length + (p <= 2 ? 1000 : 0) + (t.trim().length < 40 ? 3 : 0) });
    page.cleanup();
  }
  const ranked = scores.slice().sort((a, b) => b.s - a.s || a.p - b.p).map((x) => x.p);
  // 2. Pick the sharpest image setting that fits, measured on a few of the key pages.
  const TIERS = [[1400, 0.7], [1200, 0.62], [1050, 0.52], [900, 0.45], [780, 0.4]];
  const sample = ranked.slice(0, 3);
  const want = Math.min(n, MAX_IMG_PAGES);
  let tier = TIERS[TIERS.length - 1], avg = 0;
  for (const t of TIERS) {
    let sum = 0;
    for (const p of sample) { const pg = await doc.getPage(p); sum += (await renderJpeg(pg, t[0], t[1])).bytes.length; pg.cleanup(); }
    avg = sum / sample.length;
    tier = t;
    if (avg * want * 1.1 <= PDF_BUDGET) break;
  }
  const take = Math.max(1, Math.min(want, Math.floor(PDF_BUDGET / (avg * 1.1))));
  const chosen = ranked.slice(0, take).sort((a, b) => a - b);
  // 3. Draw the chosen pages into a small PDF, stopping before it gets too big.
  const { jsPDF } = await import('jspdf');
  let pdf = null, total = 0, kept = 0;
  for (let i = 0; i < chosen.length; i++) {
    if (i % 3 === 0) say(`Compressing your large PDF: page ${i + 1} of ${chosen.length}`);
    const pg = await doc.getPage(chosen[i]);
    const img = await renderJpeg(pg, tier[0], tier[1]);
    pg.cleanup();
    if (total + img.bytes.length > PDF_BUDGET && kept > 0) continue;
    const fmt = [img.w, img.h];
    if (!pdf) pdf = new jsPDF({ unit: 'pt', format: fmt, orientation: img.w > img.h ? 'l' : 'p', compress: true });
    else pdf.addPage(fmt, img.w > img.h ? 'l' : 'p');
    pdf.addImage(img.bytes, 'JPEG', 0, 0, img.w, img.h, undefined, 'NONE');
    total += img.bytes.length; kept++;
  }
  const out = pdf.output('arraybuffer');
  const textOk = text.replace(/[\s|-]|Page \d+/g, '').length >= 200;
  const mb = Math.max(1, Math.round((bytes || 0) / 1048576));
  return {
    kind: 'pdf', data: toBase64(out), text: textOk ? text.slice(0, TEXT_WITH_PDF) : '',
    compressed: { pages: n, kept },
    note: kept < n
      ? `This ${mb} MB PDF was compressed to fit. The ${kept} pages most likely to hold the numbers were read in full${textOk ? ', plus the text of all ' + n + ' pages' : ''}.`
      : `This ${mb} MB PDF was compressed to fit. All ${n} pages were read.`,
  };
}

async function excelToText(file) {
  const readXlsx = (await import('read-excel-file/browser')).default;
  const sheets = await readXlsx(file);
  let out = '';
  for (const sh of sheets) {
    out += `\n\n--- Sheet: ${sh.sheet} ---\n`;
    for (const row of sh.data) {
      const cells = row.map((c) => (c == null ? '' : c instanceof Date ? c.toISOString().slice(0, 10) : String(c)));
      if (cells.some((c) => c.trim())) out += cells.join(' | ') + '\n';
      if (out.length > MAX_TEXT) break;
    }
  }
  return { text: out.slice(0, MAX_TEXT), note: '' };
}

// Password-protected PDFs carry an /Encrypt entry near the start or in the trailer at the end.
const isEncrypted = (buf) => {
  const head = new Uint8Array(buf, 0, Math.min(buf.byteLength, 4096));
  const tail = new Uint8Array(buf, Math.max(0, buf.byteLength - 65536));
  const s = (b) => { let o = ''; for (let i = 0; i < b.length; i++) o += String.fromCharCode(b[i]); return o; };
  return /\/Encrypt\s/.test(s(head)) || /\/Encrypt\s/.test(s(tail));
};
const PASSWORD = 'This PDF is password-protected. Open it, save a copy without the password (or print it to PDF), then upload that.';

export async function prepareFile(file, onStage) {
  try { return await prepareInner(file, onStage); } catch (e) {
    if (e instanceof XrayError) throw e;
    if (e && /password/i.test(String(e.name) + ' ' + String(e.message))) throw new XrayError(PASSWORD);
    throw new XrayError('We couldn’t open that file. It may be damaged or in an unusual format. Try exporting it again, or save it as a PDF or Excel file.');
  }
}

async function prepareInner(file, onStage) {
  if (!file) throw new XrayError('Choose a file first.');
  if (file.size > MAX_FILE) throw new XrayError('That file is over 150 MB. Try a smaller export, or just the pages you need.');
  const ext = extOf(file.name);
  if (ext === 'pdf' || file.type === 'application/pdf') {
    const buf = await file.arrayBuffer();
    if (buf.byteLength < 200 || !/%PDF/.test(String.fromCharCode(...new Uint8Array(buf, 0, Math.min(1024, buf.byteLength))))) throw new XrayError('That PDF looks damaged or empty. Try exporting it again.');
    if (isEncrypted(buf)) throw new XrayError(PASSWORD);
    if (buf.byteLength <= MAX_RAW_PDF) return { name: file.name, kind: 'pdf', data: toBase64(buf) };
    try {
      return { name: file.name, ...(await compressPdf(buf.slice(0), onStage, file.size)) };
    } catch (e) {
      // Fall back to text only if the browser can't redraw the pages.
      const { text, note } = await pdfToText(buf);
      return { name: file.name, kind: 'text', text, note };
    }
  }
  if (ext === 'xlsx' || ext === 'xlsm') {
    let r;
    try { r = await excelToText(file); } catch (e) { throw new XrayError(/password|encrypt/i.test(String(e && e.message)) ? 'This Excel file is password-protected. Save a copy without the password, then upload that.' : 'We couldn’t open that Excel file. Try saving it again as .xlsx, or export a PDF or CSV.'); }
    if (r.text.replace(/[\s|-]|Sheet:/g, '').length < 40) throw new XrayError('That Excel file looks empty. Check that the sheet with the numbers is included.');
    return { name: file.name, kind: 'text', ...r };
  }
  if (ext === 'xls') throw new XrayError('Older .xls files aren’t supported. Open it in Excel and save as .xlsx, or export a PDF or CSV.');
  if (ext === 'csv' || ext === 'txt' || ext === 'tsv') {
    const text = await file.text();
    if (text.replace(/[\s,;|\t]/g, '').length < 40) throw new XrayError('That file looks empty. Try another export.');
    return { name: file.name, kind: 'text', text: text.slice(0, MAX_TEXT), note: '' };
  }
  if (['doc', 'docx', 'pages', 'numbers', 'key', 'ppt', 'pptx'].includes(ext)) throw new XrayError('perdoor reads PDF, Excel (.xlsx) and CSV files. Export this one as a PDF, then upload it.');
  if (['png', 'jpg', 'jpeg', 'heic', 'gif', 'webp'].includes(ext)) throw new XrayError('perdoor reads PDF, Excel (.xlsx) and CSV files, not photos. If you only have pictures, combine them into a PDF first.');
  if (['zip', 'rar', '7z'].includes(ext)) throw new XrayError('Unzip the folder first, then upload the OM, rent roll or T12 on its own.');
  throw new XrayError('That file type isn’t supported. Use a PDF, Excel (.xlsx) or CSV.');
}

import { authHeader, setAccount, setGuestUsed } from '../lib/account.js';

// prop: the property this X-Ray belongs to, when known ({ key, name, address }), so more X-Rays of a property
// that's already counted are included instead of using another property.
export async function runXray(prepared, expect, mode, question, prop) {
  const p = prop || {};
  let res;
  try {
    res = await fetch('/api/xray', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeader() },
      body: JSON.stringify({ ...prepared, expect: expect || null, mode: mode || null, question: question || undefined, prop: p.key || undefined, propName: p.name || undefined, propAddr: p.address || undefined }),
    });
  } catch (e) {
    throw new XrayError('We couldn’t reach perdoor. Check your connection and try again.');
  }
  let body = null;
  try { body = await res.json(); } catch (e) { /* not JSON */ }
  if (!res.ok || !body || body.error) {
    if (res.status === 401 && body && body.code === 'signin') { if (body.guestUsed) setGuestUsed(body.guestUsed); throw new XrayError(body.error, 'signin'); }
    if (res.status === 402 && body && body.code === 'upgrade') { setAccount(body.account); throw new XrayError(body.error, 'upgrade'); }
    if (res.status === 413) throw new XrayError('That file is too large to send. Try a smaller export, or an Excel version.');
    if (res.status === 504) throw new XrayError('That took too long. Try again, or upload just the key pages.');
    if (res.status === 429) throw new XrayError((body && body.error) || 'perdoor has hit its daily limit. Please come back tomorrow.', 'limit');
    throw new XrayError((body && body.error) || 'Something went wrong reading that file. Please try again.');
  }
  if (body.account) setAccount(body.account);
  if (body.guest && body.guest.used) setGuestUsed(body.guest.used);
  return body; // { type, data }
}

// A quick guess at the document type from its words, so the working screen can say what it's reading.
// The AI makes the final call; this only sets the label while it works.
export async function guessType(file, prepared) {
  return (await readHints(file, prepared)).type;
}

// Reads the start of the file once for a type guess plus the units and city/state, so the
// working screen can fill in "About this deal" before the AI finishes.
export async function readHints(file, prepared) {
  let text = prepared && prepared.text;
  if (!text && prepared && prepared.kind === 'pdf') {
    try { text = (await pdfToText(await file.arrayBuffer(), 8)).text; } catch (e) { text = ''; }
  }
  const t = String(text || '').slice(0, 120000).toLowerCase() + ' ' + String(file.name || '').toLowerCase();
  const count = (words) => words.reduce((n, w) => n + (t.split(w).length - 1), 0);
  const cap = (n, m) => Math.min(n, m);
  const score = {
    om: count(['offering memorandum', 'call for offers', 'investment highlights', 'the offering']) * 5 + count(['confidentiality', 'executive summary', 'investment summary', 'offering price', 'pricing', 'location overview', 'broker']) * 2,
    rent_roll: count(['rent roll', 'rentroll']) * 5 + count(['move-in', 'move in', 'lease start', 'lease end', 'lease expiration', 'market rent', 'resident', 'tenant', 'deposit', 'unit type']) * 2 + cap(count(['1 br', '2 br', '3 br', '1 bed', '2 bed', '1bd', '2bd', '1x1', '2x2']), 10),
    t12: count(['operating statement', 'income statement', 'trailing 12', 'trailing twelve', 't12', 't-12']) * 5 + count(['net operating income', 'total operating expenses', 'total income', 'effective gross', 'payroll', 'utilities', 'repairs']) * 2,
  };
  const best = Object.entries(score).sort((a, b) => b[1] - a[1]);
  const type = best[0][1] >= 6 && best[0][1] >= best[1][1] * 1.5 ? best[0][0] : null;
  return { type, ...dealFromText(String(text || '').slice(0, 120000)) };
}

const ST = ['AL','AK','AZ','AR','CA','CO','CT','DE','DC','FL','GA','HI','ID','IL','IN','IA','KS','KY','LA','ME','MD','MA','MI','MN','MS','MO','MT','NE','NV','NH','NJ','NM','NY','NC','ND','OH','OK','OR','PA','RI','SC','SD','TN','TX','UT','VT','VA','WA','WV','WI','WY'];
const most = (arr) => { const c = {}; arr.forEach((x) => { c[x] = (c[x] || 0) + 1; }); return Object.entries(c).sort((a, b) => b[1] - a[1])[0]?.[0] || null; };
export function dealFromText(text) {
  const units = most([...text.matchAll(/\b(\d{1,3}(?:,\d{3})|\d{2,4})[\s-]*(?:units?\b|-unit\b|unit apartment|apartment homes|doors\b)/gi)].map((m) => m[1].replace(/,/g, '')).filter((u) => +u >= 4 && +u <= 5000));
  const places = [...text.matchAll(/\b([A-Z][a-zA-Z.'-]+(?: [A-Z][a-zA-Z.'-]+){0,2}),\s*([A-Z]{2})\b(?:\s+\d{5})?/g)].filter((m) => ST.includes(m[2])).map((m) => m[1].replace(/^(?:Suite|Ste|Unit)\b.*$/, '').trim() + '|' + m[2]).filter((x) => !x.startsWith('|'));
  const place = most(places);
  return { units: units || null, city: place ? place.split('|')[0] : null, state: place ? place.split('|')[1] : null };
}
export function dealFromAddress(address) {
  const m = /([A-Z][a-zA-Z.' -]+?),\s*([A-Z]{2})\b/.exec(String(address || ''));
  if (!m || !ST.includes(m[2])) return {};
  const city = m[1].split(',').pop().replace(/^\d+\s.*\s(?=[A-Z][a-z]+$)/, '').trim();
  return { city, state: m[2] };
}

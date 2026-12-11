// Gets a file ready in the browser and sends it to /api/xray.
// Small PDFs go up as-is so the AI can see tables and layout. Large PDFs, Excel and CSV
// are turned into text here first, which keeps the upload small. Nothing is saved anywhere.

const MAX_FILE = 40 * 1024 * 1024;      // 40 MB: larger than any normal OM
const MAX_RAW_PDF = 3 * 1024 * 1024;    // up to 3 MB, send the PDF itself (fits the server's upload limit)
const MAX_TEXT = 350000;                // about 90k tokens of text

export class XrayError extends Error {}

const toBase64 = (buf) => {
  let bin = '';
  const bytes = new Uint8Array(buf);
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(bin);
};

const extOf = (name) => (String(name).toLowerCase().match(/\.([a-z0-9]+)$/) || [])[1] || '';

async function pdfToText(buf, maxPages = 150) {
  const pdfjs = await import('pdfjs-dist');
  const worker = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
  pdfjs.GlobalWorkerOptions.workerSrc = worker;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(buf) }).promise;
  const pages = Math.min(doc.numPages, maxPages);
  let out = '';
  for (let p = 1; p <= pages && out.length < MAX_TEXT; p++) {
    const page = await doc.getPage(p);
    const tc = await page.getTextContent();
    // Rebuild lines from text positions so tables keep their rows.
    const rows = new Map();
    tc.items.forEach((it) => {
      if (!it.str || !it.str.trim()) return;
      const y = Math.round(it.transform[5] / 2) * 2;
      if (!rows.has(y)) rows.set(y, []);
      rows.get(y).push({ x: it.transform[4], s: it.str });
    });
    const lines = [...rows.entries()].sort((a, b) => b[0] - a[0]).map(([, items]) => items.sort((a, b) => a.x - b.x).map((i) => i.s.trim()).join(' | '));
    out += `\n\n--- Page ${p} ---\n` + lines.join('\n');
  }
  if (out.replace(/[\s|-]|Page \d+/g, '').length < 200) {
    throw new XrayError('This PDF looks like a scan with no readable text. Try a PDF exported from the original system, or an Excel version.');
  }
  return { text: out.slice(0, MAX_TEXT), note: doc.numPages > pages ? `Only the first ${pages} of ${doc.numPages} pages were read.` : '' };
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

export async function prepareFile(file) {
  if (!file) throw new XrayError('Choose a file first.');
  if (file.size > MAX_FILE) throw new XrayError('That file is over 40 MB. Try a smaller export, or just the pages you need.');
  const ext = extOf(file.name);
  if (ext === 'pdf' || file.type === 'application/pdf') {
    const buf = await file.arrayBuffer();
    if (buf.byteLength <= MAX_RAW_PDF) return { name: file.name, kind: 'pdf', data: toBase64(buf) };
    const { text, note } = await pdfToText(buf);
    return { name: file.name, kind: 'text', text, note };
  }
  if (ext === 'xlsx' || ext === 'xlsm') { const r = await excelToText(file); return { name: file.name, kind: 'text', ...r }; }
  if (ext === 'xls') throw new XrayError('Older .xls files aren’t supported. Open it in Excel and save as .xlsx, or export a PDF or CSV.');
  if (ext === 'csv' || ext === 'txt' || ext === 'tsv') {
    const text = await file.text();
    return { name: file.name, kind: 'text', text: text.slice(0, MAX_TEXT), note: '' };
  }
  throw new XrayError('That file type isn’t supported. Use a PDF, Excel (.xlsx) or CSV.');
}

export async function runXray(prepared, expect, mode, question) {
  let res;
  try {
    res = await fetch('/api/xray', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...prepared, expect: expect || null, mode: mode || null, question: question || undefined }),
    });
  } catch (e) {
    throw new XrayError('We couldn’t reach perdoor. Check your connection and try again.');
  }
  let body = null;
  try { body = await res.json(); } catch (e) { /* not JSON */ }
  if (!res.ok || !body || body.error) {
    if (res.status === 413) throw new XrayError('That file is too large to send. Try a smaller export, or an Excel version.');
    if (res.status === 504) throw new XrayError('That took too long. Try again, or upload just the key pages.');
    throw new XrayError((body && body.error) || 'Something went wrong reading that file. Please try again.');
  }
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

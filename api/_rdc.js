// ZIP-code housing market data from Realtor.com Economic Research (monthly listing data).
// Attribution to "Realtor.com® Economic Research" with a link to their data library is shown wherever it's used.
// A monthly job reads their ZIP history file once and keeps the latest 13 months per ZIP in Redis,
// so a Location X-Ray only reads one small key.
import { redis, hasStore } from './_store.js';

const env = (n) => process.env[n] || '';
const URL_HISTORY = () => env('RDC_ZIP_URL') || 'https://econdata.s3-us-west-2.amazonaws.com/Reports/Core/RDC_Inventory_Core_Metrics_Zip_History.csv';
export const RDC_LINK = 'https://www.realtor.com/research/data/';
const KEEP_MONTHS = 13;
// Columns kept, in this order (missing ones are left blank).
const COLS = ['median_listing_price', 'median_listing_price_per_square_foot', 'active_listing_count', 'median_days_on_market', 'new_listing_count', 'pending_listing_count', 'price_reduced_share', 'median_listing_price_yy', 'active_listing_count_yy'];

// Split one CSV line, honoring quotes ("phoenix, az" stays one field).
function splitCsv(line) {
  if (line.indexOf('"') < 0) return line.split(',');
  const out = []; let cur = '', q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) { if (c === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true;
    else if (c === ',') { out.push(cur); cur = ''; }
    else cur += c;
  }
  out.push(cur);
  return out;
}

// Stream the file (it's large) and stop once the months are older than we need.
export async function refreshRdc() {
  if (!hasStore()) throw new Error('No database.');
  const r = await fetch(URL_HISTORY(), { headers: { 'User-Agent': 'perdoor.com (hello@perdoor.com)' } });
  if (!r.ok || !r.body) throw new Error('Realtor.com file: HTTP ' + r.status);
  const reader = r.body.getReader();
  const dec = new TextDecoder();
  let buf = '', head = null, ix = null, im = -1, iz = -1, rows = 0, stopped = false;
  const byZip = new Map();
  const months = new Set();
  let newest = null;
  const take = (line) => {
    if (!line) return;
    const f = splitCsv(line);
    if (!head) {
      head = f.map((h) => h.trim().replace(/^"|"$/g, ''));
      im = head.indexOf('month_date_yyyymm'); iz = head.indexOf('postal_code');
      ix = COLS.map((c) => head.indexOf(c));
      if (im < 0 || iz < 0) throw new Error('Realtor.com file: unexpected columns ' + head.slice(0, 6).join(','));
      return;
    }
    const m = String(f[im] || '').replace(/"/g, '');
    if (!/^\d{6}$/.test(m)) return;
    if (!newest || m > newest) newest = m;
    months.add(m);
    // Rows run newest month first: once we're past the 13 months we keep, stop reading.
    if (months.size > KEEP_MONTHS + 1 && m < [...months].sort().reverse()[KEEP_MONTHS]) { stopped = true; return; }
    const zip = String(f[iz] || '').replace(/"/g, '').padStart(5, '0');
    if (!/^\d{5}$/.test(zip)) return;
    rows++;
    const list = byZip.get(zip) || [];
    list.push([m, ...ix.map((i) => { const v = i < 0 ? '' : String(f[i] || '').replace(/"/g, ''); const n = Number(v); return v === '' || !isFinite(n) ? null : n; })]);
    byZip.set(zip, list);
  };
  while (!stopped) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let nl;
    while (!stopped && (nl = buf.indexOf('\n')) >= 0) { take(buf.slice(0, nl).replace(/\r$/, '')); buf = buf.slice(nl + 1); }
  }
  if (!stopped && buf) take(buf);
  try { await reader.cancel(); } catch (e) { /* already closed */ }
  if (!byZip.size) throw new Error('Realtor.com file: no rows read.');
  // Store: newest 13 months per ZIP, a few hundred keys per request.
  const keep = [...months].sort().reverse().slice(0, KEEP_MONTHS);
  const entries = [...byZip.entries()];
  for (let i = 0; i < entries.length; i += 400) {
    await redis(entries.slice(i, i + 400).map(([zip, list]) => ['SET', 'rdc:zip:' + zip, JSON.stringify(list.filter((x) => keep.includes(x[0])).sort((a, b) => (a[0] < b[0] ? 1 : -1))), 'EX', String(75 * 86400)]));
  }
  const meta = { newest, months: keep.length, zips: byZip.size, rows, ranAt: Date.now() };
  await redis([['SET', 'rdc:meta', JSON.stringify(meta)]]);
  return meta;
}

export async function rdcMeta() {
  const r = hasStore() ? await redis([['GET', 'rdc:meta']]).catch(() => null) : null;
  try { return r && r[0] ? JSON.parse(r[0]) : null; } catch (e) { return null; }
}

// The ZIP's recent months for a report: [{ month: '2026-11', price, ppsf, active, dom, newL, pending, cutShare, priceYoY, activeYoY }]
export async function rdcZip(zip) {
  if (!hasStore() || !/^\d{5}$/.test(String(zip || ''))) return null;
  const r = await redis([['GET', 'rdc:zip:' + zip]]).catch(() => null);
  let list; try { list = r && r[0] ? JSON.parse(r[0]) : null; } catch (e) { list = null; }
  if (!list || !list.length) return null;
  return {
    source: 'Realtor.com® Economic Research', link: RDC_LINK,
    months: list.map(([m, price, ppsf, active, dom, newL, pending, cut, pyy, ayy]) => ({ month: m.slice(0, 4) + '-' + m.slice(4), price, ppsf, active, dom, newL, pending, cutShare: cut, priceYoY: pyy, activeYoY: ayy })),
  };
}

import { savedPin } from './recent.js';
// Property photos for the cards on Your properties. Kept in this browser only (IndexedDB), never sent anywhere.
// Source, in order: the OM's cover (its first page, skipped when it's mostly text), then the site aerial
// from a Location X-Ray. A property with neither shows no picture.
import { getFile } from './fileStore.js';
import { openPdf } from './client.js';

const DB = 'perdoor-thumbs', ST = 'thumbs';
let dbp = null;
const open = () => {
  if (dbp) return dbp;
  dbp = new Promise((res, rej) => {
    if (typeof indexedDB === 'undefined') return rej(new Error('no idb'));
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(ST);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  }).catch((e) => { dbp = null; throw e; });
  return dbp;
};
const run = async (mode, fn) => {
  const db = await open();
  return new Promise((res, rej) => {
    const t = db.transaction(ST, mode); const s = t.objectStore(ST); let out;
    fn(s, (v) => { out = v; });
    t.oncomplete = () => res(out); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
  });
};
export async function getThumb(id) {
  if (!id) return null;
  try { return await run('readonly', (s, set) => { const r = s.get(id); r.onsuccess = () => set(r.result || null); }); } catch (e) { return null; }
}
export async function putThumb(id, val) {
  if (!id) return;
  try { await run('readwrite', (s) => { s.put({ ...val, at: Date.now() }, id); }); } catch (e) { /* fine */ }
  try { window.dispatchEvent(new CustomEvent('perdoor:thumb', { detail: id })); } catch (e) { /* fine */ }
}

// The OM's first page as a small JPEG, or null when it's mostly white (a text-only cover) or can't be read.
async function coverFromPdf(blob) {
  const doc = await openPdf(await blob.arrayBuffer());
  try {
    const page = await doc.getPage(1);
    const v0 = page.getViewport({ scale: 1 });
    const scale = 360 / v0.width;
    const vp = page.getViewport({ scale });
    const c = document.createElement('canvas');
    c.width = Math.round(vp.width); c.height = Math.round(vp.height);
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, c.width, c.height);
    await page.render({ canvasContext: ctx, viewport: vp }).promise;
    // Mostly text? Count pixels that are neither near-white nor flat gray text.
    const d = ctx.getImageData(0, 0, c.width, c.height).data;
    let pic = 0, n = 0;
    for (let i = 0; i < d.length; i += 4 * 7) {
      const r = d[i], g = d[i + 1], b = d[i + 2]; n += 1;
      const light = r > 235 && g > 235 && b > 235;
      const sat = Math.max(r, g, b) - Math.min(r, g, b);
      if (!light && (sat > 24 || (r + g + b) / 3 > 40)) pic += 1;
    }
    if (pic / n < 0.35) return null;
    // A 4:3 crop from the top-middle of the cover, where the photo usually is.
    const w = c.width, h = Math.min(c.height, Math.round(w * 0.75));
    const out = document.createElement('canvas'); out.width = 240; out.height = 180;
    out.getContext('2d').drawImage(c, 0, Math.max(0, Math.round((c.height - h) * 0.25)), w, h, 0, 0, 240, 180);
    return out.toDataURL('image/jpeg', 0.72);
  } finally { try { doc.destroy(); } catch (e) { /* fine */ } }
}

const tried = new Set();
// The picture for a property (a deal from toDeals), building the OM cover the first time if this browser has the file.
export async function thumbForDeal(d) {
  const oms = (d.by && d.by.om) || [];
  for (const x of oms) {
    const t = await getThumb(x.id);
    if (t) { if (t.src) return t.src; continue; }
    if (!x.fk || tried.has(x.id)) continue;
    tried.add(x.id);
    try {
      const f = await getFile(x.fk);
      if (!f || !f.blob || !/pdf/i.test(f.type || f.name || '')) continue;
      const src = await coverFromPdf(f.blob);
      await putThumb(x.id, { src: src || '', kind: 'cover' });
      if (src) return src;
    } catch (e) { await putThumb(x.id, { src: '', kind: 'cover' }); }
  }
  for (const x of ((d.by && d.by.loc) || [])) {
    const t = await getThumb(x.id);
    if (t && t.src) return t.src;
  }
  return aerialForAddress(d.addr);
}

// No cover and no Location X-Ray: look up the address once and keep a small site aerial for it.
const asking = new Map();
export function aerialForAddress(addr) {
  const a = String(addr || '').trim();
  const zip = (a.match(/\b(\d{5})(?:-\d{4})?\s*$/) || [])[1];
  const street = a.split(',')[0].trim();
  if (!zip || !/^\d+\s+\S/.test(street)) return Promise.resolve('');
  const key = 'addr:' + street.toLowerCase().replace(/\s+/g, ' ') + '|' + zip;
  if (asking.has(key)) return asking.get(key);
  const p = (async () => {
    const t = await getThumb(key);
    if (t) return t.src || '';
    try {
      const r = await fetch('/api/xray', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ mode: 'aerial', street, zip, ...(savedPin(street, zip) ? { at: savedPin(street, zip) } : {}) }) });
      const j = r.ok ? await r.json() : null;
      const src = (j && j.url) || '';
      if (r.ok) await putThumb(key, { src, kind: 'aerial' });
      return src;
    } catch (e) { return ''; }
  })();
  asking.set(key, p);
  return p;
}

// Right after a report is saved: work out the property's picture in the background and load the image,
// so it's already there when you go back to Your properties.
export function warmThumb(idOrUrl) {
  if (!idOrUrl) return;
  setTimeout(async () => {
    try {
      const [{ toDeals }, { listRecent }] = await Promise.all([import('../components/DealList.jsx'), import('./recent.js')]);
      const d = toDeals(listRecent()).find((x) => x.all.some((e) => e.id === idOrUrl || e.url === idOrUrl));
      if (!d) return;
      const src = await thumbForDeal(d);
      if (src && /^https?:/.test(src)) { const im = new Image(); im.decoding = 'async'; im.src = src; }
    } catch (e) { /* fine: the card loads it later */ }
  }, 1500);
}

// Shareable result links. The summary (never the file) is compressed into the part of the
// link after "#", which browsers never send to any server. When shared, it is turned into a
// short encrypted link (see shortenShareUrl below). A short preview (?p=: type, property name, facts
// and two headline numbers) sits before the "#" so link previews in iMessage, Slack and
// LinkedIn can show a proper card.
import { buildView } from './metrics.js';
const b64url = (bytes) => {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const unb64url = (str) => {
  const s = atob(str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4));
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
};
const pipe = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());

// Trim floats so links stay short.
// Numbers keep 2 decimals, except a property's coordinates (point.lat / point.lng), which keep 6 so map links land on the building.
const slim = (v, k) => (typeof v === 'number' ? ((k === 'lat' || k === 'lng') ? Math.round(v * 1e6) / 1e6 : Math.round(v * 100) / 100) : Array.isArray(v) ? v.map((x) => slim(x)) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([, x]) => x !== null && x !== '' && x !== undefined).map(([kk, x]) => [kk, slim(x, kk)])) : v);

export async function makeShareUrl(type, data, opts, uw, notes) {
  const o = opts ? { summary: opts.summary, flags: opts.flags, tables: opts.tables, charts: opts.charts, perDoor: opts.perDoor, underwrite: opts.underwrite, mixPie: opts.mixPie, t12Basis: opts.t12Basis, preparedBy: opts.preparedBy || undefined, preparedFor: opts.preparedFor || undefined, myPrice: opts.myPrice || undefined } : undefined;
  const json = new TextEncoder().encode(JSON.stringify({ v: 1, t: type, d: slim(data), o: slim(o), a: uw || undefined, n: notes && notes.length ? notes.map((x) => ({ q: x.q, a: x.a, o: x.own ? 1 : undefined })) : undefined }));
  let code;
  if (typeof CompressionStream !== 'undefined') {
    try { code = 'z' + b64url(await pipe(json, new CompressionStream('deflate-raw'))); } catch (e) { code = null; }
  }
  if (!code) code = 'j' + b64url(json);
  let pv = '';
  try {
    const v = buildView(type, data, opts);
    const k = (v.kpis || []).slice(0, 2).map((x) => [x.l, x.v]);
    pv = '?p=' + b64url(new TextEncoder().encode(JSON.stringify({ t: type, n: String(v.name || '').slice(0, 90), f: String(v.facts || '').slice(0, 120), k })));
  } catch (e) { pv = ''; }
  return window.location.origin + '/r' + pv + '#' + code;
}

// A combined report: several X-Rays and the executive summary in one link.
// parts: [{ type, data, opts, uw }]
export async function makeCombinedShareUrl({ name, when, summary, parts, prepared, notes }) {
  const obj = { nt: notes && notes.length ? notes.map((x) => ({ q: x.q, a: x.a, o: x.own ? 1 : undefined })) : undefined, v: 1, t: 'combined', n: String(name || '').slice(0, 120), w: when || Date.now(), s: summary || undefined, pb: (prepared && prepared.by) || undefined, pf: (prepared && prepared.for) || undefined, nd: (prepared && prepared.noDisc) ? 1 : undefined, or: (prepared && Array.isArray(prepared.order) && prepared.order.length) ? prepared.order : undefined,
    p: parts.map((x) => ({ t: x.type, d: slim(x.data), o: x.opts ? slim({ perDoor: x.opts.perDoor, tables: x.opts.tables, flags: x.opts.flags, summary: x.opts.summary, t12Basis: x.opts.t12Basis }) : undefined, a: x.uw || undefined })) };
  const json = new TextEncoder().encode(JSON.stringify(obj));
  let code;
  if (typeof CompressionStream !== 'undefined') {
    try { code = 'z' + b64url(await pipe(json, new CompressionStream('deflate-raw'))); } catch (e) { code = null; }
  }
  if (!code) code = 'j' + b64url(json);
  const SHORT = { om: 'OM', rent_roll: 'Rent roll', t12: 'T12', location: 'Location' };
  let pv = '';
  try {
    const k = parts.flatMap((x) => (buildView(x.type, x.data).kpis || []).slice(0, 1).map((y) => [y.l, y.v])).slice(0, 2);
    pv = '?p=' + b64url(new TextEncoder().encode(JSON.stringify({ t: 'combined', n: obj.n.slice(0, 90), f: parts.map((x) => SHORT[x.type] || x.type).join(' · '), k })));
  } catch (e) { pv = ''; }
  return window.location.origin + '/r' + pv + '#' + code;
}

// A link ending in "~f" lets the person who receives it share it on.
export const allowsForward = (hash) => /~f$/.test(String(hash || ''));
// A link with "~q" lets the people who open it ask questions about it.
export const allowsAsk = (hash) => /~q(~|$)/.test(String(hash || ''));
export async function readShareHash(hash) {
  // Anything after "~" (attachments, forwarding) isn't part of the summary.
  const code = String(hash || '').replace(/^#/, '').split('~')[0];
  if (!code) throw new Error('empty');
  const bytes = unb64url(code.slice(1));
  const raw = code[0] === 'z' ? await pipe(bytes, new DecompressionStream('deflate-raw')) : bytes;
  const obj = JSON.parse(new TextDecoder().decode(raw));
  if (obj && obj.t === 'combined') {
    if (!Array.isArray(obj.p) || !obj.p.length || obj.p.some((x) => !x || !['om', 'rent_roll', 't12', 'location'].includes(x.t) || !x.d)) throw new Error('bad');
    return obj;
  }
  if (!obj || !['om', 'rent_roll', 't12', 'location'].includes(obj.t) || !obj.d) throw new Error('bad');
  return obj;
}

// Short links: the long link's summary is encrypted in the browser (AES-GCM) with a fresh key
// that stays after the "#". Only the scrambled copy and the preview card text are stored, under
// a short id: perdoor can't read the summary. If anything fails, the long link is used.
const shortCache = new Map();
export function shortenShareUrl(longUrl) {
  if (!longUrl || !/\/r(\?|#)/.test(longUrl) || typeof crypto === 'undefined' || !crypto.subtle) return Promise.resolve(longUrl);
  if (shortCache.has(longUrl)) return shortCache.get(longUrl);
  const job = (async () => {
    const u = new URL(longUrl);
    const code = u.hash.replace(/^#/, '');
    const raw = crypto.getRandomValues(new Uint8Array(16));
    const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt']);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(code)));
    const r = await fetch('/api/share', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ c: b64url(ct), iv: b64url(iv), p: u.searchParams.get('p') || '' }) });
    const j = r.ok ? await r.json() : null;
    if (!j || !j.id) throw new Error('no id');
    return u.origin + '/r/' + j.id + '#k' + b64url(raw);
  })().catch(() => { shortCache.delete(longUrl); return longUrl; });
  shortCache.set(longUrl, job);
  return job;
}

// Open a short link: fetch the scrambled copy, unlock it with the key from the "#".
export async function readShortLink(id, hash) {
  const k = String(hash || '').replace(/^#/, '').split('~')[0];
  if (k[0] !== 'k') throw new Error('no key');
  const r = await fetch('/api/share?id=' + encodeURIComponent(id));
  if (!r.ok) throw new Error('missing');
  const j = await r.json();
  const key = await crypto.subtle.importKey('raw', unb64url(k.slice(1)), 'AES-GCM', false, ['decrypt']);
  const code = new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64url(j.iv) }, key, unb64url(j.c)));
  return readShareHash(code);
}

// Open a saved report's link (short or long) and return what it carries: { t, d, o, a } or a combined set.
export async function openLink(url) {
  const u = new URL(url, window.location.origin);
  const sid = (u.pathname.match(/^\/r\/([A-Za-z0-9]{6,16})$/) || [])[1];
  return sid ? readShortLink(sid, u.hash) : readShareHash(u.hash);
}

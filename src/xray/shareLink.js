// Shareable result links. The summary (never the file) is compressed into the part of the
// link after "#", which browsers never send to any server. perdoor stores nothing, and the
// link works for as long as the site does. A short preview (?p=: type, property name, facts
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
const slim = (v) => (typeof v === 'number' ? Math.round(v * 100) / 100 : Array.isArray(v) ? v.map(slim) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([, x]) => x !== null && x !== '' && x !== undefined).map(([k, x]) => [k, slim(x)])) : v);

export async function makeShareUrl(type, data, opts, uw) {
  const o = opts ? { flags: opts.flags, tables: opts.tables, charts: opts.charts, perDoor: opts.perDoor, underwrite: opts.underwrite, mixPie: opts.mixPie, t12Basis: opts.t12Basis, preparedBy: opts.preparedBy || undefined, preparedFor: opts.preparedFor || undefined } : undefined;
  const json = new TextEncoder().encode(JSON.stringify({ v: 1, t: type, d: slim(data), o: slim(o), a: uw || undefined }));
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

export async function readShareHash(hash) {
  const code = String(hash || '').replace(/^#/, '');
  if (!code) throw new Error('empty');
  const bytes = unb64url(code.slice(1));
  const raw = code[0] === 'z' ? await pipe(bytes, new DecompressionStream('deflate-raw')) : bytes;
  const obj = JSON.parse(new TextDecoder().decode(raw));
  if (!obj || !['om', 'rent_roll', 't12'].includes(obj.t) || !obj.d) throw new Error('bad');
  return obj;
}

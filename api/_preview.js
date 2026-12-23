// Reads the small preview part of a share link (?p=...): type, property name, facts and two headline numbers.
// The full summary stays after the "#", which never reaches the server.
const TYPES = { om: 'OM X-Ray', rent_roll: 'Rent Roll X-Ray', t12: 'T12 X-Ray', location: 'Location X-Ray', combined: 'Combined Property Report' };
export function readPreview(p) {
  try {
    const s = Buffer.from(String(p || '').replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
    const o = JSON.parse(s);
    const clip = (x, n) => String(x == null ? '' : x).replace(/\s+/g, ' ').trim().slice(0, n);
    const k = Array.isArray(o.k) ? o.k.slice(0, 2).map((x) => [clip(x && x[0], 40), clip(x && x[1], 24)]).filter((x) => x[0] && x[1]) : [];
    return { type: TYPES[o.t] ? o.t : null, title: TYPES[o.t] || 'X-Ray', name: clip(o.n, 90) || 'A multifamily deal', facts: clip(o.f, 120), k };
  } catch (e) {
    return null;
  }
}

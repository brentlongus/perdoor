// Location X-Ray: a street address and ZIP in, a location snapshot out. No AI involved.
//   1. Census Geocoder turns the address into a point.
//   2. TIGERweb lists the Census block groups within 5 miles (with each one's internal point).
//   3. The American Community Survey 5-year estimates give each block group's figures; a block
//      group counts toward a ring when its internal point is inside that ring.
//   4. OpenStreetMap (Overpass) finds the nearest major retailers, grocery, hospitals, colleges and malls.
// All free, official or open sources. CENSUS_API_KEY is optional (raises the Census API's daily limit).

import zlib from 'node:zlib';
import { redis, hasStore } from './_store.js';
import { rdcZip } from './_rdc.js';

const env = (n) => process.env[n] || '';
const GEOCODER = () => env('CENSUS_GEOCODER_BASE') || 'https://geocoding.geo.census.gov';
const TIGER = () => env('TIGERWEB_BASE') || 'https://tigerweb.geo.census.gov';
const ACS = () => env('CENSUS_API_BASE') || 'https://api.census.gov';
const OVERPASS = () => env('OVERPASS_BASE') || 'https://overpass-api.de';
const FEMA = () => env('FEMA_BASE') || 'https://hazards.fema.gov';
const LODES = () => env('LODES_BASE') || 'https://lehd.ces.census.gov';
const GEOAPIFY = () => env('GEOAPIFY_BASE') || 'https://api.geoapify.com';
const UA = 'perdoor.com location snapshot (hello@perdoor.com)';
export const RINGS = [1, 3, 5];

const timed = async (url, opts = {}, ms = 20000) => {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), ms);
  try { return await fetch(url, { ...opts, signal: ac.signal, headers: { 'User-Agent': UA, ...(opts.headers || {}) } }); } finally { clearTimeout(t); }
};
const miles = (lat1, lon1, lat2, lon2) => {
  const R = 3958.8, r = Math.PI / 180;
  const a = Math.sin((lat2 - lat1) * r / 2) ** 2 + Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin((lon2 - lon1) * r / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
};
export class LocError extends Error { constructor(msg, status = 400) { super(msg); this.status = status; } }

// 1. Address → point. The Census geocoder is tried first (free, exact), but it only knows addresses in its
// street ranges and misses new construction, rural routes, intersections and anything with a unit number.
// So: clean the address, try Census two ways, then Geoapify (the key already used for nearby places), then
// OpenStreetMap. A match must sit in the ZIP that was typed (or its first three digits, for edge cases).
const NOMINATIM = () => env('NOMINATIM_BASE') || 'https://nominatim.openstreetmap.org';
const STATES = { alabama: 'AL', alaska: 'AK', arizona: 'AZ', arkansas: 'AR', california: 'CA', colorado: 'CO', connecticut: 'CT', delaware: 'DE', 'district of columbia': 'DC', florida: 'FL', georgia: 'GA', hawaii: 'HI', idaho: 'ID', illinois: 'IL', indiana: 'IN', iowa: 'IA', kansas: 'KS', kentucky: 'KY', louisiana: 'LA', maine: 'ME', maryland: 'MD', massachusetts: 'MA', michigan: 'MI', minnesota: 'MN', mississippi: 'MS', missouri: 'MO', montana: 'MT', nebraska: 'NE', nevada: 'NV', 'new hampshire': 'NH', 'new jersey': 'NJ', 'new mexico': 'NM', 'new york': 'NY', 'north carolina': 'NC', 'north dakota': 'ND', ohio: 'OH', oklahoma: 'OK', oregon: 'OR', pennsylvania: 'PA', 'rhode island': 'RI', 'south carolina': 'SC', 'south dakota': 'SD', tennessee: 'TN', texas: 'TX', utah: 'UT', vermont: 'VT', virginia: 'VA', washington: 'WA', 'west virginia': 'WV', wisconsin: 'WI', wyoming: 'WY' };
const stAbbr = (s) => { const t = String(s || '').trim(); return t.length === 2 ? t.toUpperCase() : STATES[t.toLowerCase()] || t; };
// "123 Main St Apt 4, Phoenix, AZ 85029" → "123 Main St"; keeps the original too for services that like it whole.
export function cleanStreet(raw) {
  let s = String(raw || '').replace(/\s+/g, ' ').trim();
  s = s.split(',')[0].trim();
  s = s.replace(/\s*(?:#|\b(?:apt|apartment|unit|ste|suite|bldg|building|lot|spc|space|rm|room|fl|floor)\b\.?)\s*[\w-]+$/i, '').trim();
  s = s.replace(/\b\d{5}(?:-\d{4})?$/, '').trim();
  return s;
}
const zipOk = (got, want) => !want || !got || String(got).slice(0, 5) === want || String(got).slice(0, 3) === want.slice(0, 3);
async function censusMatch(params) {
  const u = new URL(GEOCODER() + (params.address ? '/geocoder/locations/onelineaddress' : '/geocoder/locations/address'));
  Object.entries(params).forEach(([k, v]) => u.searchParams.set(k, v));
  u.searchParams.set('benchmark', 'Public_AR_Current');
  u.searchParams.set('format', 'json');
  const r = await timed(u.toString(), {}, 10000).catch(() => null);
  if (!r || !r.ok) return { down: true };
  const j = await r.json().catch(() => null);
  const m = j && j.result && j.result.addressMatches && j.result.addressMatches[0];
  if (!m || !m.coordinates) return null;
  const c = m.addressComponents || {};
  return { lat: Number(m.coordinates.y), lng: Number(m.coordinates.x), matched: m.matchedAddress || '', city: c.city || '', state: c.state || '', zip: c.zip || params.zip || '', via: 'census' };
}
async function geoapifyMatch(text, zip) {
  const key = env('GEOAPIFY_API_KEY') || env('GEOAPIF_API_KEY');
  if (!key) return null;
  const u = new URL(GEOAPIFY() + '/v1/geocode/search');
  u.searchParams.set('text', text);
  u.searchParams.set('filter', 'countrycode:us');
  u.searchParams.set('format', 'json');
  u.searchParams.set('limit', '5');
  u.searchParams.set('apiKey', key);
  const r = await timed(u.toString(), {}, 10000).catch(() => null);
  if (!r || !r.ok) return null;
  const j = await r.json().catch(() => null);
  const list = (j && j.results) || [];
  const ok = list.filter((x) => x && isFinite(x.lat) && isFinite(x.lon) && zipOk(x.postcode, zip) && !['country', 'state', 'county', 'postcode'].includes(x.result_type));
  const m = ok.find((x) => ['building', 'amenity'].includes(x.result_type) || x.housenumber) || ok[0];
  if (!m) return null;
  return { lat: Number(m.lat), lng: Number(m.lon), matched: m.formatted || '', city: m.city || m.town || m.village || '', state: stAbbr(m.state_code || m.state), zip: m.postcode || zip, via: 'geoapify', approx: !(m.housenumber || ['building', 'amenity'].includes(m.result_type)) };
}
// Place search for the New property window: a property name or a partial address → up to 6 US matches,
// each with the name (if it's a named place), a street line, city, state and ZIP. Geoapify first, OpenStreetMap as backup.
export async function placesFor(q) {
  const text = String(q || '').replace(/\s+/g, ' ').trim().slice(0, 120);
  if (text.length < 3) return [];
  const key = env('GEOAPIFY_API_KEY') || env('GEOAPIF_API_KEY');
  const found = [];
  const push = (x) => { if (isFinite(x.lat) && isFinite(x.lng) && (x.name || x.street)) found.push(x); };
  const fromGeo = (m) => {
    if (['country', 'state', 'county', 'postcode', 'city'].includes(m.result_type)) return;
    const street = [m.housenumber, m.street].filter(Boolean).join(' ');
    push({ name: m.name && m.name !== street && m.name !== m.street ? m.name : '', street, city: m.city || m.town || m.village || '', state: stAbbr(m.state_code || m.state), zip: String(m.postcode || '').slice(0, 5), lat: Number(m.lat), lng: Number(m.lon) });
  };
  const geo = async (path, extra) => {
    if (!key) return;
    const u = new URL(GEOAPIFY() + path);
    u.searchParams.set('text', text); u.searchParams.set('filter', 'countrycode:us'); u.searchParams.set('format', 'json'); u.searchParams.set('limit', '6'); u.searchParams.set('apiKey', key);
    Object.entries(extra || {}).forEach(([k, v]) => u.searchParams.set(k, v));
    const r = await timed(u.toString(), {}, 8000).catch(() => null);
    if (r && !r.ok) console.warn('[places]', path, r.status);
    const j = r && r.ok ? await r.json().catch(() => null) : null;
    ((j && j.results) || []).forEach(fromGeo);
  };
  const osm = async () => {
    const u = new URL(NOMINATIM() + '/search');
    u.searchParams.set('q', text); u.searchParams.set('countrycodes', 'us'); u.searchParams.set('format', 'jsonv2'); u.searchParams.set('addressdetails', '1'); u.searchParams.set('limit', '6');
    const r = await timed(u.toString(), {}, 8000).catch(() => null);
    if (r && !r.ok) console.warn('[places] osm', r.status);
    const list = r && r.ok ? await r.json().catch(() => null) : null;
    (Array.isArray(list) ? list : []).forEach((m) => {
      const a = m.address || {};
      const street = [a.house_number, a.road].filter(Boolean).join(' ');
      push({ name: m.name && m.name !== street && m.name !== a.road ? m.name : '', street, city: a.city || a.town || a.village || a.hamlet || '', state: stAbbr(a['ISO3166-2-lvl4'] ? a['ISO3166-2-lvl4'].split('-')[1] : a.state), zip: String(a.postcode || '').slice(0, 5), lat: Number(m.lat), lng: Number(m.lon) });
    });
  };
  // Names are found better by the full search; partial addresses by autocomplete. Ask both at once.
  await Promise.all([geo('/v1/geocode/search'), geo('/v1/geocode/autocomplete')]);
  if (found.length < 3) await osm();
  // One entry per place (same name and street, or within about 60 m of each other).
  const out = [];
  found.forEach((x) => { if (!out.some((y) => (y.name || y.street) === (x.name || x.street) && (miles(y.lat, y.lng, x.lat, x.lng) < 0.05 || y.street === x.street))) out.push(x); });
  const top = out.slice(0, 6);
  // A named place often comes back without a house number or ZIP: fill them in from its map point.
  await Promise.all(top.map(async (x) => {
    if (x.zip && x.street && /^\d/.test(x.street)) return;
    let m = null;
    if (key) {
      const u = new URL(GEOAPIFY() + '/v1/geocode/reverse');
      u.searchParams.set('lat', String(x.lat)); u.searchParams.set('lon', String(x.lng)); u.searchParams.set('format', 'json'); u.searchParams.set('apiKey', key);
      const r = await timed(u.toString(), {}, 6000).catch(() => null);
      const j = r && r.ok ? await r.json().catch(() => null) : null;
      const g = j && j.results && j.results[0];
      if (g) m = { street: [g.housenumber, g.street].filter(Boolean).join(' '), city: g.city || g.town || g.village || '', state: stAbbr(g.state_code || g.state), zip: String(g.postcode || '').slice(0, 5) };
    }
    if (m) { if (!x.zip) x.zip = m.zip; if (!(x.street && /^\d/.test(x.street)) && m.street) x.street = m.street; if (!x.city) x.city = m.city; if (!x.state) x.state = m.state; }
  }));
  return top.filter((x) => x.zip).map((x) => ({ ...x, label: [x.name, x.street, x.city, [x.state, x.zip].filter(Boolean).join(' ')].filter(Boolean).join(', ') }));
}
async function osmMatch(text, zip) {
  const u = new URL(NOMINATIM() + '/search');
  u.searchParams.set('q', text);
  u.searchParams.set('countrycodes', 'us');
  u.searchParams.set('format', 'jsonv2');
  u.searchParams.set('addressdetails', '1');
  u.searchParams.set('limit', '5');
  const r = await timed(u.toString(), {}, 10000).catch(() => null);
  if (!r || !r.ok) return null;
  const list = await r.json().catch(() => null);
  const ok = (Array.isArray(list) ? list : []).filter((x) => x && x.lat && x.lon && zipOk(x.address && x.address.postcode, zip));
  const m = ok.find((x) => x.address && x.address.house_number) || ok[0];
  if (!m) return null;
  const a = m.address || {};
  return { lat: Number(m.lat), lng: Number(m.lon), matched: m.display_name || '', city: a.city || a.town || a.village || a.hamlet || '', state: stAbbr(a['ISO3166-2-lvl4'] ? a['ISO3166-2-lvl4'].split('-')[1] : a.state), zip: a.postcode || zip, via: 'osm', approx: !a.house_number };
}
// The Census geocoder places an address along the street's centerline (interpolated by house number),
// so its pin lands in the road beside the building. When Geoapify knows the building itself, nearby,
// use its spot for the pin and the maps; the Census match still supplies the cleaned address.
async function onRoof(m, text, zip) {
  const g = await geoapifyMatch(text, zip).catch(() => null);
  if (!g || g.approx || !isFinite(g.lat) || !isFinite(g.lng)) return m;
  if (miles(m.lat, m.lng, g.lat, g.lng) > 0.25) return m; // too far apart: not the same place, keep Census
  return { ...m, lat: g.lat, lng: g.lng, via: 'census+roof' };
}
export async function geocode(street, zip) {
  const raw = String(street || '').replace(/\s+/g, ' ').trim();
  const c0 = cleanStreet(raw);
  const st = /[a-z]{2}/i.test(c0) ? c0 : raw; // never clean an address down to just a number
  let down = 0;
  const tries = [
    () => censusMatch({ street: st, zip }),
    () => censusMatch({ address: st + ', ' + zip }),
    () => geoapifyMatch(raw + (raw.includes(zip) ? '' : ', ' + zip), zip),
    () => (st !== raw ? geoapifyMatch(st + ', ' + zip, zip) : null),
    () => osmMatch(raw + (raw.includes(zip) ? '' : ' ' + zip), zip),
    () => (st !== raw ? osmMatch(st + ' ' + zip, zip) : null),
  ];
  for (const t of tries) {
    const m = await t();
    if (m && m.down) { down++; continue; }
    if (m) return m.via === 'census' ? onRoof(m, raw + (raw.includes(zip) ? '' : ', ' + zip), zip) : m;
  }
  if (down >= 2) throw new LocError('The address services didn’t answer. Please try again in a minute.', 502);
  throw new LocError('We couldn’t find that address. Check the street number and ZIP code, or try the nearest cross street.');
}

// 2. Block groups within the largest ring
async function blockGroups(lat, lng, radiusMi) {
  const radius = Math.max(Math.max(...RINGS), Math.min(radiusMi || 0, 32));
  const out = [];
  for (const svc of ['tigerWMS_ACS2024', 'tigerWMS_ACS2023', 'tigerWMS_Current']) {
    let offset = 0, ok = false;
    out.length = 0;
    for (let page = 0; page < 5; page++) {
      const u = new URL(TIGER() + '/arcgis/rest/services/TIGERweb/' + svc + '/MapServer/10/query');
      const p = { geometry: JSON.stringify({ x: lng, y: lat, spatialReference: { wkid: 4326 } }), geometryType: 'esriGeometryPoint', inSR: '4326', spatialRel: 'esriSpatialRelIntersects', distance: String(radius), units: 'esriSRUnit_StatuteMile', outFields: 'GEOID,STATE,COUNTY,TRACT,BLKGRP,INTPTLAT,INTPTLON,AREALAND', returnGeometry: 'false', resultOffset: String(offset), resultRecordCount: '5000', f: 'json' };
      for (const [k, v] of Object.entries(p)) u.searchParams.set(k, v);
      const r = await timed(u.toString(), {}, 20000).catch(() => null);
      const j = r && r.ok ? await r.json().catch(() => null) : null;
      if (!j || j.error || !Array.isArray(j.features)) break;
      ok = true;
      for (const f of j.features) {
        const a = f.attributes || {};
        const la = Number(String(a.INTPTLAT || '').replace('+', '')), lo = Number(String(a.INTPTLON || '').replace('+', ''));
        if (!a.GEOID || !isFinite(la) || !isFinite(lo)) continue;
        out.push({ geoid: String(a.GEOID), state: a.STATE, county: a.COUNTY, tract: a.TRACT, bg: a.BLKGRP, lat: la, lng: lo, d: miles(lat, lng, la, lo) });
      }
      if (!j.exceededTransferLimit || j.features.length === 0) break;
      offset += j.features.length;
    }
    if (ok && out.length) return out;
  }
  return out;
}

// 3. ACS 5-year figures for every block group in the counties touched
const VARS = {
  pop: 'B01003_001E', hh: 'B11001_001E', medInc: 'B19013_001E', aggInc: 'B19025_001E',
  occ: 'B25003_001E', own: 'B25003_002E', rent: 'B25003_003E', units: 'B25002_001E', vacant: 'B25002_003E',
  medVal: 'B25077_001E', medRent: 'B25064_001E', medAge: 'B01002_001E',
  ed25: 'B15003_001E', ba: 'B15003_022E', ma: 'B15003_023E', prof: 'B15003_024E', phd: 'B15003_025E',
  lf: 'B23025_003E', unemp: 'B23025_005E',
};
async function acsFor(groups) {
  const counties = [...new Set(groups.map((g) => g.state + '|' + g.county))];
  if (counties.length > 12) counties.length = 12;
  const key = env('CENSUS_API_KEY');
  for (const year of [2024, 2023]) {
    const rows = {};
    let good = 0;
    await Promise.all(counties.map(async (sc) => {
      const [st, co] = sc.split('|');
      const u = ACS() + `/data/${year}/acs/acs5?get=${Object.values(VARS).join(',')}&for=block%20group:*&in=state:${st}&in=county:${co}&in=tract:*` + (key ? '&key=' + encodeURIComponent(key) : '');
      const r = await timed(u, {}, 20000).catch(() => null);
      const j = r && r.ok ? await r.json().catch(() => null) : null;
      if (!Array.isArray(j) || j.length < 2) return;
      good++;
      const head = j[0];
      const ix = (n) => head.indexOf(n);
      for (const row of j.slice(1)) {
        const geoid = row[ix('state')] + row[ix('county')] + row[ix('tract')] + row[ix('block group')];
        const o = {};
        for (const [k, v] of Object.entries(VARS)) { const n = Number(row[ix(v)]); o[k] = isFinite(n) && n > -100000 ? n : null; }
        rows[geoid] = o;
      }
    }));
    if (good === counties.length && Object.keys(rows).length) return { year, rows };
  }
  throw new LocError('The Census data service didn’t answer. Please try again in a minute.', 502);
}

// Sum the block groups inside each ring. Medians are weighted averages of block-group medians (an estimate).
function rings(groups, rows) {
  return RINGS.map((mi) => ({ mi, ...sumArea(groups, rows, (g) => g.d <= mi) }));
}
function sumArea(groups, rows, inside) {
  {
    const s = { pop: 0, hh: 0, aggInc: 0, occ: 0, own: 0, rent: 0, units: 0, vacant: 0, ed25: 0, bach: 0, lf: 0, unemp: 0, n: 0 };
    const wm = { medInc: [0, 0], medVal: [0, 0], medRent: [0, 0], medAge: [0, 0] };
    for (const g of groups) {
      if (!inside(g)) continue;
      const r = rows[g.geoid];
      if (!r) continue;
      s.n++;
      for (const k of ['pop', 'hh', 'aggInc', 'occ', 'own', 'rent', 'units', 'vacant', 'ed25', 'lf', 'unemp']) s[k] += r[k] || 0;
      s.bach += (r.ba || 0) + (r.ma || 0) + (r.prof || 0) + (r.phd || 0);
      const w = (k, wt) => { if (r[k] != null && wt > 0) { wm[k][0] += r[k] * wt; wm[k][1] += wt; } };
      w('medInc', r.hh); w('medVal', r.own); w('medRent', r.rent); w('medAge', r.pop);
    }
    const avg = (k) => (wm[k][1] ? Math.round(wm[k][0] / wm[k][1]) : null);
    const ratio = (a, b) => (b > 0 ? a / b * 100 : null);
    return {
      groups: s.n, pop: s.pop, hh: s.hh, hhSize: s.hh ? s.pop / s.hh : null,
      medInc: avg('medInc'), avgInc: s.hh ? Math.round(s.aggInc / s.hh) : null,
      renterPct: ratio(s.rent, s.occ), ownerPct: ratio(s.own, s.occ), renters: s.rent,
      vacancyPct: ratio(s.vacant, s.units), units: s.units,
      medVal: avg('medVal'), medRent: avg('medRent'), medAge: wm.medAge[1] ? Math.round(wm.medAge[0] / wm.medAge[1] * 10) / 10 : null,
      bachPct: ratio(s.bach, s.ed25), unempPct: ratio(s.unemp, s.lf),
    };
  }
}

// 4. Nearby anchors (OpenStreetMap data). With GEOAPIFY_API_KEY set, Geoapify's hosted service is used;
//    otherwise the public Overpass server, which is free but often busy.
const BRANDS = [
  ['Walmart', /^walmart/i], ['Target', /^target$/i], ['Costco', /^costco/i], ['Sam’s Club', /^sam'?’?s club/i],
  ['The Home Depot', /home depot/i], ['Lowe’s', /^lowe'?’?s/i], ['Best Buy', /^best buy/i],
  ['Kohl’s', /^kohl'?’?s/i], ['Ross Dress for Less', /^ross( dress| stores)?\b/i], ['T.J. Maxx', /^t\.? ?j\.? ?maxx/i],
];
// Well-known grocery names rank first; names that look like offices are dropped.
const GROCERY = /fry'?’?s|safeway|albertsons|kroger|ralphs|smith'?’?s|king soopers|publix|h-e-b|heb\b|whole foods|trader joe|sprouts|aldi|bashas|food city|winco|vons|pavilions|giant|stop & shop|wegmans|meijer|hy-vee|harris teeter|food lion|shoprite|market|grocery|foods?\b|supermarket/i;
// Keep the closest names that look right (good), drop ones that look wrong (bad), then fill from the rest.
const prefer = (list, good, bad, n) => { const ok = list.filter((x) => !bad.test(x.name)); const top = ok.filter((x) => good.test(x.name)); return [...top, ...ok.filter((x) => !top.includes(x))].slice(0, n).sort((a, b) => a.mi - b.mi); };
const BIG_BOX = /walmart|target|costco|sam'?’?s club|home depot|lowe'?’?s|best buy|kohl'?’?s|ross dress|t\.? ?j\.? ?maxx/i;
async function placesOverpass(lat, lng) {
  const far = 16093, near = 8047; // 10 and 5 miles, in meters
  const brandRe = 'Walmart|Target|Costco|Sam.s Club|Home Depot|Lowe.s|Best Buy';
  const q = `[out:json][timeout:25];(
nwr["brand"~"${brandRe}",i](around:${far},${lat},${lng});
nwr["name"~"^(${brandRe})",i]["shop"](around:${far},${lat},${lng});
nwr["shop"="supermarket"](around:${near},${lat},${lng});
nwr["amenity"="hospital"](around:${far},${lat},${lng});
nwr["amenity"~"^(university|college)$"](around:${far},${lat},${lng});
nwr["shop"="mall"](around:${far},${lat},${lng});
);out center tags 600;`;
  const r = await timed(OVERPASS() + '/api/interpreter', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'data=' + encodeURIComponent(q) }, 12000).catch(() => null);
  const j = r && r.ok ? await r.json().catch(() => null) : null;
  if (!j || !Array.isArray(j.elements)) return null;
  return groupPlaces(lat, lng, j.elements.map((e) => {
    const t = e.tags || {};
    const la = e.lat != null ? e.lat : e.center && e.center.lat, lo = e.lon != null ? e.lon : e.center && e.center.lon;
    if (la == null || lo == null) return null;
    const name = t.brand || t.name || '';
    if (!name) return null;
    const addr = [t['addr:housenumber'] && t['addr:street'] ? t['addr:housenumber'] + ' ' + t['addr:street'] : t['addr:street'] || '', t['addr:city'] || ''].filter(Boolean).join(', ');
    return { name: t.name || name, brand: t.brand || '', shop: t.shop || '', amenity: t.amenity || '', lat: la, lng: lo, addr };
  }));
}

// Geoapify Places: one search for the categories, then a name search for any big-box brand not yet found.
const GEO_CATS = 'commercial.department_store,commercial.supermarket,commercial.houseware_and_hardware.doityourself,commercial.elektronics,commercial.shopping_mall,healthcare.hospital,education.university,education.college';
async function placesGeoapify(lat, lng, key) {
  const call = async (params, radius = 16093) => {
    const u = new URL(GEOAPIFY() + '/v2/places');
    for (const [k, v] of Object.entries({ ...params, filter: `circle:${lng},${lat},${radius}`, bias: `proximity:${lng},${lat}`, apiKey: key })) u.searchParams.set(k, v);
    const r = await timed(u.toString(), {}, 12000).catch(() => null);
    if (r && !r.ok) console.warn('[geoapify]', r.status, params.categories, params.name || '', (await r.text().catch(() => '')).slice(0, 200));
    const j = r && r.ok ? await r.json().catch(() => null) : null;
    return j && Array.isArray(j.features) ? j.features : null;
  };
  const main = await call({ categories: GEO_CATS, limit: '500' });
  if (!main) return null;
  const toItem = (f) => {
    const p = f.properties || {};
    const raw = (p.datasource && p.datasource.raw) || {};
    const cats = p.categories || [];
    const has = (c) => cats.some((x) => x === c || x.startsWith(c + '.'));
    if (!p.name || p.lat == null || p.lon == null) return null;
    return {
      name: p.name, brand: raw.brand || '', lat: p.lat, lng: p.lon,
      shop: has('commercial.supermarket') ? 'supermarket' : has('commercial.shopping_mall') ? 'mall' : has('commercial') ? 'retail' : '',
      amenity: has('healthcare.hospital') ? 'hospital' : has('education.university') ? 'university' : has('education.college') ? 'college' : '',
      addr: [p.address_line1 && p.address_line1 !== p.name ? p.address_line1 : p.street ? [p.housenumber, p.street].filter(Boolean).join(' ') : '', p.city].filter(Boolean).join(', '),
    };
  };
  const items = main.map(toItem).filter(Boolean);
  // Warehouse clubs and big boxes can sit outside the categories above: look them up by name.
  const missing = BRANDS.filter(([, re]) => !items.some((x) => re.test(x.brand || x.name)));
  const nameOf = (label) => label.replace(/’/g, "'").replace(/^The /, '').replace(/ Dress for Less$/, '');
  const extra = await Promise.all(missing.slice(0, 8).map(([label]) => call({ categories: 'commercial', name: nameOf(label), limit: '3' })));
  for (const list of extra) for (const f of list || []) { const it = toItem(f); if (it) items.push({ ...it, shop: it.shop || 'retail' }); }
  // Major employer sites: airports, factories and large government offices, up to about 25 miles out.
  const emp = await call({ categories: 'airport.international,airport.military,production.factory,office.government', limit: '300' }, 40234);
  for (const f of emp || []) {
    const it = toItem(f); if (!it) continue;
    const cats = (f.properties && f.properties.categories) || [];
    const kind = cats.includes('airport.military') ? 'military' : cats.some((c) => c.startsWith('airport')) ? 'airport' : cats.includes('production.factory') ? 'factory' : 'government';
    items.push({ ...it, shop: '', amenity: '', employer: kind });
  }
  const out = groupPlaces(lat, lng, items);
  return out;
}

async function places(lat, lng) {
  const key = env('GEOAPIFY_API_KEY') || env('GEOAPIF_API_KEY'); // the second spelling is how it was saved in Vercel
  if (key) { const g = await placesGeoapify(lat, lng, key).catch(() => null); if (g) return g; }
  return placesOverpass(lat, lng);
}

// Nearest of each big-box brand, then the nearest grocery, hospitals, colleges and malls.
function groupPlaces(lat, lng, raw) {
  const items = raw.filter(Boolean).map((x) => ({ ...x, mi: Math.round(miles(lat, lng, x.lat, x.lng) * 10) / 10 })).sort((a, b) => a.mi - b.mi);
  const pick = (f, n) => { const seen = new Set(), out = []; for (const x of items) { if (!f(x)) continue; const k = x.name.toLowerCase(); if (seen.has(k)) continue; seen.add(k); out.push(x); if (out.length >= n) break; } return out; };
  const retail = [];
  for (const [label, re] of BRANDS) {
    const hit = items.find((x) => re.test(x.brand || x.name) && (x.shop || x.brand));
    if (hit) retail.push({ ...hit, name: label });
  }
  retail.sort((a, b) => a.mi - b.mi);
  const clean = (x) => ({ name: x.name, mi: x.mi, lat: x.lat, lng: x.lng, addr: x.addr });
  return {
    retail: retail.map(clean),
    grocery: prefer(pick((x) => x.shop === 'supermarket' && !BIG_BOX.test(x.brand || x.name), 15), GROCERY, /advisor|wealth|bank|capital|partners|llc\b|inc\b/i, 5).map(clean),
    health: prefer(pick((x) => x.amenity === 'hospital', 12), /hospital|medical center|medical centre|health(care)? (center|campus)|clinic/i, /senior|memorial center|behavioral|rehab|hospice|care home|assisted/i, 3).map(clean),
    education: prefer(pick((x) => x.amenity === 'university' || x.amenity === 'college', 12), /university|college|campus|institute|school of/i, /laboratory|lab\b|research|office|center for/i, 3).map(clean),
    shopping: pick((x) => x.shop === 'mall', 2).map(clean),
    // Named employer sites (job centers are added later from Census job counts).
    sites: [
      ...pick((x) => x.employer === 'airport' && /airport|international|sky harbor|field/i.test(x.name), 2),
      ...pick((x) => x.employer === 'military', 2),
      ...pick((x) => x.employer === 'factory' && !/brewery|winery|bakery|distill|craft|studio|shop/i.test(x.name), 3),
      ...pick((x) => x.employer === 'government' && /\b(city hall|county|courthouse|federal|capitol|state of|department of|administration|campus|center)\b/i.test(x.name) && !/\bpost office\b|\bdmv\b|motor vehicle/i.test(x.name), 3),
    ].map((x) => ({ ...clean(x), kind: x.employer })),
  };
}

// Mapbox static images (MAPBOX_TOKEN, a public pk. token restricted to perdoor's addresses):
// a close aerial of the site, a wider aerial of the neighborhood, and a light street map
// sized so the 1, 3 and 5 mile rings on the report line up with it (640×420, 5 miles = 190 px).
export const RING_MAP = { w: 640, h: 420, r: 190 };
function maps(pt, driveMi) {
  const token = env('MAPBOX_TOKEN') || env('MAPBOX_ACCESS_TOKEN');
  if (!token) return null;
  const base = env('MAPBOX_BASE') || 'https://api.mapbox.com';
  const ll = pt.lng.toFixed(6) + ',' + pt.lat.toFixed(6);
  const pin = `pin-l+1e3a8a(${ll})`;
  const img = (style, overlay, zoom, w, h) => `${base}/styles/v1/mapbox/${style}/static/${overlay ? overlay + '/' : ''}${ll},${zoom},0/${w}x${h}@2x?access_token=${encodeURIComponent(token)}`;
  const mpp = Math.max(...RINGS) * 1609.344 / RING_MAP.r; // meters per pixel for the ring map
  const ringZoom = Math.log2((78271.517 * Math.cos(pt.lat * Math.PI / 180)) / mpp);
  return {
    site: img('satellite-streets-v12', pin, 17, 640, 400),
    area: img('satellite-streets-v12', pin, 14.2, 640, 400),
    area3: img('satellite-streets-v12', pin, 12.6, 640, 400),
    area10: img('satellite-streets-v12', pin, 10.9, 640, 400),
    // The whole metro: a wide view about 100 miles across, with city names.
    metro: img('satellite-streets-v12', pin, 10, 1280, 560),
    rings: img('light-v11', '', +ringZoom.toFixed(3), RING_MAP.w, RING_MAP.h),
    // The drive-time view: same size, scaled so the farthest drive-time point sits 190 px from the center.
    ...(driveMi > 0 ? { drive: img('light-v11', '', +Math.log2((78271.517 * Math.cos(pt.lat * Math.PI / 180)) / (driveMi * 1.04 * 1609.344 / RING_MAP.r)).toFixed(3), RING_MAP.w, RING_MAP.h), driveMi: +(driveMi * 1.04).toFixed(2) } : {}),
  };
}

// 5. FEMA flood zone at the address (National Flood Hazard Layer), plus the FIRM panel and its date.
async function flood(pt) {
  const q = (layer, fields) => {
    const u = new URL(FEMA() + '/arcgis/rest/services/public/NFHL/MapServer/' + layer + '/query');
    for (const [k, v] of Object.entries({ geometry: pt.lng + ',' + pt.lat, geometryType: 'esriGeometryPoint', inSR: '4326', spatialRel: 'esriSpatialRelIntersects', outFields: fields, returnGeometry: 'false', f: 'json' })) u.searchParams.set(k, v);
    return timed(u.toString(), {}, 14000).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  };
  let [z, p] = await Promise.all([q(28, 'FLD_ZONE,ZONE_SUBTY,SFHA_TF,STATIC_BFE'), q(3, 'FIRM_PAN,EFF_DATE')]);
  if (!z || !Array.isArray(z.features)) z = await q(28, 'FLD_ZONE,ZONE_SUBTY,SFHA_TF,STATIC_BFE'); // FEMA is sometimes slow: one retry
  if (!z || !Array.isArray(z.features)) return { mapped: null }; // no answer from FEMA
  const a = (z.features[0] && z.features[0].attributes) || null;
  const pa = (p && p.features && p.features[0] && p.features[0].attributes) || {};
  if (!a) return { mapped: false }; // no digital flood map here
  return {
    mapped: true, zone: a.FLD_ZONE || '', subtype: a.ZONE_SUBTY ? String(a.ZONE_SUBTY).toLowerCase().replace(/^0\.2 pct annual chance flood hazard.*/, '0.2% annual chance (500-year) flood area').replace(/\bpct\b/g, '%') : '', sfha: a.SFHA_TF === 'T',
    bfe: a.STATIC_BFE > -9000 ? a.STATIC_BFE : null, panel: pa.FIRM_PAN || '', effective: pa.EFF_DATE ? new Date(pa.EFF_DATE).toISOString().slice(0, 10) : '',
  };
}

// 6. Jobs located in each ring: Census LEHD LODES workplace counts (WAC), by block, added up to block groups.
//    The state file is fetched once and kept per county in Redis, so later snapshots are quick.
const ST = { '01': 'al', '02': 'ak', '04': 'az', '05': 'ar', '06': 'ca', '08': 'co', '09': 'ct', '10': 'de', '11': 'dc', '12': 'fl', '13': 'ga', '15': 'hi', '16': 'id', '17': 'il', '18': 'in', '19': 'ia', '20': 'ks', '21': 'ky', '22': 'la', '23': 'me', '24': 'md', '25': 'ma', '26': 'mi', '27': 'mn', '28': 'ms', '29': 'mo', '30': 'mt', '31': 'ne', '32': 'nv', '33': 'nh', '34': 'nj', '35': 'nm', '36': 'ny', '37': 'nc', '38': 'nd', '39': 'oh', '40': 'ok', '41': 'or', '42': 'pa', '44': 'ri', '45': 'sc', '46': 'sd', '47': 'tn', '48': 'tx', '49': 'ut', '50': 'vt', '51': 'va', '53': 'wa', '54': 'wv', '55': 'wi', '56': 'wy' };
export const SECTORS = ['Agriculture', 'Mining', 'Utilities', 'Construction', 'Manufacturing', 'Wholesale trade', 'Retail trade', 'Transportation and warehousing', 'Information', 'Finance and insurance', 'Real estate', 'Professional and technical services', 'Management of companies', 'Administrative and support services', 'Education', 'Health care and social assistance', 'Arts and entertainment', 'Hotels and food service', 'Other services', 'Public administration'];
const LODES_YEARS = [2023, 2022];
async function lodesState(st) {
  for (const yr of LODES_YEARS) {
    const r = await timed(`${LODES()}/data/lodes/LODES8/${ST[st]}/wac/${ST[st]}_wac_S000_JT00_${yr}.csv.gz`, {}, 25000).catch(() => null);
    if (!r || !r.ok) continue;
    const text = zlib.gunzipSync(Buffer.from(await r.arrayBuffer())).toString('utf8');
    const lines = text.split('\n');
    const head = lines[0].split(',');
    const ix = ['C000', 'CE03', ...SECTORS.map((_, i) => 'CNS' + String(i + 1).padStart(2, '0'))].map((c) => head.indexOf(c));
    if (ix.some((i) => i < 0)) continue;
    const byCounty = {};
    for (let i = 1; i < lines.length; i++) {
      const row = lines[i].split(',');
      if (row.length < head.length) continue;
      const bg = row[0].slice(0, 12), co = row[0].slice(0, 5);
      const c = byCounty[co] || (byCounty[co] = {});
      const v = c[bg] || (c[bg] = new Array(ix.length).fill(0));
      for (let k = 0; k < ix.length; k++) v[k] += Number(row[ix[k]]) || 0;
    }
    return { yr, byCounty };
  }
  return null;
}
const packCounty = (c) => Object.entries(c).map(([bg, v]) => bg + ':' + v.join(',')).join(';');
const unpackCounty = (s) => { const o = {}; for (const part of String(s || '').split(';')) { const [bg, v] = part.split(':'); if (bg && v) o[bg] = v.split(',').map(Number); } return o; };
async function jobsFor(groups, drives) {
  const counties = [...new Set(groups.map((g) => g.state + g.county))].slice(0, 12);
  const keys = counties.map((c) => 'lodes:v1:' + c);
  const data = {};
  let yr = null;
  const cached = hasStore() ? await redis(keys.map((k) => ['GET', k])).catch(() => null) : null;
  const need = [];
  counties.forEach((c, i) => { const v = cached && cached[i]; if (v) { const [y, body] = String(v).split('|'); yr = Number(y); data[c] = unpackCounty(body); } else need.push(c); });
  for (const st of [...new Set(need.map((c) => c.slice(0, 2)))]) {
    if (!ST[st]) continue;
    const got = await lodesState(st).catch(() => null);
    if (!got) continue;
    yr = got.yr;
    for (const c of need.filter((x) => x.startsWith(st))) data[c] = got.byCounty[c] || {};
    // Keep every county in the state for next time, a few at a time (each value stays well under 1 MB).
    if (hasStore()) {
      const all = Object.entries(got.byCounty);
      for (let i = 0; i < all.length; i += 6) await redis(all.slice(i, i + 6).map(([c, v]) => ['SET', 'lodes:v1:' + c, got.yr + '|' + packCounty(v), 'EX', String(200 * 86400)])).catch(() => null);
    }
  }
  if (!Object.keys(data).length) return null;
  const area = (inside) => {
    const sum = new Array(2 + SECTORS.length).fill(0);
    for (const g of groups) {
      if (!inside(g)) continue;
      const v = (data[g.state + g.county] || {})[g.geoid];
      if (v) for (let k = 0; k < sum.length; k++) sum[k] += v[k];
    }
    return { jobs: sum[0], highWage: sum[0] ? sum[1] / sum[0] * 100 : null, sectors: SECTORS.map((name, k) => ({ name, n: sum[2 + k] })).sort((a, b) => b.n - a.n).slice(0, 6) };
  };
  const rings = RINGS.map((mi) => ({ mi, ...area((g) => g.d <= mi) }));
  const drive = (drives || []).map((dv) => ({ min: dv.min, jobs: area((g) => inPolys(g.lng, g.lat, dv.polys)).jobs }));
  // Job centers: the block groups with the most jobs inside the largest drive area (or 10 miles),
  // at least 1.5 miles apart, each with its largest industry.
  const outer = drives && drives.length ? drives[drives.length - 1] : null;
  const cand = groups.filter((g) => (outer ? inPolys(g.lng, g.lat, outer.polys) : g.d <= 10))
    .map((g) => ({ g, v: (data[g.state + g.county] || {})[g.geoid] })).filter((x) => x.v && x.v[0] >= 1500)
    .sort((a, b) => b.v[0] - a.v[0]);
  const centers = [];
  for (const c of cand) {
    if (centers.some((k) => miles(k.lat, k.lng, c.g.lat, c.g.lng) < 1.5)) continue;
    let top = 0; for (let k = 1; k < SECTORS.length; k++) if (c.v[2 + k] > c.v[2 + top]) top = k;
    centers.push({ lat: c.g.lat, lng: c.g.lng, jobs: c.v[0], sector: SECTORS[top], mi: Math.round(c.g.d * 10) / 10 });
    if (centers.length >= 6) break;
  }
  return { year: yr, rings, drive, centers };
}

// 7. Drive-time areas (Geoapify isolines): what's reachable by car in 10, 15 and 30 minutes.
//    One request for all three; Geoapify charges only the largest range.
export const DRIVE_MIN = [10, 15, 30];
async function driveTimes(pt) {
  const key = env('GEOAPIFY_API_KEY') || env('GEOAPIF_API_KEY');
  if (!key) return null;
  const base = GEOAPIFY() + '/v1/isoline';
  const get = (qs) => timed(base + '?' + qs + '&apiKey=' + encodeURIComponent(key), {}, 15000).then(async (r) => ({ status: r.status, j: await r.json().catch(() => null) })).catch(() => null);
  let r = await get(`lat=${pt.lat}&lon=${pt.lng}&type=time&mode=drive&range=${DRIVE_MIN.map((m) => m * 60).join(',')}`);
  // Long calculations come back as 202 with an id to fetch a moment later.
  for (let i = 0; r && r.status === 202 && r.j && r.j.properties && r.j.properties.id && i < 4; i++) {
    await new Promise((ok) => setTimeout(ok, 1500));
    r = await get('id=' + encodeURIComponent(r.j.properties.id));
  }
  const feats = r && r.status === 200 && r.j && Array.isArray(r.j.features) ? r.j.features : null;
  if (!feats || !feats.length) return null;
  const out = [];
  for (const f of feats) {
    const sec = Number(f.properties && f.properties.range);
    const g = f.geometry || {};
    const polys = g.type === 'Polygon' ? [g.coordinates[0]] : g.type === 'MultiPolygon' ? g.coordinates.map((p) => p[0]) : [];
    if (!polys.length || !sec) continue;
    // Keep shapes light: at most ~240 points each, 5 decimals.
    const slim = polys.map((ring) => { const step = Math.max(1, Math.ceil(ring.length / 240)); return ring.filter((_, i) => i % step === 0).map(([x, y]) => [+x.toFixed(5), +y.toFixed(5)]); });
    out.push({ min: Math.round(sec / 60), polys: slim });
  }
  out.sort((a, b) => a.min - b.min);
  return out.length ? out : null;
}
function inPoly(x, y, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
const inPolys = (x, y, polys) => polys.some((r) => inPoly(x, y, r));
const farthest = (pt, drives) => Math.max(0, ...(drives || []).flatMap((d) => d.polys.flat().map(([x, y]) => miles(pt.lat, pt.lng, y, x))));
// For the map view: most of the largest area (90th percentile of its edge), so a long arm along a freeway
// doesn't shrink everything else. The Census count still uses the full shape.
const viewReach = (pt, drives) => {
  const last = drives && drives[drives.length - 1];
  if (!last) return 0;
  const d = last.polys.flat().map(([x, y]) => miles(pt.lat, pt.lng, y, x)).sort((a, b) => a - b);
  return Math.min(32, Math.max(3, d[Math.floor(d.length * 0.9)] * 1.12));
};

// 8. For the Resources section: the county and tract at the point (Census geocoder), and the property's own
//    name and website when map data lists one at the address (Geoapify). Both optional.
async function aboutPlace(pt) {
  const out = {};
  const u = new URL(GEOCODER() + '/geocoder/geographies/coordinates');
  for (const [k, v] of Object.entries({ x: pt.lng, y: pt.lat, benchmark: 'Public_AR_Current', vintage: 'Current_Current', layers: 'Counties,Census Tracts', format: 'json' })) u.searchParams.set(k, String(v));
  const g = await timed(u.toString(), {}, 10000).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const geo = g && g.result && g.result.geographies;
  if (geo) {
    const c = (geo.Counties || [])[0], t = (geo['Census Tracts'] || [])[0];
    if (c) { out.county = c.NAME || ''; out.countyFips = c.GEOID || ''; }
    if (t) out.tract = t.GEOID || '';
  }
  const key = env('GEOAPIFY_API_KEY') || env('GEOAPIF_API_KEY');
  if (key) {
    const okUrl = (w) => { try { const x = new URL(/^https?:\/\//i.test(w) ? w : 'https://' + w); return /^https?:$/.test(x.protocol) && x.hostname.includes('.') ? x.toString() : null; } catch (e) { return null; } };
    const pick = (props) => {
      if (!props) return null;
      const raw = (props.datasource && props.datasource.raw) || {};
      const site = okUrl(props.website || raw.website || raw['contact:website'] || '');
      return site ? { site, name: props.name || raw.name || '' } : null;
    };
    const d = await timed(GEOAPIFY() + `/v2/place-details?lat=${pt.lat}&lon=${pt.lng}&features=details&apiKey=` + encodeURIComponent(key), {}, 8000).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    let hit = d && Array.isArray(d.features) ? d.features.map((f) => pick(f.properties)).find(Boolean) : null;
    if (!hit) {
      const q = GEOAPIFY() + `/v2/places?categories=building.residential,accommodation&filter=circle:${pt.lng},${pt.lat},90&bias=proximity:${pt.lng},${pt.lat}&limit=10&apiKey=` + encodeURIComponent(key);
      const p = await timed(q, {}, 8000).then((r) => (r.ok ? r.json() : null)).catch(() => null);
      hit = p && Array.isArray(p.features) ? p.features.map((f) => pick(f.properties)).find(Boolean) : null;
    }
    if (hit) { out.website = hit.site; if (hit.name) out.siteName = String(hit.name).slice(0, 80); }
  }
  return out;
}

// Major employers on the map: job centers (Census job counts), named after a hospital, college, airport or
// other employer site within about a mile when there is one, then the named sites themselves.
const SHORT_SECTOR = { 'Health care and social assistance': 'health care', 'Professional and technical services': 'professional services', 'Administrative and support services': 'support services', 'Transportation and warehousing': 'transportation and warehousing', 'Hotels and food service': 'hotels and restaurants', 'Management of companies': 'corporate offices', 'Public administration': 'government', 'Finance and insurance': 'finance and insurance' };
function withEmployers(near, jobs) {
  const named = [...(near.health || []), ...(near.education || []), ...(near.sites || [])];
  const fmt = (n) => Math.round(n / 100) * 100;
  const centers = ((jobs && jobs.centers) || []).map((c) => {
    const by = named.filter((x) => miles(c.lat, c.lng, x.lat, x.lng) < 1).sort((a, b) => miles(c.lat, c.lng, a.lat, a.lng) - miles(c.lat, c.lng, b.lat, b.lng))[0];
    return { name: by ? by.name + ' area' : 'Job center', mi: c.mi, lat: c.lat, lng: c.lng, addr: '≈ ' + fmt(c.jobs).toLocaleString('en-US') + ' jobs · mostly ' + (SHORT_SECTOR[c.sector] || c.sector).toLowerCase(), jobs: fmt(c.jobs) };
  });
  const KIND = { airport: 'Airport', military: 'Military base', factory: 'Plant', government: 'Government' };
  const sites = (near.sites || []).filter((x) => !centers.some((c) => c.name === x.name + ' area')).map((x) => ({ ...x, addr: [KIND[x.kind], x.addr].filter(Boolean).join(' · ') }));
  const { sites: _drop, ...rest } = near;
  return { ...rest, employers: [...centers, ...sites.sort((a, b) => a.mi - b.mi)].slice(0, 10) };
}

// Just the site aerial for an address (for the property's picture on Your properties): a small satellite view, no report.
export async function aerialFor(street, zip, at) {
  const pt = withPin(await geocode(street, zip), at);
  const m = pt ? maps(pt, 0) : null;
  return m && m.site ? m.site.replace(/\/\d+x\d+@2x\?/, '/240x180@2x?') : '';
}
// A spot the user set by clicking the building on the aerial. It must be near the address (it's a fix, not a new place).
const PIN_MAX_MI = 0.5;
function withPin(pt, at) {
  if (!at || !pt) return pt;
  const lat = Number(at.lat), lng = Number(at.lng);
  if (!isFinite(lat) || !isFinite(lng)) return pt;
  if (miles(pt.lat, pt.lng, lat, lng) > PIN_MAX_MI) throw new LocError('That spot is too far from the address. Click the building itself, close to the pin.', 400);
  return { ...pt, lat, lng, pinned: true };
}
export async function locationSnapshot(street, zip, at) {
  const pt = withPin(await geocode(street, zip), at);
  const [drives, near, about] = await Promise.all([driveTimes(pt).catch(() => null), places(pt.lat, pt.lng).catch(() => null), aboutPlace(pt).catch(() => ({}))]);
  const reach = farthest(pt, drives);
  const groups = await blockGroups(pt.lat, pt.lng, reach);
  if (!groups.length) throw new LocError('The Census map service didn’t answer. Please try again in a minute.', 502);
  const [{ year, rows }, jobs] = await Promise.all([acsFor(groups), jobsFor(groups, drives).catch((e) => { console.warn('[lodes]', e && e.message); return null; })]);
  const drive = drives ? {
    reachMi: Math.round(Math.min(reach, 32) * 10) / 10,
    viewMi: Math.round(viewReach(pt, drives) * 10) / 10,
    areas: drives.map((dv) => ({ min: dv.min, polys: dv.polys, ...sumArea(groups, rows, (g) => inPolys(g.lng, g.lat, dv.polys)), jobs: jobs && jobs.drive ? (jobs.drive.find((x) => x.min === dv.min) || {}).jobs ?? null : null })),
  } : null;
  return {
    // Census matches are standardized addresses; for the backup services, keep what was typed (they may only match the street).
    property: String(pt.via).startsWith('census') && pt.matched
      ? { name: titleCase(pt.matched.split(',')[0]), address: niceAddress(pt.matched) }
      : { name: cleanStreet(street) || street, address: (cleanStreet(street) || street) + (pt.city ? ', ' + pt.city : '') + (pt.state ? ', ' + pt.state : '') + ' ' + (pt.zip || zip) },
    input: { street, zip },
    point: { lat: pt.lat, lng: pt.lng, ...(pt.pinned ? { pinned: true } : {}) },
    place: { city: pt.city, state: pt.state, zip: pt.zip || zip, ...about },
    acsYear: year,
    rings: rings(groups, rows),
    places: near ? withEmployers(near, jobs) : near,
    maps: maps(pt, drive && drive.viewMi),
    drive,
    jobs,
    market: await rdcZip(pt.zip || zip).catch(() => null),
    asOf: new Date().toISOString().slice(0, 10),
  };
}

const titleCase = (s) => String(s).toLowerCase().replace(/\b([a-z])/g, (m) => m.toUpperCase()).replace(/\b(Ne|Nw|Se|Sw)\b/g, (m) => m.toUpperCase());
// "4600 SILVER HILL RD, WASHINGTON, DC, 20233" → "4600 Silver Hill Rd, Washington, DC 20233"
const niceAddress = (s) => { const p = String(s).split(',').map((x) => x.trim()); if (p.length >= 4) return titleCase(p[0]) + ', ' + titleCase(p[1]) + ', ' + p[2] + ' ' + p[3]; return titleCase(s); };

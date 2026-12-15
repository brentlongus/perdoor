// Location X-Ray: a street address and ZIP in, a location snapshot out. No AI involved.
//   1. Census Geocoder turns the address into a point.
//   2. TIGERweb lists the Census block groups within 5 miles (with each one's internal point).
//   3. The American Community Survey 5-year estimates give each block group's figures; a block
//      group counts toward a ring when its internal point is inside that ring.
//   4. OpenStreetMap (Overpass) finds the nearest major retailers, grocery, hospitals, colleges and malls.
// All free, official or open sources. CENSUS_API_KEY is optional (raises the Census API's daily limit).

const env = (n) => process.env[n] || '';
const GEOCODER = () => env('CENSUS_GEOCODER_BASE') || 'https://geocoding.geo.census.gov';
const TIGER = () => env('TIGERWEB_BASE') || 'https://tigerweb.geo.census.gov';
const ACS = () => env('CENSUS_API_BASE') || 'https://api.census.gov';
const OVERPASS = () => env('OVERPASS_BASE') || 'https://overpass-api.de';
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

// 1. Address → point
export async function geocode(street, zip) {
  const u = new URL(GEOCODER() + '/geocoder/locations/address');
  u.searchParams.set('street', street);
  u.searchParams.set('zip', zip);
  u.searchParams.set('benchmark', 'Public_AR_Current');
  u.searchParams.set('format', 'json');
  const r = await timed(u.toString(), {}, 15000).catch(() => null);
  if (!r || !r.ok) throw new LocError('The Census address service didn’t answer. Please try again in a minute.', 502);
  const j = await r.json().catch(() => null);
  const m = j && j.result && j.result.addressMatches && j.result.addressMatches[0];
  if (!m || !m.coordinates) throw new LocError('We couldn’t find that address. Check the street number and ZIP code.');
  const c = m.addressComponents || {};
  return { lat: Number(m.coordinates.y), lng: Number(m.coordinates.x), matched: m.matchedAddress || '', city: c.city || '', state: c.state || '', zip: c.zip || zip };
}

// 2. Block groups within the largest ring
async function blockGroups(lat, lng) {
  const radius = Math.max(...RINGS);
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
        out.push({ geoid: String(a.GEOID), state: a.STATE, county: a.COUNTY, tract: a.TRACT, bg: a.BLKGRP, d: miles(lat, lng, la, lo) });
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
  return RINGS.map((mi) => {
    const s = { pop: 0, hh: 0, aggInc: 0, occ: 0, own: 0, rent: 0, units: 0, vacant: 0, ed25: 0, bach: 0, lf: 0, unemp: 0, n: 0 };
    const wm = { medInc: [0, 0], medVal: [0, 0], medRent: [0, 0], medAge: [0, 0] };
    for (const g of groups) {
      if (g.d > mi) continue;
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
      mi, groups: s.n, pop: s.pop, hh: s.hh, hhSize: s.hh ? s.pop / s.hh : null,
      medInc: avg('medInc'), avgInc: s.hh ? Math.round(s.aggInc / s.hh) : null,
      renterPct: ratio(s.rent, s.occ), ownerPct: ratio(s.own, s.occ), renters: s.rent,
      vacancyPct: ratio(s.vacant, s.units), units: s.units,
      medVal: avg('medVal'), medRent: avg('medRent'), medAge: wm.medAge[1] ? Math.round(wm.medAge[0] / wm.medAge[1] * 10) / 10 : null,
      bachPct: ratio(s.bach, s.ed25), unempPct: ratio(s.unemp, s.lf),
    };
  });
}

// 4. Nearby anchors (OpenStreetMap data). With GEOAPIFY_API_KEY set, Geoapify's hosted service is used;
//    otherwise the public Overpass server, which is free but often busy.
const BRANDS = [
  ['Walmart', /^walmart/i], ['Target', /^target$/i], ['Costco', /^costco/i], ['Sam’s Club', /^sam'?’?s club/i],
  ['The Home Depot', /home depot/i], ['Lowe’s', /^lowe'?’?s/i], ['Best Buy', /^best buy/i],
  ['Kohl’s', /^kohl'?’?s/i], ['Ross Dress for Less', /^ross( dress| stores)?\b/i], ['T.J. Maxx', /^t\.? ?j\.? ?maxx/i],
];
// Chains counted within 1 and 3 miles (a quick read on traffic and spending), not drawn on the map.
const COUNTED = [['Starbucks', /^starbucks/i], ['Chick-fil-A', /^chick-?fil-?a/i]];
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
  const [extra, counted] = await Promise.all([
    Promise.all(missing.slice(0, 8).map(([label]) => call({ categories: 'commercial', name: nameOf(label), limit: '3' }))),
    // Counts reach 3 miles (4,828 m); the nearest may be farther, so it's looked up within 10 miles.
    Promise.all(COUNTED.map(([label]) => call({ categories: 'catering.cafe,catering.fast_food,catering.restaurant', name: label, limit: '100' }))),
  ]);
  for (const list of extra) for (const f of list || []) { const it = toItem(f); if (it) items.push({ ...it, shop: it.shop || 'retail' }); }
  const out = groupPlaces(lat, lng, items);
  out.counts = COUNTED.map(([label, re], i) => {
    const hits = (counted[i] || []).map(toItem).filter((x) => x && re.test(x.brand || x.name)).map((x) => miles(lat, lng, x.lat, x.lng));
    if (!counted[i]) return null;
    return { name: label, n1: hits.filter((d) => d <= 1).length, n3: hits.filter((d) => d <= 3).length, nearest: hits.length ? Math.round(Math.min(...hits) * 10) / 10 : null };
  }).filter(Boolean);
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
  };
}

// Mapbox static images (MAPBOX_TOKEN, a public pk. token restricted to perdoor's addresses):
// a close aerial of the site, a wider aerial of the neighborhood, and a light street map
// sized so the 1, 3 and 5 mile rings on the report line up with it (640×420, 5 miles = 190 px).
export const RING_MAP = { w: 640, h: 420, r: 190 };
function maps(pt) {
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
    rings: img('light-v11', '', +ringZoom.toFixed(3), RING_MAP.w, RING_MAP.h),
  };
}

export async function locationSnapshot(street, zip) {
  const pt = await geocode(street, zip);
  const [groups, near] = await Promise.all([blockGroups(pt.lat, pt.lng), places(pt.lat, pt.lng).catch(() => null)]);
  if (!groups.length) throw new LocError('The Census map service didn’t answer. Please try again in a minute.', 502);
  const { year, rows } = await acsFor(groups);
  return {
    property: { name: pt.matched ? titleCase(pt.matched.split(',')[0]) : street, address: pt.matched ? niceAddress(pt.matched) : street + ' ' + zip },
    input: { street, zip },
    point: { lat: pt.lat, lng: pt.lng },
    acsYear: year,
    rings: rings(groups, rows),
    places: near,
    maps: maps(pt),
    asOf: new Date().toISOString().slice(0, 10),
  };
}

const titleCase = (s) => String(s).toLowerCase().replace(/\b([a-z])/g, (m) => m.toUpperCase()).replace(/\b(Ne|Nw|Se|Sw)\b/g, (m) => m.toUpperCase());
// "4600 SILVER HILL RD, WASHINGTON, DC, 20233" → "4600 Silver Hill Rd, Washington, DC 20233"
const niceAddress = (s) => { const p = String(s).split(',').map((x) => x.trim()); if (p.length >= 4) return titleCase(p[0]) + ', ' + titleCase(p[1]) + ', ' + p[2] + ' ' + p[3]; return titleCase(s); };

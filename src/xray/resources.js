// Resources at the end of a Location X-Ray: links about the property and its area. Built from the address
// and exact coordinates; the county, tract and property website come from the snapshot when it has them.
const enc = encodeURIComponent;
const google = (q) => 'https://www.google.com/search?q=' + enc(q);
const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return ''; } };

// "4600 Silver Hill Rd, Washington, DC 20233" -> { street, city, state, zip }
function parseAddress(a) {
  const m = String(a || '').match(/^(.*?),\s*([^,]+),\s*([A-Z]{2})\s+(\d{5})/);
  return m ? { street: m[1], city: m[2], state: m[3], zip: m[4] } : { street: String(a || ''), city: '', state: '', zip: (String(a || '').match(/\b(\d{5})\b/) || [])[1] || '' };
}
const precise = (n) => typeof n === 'number' && Math.round(n * 100) / 100 !== n; // more than 2 decimals: newer reports

// Counties with direct links (by county FIPS). Others get a search that names the county.
const COUNTIES = {
  '04013': { assessor: 'https://mcassessor.maricopa.gov/', recorder: 'https://recorder.maricopa.gov/', treasurer: 'https://treasurer.maricopa.gov/' }, // Maricopa, AZ
};
// State business-entity lookups, for seeing who is behind an owner LLC.
const ENTITY = {
  AZ: { name: 'Arizona Corporation Commission', url: 'https://ecorp.azcc.gov/EntitySearch/Index' },
};
const STATES = { AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado', CT: 'Connecticut', DE: 'Delaware', DC: 'District of Columbia', FL: 'Florida', GA: 'Georgia', HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois', IN: 'Indiana', IA: 'Iowa', KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana', ME: 'Maine', MD: 'Maryland', MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota', MS: 'Mississippi', MO: 'Missouri', MT: 'Montana', NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire', NJ: 'New Jersey', NM: 'New Mexico', NY: 'New York', NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma', OR: 'Oregon', PA: 'Pennsylvania', RI: 'Rhode Island', SC: 'South Carolina', SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas', UT: 'Utah', VT: 'Vermont', VA: 'Virginia', WA: 'Washington', WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming' };

export function locationResources(view) {
  const addr = view.address || view.name || '';
  const pa = parseAddress(addr);
  const pl = view.place || {};
  const city = (pl.city || pa.city || '').toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
  const st = pl.state || pa.state, zip = pl.zip || pa.zip;
  const pt = view.point || {};
  const exact = pt && precise(pt.lat) && precise(pt.lng);
  const ll = exact ? pt.lat.toFixed(6) + ',' + pt.lng.toFixed(6) : '';
  const county = pl.county || '';
  const groups = [];

  const prop = [];
  if (pl.website) prop.push({ label: pl.siteName ? pl.siteName + ' website' : 'Property website', sub: host(pl.website), href: pl.website });
  else prop.push({ label: 'Find the property’s website', sub: 'Google search for the address', href: google('"' + pa.street + '" ' + (city || '') + ' ' + (st || '') + ' apartments') });
  prop.push(exact
    ? { label: 'Aerial view', sub: 'Google Maps, satellite', href: 'https://www.google.com/maps/@?api=1&map_action=map&center=' + ll + '&zoom=19&basemap=satellite' }
    : { label: 'Google Maps', sub: 'The address on the map', href: 'https://www.google.com/maps/search/?api=1&query=' + enc(addr) });
  if (exact) prop.push({ label: 'Street View', sub: 'Google Maps, from the street', href: 'https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=' + ll });
  prop.push(exact
    ? { label: '3D view', sub: 'Google Earth', href: 'https://earth.google.com/web/@' + pt.lat.toFixed(6) + ',' + pt.lng.toFixed(6) + ',0a,450d,35y,0h,55t,0r' }
    : { label: '3D view', sub: 'Google Earth', href: 'https://earth.google.com/web/search/' + enc(addr) });
  if (exact) prop.push({ label: 'Bird’s-eye view', sub: 'Bing Maps, angled aerial', href: 'https://www.bing.com/maps?cp=' + pt.lat.toFixed(6) + '~' + pt.lng.toFixed(6) + '&lvl=19&style=o' });
  // Zillow: homes for sale within about 3 miles (a map box 3 miles out each way), land and lots left out.
  if (exact) {
    const zillow = (mi, zoom) => {
      const dLat = mi / 69.0, dLng = mi / (69.17 * Math.cos(pt.lat * Math.PI / 180));
      const q = { pagination: {}, isMapVisible: true, mapBounds: { north: +(pt.lat + dLat).toFixed(5), south: +(pt.lat - dLat).toFixed(5), east: +(pt.lng + dLng).toFixed(5), west: +(pt.lng - dLng).toFixed(5) }, mapZoom: zoom, filterState: { sort: { value: 'globalrelevanceex' }, land: { value: false } }, isListVisible: true };
      return 'https://www.zillow.com/homes/for_sale/?searchQueryState=' + enc(JSON.stringify(q));
    };
    prop.push({ label: 'Homes for sale within 1 mile', sub: 'Zillow map search', href: zillow(1, 14) });
    prop.push({ label: 'Homes for sale within 3 miles', sub: 'Zillow map search', href: zillow(3, 12) });
  } else {
    prop.push({ label: 'Homes for sale nearby', sub: 'Zillow', href: 'https://www.zillow.com/homes/for_sale/' + enc((zip || addr).replace(/,/g, '').replace(/\s+/g, '-')) + '_rb/' });
  }
  groups.push({ title: 'The property', items: prop });

  // County records and ownership: owner, parcel and value live on the county assessor's record.
  const cty = county ? county.replace(/ County$/i, '') + ' County' : (city ? city + ' county' : 'County');
  const known = COUNTIES[pl.countyFips] || {};
  const own = [];
  own.push(known.assessor ? { label: 'Assessor: owner, parcel and value', sub: host(known.assessor), href: known.assessor } : { label: 'Assessor: owner, parcel and value', sub: cty + ' · Google search', href: google(cty + ' ' + (st || '') + ' assessor property search ' + pa.street) });
  own.push(known.recorder ? { label: 'Recorder: deeds and sale history', sub: host(known.recorder), href: known.recorder } : { label: 'Recorder: deeds and sale history', sub: cty + ' · Google search', href: google(cty + ' ' + (st || '') + ' recorder deed search') });
  own.push(known.treasurer ? { label: 'Treasurer: property taxes', sub: host(known.treasurer), href: known.treasurer } : { label: 'Treasurer: property taxes', sub: cty + ' · Google search', href: google(cty + ' ' + (st || '') + ' property tax search') });
  const sos = ENTITY[st];
  own.push(sos ? { label: 'Who’s behind the owner LLC', sub: sos.name, href: sos.url } : { label: 'Who’s behind the owner LLC', sub: (STATES[st] || st || 'State') + ' business entity search · Google', href: google((STATES[st] || st || '') + ' secretary of state business entity search') });
  groups.push({ title: 'County records and ownership', items: own });

  const rec = [];
  rec.push({ label: 'Flood map for the address', sub: 'FEMA Flood Map Service Center', href: 'https://msc.fema.gov/portal/search?AddressQuery=' + enc(addr) });
  if (city) rec.push({ label: city + ' zoning map', sub: 'Google search', href: google(city + ' ' + (st || '') + ' zoning map') });
  if (city) rec.push({ label: city + ' building permits', sub: 'Google search', href: google(city + ' ' + (st || '') + ' building permit search') });
  groups.push({ title: 'Planning and flood', items: rec });

  const area = [];
  if (zip) area.push({ label: 'ZIP ' + zip + ' Census profile', sub: 'data.census.gov', href: 'https://data.census.gov/profile?g=860Z200US' + zip });
  if (pl.tract) area.push({ label: 'Census tract profile', sub: 'data.census.gov, tract ' + pl.tract.slice(-6).replace(/^0+/, '').replace(/(\d\d)$/, '.$1').replace(/\.00$/, ''), href: 'https://data.census.gov/profile?g=1400000US' + pl.tract });
  area.push({ label: 'Walk Score', sub: 'Walk, transit and bike scores', href: 'https://www.walkscore.com/score/' + enc(addr) });
  area.push(exact
    ? { label: 'Schools nearby', sub: 'GreatSchools', href: 'https://www.greatschools.org/search/search.page?lat=' + pt.lat.toFixed(5) + '&lon=' + pt.lng.toFixed(5) + '&locationType=street_address&locationLabel=' + enc(addr) + '&distance=5' }
    : { label: 'Schools nearby', sub: 'GreatSchools', href: 'https://www.greatschools.org/search/search.page?q=' + enc(addr) });
  if (city && st) area.push({ label: 'Apartments for rent in ' + city, sub: 'Apartments.com', href: 'https://www.apartments.com/' + (city + '-' + st).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '/' });
  area.push({ label: 'Fair Market Rents', sub: 'HUD, by county and ZIP', href: 'https://www.huduser.gov/portal/datasets/fmr.html' });
  groups.push({ title: 'The area', items: area });
  return groups.map((g) => ({ ...g, items: merge(g.items) }));
}

// Fold related links into one row: the map views, homes for sale by distance, and the Census profiles.
function merge(items) {
  const out = [];
  const take = (test) => items.filter((r) => test(r.label));
  const used = new Set();
  const row = (label, sub, list, short) => { if (list.length < 2) return null; list.forEach((r) => used.add(r)); return { label, sub, links: list.map((r) => ({ t: short(r), href: r.href })) }; };
  const maps = row('Maps', 'Google Maps, Google Earth, Bing', take((l) => /^(Aerial view|Street View|3D view|Bird’s-eye view)$/.test(l)), (r) => r.label.replace(/ view$/, '').replace('Street', 'Street View').replace('Street View View', 'Street View'));
  const homes = row('Homes for sale', 'Zillow', take((l) => /^Homes for sale within/.test(l)), (r) => r.label.replace('Homes for sale within ', ''));
  const census = row('Census profile', 'data.census.gov', take((l) => /Census profile$|^Census tract profile$/.test(l)), (r) => (/^ZIP/.test(r.label) ? r.label.replace(' Census profile', '') : 'Tract ' + (r.sub.split('tract ')[1] || '')));
  items.forEach((r) => {
    if (!used.has(r)) { out.push(r); return; }
    const m = [maps, homes, census].find((x) => x && x.links.some((l) => l.href === r.href));
    if (m && !out.includes(m)) out.push(m);
  });
  return out;
}

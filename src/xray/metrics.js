import { DISC_LINE, TAGLINE_WEB } from '../lib/disclaimer.js';
// Turns the raw numbers the AI read into the summary people see. All math happens here,
// in plain code, so every result can be traced back to a number in the document.
import { ok, usd, pct, signed, int, kfmt } from '../lib/fmt.js';

const n = (x) => (ok(x) ? x : null);
const sum = (arr) => arr.reduce((a, b) => a + (ok(b) ? b : 0), 0);
const neutral = { tone: 'neutral' }, warn = { tone: 'warn' };
// A figure worth a closer look: marked in the report with a small magnifying glass, with the reason on hover.
const look = (cond, why) => (cond ? { tone: 'warn', why } : neutral);
const propLine = (p, extra) => [p && p.units ? int(p.units) + ' units' : null, p && p.year_built ? 'built ' + p.year_built : null, p && p.address, extra].filter(Boolean).join(' · ');


// Units implied by per-unit columns on a T12 (line total ÷ per-unit figure). Used only when two or more
// lines agree within 1%, so a single misread number can't set the unit count.
export function unitsFromPerUnit(d) {
  const est = (d.lines || []).filter((l) => l && ok(l.total) && ok(l.per_unit_total) && Math.abs(l.per_unit_total) > 0 && Math.abs(l.total) > 1000)
    .map((l) => Math.abs(l.total) / Math.abs(l.per_unit_total)).filter((u) => u >= 2 && u <= 20000).sort((a, b) => a - b);
  if (est.length < 2) return null;
  const mid = est[Math.floor(est.length / 2)];
  const agree = est.filter((u) => Math.abs(u / mid - 1) <= 0.01);
  return agree.length >= 2 ? Math.round(sum(agree) / agree.length) : null;
}
const near = (a, b, tol) => Math.abs(a - b) <= Math.max(tol * Math.abs(b), 1);
const mixCount = (s) => { const m = String(s || '').match(/\b\d{1,4}\b(?=\s*[-x×]?\s*(?:units?\s*)?(?:studio|one|two|three|four|1|2|3|4|s\b|br|bd|bed|jr))/gi); return m ? sum(m.map(Number)) : 0; };



// Flags arrive as plain strings (older links) or as { text, page }.
const pageOf = (x) => (Number(x) > 0 && Number(x) < 5000 ? Math.round(Number(x)) : null);
const normFlags = (a) => (Array.isArray(a) ? a : []).map((f) => (typeof f === 'string' ? { text: f } : f && typeof f.text === 'string' ? { text: f.text, page: pageOf(f.page) } : null)).filter((f) => f && f.text.trim());
const withPage = (f) => f.text + (f.page ? ' (p. ' + f.page + ')' : '');

/* ---------------- OM ---------------- */
export function buildOm(d) {
  const p = d.property || {}, pf = d.broker_pro_forma || {}, ac = d.actual || {};
  const price = n(d.asking_price), units = n(p.units), sf = n(p.rentable_sf);
  const opexDoor = (side) => n(side.opex_per_unit_annual) ?? (ok(side.opex_total_annual) && units ? side.opex_total_annual / units : null);
  const pfNoi = n(pf.noi_annual), acNoi = n(ac.noi_annual);
  const capPf = price && pfNoi ? pfNoi / price * 100 : null;
  const capAc = price && acNoi ? acNoi / price * 100 : null;
  const kpis = [];
  if (price) kpis.push({ l: d.price_by === 'you' ? 'Price used' : 'Asking price', v: usd(price), sub: d.price_by === 'you' ? (n(d.broker_price) ? 'entered, asking ' + usd(n(d.broker_price)) : 'entered, the OM has no price') : d.offers_due ? 'offers due ' + d.offers_due : 'as marketed', ...neutral });
  else kpis.push({ l: 'Asking price', v: 'Unpriced', sub: 'no price in the OM', ...neutral });
  if (price && units) kpis.push({ l: 'Price per door', v: usd(price / units), sub: int(units) + ' units' + (sf ? ' · ' + usd(price / sf, 2) + ' per SF' : ''), ...neutral });
  if (capPf) kpis.push({ l: 'Broker cap rate', v: pct(capPf, 2), sub: 'on pro forma NOI', ...neutral });
  if (capAc) kpis.push({ l: 'Cap rate on actuals', v: pct(capAc, 2), sub: 'on ' + (d.actual_basis || 'actual') + ' NOI', ...look(capPf && capAc < capPf - 0.05, 'The cap rate on actual NOI is below the broker’s cap rate, so the price leans on the pro forma.') });
  if (pfNoi && acNoi) kpis.push({ l: 'NOI gap', v: usd(pfNoi - acNoi), sub: signed((pfNoi / acNoi - 1) * 100) + '% pro forma vs. actual', ...look(pfNoi > acNoi * 1.03, 'Pro forma NOI is more than 3% above actual NOI. Check what has to go right to close the gap.') });
  if (capPf && acNoi) { const val = acNoi / (capPf / 100); kpis.push({ l: 'Value at broker’s cap', v: usd(val), sub: (units ? usd(val / units) + ' per door, ' : '') + 'on actual NOI', ...neutral }); }
  // Size and rents: from the OM's unit mix when it has one (weighted by units), else its summary figures.
  const mixRows = (Array.isArray(d.unit_mix) ? d.unit_mix : []).filter((r) => r && n(r.units) > 0);
  const wav = (k) => { let w = 0, t = 0; mixRows.forEach((r) => { const v = n(r[k]); if (v > 0) { w += n(r.units); t += n(r.units) * v; } }); return w ? t / w : null; };
  const avgSf = wav('sf') || n((d.details || {}).avg_unit_sf) || (sf && units ? sf / units : null);
  const ipRent = wav('in_place_rent') || n(ac.avg_rent_monthly);
  const mkRent = wav('market_rent') || n(pf.avg_rent_monthly);
  if (ipRent) kpis.push({ l: 'Avg in-place rent', v: usd(ipRent), sub: mkRent ? 'market ' + usd(mkRent) + (mkRent > ipRent ? ', ' + signed((mkRent / ipRent - 1) * 100) + '%' : '') : avgSf ? usd(ipRent / avgSf, 2) + ' / SF' : 'per month', ...neutral });
  else if (mkRent) kpis.push({ l: 'Avg market rent', v: usd(mkRent), sub: 'broker’s figure', ...neutral });
  if (ok(ac.occupancy_pct) && ac.occupancy_pct > 0) kpis.push({ l: 'Occupancy', v: pct(ac.occupancy_pct), sub: d.actual_basis || 'actual', ...neutral });
  if (!price && (acNoi || pfNoi)) kpis.push({ l: acNoi ? 'Actual NOI' : 'Pro forma NOI', v: usd(acNoi || pfNoi), sub: (units ? usd((acNoi || pfNoi) / units) + ' per door' : '') + (acNoi && pfNoi ? ' · pro forma ' + usd(pfNoi) : ''), ...neutral });
  if (price && !pfNoi && acNoi && units) kpis.push({ l: 'Actual NOI per door', v: usd(acNoi / units), sub: d.actual_basis || 'actual', ...neutral });

  const spec = [
    ['Average rent', pf.avg_rent_monthly, ac.avg_rent_monthly, 'usd'],
    ['Occupancy', pf.occupancy_pct, ac.occupancy_pct, 'pct'],
    ['Other income / door / mo', pf.other_income_per_unit_monthly, ac.other_income_per_unit_monthly, 'usd'],
    ['Operating expenses / door', opexDoor(pf), opexDoor(ac), 'usd'],
    ['Real estate taxes', pf.real_estate_taxes_annual, ac.real_estate_taxes_annual, 'usd'],
    ['NOI', pfNoi, acNoi, 'usd'],
  ].filter((r) => ok(r[1]) || ok(r[2]));
  const fmt = (x, kind) => (!ok(x) ? '—' : kind === 'pct' ? pct(x) : usd(x));
  const compare = spec.map((r) => {
    const gap = !ok(r[1]) || !ok(r[2]) ? '—' : r[3] === 'pct' ? signed(r[1] - r[2]) + ' pts' : r[1] === r[2] ? '—' : signed((r[1] / r[2] - 1) * 100) + '%';
    return { label: r[0], pf: fmt(r[1], r[3]), ac: fmt(r[2], r[3]), gap, total: r[0] === 'NOI' };
  });
  // Numbered notes on the pro forma vs. actual table: plain rules, each tied to a row.
  const notes = [];
  const pick = (label) => spec.find((r) => r[0] === label);
  const both = (r) => r && ok(r[1]) && ok(r[2]) && r[2] !== 0;
  const rr = pick('Average rent'), oc = pick('Occupancy'), oi = pick('Other income / door / mo'), ox = pick('Operating expenses / door'), tx = pick('Real estate taxes');
  if (both(rr) && rr[1] > rr[2] * 1.05) notes.push({ rows: ['Average rent'], act: `Explore how many units are already leased at the ${usd(rr[1])} pro forma rent`, text: `Pro forma rent is ${((rr[1] / rr[2] - 1) * 100).toFixed(1)}% above actual (${usd(rr[1])} vs. ${usd(rr[2])}). Worth exploring how many units are already leased at that rent.` });
  if (both(oc) && oc[1] - oc[2] >= 2) notes.push({ rows: ['Occupancy'], act: `Explore what would take occupancy from ${pct(oc[2])} to ${pct(oc[1])}`, text: `Pro forma assumes ${pct(oc[1])} occupancy vs. ${pct(oc[2])} today. Worth exploring what would close the gap.` });
  if (both(oi) && oi[1] > oi[2] * 1.15) notes.push({ rows: ['Other income / door / mo'], act: 'Explore which new fees or utility bill-backs are already in place', text: `Other income jumps ${((oi[1] / oi[2] - 1) * 100).toFixed(1)}%. Worth exploring which new fees or utility bill-backs are assumed and whether they are in place.` });
  if (both(ox) && ox[1] < ox[2] * 0.95) notes.push({ rows: ['Operating expenses / door'], act: `Explore which costs account for the ${usd(ox[2] - ox[1])} per door difference`, text: `Pro forma expenses are ${usd(ox[2] - ox[1])} per door (${Math.abs((ox[1] / ox[2] - 1) * 100).toFixed(1)}%) below actual. Worth exploring which costs come down and why.` });
  if (both(tx) && tx[1] <= tx[2] * 1.02) notes.push({ rows: ['Real estate taxes'], act: 'Consider how a reassessment after sale could change taxes', text: `Pro forma taxes are flat to actual. A sale often triggers a reassessment, so taxes can rise after closing.` });
  compare.forEach((c) => { c.refs = notes.map((x, k) => (x.rows.includes(c.label) ? k + 1 : 0)).filter(Boolean); });
  const tagTone = (t) => (t === 'PRICING' || t === 'OTHER' ? 'info' : 'warn');
  const questions = (d.questions || []).filter((q) => q && q.text).map((q) => ({ tag: q.tag || 'OTHER', text: q.text, page: pageOf(q.page), tone: tagTone(q.tag) }));

  const name = p.name || 'Your OM';
  const csv = [['OM summary', name], ['Address', p.address || ''], ['Asking price', price || ''], ['Units', units || ''], ['Rentable SF', sf || ''], ['Year built', p.year_built || ''], ['Offers due', d.offers_due || ''], []]
    .concat(kpis.map((k) => [k.l, k.v, k.sub]))
    .concat([[], ['Item', 'Broker pro forma', 'Actual', 'Gap']]).concat(compare.map((r) => [r.label, r.pf, r.ac, r.gap]))
    .concat([[], ['Questions to ask']]).concat(questions.map((q) => [q.tag, withPage(q)]))
    .concat([[], [DISC_LINE], [TAGLINE_WEB]]);
  const share = [kpis.find((k) => k.l === 'Cap rate on actuals'), kpis.find((k) => k.l === 'NOI gap'), kpis.find((k) => k.l === 'Price per door')].filter(Boolean).map((k) => k.l + ' ' + k.v).join(' · ');
  const checks = [];
  const mc = mixCount(p.unit_mix);
  if (units && mc > 0 && !near(mc, units, 0.005)) checks.push(`The unit mix adds to ${int(mc)} units, but the OM says ${int(units)}. Worth confirming the unit count before relying on per-door figures.`);
  [['pro forma', pf], ['actual', ac]].forEach(([w, side]) => {
    if (units && ok(side.opex_per_unit_annual) && ok(side.opex_total_annual) && side.opex_total_annual > 0 && !near(side.opex_per_unit_annual * units, side.opex_total_annual, 0.03)) checks.push(`The ${w} expenses don’t tie out: ${usd(side.opex_per_unit_annual)} per door × ${int(units)} units is ${usd(side.opex_per_unit_annual * units)}, but the total shown is ${usd(side.opex_total_annual)}.`);
  });
  if (pfNoi && acNoi && pfNoi > acNoi * 1.25) checks.push(`The pro forma NOI is ${signed((pfNoi / acNoi - 1) * 100)}% above actual. Worth exploring what drives the jump.`);
  // Executive summary: the OM's own story, condensed for a meeting. Text comes from the OM via the AI.
  const txt = (v, max = 600) => (typeof v === 'string' && v.trim() && !/^(null|n\/a|none|not stated)\.?$/i.test(v.trim()) ? v.trim().slice(0, max) : '');
  const list = (a, n, max = 300) => (Array.isArray(a) ? a.map((x) => txt(x, max)).filter(Boolean).slice(0, n) : []);
  const dt = d.details || {}, lc = d.location || {};
  const glance = [
    ['Product', txt(dt.product, 80)],
    ['Units', units ? int(units) + (dt.avg_unit_sf > 0 ? ' · avg ' + int(dt.avg_unit_sf) + ' SF' : '') : ''],
    ['Built', p.year_built ? String(p.year_built) : ''],
    ['Buildings', txt(dt.buildings, 100)],
    ['Site', txt(dt.site, 60)],
    ['Unit mix', Array.isArray(d.unit_mix) && d.unit_mix.length ? '' : txt(p.unit_mix, 160)],
    ['Parking', txt(dt.parking, 120)],
    ['Utilities', txt(dt.utilities, 160)],
    ['Renovations', txt(dt.renovations, 160)],
  ].filter((r) => r[1]);
  const terms = [
    ['Asking price', price ? usd(price) + (units ? ' · ' + usd(price / units) + ' per door' : '') : 'Unpriced'],
    ['Offers due', txt(d.offers_due, 60)],
    ['Financing', txt(d.financing, 220)],
    ['Listing broker', txt(d.broker, 80)],
  ].filter((r) => r[1]);
  // OM unit mix and rent grid, with a totals row (unit-weighted averages).
  const um = (Array.isArray(d.unit_mix) ? d.unit_mix : []).filter((r) => r && txt(r.name, 60)).slice(0, 30);
  let grid = null;
  if (um.length) {
    const has = (k) => um.some((r) => n(r[k]) > 0);
    const bb = (r) => (n(r.beds) != null || n(r.baths) != null ? (n(r.beds) === 0 ? 'Studio' : (n(r.beds) != null ? n(r.beds) + ' BR' : '')) + (n(r.baths) != null ? ' / ' + n(r.baths) + ' BA' : '') : '');
    const cols = [['Floor plan', true], ['Bed / bath', um.some((r) => bb(r))], ['Units', has('units')], ['% of units', has('units')], ['Size (SF)', has('sf')], ['In-place', has('in_place_rent')], ['$/SF', has('in_place_rent') && has('sf')], ['Market', has('market_rent')], ['$/SF', has('market_rent') && has('sf')]];
    const tu = sum(um.map((r) => n(r.units) || 0));
    const wavg = (k) => { let w = 0, t = 0; um.forEach((r) => { const u = n(r.units) || 0, v = n(r[k]); if (u > 0 && v > 0) { w += u; t += u * v; } }); return w ? t / w : null; };
    const psf = (rent, sfv) => (rent > 0 && sfv > 0 ? '$' + (rent / sfv).toFixed(2) : '—');
    const row = (r) => [txt(r.name, 60), bb(r) || '—', n(r.units) > 0 ? int(r.units) : '—', tu && n(r.units) > 0 ? pct(n(r.units) / tu * 100) : '—', n(r.sf) > 0 ? int(r.sf) : '—', n(r.in_place_rent) > 0 ? usd(r.in_place_rent) : '—', psf(n(r.in_place_rent), n(r.sf)), n(r.market_rent) > 0 ? usd(r.market_rent) : '—', psf(n(r.market_rent), n(r.sf))];
    const aSf = wavg('sf'), aIp = wavg('in_place_rent'), aMk = wavg('market_rent');
    const total = ['Total', '', tu ? int(tu) : '—', tu ? '100%' : '—', aSf ? int(aSf) : '—', aIp ? usd(aIp) : '—', psf(aIp, aSf), aMk ? usd(aMk) : '—', psf(aMk, aSf)];
    const keep = cols.map((c) => c[1]);
    const pick = (r) => r.filter((_, i) => keep[i]);
    grid = { head: pick(cols.map((c) => c[0])), rows: um.map((r) => pick(row(r))), total: um.length > 1 ? pick(total) : null, mismatch: units && tu && Math.abs(tu - units) > 0.5 ? `The unit mix adds to ${int(tu)} units; the OM states ${int(units)}.` : '' };
  }
  // Demographics table copied from the OM (1, 3 and 5 miles). Nothing is estimated here.
  const dg = d.demographics || {};
  const radii = list(dg.radii, 3, 20);
  const dRows = (Array.isArray(dg.rows) ? dg.rows : []).map((r) => r && [txt(r.label, 60), ...radii.map((_, i) => txt(Array.isArray(r.values) ? r.values[i] : '', 30) || '—')]).filter((r) => r && r[0] && r.slice(1).some((v) => v !== '—')).slice(0, 12);
  const demo = radii.length && dRows.length ? { head: ['Within', ...radii], rows: dRows, source: txt(dg.source, 80) } : null;
  const exec = {
    summary: txt(d.summary, 1200),
    highlights: list(d.highlights, 6),
    glance,
    amenities: list(dt.amenities, 8, 60),
    submarket: txt(lc.submarket, 100),
    location: list(lc.points, 5),
    plan: txt(d.business_plan, 700),
    grid,
    demo,
    contacts: (Array.isArray(d.contacts) ? d.contacts : []).map((c) => c && { name: txt(c.name, 80), title: txt(c.title, 80), firm: txt(c.firm, 80), phone: txt(c.phone, 40), email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(txt(c.email, 120)) ? txt(c.email, 120) : '', license: txt(c.license, 40) }).filter((c) => c && c.name).slice(0, 6),
    firm: txt(d.broker, 80),
    terms,
  };
  const hasExec = !!(grid || exec.summary || exec.highlights.length || exec.location.length || exec.plan || glance.length > 3);
  const missing = [!price && 'asking price', !acNoi && 'actual (T12) NOI', !pfNoi && 'broker pro forma NOI', !(Array.isArray(d.unit_mix) && d.unit_mix.length) && !p.unit_mix && 'unit mix', !(ok(ac.occupancy_pct) && ac.occupancy_pct > 0) && 'occupancy', !units && 'unit count'].filter(Boolean);
  return { kind: 'om', title: 'OM X-Ray', name, address: p.address || null, missing, exec: hasExec ? exec : null, facts: propLine(p, d.actual_basis ? 'actuals: ' + d.actual_basis : null), kpis, checks, notes, compare, questions, csv, share: name + ' · ' + share };
}

/* ---------------- Rent roll ---------------- */
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const monLabel = (ym) => { const m = /^(\d{4})-(\d{2})/.exec(String(ym || '')); return m ? MON[+m[2] - 1] + ' ’' + m[1].slice(2) : String(ym || ''); };

export function buildRentRoll(d) {
  const p = d.property || {};
  const plans = (d.floor_plans || []).filter((f) => f && ok(f.units) && f.units > 0);
  const units = sum(plans.map((f) => f.units)) || n(p.units) || 0;
  const occ = sum(plans.map((f) => Math.min(f.occupied || 0, f.units)));
  const withIn = plans.filter((f) => ok(f.avg_in_place_rent) && f.occupied > 0);
  const occIn = sum(withIn.map((f) => f.occupied));
  const inPlaceTotal = sum(withIn.map((f) => f.occupied * f.avg_in_place_rent));
  const both = withIn.filter((f) => ok(f.avg_market_rent));
  const ltlBase = sum(both.map((f) => f.occupied * f.avg_market_rent));
  const ltl = ltlBase - sum(both.map((f) => f.occupied * f.avg_in_place_rent));
  const withMkt = plans.filter((f) => ok(f.avg_market_rent));
  const mktUnits = sum(withMkt.map((f) => f.units));
  const marketAll = sum(withMkt.map((f) => f.units * f.avg_market_rent));
  const withSf = plans.filter((f) => ok(f.avg_sf));
  const sfUnits = sum(withSf.map((f) => f.units));
  const sfAll = sum(withSf.map((f) => f.units * f.avg_sf));
  const occSf = sum(withIn.filter((f) => ok(f.avg_sf)).map((f) => f.occupied * f.avg_sf));
  const occInSf = sum(withIn.filter((f) => ok(f.avg_sf)).map((f) => f.occupied * f.avg_in_place_rent));

  const kpis = [
    { l: 'Units', v: int(units), sub: int(units - occ) + ' vacant' },
    { l: 'Physical occupancy', v: units ? pct(occ / units * 100) : '—', sub: int(occ) + ' occupied', ...look(units && occ / units < 0.9, 'Occupancy is below 90%.') },
  ];
  if (occIn) kpis.push({ l: 'Avg in-place rent', v: usd(inPlaceTotal / occIn), sub: occSf ? usd(occInSf / occSf, 2) + ' / SF' : 'occupied units' });
  if (mktUnits) kpis.push({ l: 'Avg market rent', v: usd(marketAll / mktUnits), sub: sfAll && withMkt.every((f) => ok(f.avg_sf)) ? usd(marketAll / sfAll, 2) + ' / SF' : 'all units' });
  if (ltlBase) kpis.push({ l: 'Loss to lease', v: pct(ltl / ltlBase * 100), sub: usd(ltl) + ' / month', ...look(ltl / ltlBase > 0.1, 'In-place rents are more than 10% below market: upside, or market rents that may be too high.') });
  if (occIn) kpis.push({ l: 'In-place rent', v: usd(inPlaceTotal), sub: usd(inPlaceTotal * 12) + ' / year' });
  if (sfUnits) kpis.push({ l: 'Avg unit size', v: int(sfAll / sfUnits) + ' SF', sub: int(sfAll) + ' SF total' });
  if (ok(d.balances_owed_total)) kpis.push({ l: 'Balances owed', v: usd(d.balances_owed_total), sub: ok(d.units_with_balance) ? 'across ' + int(d.units_with_balance) + ' units' : 'total' , ...look(d.balances_owed_total > 0, 'Residents owe money. Check how much is old and likely uncollectable.') });

  // Unit mix flags: plain rules on the floor plan numbers, so each one traces to the table.
  const mixNotes = [];
  const flagged = new Set();
  const note = (f, text, act) => { mixNotes.push({ plans: [f.name], text, act }); flagged.add(f.name); };
  const occAll = units ? occ / units * 100 : null;
  const ltlAll = ltlBase ? ltl / ltlBase * 100 : null;
  const above = [], aboveNames = [];
  plans.forEach((f) => {
    const ip = f.avg_in_place_rent, mk = f.avg_market_rent;
    if (ok(ip) && ok(mk) && mk > 0 && ip > mk * 1.01 && f.occupied > 0) { above.push(f.name + ' (+' + ((ip / mk - 1) * 100).toFixed(1) + '%)'); aboveNames.push(f.name); flagged.add(f.name); }
    const o = f.units > 0 ? Math.min(f.occupied || 0, f.units) / f.units * 100 : null;
    if (ok(o) && ok(occAll) && f.units >= 4 && o <= occAll - 5) note(f, `${f.name} is ${pct(o)} occupied vs. ${pct(occAll)} overall (${int(f.units - Math.min(f.occupied || 0, f.units))} vacant). Pricing or condition may be worth a look.`, `Explore why ${f.name} is lagging on occupancy`);
    const g = ok(ip) && ok(mk) && mk > 0 ? (mk - ip) / mk * 100 : null;
    if (ok(g) && ok(ltlAll) && g > 0 && g >= Math.max(ltlAll * 2, ltlAll + 3)) note(f, `${f.name} is ${pct(g)} below market vs. ${pct(ltlAll)} overall: about ${usd((mk - ip) * Math.min(f.occupied || 0, f.units) * 12)} a year of rent upside sits in this plan.`, `Explore rent upside on ${f.name}, about ${usd((mk - ip) * Math.min(f.occupied || 0, f.units) * 12)} a year at market`);
    if (units && plans.length > 1 && f.units / units > 0.5) note(f, `${f.name} is ${pct(f.units / units * 100)} of all units, so results depend heavily on this one floor plan.`, `Consider how much results depend on ${f.name}, the largest plan`);
  });
  if (above.length) mixNotes.unshift({ plans: aboveNames, act: `Explore whether market rents for ${aboveNames.join(', ')} are current`, text: `In-place rent is above market on ${above.length === 1 ? '' : above.length + ' plans: '}${above.join(', ')}. Market rents may be stale, or ${above.length === 1 ? 'this plan is' : 'these plans are'} at the ceiling, with no loss-to-lease upside.` });
  const mix = plans.map((f) => ({
    name: f.name, refs: mixNotes.map((x, k) => (x.plans.includes(f.name) ? k + 1 : 0)).filter(Boolean), units: int(f.units), sf: ok(f.avg_sf) ? int(f.avg_sf) : '—', occ: int(f.occupied),
    inPlace: ok(f.avg_in_place_rent) ? usd(f.avg_in_place_rent) : '—', market: ok(f.avg_market_rent) ? usd(f.avg_market_rent) : '—',
    inPsf: ok(f.avg_in_place_rent) && f.avg_sf > 0 ? usd(f.avg_in_place_rent / f.avg_sf, 2) : '—', mkPsf: ok(f.avg_market_rent) && f.avg_sf > 0 ? usd(f.avg_market_rent / f.avg_sf, 2) : '—',
    ltl: ok(f.avg_in_place_rent) && ok(f.avg_market_rent) && f.avg_market_rent ? pct((f.avg_market_rent - f.avg_in_place_rent) / f.avg_market_rent * 100) : '—',
  }));
  const mixTotal = { name: 'Total / avg', units: int(units), sf: sfUnits ? int(sfAll / sfUnits) : '—', occ: int(occ), inPlace: occIn ? usd(inPlaceTotal / occIn) : '—', market: mktUnits ? usd(marketAll / mktUnits) : '—', inPsf: occSf ? usd(occInSf / occSf, 2) : '—', mkPsf: sfAll && withMkt.every((f) => ok(f.avg_sf)) ? usd(marketAll / sfAll, 2) : '—', ltl: ltlBase ? pct(ltl / ltlBase * 100) : '—' };

  const exps = (d.lease_expirations || []).filter((e) => e && e.month).slice(0, 12);
  const maxE = Math.max(1, ...exps.map((e) => e.count || 0));
  const exp = exps.map((e) => ({ m: monLabel(e.month), n: int(e.count || 0), w: Math.round((e.count || 0) / maxE * 100) + '%', full: monLabel(e.month), share: units ? pct((e.count || 0) / units * 100) : '' }));
  const next90 = sum(exps.slice(0, 3).map((e) => e.count));
  const mtm = n(d.month_to_month);
  const expNote = exps.length ? int(next90) + ' leases expire in the next 90 days' + (occ ? ' (' + pct(next90 / occ * 100, 0) + ' of occupied units)' : '') + '.' + (mtm ? ' ' + int(mtm) + ' more are month-to-month or expired.' : '') : '';

  const name = p.name || 'Your rent roll';
  const asOf = d.as_of ? new Date(d.as_of + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '';
  const head = ['Floor plan', 'Units', 'Avg SF', 'Occupied', 'In-place', 'In-place / SF', 'Market', 'Market / SF', 'Loss to lease'];
  // Recent leases (last 90 days) vs. in-place and market, by plan: the best real-world check on market rent.
  const rl = (Array.isArray(d.recent_leases) ? d.recent_leases : []).filter((r) => r && n(r.count) > 0);
  let trade = null;
  if (rl.length) {
    const byName = (nm) => plans.find((f) => String(f.name).trim().toLowerCase() === String(nm).trim().toLowerCase());
    const rows = rl.map((r) => {
      const f = byName(r.name) || {}, ar = n(r.avg_rent);
      const vs = (b) => (ar > 0 && ok(b) && b > 0 ? signed((ar / b - 1) * 100) + '%' : '—');
      return { cells: [String(r.name), int(r.count), ar > 0 ? usd(ar) : '—', ok(f.avg_in_place_rent) ? usd(f.avg_in_place_rent) : '—', vs(f.avg_in_place_rent), vs(f.avg_market_rent)], w: n(r.count), ar, ip: n(f.avg_in_place_rent), mk: n(f.avg_market_rent) };
    });
    const w = rows.filter((r) => r.ar > 0);
    const tw = sum(w.map((r) => r.w)), tar = tw ? sum(w.map((r) => r.w * r.ar)) / tw : null;
    const tip = sum(w.filter((r) => r.ip > 0).map((r) => r.w * r.ip)) / Math.max(1, sum(w.filter((r) => r.ip > 0).map((r) => r.w)));
    const tmk = sum(w.filter((r) => r.mk > 0).map((r) => r.w * r.mk)) / Math.max(1, sum(w.filter((r) => r.mk > 0).map((r) => r.w)));
    trade = {
      head: ['Floor plan', 'New leases', 'Avg new rent', 'Avg in-place', 'vs. in-place', 'vs. market'],
      rows: rows.map((r) => r.cells),
      total: rows.length > 1 ? ['Total', int(sum(rows.map((r) => r.w))), tar ? usd(tar) : '—', tip > 0 ? usd(tip) : '—', tar && tip > 0 ? signed((tar / tip - 1) * 100) + '%' : '—', tar && tmk > 0 ? signed((tar / tmk - 1) * 100) + '%' : '—'] : null,
      lead: tar && tmk > 0 ? `Leases signed in the last 90 days average ${usd(tar)}, ${Math.abs((tar / tmk - 1) * 100).toFixed(1)}% ${tar >= tmk ? 'above' : 'below'} the rent roll’s market rent${tip > 0 ? ` and ${Math.abs((tar / tip - 1) * 100).toFixed(1)}% ${tar >= tip ? 'above' : 'below'} in-place` : ''}.` : '',
    };
  }
  // Unit status and balances by age, when the rent roll shows them.
  const vs0 = d.vacancy_status || {}, ag = d.balance_aging || {};
  const status = [['Vacant, ready', vs0.vacant_ready], ['Vacant, not ready', vs0.vacant_not_ready], ['On notice', vs0.notice], ['Pre-leased', vs0.preleased]].filter((r) => ok(r[1]) && r[1] >= 0).map(([k, v]) => [k, int(v) + ' units']);
  const agTot = sum([ag.d0_30, ag.d31_60, ag.d61_plus].map((x) => n(x) || 0));
  const aging = agTot > 0 ? [['0 to 30 days', ag.d0_30], ['31 to 60 days', ag.d31_60], ['Over 60 days', ag.d61_plus]].filter((r) => ok(r[1])).map(([k, v]) => [k, usd(v) + ' · ' + pct(v / agTot * 100)]) : [];
  const csv = [['Rent roll summary', name], ['As of', asOf], []].concat(kpis.map((k) => [k.l, k.v, k.sub]))
    .concat([[], head]).concat(mix.concat([mixTotal]).map((m) => [m.name, m.units, m.sf, m.occ, m.inPlace, m.inPsf, m.market, m.mkPsf, m.ltl]))
    .concat(exps.length ? [[], ['Lease expirations'], ...exps.map((e) => [monLabel(e.month), e.count])] : [])
    .concat(mtm ? [['Month-to-month / expired', mtm]] : [])
    .concat(trade ? [[], ['Recent leases, last 90 days'], trade.head, ...trade.rows, ...(trade.total ? [trade.total] : [])] : [])
    .concat(status.length ? [[], ['Unit status'], ...status] : [])
    .concat(aging.length ? [[], ['Balances by age'], ...aging] : [])
    .concat([[], ['What stands out'], ...normFlags(d.flags).map((f) => [withPage(f)])])
    .concat([[], [DISC_LINE], [TAGLINE_WEB]]);
  const share = kpis.slice(0, 3).map((k) => k.l + ' ' + k.v).join(' · ');
  const checks = [];
  const stated = n(p.units);
  if (stated && units && !near(stated, units, 0.005)) checks.push(`The floor plans add to ${int(units)} units, but the rent roll header says ${int(stated)}. Some units may be missing or counted twice.`);
  plans.filter((f) => f.occupied > f.units).forEach((f) => checks.push(`${f.name}: ${int(f.occupied)} occupied but only ${int(f.units)} units. Occupancy for this plan was capped at 100%.`));
  const expSum = sum((d.lease_expirations || []).map((e) => e && e.count));
  if (occ && expSum > occ * 1.02) checks.push(`Lease expirations add to ${int(expSum)}, more than the ${int(occ)} occupied units. There may be duplicate or future leases.`);
  const rrMissing = [!plans.some((f) => ok(f.avg_market_rent) && f.avg_market_rent > 0) && 'market rents', !plans.some((f) => ok(f.avg_in_place_rent) && f.avg_in_place_rent > 0) && 'in-place rents', !(d.lease_expirations || []).length && 'lease end dates', !ok(d.balances_owed_total) && 'balances owed', !asOf && 'as-of date'].filter(Boolean);
  return { kind: 'rent_roll', title: 'Rent Roll X-Ray', name, address: p.address || null, missing: rrMissing, trade, status, aging, checks, mixNotes, facts: [asOf ? 'as of ' + asOf : null, p.address].filter(Boolean).join(' · '), kpis, mix, mixTotal, mixHead: head, exp, expNote, flags: normFlags(d.flags), csv, share: name + ' · ' + share };
}

/* ---------------- T12 ---------------- */
export function buildT12(d, basis = 't12') {
  const p = d.property || {};
  const months0 = Array.isArray(d.months) ? d.months.slice(0, 12) : [];
  const canAnn = months0.length >= 12 && (d.lines || []).every((l) => !l || !ok(l.total) || (Array.isArray(l.monthly) && l.monthly.length === months0.length));
  const nm = canAnn && basis === 't3' ? 3 : canAnn && basis === 't1' ? 1 : 0;
  // T3 / T1: income annualized from the last 3 months (or last month); expenses stay on the full 12 months.
  const t12Lines = (d.lines || []).filter((l) => l && ok(l.total));
  const lines = nm ? t12Lines.map((l) => (l.section === 'income' ? { ...l, total: sum(l.monthly.slice(-nm)) * 12 / nm } : l)) : t12Lines;
  const t12Noi = sum(t12Lines.filter((l) => l.section === 'income').map((l) => l.total)) - sum(t12Lines.filter((l) => l.section !== 'income').map((l) => l.total));
  const basisLabel = nm === 3 ? 'Income: T3, annualized' : nm === 1 ? 'Income: T1, annualized' : 'Trailing 12 months';
  const inc = lines.filter((l) => l.section === 'income');
  const exp = lines.filter((l) => l.section !== 'income');
  const egi = sum(inc.map((l) => l.total));
  const opex = sum(exp.map((l) => l.total));
  const noi = egi - opex;
  const units = n(p.units);
  const per = (x) => (units ? usd(x / units) : '—');
  const gpr = sum(inc.filter((l) => l.kind === 'gpr').map((l) => l.total));
  const other = sum(inc.filter((l) => l.kind === 'other_income').map((l) => l.total));
  const ti = sum(exp.filter((l) => l.kind === 'taxes' || l.kind === 'insurance').map((l) => l.total));
  const months = Array.isArray(d.months) ? d.months.slice(0, 12) : [];
  const hasM = months.length >= 3 && lines.every((l) => Array.isArray(l.monthly) && l.monthly.length === months.length);
  const egiM = hasM ? months.map((_, i) => sum(inc.map((l) => l.monthly[i]))) : [];
  const opexM = hasM ? months.map((_, i) => sum(exp.map((l) => l.monthly[i]))) : [];
  const noiM = hasM ? egiM.map((e, i) => e - opexM[i]) : [];
  const t3 = !nm && hasM && months.length >= 12 ? sum(egiM.slice(-3)) * 4 - opex : null;

  const kpis = [
    { l: nm === 3 ? 'NOI (T3)' : nm === 1 ? 'NOI (T1)' : 'NOI (T12)', v: usd(noi), sub: (units ? per(noi) + ' per door' : basisLabel.toLowerCase()) + (nm ? ' · ' + signed((noi / t12Noi - 1) * 100) + '% vs. 12 months' : '') },
    { l: 'Effective gross income', v: usd(egi), sub: units ? per(egi) + ' per door' : '' },
    { l: 'Operating expenses', v: usd(opex), sub: units ? per(opex) + ' per door' : '' },
    { l: 'Expense ratio', v: egi ? pct(opex / egi * 100) : '—', sub: 'of EGI', ...look(egi && (opex / egi > 0.6 || opex / egi < 0.3), egi && opex / egi < 0.3 ? 'Expenses are under 30% of income, low for apartments. Some costs may be missing.' : 'Expenses are over 60% of income, high for apartments.') },
  ];
  if (gpr) kpis.push({ l: 'Economic occupancy', v: pct((egi - other) / gpr * 100), sub: 'rent collected vs. GPR', ...look((egi - other) / gpr < 0.9, 'Less than 90% of potential rent was collected after vacancy, concessions and bad debt.') });
  const tax = sum(exp.filter((l) => l.kind === 'taxes').map((l) => l.total));
  if (tax) kpis.push({ l: 'Real estate taxes', v: usd(tax), sub: (units ? usd(tax / units) + ' per door · ' : '') + (egi ? pct(tax / egi * 100) + ' of EGI' : '') });
  if (egi) kpis.push({ l: 'NOI margin', v: pct(noi / egi * 100), sub: 'NOI ÷ EGI' });
  if (ok(t3)) kpis.push({ l: 'T3 NOI, annualized', v: usd(t3), sub: signed((t3 / noi - 1) * 100) + '% NOI vs. 12 months', ...look(Math.abs(t3 / noi - 1) > 0.05, 'The last 3 months run more than 5% ' + (t3 > noi ? 'above' : 'below') + ' the 12-month NOI.') });

  const share = (x) => (egi ? pct(x / egi * 100) : '—');
  const table = []
    .concat(inc.map((l) => ({ label: l.name, total: usd(l.total), door: per(l.total), pct: share(l.total) })))
    .concat([{ label: 'Effective gross income', total: usd(egi), door: per(egi), pct: egi ? '100.0%' : '—', sub: true }])
    .concat(exp.map((l) => ({ label: l.name, total: usd(l.total), door: per(l.total), pct: share(l.total) })))
    .concat([{ label: 'Total operating expenses', total: usd(opex), door: per(opex), pct: share(opex), sub: true }, { label: 'Net operating income', total: usd(noi), door: per(noi), pct: share(noi), total_row: true }]);

  // Numbered notes on the income and expense table: spikes, rising losses, thin management fee, missing lines.
  const notes = [];
  const mon = (i) => String(months[i] || '').replace(/\s*20(\d\d)$/, ' ’$1');
  const lossKinds = ['vacancy', 'concessions', 'bad_debt', 'loss_to_lease'];
  let spikes = 0;
  t12Lines.forEach((l) => {
    const m = Array.isArray(l.monthly) && l.monthly.length >= 12 && l.monthly.every(ok) ? l.monthly.map((x) => Math.abs(x)) : null;
    if (!m) return;
    const sorted = [...m].sort((a2, b2) => a2 - b2), med = sorted[Math.floor(sorted.length / 2)];
    const hi = Math.max(...m), at = m.indexOf(hi);
    if (spikes < 3 && (l.section !== 'income' || lossKinds.includes(l.kind)) && med > 0 && hi >= med * 2.5 && hi - med >= Math.max(5000, 0.004 * Math.abs(t12Noi || 1))) {
      spikes++; notes.push({ rows: [l.name], act: `Consider whether ${l.name.toLowerCase()} in ${mon(at)} (${usd(hi)}) was one-time`, text: `${l.name}: ${mon(at)} was ${usd(hi)}, ${(hi / med).toFixed(1)}x a typical month. It may be one-time; worth considering whether to normalize it.` });
    }
    if (lossKinds.includes(l.kind)) {
      const last = (m[9] + m[10] + m[11]) / 3, before = m.slice(0, 9).reduce((a2, b2) => a2 + b2, 0) / 9;
      if (before > 0 && last > before * 1.3 && (last - before) * 12 > 10000) notes.push({ rows: [l.name], act: `Explore why ${l.name.toLowerCase()} rose in the last 3 months`, text: `${l.name} is rising: the last 3 months average ${usd(last)} a month vs. ${usd(before)} before. Worth exploring what changed.` });
    }
  });
  const mgmt = sum(t12Lines.filter((l) => l.kind === 'management').map((l) => l.total));
  const egi12 = sum(t12Lines.filter((l) => l.section === 'income').map((l) => l.total));
  if (mgmt > 0 && egi12 > 0 && mgmt / egi12 < 0.025) notes.push({ rows: t12Lines.filter((l) => l.kind === 'management').map((l) => l.name), act: 'Consider what management would cost at market rates (often about 3% of EGI)', text: `Management is ${pct(mgmt / egi12 * 100)} of EGI. A new owner usually pays about 3%, so NOI may be higher than a new owner would see.` });
  const gpr12 = sum(t12Lines.filter((l) => l.kind === 'gpr').map((l) => l.total));
  const conc = Math.abs(sum(t12Lines.filter((l) => l.kind === 'concessions').map((l) => l.total)));
  if (gpr12 > 0 && conc / gpr12 > 0.03) notes.push({ rows: t12Lines.filter((l) => l.kind === 'concessions').map((l) => l.name), act: 'Explore whether concessions are burning off or still being offered', text: `Concessions are ${pct(conc / gpr12 * 100)} of gross potential rent. Worth exploring whether they are burning off or still being offered.` });
  if (t12Lines.length >= 5 && !t12Lines.some((l) => l.kind === 'insurance')) notes.push({ rows: [], act: 'Explore where insurance is paid and what the current premium is', text: 'No insurance line was found. It may be paid elsewhere or missing from this statement.' });
  if (t12Lines.length >= 5 && !t12Lines.some((l) => l.kind === 'taxes')) notes.push({ rows: [], act: 'Explore where real estate taxes are paid and the current bill', text: 'No real estate tax line was found. Taxes may be paid elsewhere or missing from this statement.' });
  const nonOp = t12Lines.filter((l) => l.section === 'expense' && l.non_operating === true && Math.abs(l.total) > 0);
  if (nonOp.length) {
    const amt = sum(nonOp.map((l) => l.total));
    notes.push({ rows: nonOp.map((l) => l.name), act: 'Consider whether ' + nonOp.map((l) => l.name.toLowerCase()).join(' and ') + ' belong in operating expenses', text: `${nonOp.map((l) => l.name).join(', ')} (${usd(amt)}) ${nonOp.length === 1 ? 'looks like a capital or non-operating cost' : 'look like capital or non-operating costs'} inside operating expenses. Without ${nonOp.length === 1 ? 'it' : 'them'}, NOI would be ${usd(t12Noi + amt)} (${t12Noi ? signed(amt / t12Noi * 100) : '+0'}%).` });
  }
  // The three largest expense lines, month by month, so a creeping cost is visible.
  const varies = (m) => { const a2 = m.map((x) => Math.abs(x)), mean = sum(a2) / a2.length; return mean > 0 && (Math.max(...a2) - Math.min(...a2)) / mean > 0.05; };
  const trends = t12Lines.filter((l) => l.section === 'expense' && Array.isArray(l.monthly) && l.monthly.length >= 12 && l.monthly.every(ok))
    .filter((l) => varies(l.monthly.slice(-12)))
    .sort((a2, b2) => Math.abs(b2.total) - Math.abs(a2.total)).slice(0, 3)
    .map((l) => { const m = l.monthly.slice(-12), first = sum(m.slice(0, 3)) / 3, last = sum(m.slice(9)) / 3; return { name: l.name, m, months: months.slice(-12).map((x) => String(x || '')), change: first ? (last / first - 1) * 100 : null, total: usd(l.total) }; });
  table.forEach((r) => { r.refs = notes.map((x, k) => (x.rows.includes(r.label) ? k + 1 : 0)).filter(Boolean); });
  const maxN = Math.max(1, ...noiM.map((x) => Math.abs(x)));
  const minIdx = noiM.length ? noiM.indexOf(Math.min(...noiM)) : -1;
  const bars = noiM.map((x, i) => ({ m: String(months[i]).replace(/\s*20(\d\d)$/, ' ’$1'), v: kfmt(x), h: Math.max(4, Math.round(Math.max(0, x) / maxN * 130)) + 'px', low: i === minIdx, full: String(months[i]), inc: usd(egiM[i]), ex: usd(opexM[i]), noi: usd(x), margin: egiM[i] ? pct(x / egiM[i] * 100) : '—', door: units ? usd(x / units) : '', vs: noiM.length ? signed((x / (noiM.reduce((a2, b2) => a2 + b2, 0) / noiM.length) - 1) * 100) + '%' : '' }));

  const name = p.name || 'Your T12';
  const csv = [['T12 summary', name], ['Period', d.period_label || ''], ['Basis', basisLabel], ['Units', units || ''], []].concat(kpis.map((k) => [k.l, k.v, k.sub]))
    .concat([[], ['Line item', 'T12 total', 'Per door', '% of EGI']]).concat(table.map((r) => [r.label, r.total, r.door, r.pct]))
    .concat(hasM ? [[], ['Month', 'EGI', 'Expenses', 'NOI'], ...months.map((m, i) => [m, Math.round(egiM[i]), Math.round(opexM[i]), Math.round(noiM[i])])] : [])
    .concat(d.excluded_below_line ? [[], ['Left out (below the line)', d.excluded_below_line]] : [])
    .concat([[], ['What stands out'], ...normFlags(d.flags).map((f) => [withPage(f)])])
    .concat([[], [DISC_LINE], [TAGLINE_WEB]]);
  const checks = [];
  t12Lines.forEach((l) => {
    if (checks.length >= 3 || !Array.isArray(l.monthly) || l.monthly.length < 12 || l.monthly.some((x) => !ok(x))) return;
    const m = sum(l.monthly);
    if (Math.abs(m - l.total) > Math.max(500, 0.01 * Math.abs(l.total))) checks.push(`${l.name}: the 12 months add to ${usd(m)}, but the total column says ${usd(l.total)}. The total was used.`);
  });
  const pu = unitsFromPerUnit(d);
  if (pu && units && !near(pu, units, 0.01)) checks.push(`The statement’s per-unit figures imply ${int(pu)} units, but ${int(units)} were used. Worth confirming the unit count.`);
  const t12Missing = [!t12Lines.some((l) => Array.isArray(l.monthly) && l.monthly.filter(ok).length >= 12) && 'monthly columns', !units && 'unit count', !t12Lines.some((l) => l.kind === 'taxes') && 'real estate taxes', !t12Lines.some((l) => l.kind === 'insurance') && 'insurance'].filter(Boolean);
  return { kind: 't12', title: 'T12 X-Ray', name, address: p.address || null, uwLines: lines.map((l) => ({ name: l.name, kind: l.kind, section: l.section === 'income' ? 'income' : 'expense', total: l.total })), missing: t12Missing, trends, checks, notes, canAnn, basisLabel, egi, opex, noi, units, facts: [nm ? basisLabel : null, d.period_label, units ? int(units) + ' units' : null, p.address].filter(Boolean).join(' · '), kpis, table, bars, chartNote: noiM.length ? 'Monthly NOI ranged from ' + kfmt(Math.min(...noiM)) + ' to ' + kfmt(Math.max(...noiM)) + '. The outlined bar is the lowest month.' : '', flags: normFlags(d.flags), excluded: d.excluded_below_line || '', csv, share: name + ' · ' + kpis.slice(0, 3).map((k) => k.l + ' ' + k.v).join(' · ') };
}

export const buildView = (type, data, opts) => (type === 'location' ? buildLocation(data) : type === 'om' ? buildOm(data) : type === 'rent_roll' ? buildRentRoll(data) : buildT12(data, opts && opts.t12Basis));

// T12 vs. T3 vs. T1 side by side.
export function compareBases(d) {
  const v = ['t12', 't3', 't1'].map((b) => buildT12(d, b));
  const u = v[0].units;
  const row = (label, f) => [label, ...v.map(f)];
  return {
    head: ['', 'T12', 'T3', 'T1'],
    rows: [
      row('Effective gross income', (x) => usd(x.egi)),
      row('Operating expenses (12 months)', (x) => usd(x.opex)),
      row('Net operating income', (x) => usd(x.noi)),
      ...(u ? [row('NOI per door', (x) => usd(x.noi / u))] : []),
      row('Expense ratio', (x) => (x.egi ? pct(x.opex / x.egi * 100) : '—')),
      row('NOI vs. 12 months', (x, i) => (i === 0 ? '—' : signed((x.noi / v[0].noi - 1) * 100) + '%')),
    ],
  };
}


// ---- Location X-Ray: Census figures in 1, 3 and 5 mile rings, and what's nearby ----
export const PLACE_GROUPS = [
  ['retail', 'Major retailers'], ['grocery', 'Grocery'], ['health', 'Hospitals'], ['education', 'Colleges and universities'], ['shopping', 'Shopping centers'], ['employers', 'Major employers'],
];
export function buildLocation(d) {
  const p = d.property || {};
  const R = d.rings || [];
  const r3 = R.find((r) => r.mi === 3) || R[1] || {};
  const yr = d.acsYear || 2024;
  const vint = (yr - 4) + '–' + yr;
  const n = (v) => (ok(v) ? int(v) : '—');
  const m = (v) => (ok(v) ? usd(v) : '—');
  const pc = (v) => (ok(v) ? pct(v, 1) : '—');
  const by = (k, f) => R.map((r) => f(r[k]));
  const kpis = [
    { l: 'Population, 3 miles', v: n(r3.pop), sub: R.length === 3 ? n(R[0].pop) + ' in 1 mi · ' + n(R[2].pop) + ' in 5 mi' : '' },
    { l: 'Households, 3 miles', v: n(r3.hh), sub: ok(r3.hhSize) ? r3.hhSize.toFixed(2) + ' people per household' : '' },
    { l: 'Median household income', v: m(r3.medInc), sub: ok(r3.avgInc) ? 'average ' + m(r3.avgInc) + ', 3 miles' : '3 miles' },
    { l: 'Renter households', v: pc(r3.renterPct), sub: ok(r3.renters) ? int(r3.renters) + ' renter households, 3 miles' : '3 miles' },
    { l: 'Median gross rent', v: m(r3.medRent), sub: 'all renter households, 3 miles' },
    { l: 'Median home value', v: m(r3.medVal), sub: 'owner-occupied, 3 miles' },
  ];
  const J = d.jobs && d.jobs.rings ? d.jobs.rings : null;
  const j3 = J && (J.find((r) => r.mi === 3) || J[1]);
  kpis.push(j3 ? { l: 'Jobs, 3 miles', v: n(j3.jobs), sub: ok(r3.hh) && r3.hh ? (j3.jobs / r3.hh).toFixed(2) + ' jobs per household' : 'located in the ring' } : { l: 'Bachelor’s degree or higher', v: pc(r3.bachPct), sub: 'adults 25 and over, 3 miles' });
  kpis.push({ l: 'Unemployment rate', v: pc(r3.unempPct), sub: 'civilian labor force, 3 miles' });
  // ZIP market (Realtor.com listing data): last 6 months, newest first.
  const M = d.market && d.market.months && d.market.months.length ? d.market : null;
  const frac = (v) => (ok(v) ? (Math.abs(v) <= 1.5 ? v * 100 : v) : null);
  const mon = (ym) => { const [y, mm] = String(ym).split('-'); return new Date(Number(y), Number(mm) - 1, 1).toLocaleDateString('en-US', { month: 'short', year: 'numeric' }); };
  const zipOf = (String(p.address || '').match(/\b(\d{5})\s*$/) || [])[1] || (d.input && d.input.zip) || '';
  const market = M ? {
    zip: zipOf, source: M.source, link: M.link,
    lead: (() => { const x = M.months[0]; const py = frac(x.priceYoY), ay = frac(x.activeYoY); return [x.price ? 'Median list price ' + m(x.price) + ' in ' + mon(x.month) + (ok(py) ? ', ' + (py >= 0 ? 'up ' : 'down ') + Math.abs(py).toFixed(1) + '% from a year ago' : '') : '', x.active ? int(x.active) + ' active listings' + (ok(ay) ? ' (' + (ay >= 0 ? '+' : '−') + Math.abs(ay).toFixed(0) + '% vs. a year ago)' : '') : ''].filter(Boolean).join('. ') + '.'; })(),
    head: ['Month', 'Median list price', 'Per sq ft', 'Active listings', 'Days on market', 'With a price cut'],
    rows: M.months.slice(0, 6).map((x) => [mon(x.month), m(x.price), ok(x.ppsf) ? '$' + Math.round(x.ppsf) : '—', ok(x.active) ? int(x.active) : '—', ok(x.dom) ? String(Math.round(x.dom)) : '—', ok(frac(x.cutShare)) ? frac(x.cutShare).toFixed(0) + '%' : '—']),
  } : null;
  // Drive-time areas: the same figures as the rings, for what's reachable by car in 10, 15 and 30 minutes.
  const DV = d.drive && d.drive.areas && d.drive.areas.length ? d.drive : null;
  const drive = DV ? {
    areas: DV.areas.map((a) => ({ min: a.min, polys: a.polys })),
    mi: (d.maps && d.maps.driveMi) || (DV.reachMi ? DV.reachMi * 1.04 : 6),
    head: ['Drive time', ...DV.areas.map((a) => a.min + ' minutes')],
    rows: [
      ['Population', ...DV.areas.map((a) => n(a.pop))],
      ['Households', ...DV.areas.map((a) => n(a.hh))],
      ['Median household income', ...DV.areas.map((a) => m(a.medInc))],
      ['Average household income', ...DV.areas.map((a) => m(a.avgInc))],
      ['Renter-occupied homes', ...DV.areas.map((a) => pc(a.renterPct))],
      ['Median gross rent', ...DV.areas.map((a) => m(a.medRent))],
      ['Median home value', ...DV.areas.map((a) => m(a.medVal))],
      ...(DV.areas.some((a) => ok(a.jobs)) ? [['Jobs located here', ...DV.areas.map((a) => n(a.jobs))]] : []),
    ],
  } : null;
  const jobs = J ? {
    year: d.jobs.year,
    head: ['Within', ...J.map((r) => r.mi + (r.mi === 1 ? ' mile' : ' miles'))],
    rows: [
      ['Jobs located here', ...J.map((r) => n(r.jobs))],
      ['Jobs per household', ...J.map((r, i) => (R[i] && R[i].hh ? (r.jobs / R[i].hh).toFixed(2) : '—'))],
      ['Earning over $3,333 a month', ...J.map((r) => pc(r.highWage))],
    ],
    top: (j3 ? j3.sectors : []).filter((x) => x.n > 0).map((x) => ({ name: x.name, n: x.n, share: j3.jobs ? x.n / j3.jobs * 100 : null })),
  } : null;
  const demo = {
    head: ['Within', ...R.map((r) => r.mi + (r.mi === 1 ? ' mile' : ' miles'))],
    rows: [
      ['Population', ...by('pop', n)],
      ['Households', ...by('hh', n)],
      ['People per household', ...by('hhSize', (v) => (ok(v) ? v.toFixed(2) : '—'))],
      ['Median household income', ...by('medInc', m)],
      ['Average household income', ...by('avgInc', m)],
      ['Renter-occupied homes', ...by('renterPct', pc)],
      ['Renter households', ...by('renters', n)],
      ['Median gross rent', ...by('medRent', m)],
      ['Median home value', ...by('medVal', m)],
      ['Housing vacancy', ...by('vacancyPct', pc)],
      ['Median age', ...by('medAge', (v) => (ok(v) ? v.toFixed(1) : '—'))],
      ['Bachelor’s degree or higher', ...by('bachPct', pc)],
      ['Unemployment rate', ...by('unempPct', pc)],
    ],
  };
  // Number every place once, nearest first within each group, for the map and the lists.
  let k = 0;
  const near = d.places ? PLACE_GROUPS.map(([key, label]) => ({ key, label, items: (d.places[key] || []).map((x) => ({ ...x, n: ++k })) })).filter((g) => g.items.length) : null;
  const nearest = near && near.find((g) => g.key === 'retail');
  const facts = [p.address, 'Census ACS ' + vint + ' 5-year estimates'].filter(Boolean).join(' · ');
  const csv = [['Location snapshot', p.address || ''], ['Source', 'US Census Bureau, American Community Survey ' + vint + ' 5-year estimates; places from OpenStreetMap'], []]
    .concat([demo.head], demo.rows)
    .concat(jobs ? [[], ['Jobs (Census LEHD ' + jobs.year + ')', ...jobs.head.slice(1)], ...jobs.rows, [], ['Top industries, 3 miles', 'Jobs', 'Share']].concat(jobs.top.map((x) => [x.name, x.n, ok(x.share) ? x.share.toFixed(1) + '%' : ''])) : [])
    .concat(drive ? [[], drive.head, ...drive.rows] : [])
    .concat(market ? [[], ['Home market, ZIP ' + market.zip + ' (' + market.source + ')'], market.head, ...market.rows] : [])
    .concat(near ? [[], ['Nearby', 'Name', 'Miles', 'Address']].concat(...near.map((g) => g.items.map((x) => [g.label, x.name, x.mi, x.addr || '']))) : [])
    .concat([[], [DISC_LINE], [TAGLINE_WEB]]);
  return {
    // A street-address title gets its ZIP: "4400 N Scottsdale Rd, 85251".
    kind: 'location', title: 'Location X-Ray', name: (() => { const nm = p.name || p.address || 'Location'; const zip = (String(p.address || '').match(/\b(\d{5})\s*$/) || [])[1]; return zip && /^\d/.test(nm) && !nm.includes(zip) ? nm + ', ' + zip : nm; })(), address: p.address || null, place: d.place || null, facts, kpis, demo, drive, jobs, market, near, point: d.point, acsYear: yr, vint, maps: d.maps || null,
    nearestRetail: nearest ? nearest.items[0] : null, missing: [], csv,
  };
}

// The Closer Look flags a report shows: unusual headline figures, table rows with notes, and what stands out.
// "to" is the id of the tile or row on the page, so the Closer Look panel can jump to it.
export const lookSlug = (x) => String(x || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
export function lookItems(view) {
  if (!view) return [];
  const out = [];
  (view.kpis || []).forEach((k) => { if (k && k.tone === 'warn') out.push({ t: k.l, w: k.why || '', to: 'kpi-' + lookSlug(k.l) }); });
  const rows = (list, notes, key) => (Array.isArray(list) ? list : []).forEach((r) => {
    if (!r || !r.refs || !r.refs.length) return;
    out.push({ t: String(r[key] || ''), w: r.refs.map((n) => (notes && notes[n - 1] && notes[n - 1].text) || '').filter(Boolean).join(' '), to: 'row-' + lookSlug(r[key]) });
  });
  rows(view.table, view.notes, 'label'); rows(view.compare, view.notes, 'label'); rows(view.mix, view.mixNotes, 'name');
  // A "what stands out" line about a row that's already flagged (same first word) isn't counted twice.
  const first = (x) => String(x || '').toLowerCase().match(/[a-z]+/)?.[0] || '';
  const flaggedRows = new Set(out.filter((x) => x.to && x.to.startsWith('row-')).map((x) => first(x.t)));
  (view.flags || []).forEach((f) => { if (f && f.text && !flaggedRows.has(first(f.text))) out.push({ t: '', w: f.text, p: f.page || null }); });
  return out.map((x) => ({ ...x, t: x.t.slice(0, 60), w: x.w.slice(0, 220) }));
}
export const lookCount = (view) => lookItems(view).length;

// "What's missing": what this document doesn't give you, and what to ask for next, as the start of an underwrite.
// Only absences. Figures that are present but look off belong to Questions to ask, Figures to confirm and Closer Look,
// so anything those already raise is left out here.

const ok = (v) => v !== null && v !== undefined && v !== '' && !(typeof v === 'number' && !isFinite(v));
const has = (v) => (Array.isArray(v) ? v.length > 0 : ok(v));
const pos = (v) => ok(v) && Number(v) > 0;

// Each item: what's missing, why it matters for the underwrite, and words that mean another section already covers it.
const item = (label, why, keys) => ({ label, why, keys: keys || [] });

function omMissing(d) {
  const p = d.property || {};
  const ac = d.actual || {};
  const pf = d.broker_pro_forma || {};
  const mix = Array.isArray(d.unit_mix) ? d.unit_mix : [];
  const out = [];
  if (!pos(d.asking_price)) out.push(item('Asking price', 'Unpriced. Ask the broker for price guidance before you size the deal.', ['price guidance', 'unpriced', 'asking price']));
  if (!pos(p.units)) out.push(item('Unit count', 'Every per-door figure depends on it.', ['unit count']));
  if (!has(mix) && !p.unit_mix) out.push(item('Unit mix', 'Needed to check rents by floor plan.', ['unit mix']));
  else if (mix.length && !mix.some((m) => pos(m.in_place_rent))) out.push(item('In-place rents by floor plan', 'Only market or pro forma rents are shown.', ['in-place rent']));
  if (!pos(ac.noi_annual)) out.push(item('Actual operating numbers', 'The OM shows only the broker’s pro forma. Get the T12 behind it.', ['actual noi', 't12', 'trailing']));
  if (!pos(pf.noi_annual)) out.push(item('Broker pro forma', 'No forward-looking NOI to compare against actuals.', ['pro forma']));
  if (!(pos(ac.occupancy_pct))) out.push(item('Current occupancy', 'Get it from a dated rent roll.', ['occupancy']));
  if (!pos(ac.real_estate_taxes_annual) && !pos(pf.real_estate_taxes_annual)) out.push(item('Real estate taxes', 'Taxes usually reset after a sale. Get the current bill and assessed value.', ['tax']));
  if (!pos(p.year_built)) out.push(item('Year built', 'Drives capex and insurance assumptions.', ['year built', 'vintage']));
  if (!pos(p.rentable_sf) && !(d.details && pos(d.details.avg_unit_sf))) out.push(item('Square footage', 'Needed for rent per square foot.', ['square f']));
  const det = d.details || {};
  if (!has(det.renovations)) out.push(item('Renovation history', 'How many units are done, at what cost, and the rent premium they earn.', ['renovat', 'upgrade', 'premium']));
  if (!has(det.utilities)) out.push(item('Utility billing', 'Who pays which utilities, and whether there’s RUBS or submetering.', ['utilit', 'rubs']));
  if (!has(d.financing)) out.push(item('Financing terms', 'Whether there’s assumable debt or it’s offered free and clear.', ['financ', 'assum', 'loan']));
  if (!has(d.offers_due)) out.push(item('Offer date', 'No call-for-offers date is listed.', ['offers due', 'call for offers']));
  return out;
}

function rrMissing(d) {
  const plans = Array.isArray(d.floor_plans) ? d.floor_plans : [];
  const out = [];
  if (!has(d.as_of)) out.push(item('As-of date', 'Without it you can’t tell how current the occupancy is.', ['as-of', 'as of date']));
  if (!plans.some((f) => pos(f.avg_in_place_rent))) out.push(item('In-place rents', 'The basis for current income.', ['in-place rent']));
  if (!plans.some((f) => pos(f.avg_market_rent))) out.push(item('Market rents', 'Needed to size loss to lease and upside.', ['market rent', 'loss to lease']));
  if (!plans.some((f) => pos(f.avg_sf))) out.push(item('Unit square footage', 'Needed for rent per square foot.', ['square f']));
  if (!has(d.lease_expirations)) out.push(item('Lease end dates', 'Needed to see rollover risk over the next year.', ['lease end', 'expiration', 'rollover']));
  if (!has(d.recent_leases)) out.push(item('Recent leases', 'The best read on where rents are moving.', ['recent lease', 'trade-out', 'new lease']));
  if (!ok(d.balances_owed_total)) out.push(item('Balances owed', 'Needed to judge delinquency and collections.', ['delinquen', 'balance', 'collection']));
  const vs = d.vacancy_status || {};
  if (!Object.values(vs).some(ok)) out.push(item('Unit status', 'Vacant, on notice and pre-leased counts aren’t shown.', ['vacant', 'notice', 'pre-leas']));
  return out;
}

const T12_LINES = [
  ['payroll', 'Payroll', 'Usually the largest controllable expense.', ['payroll', 'salar', 'staff']],
  ['repairs', 'Repairs and maintenance', 'Needed to judge how the property has been kept up.', ['repair', 'maintenance']],
  ['turnover', 'Turnover or make-ready', 'Needed to judge the cost of each move-out.', ['turnover', 'make-ready', 'make ready']],
  ['utilities', 'Utilities', 'Check whether the owner pays and whether it’s billed back.', ['utilit']],
  ['management', 'Management fee', 'Underwrite one even if the seller self-manages.', ['management fee', 'management']],
  ['vacancy', 'Vacancy loss', 'Needed to see the gap between potential and collected rent.', ['vacancy']],
  ['concessions', 'Concessions', 'Free rent can hide a weaker rent level.', ['concession', 'free rent']],
  ['bad_debt', 'Bad debt', 'Needed to judge collections.', ['bad debt', 'write-off', 'delinquen']],
  ['other_income', 'Other income', 'Fees, RUBS and parking often add up.', ['other income', 'fee income']],
];

function t12Missing(d) {
  const lines = Array.isArray(d.lines) ? d.lines : [];
  const months = Array.isArray(d.months) ? d.months : [];
  const out = [];
  if (months.length && months.length < 12) out.push(item('A full 12 months', 'Only ' + months.length + ' month' + (months.length === 1 ? '' : 's') + ' are shown, so the annual figures are run-rated.', ['annualiz', 'run-rate', 'months']));
  if (!has(d.period_label) && !months.length) out.push(item('The period covered', 'No dates, so you can’t tell how current it is.', ['period']));
  if (lines.length >= 5) {
    const kinds = new Set(lines.map((l) => l.kind));
    // Taxes and insurance are already raised in Closer Look when they're missing.
    T12_LINES.forEach(([k, label, why, keys]) => { if (!kinds.has(k)) out.push(item(label, 'No line for it. ' + why, keys)); });
  }
  return out;
}

// Never part of a location report; what you'd still research to underwrite the site.
const LOCATION_GAPS = [
  item('Rent comps', 'Nearby communities and their rents, to test the rents in the deal.', ['comp']),
  item('New supply', 'Projects under construction or planned nearby.', ['supply', 'pipeline']),
  item('Property tax rate', 'The local rate and how a sale price would be assessed.', ['tax']),
  item('Insurance costs', 'Premiums for the area, especially with any flood or storm exposure.', ['insurance']),
];

// What to ask for next, by report: the usual documents an underwrite needs that this report doesn't replace.
const NEXT = {
  om: ['Current rent roll', 'Trailing 12-month operating statement (T12)', 'Real estate tax bill', 'Insurance premium and loss runs', 'Capital expenditure history'],
  rent_roll: ['Trailing 12-month operating statement (T12)', 'Concession and specials schedule', 'Lease file sample for an audit'],
  t12: ['Current rent roll', 'Real estate tax bill', 'Insurance premium and loss runs', 'Service contracts', 'Utility bills'],
  location: [],
};

const DOC = { om: 'OM', rent_roll: 'rent roll', t12: 'T12', location: 'location report' };

// Returns { doc, items, next } with anything other sections already raise filtered out.
export function whatsMissing(kind, data, coveredText) {
  if (!data || !DOC[kind]) return null;
  const items = kind === 'om' ? omMissing(data) : kind === 'rent_roll' ? rrMissing(data) : kind === 't12' ? t12Missing(data) : LOCATION_GAPS;
  const covered = String(coveredText || '').toLowerCase();
  const fresh = items.filter((x) => !x.keys.some((k) => covered.includes(k)));
  return { doc: DOC[kind], items: fresh, next: NEXT[kind] || [] };
}

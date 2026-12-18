// Model inputs: the deal's key numbers in a fixed layout that never changes from deal to deal, so people can
// link their own Excel model to it once (by cell or by name) and reuse it on every deal.
// parts: [{ type: 'om' | 'rent_roll' | 't12' | 'location', data }]. Missing numbers are left blank.

const ok = (x) => typeof x === 'number' && Number.isFinite(x);
const num = (x) => (ok(x) ? x : null);
const sum = (a) => a.reduce((s, x) => s + (ok(x) ? x : 0), 0);

// T12 line kinds, in the order a model usually wants them. Losses are shown as negative numbers.
export const T12_ROWS = [
  ['gpr', 'Gross potential rent', 'pd_gpr'],
  ['loss_to_lease', 'Loss to lease', 'pd_loss_to_lease'],
  ['vacancy', 'Vacancy', 'pd_vacancy'],
  ['concessions', 'Concessions', 'pd_concessions'],
  ['bad_debt', 'Bad debt', 'pd_bad_debt'],
  ['other_income', 'Other income', 'pd_other_income'],
  ['EGI', 'Effective gross income', 'pd_egi'],
  ['taxes', 'Real estate taxes', 'pd_taxes'],
  ['insurance', 'Insurance', 'pd_insurance'],
  ['payroll', 'Payroll', 'pd_payroll'],
  ['repairs', 'Repairs & maintenance', 'pd_repairs'],
  ['turnover', 'Turnover / make-ready', 'pd_turnover'],
  ['utilities', 'Utilities', 'pd_utilities'],
  ['management', 'Management fee', 'pd_management'],
  ['admin_marketing', 'Admin & marketing', 'pd_admin_marketing'],
  ['contract_services', 'Contract services', 'pd_contract_services'],
  ['other_expense', 'Other expenses', 'pd_other_expense'],
  ['OPEX', 'Total operating expenses', 'pd_opex'],
  ['NOI', 'Net operating income', 'pd_noi'],
];

// Signed T12 totals by kind (income positive, losses negative, expenses positive), annual and monthly.
function t12Kinds(d) {
  const lines = (d.lines || []).filter((l) => l && ok(l.total));
  const months = Array.isArray(d.months) ? d.months.slice(0, 12).map((m) => String(m || '')) : [];
  const hasM = months.length >= 3 && lines.every((l) => Array.isArray(l.monthly) && l.monthly.length === months.length);
  const loss = new Set(['loss_to_lease', 'vacancy', 'concessions', 'bad_debt']);
  const sign = (l, x) => (l.section === 'income' && loss.has(l.kind) ? -Math.abs(x) : x);
  const by = {}, byM = {};
  lines.forEach((l) => {
    const k = l.section === 'income' ? (l.kind === 'gpr' || loss.has(l.kind) ? l.kind : 'other_income') : (T12_ROWS.some((r) => r[0] === l.kind) && !['gpr', 'other_income', ...loss].includes(l.kind) ? l.kind : 'other_expense');
    by[k] = (by[k] || 0) + sign(l, l.total);
    if (hasM) { byM[k] = byM[k] || months.map(() => 0); l.monthly.forEach((x, i) => { byM[k][i] += ok(x) ? sign(l, x) : 0; }); }
  });
  const inc = ['gpr', 'loss_to_lease', 'vacancy', 'concessions', 'bad_debt', 'other_income'];
  const exp = T12_ROWS.map((r) => r[0]).filter((k) => !inc.includes(k) && k === k.toLowerCase());
  const tot = (keys, src) => sum(keys.map((k) => src[k] || 0));
  by.EGI = tot(inc, by); by.OPEX = tot(exp, by); by.NOI = by.EGI - by.OPEX;
  if (hasM) {
    const m = (keys) => months.map((_, i) => sum(keys.map((k) => (byM[k] ? byM[k][i] : 0))));
    byM.EGI = m(inc); byM.OPEX = m(exp); byM.NOI = byM.EGI.map((x, i) => x - byM.OPEX[i]);
  }
  return { by, byM: hasM ? byM : null, months: hasM ? months : [], period: d.period_label || '' };
}

// The fixed Inputs layout: [section, label, value, format, name]. Formats: 'usd', 'usd2', 'pct', 'int', 'text'.
export function modelInputs(parts) {
  const of = (t) => (parts.find((p) => p.type === t) || {}).data || null;
  const om = of('om'), rr = of('rent_roll'), t12 = of('t12');
  const prop = (om && om.property) || (rr && rr.property) || (t12 && t12.property) || {};
  const units = num(prop.units) || (rr ? sum((rr.floor_plans || []).map((f) => f.units)) || null : null);
  const rows = [];
  const add = (sec, label, v, fmt, name) => rows.push([sec, label, v == null || v === '' ? null : v, fmt, name]);

  add('Property', 'Property name', prop.name || '', 'text', 'pd_name');
  add('Property', 'Address', prop.address || '', 'text', 'pd_address');
  add('Property', 'Units', units, 'int', 'pd_units');
  add('Property', 'Year built', num(prop.year_built), 'int', 'pd_year_built');
  add('Property', 'Rentable SF', num(prop.rentable_sf), 'int', 'pd_rentable_sf');

  const pf = (om && om.broker_pro_forma) || {}, ac = (om && om.actual) || {};
  const price = om ? num(om.asking_price) : null;
  add('Offering (OM)', 'Asking price', price, 'usd', 'pd_price');
  add('Offering (OM)', 'Price per door', price && units ? price / units : null, 'usd', 'pd_price_per_door');
  add('Offering (OM)', 'Broker pro forma NOI', num(pf.noi_annual), 'usd', 'pd_pf_noi');
  add('Offering (OM)', 'Broker cap rate', price && ok(pf.noi_annual) ? pf.noi_annual / price : null, 'pct', 'pd_pf_cap');
  add('Offering (OM)', 'Actual NOI (per OM)', num(ac.noi_annual), 'usd', 'pd_om_actual_noi');
  add('Offering (OM)', 'Pro forma avg rent / month', num(pf.avg_rent_monthly), 'usd', 'pd_pf_rent');
  add('Offering (OM)', 'Pro forma occupancy', ok(pf.occupancy_pct) ? pf.occupancy_pct / 100 : null, 'pct', 'pd_pf_occ');

  const plans = rr ? (rr.floor_plans || []).filter((f) => f && ok(f.units)) : [];
  const occ = sum(plans.map((f) => Math.min(f.occupied || 0, f.units)));
  const rrUnits = sum(plans.map((f) => f.units));
  const ipN = plans.filter((f) => ok(f.avg_in_place_rent)), mkN = plans.filter((f) => ok(f.avg_market_rent));
  const ipAvg = ipN.length ? sum(ipN.map((f) => f.avg_in_place_rent * Math.min(f.occupied || 0, f.units))) / Math.max(1, sum(ipN.map((f) => Math.min(f.occupied || 0, f.units)))) : null;
  const mkAvg = mkN.length ? sum(mkN.map((f) => f.avg_market_rent * f.units)) / Math.max(1, sum(mkN.map((f) => f.units))) : null;
  add('Rent roll', 'As of', rr ? rr.as_of || '' : '', 'text', 'pd_rr_as_of');
  add('Rent roll', 'Occupied units', rr ? occ : null, 'int', 'pd_occupied');
  add('Rent roll', 'Physical occupancy', rr && rrUnits ? occ / rrUnits : null, 'pct', 'pd_occupancy');
  add('Rent roll', 'Avg in-place rent / month', ipAvg, 'usd', 'pd_inplace_rent');
  add('Rent roll', 'Avg market rent / month', mkAvg, 'usd', 'pd_market_rent');
  add('Rent roll', 'Loss to lease', ipAvg && mkAvg ? (mkAvg - ipAvg) / mkAvg : null, 'pct', 'pd_ltl');
  add('Rent roll', 'Balances owed', rr ? num(rr.balances_owed_total) : null, 'usd', 'pd_balances');

  const k = t12 ? t12Kinds(t12) : null;
  add('T12 (annual)', 'Period', k ? k.period : '', 'text', 'pd_t12_period');
  T12_ROWS.forEach(([kind, label, name]) => add('T12 (annual)', label, k && (k.by[kind] != null) ? k.by[kind] : null, 'usd', name));
  add('T12 (annual)', 'Expense ratio', k && k.by.EGI ? k.by.OPEX / k.by.EGI : null, 'pct', 'pd_expense_ratio');
  add('T12 (annual)', 'Cap rate on T12 NOI', k && price ? k.by.NOI / price : null, 'pct', 'pd_t12_cap');

  return {
    rows,
    plans: plans.map((f) => [f.name || '', num(f.units), num(f.occupied), num(f.avg_sf), num(f.avg_in_place_rent), num(f.avg_market_rent)]),
    t12: k && k.byM ? { months: k.months, rows: T12_ROWS.map(([kind, label]) => [label, ...(k.byM[kind] || k.months.map(() => 0)), k.by[kind] || 0]) } : null,
  };
}

// Tab-separated text of the Inputs, for pasting straight into a spreadsheet.
export function inputsTsv(parts) {
  const { rows } = modelInputs(parts);
  const fmt = (v, f) => (v == null ? '' : f === 'pct' ? (Math.round(v * 10000) / 100) + '%' : f === 'usd' ? Math.round(v) : v);
  return rows.map(([sec, label, v, f]) => [sec, label, fmt(v, f)].join('\t')).join('\n');
}

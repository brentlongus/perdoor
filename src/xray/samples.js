// Made-up sample documents (Sample Gardens Apartments), in the same shape the AI returns.
// Used for "See a full sample" so people can see the output before uploading anything.
const prop = { name: 'Sample Gardens Apartments', address: 'Phoenix, AZ', units: 120, rentable_sf: 106600, year_built: 1998, unit_mix: '48 one-bed · 56 two-bed · 16 three-bed' };

export const SAMPLE_OM = {
  property: prop,
  asking_price: 24000000,
  offers_due: 'Dec 12, 2026',
  broker_pro_forma: { avg_rent_monthly: 1825, occupancy_pct: 95.0, other_income_per_unit_monthly: 95, opex_per_unit_annual: 7900, real_estate_taxes_annual: 260000, noi_annual: 1500000 },
  actual: { avg_rent_monthly: 1648, occupancy_pct: 93.3, other_income_per_unit_monthly: 75, opex_per_unit_annual: 8591, real_estate_taxes_annual: 260000, noi_annual: 1367301 },
  actual_basis: 'T12 ending Oct 2026',
  questions: [
    { tag: 'RENTS', text: 'The pro forma rent is 10.7% above in-place, but loss to lease on the rent roll is only about 4.8%. The rest depends on renovation premiums. Ask for the renovation budget, the units done so far and the premiums they achieved.' },
    { tag: 'EXPENSES', text: 'Pro forma expenses are 8.0% below the T12, mostly in payroll and repairs. Ask what is being cut and whether it is realistic for a 1998 property.' },
    { tag: 'TAXES', text: 'Taxes are carried at the current bill. A sale at $24,000,000 may trigger a reassessment. Check local rules and rerun NOI with a post-sale tax estimate.' },
    { tag: 'PRICING', text: 'On actual T12 NOI the price is a 5.70% cap, not 6.25%. Holding the broker’s cap on actual NOI implies about $21,876,816.' },
  ],
};

export const SAMPLE_RENT_ROLL = {
  property: prop,
  as_of: '2026-11-01',
  floor_plans: [
    { name: '1 BR / 1 BA', units: 48, occupied: 45, avg_sf: 680, avg_in_place_rent: 1412, avg_market_rent: 1475 },
    { name: '2 BR / 2 BA', units: 56, occupied: 52, avg_sf: 975, avg_in_place_rent: 1735, avg_market_rent: 1825 },
    { name: '3 BR / 2 BA', units: 16, occupied: 15, avg_sf: 1210, avg_in_place_rent: 2058, avg_market_rent: 2175 },
  ],
  lease_expirations: [9, 11, 8, 10, 12, 9, 7, 10, 11, 8, 9, 8].map((count, i) => ({ month: (i === 0 ? '2026-12' : '2027-' + String(i).padStart(2, '0')), count })),
  month_to_month: 4,
  balances_owed_total: 14320,
  units_with_balance: 9,
  flags: [
    '28 leases expire in the next 90 days, about 25% of occupied units. Ask about the renewal plan and the rents being offered.',
    'Two-bed in-place rents sit about $90 under market, the widest gap of the three plans.',
    '$14,320 is owed across 9 units. Ask for an aged receivables report before closing.',
  ],
};

const MONTHS = ['Nov 2025', 'Dec 2025', 'Jan 2026', 'Feb 2026', 'Mar 2026', 'Apr 2026', 'May 2026', 'Jun 2026', 'Jul 2026', 'Aug 2026', 'Sep 2026', 'Oct 2026'];
const spread = (total, trend = 0, spike) => { const w = MONTHS.map((_, i) => 1 + trend * (i - 5.5)); const ws = w.reduce((a, b) => a + b, 0); const base = spike ? total - spike.amt : total; return w.map((x, i) => Math.round(base * x / ws) + (spike && i === spike.at ? spike.amt : 0)); };
const L = (name, section, kind, total, opts = {}) => ({ name, section, kind, total, monthly: spread(total, opts.trend || 0, opts.spike) });

export const SAMPLE_T12 = {
  property: prop,
  period_label: 'Nov 2025 – Oct 2026',
  months: MONTHS,
  lines: [
    L('Gross potential rent', 'income', 'gpr', 2484000, { trend: 0.0055 }),
    L('Vacancy loss', 'income', 'vacancy', -149040),
    L('Concessions', 'income', 'concessions', -24840),
    L('Bad debt', 'income', 'bad_debt', -19872),
    L('Other income (RUBS, fees)', 'income', 'other_income', 108000, { trend: 0.0055 }),
    L('Real estate taxes', 'expense', 'taxes', 260000),
    L('Insurance', 'expense', 'insurance', 145000),
    L('Payroll', 'expense', 'payroll', 210000),
    L('Repairs & maintenance', 'expense', 'repairs', 96000, { spike: { at: 8, amt: 24000 } }),
    L('Turnover / make-ready', 'expense', 'turnover', 48000),
    L('Utilities', 'expense', 'utilities', 120000),
    L('Management fee', 'expense', 'management', 72247),
    L('Admin & marketing', 'expense', 'admin_marketing', 38000),
    L('Contract services', 'expense', 'contract_services', 42000),
  ],
  flags: [
    'Repairs jumped by about $24,000 in July, which looks like a one-time item. Ask the seller whether it recurs before you underwrite it.',
    'Income rose through the year, so the last three months annualized run ahead of the T12.',
    'Vacancy, concessions and bad debt together cost $193,752, or 7.8% of gross potential rent.',
    'Management fee is 3.0% of effective gross income.',
  ],
};

export const SAMPLES = { om: SAMPLE_OM, rent_roll: SAMPLE_RENT_ROLL, t12: SAMPLE_T12 };

// A made-up unit list matching the sample rent roll, for "Every unit in the download" on the sample.
export function sampleUnits() {
  const out = [];
  let n = 101;
  SAMPLE_RENT_ROLL.floor_plans.forEach((f, pi) => {
    for (let i = 0; i < f.units; i++) {
      const vacant = i >= f.occupied;
      const month = String(1 + ((i * 7 + pi) % 12)).padStart(2, '0');
      out.push({ u: String(n++), p: f.name, sf: f.avg_sf, s: vacant ? 'vacant' : 'occupied', r: vacant ? null : f.avg_in_place_rent + ((i % 5) - 2) * 15, m: f.avg_market_rent, e: vacant ? null : '2027-' + month + '-01', b: !vacant && i % 13 === 4 ? 1591 : 0 });
    }
  });
  return out;
}

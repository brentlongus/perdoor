// Made-up sample documents (Sample Gardens Apartments), in the same shape the AI returns.
// Used for "See a full sample" so people can see the output before uploading anything.
const prop = { name: 'Sample Gardens Apartments', address: '2401 Sample Ave, Phoenix, AZ 85029', units: 120, rentable_sf: 106600, year_built: 1998, unit_mix: '48 one-bed · 56 two-bed · 16 three-bed' };

export const SAMPLE_OM = {
  property: prop,
  asking_price: 24000000,
  offers_due: 'Dec 12, 2026',
  summary: 'Sample Gardens is a 120-unit, 1998-vintage garden-style community in North Phoenix, offered at $24,000,000 ($200,000 per unit). The broker positions it as a light value-add: 78 units remain unrenovated, and the OM projects $150 to $175 monthly premiums from interior upgrades. In-place rents are about 4.8% below market, and the property is offered free and clear.',
  highlights: [
    '78 of 120 units are unrenovated; renovated units have achieved about $160 per month premiums.',
    'In-place rents average $1,648, about 4.8% below market.',
    'Within 3 miles of TSMC’s Phoenix campus and the I-17 employment corridor.',
    'Phoenix job growth of 2.4% over the past year, per the OM.',
    'No new multifamily supply under construction within 1 mile.',
  ],
  details: {
    product: 'Garden-style',
    buildings: '10 two- and three-story buildings',
    site: '6.2 acres',
    avg_unit_sf: 888,
    parking: '204 spaces (1.7 per unit), 36 covered',
    utilities: 'Separately metered electric; RUBS for water, sewer and trash',
    renovations: '42 of 120 units renovated since 2023',
    amenities: ['Resort-style pool', 'Fitness center', 'Clubhouse', 'Dog park', 'In-unit washer/dryer in 2- and 3-beds', 'Covered parking'],
  },
  location: {
    submarket: 'North Phoenix / Deer Valley',
    points: [
      'About 3 miles to TSMC’s Phoenix fab campus (OM cites 6,000+ planned jobs).',
      'Two miles to I-17 with direct access to downtown Phoenix.',
      'Average household income of $88,000 within 3 miles, per the OM.',
      'Submarket occupancy of 93.8% and 3.1% trailing rent growth, per the OM.',
    ],
  },
  unit_mix: [
    { name: 'A1', beds: 1, baths: 1, units: 48, sf: 680, in_place_rent: 1412, market_rent: 1575 },
    { name: 'B1', beds: 2, baths: 2, units: 56, sf: 975, in_place_rent: 1735, market_rent: 1925 },
    { name: 'C1', beds: 3, baths: 2, units: 16, sf: 1210, in_place_rent: 2058, market_rent: 2275 },
  ],
  demographics: {
    radii: ['1 mile', '3 miles', '5 miles'],
    rows: [
      { label: 'Population', values: ['14,820', '118,450', '312,600'] },
      { label: 'Projected growth (5 yr)', values: ['6.1%', '5.4%', '4.8%'] },
      { label: 'Households', values: ['5,940', '45,210', '118,900'] },
      { label: 'Median household income', values: ['$72,400', '$81,900', '$86,300'] },
      { label: 'Average household income', values: ['$88,100', '$98,700', '$104,200'] },
      { label: 'Median age', values: ['33.8', '35.2', '36.4'] },
      { label: 'Renter-occupied housing', values: ['52.3%', '41.7%', '38.9%'] },
      { label: 'Median home value', values: ['$356,000', '$412,000', '$438,000'] },
    ],
    source: 'Esri, 2026; made-up sample figures',
  },
  business_plan: 'Complete interior renovations on the remaining 78 units (new flooring, cabinets, fixtures and appliances) at about $14,500 per unit, targeting $150 to $175 monthly premiums, and add smart-home packages and package lockers for added fee income.',
  financing: 'Offered free and clear.',
  broker: 'Example Realty Advisors',
  contacts: [
    { name: 'Jordan Sample', title: 'Senior Managing Director', phone: '(602) 555-0142', email: 'jordan@example.com' },
    { name: 'Casey Example', title: 'Director', phone: '(602) 555-0187', email: 'casey@example.com' },
  ],
  broker_pro_forma: { avg_rent_monthly: 1825, occupancy_pct: 95.0, other_income_per_unit_monthly: 95, opex_per_unit_annual: 7900, real_estate_taxes_annual: 260000, noi_annual: 1500000 },
  actual: { avg_rent_monthly: 1648, occupancy_pct: 93.3, other_income_per_unit_monthly: 75, opex_per_unit_annual: 8591, real_estate_taxes_annual: 260000, noi_annual: 1367301 },
  actual_basis: 'T12 ending Oct 2026',
  questions: [
    { tag: 'CAPEX', text: 'The OM cites $160 renovation premiums but gives no renovation budget or scope for the remaining 78 units. Worth exploring the cost per unit and timeline behind the premium.', page: 18 },
    { tag: 'INSURANCE', text: 'Insurance is carried at $145,000 ($1,208 per door) with no renewal date or loss history. Worth exploring whether the premium is due to reset after a sale.', page: 24 },
    { tag: 'OCCUPANCY', text: 'The OM cites 93.8% submarket occupancy but shows no rent comps for the renovated units. Comps for renovated product would help test the pro forma rents.', page: 31 },
    { tag: 'OTHER', text: 'Smart-home packages and package lockers are part of the business plan, but no install cost or adoption rate is given.', page: 18 },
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
  recent_leases: [
    { name: '1 BR / 1 BA', count: 9, avg_rent: 1489 },
    { name: '2 BR / 2 BA', count: 11, avg_rent: 1808 },
    { name: '3 BR / 2 BA', count: 3, avg_rent: 2140 },
  ],
  vacancy_status: { vacant_ready: 3, vacant_not_ready: 5, notice: 6, preleased: 4 },
  balance_aging: { d0_30: 8120, d31_60: 3650, d61_plus: 2550 },
  balances_owed_total: 14320,
  units_with_balance: 9,
  flags: [
    { text: '28 leases expire in the next 90 days, about 25% of occupied units. The renewal plan and rents being offered may be worth exploring.', page: 4 },
    { text: 'Two-bed in-place rents sit about $90 under market, the widest gap of the three plans.', page: 2 },
    { text: '$14,320 is owed across 9 units. An aged receivables report would show how much is collectible.', page: 6 },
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
    { text: 'Repairs jumped by about $24,000 in July, which may be a one-time item. Worth exploring whether it recurs.', page: 2 },
    { text: 'Income rose through the year, so the last three months annualized run ahead of the T12.', page: 1 },
    { text: 'Vacancy, concessions and bad debt together cost $193,752, or 7.8% of gross potential rent.', page: 1 },
    { text: 'Management fee is 3.0% of effective gross income.', page: 2 },
  ],
};

// A made-up location snapshot (figures and places are illustrative, not real).
export const SAMPLE_LOCATION = {"property": {"name": "Sample Gardens Apartments", "address": "2401 Sample Ave, Phoenix, AZ 85029"}, "input": {"street": "2401 Sample Ave", "zip": "85029"}, "point": {"lat": 33.5806, "lng": -112.112}, "acsYear": 2024, "market": {"source": "Realtor.com® Economic Research", "link": "https://www.realtor.com/research/data/", "months": [{"month": "2026-11", "price": 429900, "ppsf": 268, "active": 214, "dom": 52, "cutShare": 0.21, "priceYoY": -0.018, "activeYoY": 0.12}, {"month": "2026-10", "price": 434500, "ppsf": 270, "active": 206, "dom": 47, "cutShare": 0.19}, {"month": "2026-09", "price": 437000, "ppsf": 271, "active": 198, "dom": 44, "cutShare": 0.2}, {"month": "2026-08", "price": 439900, "ppsf": 272, "active": 191, "dom": 43, "cutShare": 0.18}, {"month": "2026-07", "price": 444000, "ppsf": 274, "active": 187, "dom": 41, "cutShare": 0.17}, {"month": "2026-06", "price": 449000, "ppsf": 275, "active": 182, "dom": 38, "cutShare": 0.16}]}, "flood": {"mapped": true, "zone": "X", "subtype": "area of minimal flood hazard", "sfha": false, "bfe": null, "panel": "04013C1745L", "effective": "2013-10-16"}, "jobs": {"year": 2023, "rings": [{"mi": 1, "jobs": 9840, "highWage": 41.2, "sectors": []}, {"mi": 3, "jobs": 96350, "highWage": 52.8, "sectors": [{"name": "Health care and social assistance", "n": 17420}, {"name": "Retail trade", "n": 12610}, {"name": "Hotels and food service", "n": 10980}, {"name": "Administrative and support services", "n": 9230}, {"name": "Professional and technical services", "n": 7840}, {"name": "Education", "n": 7120}]}, {"mi": 5, "jobs": 241700, "highWage": 56.9, "sectors": []}]}, "asOf": "2026-12-15", "sample": true, "rings": [{"mi": 1, "groups": 14, "pop": 16240, "hh": 6180, "hhSize": 2.63, "medInc": 58400, "avgInc": 74900, "renterPct": 54.2, "ownerPct": 45.8, "renters": 3350, "vacancyPct": 6.1, "units": 6580, "medVal": 318000, "medRent": 1385, "medAge": 32.6, "bachPct": 21.4, "unempPct": 4.6}, {"mi": 3, "groups": 118, "pop": 142600, "hh": 52900, "hhSize": 2.7, "medInc": 66800, "avgInc": 86200, "renterPct": 46.8, "ownerPct": 53.2, "renters": 24760, "vacancyPct": 5.4, "units": 55920, "medVal": 352000, "medRent": 1442, "medAge": 34.1, "bachPct": 26.9, "unempPct": 4.2}, {"mi": 5, "groups": 296, "pop": 371900, "hh": 139800, "hhSize": 2.66, "medInc": 71500, "avgInc": 92400, "renterPct": 42.1, "ownerPct": 57.9, "renters": 58860, "vacancyPct": 5.2, "units": 147450, "medVal": 381000, "medRent": 1478, "medAge": 35.3, "bachPct": 29.8, "unempPct": 3.9}], "places": {"retail": [{"name": "Target", "mi": 1.3, "lat": 33.595033, "lng": -112.097499, "addr": "Sample Blvd"}, {"name": "Walmart", "mi": 1.9, "lat": 33.554724, "lng": -112.123277, "addr": ""}, {"name": "The Home Depot", "mi": 2.4, "lat": 33.568704, "lng": -112.072864, "addr": ""}, {"name": "Costco", "mi": 3.8, "lat": 33.608136, "lng": -112.169108, "addr": ""}, {"name": "Lowe’s", "mi": 4.1, "lat": 33.524763, "lng": -112.087666, "addr": ""}, {"name": "Best Buy", "mi": 4.6, "lat": 33.643246, "lng": -112.084698, "addr": ""}, {"name": "Sam’s Club", "mi": 6.2, "lat": 33.549868, "lng": -112.213102, "addr": ""}], "grocery": [{"name": "Fry’s Food", "mi": 0.6, "lat": 33.583574, "lng": -112.102216, "addr": "Peoria Ave"}, {"name": "Safeway", "mi": 1.1, "lat": 33.575148, "lng": -112.129937, "addr": ""}, {"name": "Sprouts Farmers Market", "mi": 1.7, "lat": 33.604863, "lng": -112.106877, "addr": ""}, {"name": "Trader Joe’s", "mi": 2.9, "lat": 33.576937, "lng": -112.061867, "addr": ""}, {"name": "Whole Foods Market", "mi": 4.4, "lat": 33.539611, "lng": -112.053509, "addr": ""}], "health": [{"name": "Sample Medical Center", "mi": 1.6, "lat": 33.600682, "lng": -112.125883, "addr": ""}, {"name": "North Valley Hospital", "mi": 3.4, "lat": 33.531325, "lng": -112.112, "addr": ""}], "education": [{"name": "Sample Community College", "mi": 2.2, "lat": 33.591505, "lng": -112.147875, "addr": ""}, {"name": "Valley State University, North Campus", "mi": 4.9, "lat": 33.616107, "lng": -112.038361, "addr": ""}], "counts": [{"name": "Starbucks", "n1": 2, "n3": 11, "nearest": 0.4}, {"name": "Chick-fil-A", "n1": 0, "n3": 3, "nearest": 1.6}], "shopping": [{"name": "Metro Sample Mall", "mi": 1.4, "lat": 33.565057, "lng": -112.127616, "addr": ""}]}};

export const SAMPLES = { om: SAMPLE_OM, rent_roll: SAMPLE_RENT_ROLL, t12: SAMPLE_T12, location: SAMPLE_LOCATION };


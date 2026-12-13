// What people can include in their X-Ray report. Remembered on this device only.
export const OPTION_DEFS = [
  { key: 'summary', label: 'Executive summary', hint: 'OM: the deal at a glance, highlights, property, location and business plan', only: ['om'], kinds: { om: 'The deal at a glance: highlights, property, location and business plan' } },
  { key: 'flags', label: 'Red flags and questions to ask', hint: 'What stands out, written in plain English' },
  { key: 'tables', label: 'Detail tables', hint: 'Pro forma vs. actual, unit mix, or every line item', kinds: { om: 'Pro forma vs. actual', rent_roll: 'Unit mix with rent per SF', t12: 'Every income and expense line' } },
  { key: 'charts', label: 'Charts', hint: 'Rent comparison, lease expirations or monthly NOI', only: ['rent_roll', 't12'], kinds: { rent_roll: 'Rent by floor plan and lease expirations', t12: 'Monthly NOI' } },
  { key: 'perDoor', label: 'Per-door figures', hint: 'Show income, expenses and price per unit' },
  { key: 'mixPie', label: 'Unit mix pie chart', hint: 'Rent roll: the split of units by floor plan', only: ['rent_roll'], kinds: { rent_roll: 'The split of units by floor plan' } },
  { key: 'underwrite', label: 'Your underwriting', hint: 'OM: test the deal with your own rent, vacancy, expenses and cap rate', only: ['om'], kinds: { om: 'Test the deal with your own rent, vacancy, expenses and cap rate' } },
];

export const DEFAULT_OPTIONS = { summary: true, flags: true, tables: true, charts: true, mixPie: true, perDoor: true, underwrite: true, t12Basis: 't12', preparedBy: '', preparedFor: '' };

const KEY = 'perdoor.reportOptions';
export function loadOptions() {
  try { return { ...DEFAULT_OPTIONS, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch (e) { return { ...DEFAULT_OPTIONS }; }
}
export function saveOptions(o) {
  try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) { /* private mode */ }
}

// What people can include in their X-Ray report. Remembered on this device only.
export const OPTION_DEFS = [
  { key: 'summary', label: 'Executive summary', hint: 'OM: the deal at a glance, highlights, property, location and business plan', only: ['om'], kinds: { om: 'The deal at a glance: highlights, property, location and business plan' } },
  { key: 'flags', label: 'Closer Look flags and questions to ask', hint: 'What stands out, written in plain English' },
  { key: 'tables', label: 'Tables and charts', hint: 'The detail behind the key numbers', kinds: { om: 'Pro forma vs. actual', rent_roll: 'Unit mix, recent leases and lease expirations', t12: 'Monthly NOI, expense trends and every line item' } },
  { key: 'perDoor', label: 'Per-door figures', hint: 'Show income, expenses and price per unit' },
];

export const DEFAULT_OPTIONS = { summary: true, flags: true, tables: true, charts: true, mixPie: true, perDoor: true, underwrite: true, t12Basis: 't12', preparedBy: '', preparedFor: '' };

const KEY = 'perdoor.reportOptions';
export function loadOptions() {
  try { return { ...DEFAULT_OPTIONS, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch (e) { return { ...DEFAULT_OPTIONS }; }
}
export function saveOptions(o) {
  try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) { /* private mode */ }
}

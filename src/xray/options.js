// What people can include in their X-Ray report. Remembered on this device only.
export const OPTION_DEFS = [
  { key: 'flags', label: 'Red flags and questions to ask', hint: 'What stands out, written in plain English' },
  { key: 'tables', label: 'Detail tables', hint: 'Pro forma vs. actual, unit mix, or every line item' },
  { key: 'charts', label: 'Charts', hint: 'Lease expirations or monthly NOI' },
  { key: 'perDoor', label: 'Per-door figures', hint: 'Show income, expenses and price per unit' },
];

export const DEFAULT_OPTIONS = { flags: true, tables: true, charts: true, perDoor: true, preparedBy: '', preparedFor: '' };

const KEY = 'perdoor.reportOptions';
export function loadOptions() {
  try { return { ...DEFAULT_OPTIONS, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch (e) { return { ...DEFAULT_OPTIONS }; }
}
export function saveOptions(o) {
  try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) { /* private mode */ }
}

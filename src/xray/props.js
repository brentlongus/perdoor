// Units and address per property, kept in this browser only (localStorage), so a T12 without a
// unit count can pick it up from an earlier rent roll or OM of the same property. Nothing leaves the device.
const KEY = 'perdoor.props';
const MAX = 60;
const norm = (name) => String(name || '').toLowerCase().replace(/\b(the|apartments?|apts?|homes|residences|community|llc|lp)\b/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const load = () => { try { const o = JSON.parse(localStorage.getItem(KEY) || '{}'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } };
export function recallProp(name) {
  const k = norm(name);
  return (k && k.length >= 3 && load()[k]) || {};
}
export function rememberProp(name, { units, address } = {}) {
  const k = norm(name);
  if (!k || k.length < 3) return;
  const all = load();
  const old = all[k] || {};
  const next = { ...old, when: Date.now() };
  if (Number(units) > 0) next.units = Math.round(Number(units));
  if (address && String(address).trim().length > 3) next.address = String(address).trim().slice(0, 160);
  all[k] = next;
  const keys = Object.keys(all).sort((a, b) => (all[b].when || 0) - (all[a].when || 0)).slice(0, MAX);
  try { localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(keys.map((x) => [x, all[x]])))); } catch (e) { /* storage full or private mode */ }
}

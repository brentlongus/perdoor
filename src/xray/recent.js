// Recent X-Rays, kept in this browser only (localStorage). Each entry is a result link,
// so reopening one rebuilds the summary from the link. Nothing is stored on a server.
// Starred runs stay at the front and are never pushed out; up to 5 unstarred are kept.
const KEY = 'perdoor.recent';
const MAX = 5;
const order = (list) => [...list.filter((x) => x.starred), ...list.filter((x) => !x.starred)];
export function listRecent() {
  try { const a = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(a) ? order(a) : []; } catch (e) { return []; }
}
const write = (list) => {
  const starred = list.filter((x) => x.starred);
  const rest = list.filter((x) => !x.starred).slice(0, MAX);
  try { localStorage.setItem(KEY, JSON.stringify([...starred, ...rest])); } catch (e) { /* storage full or private mode */ }
  return order([...starred, ...rest]);
};
export function saveRecent(item) {
  const list = listRecent();
  const old = list.find((x) => x.url === item.url);
  return write([{ ...item, starred: !!(old && old.starred), when: Date.now() }, ...list.filter((x) => x.url !== item.url)]);
}
// Units the person typed (when the file didn't have them), kept with the saved run.
export function setRecentUnits(url, units) {
  const list = listRecent();
  if (!url || !list.some((x) => x.url === url)) return;
  write(list.map((x) => (x.url === url ? { ...x, units: Number(units) > 0 ? String(units) : undefined } : x)));
}
export function findRecentByHash(hash) {
  if (!hash) return null;
  return listRecent().find((x) => { const i = x.url.indexOf('#'); return i >= 0 && x.url.slice(i) === hash; }) || null;
}
export function toggleStar(url) { return write(listRecent().map((x) => (x.url === url ? { ...x, starred: !x.starred } : x))); }
export function removeRecent(url) { return write(listRecent().filter((x) => x.url !== url)); }
export function clearRecent() { try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ } }

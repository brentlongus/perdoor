// Recent X-Rays, kept in this browser only (localStorage). Each entry is a result link,
// so reopening one rebuilds the summary from the link. Nothing is stored on a server.
// Starred runs stay at the front and are never pushed out; up to 5 unstarred are kept.
const KEY = 'perdoor.recent';
const MAX = 5;
const order = (list) => [...list.filter((x) => x.starred), ...list.filter((x) => !x.starred)];
// The same report run twice (same type and property name) shows once: the newest run, starred if either was.
const keyOf = (x) => String(x.title || '') + '|' + String(x.name || '').trim().toLowerCase();
const dedupe = (list) => {
  const seen = new Map();
  [...list].sort((a, b) => (b.when || 0) - (a.when || 0)).forEach((x) => {
    const k = keyOf(x), had = seen.get(k);
    if (!had) seen.set(k, { ...x });
    else if (x.starred) had.starred = true;
  });
  return [...seen.values()];
};
export function listRecent() {
  try { const a = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(a) ? order(dedupe(a)) : []; } catch (e) { return []; }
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
  const same = list.filter((x) => x.url !== item.url && keyOf(x) === keyOf(item));
  const starred = !!((old && old.starred) || same.some((x) => x.starred));
  return write([{ ...item, starred, when: Date.now() }, ...list.filter((x) => x.url !== item.url && keyOf(x) !== keyOf(item))]);
}
// Units the person typed (when the file didn't have them), kept with the saved run.
export function setRecentUnits(url, units) {
  const list = listRecent();
  if (!url || !list.some((x) => x.url === url)) return;
  write(list.map((x) => (x.url === url ? { ...x, units: Number(units) > 0 ? String(units) : undefined } : x)));
}
// A saved run changed (its link now carries your underwriting): point the entry at the new link and note the change.
export function updateRecent(oldUrl, patch) {
  const list = listRecent();
  if (!oldUrl || !list.some((x) => x.url === oldUrl)) return false;
  write(list.map((x) => (x.url === oldUrl ? { ...x, ...patch, ...((patch.uw || '') !== (x.uw || '') ? { updated: Date.now() } : {}) } : x)));
  return true;
}
export function findRecentByHash(hash) {
  if (!hash) return null;
  return listRecent().find((x) => { const i = x.url.indexOf('#'); return i >= 0 && x.url.slice(i) === hash; }) || null;
}
export function toggleStar(url) { return write(listRecent().map((x) => (x.url === url ? { ...x, starred: !x.starred } : x))); }
export function removeRecent(url) { const gone = listRecent().find((x) => x.url === url); return write(listRecent().filter((x) => x.url !== url && !(gone && keyOf(x) === keyOf(gone)))); }
export function clearRecent() { try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ } }

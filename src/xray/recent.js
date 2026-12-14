// Recent X-Rays, kept in this browser only (localStorage). Each entry is a result link,
// so reopening one rebuilds the summary from the link. Nothing is stored on a server.
// A property can have several underwriting cases (Base, Downside…): each case is its own entry,
// grouped under the property on the home page. Starred properties are never pushed out;
// up to 5 other properties are kept, each with all of its cases.
const KEY = 'perdoor.recent';
const MAX = 5;
export const groupOf = (x) => String(x.title || '') + '|' + String(x.name || '').trim().toLowerCase();
const keyOf = (x) => groupOf(x) + '|' + String(x.case || '').trim().toLowerCase();
const t = (x) => x.updated || x.when || 0;
const newId = () => Math.random().toString(36).slice(2, 10);
// The same report run twice (same type, property and case) shows once: the newest, starred if either was.
const dedupe = (list) => {
  const seen = new Map();
  [...list].sort((a, b) => (b.when || 0) - (a.when || 0)).forEach((x) => {
    const k = keyOf(x), had = seen.get(k);
    if (!had) seen.set(k, { ...x, id: x.id || x.url });
    else if (x.starred) had.starred = true;
  });
  return [...seen.values()];
};
const order = (list) => {
  const latest = new Map();
  list.forEach((x) => { const g = groupOf(x); latest.set(g, Math.max(latest.get(g) || 0, t(x))); });
  return [...list].sort((a, b) => (b.starred ? 1 : 0) - (a.starred ? 1 : 0) || latest.get(groupOf(b)) - latest.get(groupOf(a)) || t(b) - t(a));
};
export function listRecent() {
  try { const a = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(a) ? order(dedupe(a)) : []; } catch (e) { return []; }
}
const write = (list) => {
  const sorted = order(list);
  const keep = new Set();
  sorted.forEach((x) => { if (!x.starred && !keep.has(groupOf(x)) && keep.size < MAX) keep.add(groupOf(x)); });
  const out = sorted.filter((x) => x.starred || keep.has(groupOf(x)));
  try { localStorage.setItem(KEY, JSON.stringify(out)); } catch (e) { /* storage full or private mode */ }
  return out;
};
const match = (x, k) => !!k && (x.id === k || x.url === k);
export function saveRecent(item) {
  const list = listRecent();
  const id = item.id || newId();
  const same = list.filter((x) => keyOf(x) === keyOf(item));
  const starred = !!(item.starred || same.some((x) => x.starred) || list.some((x) => x.starred && groupOf(x) === groupOf(item)));
  write([{ ...item, id, starred, when: item.when || Date.now() }, ...list.filter((x) => keyOf(x) !== keyOf(item))]);
  return id;
}
// Units the person typed (when the file didn't have them), kept with the saved run.
export function setRecentUnits(k, units) {
  const list = listRecent();
  if (!k || !list.some((x) => match(x, k))) return;
  write(list.map((x) => (match(x, k) ? { ...x, units: Number(units) > 0 ? String(units) : undefined } : x)));
}
// A saved run changed (its link now carries your underwriting): point the entry at the new link and note the change.
export function updateRecent(k, patch) {
  const list = listRecent();
  if (!k || !list.some((x) => match(x, k))) return false;
  write(list.map((x) => (match(x, k) ? { ...x, ...patch, ...((patch.uw || '') !== (x.uw || '') ? { updated: Date.now() } : {}) } : x)));
  return true;
}
export const findRecent = (k) => listRecent().find((x) => match(x, k)) || null;
export function findRecentByHash(hash) {
  if (!hash) return null;
  return listRecent().find((x) => { const i = x.url.indexOf('#'); return i >= 0 && x.url.slice(i) === hash; }) || null;
}
// All cases of one property, newest first.
export const listCases = (title, name) => listRecent().filter((x) => groupOf(x) === groupOf({ title, name })).sort((a, b) => t(b) - t(a));
// The link that reopens a saved entry as your own.
export const openHref = (x) => { try { const u = new URL(x.url, window.location.origin); u.searchParams.set('mine', '1'); u.searchParams.set('e', x.id); return u.pathname + u.search + u.hash; } catch (e) { return x.url; } };
export function toggleStar(k) { const g = (findRecent(k) || {}); const on = !listRecent().some((x) => groupOf(x) === groupOf(g) && x.starred); return write(listRecent().map((x) => (groupOf(x) === groupOf(g) ? { ...x, starred: on } : x))); }
export function removeRecent(k) { const gone = findRecent(k); return write(listRecent().filter((x) => !match(x, k) && !(gone && groupOf(x) === groupOf(gone)))); }
export function clearRecent() { try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ } }

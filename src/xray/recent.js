// Recent X-Rays, kept in this browser only (localStorage). Each entry is a result link,
// so reopening one rebuilds the summary from the link. Nothing is stored on a server unless a signed-in
// person turns on "Keep my X-Rays in my account" (src/lib/sync.js copies this list to their account).
// A property can have several underwriting cases (Base, Downside…): each case is its own entry,
// grouped under the property on the home page. Starred properties are never pushed out;
// up to 25 other reports are kept, each with all of its cases. Combined sets are always kept.
import { pruneFiles } from './fileStore.js';
const KEY = 'perdoor.recent';
const MAX = 25;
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
  // Starred first, then combined sets, then the rest by most recent.
  const pin = (x) => (x.starred ? 2 : Array.isArray(x.parts) ? 1 : 0);
  return [...list].sort((a, b) => pin(b) - pin(a) || latest.get(groupOf(b)) - latest.get(groupOf(a)) || t(b) - t(a));
};
export function listRecent() {
  try { const a = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(a) ? order(dedupe(a)) : []; } catch (e) { return []; }
}
// Combined sets don't count toward the 5; the 10 most recent are kept (starred ones always).
const MAX_COMBINED = 10;
const kept = (x) => x.starred || Array.isArray(x.parts);
const write = (list) => {
  const sorted = order(list);
  const keep = new Set();
  sorted.forEach((x) => { if (!kept(x) && !keep.has(groupOf(x)) && keep.size < MAX) keep.add(groupOf(x)); });
  const combos = sorted.filter((x) => Array.isArray(x.parts) && !x.starred).sort((a, b) => (b.when || 0) - (a.when || 0)).slice(MAX_COMBINED);
  let out = sorted.filter((x) => (kept(x) || keep.has(groupOf(x))) && !combos.includes(x));
  // If the browser's storage is full, let go of the oldest ordinary runs (never starred or combined) and try again.
  for (;;) {
    try { localStorage.setItem(KEY, JSON.stringify(out)); break; } catch (e) {
      const i = out.map((x) => !kept(x)).lastIndexOf(true);
      if (i < 0) break;
      out = out.filter((_, j) => j !== i);
    }
  }
  // Let go of kept files that no saved report points to.
  const fks = []; out.forEach((x) => { if (x.fk) fks.push(x.fk); (x.parts || []).forEach((p) => { if (p.fk) fks.push(p.fk); }); });
  pruneFiles(fks);
  changed();
  return out;
};
// Replace the whole list (used when merging in the copy kept in the account).
export const replaceRecent = (list) => write(list);
export const RECENT_EVT = 'perdoor:recent';
const changed = () => { try { window.dispatchEvent(new Event(RECENT_EVT)); } catch (e) { /* ignore */ } };
// Removed entries, remembered for a while so another device's copy doesn't bring them back.
const GONE = 'perdoor.recentGone';
export const listGone = () => { try { const a = JSON.parse(localStorage.getItem(GONE) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } };
// Removed reports take their kept files (in the vault) with them, once no other report uses the same file.
const dropKept = (items) => {
  const fks = items.map((x) => x.fk).filter(Boolean);
  if (!fks.length || typeof window === 'undefined') return;
  setTimeout(() => { const still = new Set(listRecent().map((x) => x.fk)); const drop = fks.filter((f) => !still.has(f)); if (drop.length) import('./vault.js').then((v) => v.vaultIsOn() && v.vaultDelete(drop)).catch(() => {}); }, 500);
};
const addGone = (items) => { if (!items.length) return; dropKept(items); const at = Date.now(); const next = [...listGone().filter((g) => at - g.at < 90 * 864e5), ...items.map((x) => ({ k: keyOf(x), at }))].slice(-200); try { localStorage.setItem(GONE, JSON.stringify(next)); } catch (e) { /* ignore */ } };
export { keyOf };
const match = (x, k) => !!k && (x.id === k || x.url === k);
export function saveRecent(item) {
  const list = listRecent();
  const id = item.id || newId();
  const same = list.filter((x) => keyOf(x) === keyOf(item));
  const starred = !!(item.starred || same.some((x) => x.starred) || list.some((x) => x.starred && groupOf(x) === groupOf(item)));
  // seen: false marks something that arrived without you watching (emailed in); it shows as New until opened.
  const prev = same[0];
  const seen = item.seen !== undefined ? item.seen : item.via === 'email' ? false : prev && prev.seen === false ? false : Date.now();
  write([{ ...item, id, starred, seen, when: item.when || Date.now() }, ...list.filter((x) => keyOf(x) !== keyOf(item))]);
  // Back on Your properties, a short note confirms what was just saved and where.
  if (item.via !== 'email') { try { sessionStorage.setItem('perdoor.added', JSON.stringify({ id, at: Date.now() })); } catch (e) { /* fine */ } }
  if (typeof window !== 'undefined' && item.fk) import('./vault.js').then((v) => v.autoKeep({ ...item, id })).catch(() => {});
  if (typeof window !== 'undefined') import('./thumbs.js').then((m) => m.warmThumb(id)).catch(() => {});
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
  // Your own edits count as an update (Sort: Last updated); housekeeping like "seen" or loaded flags doesn't.
  const mine = (x) => USER_EDITS.some((f) => f in patch && JSON.stringify(patch[f] ?? null) !== JSON.stringify(x[f] ?? null));
  write(list.map((x) => (match(x, k) ? { ...x, ...patch, ...(mine(x) ? { updated: Date.now() } : {}) } : x)));
  return true;
}
// The old sticky notes on properties were retired (tags took their place): clear any that are still saved.
export function dropOldNotes() {
  const list = listRecent();
  if (!list.some((x) => x.memo !== undefined)) return false;
  write(list.map((x) => { if (x.memo === undefined) return x; const { memo, ...rest } = x; return rest; }));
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
export function removeRecent(k) { const gone = findRecent(k); const all = listRecent(); addGone(all.filter((x) => match(x, k) || (gone && groupOf(x) === groupOf(gone)))); return write(all.filter((x) => !match(x, k) && !(gone && groupOf(x) === groupOf(gone)))); }
// Remove one saved report by its id (not its whole group), e.g. a Location X-Ray replaced by Change the address.
const USER_EDITS = ['uw', 'notes', 'tags', 'keyDates', 'dueSet', 'name', 'prepared', 'units'];
export function removeEntry(id) { const all = listRecent(); const gone = all.filter((x) => x.id === id); if (!gone.length) return false; addGone(gone); return write(all.filter((x) => x.id !== id)); }
export function clearRecent() { addGone(listRecent()); try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ } changed(); }

// Save a combined set without replacing an earlier one for the same property: a second set gets the date
// in its name ("Sample Gardens · Dec 16"), a third on the same day a number.
// parts: [{ id, url, title, name }] — the id and link of each original, to spot later changes.
export function saveCombined({ name, parts, units, detail }) {
  const taken = new Set(listRecent().filter((x) => Array.isArray(x.parts)).map((x) => String(x.name || '').trim().toLowerCase()));
  let nm = String(name || 'Combined report');
  if (taken.has(nm.toLowerCase())) {
    const day = new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    nm = name + ' · ' + day;
    for (let i = 2; taken.has(nm.toLowerCase()); i++) nm = name + ' · ' + day + ' (' + i + ')';
  }
  const all = listRecent();
  const fkOf = (x) => x.fk || ((x.id && all.find((y) => y.id === x.id)) || {}).fk || undefined;
  return saveRecent({ title: 'Combined report', name: nm, url: '/combined', parts: parts.map((x) => ({ url: x.url, title: x.title, name: x.name, src: x.id || undefined, fk: fkOf(x) })), detail, units });
}
// Originals that changed (or were updated) since the set was combined.
export function staleParts(entry) {
  if (!entry || !Array.isArray(entry.parts)) return [];
  const all = listRecent();
  return entry.parts.map((p, i) => { const cur = p.src ? all.find((x) => x.id === p.src) : null; return cur && cur.url !== p.url ? { i, url: cur.url, title: cur.title, name: cur.name } : null; }).filter(Boolean);
}

// Notes from Ask: answers the person chose to add to a report. Shown at the end of the report,
// printed, and carried in its share link.
const NOTES_EVT = 'perdoor-notes';
export const notesOf = (k) => ((k && findRecent(k)) || {}).notes || [];
// A note keeps up to 500 characters of the question and 8,000 of the answer; matching uses the same cut,
// so a long answer still shows as added.
const clipQ = (s) => String(s || '').slice(0, 500);
const clipA = (s) => String(s || '').slice(0, 8000);
export const sameNote = (n, t) => clipQ(n.q) === clipQ(t.q) && clipA(n.a) === clipA(t.a);
export function addNote(k, note) {
  const cur = notesOf(k);
  if (cur.some((n) => sameNote(n, note))) return true;
  const ok = updateRecent(k, { notes: [...cur, { q: clipQ(note.q), a: clipA(note.a), at: Date.now() }].slice(-20) });
  if (ok) window.dispatchEvent(new Event(NOTES_EVT));
  return ok;
}
// A note in the person's own words (no question). own: true marks it as theirs, not from Ask.
export function addOwnNote(k, text) {
  const t = String(text || '').trim().slice(0, 4000);
  if (!t) return false;
  const ok = updateRecent(k, { notes: [...notesOf(k), { q: '', a: t, own: true, at: Date.now() }].slice(-30) });
  if (ok) window.dispatchEvent(new Event(NOTES_EVT));
  return ok;
}
export function editNote(k, i, text) {
  const t = String(text || '').trim().slice(0, 4000);
  const cur = notesOf(k);
  const ok = updateRecent(k, { notes: t ? cur.map((n, j) => (j === i ? { ...n, a: t } : n)) : cur.filter((_, j) => j !== i) });
  if (ok) window.dispatchEvent(new Event(NOTES_EVT));
  return ok;
}
export function removeNote(k, i) {
  const cur = notesOf(k);
  const ok = updateRecent(k, { notes: cur.filter((_, j) => j !== i) });
  if (ok) window.dispatchEvent(new Event(NOTES_EVT));
  return ok;
}
// Re-render when notes change anywhere on the page.
export function onNotes(fn) { window.addEventListener(NOTES_EVT, fn); return () => window.removeEventListener(NOTES_EVT, fn); }

// Is there a Location X-Ray saved for this street address? (Matched on the street part, like the home list does.)
const normSt = (s) => String(s || '').split(',')[0].toLowerCase().replace(/[^a-z0-9]/g, '');
export function hasLocationFor(address) {
  const st = normSt(address);
  if (!st) return false;
  return listRecent().some((x) => x.title === 'Location X-Ray' && [x.name, ((x.sx || []).find(([l]) => l === 'Address') || [])[1], x.facts].some((v) => v && normSt(v) === st));
}

// "New" on the home page: arrived without being opened, within the last 48 hours, or since your last visit.
const HOME_SEEN = 'perdoor.homeSeen';
let prevVisit = null;
// A visit = home page views less than 6 hours apart, so reloading doesn't clear New.
export function lastHomeVisit() {
  if (prevVisit !== null) return prevVisit;
  try {
    const now = Date.now();
    const last = Number(localStorage.getItem(HOME_SEEN)) || 0;
    let since = Number(localStorage.getItem(HOME_SEEN + '.since')) || 0;
    if (now - last > 6 * 3600e3) { since = last; localStorage.setItem(HOME_SEEN + '.since', String(since)); }
    localStorage.setItem(HOME_SEEN, String(now));
    prevVisit = since;
  } catch (e) { prevVisit = 0; }
  return prevVisit;
}
export const isNew = (x, since) => !!x && x.seen === false && (Date.now() - (x.when || 0) < 48 * 3600e3 || (x.when || 0) > (since || 0));
export function markSeen(k) {
  const x = findRecent(k);
  if (x && x.seen === false) updateRecent(x.id, { seen: Date.now() });
}

// Fixed pins: the spot a user clicked on the aerial, kept per address so later Location runs start there.
const PINS = 'perdoor.pins';
const pinKey = (street, zip) => String(street || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim() + '|' + String(zip || '').slice(0, 5);
export function savedPin(street, zip) {
  try { const p = JSON.parse(localStorage.getItem(PINS) || '{}')[pinKey(street, zip)]; return p && isFinite(p.lat) && isFinite(p.lng) ? { lat: p.lat, lng: p.lng } : null; } catch (e) { return null; }
}
export function keepPin(street, zip, at) {
  try { const all = JSON.parse(localStorage.getItem(PINS) || '{}'); all[pinKey(street, zip)] = { lat: at.lat, lng: at.lng, when: Date.now() }; localStorage.setItem(PINS, JSON.stringify(all)); } catch (e) { /* storage off */ }
}

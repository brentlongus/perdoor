// The last few X-Rays, kept in this browser only (localStorage). Each entry is a result link,
// so reopening one rebuilds the summary from the link. Nothing is stored on a server.
const KEY = 'perdoor.recent';
const MAX = 5;
export function listRecent() {
  try { const a = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; }
}
export function saveRecent(item) {
  try {
    const list = listRecent().filter((x) => x.url !== item.url);
    list.unshift({ ...item, when: Date.now() });
    localStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX)));
  } catch (e) { /* storage full or private mode */ }
}
export function removeRecent(url) {
  try { localStorage.setItem(KEY, JSON.stringify(listRecent().filter((x) => x.url !== url))); } catch (e) { /* ignore */ }
  return listRecent();
}
export function clearRecent() { try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ } }

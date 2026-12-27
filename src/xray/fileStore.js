// The original files, kept in this browser only (IndexedDB), so they can be attached to a share link
// if the person chooses. Never sent anywhere unless they switch on "Include the original files".
// Files no saved report points to are cleared out.
const DB = 'perdoor-files', ST = 'files';
let dbp = null;
const open = () => {
  if (dbp) return dbp;
  dbp = new Promise((res, rej) => {
    if (typeof indexedDB === 'undefined') return rej(new Error('no idb'));
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(ST);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  }).catch((e) => { dbp = null; throw e; });
  return dbp;
};
const tx = async (mode, fn) => {
  const db = await open();
  return new Promise((res, rej) => {
    const t = db.transaction(ST, mode); const s = t.objectStore(ST); let out;
    Promise.resolve(fn(s, (v) => { out = v; })).catch(rej);
    t.oncomplete = () => res(out); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
  });
};
export const newFileKey = () => 'f' + Math.random().toString(36).slice(2, 12);

// Keep a file under a key. Quietly does nothing if the browser won't store it.
// `prep` is the file as prepared for the AI (compressed PDF or text), so asking about it later needn't redo that heavy work.
export async function putFile(fk, file, prep) {
  if (!fk || !file) return false;
  try {
    const blob = file.slice(0, file.size, file.type);
    await tx('readwrite', (s) => { s.put({ name: file.name, type: file.type || 'application/octet-stream', size: file.size, at: Date.now(), blob, ...(prep ? { prep } : {}) }, fk); });
    return true;
  } catch (e) { return false; }
}
export async function getLocalFile(fk) {
  if (!fk) return null;
  try { return await tx('readonly', (s, set) => { const r = s.get(fk); r.onsuccess = () => set(r.result || null); }); } catch (e) { return null; }
}
// This browser's copy, or, when the person keeps files in their account, the kept copy (then saved here too).
export async function getFile(fk) {
  const f = await getLocalFile(fk);
  if (f || !fk) return f;
  try {
    const v = await import('./vault.js');
    const got = await v.fetchVaultFile(fk);
    if (got && got.blob) { putFile(fk, new File([got.blob], got.name || 'original', { type: got.type || got.blob.type })).catch(() => {}); return got; }
  } catch (e) { /* not kept */ }
  return null;
}
// Files for several keys, skipping any that are gone.
export async function getFiles(keys) {
  const out = [];
  for (const k of [...new Set((keys || []).filter(Boolean))]) { const f = await getFile(k); if (f && f.blob) out.push({ ...f, fk: k }); }
  return out;
}
// Add the prepared copy to a kept file.
export async function putPrep(fk, prep) {
  if (!fk || !prep) return;
  try { const f = await getFile(fk); if (f) await tx('readwrite', (s) => { s.put({ ...f, prep }, fk); }); } catch (e) { /* ignore */ }
}
// Remove files no saved report uses any more.
export async function pruneFiles(keep) {
  try {
    const want = new Set(keep);
    // A file saved in the last 10 minutes may belong to a report still being saved: leave it.
    const fresh = Date.now() - 10 * 60 * 1000;
    await tx('readwrite', (s) => { const r = s.openCursor(); r.onsuccess = () => { const c = r.result; if (!c) return; if (!want.has(c.key) && !((c.value && c.value.at) > fresh)) c.delete(); c.continue(); }; });
  } catch (e) { /* ignore */ }
}
// Remove every kept file (Clear my data).
export async function clearFiles() {
  try { await tx('readwrite', (s) => { s.clear(); }); } catch (e) { /* ignore */ }
}

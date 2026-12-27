// The file vault, browser side: keep original files in your account, encrypted here before they leave.
// Each file is sealed with AES-GCM using your account's key (fetched only when signed in), uploaded to
// file storage, and listed in your account. On another device the same key opens it again.
import { authHeader, accountState } from '../lib/account.js';

const post = (body) => fetch('/api/auth', { method: 'POST', headers: { 'Content-Type': 'application/json', ...authHeader() }, body: JSON.stringify(body) })
  .then(async (r) => { const j = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(j.error || 'failed'), { status: r.status }); return j; });

const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

let status = null; // { ready, on, used, cap, count, prefix }
let statusAt = 0;
const subs = new Set();
const tell = () => subs.forEach((f) => f(status));
export const onVault = (fn) => { subs.add(fn); return () => subs.delete(fn); };
const signedIn = () => { const s = accountState(); return !!(s && s.account); };

export async function vaultStatus(force) {
  if (!signedIn()) return null;
  if (status && !force && Date.now() - statusAt < 60000) return status;
  try { status = await post({ action: 'vault', op: 'status' }); statusAt = Date.now(); tell(); } catch (e) { status = null; }
  return status;
}
export const vaultIsOn = () => !!(status && status.ready && status.on);

export async function setVault(on) {
  await post({ action: 'vault', op: on ? 'on' : 'off' });
  key = null;
  return vaultStatus(true);
}

let key = null;
async function getKey() {
  if (key) return key;
  const { key: k } = await post({ action: 'vault', op: 'key' });
  key = await crypto.subtle.importKey('raw', unb64(k), 'AES-GCM', false, ['encrypt', 'decrypt']);
  return key;
}

let listCache = null;
export async function vaultList(force) {
  if (!vaultIsOn()) return [];
  if (listCache && !force) return listCache;
  const j = await post({ action: 'vault', op: 'list' });
  listCache = j.files || [];
  return listCache;
}

// Keep one file (from this browser's copy) in the vault.
export async function keepFile(fk, file, meta = {}) {
  if (!fk || !file || !file.blob) return false;
  const st = await vaultStatus();
  if (!st || !st.ready || !st.on) return false;
  const k = await getKey();
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const sealed = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, await file.blob.arrayBuffer());
  const { upload } = await import('@vercel/blob/client');
  const out = await upload(st.prefix + fk + '.bin', new Blob([sealed], { type: 'application/octet-stream' }), {
    access: 'public', handleUploadUrl: '/api/auth', headers: authHeader(), contentType: 'application/octet-stream', multipart: sealed.byteLength > 8 * 1024 * 1024,
  });
  await post({ action: 'vault', op: 'add', file: { fk, url: out.url, pathname: out.pathname, size: sealed.byteLength, name: file.name, type: file.type, iv: b64(iv), report: meta.report || '', deal: meta.deal || '' } });
  listCache = null;
  vaultStatus(true);
  return true;
}

// A kept file, opened again on this device.
export async function fetchVaultFile(fk) {
  if (!vaultIsOn() && !(await vaultStatus())?.on) return null;
  const list = await vaultList();
  const rec = list.find((x) => x.fk === fk);
  if (!rec) return null;
  const r = await fetch(rec.url);
  if (!r.ok) return null;
  const k = await getKey();
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(rec.iv) }, k, await r.arrayBuffer());
  const blob = new Blob([plain], { type: rec.type || 'application/octet-stream' });
  return { name: rec.name, type: rec.type, size: blob.size, at: rec.at, blob, fromVault: true };
}

export async function vaultDelete(fks) {
  await post({ action: 'vault', op: 'del', fks });
  listCache = null;
  return vaultStatus(true);
}
export async function vaultClear() {
  await post({ action: 'vault', op: 'clear' });
  listCache = null; key = null;
  return vaultStatus(true);
}

// When the vault is on, every new original file is kept automatically, in the background.
export function autoKeep(entry) {
  if (!entry || !entry.fk || !signedIn()) return;
  setTimeout(async () => {
    try {
      const st = await vaultStatus();
      if (!st || !st.ready || !st.on) return;
      const { getLocalFile } = await import('./fileStore.js');
      const f = await getLocalFile(entry.fk);
      if (f) await keepFile(entry.fk, f, { report: String(entry.title || '').replace(/ X-Ray$/, ''), deal: entry.deal || '' });
    } catch (e) { /* stays in this browser; can be kept later from Original files */ }
  }, 2500);
}

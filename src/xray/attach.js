// Original files attached to a share link (only when the sharer switches it on).
// Each file is cut into pieces and every piece is encrypted here with a fresh key (AES-GCM).
// The key travels only in the link after "#" (as "~a<id>.<key>"), so perdoor can't read the files.
// They're deleted after 30 days.
export const MAX_ATTACH = 60 * 1024 * 1024;
const PIECE = 512 * 1024;
const b64url = (bytes) => {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const unb64url = (str) => {
  const s = atob(str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4));
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
};
const seal = async (key, bytes) => {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes));
  const out = new Uint8Array(12 + ct.length); out.set(iv); out.set(ct, 12);
  return b64url(out);
};
const unseal = async (key, str) => {
  const b = unb64url(str);
  return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.subarray(0, 12) }, key, b.subarray(12)));
};
const post = async (body) => {
  const r = await fetch('/api/attach', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'failed');
  return j;
};

// The "~a<id>.<key>" part of a link's "#", if any.
export function attachOf(hash) {
  const m = String(hash || '').match(/~a([A-Za-z0-9]{8,20})\.([A-Za-z0-9_-]{16,64})/);
  return m ? { id: m[1], k: m[2] } : null;
}

// files: [{ name, type, size, blob }]. Returns { tag: '~a<id>.<key>', id, w, exp }.
export async function uploadFiles(files, onProgress) {
  const total = files.reduce((n, f) => n + f.size, 0);
  if (!files.length || total > MAX_ATTACH) throw new Error('too large');
  const pieces = files.reduce((n, f) => n + Math.max(1, Math.ceil(f.size / PIECE)), 0);
  const raw = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt']);
  const { id, w, exp } = await post({ op: 'start', n: pieces, size: total });
  const list = [];
  let i = 0, sent = 0;
  for (const f of files) {
    const bytes = new Uint8Array(await f.blob.arrayBuffer());
    const count = Math.max(1, Math.ceil(bytes.length / PIECE));
    list.push({ n: f.name, t: f.type || 'application/octet-stream', s: f.size, a: i, c: count });
    for (let j = 0; j < count; j++, i++) {
      const part = bytes.subarray(j * PIECE, (j + 1) * PIECE);
      await post({ op: 'put', id, w, i, c: await seal(key, part) });
      sent += part.length;
      if (onProgress) onProgress(total ? sent / total : 1);
    }
  }
  await post({ op: 'done', id, w, m: await seal(key, new TextEncoder().encode(JSON.stringify(list))) });
  return { tag: '~a' + id + '.' + b64url(raw), id, w, exp };
}
export async function removeUpload(up) {
  if (!up) return;
  try { await post({ op: 'del', id: up.id, w: up.w }); } catch (e) { /* they expire anyway */ }
}

// The list of attached files: { files: [{ n, t, s, a, c }], exp } or null when gone.
export async function readAttachments(att) {
  const r = await fetch('/api/attach?id=' + encodeURIComponent(att.id));
  if (r.status === 404) return null;
  if (!r.ok) throw new Error('failed');
  const j = await r.json();
  const key = await crypto.subtle.importKey('raw', unb64url(att.k), 'AES-GCM', false, ['decrypt']);
  return { files: JSON.parse(new TextDecoder().decode(await unseal(key, j.m))), exp: j.exp };
}
// Fetch and unlock one file as a Blob.
export async function fetchAttachment(att, f, onProgress) {
  const key = await crypto.subtle.importKey('raw', unb64url(att.k), 'AES-GCM', false, ['decrypt']);
  const parts = [];
  for (let j = 0; j < f.c; j++) {
    const r = await fetch('/api/attach?id=' + encodeURIComponent(att.id) + '&i=' + (f.a + j));
    if (!r.ok) throw new Error('gone');
    parts.push(await unseal(key, (await r.json()).c));
    if (onProgress) onProgress((j + 1) / f.c);
  }
  return new Blob(parts, { type: f.t });
}
// Fetch, unlock and save one file.
export async function downloadAttachment(att, f, onProgress) {
  const url = URL.createObjectURL(await fetchAttachment(att, f, onProgress));
  const a = document.createElement('a'); a.href = url; a.download = f.n.replace(/[\\/:*?"<>|]+/g, '_'); document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

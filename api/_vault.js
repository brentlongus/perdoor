// The file vault: original files a signed-in person chooses to keep in their account.
// The browser encrypts each file (AES-GCM) with the account's own key before upload, so storage holds only
// scrambled bytes at unguessable addresses. The key is handed out only to that signed-in account.
// Files live in Vercel Blob (BLOB_READ_WRITE_TOKEN); the list of files and the key live in Redis.
import crypto from 'node:crypto';
import { redis } from './_store.js';
import { env } from './_account.js';

export const VAULT_CAP = 1024 * 1024 * 1024; // 1 GB per account
const FILE_MAX = 100 * 1024 * 1024; // one file, after encryption
export const vaultReady = () => !!env('BLOB_READ_WRITE_TOKEN');
const prefixOf = (id) => 'v/' + id + '/';
const FK = /^[A-Za-z0-9_-]{4,80}$/;
const clip = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f<>]/g, '').slice(0, n);

async function listOf(id) {
  const r = await redis([['HGETALL', 'vf:' + id]]);
  const flat = (r && r[0]) || [];
  const out = [];
  for (let i = 0; i < flat.length; i += 2) { try { out.push(JSON.parse(flat[i + 1])); } catch (e) { /* skip */ } }
  return out.sort((x, y) => (y.at || 0) - (x.at || 0));
}
const usedOf = (list) => list.reduce((n, f) => n + (Number(f.size) || 0), 0);

async function keyOf(id) {
  const [k] = (await redis([['GET', 'vk:' + id]])) || [];
  if (k) return k;
  const nk = crypto.randomBytes(32).toString('base64');
  const out = await redis([['SET', 'vk:' + id, nk, 'NX'], ['GET', 'vk:' + id]]);
  return (out && out[1]) || nk;
}

async function blobDel(urls) {
  if (!urls.length) return;
  const { del } = await import('@vercel/blob');
  await del(urls, { token: env('BLOB_READ_WRITE_TOKEN') }).catch(() => {});
}

// Client upload tokens (Vercel Blob's upload flow): only for this account's own folder, only encrypted bytes.
export async function vaultUploadToken(req, body, a) {
  const { handleUpload } = await import('@vercel/blob/client');
  return handleUpload({
    body, request: req, token: env('BLOB_READ_WRITE_TOKEN'),
    onBeforeGenerateToken: async (pathname) => {
      if (!a.vault) throw new Error('Turn on “Keep my files” first.');
      if (!String(pathname).startsWith(prefixOf(a.id))) throw new Error('Not your folder.');
      const used = usedOf(await listOf(a.id));
      if (used >= VAULT_CAP) throw new Error('Your files are full (1 GB). Delete a few to make room.');
      return { allowedContentTypes: ['application/octet-stream'], maximumSizeInBytes: Math.min(FILE_MAX, VAULT_CAP - used), addRandomSuffix: true };
    },
    onUploadCompleted: async () => {},
  });
}

// POST {action:'vault', op, ...} for a signed-in account a. Returns [status, json].
export async function vaultAction(a, b, setFields) {
  const op = String(b.op || '');
  if (op === 'status') {
    const list = a.vault ? await listOf(a.id) : [];
    return [200, { ready: vaultReady(), on: !!a.vault, used: usedOf(list), cap: VAULT_CAP, count: list.length, prefix: prefixOf(a.id) }];
  }
  if (!vaultReady()) return [503, { error: 'File storage isn’t set up yet.' }];
  if (op === 'on') { await setFields(a.id, { vault: '1' }); return [200, { on: true, prefix: prefixOf(a.id) }]; }
  if (op === 'off') { await setFields(a.id, { vault: '0' }); return [200, { on: false }]; } // keeps the files; "clear" deletes them
  if (op === 'key') { if (!a.vault) return [403, { error: 'off' }]; return [200, { key: await keyOf(a.id) }]; }
  if (op === 'list') { const list = await listOf(a.id); return [200, { files: list, used: usedOf(list), cap: VAULT_CAP }]; }
  if (op === 'add') {
    if (!a.vault) return [403, { error: 'off' }];
    const f = b.file || {};
    const fk = clip(f.fk, 80);
    const url = clip(f.url, 600);
    const pathname = clip(f.pathname, 300);
    if (!FK.test(fk) || !pathname.startsWith(prefixOf(a.id)) || !/^https:\/\/[a-z0-9.-]+\.public\.blob\.vercel-storage\.com\//i.test(url)) return [400, { error: 'bad file' }];
    const list = await listOf(a.id);
    const size = Math.max(0, Number(f.size) || 0);
    const old = list.find((x) => x.fk === fk);
    if (usedOf(list) - (old ? old.size : 0) + size > VAULT_CAP) { await blobDel([url]); return [413, { error: 'Your files are full (1 GB). Delete a few to make room.' }]; }
    const rec = { fk, url, pathname, size, name: clip(f.name, 160), type: clip(f.type, 100), iv: clip(f.iv, 40), report: clip(f.report, 40), deal: clip(f.deal, 200), at: Date.now() };
    await redis([['HSET', 'vf:' + a.id, fk, JSON.stringify(rec)]]);
    if (old && old.url !== url) await blobDel([old.url]);
    return [200, { file: rec }];
  }
  if (op === 'del') {
    const fks = (Array.isArray(b.fks) ? b.fks : [b.fk]).map((x) => clip(x, 80)).filter((x) => FK.test(x)).slice(0, 200);
    const list = await listOf(a.id);
    const gone = list.filter((x) => fks.includes(x.fk));
    await blobDel(gone.map((x) => x.url));
    if (gone.length) await redis([['HDEL', 'vf:' + a.id, ...gone.map((x) => x.fk)]]);
    return [200, { deleted: gone.length }];
  }
  if (op === 'clear') {
    const list = await listOf(a.id);
    await blobDel(list.map((x) => x.url));
    await redis([['DEL', 'vf:' + a.id], ['DEL', 'vk:' + a.id]]);
    await setFields(a.id, { vault: '0' });
    return [200, { deleted: list.length, on: false }];
  }
  return [400, { error: 'unknown' }];
}

// Original files attached to a share link, only when the sharer switches on "Include the original files".
// The browser encrypts every piece with a key that stays in the link after "#" (never sent here),
// so perdoor stores only scrambled bytes it can't read. Everything is deleted after 30 days.
import { redis, hasStore } from './_store.js';
import { randomBytes, createHash } from 'node:crypto';

const DAYS = 30;
const MAX_BYTES = 60 * 1024 * 1024; // all files together
const MAX_CHUNKS = 160;
const ABC = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newId = () => Array.from(randomBytes(12), (b) => ABC[b % ABC.length]).join('');
const B64 = /^[A-Za-z0-9_-]+$/;
const ID = /^[A-Za-z0-9]{8,20}$/;
const hash = (s) => createHash('sha256').update(String(s)).digest('hex');
const send = (res, code, obj) => { res.statusCode = code; res.end(JSON.stringify(obj)); };

export const config = { api: { bodyParser: { sizeLimit: '2mb' } } };

export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json');
  if (!hasStore()) return send(res, 503, { error: 'unavailable' });
  const q = req.query || {};
  if (req.method === 'GET') {
    const id = String(q.id || '');
    if (!ID.test(id)) return send(res, 400, { error: 'bad id' });
    if (q.i !== undefined) {
      const i = Number(q.i);
      if (!Number.isInteger(i) || i < 0 || i >= MAX_CHUNKS) return send(res, 400, { error: 'bad part' });
      const [c] = (await redis([['GET', 'att:' + id + ':' + i]])) || [];
      if (!c) return send(res, 404, { error: 'gone' });
      res.setHeader('Cache-Control', 'private, max-age=3600');
      return send(res, 200, { c });
    }
    const [raw] = (await redis([['GET', 'att:' + id]])) || [];
    if (!raw) return send(res, 404, { error: 'gone' });
    const o = JSON.parse(raw);
    if (!o.m) return send(res, 404, { error: 'not ready' });
    return send(res, 200, { m: o.m, exp: o.exp });
  }
  if (req.method !== 'POST') return send(res, 405, { error: 'method' });
  let b = req.body;
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { b = null; } }
  b = b || {};
  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'x';

  if (b.op === 'start') {
    const n = Number(b.n), size = Number(b.size);
    if (!Number.isInteger(n) || n < 1 || n > MAX_CHUNKS || !(size > 0) || size > MAX_BYTES) return send(res, 400, { error: 'too large' });
    // Light limit per IP: 20 attachment sets an hour.
    const rl = await redis([['INCR', 'rl:att:' + ip], ['EXPIRE', 'rl:att:' + ip, 3600, 'NX']]);
    if (rl && rl[0] > 20) return send(res, 429, { error: 'slow down' });
    const id = newId(), w = randomBytes(18).toString('base64url');
    const exp = Date.now() + DAYS * 86400 * 1000;
    const out = await redis([['SET', 'att:' + id, JSON.stringify({ w: hash(w), n, size, exp, at: Date.now() }), 'NX', 'PXAT', exp]]);
    if (!out || out[0] !== 'OK') return send(res, 502, { error: 'store failed' });
    return send(res, 200, { id, w, exp });
  }

  // Every other step needs the write token from "start".
  const id = String(b.id || '');
  if (!ID.test(id) || typeof b.w !== 'string') return send(res, 400, { error: 'bad id' });
  const [raw] = (await redis([['GET', 'att:' + id]])) || [];
  if (!raw) return send(res, 404, { error: 'gone' });
  const meta = JSON.parse(raw);
  if (meta.w !== hash(b.w)) return send(res, 403, { error: 'not yours' });

  if (b.op === 'put') {
    const i = Number(b.i);
    if (!Number.isInteger(i) || i < 0 || i >= meta.n || typeof b.c !== 'string' || !B64.test(b.c) || b.c.length > 1000000) return send(res, 400, { error: 'bad part' });
    const out = await redis([['SET', 'att:' + id + ':' + i, b.c, 'PXAT', meta.exp]]);
    return out && out[0] === 'OK' ? send(res, 200, { ok: 1 }) : send(res, 502, { error: 'store failed' });
  }
  if (b.op === 'done') {
    if (typeof b.m !== 'string' || !B64.test(b.m) || b.m.length > 40000) return send(res, 400, { error: 'bad list' });
    const out = await redis([['SET', 'att:' + id, JSON.stringify({ ...meta, m: b.m }), 'PXAT', meta.exp]]);
    return out && out[0] === 'OK' ? send(res, 200, { ok: 1, exp: meta.exp }) : send(res, 502, { error: 'store failed' });
  }
  if (b.op === 'del') {
    const keys = ['att:' + id]; for (let i = 0; i < meta.n; i++) keys.push('att:' + id + ':' + i);
    await redis([['DEL', ...keys]]);
    return send(res, 200, { ok: 1 });
  }
  return send(res, 400, { error: 'bad op' });
}

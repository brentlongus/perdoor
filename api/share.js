// Short share links. The browser encrypts the summary with a key that stays in the link after
// "#" (never sent to any server), then stores only the scrambled copy here under a short id.
// perdoor can't read it. The preview card text (type, property name, facts, two headline
// numbers) is kept in plain text so iMessage, Slack and LinkedIn can show a card.
import { redis, hasStore } from './_store.js';
import { readPreview } from './_preview.js';
import { randomBytes } from 'node:crypto';

const TTL = 60 * 60 * 24 * 730; // two years
const ABC = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newId = () => Array.from(randomBytes(9), (b) => ABC[b % ABC.length]).join('');
const B64 = /^[A-Za-z0-9_-]+$/;

export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json');
  if (!hasStore()) { res.statusCode = 503; return res.end('{"error":"unavailable"}'); }
  if (req.method === 'GET') {
    const id = String((req.query && req.query.id) || '');
    if (!/^[A-Za-z0-9]{6,16}$/.test(id)) { res.statusCode = 400; return res.end('{"error":"bad id"}'); }
    const [raw] = (await redis([['GET', 'share:' + id]])) || [];
    if (!raw) { res.statusCode = 404; return res.end('{"error":"not found"}'); }
    const o = JSON.parse(raw);
    res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=86400');
    return res.end(JSON.stringify({ c: o.c, iv: o.iv }));
  }
  if (req.method !== 'POST') { res.statusCode = 405; return res.end('{"error":"method"}'); }
  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = null; } }
  const { c, iv, p } = body || {};
  if (typeof c !== 'string' || !B64.test(c) || c.length > 400000 || typeof iv !== 'string' || !B64.test(iv) || iv.length > 32) { res.statusCode = 400; return res.end('{"error":"bad body"}'); }
  const pv = typeof p === 'string' && p.length < 2000 && B64.test(p) && readPreview(p) ? p : '';
  // Light rate limit per IP: 120 links an hour.
  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'x';
  const rl = await redis([['INCR', 'rl:share:' + ip], ['EXPIRE', 'rl:share:' + ip, 3600, 'NX']]);
  if (rl && rl[0] > 120) { res.statusCode = 429; return res.end('{"error":"slow down"}'); }
  for (let tries = 0; tries < 3; tries++) {
    const id = newId();
    const out = await redis([['SET', 'share:' + id, JSON.stringify({ c, iv, p: pv, at: Date.now() }), 'NX', 'EX', TTL]]);
    if (out && out[0] === 'OK') return res.end(JSON.stringify({ id }));
    if (!out) break;
  }
  res.statusCode = 502; return res.end('{"error":"store failed"}');
}

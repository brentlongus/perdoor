// Short share links. The browser encrypts the summary with a key that stays in the link after
// "#" (never sent to any server), then stores only the scrambled copy here under a short id.
// perdoor can't read it. The preview card text (type, property name, facts, two headline
// numbers) is kept in plain text so iMessage, Slack and LinkedIn can show a card.
import { redis, hasStore } from './_store.js';
import { readPreview } from './_preview.js';
import { accountFromReq, getAccount, sendEmail, siteUrl } from './_account.js';
import { randomBytes } from 'node:crypto';

const TTL = 60 * 60 * 24 * 730; // two years
const ABC = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newId = () => Array.from(randomBytes(9), (b) => ABC[b % ABC.length]).join('');
const B64 = /^[A-Za-z0-9_-]+$/;

export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json');
  if (!hasStore()) { res.statusCode = 503; return res.end('{"error":"unavailable"}'); }
  // Review rooms: live comments and a shared chat for a shared report. Every entry is encrypted in the
  // browser with a key that stays in the link after "#" ("~r<id>.<key>"), so perdoor stores only scrambled text.
  const RID = /^[A-Za-z0-9]{10,20}$/;
  if (req.method === 'GET' && req.query && req.query.room !== undefined) {
    const rid = String(req.query.room || '');
    if (!RID.test(rid)) { res.statusCode = 400; return res.end('{"error":"bad id"}'); }
    // Who's here now: encrypted names posted every 20 seconds by each open page, kept 45 seconds.
    if (req.query.here !== undefined) {
      res.setHeader('Cache-Control', 'no-store');
      const out = await redis([['HGETALL', 'room:' + rid + ':here']]);
      const flat = (out && out[0]) || [];
      const now = Date.now(), live = [], stale = [];
      for (let i = 0; i < flat.length; i += 2) { let o = null; try { o = JSON.parse(flat[i + 1]); } catch (e) { o = null; } if (o && now - o.at < 45000) live.push(o.c); else stale.push(flat[i]); }
      if (stale.length) await redis([['HDEL', 'room:' + rid + ':here', ...stale]]);
      return res.end(JSON.stringify({ here: live }));
    }
    if (req.query.count !== undefined) {
      res.setHeader('Cache-Control', 'no-store');
      const c = await redis([['LLEN', 'room:' + rid + ':e']]);
      return res.end(JSON.stringify({ n: (c && c[0]) || 0 }));
    }
    const from = Math.max(0, Math.min(5000, Number(req.query.from) || 0));
    res.setHeader('Cache-Control', 'no-store');
    const out = await redis([['EXISTS', 'room:' + rid], ['LRANGE', 'room:' + rid + ':e', String(from), '-1']]);
    if (!out || !out[0]) { res.statusCode = 404; return res.end('{"error":"gone"}'); }
    return res.end(JSON.stringify({ items: out[1] || [], from }));
  }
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
  const ipr = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'x';
  if (body && body.op === 'room') {
    const rl = await redis([['INCR', 'rl:room:' + ipr], ['EXPIRE', 'rl:room:' + ipr, 3600, 'NX']]);
    if (rl && rl[0] > 60) { res.statusCode = 429; return res.end('{"error":"slow down"}'); }
    for (let tries = 0; tries < 3; tries++) {
      const rid = Array.from(randomBytes(14), (b) => ABC[b % ABC.length]).join('');
      // The account that opened the room, if signed in, gets an email when others post (at most every 30 minutes).
      const owner = await accountFromReq(req).catch(() => null);
      const out = await redis([['SET', 'room:' + rid, JSON.stringify({ at: Date.now(), o: owner ? owner.id : '' }), 'NX', 'EX', TTL]]);
      if (out && out[0] === 'OK') return res.end(JSON.stringify({ id: rid }));
    }
    res.statusCode = 502; return res.end('{"error":"store failed"}');
  }
  if (body && body.op === 'here') {
    const rid = String(body.id || ''), cid = String(body.cid || '');
    if (!/^[A-Za-z0-9]{10,20}$/.test(rid) || !/^[A-Za-z0-9]{8,24}$/.test(cid) || typeof body.c !== 'string' || !B64.test(body.c) || body.c.length > 600) { res.statusCode = 400; return res.end('{"error":"bad body"}'); }
    const ex = await redis([['EXISTS', 'room:' + rid]]);
    if (!ex || !ex[0]) { res.statusCode = 404; return res.end('{"error":"gone"}'); }
    await redis([['HSET', 'room:' + rid + ':here', cid, JSON.stringify({ c: body.c, at: Date.now() })], ['EXPIRE', 'room:' + rid + ':here', 86400]]);
    return res.end('{"ok":1}');
  }
  if (body && body.op === 'post') {
    const rid = String(body.id || '');
    if (!/^[A-Za-z0-9]{10,20}$/.test(rid) || typeof body.c !== 'string' || !B64.test(body.c) || body.c.length > 40000) { res.statusCode = 400; return res.end('{"error":"bad body"}'); }
    const rl = await redis([['INCR', 'rl:rpost:' + ipr], ['EXPIRE', 'rl:rpost:' + ipr, 3600, 'NX']]);
    if (rl && rl[0] > 300) { res.statusCode = 429; return res.end('{"error":"slow down"}'); }
    const ex = await redis([['EXISTS', 'room:' + rid], ['LLEN', 'room:' + rid + ':e']]);
    if (!ex || !ex[0]) { res.statusCode = 404; return res.end('{"error":"gone"}'); }
    if (ex[1] >= 2000) { res.statusCode = 409; return res.end('{"error":"full"}'); }
    const out = await redis([['RPUSH', 'room:' + rid + ':e', body.c], ['EXPIRE', 'room:' + rid + ':e', TTL], ['EXPIRE', 'room:' + rid, TTL]]);
    await notifyOwner(req, rid).catch(() => {});
    return res.end(JSON.stringify({ n: out ? out[0] : 0 }));
  }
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

// One email to the room's owner when someone else posts, at most every 30 minutes per room. perdoor can't read
// the room, so the email says only that there's new activity; the owner opens it from Your X-Rays.
async function notifyOwner(req, rid) {
  const r = await redis([['GET', 'room:' + rid]]);
  let meta = null; try { meta = r && r[0] ? JSON.parse(r[0]) : null; } catch (e) { meta = null; }
  if (!meta || !meta.o) return;
  const poster = await accountFromReq(req).catch(() => null);
  if (poster && poster.id === meta.o) return;
  const owner = await getAccount(meta.o);
  if (!owner || !owner.email || owner.notify === false || owner.pv) return;
  const gate = await redis([['SET', 'room:' + rid + ':mailed', '1', 'NX', 'EX', 1800]]);
  if (!gate || gate[0] !== 'OK') return;
  const url = siteUrl(req) + '/';
  await sendEmail({
    to: owner.email,
    subject: 'New messages in your perdoor group chat',
    text: `Someone posted in a group chat you shared.\n\nOpen perdoor to see it: ${url}\nIt's on the report under Your properties.\n\nTo stop these emails, turn off group chat emails on your account page.`,
    html: `<div style="font-family:Inter,Arial,sans-serif;max-width:480px;margin:32px auto;color:#0F172A"><p style="font-size:20px;font-weight:700"><span style="color:#4B5563">per</span><span style="color:#1E3A8A">door</span></p><p style="font-size:16px;line-height:1.55">Someone posted in a group chat you shared.</p><p><a href="${url}" style="display:inline-block;background:#1E3A8A;color:#FFFFFF;text-decoration:none;font-weight:600;padding:11px 20px;border-radius:8px">Open perdoor</a></p><p style="font-size:14px;color:#55554F">It’s on the report under Your reports. Workrooms are encrypted, so this email can’t show what was said.</p><p style="font-size:12.5px;color:#6B7280">To stop these emails, turn off group chat emails on your account page.</p></div>`,
  });
}

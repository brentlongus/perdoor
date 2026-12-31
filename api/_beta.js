// Private beta: an on/off switch and invite codes, both kept in the database and run from the admin page.
// While it's on, only people with an invite (a link with ?invite=CODE) or an existing account can run X-Rays
// or make a new account. Each code carries a label (who it's for) and counts its use, so the admin page can
// show who's using perdoor and how often. Nothing about the documents is stored.
import crypto from 'node:crypto';
import { redis } from './_store.js';
import { idOf } from './_account.js';

export async function betaOn() {
  const r = await redis([['GET', 'cfg:beta']]).catch(() => null);
  return !!(r && r[0] === '1');
}
export async function setBeta(on) { await redis([['SET', 'cfg:beta', on ? '1' : '0']]); }

const cleanCode = (c) => String(c || '').trim().toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 24);
export const inviteOf = (req, body) => cleanCode((req.headers && req.headers['x-perdoor-invite']) || (body && body.invite) || '');

export async function inviteOk(code) {
  const c = cleanCode(code);
  if (!c) return null;
  const r = await redis([['HGET', 'beta:codes', c]]).catch(() => null);
  if (!r || !r[0]) return null;
  try { const v = JSON.parse(r[0]); return v.off ? null : { code: c, ...v }; } catch (e) { return null; }
}

export async function makeInvite(label) {
  const lab = String(label || '').trim().slice(0, 60) || 'Invite';
  const base = lab.toUpperCase().replace(/[^A-Z0-9]+/g, '').slice(0, 8) || 'BETA';
  const code = base + '-' + crypto.randomBytes(3).toString('hex').toUpperCase();
  await redis([['HSET', 'beta:codes', code, JSON.stringify({ label: lab, created: Date.now() })]]);
  return code;
}
export async function stopInvite(code) {
  const c = cleanCode(code);
  const r = await redis([['HGET', 'beta:codes', c]]);
  if (!r || !r[0]) return false;
  let v = {}; try { v = JSON.parse(r[0]); } catch (e) { v = {}; }
  await redis([['HSET', 'beta:codes', c, JSON.stringify({ ...v, off: !v.off })]]);
  return true;
}

// Approved emails: people on this list can make an account during the beta with no invite link, on any device.
// The list is also the record of who the beta testers were (for a thank-you when the beta ends).
const cleanEmail = (e) => { const v = String(e || '').trim().toLowerCase(); return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) && v.length <= 200 ? v : ''; };
export async function allowEmails(list, name) {
  const emails = [...new Set(String(list || '').split(/[\s,;]+/).map(cleanEmail).filter(Boolean))].slice(0, 100);
  if (!emails.length) return 0;
  const v = JSON.stringify({ name: String(name || '').trim().slice(0, 60), added: Date.now() });
  await redis([['HSET', 'beta:allow', ...emails.flatMap((e) => [e, v])]]);
  return emails.length;
}
export async function dropEmail(email) { const e = cleanEmail(email); if (e) await redis([['HDEL', 'beta:allow', e]]); }
export async function emailAllowed(email) {
  const e = cleanEmail(email);
  if (!e) return false;
  const r = await redis([['HEXISTS', 'beta:allow', e]]).catch(() => null);
  return !!(r && Number(r[0]) === 1);
}

// One finished X-Ray: counted on the invite it came in with, and on the account if signed in.
export async function countUse(code, accountId) {
  const now = String(Date.now());
  const cmds = [];
  const c = cleanCode(code);
  if (c) cmds.push(['HINCRBY', 'beta:use', c, '1'], ['HSET', 'beta:last', c, now]);
  if (accountId) cmds.push(['HINCRBY', 'acct:' + accountId, 'runs', '1'], ['HSET', 'acct:' + accountId, 'lastRun', now]);
  if (cmds.length) await redis(cmds).catch(() => {});
}
// Which invite an email signed up with (shown on the admin page).
export async function noteSignup(email, code) {
  const c = cleanCode(code);
  if (c && email) await redis([['HSETNX', 'beta:emails', String(email).toLowerCase(), c]]).catch(() => {});
}

export async function betaView() {
  const r = (await redis([['GET', 'cfg:beta'], ['HGETALL', 'beta:codes'], ['HGETALL', 'beta:use'], ['HGETALL', 'beta:last'], ['HGETALL', 'beta:emails'], ['HGETALL', 'beta:allow']])) || [];
  const toO = (a) => { const o = {}; if (Array.isArray(a)) for (let i = 0; i < a.length; i += 2) o[a[i]] = a[i + 1]; else if (a) Object.assign(o, a); return o; };
  // Approved emails, each with whether it has signed in yet and how many X-Rays it has run.
  const allowRaw = toO(r[5]);
  const allowEmailsList = Object.keys(allowRaw);
  const ids = allowEmailsList.map((e) => idOf(e, false));
  const acc = ids.length ? ((await redis(ids.map((id) => ['HMGET', 'acct:' + id, 'created', 'runs', 'lastRun']))) || []) : [];
  const allowed = allowEmailsList.map((e, i) => { let v = {}; try { v = JSON.parse(allowRaw[e]); } catch (x) { v = {}; } const a = acc[i] || []; return { email: e, name: v.name || '', added: Number(v.added) || 0, joined: !!(a && a[0]), runs: Number(a && a[1]) || 0, last: Number(a && a[2]) || 0 }; })
    .sort((x, y) => y.added - x.added);
  const codes = toO(r[1]), use = toO(r[2]), last = toO(r[3]), emails = toO(r[4]);
  const byCode = {};
  for (const [e, c] of Object.entries(emails)) (byCode[c] = byCode[c] || []).push(e);
  const list = Object.entries(codes).map(([code, raw]) => { let v = {}; try { v = JSON.parse(raw); } catch (e) { v = {}; } return { code, label: v.label || '', created: Number(v.created) || 0, off: !!v.off, runs: Number(use[code]) || 0, last: Number(last[code]) || 0, emails: byCode[code] || [] }; })
    .sort((a, b) => b.created - a.created);
  return { on: r[0] === '1', codes: list, allowed };
}

// Accounts, plans and usage. Stored in the same Upstash Redis as the activity log.
// An account is an email, a plan, counters and a short activity list (types and dates only). Saved reports are kept
// in the account only if the person turns that on (see api/sync.js). Files are never stored.
import crypto from 'node:crypto';
import { redis, hasStore } from './_store.js';

export const env = (name) => process.env[name] || Object.entries(process.env).find(([k]) => k.toUpperCase() === name)?.[1];

// The paywall switch. Off until PAYWALL=on is set in Vercel, so the site keeps working while billing is set up.
export const paywallOn = () => /^(on|1|true|yes)$/i.test(String(env('PAYWALL') || ''));
// Preview mode: lets Brent walk through the whole flow before Stripe and email are connected.
// Only while paid plans are off, only for browsers that ask for it. Preview accounts are kept apart
// from real ones (different ids, marked pv=1), emails aren't sent and payments are simulated.
export const isPreview = (req) => !paywallOn() && String((req && req.headers && req.headers['x-perdoor-preview']) || '') === '1';

// The plans. Prices are in cents.
export const PLANS = {
  free: { name: 'Free', monthly: 0, total: 1 },
  pro: { name: 'Pro', monthly: 10, price: { month: 2900, year: 29000 } },
  plus: { name: 'Pro Plus', monthly: 50, price: { month: 3900, year: 39000 } },
};
export const SINGLE_PRICE = 500; // the old one-report credit (kept only so older payments still work)
// Extra properties: one top-up adds TOPUP.n properties for TOPUP.price cents. They never expire.
export const TOPUP = { n: 5, price: 1000 };
// Usage is counted by property: the first X-Ray of a property uses one, and the rest of that property's X-Rays
// (OM, rent roll, T12, location, again or updated) are included, up to PROP_RUNS, so one "property" can't cover many.
export const PROP_RUNS = 12;

const SESSION_DAYS = 180;
const LINK_MIN = 20;

export const month = (t = Date.now()) => new Date(t).toLocaleDateString('en-CA', { timeZone: 'America/Phoenix' }).slice(0, 7); // YYYY-MM, Arizona time
export const cleanEmail = (e) => {
  const s = String(e || '').trim().toLowerCase().slice(0, 200);
  return /^[^\s@"<>,;]+@[^\s@"<>,;]+\.[a-z]{2,}$/.test(s) ? s : '';
};
export const idOf = (email, pv) => crypto.createHash('sha256').update((pv ? 'perdoor-preview|' : 'perdoor-acct|') + email).digest('base64url').slice(0, 22);
export const rand = (n = 24) => crypto.randomBytes(n).toString('base64url');
const sha = (s) => crypto.createHash('sha256').update(String(s)).digest('base64url');
const toObj = (a) => { const o = {}; if (Array.isArray(a)) for (let i = 0; i < a.length; i += 2) o[a[i]] = a[i + 1]; else if (a && typeof a === 'object') Object.assign(o, a); return o; };

// Paid plans count X-Rays per billing month: from the day the plan started (the anchor) to the same day next month.
// A start on the 31st falls back to the last day of shorter months. Without an anchor, the calendar month is used.
const addMonths = (anchor, base, n) => {
  const d = new Date(base); const y = d.getUTCFullYear(), m = d.getUTCMonth() + n;
  const a = new Date(anchor); const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return Date.UTC(y, m, Math.min(a.getUTCDate(), last), a.getUTCHours(), a.getUTCMinutes(), a.getUTCSeconds());
};
export function periodOf(anchor, now = Date.now()) {
  if (!anchor || anchor > now) { const d = new Date(now); const start = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1); return { start, next: Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1), key: month(now) }; }
  let start = addMonths(anchor, now, 0);
  if (start > now) start = addMonths(anchor, now, -1);
  const next = addMonths(anchor, start, 1);
  return { start, next, key: 'p' + new Date(start).toISOString().slice(0, 10) };
}

export async function getAccount(id) {
  if (!id) return null;
  const r0 = await redis([['HGETALL', 'acct:' + id]]);
  if (!r0) return null;
  const a = toObj(r0[0]);
  if (!a.email) return null;
  const anchor = Number(a.anchor) || 0;
  const per = periodOf(anchor);
  const r = await redis([['GET', 'use:' + id + ':' + per.key]]);
  return {
    id, email: a.email, plan: PLANS[a.plan] ? a.plan : 'free', interval: a.interval || '', status: a.status || '',
    created: Number(a.created) || 0, freeUsed: Number(a.freeUsed) || 0, credits: Number(a.credits) || 0,
    usedMonth: Number(r && r[0]) || 0, period: per, anchor, name: a.name || '', company: a.company || '', notify: a.notify !== '0', pv: a.pv === '1', cust: a.cust || '', sub: a.sub || '', mkt: a.mkt !== '0', sync: a.sync === '1', vault: a.vault === '1', remind: a.remind !== '0', prepBy: a.prepBy, prepFor: a.prepFor || '', renews: Number(a.renews) || 0, cancelAt: Number(a.cancelAt) || 0,
  };
}

// ---- Activity: a short list of what used or added X-Rays. Only the type, the date and where it came from: never names or figures. ----
const HIST_MAX = 60;
export async function logActivity(id, ev) {
  if (!id) return;
  await redis([['LPUSH', 'hist:' + id, JSON.stringify({ t: Date.now(), ...ev })], ['LTRIM', 'hist:' + id, '0', String(HIST_MAX - 1)]]).catch(() => {});
}
export async function activityOf(id) {
  const r = await redis([['LRANGE', 'hist:' + id, '0', String(HIST_MAX - 1)]]);
  return ((r && r[0]) || []).map((x) => { try { return JSON.parse(x); } catch (e) { return null; } }).filter(Boolean);
}

// Make the account if it's new. Returns the id.
export async function ensureAccount(email, mkt, pv) {
  const id = idOf(email, pv);
  const now = String(Date.now());
  const r = await redis([
    ['HSETNX', 'acct:' + id, 'email', email],
    ['HSETNX', 'acct:' + id, 'plan', 'free'],
    ['HSETNX', 'acct:' + id, 'created', now],
    ['HSETNX', 'acct:' + id, 'mkt', mkt === false ? '0' : '1'],
    ['HSET', 'acct:' + id, 'last', now, ...(pv ? ['pv', '1'] : [])],
    ['SADD', 'accts', id],
  ]);
  // A brand-new account gets one welcome email (never in preview, only once email is set up).
  if (r && r[2] === 1 && !pv) await sendWelcome(email, id).catch(() => {});
  return id;
}

async function sendWelcome(email, id) {
  if (!env('RESEND_API_KEY')) return;
  const site = env('SITE_URL') || 'https://perdoor.com';
  const sample = site + '/om-xray?sample=1';
  const unsub = site + '/api/auth?unsub=' + encodeURIComponent(unsubToken(id));
  const text = `Welcome to perdoor.\n\nYour first property is free, with every X-Ray included. Drop in an OM, rent roll or T12 and you'll have a full report in about 90 seconds.\n\nTwo tips:\n- Drop the OM, rent roll and T12 together and perdoor combines them into one report.\n- Open Closer Look first: it lists everything that looks unusual, with the questions to ask.\n\nSee a sample report: ${sample}\nRun your first deal: ${site}\n\nReply to this email anytime. It comes straight to me.\n\nBrent\nperdoor\n\nDon't want emails like this? ${unsub}`;
  const html = `<div style="font-family:Inter,Arial,sans-serif;max-width:520px;margin:32px auto;color:#0F172A;font-size:15px;line-height:1.55"><p style="font-size:20px;font-weight:700;margin:0 0 12px">Welcome to perdoor.</p><p>Your first property is free, with every X-Ray included. Drop in an OM, rent roll or T12 and you’ll have a full report in about 90 seconds.</p><p style="margin:16px 0 6px"><b>Two tips</b></p><ul style="margin:0 0 16px;padding-left:20px"><li>Drop the OM, rent roll and T12 together and perdoor combines them into one report.</li><li>Open Closer Look first: it lists everything that looks unusual, with the questions to ask.</li></ul><p><a href="${site}" style="display:inline-block;background:#1E3A8A;color:#fff;text-decoration:none;padding:10px 18px;border-radius:8px;font-weight:600">Run your first deal</a>&nbsp;&nbsp;<a href="${sample}" style="color:#1E3A8A">See a sample report</a></p><p>Reply to this email anytime. It comes straight to me.</p><p>Brent<br>perdoor</p><p style="font-size:12px;color:#6B7280;margin-top:24px"><a href="${unsub}" style="color:#6B7280">Don’t want emails like this?</a></p></div>`;
  await sendEmail({ to: email, subject: 'Welcome to perdoor', text, html });
}

export async function setFields(id, fields) {
  const flat = Object.entries(fields).flatMap(([k, v]) => [k, String(v ?? '')]);
  if (!flat.length) return;
  await redis([['HSET', 'acct:' + id, ...flat]]);
}

// What's left for this account right now, and what the next X-Ray will use.
export function allowance(a) {
  const plan = PLANS[a.plan] || PLANS.free;
  const paid = a.plan !== 'free';
  const planLeft = paid ? Math.max(0, plan.monthly - a.usedMonth) : Math.max(0, PLANS.free.total - a.freeUsed);
  return { plan: a.plan, planLeft, credits: a.credits, left: planLeft + a.credits, next: planLeft > 0 ? 'plan' : a.credits > 0 ? 'credit' : null };
}

// Use one property from the account: the plan's allowance first, then an extra property.
export async function consume(a, kind) {
  const al = allowance(a);
  if (al.next === 'plan') {
    if (a.plan === 'free') await redis([['HINCRBY', 'acct:' + a.id, 'freeUsed', '1']]);
    else { const k = 'use:' + a.id + ':' + periodOf(a.anchor).key; await redis([['INCR', k], ['EXPIRE', k, String(70 * 86400)]]); }
  } else if (al.next === 'credit') {
    await redis([['HINCRBY', 'acct:' + a.id, 'credits', '-1']]);
  }
  if (al.next) await logActivity(a.id, { ev: 'xray', kind: String(kind || '').slice(0, 20), from: al.next === 'credit' ? 'credit' : a.plan === 'free' ? 'free' : 'plan' });
}

// Property keys for one X-Ray: the deal it was run from (sent by the browser), and its name and street,
// so an OM and a rent roll for the same property match even when run separately.
const norm = (v) => String(v || '').toLowerCase().replace(/\b(the|apartments?|apts?|homes|residences|community|llc|lp)\b/g, '').replace(/[^a-z0-9]+/g, ' ').trim().slice(0, 80);
export function propKeys({ token, name, address } = {}) {
  const out = [];
  const t = String(token || '').replace(/[^A-Za-z0-9:_|.-]/g, '').slice(0, 60);
  if (t) out.push('t:' + t);
  const n = norm(name); if (n.length >= 3) out.push('n:' + n);
  const st = norm(String(address || '').split(',')[0]); if (st.length >= 5 && /\d/.test(st)) out.push('a:' + st);
  return out;
}
const propHash = (a) => 'props:' + a.id + ':' + (a.plan === 'free' ? 'free' : periodOf(a.anchor).key);
// Is this property already counted (and under its run cap)? Lets more X-Rays of it run with nothing left.
export async function knownProperty(a, keys) {
  if (!a || !keys.length) return false;
  const r = await redis([['HMGET', propHash(a), ...keys]]).catch(() => null);
  return ((r && r[0]) || []).some((v) => Number(v) > 0 && Number(v) < PROP_RUNS);
}
// Count one finished X-Ray by property: a new property uses one (plan first, then extra properties); the same one is included.
// HINCRBY is atomic, so files dropped together (all running at once) still count as one property.
export async function chargeProperty(a, keys, kind) {
  const h = propHash(a);
  if (!keys.length) { await consume(a, kind); return 'new'; }
  const r = (await redis([...keys.map((k) => ['HINCRBY', h, k, '1']), ['EXPIRE', h, String(400 * 86400)]]).catch(() => null)) || [];
  const vals = keys.map((_, i) => Number(r[i]) || 0);
  if (vals.some((v) => v > 1 && v <= PROP_RUNS)) return 'same';
  await consume(a, kind);
  if (vals.some((v) => v > PROP_RUNS)) await redis([['HSET', h, ...keys.flatMap((k) => [k, '1'])]]).catch(() => {});
  return 'new';
}

// ---- Sessions: a random token kept in the browser (localStorage, not a cookie), sent as a Bearer header ----
export async function newSession(id) {
  const t = rand(32);
  await redis([['SET', 'sess:' + sha(t), id, 'EX', String(SESSION_DAYS * 86400)]]);
  return t;
}
export async function endSession(t) { if (t) await redis([['DEL', 'sess:' + sha(t)]]); }
export const bearer = (req) => { const h = String(req.headers.authorization || ''); return h.startsWith('Bearer ') ? h.slice(7).trim().slice(0, 100) : ''; };
export async function accountFromReq(req) {
  const t = bearer(req);
  if (!t || !hasStore()) return null;
  const r = await redis([['GET', 'sess:' + sha(t)]]);
  const a = r && r[0] ? await getAccount(r[0]) : null;
  // Preview accounts work only in preview, real ones only outside it.
  return a && a.pv === isPreview(req) ? a : null;
}

// ---- Sign-in links and codes ----
// One request makes a link (for the email), a 6-digit code (for typing in) and a poll id (so the tab that asked
// carries on by itself once the link is opened anywhere). All three expire after 20 minutes.
export async function startSignIn(email, mkt, pv) {
  const link = rand(24), poll = rand(24);
  const code = String(crypto.randomInt(0, 1e6)).padStart(6, '0');
  const rec = JSON.stringify({ email, mkt: mkt !== false, poll, pv: !!pv });
  const ex = String(LINK_MIN * 60);
  await redis([
    ['SET', 'ml:' + sha(link), rec, 'EX', ex],
    ['SET', 'mc:' + idOf(email, pv), JSON.stringify({ code: sha(code), poll, mkt: mkt !== false, tries: 0 }), 'EX', ex],
    ['SET', 'poll:' + sha(poll), '-', 'EX', ex],
  ]);
  return { link, code, poll };
}
async function finish(email, mkt, poll, pv) {
  const id = await ensureAccount(email, mkt, pv);
  const session = await newSession(id);
  // Hand a second session to the waiting tab, if it's still waiting.
  if (poll) { const s2 = await newSession(id); await redis([['SET', 'poll:' + sha(poll), s2, 'XX', 'EX', '600']]); }
  return { id, session };
}
export async function useLink(link) {
  const k = 'ml:' + sha(link);
  const r = await redis([['GET', k], ['DEL', k]]);
  if (!r || !r[0]) return null;
  let rec; try { rec = JSON.parse(r[0]); } catch (e) { return null; }
  await redis([['DEL', 'mc:' + idOf(rec.email, rec.pv)]]);
  return finish(rec.email, rec.mkt, rec.poll, rec.pv);
}
export async function useCode(email, code, pv) {
  const k = 'mc:' + idOf(email, pv);
  const r = await redis([['GET', k]]);
  if (!r || !r[0]) return { error: 'expired' };
  let rec; try { rec = JSON.parse(r[0]); } catch (e) { return { error: 'expired' }; }
  if (rec.tries >= 5) { await redis([['DEL', k]]); return { error: 'expired' }; }
  if (rec.code !== sha(String(code || '').replace(/\D/g, ''))) {
    await redis([['SET', k, JSON.stringify({ ...rec, tries: rec.tries + 1 }), 'KEEPTTL']]);
    return { error: 'wrong' };
  }
  await redis([['DEL', k]]);
  return finish(email, rec.mkt, null, pv);
}
export async function checkPoll(poll) {
  const k = 'poll:' + sha(poll);
  const r = await redis([['GET', k]]);
  if (!r || !r[0]) return { state: 'expired' };
  if (r[0] === '-') return { state: 'waiting' };
  await redis([['DEL', k]]);
  return { state: 'done', session: r[0] };
}

// A signed token for one-click unsubscribe links in emails.
const unsubKey = () => sha('perdoor-unsub|' + (env('ADMIN_PASSWORD') || 'perdoor'));
export const unsubToken = (id) => id + '.' + crypto.createHmac('sha256', unsubKey()).update(id).digest('base64url').slice(0, 22);
export function unsubId(t) {
  const [id, sig] = String(t || '').split('.');
  if (!id || !sig) return null;
  const good = crypto.createHmac('sha256', unsubKey()).update(id).digest('base64url').slice(0, 22);
  return sig.length === good.length && crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(good)) ? id : null;
}

// ---- Email (Resend) ----
export const siteUrl = (req) => env('SITE_URL') || ((req && req.headers && req.headers.host) ? (String(req.headers['x-forwarded-proto'] || 'https').split(',')[0] + '://' + req.headers.host) : 'https://perdoor.com');
export const emailReady = () => !!env('RESEND_API_KEY');
export async function sendEmail({ to, subject, html, text }) {
  const key = env('RESEND_API_KEY');
  if (!key) return false;
  try {
    const r = await fetch((env('RESEND_BASE') || 'https://api.resend.com') + '/emails', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: env('EMAIL_FROM') || 'perdoor <hello@perdoor.com>', to: [to], subject, html, text, ...(env('EMAIL_REPLY_TO') ? { reply_to: env('EMAIL_REPLY_TO') } : {}) }),
    });
    if (!r.ok) console.warn('[email] HTTP', r.status, (await r.text()).slice(0, 300));
    return r.ok;
  } catch (e) { console.warn('[email] failed', e && e.message); return false; }
}

// Small public view of an account for the browser.
export function publicAccount(a) {
  if (!a) return null;
  const al = allowance(a);
  return { email: a.email, name: a.name || '', company: a.company || '', notify: !!a.notify, plan: a.plan, planName: PLANS[a.plan].name, interval: a.interval, status: a.status, left: al.left, planLeft: al.planLeft, credits: a.credits, freeUsed: a.freeUsed, usedMonth: a.usedMonth, monthly: PLANS[a.plan].monthly || 0, freeTotal: PLANS.free.total, mkt: a.mkt, sync: !!a.sync, vault: !!a.vault, remind: !!a.remind, prepBy: a.prepBy == null ? (a.name || '') : a.prepBy, prepFor: a.prepFor || '', billing: !!a.cust, renews: a.renews, cancelAt: a.cancelAt, resets: a.plan !== 'free' && a.period ? a.period.next : 0 };
}

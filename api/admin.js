// /api/admin: Brent's private admin. One password (ADMIN_PASSWORD in Vercel), a signed cookie for 30 days.
// GET  ?view=me | ?view=summary&days=30
// POST {action:'login', password} | {action:'logout'} | {action:'sponsors', sponsors:[...]}
import crypto from 'node:crypto';
import { setBeta, makeInvite, stopInvite, betaView, allowEmails, dropEmail } from './_beta.js';
import { refreshRdc, rdcMeta } from './_rdc.js';
import { redis, hasStore, day, getSponsors, saveSponsors, getLimits, saveLimits, LIMIT_DEFAULTS } from './_store.js';

const env = (name) => process.env[name] || Object.entries(process.env).find(([k]) => k.toUpperCase() === name)?.[1];
const PASS = () => env('ADMIN_PASSWORD') || '';
const COOKIE = 'pd_admin';
const DAYS = 30;
const key = () => crypto.createHash('sha256').update('perdoor-admin|' + PASS()).digest();
const sign = (v) => crypto.createHmac('sha256', key()).update(v).digest('base64url');
const token = () => { const exp = String(Date.now() + DAYS * 864e5); return exp + '.' + sign(exp); };
const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
function signedIn(req) {
  if (!PASS()) return false;
  const c = String(req.headers.cookie || '').split(/;\s*/).find((p) => p.startsWith(COOKIE + '='));
  if (!c) return false;
  const [exp, sig] = c.slice(COOKIE.length + 1).split('.');
  return !!(exp && sig && Number(exp) > Date.now() && same(sig, sign(exp)));
}
const setCookie = (res, v, maxAge) => res.setHeader('Set-Cookie', `${COOKIE}=${v}; Path=/api/admin; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`);
const ipOf = (req) => String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex');
  let b = req.body;
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { b = {}; } }
  b = b || {};

  if (req.method === 'POST' && b.action === 'login') {
    if (!PASS()) return res.status(503).json({ error: 'Set ADMIN_PASSWORD in Vercel first, then redeploy.' });
    // Slow down guessing: at most 8 tries per 15 minutes from one address (needs the database).
    const lk = 'login:' + crypto.createHash('sha256').update(ipOf(req)).digest('hex').slice(0, 16);
    const r = await redis([['INCR', lk], ['EXPIRE', lk, '900']]);
    if (r && r[0] > 8) return res.status(429).json({ error: 'Too many tries. Wait 15 minutes and try again.' });
    await new Promise((ok) => setTimeout(ok, 400));
    if (!same(crypto.createHash('sha256').update(String(b.password || '')).digest('hex'), crypto.createHash('sha256').update(PASS()).digest('hex'))) {
      return res.status(401).json({ error: 'That password isn’t right.' });
    }
    await redis([['DEL', lk]]);
    setCookie(res, token(), DAYS * 86400);
    return res.status(200).json({ ok: true });
  }
  if (req.method === 'POST' && b.action === 'logout') { setCookie(res, '', 0); return res.status(200).json({ ok: true }); }

  // Monthly market-data job: run by Vercel's scheduler (or the Refresh button below). At most once an hour.
  if ((req.query || {}).job === 'rdc') {
    const cron = env('CRON_SECRET') ? String(req.headers.authorization || '') === 'Bearer ' + env('CRON_SECRET') : /vercel-cron/i.test(String(req.headers['user-agent'] || ''));
    if (!cron && !signedIn(req)) return res.status(401).json({ error: 'signin' });
    const lock = await redis([['SET', 'rdc:lock', '1', 'NX', 'EX', '3600']]);
    if (!lock || lock[0] !== 'OK') return res.status(429).json({ error: 'The market data was refreshed less than an hour ago.', meta: await rdcMeta() });
    try { return res.status(200).json({ ok: true, meta: await refreshRdc() }); }
    catch (e) { await redis([['DEL', 'rdc:lock']]); return res.status(502).json({ error: String(e && e.message || e).slice(0, 300) }); }
  }
  if (!signedIn(req)) return res.status(401).json({ error: 'signin', configured: !!PASS() });

  if (req.method === 'POST' && b.action === 'sponsors') {
    const clean = cleanSponsors(b.sponsors);
    if (!clean) return res.status(400).json({ error: 'Check the sponsor details: each needs a name, a link and a line of text.' });
    if (!hasStore()) return res.status(503).json({ error: 'The database isn’t connected yet, so sponsors can’t be saved.' });
    return (await saveSponsors(clean)) ? res.status(200).json({ ok: true, sponsors: clean }) : res.status(502).json({ error: 'Couldn’t save. Try again.' });
  }

  // Private beta: the switch, new invites, and pausing an invite.
  if (req.method === 'POST' && b.action === 'beta') {
    if (!hasStore()) return res.status(503).json({ error: 'The database isn’t connected yet.' });
    if (b.op === 'on' || b.op === 'off') await setBeta(b.op === 'on');
    else if (b.op === 'invite') { const code = await makeInvite(b.label); return res.status(200).json({ ok: true, code, beta: await betaView() }); }
    else if (b.op === 'toggle-invite') await stopInvite(b.code);
    else if (b.op === 'allow') { const n = await allowEmails(b.emails, b.name); if (!n) return res.status(400).json({ error: 'Type one or more email addresses.' }); }
    else if (b.op === 'drop') await dropEmail(b.email);
    return res.status(200).json({ ok: true, beta: await betaView() });
  }

  if (req.method === 'POST' && b.action === 'limits') {
    const n = (v, lo, hi, d) => { const x = Number(v); return Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : d; };
    const l = { capUsd: n(b.capUsd, 0, 10000, LIMIT_DEFAULTS.capUsd), perDay: Math.round(n(b.perDay, 1, 1000, LIMIT_DEFAULTS.perDay)), asksPerDay: Math.round(n(b.asksPerDay, 1, 5000, LIMIT_DEFAULTS.asksPerDay)) };
    if (!hasStore()) return res.status(503).json({ error: 'The database isn’t connected yet.' });
    return (await saveLimits(l)) ? res.status(200).json({ ok: true, limits: l }) : res.status(502).json({ error: 'Couldn’t save. Try again.' });
  }

  if (req.method === 'GET') {
    const view = String((req.query && req.query.view) || 'me');
    if (view === 'me') return res.status(200).json({ ok: true, store: hasStore() });
    if (view === 'rdc') return res.status(200).json({ meta: await rdcMeta() });
    if (view === 'beta') return res.status(200).json(await betaView());
    if (view === 'issues') {
      const [l] = (await redis([['LRANGE', 'issues', '0', '99']])) || [[]];
      return res.status(200).json({ issues: (l || []).map((x) => { try { return JSON.parse(x); } catch (e) { return null; } }).filter(Boolean) });
    }
    if (view === 'accounts') {
      const [ids] = (await redis([['SMEMBERS', 'accts']])) || [[]];
      const list = (ids || []).slice(0, 20000);
      const rows = list.length ? (await redis(list.map((id) => ['HGETALL', 'acct:' + id]))) || [] : [];
      const toO = (a) => { const o = {}; if (Array.isArray(a)) for (let i = 0; i < a.length; i += 2) o[a[i]] = a[i + 1]; else if (a) Object.assign(o, a); return o; };
      const accounts = rows.map(toO).filter((a) => a.email).map((a) => ({ email: a.email, name: a.name || '', company: a.company || '', plan: a.plan || 'free', interval: a.interval || '', created: Number(a.created) || 0, last: Number(a.last) || 0, freeUsed: Number(a.freeUsed) || 0, credits: Number(a.credits) || 0, mkt: a.mkt !== '0', status: a.status || '', pv: a.pv === '1', runs: Number(a.runs) || 0, lastRun: Number(a.lastRun) || 0 }))
        .sort((x, y) => y.created - x.created);
      // Newsletter sign-ups from the site ("Get deal insights by email").
      const [subRaw] = (await redis([['HGETALL', 'subs']])) || [null];
      const so = toO(subRaw);
      const subscribers = Object.keys(so).map((email) => { let v = {}; try { v = JSON.parse(so[email]); } catch (e) { /* ignore */ } return { email, at: Number(v.at) || 0, src: v.src || '' }; }).sort((x, y) => y.at - x.at);
      return res.status(200).json({ accounts, subscribers, paywall: /^(on|1|true|yes)$/i.test(String(env('PAYWALL') || '')) });
    }
    const n = Math.min(400, Math.max(1, Number(req.query.days) || 30));
    const days = [];
    for (let i = n - 1; i >= 0; i--) days.push(day(Date.now() - i * 864e5));
    const out = await redis([...days.map((d) => ['HGETALL', 'd:' + d]), ['LRANGE', 'runs', '0', '199'], ['HGETALL', 'states']]);
    const toObj = (a) => { const o = {}; if (Array.isArray(a)) for (let i = 0; i < a.length; i += 2) o[a[i]] = Number(a[i + 1]) || 0; else if (a && typeof a === 'object') Object.assign(o, a); return o; };
    const series = days.map((d, i) => ({ day: d, ...toObj(out && out[i]) }));
    const runs = ((out && out[days.length]) || []).map((s) => { try { return JSON.parse(s); } catch (e) { return null; } }).filter(Boolean);
    const states = toObj(out && out[days.length + 1]);
    return res.status(200).json({ store: hasStore(), days: series, runs, states, sponsors: await getSponsors(), limits: await getLimits() });
  }
  return res.status(400).json({ error: 'Unknown request.' });
}

function cleanSponsors(list) {
  if (!Array.isArray(list) || list.length > 50) return null;
  const out = [];
  const ids = new Set();
  for (const s of list) {
    const name = String((s && s.name) || '').trim().slice(0, 60);
    const url = String((s && s.url) || '').trim().slice(0, 500);
    const line = String((s && s.line) || '').trim().slice(0, 240);
    if (!name || !line || !/^https?:\/\//i.test(url)) return null;
    let id = String(s.id || name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'sponsor';
    while (ids.has(id)) id += '-2';
    ids.add(id);
    const logo = String(s.logo || '').trim();
    const okLogo = !logo || /^\/sponsors\/[\w.-]+$/.test(logo) || /^https:\/\//i.test(logo) || (/^data:image\/(png|jpeg|webp|svg\+xml);base64,/.test(logo) && logo.length < 300000);
    if (!okLogo) return null;
    const t = s.target || {};
    const states = Array.isArray(t.states) ? t.states.map((x) => String(x).toUpperCase().trim()).filter((x) => /^[A-Z]{2}$/.test(x)).slice(0, 60) : [];
    out.push({
      id, live: !!s.live, name, url, line, logo: logo || '',
      cta: String(s.cta || 'Learn more').trim().slice(0, 40) || 'Learn more',
      target: { ...(states.length ? { states } : {}), ...(Number(t.minUnits) > 0 ? { minUnits: Math.round(Number(t.minUnits)) } : {}), ...(Number(t.maxUnits) > 0 ? { maxUnits: Math.round(Number(t.maxUnits)) } : {}) },
    });
  }
  return out;
}

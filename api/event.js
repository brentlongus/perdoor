// POST /api/event: anonymous counts (a visit, a share, a download, a sponsor view or click).
// No cookies, no IP or device is stored: only a +1 on today's tally.
// POST {issue:{kind, figure, note, page}} → "Something look wrong?" from a report: kept for the admin page,
// and emailed to the owner when email is set up. Only what the person typed and picked; never the document.
import crypto from 'node:crypto';
import { logEvent, redis } from './_store.js';
import { sendEmail, getAccount, emailReady } from './_account.js';
import { inboundReady, verifySignature, handleInbound } from './_inbound.js';
import { waitUntil } from '@vercel/functions';

async function rawBody(req) {
  if (typeof req.rawBody === 'string') return req.rawBody;
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) return JSON.stringify(req.body);
  if (typeof req.body === 'string') return req.body;
  const chunks = [];
  for await (const c of req) chunks.push(typeof c === 'string' ? Buffer.from(c) : c);
  return Buffer.concat(chunks).toString('utf8');
}

const clip = (s, n) => String(s || '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export default async function handler(req, res) {
  if (req.method === 'GET' && req.query && req.query.cron === 'reminders') return reminders(req, res);
  if (req.method !== 'POST') return res.status(405).end();
  const raw = await rawBody(req);
  // Email it in: Resend's email.received webhook. Answer right away, then do the work.
  if (req.query && req.query.inbound === 'resend') {
    if (!inboundReady() || !verifySignature(raw, req.headers)) return res.status(401).json({ error: 'Not allowed.' });
    let evt = null; try { evt = JSON.parse(raw); } catch (e) { evt = null; }
    const work = handleInbound(evt).catch((e) => console.error('inbound', e && e.message));
    try { waitUntil(work); } catch (e) { await work; }
    return res.status(200).json({ ok: true });
  }
  let b = null;
  try { b = JSON.parse(raw || '{}'); } catch (e) { b = {}; }
  b = b || {};
  if (b.issue && typeof b.issue === 'object') {
    const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown';
    const k = 'rl:iss:' + crypto.createHash('sha256').update(ip).digest('hex').slice(0, 16);
    const r = await redis([['INCR', k], ['EXPIRE', k, '3600', 'NX']]);
    if (r && r[0] > 20) return res.status(429).json({ error: 'Too many reports from here. Please try again later.' });
    const it = { at: Date.now(), kind: clip(b.issue.kind, 20), figure: clip(b.issue.figure, 80), note: clip(b.issue.note, 1000), page: clip(b.issue.page, 40) };
    if (!it.note && !(it.figure && it.kind !== 'feedback')) return res.status(400).json({ error: 'Tell us what looks wrong.' });
    await redis([['LPUSH', 'issues', JSON.stringify(it)], ['LTRIM', 'issues', '0', '499']]);
    await logEvent('issue').catch(() => {});
    const to = process.env.ISSUES_EMAIL || process.env.ADMIN_EMAIL;
    if (to) {
      const line = `${it.kind || 'report'}${it.figure ? ' · ' + it.figure : ''}`;
      await sendEmail({ to, subject: it.kind === 'feedback' ? 'perdoor: feedback (' + (it.figure || 'home') + ')' : 'perdoor: something looks wrong (' + line + ')', text: line + '\n\n' + it.note, html: `<p><b>${esc(line)}</b></p><p>${esc(it.note).replace(/\n/g, '<br>')}</p>` }).catch(() => {});
    }
    return res.status(200).json({ ok: true });
  }
  await logEvent(String(b.e || '').slice(0, 40), typeof b.sp === 'string' ? b.sp.slice(0, 60) : null).catch(() => {});
  res.status(204).end();
}

// GET /api/event?cron=reminders — run once a day by Vercel Cron (vercel.json). For each person who turned on
// key-date reminders, emails the dates coming up tomorrow in their own time zone. Each date is sent once.
// Set CRON_SECRET in Vercel so only the scheduler can run it.
async function reminders(req, res) {
  const secret = process.env.CRON_SECRET;
  const auth = String(req.headers.authorization || '');
  if (!secret || auth !== 'Bearer ' + secret) return res.status(401).json({ error: 'Not allowed.' });
  if (!emailReady()) return res.status(200).json({ sent: 0, note: 'email not set up' });
  const ids = (await redis([['SMEMBERS', 'rem:ids']]).catch(() => null) || [])[0] || [];
  const site = (process.env.SITE_URL || 'https://perdoor.com').replace(/\/$/, '');
  let sent = 0;
  for (const id of ids.slice(0, 2000)) {
    try {
      const [raw] = await redis([['GET', 'rem:' + id]]) || [];
      if (!raw) { await redis([['SREM', 'rem:ids', id]]); continue; }
      const { list = [], tz = 0 } = JSON.parse(raw);
      const a = await getAccount(id);
      if (!a || !a.email || a.remind === false) continue;
      // "Tomorrow" in the person's time zone (tz = minutes behind UTC, as the browser reports it).
      const local = new Date(Date.now() - tz * 60000);
      const t0 = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + 1) + tz * 60000;
      const due = list.filter((x) => x.at >= t0 - 3600000 && x.at < t0 + 86400000 - 3600000);
      const fresh = [];
      for (const x of due) {
        const k = 'remsent:' + id + ':' + crypto.createHash('sha256').update(x.n + '|' + x.t + '|' + x.at).digest('hex').slice(0, 16);
        const r = await redis([['SET', k, '1', 'NX', 'EX', String(10 * 86400)]]);
        if (r && r[0] === 'OK') fresh.push(x);
      }
      if (!fresh.length) continue;
      const lines = fresh.map((x) => (x.t || 'Key date') + ' for ' + x.n);
      const subject = fresh.length === 1 ? 'Tomorrow: ' + lines[0] : 'Tomorrow: ' + fresh.length + ' key dates';
      const html = '<div style="font-family:Inter,Segoe UI,Arial,sans-serif;color:#0F172A;max-width:480px;padding:24px">'
        + '<div style="font-size:20px;font-weight:700"><span style="color:#111827">per</span><span style="color:#1E3A8A">door</span></div>'
        + '<p style="font-size:16px;margin:20px 0 8px">Coming up tomorrow:</p><ul style="font-size:15px;line-height:1.6;padding-left:20px;margin:0 0 20px">'
        + fresh.map((x) => '<li><strong>' + esc(x.t || 'Key date') + '</strong> for ' + esc(x.n) + '</li>').join('') + '</ul>'
        + '<a href="' + site + '/" style="display:inline-block;background:#1E3A8A;color:#FFFFFF;text-decoration:none;font-weight:600;font-size:15px;padding:11px 20px;border-radius:8px">Open Your properties</a>'
        + '<p style="font-size:12.5px;color:#6B7280;margin-top:24px">You asked perdoor to remind you about key dates. Turn this off in <a href="' + site + '/account" style="color:#6B7280">your account</a>.</p></div>';
      await sendEmail({ to: a.email, subject, html, text: 'Coming up tomorrow:\n' + lines.map((l) => '- ' + l).join('\n') + '\n\n' + site + '/\n\nTurn off reminders in your account: ' + site + '/account' });
      sent += 1;
    } catch (e) { /* next person */ }
  }
  return res.status(200).json({ sent });
}

export const config = { api: { bodyParser: false } };

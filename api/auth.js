// /api/auth: email sign-in and the signed-in account.
// GET                       → { paywall, account }   (account is null when not signed in)
// GET ?poll=…               → { state: 'waiting' | 'done' | 'expired', session? }
// GET ?unsub=…              → unsubscribes from product emails, shows a short page
// POST {action:'start', email, mkt}      → emails a sign-in link and code; returns { poll }
// POST {action:'link', token}            → { session, account }
// POST {action:'code', email, code}      → { session, account }
// POST {action:'prefs', mkt?, sync?, name?, notify?}     → { account }  (turning sync off deletes the reports kept in the account)
// POST {action:'activity'}               → { activity }
// POST {action:'reports'}                → { reports: { list, gone, at } | null }   (only when sync is on)
// POST {action:'reports', put:{list,gone}} → { ok }
// POST {action:'vault', op:'status'|'on'|'off'|'key'|'list'|'add'|'del'|'clear'} → the file vault (_vault.js)
// POST {type:'blob.generate-client-token', ...} → an upload token for the vault (Vercel Blob client upload)
// POST {action:'signout'}
// POST {action:'subscribe', email, src} → { ok }   (newsletter sign-up; also added to the Resend audience when RESEND_AUDIENCE_ID is set)
import crypto from 'node:crypto';
import { redis, hasStore } from './_store.js';
import { vaultAction, vaultUploadToken, vaultReady } from './_vault.js';
import { inboxAddress, takeInbox, inboundReady } from './_inbound.js';
import { betaOn, inviteOf, inviteOk, noteSignup, emailAllowed } from './_beta.js';
import { isPreview, paywallOn, cleanEmail, startSignIn, useLink, useCode, checkPoll, accountFromReq, getAccount, publicAccount, endSession, bearer, setFields, sendEmail, emailReady, siteUrl, unsubToken, unsubId, PLANS, activityOf, idOf } from './_account.js';

const ipOf = (req) => String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown';
const hash = (s) => crypto.createHash('sha256').update(String(s)).digest('hex').slice(0, 16);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  let b = req.body;
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { b = {}; } }
  b = b || {};
  const q = req.query || {};

  if (req.method === 'GET' && q.unsub) {
    const id = unsubId(q.unsub);
    if (id) await setFields(id, { mkt: '0' });
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.status(200).end(`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>perdoor</title><body style="font-family:Inter,system-ui,sans-serif;max-width:460px;margin:80px auto;padding:0 24px;color:#0F172A"><h1 style="font-size:22px">${id ? 'You’re unsubscribed' : 'That link didn’t work'}</h1><p style="color:#55554F;line-height:1.55">${id ? 'You won’t get product news from perdoor. You’ll still get sign-in links and receipts when you ask for them.' : 'Try the unsubscribe link in your most recent email, or reply to it and we’ll take care of it.'}</p><p><a href="/" style="color:#1E3A8A">Go to perdoor</a></p></body>`);
  }

  if (req.method === 'GET' && q.poll) {
    return res.status(200).json(await checkPoll(String(q.poll).slice(0, 64)));
  }

  if (req.method === 'GET') {
    const a = await accountFromReq(req);
    return res.status(200).json({ beta: await betaOn(), paywall: paywallOn() || isPreview(req), preview: isPreview(req), account: publicAccount(a), plans: { pro: PLANS.pro, plus: PLANS.plus, free: PLANS.free } });
  }

  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST.' });
  if (!hasStore()) return res.status(503).json({ error: 'Sign-in isn’t set up yet.' });

  if (b.action === 'subscribe') {
    const email = cleanEmail(b.email);
    if (!email) return res.status(400).json({ error: 'Check your email address.' });
    const ki = 'rl:sub:' + hash(ipOf(req));
    const r = await redis([['INCR', ki], ['EXPIRE', ki, '3600', 'NX']]);
    if (r && r[0] > 10) return res.status(429).json({ error: 'Too many sign-ups from here. Please try again later.' });
    if (!hasStore()) return res.status(503).json({ error: 'Sign-up isn’t available right now.' });
    await redis([['HSETNX', 'subs', email, JSON.stringify({ at: Date.now(), src: String(b.src || '').slice(0, 40) })]]);
    // Also into the Resend audience used for Broadcasts, when one is set up. Never blocks the sign-up.
    const key = process.env.RESEND_API_KEY, aud = process.env.RESEND_AUDIENCE_ID;
    if (key && aud && !isPreview(req)) {
      try { await fetch('https://api.resend.com/audiences/' + encodeURIComponent(aud) + '/contacts', { method: 'POST', headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' }, body: JSON.stringify({ email, unsubscribed: false }) }); } catch (e) { /* kept in perdoor's list either way */ }
    }
    return res.status(200).json({ ok: true });
  }

  if (b.action === 'start') {
    const email = cleanEmail(b.email);
    if (!email) return res.status(400).json({ error: 'Check your email address.' });
    const pv = isPreview(req);
    if (!pv && !emailReady()) return res.status(503).json({ error: 'Sign-in email isn’t set up yet. Please try again later.' });
    // At most 5 emails an hour to one address and 15 an hour from one network.
    const ke = 'rl:se:' + hash(email), ki = 'rl:si:' + hash(ipOf(req));
    const r = await redis([['INCR', ke], ['EXPIRE', ke, '3600', 'NX'], ['INCR', ki], ['EXPIRE', ki, '3600', 'NX']]);
    if (r && (r[0] > 5 || r[2] > 15)) return res.status(429).json({ error: 'Too many sign-in emails. Please wait a bit and try again.' });
    // Private beta: a new account needs an invite. People who already have an account can always sign in.
    if (!pv && await betaOn()) {
      const known = await getAccount(idOf(email, false)).catch(() => null);
      if (!known) {
        const inv = await inviteOk(inviteOf(req, b)) || (await emailAllowed(email) ? { code: 'APPROVED' } : null);
        if (!inv) return res.status(403).json({ error: 'perdoor is in private beta right now. Use the email address your invite went to, or open your invite link on this device. To ask for an invite, email hello@perdoor.com.', code: 'beta' });
        await noteSignup(email, inv.code);
      }
    }
    const { link, code, poll } = await startSignIn(email, b.mkt !== false, pv);
    const url = siteUrl(req) + '/signin?t=' + encodeURIComponent(link);
    // Preview: nothing is emailed; the page shows the code and link instead.
    if (pv) return res.status(200).json({ ok: true, poll, preview: { code, link: '/signin?t=' + encodeURIComponent(link) } });
    const ok = await sendEmail({
      to: email,
      subject: 'Your perdoor sign-in code: ' + code,
      text: `Sign in to perdoor:\n${url}\n\nOr enter this code: ${code}\n\nThe link and code work for 20 minutes. If you didn’t ask for this, you can ignore this email.`,
      html: signInHtml(url, code),
    });
    if (!ok) return res.status(502).json({ error: 'We couldn’t send the email. Please try again.' });
    return res.status(200).json({ ok: true, poll });
  }

  if (b.action === 'link') {
    const out = await useLink(String(b.token || '').slice(0, 64));
    if (!out) return res.status(400).json({ error: 'This sign-in link has expired or was already used. Ask for a new one.' });
    return res.status(200).json({ session: out.session, account: publicAccount(await getAccount(out.id)) });
  }

  if (b.action === 'code') {
    const email = cleanEmail(b.email);
    if (!email) return res.status(400).json({ error: 'Check your email address.' });
    const out = await useCode(email, b.code, isPreview(req));
    if (out.error === 'wrong') return res.status(400).json({ error: 'That code isn’t right. Check the email and try again.' });
    if (out.error) return res.status(400).json({ error: 'That code has expired. Ask for a new one.' });
    return res.status(200).json({ session: out.session, account: publicAccount(await getAccount(out.id)) });
  }

  if (b.action === 'signout') { await endSession(bearer(req)); return res.status(200).json({ ok: true }); }

  // Test mode: start over as a new customer. Clears the guest count for this network and, for a preview account, its plan and use.
  if (b.action === 'preview-reset') {
    if (!isPreview(req)) return res.status(403).json({ error: 'Test mode only.' });
    const g = 'gx:pv:' + crypto.createHash('sha256').update('perdoor-guest|' + ipOf(req)).digest('base64url').slice(0, 22);
    const cmds = [['DEL', g]];
    const pa = await accountFromReq(req).catch(() => null);
    if (pa && pa.pv) {
      await setFields(pa.id, { plan: 'free', interval: '', status: '', sub: '', renews: 0, cancelAt: 0, anchor: 0, freeUsed: 0, credits: 0, vault: '0', sync: '0' });
      cmds.push(['DEL', 'use:' + pa.id + ':' + pa.period.key], ['DEL', 'rpts:' + pa.id]);
      await vaultAction({ ...pa, vault: true }, { op: 'clear' }, setFields).catch(() => {});
      await endSession(bearer(req));
    }
    await redis(cmds);
    return res.status(200).json({ ok: true });
  }
  const a = await accountFromReq(req);
  if (!a) return res.status(401).json({ error: 'signin' });
  // The file vault (see _vault.js). Vercel Blob's upload flow posts {type:'blob.generate-client-token', ...}.
  if (b.type === 'blob.generate-client-token' || b.type === 'blob.upload-completed') {
    if (!vaultReady()) return res.status(503).json({ error: 'File storage isn’t set up yet.' });
    try { return res.status(200).json(await vaultUploadToken(req, b, a)); } catch (e) { return res.status(400).json({ error: String((e && e.message) || 'Upload refused.') }); }
  }
  if (b.action === 'vault') { const [code, json] = await vaultAction(a, b, setFields); return res.status(code).json(json); }
  if (b.action === 'prefs') {
    const f = {};
    if (typeof b.mkt === 'boolean') f.mkt = b.mkt ? '1' : '0';
    if (typeof b.name === 'string') f.name = b.name.replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 60);
    if (typeof b.company === 'string') f.company = b.company.replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 80);
    if (typeof b.notify === 'boolean') f.notify = b.notify ? '1' : '0';
    if (typeof b.prepBy === 'string') f.prepBy = b.prepBy.replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 80);
    if (typeof b.prepFor === 'string') f.prepFor = b.prepFor.replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 80);
    if (typeof b.remind === 'boolean') f.remind = b.remind ? '1' : '0';
    if (typeof b.sync === 'boolean') { f.sync = b.sync ? '1' : '0'; if (!b.sync) await redis([['DEL', 'rpts:' + a.id]]); }
    await setFields(a.id, f);
    return res.status(200).json({ account: publicAccount(await getAccount(a.id)) });
  }
  if (b.action === 'reports') {
    if (!a.sync) return res.status(200).json({ reports: null });
    if (b.put && typeof b.put === 'object') {
      const list = Array.isArray(b.put.list) ? b.put.list.slice(0, 60) : [];
      const gone = Array.isArray(b.put.gone) ? b.put.gone.slice(-200).map((g) => ({ k: String((g && g.k) || '').slice(0, 300), at: Number(g && g.at) || 0 })) : [];
      const json = JSON.stringify({ list, gone, at: Date.now() });
      if (json.length > 900000) return res.status(413).json({ error: 'Too much to keep in your account. Remove a few reports and try again.' });
      await redis([['SET', 'rpts:' + a.id, json]]);
      return res.status(200).json({ ok: true });
    }
    const r = await redis([['GET', 'rpts:' + a.id]]);
    let rep = null; try { rep = r && r[0] ? JSON.parse(r[0]) : null; } catch (e) { rep = null; }
    return res.status(200).json({ reports: rep });
  }
  // Key-date reminders: the upcoming dates (deal name, what, when) this person asked to be emailed about.
  if (b.action === 'reminders') {
    const list = (Array.isArray(b.list) ? b.list : []).slice(0, 60).map((x) => ({
      n: String((x && x.n) || '').replace(/[\u0000-\u001f<>]/g, '').slice(0, 80),
      t: String((x && x.t) || '').replace(/[\u0000-\u001f<>]/g, '').slice(0, 40),
      at: Number(x && x.at) || 0,
    })).filter((x) => x.n && x.at > Date.now() - 864e5);
    const tz = Math.max(-840, Math.min(840, Number(b.tz) || 0));
    if (list.length) await redis([['SET', 'rem:' + a.id, JSON.stringify({ list, tz, at: Date.now() })], ['SADD', 'rem:ids', a.id]]);
    else await redis([['DEL', 'rem:' + a.id], ['SREM', 'rem:ids', a.id]]);
    return res.status(200).json({ ok: true });
  }
  // Email it in: the person's private address, and the X-Rays waiting from emails they forwarded.
  if (b.action === 'inbox') return res.status(200).json({ address: await inboxAddress(a.id), ready: inboundReady(), items: b.take ? await takeInbox(a.id) : [] });
  if (b.action === 'activity') return res.status(200).json({ activity: await activityOf(a.id) });
  return res.status(400).json({ error: 'Unknown request.' });
}

function signInHtml(url, code) {
  return `<!doctype html><html><body style="margin:0;background:#F7F8FA;font-family:Inter,Segoe UI,Arial,sans-serif;color:#0F172A">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:40px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#FFFFFF;border:1px solid #E4E8F0;border-radius:12px">
<tr><td style="padding:32px 32px 8px;font-size:20px;font-weight:700;letter-spacing:-0.02em"><span style="color:#4B5563">per</span><span style="color:#1E3A8A">door</span></td></tr>
<tr><td style="padding:8px 32px 0;font-size:16px;line-height:1.55;color:#1F2937">Click below to sign in to perdoor. If you started a report, it carries on in the tab you left open.</td></tr>
<tr><td style="padding:24px 32px"><a href="${esc(url)}" style="display:inline-block;background:#1E3A8A;color:#FFFFFF;text-decoration:none;font-weight:600;font-size:15px;padding:12px 22px;border-radius:8px">Sign in to perdoor</a></td></tr>
<tr><td style="padding:0 32px 8px;font-size:14px;color:#55554F">Or enter this code:</td></tr>
<tr><td style="padding:0 32px 24px;font-size:28px;font-weight:700;letter-spacing:0.18em;color:#0F172A">${esc(code)}</td></tr>
<tr><td style="padding:16px 32px 28px;border-top:1px solid #E4E8F0;font-size:13px;line-height:1.5;color:#6B7280">The link and code work for 20 minutes. If you didn’t ask for this, you can ignore this email.</td></tr>
</table></td></tr></table></body></html>`;
}

// For product-news emails sent later: the one-click unsubscribe link for an account.
export const unsubscribeUrl = (req, id) => siteUrl(req) + '/api/auth?unsub=' + encodeURIComponent(unsubToken(id));

// Email it in: forward a broker's email to your private perdoor address and each attachment (OM, rent roll or T12)
// is X-Rayed. Resend receives the mail and calls /api/event?inbound=resend (email.received).
// Files are read once and not kept. Only the extracted result is held, encrypted, until the person next opens
// perdoor (at most 7 days); their browser then turns it into a normal saved report and it's deleted here.
import crypto from 'node:crypto';
import { redis } from './_store.js';
import { env, getAccount, sendEmail } from './_account.js';

const KEEP = 7 * 86400;
const MAX_FILES = 4;
const MAX_BYTES = 30 * 1024 * 1024;
export const inboundDomain = () => (env('INBOUND_DOMAIN') || '').trim().toLowerCase();
export const inboundReady = () => !!(inboundDomain() && env('RESEND_WEBHOOK_SECRET') && env('RESEND_API_KEY'));

// The person's private address, made on first ask: deals-<token>@<INBOUND_DOMAIN>.
export async function inboxAddress(id) {
  if (!inboundReady()) return '';
  const [have] = await redis([['GET', 'inaddr:' + id]]) || [];
  let tok = have;
  if (!tok) {
    tok = crypto.randomBytes(6).toString('base64url').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 8);
    await redis([['SET', 'inaddr:' + id, tok], ['SET', 'intok:' + tok, id]]);
  }
  return 'deals-' + tok + '@' + inboundDomain();
}

// Resend signs webhooks the Svix way: HMAC-SHA256 of "id.timestamp.body" with the base64 secret after "whsec_".
export function verifySignature(raw, headers) {
  const secret = env('RESEND_WEBHOOK_SECRET') || '';
  const id = headers['svix-id'], ts = headers['svix-timestamp'], sigs = String(headers['svix-signature'] || '');
  if (!secret || !id || !ts || !sigs) return false;
  if (Math.abs(Date.now() / 1000 - Number(ts)) > 600) return false;
  const key = Buffer.from(secret.replace(/^whsec_/, ''), 'base64');
  const want = crypto.createHmac('sha256', key).update(id + '.' + ts + '.' + raw).digest('base64');
  return sigs.split(' ').some((s) => { const v = s.split(',')[1] || ''; return v.length === want.length && crypto.timingSafeEqual(Buffer.from(v), Buffer.from(want)); });
}

// Encrypted at rest with a key the server holds (never sent to the browser).
const boxKey = () => crypto.createHash('sha256').update('perdoor-inbox|' + (env('INBOX_KEY') || env('RESEND_WEBHOOK_SECRET') || 'perdoor')).digest();
const seal = (obj) => { const iv = crypto.randomBytes(12); const c = crypto.createCipheriv('aes-256-gcm', boxKey(), iv); const enc = Buffer.concat([c.update(JSON.stringify(obj), 'utf8'), c.final()]); return Buffer.concat([iv, c.getAuthTag(), enc]).toString('base64'); };
const open = (s) => { const b = Buffer.from(s, 'base64'); const d = crypto.createDecipheriv('aes-256-gcm', boxKey(), b.subarray(0, 12)); d.setAuthTag(b.subarray(12, 28)); return JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8')); };

// The browser picks up what's waiting, and it's deleted here.
export async function takeInbox(id) {
  const [list] = await redis([['LRANGE', 'inbox:' + id, '0', '19']]) || [];
  if (!list || !list.length) return [];
  await redis([['DEL', 'inbox:' + id]]);
  return list.map((s) => { try { return open(s); } catch (e) { return null; } }).filter(Boolean);
}

const extOf = (n) => (String(n || '').toLowerCase().match(/\.([a-z0-9]+)$/) || [])[1] || '';
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

async function resend(path) {
  const r = await fetch((env('RESEND_BASE') || 'https://api.resend.com') + path, { headers: { Authorization: 'Bearer ' + env('RESEND_API_KEY') } });
  if (!r.ok) throw new Error('resend ' + r.status);
  return r.json();
}

// One file → what /api/xray expects.
async function prepare(name, buf) {
  const ext = extOf(name);
  if (ext === 'pdf') {
    if (!/%PDF/.test(buf.subarray(0, 1024).toString('latin1'))) throw new Error('That PDF looks damaged or empty.');
    if (/\/Encrypt\s/.test(buf.subarray(0, 4096).toString('latin1')) || /\/Encrypt\s/.test(buf.subarray(Math.max(0, buf.length - 65536)).toString('latin1'))) throw new Error('It’s password-protected.');
    return { name, kind: 'pdf', data: buf.toString('base64') };
  }
  if (ext === 'xlsx' || ext === 'xlsm') {
    const { default: readXlsx } = await import('read-excel-file/node');
    const sheets = await readXlsx(buf);
    let text = '';
    for (const sh of sheets) { text += `\n\n--- Sheet: ${sh.sheet} ---\n`; for (const row of sh.data) { const cells = row.map((c) => (c == null ? '' : c instanceof Date ? c.toISOString().slice(0, 10) : String(c))); if (cells.some((c) => c.trim())) text += cells.join(' | ') + '\n'; } }
    return { name, kind: 'text', text: text.slice(0, 400000) };
  }
  if (ext === 'csv' || ext === 'tsv' || ext === 'txt') return { name, kind: 'text', text: buf.toString('utf8').slice(0, 400000) };
  throw new Error('perdoor reads PDF, Excel (.xlsx) and CSV files.');
}

// Runs /api/xray in this process for the account, and returns its JSON.
async function runXray(acct, body) {
  const { default: handler } = await import('./xray.js');
  return new Promise((resolve) => {
    const req = { method: 'POST', body, headers: { 'x-forwarded-for': 'inbound-' + acct.id }, socket: {}, __acct: acct };
    const res = { statusCode: 200, status(c) { this.statusCode = c; return this; }, json(j) { resolve({ status: this.statusCode, json: j }); return this; }, setHeader() {}, end() { resolve({ status: this.statusCode, json: null }); } };
    handler(req, res).catch((e) => resolve({ status: 500, json: { error: String(e && e.message) } }));
  });
}

// The webhook's work, after it has answered Resend.
export async function handleInbound(evt) {
  if (!evt || evt.type !== 'email.received' || !evt.data) return;
  const d = evt.data;
  const emailId = String(d.email_id || d.id || '');
  if (!emailId) return;
  const [first] = await redis([['SET', 'insee:' + emailId, '1', 'NX', 'EX', String(7 * 86400)]]) || [];
  if (first !== 'OK') return;
  const dom = inboundDomain();
  const rcpt = [].concat(d.to || []).map((x) => String(x).toLowerCase().replace(/^.*</, '').replace(/>.*$/, '').trim()).find((x) => x.endsWith('@' + dom) && x.startsWith('deals-'));
  if (!rcpt) return;
  const tok = rcpt.slice(6, rcpt.indexOf('@'));
  const [id] = await redis([['GET', 'intok:' + tok]]) || [];
  if (!id) return;
  const acct = await getAccount(id);
  if (!acct || !acct.email) return;
  const from = String(d.from || '').toLowerCase().replace(/^.*</, '').replace(/>.*$/, '').trim();
  // Only mail from the account's own address is read.
  if (from !== String(acct.email).toLowerCase()) return;

  const site = (env('SITE_URL') || 'https://perdoor.com').replace(/\/$/, '');
  const done = [], failed = [];
  let atts = [];
  try { const j = await resend('/emails/receiving/' + encodeURIComponent(emailId) + '/attachments'); atts = (j && (j.data || j.attachments)) || []; } catch (e) { atts = []; }
  const usable = atts.filter((a) => ['pdf', 'xlsx', 'xlsm', 'csv'].includes(extOf(a.filename)));
  if (!usable.length) failed.push({ name: atts.length ? atts.map((a) => a.filename).join(', ') : '(no attachment)', why: atts.length ? 'perdoor reads PDF, Excel (.xlsx) and CSV files.' : 'There was no file attached. Forward the email with the OM, rent roll or T12 attached.' });
  const skipped = usable.length ? atts.filter((a) => !usable.includes(a) && !/^image\/|\.(png|jpe?g|gif)$/i.test(String(a.content_type || a.filename))) : [];
  if (skipped.length) failed.push({ name: skipped.map((a) => a.filename).join(', '), why: 'perdoor reads PDF, Excel (.xlsx) and CSV files.' });
  for (const a of usable.slice(0, MAX_FILES)) {
    const name = String(a.filename || 'file').slice(0, 200);
    try {
      if (Number(a.size) > MAX_BYTES) throw new Error('It’s over 30 MB. Upload it on perdoor.com instead, where large PDFs are compressed first.');
      const r = await fetch(a.download_url);
      if (!r.ok) throw new Error('We couldn’t download it.');
      const buf = Buffer.from(await r.arrayBuffer());
      const body = await prepare(name, buf);
      const out = await runXray(acct, body);
      if (out.status !== 200 || !out.json || !out.json.type) throw new Error((out.json && out.json.error) || 'We couldn’t read it.');
      const item = { at: Date.now(), file: name, subject: String(d.subject || '').slice(0, 200), type: out.json.type, data: out.json.data };
      await redis([['RPUSH', 'inbox:' + id, seal(item)], ['EXPIRE', 'inbox:' + id, String(KEEP)]]);
      const p = (out.json.data && out.json.data.property) || {};
      done.push({ name, what: (out.json.type === 'om' ? 'OM' : out.json.type === 'rent_roll' ? 'Rent roll' : 'T12') + ' X-Ray' + (p.name ? ' of ' + p.name : '') });
    } catch (e) { failed.push({ name, why: String((e && e.message) || 'We couldn’t read it.') }); }
  }
  if (usable.length > MAX_FILES) failed.push({ name: usable.slice(MAX_FILES).map((a) => a.filename).join(', '), why: 'Up to 4 files per email. Send the rest in another email.' });

  const subject = done.length ? (done.length === 1 ? 'Ready: your ' + done[0].what : 'Ready: ' + done.length + ' reports from your email') : 'We couldn’t run that email';
  const html = '<div style="font-family:Inter,Segoe UI,Arial,sans-serif;color:#0F172A;max-width:480px;padding:24px">'
    + '<div style="font-size:20px;font-weight:700"><span style="color:#111827">per</span><span style="color:#1E3A8A">door</span></div>'
    + (done.length ? '<p style="font-size:16px;margin:20px 0 8px">Your reports are ready:</p><ul style="font-size:15px;line-height:1.6;padding-left:20px;margin:0 0 16px">' + done.map((x) => '<li>' + esc(x.what) + '</li>').join('') + '</ul>' : '')
    + (failed.length ? '<p style="font-size:15px;margin:16px 0 8px">' + (done.length ? 'These didn’t work:' : 'We couldn’t X-Ray this email:') + '</p><ul style="font-size:14px;line-height:1.6;padding-left:20px;margin:0 0 16px;color:#374151">' + failed.map((x) => '<li><strong>' + esc(x.name) + '</strong>: ' + esc(x.why) + '</li>').join('') + '</ul>' : '')
    + '<a href="' + site + '/" style="display:inline-block;background:#1E3A8A;color:#FFFFFF;text-decoration:none;font-weight:600;font-size:15px;padding:11px 20px;border-radius:8px">Open Your properties</a>'
    + '<p style="font-size:12.5px;color:#6B7280;margin-top:24px">Your files were read once and not kept.</p></div>';
  const text = (done.length ? 'Your reports are ready:\n' + done.map((x) => '- ' + x.what).join('\n') + '\n\n' : '') + (failed.length ? 'These didn’t work:\n' + failed.map((x) => '- ' + x.name + ': ' + x.why).join('\n') + '\n\n' : '') + site + '/';
  await sendEmail({ to: acct.email, subject, html, text }).catch(() => {});
}

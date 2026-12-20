// POST /api/event: anonymous counts (a visit, a share, a download, a sponsor view or click).
// No cookies, no IP or device is stored: only a +1 on today's tally.
// POST {issue:{kind, figure, note, page}} → "Something look wrong?" from a report: kept for the admin page,
// and emailed to the owner when email is set up. Only what the person typed and picked; never the document.
import crypto from 'node:crypto';
import { logEvent, redis } from './_store.js';
import { sendEmail } from './_account.js';

const clip = (s, n) => String(s || '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();
  let b = req.body;
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { b = {}; } }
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

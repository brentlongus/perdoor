// /api/billing: Stripe checkout and the billing portal. Needs a signed-in account.
// POST {action:'checkout', item:'pro_month'|'pro_year'|'plus_month'|'plus_year'|'single', back?} → { url }
// POST {action:'portal'} → { url }
import { accountFromReq, setFields, siteUrl, isPreview, logActivity, periodOf } from './_account.js';
import { redis } from './_store.js';
import { stripe, stripeReady, priceIds, CATALOG } from './_stripe.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST.' });
  let b = req.body;
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { b = {}; } }
  b = b || {};
  if (isPreview(req)) return preview(req, res, b);
  if (!stripeReady()) return res.status(503).json({ error: 'Payments aren’t set up yet. Please try again soon.' });
  const a = await accountFromReq(req);
  if (!a) return res.status(401).json({ error: 'signin' });
  const site = siteUrl(req);
  // Only same-site paths are allowed as the page to come back to.
  const back = typeof b.back === 'string' && /^\/[A-Za-z0-9/_?=&.%-]*$/.test(b.back) && !b.back.startsWith('//') ? b.back : '/account';

  try {
    // A Stripe customer for this account, made once.
    let cust = a.cust;
    if (!cust) {
      cust = (await stripe('POST', 'customers', { email: a.email, metadata: { acct: a.id } })).id;
      await setFields(a.id, { cust });
      await redis([['SET', 'cust:' + cust, a.id]]);
    }

    if (b.action === 'portal') {
      const p = await stripe('POST', 'billing_portal/sessions', { customer: cust, return_url: site + '/account' });
      return res.status(200).json({ url: p.url });
    }

    if (b.action === 'checkout') {
      const item = String(b.item || '');
      const c = CATALOG[item];
      if (!c) return res.status(400).json({ error: 'Pick a plan.' });
      // Already on a paid plan: changes go through the billing portal so nobody pays twice.
      if (c.plan && a.plan !== 'free' && a.sub) {
        const p = await stripe('POST', 'billing_portal/sessions', { customer: cust, return_url: site + '/account' });
        return res.status(200).json({ url: p.url, portal: true });
      }
      const ids = await priceIds();
      const sep = back.includes('?') ? '&' : '?';
      const s = await stripe('POST', 'checkout/sessions', {
        mode: c.plan ? 'subscription' : 'payment',
        customer: cust,
        client_reference_id: a.id,
        line_items: [{ price: ids[item], quantity: 1 }],
        allow_promotion_codes: 'true',
        metadata: { acct: a.id, item },
        ...(c.plan ? { subscription_data: { metadata: { acct: a.id } } } : { payment_intent_data: { metadata: { acct: a.id, item } }, invoice_creation: { enabled: 'true' } }),
        success_url: site + back + sep + 'paid=1',
        cancel_url: site + back,
      });
      return res.status(200).json({ url: s.url });
    }
  } catch (e) {
    console.error('billing error', e && e.status, e && e.message);
    return res.status(502).json({ error: 'We couldn’t reach the payment service. Please try again.' });
  }
  return res.status(400).json({ error: 'Unknown request.' });
}

// Preview: a stand-in checkout on perdoor itself. No card, no Stripe, preview accounts only.
async function preview(req, res, b) {
  const a = await accountFromReq(req);
  if (!a) return res.status(401).json({ error: 'signin' });
  const back = typeof b.back === 'string' && /^\/[A-Za-z0-9/_?=&.%-]*$/.test(b.back) && !b.back.startsWith('//') ? b.back : '/account';
  if (b.action === 'portal') return res.status(200).json({ url: '/preview-checkout?portal=1' });
  if (b.action === 'checkout') {
    if (!CATALOG[b.item]) return res.status(400).json({ error: 'Pick a plan.' });
    return res.status(200).json({ url: '/preview-checkout?item=' + encodeURIComponent(b.item) + '&back=' + encodeURIComponent(back) });
  }
  if (b.action === 'preview-pay') {
    const c = CATALOG[b.item];
    if (!c) return res.status(400).json({ error: 'Pick a plan.' });
    if (!c.plan) { await redis([['HINCRBY', 'acct:' + a.id, 'credits', '1']]); await logActivity(a.id, { ev: 'single', amount: 500 }); }
    else { await setFields(a.id, { plan: c.plan, interval: c.interval, status: 'active', sub: 'preview', renews: c.interval === 'year' ? Date.now() + 365 * 864e5 : periodOf(Date.now()).next, anchor: Date.now(), cancelAt: 0, cust: 'preview' }); await logActivity(a.id, { ev: 'plan', plan: c.plan, interval: c.interval }); }
    return res.status(200).json({ ok: true, back });
  }
  if (b.action === 'preview-cancel') {
    await setFields(a.id, { plan: 'free', interval: '', status: 'canceled', sub: '', renews: 0, cancelAt: 0, anchor: 0 });
    if (a.plan !== 'free') await logActivity(a.id, { ev: 'ended', plan: a.plan });
    return res.status(200).json({ ok: true });
  }
  return res.status(400).json({ error: 'Unknown request.' });
}

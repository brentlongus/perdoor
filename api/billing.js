// /api/billing: Stripe checkout and the billing portal. Needs a signed-in account.
// POST {action:'checkout', item:'pro_month'|'pro_year'|'plus_month'|'plus_year'|'topup5', back?} → { url }
// POST {action:'topup'} → { card:{brand,last4} } or { checkout:true }: what one tap would charge.
// POST {action:'topup', confirm:true} → { ok, account } (charged the card on file) or { url } (checkout instead).
// POST {action:'portal'} → { url }
import { accountFromReq, setFields, siteUrl, isPreview, logActivity, periodOf, getAccount, publicAccount, TOPUP } from './_account.js';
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

    // Add 5 properties: one tap charges the card already on file. With no saved card (or if the bank wants
    // a check), it goes to a normal checkout page instead.
    if (b.action === 'topup') {
      const card = await savedCard(cust, a.sub).catch(() => null);
      if (!b.confirm) return res.status(200).json(card ? { card: { brand: card.brand, last4: card.last4 } } : { checkout: true });
      if (card) {
        try {
          const pi = await stripe('POST', 'payment_intents', { amount: TOPUP.price, currency: 'usd', customer: cust, payment_method: card.id, off_session: 'true', confirm: 'true', description: TOPUP.n + ' extra perdoor properties', metadata: { acct: a.id, item: 'topup5' } });
          if (pi.status === 'succeeded') {
            const r = await redis([['SET', 'pi:' + pi.id, '1', 'NX', 'EX', String(90 * 86400)]]);
            if (r && r[0] === 'OK') { await redis([['HINCRBY', 'acct:' + a.id, 'credits', String(TOPUP.n)]]); await logActivity(a.id, { ev: 'topup', n: TOPUP.n, amount: TOPUP.price }); }
            return res.status(200).json({ ok: true, account: publicAccount(await getAccount(a.id)) });
          }
        } catch (e) { /* declined or needs the bank's check: use checkout below */ }
      }
      b = { action: 'checkout', item: 'topup5', back: b.back };
    }

    if (b.action === 'checkout') {
      const item = String(b.item || '');
      const c = CATALOG[item];
      if (!c || c.legacy) return res.status(400).json({ error: 'Pick a plan.' });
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

// The card Stripe would charge for this customer: its default, else the subscription's, else its newest card.
async function savedCard(cust, sub) {
  const c = await stripe('GET', 'customers/' + cust);
  let pm = c && c.invoice_settings && c.invoice_settings.default_payment_method;
  if (!pm && sub) { const s = await stripe('GET', 'subscriptions/' + sub).catch(() => null); pm = s && s.default_payment_method; }
  if (pm && typeof pm === 'string') pm = await stripe('GET', 'payment_methods/' + pm);
  if (!pm) { const l = await stripe('GET', 'payment_methods', { customer: cust, type: 'card', limit: 1 }); pm = l && l.data && l.data[0]; }
  return pm && pm.card ? { id: pm.id, brand: pm.card.brand, last4: pm.card.last4 } : null;
}

// Preview: a stand-in checkout on perdoor itself. No card, no Stripe, preview accounts only.
async function preview(req, res, b) {
  const a = await accountFromReq(req);
  if (!a) return res.status(401).json({ error: 'signin' });
  const back = typeof b.back === 'string' && /^\/[A-Za-z0-9/_?=&.%-]*$/.test(b.back) && !b.back.startsWith('//') ? b.back : '/account';
  if (b.action === 'portal') return res.status(200).json({ url: '/preview-checkout?portal=1' });
  if (b.action === 'topup') {
    // Test mode: paid plans have a pretend card on file; the free plan goes to the stand-in checkout.
    if (a.plan === 'free') return res.status(200).json(b.confirm ? { url: '/preview-checkout?item=topup5&back=' + encodeURIComponent(back) } : { checkout: true });
    if (!b.confirm) return res.status(200).json({ card: { brand: 'visa', last4: '4242' } });
    await redis([['HINCRBY', 'acct:' + a.id, 'credits', String(TOPUP.n)]]); await logActivity(a.id, { ev: 'topup', n: TOPUP.n, amount: TOPUP.price });
    return res.status(200).json({ ok: true, account: publicAccount(await getAccount(a.id)) });
  }
  if (b.action === 'checkout') {
    if (!CATALOG[b.item] || CATALOG[b.item].legacy) return res.status(400).json({ error: 'Pick a plan.' });
    return res.status(200).json({ url: '/preview-checkout?item=' + encodeURIComponent(b.item) + '&back=' + encodeURIComponent(back) });
  }
  if (b.action === 'preview-pay') {
    const c = CATALOG[b.item];
    if (!c) return res.status(400).json({ error: 'Pick a plan.' });
    if (!c.plan) { await redis([['HINCRBY', 'acct:' + a.id, 'credits', String(c.adds || 1)]]); await logActivity(a.id, { ev: 'topup', n: c.adds || 1, amount: c.amount }); }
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

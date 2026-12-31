// /api/stripe-webhook: Stripe tells perdoor when someone pays, changes plan or cancels.
// Events to send (Stripe dashboard → Developers → Webhooks): checkout.session.completed,
// customer.subscription.created, customer.subscription.updated, customer.subscription.deleted, invoice.paid.
import { redis } from './_store.js';
import { setFields, getAccount, logActivity } from './_account.js';
import { stripe, verifySig, planOfLookup, CATALOG } from './_stripe.js';

async function rawBody(req) {
  if (typeof req.rawBody === 'string') return req.rawBody;
  const chunks = [];
  for await (const c of req) chunks.push(typeof c === 'string' ? Buffer.from(c) : c);
  return Buffer.concat(chunks).toString('utf8');
}

// Which account a Stripe object belongs to.
async function acctOf(obj) {
  const m = (obj && obj.metadata) || {};
  if (m.acct) return m.acct;
  if (obj && obj.client_reference_id) return obj.client_reference_id;
  if (obj && obj.customer) { const r = await redis([['GET', 'cust:' + obj.customer]]); if (r && r[0]) return r[0]; }
  return null;
}

// Apply a subscription's current state to the account.
async function applySub(id, sub) {
  const item = sub.items && sub.items.data && sub.items.data[0];
  const price = item && item.price;
  const plan = planOfLookup(price && price.lookup_key) || (price && [3900, 39000].includes(price.unit_amount) ? 'plus' : 'pro');
  const live = ['active', 'trialing', 'past_due'].includes(sub.status);
  const end = (item && item.current_period_end) || sub.current_period_end || 0;
  // X-Rays count per billing month from the day the plan started.
  const anchor = (sub.billing_cycle_anchor || sub.start_date || 0) * 1000;
  const a = await getAccount(id);
  // A later, different subscription shouldn't be overwritten by an old one's cancel.
  if (!live && a && a.sub && a.sub !== sub.id) return;
  await setFields(id, live
    ? { plan, sub: sub.id, status: sub.status, interval: (price && price.recurring && price.recurring.interval) || '', renews: end * 1000, ...(anchor ? { anchor } : {}), cancelAt: sub.cancel_at_period_end || sub.cancel_at ? (sub.cancel_at || end) * 1000 : 0, ...(sub.customer ? { cust: sub.customer } : {}) }
    : { plan: 'free', sub: '', status: sub.status, interval: '', renews: 0, cancelAt: 0, anchor: 0 });
  if (a && live && a.plan !== plan) await logActivity(id, { ev: 'plan', plan, interval: (price && price.recurring && price.recurring.interval) || '' });
  if (a && !live && a.plan !== 'free') await logActivity(id, { ev: 'ended', plan: a.plan });
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end('Use POST.');
  const raw = await rawBody(req);
  if (!verifySig(raw, req.headers['stripe-signature'])) return res.status(400).end('Bad signature.');
  let ev; try { ev = JSON.parse(raw); } catch (e) { return res.status(400).end('Bad JSON.'); }

  // Each event is handled once, even if Stripe sends it again.
  const seen = await redis([['SET', 'evt:' + ev.id, '1', 'NX', 'EX', String(30 * 86400)]]);
  if (seen && seen[0] !== 'OK') return res.status(200).json({ ok: true, dup: true });

  try {
    const obj = ev.data && ev.data.object;
    const id = await acctOf(obj);
    if (!id) { console.warn('[stripe] no account for', ev.type, obj && obj.id); return res.status(200).json({ ok: true, skipped: true }); }
    if (obj.customer) await redis([['SET', 'cust:' + obj.customer, id]]);

    if (ev.type === 'checkout.session.completed') {
      if (obj.mode === 'payment' && obj.payment_status === 'paid') {
        const item = (obj.metadata && obj.metadata.item) || '';
        const n = (CATALOG[item] && !CATALOG[item].plan && CATALOG[item].adds) || 0;
        // A top-up paid off-session is credited when it's charged (api/billing.js); this is the checkout path.
        if (n && obj.payment_intent) { const r = await redis([['SET', 'pi:' + obj.payment_intent, '1', 'NX', 'EX', String(90 * 86400)]]); if (r && r[0] !== 'OK') return res.status(200).json({ ok: true, dup: true }); }
        if (n) await redis([['HINCRBY', 'acct:' + id, 'credits', String(n)]]);
        if (n) await logActivity(id, { ev: item === 'single' ? 'single' : 'topup', n, amount: obj.amount_total || null });
      } else if (obj.mode === 'subscription' && obj.subscription) {
        await applySub(id, await stripe('GET', 'subscriptions/' + obj.subscription));
      }
    } else if (ev.type === 'invoice.paid' && obj.subscription && obj.amount_paid > 0) {
      await logActivity(id, { ev: 'paid', amount: obj.amount_paid, reason: obj.billing_reason || '' });
    } else if (/^customer\.subscription\.(created|updated|deleted)$/.test(ev.type)) {
      await applySub(id, obj);
    }
    return res.status(200).json({ ok: true });
  } catch (e) {
    console.error('[stripe] webhook error', e && e.message);
    await redis([['DEL', 'evt:' + ev.id]]); // let Stripe retry
    return res.status(500).end('Error.');
  }
}

export const config = { api: { bodyParser: false } };

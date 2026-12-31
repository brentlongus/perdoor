// Stripe over its REST API (no extra packages). Needs STRIPE_SECRET_KEY; the webhook needs STRIPE_WEBHOOK_SECRET.
// The products and prices are created in Stripe the first time they're needed, each with a lookup key,
// so nothing has to be set up by hand in the Stripe dashboard.
import crypto from 'node:crypto';
import { env, PLANS, SINGLE_PRICE, TOPUP } from './_account.js';

export const stripeReady = () => !!env('STRIPE_SECRET_KEY');
const BASE = () => env('STRIPE_BASE') || 'https://api.stripe.com';

// Form-encode nested objects the way Stripe expects: a[b][0][c]=x
function form(obj, pre = '', out = []) {
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null) continue;
    const key = pre ? `${pre}[${k}]` : k;
    if (typeof v === 'object') form(v, key, out);
    else out.push(encodeURIComponent(key) + '=' + encodeURIComponent(String(v)));
  }
  return out.join('&');
}
export async function stripe(method, path, params) {
  const url = BASE() + '/v1/' + path + (method === 'GET' && params ? '?' + form(params) : '');
  const r = await fetch(url, {
    method,
    headers: { Authorization: 'Bearer ' + env('STRIPE_SECRET_KEY'), 'Content-Type': 'application/x-www-form-urlencoded', 'Stripe-Version': '2024-06-20' },
    body: method === 'GET' ? undefined : form(params || {}),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error((j.error && j.error.message) || 'Stripe HTTP ' + r.status); e.status = r.status; throw e; }
  return j;
}

// The catalog: the item name the site uses, and the Stripe lookup key of its price. A new price gets a new
// lookup key (pro_month_29…), so the older $19 Pro price is left alone in Stripe.
export const CATALOG = {
  pro_month: { plan: 'pro', product: 'perdoor Pro', amount: PLANS.pro.price.month, interval: 'month', lookup: 'pro_month_29' },
  pro_year: { plan: 'pro', product: 'perdoor Pro', amount: PLANS.pro.price.year, interval: 'year', lookup: 'pro_year_290' },
  plus_month: { plan: 'plus', product: 'perdoor Pro Plus', amount: PLANS.plus.price.month, interval: 'month' },
  plus_year: { plan: 'plus', product: 'perdoor Pro Plus', amount: PLANS.plus.price.year, interval: 'year' },
  topup5: { plan: null, product: 'perdoor extra properties', amount: TOPUP.price, interval: null, lookup: 'topup5_10', adds: TOPUP.n },
  single: { plan: null, product: 'One perdoor X-Ray', amount: SINGLE_PRICE, interval: null, adds: 1, legacy: true },
};
const DESC = { 'perdoor Pro': '10 properties a month, every X-Ray included', 'perdoor Pro Plus': '50 properties a month, your branding on reports', 'perdoor extra properties': '5 more properties, never expire', 'One perdoor X-Ray': 'One report, never expires' };
const lookupOf = (k) => CATALOG[k].lookup || k;
export const planOfLookup = (lk) => { const e = Object.values(CATALOG).find((c) => (c.lookup || '') === lk) || CATALOG[lk]; return (e && e.plan) || (/^pro_(month|year)$/.test(lk || '') ? 'pro' : null); };

let cache = null;
export async function priceIds() {
  if (cache) return cache;
  const keys = Object.keys(CATALOG).filter((k) => !CATALOG[k].legacy);
  const found = await stripe('GET', 'prices', { lookup_keys: keys.map(lookupOf), active: 'true', limit: 20 });
  const byLookup = {};
  for (const p of found.data || []) if (p.lookup_key) byLookup[p.lookup_key] = p.id;
  const ids = {};
  for (const k of keys) if (byLookup[lookupOf(k)]) ids[k] = byLookup[lookupOf(k)];
  const products = {};
  for (const k of keys) {
    if (ids[k]) continue;
    const c = CATALOG[k];
    if (!products[c.product]) {
      const ex = await stripe('GET', 'products/search', { query: `name:'${c.product}' AND active:'true'` }).catch(() => ({ data: [] }));
      products[c.product] = (ex.data && ex.data[0] && ex.data[0].id) || (await stripe('POST', 'products', { name: c.product, description: DESC[c.product] })).id;
    }
    const p = await stripe('POST', 'prices', { product: products[c.product], currency: 'usd', unit_amount: c.amount, lookup_key: lookupOf(k), ...(c.interval ? { recurring: { interval: c.interval } } : {}) });
    ids[k] = p.id;
  }
  cache = ids;
  return ids;
}

// Webhook signature check (Stripe-Signature: t=…,v1=…). Rejects anything older than 5 minutes.
export function verifySig(raw, header) {
  const secret = env('STRIPE_WEBHOOK_SECRET');
  if (!secret || !header) return false;
  const t = (String(header).split(',').find((p) => p.startsWith('t=')) || '').slice(2);
  const sigs = String(header).split(',').filter((p) => p.startsWith('v1=')).map((p) => p.slice(3));
  if (!t || !sigs.length || Math.abs(Date.now() / 1000 - Number(t)) > 300) return false;
  const good = crypto.createHmac('sha256', secret).update(t + '.' + raw).digest('hex');
  return sigs.some((s) => s.length === good.length && crypto.timingSafeEqual(Buffer.from(s), Buffer.from(good)));
}

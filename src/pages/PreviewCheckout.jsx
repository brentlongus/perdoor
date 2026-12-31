import { useState } from 'react';
import { useAccount, previewBilling, refreshAccount, PRICES } from '../lib/account.js';
import { navigate, linkProps } from '../lib/router.js';

const ITEMS = {
  pro_month: ['perdoor Pro', '$' + PRICES.pro.month + ' a month', '10 properties a month'],
  pro_year: ['perdoor Pro', '$' + PRICES.pro.year + ' a year', '10 properties a month'],
  plus_month: ['perdoor Pro Plus', '$' + PRICES.plus.month + ' a month', '50 properties a month'],
  plus_year: ['perdoor Pro Plus', '$' + PRICES.plus.year + ' a year', '50 properties a month'],
  topup5: ['5 extra properties', '$' + PRICES.topup.price, 'Never expire'],
};
const safe = (s) => (s && /^\/[A-Za-z0-9/_?=&.%-]*$/.test(s) && !s.startsWith('//') ? s : '/account');

// Preview mode only: stands in for Stripe's checkout and billing pages. Nothing is charged.
export default function PreviewCheckout({ search }) {
  const { preview, account, loaded } = useAccount();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const item = search.get('item');
  const portal = search.get('portal') === '1';
  const back = safe(search.get('back'));
  const it = ITEMS[item];

  if (!loaded) return null;
  if (!preview) return <main className="tool-main narrow"><h1 className="page-title">Not available</h1><p className="page-blurb">This page only works in preview mode. <a {...linkProps('/')}>Go to perdoor</a></p></main>;

  const pay = async () => {
    setBusy(true); setErr('');
    try { await previewBilling('preview-pay', item); await refreshAccount(); navigate(back + (back.includes('?') ? '&' : '?') + 'paid=1', { replace: true }); } catch (e) { setErr(e.message); setBusy(false); }
  };
  const cancel = async () => {
    setBusy(true); setErr('');
    try { await previewBilling('preview-cancel'); await refreshAccount(); navigate('/account', { replace: true }); } catch (e) { setErr(e.message); setBusy(false); }
  };

  return (
    <main className="tool-main narrow">
      <div className="pv-co">
        <p className="pv-tag">Preview checkout · no card, no charge</p>
        {portal ? <>
          <h1>Billing</h1>
          <p className="pv-note">In the live version this opens Stripe’s billing page, where people update their card, see receipts, switch plans or cancel.</p>
          <dl className="pv-sum"><div><dt>Account</dt><dd>{account && account.email}</dd></div><div><dt>Plan</dt><dd>{account && account.planName}{account && account.interval ? ' · ' + (account.interval === 'year' ? 'annual' : 'monthly') : ''}</dd></div></dl>
          <div className="signin-row">{account && account.plan !== 'free' ? <button type="button" className="btn btn-ghost" disabled={busy} onClick={cancel}>Cancel plan</button> : null}<a className="btn btn-primary" {...linkProps('/account')}>Back to your account</a></div>
        </> : it ? <>
          <h1>{it[0]}</h1>
          <p className="pv-note">In the live version this is Stripe’s secure checkout, where people enter their card. Here, nothing is charged.</p>
          <dl className="pv-sum"><div><dt>Item</dt><dd>{it[0]}</dd></div><div><dt>Includes</dt><dd>{it[2]}</dd></div><div><dt>Price</dt><dd><b>{it[1]}</b></dd></div><div><dt>Account</dt><dd>{account && account.email}</dd></div></dl>
          <div className="signin-row"><button type="button" className="btn btn-primary" disabled={busy || !account} onClick={pay}>{busy ? 'Paying…' : 'Pay ' + it[1] + ' (preview)'}</button><a className="btn btn-ghost" {...linkProps(back)}>Cancel</a></div>
        </> : <p className="page-blurb">Pick a plan on the <a {...linkProps('/pricing')}>pricing page</a>.</p>}
        {err ? <p className="signin-err" role="alert">{err}</p> : null}
      </div>
    </main>
  );
}

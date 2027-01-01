import { useState } from 'react';
import TopUp from '../components/TopUp.jsx';
import { Lock } from '../components/icons.jsx';
import { useAccount, billing, PRICES } from '../lib/account.js';
import { navigate, linkProps } from '../lib/router.js';

const FAQ = [
  ['What’s a property?', 'One building. All its X-Rays are included.'],
  ['What if I run out?', 'Tap “Add 5 properties” ($10) on your Account page.'],
  ['Can I cancel?', 'Yes, anytime.'],
  ['Are my files kept?', 'No. They’re read once, then deleted.'],
];

// As simple as it gets: one line on what a property includes, two plans, one line on adding more.
export default function Pricing() {
  const { account } = useAccount();
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const plan = account ? account.plan : null;
  const pro = PRICES.pro, t = PRICES.topup;

  const pick = async (item) => {
    setErr('');
    if (item === 'free') { navigate(account ? '/' : '/signin?next=/'); return; }
    if (!account) { navigate('/signin?buy=' + item); return; }
    setBusy(item);
    try { await billing('checkout', item, '/account'); } catch (e) { setErr(e.message); setBusy(''); }
  };

  return (
    <main className="pricing sp">
      <section className="wrap sp-head">
        <h1>Simple pricing.</h1>
      </section>

      <section className="wrap sp-cards" aria-label="Plans">
        <div className="sp-card">
          <h2>Free</h2>
          <p className="sp-price"><strong>$0</strong></p>
          <p className="sp-what">Your first property<sup>*</sup></p>
          {plan === 'free' ? <span className="sp-current">Your plan</span>
            : <button type="button" className="btn btn-ghost sp-btn" onClick={() => pick('free')} disabled={plan === 'pro'}>{plan === 'pro' ? 'Included' : 'Start free'}</button>}
          <p className="sp-note">No card needed</p>
        </div>
        <div className="sp-card sp-best">
          <h2>Pro</h2>
          <p className="sp-price"><strong>${pro.month}</strong><span>a month</span></p>
          <p className="sp-what">{pro.props} properties a month<sup>*</sup></p>
          {plan === 'pro' ? <span className="sp-current">Your plan</span>
            : <button type="button" className="btn btn-primary sp-btn" disabled={!!busy} onClick={() => pick('pro_month')}>{busy === 'pro_month' ? 'Opening…' : 'Choose Pro'}</button>}
          <p className="sp-note">{plan === 'pro' ? 'Cancel anytime from your account' : <>Cancel anytime · or <button type="button" className="sp-link" disabled={!!busy} onClick={() => pick('pro_year')}>${pro.year} a year</button> (2 months free)</>}</p>
        </div>
      </section>
      {err ? <p className="wrap pr-err" role="alert">{err}</p> : null}
      <p className="wrap sp-fn"><sup>*</sup>A property is one building. Each includes every X{"\u2011"}Ray (OM, rent roll, T12 and location), the combined report, and chat.</p>

      <section className="wrap sp-more" aria-label="Need more?">
        <p><strong>Need more?</strong> Add {t.n} properties for ${t.price}. Just tap “Add {t.n} properties” on your Account page, or when you run out. They never expire.</p>
        {account ? <TopUp back="/pricing" /> : null}
      </section>

      <details className="wrap sp-faq">
        <summary>Questions?</summary>
        <dl>{FAQ.map(([q, a]) => <div key={q}><dt>{q}</dt><dd>{a}</dd></div>)}</dl>
      </details>

      <p className="wrap sp-foot"><Lock size={13} color="#1E3A8A" /><span>Payments by Stripe · <a href="mailto:hello@perdoor.com?subject=perdoor%20billing">hello@perdoor.com</a> · <a {...linkProps('/your-data')}>Privacy</a></span></p>
    </main>
  );
}

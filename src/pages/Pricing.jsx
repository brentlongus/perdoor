import { useState } from 'react';
import PlanCards, { IntervalSwitch } from '../components/PlanCards.jsx';
import TopUp from '../components/TopUp.jsx';
import { Lock } from '../components/icons.jsx';
import { useAccount, billing, PRICES } from '../lib/account.js';
import { navigate, linkProps } from '../lib/router.js';

// Kept deliberately short: two plans, one way to add more, and the few questions people actually ask.
const FAQ = [
  ['What counts as a property?', 'One building or deal. Every X-Ray for it is included: the OM, rent roll, T12 and location, plus the combined report and chat. Running a file again or adding a newer one doesn’t use another property.'],
  ['What if I run out?', `Tap “Add ${PRICES.topup.n} properties · $${PRICES.topup.price}” on your account or when you run out. It’s charged to the card you already use, and the extra properties never expire.`],
  ['Can I cancel?', 'Yes, anytime from your account. You keep Pro until the end of the period you paid for.'],
  ['Are my files kept?', 'No. Each file is read once to build your report, then deleted, and it’s never used to train AI.'],
];

const XRAYS = ['OM', 'Rent roll', 'T12', 'Location'];

export default function Pricing() {
  const { account } = useAccount();
  const [interval, setIvl] = useState('month');
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const current = account ? account.plan : null;

  const pick = async (item) => {
    setErr('');
    if (item === 'free') { navigate(account ? '/' : '/signin?next=/'); return; }
    if (!account) { navigate('/signin?buy=' + item); return; }
    setBusy(item);
    try { await billing('checkout', item, '/account'); } catch (e) { setErr(e.message); setBusy(''); }
  };

  return (
    <main className="pricing">
      <section className="pr-head wrap">
        <p className="sec-label">Pricing</p>
        <h1>Simple pricing, by property.</h1>
        <p className="pr-lede">Your first property is free. Every property includes all four X-Rays.</p>
        <ul className="pr-xrays" aria-label="Included with every property">
          {XRAYS.map((x) => <li key={x}>{x}</li>)}
        </ul>
        <IntervalSwitch value={interval} onChange={setIvl} />
      </section>

      <section className="wrap pr-cards" aria-label="Plans">
        <PlanCards interval={interval} current={current} onPick={pick} busy={busy} />
        {err ? <p className="pr-err" role="alert">{err}</p> : null}
      </section>

      <section className="wrap pr-single" aria-label="Need more properties?">
        <div className="single-in">
          <div>
            <h2>Need more in a busy month?</h2>
            <p>Add {PRICES.topup.n} more properties for ${PRICES.topup.price}. One tap, and they never expire.</p>
          </div>
          {account ? <TopUp back="/pricing" /> : <span className="pr-topup-note">Available on any plan · {PRICES.topup.n} for ${PRICES.topup.price}</span>}
        </div>
      </section>

      <section className="wrap pr-faq" aria-label="Questions">
        <h2>Questions</h2>
        <dl>
          {FAQ.map(([q, a]) => <div key={q}><dt>{q}</dt><dd>{a}</dd></div>)}
        </dl>
        <p className="pr-foot"><Lock size={14} color="#1E3A8A" /><span>Payments are handled by Stripe. Questions? <a href="mailto:hello@perdoor.com?subject=perdoor%20billing">hello@perdoor.com</a> · <a {...linkProps('/your-data')}>Privacy</a></span></p>
      </section>
    </main>
  );
}

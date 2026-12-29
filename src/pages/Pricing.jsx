import { PLUS_PLAN } from '../lib/features.js';
import { useState } from 'react';
import PlanCards, { IntervalSwitch } from '../components/PlanCards.jsx';
import { Check, Lock } from '../components/icons.jsx';
import { useAccount, billing, PRICES } from '../lib/account.js';
import { navigate, linkProps } from '../lib/router.js';

const ROWS = [
  ['Reports', '3 to start', '10 a month', '50 a month'],
  ['OM, rent roll and T12 X-Rays', true, true, true],
  ['Chat with your deal', true, true, true],
  ['Closer Look flags on unusual figures', true, true, true],
  ['Combine the OM, rent roll and T12 into one report', true, true, true],
  ['Excel, PDF and CSV downloads', true, true, true],
  ['T12 cap rate values and loan sizing', true, true, true],
  ['Saved in your browser, private share links', true, true, true],
  ['Extra reports', '$5 each', '$5 each', '$5 each'],
  ['Your firm’s name and logo on reports', false, false, 'Coming soon'],
  ...(PLUS_PLAN ? [['Support', 'Email', 'Email', 'Priority email']] : []),
];

const FAQ = [
  ['What counts as a report?', 'Each file you upload and run. Reopening a saved report, editing your underwriting, chatting with your deal, downloading and sharing don’t count.'],
  ['Do unused reports roll over?', 'Monthly reports reset each month on the day your plan started. Single reports you buy for $5 never expire, and are used only after your monthly reports run out.'],
  ['Do I need a password?', 'No. Enter your email and we send you a sign-in link and code. Your reports are saved in your browser, and you can choose to keep them in your account so they show on your other devices.'],
  ['Can I cancel or change plans?', 'Yes, anytime from your account. You keep your plan until the end of the period you paid for.'],
  ['Is my file stored?', 'No. Your file is read once to build your report, then deleted. It’s never used to train AI, and it isn’t stored unless you turn on “Keep my original files”, which keeps it in your account, encrypted and visible only to you. Your account holds your email, your plan, a count of reports and a short activity list (report type and date only). Your reports are kept in your account only if you turn that on.'],
  ['Who bills me?', 'perdoor Ventures, through Stripe. Card details go straight to Stripe and never touch perdoor.'],
];

export default function Pricing() {
  const { account } = useAccount();
  const [interval, setIvl] = useState('year');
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
        <h1>Start free. Upgrade when it earns its place.</h1>
        <p className="pr-lede">Your first 3 reports are free. After that, pick the plan that fits your deal flow, or pay $5 for a single report.</p>
        <IntervalSwitch value={interval} onChange={setIvl} />
      </section>

      <section className="wrap pr-cards" aria-label="Plans">
        <PlanCards interval={interval} current={current} onPick={pick} busy={busy} />
        {err ? <p className="pr-err" role="alert">{err}</p> : null}
      </section>

      <section className="wrap pr-single" aria-label="Single X-Ray">
        <div className="single-in">
          <div>
            <h2>Just one deal?</h2>
            <p>Buy a single report for ${PRICES.single}. No subscription, and it never expires.</p>
          </div>
          <button type="button" className="btn btn-ghost" disabled={busy === 'single'} onClick={() => pick('single')}>{busy === 'single' ? 'Opening…' : 'Buy one report · $' + PRICES.single}</button>
        </div>
      </section>

      <section className="wrap pr-compare" aria-label="Compare plans">
        <h2>Compare plans</h2>
        <div className="cmp-scroll">
          <table className="cmp">
            <thead><tr><th scope="col"><span className="sr">Feature</span></th><th scope="col">Free</th><th scope="col" className="best">Pro</th>{PLUS_PLAN ? <th scope="col">Pro Plus</th> : null}</tr></thead>
            <tbody>
              {ROWS.filter(([, f, p]) => PLUS_PLAN || f !== false || p !== false).map(([label, ...all]) => { const cells = PLUS_PLAN ? all : all.slice(0, 2); return (
                <tr key={label}>
                  <th scope="row">{label}</th>
                  {cells.map((c, i) => (
                    <td key={i} className={i === 1 ? 'best' : ''}>
                      {c === true ? <Check size={16} color="#1E3A8A" style={{ verticalAlign: 'middle' }} /> : c === false ? <span className="cmp-no" aria-label="Not included">–</span> : <span className={c === 'Coming soon' ? 'cmp-soon' : ''}>{c}</span>}
                    </td>
                  ))}
                </tr>
              ); })}
              <tr className="cmp-price">
                <th scope="row">Price</th>
                <td>$0</td>
                <td className="best">${interval === 'year' ? PRICES.pro.year + ' a year' : PRICES.pro.month + ' a month'}</td>
                {PLUS_PLAN ? <td>${interval === 'year' ? PRICES.plus.year + ' a year' : PRICES.plus.month + ' a month'}</td> : null}
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section className="wrap pr-faq" aria-label="Questions">
        <h2>Questions</h2>
        <dl>
          {FAQ.map(([q, a]) => <div key={q}><dt>{q}</dt><dd>{a}</dd></div>)}
        </dl>
        <p className="pr-foot"><Lock size={14} color="#1E3A8A" /><span>Payments are handled by Stripe. Questions about billing? <a href="mailto:hello@perdoor.com?subject=perdoor%20billing">hello@perdoor.com</a> · <a {...linkProps('/your-data')}>Privacy</a></span></p>
      </section>
    </main>
  );
}

import { useEffect, useState } from 'react';
import SignInForm from '../components/SignInForm.jsx';
import PlanCards, { IntervalSwitch } from '../components/PlanCards.jsx';
import { FileI, Spinner } from '../components/icons.jsx';
import { billing, refreshAccount, useAccount, PRICES, guestUsed, GUEST_FREE } from '../lib/account.js';

// Shown in place of the X-Ray when the person needs to sign in or pick a plan first.
// The file stays on this page, and the X-Ray starts by itself as soon as it can.
export default function Gate({ kind, fileName, onReady }) {
  const { account } = useAccount();
  const [interval, setIvl] = useState('month');
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const [waiting, setWaiting] = useState(false);

  // While checkout is open in another tab, check every few seconds for the new X-Rays.
  useEffect(() => {
    if (kind !== 'upgrade') return undefined;
    const id = window.setInterval(() => { if (!document.hidden || waiting) refreshAccount(); }, 3000);
    return () => window.clearInterval(id);
  }, [kind, waiting]);
  useEffect(() => { if (kind === 'upgrade' && account && account.left > 0) onReady(account); /* eslint-disable-next-line */ }, [kind, account && account.left]);

  const pick = async (item) => {
    if (item === 'free') return;
    setErr(''); setBusy(item);
    try { await billing('checkout', item, '/account', true); setWaiting(true); } catch (e) { setErr(e.message); }
    setBusy('');
  };

  const file = <p className="gate-file"><FileI size={16} color="#1E3A8A" /><span>Ready to X-Ray: <strong>{fileName}</strong></span></p>;
  if (kind === 'signin') {
    return (
      <section className="gate" aria-label="Sign in to continue">
        {file}
        <SignInForm title={guestUsed() >= GUEST_FREE ? 'Sign in to keep going' : 'Sign in to run this file'} blurb={guestUsed() >= GUEST_FREE ? `You’ve used your ${GUEST_FREE} free reports as a guest. Sign in with your email for ${PRICES.free.xrays} more, free. No password and no card.` : `Your first ${PRICES.free.xrays} reports are free. No password and no card, just your email.`} onDone={(a) => onReady(a)} />
      </section>
    );
  }
  const free = !account || account.plan === 'free';
  return (
    <section className="gate wide" aria-label="Pick a plan to continue">
      {file}
      <div className="gate-head">
        <h2>{free ? `You’ve used your ${PRICES.free.xrays} free reports` : 'You’ve used this month’s reports'}</h2>
        <p>{free ? 'Pick a plan to X-Ray this file, or buy just this one.' : 'Buy one more X-Ray, or move up a plan.'} Checkout opens in a new tab, and this page carries on by itself when you’re done.</p>
      </div>
      {waiting ? <p className="signin-wait"><Spinner size={14} /> Waiting for your payment to go through…</p> : null}
      <div className="gate-single">
        <span><strong>Just this file</strong> · one report for ${PRICES.single}, no subscription</span>
        <button type="button" className="btn btn-primary" disabled={busy === 'single'} onClick={() => pick('single')}>{busy === 'single' ? 'Opening…' : 'Buy one report · $' + PRICES.single}</button>
      </div>
      <div className="gate-plans-head"><strong>Or pick a plan</strong><IntervalSwitch value={interval} onChange={setIvl} /></div>
      <PlanCards interval={interval} current={account ? account.plan : 'free'} onPick={pick} busy={busy} compact hideFree />
      {err ? <p className="signin-err" role="alert">{err}</p> : null}
      <p className="gate-small"><a className="ulink" href="/pricing" target="_blank" rel="noopener">Compare plans in detail</a></p>
    </section>
  );
}

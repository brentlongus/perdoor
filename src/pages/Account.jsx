import { useEffect, useState } from 'react';
import SignInForm from '../components/SignInForm.jsx';
import { Check, Spinner } from '../components/icons.jsx';
import { useAccount, refreshAccount, billing, signOut, setMarketing, PRICES } from '../lib/account.js';
import { navigate, linkProps } from '../lib/router.js';

const fmtDate = (t) => (t ? new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '');
const firstOfNext = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth() + 1, 1).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); };

export default function Account({ search }) {
  const { account, loaded } = useAccount();
  const paid = search.get('paid') === '1';
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');

  // Right after checkout, Stripe's note can take a few seconds to arrive: check a few times.
  useEffect(() => {
    if (!paid) return undefined;
    let n = 0;
    const id = window.setInterval(() => { n += 1; refreshAccount(); if (n >= 8) window.clearInterval(id); }, 2500);
    return () => window.clearInterval(id);
  }, [paid]);

  const go = async (what, item) => {
    setErr(''); setBusy(what + (item || ''));
    try { await billing(what, item, '/account'); } catch (e) { setErr(e.message); setBusy(''); }
  };

  if (!loaded) return <main className="tool-main narrow"><p className="signin-wait" style={{ marginTop: 48 }}><Spinner size={16} /> Loading…</p></main>;
  if (!account) return <main className="tool-main narrow"><SignInForm title="Sign in to your account" onDone={() => {}} /></main>;

  const a = account;
  const isFree = a.plan === 'free';
  const usedLine = isFree
    ? `${Math.max(0, a.freeTotal - a.freeUsed)} of ${a.freeTotal} free X-Rays left`
    : `${a.planLeft} of ${a.monthly} X-Rays left this month · resets ${firstOfNext()}`;
  const pct = isFree ? Math.min(1, a.freeUsed / a.freeTotal) : Math.min(1, a.usedMonth / Math.max(1, a.monthly));

  return (
    <main className="tool-main narrow acct">
      {paid ? <p className="acct-paid" role="status"><span className="signin-ic ok sm"><Check size={14} color="#FFFFFF" /></span>Thanks, your payment went through. If you were in the middle of an X-Ray, go back to that tab: it carries on by itself.</p> : null}
      <h1 className="page-title">Your account</h1>
      <p className="page-blurb">{a.email}</p>

      <section className="acct-card" aria-label="Your plan">
        <div className="acct-top">
          <div>
            <p className="sec-label" style={{ margin: 0 }}>Plan</p>
            <h2>{a.planName}{a.interval ? <span className="acct-ivl">{a.interval === 'year' ? 'Annual' : 'Monthly'}</span> : null}</h2>
          </div>
          {isFree ? <a className="btn btn-primary" {...linkProps('/pricing')}>See plans</a> : <a className="btn btn-ghost" {...linkProps('/pricing')}>Change plan</a>}
        </div>
        <div className="acct-meter" aria-hidden="true"><span style={{ width: (pct * 100).toFixed(1) + '%' }} /></div>
        <p className="acct-line">{usedLine}</p>
        {a.credits > 0 ? <p className="acct-line">{a.credits} single X-Ray{a.credits === 1 ? '' : 's'} saved, used after your {isFree ? 'free' : 'monthly'} X-Rays. They never expire.</p> : null}
        {!isFree && a.renews ? <p className="acct-line muted">{a.cancelAt ? `Your plan ends ${fmtDate(a.cancelAt)}.` : `Renews ${fmtDate(a.renews)}.`}{a.status === 'past_due' ? ' Your last payment didn’t go through. Update your card under Billing.' : ''}</p> : null}
        <div className="acct-actions">
          <button type="button" className="btn btn-ghost" disabled={busy === 'checkoutsingle'} onClick={() => go('checkout', 'single')}>{busy === 'checkoutsingle' ? 'Opening…' : `Buy one X-Ray · $${PRICES.single}`}</button>
          {a.billing ? <button type="button" className="btn btn-ghost" disabled={busy === 'portal'} onClick={() => go('portal')}>{busy === 'portal' ? 'Opening…' : 'Billing and receipts'}</button> : null}
        </div>
        {err ? <p className="signin-err" role="alert">{err}</p> : null}
      </section>

      <section className="acct-card" aria-label="Emails">
        <label className="signin-check"><input type="checkbox" checked={!!a.mkt} onChange={(e) => setMarketing(e.target.checked).catch(() => {})} /> Send me occasional perdoor news</label>
        <p className="acct-line muted">Your X-Rays are saved in this browser, not in your account. Your file is never stored.</p>
      </section>

      <p><button type="button" className="ulink" onClick={async () => { await signOut(); navigate('/'); }}>Sign out</button></p>
    </main>
  );
}

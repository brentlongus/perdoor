import { useState } from 'react';
import { topUp, PRICES } from '../lib/account.js';
import { Check } from './icons.jsx';

const BRAND = { visa: 'Visa', mastercard: 'Mastercard', amex: 'Amex', discover: 'Discover' };

// "Add 5 properties · $10": one tap, then a plain confirm naming the card that will be charged.
// With no card on file it opens a normal checkout instead. newTab: open that checkout in a new tab.
export default function TopUp({ back = '/account', newTab, primary, onAdded }) {
  const [step, setStep] = useState(null); // null | { card } | 'done'
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const t = PRICES.topup;
  const label = `Add ${t.n} properties · $${t.price}`;

  const start = async () => {
    setErr(''); setBusy(true);
    try {
      const j = await topUp(false, back);
      if (j.card) setStep({ card: j.card });
      else { await topUp(true, back, newTab); if (onAdded) onAdded(); }
    } catch (e) { setErr(e.message); }
    setBusy(false);
  };
  const confirm = async () => {
    setErr(''); setBusy(true);
    try { const j = await topUp(true, back, newTab); if (j.account) { setStep('done'); if (onAdded) onAdded(j.account); } } catch (e) { setErr(e.message); }
    setBusy(false);
  };

  if (step === 'done') return <p className="topup-done" role="status"><Check size={15} color="#15803D" /> {t.n} properties added. They never expire.</p>;
  if (step && step.card) {
    const card = (BRAND[step.card.brand] || 'card') + ' ending ' + step.card.last4;
    return (
      <div className="topup-confirm" role="group" aria-label="Confirm">
        <p>Add {t.n} properties for <strong>${t.price}</strong>, charged to your {card}?</p>
        <div className="topup-btns">
          <button type="button" className="btn btn-primary" disabled={busy} onClick={confirm}>{busy ? 'Adding…' : 'Yes, add them'}</button>
          <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => setStep(null)}>Cancel</button>
        </div>
        {err ? <p className="signin-err" role="alert">{err}</p> : null}
      </div>
    );
  }
  return (
    <>
      <button type="button" className={'btn ' + (primary ? 'btn-primary' : 'btn-ghost')} disabled={busy} onClick={start}>{busy ? 'One moment…' : label}</button>
      {err ? <p className="signin-err" role="alert">{err}</p> : null}
    </>
  );
}

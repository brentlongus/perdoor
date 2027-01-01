import { useState } from 'react';
import { Modal } from './Chrome.jsx';
import { useAccount, setPrefs } from '../lib/account.js';
import { useLocation } from '../lib/router.js';

export const needsAbout = (a) => !!a && !(a.name && a.company);

// "Email · Code · About you": where you are in signing up. Returning users never reach the third.
export function SignSteps({ at }) {
  const names = ['Email', 'Code', 'About you'];
  return (
    <ol className="sg-steps" aria-label="Sign-up steps">
      {names.map((n, i) => <li key={n} className={i < at ? 'done' : i === at ? 'on' : ''} aria-current={i === at ? 'step' : undefined}><span>{i + 1}</span>{n}</li>)}
    </ol>
  );
}

// Step 3: name and company, in the same card as the sign-in steps.
export function AboutYouCard({ onDone, steps = true }) {
  const { account } = useAccount();
  const [name, setName] = useState((account && account.name) || '');
  const [company, setCompany] = useState((account && account.company) || '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const ok = name.trim().split(/\s+/).length >= 2 && company.trim().length >= 2;
  const save = async (e) => {
    e.preventDefault();
    if (!ok) return;
    setBusy(true); setErr('');
    try { const a = await setPrefs({ name: name.trim(), company: company.trim() }); onDone && onDone(a); } catch (x) { setErr('We couldn’t save that. Please try again.'); setBusy(false); }
  };
  return (
    <form className="signin ay-form" onSubmit={save} aria-label="About you">
      {steps ? <SignSteps at={2} /> : null}
      <h2>Tell us about you</h2>
      <p>Last step. Just so we know who’s using perdoor.</p>
      <label><span>Your name</span><input className="signin-input" value={name} onChange={(e) => setName(e.target.value)} placeholder="First and last name" autoComplete="name" maxLength={60} autoFocus required /></label>
      <label><span>Company</span><input className="signin-input" value={company} onChange={(e) => setCompany(e.target.value)} placeholder="Company name" autoComplete="organization" maxLength={80} required /></label>
      {err ? <p className="signin-err" role="alert">{err}</p> : null}
      <button type="submit" className="btn btn-primary ay-go" disabled={!ok || busy}>{busy ? 'Saving…' : 'Continue'}</button>
    </form>
  );
}

// Safety net for accounts that got in some other way (older accounts, a link opened elsewhere): the same card, centred.
export default function AboutYou() {
  const { account } = useAccount();
  const { path } = useLocation();
  if (!needsAbout(account) || path === '/signin') return null;
  return <Modal title="About you" head={<span />} className="ay" onClose={null}><AboutYouCard steps={false} /></Modal>;
}

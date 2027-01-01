import { useState } from 'react';
import { Modal } from './Chrome.jsx';
import { useAccount, setPrefs } from '../lib/account.js';

// After signing up (or for any account missing them): ask for name and company, once, before anything else.
export default function AboutYou() {
  const { account } = useAccount();
  const [name, setName] = useState('');
  const [company, setCompany] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  if (!account || (account.name && account.company) || account.pv) return null;
  const n = name || account.name || '';
  const ok = n.trim().split(/\s+/).length >= 2 && company.trim().length >= 2;
  const save = async (e) => {
    e.preventDefault();
    if (!ok) return;
    setBusy(true); setErr('');
    try { await setPrefs({ name: n.trim(), company: company.trim() }); } catch (x) { setErr('We couldn’t save that. Please try again.'); }
    setBusy(false);
  };
  return (
    <Modal title="Tell us about you" className="ay" onClose={null}>
      <form onSubmit={save} className="ay-form">
        <p className="ay-lede">Just two things, so we know who’s using perdoor.</p>
        <label><span>Your name</span><input className="field" value={n} onChange={(e) => setName(e.target.value)} placeholder="First and last name" autoComplete="name" maxLength={60} autoFocus required /></label>
        <label><span>Company</span><input className="field" value={company} onChange={(e) => setCompany(e.target.value)} placeholder="Company name" autoComplete="organization" maxLength={80} required /></label>
        {err ? <p className="signin-err" role="alert">{err}</p> : null}
        <button type="submit" className="btn btn-primary ay-go" disabled={!ok || busy}>{busy ? 'Saving…' : 'Continue'}</button>
      </form>
    </Modal>
  );
}

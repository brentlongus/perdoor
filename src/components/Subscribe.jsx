import { useState } from 'react';
import { track } from '../lib/track.js';

// "Get deal insights by email": the opt-in newsletter list. Consent is the sign-up itself; every email can unsubscribe.
export default function Subscribe({ src = 'home' }) {
  const [email, setEmail] = useState('');
  const [state, setState] = useState('');
  const [err, setErr] = useState('');
  const go = async (e) => {
    e.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) { setErr('Check your email address.'); return; }
    setErr(''); setState('busy');
    try {
      const r = await fetch('/api/auth', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'subscribe', email: email.trim(), src }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || 'That didn’t go through. Try again.');
      setState('done'); track('subscribe');
    } catch (x) { setErr(x.message); setState(''); }
  };
  return (
    <section className="subs" aria-label="Get deal insights by email">
      <div className="subs-copy">
        <strong>Get deal insights by email</strong>
        <span>A short breakdown of a real deal, once or twice a month. Unsubscribe anytime.</span>
      </div>
      {state === 'done' ? <p className="subs-done" role="status">You’re on the list. Thanks!</p> : (
        <form className="subs-form" onSubmit={go}>
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@company.com" aria-label="Email address" autoComplete="email" maxLength={120} />
          <button type="submit" className="btn btn-primary" disabled={state === 'busy'}>{state === 'busy' ? 'Adding…' : 'Subscribe'}</button>
          {err ? <p className="subs-err" role="alert">{err}</p> : null}
        </form>
      )}
    </section>
  );
}

import { useEffect, useRef, useState } from 'react';
import { Spinner } from './icons.jsx';
import { startSignIn, signInWithCode, waitForLink } from '../lib/account.js';
import { SignSteps, AboutYouCard, needsAbout } from './AboutYou.jsx';

// One card, three steps: email → code (or the emailed link, opened anywhere) → name and company for new accounts.
export default function SignInForm({ onDone, title = 'Sign in with your email', blurb = 'No password. We email you a link and a code.', button = 'Email me a sign-in link' }) {
  const [email, setEmail] = useState('');
  const [mkt, setMkt] = useState(true);
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [demo, setDemo] = useState(null); // preview mode: the code and link that would be emailed
  const [about, setAbout] = useState(null); // signed in, but still needs name and company
  const stop = useRef(null);
  const doneRef = useRef(onDone);
  // Signed in: new accounts finish with name and company in this same card; everyone else carries straight on.
  const finish = (a) => { if (needsAbout(a)) setAbout(a); else if (onDone) onDone(a); };
  doneRef.current = finish;
  useEffect(() => () => stop.current && stop.current(), []);

  const send = async (e) => {
    e && e.preventDefault();
    setErr(''); setBusy(true);
    try {
      const { poll, preview } = await startSignIn(email.trim(), mkt);
      setDemo(preview || null);
      setSent(true); setCode('');
      if (stop.current) stop.current();
      stop.current = waitForLink(poll, (a) => doneRef.current && doneRef.current(a));
    } catch (x) { setErr(x.message); }
    setBusy(false);
  };
  const verify = async (e) => {
    e.preventDefault();
    setErr(''); setBusy(true);
    try { const a = await signInWithCode(email.trim(), code); if (stop.current) stop.current(); setBusy(false); finish(a); } catch (x) { setErr(x.message); setBusy(false); }
  };

  if (about) return <AboutYouCard onDone={(a) => onDone && onDone(a)} />;
  if (sent) {
    return (
      <form className="signin" onSubmit={verify} aria-label="Enter your sign-in code">
        <SignSteps at={1} />
        <h2>Check your email</h2>
        <p>We sent a sign-in link and a 6-digit code to <strong>{email.trim()}</strong>. Open the link on any device and this page carries on by itself, or type the code here.</p>
        <label className="sr" htmlFor="pd-code">6-digit code</label>
        <div className="signin-row">
          <input id="pd-code" className="signin-input code" inputMode="numeric" autoComplete="one-time-code" maxLength={7} placeholder="123456" value={code} onChange={(e) => setCode(e.target.value.replace(/[^\d ]/g, ''))} autoFocus />
          <button type="submit" className="btn btn-primary" disabled={busy || code.replace(/\D/g, '').length !== 6}>{busy ? 'Checking…' : 'Sign in'}</button>
        </div>
        <p className="signin-wait"><Spinner size={14} /> Waiting for you to open the link…</p>
        {demo ? <div className="pv-box"><strong>Preview: this is what the email would hold</strong><span>Code <b>{demo.code}</b> · or <a href={demo.link} target="_blank" rel="noopener">open the sign-in link</a> in a new tab to see this page carry on by itself.</span></div> : null}
        {err ? <p className="signin-err" role="alert">{err}</p> : null}
        <p className="signin-small">Nothing there? Check spam, or <button type="button" className="ulink" onClick={send} disabled={busy}>send it again</button> · <button type="button" className="ulink" onClick={() => { if (stop.current) stop.current(); setSent(false); setErr(''); }}>use a different email</button></p>
      </form>
    );
  }
  return (
    <form className="signin" onSubmit={send} aria-label="Sign in">
      <SignSteps at={0} />
      <h2>{title}</h2>
      {blurb ? <p>{blurb}</p> : null}
      <label className="sr" htmlFor="pd-email">Email</label>
      <div className="signin-row">
        <input id="pd-email" className="signin-input" type="email" autoComplete="email" required placeholder="you@company.com" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus />
        <button type="submit" className="btn btn-primary" disabled={busy || !/\S+@\S+\.\S+/.test(email)}>{busy ? 'Sending…' : button}</button>
      </div>
      <label className="signin-check"><input type="checkbox" checked={mkt} onChange={(e) => setMkt(e.target.checked)} /> Send me occasional perdoor news. Unsubscribe anytime.</label>
      {err ? <p className="signin-err" role="alert">{err}</p> : null}
    </form>
  );
}

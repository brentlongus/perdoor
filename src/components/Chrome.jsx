import { FULL_FOOTER, TOUR } from '../lib/features.js';
import { useEffect, useRef, useState } from 'react';
import Wordmark from './Wordmark.jsx';
import ProductMark from './ProductMark.jsx';
import { Close, Lock } from './icons.jsx';
import { linkProps } from '../lib/router.js';
import { useAccount } from '../lib/account.js';
import { navigate } from '../lib/router.js';
import TellMenu from './TellMenu.jsx';
import SearchBtn from './SearchModal.jsx';
import { listRecent } from '../xray/recent.js';
// Anyone with saved X-Rays (signed in or not) gets the tour link in the footer, not on the home page.
const hasRecent = () => { try { return listRecent().length > 0; } catch (e) { return false; } };

// Pricing and sign-in links, shown only once paid plans are switched on.
// The person's initials in a circle, top right. Links to their account page (signed out: a plain person icon).
export function Avatar({ dark }) {
  const { account } = useAccount();
  const src = account ? String(account.name || account.email || '').trim() : '';
  const words = src.replace(/@.*/, '').split(/[\s._-]+/).filter(Boolean);
  const ini = words.length > 1 ? words[0][0] + words[1][0] : (words[0] || '').slice(0, 2);
  return (
    <a className={'avatar' + (dark ? ' dark' : '') + (account ? '' : ' out')} {...linkProps('/account')} aria-label={account ? 'Your account' : 'Sign in'} title={account ? (account.name || account.email) : 'Sign in'}>
      {account && ini ? ini.toUpperCase() : <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4" /><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" /></svg>}
    </a>
  );
}

export function AccountNav({ dark }) {
  const { paywall, account } = useAccount();
  return (
    <nav className={'acct-nav' + (dark ? ' dark' : '')} aria-label="Account">
      {paywall ? <a {...linkProps('/pricing')}>Pricing</a> : null}
      {paywall ? (account ? <a className="acct-pill" {...linkProps('/account')}>{account.plan === 'free' ? Math.max(0, account.left) + ' free left' : account.planName}</a> : null) : null}
      {hasRecent() ? <SearchBtn dark={dark} /> : null}
      <Avatar dark={dark} />
    </nav>
  );
}

export function Header() {
  return (
    <header className="site-head no-print">
      <div className="wrap site-head-in">
        <a className="wordmark-btn" aria-label="perdoor Underwrite home" {...linkProps('/')}><ProductMark width={104} /></a>
        <span className="spacer" />
        <FeedbackBtn />
        <AccountNav />
      </div>
    </header>
  );
}

export function Footer({ onDisclaimer, onAbout, onFeedback, inner }) {
  const { paywall, account } = useAccount();
  // Signed in: the tour of what perdoor does lives here, not on the home page.
  const tour = (e) => { e.preventDefault(); if (window.location.pathname === '/') window.dispatchEvent(new Event('perdoor:tour')); else navigate('/?tour=1'); };
  return (
    <footer className={'site-foot no-print' + (inner ? ' inner' : '')}>
      <div className="wrap site-foot-in">
        <span className="foot-brand">
          <span className="foot-mark"><Wordmark width={92} per="#111827" door="#1E3A8A" dotcom="#4B5563" label="perdoor.com" /></span>
          <span className="foot-copy">© {new Date().getFullYear()}</span>
        </span>
        <nav className="foot-links" aria-label="Site">
          {TOUR && (account || hasRecent()) ? <a className="foot-tour" href="/?tour=1" onClick={tour}>See what perdoor does <span aria-hidden="true">→</span></a> : null}<button type="button" onClick={onAbout}>About</button><a {...linkProps('/help')}>Help</a>{paywall ? <a {...linkProps('/pricing')}>Pricing</a> : null}<a {...linkProps('/your-data')}>Privacy</a>{FULL_FOOTER ? <><button type="button" onClick={onDisclaimer}>Disclaimer</button>{onFeedback ? <button type="button" onClick={onFeedback}>Feedback</button> : null}</> : null}
          <TellMenu />
        </nav>
      </div>
    </footer>
  );
}

export function Modal({ title, head, className = '', onClose, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const prev = document.activeElement;
    const key = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', key);
    const first = ref.current && ref.current.querySelector('button, a, textarea, input');
    if (first) first.focus();
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', key); document.body.style.overflow = ''; if (prev && prev.focus) prev.focus(); };
  }, [onClose]);
  return (
    <div className="modal-back no-print" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={'modal ' + className} role="dialog" aria-modal="true" aria-label={title} ref={ref}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
          {head || <h2>{title}</h2>}
          <button type="button" className="btn-reset" aria-label="Close" onClick={onClose} style={{ padding: 8, color: 'var(--muted)' }}><Close size={16} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}


export function About({ onClose }) {
  const head = (
    <div className="about-top">
      <img className="about-photo" src="/about-building.webp" alt="Apartment building with balconies, in black and white" width="1120" height="737" />
    </div>
  );
  return (
    <Modal title="About perdoor" head={head} className="about about-clean" onClose={onClose}>
      <div className="ab-kick">About perdoor</div>
      <h2 className="ab-title">Tools for multifamily pros</h2>
      <p className="ab-lead">perdoor makes simple, fast tools for the people who buy, sell, finance and run apartments.</p>
      <div className="ab-prod on"><h3>perdoor Underwrite <span className="ab-live">Live</span></h3><p>Property reports in 90 seconds. Drop in an OM, rent roll or T12 and get the numbers, the flags and the questions to ask. Private by design: files are read once, then deleted. <a {...linkProps('/your-data')} onClick={onClose}>How it works</a></p></div>
      <div className="ab-prod dim"><h3>More tools <span className="ab-soon">Coming</span></h3><p>Built the same way: one job, done well, private by design.</p></div>
      <div className="ab-foot"><span><a {...linkProps('/help')} onClick={onClose}>Help</a> · <a href="mailto:hello@perdoor.com">hello@perdoor.com</a></span><button type="button" className="btn btn-primary" onClick={onClose}>Done</button></div>
    </Modal>
  );
}

export function Disclaimer({ onClose }) {
  return (
    <Modal title="Disclaimer" onClose={onClose}>
      <p>perdoor summarizes the documents you upload as a starting point for your underwriting, not a replacement for it. Confirm key figures against the source documents and consult qualified professionals before acting.</p>
      <p>Nothing here is an appraisal, underwriting, loan quote, offer, or legal, tax, accounting or investment advice. Results are provided as is, without warranty, and perdoor is not liable for any loss from their use. By using this site you accept these terms.</p>
      <div className="row"><button type="button" className="btn btn-primary" onClick={onClose}>Done</button></div>
    </Modal>
  );
}

// "Tell us": opens the person's email app with their note filled in. No server, no stored data.
export function Feedback({ onClose }) {
  const [note, setNote] = useState('');
  const [err, setErr] = useState('');
  const [state, setState] = useState('');
  // On a report, say which kind, so the note has its context.
  const kind = (window.location.pathname.match(/^\/(om|rent-roll|t12|location)-xray|^\/(combined|r|x-ray|deal)\b/) || [])[0] || 'home';
  const send = async (e) => {
    e.preventDefault();
    if (note.trim().length < 3) { setErr('Add a few words before sending.'); return; }
    setState('busy'); setErr('');
    try {
      const r = await fetch('/api/event', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ issue: { kind: 'feedback', figure: kind.replace(/^\//, ''), note: note.trim(), page: window.location.pathname.slice(0, 40) } }) });
      if (!r.ok) throw new Error('send');
      setState('done');
    } catch (x) { setState(''); setErr('That didn’t send. Try again, or email hello@perdoor.com.'); }
  };
  return (
    <Modal title={state === 'done' ? 'Thank you' : 'Feedback'} onClose={onClose}>
      {state === 'done' ? (
        <>
          <p>Got it. We read every note, and it helps us make perdoor better.</p>
          <div className="row"><button type="button" className="btn btn-primary" onClick={onClose}>Close</button></div>
        </>
      ) : (
        <>
          <p>An idea, something that looks off, or a feature you wish we had.</p>
          <form onSubmit={send} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <label className="lbl" htmlFor="pd-note">Your note</label>
            <textarea id="pd-note" className="field" rows={5} value={note} maxLength={1000} onChange={(e) => { setNote(e.target.value); setErr(''); }} />
            {err ? <span role="alert" style={{ fontSize: 13, color: 'var(--err)' }}>{err}</span> : null}
            <div className="row"><button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button><button type="submit" className="btn btn-primary" disabled={state === 'busy'}>{state === 'busy' ? 'Sending…' : 'Send'}</button></div>
          </form>
        </>
      )}
    </Modal>
  );
}

// Signed in: a "Feedback" button in the header on every page.
export function FeedbackBtn() {
  const { account } = useAccount();
  if (!account) return null;
  return <button type="button" className="fb-btn" onClick={() => window.dispatchEvent(new Event('perdoor:feedback'))}>Feedback</button>;
}

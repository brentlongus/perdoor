import { useEffect, useRef, useState } from 'react';
import Wordmark from './Wordmark.jsx';
import { Close, Lock } from './icons.jsx';
import { linkProps } from '../lib/router.js';
import { useAccount } from '../lib/account.js';

// Pricing and sign-in links, shown only once paid plans are switched on.
export function AccountNav({ dark }) {
  const { paywall, account } = useAccount();
  if (!paywall) return null;
  return (
    <nav className={'acct-nav' + (dark ? ' dark' : '')} aria-label="Account">
      <a {...linkProps('/pricing')}>Pricing</a>
      {account ? <a className="acct-pill" {...linkProps('/account')}>{account.plan === 'free' ? Math.max(0, account.left) + ' free left' : account.planName}</a> : <a className="acct-pill" {...linkProps('/signin')}>Sign in</a>}
    </nav>
  );
}

export function Header() {
  return (
    <header className="site-head no-print">
      <div className="wrap site-head-in">
        <a className="wordmark-btn" aria-label="perdoor home" {...linkProps('/')}><Wordmark width={104} per="#9AA3B5" door="#1E3A8A" /></a>
        <span className="spacer" />
        <AccountNav />
      </div>
    </header>
  );
}

export function Footer({ onDisclaimer, onAbout }) {
  const { paywall } = useAccount();
  const pitch = paywall ? 'Tool I’ve been using: drop in an OM, rent roll or T12 and get a clean summary in about 90 seconds. Your first 3 X-Rays are free.' : 'Free tool I’ve been using: drop in an OM, rent roll or T12 and get a clean summary in about 90 seconds. No login.';
  return (
    <footer className="site-foot no-print">
      <div className="wrap site-foot-in">
        <span className="foot-mark"><Wordmark width={96} per="#9AA3B5" door="#1E3A8A" dotcom="#9AA3B5" label="perdoor.com" /></span>
        <span>Quick estimates only. Not advice. © {new Date().getFullYear()} perdoor.com</span>
        <span className="foot-links"><button type="button" onClick={onAbout}>About</button>{paywall ? <a {...linkProps('/pricing')}>Pricing</a> : null}<a {...linkProps('/your-data')}>Your data</a><button type="button" onClick={onDisclaimer}>Disclaimer</button><a href={'mailto:?subject=' + encodeURIComponent(paywall ? 'A tool for multifamily deals' : 'A free tool for multifamily deals') + '&body=' + encodeURIComponent(pitch + '\n\nhttps://perdoor.com')}>Tell a colleague</a></span>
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

// Placeholder: the LinkedIn link stays hidden until this is a real profile URL.
const LINKEDIN_URL = 'https://www.linkedin.com/in/REPLACE-ME';

export function About({ onClose }) {
  const { paywall } = useAccount();
  const head = (
    <div className="about-top">
      <img className="about-photo" src="/about-cup.webp" alt="A white coffee cup with the perdoor logo, on a sunlit wooden table" width="1120" height="630" />
      <div className="about-head">
      <img src="/favicon.svg" alt="" width="40" height="40" />
      <div><h2>About perdoor</h2><span>Simple tools for multifamily pros</span></div>
      </div>
    </div>
  );
  return (
    <Modal title="About perdoor" head={head} className="about" onClose={onClose}>
      <p className="about-lead">AI X-Rays of OMs, rent rolls and T12s, built for lenders, brokers, sponsors, owners and investors. Drop in a file, get the numbers, share them with your team, get back to the deal.</p>
      <div className="about-priv"><Lock size={16} color="#1E3A8A" /><p>{paywall ? 'Private.' : 'Free, no login and private.'} Your file is read once, then deleted, and your reports stay in your browser unless you share them. No cookies or ad trackers. <a {...linkProps('/your-data')} onClick={onClose}>See exactly what happens to your file</a>.</p></div>
      <div className="about-by">
        <span className="about-label">Made by</span>
        <div className="about-person"><img src="/brent.webp" alt="Brent Long" width="60" height="60" /><div><strong>perdoor Ventures</strong><span>Brent Long &amp; Team · 35+ years in multifamily finance, brokerage and investment</span>{LINKEDIN_URL.includes('REPLACE-ME') ? null : <a className="about-li" href={LINKEDIN_URL} target="_blank" rel="noopener noreferrer"><svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path fill="currentColor" d="M20.45 20.45h-3.55v-5.57c0-1.33-.03-3.04-1.85-3.04-1.86 0-2.14 1.45-2.14 2.94v5.67H9.35V9h3.41v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28zM5.34 7.43a2.06 2.06 0 1 1 0-4.12 2.06 2.06 0 0 1 0 4.12zM7.12 20.45H3.56V9h3.56v11.45zM22.22 0H1.77C.79 0 0 .77 0 1.73v20.54C0 23.23.79 24 1.77 24h20.45c.98 0 1.78-.77 1.78-1.73V1.73C24 .77 23.2 0 22.22 0z"/></svg>LinkedIn</a>}</div></div>
        <p className="about-why">Inspired by great coffee, and by knowing how hard but fun it is to dig into the details of a deal, rent rolls and T12s in particular.</p>
      </div>
      <div className="about-foot"><a href="mailto:hello@perdoor.com">hello@perdoor.com</a><button type="button" className="btn btn-primary" onClick={onClose}>Done</button></div>
    </Modal>
  );
}

export function Disclaimer({ onClose }) {
  return (
    <Modal title="Disclaimer" onClose={onClose}>
      <p>perdoor.com provides free calculators and AI-assisted document summaries for general information and education only. Results are estimates based on the numbers you enter or the files you upload, and they may contain errors or omissions. Nothing on this site is an appraisal, underwriting, a loan quote or commitment, an offer to buy or sell, or legal, tax, accounting or investment advice, and it should not be the sole basis for any decision.</p>
      <p>AI summaries can misread or leave out information. Always check results against the source documents and consult qualified professionals before acting. perdoor.com makes no warranty, express or implied, about the accuracy, completeness or fitness of any result, and is not liable for any loss or damage arising from use of the site. Sponsors do not review, endorse or guarantee any result. By using this site you accept these terms.</p>
      <div className="row"><button type="button" className="btn btn-primary" onClick={onClose}>Done</button></div>
    </Modal>
  );
}

// "Tell us": opens the person's email app with their note filled in. No server, no stored data.
export function Feedback({ onClose }) {
  const [note, setNote] = useState('');
  const [err, setErr] = useState(false);
  const send = (e) => {
    e.preventDefault();
    if (note.trim().length < 3) { setErr(true); return; }
    window.location.href = 'mailto:hello@perdoor.com?subject=' + encodeURIComponent('perdoor idea or fix') + '&body=' + encodeURIComponent(note.trim() + '\n\n(sent from ' + window.location.href + ')');
    onClose();
  };
  return (
    <Modal title="Send us a note" onClose={onClose}>
      <p>An idea, a fix, or a calculator you wish we had.</p>
      <form onSubmit={send} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <label className="lbl" htmlFor="pd-note">Your note</label>
        <textarea id="pd-note" className="field" rows={5} value={note} onChange={(e) => { setNote(e.target.value); setErr(false); }} />
        {err ? <span role="alert" style={{ fontSize: 13, color: 'var(--err)' }}>Add a few words before sending.</span> : null}
        <span style={{ fontSize: 13, color: 'var(--muted2)' }}>This opens your email app with the note filled in. We read every note.</span>
        <div className="row"><button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button><button type="submit" className="btn btn-primary">Send</button></div>
      </form>
    </Modal>
  );
}

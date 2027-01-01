import { FULL_FOOTER, TOUR } from '../lib/features.js';
import { useEffect, useRef, useState } from 'react';
import Wordmark from './Wordmark.jsx';
import ProductMark from './ProductMark.jsx';
import BetaTag from './BetaTag.jsx';
import { Close, Lock } from './icons.jsx';
import { linkProps, useLocation } from '../lib/router.js';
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
  // With a first and last name: both initials (first and last word, so "Brent A. Long" is BL).
  // Without a name: the first letter of the email.
  const words = account ? String(account.name || '').trim().split(/\s+/).map((w) => w.replace(/[^\p{L}\p{N}]/gu, '')).filter(Boolean) : [];
  const ini = words.length > 1 ? words[0][0] + words[words.length - 1][0] : words.length ? words[0][0] : account ? String(account.email || '').trim().charAt(0) : '';
  return (
    <a className={'avatar' + (dark ? ' dark' : '') + (account ? '' : ' out')} {...linkProps('/account')} aria-label={account ? 'Your account' : 'Sign in'} title={account ? (account.name || account.email) : 'Sign in'}>
      {account && ini ? ini.toUpperCase() : <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4" /><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" /></svg>}
    </a>
  );
}

export function AccountNav({ dark }) {
  const { paywall, account } = useAccount();
  const { path } = useLocation(); // on Your properties, search sits next to New property instead
  return (
    <nav className={'acct-nav' + (dark ? ' dark' : '')} aria-label="Account">
      {paywall ? (account ? <a className="acct-pill" {...linkProps('/account')}>{account.plan === 'free' ? Math.max(0, account.left) + ' free left' : account.planName}</a> : null) : null}
      {hasRecent() && path !== '/' ? <SearchBtn dark={dark} /> : null}
      <Avatar dark={dark} />
    </nav>
  );
}

export function Header() {
  return (
    <header className="site-head no-print">
      <div className="wrap site-head-in">
        <a className="wordmark-btn" aria-label="perdoor Screen home" {...linkProps('/')}><ProductMark width={104} /></a><BetaTag />
        <span className="spacer" />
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
          <span className="foot-copy foot-copy-only">© {new Date().getFullYear()} perdoor</span>
        </span>
        <nav className="foot-links" aria-label="Site">
          {TOUR && (account || hasRecent()) ? <a className="foot-tour" href="/?tour=1" onClick={tour}>See what perdoor does <span aria-hidden="true">→</span></a> : null}<button type="button" onClick={onAbout}>About</button><button type="button" onClick={() => window.dispatchEvent(new Event('perdoor:feedback'))}>Feedback</button><a {...linkProps('/help')}>Help</a>{paywall ? <a {...linkProps('/pricing')}>Pricing</a> : null}<a {...linkProps('/your-data')}>Privacy</a><a {...linkProps('/terms')}>Terms</a>{FULL_FOOTER ? <><button type="button" onClick={onDisclaimer}>Disclaimer</button>{onFeedback ? <button type="button" onClick={onFeedback}>Feedback</button> : null}</> : null}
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
    const key = (e) => { if (e.key === 'Escape' && onClose) onClose(); }; // onClose null: a step that must be finished
    document.addEventListener('keydown', key);
    const first = ref.current && ref.current.querySelector('button, a, textarea, input');
    if (first) first.focus();
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', key); document.body.style.overflow = ''; if (prev && prev.focus) prev.focus(); };
  }, [onClose]);
  return (
    <div className="modal-back no-print" onMouseDown={(e) => { if (e.target === e.currentTarget && onClose) onClose(); }}>
      <div className={'modal ' + className} role="dialog" aria-modal="true" aria-label={title} ref={ref}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
          {head || <h2>{title}</h2>}
          {onClose ? <button type="button" className="btn-reset" aria-label="Close" onClick={onClose} style={{ padding: 8, color: 'var(--muted)' }}><Close size={16} /></button> : null}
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
      <div className="ab-logo"><Wordmark width="100%" per="#6B7280" door="#1E3A8A" label="perdoor" /></div>
      <h2 className="ab-title">Simple tools for multifamily pros</h2>
      <p className="ab-lead">perdoor makes simple, fast tools and platforms for the people who buy, sell, finance and run apartments.</p>
      <p className="ab-first">Introducing</p>
      <div className="ab-prod on"><h3>perdoor Screen <span className="ab-live">Live</span></h3><p>Property reports in 90 seconds. Drop in an OM, rent roll or T12 and get the numbers, the flags and the questions to ask. Private by design: files are read once, then deleted. <a {...linkProps('/your-data')} onClick={onClose}>How it works</a></p></div>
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

// Feedback: one window for everything. On a report it starts with "Something looks off in this report";
// everywhere it offers "Share an idea" and "Talk to us". Notes go to the admin page; nothing from your documents is sent.
const ON_REPORT = /^\/((om|rent-roll|t12|location)-xray|combined|r|deal)\b/;
const FB_MODES = {
  off: { title: 'Something looks off', lead: 'Which figure, and what should it be? We’ll know which report you’re on.', ph: 'For example: the OM says 118 units, not 120.', kind: 'report' },
  idea: { title: 'Share an idea', lead: 'A feature you wish we had, or something that would make perdoor easier.', ph: 'Your idea', kind: 'idea' },
  talk: { title: 'Talk to us', lead: 'A question or a conversation. Leave your email and we’ll write back.', ph: 'What’s on your mind?', kind: 'contact' },
};
export function Feedback({ onClose }) {
  const { account } = useAccount();
  const onReport = ON_REPORT.test(window.location.pathname);
  const [mode, setMode] = useState(null);
  const [note, setNote] = useState('');
  const [email, setEmail] = useState((account && account.email) || '');
  const [err, setErr] = useState('');
  const [state, setState] = useState('');
  const m = mode ? FB_MODES[mode] : null;
  const where = (window.location.pathname.match(ON_REPORT) || [])[1] || 'home';
  const send = async (e) => {
    e.preventDefault();
    if (note.trim().length < 3) { setErr('Add a few words before sending.'); return; }
    if (mode === 'talk' && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) { setErr('Add your email so we can write back.'); return; }
    setState('busy'); setErr('');
    const body = (mode === 'talk' ? 'Reply to: ' + email.trim() + '\n\n' : '') + note.trim();
    try {
      const r = await fetch('/api/event', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ issue: { kind: m.kind, figure: where, note: body.slice(0, 1000), page: window.location.pathname.slice(0, 40) } }) });
      if (!r.ok) throw new Error('send');
      setState('done');
    } catch (x) { setState(''); setErr('That didn’t send. Try again, or email hello@perdoor.com.'); }
  };
  if (state === 'done') {
    return (
      <Modal title="Thank you" onClose={onClose}>
        <p>{mode === 'talk' ? 'Got it. We’ll write back to ' + email.trim() + '.' : 'Got it. We read every note, and it helps us make perdoor better.'}</p>
        <div className="row"><button type="button" className="btn btn-primary" onClick={onClose}>Close</button></div>
      </Modal>
    );
  }
  if (!m) {
    const opts = [onReport ? ['off', 'Something looks off in this report', 'A figure, a flag or a section that isn’t right.'] : null, ['idea', 'Share an idea', 'A feature or a fix you’d like.'], ['talk', 'Talk to us', 'A question or a conversation. We’ll write back.']].filter(Boolean);
    return (
      <Modal title="Feedback" onClose={onClose}>
        <div className="fb-opts">{opts.map(([k, t, sub]) => <button key={k} type="button" className="fb-opt" onClick={() => setMode(k)}><strong>{t}</strong><span>{sub}</span></button>)}</div>
        <p className="fb-mail">Or email <a href="mailto:hello@perdoor.com">hello@perdoor.com</a></p>
      </Modal>
    );
  }
  return (
    <Modal title={m.title} onClose={onClose}>
      <p>{m.lead}</p>
      <form onSubmit={send} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <label className="sr-only" htmlFor="pd-note">Your note</label>
        <textarea id="pd-note" className="field" rows={5} autoFocus value={note} maxLength={900} placeholder={m.ph} aria-describedby="pd-err" onChange={(e) => { setNote(e.target.value); setErr(''); }} />
        {mode === 'talk' ? <><label className="lbl" htmlFor="pd-email">Your email</label><input id="pd-email" className="field" type="email" value={email} aria-describedby="pd-err" onChange={(e) => { setEmail(e.target.value); setErr(''); }} /></> : null}
        <span id="pd-err" aria-live="polite" style={{ fontSize: 13, color: 'var(--err)', minHeight: 18 }}>{err}</span>
        <div className="row"><button type="button" className="btn btn-ghost" onClick={() => { setMode(null); setErr(''); }}>Back</button><button type="submit" className="btn btn-primary" disabled={state === 'busy'}>{state === 'busy' ? 'Sending…' : 'Send'}</button></div>
        {mode === 'off' ? <small style={{ color: '#6B7280' }}>Sends only what you type here, never your document.</small> : null}
      </form>
    </Modal>
  );
}

// Signed in: a "Feedback" button in the header on every page.
export function FeedbackBtn() {
  const { account } = useAccount();
  if (!account) return null;
  return <button type="button" className="fb-btn" onClick={() => window.dispatchEvent(new Event('perdoor:feedback'))}>Feedback</button>;
}

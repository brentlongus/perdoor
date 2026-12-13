import { useEffect, useRef, useState } from 'react';
import Wordmark from './Wordmark.jsx';
import MoodImage from './MoodImage.jsx';
import { Close } from './icons.jsx';
import { linkProps } from '../lib/router.js';

export function Header() {
  return (
    <header className="site-head no-print">
      <div className="wrap site-head-in">
        <a className="wordmark-btn" aria-label="perdoor home" {...linkProps('/')}><Wordmark width={104} per="#9AA3B5" door="#1E3A8A" /></a>
        <span className="spacer" />
        <a className="head-new" {...linkProps('/')}><span aria-hidden="true">+</span>New X-Ray</a>
      </div>
    </header>
  );
}

export function Footer({ onDisclaimer, onAbout }) {
  return (
    <footer className="site-foot no-print">
      <div className="wrap site-foot-in">
        <span className="foot-mark" role="img" aria-label="perdoor.com"><Wordmark width={96} per="#9AA3B5" door="#1E3A8A" /><span>.com</span></span>
        <span>Quick estimates only. Not advice. © {new Date().getFullYear()} perdoor.com</span>
        <span className="foot-links"><button type="button" onClick={onAbout}>About</button><a {...linkProps('/your-data')}>Your data</a><button type="button" onClick={onDisclaimer}>Disclaimer</button><a href={'mailto:?subject=' + encodeURIComponent('A free tool for multifamily deals') + '&body=' + encodeURIComponent('Free tool I’ve been using: drop in an OM, rent roll or T12 and get a clean summary in about 90 seconds. No login.\n\nhttps://perdoor.com')}>Tell a colleague</a><a href="mailto:hello@perdoor.com">hello@perdoor.com</a></span>
      </div>
    </footer>
  );
}

export function Modal({ title, onClose, children }) {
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
      <div className="modal" role="dialog" aria-modal="true" aria-label={title} ref={ref}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
          <h2>{title}</h2>
          <button type="button" className="btn-reset" aria-label="Close" onClick={onClose} style={{ padding: 8, color: 'var(--muted)' }}><Close size={16} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function About({ onClose }) {
  return (
    <Modal title="About perdoor" onClose={onClose}>
      <p><strong style={{ color: 'var(--ink2)' }}>Simple tools for multifamily pros.</strong></p>
      <p>AI X-Rays of OMs, rent rolls and T12s, built for lenders, brokers, sponsors, owners and investors. Drop in a file, get the numbers, get back to the deal.</p>
      <p>Free, no login and private. Your file is read once to build your summary, then discarded, and your reports stay in your browser. No cookies or ad trackers. <a {...linkProps('/your-data')} onClick={onClose}>See exactly what happens to your file</a>.</p>
      <MoodImage />
      <p>perdoor is built by Brent Long, who has spent more than 35 years in multifamily finance, brokerage and investment.</p>
      <p>Questions? <a href="mailto:hello@perdoor.com">hello@perdoor.com</a></p>
      <div className="row"><button type="button" className="btn btn-primary" onClick={onClose}>Done</button></div>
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

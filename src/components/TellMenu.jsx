import { useEffect, useRef, useState } from 'react';
import { track } from '../lib/track.js';
import { Mail, Msg, LinkI, Check } from './icons.jsx';

// "Tell a colleague" in the footer: a small menu to text, email or copy a link to perdoor.
// Only a link to the site is shared, never a report or a file.
const SITE = 'https://perdoor.com';
const MSG = 'Check out perdoor: drop in an OM, rent roll or T12 and get a full property report in 90 seconds.';

export default function TellMenu() {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const box = useRef(null);
  const enc = encodeURIComponent;
  useEffect(() => {
    if (!open) return undefined;
    const off = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false); };
    const key = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', off); document.addEventListener('keydown', key);
    return () => { document.removeEventListener('pointerdown', off); document.removeEventListener('keydown', key); };
  }, [open]);
  const copy = async () => {
    track('tell_copy');
    try { await navigator.clipboard.writeText(MSG + ' ' + SITE); } catch (e) { /* ignore */ }
    setCopied(true); setTimeout(() => { setCopied(false); setOpen(false); }, 1400);
  };
  return (
    <span className="tm" ref={box}>
      <button type="button" className="foot-tell" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>Tell a colleague</button>
      {open ? (
        <span className="tm-menu" role="menu">
          <strong>Tell a colleague</strong>
          <a role="menuitem" href={'sms:?&body=' + enc(MSG + ' ' + SITE)} onClick={() => { track('tell_text'); setOpen(false); }}><Msg size={16} />Text</a>
          <a role="menuitem" href={'mailto:?subject=' + enc('A tool for multifamily deals') + '&body=' + enc(MSG + '\n\n' + SITE)} onClick={() => { track('tell_email'); setOpen(false); }}><Mail size={16} />Email</a>
          <button type="button" role="menuitem" onClick={copy}>{copied ? <><Check size={16} />Copied</> : <><LinkI size={16} />Copy link</>}</button>
        </span>
      ) : null}
    </span>
  );
}

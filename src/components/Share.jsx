import { track } from '../lib/track.js';
import { useEffect, useRef, useState } from 'react';
import { shortenShareUrl } from '../xray/shareLink.js';
import { ShareI, Close, Mail, Msg, LinkI, Lock, Check } from './icons.jsx';

import { TAGLINE_WEB } from '../lib/disclaimer.js';
export const SIG = TAGLINE_WEB;

// Share always opens perdoor's own panel: the link itself, then Copy link, Email and Text.
export default function Share({ title, text, url, note, align }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const box = useRef(null);
  // A short link is made when the panel opens; the long link is the fallback.
  const [short, setShort] = useState(null);
  useEffect(() => { setShort(null); }, [url]);
  useEffect(() => {
    if (!open || !url || short) return undefined;
    let on = true; shortenShareUrl(url).then((s) => { if (on) setShort(s); });
    return () => { on = false; };
  }, [open, url, short]);
  // Off by default: the people you send it to can view, print and download, but get no Share button.
  const [fwd, setFwd] = useState(false);
  const base = short || url;
  const link = base ? base + (fwd ? '~f' : '') : base;
  const body = text + '\n' + (link || '') + '\n\n' + SIG;
  useEffect(() => {
    if (!open) return undefined;
    const away = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', away); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', esc); };
  }, [open]);
  const write = async (str) => {
    try { await navigator.clipboard.writeText(str); } catch (e) {
      const ta = document.createElement('textarea'); ta.value = str; document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); } catch (e2) { /* ignore */ } ta.remove();
    }
  };
  const copy = async () => { await write(link); setCopied(true); setTimeout(() => setCopied(false), 1800); };
  const enc = encodeURIComponent;
  return (
    <div ref={box} style={{ position: 'relative', display: 'inline-flex' }}>
      <button type="button" className="btn btn-primary" onClick={() => { if (!open) track('share_open'); setOpen((o) => !o); }} aria-expanded={open} disabled={!url}><ShareI size={17} /><span className="tool-lab">{url ? 'Share' : 'Preparing link…'}</span></button>
      {open && (
        <div role="dialog" aria-label="Share this X-Ray" className={'share-pop' + (align === 'right' ? ' right' : '')}>
          <div className="sh-head">
            <div><strong>Share this X-Ray</strong><span>{title}</span></div>
            <button type="button" className="btn-reset sh-x" aria-label="Close" onClick={() => setOpen(false)}><Close size={15} /></button>
          </div>
          <div className="sh-link">
            <LinkI size={15} color="#8C95A8" />
            <input id="share-url" aria-label="Share link" readOnly value={short ? link : 'Making a short link…'} onFocus={(e) => e.target.select()} />
            <button type="button" className={'sh-copy' + (copied ? ' done' : '')} onClick={() => { track('share_copy'); copy(); }}>{copied ? <><Check size={14} />Copied</> : 'Copy link'}</button>
          </div>
          <div className="sh-ways">
            <a onClick={() => track('share_email')} href={`mailto:?subject=${enc(title)}&body=${enc(body)}`}><Mail size={17} /><span>Email</span></a>
            <a onClick={() => track('share_text')} href={`sms:?&body=${enc(body)}`}><Msg size={17} /><span>Text</span></a>
          </div>
          <label className="sh-fwd"><input type="checkbox" checked={fwd} onChange={(e) => { setFwd(e.target.checked); setCopied(false); }} /><span><strong>Allow forwarding</strong>Let the people you send this to share it with others.</span></label>
          {note ? <p className="sh-note"><Lock size={12} color="#8C95A8" /><span>{note}</span></p> : null}
        </div>
      )}
    </div>
  );
}

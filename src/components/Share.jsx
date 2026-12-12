import { track } from '../lib/track.js';
import { useEffect, useRef, useState } from 'react';
import { ShareI, Close, Mail, Msg, Hash, InI, LinkI, Lock, Check } from './icons.jsx';

export const SIG = 'Made with perdoor.com';

// Share always opens perdoor's own panel: the link itself, then Copy link, Email, Text and LinkedIn.
export default function Share({ title, text, url, note, align }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [slack, setSlack] = useState(false);
  const box = useRef(null);
  const body = text + '\n\n' + SIG + '\n' + (url || '');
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
  const copy = async () => { await write(url); setCopied(true); setTimeout(() => setCopied(false), 1800); };
  // Slack has no web share link: copy a ready-to-paste message, then open the Slack app.
  const toSlack = async () => {
    await write(text + '\n' + url);
    setSlack(true); setTimeout(() => setSlack(false), 6000);
    try { window.location.href = 'slack://open'; } catch (e) { /* app not installed */ }
  };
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
            <input id="share-url" aria-label="Share link" readOnly value={url} onFocus={(e) => e.target.select()} />
            <button type="button" className={'sh-copy' + (copied ? ' done' : '')} onClick={() => { track('share_copy'); copy(); }}>{copied ? <><Check size={14} />Copied</> : 'Copy link'}</button>
          </div>
          <div className="sh-ways">
            <a onClick={() => track('share_email')} href={`mailto:?subject=${enc(title)}&body=${enc(body)}`}><Mail size={17} /><span>Email</span></a>
            <a onClick={() => track('share_text')} href={`sms:?&body=${enc(body)}`}><Msg size={17} /><span>Text</span></a>
            <button type="button" onClick={() => { track('share_slack'); toSlack(); }}><Hash size={17} /><span>Slack</span></button>
            <a onClick={() => track('share_linkedin')} target="_blank" rel="noopener noreferrer" href={`https://www.linkedin.com/sharing/share-offsite/?url=${enc(url)}`}><InI size={17} /><span>LinkedIn</span></a>
          </div>
          {slack ? <p role="status" className="sh-status"><strong>Copied for Slack.</strong> Paste it into any channel or DM.</p> : null}
          {note ? <p className="sh-note"><Lock size={12} color="#8C95A8" /><span>{note}</span></p> : null}
        </div>
      )}
    </div>
  );
}

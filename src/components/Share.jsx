import { track } from '../lib/track.js';
import { useEffect, useRef, useState } from 'react';
import { ShareI, Close } from './icons.jsx';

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
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <strong style={{ fontSize: 15, color: 'var(--ink2)' }}>Share this X-Ray</strong>
            <button type="button" className="btn-reset" aria-label="Close" onClick={() => setOpen(false)} style={{ padding: 6, color: 'var(--muted)' }}><Close size={15} /></button>
          </div>
          <label className="lbl" htmlFor="share-url" style={{ fontSize: 13 }}>Link</label>
          <div style={{ display: 'flex', gap: 8 }}>
            <input id="share-url" className="field" readOnly value={url} onFocus={(e) => e.target.select()} style={{ flex: 1, minWidth: 0, padding: '9px 11px', fontSize: 13, color: 'var(--muted)' }} />
            <button type="button" className="btn btn-primary" onClick={() => { track('share_copy'); copy(); }}>{copied ? 'Copied' : 'Copy link'}</button>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8 }}>
            <a className="btn btn-ghost" style={{ textDecoration: 'none' }} onClick={() => track('share_email')} href={`mailto:?subject=${enc(title)}&body=${enc(body)}`}>Email</a>
            <a className="btn btn-ghost" style={{ textDecoration: 'none' }} onClick={() => track('share_text')} href={`sms:?&body=${enc(body)}`}>Text</a>
          </div>
          <div className="share-more"><span>Also:</span><button type="button" className="textlink" onClick={() => { track('share_slack'); toSlack(); }}>Slack</button><a className="textlink" onClick={() => track('share_linkedin')} target="_blank" rel="noopener noreferrer" href={`https://www.linkedin.com/sharing/share-offsite/?url=${enc(url)}`}>LinkedIn</a></div>
          {slack ? <p role="status" style={{ margin: 0, padding: '8px 10px', borderRadius: 8, background: 'var(--navy-soft)', fontSize: 13, color: 'var(--navy)' }}><strong>Copied for Slack.</strong> Paste it into any channel or DM.</p> : null}
          {note ? <p style={{ margin: 0, fontSize: 12, lineHeight: 1.45, color: 'var(--muted2)' }}>{note}</p> : null}
        </div>
      )}
    </div>
  );
}

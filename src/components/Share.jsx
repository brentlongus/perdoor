import { useState } from 'react';
import { ShareI, Close } from './icons.jsx';

export const SIG = 'Made with perdoor.com';

// Share uses the phone's or computer's own share sheet when it has one,
// and otherwise opens a small panel: Copy, Email, Text, LinkedIn.
export default function Share({ title, text, url, note, label = 'Share' }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const body = text + '\n\n' + SIG + '\n' + url;
  const go = async () => {
    if (navigator.share) {
      try { await navigator.share({ title, text: text + '\n\n' + SIG, url }); return; } catch (e) { if (e && e.name === 'AbortError') return; }
    }
    setOpen((o) => !o);
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(body); } catch (e) {
      const ta = document.createElement('textarea'); ta.value = body; document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); } catch (e2) { /* ignore */ } ta.remove();
    }
    setCopied(true); setTimeout(() => setCopied(false), 1800);
  };
  const enc = encodeURIComponent;
  return (
    <div style={{ position: 'relative', display: 'inline-flex' }}>
      <button type="button" className="btn btn-primary" onClick={go} aria-expanded={open} disabled={!url}><ShareI size={17} />{url ? label : 'Preparing link…'}</button>
      {open && (
        <div role="dialog" aria-label="Share" style={{ position: 'absolute', bottom: 'calc(100% + 10px)', left: 0, zIndex: 20, width: 320, maxWidth: '86vw', padding: 14, borderRadius: 14, background: '#FFFFFF', border: '1px solid var(--line)', boxShadow: '0 20px 50px rgba(15,23,42,0.18)', display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <strong style={{ fontSize: 15, color: 'var(--ink2)' }}>Share</strong>
            <button type="button" className="btn-reset" aria-label="Close" onClick={() => setOpen(false)} style={{ padding: 6, color: 'var(--muted)' }}><Close size={15} /></button>
          </div>
          <p style={{ margin: 0, fontSize: 13, lineHeight: 1.5, color: 'var(--muted)', whiteSpace: 'pre-line', maxHeight: 120, overflow: 'auto', wordBreak: 'break-all' }}>{text}</p>
          {note ? <p style={{ margin: 0, fontSize: 12, lineHeight: 1.45, color: 'var(--muted2)' }}>{note}</p> : null}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <button type="button" className="btn btn-ghost" onClick={copy}>{copied ? 'Copied' : 'Copy'}</button>
            <a className="btn btn-ghost" style={{ textDecoration: 'none' }} href={`mailto:?subject=${enc(title)}&body=${enc(body)}`}>Email</a>
            <a className="btn btn-ghost" style={{ textDecoration: 'none' }} href={`sms:?&body=${enc(body)}`}>Text</a>
            <a className="btn btn-ghost" style={{ textDecoration: 'none' }} target="_blank" rel="noopener noreferrer" href={`https://www.linkedin.com/sharing/share-offsite/?url=${enc(url)}`}>LinkedIn</a>
          </div>
        </div>
      )}
    </div>
  );
}

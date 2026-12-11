import { useState } from 'react';
import { ShareI } from './icons.jsx';
import { SIG } from './Share.jsx';

// A visible share box at the top of a report: the link itself, plus Copy / Email / Text.
export default function ShareBar({ url, title, text, comments = 0, sample }) {
  const [copied, setCopied] = useState(false);
  const body = text + '\n\n' + SIG + '\n' + (url || '');
  const copy = async () => {
    if (!url) return;
    try { await navigator.clipboard.writeText(url); } catch (e) {
      const ta = document.createElement('textarea'); ta.value = url; document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); } catch (e2) { /* ignore */ } ta.remove();
    }
    setCopied(true); setTimeout(() => setCopied(false), 2000);
  };
  const enc = encodeURIComponent;
  return (
    <section className="sharebar no-print" aria-label="Share this X-Ray">
      <div className="sb-head">
        <span className="sb-ic"><ShareI size={16} color="#1E3A8A" /></span>
        <div>
          <strong>Share this X-Ray</strong>
          <span>{sample ? 'Send someone this sample.' : 'Anyone with the link can see this summary' + (comments ? ' and its ' + comments + (comments === 1 ? ' comment' : ' comments') : '') + ', and add comments. Your file is never included and perdoor stores nothing.'}</span>
        </div>
      </div>
      <div className="sb-row">
        <input className="field sb-url" readOnly value={url || 'Preparing link…'} aria-label="Share link" onFocus={(e) => e.target.select()} />
        <button type="button" className="btn btn-primary" onClick={copy} disabled={!url}>{copied ? 'Link copied' : 'Copy link'}</button>
        <a className={'btn btn-ghost' + (url ? '' : ' is-off')} style={{ textDecoration: 'none' }} href={url ? `mailto:?subject=${enc(title)}&body=${enc(body)}` : undefined}>Email</a>
        <a className={'btn btn-ghost' + (url ? '' : ' is-off')} style={{ textDecoration: 'none' }} href={url ? `sms:?&body=${enc(body)}` : undefined}>Text</a>
      </div>
    </section>
  );
}

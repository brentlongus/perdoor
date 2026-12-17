import Wordmark from './Wordmark.jsx';
import { today } from '../lib/fmt.js';
import { TAGLINE } from '../lib/disclaimer.js';

// Shown only on paper and in saved PDFs: the logo at the top…
export default function PrintHeader({ title }) {
  return (
    <div className="print-only" style={{ justifyContent: 'space-between', alignItems: 'center', paddingBottom: 12, marginBottom: 6, borderBottom: '2px solid #0A0A0A' }}>
      <Wordmark width={98} per="#4B5563" door="#1E3A8A" label="perdoor" />
      <span style={{ fontSize: 12, color: '#55554F' }}>{title} · {today()}</span>
    </div>
  );
}

// …and the web address and email at the end.
export function PrintFooter() {
  return (
    <div className="print-only print-foot" style={{ flexDirection: 'column', alignItems: 'center', gap: 4, paddingTop: 12, borderTop: '1px solid #D7DCE5', fontSize: 12, color: '#55554F' }}>
      <strong style={{ fontSize: 13, color: '#0F172A' }}>{TAGLINE}</strong>
      <span className="pf-addr" style={{ display: 'flex', gap: 10 }}>
        <a href="https://perdoor.com" style={{ color: '#1E3A8A', textDecoration: 'none', fontWeight: 600 }}>perdoor.com</a>
        <span aria-hidden="true">·</span>
        <a href="mailto:hello@perdoor.com" style={{ color: '#1E3A8A', textDecoration: 'none' }}>hello@perdoor.com</a>
      </span>
    </div>
  );
}

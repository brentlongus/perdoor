import ProductMark from './ProductMark.jsx';
import { today } from '../lib/fmt.js';
import { TAGLINE } from '../lib/disclaimer.js';

// Shown only on paper and in saved PDFs: the logo at the top…
export default function PrintHeader({ title }) {
  return (
    <div className="print-only" style={{ justifyContent: 'space-between', alignItems: 'center', paddingBottom: 12, marginBottom: 6, borderBottom: '2px solid #0A0A0A' }}>
      <ProductMark width={98} name="#374151" line="#C9CED8" />
      <span style={{ fontSize: 12, color: '#55554F' }}>{title} · {today()}</span>
    </div>
  );
}

// …and the tagline at the end. The web address, email and page number sit in every page's footer line.
export function PrintFooter() {
  return (
    <div className="print-only print-foot" style={{ flexDirection: 'column', alignItems: 'center', gap: 4, paddingTop: 12, borderTop: '1px solid #D7DCE5', fontSize: 12, color: '#55554F' }}>
      <strong style={{ fontSize: 13, color: '#0F172A' }}>{TAGLINE}</strong>
    </div>
  );
}

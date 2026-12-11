import { sponsorFor } from '../lib/sponsors.js';
import { Arrow } from './icons.jsx';

// A small, clearly labeled sponsor mention. Sponsors never see files or numbers.
export default function SponsorCard({ slot }) {
  const s = sponsorFor(slot);
  if (!s) return null;
  return (
    <aside className="spons no-print" aria-label={'Sponsored by ' + s.name}>
      <span className="spons-k">This X-Ray is sponsored by</span>
      <a className="spons-main" href={s.url} target="_blank" rel="sponsored noopener noreferrer">
        {s.logo ? <img src={s.logo} alt={s.name} className="spons-logo" /> : <span className="spons-name">{s.name}</span>}
        <span className="spons-line">{s.line}</span>
        <span className="spons-cta">{s.cta}<Arrow size={14} /></span>
      </a>
      <span className="spons-fine">Sponsored · never sees your file or your numbers</span>
    </aside>
  );
}

import { sponsorFor } from '../lib/sponsors.js';
import { Arrow } from './icons.jsx';

// A small, clearly labeled sponsor mention, tailored to the deal's location and size when known.
export default function SponsorCard({ slot, deal = {} }) {
  const s = sponsorFor(slot, deal);
  if (!s) return null;
  const units = Number(deal.units) || 0;
  const place = [deal.city, deal.state].filter(Boolean).join(', ');
  const hook = units || place
    ? `Financing ${units ? 'a ' + units.toLocaleString('en-US') + '-unit deal' : 'multifamily'}${place ? ' in ' + place : ''}?`
    : '';
  return (
    <aside className="spons no-print" aria-label={'Sponsored by ' + s.name}>
      <span className="spons-k"><b>Sponsor</b>Brought to you by</span>
      <a className="spons-main" href={s.url} target="_blank" rel="sponsored noopener noreferrer">
        {s.logo ? <img src={s.logo} alt={s.name} className="spons-logo" /> : <span className="spons-name">{s.name}</span>}
        {hook ? <span className="spons-hook" key={hook}>{hook}</span> : null}
        <span className="spons-line">{s.line}</span>
        <span className="spons-cta">{s.cta}<Arrow size={14} /></span>
      </a>
      <span className="spons-fine">Sponsored · never sees your file or your numbers</span>
    </aside>
  );
}

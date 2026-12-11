import { sponsorFor } from '../lib/sponsors.js';
import { useEffect } from 'react';
import { Arrow } from './icons.jsx';
import { track } from '../lib/track.js';

// A small, clearly labeled sponsor mention, tailored to the deal's location and size when known.
export default function SponsorCard({ slot, deal = {} }) {
  const s = sponsorFor(slot, deal);
  const sid = s ? s.id || String(s.name).toLowerCase().replace(/[^a-z0-9]+/g, '-') : null;
  useEffect(() => { if (sid) track('sponsor_view', sid); }, [sid]);
  if (!s) return null;
  const units = Number(deal.units) || 0;
  const place = [deal.city, deal.state].filter(Boolean).join(', ');
  const hook = units || place
    ? `Financing ${units ? 'a ' + units.toLocaleString('en-US') + '-unit deal' : 'multifamily'}${place ? ' in ' + place : ''}?`
    : '';
  return (
    <aside className="spons no-print" aria-label={'Sponsored by ' + s.name}>
      <span className="spons-k"><b>Sponsor</b>Brought to you by</span>
      <a className="spons-main" href={s.url} target="_blank" rel="sponsored noopener noreferrer" onClick={() => track('sponsor_click', sid)}>
        {s.logo ? <img src={s.logo} alt={s.name} className="spons-logo" /> : <span className="spons-name">{s.name}</span>}
        {hook ? <span className="spons-hook" key={hook}>{hook}</span> : null}
        <span className="spons-line">{s.line}</span>
        <span className="spons-cta">{s.cta}<Arrow size={14} /></span>
      </a>
      <span className="spons-fine">Sponsor never sees your file or your numbers</span>
    </aside>
  );
}

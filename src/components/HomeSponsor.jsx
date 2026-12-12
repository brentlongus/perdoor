import { useEffect } from 'react';
import { sponsorFor } from '../lib/sponsors.js';
import { track } from '../lib/track.js';
import { Arrow } from './icons.jsx';

// A slim "Presented by" strip on the home page. Same sponsor list and rules as the other placements.
export default function HomeSponsor() {
  const s = sponsorFor('home', {});
  const sid = s ? s.id || String(s.name).toLowerCase().replace(/[^a-z0-9]+/g, '-') : null;
  useEffect(() => { if (sid) track('sponsor_view', sid); }, [sid]);
  if (!s) return null;
  return (
    <aside className="home-spons no-print" aria-label={'Home page sponsor: ' + s.name}>
      <div className="wrap home-spons-in">
        <span className="home-spons-k">Home Page Sponsor</span>
        <a href={s.url} target="_blank" rel="sponsored noopener noreferrer" className="home-spons-main" onClick={() => track('sponsor_click', sid)}>
          {s.logo ? <img src={s.logo} alt={s.name} /> : <strong>{s.name}</strong>}
          <span className="home-spons-line">{s.line}</span>
          <span className="home-spons-cta">{s.cta}<Arrow size={13} /></span>
        </a>
      </div>
    </aside>
  );
}

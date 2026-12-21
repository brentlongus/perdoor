import { useEffect, useState } from 'react';
import { dealOf, addHrefOf, combineDealHref, KINDS, NAMES, kindOf } from '../components/DealList.jsx';
import { openHref, RECENT_EVT, staleParts } from './recent.js';
import { navigate } from '../lib/router.js';

// "This deal": four tiles at the top of a report. Filled = in this deal (tap to open), dashed = tap to add.
const HINT = { om: 'Add the file', rr: 'Add the file', t12: 'Add the file', loc: 'From the address' };
const Check = () => <svg width="13" height="13" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg>;
const Plus = () => <svg width="13" height="13" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" /></svg>;

export default function DealTrack({ entryKey, address, notes = 0, meta = null }) {
  const [, setTick] = useState(0);
  useEffect(() => { const f = () => setTick((n) => n + 1); window.addEventListener(RECENT_EVT, f); return () => window.removeEventListener(RECENT_EVT, f); }, []);
  const key = typeof entryKey === 'function' ? entryKey() : entryKey;
  const d = dealOf(key);
  if (!d) return null;
  const here = d.all.find((x) => x.id === key || x.url === key);
  const hereKind = here ? kindOf(here) : null;
  const have = KINDS.filter((k) => d.by[k]);
  const comb = d.by.comb && d.by.comb[0];
  const combFresh = comb && !staleParts(comb).length && (comb.parts || []).length === have.length;
  const go = (href) => (href.startsWith('/combined') || href.includes('mine=1') ? window.location.assign(href) : navigate(href));
  return (
    <div className="dtrack no-print" aria-label="Reports in this deal">
      <div className="dtrack-head">
        <span><b>This deal:</b> {have.length} of 4 reports</span>
        {have.length >= 2 ? (combFresh
          ? <button type="button" className="dtrack-comb" onClick={() => go(openHref(comb))}>Open the combined report →</button>
          : <button type="button" className="dtrack-comb" onClick={() => go(combineDealHref(d))}>Combine into one report →</button>) : null}
      </div>
      <div className="dtrack-row">
        {KINDS.map((k) => {
          const x = d.by[k] && d.by[k][0];
          const cur = k === hereKind;
          return x
            ? <button key={k} type="button" className={'dtrack-t on' + (cur ? ' cur' : '')} aria-current={cur ? 'page' : undefined} disabled={cur} onClick={() => go(openHref(x))}><i><Check /></i><span>{NAMES[k]}<small>{cur ? 'You’re here' : 'Open'}</small></span></button>
            : <button key={k} type="button" className="dtrack-t" onClick={() => go(addHrefOf(d, k, address))}><i><Plus /></i><span>{NAMES[k]}<small>{HINT[k]}</small></span></button>;
        })}
      </div>
      {notes ? (
        <a className="dtrack-notes" href="#ask-notes" onClick={(e) => { e.preventDefault(); const el = document.getElementById('ask-notes'); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }}>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12Z" /></svg>
          <span>This report has <b>{notes === 1 ? '1 note' : notes + ' notes'} from Ask</b></span>
          <em>See {notes === 1 ? 'it' : 'them'} ↓</em>
        </a>
      ) : null}
      {meta ? <div className="dtrack-meta">{meta}</div> : null}
    </div>
  );
}

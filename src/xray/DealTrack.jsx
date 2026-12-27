import { createPortal } from 'react-dom';
import PropLine from './PropLine.jsx';
import { useEffect, useRef, useState } from 'react';
import { dealOf, addHrefOf, combineDealHref, KINDS, NAMES, kindOf } from '../components/DealList.jsx';
import DropZone from '../components/DropZone.jsx';
import { openHref, RECENT_EVT, staleParts } from './recent.js';
import { setPending, setPendingDealKey, setPendingDeal } from '../lib/pending.js';
import { navigate } from '../lib/router.js';
import PlaceFind from './PlaceFind.jsx';
import ChangeAddress from './ChangeAddress.jsx';
import RenameProperty from './RenameProperty.jsx';
import { setDhSlot } from '../lib/dhSlot.js';

// The deal at the top of each of its X-Rays (and its summary): name, facts, then tabs.
// Summary · OM · Rent Roll · T12 · Location. A filled tab opens that X-Ray; an empty tab is a drop zone.
// Files are added through the drop box on an empty tab; a drop elsewhere on the page is ignored.
const ORDER = ['om', 'rr', 't12', 'loc'];
const EMPTY = { om: 'the OM', rr: 'the rent roll', t12: 'the T12', loc: 'a Location X-Ray' };
const units = (x) => {
  if (!x) return '';
  if (Number(x.units) > 0) return String(x.units);
  const m = String([x.detail, x.facts].filter(Boolean).join(' ')).match(/(\d[\d,]*)\s*units/i);
  if (m) return m[1];
  const k = (x.keys || []).find(([l]) => /^units$/i.test(String(l)));
  return k ? String(k[1]).replace(/[^\d,]/g, '') : '';
};
const cityOf = (addr) => { const p = String(addr || '').split(',').map((s) => s.trim()).filter(Boolean); if (p.length < 3) return ''; const st = (p[p.length - 1].match(/^([A-Z]{2})\b/) || [])[1] || ''; return p[p.length - 2] + (st ? ', ' + st : ''); };

// The Location tab when the property's address isn't known yet: find it by address or name, then run.
function LocFind({ dealKey }) {
  const find = useRef(null);
  const go = async () => { const r = find.current && await find.current.submit(); if (r) { setPendingDealKey(dealKey); navigate('/location-xray?street=' + encodeURIComponent(r.street) + '&zip=' + r.zip); } };
  return <form className="dh-locfind" onSubmit={(e) => { e.preventDefault(); go(); }}><PlaceFind ref={find} id="dhf" autoFocus onEnter={go} button={<button type="submit" className="btn btn-primary">Run the Location X-Ray</button>} /></form>;
}
export default function DealTrack({ entryKey, address, notes = 0, meta = null }) {
  const [changing, setChanging] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [, setTick] = useState(0);
  const [adding, setAdding] = useState(null); // an empty tab that's open: 'om' | 'rr' | 't12' | 'loc' | 'sum'
  const [over, setOver] = useState(false);
  useEffect(() => { const f = () => setTick((n) => n + 1); window.addEventListener(RECENT_EVT, f); return () => window.removeEventListener(RECENT_EVT, f); }, []);
  const key = typeof entryKey === 'function' ? entryKey() : entryKey;
  const d = dealOf(key);

  // An open empty tab replaces the report below it (until another tab is picked).
  // Viewing a property's reports: the site header steps aside; the back link below takes you home.
  useEffect(() => { document.body.classList.add('is-report'); return () => document.body.classList.remove('is-report'); }, []);
  useEffect(() => { document.body.classList.toggle('dh-adding', !!adding); return () => document.body.classList.remove('dh-adding'); }, [adding]);

  const addFile = (f) => { if (!f || !d) return; setPending(f); setPendingDealKey(d.key); navigate('/x-ray'); };
  // Several files at once (say the OM, rent roll and T12 together): each becomes its own report in this property.
  const addFiles = (fs) => { if (!fs || !fs.length || !d) return; setPendingDeal(fs); setPendingDealKey(d.key); navigate('/deal'); };
  // A file dropped elsewhere on the page is ignored (and kept from opening in the browser).
  useEffect(() => {
    if (!d) return undefined;
    let n = 0;
    const has = (e) => Array.from((e.dataTransfer && e.dataTransfer.types) || []).includes('Files');
    const enter = (e) => { if (!has(e)) return; e.preventDefault(); n += 1; };
    const leave = (e) => { if (!has(e)) return; n = Math.max(0, n - 1); if (!n) setOver(false); };
    const overF = (e) => { if (has(e)) e.preventDefault(); };
    const drop = (e) => { if (!has(e)) return; e.preventDefault(); n = 0; setOver(false); }; // no page-wide drop: files go in the drop box on an empty tab
    window.addEventListener('dragenter', enter); window.addEventListener('dragleave', leave); window.addEventListener('dragover', overF); window.addEventListener('drop', drop);
    return () => { window.removeEventListener('dragenter', enter); window.removeEventListener('dragleave', leave); window.removeEventListener('dragover', overF); window.removeEventListener('drop', drop); };
    /* eslint-disable-next-line */
  }, [d && d.key]);

  // Right after a new report lands, the empty tabs light up briefly: you can add more to this property here.
  const [hl, setHl] = useState(false);
  useEffect(() => {
    if (!d) return undefined;
    const h = d.all.find((x) => x.id === key || x.url === key);
    if (!h || Array.isArray(h.parts) || Date.now() - (h.when || 0) > 180000 || !KINDS.some((k) => !d.by[k])) return undefined;
    const sk = 'perdoor.hl.' + h.id;
    try { if (sessionStorage.getItem(sk)) return undefined; } catch (e) { /* ignore */ }
    const t0 = setTimeout(() => { try { sessionStorage.setItem(sk, '1'); } catch (e) { /* ignore */ } setHl(true); }, 700); const t1 = setTimeout(() => setHl(false), 5200);
    return () => { clearTimeout(t0); clearTimeout(t1); };
    /* eslint-disable-next-line */
  }, [d && d.key, key]);
  // Escape backs out of adding a report.
  useEffect(() => {
    if (!adding) return undefined;
    const k = (e) => { if (e.key === 'Escape') setAdding(null); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [adding]);
  if (!d) return null;
  const here = d.all.find((x) => x.id === key || x.url === key);
  const hereKind = here ? kindOf(here) : null; // 'comb' on the summary
  const have = KINDS.filter((k) => d.by[k]);
  const comb = d.by.comb && d.by.comb[0];
  const combFresh = comb && !staleParts(comb).length && (comb.parts || []).length === have.length;
  const go = (href) => window.location.assign(href);
  const u = d.all.map(units).find(Boolean);
  const where = cityOf(d.addr || address);
  const addrLine = d.addr || address || '';
  const builtLine = (d.all.map((x) => (/\bbuilt (\d{4})\b/i.exec(String([x.facts, x.detail].filter(Boolean).join(' '))) || [])[1]).find(Boolean));
  const openSummary = () => { if (have.length < 2) { setAdding(adding === 'sum' ? null : 'sum'); return; } go(combFresh ? openHref(comb) : combineDealHref(d)); };
  const tab = (k) => {
    if (k === 'sum') return openSummary();
    const x = d.by[k] && d.by[k][0];
    if (x) { setAdding(null); if (k !== hereKind) go(openHref(x)); return; }
    setAdding(adding === k ? null : k); // clicking the same stop again backs out
  };
  const cur = adding || (hereKind === 'comb' ? 'sum' : hereKind);
  // The other file reports this property still needs (not the one being added, and not Location, which comes from the address).
  const others = ['om', 'rr', 't12'].filter((k) => !d.by[k] && k !== adding).map((k) => EMPTY[k]);
  const listOf = (a) => (a.length < 2 ? a[0] || '' : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]);

  return (
    <div className="dhead no-print" aria-label="This property">
      {changing ? <ChangeAddress d={d} onClose={() => setChanging(false)} /> : null}
      {renaming ? <RenameProperty d={d} onClose={() => setRenaming(false)} /> : null}
      <div className="dh-band">
      {/* The property as a file: four reports that build to the combined report. Filled dots open a report,
          dashed ones add it, and Combined at the end unlocks at two reports. */}
      <nav className="dh-steps" aria-label="Reports for this property">
        {ORDER.map((k) => [
          <button key={k} type="button" aria-current={cur === k ? 'page' : undefined} className={'dh-step' + (d.by[k] ? ' have' : ' add' + (hl ? ' hl' : '')) + (cur === k ? ' on' : '')} onClick={() => tab(k)} title={d.by[k] ? 'Open the ' + NAMES[k] + ' X-Ray' : 'Add ' + EMPTY[k] + ' to this property'}>
            <span className="dh-dot" aria-hidden="true">{d.by[k] ? <svg width="12" height="12" viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" /></svg> : '+'}</span>
            <span className="dh-lab">{NAMES[k]}<span className="sr-only">{d.by[k] ? ' (open)' : ' (add)'}</span></span>
          </button>,
          <span key={k + '-l'} className={'dh-link' + (d.by[k] ? ' done' : '')} aria-hidden="true" />,
        ])}
        <button type="button" aria-current={cur === 'sum' ? 'page' : undefined} className={'dh-step dh-step-comb' + (have.length >= 2 ? ' ready' : ' locked') + (cur === 'sum' ? ' on' : '')} onClick={() => tab('sum')} title={have.length >= 2 ? 'Open the Combined Property Report: all of this property\'s reports on one page' : 'The Combined Property Report unlocks once the property has two reports'}>
          <span className="dh-dot" aria-hidden="true"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 4l8 4-8 4-8-4z" /><path d="M4 12l8 4 8-4" /><path d="M4 16l8 4 8-4" /></svg></span>
          <span className="dh-lab">Combined report</span>
          <span className="dh-sub">{have.length >= 2 ? have.length + ' of 4 reports' : 'Available at 2 or more reports'}</span>
        </button>
      </nav>
      {hl ? <span className="dh-hint" aria-live="polite">Add more reports to this property</span> : null}
      <span className="dh-acts" ref={setDhSlot} />
      </div>
      <div className="dh-title">
        <div className="dh-tl">
      <h1 className="dh-name">{d.lead.name}<button type="button" className="dh-rename no-print" aria-label="Rename the property" title="Rename" onClick={() => setRenaming(true)}><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4z" /><path d="M13.5 6.5l4 4" /></svg></button></h1>
      <PropLine className="dh-facts" built={builtLine ? 'built ' + builtLine : ''} address={addrLine} units={u ? Number(String(u).replace(/[^\d]/g, '')).toLocaleString('en-US') : ''}>{notes ? <> · <a className="dh-notes" href="#ask-notes" onClick={(e) => { e.preventDefault(); setAdding(null); setTimeout(() => { const el = document.getElementById('ask-notes'); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 30); }}>{notes === 1 ? '1 note' : notes + ' notes'}</a></> : null}<span className="no-print">{addrLine || d.by.loc ? <> · <button type="button" className="prop-change" onClick={() => setChanging(true)}>Change address</button></> : null}</span></PropLine>
        </div>
        {meta && !adding ? <div className="dtrack-meta dh-side">{meta}</div> : null}
      </div>
      {adding === 'sum' ? (
        <div className="dh-pane"><button type="button" className="dh-pane-x" onClick={() => setAdding(null)} aria-label="Cancel and close">Cancel <span aria-hidden="true">×</span></button><strong>The combined report builds itself</strong><span>Once this property has two reports, the Combined report puts them together on one page, with a short read on the property up top.</span></div>
      ) : adding === 'loc' ? (
        <div className="dh-pane"><button type="button" className="dh-pane-x" onClick={() => setAdding(null)} aria-label="Cancel and close">Cancel <span aria-hidden="true">×</span></button><strong>Add a Location X-Ray to this property</strong><span>{d.addr || address ? 'From the address: ' + (d.addr || address) + '. Demographics, jobs, nearby places and maps, back in seconds.' : 'Type the street address with ZIP, or the property name and pick it from the list.'}</span>{d.addr || address ? <button type="button" className="btn btn-primary" onClick={() => { setPendingDealKey(d.key); navigate(addHrefOf(d, 'loc', address)); }}>Run the Location X-Ray</button> : <LocFind dealKey={d.key} />}{others.length ? <div className="dh-multi-drop"><span className="dh-multi">Have {listOf(others)} too? Add {others.length === 1 ? 'it' : 'them all at once'} here.</span><DropZone compact onFile={addFile} onFiles={addFiles} title="Drop the files here" chip="PDF, Excel or CSV" /></div> : null}</div>
      ) : adding ? (
        <div className="dh-pane dh-drop"><button type="button" className="dh-pane-x" onClick={() => setAdding(null)} aria-label="Cancel and close">Cancel <span aria-hidden="true">×</span></button><strong>Add {EMPTY[adding]} to this property</strong><DropZone compact onFile={addFile} onFiles={addFiles} title={'Drop ' + EMPTY[adding] + ' here'} chip="PDF, Excel or CSV" />{others.length ? <span className="dh-multi dh-multi-note"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M8 3h7l4 4v11H8z" /><path d="M15 3v4h4" /><path d="M5 7v14h11" /></svg><span><strong>Have {listOf(others)} too?</strong> Drop or choose {others.length === 1 ? 'both' : 'them all'} with {EMPTY[adding]}. Each one lands in its own spot.</span></span> : null}</div>
      ) : null}
      {over ? <div className="nx-drop dh-over" aria-hidden="true"><div><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 15V4M7.5 8.5 12 4l4.5 4.5M5 15v3a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-3" /></svg><strong>Drop to add it to {d.lead.name}</strong><span>OM, rent roll or T12</span></div></div> : null}
    </div>
  );
}

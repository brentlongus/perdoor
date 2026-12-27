import { createPortal } from 'react-dom';
import PropLine from './PropLine.jsx';
import { useEffect, useRef, useState } from 'react';
import { dealOf, addHrefOf, combineDealHref, KINDS, NAMES, kindOf } from '../components/DealList.jsx';
import DropZone from '../components/DropZone.jsx';
import { openHref, RECENT_EVT, staleParts } from './recent.js';
import { setPending, setPendingDealKey } from '../lib/pending.js';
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
  const [how, setHow] = useState(false);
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
  const openSummary = () => { if (have.length < 2) { setAdding('sum'); return; } go(combFresh ? openHref(comb) : combineDealHref(d)); };
  const tab = (k) => {
    if (k === 'sum') return openSummary();
    const x = d.by[k] && d.by[k][0];
    if (x) { setAdding(null); if (k !== hereKind) go(openHref(x)); return; }
    setAdding(k);
  };
  const cur = adding || (hereKind === 'comb' ? 'sum' : hereKind);

  return (
    <div className="dhead no-print" aria-label="This property">
      {changing ? <ChangeAddress d={d} onClose={() => setChanging(false)} /> : null}
      {renaming ? <RenameProperty d={d} onClose={() => setRenaming(false)} /> : null}
      <div className="dh-band">
      <div className="dh-tabs" role="tablist">
        {[...ORDER.filter((k) => d.by[k]), ...ORDER.filter((k) => !d.by[k])].map((k) => (
          <button key={k} type="button" role="tab" aria-selected={cur === k} className={'dh-tab' + (cur === k ? ' on' : '') + (d.by[k] ? '' : ' empty' + (hl ? ' hl' : ''))} onClick={() => tab(k)} title={d.by[k] ? 'Open the ' + NAMES[k] + ' X-Ray' : 'Add ' + EMPTY[k] + ' to this property'}>
            {d.by[k] ? <svg className="dh-ok" width="12" height="12" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg> : <span className="dl-plus" aria-hidden="true">+</span>}{NAMES[k]}
          </button>
        ))}
      </div>
      {hl ? <span className="dh-hint" aria-live="polite">Add more reports to this property</span> : null}
      {/* The combined report pulls the reports together, so it's its own button, apart from the tabs. */}
      <span className="dh-arrow" aria-hidden="true"><svg width="18" height="12" viewBox="0 0 18 12"><path d="M1 6h14M11 1.5L15.5 6 11 10.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg></span>
      <button type="button" aria-pressed={cur === 'sum'} className={'dh-comb' + (cur === 'sum' ? ' on' : '') + (have.length < 2 ? ' empty' : '')} onClick={() => tab('sum')} title="The Combined Property Report puts this property's reports together on one page">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 4l8 4-8 4-8-4z" /><path d="M4 12l8 4 8-4" /><path d="M4 16l8 4 8-4" /></svg>
        <span>Combined<span className="dh-long"> Property Report</span></span><span className="dh-comb-n">{have.length} of 4</span>
      </button>
      <span className="dh-how-wrap">
        <button type="button" className={'dh-how' + (how ? ' on' : '')} aria-expanded={!!how} aria-label="How the combined report works" title="How it works" onClick={(e) => { if (how) { setHow(false); return; } const r = e.currentTarget.getBoundingClientRect(); const w = Math.min(340, window.innerWidth - 32); setHow({ top: r.bottom + 10, left: Math.max(16, Math.min(r.right - w, window.innerWidth - w - 16)), w }); }}>i</button>
        {how ? createPortal(<div className="dh-howpop" style={{ top: how.top, left: how.left, width: how.w }} role="dialog" aria-label="How the combined report works" onKeyDown={(e) => { if (e.key === 'Escape') setHow(false); }}>
          <div className="dh-howpop-h"><strong>How the combined report works</strong><button type="button" aria-label="Close" onClick={() => setHow(false)}>×</button></div>
          <ol>
            <li><b>1</b><span><strong>Add the reports you have.</strong> Drop in the OM, rent roll and T12, and add the location. Each gets its own X-Ray in a tab.</span></li>
            <li><b>2</b><span><strong>Combine them.</strong> The Combined Property Report puts them together on one page, with the key figures up top.</span></li>
            <li><b>3</b><span><strong>Share or print one report.</strong> One link or one PDF for the whole property.</span></li>
          </ol>
        </div>, document.body) : null}
      </span>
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
        <div className="dh-pane"><strong>The Combined Property Report builds itself</strong><span>Once this property has two X-Rays, this tab puts them together on one page, with a short read on the property up top.</span></div>
      ) : adding === 'loc' ? (
        <div className="dh-pane"><strong>Add a Location X-Ray to this property</strong><span>{d.addr || address ? 'From the address: ' + (d.addr || address) + '. Demographics, jobs, nearby places and maps, back in seconds.' : 'Type the street address with ZIP, or the property name and pick it from the list.'}</span>{d.addr || address ? <button type="button" className="btn btn-primary" onClick={() => { setPendingDealKey(d.key); navigate(addHrefOf(d, 'loc', address)); }}>Run the Location X-Ray</button> : <LocFind dealKey={d.key} />}</div>
      ) : adding ? (
        <div className="dh-pane dh-drop"><strong>Add {EMPTY[adding]} to this property</strong><DropZone compact onFile={addFile} title={'Drop ' + EMPTY[adding] + ' here'} chip="PDF, Excel or CSV" /></div>
      ) : null}
      {over ? <div className="nx-drop dh-over" aria-hidden="true"><div><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 15V4M7.5 8.5 12 4l4.5 4.5M5 15v3a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-3" /></svg><strong>Drop to add it to {d.lead.name}</strong><span>OM, rent roll or T12</span></div></div> : null}
    </div>
  );
}

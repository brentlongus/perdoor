import { useEffect, useRef, useState } from 'react';
import PlaceFind from '../xray/PlaceFind.jsx';
import DropZone from './DropZone.jsx';
import { Upload, Arrow, Lock } from './icons.jsx';
import { navigate, linkProps } from '../lib/router.js';
import { buildView } from '../xray/metrics.js';
import { makeCombinedShareUrl } from '../xray/shareLink.js';
import { SAMPLE_OM, SAMPLE_RENT_ROLL, SAMPLE_T12, SAMPLE_LOCATION } from '../xray/samples.js';

const ACCEPT = 'application/pdf,.pdf,.xlsx,.xlsm,.xls,.csv';
export const SAMPLE_PARTS = [
  { key: 'om', label: 'OM', type: 'om', data: SAMPLE_OM },
  { key: 'rr', label: 'Rent Roll', type: 'rent_roll', data: SAMPLE_RENT_ROLL },
  { key: 't12', label: 'T12', type: 't12', data: SAMPLE_T12 },
  { key: 'loc', label: 'Location', type: 'location', data: SAMPLE_LOCATION },
];
const kpisOf = (type, data) => { try { return (buildView(type, data).kpis || []).filter((k) => k && k.v); } catch (e) { return []; } };

// Opens the whole sample property (all four reports) as one Combined Property Report.
export async function openSampleProperty() {
  const url = await makeCombinedShareUrl({ name: 'Sample Gardens Apartments', parts: SAMPLE_PARTS.map((p) => ({ type: p.type, data: p.data })) });
  try { sessionStorage.setItem('perdoor.sample', '1'); } catch (e) { /* fine */ }
  window.location.assign(url.replace(/^https?:\/\/[^/]+/, ''));
}

// The one start bar for new visitors: choose or drop files, or type an address or a property name.
export function HeroStart({ onFile, onFiles }) {
  const find = useRef(null);
  const input = useRef(null);
  const [over, setOver] = useState(false);
  // On a phone the wide "Try it free" button leaves room for a one-word placeholder.
  const [narrow] = useState(() => { try { return window.matchMedia('(max-width: 640px)').matches; } catch (e) { return false; } });
  const pick = (list) => {
    setHint(false);
    const fs = Array.from(list || []).filter(Boolean);
    if (fs.length > 1) onFiles(fs.slice(0, 4)); else if (fs[0]) onFile(fs[0]);
    if (input.current) input.current.value = '';
  };
  // "Try it free" with nothing typed: explain the two ways to start instead of showing an address error.
  const [hint, setHint] = useState(false);
  const go = async () => {
    if (find.current && find.current.isEmpty()) { setHint(true); return; }
    setHint(false);
    const r = find.current && await find.current.submit(); if (r) navigate('/location-xray?street=' + encodeURIComponent(r.street) + '&zip=' + r.zip);
  };
  return (
    <>
    <form className={'hs-bar' + (over ? ' is-over' : '') + (hint ? ' hs-hinting' : '')} role="search" aria-label="Start with a file or an address" onSubmit={(e) => { e.preventDefault(); go(); }}
      onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOver(false); }}
      onDrop={(e) => { e.preventDefault(); setOver(false); pick(e.dataTransfer.files); }}>
      <label className="hs-file" title="Choose an OM, rent roll or T12 (PDF, Excel or CSV)">
        <input ref={input} type="file" accept={ACCEPT} multiple onChange={(e) => pick(e.target.files)} />
        <Upload size={17} color="#1E3A8A" w={2.2} /><span>Upload files</span>
      </label>
      <span className="hs-or" aria-hidden="true">or</span>
      {over ? <span className="hs-over">Drop to start the report</span> : <PlaceFind ref={find} id="hs" onEnter={go} onType={() => setHint(false)} placeholder={narrow ? 'Address' : 'Address or property name'} button={<button type="submit" className="btn btn-primary hs-go">Try it free</button>} />}
    </form>
    {hint ? (
      <div className="hs-hint" role="status">
        <strong>To get started</strong>
        <span><b>Upload</b> an OM, rent roll or T12, or <b>type</b> an address or property name above.</span>
        <span className="hs-hint-acts">
          <button type="button" className="btn btn-primary" onClick={() => { setHint(false); input.current && input.current.click(); }}>Upload files</button>
          <button type="button" className="btn btn-ghost" onClick={openSampleProperty}>See a sample report</button>
          <button type="button" className="hs-hint-x" aria-label="Close" onClick={() => setHint(false)}>×</button>
        </span>
      </div>
    ) : null}
    </>
  );
}

// A live look at the sample report: tabs rotate on their own until you touch them.
export function HeroPreview() {
  const [i, setI] = useState(0);
  const [held, setHeld] = useState(false);
  const [stopped, setStopped] = useState(() => { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } });
  useEffect(() => { if (held || stopped) return undefined; const t = setInterval(() => setI((n) => (n + 1) % SAMPLE_PARTS.length), 4500); return () => clearInterval(t); }, [held, stopped]);
  const p = SAMPLE_PARTS[i];
  const k = kpisOf(p.type, p.data).slice(0, 4);
  const warn = kpisOf(p.type, p.data).find((x) => x.tone === 'warn');
  return (
    <div className="hp-card" onMouseEnter={() => setHeld(true)} onMouseLeave={() => setHeld(false)} onFocus={() => setHeld(true)} onBlur={() => setHeld(false)}>
      <div className="hp-top"><span className="hp-kick">Sample report</span><strong className="hp-name">Sample Gardens Apartments</strong><span className="hp-facts">2401 Sample Ave, Phoenix, AZ · 120 units</span>
      <div className="hp-tabs" role="tablist" aria-label="Sample reports">
        {SAMPLE_PARTS.map((x, n) => <button key={x.key} type="button" role="tab" aria-selected={n === i} className={'hp-tab' + (n === i ? ' on' : '')} onClick={() => { setI(n); setStopped(true); }}>{x.label}</button>)}
      </div></div>
      <div className="hp-body" role="tabpanel" aria-label={p.label + ' X-Ray'}>
        <div className="hp-bl">Bottom line</div>
        <dl className="hp-kpis">{k.map((x) => <div key={x.l}><dt>{x.l}</dt><dd>{x.v}</dd></div>)}</dl>
        {warn ? <div className="hp-flag"><span aria-hidden="true">⚑</span> Closer look: {warn.l}</div> : null}
      </div>
      <button type="button" className="hp-open" onClick={openSampleProperty}>Open the full sample <Arrow size={13} /></button>
    </div>
  );
}

// A cropped piece of a real sample report, for the report cards.
export function MiniReport({ type }) {
  const p = SAMPLE_PARTS.find((x) => x.type === type);
  const k = p ? kpisOf(p.type, p.data).slice(0, 3) : [];
  return (
    <span className="mr" aria-hidden="true">
      <span className="mr-bl">Bottom line</span>
      {k.map((x) => <span key={x.l} className="mr-row"><span>{x.l}</span><b>{x.v}</b></span>)}
    </span>
  );
}

// Button-first start: one "Try it free" button; tapping it opens the drop area and the address lookup.
export function HeroButtonStart({ onFile, onFiles }) {
  const [open, setOpen] = useState(false);
  const find = useRef(null);
  // "Try it free" at the bottom of the page scrolls up and opens the drop area here.
  useEffect(() => { const on = () => setOpen(true); window.addEventListener('perdoor:start', on); return () => window.removeEventListener('perdoor:start', on); }, []);
  // Dragging a file onto the page opens the drop area by itself.
  useEffect(() => { if (open) return undefined; const on = (e) => { if (e.dataTransfer && [...(e.dataTransfer.types || [])].includes('Files')) setOpen(true); }; window.addEventListener('dragenter', on); return () => window.removeEventListener('dragenter', on); }, [open]);
  const go = async () => { const r = find.current && await find.current.submit(); if (r) navigate('/location-xray?street=' + encodeURIComponent(r.street) + '&zip=' + r.zip); };
  if (!open) return <button type="button" className="hb-cta" onClick={() => setOpen(true)}>Try it free <Arrow size={16} /></button>;
  return (
    <div className="hb-panel" role="region" aria-label="Start a report">
      <DropZone onFile={onFile} onFiles={onFiles} title="Drop your OM, rent roll or T12" chip="PDF, Excel or CSV · up to 4 files at once" />
      <div className="hb-or"><span>or look up a property</span></div>
      <form className="hb-addr" onSubmit={(e) => { e.preventDefault(); go(); }}>
        <PlaceFind ref={find} id="hb" onEnter={go} autoFocus={false} placeholder="Address or property name" button={<button type="submit" className="btn btn-primary">Go</button>} />
      </form>
      <p className="hb-priv"><Lock size={13} color="#6B7280" /><span><strong>Private.</strong> Your files are read once, then deleted. Never used to train AI. <a {...linkProps('/your-data')}>How it works</a></span></p>
      <button type="button" className="hb-close" aria-label="Close" onClick={() => setOpen(false)}>×</button>
    </div>
  );
}

// The combined report, in small: one column per report with its top figures, and the flags pulled into one line.
export function MiniCombined() {
  const cols = SAMPLE_PARTS.map((p) => ({ label: p.label, k: kpisOf(p.type, p.data).slice(0, 2) }));
  const flags = SAMPLE_PARTS.reduce((n, p) => n + kpisOf(p.type, p.data).filter((x) => x.tone === 'warn').length, 0);
  return (
    <span className="mc" aria-hidden="true">
      <span className="mc-top"><span className="mc-kick">Combined Property Report</span><b>Sample Gardens Apartments</b><span>2401 Sample Ave, Phoenix, AZ · 120 units</span></span>
      <span className="mc-cols">{cols.map((c) => <span key={c.label} className="mc-col"><span className="mc-h">{c.label}</span>{c.k.map((x) => <span key={x.l} className="mc-row"><span>{x.l}</span><b>{x.v}</b></span>)}</span>)}</span>
      <span className="mc-flag">⚑ {flags || 3} closer looks across all four reports, in one list</span>
    </span>
  );
}

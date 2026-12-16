import { useEffect, useMemo, useRef, useState } from 'react';
import Ask from './Ask.jsx';
import MixPie from './MixPie.jsx';
import CapGrid, { capGridRows, capCsv } from './CapGrid.jsx';
import T12Underwrite, { t12UwDefaults, t12UwCsv, t12UwXlsx, t12UwCalc } from './T12Underwrite.jsx';
import LoanSize, { loanDefaults, loanCalc, loanCsv, loanGrid, ltvRows } from './LoanSize.jsx';
import RentBars from './RentBars.jsx';
import LocMap, { PLACE_COLORS, DRIVE_COLORS } from './LocMap.jsx';
import { useTip } from './ChartTip.jsx';
import { savePdf } from './pdf.js';
import Share from '../components/Share.jsx';
import OptionsPanel from './OptionsPanel.jsx';
import { makeShareUrl } from './shareLink.js';
import { DEFAULT_OPTIONS } from './options.js';
import { buildView, compareBases, buildT12 } from './metrics.js';
import Underwrite, { uwDefaults, uwCsv } from './Underwrite.jsx';
import { DISC_LEAD, DISC_LEGAL } from '../lib/disclaimer.js';
import PrintHeader, { PrintFooter } from '../components/PrintHeader.jsx';
import { Sliders, Back, Printer } from '../components/icons.jsx';
import { track as trackEv } from '../lib/track.js';
import { goBack, linkProps } from '../lib/router.js';
import TellColleague from '../components/TellColleague.jsx';
import DownloadMenu from '../components/DownloadMenu.jsx';
import { downloadCsv, slug, usd, pct, signed } from '../lib/fmt.js';
import { byType } from '../lib/tools.js';

const H = ({ children }) => <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700, letterSpacing: '-0.02em', color: 'var(--ink2)' }}>{children}</h2>;
const Section = ({ title, children, note, keep }) => (
  <section className={'xr-sec' + (keep ? ' keep' : '')} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
    <H>{title}</H>{children}{note ? <p style={{ margin: 0, fontSize: 13, lineHeight: 1.5, color: 'var(--muted2)' }}>{note}</p> : null}
  </section>
);

// Lay the summary out so there are no empty boxes: pick 4 or 3 columns (fewer if there are
// fewer figures), and let the last figure stretch across whatever is left in its row.
function kpiLayout(n, max) {
  const c = n <= max ? n : max === 2 ? 2 : n % 4 === 0 ? 4 : n % 3 === 0 ? 3 : 4;
  return { c, cell: (i) => {
    const r = n % c, last = i === n - 1, span = last && r ? c - r + 1 : 1;
    const col = i % c, endCol = col + span - 1;
    const lastRowStart = n - (r || c);
    return { span, nr: endCol >= c - 1, nb: i >= lastRowStart };
  } };
}
function Kpis({ kpis }) {
  const d = kpiLayout(kpis.length, 4), m = kpiLayout(kpis.length, 2);
  return (
    <div className="xr-kpis" style={{ display: 'grid', '--kc-d': d.c, '--kc-m': m.c, gap: 12 }}>
      {kpis.map((k, i) => (
        <div key={k.l} className={[d.cell(i).nr ? 'nr-d' : '', d.cell(i).nb ? 'nb-d' : '', m.cell(i).nr ? 'nr-m' : '', m.cell(i).nb ? 'nb-m' : ''].join(' ')} style={{ '--ks-d': d.cell(i).span, '--ks-m': m.cell(i).span, padding: '14px 16px', borderRadius: 8, border: '1px solid ' + (k.tone === 'warn' ? 'var(--warn-line)' : 'var(--line)'), background: k.tone === 'warn' ? 'var(--warn-bg)' : '#FFFFFF', display: 'flex', flexDirection: 'column', gap: 4, breakInside: 'avoid' }}>
          <span style={{ fontSize: 13, color: 'var(--muted)' }}>{k.l}</span>
          <strong style={{ fontSize: 22, fontWeight: 700, letterSpacing: '-0.02em', color: 'var(--ink2)' }}>{k.v}</strong>
          {k.sub ? <span style={{ fontSize: 12, color: 'var(--muted2)', lineHeight: 1.4 }}>{k.sub}</span> : null}
        </div>
      ))}
    </div>
  );
}

function Table({ head, rows, firstWidth = '1.6fr', label, nowrapHead }) {
  const cols = `minmax(0, ${firstWidth}) ` + head.slice(1).map(() => (nowrapHead ? 'minmax(max-content, 1fr)' : 'minmax(0, 1fr)')).join(' ');
  return (
    <div tabIndex={0} role="region" aria-label={label || 'Table'} style={{ overflowX: 'auto', border: '1px solid var(--line)', borderRadius: 8 }}>
      <div role="table" style={{ display: 'grid', gridTemplateColumns: cols, minWidth: head.length > 7 ? 820 : head.length > 4 ? 620 : 420, fontSize: 14 }}>
        <div role="row" style={{ display: 'contents' }}>{head.map((h, i) => <div key={'h' + i} role="columnheader" style={{ whiteSpace: nowrapHead ? 'nowrap' : undefined, padding: '10px 12px', background: '#F4F6FB', fontWeight: 700, fontSize: 13, color: 'var(--text3)', textAlign: i ? 'right' : 'left' }}>{h}</div>)}</div>
        {rows.map((r, ri) => <div key={'r' + ri} role="row" style={{ display: 'contents' }}>{r.cells.map((c, i) => (
          <div key={ri + '-' + i} role={i ? 'cell' : 'rowheader'} style={{ padding: '10px 12px', borderTop: '1px solid var(--line)', textAlign: i ? 'right' : 'left', fontWeight: r.strong ? 800 : r.sub ? 700 : 500, background: r.strong ? 'var(--navy-soft)' : r.sub ? '#F9FAFC' : '#FFFFFF', color: 'var(--ink2)', fontVariantNumeric: 'tabular-nums' }}>{c}</div>
        ))}</div>)}
      </div>
    </div>
  );
}

// OM executive summary: the deal in the OM's own terms, condensed for a meeting.
function ExecSummary({ x, perDoor }) {
  const strip = (v) => (perDoor ? v : String(v).replace(/\s*·\s*\$[\d,.]+ per door/i, ''));
  const Rows = ({ rows }) => <dl className="ex-dl">{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{strip(v)}</dd></div>)}</dl>;
  const Bullets = ({ items }) => <ul className="ex-ul">{items.map((t, i) => <li key={i}>{t}</li>)}</ul>;
  return (
    <div className="ex">
      {x.highlights.length || x.glance.length ? (
        <div className="ex-two">
          {x.highlights.length ? <Section title="Investment highlights"><Bullets items={x.highlights} /><p className="ex-src">As presented in the OM.</p></Section> : null}
          {x.glance.length ? <Section title="Property at a glance"><Rows rows={x.glance} />{x.amenities.length ? <p className="ex-amen"><strong>Amenities</strong> {x.amenities.join(' · ')}</p> : null}</Section> : null}
        </div>
      ) : null}
      {x.grid ? <Section title="Unit mix and rents" note={'Rents are monthly. Market is the broker’s market or pro forma rent. Totals are weighted by units.' + (x.grid.mismatch ? ' ' + x.grid.mismatch : '')}>
        <Table label="Unit mix and rents" nowrapHead head={x.grid.head} firstWidth="1.1fr" rows={[...x.grid.rows.map((r) => ({ cells: r })), ...(x.grid.total ? [{ cells: x.grid.total, strong: true }] : [])]} />
      </Section> : null}
      {x.location.length || x.plan ? (
        <div className="ex-two">
          {x.location.length ? <Section title="Location and market">{x.submarket ? <p className="ex-sub">{x.submarket}</p> : null}<Bullets items={x.location} /></Section> : null}
          {x.plan ? <Section title="Business plan"><p className="ex-p">{x.plan}</p></Section> : null}
        </div>
      ) : null}
      {x.demo ? <Section title="Demographics" note={'As shown in the OM' + (x.demo.source ? ' (' + x.demo.source + ')' : '') + '.'}>
        <Table label="Demographics" nowrapHead head={x.demo.head} firstWidth="1.6fr" rows={x.demo.rows.map((r) => ({ cells: r }))} />
      </Section> : null}
      {x.terms.length ? <Section title="Offering"><Rows rows={x.terms} /></Section> : null}
      {x.contacts.length ? <Section title="Contacts" note="As listed in the OM.">
        <ul className="ex-contacts">{x.contacts.map((c, i) => (
          <li key={i}>
            <strong>{c.name}</strong>
            {c.title || c.firm || x.firm ? <span>{[c.title, c.firm || x.firm].filter(Boolean).join(', ')}</span> : null}
            {c.phone ? <a href={'tel:' + c.phone.replace(/[^\d+]/g, '')}>{c.phone}</a> : null}
            {c.email ? <a href={'mailto:' + c.email}>{c.email}</a> : null}
            {c.license ? <small>Lic. {c.license}</small> : null}
          </li>
        ))}</ul>
      </Section> : null}
    </div>
  );
}

// A small month-by-month line for one expense line, with its first-to-last-quarter change.
// "Source:" line under each chart: which document the numbers came from, and what perdoor did with them.
function ChartSrc({ children }) { return <p className="chart-src"><b>Source:</b> {children}</p>; }
const rrSrc = (raw) => { const d = raw && raw.data && raw.data.as_of; return 'Rent roll' + (d ? ' as of ' + new Date(d + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : ''); };
const t12Src = (raw) => { const p = raw && raw.data && raw.data.period_label; return 'T12 operating statement' + (p ? ', ' + p : ''); };

function Spark({ t }) {
  const W = 240, H = 56, P = 4;
  const lo = Math.min(...t.m), hi = Math.max(...t.m), span = hi - lo || 1;
  const pts = t.m.map((v, i) => [P + i * ((W - 2 * P) / (t.m.length - 1)), H - P - ((v - lo) / span) * (H - 2 * P)]);
  const peak = t.m.indexOf(hi);
  const ch = t.change;
  return (
    <figure className="spark">
      <figcaption><strong>{t.name}</strong><span>{t.total} · {ch == null ? '' : Math.abs(ch) < 0.5 ? 'flat, last 3 vs. first 3 months' : (ch >= 0 ? '+' : '−') + Math.abs(ch).toFixed(1) + '% last 3 vs. first 3 months'}</span></figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={`${t.name}, monthly, from ${'$' + Math.round(lo).toLocaleString('en-US')} to ${'$' + Math.round(hi).toLocaleString('en-US')}`}>
        <polyline points={pts.map((p) => p.join(',')).join(' ')} fill="none" stroke="#2C4689" strokeWidth="1.75" vectorEffect="non-scaling-stroke" />
        <circle cx={pts[peak][0]} cy={pts[peak][1]} r="3" fill="#2C4689" />
      </svg>
      <div className="spark-ax"><span>{t.months[0]}</span><span>high {'$' + Math.round(hi).toLocaleString('en-US')}{t.months[peak] ? ' in ' + t.months[peak] : ''}</span><span>{t.months[t.months.length - 1]}</span></div>
    </figure>
  );
}

function Noted({ name, refs }) {
  if (!refs || !refs.length) return name;
  // Glue the last word to the markers so a marker never wraps onto a line by itself.
  const str = String(name), cut = str.lastIndexOf(' ');
  const head = cut > 0 ? str.slice(0, cut + 1) : '', tail = cut > 0 ? str.slice(cut + 1) : str;
  return <span className="mix-flagged">{head}<span style={{ whiteSpace: 'nowrap' }}>{tail}<span className="mix-refs">{refs.map((n) => <b key={n} aria-label={'see note ' + n}>{n}</b>)}</span></span></span>;
}
function NoteList({ notes }) {
  return notes && notes.length ? <ol className="mix-notes">{notes.map((n, k) => <li key={k}><b>{k + 1}</b><span>{n.text}</span></li>)}</ol> : null;
}

function Flags({ items }) {
  if (!items.length) return null;
  return (
    <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column' }}>
      {items.map((f, i) => (
        <li key={i} style={{ display: 'flex', gap: 12, alignItems: 'flex-start', padding: '12px 0', borderTop: i ? '1px solid var(--line)' : 'none', breakInside: 'avoid' }}>
          {f.tag ? <span style={{ flex: '0 0 86px', textAlign: 'center', marginTop: 1, padding: '2px 8px', borderRadius: 6, fontSize: 11, fontWeight: 700, letterSpacing: '0.06em', background: f.tone === 'info' ? '#E8EEFB' : 'var(--warn-tag-bg)', color: f.tone === 'info' ? 'var(--navy)' : 'var(--warn-tag-fg)' }}>{f.tag}</span>
            : <span aria-hidden="true" style={{ flex: '0 0 8px', width: 8, height: 8, marginTop: 7, borderRadius: 99, background: 'var(--navy)' }} />}
          <span style={{ fontSize: 15, lineHeight: 1.55, color: 'var(--body)' }}>{f.text}{f.page ? <span className="src-page" title={'From page ' + f.page + ' of the document'}>p. {f.page}</span> : null}</span>
        </li>
      ))}
    </ul>
  );
}

const PER_DOOR = /per door/i;
function applyOpts(view, o) {
  if (o.perDoor) return view;
  const kpis = view.kpis.filter((k) => !PER_DOOR.test(k.l) && k.sub !== 'per door')
    .map((k) => (PER_DOOR.test(k.sub || '') ? { ...k, sub: k.sub.replace(/\$[\d,.]+ per door\s*[,·]?\s*/i, '').trim() } : k));
  return { ...view, kpis, perDoorOff: true };
}

// The facts line, with the property address linked to Google Maps. Nothing is sent anywhere unless the reader clicks.
// "2401 W Peoria Ave, Phoenix, AZ 85029" → the Location X-Ray with street and ZIP filled in.
const locHref = (a) => { const zip = (String(a).match(/\b(\d{5})(?:-\d{4})?\b(?!.*\b\d{5}\b)/) || [])[1] || ''; const street = String(a).split(',')[0].trim(); return '/location-xray?street=' + encodeURIComponent(street) + '&zip=' + zip; };
// The location map, with a Rings | Drive times switch when drive times are available.
// Two maps: the drive-time areas (shown before the drive-time numbers), and the rings with nearby places.
function DriveMap({ view }) {
  const dv = view.drive;
  return (
    <>
      <LocMap point={view.point} groups={null} base={view.maps && view.maps.drive} drive={{ mi: dv.mi, areas: dv.areas }} />
      <div className="loc-legend">
        <span><i style={{ background: '#0F172A' }} />Property</span>
        {dv.areas.map((a) => <span key={a.min}><i className="sq" style={{ background: DRIVE_COLORS[a.min], opacity: a.min <= 10 ? 0.6 : a.min <= 15 ? 0.42 : 0.28 }} />{a.min} min drive</span>)}
      </div>
      <ChartSrc>Drive-time areas from Geoapify (OpenStreetMap roads, no traffic){view.maps && view.maps.drive ? ' over a base map © Mapbox, © OpenStreetMap' : ''}.</ChartSrc>
    </>
  );
}

function LocView({ view }) {
  return (
    <>
      <LocMap point={view.point} groups={view.near} base={view.maps && view.maps.rings} />
      <div className="loc-legend">
        <span><i style={{ background: '#0F172A' }} />Property</span>
        {(view.near || []).map((g) => <span key={g.key}><i style={{ background: PLACE_COLORS[g.key] }} />{g.label}</span>)}
        {view.address ? <a className="textlink no-print" href={'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(view.address)} target="_blank" rel="noopener noreferrer">Open in Google Maps</a> : null}
      </div>
      <ChartSrc>Rings of 1, 3 and 5 miles drawn to scale from the address{view.maps && view.maps.rings ? ' over a base map © Mapbox, © OpenStreetMap' : ''}. Places from OpenStreetMap; numbers match the list below. Where dots would overlap they’re spread apart, with a line to the true spot.</ChartSrc>
    </>
  );
}

function FactsText({ text, address }) {
  const i = address ? text.indexOf(address) : -1;
  if (i < 0) return text;
  const href = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(address);
  return <>{text.slice(0, i)}<a className="xr-map" href={href} target="_blank" rel="noopener noreferrer" title="Open in Google Maps">{address}<svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 21s-7-6.2-7-12a7 7 0 0 1 14 0c0 5.8-7 12-7 12z" /><circle cx="12" cy="9" r="2.5" /></svg><span className="sr-only"> (opens map in a new tab)</span></a>{text.slice(i + address.length)}</>;
}

export default function Results({ embedded, view: givenView, opts = DEFAULT_OPTIONS, onOpts, raw: givenRaw, sample, shared, onAgain, truncated, uwInit, onAsk, mine, canForward, dealUnits, unitsFrom, onUnitsChange, onRunUpdate, savedAtInit, runAt, cases, onSaveCopy }) {
  const [custom, setCustom] = useState(false);
  const [uwOpen, setUwOpen] = useState(!!(uwInit && !uwInit.t12));
  const [askOpen, setAskOpen] = useState(false);
  const [askSeen, setAskSeen] = useState(false);
  // T12: one switch between the statement as reported and your underwriting of it.
  const [mode, setMode] = useState(uwInit && uwInit.t12 ? 'uw' : 'rep');
  const capOpen = mode === 'uw';
  const [repCapOpen, setRepCapOpen] = useState(false);
  const [t12uw, setT12uw] = useState(() => (uwInit && uwInit.t12 ? { ...t12UwDefaults(), ...uwInit.t12 } : t12UwDefaults()));
  const [capRange, setCapRange] = useState({ lo: 5, hi: 7, step: 0.25 });
  const [loanOpen, setLoanOpen] = useState(false);
  const [loan, setLoan] = useState(loanDefaults);
  const [loanRates, setLoanRates] = useState(null);
  // Units: from the document, else what the person typed on the loading screen, else typed here.
  // units_by marks units that didn't come from the document itself: worked out from per-unit columns ('derived')
  // or typed by you ('you'). Those can always be changed.
  const gp = (givenRaw && givenRaw.data && givenRaw.data.property) || {};
  // A saved run from before units_by existed: the units you typed were kept with the run, so they still count as yours.
  const unitsBy = gp.units_by || (shared && dealUnits && Number(dealUnits) === Number(gp.units) ? 'you' : '');
  const docUnits = unitsBy ? null : gp.units;
  const [unitsIn, setUnitsIn] = useState(() => (dealUnits ? String(dealUnits) : unitsBy && gp.units > 0 ? String(gp.units) : ''));
  const needUnits = !!givenRaw && givenRaw.type !== 'location' && !(docUnits > 0);
  useEffect(() => { if (needUnits && onUnitsChange) onUnitsChange(unitsIn); /* eslint-disable-next-line */ }, [unitsIn, needUnits]);
  const raw = useMemo(() => {
    if (!needUnits) return givenRaw;
    const n = Number(unitsIn);
    const same = unitsBy === 'derived' && n === Number(gp.units);
    const prop = { ...gp, units: n > 0 ? n : null, units_by: n > 0 ? (same ? 'derived' : 'you') : undefined };
    return { ...givenRaw, data: { ...givenRaw.data, property: prop } };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [givenRaw, needUnits, unitsIn]);
  const basis = opts.t12Basis || 't12';
  const mainBasis = basis === 'cmp' ? 't12' : basis;
  const rawView = useMemo(() => (raw && (raw !== givenRaw || (raw.type === 't12' && mainBasis !== 't12')) ? buildView(raw.type, raw.data, { t12Basis: mainBasis }) : givenView), [raw, givenRaw, givenView, mainBasis]);
  const topBasis = useMemo(() => {
    if (!raw || raw.type !== 't12') return null;
    const v = ['t12', 't3', 't1'].map((b) => [b, buildT12(raw.data, b)]);
    if (!v[0][1].canAnn) return null;
    const best = v.reduce((a, c) => (c[1].noi > a[1].noi ? c : a));
    return v.filter((x) => x[1].noi === best[1].noi).length > 1 ? null : best[0];
  }, [raw]);
  const cmp = useMemo(() => (basis === 'cmp' && raw && raw.type === 't12' ? compareBases(raw.data) : null), [basis, raw]);
  const tool = byType(rawView.kind);
  const view = applyOpts(rawView, opts);
  const [link, setLink] = useState(null);
  const artRef = useRef(null);
  const toolsRef = useRef(null);
  const [stuck, setStuck] = useState(false);
  useEffect(() => {
    const el = toolsRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return undefined;
    const io = new IntersectionObserver(([e]) => setStuck(!e.isIntersecting && e.boundingClientRect.top < 0), { threshold: 0 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const [pdfBusy, setPdfBusy] = useState(false);
  const uwDef = rawView.kind === 'om' && raw ? uwDefaults(raw.data) : null;
  const [uw, setUw] = useState(() => (uwDef ? { ...uwDef, ...(uwInit && !uwInit.t12 ? uwInit : {}) } : null));
  const showUw = !!(opts.underwrite && uw && uwOpen);
  const capOn = capOpen && raw && raw.type === 't12';
  const repCapOn = !capOpen && repCapOpen && raw && raw.type === 't12';
  const shareUw = showUw ? uw : capOn ? { t12: t12uw } : undefined;
  const optKey = JSON.stringify(opts) + JSON.stringify(shareUw || null) + (repCapOn ? 'c' : '');
  useEffect(() => {
    let off = false;
    if (sample) { setLink('https://perdoor.com' + tool.path + '?sample=1'); return undefined; }
    if (!raw) { setLink('https://perdoor.com' + tool.path); return undefined; }
    setLink(null);
    makeShareUrl(raw.type, raw.data, opts, shareUw).then((u) => { if (!off) setLink(u); }).catch(() => { if (!off) setLink('https://perdoor.com' + tool.path); });
    return () => { off = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [raw, sample, optKey]);
  // Loan sizing can run on your underwritten NOI once the T12 underwriting is open.
  const uwX = capOn ? t12UwCalc(raw.data, t12uw, capRange) : null;
  const uwNoi = uwX ? uwX.noi : null;
  const useUw = capOn && Number.isFinite(uwNoi);
  const loanNoi = useUw ? uwNoi : rawView.noi;
  const loanLabel = useUw ? 'your underwriting' : rawView.basisLabel;
  // Keep the saved run in "Your X-Rays" in step: its link and a one-line note of your underwriting.
  const short = (v) => (Math.abs(v) >= 1e6 ? '$' + (v / 1e6).toFixed(2) + 'M' : usd(v));
  const uwLine = uwX ? (() => { const mid = uwX.caps.length ? uwX.caps[Math.floor((uwX.caps.length - 1) / 2)] : null; return 'Your NOI ' + short(uwX.noi) + (mid ? ' · ' + short(uwX.noi / (mid / 100)) + ' at ' + pct(mid, 2) + ' cap' : ''); })() : '';
  const [savedAt, setSavedAt] = useState(savedAtInit || null);
  const uwLineRef = useRef(uwLine);
  uwLineRef.current = uwLine;
  useEffect(() => {
    if (!onRunUpdate || !link || sample || !raw || !/\/r[/?]/.test(link)) return undefined;
    // The first save of a new run can land a moment after this link: try a few times.
    let tries = 0, t = null;
    const go = () => { if (onRunUpdate(link, uwLineRef.current)) setSavedAt(Date.now()); else if (++tries < 6) t = setTimeout(go, 700); };
    go();
    return () => clearTimeout(t);
    /* eslint-disable-next-line */
  }, [link]);
  const saveState = !onRunUpdate || sample ? null : !link ? 'saving' : savedAt ? 'saved' : null;
  const savedWhen = savedAt ? (new Date(savedAt).toDateString() === new Date().toDateString() ? '' : new Date(savedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) + ', ') + new Date(savedAt).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : '';
  const stamp = (t) => (new Date(t).toDateString() === new Date().toDateString() ? 'today ' : new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) + ', ') + new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  const runNote = runAt && savedAt && Math.abs(savedAt - runAt) > 60000 ? ' · Run ' + stamp(runAt) : '';
  const savedNote = saveState === 'saving' ? 'Saving…' : saveState === 'saved' ? 'Saved to Your X-Rays · ' + savedWhen + runNote : '';
  const csvRows = view.csv.slice(0, -3).concat(showUw ? [[], ...uwCsv(raw.data, uw)] : [], capOn ? [[], ...t12UwCsv(raw.data, t12uw, capRange)] : repCapOn ? [[], ...capCsv(capGridRows(raw.data, capRange))] : [], loanOpen && rawView.kind === 't12' ? [[], ...loanCsv(loanCalc(loanNoi, rawView.units, loan, loanRates), loan, loanLabel, loanRates)] : [], view.csv.slice(-3));
  const preparedLine = [opts.preparedFor ? 'Prepared for ' + opts.preparedFor : '', opts.preparedBy ? 'Prepared by ' + opts.preparedBy : ''].filter(Boolean).join(' · ');
  const savePdfNow = async () => { setPdfBusy(true); try { await savePdf(artRef.current, 'perdoor-' + slug(tool.name) + '-' + slug(view.name) + '.pdf'); } catch (e) { window.print(); } setPdfBusy(false); };
  const saveXlsxNow = async () => {
    try {
      const { downloadXlsx } = await import('../lib/xlsx.js');
      const lx = loanOpen && rawView.kind === 't12' ? loanCalc(loanNoi, rawView.units, loan, loanRates) : null;
      const lg = lx ? loanGrid(loanNoi, rawView.units, loan, loanRates) : null;
      const extras = {
        uw: showUw ? { r: Number(uw.r) || 0, v: Number(uw.v) || 0, o: Number(uw.o) || 0, e: Number(uw.e) || 0, c: Number(uw.c) || 0, units: (raw.data.property || {}).units } : null,
        exec: view.kind === 'om' && opts.summary !== false ? view.exec : null,
        t12uw: capOn ? t12UwXlsx(raw.data, t12uw, capRange) : null,
        cap: repCapOn ? capGridRows(raw.data, capRange) : null,
        loan: lx ? { ltv: ltvRows(lx, loan).map((q) => ({ name: q.name, cap: q.cap })), noi: lx.noi, units: lx.units, base: lx.base, spread: lx.spread, io: !!loan.io, yrs: Number(loan.yrs) || 30, by: lx.by, d: Number(loan.d) || 0, y: Number(loan.y) || 0, cb: Number(String(loan.cb || '').replace(/[^0-9.]/g, '')) || 0, basisLabel: loanLabel, grid: { spreads: lg.rows.map((x) => x.s), mins: lg.mins } } : null,
      };
      await downloadXlsx(view.csv, { extras, filename: 'perdoor-' + slug(tool.name) + '-' + slug(view.name) + '.xlsx', title: view.title, name: view.name, facts: view.facts, prepared: preparedLine, url: sample ? '' : link });
    } catch (e) { downloadCsv(csvRows, 'perdoor-' + slug(tool.name) + '-' + slug(view.name) + '.csv'); }
  };
  const toggleCustom = (fromSticky) => {
    setCustom((v) => (fromSticky ? true : !v));
    if (fromSticky && artRef.current) window.scrollTo({ top: artRef.current.getBoundingClientRect().top + window.scrollY - 16, behavior: 'smooth' });
  };
  const tools = (inSticky) => (
    <div className="xr-tools">
      {onOpts && view.kind !== 'location' ? <button type="button" className={'btn btn-ghost tool-btn tool-cust' + (custom && !inSticky ? ' on' : '')} aria-expanded={custom} aria-label={custom && !inSticky ? 'Done customizing' : 'Customize'} onClick={() => toggleCustom(inSticky)}><Sliders size={17} /><span className="tool-lab">{custom && !inSticky ? 'Done' : 'Customize'}</span></button> : null}
      <DownloadMenu onPdf={savePdfNow} onXlsx={saveXlsxNow} busy={pdfBusy} />
      <button type="button" className="btn btn-ghost tool-btn" aria-label="Print" onClick={() => { trackEv('print'); window.print(); }}><Printer size={17} /><span className="tool-lab">Print</span></button>
      {shared && !mine && !canForward ? null : <Share align="right" title={view.title + ' · ' + view.name} text={view.title + ': ' + view.share} url={link} note={sample || !raw ? '' : 'Anyone with this link can see this summary. Your file is never included, and the summary is encrypted so perdoor can’t read it.'} />}
    </div>
  );
  return (
    <article ref={artRef} className={'xr-result' + (embedded ? ' xr-embedded' : '')} style={{ display: 'flex', flexDirection: 'column', gap: 28 }}>
      {embedded ? null : <PrintHeader title={view.title} />}
      {embedded ? null : <div className="xr-topbar no-print"><span className="xr-topleft"><button type="button" className="xr-back" onClick={goBack}><Back size={20} />Back</button>{savedNote ? <span className={'uw-saved xr-saved' + (saveState === 'saving' ? ' busy' : '')} aria-live="polite" title="Saved in this browser. Find it on the home page under Your X-Rays.">{saveState === 'saving' ? 'Saving…' : <span>Saved<span className="xr-saved-long"> to Your X-Rays · {savedWhen}</span></span>}</span> : null}</span><div ref={toolsRef} className="xr-tools-slot">{tools(false)}</div></div>}
      {shared && !mine ? <div role="note" className="no-print" style={{ padding: '10px 14px', borderRadius: 8, background: 'var(--navy-soft)', fontSize: 14, color: 'var(--navy)' }}><strong>Shared X-Ray summary.</strong> Someone sent you this. The original file isn’t included.</div> : null}
      <header className="xr-head" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
          <span className="xr-kind">{view.title}{sample ? ' · Sample' : ''}</span>
          {embedded ? <h2 className="cmb-name">{view.name}</h2> : <h1 style={{ margin: '4px 0 6px', lineHeight: 1.15, fontSize: 28, fontWeight: 700, letterSpacing: '-0.03em', color: 'var(--ink2)' }}>{view.name}</h1>}
          {view.facts ? <span className="xr-facts-m"><FactsText text={view.facts} address={view.address} /></span> : null}
        </div>
      </header>
      {view.facts || preparedLine || runAt ? <div className="xr-facts">
        {view.facts ? <span><FactsText text={view.facts} address={view.address} />{view.kind !== 'location' && view.address && /^\s*\d/.test(view.address) && /\b\d{5}\b/.test(view.address) ? <> · <a className="xr-locl no-print" {...linkProps(sample ? '/location-xray?sample=1' : locHref(view.address))}>See the location</a></> : null}</span> : null}
        {cases && cases.list.length > 1 && (capOpen || view.kind !== 't12') ? (
          <span className="xr-cases no-print" role="group" aria-label="Underwriting cases for this property">
            <em>Cases</em>
            {cases.list.map((c) => <a key={c.id} href={c.href} className={c.on ? 'on' : ''} aria-current={c.on ? 'true' : undefined} onClick={(e) => { e.preventDefault(); if (!c.on) window.location.assign(c.href); }}>{c.name}</a>)}
          </span>
        ) : null}
        {view.kind === 't12' && raw ? <span className="xr-print-view">{capOpen ? 'Your underwriting' + (cases && cases.list.length > 1 ? ' · ' + cases.current : '') + ' (adjusted from the T12)' : 'As reported in the T12'}</span> : null}
        {runAt && !sample ? <span className="xr-dates">{cases && cases.list.length > 1 && capOpen ? <b className="xr-case-now">{cases.current} · </b> : null}Run {stamp(runAt)}{savedAt && savedAt - runAt > 60000 ? ' · Updated ' + stamp(savedAt) : ''}</span> : null}
        {preparedLine ? <strong>{preparedLine}</strong> : null}
      </div> : null}
      {stuck && !embedded ? <div className="xr-sticky no-print" role="toolbar" aria-label="Report actions">
        <div className="xr-sticky-in"><span className="xr-sticky-name"><small>{view.title}{saveState ? <em className={'xr-sticky-saved' + (saveState === 'saving' ? ' busy' : '')}>{saveState === 'saving' ? ' · Saving…' : ' · Saved'}</em> : null}</small>{view.name}</span>{tools(true)}</div>
      </div> : null}
      {sample ? <div role="note" className="no-print" style={{ padding: '10px 14px', borderRadius: 8, background: 'var(--navy-soft)', fontSize: 14, color: 'var(--navy)' }}><strong>Sample result</strong> for a made-up property. Upload your own file to get yours.</div> : null}
      {truncated ? <div role="note" style={{ padding: '10px 14px', borderRadius: 8, background: 'var(--warn-bg)', border: '1px solid var(--warn-line)', fontSize: 14, color: 'var(--warn-tag-fg)' }}>This file was long, so some detail may be missing. Check the totals against the source.</div> : null}

      {custom && onOpts ? <OptionsPanel value={opts} onChange={onOpts} kind={view.kind} title="Customize report" sub="Turn sections on or off. The report, PDF and share link update right away." /> : null}

      {needUnits ? (
        <div className="units-ask">
          <label htmlFor="units-in">Units</label>
          <input id="units-in" className="field" inputMode="numeric" placeholder="e.g. 120" value={unitsIn} maxLength={6} onChange={(e) => setUnitsIn(e.target.value.replace(/[^0-9]/g, ''))} aria-describedby="units-note" />
          <span id="units-note">{Number(unitsIn) > 0 ? (unitsFrom === 'memory' && unitsIn === String(dealUnits) ? 'From your earlier X-Ray of this property. Change it if needed.' : unitsBy === 'derived' && Number(unitsIn) === Number(gp.units) ? 'Worked out from the per-unit figures in the T12. Change it if needed.' : 'Entered by you. Used for every per-door figure.') : 'Not in the document. Add it to see per-door figures.'}</span>
        </div>
      ) : null}

      {view.kind === 't12' && raw ? (
        <div className="xr-mode no-print" role="tablist" aria-label="View">
          {[['rep', 'As reported', 'The T12 as the file shows it'], ['uw', 'Your underwriting', 'Your adjustments, value and loan']].map(([k, l, sub]) => (
            <button key={k} type="button" role="tab" aria-selected={mode === k} className={mode === k ? 'on' : ''} onClick={() => { if (k === 'uw' && mode !== 'uw' && !Object.keys(t12uw.vals || {}).length && ['t12', 't3', 't1'].includes(basis)) setT12uw({ ...t12uw, start: basis }); setMode(k); }}><strong>{l}</strong><small>{sub}</small></button>
          ))}
        </div>
      ) : null}
      {view.kind === 't12' && onOpts && !capOpen ? (
        <div className="basis no-print" role="group" aria-label="Income basis">
          <span>Income basis</span>
          {[['t12', 'T12'], ['t3', 'T3'], ['t1', 'T1'], ['cmp', 'Compare']].map(([k, l]) => (
            <button key={k} type="button" aria-pressed={basis === k} className={basis === k ? 'on' : ''} disabled={k !== 't12' && !view.canAnn} onClick={() => onOpts({ ...opts, t12Basis: k })}>{l}{topBasis === k ? <i className="basis-top" title="This period gives the highest NOI">Highest NOI</i> : null}</button>
          ))}
          <em>{topBasis && view.canAnn ? <b className="basis-top-m">{({ t12: 'T12', t3: 'T3', t1: 'T1' })[topBasis] || ''} gives the highest NOI. </b> : null}{!view.canAnn ? 'The shorter periods need all 12 monthly columns, which this file doesn’t have.' : basis === 't3' ? 'T3: last 3 months of income, annualized. Expenses use the full T12.' : basis === 't1' ? 'T1: last month of income, annualized. Expenses use the full T12.' : basis === 'cmp' ? 'T12, T3 and T1 side by side. Expenses always use the full T12.' : 'T12: income and expenses from the trailing 12 months.'}</em>
        </div>
      ) : null}
      {cmp && view.canAnn && !capOpen ? <Section title="Income basis compared"><Table label="Income basis compared" head={cmp.head} firstWidth="1.5fr" rows={cmp.rows.map((r) => ({ cells: r, strong: r[0] === 'Net operating income' }))} /></Section> : null}

      {view.kind === 'om' && opts.summary !== false && view.exec && view.exec.summary ? <Section title="Executive summary"><p className="ex-lead">{view.exec.summary}</p></Section> : null}
      <Kpis kpis={uwX ? (() => {
        const mid = uwX.caps.length ? uwX.caps[Math.floor((uwX.caps.length - 1) / 2)] : null;
        const val = mid ? uwX.noi / (mid / 100) : null;
        const lx = loanOpen ? loanCalc(loanNoi, rawView.units, loan, loanRates) : null;
        const k = [
          { l: 'Your NOI', v: usd(uwX.noi), sub: (uwX.noi0 ? signed((uwX.noi / uwX.noi0 - 1) * 100) + '% vs. reported' : '') + (uwX.units ? ' · ' + usd(uwX.noi / uwX.units) + ' per door' : '') },
          { l: mid ? 'Value at ' + pct(mid, 2) + ' cap' : 'Value', v: val ? usd(val) : '—', sub: val && uwX.units ? usd(val / uwX.units) + ' per door' : '' },
          { l: 'Expense ratio', v: uwX.egi ? pct(uwX.opex / uwX.egi * 100) : '—', sub: uwX.egi0 ? pct(uwX.opex0 / uwX.egi0 * 100) + ' reported' : '' },
        ];
        if (lx && Number.isFinite(lx.loan) && lx.loan > 0) k.push({ l: 'Loan amount', v: usd(lx.loan), sub: rawView.units ? usd(lx.loan / rawView.units) + ' per door' : '' });
        return k;
      })() : view.kpis} />
      {view.missing && view.missing.length ? <p className="xr-missing"><strong>Not found in this {view.kind === 'om' ? 'OM' : view.kind === 't12' ? 'T12' : 'rent roll'}:</strong> {view.missing.join(', ')}. Anything that depends on {view.missing.length === 1 ? 'it' : 'these'} is left out rather than guessed.</p> : null}
      {view.checks && view.checks.length ? (
        <div className="xr-checks" role="note" aria-label="Figures to confirm">
          <strong>Figures to confirm</strong>
          <ul>{view.checks.map((c, i) => <li key={i}>{c}</li>)}</ul>
        </div>
      ) : null}

      {view.kind === 'om' && <>
        {opts.summary !== false && view.exec ? <ExecSummary x={view.exec} perDoor={opts.perDoor !== false} /> : null}
        {opts.flags && view.questions.length ? <Section title="Questions to ask"><Flags items={view.questions} /></Section> : null}
        {opts.tables && view.compare.length ? <Section title="Pro forma vs. actual" note="Gap is how far the broker’s pro forma is above (+) or below (−) the actual numbers.">
          <Table label="Pro forma vs. actual" head={['Item', 'Broker pro forma', 'Actual', 'Gap']} rows={view.compare.map((r) => ({ cells: [<Noted key="n" name={r.label} refs={r.refs} />, r.pf, r.ac, r.gap], strong: r.total }))} />
          <NoteList notes={view.notes} />
        </Section> : null}
        {opts.underwrite && uw ? (uwOpen ? <Underwrite data={raw.data} value={uw} defaults={uwDef} onChange={setUw} onClose={() => setUwOpen(false)} />
          : <button type="button" className="xr-expander no-print" onClick={() => setUwOpen(true)}><span><strong>Test your own underwriting</strong>Change rent, vacancy, expenses or cap rate and see what the deal is worth to you.</span><em>Open</em></button>) : null}
      </>}

      {view.kind === 'location' && <>
        {view.maps && view.maps.site ? <Section title="Aerial" keep>
          <div className={'loc-aerials' + (view.maps.area10 ? '' : view.maps.area3 ? ' three' : '')}>
            <figure><img src={view.maps.site} alt={'Aerial of ' + (view.address || 'the site')} crossOrigin="anonymous" loading="eager" /><figcaption>The site</figcaption></figure>
            <figure><img src={view.maps.area} alt="Aerial of the surrounding area" crossOrigin="anonymous" loading="eager" /><figcaption>About 1 mile around</figcaption></figure>
            {view.maps.area3 ? <figure><img src={view.maps.area3} alt="Aerial of about 3 miles around" crossOrigin="anonymous" loading="eager" /><figcaption>About 3 miles around</figcaption></figure> : null}
            {view.maps.area10 ? <figure><img src={view.maps.area10} alt="Aerial of about 10 miles around" crossOrigin="anonymous" loading="eager" /><figcaption>About 10 miles around</figcaption></figure> : null}
          </div>
          <ChartSrc>Imagery © Mapbox, © OpenStreetMap and imagery partners. The pin marks the address.</ChartSrc>
        </Section> : null}
        {view.drive ? <Section title="Drive times" note={'Areas reachable by car in 10, 15 and 20 minutes without traffic (Geoapify, OpenStreetMap roads). Census figures add up the block groups whose center falls inside each area.'}>
          {view.drive.mi && view.drive.areas ? <div className="keep"><DriveMap view={view} /></div> : null}
          <Table label="Drive-time areas" head={view.drive.head} firstWidth="1.6fr" rows={view.drive.rows.map((r) => ({ cells: r }))} />
        </Section> : null}
        <Section title="Map of what’s nearby" keep>
          <LocView view={view} />
        </Section>
        <Section title="Demographics" note={'US Census Bureau, American Community Survey ' + view.vint + ' 5-year estimates. Each ring adds up the Census block groups whose center falls inside it. Medians are household-weighted averages of block-group medians.'}>
          <Table label="Demographics by ring" head={view.demo.head} firstWidth="1.6fr" rows={view.demo.rows.map((r) => ({ cells: r }))} />
        </Section>
        {view.flood ? <Section title="Flood zone" note={'FEMA National Flood Hazard Layer, at the address point. Lenders and insurers make the final call from the official map.'}>
          {view.flood.mapped ? <div className={'loc-flood ' + (view.flood.sfha ? 'bad' : 'good')}>
            <strong>Zone {view.flood.zone}</strong>
            <span>{view.flood.sfha ? 'In a special flood hazard area. Lenders usually require flood insurance here.' : 'Not in a special flood hazard area' + (view.flood.subtype ? ': ' + view.flood.subtype + '.' : '.')}{view.flood.bfe ? ' Base flood elevation ' + view.flood.bfe + ' ft.' : ''}{view.flood.panel ? ' FIRM panel ' + view.flood.panel + (view.flood.effective ? ', effective ' + new Date(view.flood.effective + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '') + '.' : ''}</span>
            {view.address ? <a className="textlink no-print" href={'https://msc.fema.gov/portal/search?AddressQuery=' + encodeURIComponent(view.address)} target="_blank" rel="noopener noreferrer">FEMA flood map</a> : null}
          </div> : <p className="ex-p">{view.flood.mapped === null ? 'FEMA’s flood map service didn’t answer just now. ' : 'FEMA has no digital flood map for this spot. '}{view.address ? <a className="textlink" href={'https://msc.fema.gov/portal/search?AddressQuery=' + encodeURIComponent(view.address)} target="_blank" rel="noopener noreferrer">Look it up on FEMA’s flood map</a> : null}</p>}
        </Section> : null}
        {view.market ? <Section title={'Home market, ZIP ' + view.market.zip} note={<>Homes listed for sale in the ZIP code, by month. Source: <a className="textlink" href={view.market.link} target="_blank" rel="noopener noreferrer">{view.market.source}</a>. List prices, not closed sales.</>}>
          <p className="ex-p">{view.market.lead}</p>
          <Table label="Home market by month" head={view.market.head} firstWidth="1.1fr" nowrapHead rows={view.market.rows.map((r) => ({ cells: r }))} />
        </Section> : null}
        {view.jobs ? <Section title="Jobs nearby" note={'US Census Bureau, LEHD Origin-Destination Employment Statistics ' + view.jobs.year + ': jobs located in the Census block groups whose center falls inside each ring.'}>
          <Table label="Jobs by ring" head={view.jobs.head} firstWidth="1.6fr" rows={view.jobs.rows.map((r) => ({ cells: r }))} />
          {view.jobs.top.length ? <div className="loc-ind">
            <h3>Largest industries within 3 miles</h3>
            {view.jobs.top.map((x) => (
              <div key={x.name} className="loc-ind-row"><span>{x.name}</span><span className="loc-ind-bar"><i style={{ width: Math.max(2, (x.share || 0) / Math.max(...view.jobs.top.map((y) => y.share || 0)) * 100) + '%' }} /></span><b>{x.n.toLocaleString('en-US')}</b><em>{x.share != null ? x.share.toFixed(0) + '%' : ''}</em></div>
            ))}
          </div> : null}
        </Section> : null}
        {view.near ? <Section title="What’s nearby" note="Nearest locations from OpenStreetMap, straight-line distance. Coverage can be thin in newer areas.">
          <div className="loc-near">
            {view.near.map((g) => (
              <div key={g.key} className="loc-group">
                <h3><i style={{ background: PLACE_COLORS[g.key] }} />{g.label}</h3>
                <ol>{g.items.map((x) => (
                  <li key={x.n}><b className="loc-n" style={{ background: PLACE_COLORS[g.key] }}>{x.n}</b><span className="loc-name">{x.name}{x.addr ? <small>{x.addr}</small> : null}</span><span className="loc-mi">{x.mi.toFixed(1)} mi</span></li>
                ))}</ol>
              </div>
            ))}
          </div>
        </Section> : <p className="xr-missing">Nearby places weren’t available just now. Run it again later to add them.</p>}
      </>}

      {view.kind === 'rent_roll' && <>
        {opts.mixPie && raw && (raw.data.floor_plans || []).length > 1 ? <Section title="Unit mix by floor plan"><MixPie plans={raw.data.floor_plans} /><ChartSrc>{rrSrc(raw)}. Units by floor plan as shown in the rent roll; percentages calculated by perdoor.</ChartSrc></Section> : null}
        {opts.charts && raw && (raw.data.floor_plans || []).some((f) => f.avg_in_place_rent > 0 || f.avg_market_rent > 0) ? <Section title="Average rent by floor plan" note="In-place is the average lease rent on occupied units; market is the average market rent on all units."><RentBars plans={raw.data.floor_plans} /><ChartSrc>{rrSrc(raw)}. In-place is the average lease rent on occupied units; market rent is as listed in the rent roll.</ChartSrc></Section> : null}
        {opts.tables && view.mix.length ? <Section title="Unit mix"><Table label="Unit mix" nowrapHead head={['Floor plan', 'Units', 'Avg SF', 'Occupied', 'In-place', '$/SF', 'Market', '$/SF', 'Loss to lease']} firstWidth="1.4fr" rows={view.mix.map((m) => ({ cells: [m.refs && m.refs.length ? <Noted name={m.name} refs={m.refs} /> : m.name, m.units, m.sf, m.occ, m.inPlace, m.inPsf, m.market, m.mkPsf, m.ltl] })).concat([{ cells: [view.mixTotal.name, view.mixTotal.units, view.mixTotal.sf, view.mixTotal.occ, view.mixTotal.inPlace, view.mixTotal.inPsf, view.mixTotal.market, view.mixTotal.mkPsf, view.mixTotal.ltl], sub: true }])} />{view.mixNotes && view.mixNotes.length ? <ol className="mix-notes">{view.mixNotes.map((n, k) => <li key={k}><b>{k + 1}</b><span>{n.text}</span></li>)}</ol> : null}</Section> : null}
        {opts.tables && view.trade ? <Section title="Recent leases, last 90 days" note="New leases and renewals that started in the 90 days before the as-of date, compared with the rent roll’s in-place and market rents.">
          {view.trade.lead ? <p className="ex-p" style={{ margin: '0 0 12px' }}>{view.trade.lead}</p> : null}
          <Table label="Recent leases" nowrapHead head={view.trade.head} rows={[...view.trade.rows.map((r) => ({ cells: r })), ...(view.trade.total ? [{ cells: view.trade.total, strong: true }] : [])]} />
        </Section> : null}
        {view.status && (view.status.length || view.aging.length) ? (
          <div className="ex-two">
            {view.status.length ? <Section title="Unit status"><dl className="ex-dl">{view.status.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl></Section> : null}
            {view.aging.length ? <Section title="Balances by age"><dl className="ex-dl">{view.aging.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl></Section> : null}
          </div>
        ) : null}
        {opts.charts && view.exp.length ? <Section title="Lease expirations, next 12 months" note={view.expNote}>
          <ExpChart exp={view.exp} />
          <ChartSrc>{rrSrc(raw)}. Leases counted by the month they end.</ChartSrc>
        </Section> : null}
        {opts.flags && view.flags.length ? <Section title="What stands out"><Flags items={view.flags} /></Section> : null}
      </>}

      {view.kind === 't12' && !capOpen && <>
        {opts.flags && view.flags.length ? <Section title="What stands out"><Flags items={view.flags} /></Section> : null}
        {opts.charts && view.bars.length ? <Section title="Monthly NOI" note={view.chartNote} keep>
          <NoiChart bars={view.bars} note={view.chartNote} />
          <ChartSrc>{t12Src(raw)}. Each month’s income less operating expenses, calculated by perdoor from the monthly columns.</ChartSrc>
        </Section> : null}
        {raw ? (repCapOpen ? <CapGrid data={raw.data} range={capRange} onRange={setCapRange} onClose={() => setRepCapOpen(false)} />
          : <button type="button" className="xr-expander no-print" onClick={() => setRepCapOpen(true)}><span><strong>Value at a range of cap rates</strong>The value grid on the reported NOI. To change lines, use Your underwriting.</span><em>Open</em></button>) : null}
        {loanOpen ? <LoanSize noi={loanNoi} units={rawView.units} basisLabel={loanLabel} value={loan} onChange={setLoan} onRates={setLoanRates} onUnits={needUnits ? setUnitsIn : undefined} onClose={() => setLoanOpen(false)} />
          : <button type="button" className="xr-expander no-print" onClick={() => setLoanOpen(true)}><span><strong>Loan sizing at today’s rates</strong>See the loan this NOI supports at a spread over today’s 10-year Treasury.</span><em>Open</em></button>}
        {opts.charts && view.trends && view.trends.length ? <Section title="Expense trends" note="The largest expense lines that move month to month. Change compares the last 3 months with the first 3.">
          <div className="trends">{view.trends.map((t) => <Spark key={t.name} t={t} />)}</div>
          <ChartSrc>{t12Src(raw)}. Monthly amounts for each line, as reported.</ChartSrc>
        </Section> : null}
        {opts.tables ? <Section title="Income and expenses" note={view.excluded ? 'Left out as below the line: ' + view.excluded : ''}>
          <Table label="Income and expenses" head={view.perDoorOff ? ['Line item', view.basisLabel !== 'Trailing 12 months' ? 'Annual' : 'T12 total', '% of EGI'] : ['Line item', view.basisLabel !== 'Trailing 12 months' ? 'Annual' : 'T12 total', 'Per door', '% of EGI']} rows={view.table.map((r) => ({ cells: view.perDoorOff ? [<Noted key="n" name={r.label} refs={r.refs} />, r.total, r.pct] : [<Noted key="n" name={r.label} refs={r.refs} />, r.total, r.door, r.pct], sub: r.sub, strong: r.total_row }))} />
          <NoteList notes={view.notes} />
        </Section> : null}
      </>}
      {view.kind === 't12' && capOpen && <>
        {raw ? <T12Underwrite onCopy={onSaveCopy && !sample ? (name) => onSaveCopy(name, link, uwLineRef.current) : null} copyDefault={'Case ' + ((cases ? cases.list.length : 1) + 1)} copyBusy={!link} data={raw.data} canAnn={rawView.canAnn} value={t12uw} onChange={setT12uw} range={capRange} onRange={setCapRange} /> : null}
        {loanOpen ? <LoanSize noi={loanNoi} units={rawView.units} basisLabel={loanLabel} value={loan} onChange={setLoan} onRates={setLoanRates} onUnits={needUnits ? setUnitsIn : undefined} onClose={() => setLoanOpen(false)} />
          : <button type="button" className="xr-expander no-print" onClick={() => setLoanOpen(true)}><span><strong>Loan sizing at today’s rates</strong>See the loan this NOI supports at a spread over today’s 10-year Treasury.</span><em>Open</em></button>}
      </>}

      {onAsk ? <>
        {askSeen ? <div hidden={!askOpen}><Ask kind={view.kind} onAsk={onAsk} onClose={() => setAskOpen(false)} /></div> : null}
        {!askOpen ? <button type="button" className="xr-expander no-print" onClick={() => { setAskOpen(true); setAskSeen(true); }}><span><strong>Ask a question about this document</strong>Answers come only from your file.</span><em>Open</em></button> : null}
      </> : null}


      {embedded ? null : <div style={{ display: 'flex', flexDirection: 'column', gap: 18, breakInside: 'avoid' }}>
      <p className="xr-disc" style={{ margin: 0, paddingTop: 12, borderTop: '1px solid var(--line)', fontSize: 12.5, lineHeight: 1.6, color: 'var(--muted2)', breakInside: 'avoid' }}>{DISC_LEAD} {DISC_LEGAL}</p>
        <PrintFooter />
      </div>}
      {embedded || sample || !(shared && !mine) ? null : <p className="xr-privacy no-print"><svg width="13" height="13" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4" fill="none" stroke="currentColor" strokeWidth="2" /></svg>{shared && !mine ? 'Shared with you by link. The original document was never stored.' : 'Your document was read once and discarded. This report is saved only in this browser.'} <a {...linkProps('/your-data')}>Your data</a></p>}
      {sample || embedded ? null : <TellColleague />}

    </article>
  );
}

function ExpChart({ exp }) {
  const { tipFor, boxProps, tipEl } = useTip();
  return (
    <div {...boxProps} style={{ ...boxProps.style, display: 'flex', flexDirection: 'column', gap: 6 }}>
      {exp.map((e) => (
        <div key={e.m} {...tipFor(e.full, [['Leases expiring', e.n], e.share ? ['Share of units', e.share] : null])} style={{ display: 'grid', gridTemplateColumns: '64px minmax(0, 1fr) 36px', alignItems: 'center', gap: 10, fontSize: 13 }}>
          <span style={{ color: 'var(--muted)' }}>{e.m}</span>
          <span style={{ height: 14, borderRadius: 4, background: '#EEF1F6' }}><span style={{ display: 'block', height: '100%', width: e.w, borderRadius: 4, background: 'var(--navy)' }} /></span>
          <span style={{ textAlign: 'right', fontWeight: 600, color: 'var(--ink2)' }}>{e.n}</span>
        </div>
      ))}
      {tipEl}
    </div>
  );
}

function NoiChart({ bars, note }) {
  const { tipFor, boxProps, tipEl } = useTip();
  return (
    <div {...boxProps}>
      <div role="img" aria-label={note} style={{ display: 'grid', gridTemplateColumns: `repeat(${bars.length}, minmax(0, 1fr))`, gap: 6, alignItems: 'end', height: 180 }}>
        {bars.map((b, i) => (
          <div key={i} className="bar-col" {...tipFor(b.full, [['Income', b.inc], ['Expenses', b.ex], ['NOI', b.noi], ['NOI margin', b.margin], b.door ? ['NOI per door', b.door] : null, b.vs ? ['vs. monthly average', b.vs] : null])} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-end', gap: 4, minWidth: 0, height: '100%' }}>
            <span className="bar-v" style={{ fontSize: 10, color: 'var(--muted)', whiteSpace: 'nowrap' }}>{b.v}</span>
            <span className="bar-fill" style={{ width: '62%', maxWidth: 30, height: b.h, borderRadius: '2px 2px 0 0', background: b.low ? '#FFFFFF' : '#2C4689', boxShadow: b.low ? 'inset 0 0 0 1.5px #2C4689' : 'none' }} />
            <span className="bar-m" style={{ fontSize: 10, color: 'var(--muted2)', whiteSpace: 'nowrap' }}><span className="bar-m-long">{b.m}</span><span className="bar-m-short">{b.m.slice(0, 1)}</span></span>
          </div>
        ))}
      </div>
      {tipEl}
    </div>
  );
}

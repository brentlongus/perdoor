import { searchInfo } from './searchIndex.js';
import AccuracyAsk from './AccuracyAsk.jsx';
import { createPortal } from 'react-dom';
// A visitor looking at a sample, or with nothing saved yet, goes back "Home" rather than to "Your properties".
const hasProps = () => { try { return JSON.parse(localStorage.getItem('perdoor.recent') || '[]').length > 0; } catch (e) { return false; } };
import { useEffect, useMemo, useRef, useState } from 'react';
import Ask from './Ask.jsx';
import MixPie from './MixPie.jsx';
import CapGrid, { capGridRows, capCsv } from './CapGrid.jsx';
import T12Underwrite, { t12UwDefaults, t12UwCsv, t12UwXlsx, t12UwCalc } from './T12Underwrite.jsx';
import LoanSize, { loanDefaults, loanCalc, loanCsv, loanGrid, ltvRows } from './LoanSize.jsx';
import RentBars from './RentBars.jsx';
import LocMap, { PLACE_COLORS, DRIVE_COLORS } from './LocMap.jsx';
import { useTip } from './ChartTip.jsx';
import AddToDeal from './AddToDeal.jsx';
import { savePdf } from './pdf.js';
import Share from '../components/Share.jsx';
import PreparedEdit from './PreparedEdit.jsx';
import DealTrack from './DealTrack.jsx';
import PropLine, { propInfo, stripProp, splitFacts, PageFootnote } from './PropLine.jsx';
import { putThumb } from './thumbs.js';
import { findRecent as findRecentT } from './recent.js';
import { dealOf } from '../components/DealList.jsx';
import { makeShareUrl } from './shareLink.js';
import FixPin from './FixPin.jsx';
import { runXray } from './client.js';
import { openHref, keepPin } from './recent.js';
import { DEFAULT_OPTIONS } from './options.js';
import { buildView, compareBases, buildT12 } from './metrics.js';
import Underwrite, { uwDefaults, uwCsv } from './Underwrite.jsx';
import { whatsMissing } from './missing.js';
import { useDhSlot } from '../lib/dhSlot.js';
import OriginalFiles, { filesOf } from './OriginalFiles.jsx';
import PrintHeader, { PrintFooter } from '../components/PrintHeader.jsx';
import { Sliders, Back, Printer, Chat } from '../components/icons.jsx';
import Look from '../components/Look.jsx';
import { track as trackEv } from '../lib/track.js';
import { linkProps, navigate } from '../lib/router.js';
import DownloadMenu from '../components/DownloadMenu.jsx';
import Attachments from './Attachments.jsx';
import AskChat from './AskChat.jsx';
import { IDEAS } from './askChat.js';
import AskNotes from './AskNotes.jsx';
import { locationResources } from './resources.js';
import { notesOf, onNotes, removeNote, findRecent, updateRecent, addOwnNote, editNote, markSeen } from './recent.js';
import { getFile } from './fileStore.js';
import { lookItems, lookSlug } from './metrics.js';
import Review from './Review.jsx';
import RoomPanel from './RoomPanel.jsx';
import { GROUP_CHAT, ADD_FILES } from '../lib/features.js';

import { chatContext, sharedContext } from './askChat.js';
import { modelInputs, inputsTsv } from './modelInputs.js';
const copyText = async (str) => { try { await navigator.clipboard.writeText(str); } catch (e) { const ta = document.createElement('textarea'); ta.value = str; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); } catch (e2) { /* ignore */ } ta.remove(); } };
import { newRoom, roomTag, useRoom, useHere } from './room.js';
import { downloadCsv, slug, usd, pct, signed } from '../lib/fmt.js';
import { byType } from '../lib/tools.js';

const H = ({ children }) => <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700, letterSpacing: '-0.02em', color: 'var(--ink2)' }}>{children}</h2>;
// Text the other sections already raise (Questions to ask, Figures to confirm, Closer Look, flags), so What's missing doesn't repeat it.
const coveredText = (view, raw) => {
  const bits = [];
  (view.questions || []).forEach((q) => bits.push(q.text));
  (view.checks || []).forEach((c) => bits.push(typeof c === 'string' ? c : ''));
  (view.notes || []).forEach((n) => bits.push((n && (n.text || '')) + ' ' + (n && (n.act || ''))));
  ((raw && raw.data && raw.data.flags) || []).forEach((f) => bits.push(f && f.text));
  return bits.filter(Boolean).join(' ');
};

// What's missing: what this document doesn't give you, and what to ask for next.
function WhatsMissing({ kind, data, covered, embedded }) {
  const m = whatsMissing(kind, data, covered);
  if (!m || (!m.items.length && (embedded || !m.next.length))) return null;
  const loc = kind === 'location';
  return (
    <Section title="What’s missing" note={loc ? 'A location report covers the area, not the deal. These are the usual next things to research.' : 'Only what isn’t in the document. Figures that are here but look off are under Questions to ask and Closer Look. Anything that depends on a missing item is left out rather than guessed.'}>
      <div className="wm">
        <div className="wm-col">
          <h4 className="wm-h">{loc ? 'Not covered here' : 'Not in this ' + m.doc}</h4>
          {m.items.length ? <ul className="wm-list">{m.items.map((x) => <li key={x.label}><span className="wm-dot" aria-hidden="true" /><span><strong>{x.label}</strong> {x.why}</span></li>)}</ul>
            : <p className="wm-none">Nothing key is missing from this {m.doc}.</p>}
        </div>
        {!embedded && m.next.length ? <div className="wm-col wm-next">
          <h4 className="wm-h">Ask for next</h4>
          <ul className="wm-docs">{m.next.map((n) => <li key={n}><span className="wm-box" aria-hidden="true" />{n}</li>)}</ul>
        </div> : null}
      </div>
    </Section>
  );
}

const Section = ({ title, children, note, keep }) => (
  <section className={'xr-sec' + (keep ? ' keep' : '')} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
    {title ? <H>{title}</H> : null}{children}{note ? <p style={{ margin: 0, fontSize: 13, lineHeight: 1.5, color: 'var(--muted2)' }}>{note}</p> : null}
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
// The four figures that drive the decision, per report; the rest fold under "More figures".
const PRIMARY = {
  om: ['Price per door', 'Cap rate on actuals', 'NOI gap', 'Occupancy'],
  rent_roll: ['Physical occupancy', 'Avg in-place rent', 'Loss to lease', 'Balances owed'],
  t12: ['NOI', 'Operating expenses', 'Expense ratio', 'Economic occupancy'],
  location: ['Population, 3 miles', 'Median household income', 'Median gross rent', 'Jobs, 3 miles'],
};
function splitKpis(kpis, kind) {
  const want = PRIMARY[kind];
  if (!want || kpis.length <= 4) return [kpis, []];
  const hit = (k, w) => k.l === w || (w === 'NOI' && /^NOI \(/.test(k.l));
  const top = want.map((w) => kpis.find((k) => hit(k, w))).filter(Boolean);
  kpis.forEach((k) => { if (top.length < 4 && !top.includes(k)) top.push(k); });
  return [top.slice(0, 4), kpis.filter((k) => !top.includes(k))];
}
function Kpis({ kpis, kind }) {
  const [top, rest] = splitKpis(kpis, kind);
  const [open, setOpen] = useState(false);
  const restRef = useRef(null);
  useEffect(() => { const on = (e) => { const b = restRef.current; if (b && e.detail && b.querySelector('#' + CSS.escape(e.detail))) setOpen(true); }; window.addEventListener('perdoor:reveal', on); return () => window.removeEventListener('perdoor:reveal', on); }, []);
  return (
    <div className="xr-kpiwrap">
      <KpiGrid kpis={top} />
      {rest.length ? <>
        <div ref={restRef} className="xr-kpi-rest" hidden={!open}><KpiGrid kpis={rest} /></div>
        <button type="button" className="textlink xr-kpi-more no-print" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Fewer figures' : 'More figures (' + rest.length + ')'}</button>
      </> : null}
    </div>
  );
}
function KpiGrid({ kpis }) {
  const d = kpiLayout(kpis.length, 4), m = kpiLayout(kpis.length, 2);
  return (
    <div className="xr-kpis" style={{ display: 'grid', '--kc-d': d.c, '--kc-m': m.c, gap: 12 }}>
      {kpis.map((k, i) => (
        <div key={k.l} id={'kpi-' + lookSlug(k.l)} className={[d.cell(i).nr ? 'nr-d' : '', d.cell(i).nb ? 'nb-d' : '', m.cell(i).nr ? 'nr-m' : '', m.cell(i).nb ? 'nb-m' : ''].join(' ')} style={{ '--ks-d': d.cell(i).span, '--ks-m': m.cell(i).span, padding: '14px 16px', borderRadius: 8, border: '1px solid ' + (k.tone === 'warn' ? 'var(--warn-line)' : 'var(--line)'), background: k.tone === 'warn' ? 'var(--warn-bg)' : '#FFFFFF', display: 'flex', flexDirection: 'column', gap: 4, breakInside: 'avoid' }}>
          <span style={{ fontSize: 13, color: 'var(--muted)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>{k.l}{k.tone === 'warn' ? <Look size={20} title={k.why} /> : null}</span>
          <strong style={{ fontSize: 22, fontWeight: 700, letterSpacing: '-0.02em', color: 'var(--ink2)' }}>{k.v}</strong>
          {k.sub ? <span style={{ fontSize: 12, color: 'var(--muted2)', lineHeight: 1.4 }}>{k.sub}</span> : null}
        </div>
      ))}
    </div>
  );
}

function Table({ head, rows, firstWidth = '1.6fr', label, nowrapHead }) {
  const cols = `minmax(0, ${firstWidth}) ` + head.slice(1).map(() => (nowrapHead ? 'minmax(max-content, 1fr)' : 'minmax(0, 1fr)')).join(' ');
  // Fits the page at normal widths and in print; only on a narrow phone does a wide table scroll sideways.
  const narrowMin = head.length > 7 ? 760 : head.length > 4 ? 560 : head.length > 3 ? 470 : 0;
  return (
    <div className="xr-tbl" tabIndex={0} role="region" aria-label={label || 'Table'}>
      <div role="table" className={'xr-tbl-grid' + (head.length > 7 ? ' many' : '')} style={{ gridTemplateColumns: cols, '--mw': narrowMin + 'px' }}>
        <div role="row" style={{ display: 'contents' }}>{head.map((h, i) => <div key={'h' + i} role="columnheader" className={i ? 'r' : ''} style={{ whiteSpace: nowrapHead ? 'nowrap' : undefined }}>{h}</div>)}</div>
        {rows.map((r, ri) => <div key={'r' + ri} role="row" style={{ display: 'contents' }}>{r.cells.map((c, i) => (
          <div key={ri + '-' + i} role={i ? 'cell' : 'rowheader'} className={(i ? 'r' : '') + (r.strong ? ' strong' : r.sub ? ' sub' : '')}>{c}</div>
        ))}</div>)}
      </div>
    </div>
  );
}

// A check's text often starts with its own title ("Repairs & maintenance: Jul '26 was…"); say the name once.
const dropLead = (t, w) => { const a = String(t || '').trim(), b = String(w || ''); if (!a) return b; const re = new RegExp('^\\s*' + a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*[:.\u2013\u2014-]\\s*', 'i'); return re.test(b) ? b.replace(re, '').replace(/^./, (c) => c.toUpperCase()) : b; };
// OM executive summary: the deal in the OM's own terms, condensed for a meeting.
// "More detail": secondary sections, folded on screen. Print and the PDF always show them.
function More({ children, label = 'More detail' }) {
  const [open, setOpen] = useState(true);
  const bodyRef = useRef(null);
  useEffect(() => { const on = (e) => { const b = bodyRef.current; if (b && e.detail && b.querySelector('#' + CSS.escape(e.detail))) setOpen(true); }; window.addEventListener('perdoor:reveal', on); return () => window.removeEventListener('perdoor:reveal', on); }, []);
  return (
    <div className={'xr-more' + (open ? ' open' : '')}>
      <button type="button" className="xr-more-btn no-print" aria-expanded={open} onClick={() => setOpen(!open)}><span className="xr-more-l">{label}</span><span className="xr-more-a">{open ? 'Hide' : 'Show'}</span><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg></button>
      <div ref={bodyRef} className="xr-more-body" hidden={!open}>{children}</div>
    </div>
  );
}

// Bottom line: the deal in three short lines, from the report's own figures.
function bottomLines(view, looks) {
  const k = (l) => (view.kpis || []).find((x) => x.l === l || (l === 'NOI' && /^NOI \(/.test(x.l)));
  const v = (l) => { const x = k(l); return x && x.v && x.v !== '—' ? x.v : null; };
  const out = [];
  // One figure per bullet, written "Label: value".
  const add = (l, x) => { if (x) out.push(l + ': ' + x); };
  if (view.kind === 'om') {
    const price = v('Asking price') || v('Price used'), mine0 = !!k('Price used');
    add(mine0 ? 'Price used' : 'Asking price', price);
    add('Price per door', v('Price per door'));
    add('Broker cap rate', v('Broker cap rate'));
    add('Cap rate on actuals', v('Cap rate on actuals'));
    const rows = (view.compare || []).filter((r) => /%$/.test(r.gap || '') && r.gap !== '—');
    const big = rows.slice().sort((a, b) => Math.abs(parseFloat(b.gap)) - Math.abs(parseFloat(a.gap)))[0];
    if (big) add('Biggest gap', big.label.replace(/ \/ door( \/ mo)?/, ' per door') + ', pro forma ' + big.pf + ' vs. actual ' + big.ac + ' (' + big.gap + ')');
  } else if (view.kind === 'rent_roll') {
    add('Units', v('Units'));
    add('Occupied', v('Physical occupancy'));
    add('Avg in-place rent', v('Avg in-place rent'));
    add('Avg market rent', v('Avg market rent'));
    add('Loss to lease', v('Loss to lease'));
  } else if (view.kind === 't12') {
    const noi = k('NOI');
    if (noi && noi.v && noi.v !== '—') add('NOI', noi.v + (noi.sub && /per door/.test(noi.sub) ? ' (' + noi.sub.split(' · ')[0] + ')' : ''));
    add('Expense ratio', v('Expense ratio'));
    add('Economic occupancy', v('Economic occupancy'));
  } else if (view.kind === 'location') {
    // Median home value within 3 miles, from the Census table, when it's there.
    const hv = (() => { const d = view.demo; if (!d || !d.rows) return null; const row = d.rows.find((r) => /median home value/i.test(String(r[0]))); if (!row) return null; const ci = (d.head || []).findIndex((h) => /3 mile/i.test(String(h))); const val = row[ci > 0 ? ci : 2]; return val && val !== '—' ? val : null; })();
    add('Population', v('Population, 3 miles'));
    add('Jobs', v('Jobs, 3 miles'));
    add('Median household income', v('Median household income'));
    add('Median rent', v('Median gross rent'));
    add('Median home value', hv);
  }
  const first = (looks || [])[0];
  if (first && view.kind !== 'location') out.push({ check: true, t: first.t, w: first.w });
  return out.filter((x) => x && (typeof x !== 'string' || x.length > 2));
}
function BottomLine({ view, looks }) {
  const lines = bottomLines(view, looks);
  if (lines.length < 2) return null;
  return (
    <section className="xr-sec xr-bottom" aria-label="Bottom line">
      <h2 className="xr-bottom-h">Bottom line{view.kind === 'location' ? <span className="xr-bottom-note">Within 3 miles</span> : null}</h2>
      <ul>{lines.map((x, i) => <li key={i}>{typeof x === 'string' ? x : <><b>Check first:</b> {x.t ? x.t + '. ' : ''}{dropLead(x.t, x.w)}</>}</li>)}</ul>
    </section>
  );
}

// "Something look wrong?": pick a figure (or Other), add a note, send. Only what the person picks and types is sent.
function ReportIssue({ kind, figures }) {
  const [open, setOpen] = useState(false);
  const [fig, setFig] = useState('');
  const [note, setNote] = useState('');
  const [state, setState] = useState('');
  const send = async (e) => {
    e.preventDefault();
    if (!note.trim() && !fig) return;
    setState('busy');
    try {
      const r = await fetch('/api/event', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ issue: { kind, figure: fig, note: note.trim(), page: window.location.pathname.slice(0, 40) } }) });
      setState(r.ok ? 'done' : 'err');
    } catch (x) { setState('err'); }
  };
  if (state === 'done') return <p className="xr-issue no-print" role="status">Thanks. That goes straight to the person who builds perdoor.</p>;
  return (
    <div className="xr-issue no-print">
      {!open ? <button type="button" className="textlink" onClick={() => setOpen(true)}>Document feedback</button> : (
        <form className="xr-issue-form" onSubmit={send}>
          <strong>Document feedback: what looks off?</strong>
          <select className="field" value={fig} onChange={(e) => setFig(e.target.value)} aria-label="Which figure">
            <option value="">Pick a figure (optional)</option>
            {figures.map((f) => <option key={f} value={f}>{f}</option>)}
            <option value="Other">Something else</option>
          </select>
          <textarea className="field" rows={3} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} placeholder="For example: the OM says 118 units, not 120." aria-label="Note" />
          <span className="xr-issue-row"><button type="submit" className="btn btn-primary" disabled={state === 'busy' || (!note.trim() && !fig)}>{state === 'busy' ? 'Sending…' : 'Send'}</button><button type="button" className="textlink" onClick={() => setOpen(false)}>Cancel</button>{state === 'err' ? <span className="sh-err">That didn’t send. Try again.</span> : null}</span>
          <small>Sends only what you pick and type here, never your document.</small>
        </form>
      )}
    </div>
  );
}

// The end of a report someone shared with you: what perdoor is, and a way to run your own.
function SharedCta() {
  return (
    <aside className="xr-sharedcta no-print" aria-label="About perdoor">
      <div><strong>Got a deal of your own?</strong><span>Drop in an OM, rent roll or T12 and get a report like this in 90 seconds.</span></div>
      <a className="btn btn-primary" {...linkProps('/')}>Try perdoor</a>
    </aside>
  );
}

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
      {x.location.length || x.plan || x.demo ? <More>
      {x.location.length || x.plan ? (
        <div className="ex-two">
          {x.location.length ? <Section title="Location and market">{x.submarket ? <p className="ex-sub">{x.submarket}</p> : null}<Bullets items={x.location} /></Section> : null}
          {x.plan ? <Section title="Business plan"><p className="ex-p">{x.plan}</p></Section> : null}
        </div>
      ) : null}
      {x.demo ? <Section title="Demographics" note={'As shown in the OM' + (x.demo.source ? ' (' + x.demo.source + ')' : '') + '.'}>
        <Table label="Demographics" nowrapHead head={x.demo.head} firstWidth="1.6fr" rows={x.demo.rows.map((r) => ({ cells: r }))} />
      </Section> : null}
      </More> : null}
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
  const { tipFor, boxProps, tipEl } = useTip();
  const [at, setAt] = useState(null);
  const lo = Math.min(...t.m), hi = Math.max(...t.m), span = hi - lo || 1;
  const pts = t.m.map((v, i) => [P + i * ((W - 2 * P) / (t.m.length - 1)), H - P - ((v - lo) / span) * (H - 2 * P)]);
  const peak = t.m.indexOf(hi);
  const avg = t.m.reduce((a, b) => a + b, 0) / (t.m.length || 1);
  const money = (v) => (v < 0 ? '−$' : '$') + Math.round(Math.abs(v)).toLocaleString('en-US');
  const ch = t.change;
  const colW = (W - 2 * P) / Math.max(1, t.m.length - 1);
  return (
    <figure className="spark">
      <figcaption><strong>{t.name}</strong><span>{t.total} · {ch == null ? '' : Math.abs(ch) < 0.5 ? 'flat, last 3 vs. first 3 months' : (ch >= 0 ? '+' : '−') + Math.abs(ch).toFixed(1) + '% last 3 vs. first 3 months'}</span></figcaption>
      <div {...boxProps}>
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={`${t.name}, monthly, from ${money(lo)} to ${money(hi)}`}>
          <polyline points={pts.map((p) => p.join(',')).join(' ')} fill="none" stroke="#2C4689" strokeWidth="1.75" vectorEffect="non-scaling-stroke" />
          <circle cx={pts[peak][0]} cy={pts[peak][1]} r="3" fill="#2C4689" />
          {at != null ? <><line x1={pts[at][0]} x2={pts[at][0]} y1={0} y2={H} stroke="#C5CBD6" strokeWidth="1" vectorEffect="non-scaling-stroke" /><circle cx={pts[at][0]} cy={pts[at][1]} r="3.5" fill="#FFFFFF" stroke="#2C4689" strokeWidth="1.75" vectorEffect="non-scaling-stroke" /></> : null}
          {t.m.map((v, i) => {
            const tp = tipFor((t.months[i] || 'Month ' + (i + 1)) + ' · ' + t.name, [['Amount', money(v)], avg ? ['vs. the monthly average', (v >= avg ? '+' : '−') + Math.abs((v / avg - 1) * 100).toFixed(0) + '%'] : null]);
            return <rect key={i} x={Math.max(0, pts[i][0] - colW / 2)} y={0} width={colW} height={H} fill="transparent" {...tp} onPointerEnter={(e) => { tp.onPointerEnter(e); setAt(i); }} onPointerLeave={() => { tp.onPointerLeave(); setAt(null); }} />;
          })}
        </svg>
        {tipEl}
      </div>
      <div className="spark-ax"><span>{t.months[0]}</span><span>high {money(hi)}{t.months[peak] ? ' in ' + t.months[peak] : ''}</span><span>{t.months[t.months.length - 1]}</span></div>
    </figure>
  );
}

function Noted({ name, refs, notes }) {
  if (!refs || !refs.length) return name;
  // Glue the last word to the markers so a marker never wraps onto a line by itself.
  const str = String(name), cut = str.lastIndexOf(' ');
  const head = cut > 0 ? str.slice(0, cut + 1) : '', tail = cut > 0 ? str.slice(cut + 1) : str;
  return <span className="mix-flagged" id={'row-' + lookSlug(name)}><Look size={17} title={refs.map((n) => (notes && notes[n - 1] && notes[n - 1].text) || 'See note ' + n + ' below the table.').join(' ')} />{head}<span style={{ whiteSpace: 'nowrap' }}>{tail}<span className="mix-refs">{refs.map((n) => <b key={n} aria-label={'see note ' + n}>{n}</b>)}</span></span></span>;
}
const FLAG_SVG = <svg viewBox="0 0 16 16" width="10" height="10" aria-hidden="true"><path d="M3.5 14.5V2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /><path d="M3.5 2.6h8.2l-1.9 3 1.9 3H3.5" fill="currentColor" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" /></svg>;
// Closer Look: every flag in the report in one place, near the top. Tap one to jump to its figure or line.
const flagKey = (x) => 'f-' + lookSlug(x.t || x.w.slice(0, 40));
function CloserLook({ items, onAsk, counts, onComment }) {
  const [all, setAll] = useState(false);
  if (!items.length) return null;
  const go = (to) => {
    const el = to && document.getElementById(to);
    if (!el) return;
    // Scroll to the figure or line, then light it up (the whole row for a table line) with a "Flagged" tag for a moment.
    const show = () => {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      const cell = el.closest('[role=rowheader], [role=cell]');
      const row = cell && cell.parentElement;
      const els = row && row.getAttribute('role') === 'row' ? [...row.children] : [el];
      document.querySelectorAll('.look-hit').forEach((n) => n.classList.remove('look-hit', 'look-hit-tag', 'look-hit-l', 'look-hit-r', 'look-hit-m'));
      void el.offsetWidth;
      els.forEach((n, i) => { n.classList.add('look-hit'); if (els.length > 1) n.classList.add(i === 0 ? 'look-hit-l' : i === els.length - 1 ? 'look-hit-r' : 'look-hit-m'); if (!i) n.classList.add('look-hit-tag'); });
      clearTimeout(window.__lookHit); window.__lookHit = setTimeout(() => els.forEach((n) => n.classList.remove('look-hit', 'look-hit-tag', 'look-hit-l', 'look-hit-r', 'look-hit-m')), 3200);
    };
    // A figure folded away (More detail, More figures) opens first.
    if (el.closest('[hidden]')) { window.dispatchEvent(new CustomEvent('perdoor:reveal', { detail: to })); setTimeout(show, 80); } else show();
  };
  const list = all ? items : items.slice(0, 6);
  return (
    <section id="closer-look" className="xr-sec cl-panel" aria-label="Closer Look">
      <div className="cl-head"><span className="cl-ic">{FLAG_SVG}</span><h2>Closer Look</h2><span className="cl-n">{items.length} {items.length === 1 ? 'thing' : 'things'} to check</span></div>
      <ol className="cl-list">
        {list.map((x, i) => (
          <li key={i}>
            <span className="cl-txt">{x.t ? <b>{x.t}</b> : null}<span>{dropLead(x.t, x.w)}{x.p ? <span className="src-page">p. {x.p}</span> : null}</span></span>
            <span className="cl-acts no-print">
              {x.to ? <button type="button" className="cl-go" onClick={() => go(x.to)}>Show</button> : null}
              {onAsk ? <button type="button" className="cl-go" onClick={() => onAsk('Tell me more about this: ' + (x.t ? x.t + ': ' : '') + x.w)}><Chat size={13} />Ask</button> : null}
              {onComment ? <button type="button" className={'cl-go' + (counts && counts[flagKey(x)] ? ' cl-has' : '')} onClick={() => onComment({ key: flagKey(x), label: x.t || x.w.slice(0, 60) })}>{counts && counts[flagKey(x)] ? 'Discuss · ' + counts[flagKey(x)] : 'Discuss'}</button> : null}
            </span>
          </li>
        ))}
      </ol>
      {items.length > 6 ? <button type="button" className="textlink cl-more no-print" onClick={() => setAll(!all)}>{all ? 'Show fewer' : 'Show all ' + items.length}</button> : null}
    </section>
  );
}
function NoteList({ notes }) {
  return notes && notes.length ? <ol className="mix-notes">{notes.map((n, k) => <li key={k}><b>{k + 1}</b><span>{n.text}</span></li>)}</ol> : null;
}

function Flags({ items, onAsk, flag }) {
  if (!items.length) return null;
  return (
    <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column' }}>
      {items.map((f, i) => (
        <li key={i} className={'flag-li' + (f.tag ? ' has-tag' : '')} style={{ display: 'flex', gap: 12, alignItems: 'flex-start', padding: '12px 0', borderTop: i ? '1px solid var(--line)' : 'none', breakInside: 'avoid' }}>
          {f.tag ? <span className="flag-tag" style={{ flex: '0 0 100px', boxSizing: 'border-box', whiteSpace: 'nowrap', textAlign: 'center', marginTop: 1, padding: '2px 8px', borderRadius: 6, fontSize: 11, fontWeight: 700, letterSpacing: '0.06em', background: f.tone === 'info' ? '#E8EEFB' : 'var(--warn-tag-bg)', color: f.tone === 'info' ? 'var(--navy)' : 'var(--warn-tag-fg)' }}>{f.tag}</span>
            : flag ? <span className="flag-mark" aria-hidden="true"><svg viewBox="0 0 16 16" width="10" height="10"><path d="M3.5 14.5V2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /><path d="M3.5 2.6h8.2l-1.9 3 1.9 3H3.5" fill="currentColor" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" /></svg></span> : <span aria-hidden="true" style={{ flex: '0 0 8px', width: 8, height: 8, marginTop: 7, borderRadius: 99, background: 'var(--navy)' }} />}
          <span className="flag-txt" style={{ fontSize: 15, lineHeight: 1.55, color: 'var(--body)' }}>{f.text}{f.page ? <span className="src-page" title={'From page ' + f.page + ' of the document'}>p. {f.page}</span> : null}</span>
          {onAsk && typeof f.text === 'string' ? <button type="button" className="flag-ask no-print" onClick={() => onAsk(flag ? 'Tell me more about this: ' + f.text : f.text)} aria-label={'Ask: ' + f.text}><Chat size={14} />Ask</button> : null}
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
// The pen on the floating button: a small box to write a note without leaving your place. It lands in Notes.
function QuickNote({ onSave, onClose }) {
  const [t, setT] = useState('');
  const [done, setDone] = useState(false);
  const save = (e) => { e.preventDefault(); if (!t.trim()) return; onSave(t); setDone(true); };
  return (
    <form className="fab-note" onSubmit={save} onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }} aria-label="Write a note">
      <div className="fab-note-h"><strong>Note on this report</strong><button type="button" aria-label="Close" onClick={onClose}>×</button></div>
      <textarea autoFocus value={t} onChange={(e) => setT(e.target.value)} placeholder="Write a note…" rows={4} maxLength={4000} />
      <div className="fab-note-f"><span>Shows under Notes at the end of the report.</span><button type="submit" className="btn btn-primary" disabled={!t.trim()}>Save</button></div>
    </form>
  );
}
const locHref = (a) => { const zip = (String(a).match(/\b(\d{5})(?:-\d{4})?\b(?!.*\b\d{5}\b)/) || [])[1] || ''; const street = String(a).split(',')[0].trim(); return '/location-xray?street=' + encodeURIComponent(street) + '&zip=' + zip; };
// The location map, with a Rings | Drive times switch when drive times are available.
// Two maps: the drive-time areas (shown before the drive-time numbers), and the rings with nearby places.
function DriveMap({ view, hotArea, onArea }) {
  const dv = view.drive;
  return (
    <>
      <LocMap point={view.point} groups={(view.near || []).filter((g) => g.key === 'employers')} base={view.maps && view.maps.drive} drive={{ mi: dv.mi, areas: dv.areas }} areaInfo={infoBy(dv, dv.areas.map((a) => a.min), INFO_ROWS)} hotArea={hotArea} />
      <div className="loc-legend">
        <span><i style={{ background: '#0F172A' }} />Property</span>
        {dv.areas.map((a) => <span key={a.min} className={'loc-key' + (hotArea === a.min ? ' on' : '')} onMouseEnter={() => onArea && onArea(a.min)} onMouseLeave={() => onArea && onArea(null)}><i className="sq" style={{ background: DRIVE_COLORS[a.min], opacity: a.min <= 10 ? 0.6 : a.min <= 15 ? 0.42 : 0.28 }} />{a.min} min drive</span>)}
      </div>
      <ChartSrc>Drive-time areas from Geoapify (OpenStreetMap roads, no traffic){view.maps && view.maps.drive ? ' over a base map © Mapbox, © OpenStreetMap' : ''}.</ChartSrc>
    </>
  );
}

// Hover data for the maps: the same rows as the tables, by ring or by drive time.
const infoBy = (tbl, keys, pick) => { if (!tbl || !tbl.rows) return null; const o = {}; keys.forEach((k, i) => { o[k] = tbl.rows.filter((r) => pick.test(String(r[0]))).map((r) => [r[0], r[i + 1]]); }); return o; };
const INFO_ROWS = /^(Population|Households|Median household income|Renter|Median gross rent|Jobs)/;

function LocView({ view, hot, onHot, hotGroup, onGroup, hotRing }) {
  return (
    <>
      <LocMap point={view.point} groups={view.near} base={view.maps && view.maps.rings} hot={hot} onHot={onHot} hotGroup={hotGroup} hotRing={hotRing} ringInfo={infoBy(view.demo, [1, 3, 5], INFO_ROWS)} />
      <div className="loc-legend">
        <span><i style={{ background: '#0F172A' }} />Property</span>
        {(view.near || []).map((g) => <span key={g.key} className={'loc-key' + (hotGroup === g.key ? ' on' : '')} onMouseEnter={() => onGroup && onGroup(g.key)} onMouseLeave={() => onGroup && onGroup(null)}><i style={{ background: PLACE_COLORS[g.key] }} />{g.label}</span>)}
      </div>
      <ChartSrc>Rings of 1, 3 and 5 miles drawn to scale from the address{view.maps && view.maps.rings ? ' over a base map © Mapbox, © OpenStreetMap' : ''}. Places from OpenStreetMap; numbers match the list below. Where dots would overlap they’re spread apart, with a line to the true spot.</ChartSrc>
    </>
  );
}

// Units, in the facts line: "120 units · edit", or "Add units" when the document has none.
// OM: "Add a price" on an unpriced OM, or "Try your price"; the figures and flags recalculate at that price.
function PriceEdit({ value, asking, onChange }) {
  const [edit, setEdit] = useState(false);
  const [v, setV] = useState(value ? String(value) : '');
  const done = (e) => { if (e) e.preventDefault(); const n = Number(String(v).replace(/[^\d.]/g, '')); onChange(n > 0 ? Math.round(n) : 0); setEdit(false); };
  if (edit) return <form className="price-inline no-print" onSubmit={done}><span>$</span><input className="field" autoFocus inputMode="numeric" aria-label="Your price" placeholder={asking ? String(Math.round(asking)) : '24000000'} value={v} maxLength={12} onChange={(e) => setV(e.target.value.replace(/[^\d,]/g, ''))} /><button type="submit" className="btn btn-primary">Apply</button><button type="button" className="textlink" onClick={() => setEdit(false)}>Cancel</button></form>;
  return <span className="price-inline no-print">{value ? <>Showing your price of {'$' + Number(value).toLocaleString('en-US')}{asking ? ' (asking ' + '$' + Math.round(asking).toLocaleString('en-US') + ')' : ''} · <button type="button" className="textlink" onClick={() => setEdit(true)}>Change</button> · <button type="button" className="textlink" onClick={() => { setV(''); onChange(0); }}>{asking ? 'Back to asking price' : 'Remove'}</button></> : <button type="button" className="textlink" onClick={() => setEdit(true)}>{asking ? 'Try your price' : 'Add a price'}</button>}</span>;
}

function UnitsEdit({ value, onChange, first, note }) {
  const [edit, setEdit] = useState(false);
  const has = Number(value) > 0;
  const sep = first ? '' : ' · ';
  if (edit) return <span className="units-inline">{sep}<input className="field" autoFocus inputMode="numeric" aria-label="Number of units" placeholder="120" value={value} maxLength={6} onChange={(e) => onChange(e.target.value.replace(/[^0-9]/g, ''))} onKeyDown={(e) => { if (e.key === 'Enter') setEdit(false); }} /> units <button type="button" className="textlink no-print" onClick={() => setEdit(false)}>Done</button></span>;
  return <span className="units-inline no-print">{sep}<button type="button" className="textlink" title={note} onClick={() => setEdit(true)}>{has ? 'Edit units' : 'Add units'}</button>{has ? null : <span className="units-note no-print"> for per-door figures</span>}</span>;
}

// OM: the offering terms and the broker contacts, together in one short block at the end.
function OfferBlock({ x }) {
  const Rows = ({ rows }) => <dl className="ex-dl">{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>;
  if (!x.terms.length && !x.contacts.length) return null;
  return (
    <Section title="Offering and contacts" note="As listed in the OM." keep>
      <div className="ex-two offer-two">
        {x.terms.length ? <Rows rows={x.terms} /> : null}
        {x.contacts.length ? <ul className="ex-contacts">{x.contacts.map((c, i) => (
          <li key={i}>
            <strong>{c.name}</strong>
            {c.title || c.firm || x.firm ? <span>{[c.title, c.firm || x.firm].filter(Boolean).join(', ')}</span> : null}
            {c.phone ? <a href={'tel:' + c.phone.replace(/[^\d+]/g, '')}>{c.phone}</a> : null}
            {c.email ? <a href={'mailto:' + c.email}>{c.email}</a> : null}
          </li>
        ))}</ul> : null}
      </div>
    </Section>
  );
}

function FactsText({ text, address }) {
  const i = address ? text.indexOf(address) : -1;
  if (i < 0) return text;
  const href = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(address);
  return <>{text.slice(0, i)}<a className="xr-map" href={href} target="_blank" rel="noopener noreferrer" title="Open in Google Maps">{address}<svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 21s-7-6.2-7-12a7 7 0 0 1 14 0c0 5.8-7 12-7 12z" /><circle cx="12" cy="9" r="2.5" /></svg><span className="sr-only"> (opens map in a new tab)</span></a>{text.slice(i + address.length)}</>;
}

export default function Results({ pageName, deal, embedded, view: givenView, opts: optsIn = DEFAULT_OPTIONS, onOpts, raw: givenRaw, sample, shared, onAgain, truncated, uwInit, onAsk, mine, canForward, dealUnits, unitsFrom, onUnitsChange, onRunUpdate, savedAtInit, runAt, cases, onSaveCopy, getFiles, attach, chatFor, sharedAsk, notes: givenNotes, room: sharedRoom }) {
  // Sections are no longer customized: every report shows them all. Only the names and the T12 basis carry over.
  const opts = { ...DEFAULT_OPTIONS, t12Basis: optsIn.t12Basis || 't12', preparedBy: optsIn.preparedBy || '', preparedFor: optsIn.preparedFor || '', myPrice: Number(optsIn.myPrice) > 0 ? Number(optsIn.myPrice) : 0 };
  const [, setNotesTick] = useState(0);
  useEffect(() => (chatFor ? onNotes(() => setNotesTick((n) => n + 1)) : undefined), [chatFor ? 1 : 0]);
  const noteKey = chatFor ? chatFor() : null;
  useEffect(() => { if (noteKey && !(shared && !mine)) markSeen(noteKey); }, [noteKey]);
  // Saved reports show the doc tracker; the run date, price and names move into it.
  // A sample report hides the site header: the Home button in the report's own top bar is the way back.
  useEffect(() => { if (!sample || embedded) return undefined; document.documentElement.classList.add('is-sample'); return () => document.documentElement.classList.remove('is-sample'); }, [sample, embedded]);
  const tracked = !embedded && !sample && !!chatFor && !(shared && !mine) && !!dealOf(chatFor());
  const notes = noteKey ? notesOf(noteKey) : givenNotes || [];
  const [chatId, setChatId] = useState(null);
  const [firstQ, setFirstQ] = useState(null);
  // Review together: the owner's room is kept with the saved report; people who open a shared link get it from the link.
  const [ownRoom, setOwnRoom] = useState(() => (noteKey ? (findRecent(noteKey) || {}).room || null : null));
  const activeRoom = GROUP_CHAT ? sharedRoom || ownRoom : null;
  const roomOpenRef = useRef(true);
  // The workroom: live feed and who's here, shared by the panel, the flags and the header.
  const roomFeed = useRoom(embedded ? null : activeRoom, roomOpenRef.current);
  const roomHere = useHere(embedded ? null : activeRoom);
  const wide = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(min-width: 1200px)').matches : true;
  const [roomOpen, setRoomOpen] = useState(wide);
  roomOpenRef.current = roomOpen;
  const [roomFocus, setRoomFocus] = useState(null);
  // Invite in the group chat opens this report's Share panel; on a shared link without it, the chat copies the page link.
  const [inviteKey, setInviteKey] = useState(0);
  const inviteFn = () => { if (shared && !mine && !canForward) return false; window.scrollTo({ top: 0, behavior: 'smooth' }); setInviteKey((k) => k + 1); return true; };
  const flagCounts = {}; roomFeed.items.forEach((x) => { if (x.on) flagCounts[x.on] = (flagCounts[x.on] || 0) + 1; });
  const openRoomOn = (f) => { if (f && f.jump) { const el = document.getElementById('closer-look'); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); } setRoomFocus(f && !f.jump ? f : f ? { key: f.key, label: f.label } : null); setRoomOpen(true); };
  useEffect(() => {
    const docked = !embedded && activeRoom && roomOpen && wide;
    document.body.classList.toggle('room-docked', !!docked);
    return () => document.body.classList.remove('room-docked');
  }, [embedded, !!activeRoom, roomOpen]);
  const getRoom = GROUP_CHAT && noteKey && !sample && !(shared && !mine) ? async () => { const e = findRecent(noteKey); if (e && e.room) { setOwnRoom(e.room); return e.room; } const r = await newRoom(); updateRecent(noteKey, { room: r }); setOwnRoom(r); return r; } : null;
  const openChat = sharedAsk ? (q) => { setFirstQ(typeof q === 'string' ? q : null); setChatId('shared'); } : chatFor ? (q) => { const id = chatFor(); if (id) { setFirstQ(typeof q === 'string' ? q : null); setChatId(id); } } : null;
  const askSolo = openChat && !sample && !embedded ? openChat : null;
  const [noteOpen, setNoteOpen] = useState(false);
  // With the group chat open, every Ask goes to Ask perdoor in the chat, so the answer is shared.
  const inRoom = !embedded && !!activeRoom && roomOpen;
  const [roomDraft, setRoomDraft] = useState(null);
  const askHere = inRoom ? (q) => { setRoomDraft({ text: typeof q === 'string' ? q : '', k: Date.now() }); setRoomOpen(true); } : askSolo;
  const [custom, setCustom] = useState(false);
  const [hotN, setHotN] = useState(null);
  // Location maps: a hovered category, ring (miles) or drive-time area (minutes) lights up on the map.
  const [hotGroup, setHotGroup] = useState(null);
  const [hotRing, setHotRing] = useState(null);
  const [hotArea, setHotArea] = useState(null);
  const colHover = (set) => ({ onMouseOver: (e) => { const th = e.target.closest && e.target.closest('[role="columnheader"]'); if (!th) return; const i = Array.prototype.indexOf.call(th.parentElement.children, th); const n = parseFloat(th.textContent); set(Number.isFinite(n) && i > 0 ? n : null); }, onMouseLeave: () => set(null) });
  const [adding, setAdding] = useState(false);
  const { tipFor: indTip, boxProps: indBox, tipEl: indEl } = useTip(); // the nearby place under the pointer, on the map or in the list
  const [uwOpen, setUwOpen] = useState(!!(uwInit && !uwInit.t12));
  const [askOpen, setAskOpen] = useState(false);
  const [askSeen, setAskSeen] = useState(false);
  // T12: shown as reported. Your own underwriting of it happens in the spreadsheet (the Excel download keeps those formulas).
  const [mode, setMode] = useState('rep');
  const capOpen = mode === 'uw';
  const [repCapOpen, setRepCapOpen] = useState(false);
  const [t12uw, setT12uw] = useState(() => (uwInit && uwInit.t12 ? { ...t12UwDefaults(), ...uwInit.t12 } : t12UwDefaults()));
  const [capRange, setCapRange] = useState({ lo: 5, hi: 7, step: 0.5 });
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
  // OM: a price you enter (for an unpriced OM, or to test your own number) replaces the asking price in every figure.
  const myPrice = givenRaw && givenRaw.type === 'om' ? opts.myPrice : 0;
  const raw = useMemo(() => {
    let r = givenRaw;
    if (needUnits) {
      const n = Number(unitsIn);
      const same = unitsBy === 'derived' && n === Number(gp.units);
      const prop = { ...gp, units: n > 0 ? n : null, units_by: n > 0 ? (same ? 'derived' : 'you') : undefined };
      r = { ...r, data: { ...r.data, property: prop } };
    }
    // A saved report may already carry an entered price: start from the OM's own asking price.
    if (r && r.type === 'om' && r.data && r.data.price_by === 'you') { const { price_by, broker_price, ...rest } = r.data; r = { ...r, data: { ...rest, asking_price: broker_price ?? null } }; }
    if (myPrice > 0) r = { ...r, data: { ...r.data, asking_price: myPrice, price_by: 'you', broker_price: r.data.asking_price } };
    return r;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [givenRaw, needUnits, unitsIn, myPrice]);
  const omAsking = givenRaw && givenRaw.type === 'om' && givenRaw.data ? (givenRaw.data.price_by === 'you' ? givenRaw.data.broker_price : givenRaw.data.asking_price) : null;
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
  // Keep the number of Closer Look flags with the saved report, for the badge on its card.
  const lookList = lookItems(rawView), lookSig = JSON.stringify(lookList);
  // Fix the pin (Location reports you own): click the building on the aerial; the report re-runs from that spot,
  // replaces this saved report, and every report of the property remembers the spot for next time.
  const [fixing, setFixing] = useState(false);
  const pinInput = raw && raw.type === 'location' && raw.data && raw.data.input;
  const canFixPin = !embedded && !sample && !(shared && !mine) && !!chatFor && !!pinInput && !!(view.maps && view.maps.site) && !!view.point;
  const savePin = async (at) => {
    const out = await runXray({ street: pinInput.street, zip: pinInput.zip, at, repin: true }, null, 'location');
    keepPin(pinInput.street, pinInput.zip, at);
    const url = await makeShareUrl('location', out.data, opts);
    const cur = findRecentT(chatFor());
    if (!cur) throw new Error('This report isn’t saved in this browser, so the pin can’t be updated here.');
    updateRecent(cur.id, { url });
    const d = dealOf(cur.id);
    (d ? d.all : [cur]).forEach((x) => updateRecent(x.id, { pin: at }));
    if (out.data.maps && out.data.maps.site) putThumb(cur.id, { src: String(out.data.maps.site).replace(/\/\d+x\d+@2x\?/, '/240x180@2x?'), kind: 'aerial' });
    const fresh = findRecentT(cur.id);
    window.location.assign(openHref(fresh || cur));
  };
  // Rename: the saved report's name (shown on its card and here). The document's own name stays in shared links.
  const canRename = !!noteKey && !embedded && !sample && !(shared && !mine);
  const [nm, setNm] = useState(() => (canRename && (findRecent(noteKey) || {}).name) || '');
  const [renaming, setRenaming] = useState(false);
  // A Location X-Ray's site aerial becomes the property's picture when it has no OM cover (a small version of the same image).
  useEffect(() => {
    if (embedded || view.kind !== 'location' || !chatFor || !view.maps || !view.maps.site) return;
    const e = findRecentT(chatFor());
    if (e && e.id) putThumb(e.id, { src: String(view.maps.site).replace(/\/\d+x\d+@2x\?/, '/240x180@2x?'), kind: 'aerial' });
  }, [view.kind, view.maps && view.maps.site, chatFor ? chatFor() : '', !!(chatFor && findRecentT(chatFor()))]);
  // A Location X-Ray in a property is titled with the property's name, so the address isn't printed twice.
  const dealName = view.kind === 'location' && chatFor && !embedded ? ((dealOf(chatFor()) || {}).lead || {}).name : '';
  const shownName = (canRename && nm) || (dealName && dealName !== view.name ? dealName : '') || view.name;
  const saveName = (e) => { if (e) e.preventDefault(); const v = String(nm || '').trim().slice(0, 80) || view.name; setNm(v); updateRecent(noteKey, { name: v }); setRenaming(false); };
  // "p. 12" next to a figure opens the original PDF at that page, when this browser still has the file.
  const [srcPdf, setSrcPdf] = useState(null);
  const [srcFile, setSrcFile] = useState(null); // the original file, any type, when this browser still has it
  // A property with several original files: the link opens a window to pick which to download.
  const [origOpen, setOrigOpen] = useState(false);
  const origDeal = !embedded && !sample && chatFor ? dealOf(chatFor()) : null;
  const nOrig = filesOf(origDeal).length;
  // "Original file": a PDF opens in a new tab; Excel or CSV downloads.
  const openOriginal = () => {
    if (!srcFile) return;
    const url = URL.createObjectURL(srcFile.blob);
    if (/pdf/i.test(srcFile.type || srcFile.name || '')) window.open(url, '_blank', 'noopener');
    else { const a = document.createElement('a'); a.href = url; a.download = srcFile.name || 'original'; document.body.appendChild(a); a.click(); a.remove(); }
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  };
  useEffect(() => {
    let on = true;
    const e = noteKey && !sample && !embedded ? findRecent(noteKey) : null;
    if (!e || !e.fk) return undefined;
    getFile(e.fk).then((f) => { if (!on || !f || !f.blob) return; setSrcFile(f); if (/pdf/i.test(f.type || f.name || '')) setSrcPdf(f); }).catch(() => {});
    return () => { on = false; };
  }, [noteKey]);
  const openSrc = (ev) => {
    const t = ev.target.closest && ev.target.closest('.src-page');
    if (!t || !srcPdf) return;
    const m = /(\d+)/.exec(t.textContent || ''); if (!m) return;
    ev.preventDefault();
    const url = URL.createObjectURL(srcPdf.blob);
    window.open(url + '#page=' + m[1], '_blank', 'noopener');
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  };
  // What "Search anything" on the home page looks through, and the OM's offer date for its badge.
  const sInfo = !sample && !embedded ? searchInfo(rawView) : null, sSig = sInfo ? JSON.stringify(sInfo) : '';
  useEffect(() => { if (!noteKey || !sInfo) return; const e = findRecent(noteKey); if (e && JSON.stringify({ sx: e.sx, due: e.due == null ? null : e.due }) !== sSig) updateRecent(noteKey, sInfo); }, [noteKey, sSig]);
  useEffect(() => { if (!noteKey || sample || embedded) return; const e = findRecent(noteKey); if (e && (e.looks !== lookList.length || JSON.stringify(e.lookList || []) !== lookSig)) updateRecent(noteKey, { looks: lookList.length, lookList }); }, [noteKey, lookSig]);
  const [link, setLink] = useState(null);
  const artRef = useRef(null);
  const toolsRef = useRef(null);
  const dhSlot = useDhSlot();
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
  const showUw = !!(uw && uwOpen);
  const capOn = capOpen && raw && raw.type === 't12';
  const repCapOn = !capOpen && repCapOpen && raw && raw.type === 't12';
  const shareUw = showUw ? uw : capOn ? { t12: t12uw } : undefined;
  const optKey = JSON.stringify(opts) + JSON.stringify(shareUw || null) + (repCapOn ? 'c' : '') + JSON.stringify(notes);
  useEffect(() => {
    let off = false;
    if (sample) { setLink('https://perdoor.com' + tool.path + '?sample=1'); return undefined; }
    if (!raw) { setLink('https://perdoor.com' + tool.path); return undefined; }
    setLink(null);
    makeShareUrl(raw.type, raw.data, opts, shareUw, notes).then((u) => { if (!off) setLink(u); }).catch(() => { if (!off) setLink('https://perdoor.com' + tool.path); });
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
  // The report's own run date, written out, so a printed or downloaded copy carries the real date.
  const full = (t) => new Date(t).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
  const stamp = (t) => (new Date(t).toDateString() === new Date().toDateString() ? 'today ' : new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) + ', ') + new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  const runNote = runAt && savedAt && Math.abs(savedAt - runAt) > 60000 ? ' · Run ' + stamp(runAt) : '';
  const savedNote = saveState === 'saving' ? 'Saving…' : saveState === 'saved' ? 'Saved to Your properties · ' + savedWhen + runNote : '';
  const csvRows = view.csv.slice(0, -3).concat(showUw ? [[], ...uwCsv(raw.data, uw)] : [], capOn ? [[], ...t12UwCsv(raw.data, t12uw, capRange)] : repCapOn ? [[], ...capCsv(capGridRows(raw.data, capRange))] : [], loanOpen && rawView.kind === 't12' ? [[], ...loanCsv(loanCalc(loanNoi, rawView.units, loan, loanRates), loan, loanLabel, loanRates)] : [], view.csv.slice(-3));
  // In a combined report the names go on the cover only, not on each report inside it.
  const preparedLine = embedded ? '' : [opts.preparedFor ? 'Prepared for ' + opts.preparedFor : '', opts.preparedBy ? 'Prepared by ' + opts.preparedBy : ''].filter(Boolean).join(' · ');
  const savePdfNow = async () => { setPdfBusy(true); try { await savePdf(artRef.current, 'perdoor-' + slug(tool.name) + '-' + slug(view.name) + '.pdf'); } catch (e) { window.print(); } setPdfBusy(false); };
  const saveXlsxNow = async () => {
    try {
      const { downloadXlsx } = await import('../lib/xlsx.js');
      const lx = loanOpen && rawView.kind === 't12' ? loanCalc(loanNoi, rawView.units, loan, loanRates) : null;
      const lg = lx ? loanGrid(loanNoi, rawView.units, loan, loanRates) : null;
      const extras = {
        uw: showUw ? { r: Number(uw.r) || 0, v: Number(uw.v) || 0, o: Number(uw.o) || 0, e: Number(uw.e) || 0, c: Number(uw.c) || 0, units: (raw.data.property || {}).units } : null,
        exec: view.kind === 'om' && opts.summary !== false ? view.exec : null,
        model: raw && raw.data && view.kind !== 'location' ? modelInputs([{ type: raw.type, data: raw.data }]) : null,
        // T12: the Excel download keeps an editable underwriting section (formulas) for working in the spreadsheet.
        t12uw: raw && raw.type === 't12' ? t12UwXlsx(raw.data, capOn ? t12uw : t12UwDefaults(), capRange) : null,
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
      {openChat && !sample && !inRoom && !(askSolo && !chatId) ? <button type="button" className="btn btn-ghost tool-btn" aria-label="Ask about this report" onClick={() => openChat()}><Chat size={17} /><span className="tool-lab">Ask</span></button> : null}
      <DownloadMenu onPdf={savePdfNow} onXlsx={saveXlsxNow} onPrint={() => window.print()} onCopy={raw && raw.data && view.kind !== 'location' ? () => copyText(inputsTsv([{ type: raw.type, data: raw.data }])) : null} busy={pdfBusy} />
      {shared && !mine && !canForward ? null : <Share openKey={inviteKey} onRoom={() => setRoomOpen(true)} align="right" title={view.title + ' · ' + view.name} text={view.title + ': ' + view.share} url={link} getFiles={sample || shared && !mine ? null : getFiles} carry={attach ? '~a' + attach.id + '.' + attach.k : ''} askable={!sample && !!raw} getRoom={embedded ? null : getRoom} carryRoom={GROUP_CHAT && sharedRoom ? roomTag(sharedRoom) : ''} note={sample || !raw ? '' : 'Anyone with this link can see this summary. Your file is never included, and the summary is encrypted so perdoor can’t read it.'} />}
    </div>
  );
  const prop = propInfo({ entryKey: !embedded && !sample && chatFor ? chatFor() : null, address: view.address, facts: view.facts, units: dealUnits });
  const { built, note: footNote } = splitFacts(stripProp(view.facts, prop.address, view.address));
  const factsRest = '';
  return (
    <article ref={artRef} onClick={openSrc} className={'xr-result' + (embedded ? ' xr-embedded' : '') + (srcPdf ? ' src-live' : '')} style={{ display: 'flex', flexDirection: 'column', gap: 28 }}>
      {embedded ? null : <PrintHeader title={view.title} />}
      {embedded ? null : <div className="xr-topbar no-print"><span className="xr-topleft">{shared && !mine ? <span className="xr-shared-tag">Shared with you</span> : <button type="button" className="xr-back" onClick={() => navigate('/')}><Back size={20} />{sample || !hasProps() ? 'Home' : 'Your properties'}</button>}{savedNote ? <span className={'uw-saved xr-saved' + (saveState === 'saving' ? ' busy' : '')} aria-live="polite" title="Saved in this browser. Find it on the home page under Your properties.">{saveState === 'saving' ? 'Saving…' : <span>Saved<span className="xr-saved-long"> · {savedWhen}</span></span>}</span> : null}</span><div ref={toolsRef} className="xr-tools-slot">{dhSlot ? null : tools(false)}</div></div>}
      {!embedded && dhSlot ? createPortal(tools(false), dhSlot) : null}
      {shared && !mine && attach ? <div role="note" className="no-print" style={{ padding: '10px 14px', borderRadius: 8, background: 'var(--navy-soft)', fontSize: 14, color: 'var(--navy)' }}><strong>Original files attached.</strong> The sender included the source documents with this report.</div> : null}
      {!embedded && !sample && chatFor && !(shared && !mine) ? <DealTrack entryKey={chatFor} address={view.address} notes={notes.length} meta={<>{runAt && !sample ? <span className="xr-dates">{cases && cases.list.length > 1 && capOpen ? <b className="xr-case-now">{cases.current}</b> : null}{srcFile || nOrig > 1 ? <span className="no-print"><button type="button" className="textlink xr-orig" onClick={nOrig > 1 ? () => setOrigOpen(true) : openOriginal} title={nOrig > 1 ? 'See and download this property\'s original files (kept in this browser)' : 'Open ' + (srcFile.name || 'the original file') + ' (kept in this browser)'}><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M7 3h7l5 5v13H7z" /><path d="M14 3v5h5" /></svg>{nOrig > 1 ? 'Original files · ' + nOrig : 'Original file'}</button></span> : null}{ADD_FILES && deal && !embedded ? <> · <button type="button" className="textlink xr-locl no-print" onClick={() => setAdding(!adding)}>Add files to this property</button></> : null}</span> : null}<span className="dtrack-meta-acts">{givenRaw && givenRaw.type === 'om' && onOpts && !embedded && !(shared && !mine) ? <PriceEdit value={myPrice} asking={omAsking} onChange={(n) => onOpts({ ...optsIn, myPrice: n })} /> : null}{onOpts && !embedded && !sample && !(shared && !mine) ? <PreparedEdit by={opts.preparedBy} forWho={opts.preparedFor} onChange={(v) => onOpts({ ...optsIn, preparedBy: v.by, preparedFor: v.forWho })} /> : preparedLine ? <strong>{preparedLine}</strong> : null}</span></>} /> : null}
      <div className={embedded ? 'xr-headwrap' : 'xr-card' + (tracked ? ' xr-card-flow' : '')}>
      <header className="xr-head" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
          <span className="xr-kind">{view.title}{sample ? ' · Sample' : ''}</span>
          {embedded ? <h2 className="cmb-name">{view.name}</h2> : (renaming ? <form className="xr-rename no-print" onSubmit={saveName}><input className="field" autoFocus value={nm} maxLength={80} onChange={(e) => setNm(e.target.value)} aria-label="Report name" onKeyDown={(e) => { if (e.key === 'Escape') setRenaming(false); }} /><button type="submit" className="btn btn-primary">Save</button><button type="button" className="textlink" onClick={() => setRenaming(false)}>Cancel</button></form> : <h1 className="xr-name" style={{ margin: '4px 0 6px', lineHeight: 1.15, fontSize: 28, fontWeight: 700, letterSpacing: '-0.03em', color: 'var(--ink2)' }}>{shownName}{canRename ? <button type="button" className="xr-rename-go no-print" aria-label="Rename this report" title="Rename" onClick={() => { setNm(shownName); setRenaming(true); }}><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" /></svg></button> : null}</h1>)}
          {embedded ? null : <PropLine className={'xr-prop' + (tracked ? ' print-only' : '')} address={prop.address} units={prop.units} built={built || prop.built} />}
          {factsRest ? <span className="xr-facts-m">{factsRest}</span> : null}
        </div>
        {!embedded && !sample && (activeRoom || getRoom) ? <span className="xr-roomctl no-print">{activeRoom ? <>{roomHere.length ? <span className="xr-here">{roomHere.slice(0, 3).map((n) => <i key={n}>{String(n).trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase()}</i>)}<em>{roomHere.length} here</em></span> : null}{!roomOpen ? <button type="button" className="xr-roombtn" onClick={() => setRoomOpen(true)}>Group chat</button> : null}</> : null}</span> : null}
      </header>
            {factsRest || preparedLine || runAt || (onOpts && !embedded) ? <div className="xr-facts">
        {factsRest || needUnits ? <span>{factsRest ? factsRest : null}{needUnits ? <UnitsEdit value={unitsIn} onChange={setUnitsIn} first={!factsRest} note={Number(unitsIn) > 0 ? (unitsFrom === 'memory' && unitsIn === String(dealUnits) ? 'From your earlier X-Ray of this property.' : unitsBy === 'derived' && Number(unitsIn) === Number(gp.units) ? 'Worked out from the per-unit figures in the T12.' : 'Entered by you.') : 'Not in the document. Add units to see per-door figures.'} /> : null}{view.kind !== 'location' && view.address && /^\s*\d/.test(view.address) && /\b\d{5}\b/.test(view.address) ? <span className="no-print"> · <a className="xr-locl" {...linkProps(sample ? '/location-xray?sample=1' : locHref(view.address))}>See the location</a></span> : null}</span> : null}
        {cases && cases.list.length > 1 && (capOpen || view.kind !== 't12') ? (
          <span className="xr-cases no-print" role="group" aria-label="Underwriting cases for this property">
            <em>Cases</em>
            {cases.list.map((c) => <a key={c.id} href={c.href} className={c.on ? 'on' : ''} aria-current={c.on ? 'true' : undefined} onClick={(e) => { e.preventDefault(); if (!c.on) window.location.assign(c.href); }}>{c.name}</a>)}
          </span>
        ) : null}
        {view.kind === 't12' && raw ? <span className="xr-print-view">{capOpen ? 'Your underwriting' + (cases && cases.list.length > 1 ? ' · ' + cases.current : '') + ' (adjusted from the T12)' : 'As reported in the T12'}</span> : null}
        {tracked ? <span className="print-only">{runAt && !sample ? <span className="xr-dates">{cases && cases.list.length > 1 && capOpen ? <b className="xr-case-now">{cases.current}</b> : null}{srcFile ? <span className="no-print"><button type="button" className="textlink xr-orig" onClick={openOriginal} title={'Open ' + (srcFile.name || 'the original file') + ' (kept in this browser)'}><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M7 3h7l5 5v13H7z" /><path d="M14 3v5h5" /></svg>Original file</button></span> : null}{ADD_FILES && deal && !embedded ? <> · <button type="button" className="textlink xr-locl no-print" onClick={() => setAdding(!adding)}>Add files to this property</button></> : null}</span> : null}</span> : runAt && !sample ? <span className="xr-dates">{cases && cases.list.length > 1 && capOpen ? <b className="xr-case-now">{cases.current}</b> : null}{srcFile ? <span className="no-print"><button type="button" className="textlink xr-orig" onClick={openOriginal} title={'Open ' + (srcFile.name || 'the original file') + ' (kept in this browser)'}><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M7 3h7l5 5v13H7z" /><path d="M14 3v5h5" /></svg>Original file</button></span> : null}{ADD_FILES && deal && !embedded ? <> · <button type="button" className="textlink xr-locl no-print" onClick={() => setAdding(!adding)}>Add files to this property</button></> : null}</span> : null}
        {tracked ? null : givenRaw && givenRaw.type === 'om' && onOpts && !embedded && !(shared && !mine) ? <PriceEdit value={myPrice} asking={omAsking} onChange={(n) => onOpts({ ...optsIn, myPrice: n })} /> : null}
        {tracked ? (preparedLine ? <strong className="print-only">{preparedLine}</strong> : null) : onOpts && !embedded && !sample && !(shared && !mine) ? <PreparedEdit by={opts.preparedBy} forWho={opts.preparedFor} onChange={(v) => onOpts({ ...optsIn, preparedBy: v.by, preparedFor: v.forWho })} /> : preparedLine ? <strong>{preparedLine}</strong> : null}
      </div> : null}
      </div>
      {stuck && !embedded ? <div className="xr-sticky no-print" role="toolbar" aria-label="Report actions">
        <div className="xr-sticky-in"><span className="xr-sticky-name"><small>{view.title}{saveState ? <em className={'xr-sticky-saved' + (saveState === 'saving' ? ' busy' : '')}>{saveState === 'saving' ? ' · Saving…' : ' · Saved'}</em> : null}</small>{view.name}</span>{tools(true)}</div>
      </div> : null}
      {sample ? <div role="note" className="no-print" style={{ padding: '10px 14px', borderRadius: 8, background: 'var(--navy-soft)', fontSize: 14, color: 'var(--navy)' }}><strong>Sample result</strong> for a made-up property. Upload your own file to get yours.</div> : null}
      {truncated ? <div role="note" style={{ padding: '10px 14px', borderRadius: 8, background: 'var(--warn-bg)', border: '1px solid var(--warn-line)', fontSize: 14, color: 'var(--warn-tag-fg)' }}>This file was long, so some detail may be missing. Check the totals against the source.</div> : null}

      {adding && deal ? <AddToDeal have={deal.have()} onDone={deal.onDone} onClose={() => setAdding(false)} /> : null}


      {false && view.kind === 't12' && raw ? (
        <div className="xr-mode no-print" role="tablist" aria-label="View">
          {[['rep', 'As reported', 'The T12 as the file shows it'], ['uw', 'Your underwriting', 'Your adjustments, value and loan']].map(([k, l, sub]) => (
            <button key={k} type="button" role="tab" aria-selected={mode === k} className={mode === k ? 'on' : ''} onClick={() => { if (k === 'uw' && mode !== 'uw' && !Object.keys(t12uw.vals || {}).length && ['t12', 't3', 't1'].includes(basis)) setT12uw({ ...t12uw, start: basis }); setMode(k); }}><strong>{l}</strong><small>{sub}</small></button>
          ))}
        </div>
      ) : null}
      {view.kind === 't12' && raw && view.canAnn && (capOpen || onOpts) ? (() => {
        // One small "Based on" picker. In Your underwriting it sets where your line items start.
        const cur = capOpen ? (t12uw.start || 't12') : basis;
        const pick = (k) => { if (capOpen) setT12uw({ ...t12uw, start: k, vals: {} }); else onOpts({ ...opts, t12Basis: k }); };
        const opt = [['t12', 'T12, trailing 12 months'], ['t3', 'T3, last 3 months annualized'], ['t1', 'T1, last month annualized']].concat(capOpen ? [] : [['cmp', 'Compare all three']]);
        const tip = cur === 'cmp' ? 'Expenses always use the full 12 months.' : cur !== 't12' ? 'Income annualized; expenses use the full 12 months.' : '';
        return (
          <div className="basis-line no-print">
            <label>Based on <select className="field" value={cur} onChange={(e) => pick(e.target.value)}>{opt.map(([k, l]) => <option key={k} value={k}>{l}{topBasis === k ? ' (highest NOI)' : ''}</option>)}</select></label>
            {tip ? <span>{tip}</span> : null}
            {capOpen && Object.keys(t12uw.vals || {}).length ? <span>Changing it starts your line items over.</span> : null}
          </div>
        );
      })() : null}
      {cmp && view.canAnn && !capOpen ? <Section title="Income basis compared"><Table label="Income basis compared" head={cmp.head} firstWidth="1.5fr" rows={cmp.rows.map((r) => ({ cells: r, strong: r[0] === 'Net operating income' }))} /></Section> : null}

      <BottomLine view={view} looks={lookList} />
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
      })() : view.kpis} kind={view.kind} />
      {opts.flags && view.kind !== 'location' ? <CloserLook items={lookList} onAsk={!embedded && activeRoom ? null : askHere} counts={flagCounts} onComment={!embedded && activeRoom ? openRoomOn : null} /> : null}
      {view.checks && view.checks.length ? (
        <div className="xr-checks" role="note" aria-label="Figures to confirm">
          <strong>Figures to confirm</strong>
          <ul>{view.checks.map((c, i) => <li key={i}>{c}</li>)}</ul>
        </div>
      ) : null}

      {!embedded && view.kind === 'om' && opts.summary !== false && view.exec && view.exec.summary ? <Section title="Executive summary"><p className="ex-lead">{view.exec.summary}</p></Section> : null}

      {view.kind === 'om' && <>
        {opts.summary !== false && view.exec ? <ExecSummary x={view.exec} perDoor={opts.perDoor !== false} /> : null}
        {opts.tables && view.compare.length ? <Section title="Pro forma vs. actual" note="Gap is how far the broker’s pro forma is above (+) or below (−) the actual numbers.">
          <Table label="Pro forma vs. actual" head={['Item', 'Broker pro forma', 'Actual', 'Gap']} rows={view.compare.map((r) => ({ cells: [<Noted key="n" name={r.label} refs={r.refs} notes={view.notes} />, r.pf, r.ac, r.gap], strong: r.total }))} />
        </Section> : null}
        {opts.flags && view.questions.length ? <Section title="Questions to ask"><Flags items={view.questions} onAsk={askHere} /></Section> : null}
        {uw && uwOpen ? <Underwrite data={raw.data} value={uw} defaults={uwDef} onChange={setUw} onClose={() => setUwOpen(false)} /> : null}
      </>}

      {view.kind === 'location' && <>
        {view.maps && view.maps.site ? <Section title="Aerials" keep>
          <div className={'loc-aerials' + (view.maps.area10 ? '' : view.maps.area3 ? ' three' : '')}>
            <figure><img src={view.maps.site} alt={'Aerial of ' + (view.address || 'the site')} crossOrigin="anonymous" loading="eager" /><figcaption>The site{canFixPin ? <button type="button" className="fp-open no-print" onClick={() => setFixing(true)}>Pin off? Fix it</button> : null}</figcaption></figure>
            {fixing ? <FixPin site={view.maps.site} point={view.point} onSave={savePin} onClose={() => setFixing(false)} /> : null}
            <figure><img src={view.maps.area} alt="Aerial of the surrounding area" crossOrigin="anonymous" loading="eager" /><figcaption>About 1 mile around</figcaption></figure>
            {view.maps.area3 ? <figure><img src={view.maps.area3} alt="Aerial of about 3 miles around" crossOrigin="anonymous" loading="eager" /><figcaption>About 3 miles around</figcaption></figure> : null}
            {view.maps.area10 ? <figure><img src={view.maps.area10} alt="Aerial of about 10 miles around" crossOrigin="anonymous" loading="eager" /><figcaption>About 10 miles around</figcaption></figure> : null}
          </div>
          {view.maps.metro ? <figure className="loc-metro"><img src={view.maps.metro} alt="Aerial of the metro area" crossOrigin="anonymous" loading="eager" /><figcaption>The metro area, about 100 miles across</figcaption></figure> : null}
          <ChartSrc>Imagery © Mapbox, © OpenStreetMap and imagery partners. The pin marks the address.</ChartSrc>
        </Section> : null}
        <Section title="Demographics" note={'US Census Bureau, American Community Survey ' + view.vint + ' 5-year estimates. Each ring adds up the Census block groups whose center falls inside it. Medians are household-weighted averages of block-group medians.'}>
          <div className="col-hover" {...colHover(setHotRing)}><Table label="Demographics by ring" head={view.demo.head} firstWidth="1.6fr" rows={view.demo.rows.map((r) => ({ cells: r }))} /></div>
        </Section>
        {view.jobs ? <Section title="Jobs nearby" note={'US Census Bureau, LEHD Origin-Destination Employment Statistics ' + view.jobs.year + ': jobs located in the Census block groups whose center falls inside each ring.'}>
          <div className="col-hover" {...colHover(setHotRing)}><Table label="Jobs by ring" head={view.jobs.head} firstWidth="1.6fr" rows={view.jobs.rows.map((r) => ({ cells: r }))} /></div>
          {view.jobs.top.length ? <div className="loc-ind" {...indBox}>{indEl}
            <h3>Largest industries within 3 miles</h3>
            {view.jobs.top.map((x) => (
              <div key={x.name} className="loc-ind-row" {...indTip(x.name, [['Jobs', x.n.toLocaleString('en-US')], x.share != null ? ['Share of jobs within 3 miles', x.share.toFixed(1) + '%'] : null])}><span>{x.name}</span><span className="loc-ind-bar"><i style={{ width: Math.max(2, (x.share || 0) / Math.max(...view.jobs.top.map((y) => y.share || 0)) * 100) + '%' }} /></span><b>{x.n.toLocaleString('en-US')}</b><em>{x.share != null ? x.share.toFixed(0) + '%' : ''}</em></div>
            ))}
          </div> : null}
        </Section> : null}
        {view.drive ? <Section title="Drive times" note={'Areas reachable by car in 10, 15 and 30 minutes without traffic (Geoapify, OpenStreetMap roads). Census figures add up the block groups whose center falls inside each area.'}>
          {view.drive.mi && view.drive.areas ? <div className="keep"><DriveMap view={view} hotArea={hotArea} onArea={setHotArea} /></div> : null}
          <div className="col-hover" {...colHover(setHotArea)}><Table label="Drive-time areas" head={view.drive.head} firstWidth="1.6fr" rows={view.drive.rows.map((r) => ({ cells: r }))} /></div>
        </Section> : null}
        <Section title="What’s nearby" keep>
          <LocView view={view} hot={hotN} onHot={setHotN} hotGroup={hotGroup} onGroup={setHotGroup} hotRing={hotRing} />
        </Section>
        {view.near ? <Section note="Nearest locations from OpenStreetMap, straight-line distance. Coverage can be thin in newer areas. Job centers are the areas with the most jobs within the drive-time area (US Census Bureau, LEHD), named after a nearby employer site when there is one.">
          <div className="loc-near">
            {view.near.map((g) => (
              <div key={g.key} className="loc-group">
                <h3 className={'loc-cat' + (hotGroup === g.key ? ' on' : '')} onMouseEnter={() => setHotGroup(g.key)} onMouseLeave={() => setHotGroup(null)}><i style={{ background: PLACE_COLORS[g.key] }} />{g.label}</h3>
                <ol>{g.items.map((x) => (
                  <li key={x.n} className={hotN === x.n ? 'hot' : ''} style={hotN === x.n ? { background: PLACE_COLORS[g.key] + '26' } : undefined} onMouseEnter={() => setHotN(x.n)} onMouseLeave={() => setHotN(null)}><b className="loc-n" style={{ background: PLACE_COLORS[g.key] }}>{x.n}</b><span className="loc-name">{x.name}{x.addr ? <small>{x.addr}</small> : null}</span><span className="loc-mi">{x.mi.toFixed(1)} mi</span></li>
                ))}</ol>
              </div>
            ))}
          </div>
        </Section> : <p className="xr-missing">Nearby places weren’t available just now. Run it again later to add them.</p>}
        {view.market ? <Section title={'Home market, ZIP ' + view.market.zip} note={<>Homes listed for sale in the ZIP code, by month. Source: <a className="textlink" href={view.market.link} target="_blank" rel="noopener noreferrer">{view.market.source}</a>. List prices, not closed sales.</>}>
          <p className="ex-p">{view.market.lead}</p>
          <Table label="Home market by month" head={view.market.head} firstWidth="1.1fr" nowrapHead rows={view.market.rows.map((r) => ({ cells: r }))} />
        </Section> : null}
        <Section title="Resources">
          <div className="res-grid">
            {locationResources(view).map((g) => (
              <div key={g.title} className="res-group">
                <h3>{g.title}</h3>
                <ul>{g.items.map((r) => <li key={r.label}>{r.links
                  ? <><span className="res-line"><span className="res-l">{r.label}:</span> <span className="res-links">{r.links.map((l, n) => <span key={l.t}>{n ? <i aria-hidden="true"> · </i> : null}<a href={l.href} target="_blank" rel="noopener noreferrer">{l.t}</a></span>)}</span></span><span className="res-s">{r.sub}</span></>
                  : <><a className="res-l" href={r.href} target="_blank" rel="noopener noreferrer">{r.label}</a><span className="res-s">{r.sub}</span></>}</li>)}</ul>
              </div>
            ))}
          </div>
        </Section>
      </>}

      {view.kind === 'rent_roll' && <>
        {opts.tables && raw && (raw.data.floor_plans || []).length > 1 ? <Section title="Unit mix by floor plan"><MixPie plans={raw.data.floor_plans} /><ChartSrc>{rrSrc(raw)}. Units by floor plan as shown in the rent roll; percentages calculated by perdoor.</ChartSrc></Section> : null}
        {opts.tables && view.mix.length ? <Section title={raw && (raw.data.floor_plans || []).length > 1 ? null : 'Unit mix'}><Table label="Unit mix" nowrapHead head={['Floor plan', 'Units', 'Avg SF', 'Occupied', 'In-place', '$/SF', 'Market', '$/SF', 'Loss to lease']} firstWidth="1.4fr" rows={view.mix.map((m) => ({ cells: [m.refs && m.refs.length ? <Noted name={m.name} refs={m.refs} notes={view.mixNotes} /> : m.name, m.units, m.sf, m.occ, m.inPlace, m.inPsf, m.market, m.mkPsf, m.ltl] })).concat([{ cells: [view.mixTotal.name, view.mixTotal.units, view.mixTotal.sf, view.mixTotal.occ, view.mixTotal.inPlace, view.mixTotal.inPsf, view.mixTotal.market, view.mixTotal.mkPsf, view.mixTotal.ltl], sub: true }])} />{view.mixNotes && view.mixNotes.length ? <ol className="mix-notes">{view.mixNotes.map((n, k) => <li key={k}><b>{k + 1}</b><span>{n.text}</span></li>)}</ol> : null}</Section> : null}
        {opts.tables && view.exp.length ? <Section title="Lease expirations, next 12 months" note={view.expNote}>
          <ExpChart exp={view.exp} />
          <ChartSrc>{rrSrc(raw)}. Leases counted by the month they end.</ChartSrc>
        </Section> : null}
        <More>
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
        </More>
      </>}

      {view.kind === 't12' && !capOpen && <>
        {opts.tables ? <Section title="Income and expenses" note={view.excluded ? 'Left out as below the line: ' + view.excluded : ''}>
          <Table label="Income and expenses" head={view.perDoorOff ? ['Line item', view.basisLabel !== 'Trailing 12 months' ? 'Annual' : 'T12 total', '% of EGI'] : ['Line item', view.basisLabel !== 'Trailing 12 months' ? 'Annual' : 'T12 total', 'Per door', '% of EGI']} rows={view.table.map((r) => ({ cells: view.perDoorOff ? [<Noted key="n" name={r.label} refs={r.refs} notes={view.notes} />, r.total, r.pct] : [<Noted key="n" name={r.label} refs={r.refs} notes={view.notes} />, r.total, r.door, r.pct], sub: r.sub, strong: r.total_row }))} />
        </Section> : null}
        {opts.tables && view.bars.length ? <Section title="Monthly NOI" note={view.chartNote} keep>
          <NoiChart bars={view.bars} note={view.chartNote} />
          <ChartSrc>{t12Src(raw)}. Each month’s income less operating expenses, calculated by perdoor from the monthly columns.</ChartSrc>
        </Section> : null}
        <More>
        {raw ? (repCapOpen ? <CapGrid data={raw.data} range={capRange} onRange={setCapRange} onClose={() => setRepCapOpen(false)} />
          : <button type="button" className="xr-expander no-print" onClick={() => setRepCapOpen(true)}><span><strong>Value at a range of cap rates</strong>The value grid on the reported NOI.</span><em>Open</em></button>) : null}
        {loanOpen ? <LoanSize noi={loanNoi} units={rawView.units} basisLabel={loanLabel} value={loan} onChange={setLoan} onRates={setLoanRates} onUnits={needUnits ? setUnitsIn : undefined} onClose={() => setLoanOpen(false)} />
          : <button type="button" className="xr-expander no-print" onClick={() => setLoanOpen(true)}><span><strong>Loan sizing at today’s rates</strong>See the loan this NOI supports at a spread over today’s 10-year Treasury.</span><em>Open</em></button>}
        {opts.tables && view.trends && view.trends.length ? <Section title="Expense trends" note="The largest expense lines that move month to month. Change compares the last 3 months with the first 3.">
          <div className="trends">{view.trends.map((t) => <Spark key={t.name} t={t} />)}</div>
          <ChartSrc>{t12Src(raw)}. Monthly amounts for each line, as reported.</ChartSrc>
        </Section> : null}
        </More>
      </>}
      {view.kind === 't12' && capOpen && <>
        {raw ? <T12Underwrite onCopy={onSaveCopy && !sample ? (name) => onSaveCopy(name, link, uwLineRef.current) : null} copyDefault={'Case ' + ((cases ? cases.list.length : 1) + 1)} copyBusy={!link} data={raw.data} canAnn={rawView.canAnn} value={t12uw} onChange={setT12uw} range={capRange} onRange={setCapRange} /> : null}
        {loanOpen ? <LoanSize noi={loanNoi} units={rawView.units} basisLabel={loanLabel} value={loan} onChange={setLoan} onRates={setLoanRates} onUnits={needUnits ? setUnitsIn : undefined} onClose={() => setLoanOpen(false)} />
          : <button type="button" className="xr-expander no-print" onClick={() => setLoanOpen(true)}><span><strong>Loan sizing at today’s rates</strong>See the loan this NOI supports at a spread over today’s 10-year Treasury.</span><em>Open</em></button>}
      </>}

      {opts.flags !== false ? <WhatsMissing kind={view.kind} data={raw ? raw.data : null} covered={coveredText(view, raw)} embedded={embedded} /> : null}
      {view.kind === 'om' && opts.summary !== false && view.exec ? <OfferBlock x={view.exec} /> : null}
      {chatId ? <AskChat id={chatId === 'shared' ? null : chatId} shared={chatId === 'shared' ? sharedAsk : null} initial={firstQ} room={activeRoom} onClose={() => { setChatId(null); setFirstQ(null); }} /> : null}
      {askSolo && !inRoom && !chatId ? createPortal(noteKey && !(shared && !mine)
        ? <div className="fab-split no-print">
            {noteOpen ? <QuickNote onSave={(t) => { addOwnNote(noteKey, t); setNoteOpen(false); }} onClose={() => setNoteOpen(false)} /> : null}
            <button type="button" className={'fab-pen' + (noteOpen ? ' on' : '')} onClick={() => setNoteOpen(!noteOpen)} aria-label="Write a note on this report" title="Write a note"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" /></svg></button>
            <button type="button" className="ask-fab" onClick={() => { setNoteOpen(false); openChat(); }} aria-label="Ask about this report"><Chat size={18} color="#FFFFFF" /><span>Ask</span></button>
          </div>
        : <button type="button" className="ask-fab no-print" onClick={() => openChat()} aria-label="Ask about this report"><Chat size={18} color="#FFFFFF" /><span>Ask</span></button>, document.body) : null}
      {onAsk && !openChat ? <>
        {askSeen ? <div hidden={!askOpen}><Ask kind={view.kind} onAsk={onAsk} onClose={() => setAskOpen(false)} /></div> : null}
        {!askOpen ? <p className="ask-link no-print"><button type="button" className="textlink" onClick={() => { setAskOpen(true); setAskSeen(true); }}>Ask a question about this document</button> <span>Answers come only from your file.</span></p> : null}
      </> : null}

      {embedded || !activeRoom ? null : <div className="rv-print"><Review room={activeRoom} feed={roomFeed} /></div>}
      {!embedded && activeRoom && roomOpen ? <RoomPanel onInvite={inviteFn} ideas={IDEAS[view.kind]} draft={roomDraft} room={activeRoom} feed={roomFeed} here={roomHere} docked={wide} attach={attach || null} focus={roomFocus} onFocus={openRoomOn} onClose={() => { setRoomOpen(false); setRoomFocus(null); }}
        getCtx={sharedAsk ? () => sharedContext(sharedAsk.key, sharedAsk.obj, sharedAsk.att) : noteKey ? () => chatContext(noteKey) : null} /> : null}
      {!embedded && activeRoom && !roomOpen ? createPortal(<button type="button" className="room-tab no-print" onClick={() => setRoomOpen(true)}><Chat size={16} color="#FFFFFF" />Group chat{roomFeed.items.length ? <b>{roomFeed.items.length}</b> : null}</button>, document.body) : null}
      {embedded ? null : <AskNotes notes={notes} onRemove={noteKey ? (i) => removeNote(noteKey, i) : null} onAdd={noteKey && !(shared && !mine) ? (t) => addOwnNote(noteKey, t) : null} onEdit={noteKey ? (i, t) => editNote(noteKey, i, t) : null} />}
      {attach && !embedded ? <Attachments att={attach} /> : null}

      {origOpen && origDeal ? <OriginalFiles d={origDeal} currentId={noteKey} onClose={() => setOrigOpen(false)} /> : null}
      {!embedded && !sample && !(shared && !mine) ? <AccuracyAsk kind={view.title} title={view.title + ' · ' + view.name} /> : null}
      {footNote ? <p className="xr-footnote" data-fn={footNote}>{footNote}</p> : null}
      <PageFootnote text={footNote} page={embedded ? pageName : ''} />
      {embedded ? null : <div className="xr-printfoot-wrap" style={{ display: 'flex', flexDirection: 'column', gap: 18, breakInside: 'avoid' }}>
        <PrintFooter />
      </div>}
      {shared && !mine && !embedded ? <SharedCta /> : null}
      {embedded || sample || !(shared && !mine) ? null : <p className="xr-privacy no-print"><svg width="13" height="13" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4" fill="none" stroke="currentColor" strokeWidth="2" /></svg>{shared && !mine ? (attach ? 'Shared with you by link. The original files are attached by the sender, encrypted.' : 'Shared with you by link. The original document was never stored.') : 'Your document was read once and discarded. This report is saved only in this browser.'} <a {...linkProps('/your-data')}>Privacy</a></p>}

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

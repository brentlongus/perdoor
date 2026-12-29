import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import FlagList from './FlagList.jsx';
import AskBadge from './AskBadge.jsx';
import { Close } from './icons.jsx';
import { setPendingDealKey } from '../lib/pending.js';
import { thumbForDeal } from '../xray/thumbs.js';
import ChangeAddress from '../xray/ChangeAddress.jsx';
import RenameProperty from '../xray/RenameProperty.jsx';
import GettingStarted from './GettingStarted.jsx';
import OriginalFiles, { filesOf } from '../xray/OriginalFiles.jsx';
import { removeRecent, toggleStar, openHref, saveCombined, listRecent, updateRecent, isNew, lastHomeVisit, dropOldNotes } from '../xray/recent.js';
import { openLink } from '../xray/shareLink.js';
import { buildView, lookItems } from '../xray/metrics.js';
import { searchInfo } from '../xray/searchIndex.js';
import { useAccount, authHeader as authHeaderOf } from '../lib/account.js';
import { loadChat } from '../xray/askChat.js';
import { navigate } from '../lib/router.js';
import { PD_TILE } from '../xray/pdf.js';

// Your X-Rays, one row per deal: every report on the same property together, with icon chips for the
// ones you have, "+" chips for the ones you don't, the OM's offer date, tabs by report type and a search
// that looks inside each report (address, city, broker, contacts, your questions).

export const KINDS = ['om', 'rr', 't12', 'loc'];
const KIND_OF = { 'OM X-Ray': 'om', 'Rent Roll X-Ray': 'rr', 'T12 X-Ray': 't12', 'Location X-Ray': 'loc', 'Combined report': 'comb' };
export const NAMES = { om: 'OM', rr: 'Rent Roll', t12: 'T12', loc: 'Location', comb: 'Combined' };
const TOOL = { om: '/om-xray', rr: '/rent-roll-xray', t12: '/t12-xray', loc: '/location-xray' };
export const kindOf = (x) => (Array.isArray(x.parts) ? 'comb' : KIND_OF[x.title] || 'om');

export function KindIcon({ k, size = 16 }) {
  const p = {
    om: <><path d="M7 3h7l5 5v13H7z" /><path d="M14 3v5h5" /><path d="M10 13h6M10 17h6" /></>,
    rr: <><rect x="4" y="4" width="16" height="16" rx="2" /><path d="M4 9.5h16M4 14.5h16M10 4v16" /></>,
    t12: <><path d="M4 20h16" /><path d="M7 20v-6M12 20V8M17 20v-9" /></>,
    loc: <><path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z" /><circle cx="12" cy="10" r="2.4" /></>,
    comb: <><path d="m12 3 9 5-9 5-9-5z" /><path d="m3 13 9 5 9-5" /></>,
  }[k];
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{p}</svg>;
}

const norm = (x) => String(x || '').toLowerCase().replace(/\s·\s.*$/, '').replace(/\b(apartments?|apts?|the|homes|residences|community|at)\b/g, '').replace(/[^a-z0-9]/g, '');
const streetOf = (s) => norm(String(s || '').split(',')[0]);
const tOf = (x) => x.updated || x.when || 0;
const addrOf = (x) => ((x.sx || []).find(([l]) => l === 'Address') || [])[1] || '';
const unitsOf = (r) => { if (Number(r.units) > 0) return Number(r.units).toLocaleString('en-US'); const m = /([\d,]+) units/.exec(r.detail || ''); return m ? m[1] : ''; };

// Key dates on a deal: the OM's offer date (read from the OM), plus any the person added (LOI, due diligence, closing…).
function datesOf(d, om) {
  const out = [];
  if (om && om.due) out.push({ t: 'Offers due', at: om.due, auto: true });
  d.all.forEach((x) => {
    if (x.dueSet) out.push({ t: 'Offers due', at: x.dueSet, id: x.id, old: true });
    (x.keyDates || []).forEach((k, i) => { if (k && k.at) out.push({ t: k.t || 'Key date', at: k.at, id: x.id, i }); });
  });
  return out.sort((a, b) => a.at - b.at);
}
// The one to show: the next one coming up, else the latest that passed in the last two weeks.
const today0 = () => new Date(new Date().toDateString()).getTime();
function nextDate(dates) {
  const t = today0();
  return dates.find((x) => x.at >= t) || dates.filter((x) => x.at >= t - 14 * 864e5).slice(-1)[0] || null;
}

// The deal a saved report belongs to (null if it isn't saved yet).
export const dealOf = (id) => (id ? toDeals(listRecent()).find((d) => d.all.some((x) => x.id === id || x.url === id)) || null : null);
// Where to go to add a missing report to a deal. A Location X-Ray runs from the deal's address.
export function addHrefOf(d, k, address) {
  const addr = (d && d.addr) || address || '';
  if (k !== 'loc' || !addr) return TOOL[k];
  const zip = (addr.match(/\b(\d{5})(?:-\d{4})?\b/) || [])[1] || '';
  return TOOL.loc + '?street=' + encodeURIComponent(addr.split(',')[0].trim()) + (zip ? '&zip=' + zip : '');
}
// Save the deal's newest report of each kind as one combined report; returns its link.
export function combineDealHref(d) {
  const parts = KINDS.filter((k) => d.by[k]).map((k) => d.by[k][0]);
  const lead = parts.find((x) => kindOf(x) !== 'loc') || parts[0];
  const id = saveCombined({ name: lead.name, parts, detail: parts.map((x) => NAMES[kindOf(x)]).join(' · '), units: lead.units });
  return openHref({ url: '/combined', id });
}

// The property's picture (OM cover or site aerial), when there is one.
function Photo({ d }) {
  const [src, setSrc] = useState('');
  useEffect(() => {
    let on = true;
    const load = () => thumbForDeal(d).then((x) => { if (on) setSrc(x || ''); }).catch(() => {});
    load();
    const ids = new Set(d.all.map((x) => x.id));
    const f = (e) => { if (e && ids.has(e.detail)) load(); };
    window.addEventListener('perdoor:thumb', f);
    return () => { on = false; window.removeEventListener('perdoor:thumb', f); };
  }, [d.key, d.all.length]);
  return src ? <span className="dl-photo"><img src={src} alt="" /></span>
    : <span className="dl-photo dl-photo-none" aria-hidden="true"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M4 20V8l6-3v15" /><path d="M10 20V10l10 3v7" /><path d="M2 20h20" /><path d="M6.5 10.5h1M6.5 13.5h1M6.5 16.5h1M13 15h1M16.5 16h1" /></svg></span>;
}
// Tags: short labels you put on a property (LOI, Pass, Watching…), kept on one of its reports like the note was.
const TAG_PRESETS = ['Active', 'Watching', 'LOI', 'Under contract', 'Pass'];
export const tagsOf = (d) => (d.all.find((x) => Array.isArray(x.tags) && x.tags.length) || {}).tags || [];
function saveTags(d, tags) {
  const t = Array.from(new Set(tags.map((x) => String(x).trim().slice(0, 24)).filter(Boolean))).slice(0, 6);
  const holder = d.all.find((x) => Array.isArray(x.tags) && x.tags.length) || d.lead;
  d.all.forEach((x) => { if (x.id !== holder.id && x.tags) updateRecent(x.id, { tags: undefined }); });
  updateRecent(holder.id, { tags: t.length ? t : undefined });
}
const allTags = () => { const seen = new Set(); listRecent().forEach((x) => (x.tags || []).forEach((t) => seen.add(t))); return Array.from(seen); };
function TagPad({ d, onClose, setRecent }) {
  const [tags, setTags] = useState(() => tagsOf(d));
  const [q, setQ] = useState('');
  const box = useRef(null);
  const put = (next) => { setTags(next); saveTags(d, next); setRecent(listRecent()); };
  const add = (t) => { const v = String(t || '').trim(); if (!v || tags.some((x) => x.toLowerCase() === v.toLowerCase())) { setQ(''); return; } put([...tags, v]); setQ(''); };
  const drop = (t) => put(tags.filter((x) => x !== t));
  useEffect(() => { const f = (e) => { if (box.current && !box.current.contains(e.target) && !e.target.closest('.dl-tagbtn')) onClose(); }; document.addEventListener('mousedown', f); return () => document.removeEventListener('mousedown', f); }, [onClose]);
  useEffect(() => { const k = (e) => { if (e.key === 'Escape') onClose(); }; document.addEventListener('keydown', k); return () => document.removeEventListener('keydown', k); }, [onClose]);
  const ideas = Array.from(new Set([...allTags(), ...TAG_PRESETS])).filter((t) => !tags.some((x) => x.toLowerCase() === t.toLowerCase()) && (!q.trim() || t.toLowerCase().includes(q.trim().toLowerCase()))).slice(0, 8);
  return (
    <div ref={box} className="dl-tagpad" role="dialog" aria-label={'Tags on ' + d.lead.name} onClick={(e) => e.stopPropagation()} onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }}>
      <div className="dl-tagpad-head"><strong>Tags</strong><button type="button" className="dl-tagpad-x" aria-label="Close tags" onClick={onClose}><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg></button></div>
      {tags.length ? <div className="dl-tagpad-on">{tags.map((t) => <span key={t} className="dl-tag">{t}<button type="button" aria-label={'Remove tag ' + t} onClick={() => drop(t)}>×</button></span>)}</div> : null}
      {tags.length < 6 ? <input autoFocus value={q} maxLength={24} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(q); } }} placeholder="Type a tag and press Enter" aria-label="New tag" /> : <p className="dl-tagpad-max">Up to 6 tags.</p>}
      {ideas.length && tags.length < 6 ? <div className="dl-tagpad-ideas">{ideas.map((t) => <button key={t} type="button" onClick={() => add(t)}>+ {t}</button>)}</div> : null}
    </div>
  );
}
// The note itself: light yellow, saves as you type. Delete clears it.

// One number for the gray line when the main report's own summary has none: asking price, NOI or occupancy.
// "Chandler, AZ" from an address like "1750 S Senate St, Chandler, AZ 85286" (nothing if the city isn't there).
function cityOf(d) {
  const a = String(d.addr || '').split(',').map((x) => x.trim()).filter(Boolean);
  if (a.length < 3) return '';
  const st = (a[2].match(/^[A-Za-z]{2}\b/) || [])[0];
  return /\d/.test(a[1]) ? '' : a[1] + (st ? ', ' + st.toUpperCase() : '');
}
export function keyFigure(d) {
  const rows = d.all.flatMap((x) => (Array.isArray(x.keys) ? x.keys : []).concat(Array.isArray(x.sx) ? x.sx : []));
  const find = (re) => { const r = rows.find(([l, v]) => re.test(String(l)) && v && /\d/.test(String(v))); return r ? String(r[1]).trim() : ''; };
  const ask = find(/asking|list price|offering price|^price$/i);
  if (ask) return ask + ' asking';
  const noi = find(/\bNOI\b|net operating income/i);
  if (noi) return 'NOI ' + noi;
  const occ = find(/occup/i);
  if (occ) return occ + (/%/.test(occ) ? ' occupied' : '');
  return '';
}

// Reports → deals. Same property name goes together; a Location X-Ray joins the deal whose address it matches.
// "Population, 3 miles 82,413" → a quiet label and a stronger number, so the property name stays the loudest thing on the card.
function figParts(sub) {
  const m = /^(.*\D)\s+([$]?[\d][\d,.]*\s?(?:%|[KMB])?)$/.exec(String(sub));
  if (m) return <><span className="dl-fig-l">{m[1]}</span> <b className="dl-fig-v">{m[2]}</b></>;
  // "$14,500,000 · $164,773 per door": the first figure strong, the rest quiet.
  const parts = String(sub).split(' · ');
  return parts.length > 1 ? <><b className="dl-fig-v">{parts[0]}</b> <span className="dl-fig-l">{parts.slice(1).join(' · ')}</span></> : <b className="dl-fig-v">{sub}</b>;
}

export function toDeals(recent) {
  const deals = new Map();
  const get = (key) => { if (!deals.has(key)) deals.set(key, { key, by: {}, all: [] }); return deals.get(key); };
  const put = (d, x) => { const k = kindOf(x); (d.by[k] = d.by[k] || []).push(x); d.all.push(x); };
  const locs = [];
  // x.deal: added from a deal's tabs, so it belongs there even if its file names the property differently.
  recent.forEach((x) => { if (x.deal) return; if (kindOf(x) === 'loc') locs.push(x); else put(get('n:' + (norm(x.name) || x.id)), x); });
  locs.forEach((x) => {
    const st = streetOf(addrOf(x) || x.name);
    const home = st && [...deals.values()].find((d) => d.all.some((y) => streetOf(addrOf(y)) === st));
    put(home || get('l:' + (st || x.id)), x);
  });
  recent.forEach((x) => { if (x.deal) put(get(x.deal), x); });
  return [...deals.values()].map((d) => {
    KINDS.concat('comb').forEach((k) => { if (d.by[k]) d.by[k].sort((a, b) => tOf(b) - tOf(a)); });
    const leadKind = ['om', 'rr', 't12', 'loc', 'comb'].find((k) => d.by[k]);
    const lead = d.by[leadKind][0];
    const om = d.by.om && d.by.om[0];
    return { ...d, lead, leadKind, at: Math.max(...d.all.map(tOf)), starred: d.all.some((x) => x.starred), dates: datesOf(d, om), addr: d.all.map(addrOf).find(Boolean) || '' };
  }).sort((a, b) => b.at - a.at);
}

// "Offers due in 2 days": red within 3 days, blue within 3 weeks, gray after; crossed out once it has passed (shown for 2 weeks).
function DueBadge({ date, onEdit }) {
  if (!date) return null;
  const { at, t: label } = date;
  const days = Math.round((at - today0()) / 864e5);
  const day = new Date(at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const what = label === 'Offers due' ? 'Offers due' : label;
  const txt = days < 0 ? what + (label === 'Offers due' ? ' were ' : ' was ') + day : days === 0 ? what + ' today' : days === 1 ? what + ' tomorrow' : days <= 6 ? what + ' in ' + days + ' days' : what + ' ' + day;
  const cls = days < 0 ? ' past' : days <= 3 ? ' soon' : days <= 21 ? ' near' : '';
  const long = new Date(at).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
  return (
    <button type="button" className={'dl-due' + cls} title={label + ': ' + long + (date.auto ? ', from the OM' : '') + '. Click for key dates.'} onClick={onEdit}>
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><rect x="4" y="5" width="16" height="15" rx="2" /><path d="M4 10h16M9 3v4M15 3v4" /></svg>
      {txt.replace('Offers due were', 'Offers were due')}
    </button>
  );
}

function ReminderNote() {
  const { account } = useAccount();
  if (!account) return <p className="dl-kd-rem">Sign in to get an email the day before each date.</p>;
  return <p className="dl-kd-rem">{account.remind === false ? 'Email reminders are off. ' : 'We’ll email you the day before each date. '}<a href="/account" onClick={(e) => { e.preventDefault(); navigate('/account'); }}>{account.remind === false ? 'Turn them on' : 'Change'}</a></p>;
}

// Key dates for one deal: the ones it has, and a line to add one (what it is, and the date).
function KeyDates({ d, onClose, setRecent }) {
  const [t, setT] = useState('');
  const [v, setV] = useState('');
  const fmt = (at) => new Date(at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  const save = (list) => { updateRecent(d.lead.id, { keyDates: list }); setRecent(listRecent()); };
  const mine = (d.lead.keyDates || []).filter(Boolean);
  const add = (e) => {
    e.preventDefault();
    if (!v) return;
    const label = t.trim().slice(0, 40) || 'Key date';
    save([...mine, { t: label, at: new Date(v + 'T00:00:00').getTime() }]);
    setV(''); setT('');
  };
  const remove = (x) => {
    if (x.old) { updateRecent(x.id, { dueSet: undefined }); setRecent(listRecent()); return; }
    if (x.id === d.lead.id) save(mine.filter((_, i) => i !== x.i));
    else { const e = d.all.find((y) => y.id === x.id); if (e) { updateRecent(e.id, { keyDates: (e.keyDates || []).filter((_, i) => i !== x.i) }); setRecent(listRecent()); } }
  };
  return (
    <div className="dl-kd" onClick={(e) => e.stopPropagation()}>
      <div className="dl-kd-head"><strong>Key dates</strong><button type="button" className="dl-kd-close" aria-label="Close key dates" onClick={onClose}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg></button></div>
      {d.dates.length ? <ul className="dl-kd-list">{d.dates.map((x, n) => (
        <li key={n}>
          <span className="dl-kd-t">{x.t}</span>
          <span className="dl-kd-at">{fmt(x.at)}</span>
          {x.auto ? <span className="dl-kd-src">From the OM</span> : <button type="button" className="dl-kd-x" aria-label={'Remove ' + x.t} onClick={() => remove(x)}>Remove</button>}
        </li>
      ))}</ul> : <p className="dl-kd-empty">No dates yet. Add the ones you want to keep an eye on.</p>}
      <ReminderNote />
      <form className="dl-kd-add" onSubmit={add}>
        <label className="dl-kd-f dl-kd-f-what"><span>What it's for</span><input value={t} onChange={(e) => setT(e.target.value)} placeholder="LOI due, closing, tour…" maxLength={40} autoFocus /></label>
        <label className="dl-kd-f"><span>Date</span><input type="date" value={v} onChange={(e) => setV(e.target.value)} required /></label>
        <button type="submit" className="btn btn-primary" disabled={!v}>Add date</button>
      </form>
    </div>
  );
}

// The words that matched, highlighted.
function Hit({ label, value, q }) {
  const i = value.toLowerCase().indexOf(q);
  if (i < 0) return null;
  // Start at the piece of the line the match is in (after the last " · " before it), or a word close to it.
  const dot = value.lastIndexOf(' · ', i); let from = dot < 0 ? 0 : dot + 3;
  if (i - from > 40) { const sp = value.indexOf(' ', i - 40); from = sp > 0 && sp < i ? sp + 1 : i - 40; }
  const to = value.indexOf(' · ', i + q.length);
  const end = to > 0 ? to : Math.min(value.length, i + q.length + 60);
  return <span className="dl-hit">Matched: {label !== 'Asked' ? label + ': ' : 'you asked “'}{from ? '…' : ''}{value.slice(from, i)}<mark>{value.slice(i, i + q.length)}</mark>{value.slice(i + q.length, end)}{label === 'Asked' ? '”' : ''}</span>;
}

export const fields = (x) => [['Name', x.name], ...(x.tags || []).map((t) => ['Tag', t]), ['Report', x.title], ...(x.sx || []).filter(([l]) => l !== 'Property'), ['Summary', x.detail], ['Property', x.facts], ...loadChat(x.id).map((t) => ['Asked', t && t.q])].filter(([, v]) => v).map(([l, v]) => [l, String(v)]);

export default function DealList({ recent, setRecent, onChat }) {
  const [since] = useState(() => lastHomeVisit());
  const [searchSlot, setSearchSlot] = useState(null);
  useEffect(() => { setSearchSlot(document.getElementById('rh-search')); }, []);
  // The heading row (Your properties) holds the count and the sort control.
  const [slots, setSlots] = useState({});
  useEffect(() => { setSlots({ count: document.getElementById('rh-count'), sort: document.getElementById('rh-sort') }); }, []);
  const [sortBy, setSortBy] = useState(() => { try { return localStorage.getItem('perdoor.sort') || 'recent'; } catch (e) { return 'recent'; } });
  const pickSort = (v) => { setSortBy(v); try { localStorage.setItem('perdoor.sort', v); } catch (e) { /* fine */ } };
  // Preview: ?demo=new marks the first two properties as new, for display only (nothing is saved).
  const [demoNew] = useState(() => { try { const on = /[?&]demo=new\b/.test(window.location.search); if (on) sessionStorage.setItem('perdoor.demoNew', '1'); return on || sessionStorage.getItem('perdoor.demoNew') === '1'; } catch (e) { return false; } });
  const [tagOpen, setTagOpen] = useState(null);
  const [tagFilter, setTagFilter] = useState('');
  const [changing, setChanging] = useState(null);
  const [renaming, setRenaming] = useState(null);
  const [filesFor, setFilesFor] = useState(null);
  useEffect(() => { if (dropOldNotes()) setRecent(listRecent()); /* eslint-disable-next-line */ }, []);
  // Archived properties drop out of the list but stay saved, ready to restore.
  const allDeals = useMemo(() => toDeals(recent), [recent]);
  const deals = useMemo(() => allDeals.filter((d) => !d.all.every((x) => x.arch)), [allDeals]);
  const archived = useMemo(() => allDeals.filter((d) => d.all.every((x) => x.arch)).sort((a, b) => (b.lead.arch || 0) - (a.lead.arch || 0)), [allDeals]);
  const [showArch, setShowArch] = useState(false);
  const [archNote, setArchNote] = useState(null); // the deal just archived, for "Undo"
  const [purging, setPurging] = useState(null);
  const [tab, setTab] = useState('all');
  const [q, setQ] = useState('');
  const [qOpen, setQOpen] = useState(false);
  const [confirming, setConfirming] = useState(null);
  const [adding, setAdding] = useState(null); // the deal whose "+ Add" is open
  const [dating, setDating] = useState(null); // the deal whose key dates are open
  const [menu, setMenu] = useState(null); // the deal whose "⋯" menu is open
  // Key-date reminders: signed in with reminders on, the upcoming dates go to your account so perdoor can email you the day before.
  const { account } = useAccount();
  useEffect(() => {
    if (!account || account.remind === false) return;
    const t = today0();
    const list = deals.flatMap((d) => d.dates.filter((x) => x.at >= t).map((x) => ({ n: d.lead.name, t: x.t, at: x.at }))).slice(0, 60);
    const sig = JSON.stringify(list);
    let last = null; try { last = localStorage.getItem('perdoor.remSig'); } catch (e) { /* ignore */ }
    if (sig === last) return;
    fetch('/api/auth', { method: 'POST', headers: { 'Content-Type': 'application/json', ...authHeaderOf() }, body: JSON.stringify({ action: 'reminders', list, tz: new Date().getTimezoneOffset() }) })
      .then((r) => { if (r.ok) try { localStorage.setItem('perdoor.remSig', sig); } catch (e) { /* ignore */ } }).catch(() => {});
  }, [deals, account]);
  useEffect(() => {
    if (!menu) return undefined;
    const off = (e) => { if (!e.target.closest || !e.target.closest('.dl-acts')) setMenu(null); };
    const key = (e) => { if (e.key === 'Escape') setMenu(null); };
    document.addEventListener('pointerdown', off); document.addEventListener('keydown', key);
    return () => { document.removeEventListener('pointerdown', off); document.removeEventListener('keydown', key); };
  }, [menu]);
  // Typing a report type ("OM", "rent roll", "T12", "location") filters by type instead of searching text.
  const TYPED = { om: 'om', oms: 'om', 'rent roll': 'rr', 'rent rolls': 'rr', rentroll: 'rr', rr: 'rr', t12: 't12', 't-12': 't12', t12s: 't12', location: 'loc', locations: 'loc' };
  const typedKind = TYPED[q.trim().toLowerCase()] || null;
  const qn = typedKind ? '' : q.trim().toLowerCase();

  // Older reports saved before search: build what search looks through, one at a time, in the background.
  const tried = useRef(new Set());
  useEffect(() => {
    const todo = recent.filter((x) => !x.sx && !Array.isArray(x.parts) && !tried.current.has(x.id)).slice(0, 25);
    if (!todo.length) return undefined;
    let on = true;
    (async () => {
      for (const x of todo) {
        if (!on) return;
        tried.current.add(x.id);
        try { const o = await openLink(x.url); const v = o && o.t && o.t !== 'combined' ? buildView(o.t, o.d) : null; const info = searchInfo(v); updateRecent(x.id, info || { sx: [] }); } catch (e) { /* try again next visit */ }
      }
    })();
    return () => { on = false; };
  }, [recent]);

  // Search first, then the tab; tab counts follow the search.
  const matched = qn ? deals.map((d) => { let hit = null; const ok = d.all.some((x) => fields(x).some(([l, v]) => { if (!v.toLowerCase().includes(qn)) return false; if (!hit && l !== 'Name') hit = [l, v]; return true; })); return ok ? { ...d, hit } : null; }).filter(Boolean) : deals;
  const count = (k) => (k === 'all' ? matched.length : matched.filter((d) => d.by[k]).length);
  const kind = tab !== 'all' ? tab : typedKind || 'all';
  const byKind = kind === 'all' ? matched : matched.filter((d) => d.by[kind]);
  const list = tagFilter ? byKind.filter((d) => tagsOf(d).some((t) => t.toLowerCase() === tagFilter.toLowerCase())) : byKind;
  const demoKeys = demoNew ? list.slice(0, 2).map((d) => d.key) : [];
  const showBar = false; // search now lives in the header (the search icon next to the avatar)
  const kindsHere = KINDS.filter((k) => deals.some((d) => d.by[k]));

  const star = (d) => { let out; if (d.starred) d.all.filter((x) => x.starred).forEach((x) => { out = toggleStar(x.id); }); else out = toggleStar(d.lead.id); if (out) setRecent(out); };
  const archive = (d) => { const at = Date.now(); d.all.forEach((x) => updateRecent(x.id, { arch: at })); setRecent(listRecent()); setArchNote(d); setTimeout(() => setArchNote((n) => (n === d ? null : n)), 8000); };
  const restore = (d) => { d.all.forEach((x) => updateRecent(x.id, { arch: undefined })); setRecent(listRecent()); setArchNote(null); };
  const purge = (d) => { d.all.forEach((x) => removeRecent(x.id)); setRecent(listRecent()); setPurging(null); };
  const combine = (d) => {
    const parts = KINDS.filter((k) => d.by[k]).map((k) => d.by[k][0]);
    const lead = parts.find((x) => kindOf(x) !== 'loc') || parts[0];
    const id = saveCombined({ name: lead.name, parts, detail: parts.map((x) => NAMES[kindOf(x)]).join(' · '), units: lead.units });
    setRecent(listRecent());
    navigate(openHref({ url: '/combined', id }));
  };
  const addHref = (d, k) => {
    if (k !== 'loc' || !d.addr) return TOOL[k];
    const zip = (d.addr.match(/\b(\d{5})(?:-\d{4})?\b/) || [])[1] || '';
    return TOOL.loc + '?street=' + encodeURIComponent(d.addr.split(',')[0].trim()) + (zip ? '&zip=' + zip : '');
  };
  const looksOf = (d) => {
    const withFlags = d.all.filter((x) => !Array.isArray(x.parts) && x.looks > 0);
    const n = withFlags.reduce((s, x) => s + x.looks, 0);
    const many = new Set(withFlags.map(kindOf)).size > 1;
    const items = withFlags.every((x) => Array.isArray(x.lookList) && x.lookList.length) ? withFlags.flatMap((x) => x.lookList.map((it) => ({ ...it, t: many ? NAMES[kindOf(x)] + ' · ' + (it.t || '') : it.t }))) : null;
    const load = () => Promise.all(withFlags.map((x) => (Array.isArray(x.lookList) && x.lookList.length ? Promise.resolve(x.lookList) : openLink(x.url).then((o) => { const it = o && o.t && o.t !== 'combined' ? lookItems(buildView(o.t, o.d)) : []; if (it.length) updateRecent(x.id, { looks: it.length, lookList: it }); return it; }).catch(() => []))
      .then((l) => l.map((it) => ({ ...it, t: many ? NAMES[kindOf(x)] + ' · ' + (it.t || '') : it.t }))))).then((all) => all.flat());
    return { n, items, load };
  };
  const when = (t) => {
    const d = new Date(t), now = new Date();
    const days = Math.round((new Date(now.toDateString()) - new Date(d.toDateString())) / 86400000);
    return days === 0 ? 'Today' : days === 1 ? 'Yesterday' : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  };

  // Just saved a report? Say so, and point at the card it went to.
  const [added, setAdded] = useState(null);
  useEffect(() => {
    let a = null;
    try { a = JSON.parse(sessionStorage.getItem('perdoor.added') || 'null'); } catch (e) { a = null; }
    if (!a || Date.now() - a.at > 15 * 60000 || (a.shownAt && Date.now() - a.shownAt > 6000)) return undefined;
    const dd = deals.find((x) => x.all.some((e) => e.id === a.id || e.url === a.id));
    if (!dd) return undefined;
    if (!a.shownAt) { a.shownAt = Date.now(); try { sessionStorage.setItem('perdoor.added', JSON.stringify(a)); } catch (e) { /* fine */ } }
    const e = dd.all.find((x) => x.id === a.id || x.url === a.id) || dd.lead;
    const what = String(e.title || 'Report').replace(/Combined Property Report/, 'Combined report');
    setAdded({ key: dd.key, text: dd.all.length === 1 ? 'Saved as a new property: ' + (dd.lead.name || 'Untitled') : what + ' added to ' + (dd.lead.name || 'this property') });
    const el = document.querySelector('[data-deal="' + (window.CSS && CSS.escape ? CSS.escape(dd.key) : dd.key) + '"]');
    if (el) { try { el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (er) { /* fine */ } }
    const t = setTimeout(() => { setAdded(null); try { sessionStorage.removeItem('perdoor.added'); } catch (er) { /* fine */ } }, 5000);
    return () => clearTimeout(t);
    /* eslint-disable-next-line */
  }, []);
  const row = (d) => {
    const lead = d.lead, k = d.leadKind, open = () => window.location.assign(openHref(lead));
    const have = KINDS.filter((x) => d.by[x]);
    const missing = k !== 'comb' ? KINDS.filter((x) => !d.by[x]) : [];
    const lk = looksOf(d);
    const units = unitsOf(lead) || d.all.map(unitsOf).find(Boolean);
    const sub = String(lead.detail || '').replace(/^\s*[\d,]+ units(\s·\s)?/, '') || keyFigure(d);
    const chats = k !== 'comb' ? loadChat(lead.id).length : 0;
    const next = nextDate(d.dates.filter((x) => x.at >= today0()));
    const stop = (e) => e.stopPropagation();
    const go = (e, href) => { e.preventDefault(); e.stopPropagation(); window.location.assign(href); };
    const pick = (fn) => () => { setMenu(null); fn(); };
    return (
      <div key={d.key} data-deal={d.key} data-name={lead.name} className={'dl-row' + (added && added.key === d.key ? ' just-added' : '') + (confirming === d.key ? ' confirming' : '') + (menu === d.key ? ' menu-open' : '')} onClick={open}>
        <span className="dl-tile" data-k={k} title={NAMES[k]}><KindIcon k={k} size={20} /></span>
        <Photo d={d} />
        <div className="dl-main">
          <span className="dl-nameline"><a className="dl-name" href={openHref(lead)} onClick={(e) => go(e, openHref(lead))}>{String(lead.name || '').replace(/,\s*\d{5}(?:-\d{4})?\s*$/, '')}</a>{units || cityOf(d) ? <span className="dl-units"><span className="dl-sep" aria-hidden="true"> · </span>{[units ? units + ' units' : '', cityOf(d)].filter(Boolean).join(' · ')}</span> : null}{tagsOf(d).length ? <span className="dl-tags">{tagsOf(d).map((t) => <button key={t} type="button" className={'dl-tag' + (tagFilter && tagFilter.toLowerCase() === t.toLowerCase() ? ' on' : '')} title={'Show only properties tagged ' + t} onClick={(e) => { e.stopPropagation(); setTagFilter(tagFilter.toLowerCase() === t.toLowerCase() ? '' : t); }}>{t}</button>)}</span> : null}</span>
          {/* One gray line: the reports (each opens), the summary, and when. */}
          <span className="dl-sub">
            {sub ? <span className="dl-fig">{figParts(sub)}<span className="dl-sep2"> · </span></span> : null}
            {lk.n > 0 ? <span className="rb-flag dl-flag" onClick={stop}><FlagList words count={lk.n} items={lk.items} load={lk.load} /><span aria-hidden="true"> · </span></span> : null}
            <span className="dl-when">{when(d.at)}</span>
          </span>
          {/* What's in this property: filled = has it (click to open), faint = missing (click to add). */}
          <span className="dl-kinds">
            {['om', 'rr', 't12', 'loc'].every((x) => d.by[x]) ? <span className="dl-k on dl-all" title="OM, Rent Roll, T12 and Location"><svg width="12" height="12" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="4.2" strokeLinecap="round" strokeLinejoin="round" /></svg>All 4 reports</span> : ['om', 'rr', 't12', 'loc'].map((x) => d.by[x]
              ? <a key={x} className="dl-k on" href={openHref(d.by[x][0])} onClick={(e) => go(e, openHref(d.by[x][0]))} title={'Open the ' + NAMES[x] + ' X-Ray'}><svg width="12" height="12" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="4.2" strokeLinecap="round" strokeLinejoin="round" /></svg>{NAMES[x]}{isNew(d.by[x][0], since) || (demoNew && demoKeys.includes(d.key) && d.by[x][0] === d.lead) ? <i className="dl-new-dot" aria-label="new" /> : null}</a>
              : <button key={x} type="button" className="dl-k" onClick={(e) => { e.stopPropagation(); setPendingDealKey(d.key); navigate(addHref(d, x)); }} title={'Add ' + (x === 'om' ? 'the OM' : x === 'loc' ? 'a Location X-Ray' : 'the ' + NAMES[x])}><span className="dl-plus" aria-hidden="true">+</span>{NAMES[x]}</button>)}
            {/* Only when the property has two or more reports now; an older combined report stays in the ⋯ menu. */}{d.by.comb && ['om', 'rr', 't12', 'loc'].filter((x) => d.by[x]).length >= 2 ? <a className="dl-k dl-k-sum" href={openHref(d.by.comb[0])} onClick={(e) => go(e, openHref(d.by.comb[0]))} title="Open the Combined Property Report">Combined Property Report →</a> : null}
          </span>
          {next ? <span className="dl-due-wide" onClick={stop}><DueBadge date={next} onEdit={() => setDating(dating === d.key ? null : d.key)} /></span> : null}
          {qn && d.hit ? <Hit label={d.hit[0]} value={d.hit[1]} q={qn} /> : null}
          {dating === d.key ? <KeyDates d={d} setRecent={setRecent} onClose={() => setDating(null)} /> : null}
        </div>
        <span className="dl-right" onClick={stop}>
          <span className="dl-due-slot"><DueBadge date={next} onEdit={() => setDating(dating === d.key ? null : d.key)} /></span>
        </span>
        <span className="dl-acts" onClick={stop}>
          {tagOpen === d.key ? <TagPad d={d} setRecent={setRecent} onClose={() => setTagOpen(null)} /> : null}
          {/* Star: one click to keep a property at the top. Solid when starred; a faint outline on hover otherwise. */}
          <button type="button" className={'dl-starbtn' + (d.starred ? ' on' : '')} aria-pressed={!!d.starred} aria-label={(d.starred ? 'Unstar ' : 'Star ') + lead.name} title={d.starred ? 'Starred: kept at the top. Click to unstar.' : 'Star to keep at the top'} onClick={() => star(d)}>
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5l2.6 5.3 5.9.9-4.25 4.15 1 5.85L12 16.9l-5.25 2.8 1-5.85L3.5 9.7l5.9-.9z" fill={d.starred ? '#1E3A8A' : 'none'} stroke={d.starred ? '#1E3A8A' : 'currentColor'} strokeWidth="1.8" strokeLinejoin="round" /></svg>
          </button>
          <button type="button" className={'dl-more' + (menu === d.key ? ' on' : '')} aria-haspopup="menu" aria-expanded={menu === d.key} aria-label={'More for ' + lead.name} onClick={() => setMenu(menu === d.key ? null : d.key)}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.8" /><circle cx="12" cy="12" r="1.8" /><circle cx="19" cy="12" r="1.8" /></svg>
          </button>
          {menu === d.key ? (
            <span className="dl-menu" role="menu">
              <span className="dl-menu-h">Reports</span>
              {d.by.comb ? <button type="button" role="menuitem" onClick={pick(() => window.location.assign(openHref(d.by.comb[0])))}>Open the Combined Property Report</button>
                : have.length >= 2 ? <button type="button" role="menuitem" onClick={pick(() => combine(d))}>Make the Combined Property Report</button> : null}
              {missing.map((x) => <button key={x} type="button" role="menuitem" onClick={pick(() => { setPendingDealKey(d.key); navigate(addHref(d, x)); })}>Add {x === 'om' ? 'an' : 'a'} {NAMES[x]}{x === 'loc' && d.addr ? ' for this address' : ''}</button>)}
              {filesOf(d).length ? <button type="button" role="menuitem" onClick={pick(() => setFilesFor(d))}>{'See files (' + filesOf(d).length + ')'}</button> : null}
              {chats ? <button type="button" role="menuitem" onClick={pick(() => onChat(lead.id))}>Open chat ({chats})</button> : null}
              <span className="dl-menu-sep" />
              <span className="dl-menu-h">Organize</span>
              <button type="button" role="menuitem" onClick={pick(() => star(d))}>{d.starred ? 'Unstar' : 'Star to keep at the top'}</button>
              {k !== 'comb' ? <button type="button" role="menuitem" onClick={pick(() => setDating(d.key))}>Add a key date</button> : null}
              <button type="button" role="menuitem" onClick={pick(() => setTagOpen(d.key))}>{tagsOf(d).length ? 'Edit tags' : 'Add a tag'}</button>
              <span className="dl-menu-sep" />
              <span className="dl-menu-h">Property</span>
              <button type="button" role="menuitem" onClick={pick(() => setRenaming(d))}>Rename</button>
              <button type="button" role="menuitem" onClick={pick(() => setChanging(d))}>Change the address</button>
              <span className="dl-menu-sep" />
              <button type="button" role="menuitem" className="dl-menu-del dl-menu-arch" onClick={pick(() => archive(d))}>Archive</button>
            </span>
          ) : null}
        </span>
        {confirming === d.key ? (
          <div className="recent-confirm dl-confirm" role="alertdialog" aria-label={'Remove ' + lead.name + '?'} onClick={stop} onKeyDown={(e) => { if (e.key === 'Escape') setConfirming(null); }}>
            <span>Remove <strong>{lead.name}</strong>{d.all.length > 1 ? ' and its ' + d.all.length + ' reports' : ''}? This can’t be undone.</span>
            <button type="button" className="rc-yes" autoFocus onClick={() => purge(d)}>Remove</button>
            <button type="button" className="rc-no" onClick={() => setConfirming(null)}>Cancel</button>
          </div>
        ) : null}
      </div>
    );
  };

  const bar = (
        <div className="dl-bar dl-sbar">
          <div className={'dl-q' + (q || tab !== 'all' ? ' on' : '')} onMouseDown={(e) => { if (e.target.tagName !== 'INPUT' && e.target.tagName !== 'BUTTON') { e.preventDefault(); const i = e.currentTarget.querySelector('input'); if (i) i.focus(); } }}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
            {tab !== 'all' ? <span className="dl-q-chip">{NAMES[tab]}<button type="button" aria-label={'Show all report types'} onClick={() => setTab('all')}>×</button></span> : null}
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} onFocus={() => setQOpen(true)} onBlur={() => setTimeout(() => setQOpen(false), 150)}
              onKeyDown={(e) => { if (e.key === 'Backspace' && !q && tab !== 'all') setTab('all'); if (e.key === 'Escape') { setQ(''); setTab('all'); e.currentTarget.blur(); } }}
              placeholder={tab !== 'all' ? 'Search ' + NAMES[tab] + ' reports' : 'Search your properties'} aria-label="Search your properties: names, addresses, cities, brokers, contacts and your questions, or a report type" />
            {q || tab !== 'all' ? <button type="button" className="dl-q-clear" aria-label="Clear search" onClick={() => { setQ(''); setTab('all'); }}>Clear</button> : null}
          </div>
          {qOpen && tab === 'all' && !q && kindsHere.length > 1 ? (
            <div className="dl-q-menu" onMouseDown={(e) => e.preventDefault()}>
              <span>Show only</span>
              {kindsHere.map((k) => <button key={k} type="button" onClick={() => setTab(k)}>{NAMES[k]} <i>({count(k)})</i></button>)}
            </div>
          ) : null}
        </div>
  );
  const unitsN = (d) => Number(String(unitsOf(d.lead) || d.all.map(unitsOf).find(Boolean) || 0).replace(/[^\d]/g, '')) || 0;
  const addedAt = (d) => Math.min(...d.all.map((x) => x.when || tOf(x)));
  const sorted = sortBy === 'added' ? list.slice().sort((a, b) => addedAt(b) - addedAt(a)) : sortBy === 'name' ? list.slice().sort((a, b) => String(a.lead.name || '').localeCompare(String(b.lead.name || ''))) : sortBy === 'units' ? list.slice().sort((a, b) => unitsN(b) - unitsN(a)) : list;
  const starredList = sorted.filter((d) => d.starred), rest = sorted.filter((d) => !d.starred);
  const sortCtl = deals.length > 1 ? (
    <label className="rh-sortctl"><span className="rh-sortlbl">Sort</span>
      <select value={sortBy} onChange={(e) => pickSort(e.target.value)} aria-label="Sort your properties">
        <option value="recent">Last updated</option><option value="added">Date added</option><option value="name">Name</option><option value="units">Units</option>
      </select>
    </label>
  ) : null;
  return (
    <div className="dl">
      {/* Search sits in the heading row (Your properties … search) when the page has a slot for it. */}
      {showBar ? (searchSlot ? createPortal(<>{bar}</>, searchSlot) : bar) : null}
      {slots.count && deals.length ? createPortal(<>{deals.length}</>, slots.count) : null}
      {slots.sort && sortCtl ? createPortal(sortCtl, slots.sort) : null}
      {qn ? <p className="dl-res">{list.length ? list.length + (list.length === 1 ? ' property matches' : ' properties match') + ' “' + q.trim() + '”' : 'Nothing matches “' + q.trim() + '”' + (kind !== 'all' ? ' in ' + NAMES[kind] : '') + '.'}</p> : (kind !== 'all' ? <p className="dl-res">{list.length} {list.length === 1 ? 'property has' : 'properties have'} {kind === 'om' ? 'an' : 'a'} {NAMES[kind]}</p> : null)}
      {tagFilter ? <p className="dl-filter">Showing <button type="button" className="dl-tag on" onClick={() => setTagFilter('')} aria-label={'Stop showing only ' + tagFilter}>{tagFilter} <span aria-hidden="true">×</span></button><span className="dl-filter-n">{list.length} of {deals.length}</span></p> : null}
      {added ? <div className="dl-toast" role="status" aria-live="polite"><span className="toast-badge" aria-hidden="true"><span className="pdf-making-tile toast-tile"><span dangerouslySetInnerHTML={{ __html: PD_TILE }} /><span className="scan" /></span><span className="dl-toast-ok"><svg width="10" height="10" viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" /></svg></span></span><span className="dl-toast-text">{added.text}</span><button type="button" className="dl-toast-x" aria-label="Dismiss" onClick={() => { setAdded(null); try { sessionStorage.removeItem('perdoor.added'); } catch (e) { /* fine */ } }}>×</button></div> : null}
      {filesFor ? <OriginalFiles d={filesFor} onClose={() => setFilesFor(null)} /> : null}
      {renaming ? <RenameProperty d={renaming} onClose={() => setRenaming(null)} /> : null}
      {changing ? <ChangeAddress d={changing} onClose={() => setChanging(null)} /> : null}
      {/* One list: starred deals first (their solid star shows it), then the rest. */}
      {!qn && !tagFilter ? <GettingStarted deals={deals} /> : null}
      {list.length && starredList.length && rest.length ? <>
        <h3 className="dl-group">Starred</h3>
        <div className="dl-list">{starredList.map(row)}</div>
        <h3 className="dl-group dl-group-rest">Other properties</h3>
        <div className="dl-list">{rest.map(row)}</div>
      </> : list.length ? <div className="dl-list">{starredList.concat(rest).map(row)}</div> : null}
      {archNote ? <div className="dl-archnote" role="status" aria-live="polite"><span>Archived <strong>{archNote.lead.name}</strong>. Find it any time under Archived.</span><button type="button" onClick={() => restore(archNote)}>Undo</button></div> : null}
      {archived.length ? (
        <div className="dl-arch">
          <button type="button" className="dl-arch-toggle" aria-expanded={showArch} onClick={() => setShowArch(!showArch)}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="5" rx="1.5" /><path d="M5 9v9a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9M10 13h4" /></svg>
            Archived · {archived.length}<span className="dl-arch-chev" aria-hidden="true">{showArch ? '▴' : '▾'}</span>
          </button>
          {showArch ? <ul className="dl-arch-list">{archived.map((d) => (
            <li key={d.key}>
              <span className="dl-arch-name"><strong>{d.lead.name}</strong><small>{d.all.length} report{d.all.length === 1 ? '' : 's'}{d.lead.arch ? ' · archived ' + new Date(d.lead.arch).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : ''}</small></span>
              {purging === d.key ? <span className="dl-arch-acts"><span className="dl-arch-q">Delete for good? This can’t be undone.</span><button type="button" className="dl-arch-del" onClick={() => purge(d)}>Delete</button><button type="button" onClick={() => setPurging(null)}>Cancel</button></span>
                : <span className="dl-arch-acts"><button type="button" className="dl-arch-restore" onClick={() => restore(d)}>Restore</button><button type="button" onClick={() => setPurging(d.key)}>Delete for good</button></span>}
            </li>
          ))}</ul> : null}
        </div>
      ) : null}
    </div>
  );
}

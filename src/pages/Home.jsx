import Subscribe from '../components/Subscribe.jsx';
import Wordmark from '../components/Wordmark.jsx';
import ProductMark from '../components/ProductMark.jsx';
import BetaTag from '../components/BetaTag.jsx';
import DropZone from '../components/DropZone.jsx';
import { Lock, Check, Arrow, Close, Chat } from '../components/icons.jsx';
import AskChat from '../xray/AskChat.jsx';
import FlagList from '../components/FlagList.jsx';
import AskBadge from '../components/AskBadge.jsx';
import DealList from '../components/DealList.jsx';
import PlaceFind from '../xray/PlaceFind.jsx';
import NewXray from '../components/NewXray.jsx';
import { HeroStart, HeroButtonStart, HeroPreview, MiniReport, MiniCombined, openSampleProperty } from '../components/HeroStart.jsx';
// The button-first start (a single "Try it free" that opens the drop area). ?start=bar shows the older one-line start bar.
const buttonStart = () => { try { return new URLSearchParams(window.location.search).get('start') !== 'bar'; } catch (e) { return true; } };
import { pickUpInbox } from '../xray/inbox.js';
import { EMAIL_IN, NEWSLETTER } from '../lib/features.js';
import { roomCount, seenOf } from '../xray/room.js';
// "3 new" on a report's card when its group chat has posts you haven't seen.
// Signed in, reports only in this browser: one click keeps them in the cloud (the account's "Keep my X-Rays" switch).
const Ok = () => <svg className="hs-ok" width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg>;
function SaveCloud() {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(false);
  const go = async () => { setBusy(true); setErr(false); try { await setSync(true); await pullNow(); } catch (e) { setErr(true); } setBusy(false); };
  return <button type="button" className="textlink save-cloud" disabled={busy} onClick={go} aria-describedby="save-cloud-tip">{busy ? 'Saving…' : err ? 'Try again' : 'Save to the cloud'}<span id="save-cloud-tip" role="tooltip" aria-hidden="true" className="sc-tip">Right now your X-Rays are saved only in this browser. Save them to your account to see them on your phone and other computers. Your original files stay on this device.</span></button>;
}

// Look up an address or a property name for a Location X-Ray (same finder as the New property window).
function AddrGo() {
  const find = useRef(null);
  const go = async () => { const r = find.current && await find.current.submit(); if (r) navigate('/location-xray?street=' + encodeURIComponent(r.street) + '&zip=' + r.zip); };
  return (
    <form className="addr-go addr-go-find" onSubmit={(e) => { e.preventDefault(); go(); }} role="search" aria-label="Look up an address or property">
      <PlaceFind ref={find} id="hgo" onEnter={go} button={<button type="submit" className="btn btn-primary">Go</button>} />
    </form>
  );
}

function RoomNew({ room }) {
  const [n, setN] = useState(0);
  useEffect(() => { let on = true; roomCount(room).then((c) => { if (on && c != null) setN(Math.max(0, c - seenOf(room.id))); }).catch(() => {}); return () => { on = false; }; }, [room.id]);
  return n ? <span className="recent-new" title={n + ' new in the group chat'}>{n} new</span> : null;
}
import { openLink } from '../xray/shareLink.js';
import { buildView, lookItems } from '../xray/metrics.js';
import AskDemo from '../components/AskDemo.jsx';
import { SAMPLE_OM, SAMPLE_RENT_ROLL, SAMPLE_T12, SAMPLE_LOCATION } from '../xray/samples.js';
// The live Ask on the home page's sample deal (answers from its reports; 3 questions per visitor).
// The slim "also included" row under the Ask section.

// Small illustrations for the feature cards (drawn here, 170x76).
const ILL = {
  // A report with a red flag and a "missing" row: the issues stand out.
  flags: <><rect x="10" y="8" width="96" height="60" rx="6" fill="#fff" stroke="#D5DCEB" /><rect x="18" y="16" width="30" height="5" rx="2" fill="#1E3A8A" /><rect x="18" y="28" width="52" height="3" rx="1.5" fill="#D9DFEC" /><rect x="80" y="27" width="18" height="5" rx="2.5" fill="#D9DFEC" /><rect x="15" y="37" width="86" height="11" rx="3" fill="#FDECEC" /><rect x="20" y="40.5" width="40" height="4" rx="2" fill="#E8A3A3" /><rect x="80" y="40" width="18" height="5" rx="2.5" fill="#B42318" /><rect x="18" y="55" width="44" height="3" rx="1.5" fill="#D9DFEC" /><rect x="80" y="54" width="18" height="5" rx="2.5" fill="#D9DFEC" /><path d="M110 42h12" stroke="#9DB0DA" strokeWidth="1.6" strokeDasharray="3 3" /><circle cx="143" cy="42" r="17" fill="#B42318" /><path d="M137 51V33M137 34h11l-2.5 4 2.5 4h-11" stroke="#fff" strokeWidth="2" fill="#fff" strokeLinejoin="round" /></>,
  // Three files flowing into one report.
  comb: <><rect x="10" y="8" width="38" height="18" rx="4" fill="#fff" stroke="#D5DCEB" /><text x="29" y="20.5" fontSize="8.5" fontWeight="700" fill="#1E3A8A" textAnchor="middle" fontFamily="Inter, sans-serif">OM</text><rect x="10" y="29" width="38" height="18" rx="4" fill="#fff" stroke="#D5DCEB" /><text x="29" y="41.5" fontSize="8" fontWeight="700" fill="#1E3A8A" textAnchor="middle" fontFamily="Inter, sans-serif">RR</text><rect x="10" y="50" width="38" height="18" rx="4" fill="#fff" stroke="#D5DCEB" /><text x="29" y="62.5" fontSize="8.5" fontWeight="700" fill="#1E3A8A" textAnchor="middle" fontFamily="Inter, sans-serif">T12</text><path d="M50 17c18 0 18 21 36 21M50 38h36M50 59c18 0 18-21 36-21" stroke="#9DB0DA" strokeWidth="1.6" fill="none" strokeDasharray="3 3" /><rect x="90" y="10" width="70" height="56" rx="6" fill="#1E3A8A" /><rect x="99" y="19" width="34" height="5" rx="2" fill="#fff" /><rect x="99" y="31" width="52" height="3" rx="1.5" fill="#9DB4FF" /><rect x="99" y="38" width="44" height="3" rx="1.5" fill="#9DB4FF" /><rect x="99" y="47" width="15" height="11" rx="2" fill="#3B5BBF" /><rect x="117" y="47" width="15" height="11" rx="2" fill="#3B5BBF" /><rect x="135" y="47" width="16" height="11" rx="2" fill="#3B5BBF" /></>,
  share: <><rect x="10" y="8" width="70" height="60" rx="6" fill="#fff" stroke="#D5DCEB" /><rect x="18" y="16" width="34" height="5" rx="2" fill="#1E3A8A" /><rect x="18" y="27" width="54" height="3" rx="1.5" fill="#D9DFEC" /><rect x="18" y="34" width="46" height="3" rx="1.5" fill="#D9DFEC" /><rect x="18" y="44" width="16" height="16" rx="2" fill="#EEF2FA" /><rect x="38" y="44" width="16" height="16" rx="2" fill="#EEF2FA" /><rect x="58" y="44" width="14" height="16" rx="2" fill="#EEF2FA" /><path d="M84 38h22" stroke="#9DB0DA" strokeWidth="1.6" strokeDasharray="3 3" /><rect x="108" y="26" width="54" height="24" rx="12" fill="#1E3A8A" /><path d="M121 40l5-4M119.5 39a3 3 0 0 1 0-4l2-2a3 3 0 0 1 4 4M127.5 35a3 3 0 0 1 0 4l-2 2a3 3 0 0 1-4-4" stroke="#fff" strokeWidth="1.5" fill="none" strokeLinecap="round" /><rect x="133" y="35.5" width="20" height="4" rx="2" fill="#9DB4FF" /></>,
  mail: <><rect x="20" y="14" width="78" height="50" rx="6" fill="#fff" stroke="#D5DCEB" /><path d="M22 17l37 26 37-26" stroke="#9DB0DA" strokeWidth="1.6" fill="none" /><rect x="74" y="6" width="30" height="20" rx="4" fill="#1E3A8A" /><text x="89" y="20" fontSize="9" fontWeight="700" fill="#fff" textAnchor="middle" fontFamily="Inter, sans-serif">OM</text><path d="M108 40h18" stroke="#9DB0DA" strokeWidth="1.6" strokeDasharray="3 3" /><path d="M124 36l4 4-4 4" stroke="#9DB0DA" strokeWidth="1.6" fill="none" /><circle cx="146" cy="40" r="14" fill="#1E3A8A" /><path d="M140 40l4 4 8-8" stroke="#fff" strokeWidth="2.2" fill="none" strokeLinecap="round" strokeLinejoin="round" /></>,
  loc: <><rect x="10" y="8" width="150" height="60" rx="6" fill="#fff" stroke="#D5DCEB" /><path d="M10 46c30-10 50 8 80-4s50-6 70-2" stroke="#D9DFEC" strokeWidth="7" fill="none" /><path d="M58 8v60M112 8v60" stroke="#EEF2FA" strokeWidth="5" /><rect x="22" y="16" width="20" height="14" rx="2" fill="#EEF2FA" /><rect x="122" y="18" width="26" height="16" rx="2" fill="#EEF2FA" /><circle cx="85" cy="34" r="20" fill="#1E3A8A" fillOpacity=".08" /><path d="M85 46s-9-7.6-9-14a9 9 0 0 1 18 0c0 6.4-9 14-9 14z" fill="#1E3A8A" /><circle cx="85" cy="31.5" r="3.2" fill="#fff" /></>,
  lock: <><rect x="36" y="10" width="50" height="58" rx="5" fill="#fff" stroke="#D5DCEB" /><rect x="44" y="20" width="26" height="4" rx="2" fill="#C9D5F0" /><rect x="44" y="30" width="34" height="3" rx="1.5" fill="#E3E8F2" /><rect x="44" y="37" width="30" height="3" rx="1.5" fill="#E3E8F2" /><rect x="44" y="44" width="32" height="3" rx="1.5" fill="#E3E8F2" /><path d="M98 38h14" stroke="#9DB0DA" strokeWidth="1.6" strokeDasharray="3 3" /><path d="M128 16l18 7v13c0 11-8 18-18 22-10-4-18-11-18-22V23z" fill="#1E3A8A" /><rect x="121" y="32" width="14" height="11" rx="2" fill="#fff" /><path d="M124 32v-3a4 4 0 0 1 8 0v3" stroke="#fff" strokeWidth="2" fill="none" /></>,
};
const FEATS = [
  { ill: 'flags', t: 'Catch the key issues right away', d: 'Every report flags the numbers that don’t add up, lists what’s missing, and gives you the questions to ask the seller.' },
  { ill: 'comb', t: 'One property, one combined report', d: 'Add the OM, rent roll and T12 and they line up on one page, so you see where the pro forma and the actuals disagree.' },
  { ill: 'share', t: GROUP_CHAT ? 'Share a live link and collaborate' : 'Share it in one link', d: GROUP_CHAT ? 'Send any report as one link. Your team opens it with no account, and talks the deal through right on the report.' : 'Send any report as one link, with or without the original files. Anyone can open it, no account needed.' },
  { ill: 'loc', t: 'Location resources built in', d: 'Owner, tax, parcel and listing links for every address, plus maps, the census profile and what’s nearby.' },
  EMAIL_IN ? { ill: 'mail', t: 'Email it in', d: 'Forward any email with an OM, rent roll or T12 attached. The X-Ray lands in your list, and we email you when it’s ready.' } : null,
];
const SAMPLE_ASK = { key: 'sample:deal', sample: true, name: 'Sample Gardens Apartments', title: 'Sample deal', att: null, obj: { t: 'combined', p: [{ t: 'om', d: SAMPLE_OM }, { t: 'rent_roll', d: SAMPLE_RENT_ROLL }, { t: 't12', d: SAMPLE_T12 }, { t: 'location', d: SAMPLE_LOCATION }] } };
import { loadChat } from '../xray/askChat.js';
const chatCount = (id) => loadChat(id).length;
import { XRAYS } from '../lib/tools.js';
import { linkProps, navigate } from '../lib/router.js';
import { setPending, setPendingDeal } from '../lib/pending.js';
import { useEffect, useState, useRef } from 'react';
import HomeSponsor from '../components/HomeSponsor.jsx';
import { SPONSORS_ON } from '../lib/sponsors.js';
import { useAccount, setSync } from '../lib/account.js';
import { pullNow } from '../lib/sync.js';
import { GROUP_CHAT, TOUR } from '../lib/features.js';

import { AccountNav, FeedbackBtn } from '../components/Chrome.jsx';
import { listRecent, removeRecent, toggleStar, groupOf, openHref, saveCombined, RECENT_EVT, updateRecent } from '../xray/recent.js';

// Units for a saved run: what was typed, else what the summary line recorded.
const unitsOf = (r) => { if (Number(r.units) > 0) return Number(r.units).toLocaleString('en-US'); const m = /([\d,]+) units/.exec(r.detail || ''); return m ? m[1] : ''; };
const clock = (t) => new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
// Today, Yesterday, then the date.
const when = (t) => {
  const d = new Date(t), now = new Date();
  const days = Math.round((new Date(now.toDateString()) - new Date(d.toDateString())) / 86400000);
  return days === 0 ? 'Today' : days === 1 ? 'Yesterday' : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
};

export default function Home({ onFeedback }) {
  const { paywall, account, beta } = useAccount();
  const onFile = (f) => { setPending(f); navigate('/x-ray'); };
  const onFiles = (fs) => { setPendingDeal(fs); navigate('/deal'); };
  const [recent, setRecent] = useState(listRecent);
  // One row per property: its most recently changed case, with a count when there are several.
  const groups = (() => { const m = new Map(); recent.forEach((x) => { const g = groupOf(x); const had = m.get(g); if (!had) m.set(g, { r: x, n: 1, all: [x] }); else { had.n += 1; had.all.push(x); if ((x.updated || x.when || 0) > (had.r.updated || had.r.when || 0)) had.r = x; } }); return [...m.values()]; })();
  // Search Your X-Rays: appears once there are more than 10, matches the name, details and report type.
  const [q, setQ] = useState('');
  const qn = q.trim().toLowerCase();
  const shown = qn ? groups.filter(({ r, all }) => all.some((x) => [x.name, x.detail, x.title, x.facts].join(' ').toLowerCase().includes(qn))) : groups;
  // Returning users (signed in, or with reports in this browser) get a working start page:
  // a compact top with the drop box and their reports first. The pitch sections stay one click away.
  const autoReturning = !!account || recent.length > 0;
  // Review switch (internal): /?review=on shows a "View as" bar on the home page in this browser, /?review=off hides it.
  const [review] = useState(() => { try { const q = new URLSearchParams(window.location.search).get('review'); if (q === 'on') localStorage.setItem('perdoor.review', '1'); if (q === 'off') { localStorage.removeItem('perdoor.review'); localStorage.removeItem('perdoor.reviewAs'); } return localStorage.getItem('perdoor.review') === '1'; } catch (e) { return false; } });
  const [viewAs, setViewAs] = useState(() => { try { return localStorage.getItem('perdoor.reviewAs') || ''; } catch (e) { return ''; } });
  const pickView = (v) => { setViewAs(v); try { if (v) localStorage.setItem('perdoor.reviewAs', v); else localStorage.removeItem('perdoor.reviewAs'); } catch (e) { /* ignore */ } window.scrollTo(0, 0); };
  const returning = review && viewAs ? viewAs === 'returning' : autoReturning;
  const [tour, setTour] = useState(false);
  // Email it in: X-Rays from forwarded emails are picked up and saved here when you open perdoor.
  const [fromMail, setFromMail] = useState(0);
  useEffect(() => { if (!account || !EMAIL_IN) return; pickUpInbox().then((n) => { if (n) { setRecent(listRecent()); setFromMail(n); setTimeout(() => setFromMail(0), 8000); } }); }, [account]);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => { const on = () => setScrolled(window.scrollY > 4); on(); window.addEventListener('scroll', on, { passive: true }); return () => window.removeEventListener('scroll', on); }, []);
  const compact = returning && !tour;
  const hideTour = () => { setTour(false); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  const showTour = () => { setTour(true); setTimeout(() => { const el = document.querySelector('.tools-band'); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 60); };
  // The footer's "See what perdoor does" (signed in): opens the tour here, or arrives with ?tour=1.
  useEffect(() => {
    const on = () => showTour();
    if (TOUR) window.addEventListener('perdoor:tour', on);
    try { if (TOUR && new URLSearchParams(window.location.search).get('tour') === '1') { window.history.replaceState(null, '', '/'); setTimeout(showTour, 300); } } catch (e) { /* ignore */ }
    return () => window.removeEventListener('perdoor:tour', on);
  }, []);
  const [chatId, setChatId] = useState(null);
  const [, setChatTick] = useState(0);
  const [confirming, setConfirming] = useState(null); // url of the run waiting for a yes
  // Combine: pick two or more saved X-Rays and put them in one report. The originals stay as they are.
  const [combining, setCombining] = useState(false);
  const [picked, setPicked] = useState([]);
  const isCombined = (r) => Array.isArray(r.parts);
  const canCombine = groups.filter(({ r }) => !isCombined(r)).length >= 2;
  const pick = (id) => { setSure(false); setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id])); };
  const stopCombining = () => { setCombining(false); setPicked([]); setSure(false); };
  // Reports kept in the account can arrive a moment after the page opens.
  useEffect(() => { const on = () => setRecent(listRecent()); window.addEventListener(RECENT_EVT, on); return () => window.removeEventListener(RECENT_EVT, on); }, []);
  // Coming back with the browser's Back button can restore this page as it was left: refresh the list and leave Combine mode.
  useEffect(() => {
    const on = (e) => { if (e.persisted) { setRecent(listRecent()); setCombining(false); setPicked([]); } };
    window.addEventListener('pageshow', on);
    return () => window.removeEventListener('pageshow', on);
  }, []);
  const SHORT = { 'OM X-Ray': 'OM', 'Rent Roll X-Ray': 'Rent Roll', 'T12 X-Ray': 'T12', 'Location X-Ray': 'Location' };
  const RANK = { 'OM X-Ray': 0, 'Location X-Ray': 1, 'Rent Roll X-Ray': 2, 'T12 X-Ray': 3 };
  const [sure, setSure] = useState(false); // different properties: asked once
  const norm = (x) => String(x || '').toLowerCase().replace(/\b(apartments?|apts?|the|homes|residences|community|at)\b/g, '').replace(/[^a-z0-9]/g, '');
  const chosenNow = recent.filter((x) => picked.includes(x.id));
  const mixed = [...new Set(chosenNow.filter((x) => x.title !== 'Location X-Ray').map((x) => norm(x.name)).filter(Boolean))].length > 1;
  const makeCombined = () => {
    const chosen = chosenNow.slice().sort((a, b) => (RANK[a.title] ?? 9) - (RANK[b.title] ?? 9));
    if (chosen.length < 2) return;
    if (mixed && !sure) { setSure(true); return; }
    const lead = chosen.find((x) => x.title !== 'Location X-Ray') || chosen[0];
    const id = saveCombined({ name: lead.name, parts: chosen, detail: chosen.map((x) => SHORT[x.title] || x.title).join(' · '), units: lead.units });
    // Saved first, then opened in place: Back returns to a fresh home page with the combined set at the top.
    setRecent(listRecent());
    stopCombining();
    navigate(openHref({ url: '/combined', id }));
  };
  return (
    <main>
      {review ? <div className="rv-bar no-print" role="group" aria-label="Review the home page as"><span>View as</span>{[['', 'Automatic'], ['new', 'New visitor'], ['returning', 'Returning']].map(([v, l]) => <button key={v} type="button" className={viewAs === v ? 'on' : ''} aria-pressed={viewAs === v} onClick={() => pickView(v)}>{l}</button>)}<a href="/?review=off">Hide</a></div> : null}
      {/* Signed-in home: a slim header that stays at the top while the X-Rays scroll under it. */}
      {returning ? <header className={'home-head no-print' + (scrolled ? ' scrolled' : '')}><div className="wrap home-head-in"><span className="hero-logo"><ProductMark width={104} /><BetaTag /></span><span className="home-head-r"><FeedbackBtn /><AccountNav /></span></div></header> : null}
      {compact ? null : <>
      <section className={'hero' + (returning ? ' hero-compact hero-light' : ' hero-v2 hero-solo')} aria-label="Upload a document">
        <div className="hero-photo" aria-hidden="true" />
        {returning ? null : <div className="wrap hero-nav hero-nav-solo"><div className="hero-lockup"><div className="hero-mark"><Wordmark width="100%" per="rgba(255,255,255,0.62)" door="#FFFFFF" label="perdoor" /><span className="scan" aria-hidden="true" /></div><span className="hero-sep" aria-hidden="true" /><span className="hero-prod">Screen</span></div><span className="hero-nav-r"><AccountNav dark /></span></div>}
        <div className="wrap hero-in">
          <div className="hero-copy">
            {!returning && beta ? <span className="hero-beta"><span className="hero-beta-dot" aria-hidden="true" />Private beta</span> : null}
            {returning ? <h1 className="sr-only">perdoor</h1> : <h1>Screen any multifamily asset in&nbsp;90&nbsp;seconds.</h1>}
            {returning ? null : buttonStart() ? <HeroButtonStart onFile={onFile} onFiles={onFiles} /> : <HeroStart onFile={onFile} onFiles={onFiles} />}
          </div>
          {!returning ? null : <div className="drop-col">
            <div className="drop-card">
              <DropZone onFile={onFile} onFiles={onFiles} compact={returning} title={returning ? 'Drop an OM, rent roll or T12' : 'Drop your files here'} chip="PDF, Excel or CSV" />
            </div>
            {returning ? <AddrGo /> : null}
          </div>}
        </div>
      </section>
      </>}

      <HomeSponsor />
      <section className={'wrap tools' + (recent.length && returning ? '' : ' no-recent') + (returning ? ' tools-compact' : '')} aria-label="Tools">
        {recent.length && returning ? (
          <section className="recent" aria-label="Your recent X-Rays">
            <div className="recent-head rh-clean"><h2 className="rh-title">Your properties<span id="rh-count" className="rh-count" /></h2><span className="rh-right"><span id="rh-sort" /><NewXray zone onFile={onFile} onFiles={onFiles} />{account && !account.sync ? <SaveCloud /> : null}</span></div>{fromMail ? <p className="from-mail" role="status">✓ {fromMail === 1 ? '1 X-Ray from your email was added.' : fromMail + ' X-Rays from your email were added.'}</p> : null}
            {combining ? <p className="recent-hint">Tick the reports to put together, then make one report from them. Your originals stay as they are.</p> : null}
            {!combining ? <DealList recent={recent} setRecent={setRecent} onChat={(id) => setChatId(id)} /> : null}
            {combining && groups.length > 10 ? <div className="recent-search"><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search your properties" aria-label="Search your X-Rays" />{qn && !shown.length ? <span>No reports match “{q.trim()}”.</span> : null}</div> : null}
            {(combining ? [shown.filter((g) => g.r.starred), shown.filter((g) => !g.r.starred)] : []).filter((part) => part.length).map((part, pi) => (
            <div key={pi} className="recent-part">
            {!pi && part[0].r.starred ? <p className="recent-group">Starred</p> : null}
            <div className={'recent-list' + (combining ? ' picking' : '') + (pi && shown.some((g) => g.r.starred) ? ' recent-rest' : '')}>
              {part.map(({ r, n, all }) => {
                const to = openHref(r);
                return (
                  <div key={r.id} className={'recent-wrap' + (combining && picked.includes(r.id) ? ' picked' : '') + (combining && isCombined(r) ? ' off' : '')}>
                    <a className="recent-item" href={to} aria-disabled={combining && isCombined(r) ? 'true' : undefined} onClick={(e) => { e.preventDefault(); if (combining) { if (!isCombined(r)) pick(r.id); return; } window.location.assign(to); }}>
                      {combining && !isCombined(r) ? <span className={'recent-box' + (picked.includes(r.id) ? ' on' : '')} role="checkbox" aria-checked={picked.includes(r.id)} aria-label={'Include ' + r.name}>{picked.includes(r.id) ? <Check size={12} color="#FFFFFF" /> : null}</span> : null}
                      <span className={'recent-type' + (isCombined(r) ? ' is-combined' : '')}>{isCombined(r) ? 'Combined Property Report' : String(r.title || 'X-Ray').replace(/ X-Ray$/, '')}</span>
                      <span className="recent-main"><strong>{r.name}{unitsOf(r) ? <span className="recent-units"> – {unitsOf(r)} units</span> : null}{n > 1 ? <span className="recent-cases">{n} cases</span> : null}</strong>{r.detail ? <small>{String(r.detail).replace(/^\s*[\d,]+ units(\s·\s)?/, '')}</small> : null}</span>
                      <span className="recent-side">{GROUP_CHAT && r.room && !combining ? <RoomNew room={r.room} /> : null}<span className="rb-flag">{r.looks > 0 ? <FlagList count={r.looks} items={r.lookList} load={() => openLink(r.url).then((o) => { const items = o && o.t && o.t !== 'combined' ? lookItems(buildView(o.t, o.d)) : []; if (items.length) updateRecent(r.id, { looks: items.length, lookList: items }); return items; })} /> : null}</span><span className="rb-ask">{combining ? <span className="rb-slot" /> : <AskBadge name={r.name} questions={loadChat(r.id).map((t) => t && t.q)} onOpen={() => setChatId(r.id)} />}</span><span className="recent-date" title={r.updated ? 'Run ' + when(r.when) + ', ' + clock(r.when) + ' · updated ' + when(r.updated) + ', ' + clock(r.updated) : 'Run ' + when(r.when) + ', ' + clock(r.when)}>{r.updated ? <><em>Updated</em> {when(r.updated)}</> : when(r.when)}</span></span>
                    </a>
                    {combining ? null : <>
                    <button type="button" className={'recent-star' + (r.starred ? ' on' : '')} aria-pressed={!!r.starred} aria-label={(r.starred ? 'Unstar ' : 'Star ') + r.name} title={r.starred ? 'Starred: kept at the front' : 'Star to keep it'} onClick={() => setRecent(toggleStar(r.id))}>
                      <svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5l2.6 5.3 5.9.9-4.25 4.15 1 5.85L12 16.9l-5.25 2.8 1-5.85L3.5 9.7l5.9-.9z" fill={r.starred ? '#1E3A8A' : 'none'} stroke={r.starred ? '#1E3A8A' : 'currentColor'} strokeWidth="1.8" strokeLinejoin="round" /></svg>
                    </button>
                    <button type="button" className="recent-x" aria-label={'Remove ' + r.name + ' from recent X-Rays'} title="Remove" onClick={() => setConfirming(r.id)}><Close size={13} /></button>
                    </>}
                    {confirming === r.id ? (
                      <div className="recent-confirm" role="alertdialog" aria-label={'Remove ' + r.name + '?'} onKeyDown={(e) => { if (e.key === 'Escape') setConfirming(null); }}>
                        <span>Remove <strong>{r.name}</strong>{n > 1 ? ' and its ' + n + ' cases' : ''}? This can’t be undone.</span>
                        <button type="button" className="rc-yes" autoFocus onClick={() => { setRecent(removeRecent(r.id)); setConfirming(null); }}>Remove</button>
                        <button type="button" className="rc-no" onClick={() => setConfirming(null)}>Cancel</button>
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
            </div>
            ))}
            {combining ? (
              <div className="recent-bar" role="toolbar" aria-label="Combine reports">
                <span>{picked.length < 2 ? (picked.length ? '1 selected. Pick one more.' : 'Pick 2 or more reports.') : sure && mixed ? <>These look like different properties: {[...new Set(chosenNow.filter((x) => x.title !== 'Location X-Ray').map((x) => x.name))].join(' and ')}.</> : picked.length + ' selected'}</span>
                <button type="button" className="btn btn-primary" disabled={picked.length < 2} onClick={makeCombined}>{sure && mixed ? 'Combine anyway' : 'Make one report'}</button>
                <button type="button" className="btn btn-ghost" onClick={stopCombining}>Cancel</button>
              </div>
            ) : null}
          </section>
        ) : null}
        {!recent.length && compact ? <section className="recent" aria-label="Your properties"><div className="recent-head rh-clean"><h2 className="rh-title">Your properties</h2><span className="rh-right"><NewXray zone onFile={onFile} onFiles={onFiles} /></span></div><p className="recent-empty">Your reports will show here after you run one. Press New property to start with an OM, rent roll, T12 or an address.</p></section> : null}
        {TOUR && returning && (tour || !(account || recent.length)) ? <div className="home-tour"><button type="button" className="textlink" onClick={tour ? hideTour : showTour} aria-expanded={tour}>{tour ? <>Hide what perdoor does <span aria-hidden="true">↑</span></> : <>See what perdoor does <span aria-hidden="true">→</span></>}</button></div> : null}
        {compact ? null : <>
        <section className="tools-band" aria-label="Full reports in 90 seconds" style={{ display: 'flex', flexDirection: 'column', gap: 28 }}>
          <div className="tools-lead"><h2 className="h2-big">Full reports in <span className="accent">90 seconds</span></h2></div>
          <div className="prev-grid">
            {XRAYS.filter((t) => !t.hidden).map((t) => (
              <article key={t.id} className="pcard">
                <div className="pcard-head"><span className="pcard-name"><b className="pcard-main">{t.main}</b> <span className="xr">X-Ray</span></span></div>
                <a className="pcard-prev" {...linkProps(t.path + '?sample=1')} aria-label={'See a sample ' + t.name}>
                  <MiniReport type={t.type} />
                  <span className="pcard-sample">See a sample <Arrow size={13} /></span>
                </a>
                <div className="pcard-body">
                  <ul className="checks">{t.rows.map((r) => <li key={r}><Check size={18} color="#1E3A8A" />{r}</li>)}</ul>
                </div>
              </article>
            ))}
          </div>
          {/* The four reports flow into one: the Combined Property Report. */}
          <svg className="cmb-flow" viewBox="0 0 400 44" preserveAspectRatio="none" aria-hidden="true"><path d="M50 0V22H350V0M150 0V22M250 0V22M200 22V44" fill="none" stroke="#9DB0DA" strokeWidth="1.6" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" /></svg>
          <article className="pcard pcard-comb">
            <div className="pcard-comb-l">
              <div className="pcard-head"><span className="pcard-name"><b className="pcard-main">Combined</b> <span className="xr">Property Report</span></span></div>
              <p className="pcard-comb-sub">Add two or more reports to a property and perdoor puts them together on one page, with a short read on the deal up top.</p>
              <ul className="checks">{['Pro forma vs. actuals, side by side', 'Every closer look in one list', 'A short read on the property up top', 'Download or share it as one report'].map((r) => <li key={r}><Check size={18} color="#1E3A8A" />{r}</li>)}</ul>
            </div>
            <button type="button" className="pcard-prev pcard-comb-prev" onClick={openSampleProperty} aria-label="See the sample Combined Property Report">
              <MiniCombined />
              <span className="pcard-sample">See the full sample <Arrow size={13} /></span>
            </button>
          </article>
        </section>
        <section className="ask-band ix" aria-labelledby="ask-band-h">
          <div className="ask-photo" aria-hidden="true" />
          <div className="ix-head">
            <h2 id="ask-band-h" className="h2-big">Dig into the deal</h2>
          </div>
          <div className="ix-grid">
            <div className="ix-col">
              <h3 className="ix-h">Chat with your <span className="accent">deal</span></h3>
              <p className="ix-p">Ask your documents and the reports anything.</p>
              <AskDemo />
            </div>
            <div className="ix-col">
              <h3 className="ix-h">Closer Look <span className="accent">flags</span></h3>
              <p className="ix-p">Spots what’s unusual.</p>
              <div className="fd-window" aria-label="Example: a report with Closer Look flags">
                <div className="ad-bar" aria-hidden="true"><span>perdoor · OM X-Ray</span></div>
                <div className="fd-body" aria-hidden="true">
                  <div className="fd-name"><strong>Sample Gardens Apartments</strong><span className="fd-badge"><svg viewBox="0 0 16 16" width="11" height="11" aria-hidden="true"><path d="M3.5 14.5V2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /><path d="M3.5 2.6h8.2l-1.9 3 1.9 3H3.5" fill="currentColor" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" /></svg>4</span></div>
                  <div className="fd-kpis">
                    <div className="fd-k"><span>Broker cap rate</span><b>6.25%</b></div>
                    <div className="fd-k on"><span>Cap rate on actuals<i className="fd-f"><svg viewBox="0 0 16 16" width="11" height="11" aria-hidden="true"><path d="M3.5 14.5V2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /><path d="M3.5 2.6h8.2l-1.9 3 1.9 3H3.5" fill="currentColor" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" /></svg></i></span><b>5.70%</b>
                    </div>
                    <div className="fd-k on"><span>NOI gap<i className="fd-f"><svg viewBox="0 0 16 16" width="11" height="11" aria-hidden="true"><path d="M3.5 14.5V2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /><path d="M3.5 2.6h8.2l-1.9 3 1.9 3H3.5" fill="currentColor" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" /></svg></i></span><b>$132,699</b></div>
                    <div className="fd-k"><span>Occupancy</span><b>93.3%</b></div>
                  </div>
                  <div className="fd-rows">
                    <div className="fd-r"><span>Item</span><span>Pro forma</span><span>Actual</span></div>
                    <div className="fd-r on"><span><i className="fd-f"><svg viewBox="0 0 16 16" width="11" height="11" aria-hidden="true"><path d="M3.5 14.5V2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /><path d="M3.5 2.6h8.2l-1.9 3 1.9 3H3.5" fill="currentColor" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" /></svg></i>Average rent</span><span>$1,825</span><span>$1,648</span></div>
                    <div className="fd-r"><span>Other income / door</span><span>$62</span><span>$59</span></div>
                    <div className="fd-r"><span>Payroll / door</span><span>$1,050</span><span>$1,062</span></div>
                    <div className="fd-r on fd-tipped"><span><i className="fd-f"><svg viewBox="0 0 16 16" width="11" height="11" aria-hidden="true"><path d="M3.5 14.5V2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /><path d="M3.5 2.6h8.2l-1.9 3 1.9 3H3.5" fill="currentColor" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" /></svg></i>Real estate taxes</span><span>$260,000</span><span>$260,000</span>
                      <div className="fd-tip"><strong>Closer look</strong>Pro forma taxes are flat to actual. A sale often triggers a reassessment, so taxes can rise after closing.</div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
          {GROUP_CHAT ? <section className="room-band" aria-label="Work solo, or bring in the team with a group chat">
          <div className="ix-share ix-room">
            <div className="ix-col">
              <h3 className="ix-h">Work solo. Or bring in the <span className="accent">team</span>.</h3>
              <p className="ix-p">Simple team work area that works like your cell phone text messaging.</p>
            </div>
            <div className="wr-window gcx" aria-label="Example: a report with its group chat">
              <div className="ad-bar" aria-hidden="true"><span>perdoor · Group chat</span></div>
              <div className="wr-top" aria-hidden="true">
                <strong>Sample Gardens Apartments</strong><span className="wr-sub">OM, Rent Roll, T12</span>
                              </div>
              <div className="wr-body" aria-hidden="true">
                <div className="wr-main">
                  <div className="wr-card">
                    <span className="wr-kick">PROPERTY REPORT</span>
                    <div className="wr-kpis"><div><span>Asking price</span><b>$24.0M</b></div><div><span>Per door</span><b>$200,000</b></div><div><span>T12 NOI</span><b>$1.37M</b></div></div>
                  </div>
                  <div className="wr-card">
                    <span className="wr-kick">CLOSER LOOK</span>
                    <div className="wr-flag"><span><b>Repairs &amp; maintenance.</b> July was $30,000, 5x a typical month.</span><em className="on">Discuss · 2</em></div>
                    <div className="wr-flag"><span><b>Real estate taxes.</b> A sale may trigger reassessment.</span><em>Discuss</em></div>
                    <div className="wr-flag"><span><b>Average rent.</b> Pro forma is 10.7% above actual.</span><em>Discuss</em></div>
                  </div>
                </div>
                <div className="wr-side">
                  <div className="gcx-head"><b>Group chat</b><span className="wr-avs"><i className="a1">JD<u /></i><i className="a2">DL<u /></i><i className="a3">MR</i></span><b className="wr-inv">Invite</b></div>
                  <div className="wr-msgs">
                    <div className="wr-m"><i className="a2">DL</i><div><p><strong>Dana Lee</strong> 10:42</p><p>Can we confirm the renovation budget before Thursday’s call?</p></div></div>
                    <div className="wr-m"><i className="a3">MR</i><div><p><strong>Marco Ruiz</strong> 10:47</p><p>What’s NOI with July repairs backed out?</p></div></div>
                    <div className="wr-m pd"><i className="pd">pd</i><div><p><strong>perdoor</strong> 10:47</p><p>$1,391,001, a 5.80% cap on the asking price. <span className="ad-cite">T12 · line 8</span></p></div></div>
                    <div className="wr-m"><i className="a2">DL</i><div><p><strong>Dana Lee</strong> 10:52</p><p className="wr-file"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M21 12.5l-8.5 8.5a6 6 0 0 1-8.5-8.5l9-9a4 4 0 0 1 5.7 5.7l-9 9a2 2 0 0 1-2.8-2.8l8.3-8.3" /></svg>Lender term sheet.pdf</p></div></div>
                  </div>
                  <div className="wr-input gcx-in"><span>Message the group…</span><div className="gcx-acts"><i><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M21 12.5l-8.5 8.5a6 6 0 0 1-8.5-8.5l9-9a4 4 0 0 1 5.7 5.7l-9 9a2 2 0 0 1-2.8-2.8l8.3-8.3" /></svg></i><em className="gcx-ask"><i className="pd">pd</i>Ask perdoor</em><b>Send</b></div></div>
                </div>
              </div>
            </div>
          </div>
        </section> : null}
        <section className="feat-strip" aria-label="Also included">
          {FEATS.filter(Boolean).map((f) => (
            <div key={f.t} className="feat">
              <span className="feat-ill" aria-hidden="true"><svg viewBox="0 0 170 76" width="170" height="76">{ILL[f.ill]}</svg></span>
              <strong>{f.t}</strong>
              <span>{f.d}</span>
            </div>
          ))}
        </section>
        {NEWSLETTER ? <Subscribe src="home" /> : null}
        {returning ? <div className="home-tour home-tour-end"><button type="button" className="btn btn-ghost" onClick={hideTour}><span aria-hidden="true">↑</span> Back to Your properties</button></div> : null}
        </>}


      </section>
      {chatId === 'sample' ? <AskChat shared={SAMPLE_ASK} onClose={() => setChatId(null)} /> : chatId ? <AskChat id={chatId} onClose={() => { setChatId(null); setChatTick((n) => n + 1); }} /> : null}
    </main>
  );
}

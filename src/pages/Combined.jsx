import PropLine, { propInfo } from '../xray/PropLine.jsx';
import { createPortal } from 'react-dom';
import { useDhSlot } from '../lib/dhSlot.js';
import { markOnb } from '../lib/onboard.js';
import FileIcon from '../components/FileIcon.jsx';
import { useEffect, useMemo, useRef, useState } from 'react';
import Results from '../xray/Results.jsx';
import { buildView } from '../xray/metrics.js';
import { makeCombinedShareUrl, openLink } from '../xray/shareLink.js';
import { DEFAULT_OPTIONS, loadOptions } from '../xray/options.js';
import PreparedEdit from '../xray/PreparedEdit.jsx';
import AddToDeal from '../xray/AddToDeal.jsx';
import { Sliders, Chat } from '../components/icons.jsx';
import { findRecent, updateRecent, staleParts, notesOf, onNotes, removeNote, addOwnNote, editNote, markSeen } from '../xray/recent.js';
import { runXray } from '../xray/client.js';
import { savePdf, planPages, pdfWaitPage } from '../xray/pdf.js';
import { linkProps, navigate } from '../lib/router.js';
import { Back } from '../components/icons.jsx';
import DownloadMenu from '../components/DownloadMenu.jsx';
import { modelInputs, inputsTsv } from '../xray/modelInputs.js';
const copyText = async (str) => { try { await navigator.clipboard.writeText(str); } catch (e) { const ta = document.createElement('textarea'); ta.value = str; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); } catch (e2) { /* ignore */ } ta.remove(); } };
import Attachments from '../xray/Attachments.jsx';
import AskChat from '../xray/AskChat.jsx';
import AskNotes from '../xray/AskNotes.jsx';
import Review from '../xray/Review.jsx';
import RoomPanel from '../xray/RoomPanel.jsx';
import { GROUP_CHAT } from '../lib/features.js';

import { chatContext, sharedContext } from '../xray/askChat.js';
import { newRoom, roomTag, useRoom, useHere } from '../xray/room.js';
import { getFiles, getFile } from '../xray/fileStore.js';
import { openHref } from '../xray/recent.js';
import Share from '../components/Share.jsx';
import DealTrack from '../xray/DealTrack.jsx';
import { lookItems } from '../xray/metrics.js';
import { dealOf } from '../components/DealList.jsx';
import PrintHeader, { PrintFooter } from '../components/PrintHeader.jsx';
import { slug } from '../lib/fmt.js';
import { track } from '../lib/track.js';

// A combined report: several saved X-Rays of one deal on one page, with a short "at a glance" up top.
// It keeps its own copy of each report, so the originals in Your X-Rays are never changed.
// Dotted leader between a contents line and its page number (as text, so the PDF draws it too).
const DOTS = ' .'.repeat(120);
// Default order tells the deal the way a memo does: the offering, where it is, what's in place, how it runs.
const ORDER = { om: 0, location: 1, rent_roll: 2, t12: 3 };
const SHORT = { om: 'OM', rent_roll: 'Rent Roll', t12: 'T12', location: 'Location' };

// The figures and notes of one report as plain text, for the executive summary. Only what the report already shows.
const flat = (x, depth = 0) => {
  if (x == null || x === '' || depth > 4) return '';
  if (typeof x === 'string' || typeof x === 'number') return String(x);
  if (Array.isArray(x)) return x.map((y) => flat(y, depth + 1)).filter(Boolean).join('; ');
  if (typeof x === 'object') {
    if (x.l && x.v) return x.l + ': ' + x.v + (x.sub ? ' (' + flat(x.sub, depth + 1) + ')' : '');
    return Object.entries(x).filter(([k]) => !/^(key|id|color|refs|w|m|months|polys|lat|lng|point)$/.test(k)).map(([k, v]) => { const t = flat(v, depth + 1); return t ? k + ': ' + t : ''; }).filter(Boolean).join(', ');
  }
  return '';
};
const digestOf = (parts) => parts.map((p) => {
  const v = p.view;
  const pick = ['facts', 'kpis', 'exec', 'compare', 'checks', 'notes', 'mixTotal', 'trade', 'status', 'demo', 'drive', 'market', 'jobs', 'near'];
  return ('### ' + v.title + ': ' + v.name + '\n' + pick.filter((k) => v[k]).map((k) => k + ': ' + flat(v[k])).join('\n')).slice(0, 6000);
}).join('\n\n');

const openPart = openLink;

// A saved combined report (from Your X-Rays): open each part's link, then show them together.
export default function Combined({ search }) {
  const entry = findRecent(search.get('e'));
  const [parts, setParts] = useState(null);
  const [failed, setFailed] = useState(0);
  useEffect(() => {
    if (!entry || !Array.isArray(entry.parts)) return;
    let off = false;
    Promise.all(entry.parts.map((p) => openPart(p.url).then((o) => ({ src: p.url, type: o.t, data: o.d, uw: o.a || null, opts: { ...DEFAULT_OPTIONS, ...(o.o || {}) } })).catch(() => null)))
      .then((list) => { if (off) return; setFailed(list.filter((x) => !x).length); setParts(list.filter(Boolean)); });
    return () => { off = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (!entry || !Array.isArray(entry.parts)) {
    return (
      <main className="tool-main" style={{ paddingTop: 48 }}>
        <h1 className="page-title">Combined Property Report not found</h1>
        <p className="page-blurb">Combined Property Reports are saved in the browser where they were made. <a {...linkProps('/')}>Back to Your properties</a>.</p>
      </main>
    );
  }
  const stale = staleParts(entry);
  const refresh = () => { updateRecent(entry.id, { parts: entry.parts.map((p, i) => { const st = stale.find((x) => x.i === i); return st ? { ...p, url: st.url, name: st.name } : p; }), summary: undefined }); window.location.reload(); };
  return <CombinedView stale={stale.length ? { n: stale.length, names: stale.map((x) => x.title.replace(/ X-Ray$/, '')), onUpdate: refresh } : null} name={entry.name} when={entry.when} count={entry.parts.length} parts={parts} failed={failed} summary={entry.summary} onSummary={(t) => updateRecent(entry.id, { summary: t })} have={entry.parts.map((x) => ({ id: x.src, url: x.url, title: x.title, name: x.name }))} onAdd={(more) => { updateRecent(entry.id, { parts: [...entry.parts, ...more.map((x) => ({ url: x.url, title: x.title, name: x.name, src: x.id, fk: x.fk || (findRecent(x.id) || {}).fk || undefined }))], summary: undefined, detail: [...entry.parts, ...more].map((x) => String(x.title || '').replace(/ X-Ray$/, '')).sort((a, b) => ['OM', 'Location', 'Rent Roll', 'T12'].indexOf(a) - ['OM', 'Location', 'Rent Roll', 'T12'].indexOf(b)).join(' · ') }); window.location.reload(); }} prepared={entry.prepared || { by: loadOptions().preparedBy || '', for: loadOptions().preparedFor || '' }} onPrepared={(v) => updateRecent(entry.id, { prepared: v })} getFiles={() => getFiles(entry.parts.map((x) => x.fk || (x.src && (findRecent(x.src) || {}).fk)))} chatId={entry.id} canWrite mine canShare />;
}

// The combined report itself, for your own saved set or a shared link.
// parts: [{ type, data, uw, opts }] (null while loading). canWrite: may write the summary if it's missing.
// Files used: each X-Ray in this report, its original file when this browser still has it, and a link to the X-Ray.
function FilesUsed({ parts, prepared }) {
  const [files, setFiles] = useState({});
  useEffect(() => {
    let on = true;
    (parts || []).forEach((p) => {
      const e = p.src ? findRecent(p.src) : null;
      if (e && e.fk) getFile(e.fk).then((f) => { if (on && f && f.blob) setFiles((m) => ({ ...m, [p.id]: f })); }).catch(() => {});
    });
    return () => { on = false; };
  }, [parts]);
  if (!parts || !parts.length) return null;
  const open = (f) => { const url = URL.createObjectURL(f.blob); if (/pdf/i.test(f.type || f.name || '')) window.open(url, '_blank', 'noopener'); else { const a = document.createElement('a'); a.href = url; a.download = f.name || 'original'; document.body.appendChild(a); a.click(); a.remove(); } };
  const ext = (f) => { const m = /\.([a-z0-9]{2,5})$/i.exec((f && f.name) || ''); return m ? m[1].toUpperCase().replace('XLSX', 'XLS') : 'FILE'; };
  const size = (f) => { const n = f && f.blob && f.blob.size; if (!n) return ''; return n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'; };
  const day = (t) => (t ? new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '');
  return (
    <section className="xr-sec cmb-files" aria-labelledby="cmb-files-h">
      <h2 id="cmb-files-h">Files used</h2>
      <ul>
        {parts.map((p) => {
          const f = files[p.id]; const e = p.src ? findRecent(p.src) : null; const kind = SHORT[p.type] || p.view.title; const loc = p.type === 'location';
          const meta = [kind + (loc ? ' lookup' : ''), f ? ext(f) : '', size(f), e && e.when ? (loc ? 'Looked up ' : 'Added ') + day(e.when) : ''].filter(Boolean).join(' · ');
          return (
            <li key={p.id}>
              <span className={'cmb-file-ic' + (loc ? ' is-loc' : '')} aria-hidden="true">
                {loc ? <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 21s-7-6.1-7-11.5A7 7 0 0 1 19 9.5C19 14.9 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" /></svg> : <FileIcon ext={f ? ext(f) : ''} />}
              </span>
              <span className="cmb-file-main">
                {f ? <button type="button" className="cmb-file-n is-link" onClick={() => open(f)} title="Open the original file">{f.name}<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M7 17 17 7M8 7h9v9" /></svg></button> : <span className="cmb-file-n">{p.view.name}</span>}
                <span className="cmb-file-m">{meta}</span>
              </span>
              {e ? <a className="cmb-file-go no-print" href={openHref(e)}>View {kind} X-Ray <span aria-hidden="true">→</span></a> : null}
            </li>
          );
        })}
      </ul>
      {prepared ? <div className="cmb-files-prep no-print"><span className="cmb-files-prep-k">Prepared by</span>{prepared}</div> : null}
    </section>
  );
}

export function CombinedView({ have, onAdd, stale, name, when, count, parts: rawParts, failed = 0, summary: summary0, onSummary, canWrite, mine, canShare, sharedNote, prepared: prepared0, onPrepared, getFiles, attach, chatId, sharedAsk, notes: givenNotes, room: sharedRoom }) {
  // Opened from "Open the full sample" on the home page: a way back and a nudge to try it, instead of "Shared with you".
  const [isSample] = useState(() => { try { return sessionStorage.getItem('perdoor.sample') === '1' && /sample/i.test(name || ''); } catch (e) { return false; } });
  useEffect(() => { if (!isSample) return undefined; document.documentElement.classList.add('is-sample'); return () => document.documentElement.classList.remove('is-sample'); }, [isSample]);
  const dhSlot = useDhSlot();
  useEffect(() => { markOnb('comb'); }, []);
  const [ownRoom, setOwnRoom] = useState(() => (chatId ? (findRecent(chatId) || {}).room || null : null));
  const activeRoom = GROUP_CHAT ? sharedRoom || ownRoom : null;
  // Invite in the group chat opens the Share panel when there is one; otherwise the chat copies the page link.
  const [inviteKey, setInviteKey] = useState(0);
  const inviteFn = () => { if (!canShare) return false; window.scrollTo({ top: 0, behavior: 'smooth' }); setInviteKey((k) => k + 1); return true; };
  const roomOpenRef = useRef(true);
  const roomFeed = useRoom(activeRoom, roomOpenRef.current);
  const roomHere = useHere(activeRoom);
  const wide = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(min-width: 1200px)').matches : true;
  const [roomOpen, setRoomOpen] = useState(wide);
  roomOpenRef.current = roomOpen;
  useEffect(() => { document.body.classList.toggle('room-docked', !!(activeRoom && roomOpen && wide)); return () => document.body.classList.remove('room-docked'); }, [!!activeRoom, roomOpen]);
  const getRoom = GROUP_CHAT && chatId && mine !== false ? async () => { const e = findRecent(chatId); if (e && e.room) { setOwnRoom(e.room); return e.room; } const r = await newRoom(); updateRecent(chatId, { room: r }); setOwnRoom(r); return r; } : null;
  const [, setNotesTick] = useState(0);
  useEffect(() => (chatId ? onNotes(() => setNotesTick((n) => n + 1)) : undefined), [chatId]);
  useEffect(() => { if (chatId && mine !== false) markSeen(chatId); }, [chatId]);
  const notes = chatId ? notesOf(chatId) : givenNotes || [];
  const notesKey = JSON.stringify(notes);
  const [chatOpen, setChatOpen] = useState(false);
  // Excel: the deal's model inputs from every part (OM, rent roll, T12) in one workbook.
  const xlsx = async () => {
    const { downloadXlsx } = await import('../lib/xlsx.js');
    const m = modelInputs(parts);
    const fmt = (v, f) => (v == null ? '' : f === 'pct' ? (Math.round(v * 10000) / 100).toFixed(2) + '%' : f === 'usd' ? '$' + Math.round(v).toLocaleString('en-US') : f === 'int' ? Math.round(v).toLocaleString('en-US') : String(v));
    const rows = [['Item', 'Value'], ...m.rows.filter((r) => r[2] != null && r[2] !== '').map((r) => [r[1], fmt(r[2], r[3])])];
    await downloadXlsx(rows, { extras: { model: m }, filename: 'perdoor-combined-' + String(name || 'deal').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40) + '.xlsx', title: 'Property report', name, facts: '' });
  };
  // Prepared by / for: on the cover of the combined report only.
  const [prep, setPrep] = useState({ by: (prepared0 && prepared0.by) || '', for: (prepared0 && prepared0.for) || '', noDisc: !!(prepared0 && prepared0.noDisc), order: (prepared0 && Array.isArray(prepared0.order) && prepared0.order) || null });
  const [custom, setCustom] = useState(false);
  const [adding, setAdding] = useState(false);
  const setPrepared = (v) => { setPrep(v); if (onPrepared) onPrepared(v); };
  const preparedLine = [prep.for ? 'Prepared for ' + prep.for : '', prep.by ? 'Prepared by ' + prep.by : ''].filter(Boolean).join(' · ');
  const [busy, setBusy] = useState(false);
  const artRef = useRef(null);
  const rank = (t) => { const o = prep.order; const i = o ? o.indexOf(t) : -1; return i >= 0 ? i : 10 + (ORDER[t] ?? 9); };
  const parts = useMemo(() => (rawParts ? rawParts.slice().sort((a, b) => rank(a.type) - rank(b.type)).map((p, i) => ({ ...p, id: 'part-' + (i + 1), view: buildView(p.type, p.data) })) : null), [rawParts, prep.order && prep.order.join()]);
  const [summary, setSummary] = useState(summary0 ? { text: summary0 } : null);
  // Written once when the combined report is first opened, then saved with it.
  const writeSummary = (list) => {
    setSummary({ busy: true });
    runXray({ digest: digestOf(list) }, null, 'summary')
      .then((o) => { if (o && o.summary) { setSummary({ text: o.summary }); if (onSummary) onSummary(o.summary); } else setSummary({ err: 'We couldn’t write the summary.' }); })
      .catch((e) => setSummary({ err: (e && e.message) || 'We couldn’t write the summary.' }));
  };
  useEffect(() => { if (parts && parts.length && !summary && canWrite) writeSummary(parts); /* eslint-disable-next-line */ }, [parts]);
  // The share link carries every report and the summary, encrypted like any perdoor share link.
  const [link, setLink] = useState('');
  useEffect(() => {
    if (!canShare || !parts || !parts.length || (summary && summary.busy)) return;
    let on = true;
    makeCombinedShareUrl({ name, when, summary: summary && summary.text, parts, prepared: prep, notes }).then((u) => { if (on) setLink(u); }).catch(() => {});
    return () => { on = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canShare, parts, summary, name, when, prep, notesKey]);
  useEffect(() => { document.title = 'Combined Property Report · ' + name + ' · perdoor'; }, [name]);
  // Table of contents, built from the sections each report actually shows.
  const [toc, setToc] = useState([]);
  useEffect(() => {
    if (!parts) return undefined;
    const t = setTimeout(() => {
      setToc(parts.map((p) => {
        const el = document.getElementById(p.id);
        const subs = el ? [...el.querySelectorAll('.xr-sec > h2')].filter((h) => !h.closest('.no-print')).map((h, i) => { if (!h.id) h.id = p.id + '-s' + (i + 1); return { id: h.id, text: h.textContent.trim() }; }).filter((x) => x.text) : [];
        return { id: p.id, title: p.view.title, name: p.view.name, subs };
      }));
    }, 250);
    return () => clearTimeout(t);
  }, [parts]);
  // Page numbers for the contents, worked out the same way as the PDF.
  const [pages, setPages] = useState({});
  useEffect(() => {
    if (!toc.length || !artRef.current) return undefined;
    let on = true;
    const t = setTimeout(() => { planPages(artRef.current).then((m) => { if (on && m) setPages(m); }).catch(() => {}); }, 400);
    return () => { on = false; clearTimeout(t); };
  }, [toc, summary && summary.text]);
  // "You are here": the part nearest the top of the screen.
  const [here, setHere] = useState('Overview');
  const [pinned, setPinned] = useState(false);
  useEffect(() => {
    if (!parts) return undefined;
    const ids = ['cmb-glance', ...parts.map((p) => p.id), 'ask-notes'];
    const label = (id) => (id === 'cmb-glance' ? 'Overview' : id === 'ask-notes' ? 'Notes' : (() => { const p = parts.find((x) => x.id === id); return p ? SHORT[p.type] || p.view.title : ''; })());
    const on = () => { const tabs = document.querySelector('.dh-tabs'); setPinned(!!tabs && tabs.getBoundingClientRect().bottom < 0); let cur = 'cmb-glance'; ids.forEach((id) => { const el = document.getElementById(id); if (el && el.getBoundingClientRect().top < 140) cur = id; }); setHere(label(cur)); };
    on(); window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, [parts]);
  const jump = (id) => (e) => { e.preventDefault(); const el = document.getElementById(id); if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 70, behavior: 'smooth' }); };
  useEffect(() => { document.body.toggleAttribute('data-result', true); return () => document.body.removeAttribute('data-result'); }, []);
  // Print the PDF itself, so the printed pages match the contents page numbers.
  const printPdf = async () => {
    // A tab opened right away (so it isn't blocked), then pointed at the PDF once it's made.
    const w = window.open('', '_blank');
    if (w) pdfWaitPage(w);
    setBusy(true); track('print');
    try {
      const url = await savePdf(artRef.current, 'perdoor-combined-' + slug(name) + '.pdf', { open: true });
      if (w) w.location.href = url; else window.location.href = url;
    } catch (e) { if (w) w.close(); window.print(); }
    setBusy(false);
  };
  const pdf = async () => { setBusy(true); track('download_pdf'); try { await savePdf(artRef.current, 'perdoor-combined-' + slug(name) + '.pdf'); } catch (e) { window.print(); } setBusy(false); };
  const made = new Date(when || Date.now()).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  const cmbTools = (
          <div className="xr-tools">
            {/* Ask lives in the floating button. */}
            {onAdd && !(chatId && dealOf(chatId)) ? <button type="button" className={'btn btn-ghost tool-btn' + (adding ? ' on' : '')} aria-expanded={adding} onClick={() => setAdding(!adding)}><span aria-hidden="true" style={{ fontSize: 18, lineHeight: 1 }}>+</span><span className="tool-lab">Add a report</span></button> : null}
            <DownloadMenu onPdf={pdf} onPrint={printPdf} onXlsx={parts ? xlsx : null} onCopy={parts ? () => copyText(inputsTsv(parts)) : null} printNote="Opens the PDF, ready to print" busy={busy || !parts} making={busy} />
            {canShare ? <Share openKey={inviteKey} onRoom={() => setRoomOpen(true)} align="right" title={'Combined Property Report · ' + name} text={'Combined Property Report: ' + name + (parts ? ' (' + parts.map((p) => SHORT[p.type] || p.view.title).join(', ') + ')' : '')} url={link} getFiles={getFiles} carry={attach ? '~a' + attach.id + '.' + attach.k : ''} askable getRoom={getRoom} carryRoom={GROUP_CHAT && sharedRoom ? roomTag(sharedRoom) : ''} note="Anyone with this link can see these reports and the summary. Your files are never included, and the link is encrypted so perdoor can’t read it." /> : null}
          </div>
  );
  return (
    <main className="tool-main">
      <article ref={artRef} className="xr-result cmb" style={{ display: 'flex', flexDirection: 'column', gap: 28 }}>
        <PrintHeader title="Combined Property Report" />
        <div className="xr-topbar no-print">
          <span className="xr-topleft">{isSample ? <button type="button" className="xr-back" onClick={() => navigate('/')}><Back size={20} />Home</button> : mine === false || (sharedAsk && !chatId) ? <span className="xr-shared-tag">Shared with you</span> : <button type="button" className="xr-back" onClick={() => navigate('/')}><Back size={20} />{(() => { try { return JSON.parse(localStorage.getItem('perdoor.recent') || '[]').length; } catch (e) { return 0; } })() ? 'Your properties' : 'Home'}</button>}</span>
          {dhSlot ? null : cmbTools}
        </div>
        {stale ? <div role="note" className="cmb-stale no-print"><span><strong>{stale.n === 1 ? 'The ' + stale.names[0] + ' report has' : stale.n + ' of the reports have'} changed since this was combined.</strong> This combined report still shows the earlier numbers.</span><button type="button" className="btn btn-primary" onClick={stale.onUpdate}>Update</button></div> : null}
        {isSample ? <div role="note" className="sample-bar no-print"><span><strong>This is a sample report.</strong> Run the same on your own deal: drop in an OM, rent roll or T12, or type an address.</span><button type="button" className="btn btn-primary" onClick={() => navigate('/')}>Try it on your deal</button></div> : null}
        {sharedNote && !isSample ? <div role="note" className="no-print" style={{ padding: '10px 14px', borderRadius: 8, background: 'var(--navy-soft)', fontSize: 14, color: 'var(--navy)' }}><strong>Shared combined report.</strong> Someone sent you this. The original files aren’t included.</div> : null}
        {chatId && mine !== false ? <DealTrack entryKey={chatId} notes={notes.length} /> : null}
        {dhSlot ? createPortal(cmbTools, dhSlot) : null}
        <header className={'cmb-head' + (chatId && mine !== false && dealOf(chatId) ? ' cmb-head-flow' : '')}>
          <span className="xr-kind">Combined Property Report</span>
          <h1 style={{ margin: '4px 0 6px', lineHeight: 1.15, fontSize: 28, fontWeight: 700, letterSpacing: '-0.03em', color: 'var(--ink2)' }}>{name}</h1>
          {(() => { const v = parts && parts.map((p) => p.view); const pi = propInfo({ entryKey: chatId, address: v && (v.find((x) => x.address) || {}).address, facts: v && v.map((x) => x.facts || '').join(' · ') }); return <PropLine className="xr-prop cmb-prop" address={pi.address} units={pi.units} built={pi.built} />; })()}
          {preparedLine ? <strong className={'cmb-prep' + (onPrepared ? ' print-only' : '')}>{preparedLine}</strong> : null}
        </header>
        {adding && onAdd ? <AddToDeal have={have || []} onDone={onAdd} onClose={() => setAdding(false)} /> : null}
        {!parts ? <p className="page-blurb">Putting the reports together…</p> : <>
          {failed ? <div role="note" className="xr-missing">{failed === 1 ? 'One report' : failed + ' reports'} couldn’t be opened and {failed === 1 ? 'is' : 'are'} left out.</div> : null}
          
          {/* Where to go: the parts only, no page numbers. On screen it sticks to the top and shows where you are; in print it's a short contents list. */}
          <nav className={'cmb-jump' + (chatId && mine !== false && dealOf(chatId) ? (pinned ? ' cmb-jump-pin' : ' cmb-jump-off') : '')} aria-label="Jump to">
            <span className="cmb-here"><b>{name}</b>{here ? <> · {here}</> : null}</span>
            <span className="cmb-links">
              <a href="#cmb-glance" className={here === 'Overview' ? 'on' : ''} onClick={jump('cmb-glance')}>Overview</a>
              {parts.map((p) => <a key={p.id} href={'#' + p.id} className={here === (SHORT[p.type] || p.view.title) ? 'on' : ''} onClick={jump(p.id)}>{SHORT[p.type] || p.view.title}</a>)}
              {notes.length ? <a href="#ask-notes" className={here === 'Notes' ? 'on' : ''} onClick={jump('ask-notes')}>Notes</a> : null}
            </span>
          </nav>
          <ol className="cmb-print-toc print-only" aria-hidden="true">
            <li>Overview</li>
            {parts.map((p) => <li key={p.id}>{(SHORT[p.type] || p.view.title) + ' X-Ray'}</li>)}
            {notes.length ? <li>Notes</li> : null}
          </ol>
          <section id="cmb-glance" className="xr-sec keep" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700, letterSpacing: '-0.02em', color: 'var(--ink2)' }}>At a glance</h2>
            <div className="cmb-glance">
              {parts.map((p) => (
                <a key={p.id} className="cmb-card" href={'#' + p.id} onClick={(e) => { e.preventDefault(); const el = document.getElementById(p.id); if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 16, behavior: 'smooth' }); }}>
                  <span className="cmb-type">{SHORT[p.type] || p.view.title}</span>
                  <dl>{(p.view.kpis || []).slice(0, 4).map((k) => <div key={k.l}><dt>{k.l}</dt><dd>{k.v}</dd></div>)}</dl>
                </a>
              ))}
            </div>
          </section>
          <FilesUsed parts={parts} prepared={onPrepared ? <span className="cmb-prep-edit"><PreparedEdit by={prep.by} forWho={prep.for} onChange={(v) => setPrepared({ ...prep, by: v.by, for: v.forWho })} /></span> : null} />
          {prep.noDisc ? null : <p className="cmb-disc cmb-disc-end">This report is a starting point built from the files provided, not a replacement for your own underwriting, so confirm key figures against the source documents.</p>}
          {summary || canWrite ? <section id="cmb-sum" className="xr-sec keep cmb-sum" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700, letterSpacing: '-0.02em', color: 'var(--ink2)' }}>Executive summary</h2>
            {summary && summary.text ? <SummaryText text={summary.text} />
              : summary && summary.err ? <p className="cmb-sum-wait">{summary.err} {canWrite ? <button type="button" className="textlink no-print" onClick={() => writeSummary(parts)}>Try again</button> : null}</p>
              : <p className="cmb-sum-wait"><span className="cmb-dot" aria-hidden="true" />Reading the reports together and writing the summary…</p>}
            {summary && summary.text ? <p className="cmb-sum-src">Written by AI from the figures in the reports below. Check it against them.</p> : null}
          </section> : null}
          {parts.map((p) => (
            <section key={p.id} id={p.id} className="cmb-part" data-part={SHORT[p.type] || p.view.title} style={{ '--part': '"' + (SHORT[p.type] || p.view.title) + ' · "', page: 'cmbp' + p.id.replace(/\D/g, '') }}>
              <div className="cmb-banner">
                <span className="cmb-banner-k">{(SHORT[p.type] || p.view.title) + ' X-Ray'}</span>
                <strong>{name}</strong>
                {(() => { const n = (lookItems(p.view) || []).length; return n ? <span className="cmb-banner-f">{n === 1 ? '1 flag' : n + ' flags'}</span> : null; })()}
              </div>
              <Results embedded pageName={'cmbp' + p.id.replace(/\D/g, '')} view={p.view} raw={{ type: p.type, data: p.data }} uwInit={p.uw} opts={p.opts} />
            </section>
          ))}
        </>}
        {activeRoom ? <div className="rv-print"><Review room={activeRoom} feed={roomFeed} /></div> : null}
        {activeRoom && roomOpen ? <RoomPanel onInvite={inviteFn} room={activeRoom} feed={roomFeed} here={roomHere} docked={wide} attach={attach || null} onClose={() => setRoomOpen(false)}
          getCtx={chatId ? () => chatContext(chatId) : sharedAsk ? () => sharedContext(sharedAsk.key, sharedAsk.obj, sharedAsk.att) : null} /> : null}
        {activeRoom && !roomOpen ? <button type="button" className="room-tab no-print" onClick={() => setRoomOpen(true)}><Chat size={16} color="#FFFFFF" />Group chat{roomFeed.items.length ? <b>{roomFeed.items.length}</b> : null}</button> : null}
        <AskNotes notes={notes} onRemove={chatId ? (i) => removeNote(chatId, i) : null} onAdd={chatId ? (t) => addOwnNote(chatId, t) : null} onEdit={chatId ? (i, t) => editNote(chatId, i, t) : null} />
        {attach ? <Attachments att={attach} /> : null}
        {(chatId || sharedAsk) && !chatOpen ? createPortal(<button type="button" className="ask-fab no-print" onClick={() => setChatOpen(true)} aria-label="Ask about these reports"><Chat size={18} color="#FFFFFF" /><span>Ask</span></button>, document.body) : null}
        {chatOpen ? <AskChat id={chatId} shared={chatId ? null : sharedAsk} room={activeRoom} onClose={() => setChatOpen(false)} /> : null}

        {/* Same page name as the last part, so the footer doesn't start a page of its own. */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18, breakInside: 'avoid', page: parts && parts.length ? 'cmbp' + parts[parts.length - 1].id.replace(/\D/g, '') : undefined }}>
          <PrintFooter />
        </div>
      </article>
    </main>
  );
}

function SummaryText({ text }) {
  const lines = String(text).split(/\n+/).map((l) => l.trim()).filter(Boolean);
  const out = [];
  let list = null;
  lines.forEach((l, i) => {
    if (/^[-•*]\s+/.test(l)) { if (!list) { list = []; out.push(list); } list.push(l.replace(/^[-•*]\s+/, '')); return; }
    list = null;
    if (/^what stands out:?$/i.test(l)) out.push({ head: 'What stands out' });
    else out.push({ p: l, i });
  });
  return (
    <div className="cmb-sum-body">
      {out.map((b, k) => (Array.isArray(b) ? <ul key={k}>{b.map((t, j) => <li key={j}>{t}</li>)}</ul> : b.head ? <h3 key={k}>{b.head}</h3> : <p key={k}>{b.p}</p>))}
    </div>
  );
}

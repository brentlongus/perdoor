import { useEffect, useRef, useState } from 'react';
import { updateRecent, findRecentByHash, setRecentUnits, findRecent, saveRecent } from '../xray/recent.js';
import { caseInfo, dealFor } from './XRay.jsx';
import { track, trackSharedOpen } from '../lib/track.js';
import Results from '../xray/Results.jsx';
import { buildView } from '../xray/metrics.js';
import { readShareHash, readShortLink, allowsForward, allowsAsk } from '../xray/shareLink.js';
import { DEFAULT_OPTIONS } from '../xray/options.js';
import { linkProps } from '../lib/router.js';
import SponsorCard from '../components/SponsorCard.jsx';
import { sponsorFor, loadSponsors } from '../lib/sponsors.js';
import { dealFromAddress } from '../xray/client.js';
import { byType } from '../lib/tools.js';
import { CombinedView } from './Combined.jsx';
import { attachOf } from '../xray/attach.js';
import { roomOf } from '../xray/room.js';
import { getFiles } from '../xray/fileStore.js';

const INTRO_MS = 3000;
// What Ask needs on a shared link that allows questions.
const askFor = (obj, name, title) => {
  if (!allowsAsk(window.location.hash)) return null;
  const sid = (window.location.pathname.match(/^\/r\/([A-Za-z0-9]{6,16})$/) || [])[1];
  return { key: 'sh:' + (sid || String(window.location.hash).slice(1, 41)), name, title, obj, att: attachOf(window.location.hash) };
};

// /r#... : a shared X-Ray summary, rebuilt entirely in the browser from the link.
export default function Shared() {
  const [optsOverride, setOptsOverride] = useState(null);
  const mine = new URLSearchParams(window.location.search).get('mine') === '1';
  const [savedRun] = useState(() => (mine ? findRecent(new URLSearchParams(window.location.search).get('e')) || findRecentByHash(window.location.hash) : null));
  const savedUrl = useRef(savedRun ? savedRun.id : null); // id of the saved entry being edited
  const [, setCasesTick] = useState(0);
  useEffect(() => { if (!mine) trackSharedOpen(); /* eslint-disable-next-line */ }, []);
  const [state, setState] = useState({ step: 'loading' });
  const [intro, setIntro] = useState(true);
  // Wait for the sponsor list (already loading since the page opened), at most 1.2 seconds.
  const [sponsorsReady, setSponsorsReady] = useState(false);
  useEffect(() => {
    let on = true;
    const t = setTimeout(() => on && setSponsorsReady(true), 1200);
    loadSponsors().then(() => { if (on) setSponsorsReady(true); });
    return () => { on = false; clearTimeout(t); };
  }, []);
  useEffect(() => {
    let off = false;
    const sid = (window.location.pathname.match(/^\/r\/([A-Za-z0-9]{6,16})$/) || [])[1];
    (sid ? readShortLink(sid, window.location.hash) : readShareHash(window.location.hash))
      .then((o) => { if (!off && o.t === 'combined') { setState({ step: 'combined', c: o }); return; } if (!off) setState({ step: 'done', notes: Array.isArray(o.n) ? o.n : null, view: buildView(o.t, o.d), raw: { type: o.t, data: o.d }, uw: o.a || null, opts: { ...DEFAULT_OPTIONS, ...(o.o || {}) } }); })
      .catch(() => { if (!off) setState({ step: 'error' }); });
    return () => { off = true; };
  }, []);
  // A short sponsor moment before the report, only when a sponsor applies.
  const prop = (state.raw && state.raw.data && state.raw.data.property) || {};
  const deal = { ...dealFromAddress(prop.address), units: prop.units ? String(prop.units) : '' };
  const hasSponsor = state.step === 'done' && sponsorsReady && !!sponsorFor('xrayWorking', deal);
  useEffect(() => {
    if (state.step !== 'done' || !sponsorsReady) return undefined;
    if (!hasSponsor) { setIntro(false); return undefined; }
    const t = setTimeout(() => setIntro(false), INTRO_MS);
    return () => clearTimeout(t);
  }, [state.step, hasSponsor, sponsorsReady]);
  useEffect(() => { if (state.view) document.title = state.view.title + ' · ' + state.view.name + ' · perdoor'; }, [state.view]);
  // Result pages hide the header's New X-Ray button.
  useEffect(() => { const on = state.step === 'done'; document.body.toggleAttribute('data-result', on); return () => document.body.removeAttribute('data-result'); }, [state.step === 'done']);
  if (state.step === 'combined') {
    const c = state.c;
    return <CombinedView name={c.n || 'Combined Property Report'} when={c.w} count={c.p.length} parts={c.p.map((x) => ({ type: x.t, data: x.d, uw: x.a || null, opts: { ...DEFAULT_OPTIONS, ...(x.o || {}) } }))} summary={c.s} prepared={{ by: c.pb || '', for: c.pf || '', noDisc: !!c.nd, order: Array.isArray(c.or) ? c.or : null }} canShare={mine || allowsForward(window.location.hash)} mine={false} sharedNote={!mine} attach={attachOf(window.location.hash)} sharedAsk={mine ? null : askFor(c, c.n || 'Combined Property Report', 'Combined report')} room={mine ? null : roomOf(window.location.hash)} notes={Array.isArray(c.nt) ? c.nt : null} />;
  }
  return (
    <main className="tool-main">
      {state.step === 'loading' && <p className="page-blurb" style={{ marginTop: 24 }}>Opening the summary…</p>}
      {state.step === 'error' && (
        <section role="alert" style={{ marginTop: 24, padding: 24, border: '1px solid var(--line)', borderRadius: 8, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <strong style={{ fontSize: 17, color: 'var(--ink2)' }}>This link is incomplete</strong>
          <p style={{ margin: 0, fontSize: 15, lineHeight: 1.55, color: 'var(--text3)' }}>Part of the link may have been cut off when it was copied. Ask the sender to share it again.</p>
          <div><a className="btn btn-primary" style={{ textDecoration: 'none' }} {...linkProps('/')}>X-Ray your own file</a></div>
        </section>
      )}
      {state.step === 'done' && intro && (hasSponsor || !sponsorsReady) ? (
        <div className="reopen">
          <div className="reopen-head">
            <span className="work-kicker">Opening your {byType(state.raw.type).name}</span>
            <strong>{state.view.name}</strong>
            <div className="reopen-bar" aria-hidden="true"><span /></div>
          </div>
          <SponsorCard slot="xrayWorking" deal={deal} />
        </div>
      ) : null}
      {state.step === 'done' && !intro && <div style={{ marginTop: 8 }} className="xr-in"><Results deal={savedRun ? dealFor(() => savedUrl.current) : null} cases={savedRun ? caseInfo(savedUrl.current) : null} onSaveCopy={savedRun ? (name, url, uwLine) => { const cur = findRecent(savedUrl.current); if (!cur) return false; savedUrl.current = saveRecent({ ...cur, id: undefined, case: name, url, uw: uwLine || undefined, when: Date.now(), updated: undefined }); setCasesTick((n) => n + 1); return true; } : undefined} savedAtInit={savedRun ? savedRun.updated || savedRun.when : null} runAt={savedRun ? savedRun.when : null} onRunUpdate={savedRun ? (url, uwLine) => { const ok = updateRecent(savedUrl.current, { url, uw: uwLine || undefined }); if (ok) savedUrl.current = url; return ok; } : undefined} view={state.view} raw={state.raw} uwInit={state.uw} dealUnits={savedRun && savedRun.units} onUnitsChange={savedRun ? (u) => setRecentUnits(savedUrl.current, u) : undefined} opts={optsOverride || state.opts} onOpts={setOptsOverride} shared mine={mine} canForward={allowsForward(window.location.hash)} notes={state.notes} attach={mine ? null : attachOf(window.location.hash)} sharedAsk={mine ? null : askFor({ t: state.raw.type, d: state.raw.data }, state.view.name, state.view.title)} room={mine ? null : roomOf(window.location.hash)} chatFor={savedRun ? () => savedUrl.current : null} getFiles={savedRun && savedRun.fk ? () => getFiles([findRecent(savedUrl.current) ? findRecent(savedUrl.current).fk : savedRun.fk]) : null} /></div>}
    </main>
  );
}

import { useEffect, useRef, useState } from 'react';
import DropZone from '../components/DropZone.jsx';
import { Lock } from '../components/icons.jsx';
import Working from '../xray/Working.jsx';
import SponsorCard from '../components/SponsorCard.jsx';
import { loadOptions, saveOptions } from '../xray/options.js';
import { makeShareUrl } from '../xray/shareLink.js';
import { newFileKey, putFile, getFiles } from '../xray/fileStore.js';
import { saveRecent, setRecentUnits, findRecent, listCases, openHref, saveCombined, removeEntry, savedPin } from '../xray/recent.js';
import { track, trackUpload } from '../lib/track.js';
import Results from '../xray/Results.jsx';
import { prepareFile, runXray, readHints, dealFromAddress } from '../xray/client.js';
import { buildView, unitsFromPerUnit } from '../xray/metrics.js';
import { recallProp, rememberProp } from '../xray/props.js';

// One short line for the recent list: size and place, then the headline figure.
export const recentDetail = (v) => {
  const facts = String(v.facts || '').split(' · ').filter((f) => /units|, [A-Z]{2}$/.test(f)).slice(0, 2);
  const k = (v.kpis || []).find((x) => x && x.v && x.v !== 'Unpriced' && x.v !== '—');
  return [...facts, k ? k.l + ' ' + k.v : ''].filter(Boolean).join(' · ').slice(0, 120);
};
import { SAMPLES } from '../xray/samples.js';
import { byType, XRAYS } from '../lib/tools.js';
import { linkProps, navigate } from '../lib/router.js';
import { takePending, setPendingDeal, takePendingDealKey, takePendingReplace } from '../lib/pending.js';
import { updateRecent } from '../xray/recent.js';
import Gate from '../xray/Gate.jsx';
import AddressForm from '../xray/AddressForm.jsx';
import { accountState, refreshAccount, guestLeft } from '../lib/account.js';

// One page for all three X-Rays. `tool` is set on /om-xray etc.; it's null on /x-ray (from the home page).
// The cases saved for the property behind this entry, for the switcher on the report.
// "Add files to this property" on a single report: the report plus the new ones become a combined report.
export const dealFor = (getId) => ({
  have: () => { const e = findRecent(getId()); return e ? [{ id: e.id, url: e.url, title: e.title, name: e.name, units: e.units }] : []; },
  onDone: (more) => {
    const e = findRecent(getId());
    const RANK = { 'OM X-Ray': 0, 'Location X-Ray': 1, 'Rent Roll X-Ray': 2, 'T12 X-Ray': 3 };
    const SHORT = { 'OM X-Ray': 'OM', 'Rent Roll X-Ray': 'Rent Roll', 'T12 X-Ray': 'T12', 'Location X-Ray': 'Location' };
    const all = [...(e ? [e] : []), ...more].sort((a, b) => (RANK[a.title] ?? 9) - (RANK[b.title] ?? 9));
    const lead = all.find((x) => x.title !== 'Location X-Ray') || all[0];
    const id = saveCombined({ name: lead.name, parts: all, detail: all.map((x) => SHORT[x.title] || x.title).join(' · '), units: lead.units });
    navigate(openHref({ url: '/combined', id }));
  },
});

export function caseInfo(id) {
  const cur = id ? findRecent(id) : null;
  if (!cur) return null;
  // Base first, then the copies in the order they were made.
  const list = listCases(cur.title, cur.name).sort((a, b) => (a.case ? 1 : 0) - (b.case ? 1 : 0) || (a.when || 0) - (b.when || 0));
  return { current: cur.case || 'Base', list: list.map((x) => ({ id: x.id, name: x.case || 'Base', href: openHref(x), on: x.id === cur.id })) };
}

// The hint under "More files for this property?" while an X-Ray runs: names only the files not already running.
const MORE_DOCS = [['om', 'the OM'], ['rent_roll', 'the rent roll'], ['t12', 'the T12']];
function moreFilesTip(running) {
  const rest = MORE_DOCS.filter(([t]) => t !== running).map(([, n]) => n);
  const known = rest.length < MORE_DOCS.length;
  const names = known ? rest.join(' or ') : 'any other files, like the OM, rent roll or T12,';
  return 'Drop ' + names + ' here. Each one runs on its own, then they all open together as one report.';
}

export default function XRay({ tool, sample }) {
  const recentUrl = useRef(null); // id of this run's saved entry
  const dealKey = useRef(takePendingDealKey()); // set when the run was started from a deal's tabs
  const replaceId = useRef(takePendingReplace()); // a Location X-Ray this run replaces (Change the address)
  const [, setCasesTick] = useState(0);
  const pendingUnits = useRef('');
  const [state, setState] = useState(() => (sample && tool ? { step: 'done', view: buildView(tool.type, SAMPLES[tool.type]), raw: { type: tool.type, data: SAMPLES[tool.type] }, sample: true } : { step: 'upload' }));
  const [shown, setShown] = useState(tool);
  const [opts, setOptsRaw] = useState(loadOptions);
  const setOpts = (o) => { setOptsRaw(o); saveOptions(o); };
  const [deal, setDeal] = useState({ city: '', state: '', units: '' });
  const prepRef = useRef(null);
  // The file being read right now, so more files dropped meanwhile can join it as one deal.
  const jobRef = useRef(null);
  const addToDeal = (more) => {
    const cur = jobRef.current;
    const extra = (Array.isArray(more) ? more : [more]).filter(Boolean).slice(0, 3);
    if (!cur || !extra.length) return;
    setPendingDeal({ files: [cur.file, ...extra], adopt: { 0: cur.job } });
    navigate('/deal');
  };
  const timers = useRef([]);
  const live = useRef(true);
  useEffect(() => { live.current = true; return () => { live.current = false; timers.current.forEach(clearInterval); }; }, []);

  useEffect(() => {
    if (sample && tool) { setState({ step: 'done', view: buildView(tool.type, SAMPLES[tool.type]), raw: { type: tool.type, data: SAMPLES[tool.type] }, sample: true }); setShown(tool); }
  }, [sample, tool]);

  // With paid plans on, sign-in and a remaining X-Ray come first. The file waits here meanwhile.
  const gateFile = useRef(null);
  const start = async (file) => {
    let s = accountState();
    if (!s.loaded) s = await refreshAccount();
    if (!live.current) return;
    if (s.paywall && (s.account ? s.account.left <= 0 : guestLeft() <= 0)) { gateFile.current = file; setState({ step: 'gate', gate: s.account ? 'upgrade' : 'signin', fileName: file.name }); window.scrollTo(0, 0); return; }
    run(file);
  };
  const afterGate = (a) => {
    const f = gateFile.current;
    if (!f || !live.current) return;
    if (a && a.left > 0) { gateFile.current = null; run(f); } else setState({ step: 'gate', gate: 'upgrade', fileName: f.name });
  };
  // Location X-Ray: an address instead of a file, no AI, back in seconds.
  const runPlace = async (q) => {
    trackUpload();
    const label = q.street + ', ' + q.zip;
    prepRef.current = null;
    setState({ step: 'working', fileName: label, fileSize: 0, started: Date.now(), steps: tool.steps.slice(), docType: 'location', guessing: false, expect: 30 });
    try {
      const pin = savedPin(q.street, q.zip);
      const out = await runXray({ street: q.street, zip: q.zip, ...(pin ? { at: pin } : {}) }, null, 'location', undefined, { key: dealKey.current });
      if (!live.current) return;
      setShown(tool);
      const v = buildView('location', out.data);
      setState({ step: 'done', at: Date.now(), view: v, raw: { type: 'location', data: out.data } });
      window.scrollTo(0, 0);
      recentUrl.current = null;
      makeShareUrl('location', out.data, opts).then((url) => { recentUrl.current = saveRecent({ url, deal: dealKey.current || undefined, name: v.name, title: v.title, detail: recentDetail(v), keys: (v.kpis || []).slice(0, 4).map((k) => [k.l, k.v]), facts: v.facts || '' }); if (replaceId.current) { const fresh = findRecent(recentUrl.current); if (!fresh || fresh.id !== replaceId.current) removeEntry(replaceId.current); replaceId.current = null; } setCasesTick((n) => n + 1); }).catch(() => {});
    } catch (e) {
      if (!live.current) return;
      if (e && (e.code === 'signin' || e.code === 'upgrade')) { gateFile.current = q; setState({ step: 'gate', gate: e.code, fileName: label }); refreshAccount(); return; }
      setState({ step: 'error', msg: (e && e.message) || 'Something went wrong. Please try again.', code: (e && e.code) || '' });
    }
  };
  const run = async (file) => {
    if (file && file.street) { runPlace(file); return; }
    trackUpload();
    const t = tool || null;
    const steps = t ? t.steps.slice() : ['Working out what kind of document this is…', 'Reading the pages…', 'Finding the key numbers…', 'Checking the details and gaps…', 'Checking for red flags…', 'Writing your summary…'];
    setState({ step: 'working', fileName: file.name, fileSize: file.size, started: Date.now(), steps, docType: t ? t.type : null, guessing: !t });
    try {
      const prepared = await prepareFile(file, (msg) => { if (live.current) setState((s) => (s.step === 'working' ? { ...s, prep: msg } : s)); });
      prepRef.current = prepared;
      if (live.current && prepared.compressed) setState((s) => (s.step === 'working' ? { ...s, prep: '', started: Date.now() } : s));
      const hints = await readHints(file, prepared).catch(() => ({}));
      if (!t) {
        const g = hints.type;
        const gt = g && byType(g);
        if (live.current) setState((s) => (s.step === 'working' ? { ...s, guessing: false, docType: g, steps: gt ? ['Working out what kind of document this is…'].concat(gt.steps) : s.steps } : s));
      }
      // Fill "About this deal" from the file, never over what the person typed.
      if (live.current) setDeal((d) => ({ city: d.city || hints.city || '', state: d.state || hints.state || '', units: d.units || hints.units || '', auto: !!(hints.city || hints.units) }));
      const job = runXray(prepared, t ? t.type : null, undefined, undefined, { key: dealKey.current });
      jobRef.current = { file, job };
      const out = await job;
      if (!live.current) return;
      if (out.data && !out.data.property) out.data.property = {};
      const p = (out.data && out.data.property) || {};
      // Fill gaps: units from per-unit columns, then units and address from an earlier X-Ray of the same property.
      let unitsNote = '';
      if (!(p.units > 0) && out.type === 't12') { const u = unitsFromPerUnit(out.data); if (u) { p.units = u; p.units_by = 'derived'; unitsNote = 'derived'; } }
      const mem = recallProp(p.name);
      if (!p.address && mem.address) p.address = mem.address;
      const memUnits = !(p.units > 0) && mem.units > 0 ? String(mem.units) : '';
      rememberProp(p.name, { units: p.units, address: p.address });
      const fromAi = dealFromAddress(p.address);
      setDeal((d) => ({ city: d.city || fromAi.city || '', state: d.state || fromAi.state || '', units: d.units || (p.units ? String(p.units) : '') || memUnits, unitsFrom: !d.units && !(p.units > 0) && memUnits ? 'memory' : '', auto: d.auto || !!(fromAi.city || p.units) }));
      const found = byType(out.type);
      const mismatch = t && found && found.type !== t.type;
      setShown(found);
      setState({ step: 'done', at: Date.now(), view: buildView(out.type, out.data), raw: { type: out.type, data: out.data }, truncated: !!out.truncated, note: [mismatch ? `This looks like a ${found.doc}, not ${t.doc === 'OM' ? 'an OM' : 'a ' + t.doc}, so here’s the ${found.name}.` : '', prepared.compressed ? prepared.note : ''].filter(Boolean).join(' ') });
      window.scrollTo(0, 0);
      const v = buildView(out.type, out.data);
      recentUrl.current = null;
      const fk = newFileKey(); putFile(fk, file, prepared && !prepared.note ? prepared : null);
      makeShareUrl(out.type, out.data, opts).then((url) => { recentUrl.current = saveRecent({ url, fk, deal: dealKey.current || undefined, name: v.name, title: v.title, detail: recentDetail(v), keys: (v.kpis || []).slice(0, 4).map((k) => [k.l, k.v]), facts: v.facts || '' }); setCasesTick((n) => n + 1); if (pendingUnits.current) setRecentUnits(recentUrl.current, pendingUnits.current); }).catch(() => {});
    } catch (e) {
      if (!live.current) return;
      if (e && (e.code === 'signin' || e.code === 'upgrade')) { gateFile.current = file; setState({ step: 'gate', gate: e.code, fileName: file.name }); refreshAccount(); return; }
      setState({ step: 'error', msg: (e && e.message) || 'Something went wrong. Please try again.', code: (e && e.code) || '' });
    }
  };

  // A file dropped on the home page arrives here.
  const hadFile = useRef(false);
  useEffect(() => { const f = takePending(); if (f) { hadFile.current = true; start(f); } /* eslint-disable-next-line */ }, []);
  // From a deal's Location tab: the address is in the link, so run it right away.
  useEffect(() => {
    if (!dealKey.current || !tool || tool.input !== 'address') return;
    const q = new URLSearchParams(window.location.search); const street = (q.get('street') || '').slice(0, 120); const zip = (q.get('zip') || '').replace(/\D/g, '').slice(0, 5);
    if (street && zip.length === 5) start({ street, zip, name: street + ', ' + zip });
    /* eslint-disable-next-line */
  }, []);

  // The generic /x-ray page only exists to run a file dropped on the home page. Without one
  // (Back, refresh, "run another"), go to the home page, which has the drop zone.
  const stray = !tool && state.step === 'upload' && !hadFile.current;
  useEffect(() => { if (!tool && state.step === 'upload' && !hadFile.current) navigate('/', { replace: true }); /* eslint-disable-next-line */ }, [state.step]);
  const again = () => { if (!tool) { navigate('/'); return; } prepRef.current = null; setDeal({ city: '', state: '', units: '' }); setState({ step: 'upload' }); if (sample && tool) navigate(tool.path); window.scrollTo(0, 0); };
  const head = shown || tool;

  // Result pages hide the header's New X-Ray button.
  useEffect(() => { const on = state.step === 'done'; document.body.toggleAttribute('data-result', on); return () => document.body.removeAttribute('data-result'); }, [state.step === 'done']);
  return (
    <main className="tool-main">

      {state.step === 'upload' && !stray && tool && tool.input === 'address' && <>
        <h1 className="page-title">{tool.name}</h1>
        <p className="page-blurb">{tool.blurb}</p>
        <AddressForm initial={(() => { const q = new URLSearchParams(window.location.search); return { street: (q.get('street') || '').slice(0, 120), zip: (q.get('zip') || '').replace(/\D/g, '').slice(0, 5) }; })()} onSubmit={(q) => start({ ...q, name: q.street + ', ' + q.zip })} />
        <a className="textlink" {...linkProps(tool.path + '?sample=1')} style={{ textDecoration: 'none' }}>See a sample location snapshot</a>
      </>}
      {state.step === 'upload' && !stray && !(tool && tool.input === 'address') && <>
        <h1 className="page-title">{tool ? tool.name : 'X-Ray a deal'}</h1>
        <p className="page-blurb">{tool ? tool.blurb : 'Upload an OM, rent roll or T12. We work out which it is and build the summary.'}</p>
        <div style={{ marginTop: 8 }}>
          <DropZone compact onFile={start} title={tool ? `Drop ${tool.doc === 'OM' ? 'an' : 'a'} ${tool.doc}` : 'Drop an OM, rent roll or T12'} chip={tool ? tool.tip : 'types'} />
        </div>
        <p style={{ margin: '4px 0 0', display: 'flex', gap: 8, alignItems: 'flex-start', fontSize: 14, lineHeight: 1.5, color: 'var(--muted)' }}><Lock size={15} color="#1E3A8A" style={{ marginTop: 2 }} /><span><strong style={{ color: 'var(--ink2)' }}>Private.</strong> Your file is read once to build your summary, then discarded. perdoor never stores it or shares it.</span></p>
        {tool ? <a className="textlink" {...linkProps(tool.path + '?sample=1')} style={{ textDecoration: 'none' }}>No file handy? See a sample {tool.doc === 'OM' ? 'OM' : tool.doc} result</a> : null}
      </>}

      {state.step === 'gate' && <Gate kind={state.gate} fileName={state.fileName} onReady={afterGate} />}

      {state.step === 'working' && (
        <div className="work-wrap">
          <Working fileName={state.fileName} fileSize={state.fileSize} steps={state.steps} started={state.started} docType={state.docType} guessing={state.guessing} known={!!tool} prep={state.prep} expect={state.expect} />
          {state.docType !== 'location' && !(tool && tool.input === 'address') ? (
            <div className="add-more">
              <DropZone compact onFile={addToDeal} onFiles={addToDeal} title="More files for this property?" chip={moreFilesTip(state.docType)} />
            </div>
          ) : null}
          <SponsorCard slot="xrayWorking" deal={deal} />
        </div>
      )}

      {state.step === 'error' && (
        <section role="alert" style={{ marginTop: 24, padding: 24, border: '1px solid #F2C9C4', background: '#FEF6F5', borderRadius: 8, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <h1 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: 'var(--err)' }}>{state.code === 'limit' ? 'Daily limit reached' : tool && tool.input === 'address' ? 'We couldn’t build that snapshot' : 'We couldn’t X-Ray that file'}</h1>
          <p style={{ margin: 0, fontSize: 15, lineHeight: 1.55, color: 'var(--text3)' }}>{state.msg}</p>
          <div>{state.code === 'limit' ? <a className="btn btn-primary" style={{ textDecoration: 'none' }} {...linkProps('/')}>Back to home</a> : <button type="button" className="btn btn-primary" onClick={again}>{tool && tool.input === 'address' ? 'Try another address' : 'Try another file'}</button>}</div>
        </section>
      )}

      {state.step === 'done' && <>
        {state.note ? <div role="note" className="no-print" style={{ padding: '10px 14px', borderRadius: 8, background: 'var(--navy-soft)', fontSize: 14, color: 'var(--navy)' }}>{state.note}</div> : null}
        <Results deal={!state.sample ? dealFor(() => recentUrl.current) : null} view={state.view} raw={state.raw} onAsk={!state.sample && prepRef.current ? (question) => runXray(prepRef.current, null, 'ask', question).then((o) => o.answer) : null} opts={opts} onOpts={setOpts} dealUnits={deal.units} unitsFrom={deal.unitsFrom} onUnitsChange={(u) => { pendingUnits.current = u; if (Number(u) > 0 && state.raw && state.raw.data && state.raw.data.property) rememberProp(state.raw.data.property.name, { units: u }); if (recentUrl.current) setRecentUnits(recentUrl.current, u); }} sample={state.sample} truncated={state.truncated} runAt={state.at} getFiles={() => getFiles([(findRecent(recentUrl.current) || {}).fk])} chatFor={state.sample ? null : () => recentUrl.current} cases={caseInfo(recentUrl.current)} onSaveCopy={(name, url, uwLine) => { const cur = findRecent(recentUrl.current); if (!cur) return false; recentUrl.current = saveRecent({ ...cur, id: undefined, starred: cur.starred, case: name, url, uw: uwLine || undefined, when: Date.now(), updated: undefined }); setCasesTick((n) => n + 1); return true; }} onRunUpdate={(url, uwLine) => { const ok = updateRecent(recentUrl.current, { url, uw: uwLine || undefined }); if (ok) recentUrl.current = url; return ok; }} />
      </>}

    </main>
  );
}

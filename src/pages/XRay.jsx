import { useEffect, useRef, useState } from 'react';
import DropZone from '../components/DropZone.jsx';
import { Lock } from '../components/icons.jsx';
import Working from '../xray/Working.jsx';
import SponsorCard from '../components/SponsorCard.jsx';
import OptionsPanel from '../xray/OptionsPanel.jsx';
import { loadOptions, saveOptions } from '../xray/options.js';
import { makeShareUrl } from '../xray/shareLink.js';
import { saveRecent } from '../xray/recent.js';
import Results from '../xray/Results.jsx';
import { prepareFile, runXray, readHints, dealFromAddress } from '../xray/client.js';
import { buildView } from '../xray/metrics.js';
import { SAMPLES } from '../xray/samples.js';
import { byType, XRAYS } from '../lib/tools.js';
import { linkProps, navigate } from '../lib/router.js';
import { takePending } from '../lib/pending.js';

// One page for all three X-Rays. `tool` is set on /om-xray etc.; it's null on /x-ray (from the home page).
export default function XRay({ tool, sample }) {
  const [state, setState] = useState(() => (sample && tool ? { step: 'done', view: buildView(tool.type, SAMPLES[tool.type]), raw: { type: tool.type, data: SAMPLES[tool.type] }, sample: true } : { step: 'upload' }));
  const [shown, setShown] = useState(tool);
  const [opts, setOptsRaw] = useState(loadOptions);
  const [showOpts, setShowOpts] = useState(false);
  const setOpts = (o) => { setOptsRaw(o); saveOptions(o); };
  const [deal, setDeal] = useState({ city: '', state: '', units: '' });
  const prepRef = useRef(null);
  const timers = useRef([]);
  const live = useRef(true);
  useEffect(() => { live.current = true; return () => { live.current = false; timers.current.forEach(clearInterval); }; }, []);

  useEffect(() => {
    if (sample && tool) { setState({ step: 'done', view: buildView(tool.type, SAMPLES[tool.type]), raw: { type: tool.type, data: SAMPLES[tool.type] }, sample: true }); setShown(tool); }
  }, [sample, tool]);

  const start = async (file) => {
    const t = tool || null;
    const steps = t ? t.steps.slice() : ['Working out what kind of document this is…', 'Finding the key numbers…', 'Checking the details and gaps…', 'Writing your summary…'];
    setState({ step: 'working', fileName: file.name, fileSize: file.size, started: Date.now(), steps, docType: t ? t.type : null, guessing: !t });
    try {
      const prepared = await prepareFile(file);
      prepRef.current = prepared;
      const hints = await readHints(file, prepared).catch(() => ({}));
      if (!t) {
        const g = hints.type;
        const gt = g && byType(g);
        if (live.current) setState((s) => (s.step === 'working' ? { ...s, guessing: false, docType: g, steps: gt ? ['Working out what kind of document this is…'].concat(gt.steps) : s.steps } : s));
      }
      // Fill "About this deal" from the file, never over what the person typed.
      if (live.current) setDeal((d) => ({ city: d.city || hints.city || '', state: d.state || hints.state || '', units: d.units || hints.units || '', auto: !!(hints.city || hints.units) }));
      const out = await runXray(prepared, t ? t.type : null);
      if (!live.current) return;
      const p = (out.data && out.data.property) || {};
      const fromAi = dealFromAddress(p.address);
      setDeal((d) => ({ city: d.city || fromAi.city || '', state: d.state || fromAi.state || '', units: d.units || (p.units ? String(p.units) : ''), auto: d.auto || !!(fromAi.city || p.units) }));
      const found = byType(out.type);
      const mismatch = t && found && found.type !== t.type;
      setShown(found);
      setState({ step: 'done', view: buildView(out.type, out.data), raw: { type: out.type, data: out.data }, truncated: !!out.truncated, note: mismatch ? `This looks like a ${found.doc}, not ${t.doc === 'OM' ? 'an OM' : 'a ' + t.doc}, so here’s the ${found.name}.` : '' });
      window.scrollTo(0, 0);
      const v = buildView(out.type, out.data);
      makeShareUrl(out.type, out.data, opts).then((url) => saveRecent({ url, name: v.name, title: v.title })).catch(() => {});
    } catch (e) {
      if (!live.current) return;
      setState({ step: 'error', msg: (e && e.message) || 'Something went wrong. Please try again.' });
    }
  };

  // A file dropped on the home page arrives here.
  useEffect(() => { const f = takePending(); if (f) start(f); /* eslint-disable-next-line */ }, []);

  const again = () => { prepRef.current = null; setDeal({ city: '', state: '', units: '' }); setState({ step: 'upload' }); if (sample && tool) navigate(tool.path); window.scrollTo(0, 0); };
  const head = shown || tool;

  return (
    <main className={'tool-main' + (state.step === 'done' ? ' wide' : '')}>

      {state.step === 'upload' && <>
        <h1 className="page-title">{tool ? tool.name : 'X-Ray a deal'}</h1>
        <p className="page-blurb">{tool ? tool.blurb : 'Upload an OM, rent roll or T12. We work out which it is and build the summary.'}</p>
        <div style={{ marginTop: 8 }}>
          <DropZone compact onFile={start} title={tool ? `Drop ${tool.doc === 'OM' ? 'an' : 'a'} ${tool.doc}` : 'Drop an OM, rent roll or T12'} chip={tool ? tool.tip : 'No need to say which. We work it out.'} />
        </div>
        <p style={{ margin: '4px 0 0', display: 'flex', gap: 8, alignItems: 'flex-start', fontSize: 14, lineHeight: 1.5, color: 'var(--muted)' }}><Lock size={15} color="#1E3A8A" style={{ marginTop: 2 }} /><span><strong style={{ color: 'var(--ink2)' }}>Private.</strong> Your file is read once to build your summary, then discarded. perdoor never stores it or shares it.</span></p>
        {tool ? <a className="textlink" {...linkProps(tool.path + '?sample=1')} style={{ textDecoration: 'none' }}>No file handy? See a sample {tool.doc === 'OM' ? 'OM' : tool.doc} result</a> : null}
      </>}

      {state.step === 'working' && (
        <div className="work-wrap">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20, minWidth: 0 }}>
            <Working fileName={state.fileName} fileSize={state.fileSize} steps={state.steps} started={state.started} docType={state.docType} guessing={state.guessing} known={!!tool} />
            <SponsorCard slot="xrayWorking" deal={deal} />
          </div>
          <OptionsPanel value={opts} onChange={setOpts} deal={deal} onDeal={setDeal} sub="Pick what goes in your report while we read the file. You can change these later." />
        </div>
      )}

      {state.step === 'error' && (
        <section role="alert" style={{ marginTop: 24, padding: 24, border: '1px solid #F2C9C4', background: '#FEF6F5', borderRadius: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <strong style={{ fontSize: 17, color: 'var(--err)' }}>We couldn’t X-Ray that file</strong>
          <p style={{ margin: 0, fontSize: 15, lineHeight: 1.55, color: 'var(--text3)' }}>{state.msg}</p>
          <div><button type="button" className="btn btn-primary" onClick={again}>Try another file</button></div>
        </section>
      )}

      {state.step === 'done' && (
        <div className="xr-layout">
          <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: 14 }}>
            {state.note ? <div role="note" className="no-print" style={{ padding: '10px 14px', borderRadius: 12, background: 'var(--navy-soft)', fontSize: 14, color: 'var(--navy)' }}>{state.note}</div> : null}
            <div style={{ marginTop: 8 }}><Results view={state.view} raw={state.raw} onAsk={!state.sample && prepRef.current ? (question) => runXray(prepRef.current, null, 'ask', question).then((o) => o.answer) : null} opts={opts} onOpts={setOpts} dealUnits={deal.units} optionsSlot={(
            <div className="xr-opts-narrow no-print" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <button type="button" className="opts-toggle" aria-expanded={showOpts} onClick={() => setShowOpts((v) => !v)}>{showOpts ? 'Hide report options' : 'Report options'}</button>
              {showOpts ? <OptionsPanel value={opts} onChange={setOpts} kind={state.view.kind} title="Report options" sub="Changes apply right away, including to the PDF, Print and Share." /> : null}
            </div>
            )} sample={state.sample} truncated={state.truncated} /></div>
          </div>
          <aside className="xr-side no-print" aria-label="Report options">
            <OptionsPanel value={opts} onChange={setOpts} kind={state.view.kind} title="Report options" sub="Turn sections on or off. The report updates right away." />
          </aside>
        </div>
      )}

      {head && state.step !== 'working' ? (
        <section className="how no-print" aria-label="How it works">
          <h2>How {head.name} works</h2>
          <p className="formula">{head.formula}</p>
          <p>{head.explain}</p>
          <p><strong>Who uses it:</strong> {head.who}</p>
        </section>
      ) : null}
    </main>
  );
}

import { useEffect, useRef, useState } from 'react';
import DropZone from '../components/DropZone.jsx';
import { Back, Lock, Spinner } from '../components/icons.jsx';
import Results from '../xray/Results.jsx';
import { prepareFile, runXray } from '../xray/client.js';
import { buildView } from '../xray/metrics.js';
import { SAMPLES } from '../xray/samples.js';
import { byType, XRAYS } from '../lib/tools.js';
import { linkProps, navigate } from '../lib/router.js';
import { takePending } from '../lib/pending.js';

// One page for all three X-Rays. `tool` is set on /om-xray etc.; it's null on /x-ray (from the home page).
export default function XRay({ tool, sample }) {
  const [state, setState] = useState(() => (sample && tool ? { step: 'done', view: buildView(tool.type, SAMPLES[tool.type]), sample: true } : { step: 'upload' }));
  const [shown, setShown] = useState(tool);
  const timers = useRef([]);
  const live = useRef(true);
  useEffect(() => { live.current = true; return () => { live.current = false; timers.current.forEach(clearInterval); }; }, []);

  useEffect(() => {
    if (sample && tool) { setState({ step: 'done', view: buildView(tool.type, SAMPLES[tool.type]), sample: true }); setShown(tool); }
  }, [sample, tool]);

  const start = async (file) => {
    const t = tool || null;
    const steps = (t || XRAYS[0]).steps.slice();
    if (!t) steps.unshift('Working out what kind of document this is…');
    let i = 0;
    const began = Date.now();
    setState({ step: 'working', fileName: file.name, work: steps[0], secs: 0 });
    timers.current.forEach(clearInterval);
    timers.current = [setInterval(() => {
      if (!live.current) return;
      const secs = Math.round((Date.now() - began) / 1000);
      if (secs > 0 && secs % 12 === 0 && i < steps.length - 1) i += 1;
      setState((s) => (s.step === 'working' ? { ...s, work: steps[i], secs } : s));
    }, 1000)];
    try {
      const prepared = await prepareFile(file);
      const out = await runXray(prepared, t ? t.type : null);
      if (!live.current) return;
      const found = byType(out.type);
      const mismatch = t && found && found.type !== t.type;
      setShown(found);
      setState({ step: 'done', view: buildView(out.type, out.data), truncated: !!out.truncated, note: mismatch ? `This looks like a ${found.doc}, not ${t.doc === 'OM' ? 'an OM' : 'a ' + t.doc}, so here’s the ${found.name}.` : '' });
      window.scrollTo(0, 0);
    } catch (e) {
      if (!live.current) return;
      setState({ step: 'error', msg: (e && e.message) || 'Something went wrong. Please try again.' });
    } finally {
      timers.current.forEach(clearInterval);
    }
  };

  // A file dropped on the home page arrives here.
  useEffect(() => { const f = takePending(); if (f) start(f); /* eslint-disable-next-line */ }, []);

  const again = () => { setState({ step: 'upload' }); if (sample && tool) navigate(tool.path); window.scrollTo(0, 0); };
  const head = shown || tool;

  return (
    <main className="tool-main">
      <a className="back no-print" {...linkProps('/')}><Back size={17} />All tools</a>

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
        <section aria-live="polite" style={{ marginTop: 24, padding: '40px 24px', border: '1px solid var(--line)', borderRadius: 18, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14, textAlign: 'center' }}>
          <Spinner size={36} />
          <strong style={{ fontSize: 19, color: 'var(--ink2)' }}>Reading {state.fileName}</strong>
          <span style={{ fontSize: 15, color: 'var(--muted)' }}>{state.work}</span>
          <span style={{ fontSize: 13, color: 'var(--muted2)' }}>{state.secs > 4 ? state.secs + ' seconds · usually about 90' : 'Usually about 90 seconds. Keep this page open.'}</span>
        </section>
      )}

      {state.step === 'error' && (
        <section role="alert" style={{ marginTop: 24, padding: 24, border: '1px solid #F2C9C4', background: '#FEF6F5', borderRadius: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <strong style={{ fontSize: 17, color: 'var(--err)' }}>We couldn’t X-Ray that file</strong>
          <p style={{ margin: 0, fontSize: 15, lineHeight: 1.55, color: 'var(--text3)' }}>{state.msg}</p>
          <div><button type="button" className="btn btn-primary" onClick={again}>Try another file</button></div>
        </section>
      )}

      {state.step === 'done' && <>
        {state.note ? <div role="note" className="no-print" style={{ padding: '10px 14px', borderRadius: 12, background: 'var(--navy-soft)', fontSize: 14, color: 'var(--navy)' }}>{state.note}</div> : null}
        <div style={{ marginTop: 8 }}><Results view={state.view} sample={state.sample} truncated={state.truncated} onAgain={again} /></div>
      </>}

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

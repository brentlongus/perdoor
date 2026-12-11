import { useEffect, useState } from 'react';
import { Check } from '../components/icons.jsx';
import { byType } from '../lib/tools.js';

const EXPECT = 90; // seconds a typical X-Ray takes

// The "working" card: a page being scanned, steps that check off, and a progress bar.
// Progress is an estimate that eases toward 95% and only completes when the result arrives.
export default function Working({ fileName, fileSize, steps, started, docType, guessing, known, prep }) {
  const doc = docType ? byType(docType) : null;
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 250); return () => clearInterval(t); }, []);
  const secs = Math.max(0, (now - started) / 1000);
  const pct = Math.min(95, 100 * (1 - Math.exp(-secs / (EXPECT * 0.55))));
  const per = EXPECT / steps.length;
  const active = Math.max(doc && !known ? 1 : 0, Math.min(steps.length - 1, Math.floor(secs / per * 0.9)));
  const size = fileSize ? (fileSize > 1048576 ? (fileSize / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(fileSize / 1024)) + ' KB') : '';
  const left = Math.max(0, Math.round(EXPECT - secs));
  return (
    <section className="work" aria-live="polite" aria-label="Reading your file">
      <div className="work-doc" aria-hidden="true">
        <div className="paper">
          <span className="pl w60 strong" /><span className="pl w40" />
          <span className="pgrid">{Array.from({ length: 12 }).map((_, i) => <span key={i} className={'pc' + (i % 5 === 2 ? ' hit' : '')} />)}</span>
          <span className="pl w90" /><span className="pl w75" /><span className="pl w85" /><span className="pl w50" />
          <span className="pbars">{[38, 62, 48, 80, 56, 70].map((h, i) => <span key={i} style={{ height: h + '%' }} />)}</span>
          <span className="pl w80" /><span className="pl w65" />
          <span className="beam" />
        </div>
        <span className="pulse p1" /><span className="pulse p2" />
      </div>
      <div className="work-body">
        <span className="work-kicker">{doc ? (known ? 'Running' : 'Looks like') : 'Reading your document'}</span>
        <strong className="work-title" key={doc ? doc.type : 'unknown'}>{doc ? doc.name : guessing ? 'Checking the document type…' : 'Working out the document type…'}</strong>
        {doc ? <span className="work-doc-type">{doc.docLong.charAt(0).toUpperCase() + doc.docLong.slice(1)}</span> : null}
        <span className="work-size" title={fileName}>{fileName}{size ? ' · ' + size : ''}</span>
        <ol className="work-steps">
          {steps.map((s, i) => (
            <li key={s} className={i < active ? 'done' : i === active ? 'now' : ''}>
              <span className="dot">{i < active ? <Check size={12} color="#FFFFFF" /> : null}</span>
              <span>{s.replace(/…$/, '')}</span>
            </li>
          ))}
        </ol>
        <div className="work-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)} aria-label="Progress"><span style={{ width: pct + '%' }} /></div>
        <span className="work-time">{prep ? <strong className="work-prep">{prep}</strong> : secs < 3 ? 'Usually about 90 seconds. Keep this page open.' : left > 5 ? `${Math.round(secs)}s · about ${left}s to go` : `${Math.round(secs)}s · almost there, long files take a little longer`}</span>
      </div>
    </section>
  );
}

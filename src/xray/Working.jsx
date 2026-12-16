import { useEffect, useState } from 'react';
import { Check } from '../components/icons.jsx';
import { byType } from '../lib/tools.js';

const EXPECT = 90; // seconds a typical X-Ray takes

// The "working" card: a page being scanned, steps that check off, and a progress bar.
// Progress is an estimate that eases toward 95% and only completes when the result arrives.
export default function Working({ fileName, fileSize, steps, started, docType, guessing, known, prep, expect }) {
  const EXP = expect || EXPECT;
  const doc = docType ? byType(docType) : null;
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 250); return () => clearInterval(t); }, []);
  const secs = Math.max(0, (now - started) / 1000);
  const pct = Math.min(95, 100 * (1 - Math.exp(-secs / (EXP * 0.45))));
  // Early steps tick off quickly, later ones take longer: step i finishes at EXP * 0.9 * (i/n)^2
  // (for eight steps: about 1s, 5s, 11s, 20s, 32s, 46s, 62s). The last step stays open until the result arrives.
  const n = steps.length;
  let done = 0;
  while (done < n - 1 && secs >= EXP * 0.9 * Math.pow((done + 1) / n, 2)) done++;
  const active = Math.max(doc && !known ? 1 : 0, done);
  const size = fileSize ? (fileSize > 1048576 ? (fileSize / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(fileSize / 1024)) + ' KB') : '';
  const left = Math.max(0, Math.round(EXP - secs));
  return (
    <section className="work" aria-live="polite" aria-label={doc && doc.input === 'address' ? 'Building your snapshot' : 'Reading your file'}>
      <div className="work-body">
        <span className="work-tile" aria-hidden="true"><svg viewBox="0 0 64 64" width="100%" height="100%" aria-hidden="true"><rect width="64" height="64" rx="12" fill="#1E3A8A" /><g fill="none" stroke="#FFFFFF" strokeWidth="5.5" strokeLinecap="round" strokeLinejoin="round"><rect x="21" y="23" width="22" height="22" rx="4" /><path d="M21 34V54" /><path d="M43 12V34" /></g></svg><span className="scan" /></span>
        <span className="work-kicker">{doc ? (known ? 'Running' : 'Looks like') : 'Reading your document'}</span>
        <h1 className="work-title" key={doc ? doc.type : 'unknown'}>{doc ? doc.name : guessing ? 'Checking the document type…' : 'Working out the document type…'}</h1>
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
        <div className="work-time">{prep ? <strong className="work-prep">{prep}</strong> : (
          <>
            <strong className="work-pct">{Math.round(pct)}%</strong>
            <span>{secs < 3 ? 'Usually about ' + EXP + ' seconds. Keep this page open.' : left > 5 ? <>About <b>{left}s</b> to go</> : (doc && doc.input === 'address' ? 'Almost there' : 'Almost there, long files take a little longer')}</span>
          </>
        )}</div>
      </div>
    </section>
  );
}

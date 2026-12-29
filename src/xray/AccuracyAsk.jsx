import { useState } from 'react';
import { track } from '../lib/track.js';

// One tap at the end of a report: was it right? "Something's off" asks which number, and goes to the admin
// page's issues list (and the owner's email). Only what the person types; never the document or its figures.
export default function AccuracyAsk({ kind, title }) {
  const k = 'perdoor.acc.' + (title || kind || 'x');
  const [step, setStep] = useState(() => { try { return sessionStorage.getItem(k) ? 'done' : 'ask'; } catch (e) { return 'ask'; } });
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const doneNow = () => { setStep('done'); try { sessionStorage.setItem(k, '1'); } catch (e) { /* fine */ } };
  const send = async () => {
    if (note.trim().length < 3) { setErr('Tell us which number looked off.'); return; }
    setBusy(true); setErr('');
    try {
      const r = await fetch('/api/event', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ issue: { kind: 'accuracy', figure: String(title || '').slice(0, 80), note: note.trim(), page: String(kind || '').slice(0, 40) } }) });
      if (!r.ok) throw new Error('x');
      track('accurate_no'); doneNow();
    } catch (e) { setErr('That didn’t send. Please try again.'); }
    setBusy(false);
  };
  if (step === 'done') return <div className="acc-ask no-print done" role="status">Thanks. That helps us get the numbers right.</div>;
  return (
    <div className="acc-ask no-print">
      {step === 'ask' ? <>
        <strong>Was this report accurate?</strong>
        <span className="acc-acts">
          <button type="button" className="btn btn-ghost" onClick={() => { track('accurate_yes'); doneNow(); }}>Yes, looks right</button>
          <button type="button" className="btn btn-ghost" onClick={() => setStep('off')}>Something’s off</button>
        </span>
      </> : <>
        <strong>What looked off?</strong>
        <span className="acc-sub">Which number, and what should it be? This goes straight to the person who builds perdoor.</span>
        <textarea className="field" rows={3} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Occupancy shows 93%, but the rent roll has 8 vacant units out of 120" autoFocus />
        {err ? <span className="acc-err" role="alert">{err}</span> : null}
        <span className="acc-acts"><button type="button" className="btn btn-primary" disabled={busy} onClick={send}>{busy ? 'Sending…' : 'Send'}</button><button type="button" className="btn btn-ghost" onClick={() => setStep('ask')}>Cancel</button></span>
      </>}
    </div>
  );
}

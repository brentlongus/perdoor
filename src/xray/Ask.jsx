import { useState } from 'react';
import { Spinner } from '../components/icons.jsx';

const IDEAS = {
  om: ['What are the biggest expense differences between the pro forma and the T12?', 'Is there a renovation plan, and what premiums are assumed?'],
  rent_roll: ['What is the average rent on the 2-bed units?', 'Which units have the largest balances owed?'],
  t12: ['Which expense lines grew the most over the year?', 'Are there any one-time items in repairs?'],
};

// Follow-up questions about the uploaded document, answered from that document only.
export default function Ask({ kind, onAsk, onClose }) {
  const [q, setQ] = useState('');
  const [items, setItems] = useState([]);
  const [busy, setBusy] = useState(false);
  const send = async (text) => {
    const question = (text || q).trim();
    if (question.length < 3 || busy) return;
    setBusy(true); setQ('');
    const i = items.length;
    setItems((xs) => [...xs, { q: question, a: null }]);
    try {
      const raw = await onAsk(question);
      const a = typeof raw === 'string' && raw.trim() && !/^(null|undefined|none|n\/a)\.?$/i.test(raw.trim()) ? raw.trim() : '';
      setItems((xs) => xs.map((x, j) => (j === i ? (a ? { ...x, a } : { ...x, a: 'No answer came back for that one. Try asking it a different way.', empty: true }) : x)));
    } catch (e) {
      setItems((xs) => xs.map((x, j) => (j === i ? { ...x, a: (e && e.message) || 'We couldn’t answer that. Please try again.', err: true } : x)));
    }
    setBusy(false);
  };
  return (
    <section className={'ask' + (items.some((x) => x.a && !x.err && !x.empty) ? '' : ' no-print')} aria-label="Ask about this document">
      <div className="ask-head"><div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12 }}><h2>Ask about this document</h2>{onClose ? <button type="button" className="textlink no-print" style={{ fontSize: 13, minHeight: 32, color: 'var(--muted)' }} onClick={onClose}>Close</button> : null}</div><span>Answers come only from your file. Each question reads the file again, so keep this page open.</span></div>
      {items.length ? (
        <ol className="ask-list">
          {items.map((x, i) => (
            <li key={i} className={x.err || x.empty ? 'no-print' : ''}>
              <strong>{x.q}</strong>
              {x.a == null ? <span className="ask-wait"><Spinner size={16} />Reading the document…</span> : <p className={x.err ? 'err' : x.empty ? 'ask-empty' : ''}>{x.a}</p>}
            </li>
          ))}
        </ol>
      ) : (
        <div className="ask-ideas no-print">{(IDEAS[kind] || []).map((t) => <button key={t} type="button" onClick={() => send(t)} disabled={busy}>{t}</button>)}</div>
      )}
      <form className="ask-form no-print" onSubmit={(e) => { e.preventDefault(); send(); }}>
        <label className="sr" htmlFor="ask-q">Your question</label>
        <input id="ask-q" className="field" value={q} maxLength={500} placeholder="Ask a question about this document" onChange={(e) => setQ(e.target.value)} />
        <button type="submit" className="btn btn-primary" disabled={busy || q.trim().length < 3}>Ask</button>
      </form>
    </section>
  );
}

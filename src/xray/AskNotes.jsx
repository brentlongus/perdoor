import { Close } from '../components/icons.jsx';

// Source references like "(page 12)" or "(T12, line 8)" shown as small tags.
const REF = /\s*\(((?:[^()]*?\b(?:page|pages|p\.|pp\.|line|lines|section|tab|sheet|row|rows|unit)\b[^()]*))\)/gi;
function withRefs(str) {
  const out = []; let last = 0; let m; let k = 0;
  REF.lastIndex = 0;
  while ((m = REF.exec(str))) {
    if (m[1].length > 60) continue;
    out.push(str.slice(last, m.index) + ' ');
    out.push(<span key={k++} className="ad-cite">{m[1].replace(/\bpage\s+/i, 'p. ').replace(/\bpages\s+/i, 'pp. ')}</span>);
    last = m.index + m[0].length;
  }
  out.push(str.slice(last));
  return out;
}
// A short answer into paragraphs and "- " lists.
export function Answer({ text }) {
  const blocks = []; let list = null;
  String(text).split('\n').forEach((ln) => {
    const m = ln.match(/^\s*[-•*]\s+(.*)$/);
    if (m) { if (!list) { list = []; blocks.push(list); } list.push(m[1]); return; }
    list = null;
    if (ln.trim()) blocks.push(ln.trim());
  });
  return <>{blocks.map((b, i) => (Array.isArray(b) ? <ul key={i}>{b.map((x, j) => <li key={j}>{withRefs(x)}</li>)}</ul> : <p key={i}>{withRefs(b)}</p>))}</>;
}

// "Notes from Ask" at the end of a report.
export default function AskNotes({ notes, onRemove }) {
  if (!notes || !notes.length) return null;
  return (
    <section className="xr-sec ask-notes" id="ask-notes" aria-labelledby="ask-notes-h">
      <h2 id="ask-notes-h">Notes from Ask</h2>
      <ol>
        {notes.map((n, i) => (
          <li key={i}>
            <div className="an-q"><span className="an-n" aria-hidden="true">{i + 1}</span><strong>{n.q}</strong>{onRemove ? <button type="button" className="an-x no-print" aria-label="Remove this note" title="Remove from report" onClick={() => onRemove(i)}><Close size={12} /></button> : null}</div>
            <div className="an-a"><Answer text={n.a} /></div>
          </li>
        ))}
      </ol>
      <p className="an-src">Answers written by AI from the documents and this report. Check key figures against the source.</p>
    </section>
  );
}

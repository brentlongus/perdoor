import { Close } from '../components/icons.jsx';

// A short answer into paragraphs and "- " lists.
export function Answer({ text }) {
  const blocks = []; let list = null;
  String(text).split('\n').forEach((ln) => {
    const m = ln.match(/^\s*[-•*]\s+(.*)$/);
    if (m) { if (!list) { list = []; blocks.push(list); } list.push(m[1]); return; }
    list = null;
    if (ln.trim()) blocks.push(ln.trim());
  });
  return <>{blocks.map((b, i) => (Array.isArray(b) ? <ul key={i}>{b.map((x, j) => <li key={j}>{x}</li>)}</ul> : <p key={i}>{b}</p>))}</>;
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
            <div className="an-q"><strong>{n.q}</strong>{onRemove ? <button type="button" className="an-x no-print" aria-label="Remove this note" title="Remove from report" onClick={() => onRemove(i)}><Close size={12} /></button> : null}</div>
            <div className="an-a"><Answer text={n.a} /></div>
          </li>
        ))}
      </ol>
      <p className="an-src">Answers written by AI from the documents and this report. Check key figures against the source.</p>
    </section>
  );
}

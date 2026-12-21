import { useEffect, useState } from 'react';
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

// "Notes" at the end of a report: answers kept from Ask, and notes in the person's own words.
const isOwn = (n) => !!(n.own || n.o);
function NoteForm({ init = '', onSave, onCancel, label }) {
  const [t, setT] = useState(init);
  return (
    <form className="an-form no-print" onSubmit={(e) => { e.preventDefault(); if (t.trim()) onSave(t); }}>
      <textarea className="field" autoFocus value={t} onChange={(e) => setT(e.target.value)} placeholder="Write a note for this report…" rows={3} maxLength={4000} aria-label={label} />
      <div><button type="submit" className="btn btn-primary" disabled={!t.trim()}>Save note</button><button type="button" className="textlink" onClick={onCancel}>Cancel</button></div>
    </form>
  );
}
export default function AskNotes({ notes, onRemove, onAdd, onEdit }) {
  const [writing, setWriting] = useState(false);
  const [editing, setEditing] = useState(-1);
  // "+ Write a note" in the doc tracker opens the form here.
  useEffect(() => { if (!onAdd) return undefined; const f = () => { setWriting(true); setTimeout(() => { const el = document.getElementById('ask-notes'); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 30); }; window.addEventListener('perdoor:write-note', f); return () => window.removeEventListener('perdoor:write-note', f); }, [!!onAdd]);
  const list = notes || [];
  if (!list.length && !onAdd) return null;
  const anyAsk = list.some((n) => !isOwn(n));
  return (
    <section className={'xr-sec ask-notes' + (list.length ? '' : ' no-print an-empty')} id="ask-notes" aria-labelledby="ask-notes-h">
      <div className="an-head"><h2 id="ask-notes-h">Notes</h2>{onAdd && !writing ? <button type="button" className="textlink an-write no-print" onClick={() => setWriting(true)}>+ Write a note</button> : null}</div>
      {writing ? <NoteForm label="New note" onSave={(t) => { onAdd(t); setWriting(false); }} onCancel={() => setWriting(false)} /> : null}
      {list.length ? <ol>
        {list.map((n, i) => (
          <li key={i} className={isOwn(n) ? 'an-own' : ''}>
            <div className="an-q">
              <span className="an-n" aria-hidden="true">{i + 1}</span>
              <span className="an-qt"><em className="an-tag">{isOwn(n) ? 'Your note' : 'From Ask'}</em>{isOwn(n) ? null : <strong>{n.q}</strong>}</span>
              {onEdit && isOwn(n) && editing !== i ? <button type="button" className="textlink an-edit no-print" onClick={() => setEditing(i)}>Edit</button> : null}
              {onRemove ? <button type="button" className="an-x no-print" aria-label="Remove this note" title="Remove from report" onClick={() => onRemove(i)}><Close size={12} /></button> : null}
            </div>
            {editing === i ? <NoteForm init={n.a} label="Edit note" onSave={(t) => { onEdit(i, t); setEditing(-1); }} onCancel={() => setEditing(-1)} /> : <div className="an-a"><Answer text={n.a} /></div>}
          </li>
        ))}
      </ol> : <p className="an-none no-print">Add your own notes here, or keep answers from Ask with “+ Add to report”. Notes print and go with shared links.</p>}
      {anyAsk ? <p className="an-src">Notes marked From Ask were written by AI from the documents and this report. Check key figures against the source.</p> : null}
    </section>
  );
}

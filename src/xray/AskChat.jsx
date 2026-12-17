import { useEffect, useRef, useState } from 'react';
import { Close, FileI } from '../components/icons.jsx';
import { chatContext, sharedContext, askChat, loadChat, saveChat, ideasFor } from './askChat.js';
import { findRecent, addNote, notesOf, onNotes } from './recent.js';
import { Answer } from './AskNotes.jsx';
import { track } from '../lib/track.js';

const extOf = (f) => ((String(f).match(/\.([a-z0-9]{2,5})$/i) || [])[1] || 'File').toUpperCase().replace('XLSM', 'XLSX');
// "Boardwalk Village - Rent Roll - 12.03.2026 (1).xlsx" -> "Rent Roll · 12.03.2026"
function shortName(f, prop) {
  let n = String(f).replace(/\.[a-z0-9]{2,5}$/i, '').replace(/\s*\(\d+\)\s*$/, '').replace(/[_]+/g, ' ').trim();
  const p = String(prop || '').replace(/ apartments?$/i, '').trim();
  if (p && n.toLowerCase().startsWith(p.toLowerCase())) n = n.slice(p.length).replace(/^[\s\-–—_:·]+/, '');
  n = n.replace(/\s+[-–—]\s+/g, ' · ').trim();
  return n || String(f);
}

// "Ask": a chat panel about one saved report and its original files.
export default function AskChat({ id, shared, onClose }) {
  // shared: { key, name, title, obj, att } for someone who opened a shared link.
  const entry = shared ? { name: shared.name, title: shared.title } : findRecent(id);
  const key = shared ? shared.key : entry ? entry.id : id;
  const [ctx, setCtx] = useState(null);
  const [ctxErr, setCtxErr] = useState('');
  const [turns, setTurns] = useState(() => loadChat(key));
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [notes, setNotes] = useState(() => (shared ? [] : notesOf(key)));
  useEffect(() => (shared ? undefined : onNotes(() => setNotes(notesOf(key)))), [key]);
  const added = (t) => notes.some((n) => n.q === t.q && n.a === t.a);
  const listRef = useRef(null), inRef = useRef(null), boxRef = useRef(null);
  const closeRef = useRef(onClose); closeRef.current = onClose;
  const close = () => closeRef.current();

  useEffect(() => {
    let on = true;
    (shared ? sharedContext(shared.key, shared.obj, shared.att) : chatContext(id)).then((c) => { if (on) setCtx(c); }).catch((e) => { if (on) setCtxErr((e && e.message) || 'We couldn’t open this report.'); });
    return () => { on = false; };
  }, [key]);
  useEffect(() => { const el = listRef.current; if (el) el.scrollTop = el.scrollHeight; }, [turns]);
  useEffect(() => {
    const prev = document.activeElement;
    const t = setTimeout(() => inRef.current && inRef.current.focus(), 60);
    const esc = (e) => { if (e.key === 'Escape') closeRef.current(); };
    document.addEventListener('keydown', esc);
    document.body.classList.add('chat-open');
    return () => { clearTimeout(t); document.removeEventListener('keydown', esc); document.body.classList.remove('chat-open'); if (prev && prev.focus) prev.focus(); };
  }, []);

  const send = async (text) => {
    const question = String(text || q).trim();
    if (question.length < 2 || busy || !ctx) return;
    setQ(''); setBusy(true);
    const before = turns;
    const next = [...before, { q: question, a: null }];
    setTurns(next);
    track('ask_chat', { kind: ctx.kind, docs: ctx.docs.length });
    let done;
    try {
      const a = await askChat(ctx, before, question);
      done = [...before, a ? { q: question, a, at: Date.now() } : { q: question, a: 'No answer came back for that one. Try asking it a different way.', err: true }];
    } catch (e) {
      done = [...before, { q: question, a: (e && e.message) || 'We couldn’t answer that. Please try again.', err: true }];
    }
    setTurns(done); saveChat(key, done.filter((x) => !x.err)); setBusy(false);
    setTimeout(() => inRef.current && inRef.current.focus(), 30);
  };
  const clear = () => { setTurns([]); saveChat(key, []); };

  return (
    <div className="chat-layer" onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }}>
      <aside ref={boxRef} className="chat" role="dialog" aria-modal="true" aria-labelledby="chat-h">
        <header className="chat-head">
          <div className="chat-title">
            <h2 id="chat-h">Ask</h2>
            <span>{entry ? entry.name : ''}{entry && entry.title ? <em> · {String(entry.title).replace(/ X-Ray$/, '')}</em> : null}</span>
          </div>
          <button type="button" className="chat-x" aria-label="Close" onClick={close}><Close size={16} /></button>
        </header>
        <div className="chat-reads">
          {ctxErr ? <span className="err">{ctxErr}</span> : !ctx ? <span>Opening the documents…</span> : <>
            <span className="chat-reads-lab">Reads</span>
            <span className="chat-chips">
              {ctx.files.map((f) => { const n = shortName(f, entry && entry.name); return <span key={f} className="chat-chip" title={f}><b>{extOf(f)}</b><span>{n}</span></span>; })}
              <span className="chat-chip rep" title="The perdoor report"><FileI size={12} /><span>Report</span></span>
            </span>
          </>}
          {ctx && ctx.shared ? <small>The sender didn’t attach the original files, so answers come from the report alone.</small> : null}
          {ctx && ctx.missing ? <small>The original file isn’t kept for reports run before this feature, so answers come from the report alone.</small> : null}
        </div>
        <div ref={listRef} className="chat-list" aria-live="polite">
          {turns.length ? turns.map((t, i) => (
            <div key={i} className="chat-turn">
              <div className="chat-q">{t.q}</div>
              {t.a == null ? <div className="chat-a wait"><span className="chat-dots" aria-label="Reading"><i /><i /><i /></span>{i === 0 ? 'Reading the documents…' : 'Thinking…'}</div>
                : <div className={'chat-a' + (t.err ? ' err' : '')}><Answer text={t.a} />{!shared && !t.err ? (added(t) ? <span className="chat-add done">✓ Added to report</span> : <button type="button" className="chat-add" onClick={() => { addNote(key, t); track('ask_note'); }}>+ Add to report</button>) : null}</div>}
            </div>
          )) : (
            <div className="chat-empty">
              <p>Ask anything about this deal. Answers come only from {ctx && ctx.files.length > 1 ? 'these documents' : ctx && ctx.files.length ? 'this document' : 'the report'}.</p>
              <div className="chat-ideas">{ideasFor(ctx).map((t) => <button key={t} type="button" disabled={!ctx || busy} onClick={() => send(t)}>{t}</button>)}</div>
            </div>
          )}
        </div>
        <form className="chat-form" onSubmit={(e) => { e.preventDefault(); send(); }}>
          <label className="sr" htmlFor="chat-q">Your question</label>
          <textarea id="chat-q" ref={inRef} rows={1} maxLength={500} value={q} placeholder={ctx ? 'Ask a question' : 'Opening…'} disabled={!ctx}
            onChange={(e) => { setQ(e.target.value); e.target.style.height = 'auto'; e.target.style.height = Math.min(e.target.scrollHeight, 120) + 'px'; }}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }} />
          <button type="submit" className="chat-send" aria-label="Send" disabled={!ctx || busy || q.trim().length < 2}>
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </button>
        </form>
        <footer className="chat-foot"><span>Check key figures against the source.</span>{turns.length && !busy ? <button type="button" className="textlink" onClick={clear}>Clear conversation</button> : null}</footer>
      </aside>
    </div>
  );
}

import { createPortal } from 'react-dom';
import { useEffect, useRef, useState } from 'react';
import { Close, FileI } from '../components/icons.jsx';
import { useRoom, postRoom, myName, setMyName } from './room.js';
import { chatContext, sharedContext, askChat, loadChat, saveChat, ideasFor } from './askChat.js';
import { findRecent, addNote, notesOf, onNotes, sameNote } from './recent.js';
import { Answer } from './AskNotes.jsx';
import PdAvatar from '../components/PdAvatar.jsx';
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
export default function AskChat({ id, shared, onClose, initial, room }) {
  // Review together: questions and answers from everyone with the link, live.
  const { items: roomItems } = useRoom(room || null);
  const [who, setWho] = useState(myName);
  const [askName] = useState(() => !myName());
  // shared: { key, name, title, obj, att } for someone who opened a shared link.
  // Pin the saved entry's id when the chat opens: adding a note updates the report's link,
  // so looking it up by the old link again would lose it after the first note.
  const [pinned] = useState(() => (shared ? null : (findRecent(id) || {}).id || null));
  const entry = shared ? { name: shared.name, title: shared.title } : findRecent(pinned || id);
  const key = shared ? shared.key : pinned || (entry ? entry.id : id);
  const [ctx, setCtx] = useState(null);
  const [ctxErr, setCtxErr] = useState('');
  const [turns, setTurns] = useState(() => loadChat(key));
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [notes, setNotes] = useState(() => (shared ? [] : notesOf(key)));
  useEffect(() => (shared ? undefined : onNotes(() => setNotes(notesOf(key)))), [key]);
  const added = (t) => notes.some((n) => sameNote(n, t));
  // The home page's sample deal: 3 questions per visitor.
  const SAMPLE_MAX = 3;
  const sampleUsed = () => { try { return Number(localStorage.getItem('perdoor.sampleAsk') || 0); } catch (e) { return 0; } };
  const [sampleLeft, setSampleLeft] = useState(() => (shared && shared.sample ? Math.max(0, SAMPLE_MAX - sampleUsed()) : null));
  const outOfSample = sampleLeft === 0;
  const listRef = useRef(null), inRef = useRef(null), boxRef = useRef(null);
  const closeRef = useRef(onClose); closeRef.current = onClose;
  const close = () => closeRef.current();

  useEffect(() => {
    let on = true;
    (shared ? sharedContext(shared.key, shared.obj, shared.att) : chatContext(id)).then((c) => { if (on) setCtx(c); }).catch((e) => { if (on) setCtxErr((e && e.message) || 'We couldn’t open this report.'); });
    return () => { on = false; };
  }, [key]);
  useEffect(() => { const el = listRef.current; if (el) el.scrollTop = el.scrollHeight; }, [turns, roomItems.length]);
  // Opened from a question in the report: ask it as soon as the documents are ready.
  const firstRef = useRef(initial);
  useEffect(() => { if (ctx && firstRef.current) { const t = firstRef.current; firstRef.current = null; send(t); } }, [ctx]);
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
    if (question.length < 2 || busy || !ctx || outOfSample) return;
    if (sampleLeft != null) { const n = sampleUsed() + 1; try { localStorage.setItem('perdoor.sampleAsk', String(n)); } catch (e) { /* ignore */ } setSampleLeft(Math.max(0, SAMPLE_MAX - n)); }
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
    const last = done[done.length - 1];
    if (room && last && !last.err && last.a) { last.mine = true; postRoom(room, { t: 'qa', by: myName() || 'Someone', q: last.q, a: last.a }).catch(() => {}); }
    setTimeout(() => inRef.current && inRef.current.focus(), 30);
  };
  const clear = () => { setTurns([]); saveChat(key, []); };

  // Your own turns, plus questions others asked in the shared review (newest last).
  const shown = (() => {
    if (!room || !roomItems.length) return turns;
    const mineSet = new Set(turns.map((t) => t.q + '\u0001' + t.a));
    const theirs = roomItems.filter((x) => x.t === 'qa' && !mineSet.has(x.q + '\u0001' + x.a)).map((x) => ({ q: x.q, a: x.a, at: x.at, by: x.by, theirs: true }));
    return [...turns, ...theirs].sort((a1, b1) => (a1.at || 9e15) - (b1.at || 9e15));
  })();
  const src = ctx ? (ctx.files.length > 1 ? 'these documents' : ctx.files.length ? 'this document' : 'the report') : 'the documents';
  // Rendered at the page root, so a moving or transformed report around it can't push it off screen.
  return createPortal(
    <div className="chat-layer" onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }}>
      <aside ref={boxRef} className="chat" role="dialog" aria-modal="true" aria-labelledby="chat-h">
        <div className="chat-winbar"><span aria-hidden="true">perdoor · Ask</span><button type="button" className="chat-winx" aria-label="Close" onClick={close}><Close size={15} /></button></div>
        <header className="chat-head">
          <div className="chat-top">
            <span className="chat-kick">Ask</span>
            <span className="chat-acts">
              {turns.length && !busy ? <button type="button" className="chat-new" onClick={clear}>New chat</button> : null}
              <button type="button" className="chat-x chat-x-m" aria-label="Close" onClick={close}><Close size={15} /></button>
            </span>
          </div>
          <h2 id="chat-h">{entry ? entry.name : 'This report'}</h2>
          <div className="chat-src">
            {ctxErr ? <span className="err">{ctxErr}</span> : !ctx ? <span className="chat-opening">Opening the documents…</span> : <>
              {ctx.files.map((f) => <span key={f} className="chat-chip" title={f}><b>{extOf(f)}</b><span>{shortName(f, entry && entry.name)}</span></span>)}
              <span className="chat-chip rep" title="The perdoor report"><FileI size={12} /><span>Report</span></span>
            </>}
          </div>
          {ctx && ctx.shared && !(shared && shared.sample) ? <p className="chat-miss">The sender didn’t attach the original files, so answers come from the report alone.</p> : null}
          {shared && shared.sample ? <p className="chat-miss">A sample deal: answers come from its OM, rent roll, T12 and location reports. {sampleLeft ? sampleLeft + (sampleLeft === 1 ? ' question' : ' questions') + ' left to try.' : ''}</p> : null}
          {room ? <p className="chat-miss chat-live">Shared chat: everyone with the link sees these questions and answers.</p> : null}
          {ctx && ctx.missing ? <p className="chat-miss">The original file wasn’t kept for this older report, so answers come from the report alone.</p> : null}
        </header>
        <div ref={listRef} className="chat-list" aria-live="polite">
          {shown.length ? shown.map((t, i) => (
            <div key={i} className={'chat-turn' + (t.by ? ' theirs' : '')}>
              {t.by ? <p className="chat-by">{t.by} asked</p> : null}
              <div className="chat-q">{t.q}</div>
              <div className="chat-arow">
                <PdAvatar />
                {t.a == null ? <div className="chat-a wait"><span className="chat-dots" aria-hidden="true"><i /><i /><i /></span>{i === 0 ? 'Reading the documents…' : 'Thinking…'}</div>
                  : <div className={'chat-a' + (t.err ? ' err' : '')}>
                    <Answer text={t.a} />
                    {!shared && !t.err && !t.theirs ? (added(t) ? <span className="chat-add done">Added to report</span>
                      : <button type="button" className="chat-add" onClick={() => { addNote(key, t); track('ask_note'); }}>+ Add to report</button>) : null}
                  </div>}
              </div>
            </div>
          )) : (
            <div className="chat-empty">
              <p>Ask anything about this deal.</p>
              <ul className="chat-ideas">{ideasFor(ctx).map((t) => <li key={t}><button type="button" disabled={!ctx || busy} onClick={() => send(t)}><span>{t}</span><svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg></button></li>)}</ul>
            </div>
          )}
        </div>
        <div className="chat-bottom">
          {outOfSample && !busy ? <p className="chat-limit">That’s the sample. Drop in your own deal to keep asking. <button type="button" className="textlink" onClick={() => { close(); setTimeout(() => window.scrollTo({ top: 0, behavior: 'smooth' }), 50); }}>Upload a deal</button></p> : null}
          {room && askName ? <input className="chat-who" value={who} onChange={(e) => { setWho(e.target.value); setMyName(e.target.value); }} placeholder="Your name, so others see who asked" aria-label="Your name" maxLength={40} /> : null}
          <form className="chat-form" onSubmit={(e) => { e.preventDefault(); send(); }}>
            <label className="sr" htmlFor="chat-q">Your question</label>
            <textarea id="chat-q" ref={inRef} rows={1} maxLength={500} value={q} placeholder={outOfSample ? 'No sample questions left' : ctx ? (shared ? 'Ask a question…' : 'Ask a question, or “make a note that…”') : 'Opening…'} disabled={!ctx || outOfSample}
              onChange={(e) => { setQ(e.target.value); e.target.style.height = 'auto'; e.target.style.height = Math.min(e.target.scrollHeight, 120) + 'px'; }}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }} />
            <button type="submit" className="chat-send" aria-label="Send" disabled={!ctx || busy || q.trim().length < 2}>
              <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </button>
          </form>
          <p className="chat-note">Answers come only from {src}. Check key figures.</p>
        </div>
      </aside>
    </div>, document.body
  );
}

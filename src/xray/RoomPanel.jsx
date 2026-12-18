import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { postRoom, myName, setMyName, markSeen } from './room.js';
import { useAccount, setPrefs } from '../lib/account.js';
import { askChat } from './askChat.js';
import { uploadFiles, readAttachments, downloadAttachment, attachOf, MAX_ATTACH } from './attach.js';
import { Answer } from './AskNotes.jsx';
import PdAvatar from '../components/PdAvatar.jsx';
import { Close } from '../components/icons.jsx';

const initials = (n) => String(n || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?';
const tint = (n) => ['a1', 'a2', 'a3', 'a4'][String(n || '').split('').reduce((s, c) => s + c.charCodeAt(0), 0) % 4];
const clock = (t) => new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
const kb = (n) => (n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB');
const ASK = /^\s*@perdoor\b[\s,:]*/i;
const Clip = () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M21 12.5l-8.5 8.5a6 6 0 0 1-8.5-8.5l9-9a4 4 0 0 1 5.7 5.7l-9 9a2 2 0 0 1-2.8-2.8l8.3-8.3" /></svg>;

// The group chat: one thread for people, perdoor's answers and files. Everything is encrypted in the browser.
export default function RoomPanel({ room, feed, here, getCtx, attach, focus, onFocus, onClose, docked, onInvite, draft, ideas }) {
  const { items, state } = feed;
  const [askName, setAskName] = useState(() => !myName());
  const [name, setName] = useState(myName);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState(null);
  const [err, setErr] = useState('');
  const [copied, setCopied] = useState(false);
  const listRef = useRef(null), inRef = useRef(null), fileRef = useRef(null);
  // Signed in with a name: use it. Signed in without one: the name typed here is saved to the account.
  const { account } = useAccount();
  useEffect(() => { if (account && account.name) { setName(account.name); setAskName(false); } }, [account && account.name]);
  useEffect(() => { markSeen(room.id, items.length); }, [room.id, items.length]);
  useEffect(() => { if (focus) setTimeout(() => inRef.current && inRef.current.focus(), 50); }, [focus && focus.key]);
  // A question picked on the report lands in the box, ready for Ask perdoor.
  useEffect(() => { if (draft) { setText(draft.text || ''); setTimeout(() => inRef.current && inRef.current.focus(), 50); } }, [draft && draft.k]);
  useEffect(() => { const el = listRef.current; if (el) el.scrollTop = el.scrollHeight; }, [items.length, pending]);

  // The originals attached to the link show at the top of the chat.
  const [linked, setLinked] = useState(null);
  useEffect(() => { if (!attach) return undefined; let on = true; readAttachments(attach).then((x) => { if (on) setLinked(x ? x.files : []); }).catch(() => { if (on) setLinked([]); }); return () => { on = false; }; }, [attach && attach.id]);
  // Faces: everyone who has posted or is here now, with a green dot on who's here.
  const people = useMemo(() => {
    const m = new Map();
    items.forEach((x) => { if (x.by) m.set(x.by, (m.get(x.by) || 0) + 1); });
    (here || []).forEach((n) => { if (!m.has(n)) m.set(n, 0); });
    return [...m.entries()].map(([n, c]) => ({ n, c, here: (here || []).includes(n) })).sort((a, b) => Number(b.here) - Number(a.here) || b.c - a.c);
  }, [items, here]);

  const who = () => { const n = name.trim(); if (n) { setMyName(n); if (account && !account.name) setPrefs({ name: n }).catch(() => {}); } return n; };
  const tag = () => (focus ? { on: focus.key, onLabel: focus.label } : {});
  const done = () => { setAskName(false); if (focus && onFocus) onFocus(null); };
  const send = async (e, ask) => {
    if (e) e.preventDefault();
    let t = text.trim();
    const by = who();
    if (!t || busy) return;
    if (!by) { setErr('Add your name first, so others know who wrote it.'); return; }
    // "@perdoor" at the start still works, the same as the Ask perdoor button.
    if (ASK.test(t)) { ask = true; t = t.replace(ASK, '').trim(); }
    setErr(''); setBusy(true);
    try {
      if (ask && getCtx) {
        if (t.length < 2) throw new Error('Type a question for perdoor first.');
        setText(''); setPending({ q: t, by });
        const ctx = await getCtx();
        const history = items.filter((x) => x.t === 'qa').slice(-6).map((x) => ({ q: x.q, a: x.a }));
        const a = await askChat(ctx, history, t);
        await postRoom(room, { t: 'qa', by, q: t, a: a || 'No answer came back for that one. Try asking it a different way.', ...tag() });
      } else {
        await postRoom(room, { t: 'c', by, text: t.slice(0, 2000), ...tag() });
        setText('');
      }
      done();
    } catch (x) { setErr(x.message || 'That didn’t send. Try again.'); }
    setPending(null); setBusy(false);
  };
  const addFile = async (f) => {
    if (!f) return;
    const by = who();
    if (!by) { setErr('Add your name first, so others know who added it.'); return; }
    if (f.size > MAX_ATTACH) { setErr('That file is too large (60 MB at most).'); return; }
    setErr(''); setBusy(true);
    try {
      const up = await uploadFiles([{ name: f.name, type: f.type, size: f.size, blob: f }]);
      const att = attachOf(up.tag);
      await postRoom(room, { t: 'f', by, name: f.name.slice(0, 120), size: f.size, att });
    } catch (x) { setErr('That file couldn’t be added. Try again in a moment.'); }
    setBusy(false);
  };
  const getFile = async (att, name) => {
    try {
      const list = await readAttachments(att);
      const f = list && (list.files.find((x) => x.n === name) || list.files[0]);
      if (!f) throw new Error('gone');
      await downloadAttachment(att, f);
    } catch (x) { setErr('That file couldn’t be downloaded. It may have been deleted (files are kept 30 days).'); }
  };
  // Invite: the page's own link when it is a shared link; otherwise the report's Share panel.
  const invite = async () => {
    if (onInvite && onInvite()) return;
    try { await navigator.clipboard.writeText(window.location.href); setCopied(true); setTimeout(() => setCopied(false), 2500); } catch (e) { setErr('Copy the address from your browser and send it to anyone.'); }
  };

  const feedList = [...items.filter((x) => x.t === 'c' || x.t === 'qa' || x.t === 'f')].sort((a, b) => (a.at || 0) - (b.at || 0));
  return createPortal(
    <aside className={'room gc' + (docked ? ' docked' : '')} aria-label="Group chat">
      <div className="room-head">
        <strong>Group chat</strong>
        {people.length ? <span className="gc-faces" aria-label={people.map((p) => p.n + (p.here ? ', here now' : '')).join('; ')}>
          {people.slice(0, 4).map((p) => <i key={p.n} className={'room-av ' + tint(p.n)} title={p.n + (p.here ? ' · here now' : '')}>{initials(p.n)}{p.here ? <b className="gc-dot" /> : null}</i>)}
          {people.length > 4 ? <em>+{people.length - 4}</em> : null}
        </span> : null}
        {state !== 'gone' ? <button type="button" className="btn btn-primary gc-invite" onClick={invite}>{copied ? 'Link copied' : 'Invite'}</button> : null}
        <button type="button" className="room-x" aria-label="Close the group chat" onClick={onClose}><Close size={15} /></button>
      </div>
      {copied ? <p className="gc-copied" role="status">Link copied. Send it to anyone.</p> : null}
      <div ref={listRef} className="room-list" aria-live="polite">
        {linked && linked.length ? <div className="gc-linked"><p>Files</p>{linked.map((f) => <button key={f.n} type="button" className="room-file" onClick={() => downloadAttachment(attach, f).catch(() => setErr('That file couldn’t be downloaded.'))}><Clip />{f.n}</button>)}</div> : null}
        {!feedList.length && !pending ? <><p className="room-empty">Everyone you invite sees this chat. Talk the deal through, add files, or tap <b>Ask perdoor</b> and the answer shows up for everyone.</p>{getCtx && ideas && ideas.length ? <ul className="chat-ideas gc-ideas">{ideas.map((t) => <li key={t}><button type="button" onClick={() => { setText(t); setTimeout(() => inRef.current && inRef.current.focus(), 30); }}><span>{t}</span></button></li>)}</ul> : null}</> : null}
        {feedList.map((x, i) => (
          <div key={i} className={'room-m' + (x.t === 'qa' ? ' qa' : '')}>
            <i className={'room-av ' + tint(x.by)}>{initials(x.by)}</i>
            <div className="room-mb">
              <p className="room-meta"><strong>{x.by}</strong> <span>{x.at ? clock(x.at) : ''}</span></p>
              {x.onLabel ? <button type="button" className="room-on" onClick={() => onFocus && onFocus({ key: x.on, label: x.onLabel, jump: true })}>About: {x.onLabel}</button> : null}
              {x.t === 'c' ? <p className="room-text">{x.text}</p> : null}
              {x.t === 'f' ? <button type="button" className="room-file" onClick={() => getFile(x.att, x.name)}><Clip />{x.name}<span>{kb(x.size || 0)}</span></button> : null}
              {x.t === 'qa' ? <>
                <p className="room-text">{x.q}</p>
                <div className="room-ans"><PdAvatar /><div className="chat-a"><Answer text={x.a} /></div></div>
              </> : null}
            </div>
          </div>
        ))}
        {pending ? <div className="room-m qa"><i className={'room-av ' + tint(pending.by)}>{initials(pending.by)}</i><div className="room-mb"><p className="room-meta"><strong>{pending.by}</strong></p><p className="room-text">{pending.q}</p><div className="room-ans"><PdAvatar /><div className="chat-a wait"><span className="chat-dots" aria-hidden="true"><i /><i /><i /></span>Reading the documents…</div></div></div></div> : null}
      </div>
      {state !== 'gone' ? (
        <form className="room-form" onSubmit={(e) => send(e, false)}>
          {askName ? <input className="rv-name room-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" aria-label="Your name" maxLength={40} /> : null}
          {focus ? <p className="room-focus">About: <b>{focus.label}</b><button type="button" aria-label="Clear" onClick={() => onFocus && onFocus(null)}><Close size={12} /></button></p> : null}
          <div className="gc-box">
            <textarea ref={inRef} rows={1} value={text} maxLength={2000} onChange={(e) => { setText(e.target.value); e.target.style.height = 'auto'; e.target.style.height = Math.min(e.target.scrollHeight, 120) + 'px'; }}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(null, false); } }}
              placeholder="Message the group…" aria-label="Message" />
            <div className="gc-acts">
              <input ref={fileRef} type="file" hidden onChange={(e) => { addFile(e.target.files && e.target.files[0]); e.target.value = ''; }} />
              <button type="button" className="room-clip" aria-label="Add a file" title="Add a file" disabled={busy} onClick={() => fileRef.current && fileRef.current.click()}><Clip /></button>
              <span className="gc-sp" />
              {getCtx ? <button type="button" className="btn btn-ghost gc-ask" disabled={busy || !text.trim()} onClick={() => send(null, true)}><PdAvatar size={16} />Ask perdoor</button> : null}
              <button type="submit" className="btn btn-primary room-send" disabled={busy || !text.trim()}>Send</button>
            </div>
          </div>
          {err ? <p className="sh-err" role="alert">{err}</p> : null}
        </form>
      ) : err ? <p className="sh-err room-err" role="alert">{err}</p> : null}
    </aside>, document.body);
}

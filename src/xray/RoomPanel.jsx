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

// The deal workroom: Chat (people and @perdoor in one thread), Files (attached originals and anything
// people add) and People (who has posted, and who's here now). Everything is encrypted in the browser.
export default function RoomPanel({ room, feed, here, getCtx, attach, focus, onFocus, onClose, docked }) {
  const { items, state } = feed;
  const [tab, setTab] = useState('chat');
  const [askName, setAskName] = useState(() => !myName());
  const [name, setName] = useState(myName);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState(null);
  const [err, setErr] = useState('');
  const listRef = useRef(null), inRef = useRef(null), fileRef = useRef(null);
  // Signed in with a name: use it. Signed in without one: the name typed here is saved to the account.
  const { account } = useAccount();
  useEffect(() => { if (account && account.name) { setName(account.name); setAskName(false); } }, [account && account.name]);
  useEffect(() => { markSeen(room.id, items.length); }, [room.id, items.length]);
  useEffect(() => { if (focus) { setTab('chat'); setTimeout(() => inRef.current && inRef.current.focus(), 50); } }, [focus && focus.key]);
  useEffect(() => { const el = listRef.current; if (el) el.scrollTop = el.scrollHeight; }, [items.length, pending, tab]);

  // Files: the originals attached to the link, plus files people add in the room.
  const [linked, setLinked] = useState(null);
  useEffect(() => { if (!attach) return undefined; let on = true; readAttachments(attach).then((x) => { if (on) setLinked(x ? x.files : []); }).catch(() => { if (on) setLinked([]); }); return () => { on = false; }; }, [attach && attach.id]);
  const added = items.filter((x) => x.t === 'f' && x.att);
  const fileCount = (linked ? linked.length : 0) + added.length;
  const people = useMemo(() => {
    const m = new Map();
    items.forEach((x) => { if (x.by) m.set(x.by, (m.get(x.by) || 0) + 1); });
    (here || []).forEach((n) => { if (!m.has(n)) m.set(n, 0); });
    return [...m.entries()].map(([n, c]) => ({ n, c, here: (here || []).includes(n) })).sort((a, b) => Number(b.here) - Number(a.here) || b.c - a.c);
  }, [items, here]);

  const who = () => { const n = name.trim(); if (n) { setMyName(n); if (account && !account.name) setPrefs({ name: n }).catch(() => {}); } return n; };
  const sent = () => setAskName(false);
  const send = async (e) => {
    if (e) e.preventDefault();
    const t = text.trim(), by = who();
    if (!t || busy) return;
    if (!by) { setErr('Add your name first, so others know who wrote it.'); return; }
    setErr(''); setBusy(true);
    try {
      if (ASK.test(t) && getCtx) {
        const q = t.replace(ASK, '').trim();
        if (q.length < 2) throw new Error('Ask perdoor a question after @perdoor.');
        setText(''); setPending({ q, by });
        const ctx = await getCtx();
        const history = items.filter((x) => x.t === 'qa').slice(-6).map((x) => ({ q: x.q, a: x.a }));
        const a = await askChat(ctx, history, q);
        await postRoom(room, { t: 'qa', by, q, a: a || 'No answer came back for that one. Try asking it a different way.', ...(focus ? { on: focus.key, onLabel: focus.label } : {}) });
      } else {
        await postRoom(room, { t: 'c', by, text: t.slice(0, 2000), ...(focus ? { on: focus.key, onLabel: focus.label } : {}) });
        setText('');
      }
      sent();
    } catch (x) { setErr(x.message || 'That didn’t send. Try again.'); }
    setPending(null); setBusy(false);
  };
  const addFile = async (f) => {
    if (!f) return;
    const by = who();
    if (!by) { setErr('Add your name first, so others know who added it.'); setTab('chat'); return; }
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

  const feedList = [...items.filter((x) => x.t === 'c' || x.t === 'qa' || x.t === 'f')].sort((a, b) => (a.at || 0) - (b.at || 0));
  return createPortal(
    <aside className={'room' + (docked ? ' docked' : '')} aria-label="Deal workroom">
      <div className="room-head">
        <strong>Workroom</strong>
        <span className={'rv-live' + (state === 'live' ? ' on' : '')}>{state === 'gone' ? 'Closed' : state === 'live' ? (here && here.length ? here.length + ' here now' : 'Live') : 'Connecting…'}</span>
        <button type="button" className="room-x" aria-label="Close the workroom" onClick={onClose}><Close size={15} /></button>
      </div>
      <div className="room-tabs" role="tablist">
        {[['chat', 'Chat'], ['files', 'Files' + (fileCount ? ' · ' + fileCount : '')], ['people', 'People' + (people.length ? ' · ' + people.length : '')]].map(([k, l]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>
        ))}
      </div>
      {tab === 'chat' ? (
        <div ref={listRef} className="room-list" aria-live="polite">
          {!feedList.length && !pending ? <p className="room-empty">Everyone with the link sees this chat. Talk the deal through, or type <b>@perdoor</b> and a question to ask the documents.</p> : null}
          {feedList.map((x, i) => (
            <div key={i} className={'room-m' + (x.t === 'qa' ? ' qa' : '')}>
              <i className={'room-av ' + tint(x.by)}>{x.t === 'f' ? <Clip /> : initials(x.by)}</i>
              <div className="room-mb">
                <p className="room-meta"><strong>{x.by}</strong>{x.t === 'f' ? ' added a file' : ''} <span>{x.at ? clock(x.at) : ''}</span></p>
                {x.onLabel ? <button type="button" className="room-on" onClick={() => onFocus && onFocus({ key: x.on, label: x.onLabel, jump: true })}>On: {x.onLabel}</button> : null}
                {x.t === 'c' ? <p className="room-text">{x.text}</p> : null}
                {x.t === 'f' ? <button type="button" className="room-file" onClick={() => getFile(x.att, x.name)}><Clip />{x.name}<span>{kb(x.size || 0)}</span></button> : null}
                {x.t === 'qa' ? <>
                  <p className="room-text">@perdoor {x.q}</p>
                  <div className="room-ans"><PdAvatar /><div className="chat-a"><Answer text={x.a} /></div></div>
                </> : null}
              </div>
            </div>
          ))}
          {pending ? <div className="room-m qa"><i className={'room-av ' + tint(pending.by)}>{initials(pending.by)}</i><div className="room-mb"><p className="room-meta"><strong>{pending.by}</strong></p><p className="room-text">@perdoor {pending.q}</p><div className="room-ans"><PdAvatar /><div className="chat-a wait"><span className="chat-dots" aria-hidden="true"><i /><i /><i /></span>Reading the documents…</div></div></div></div> : null}
        </div>
      ) : tab === 'files' ? (
        <div className="room-list">
          {linked && linked.length ? <><p className="room-sec">Shared with the link</p>{linked.map((f) => <button key={f.n} type="button" className="room-file" onClick={() => downloadAttachment(attach, f).catch(() => setErr('That file couldn’t be downloaded.'))}><Clip />{f.n}<span>{kb(f.s)}</span></button>)}</> : null}
          {added.length ? <><p className="room-sec">Added in the room</p>{added.map((x, i) => <button key={i} type="button" className="room-file" onClick={() => getFile(x.att, x.name)}><Clip />{x.name}<span>{x.by}</span></button>)}</> : null}
          {!fileCount ? <p className="room-empty">No files yet. Add a model, a term sheet or photos for everyone here.</p> : null}
          <input ref={fileRef} type="file" hidden onChange={(e) => { addFile(e.target.files && e.target.files[0]); e.target.value = ''; }} />
          <button type="button" className="btn btn-ghost room-add" disabled={busy} onClick={() => fileRef.current && fileRef.current.click()}>{busy ? 'Adding…' : '+ Add a file'}</button>
          <p className="room-note">Encrypted in your browser and kept 30 days.</p>
        </div>
      ) : (
        <div className="room-list">
          {people.length ? people.map((p) => <div key={p.n} className="room-person"><i className={'room-av ' + tint(p.n)}>{initials(p.n)}</i><strong>{p.n}</strong>{p.here ? <span className="room-hereon">here now</span> : null}</div>) : <p className="room-empty">People show up here once they post or open the workroom.</p>}
          <p className="room-note">Invite people by sharing the link with “Review together” on.</p>
        </div>
      )}
      {tab === 'chat' && state !== 'gone' ? (
        <form className="room-form" onSubmit={send}>
          {askName ? <input className="rv-name room-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" aria-label="Your name" maxLength={40} /> : null}
          {focus ? <p className="room-focus">On: <b>{focus.label}</b><button type="button" aria-label="Stop commenting on this flag" onClick={() => onFocus && onFocus(null)}><Close size={12} /></button></p> : null}
          <div className="room-row">
            <textarea ref={inRef} rows={1} value={text} maxLength={2000} onChange={(e) => { setText(e.target.value); e.target.style.height = 'auto'; e.target.style.height = Math.min(e.target.scrollHeight, 120) + 'px'; }}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }}
              placeholder={getCtx ? 'Message, or @perdoor to ask' : 'Message the room'} aria-label="Message" />
            <button type="button" className="room-clip" aria-label="Add a file" onClick={() => { setTab('files'); setTimeout(() => fileRef.current && fileRef.current.click(), 30); }}><Clip /></button>
            <button type="submit" className="btn btn-primary room-send" disabled={busy || !text.trim()}>Send</button>
          </div>
          {err ? <p className="sh-err" role="alert">{err}</p> : null}
        </form>
      ) : err ? <p className="sh-err room-err" role="alert">{err}</p> : null}
    </aside>, document.body);
}

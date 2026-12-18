import { useState } from 'react';
import { useRoom, postRoom, myName, setMyName } from './room.js';

const ago = (t) => {
  const s = Math.max(0, (Date.now() - t) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return Math.floor(s / 60) + ' min ago';
  if (s < 86400) return Math.floor(s / 3600) + ' h ago';
  return new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
};
const initials = (n) => String(n || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?';

// Live comments on a shared report. Everyone with the link sees them within a few seconds.
export default function Review({ room, onOpenChat, feed }) {
  const own = useRoom(feed ? null : room);
  const { items, state } = feed || own;
  const [name, setName] = useState(myName);
  const [askName] = useState(() => !myName());
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  if (!room) return null;
  const comments = items.filter((x) => x.t === 'c');
  const asked = items.filter((x) => x.t === 'qa').length;
  const send = async (e) => {
    e.preventDefault();
    const t = text.trim(), n = name.trim();
    if (!t || !n || busy) return;
    setBusy(true); setErr('');
    try { setMyName(n); await postRoom(room, { t: 'c', by: n, text: t.slice(0, 2000) }); setText(''); } catch (x) { setErr(x.message); }
    setBusy(false);
  };
  return (
    <section className="xr-sec rv-sec" aria-label="Comments">
      <div className="rv-top">
        <h2 className="rv-h">Comments</h2>
        <span className={'rv-live' + (state === 'live' ? ' on' : '')}>{state === 'gone' ? 'Closed' : state === 'live' ? 'Live' : state === 'error' ? 'Reconnecting…' : 'Connecting…'}</span>
        {asked && onOpenChat ? <button type="button" className="textlink rv-asked no-print" onClick={onOpenChat}>{asked} {asked === 1 ? 'question' : 'questions'} asked together →</button> : null}
      </div>
      {comments.length ? (
        <ul className="rv-list">
          {comments.map((c, i) => (
            <li key={i}><span className="rv-av" aria-hidden="true">{initials(c.by)}</span><div><p className="rv-meta"><strong>{c.by}</strong><span>{ago(c.at)}</span></p><p className="rv-text">{c.text}</p></div></li>
          ))}
        </ul>
      ) : <p className="rv-empty">No comments yet. Everyone with the link sees comments here as they’re posted.</p>}
      {state !== 'gone' ? (
        <form className="rv-form no-print" onSubmit={send}>
          {askName ? <input className="rv-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" aria-label="Your name" maxLength={40} /> : null}
          <div className="rv-row">
            <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder={'Add a comment' + (name ? ' as ' + name : '') + '…'} aria-label="Comment" rows={2} maxLength={2000}
              onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) send(e); }} />
            <button type="submit" className="btn btn-primary" disabled={busy || !text.trim() || !name.trim()}>{busy ? 'Posting…' : 'Post'}</button>
          </div>
          {err ? <p className="sh-err" role="alert">{err}</p> : <p className="rv-note">Encrypted in your browser. Only people with the link can read it.</p>}
        </form>
      ) : null}
    </section>
  );
}

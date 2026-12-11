import { useState } from 'react';
import { Chat } from '../components/icons.jsx';

const NAME_KEY = 'perdoor.commentName';
export const loadName = () => { try { return localStorage.getItem(NAME_KEY) || ''; } catch (e) { return ''; } };
const saveName = (n) => { try { localStorage.setItem(NAME_KEY, n); } catch (e) { /* ignore */ } };
const when = (t) => new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) + ', ' + new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

// The comments on one section, plus a small "Comment" control to add one.
// Comments ride inside the share link, so they reach whoever the link is sent to.
export default function Thread({ sid, comments, onAdd, general }) {
  const mine = comments.filter((c) => c.s === sid);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(loadName);
  const [text, setText] = useState('');
  const post = (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    const nm = name.trim() || loadName();
    saveName(nm); setName(nm);
    onAdd({ s: sid, n: nm.slice(0, 40) || 'Anonymous', t: text.trim().slice(0, 500), at: Date.now() });
    setText(''); setOpen(false);
  };
  if (!mine.length && !open && !general) {
    return <button type="button" className="cm-add no-print" onClick={() => setOpen(true)}><Chat size={14} />Comment</button>;
  }
  return (
    <div className={'cm' + (general ? ' cm-general' : '')}>
      {general ? <div className="cm-head"><h2>Comments</h2><span>Add notes for whoever you share this with. They’re saved inside the share link, not on perdoor.</span></div> : null}
      {mine.length ? (
        <ul className="cm-list">
          {mine.map((c, i) => (
            <li key={i}><span className="cm-meta"><strong>{c.n}</strong> · {when(c.at)}</span><p>{c.t}</p></li>
          ))}
        </ul>
      ) : null}
      {open || general ? (
        <form className="cm-form no-print" onSubmit={post}>
          <textarea className="field" rows={general ? 3 : 2} maxLength={500} placeholder={general ? 'Add a comment about this deal' : 'Add a comment on this section'} value={text} onChange={(e) => setText(e.target.value)} autoFocus={!general} />
          <div className="cm-row">
            <input className="field" maxLength={40} placeholder="Your name" value={name} onFocus={() => { if (!name) setName(loadName()); }} onChange={(e) => setName(e.target.value)} aria-label="Your name" />
            {!general ? <button type="button" className="btn btn-ghost" onClick={() => { setOpen(false); setText(''); }}>Cancel</button> : null}
            <button type="submit" className="btn btn-primary" disabled={!text.trim()}>Post</button>
          </div>
        </form>
      ) : (
        <button type="button" className="cm-add no-print" onClick={() => setOpen(true)}><Chat size={14} />Reply</button>
      )}
    </div>
  );
}

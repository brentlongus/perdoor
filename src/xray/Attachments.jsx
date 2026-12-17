import { useEffect, useState } from 'react';
import { readAttachments, downloadAttachment } from './attach.js';
import { Download, FileI } from '../components/icons.jsx';

const size = (n) => (n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB');
const kind = (f) => { const e = (f.n.match(/\.([a-z0-9]{2,5})$/i) || [])[1]; return e ? e.toUpperCase() : 'File'; };

// "Attachments" at the end of a shared report: the original files the sender chose to include.
export default function Attachments({ att }) {
  const [list, setList] = useState(undefined); // undefined loading, null gone
  const [busy, setBusy] = useState({});
  const [err, setErr] = useState('');
  useEffect(() => {
    let on = true;
    readAttachments(att).then((x) => { if (on) setList(x); }).catch(() => { if (on) setList(null); });
    return () => { on = false; };
  }, [att.id]);
  if (list === undefined) return null;
  const get = async (f, i) => {
    setErr(''); setBusy((b) => ({ ...b, [i]: 0.01 }));
    try { await downloadAttachment(att, f, (p) => setBusy((b) => ({ ...b, [i]: p }))); } catch (e) { setErr('That file couldn’t be downloaded. It may have been deleted.'); }
    setBusy((b) => { const n = { ...b }; delete n[i]; return n; });
  };
  const until = list && list.exp ? new Date(list.exp).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '';
  return (
    <section className="xr-sec att no-print" aria-labelledby="att-h">
      <h2 id="att-h" style={{ margin: 0, fontSize: 18, fontWeight: 700, letterSpacing: '-0.02em', color: 'var(--ink2)' }}>Attachments</h2>
      {!list ? <p className="att-gone">The original files are no longer available. They’re kept for 30 days after sharing.</p> : (
        <>
          <ul className="att-list">
            {list.files.map((f, i) => (
              <li key={i}>
                <span className="att-ic" aria-hidden="true"><FileI size={18} /></span>
                <span className="att-name"><strong>{f.n}</strong><small>{kind(f)} · {size(f.s)}</small></span>
                <button type="button" className="btn btn-ghost att-get" disabled={busy[i] !== undefined} onClick={() => get(f, i)}><Download size={16} /><span>{busy[i] !== undefined ? Math.round(busy[i] * 100) + '%' : 'Download'}</span></button>
              </li>
            ))}
          </ul>
          {err ? <p className="att-gone" role="alert">{err}</p> : null}
          <p className="att-note">Original files from the sender, encrypted so perdoor can’t read them.{until ? ' Available until ' + until + '.' : ''}</p>
        </>
      )}
    </section>
  );
}

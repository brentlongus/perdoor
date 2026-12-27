import { useState } from 'react';
import { Modal } from '../components/Chrome.jsx';
import { updateRecent } from './recent.js';

// Rename a property. Every report in it takes the new name and is pinned to this property,
// so the OM, rent roll, T12, location, combined report, notes, tags and dates all stay together.
export function renameProperty(d, name) {
  const n = String(name || '').trim();
  if (!n || !d) return false;
  d.all.forEach((x) => updateRecent(x.id || x.url, { name: n, deal: x.deal || d.key }));
  return true;
}

export default function RenameProperty({ d, onClose }) {
  const cur = (d && d.lead && d.lead.name) || '';
  const [v, setV] = useState(cur);
  const [err, setErr] = useState('');
  const save = (e) => {
    e.preventDefault();
    if (!v.trim()) { setErr('Type a name for the property.'); return; }
    if (v.trim() !== cur) renameProperty(d, v);
    onClose();
  };
  return (
    <Modal title="Rename the property" className="nxm chg" onClose={onClose}>
      <p className="nxm-lead">Its reports, notes, tags and dates stay with it.</p>
      <form onSubmit={save}>
        <label className="sr-only" htmlFor="rn-name">Property name</label>
        <input id="rn-name" className="field" autoFocus value={v} maxLength={120} aria-describedby="rn-err" onChange={(e) => { setV(e.target.value); setErr(''); }} onFocus={(e) => e.target.select()} />
        <p id="rn-err" className="rn-err" aria-live="polite">{err}</p>
        <div className="nxm-foot"><span /><span className="nxm-acts"><button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button><button type="submit" className="btn btn-primary">Save</button></span></div>
      </form>
    </Modal>
  );
}

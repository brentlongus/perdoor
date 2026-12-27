import { useEffect, useState } from 'react';
import { Modal } from '../components/Chrome.jsx';
import FileIcon from '../components/FileIcon.jsx';
import { getFile } from './fileStore.js';
import { kindOf, NAMES } from '../components/DealList.jsx';

// The property's original files (kept in this browser): see what's here, check the ones you want, download them.
const size = (n) => (!n ? '' : n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB');
const extOf = (f) => (/\.([a-z0-9]{2,5})$/i.exec(f.name || '') || [])[1] || (/pdf/i.test(f.type || '') ? 'pdf' : '');
const save = (f) => {
  const url = URL.createObjectURL(f.blob);
  const a = document.createElement('a'); a.href = url; a.download = f.name || 'original'; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
};
const open = (f) => { const url = URL.createObjectURL(f.blob); window.open(url, '_blank', 'noopener'); setTimeout(() => URL.revokeObjectURL(url), 60000); };

export const filesOf = (d) => (d ? d.all.filter((x) => x.fk && kindOf(x) !== 'comb') : []);

export default function OriginalFiles({ d, currentId, onClose }) {
  const [files, setFiles] = useState(null);
  const [pick, setPick] = useState({});
  useEffect(() => {
    let on = true;
    Promise.all(filesOf(d).map((x) => getFile(x.fk).then((f) => (f && f.blob ? { id: x.id, report: NAMES[kindOf(x)] || x.title, ...f } : null)).catch(() => null)))
      .then((l) => { if (!on) return; const got = l.filter(Boolean); setFiles(got); const cur = got.find((f) => f.id === currentId); setPick(cur ? { [cur.id]: true } : got.length === 1 ? { [got[0].id]: true } : {}); });
    return () => { on = false; };
  }, [d, currentId]);
  const chosen = (files || []).filter((f) => pick[f.id]);
  const all = files && files.length && chosen.length === files.length;
  const download = () => { chosen.forEach((f, i) => setTimeout(() => save(f), i * 400)); onClose(); };
  return (
    <Modal title="Original files" className="ofm" onClose={onClose}>
      {!files ? <p className="ofm-note">Looking for the files…</p> : !files.length ? <p className="ofm-note">The original files aren’t in this browser. They’re kept only on the device that ran the X-Rays.</p> : <>
        <p className="ofm-note">Kept in this browser only. Check the ones you want.</p>
        {files.length > 1 ? <label className="ofm-all"><input type="checkbox" checked={!!all} onChange={() => setPick(all ? {} : Object.fromEntries(files.map((f) => [f.id, true])))} />Select all</label> : null}
        <ul className="ofm-list">
          {files.map((f) => (
            <li key={f.id}>
              <label className="ofm-row">
                <input type="checkbox" checked={!!pick[f.id]} onChange={() => setPick({ ...pick, [f.id]: !pick[f.id] })} />
                <FileIcon ext={extOf(f)} />
                <span className="ofm-txt"><strong>{f.name || 'Original file'}</strong><span>{f.report}{size(f.size || (f.blob && f.blob.size)) ? ' · ' + size(f.size || (f.blob && f.blob.size)) : ''}</span></span>
              </label>
              {/pdf/i.test(f.type || f.name || '') ? <button type="button" className="textlink ofm-open" onClick={() => open(f)}>Open</button> : null}
            </li>
          ))}
        </ul>
        <div className="nxm-foot"><span /><span className="nxm-acts"><button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button><button type="button" className="btn btn-primary" disabled={!chosen.length} onClick={download}>{chosen.length > 1 ? 'Download ' + chosen.length + ' files' : 'Download'}</button></span></div>
      </>}
    </Modal>
  );
}

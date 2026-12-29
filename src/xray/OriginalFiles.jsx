import { useEffect, useState } from 'react';
import { Modal } from '../components/Chrome.jsx';
import FileIcon from '../components/FileIcon.jsx';
import { getLocalFile } from './fileStore.js';
import { vaultStatus, vaultList, fetchVaultFile, keepFile, vaultDelete } from './vault.js';
import { linkProps } from '../lib/router.js';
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
  const [vs, setVs] = useState(null); // vault status
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const [tick, setTick] = useState(0);
  // Each file: this browser's copy and/or the copy kept in the account.
  useEffect(() => {
    let on = true;
    (async () => {
      const st = await vaultStatus().catch(() => null);
      const kept = st && st.ready && st.on ? await vaultList(true).catch(() => []) : [];
      const l = await Promise.all(filesOf(d).map(async (x) => {
        const f = await getLocalFile(x.fk).catch(() => null);
        const k = kept.find((r) => r.fk === x.fk);
        if (!(f && f.blob) && !k) return null;
        return { id: x.id, fk: x.fk, deal: x.deal || d.key, report: NAMES[kindOf(x)] || x.title, name: (f && f.name) || (k && k.name), type: (f && f.type) || (k && k.type), size: (f && (f.size || f.blob.size)) || (k && k.size), blob: f && f.blob, local: !!(f && f.blob), kept: !!k };
      }));
      if (!on) return;
      const got = l.filter(Boolean);
      setVs(st); setFiles(got);
      if (!tick) { const cur = got.find((f) => f.id === currentId); setPick(cur ? { [cur.id]: true } : got.length === 1 ? { [got[0].id]: true } : {}); }
    })();
    return () => { on = false; };
  }, [d, currentId, tick]);
  const withBlob = async (f) => (f.blob ? f : { ...f, ...(await fetchVaultFile(f.fk)) });
  const chosen = (files || []).filter((f) => pick[f.id]);
  const all = files && files.length && chosen.length === files.length;
  const download = async () => { setBusy('dl'); for (let i = 0; i < chosen.length; i++) { const f = await withBlob(chosen[i]).catch(() => null); if (f && f.blob) save(f); await new Promise((r) => setTimeout(r, 300)); } setBusy(''); onClose(); };
  const vaultOn = !!(vs && vs.ready && vs.on);
  const toKeep = chosen.filter((f) => f.local && !f.kept);
  const toRemove = chosen.filter((f) => f.kept);
  const keep = async () => { setBusy('keep'); setMsg(''); let n = 0; for (const f of toKeep) { try { if (await keepFile(f.fk, f, { report: f.report, deal: f.deal })) n += 1; } catch (e) { /* skip */ } } setBusy(''); setMsg(n ? 'Kept in your account.' : 'Those files couldn’t be kept. Try again.'); setTick(tick + 1); };
  const remove = async () => { setBusy('rm'); setMsg(''); try { await vaultDelete(toRemove.map((f) => f.fk)); setMsg('Removed from your account. ' + (toRemove.some((f) => f.local) ? 'This browser still has its copy.' : '')); } catch (e) { setMsg('That didn’t remove. Try again.'); } setBusy(''); setTick(tick + 1); };
  return (
    <Modal title="Original files" className="ofm" onClose={onClose}>
      {!files ? <p className="ofm-note">Looking for the files…</p> : !files.length ? <p className="ofm-note">The original files aren’t in this browser. They’re on the device that ran the reports{vs && vs.ready && !vs.on ? ', unless you turn on Keep my original files in your account' : ''}.</p> : <>
        <p className="ofm-note">{vaultOn ? 'Check the ones you want. Files kept in your account open on any device where you sign in.' : vs && vs.ready ? <>Kept in this browser only. To have them on any device, turn on <a className="textlink" {...linkProps('/account')} onClick={onClose}>Keep my original files</a> in your account.</> : 'Kept in this browser only. Check the ones you want.'}</p>
        {files.length > 1 ? <label className="ofm-all"><input type="checkbox" checked={!!all} onChange={() => setPick(all ? {} : Object.fromEntries(files.map((f) => [f.id, true])))} />Select all</label> : null}
        <ul className="ofm-list">
          {files.map((f) => (
            <li key={f.id}>
              <label className="ofm-row">
                <input type="checkbox" checked={!!pick[f.id]} onChange={() => setPick({ ...pick, [f.id]: !pick[f.id] })} />
                <FileIcon ext={extOf(f)} />
                <span className="ofm-txt"><strong>{f.name || 'Original file'}</strong><span>{f.report}{size(f.size) ? ' · ' + size(f.size) : ''}{vs && vs.ready ? <em className={'ofm-where' + (f.kept ? ' kept' : '')}>{f.kept ? 'In your account' : 'This browser only'}</em> : null}</span></span>
              </label>
              {/pdf/i.test(f.type || f.name || '') ? <button type="button" className="textlink ofm-open" onClick={async () => { const g = await withBlob(f).catch(() => null); if (g && g.blob) open(g); }}>Open</button> : null}
            </li>
          ))}
        </ul>
        {vaultOn && (toKeep.length || toRemove.length) ? <div className="ofm-vault">
          {toKeep.length ? <button type="button" className="btn btn-ghost" disabled={!!busy} onClick={keep}>{busy === 'keep' ? 'Keeping…' : 'Keep ' + (toKeep.length > 1 ? toKeep.length + ' files' : 'it') + ' in my account'}</button> : null}
          {toRemove.length ? <button type="button" className="textlink ofm-rm" disabled={!!busy} onClick={remove}>{busy === 'rm' ? 'Removing…' : 'Remove from my account'}</button> : null}
        </div> : null}
        <p className="ofm-msg" aria-live="polite">{msg}</p>
        <div className="nxm-foot"><span /><span className="nxm-acts"><button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button><button type="button" className="btn btn-primary" disabled={!chosen.length || busy === 'dl'} onClick={download}>{busy === 'dl' ? 'Getting files…' : chosen.length > 1 ? 'Download ' + chosen.length + ' files' : 'Download'}</button></span></div>
      </>}
    </Modal>
  );
}

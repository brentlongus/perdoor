import { useEffect, useState } from 'react';
import { vaultStatus, setVault, keepFile, vaultClear, onVault } from '../xray/vault.js';
import { listRecent } from '../xray/recent.js';
import { getLocalFile } from '../xray/fileStore.js';

const mb = (n) => (n >= 1073741824 ? (n / 1073741824).toFixed(2) + ' GB' : Math.max(n ? 0.1 : 0, n / 1048576).toFixed(1) + ' MB');

// Account page: opt in to keeping original files in the account (encrypted), see the space used, keep what's in this browser, or delete it all.
export default function VaultCard() {
  const [st, setSt] = useState(null);
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const [confirm, setConfirm] = useState(false);
  useEffect(() => { vaultStatus(true).then(setSt); return onVault(setSt); }, []);
  if (!st || !st.ready) return null;
  const toggle = async (on) => { setBusy('toggle'); setMsg(''); try { setSt(await setVault(on)); } catch (e) { setMsg('That didn’t save. Try again.'); } setBusy(''); };
  const keepAll = async () => {
    setBusy('keep'); setMsg('');
    const seen = new Set(); let n = 0, fail = 0;
    for (const x of listRecent()) {
      if (!x.fk || seen.has(x.fk)) continue; seen.add(x.fk);
      const f = await getLocalFile(x.fk); if (!f) continue;
      try { if (await keepFile(x.fk, f, { report: String(x.title || '').replace(/ X-Ray$/, ''), deal: x.deal || '' })) n += 1; } catch (e) { fail += 1; }
    }
    setBusy(''); setSt(await vaultStatus(true));
    setMsg(n ? 'Kept ' + n + ' file' + (n === 1 ? '' : 's') + ' in your account.' + (fail ? ' ' + fail + ' couldn’t be kept.' : '') : fail ? 'Those files couldn’t be kept. Try again.' : 'No files in this browser to keep.');
  };
  const clear = async () => { setBusy('clear'); setMsg(''); try { setSt(await vaultClear()); setMsg('All kept files are deleted.'); } catch (e) { setMsg('That didn’t delete. Try again.'); } setBusy(''); setConfirm(false); };
  const pct = st.cap ? Math.min(100, (st.used / st.cap) * 100) : 0;
  return (
    <section className="acct-card" aria-label="Your original files">
      <label className="signin-check"><input type="checkbox" checked={!!st.on} disabled={busy === 'toggle'} onChange={(e) => toggle(e.target.checked)} /> Keep my original files in my account</label>
      <p className="acct-line muted">{st.on
        ? 'New OMs, rent rolls and T12s are kept in your account, so they open on any device where you sign in, including the PDF viewer behind page references. Files are encrypted before they leave your browser and are visible only to you. Delete them anytime.'
        : 'Off: original files stay in this browser only. Turn it on to keep them in your account (encrypted, visible only to you) and open them on any device. Up to 1 GB.'}</p>
      {st.on || st.count ? <>
        <div className="vc-bar" role="img" aria-label={mb(st.used) + ' of 1 GB used'}><i style={{ width: pct + '%' }} /></div>
        <p className="acct-line vc-used">{(st.count || 0) + ' file' + (st.count === 1 ? '' : 's') + ' · ' + mb(st.used || 0) + ' of 1 GB'}</p>
        <div className="vc-acts">
          {st.on ? <button type="button" className="btn btn-ghost" disabled={!!busy} onClick={keepAll}>{busy === 'keep' ? 'Keeping files…' : 'Keep the files already in this browser'}</button> : null}
          {st.count ? (confirm
            ? <span className="vc-confirm">Delete all {st.count} kept files? This can’t be undone. <button type="button" className="btn btn-danger" disabled={!!busy} onClick={clear}>{busy === 'clear' ? 'Deleting…' : 'Delete all'}</button><button type="button" className="textlink" onClick={() => setConfirm(false)}>Cancel</button></span>
            : <button type="button" className="textlink vc-del" onClick={() => setConfirm(true)}>Delete all kept files</button>) : null}
        </div>
      </> : null}
      <p className="acct-line" aria-live="polite">{msg}</p>
    </section>
  );
}

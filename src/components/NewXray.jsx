import { useEffect, useRef, useState } from 'react';
import { setPendingDealKey } from '../lib/pending.js';
import { navigate } from '../lib/router.js';
import { useAccount } from '../lib/account.js';
import { inboxInfo } from '../xray/inbox.js';

const ACCEPT = 'application/pdf,.pdf,.xlsx,.xlsm,.xls,.csv';

// Signed-in home: one "+" button for a new X-Ray. Its menu uploads files (OM, rent roll, T12) or looks up an
// address for a Location X-Ray. Files can also be dropped anywhere on the page.
export default function NewXray({ onFile, onFiles }) {
  const [open, setOpen] = useState(false);
  const [addr, setAddr] = useState('');
  const [over, setOver] = useState(false);
  const [onCard, setOnCardState] = useState(null);
  const setOnCard = (c) => { document.querySelectorAll('.dl-row.drop-on').forEach((el) => { if (!c || el.getAttribute('data-deal') !== c.key) el.classList.remove('drop-on'); }); if (c) { const el = document.querySelector('.dl-row[data-deal="' + CSS.escape(c.key) + '"]'); if (el) el.classList.add('drop-on'); } setOnCardState((p) => ((p && p.key) === (c && c.key) ? p : c)); };
  const { account } = useAccount();
  const [inbox, setInbox] = useState(null); // { address, ready } once the menu has opened
  const [copied, setCopied] = useState(false);
  useEffect(() => { if (open && account && !inbox) inboxInfo(false).then(setInbox).catch(() => setInbox({ address: '', ready: false })); }, [open, account, inbox]);
  const copy = async () => { try { await navigator.clipboard.writeText(inbox.address); } catch (e) { /* ignore */ } setCopied(true); setTimeout(() => setCopied(false), 1600); };
  const box = useRef(null);
  const input = useRef(null);

  const pick = (list) => {
    const fs = Array.from(list || []).filter(Boolean);
    if (onFiles && fs.length > 1) onFiles(fs.slice(0, 4)); else if (fs[0]) onFile(fs[0]);
    if (input.current) input.current.value = '';
  };
  const go = (e) => {
    e.preventDefault();
    const a = addr.trim(); if (a.length < 4) return;
    const zip = (a.match(/\b(\d{5})(?:-\d{4})?\b(?!.*\b\d{5}\b)/) || [])[1] || '';
    const street = a.replace(/\b\d{5}(?:-\d{4})?\b(?!.*\b\d{5}\b)/, '').split(',')[0].trim();
    navigate('/location-xray?street=' + encodeURIComponent(street) + '&zip=' + zip);
  };

  // Close on a click elsewhere or Escape.
  useEffect(() => {
    if (!open) return undefined;
    const off = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false); };
    const key = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', off); document.addEventListener('keydown', key);
    return () => { document.removeEventListener('pointerdown', off); document.removeEventListener('keydown', key); };
  }, [open]);

  // Drop files anywhere on the page.
  useEffect(() => {
    let n = 0;
    const has = (e) => Array.from((e.dataTransfer && e.dataTransfer.types) || []).includes('Files');
    const enter = (e) => { if (!has(e)) return; e.preventDefault(); n += 1; setOver(true); };
    const leave = (e) => { if (!has(e)) return; n = Math.max(0, n - 1); if (!n) { setOver(false); setOnCard(null); } };
    const overF = (e) => { if (has(e)) e.preventDefault(); };
    const drop = (e) => {
      if (!has(e)) return; e.preventDefault(); n = 0; setOver(false); setOnCard(null);
      // Dropped on a deal card: the file joins that deal.
      const card = e.target && e.target.closest ? e.target.closest('[data-deal]') : null;
      setPendingDealKey(card ? card.getAttribute('data-deal') : null);
      pick(e.dataTransfer.files);
    };
    // Which card is under the file, so it can light up and the banner can say where it goes.
    const move = (e) => { if (!has(e)) return; const card = e.target && e.target.closest ? e.target.closest('[data-deal]') : null; setOnCard(card ? { key: card.getAttribute('data-deal'), name: card.getAttribute('data-name') } : null); };
    window.addEventListener('dragover', move);
    window.addEventListener('dragenter', enter); window.addEventListener('dragleave', leave); window.addEventListener('dragover', overF); window.addEventListener('drop', drop);
    return () => { window.removeEventListener('dragover', move); window.removeEventListener('dragenter', enter); window.removeEventListener('dragleave', leave); window.removeEventListener('dragover', overF); window.removeEventListener('drop', drop); };
  }, [onFile, onFiles]);

  return (
    <div className="nx" ref={box}>
      <button type="button" className="nx-btn" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
        New X-Ray
      </button>
      <input ref={input} type="file" accept={ACCEPT} multiple={!!onFiles} hidden onChange={(e) => pick(e.target.files)} />
      {open ? (
        <div className="nx-menu" role="menu">
          <button type="button" role="menuitem" className="nx-item" onClick={() => { setOpen(false); if (input.current) input.current.click(); }}>
            <span className="nx-ic" aria-hidden="true"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 15V4M7.5 8.5 12 4l4.5 4.5M5 15v3a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-3" /></svg></span>
            <span className="nx-txt"><strong>Upload files</strong><small>OM, rent roll or T12 · PDF, Excel or CSV</small></span>
          </button>
          <form className="nx-item nx-addr" onSubmit={go}>
            <span className="nx-ic" aria-hidden="true"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z" /><circle cx="12" cy="10" r="2.4" /></svg></span>
            <span className="nx-txt"><strong>Look up an address</strong>
              <span className="nx-addr-row"><input value={addr} onChange={(e) => setAddr(e.target.value)} placeholder="Street address and ZIP" aria-label="Street address and ZIP code" maxLength={140} /><button type="submit" className="btn btn-primary" disabled={addr.trim().length < 4}>Go</button></span>
            </span>
          </form>
          {account ? (
            <div className="nx-item nx-mail">
              <span className="nx-ic" aria-hidden="true"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></svg></span>
              <span className="nx-txt"><strong>Email it in</strong>
                {inbox && inbox.ready && inbox.address
                  ? <><small>Forward any email with an OM, rent roll or T12 attached. We’ll email you when it’s ready.</small><span className="nx-addr-row"><code className="nx-code">{inbox.address}</code><button type="button" className="btn btn-ghost nx-copy" onClick={copy}>{copied ? 'Copied' : 'Copy'}</button></span></>
                  : <small>{inbox ? 'Coming soon: forward an email with an OM, rent roll or T12 attached, and the X-Ray shows up here.' : 'Loading…'}</small>}
              </span>
            </div>
          ) : null}
          <p className="nx-tip">Tip: you can also drop files anywhere on this page.</p>
        </div>
      ) : null}
      {over && document.querySelector('.dl-row') ? (
        <div className="nx-drop nx-drop-bar" aria-hidden="true"><div>{onCard ? <><strong>Drop to add it to {onCard.name}</strong><span>It runs and joins this deal.</span></> : <><strong>Drop on a deal to add to it</strong><span>Or drop anywhere else to start a new deal.</span></>}</div></div>
      ) : over ? <div className="nx-drop" aria-hidden="true"><div><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 15V4M7.5 8.5 12 4l4.5 4.5M5 15v3a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-3" /></svg><strong>Drop to run an X-Ray</strong><span>OM, rent roll or T12</span></div></div> : null}
    </div>
  );
}

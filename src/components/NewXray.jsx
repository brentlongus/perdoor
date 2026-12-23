import { useEffect, useRef, useState } from 'react';
import { setPendingDealKey } from '../lib/pending.js';
import { navigate } from '../lib/router.js';
import { useAccount } from '../lib/account.js';
import { inboxInfo } from '../xray/inbox.js';
import { Modal } from './Chrome.jsx';

const ACCEPT = 'application/pdf,.pdf,.xlsx,.xlsm,.xls,.csv';

// Signed-in home: one "+" button for a new X-Ray. Its menu uploads files (OM, rent roll, T12) or looks up an
// address for a Location X-Ray. Files can also be dropped on a property card to add them to it.
export default function NewXray({ onFile, onFiles, zone = false }) {
  const [open, setOpen] = useState(false);
  const [addr, setAddr] = useState('');
  const [addrMsg, setAddrMsg] = useState('');
  const [over, setOver] = useState(false);
  const [onCard, setOnCardState] = useState(null);
  const setOnCard = (c) => { document.querySelectorAll('.dl-row.drop-on').forEach((el) => { if (!c || el.getAttribute('data-deal') !== c.key) el.classList.remove('drop-on'); }); if (c) { const el = document.querySelector('.dl-row[data-deal="' + CSS.escape(c.key) + '"]'); if (el) el.classList.add('drop-on'); } setOnCardState((p) => ((p && p.key) === (c && c.key) ? p : c)); };
  const { account } = useAccount();
  const [inbox, setInbox] = useState(null); // { address, ready } once the menu has opened
  const [copied, setCopied] = useState(false);
  const [zmode, setZmode] = useState(null); // zone: 'loc' | 'mail'
  const [onZone, setOnZone] = useState(false);
  const [nm, setNm] = useState(false); // the New property window is open
  const [chosen, setChosen] = useState([]); // files picked in the window, run when Go is pressed
  const [goMsg, setGoMsg] = useState('');
  const [sugg, setSugg] = useState([]); // place matches for what's typed in Address
  const [hl, setHl] = useState(-1);
  const [picked, setPicked] = useState(null); // a match the person chose
  // Look up places as they type (a property name or part of an address), after a short pause.
  useEffect(() => {
    if (!nm || chosen.length || picked) { setSugg([]); return undefined; }
    const q = addr.trim();
    if (q.length < 3 || /\b\d{5}\s*$/.test(q)) { setSugg([]); return undefined; }
    let live = true;
    const t = setTimeout(() => {
      fetch('/api/xray', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ mode: 'places', q }) })
        .then((r) => (r.ok ? r.json() : null)).then((j) => { if (live) { setSugg((j && j.places) || []); setHl(-1); } }).catch(() => {});
    }, 350);
    return () => { live = false; clearTimeout(t); };
  }, [addr, nm, chosen.length, picked]);
  const choose = (p) => { setPicked(p); setAddr([p.name, p.street, p.city, [p.state, p.zip].filter(Boolean).join(' ')].filter(Boolean).join(', ')); setSugg([]); setAddrMsg(''); setGoMsg(''); };
  const chooseRef = useRef(null);
  chooseRef.current = nm ? (list) => { const fs = Array.from(list || []).filter(Boolean); if (fs.length) { setChosen((prev) => [...prev, ...fs].slice(0, 4)); setGoMsg(''); } } : null;
  useEffect(() => { if ((open || zmode === 'mail' || nm) && account && !inbox) inboxInfo(false).then(setInbox).catch(() => setInbox({ address: '', ready: false })); }, [open, zmode, nm, account, inbox]);
  const copy = async () => { try { await navigator.clipboard.writeText(inbox.address); } catch (e) { /* ignore */ } setCopied(true); setTimeout(() => setCopied(false), 1600); };
  const box = useRef(null);
  const input = useRef(null);

  const pick = (list) => {
    const fs = Array.from(list || []).filter(Boolean);
    if (onFiles && fs.length > 1) onFiles(fs.slice(0, 4)); else if (fs[0]) onFile(fs[0]);
    if (input.current) input.current.value = '';
  };
  const go = (e) => {
    if (e) e.preventDefault();
    if (picked && picked.zip && (picked.street || picked.name)) { navigate('/location-xray?street=' + encodeURIComponent(picked.street || picked.name) + '&zip=' + picked.zip); return; }
    const a = addr.trim();
    const zip = (a.match(/\b(\d{5})(?:-\d{4})?\b(?!.*\b\d{5}\b)/) || [])[1] || '';
    const street = a.replace(/\b\d{5}(?:-\d{4})?\b(?!.*\b\d{5}\b)/, '').split(',')[0].trim();
    if (!/^\d+\s+\S/.test(street)) { setAddrMsg(sugg.length ? 'Pick a match from the list, or type the full street address.' : 'Type a property name and pick it from the list, or the full street address with ZIP.'); return; }
    if (!zip) { setAddrMsg('Add the 5-digit ZIP code at the end.'); return; }
    setAddrMsg('');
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

  // Files can be dropped on the New property box (a new property) or on a property card (adds to it).
  useEffect(() => {
    let n = 0;
    const has = (e) => Array.from((e.dataTransfer && e.dataTransfer.types) || []).includes('Files');
    const enter = (e) => { if (!has(e)) return; e.preventDefault(); n += 1; setOver(true); };
    const leave = (e) => { if (!has(e)) return; n = Math.max(0, n - 1); if (!n) { setOver(false); setOnCard(null); setOnZone(false); } };
    const overF = (e) => { if (has(e)) e.preventDefault(); };
    const drop = (e) => {
      if (!has(e)) return; e.preventDefault(); n = 0; setOver(false); setOnCard(null); setOnZone(false);
      // Dropped on a deal card: the file joins that deal.
      const card = e.target && e.target.closest ? e.target.closest('[data-deal]') : null;
      const zone = e.target && e.target.closest ? e.target.closest('[data-zone]') : null;
      // Only the New property box and the property cards take files; a drop anywhere else does nothing.
      if (!card && !zone) return;
      if (zone && chooseRef.current) { chooseRef.current(e.dataTransfer.files); return; }
      setPendingDealKey(card ? card.getAttribute('data-deal') : null);
      pick(e.dataTransfer.files);
    };
    // Which card is under the file, so it can light up and the banner can say where it goes.
    const move = (e) => { if (!has(e)) return; const card = e.target && e.target.closest ? e.target.closest('[data-deal]') : null; setOnCard(card ? { key: card.getAttribute('data-deal'), name: card.getAttribute('data-name') } : null); setOnZone(!!(e.target && e.target.closest && e.target.closest('[data-zone]'))); };
    window.addEventListener('dragover', move);
    window.addEventListener('dragenter', enter); window.addEventListener('dragleave', leave); window.addEventListener('dragover', overF); window.addEventListener('drop', drop);
    return () => { window.removeEventListener('dragover', move); window.removeEventListener('dragenter', enter); window.removeEventListener('dragleave', leave); window.removeEventListener('dragover', overF); window.removeEventListener('drop', drop); };
  }, [onFile, onFiles]);

  const banner = over && (onCard || onZone) ? (
    <div className="nx-drop nx-drop-bar" aria-hidden="true"><div>{onCard ? <><strong>Drop to add it to {onCard.name}</strong><span>It runs and joins this property.</span></> : onZone ? <><strong>Drop to start a new property</strong><span>OM, rent roll or T12</span></> : <><strong>Drop on a property to add to it</strong><span>Or on New property to start one.</span></>}</div></div>
  ) : null;
  // The New deal drop zone at the top of Your deals: drop or choose files; Location and Email it in sit beside it.
  if (zone) {
    const close = () => { setNm(false); setChosen([]); setGoMsg(''); setAddrMsg(''); setSugg([]); setPicked(null); };
    const start = () => {
      if (chosen.length) { setPendingDealKey(null); const fs = chosen; close(); if (onFiles && fs.length > 1) onFiles(fs); else onFile(fs[0]); return; }
      if (addr.trim()) { go(); return; }
      setGoMsg('Add a file or type an address to start.');
    };
    const kb = (n) => (n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB');
    return (
      <div className="nxb" ref={box}>
        <input ref={input} type="file" accept={ACCEPT} multiple={!!onFiles} hidden onChange={(e) => { if (nm) { chooseRef.current && chooseRef.current(e.target.files); e.target.value = ''; } else pick(e.target.files); }} />
        <button type="button" className="btn btn-primary nxb-btn" onClick={() => setNm(true)}><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>New<span className="nxb-long">&nbsp;property</span></button>
        {nm ? (
          <Modal title="New property" className="nxm" onClose={close}>
            <p className="nxm-lead">Start from the files you have, or find the property by name or address.</p>
            <div className={'nxm-files' + (over && onZone ? ' drop-on' : '')} data-zone="1">
              <button type="button" className="nxm-pick" onClick={() => { if (input.current) input.current.click(); }}>
                <span className="nxz-ic" aria-hidden="true"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 15V4M7.5 8.5 12 4l4.5 4.5M5 15v3a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-3" /></svg></span>
                <span className="nxz-txt"><strong>Files</strong><span><span className="nxz-desk">Drop an OM, rent roll or T12 here, or <u>choose files</u></span><span className="nxz-phone"><u>Choose an OM, rent roll or T12</u></span></span></span>
              </button>
              {chosen.length ? <ul className="nxm-list">{chosen.map((f, i) => <li key={i}><span className="nxm-fn">{f.name}</span><span className="nxm-fs">{kb(f.size || 0)}</span><button type="button" aria-label={'Remove ' + f.name} onClick={() => setChosen(chosen.filter((_, j) => j !== i))}>×</button></li>)}</ul> : null}
            </div>
            <div className="nxm-or" aria-hidden="true"><span>or</span></div>
            <label className="nxm-addr">
              <strong><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 21s-7-6.1-7-11.5A7 7 0 0 1 19 9.5C19 14.9 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" /></svg>Address or property name</strong>
              <span className="nxm-find">
                <input className="field" value={addr} role="combobox" aria-expanded={sugg.length > 0} aria-controls="nxm-sugg" aria-autocomplete="list" onChange={(e) => { setAddr(e.target.value); setPicked(null); if (addrMsg) setAddrMsg(''); if (goMsg) setGoMsg(''); }}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowDown' && sugg.length) { e.preventDefault(); setHl((h) => Math.min(sugg.length - 1, h + 1)); }
                    else if (e.key === 'ArrowUp' && sugg.length) { e.preventDefault(); setHl((h) => Math.max(0, h - 1)); }
                    else if (e.key === 'Enter') { e.preventDefault(); if (hl >= 0 && sugg[hl]) choose(sugg[hl]); else start(); }
                    else if (e.key === 'Escape' && sugg.length) { e.stopPropagation(); setSugg([]); }
                  }}
                  placeholder="Elux at McQueen, Chandler  or  1750 S Senate St, Chandler, AZ 85286" aria-describedby="nxm-msg" maxLength={140} disabled={chosen.length > 0} />
                {sugg.length ? (
                  <ul id="nxm-sugg" className="nxm-sugg" role="listbox">
                    {sugg.map((p, i) => (
                      <li key={p.label} role="option" aria-selected={i === hl} className={i === hl ? 'on' : ''} onMouseDown={(e) => { e.preventDefault(); choose(p); }} onMouseEnter={() => setHl(i)}>
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 21s-7-6.1-7-11.5A7 7 0 0 1 19 9.5C19 14.9 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" /></svg>
                        <span><strong>{p.name || p.street}</strong><small>{[p.name ? p.street : '', p.city, [p.state, p.zip].filter(Boolean).join(' ')].filter(Boolean).join(', ')}</small></span>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </span>
              {chosen.length ? <span className="nxm-hint">Files go first. Add the Location X-Ray from the property once it's made.</span> : null}
            </label>
            <span id="nxm-msg" className="nxz-addr-msg" aria-live="polite">{addrMsg || goMsg}</span>
            <div className="nxm-foot">
              {account ? <button type="button" className="textlink nxm-mail" onClick={() => setZmode(zmode === 'mail' ? null : 'mail')}>Or email it in</button> : <span />}
              <span className="nxm-acts"><button type="button" className="btn btn-ghost" onClick={close}>Cancel</button><button type="button" className="btn btn-primary" onClick={start}>Go</button></span>
            </div>
            {zmode === 'mail' ? (
              <div className="nxz-row nxz-mail">
                {inbox && inbox.ready && inbox.address
                  ? <><span>Forward any email with an OM, rent roll or T12 attached to</span><code className="nx-code">{inbox.address}</code><button type="button" className="btn btn-ghost" onClick={copy}>{copied ? 'Copied' : 'Copy'}</button></>
                  : <span>{inbox ? 'Coming soon: forward an email with an OM, rent roll or T12 attached, and the X-Ray shows up here.' : 'Loading…'}</span>}
              </div>
            ) : null}
          </Modal>
        ) : null}
        {banner}
      </div>
    );
  }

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
          
        </div>
      ) : null}
      {over && document.querySelector('.dl-row') ? (
        <div className="nx-drop nx-drop-bar" aria-hidden="true"><div>{onCard ? <><strong>Drop to add it to {onCard.name}</strong><span>It runs and joins this property.</span></> : <><strong>Drop on a property to add to it</strong><span>Or drop anywhere else to start a new property.</span></>}</div></div>
      ) : over ? <div className="nx-drop" aria-hidden="true"><div><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 15V4M7.5 8.5 12 4l4.5 4.5M5 15v3a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-3" /></svg><strong>Drop to run an X-Ray</strong><span>OM, rent roll or T12</span></div></div> : null}
    </div>
  );
}

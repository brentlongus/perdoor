import { track } from '../lib/track.js';
import { markOnb } from '../lib/onboard.js';
import { useEffect, useRef, useState } from 'react';
import { shortenShareUrl } from '../xray/shareLink.js';
import { uploadFiles, removeUpload, MAX_ATTACH } from '../xray/attach.js';
import { roomTag } from '../xray/room.js';
import { useAccount } from '../lib/account.js';
import { navigate } from '../lib/router.js';
import { ShareI, Close, Mail, Msg, LinkI, Lock, Check } from './icons.jsx';

import { TAGLINE_WEB } from '../lib/disclaimer.js';
export const SIG = TAGLINE_WEB;
const mb = (n) => (n >= 1048576 ? (n / 1048576).toFixed(n >= 10485760 ? 0 : 1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB');

// Share always opens perdoor's own panel: the link itself, then Copy link, Email and Text.
export default function Share({ title, text, url, note, align, getFiles, carry, askable, getRoom, carryRoom, openKey, onRoom }) {
  // Review together: everyone with the link can comment and see each other's questions, live. On by default.
  // With paid plans on: making a link needs a free account, and Review together and attached files are Pro.
  // Opening a shared link never needs an account.
  const { paywall, account } = useAccount();
  const mustSignIn = paywall && !account && !carryRoom && !(carry || '').length && !!getFiles;
  const pro = !paywall || (account && account.plan !== 'free');
  const canReview = !!(getRoom || carryRoom) && (pro || !!carryRoom);
  const [revOn, setRevOn] = useState(true);
  const signInHref = '/signin?next=' + encodeURIComponent(window.location.pathname + window.location.search + window.location.hash);
  const [room, setRoom] = useState(null);
  const [roomErr, setRoomErr] = useState(false);
  // Questions: people who open the link can ask about it (on unless switched off before sending).
  const [askOn, setAskOn] = useState(true);
  const [open, setOpen] = useState(false);
  useEffect(() => { if (open) markOnb('share'); }, [open]);
  const [copied, setCopied] = useState(false);
  // Invite from the group chat opens this panel.
  useEffect(() => { if (openKey) setOpen(true); }, [openKey]);
  // Sharing with Group chat on starts the chat: it opens once this panel closes.
  const wasOpen = useRef(false);
  useEffect(() => { if (open) wasOpen.current = true; else if (wasOpen.current) { wasOpen.current = false; if (room && revOn && onRoom) onRoom(); } }, [open]);
  const box = useRef(null);
  // A short link is made when the panel opens; the long link is the fallback.
  const [short, setShort] = useState(null);
  useEffect(() => { setShort(null); }, [url]);
  useEffect(() => {
    if (!open || !url || short) return undefined;
    let on = true; shortenShareUrl(url).then((s) => { if (on) setShort(s); });
    return () => { on = false; };
  }, [open, url, short]);
  // Off by default: the people you send it to can view, print and download, but get no Share button.
  const [fwd, setFwd] = useState(false);
  // The original files: off by default. On, they're encrypted and uploaded, and the link carries the key.
  const [avail, setAvail] = useState(null); // [{ name, type, size, blob }]
  const [att, setAtt] = useState(null); // { tag, id, w } once uploaded
  const [attOn, setAttOn] = useState(false);
  const [attPct, setAttPct] = useState(null); // upload progress, 0..1
  const [attErr, setAttErr] = useState('');
  useEffect(() => {
    if (!open || !getFiles || avail) return undefined;
    let on = true; Promise.resolve(getFiles()).then((fs) => { if (on) setAvail(fs || []); }).catch(() => { if (on) setAvail([]); });
    return () => { on = false; };
  }, [open, getFiles, avail]);
  useEffect(() => {
    if (!open || !getRoom || !canReview || !revOn || room) return undefined;
    let on = true; Promise.resolve(getRoom()).then((r) => { if (on) setRoom(r); }).catch(() => { if (on) { setRoomErr(true); setRevOn(false); } });
    return () => { on = false; };
  }, [open, getRoom, revOn, room]);
  const attSize = (avail || []).reduce((n, f) => n + f.size, 0);
  const toggleAtt = async (want) => {
    setAttErr(''); setCopied(false);
    if (!want) { setAttOn(false); const old = att; setAtt(null); setAttPct(null); removeUpload(old); return; }
    setAttOn(true); setAttPct(0);
    try {
      const up = await uploadFiles(avail, (p) => setAttPct(p));
      setAtt(up); setAttPct(null);
    } catch (e) { setAttOn(false); setAttPct(null); setAttErr('The files couldn’t be attached. Try again in a moment.'); }
  };
  const attaching = attOn && !att;
  const base = short || url;
  const roomPart = canReview && revOn ? (room ? roomTag(room) : carryRoom || '') : '';
  const link = base ? base + (attOn && att ? att.tag : carry || '') + roomPart + (askable && askOn ? '~q' : '') + (fwd ? '~f' : '') : base;
  const body = text + '\n' + (link || '') + '\n\n' + SIG;
  useEffect(() => {
    if (!open) return undefined;
    const away = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', away); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', esc); };
  }, [open]);
  const write = async (str) => {
    try { await navigator.clipboard.writeText(str); } catch (e) {
      const ta = document.createElement('textarea'); ta.value = str; document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); } catch (e2) { /* ignore */ } ta.remove();
    }
  };
  const copy = async () => { await write(link); setCopied(true); setTimeout(() => setCopied(false), 1800); };
  const enc = encodeURIComponent;
  return (
    <div ref={box} style={{ position: 'relative', display: 'inline-flex' }}>
      <button type="button" className="btn btn-primary" onClick={() => { if (!open) track('share_open'); setOpen((o) => !o); }} aria-expanded={open} disabled={!url}><ShareI size={17} /><span className="tool-lab">{url ? 'Share' : 'Preparing link…'}</span></button>
      {open && (
        <div role="dialog" aria-label="Share this report" className={'share-pop' + (align === 'right' ? ' right' : '')}>
          <div className="sh-head">
            <div><strong>Share this report</strong><span>{title}</span></div>
            <button type="button" className="btn-reset sh-x" aria-label="Close" onClick={() => setOpen(false)}><Close size={15} /></button>
          </div>
          {mustSignIn ? (
            <div className="sh-gate">
              <p><strong>Sharing needs a free account.</strong> Just your email: no password, no card. The people you send it to don’t need one.</p>
              <button type="button" className="btn btn-primary" onClick={() => navigate(signInHref)}>Sign in to share</button>
            </div>
          ) : <>
          <div className="sh-link">
            <LinkI size={15} color="#8C95A8" />
            <input id="share-url" aria-label="Share link" readOnly value={attaching ? 'Attaching files… ' + Math.round((attPct || 0) * 100) + '%' : short ? link : 'Making a short link…'} onFocus={(e) => e.target.select()} />
            <button type="button" disabled={attaching || (canReview && getRoom && revOn && !room)} className={'sh-copy' + (copied ? ' done' : '')} onClick={() => { track('share_copy'); copy(); }}>{copied ? <><Check size={14} />Copied</> : 'Copy link'}</button>
          </div>
          <div className={'sh-ways' + (attaching || (canReview && getRoom && revOn && !room) ? ' wait' : '')}>
            <a onClick={() => track('share_email')} href={`mailto:?subject=${enc(title)}&body=${enc(body)}`}><Mail size={17} /><span>Email</span></a>
            <a onClick={() => track('share_text')} href={`sms:?&body=${enc(body)}`}><Msg size={17} /><span>Text</span></a>
          </div>
          <label className="sh-fwd"><input type="checkbox" checked={fwd} onChange={(e) => { setFwd(e.target.checked); setCopied(false); }} /><span><strong>Allow forwarding</strong>Let the people you send this to share it with others.</span></label>
          {canReview ? <label className="sh-fwd"><input type="checkbox" checked={revOn} onChange={(e) => { setRevOn(e.target.checked); setCopied(false); }} /><span><strong>Group chat</strong>{roomErr ? 'The group chat isn’t available right now.' : 'Everyone with the link can join the chat and ask perdoor.'}</span></label> : null}
          {askable ? <label className="sh-fwd"><input type="checkbox" checked={askOn} onChange={(e) => { setAskOn(e.target.checked); setCopied(false); }} /><span><strong>Let them ask questions</strong>They can ask about this report{attOn && att ? ' and the attached files' : ''} with Ask.</span></label> : null}
          {avail && avail.length && pro ? (
            <label className={'sh-fwd' + (attSize > MAX_ATTACH ? ' off' : '')}><input type="checkbox" checked={attOn} disabled={attaching || attSize > MAX_ATTACH} onChange={(e) => toggleAtt(e.target.checked)} /><span><strong>Include the original files</strong>{attSize > MAX_ATTACH ? 'Too large to attach (over 60 MB together).' : (avail.length === 1 ? avail[0].name : avail.length + ' files') + ' · ' + mb(attSize) + '. Downloadable from the shared page for 30 days.'}</span></label>
          ) : null}
          {attErr ? <p className="sh-err" role="alert">{attErr}</p> : null}
          {attOn && att ? <p className="sh-note"><Lock size={12} color="#8C95A8" /><span>The original files are attached and encrypted, so perdoor can’t read them. Anyone with this link can download them until they’re deleted in 30 days.</span></p>
            : note ? <p className="sh-note"><Lock size={12} color="#8C95A8" /><span>{note}</span></p> : null}
          {paywall && !pro && (getRoom || (avail && avail.length)) ? <p className="sh-pro"><span className="sh-pro-tag">Pro</span><span>{getRoom ? 'The group chat and attaching the original files come with Pro. ' : 'Attaching the original files comes with Pro. '}<a href="/pricing" onClick={(e) => { e.preventDefault(); navigate('/pricing'); }}>See plans</a></span></p> : null}
          </>}
        </div>
      )}
    </div>
  );
}

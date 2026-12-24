import { forwardRef, useEffect, useImperativeHandle, useState } from 'react';

// One box for an address or a property name. Typing a name (or part of an address) shows matching places
// after a short pause; picking one fills in the full address. Used by the New property window and the
// Location X-Ray page. submit() returns { street, zip } when there's enough to run, or null with a note shown.
const Pin = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 21s-7-6.1-7-11.5A7 7 0 0 1 19 9.5C19 14.9 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" /></svg>
);
export function parseAddress(text) {
  const a = String(text || '').trim();
  const zip = (a.match(/\b(\d{5})(?:-\d{4})?\b(?!.*\b\d{5}\b)/) || [])[1] || '';
  const street = a.replace(/\b\d{5}(?:-\d{4})?\b(?!.*\b\d{5}\b)/, '').split(',')[0].trim();
  return { street, zip };
}
const PlaceFind = forwardRef(function PlaceFind({ initial = '', disabled = false, autoFocus = false, onEnter, onType, id = 'pf', className = '', button = null, placeholder = '' }, ref) {
  const [addr, setAddr] = useState(initial);
  const [sugg, setSugg] = useState([]);
  const [hl, setHl] = useState(-1);
  const [picked, setPicked] = useState(null);
  const [msg, setMsg] = useState('');
  const [none, setNone] = useState(false); // searched and found nothing
  const [busy, setBusy] = useState(false); // looking places up: shows "Searching…" so a slow answer doesn't feel stuck
  useEffect(() => {
    if (disabled || picked) { setSugg([]); setNone(false); return undefined; }
    const q = addr.trim();
    if (q.length < 3 || /\b\d{5}\s*$/.test(q)) { setSugg([]); setNone(false); return undefined; }
    let live = true;
    const t = setTimeout(() => {
      setBusy(true);
      fetch('/api/xray', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ mode: 'places', q }) })
        .then((r) => (r.ok ? r.json() : null)).then((j) => { if (live) { const l = (j && j.places) || []; setSugg(l); setNone(!l.length); setHl(-1); } }).catch(() => {}).finally(() => { if (live) setBusy(false); });
    }, 350);
    return () => { live = false; clearTimeout(t); setBusy(false); };
  }, [addr, disabled, picked]);
  const choose = (p) => { setPicked(p); setAddr([p.name, p.street, p.city, [p.state, p.zip].filter(Boolean).join(' ')].filter(Boolean).join(', ')); setSugg([]); setMsg(''); };
  const lookup = (q) => fetch('/api/xray', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ mode: 'places', q }) }).then((r) => (r.ok ? r.json() : null)).then((j) => (j && j.places) || []).catch(() => []);
  const asRun = (p) => ({ street: p.street || p.name, zip: p.zip });
  const submit = async () => {
    if (picked && picked.zip && (picked.street || picked.name)) return asRun(picked);
    const { street, zip } = parseAddress(addr);
    if (/^\d+\s+\S/.test(street) && zip) { setMsg(''); return { street, zip }; }
    // Not a full address: use the best match for what's typed (the list's first entry, or a fresh lookup).
    let list = sugg;
    if (!list.length && addr.trim().length >= 3) { setBusy(true); setMsg(''); try { list = await lookup(addr.trim()); } finally { setBusy(false); } }
    if (list.length) { choose(list[0]); return asRun(list[0]); }
    if (/^\d+\s+\S/.test(street) && !zip) setMsg('Add the 5-digit ZIP code at the end.');
    else setMsg('We couldn’t find that name. Try adding the city, or type the street address with ZIP.');
    return null;
  };
  useImperativeHandle(ref, () => ({ submit, isEmpty: () => !addr.trim() }));
  return (
    <span className={'pf ' + className + (busy ? ' is-busy' : '')} aria-busy={busy}>
      <span className="pf-row">
        <span className="pf-find">
          <input className="field" value={addr} disabled={disabled} autoFocus={autoFocus} role="combobox" aria-expanded={sugg.length > 0} aria-controls={id + '-list'} aria-autocomplete="list" aria-describedby={id + '-msg'} aria-label="Address or property name" maxLength={140}
            placeholder={placeholder || "Elux at McQueen, Chandler  or  1750 S Senate St, Chandler, AZ 85286"}
            onChange={(e) => { setAddr(e.target.value); setPicked(null); if (msg) setMsg(''); if (onType) onType(); }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown' && sugg.length) { e.preventDefault(); setHl((h) => Math.min(sugg.length - 1, h + 1)); }
              else if (e.key === 'ArrowUp' && sugg.length) { e.preventDefault(); setHl((h) => Math.max(0, h - 1)); }
              else if (e.key === 'Enter') { e.preventDefault(); if (hl >= 0 && sugg[hl]) choose(sugg[hl]); else if (onEnter) onEnter(); }
              else if (e.key === 'Escape' && sugg.length) { e.stopPropagation(); setSugg([]); }
            }} />
          {busy ? <span className="pf-spin pf-spin-in" aria-hidden="true" /> : null}
          {busy && !sugg.length ? <span className="pf-busy" role="status"><span className="pf-spin" aria-hidden="true" />Searching for that place…</span> : sugg.length ? (
            <ul id={id + '-list'} className="pf-list" role="listbox">
              {sugg.map((p, i) => (
                <li key={p.label + i} role="option" aria-selected={i === hl} className={i === hl ? 'on' : ''} onMouseDown={(e) => { e.preventDefault(); choose(p); }} onMouseEnter={() => setHl(i)}>
                  <Pin />
                  <span><strong>{p.name || p.street}</strong><small>{[p.name ? p.street : '', p.city, [p.state, p.zip].filter(Boolean).join(' ')].filter(Boolean).join(', ')}</small></span>
                </li>
              ))}
            </ul>
          ) : none && !msg ? <span className="pf-none">No matches yet. Try adding the city, or type the street address with ZIP.</span> : null}
        </span>
        {button}
      </span>
      <span id={id + '-msg'} className="pf-msg" aria-live="polite">{msg}</span>
    </span>
  );
});
export default PlaceFind;

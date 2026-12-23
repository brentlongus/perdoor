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
const PlaceFind = forwardRef(function PlaceFind({ initial = '', disabled = false, autoFocus = false, onEnter, onType, id = 'pf', className = '', button = null }, ref) {
  const [addr, setAddr] = useState(initial);
  const [sugg, setSugg] = useState([]);
  const [hl, setHl] = useState(-1);
  const [picked, setPicked] = useState(null);
  const [msg, setMsg] = useState('');
  useEffect(() => {
    if (disabled || picked) { setSugg([]); return undefined; }
    const q = addr.trim();
    if (q.length < 3 || /\b\d{5}\s*$/.test(q)) { setSugg([]); return undefined; }
    let live = true;
    const t = setTimeout(() => {
      fetch('/api/xray', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ mode: 'places', q }) })
        .then((r) => (r.ok ? r.json() : null)).then((j) => { if (live) { setSugg((j && j.places) || []); setHl(-1); } }).catch(() => {});
    }, 350);
    return () => { live = false; clearTimeout(t); };
  }, [addr, disabled, picked]);
  const choose = (p) => { setPicked(p); setAddr([p.name, p.street, p.city, [p.state, p.zip].filter(Boolean).join(' ')].filter(Boolean).join(', ')); setSugg([]); setMsg(''); };
  const submit = () => {
    if (picked && picked.zip && (picked.street || picked.name)) return { street: picked.street || picked.name, zip: picked.zip };
    const { street, zip } = parseAddress(addr);
    if (!/^\d+\s+\S/.test(street)) { setMsg(sugg.length ? 'Pick a match from the list, or type the full street address.' : 'Type a property name and pick it from the list, or the full street address with ZIP.'); return null; }
    if (!zip) { setMsg('Add the 5-digit ZIP code at the end.'); return null; }
    setMsg('');
    return { street, zip };
  };
  useImperativeHandle(ref, () => ({ submit, isEmpty: () => !addr.trim() }));
  return (
    <span className={'pf ' + className}>
      <span className="pf-row">
        <span className="pf-find">
          <input className="field" value={addr} disabled={disabled} autoFocus={autoFocus} role="combobox" aria-expanded={sugg.length > 0} aria-controls={id + '-list'} aria-autocomplete="list" aria-describedby={id + '-msg'} aria-label="Address or property name" maxLength={140}
            placeholder="Elux at McQueen, Chandler  or  1750 S Senate St, Chandler, AZ 85286"
            onChange={(e) => { setAddr(e.target.value); setPicked(null); if (msg) setMsg(''); if (onType) onType(); }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown' && sugg.length) { e.preventDefault(); setHl((h) => Math.min(sugg.length - 1, h + 1)); }
              else if (e.key === 'ArrowUp' && sugg.length) { e.preventDefault(); setHl((h) => Math.max(0, h - 1)); }
              else if (e.key === 'Enter') { e.preventDefault(); if (hl >= 0 && sugg[hl]) choose(sugg[hl]); else if (onEnter) onEnter(); }
              else if (e.key === 'Escape' && sugg.length) { e.stopPropagation(); setSugg([]); }
            }} />
          {sugg.length ? (
            <ul id={id + '-list'} className="pf-list" role="listbox">
              {sugg.map((p, i) => (
                <li key={p.label + i} role="option" aria-selected={i === hl} className={i === hl ? 'on' : ''} onMouseDown={(e) => { e.preventDefault(); choose(p); }} onMouseEnter={() => setHl(i)}>
                  <Pin />
                  <span><strong>{p.name || p.street}</strong><small>{[p.name ? p.street : '', p.city, [p.state, p.zip].filter(Boolean).join(' ')].filter(Boolean).join(', ')}</small></span>
                </li>
              ))}
            </ul>
          ) : null}
        </span>
        {button}
      </span>
      <span id={id + '-msg'} className="pf-msg" aria-live="polite">{msg}</span>
    </span>
  );
});
export default PlaceFind;

import { useEffect, useMemo, useRef, useState } from 'react';
import { listRecent, openHref } from '../xray/recent.js';
import { toDeals, fields, keyFigure, KINDS, NAMES } from './DealList.jsx';
import { navigate } from '../lib/router.js';

const Glass = ({ size = 18 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
);

// The header search bar: opens in place of the icon, results drop down under it, × or Esc closes it.
function SearchModal({ onClose }) {
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(0);
  const input = useRef(null);
  const deals = useMemo(() => { try { return toDeals(listRecent()); } catch (e) { return []; } }, []);
  const qn = q.trim().toLowerCase();
  const results = useMemo(() => {
    if (!qn) return deals.slice(0, 8).map((d) => ({ d, hit: null }));
    return deals.map((d) => {
      let hit = null;
      const ok = d.all.some((x) => fields(x).some(([l, v]) => { if (!v || !String(v).toLowerCase().includes(qn)) return false; if (!hit && l !== 'Name') hit = [l, String(v)]; return true; }));
      return ok ? { d, hit } : null;
    }).filter(Boolean).slice(0, 30);
  }, [qn, deals]);
  useEffect(() => { setSel(0); }, [qn]);
  useEffect(() => {
    const prev = document.activeElement;
    if (input.current) input.current.focus();
    return () => { if (prev && prev.focus) prev.focus(); };
  }, []);
  const go = (d) => { const to = openHref((d.by.comb && d.by.comb[0]) || d.lead); onClose(); navigate(to); };
  const key = (e) => {
    if (e.key === 'Escape') { e.preventDefault(); onClose(); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); setSel((n) => Math.min(results.length - 1, n + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setSel((n) => Math.max(0, n - 1)); }
    else if (e.key === 'Enter' && results[sel]) { e.preventDefault(); go(results[sel].d); }
  };
  const snip = (v) => { const i = v.toLowerCase().indexOf(qn); if (i < 0) return v.slice(0, 90); const a = Math.max(0, i - 30); return (a ? '…' : '') + v.slice(a, i + qn.length + 50); };
  return (
    <div className="sb-pop no-print" role="dialog" aria-label="Search your properties" onKeyDown={key}>
      <div className="sb-in">
        <Glass size={16} />
        <input ref={input} type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search your properties" aria-label="Search your properties: names, addresses, cities, brokers, contacts and your questions" />
        <button type="button" className="sb-x" aria-label="Close search" title="Close (Esc)" onClick={onClose}><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg></button>
      </div>
      {q.trim() || deals.length ? (
        <div className="sm-list sb-list" role="listbox" aria-label="Properties">
          {!deals.length ? <p className="sm-empty">No properties yet.</p>
            : !results.length ? <p className="sm-empty">Nothing matches “{q.trim()}”.</p>
            : <>
              <p className="sm-k">{qn ? results.length + (results.length === 1 ? ' property' : ' properties') : 'Recent'}</p>
              {results.map(({ d, hit }, i) => (
                <button key={d.key} type="button" role="option" aria-selected={i === sel} className={'sm-row' + (i === sel ? ' on' : '')} onMouseEnter={() => setSel(i)} onClick={() => go(d)}>
                  <span className="sm-main">
                    <strong>{d.lead.name}{d.lead.units ? <span> · {d.lead.units} units</span> : null}</strong>
                    <small>{hit ? <><b>{hit[0]}:</b> {snip(hit[1])}</> : keyFigure(d)}</small>
                  </span>
                  <span className="sm-kinds">{KINDS.filter((k) => d.by[k]).map((k) => <i key={k}>{NAMES[k]}</i>)}</span>
                </button>
              ))}
            </>}
        </div>
      ) : null}
    </div>
  );
}

// The search icon next to the avatar. Also opens with Cmd+K / Ctrl+K.
export default function SearchBtn({ dark }) {
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  useEffect(() => {
    const k = (e) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setOpen(true); } };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);
  useEffect(() => {
    if (!open) return undefined;
    const away = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', away);
    return () => document.removeEventListener('mousedown', away);
  }, [open]);
  return (
    <span className={'sb' + (open ? ' open' : '') + (dark ? ' dark' : '')} ref={box}>
      {open ? <SearchModal onClose={() => setOpen(false)} />
        : <button type="button" className={'sm-btn' + (dark ? ' dark' : '')} aria-label="Search your properties" title="Search your properties (⌘K)" onClick={() => setOpen(true)}><Glass size={17} /></button>}
    </span>
  );
}

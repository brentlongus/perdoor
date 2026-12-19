import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

const FLAG = <svg viewBox="0 0 16 16" width="11" height="11" aria-hidden="true"><path d="M3.5 14.5V2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /><path d="M3.5 2.6h8.2l-1.9 3 1.9 3H3.5" fill="currentColor" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" /></svg>;

// The flag-count badge on a Your X-Rays card. Hover (or tap) lists the Closer Look flags in that report.
export default function FlagList({ count, items, load }) {
  const ref = useRef(null);
  const [tip, setTip] = useState(null);
  const wasOpen = useRef(false);
  const [got, setGot] = useState(null);
  const list = Array.isArray(items) && items.length ? items : got || [];
  // Reports saved before the list was kept: work it out from the saved report the first time.
  const fetchList = () => { if (list.length || !load || got) return; setGot([]); load().then((x) => setGot(Array.isArray(x) && x.length ? x : null)).catch(() => setGot(null)); };
  const show = () => {
    fetchList();
    const r = ref.current && ref.current.getBoundingClientRect();
    if (!r) return;
    const w = Math.min(360, window.innerWidth - 24);
    const left = Math.max(12, Math.min(r.right - w, window.innerWidth - w - 12));
    // Open toward the side with more room, and never taller than that room.
    const below = window.innerHeight - r.bottom > r.top;
    const room = Math.max(120, (below ? window.innerHeight - r.bottom : r.top) - 20);
    setTip({ left, w, top: below ? r.bottom + 8 : r.top - 8, below, room, arrow: r.left + r.width / 2 - left });
  };
  const hide = () => setTip(null);
  useEffect(() => {
    if (!tip) return undefined;
    const off = (e) => { if (!ref.current || !ref.current.contains(e.target)) hide(); };
    window.addEventListener('scroll', hide, true); document.addEventListener('pointerdown', off);
    return () => { window.removeEventListener('scroll', hide, true); document.removeEventListener('pointerdown', off); };
  }, [tip]);
  // As many flags as fit in the room on screen (about 66px each), the rest counted.
  const fit = tip ? Math.max(1, Math.min(6, Math.floor(((tip.room || 400) - 70) / 66))) : 6;
  const label = count + (count === 1 ? ' flag' : ' flags') + ' for a closer look';
  return (
    <>
      <span ref={ref} role="button" tabIndex={0} className="recent-look" aria-label={label}
        onPointerEnter={(e) => { if (e.pointerType === 'mouse') show(); }} onPointerLeave={(e) => { if (e.pointerType === 'mouse') hide(); }}
        onPointerDown={(e) => { wasOpen.current = e.pointerType !== 'mouse' && !!tip; }}
        onFocus={show} onBlur={hide}
        onClick={(e) => { e.preventDefault(); e.stopPropagation(); if (wasOpen.current) hide(); else show(); wasOpen.current = false; }}>
        {FLAG}{count}
      </span>
      {tip ? createPortal(
        <span role="tooltip" className={'look-tip flag-tip' + (tip.below ? ' below' : '')} style={{ left: tip.left, top: tip.top, width: tip.w, maxHeight: tip.room, '--ax': tip.arrow + 'px' }}>
          <strong>Closer look · {count}</strong>
          {list.length ? <ul>{list.slice(0, fit).map((x, i) => <li key={i}>{x.t ? <b>{x.t}</b> : null}{x.w ? <span>{x.w}</span> : null}</li>)}</ul> : <em>Loading…</em>}
          {list.length > fit ? <em>And {list.length - fit} more in the report.</em> : null}
        </span>, document.body) : null}
    </>
  );
}

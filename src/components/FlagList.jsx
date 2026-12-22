import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

const FLAG = <svg viewBox="0 0 16 16" width="11" height="11" aria-hidden="true"><path d="M3.5 14.5V2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /><path d="M3.5 2.6h8.2l-1.9 3 1.9 3H3.5" fill="currentColor" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" /></svg>;

// The flag-count badge on a Your X-Rays card. Hover (or tap) lists the Closer Look flags in that report.
export default function FlagList({ count, items, load, words = false }) {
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
  const tipRef = useRef(null);
  const timer = useRef(null);
  const hide = () => { clearTimeout(timer.current); setTip(null); };
  // Leaving the badge waits a moment, so the mouse can move into the list and scroll it.
  const later = () => { clearTimeout(timer.current); timer.current = setTimeout(() => setTip(null), 220); };
  const stay = () => clearTimeout(timer.current);
  useEffect(() => {
    if (!tip) return undefined;
    const inTip = (t) => tipRef.current && tipRef.current.contains(t);
    const off = (e) => { if ((!ref.current || !ref.current.contains(e.target)) && !inTip(e.target)) hide(); };
    const onScroll = (e) => { if (!inTip(e.target)) hide(); };
    window.addEventListener('scroll', onScroll, true); document.addEventListener('pointerdown', off);
    return () => { window.removeEventListener('scroll', onScroll, true); document.removeEventListener('pointerdown', off); };
  }, [tip]);
  const label = count + (count === 1 ? ' flag' : ' flags') + ' for a closer look';
  return (
    <>
      <span ref={ref} role="button" tabIndex={0} className="recent-look" aria-label={label}
        onPointerEnter={(e) => { if (e.pointerType === 'mouse') { stay(); if (!tip) show(); } }} onPointerLeave={(e) => { if (e.pointerType === 'mouse') later(); }}
        onPointerDown={(e) => { wasOpen.current = e.pointerType !== 'mouse' && !!tip; }}
        onFocus={show} onBlur={() => later()}
        onClick={(e) => { e.preventDefault(); e.stopPropagation(); if (wasOpen.current) hide(); else show(); wasOpen.current = false; }}>
        {words ? (count === 1 ? '1 flag' : count + ' flags') : <>{FLAG}{count}</>}
      </span>
      {tip ? createPortal(
        <span ref={tipRef} role="tooltip" className={'look-tip flag-tip' + (tip.below ? ' below' : '') + (list.length > 5 ? ' many' : '')} style={{ left: tip.left, top: tip.top, width: tip.w, maxHeight: Math.min(tip.room, 440), '--ax': tip.arrow + 'px' }}
          onPointerEnter={stay} onPointerLeave={(e) => { if (e.pointerType === 'mouse') later(); }}>
          <strong>Closer look · {count}</strong>
          {list.length ? <ul className="flag-scroll" onScroll={(e) => { const u = e.currentTarget; u.classList.toggle('at-end', u.scrollTop + u.clientHeight >= u.scrollHeight - 4); }}>{list.map((x, i) => <li key={i}>{x.t ? <b>{x.t}</b> : null}{x.w ? <span>{x.w}</span> : null}</li>)}</ul> : <em>Loading…</em>}
        </span>, document.body) : null}
    </>
  );
}

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

// Closer Look: an amber flag. Hover (or tap on a phone) shows why, right away.
export default function Look({ size = 16, title }) {
  const ref = useRef(null);
  const [tip, setTip] = useState(null);
  const wasOpen = useRef(false);
  const text = title || 'Worth a closer look.';
  const show = () => {
    const r = ref.current && ref.current.getBoundingClientRect();
    if (!r) return;
    const w = Math.min(300, window.innerWidth - 24);
    const left = Math.max(12, Math.min(r.left + r.width / 2 - w / 2, window.innerWidth - w - 12));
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
  return (
    <>
      <button type="button" ref={ref} className="look-ic" style={{ width: size, height: size }} aria-label={'Take a closer look: ' + text}
        onPointerEnter={(e) => { if (e.pointerType === 'mouse') show(); }} onPointerLeave={(e) => { if (e.pointerType === 'mouse') hide(); }}
        onPointerDown={(e) => { wasOpen.current = e.pointerType !== 'mouse' && !!tip; }} onKeyUp={(e) => { if (e.key === 'Tab') show(); }} onBlur={hide}
        onClick={(e) => { e.preventDefault(); e.stopPropagation(); if (wasOpen.current && e.detail) hide(); else show(); wasOpen.current = false; }}>
        <svg viewBox="0 0 16 16" width={size * 0.6} height={size * 0.6} aria-hidden="true"><path d="M3.5 14.5V2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /><path d="M3.5 2.6h8.2l-1.9 3 1.9 3H3.5" fill="currentColor" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" /></svg>
      </button>
      {tip ? createPortal(
        <span role="tooltip" className={'look-tip' + (tip.below ? ' below' : '')} style={{ left: tip.left, top: tip.top, width: tip.w, maxHeight: tip.room, '--ax': tip.arrow + 'px' }}>
          <strong>Closer look</strong>{text}
        </span>, document.body) : null}
    </>
  );
}

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

// Take a closer look: an amber magnifying glass. Hover (or tap on a phone) shows why, right away.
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
    const below = r.top < 140;
    setTip({ left, w, top: below ? r.bottom + 8 : r.top - 8, below, arrow: r.left + r.width / 2 - left });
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
        <svg viewBox="0 0 16 16" width={size * 0.62} height={size * 0.62} aria-hidden="true"><circle cx="6.6" cy="6.6" r="4.4" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M10 10l3.6 3.6" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" /></svg>
      </button>
      {tip ? createPortal(
        <span role="tooltip" className={'look-tip' + (tip.below ? ' below' : '')} style={{ left: tip.left, top: tip.top, width: tip.w, '--ax': tip.arrow + 'px' }}>
          <strong>Take a closer look</strong>{text}
        </span>, document.body) : null}
    </>
  );
}

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Chat } from './icons.jsx';

// The question badge on a Your X-Rays card. Hover lists the questions asked; click (or tap) opens the chat.
export default function AskBadge({ name, questions, onOpen }) {
  const ref = useRef(null);
  const [tip, setTip] = useState(null);
  const qs = (questions || []).filter(Boolean);
  const n = qs.length;
  const show = () => {
    if (!n) return;
    const r = ref.current && ref.current.getBoundingClientRect();
    if (!r) return;
    const w = Math.min(340, window.innerWidth - 24);
    const left = Math.max(12, Math.min(r.right - w, window.innerWidth - w - 12));
    // Open toward the side with more room, and never taller than that room.
    const below = window.innerHeight - r.bottom > r.top;
    const room = Math.max(120, (below ? window.innerHeight - r.bottom : r.top) - 20);
    setTip({ left, w, top: below ? r.bottom + 8 : r.top - 8, below, room, arrow: r.left + r.width / 2 - left });
  };
  const timer = useRef(null);
  const hide = () => { clearTimeout(timer.current); setTip(null); };
  // Leaving the badge waits a moment, so the mouse can reach the tooltip and click it.
  const later = () => { clearTimeout(timer.current); timer.current = setTimeout(() => setTip(null), 220); };
  const stay = () => clearTimeout(timer.current);
  useEffect(() => {
    if (!tip) return undefined;
    window.addEventListener('scroll', hide, true);
    return () => window.removeEventListener('scroll', hide, true);
  }, [tip]);
  const open = (e) => { e.preventDefault(); e.stopPropagation(); hide(); onOpen(); };
  const recent = qs.slice(-6).reverse();
  return (
    <>
      <span ref={ref} role="button" tabIndex={0} className={'recent-ask' + (n ? ' has' : '')}
        aria-label={n ? n + (n === 1 ? ' question' : ' questions') + ' asked about ' + name + '. Open the conversation' : 'Ask about ' + name}
        title={n ? undefined : 'Ask about this report'}
        onPointerEnter={(e) => { if (e.pointerType === 'mouse') { stay(); if (!tip) show(); } }} onPointerLeave={(e) => { if (e.pointerType === 'mouse') later(); }}
        onFocus={show} onBlur={() => later()} onClick={open} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') open(e); }}>
        <Chat size={14} />{n ? <span className="ra-n">{n > 9 ? '9+' : n}</span> : null}
      </span>
      {tip ? createPortal(
        <span role="tooltip" className={'look-tip flag-tip ask-tip' + (tip.below ? ' below' : '')} style={{ left: tip.left, top: tip.top, width: tip.w, maxHeight: tip.room, '--ax': tip.arrow + 'px' }}
          onPointerEnter={stay} onPointerLeave={(e) => { if (e.pointerType === 'mouse') later(); }} onClick={open}>
          <strong>Asked · {n}</strong>
          <ul>{recent.map((q, i) => <li key={i}><span>{q}</span></li>)}</ul>
          <em>{n > 6 ? (n - 6) + ' earlier. ' : ''}<span className="ask-tip-go">Open the conversation →</span></em>
        </span>, document.body) : null}
    </>
  );
}

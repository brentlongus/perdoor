import { useRef, useState } from 'react';

// Hover tooltip for the charts. Spread boxProps on the chart wrapper, render tipEl inside it,
// and spread tipFor(title, rows) on each mark.
// rows: [[label, value], ...]. Works with mouse, touch (tap) and stays out of print.
export function useTip() {
  const box = useRef(null);
  const [tip, setTip] = useState(null);
  const place = (e) => {
    const r = box.current && box.current.getBoundingClientRect();
    if (!r) return null;
    return { x: e.clientX - r.left, y: e.clientY - r.top, w: r.width };
  };
  const tipFor = (title, rows) => ({
    onPointerEnter: (e) => { const p = place(e); if (p) setTip({ ...p, title, rows }); },
    onPointerMove: (e) => { const p = place(e); if (p) setTip((t) => (t && t.title === title ? { ...t, ...p } : { ...p, title, rows })); },
    onPointerLeave: () => setTip(null),
    style: { cursor: 'default' },
  });
  const boxProps = { ref: box, style: { position: 'relative' }, onPointerLeave: () => setTip(null) };
  const tipEl = tip ? (
    <div className="chart-tip no-print" role="presentation" style={{ left: Math.min(Math.max(tip.x, 100), tip.w - 100), top: tip.y }}>
      <div className="chart-tip-t">{tip.title}</div>
      {tip.rows.filter(Boolean).map(([k, v]) => <div key={k} className="chart-tip-r"><span>{k}</span><strong>{v}</strong></div>)}
    </div>
  ) : null;
  return { tipFor, boxProps, tipEl };
}

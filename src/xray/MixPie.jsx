// Donut chart of units by floor plan, with a legend. Plain SVG so it prints and saves to PDF.
const COLORS = ['#1E3A8A', '#4C6FD6', '#9DB4FF', '#0F766E', '#5EB8AE', '#B45309', '#E8A75C', '#6B7280'];

export default function MixPie({ plans }) {
  const rows = plans.filter((p) => p.units > 0);
  const total = rows.reduce((a, p) => a + p.units, 0);
  if (!total || rows.length < 2) return null;
  const R = 70, r = 44, C = 90;
  let a0 = -Math.PI / 2;
  const arcs = rows.map((p, i) => {
    const frac = p.units / total;
    const a1 = a0 + frac * Math.PI * 2;
    const big = a1 - a0 > Math.PI ? 1 : 0;
    const pt = (rad, a) => [C + rad * Math.cos(a), C + rad * Math.sin(a)];
    const [x0, y0] = pt(R, a0), [x1, y1] = pt(R, a1), [x2, y2] = pt(r, a1), [x3, y3] = pt(r, a0);
    const d = frac >= 0.9999
      ? `M ${C} ${C - R} A ${R} ${R} 0 1 1 ${C - 0.01} ${C - R} L ${C - 0.01} ${C - r} A ${r} ${r} 0 1 0 ${C} ${C - r} Z`
      : `M ${x0} ${y0} A ${R} ${R} 0 ${big} 1 ${x1} ${y1} L ${x2} ${y2} A ${r} ${r} 0 ${big} 0 ${x3} ${y3} Z`;
    a0 = a1;
    return { d, color: COLORS[i % COLORS.length], name: p.name, units: p.units, pct: frac * 100 };
  });
  const label = arcs.map((a) => `${a.name}: ${a.units} units (${a.pct.toFixed(0)}%)`).join('; ');
  return (
    <div className="mixpie" style={{ display: 'flex', alignItems: 'center', gap: 28, flexWrap: 'wrap', breakInside: 'avoid' }}>
      <svg width="180" height="180" viewBox="0 0 180 180" role="img" aria-label={'Unit mix. ' + label}>
        {arcs.map((a) => <path key={a.name} d={a.d} fill={a.color} stroke="#FFFFFF" strokeWidth="2" />)}
        <text x="90" y="86" textAnchor="middle" fontSize="22" fontWeight="800" fill="#0F172A">{total.toLocaleString('en-US')}</text>
        <text x="90" y="106" textAnchor="middle" fontSize="12" fill="#6B7280">units</text>
      </svg>
      <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 10, minWidth: 200 }}>
        {arcs.map((a) => (
          <li key={a.name} style={{ display: 'grid', gridTemplateColumns: '14px minmax(0, 1fr) auto auto', alignItems: 'center', gap: 10, fontSize: 14 }}>
            <span style={{ width: 14, height: 14, borderRadius: 4, background: a.color }} />
            <span style={{ color: 'var(--ink2)', fontWeight: 600 }}>{a.name}</span>
            <span style={{ color: 'var(--muted)', fontVariantNumeric: 'tabular-nums' }}>{a.units.toLocaleString('en-US')}</span>
            <span style={{ color: 'var(--ink2)', fontWeight: 700, fontVariantNumeric: 'tabular-nums', minWidth: 44, textAlign: 'right' }}>{a.pct.toFixed(0)}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

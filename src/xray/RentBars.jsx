import { useTip } from './ChartTip.jsx';
// Grouped bars: average in-place vs. market rent for each floor plan. Plain SVG so it prints.
const IN = '#1E3A8A', MK = '#9DB4FF';
const money = (n) => '$' + Math.round(n).toLocaleString('en-US');

const psf = (v, sf) => (v > 0 && sf > 0 ? '$' + (v / sf).toFixed(2) : null);
function planRows(p) {
  const gap = p.avg_in_place_rent > 0 && p.avg_market_rent > 0 ? p.avg_market_rent - p.avg_in_place_rent : null;
  return [
    p.units > 0 ? ['Units', Math.round(p.units).toLocaleString('en-US') + (p.occupied >= 0 && p.occupied != null ? ' (' + Math.round(p.occupied) + ' occupied)' : '')] : null,
    p.avg_sf > 0 ? ['Avg size', Math.round(p.avg_sf).toLocaleString('en-US') + ' SF'] : null,
    ['In-place rent', p.avg_in_place_rent > 0 ? money(p.avg_in_place_rent) + (psf(p.avg_in_place_rent, p.avg_sf) ? ' · ' + psf(p.avg_in_place_rent, p.avg_sf) + '/SF' : '') : 'n/a'],
    ['Market rent', p.avg_market_rent > 0 ? money(p.avg_market_rent) + (psf(p.avg_market_rent, p.avg_sf) ? ' · ' + psf(p.avg_market_rent, p.avg_sf) + '/SF' : '') : 'n/a'],
    gap != null ? ['Loss to lease', money(gap) + ' · ' + (gap / p.avg_market_rent * 100).toFixed(1) + '%'] : null,
  ];
}

export default function RentBars({ plans }) {
  const rows = plans.filter((p) => p.avg_in_place_rent > 0 || p.avg_market_rent > 0);
  const { tipFor, boxProps, tipEl } = useTip();
  if (!rows.length) return null;
  const max = Math.max(...rows.flatMap((p) => [p.avg_in_place_rent || 0, p.avg_market_rent || 0]));
  const step = max <= 1500 ? 250 : max <= 3000 ? 500 : 1000;
  const top = Math.ceil(max / step) * step || step;
  const W = 640, H = 256, padL = 56, padB = 50, padT = 22, plotH = H - padB - padT, plotW = W - padL - 10;
  const gw = plotW / rows.length, bw = Math.min(46, gw * 0.3);
  const y = (v) => padT + plotH - (v / top) * plotH;
  const ticks = Array.from({ length: top / step + 1 }, (_, i) => step * i);
  const label = rows.map((p) => `${p.name}: in-place ${p.avg_in_place_rent ? money(p.avg_in_place_rent) : 'n/a'}, market ${p.avg_market_rent ? money(p.avg_market_rent) : 'n/a'}`).join('; ');
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10, breakInside: 'avoid' }}>
      <div style={{ display: 'flex', gap: 18, fontSize: 13, color: 'var(--muted)' }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><span style={{ width: 12, height: 12, borderRadius: 3, background: IN }} />Avg in-place rent</span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><span style={{ width: 12, height: 12, borderRadius: 3, background: MK }} />Avg market rent</span>
      </div>
      <div {...boxProps}>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ maxWidth: W, height: 'auto' }} role="img" aria-label={'Average rent by floor plan. ' + label}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={padL} x2={W - 10} y1={y(t)} y2={y(t)} stroke="#E9EDF4" />
            <text x={padL - 8} y={y(t) + 4} textAnchor="end" fontSize="11" fill="#6B7280">{money(t)}</text>
          </g>
        ))}
        {rows.map((p, i) => {
          const cx = padL + gw * i + gw / 2;
          const bars = [[p.avg_in_place_rent, IN, cx - bw - 2], [p.avg_market_rent, MK, cx + 2]];
          return (
            <g key={p.name} {...tipFor(p.name, planRows(p))}>
              <rect x={padL + gw * i} y={padT} width={gw} height={plotH + padB - 4} fill="transparent" />
              {bars.map(([v, c, x], j) => (v > 0 ? (
                <g key={j}>
                  <rect x={x} y={y(v)} width={bw} height={padT + plotH - y(v)} rx="3" fill={c} />
                  <text x={x + bw / 2} y={y(v) - 6} textAnchor="middle" fontSize="11" fontWeight="700" fill="#0F172A">{money(v)}</text>
                </g>
              ) : null))}
              <text x={cx} y={H - 28} textAnchor="middle" fontSize="12" fontWeight="600" fill="#0F172A">{p.name}</text>
              {p.avg_sf > 0 ? <text x={cx} y={H - 11} textAnchor="middle" fontSize="11" fill="#55554F">{[p.avg_in_place_rent, p.avg_market_rent].map((v) => (v > 0 ? '$' + (v / p.avg_sf).toFixed(2) : '—')).join(' · ')} per SF</text> : null}
            </g>
          );
        })}
      </svg>
      {tipEl}
      </div>
    </div>
  );
}

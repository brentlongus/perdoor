// A to-scale ring map: the property in the middle, 1, 3 and 5 mile rings, and numbered places.
// Drawn as SVG (no map tiles), so it prints and saves to PDF cleanly.
export const PLACE_COLORS = { retail: '#1E3A8A', grocery: '#15803D', health: '#B42318', education: '#6D28D9', shopping: '#B45309' };

export default function LocMap({ point, groups, rings = [1, 3, 5], base }) {
  const W = 640, H = 420, cx = W / 2, cy = H / 2, R = 190;
  const maxMi = Math.max(...rings);
  const s = R / maxMi; // px per mile
  const cos = Math.cos((point.lat * Math.PI) / 180);
  const pts = [];
  for (const g of groups || []) for (const x of g.items) {
    const dx = (x.lng - point.lng) * 69.17 * cos, dy = (x.lat - point.lat) * 69.0;
    if (Math.hypot(dx, dy) > maxMi * 1.04) continue;
    pts.push({ n: x.n, x: cx + dx * s, y: cy - dy * s, c: PLACE_COLORS[g.key] || '#1E3A8A', name: x.name });
  }
  return (
    <div className="locmap" style={{ position: 'relative', borderRadius: 10, overflow: 'hidden', border: '1px solid var(--line)', background: '#F7F8FB', aspectRatio: W + ' / ' + H }}>
    {/* The street map sits under the drawing; both are 640×420, so the rings line up with it. */}
    {base ? <img src={base} alt="" crossOrigin="anonymous" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} /> : null}
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={'Map of 1, 3 and 5 mile rings with ' + pts.length + ' nearby places'} style={{ display: 'block', position: 'relative' }}>
      <defs>
        <pattern id="lm-grid" width="24" height="24" patternUnits="userSpaceOnUse"><path d="M24 0H0V24" fill="none" stroke="#E7EAF1" strokeWidth="1" /></pattern>
      </defs>
      {base ? null : <rect width={W} height={H} fill="url(#lm-grid)" />}
      {rings.slice().reverse().map((mi, i) => (
        <g key={mi}>
          <circle cx={cx} cy={cy} r={mi * s} fill="#1E3A8A" fillOpacity={base ? 0.05 : [0.04, 0.07, 0.1][i] || 0.05} stroke="#1E3A8A" strokeOpacity={base ? 0.7 : 0.35} strokeWidth={base ? 1.6 : 1.2} strokeDasharray={mi === maxMi ? '0' : '5 4'} />
          <text x={cx} y={cy - mi * s - 6} textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#1E3A8A" stroke="#FFFFFF" strokeWidth="3" paintOrder="stroke">{mi} mi</text>
        </g>
      ))}
      {pts.map((p) => (
        <g key={p.n}>
          <title>{p.n}. {p.name}</title>
          <circle cx={p.x} cy={p.y} r="9.5" fill={p.c} stroke="#FFFFFF" strokeWidth="1.6" />
          <text x={p.x} y={p.y + 3.6} textAnchor="middle" fontSize="10" fontWeight="700" fill="#FFFFFF">{p.n}</text>
        </g>
      ))}
      <g>
        <circle cx={cx} cy={cy} r="15" fill="#FFFFFF" stroke="#0F172A" strokeWidth="2" />
        <circle cx={cx} cy={cy} r="6" fill="#0F172A" />
      </g>
      <g transform={`translate(${W - 34}, 30)`} aria-hidden="true">
        <path d="M0 -14 L6 4 L0 0 L-6 4 Z" fill="#0F172A" />
        <text x="0" y="18" textAnchor="middle" fontSize="11" fontWeight="700" fill="#0F172A" stroke="#FFFFFF" strokeWidth="3" paintOrder="stroke">N</text>
      </g>
      <g transform="translate(16, 24)" aria-hidden="true">
        <line x1="0" y1="0" x2={s} y2="0" stroke="#0F172A" strokeWidth="2" />
        <line x1="0" y1="-4" x2="0" y2="4" stroke="#0F172A" strokeWidth="2" />
        <line x1={s} y1="-4" x2={s} y2="4" stroke="#0F172A" strokeWidth="2" />
        <text x={s + 8} y="4" fontSize="11" fill="#0F172A" stroke="#FFFFFF" strokeWidth="3" paintOrder="stroke">1 mile</text>
      </g>
    </svg>
    </div>
  );
}

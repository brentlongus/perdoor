// A to-scale ring map: the property in the middle, 1, 3 and 5 mile rings, and numbered places.
// Drawn as SVG (no map tiles), so it prints and saves to PDF cleanly.
export const PLACE_COLORS = { retail: '#1E3A8A', grocery: '#15803D', health: '#B42318', education: '#6D28D9', shopping: '#B45309' };

export default function LocMap({ point, groups, rings = [1, 3, 5] }) {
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
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={'Map of 1, 3 and 5 mile rings with ' + pts.length + ' nearby places'} style={{ display: 'block', background: '#F7F8FB', borderRadius: 10, border: '1px solid var(--line)' }}>
      <defs>
        <pattern id="lm-grid" width="24" height="24" patternUnits="userSpaceOnUse"><path d="M24 0H0V24" fill="none" stroke="#E7EAF1" strokeWidth="1" /></pattern>
      </defs>
      <rect width={W} height={H} fill="url(#lm-grid)" />
      {rings.slice().reverse().map((mi, i) => (
        <g key={mi}>
          <circle cx={cx} cy={cy} r={mi * s} fill={['#EEF2FA', '#E6ECF8', '#DCE4F5'][i] || '#EEF2FA'} fillOpacity="0.7" stroke="#1E3A8A" strokeOpacity="0.35" strokeWidth="1.2" strokeDasharray={mi === maxMi ? '0' : '5 4'} />
          <text x={cx} y={cy - mi * s - 6} textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#1E3A8A" fillOpacity="0.8">{mi} mi</text>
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
        <text x="0" y="18" textAnchor="middle" fontSize="11" fontWeight="700" fill="#0F172A">N</text>
      </g>
      <g transform={`translate(16, ${H - 18})`} aria-hidden="true">
        <line x1="0" y1="0" x2={s} y2="0" stroke="#0F172A" strokeWidth="2" />
        <line x1="0" y1="-4" x2="0" y2="4" stroke="#0F172A" strokeWidth="2" />
        <line x1={s} y1="-4" x2={s} y2="4" stroke="#0F172A" strokeWidth="2" />
        <text x={s + 8} y="4" fontSize="11" fill="#55554F">1 mile</text>
      </g>
    </svg>
  );
}

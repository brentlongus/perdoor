import { useTip } from './ChartTip.jsx';
// A to-scale ring map: the property in the middle, 1, 3 and 5 mile rings, and numbered places.
// Drawn as SVG (no map tiles), so it prints and saves to PDF cleanly.
export const PLACE_COLORS = { retail: '#1E3A8A', grocery: '#15803D', health: '#B42318', education: '#6D28D9', shopping: '#B45309', employers: '#BE185D' };

export const DRIVE_COLORS = { 10: '#1E3A8A', 15: '#3B5BBF', 20: '#7C93D6', 30: '#7C93D6' };

// `drive` switches the map to drive-time areas: { mi: miles from center to the edge of the view, areas: [{ min, polys }] }.
// hotGroup, hotRing and hotArea light up a category's dots, one ring, or one drive-time area (hovered elsewhere on the page).
export default function LocMap({ point, groups, rings = [1, 3, 5], base, drive, shade, hot, onHot, areaInfo, ringInfo, hotGroup, hotRing, hotArea }) {
  const { boxProps, tipFor, tipEl } = useTip();
  const W = 640, H = 420, cx = W / 2, cy = H / 2, R = 190;
  const maxMi = drive ? drive.mi : Math.max(...rings);
  const s = R / maxMi; // px per mile
  const cos = Math.cos((point.lat * Math.PI) / 180);
  const pts = [];
  for (const g of groups || []) for (const x of g.items) {
    const dx = (x.lng - point.lng) * 69.17 * cos, dy = (x.lat - point.lat) * 69.0;
    if (drive ? Math.abs(dx * s) > W / 2 - 10 || Math.abs(dy * s) > H / 2 - 10 : Math.hypot(dx, dy) > maxMi * 1.04) continue;
    const px = cx + dx * s, py = cy - dy * s;
    pts.push({ n: x.n, g: g.key, x: px, y: py, x0: px, y0: py, c: PLACE_COLORS[g.key] || '#1E3A8A', name: x.name, kind: g.label, mi: x.mi, addr: x.addr });
  }
  // Spread dots that would overlap (and keep them off the property marker); a thin line points
  // back to each one's true spot.
  const MIN = 19;
  for (let it = 0; it < 80; it++) {
    let moved = false;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const dc = Math.hypot(a.x - cx, a.y - cy);
      if (dc < 24) { const k = (24 - dc) / (dc || 1); a.x += (a.x - cx || 1) * k; a.y += (a.y - cy || 0.5) * k; moved = true; }
      for (let j = i + 1; j < pts.length; j++) {
        const b = pts[j];
        let dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
        if (d >= MIN) continue;
        if (d < 0.01) { dx = Math.cos(i + j); dy = Math.sin(i + j); d = 1; }
        const push = (MIN - d) / 2 + 0.2;
        a.x -= dx / d * push; a.y -= dy / d * push; b.x += dx / d * push; b.y += dy / d * push;
        moved = true;
      }
      a.x = Math.min(W - 12, Math.max(12, a.x)); a.y = Math.min(H - 12, Math.max(12, a.y));
    }
    if (!moved) break;
  }
  const toPath = (polys) => polys.map((ring) => ring.map(([x, y], i) => (i ? 'L' : 'M') + (cx + (x - point.lng) * 69.17 * cos * s).toFixed(1) + ' ' + (cy - (y - point.lat) * 69.0 * s).toFixed(1)).join(' ') + ' Z').join(' ');
  // A "10 min" tag on the north edge of each drive area that shows inside the frame.
  const tagAreas = drive ? drive.areas : shade;
  const tags = tagAreas ? tagAreas.map((a) => {
    let best = null;
    for (const ring of a.polys) for (const [x, y] of ring) {
      const px = cx + (x - point.lng) * 69.17 * cos * s, py = cy - (y - point.lat) * 69.0 * s;
      if (px < 90 || px > W - 70 || py < 50 || py > H - 16) continue;
      if (Math.abs(px - cx) > (drive ? 200 : 140)) continue;
      if (!best || py < best.y) best = { x: px, y: py };
    }
    return best ? { min: a.min, ...best } : null;
  }).filter(Boolean) : [];
  const bar = maxMi > 9 ? 2 : maxMi > 2 ? 1 : 0.25; // scale bar length in miles
  return (
    <div {...boxProps}>
    <div className="locmap" style={{ position: 'relative', borderRadius: 10, overflow: 'hidden', border: '1px solid var(--line)', background: '#F7F8FB', aspectRatio: W + ' / ' + H }}>
    {/* The street map sits under the drawing; both are 640×420, so the rings line up with it. */}
    {base ? <img src={base} alt="" crossOrigin="anonymous" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} /> : null}
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={(drive ? 'Map of 10, 15 and 30 minute drive-time areas' : 'Map of 1, 3 and 5 mile rings') + ' with ' + pts.length + ' nearby places'} style={{ display: 'block', position: 'relative' }}>
      <defs>
        <pattern id="lm-grid" width="24" height="24" patternUnits="userSpaceOnUse"><path d="M24 0H0V24" fill="none" stroke="#E7EAF1" strokeWidth="1" /></pattern>
      </defs>
      {base ? null : <rect width={W} height={H} fill="url(#lm-grid)" />}
      {drive ? drive.areas.slice().reverse().map((a) => (
        <path key={'d' + a.min} fillRule="evenodd"
          d={a.polys.map((ring) => ring.map(([x, y], i) => (i ? 'L' : 'M') + (cx + (x - point.lng) * 69.17 * cos * s).toFixed(1) + ' ' + (cy - (y - point.lat) * 69.0 * s).toFixed(1)).join(' ') + ' Z').join(' ')}
          fill={DRIVE_COLORS[a.min] || '#1E3A8A'} fillOpacity={hotArea ? (hotArea === a.min ? 0.4 : 0.03) : a.min <= 10 ? 0.22 : a.min <= 15 ? 0.14 : 0.09} stroke={DRIVE_COLORS[a.min] || '#1E3A8A'} strokeWidth={hotArea === a.min ? 3.2 : 1.6} strokeOpacity={hotArea && hotArea !== a.min ? 0.35 : 0.85} style={{ transition: 'fill-opacity .2s, stroke-width .2s' }}
          {...(areaInfo && areaInfo[a.min] ? tipFor('Within a ' + a.min + ' minute drive', areaInfo[a.min]) : {})} />
      )) : null}
      {/* Drive-time shading under the rings: darker the closer it is by car. Areas run past the frame. */}
      {!drive && shade ? shade.slice().reverse().map((a) => (
        <path key={'s' + a.min} fillRule="evenodd" d={toPath(a.polys)}
          fill={DRIVE_COLORS[a.min] || '#1E3A8A'} fillOpacity={a.min <= 10 ? 0.2 : a.min <= 15 ? 0.13 : 0.08} stroke={DRIVE_COLORS[a.min] || '#1E3A8A'} strokeWidth="1.2" strokeOpacity="0.55" />
      )) : null}
      {drive ? null : rings.slice().reverse().map((mi, i) => (
        <g key={mi}>
          <circle cx={cx} cy={cy} r={mi * s} fill="#1E3A8A" fillOpacity={hotRing ? (hotRing === mi ? 0.22 : 0.01) : shade ? 0 : base ? 0.05 : [0.04, 0.07, 0.1][i] || 0.05} stroke="#1E3A8A" strokeOpacity={hotRing === mi ? 1 : base ? 0.7 : 0.35} strokeWidth={hotRing === mi ? 3.2 : base ? 1.6 : 1.2} style={{ transition: 'fill-opacity .2s, stroke-width .2s' }} strokeDasharray={mi === maxMi ? '0' : '5 4'} {...(ringInfo && ringInfo[mi] ? tipFor('Within ' + mi + (mi === 1 ? ' mile' : ' miles'), ringInfo[mi]) : {})} />
        </g>
      ))}
      {pts.map((p) => (Math.hypot(p.x - p.x0, p.y - p.y0) > 4 ? (
        <g key={'l' + p.n}>
          <line x1={p.x0} y1={p.y0} x2={p.x} y2={p.y} stroke={p.c} strokeWidth="1.2" strokeOpacity="0.7" />
          <circle cx={p.x0} cy={p.y0} r="2.6" fill={p.c} stroke="#FFFFFF" strokeWidth="1" />
        </g>) : null))}
      {pts.map((p) => (
        <g key={p.n} className={'locmap-dot' + (hot === p.n ? ' hot' : '') + (hotGroup === p.g ? ' grp' : hotGroup ? ' dim' : '')} {...(() => { const t = tipFor(p.n + '. ' + p.name, [['Type', p.kind], Number.isFinite(p.mi) ? ['Distance', p.mi.toFixed(1) + ' mi'] : null, p.addr ? ['Address', p.addr] : null]); return { ...t, onPointerEnter: (e) => { t.onPointerEnter(e); if (onHot) onHot(p.n); }, onPointerLeave: () => { t.onPointerLeave(); if (onHot) onHot(null); } }; })()} style={{ cursor: 'pointer' }}>
          <circle cx={p.x} cy={p.y} r={hot === p.n ? 11 : hotGroup === p.g ? 10.4 : 8.6} fill={p.c} stroke={hot === p.n ? '#0F172A' : '#FFFFFF'} strokeWidth={hot === p.n ? 2 : 1.5} />
          <text x={p.x} y={p.y + 3.3} textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#FFFFFF">{p.n}</text>
        </g>
      ))}
      {/* Ring labels sit at the bottom of each ring, drawn last, so dots don't hide them. */}
      {drive ? null : rings.map((mi) => <text key={'t' + mi} x={cx} y={cy + mi * s + 15} textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#1E3A8A" stroke="#FFFFFF" strokeWidth="3" paintOrder="stroke">{mi === 0.5 ? '½' : mi} mi</text>)}
      {tags.map((t) => <text key={'g' + t.min} x={t.x} y={t.y - 5} textAnchor="middle" fontSize="11" fontWeight="700" fill={DRIVE_COLORS[t.min]} stroke="#FFFFFF" strokeWidth="3" paintOrder="stroke">{t.min} min</text>)}
      <g>
        <circle cx={cx} cy={cy} r="15" fill="#FFFFFF" stroke="#0F172A" strokeWidth="2" />
        <circle cx={cx} cy={cy} r="6" fill="#0F172A" />
      </g>
      <g transform={`translate(${W - 34}, 30)`} aria-hidden="true">
        <path d="M0 -14 L6 4 L0 0 L-6 4 Z" fill="#0F172A" />
        <text x="0" y="18" textAnchor="middle" fontSize="11" fontWeight="700" fill="#0F172A" stroke="#FFFFFF" strokeWidth="3" paintOrder="stroke">N</text>
      </g>
      <g transform="translate(16, 24)" aria-hidden="true">
        <line x1="0" y1="0" x2={s * bar} y2="0" stroke="#0F172A" strokeWidth="2" />
        <line x1="0" y1="-4" x2="0" y2="4" stroke="#0F172A" strokeWidth="2" />
        <line x1={s * bar} y1="-4" x2={s * bar} y2="4" stroke="#0F172A" strokeWidth="2" />
        <text x={s * bar + 8} y="4" fontSize="11" fill="#0F172A" stroke="#FFFFFF" strokeWidth="3" paintOrder="stroke">{bar === 2 ? '2 miles' : bar === 1 ? '1 mile' : '¼ mile'}</text>
      </g>
    </svg>
    </div>
    {tipEl}
    </div>
  );
}

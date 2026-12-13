// A simple, abstract sketch of each report for the home page cards: shapes, not screenshots.
const NAVY = '#2C4689', MID = '#9DAAC8', SOFT = '#DDE3EE', LINE = '#E3E7EE';
function Frame({ children }) {
  return (
    <svg viewBox="0 0 320 170" width="100%" aria-hidden="true" focusable="false" style={{ display: 'block' }}>
      <rect x="0.5" y="0.5" width="319" height="169" rx="6" fill="#FFFFFF" stroke={LINE} />
      {children}
    </svg>
  );
}
export default function ToolGlyph({ type }) {
  if (type === 'om') {
    return (
      <Frame>
        <rect x="22" y="22" width="120" height="8" rx="2" fill={NAVY} />
        {[42, 54, 66].map((y, i) => <rect key={y} x="22" y={y} width={[276, 260, 190][i]} height="6" rx="2" fill={SOFT} />)}
        {[0, 1, 2, 3].map((i) => (
          <g key={i} transform={`translate(${22 + i * 70} 92)`}>
            <rect width="62" height="56" rx="4" fill="#FFFFFF" stroke={LINE} />
            <rect x="9" y="11" width="28" height="5" rx="2" fill={SOFT} />
            <rect x="9" y="24" width={[40, 34, 38, 30][i]} height="10" rx="2" fill={i === 1 ? NAVY : MID} />
            <rect x="9" y="41" width="22" height="4" rx="2" fill={SOFT} />
          </g>
        ))}
      </Frame>
    );
  }
  if (type === 'rent_roll') {
    const C = 2 * Math.PI * 30;
    return (
      <Frame>
        <g transform="translate(70 85) rotate(-90)" fill="none" strokeWidth="14">
          <circle r="30" stroke={NAVY} strokeDasharray={`${C * 0.4} ${C}`} />
          <circle r="30" stroke={MID} strokeDasharray={`${C * 0.47} ${C}`} strokeDashoffset={-C * 0.4} />
          <circle r="30" stroke={SOFT} strokeDasharray={`${C * 0.13} ${C}`} strokeDashoffset={-C * 0.87} />
        </g>
        <path d="M140 140H300" stroke={LINE} />
        {[0, 1, 2].map((i) => (
          <g key={i} transform={`translate(${152 + i * 52} 0)`}>
            <rect y={[94, 78, 60][i]} width="16" height={[46, 62, 80][i]} rx="2" fill={NAVY} />
            <rect x="19" y={[88, 72, 52][i]} width="16" height={[52, 68, 88][i]} rx="2" fill={MID} />
          </g>
        ))}
      </Frame>
    );
  }
  const h = [46, 48, 50, 51, 52, 53, 55, 56, 30, 58, 59, 60];
  return (
    <Frame>
      <path d="M22 140H298" stroke={LINE} />
      {h.map((v, i) => (i === 8
        ? <rect key={i} x={26 + i * 23} y={140 - v * 1.6} width="14" height={v * 1.6} rx="2" fill="#FFFFFF" stroke={NAVY} strokeWidth="1.5" />
        : <rect key={i} x={26 + i * 23} y={140 - v * 1.6} width="14" height={v * 1.6} rx="2" fill={i > 8 ? NAVY : MID} />))}
    </Frame>
  );
}

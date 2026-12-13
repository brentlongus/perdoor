// A black-and-white drawing of an office door with the perdoor wordmark on the glass.
// Drawn as lines so it matches the site and needs no photo license.
const MARK = (
  <g fill="none" strokeWidth="22" strokeLinecap="round" strokeLinejoin="round">
    <g stroke="#9AA0A8"><circle cx="50" cy="50" r="39" /><path d="M11 11V130" /><path d="M112.5 50H190.5A39 39 0 1 0 181.4 75.1" /><path d="M214 89V11M214 50A39 39 0 0 1 266.3 13.4" /></g>
    <g stroke="#2B2F36"><circle cx="317" cy="50" r="39" /><path d="M356 -25V89" /><rect x="379.5" y="11" width="78" height="78" rx="12" /><rect x="481" y="11" width="78" height="78" rx="12" /><path d="M582.5 89V11M582.5 50A39 39 0 0 1 634.8 13.4" /></g>
  </g>
);
export default function MoodImage() {
  const ink = '#2B2F36', soft = '#C9CDD3', wall = '#F4F4F5';
  return (
    <svg viewBox="0 0 640 260" width="100%" role="img" aria-label="An office door with the perdoor logo on its glass" style={{ display: 'block', borderRadius: 8 }}>
      <rect width="640" height="260" fill={wall} />
      <g stroke="#E4E5E8" strokeWidth="1">{[40, 80, 120, 160, 200].map((y) => <path key={y} d={`M0 ${y}H640`} />)}</g>
      <path d="M0 226H640" stroke={ink} strokeWidth="2" />
      <rect x="0" y="226" width="640" height="34" fill="#E9EAEC" />
      <rect x="252" y="16" width="136" height="210" fill="#FFFFFF" stroke={ink} strokeWidth="2.5" />
      <rect x="262" y="26" width="116" height="200" fill="#FBFBFC" stroke={ink} strokeWidth="2" />
      <rect x="272" y="36" width="96" height="176" fill="#F0F1F3" stroke={soft} strokeWidth="1.5" />
      <g stroke="#FFFFFF" strokeWidth="6" opacity="0.9"><path d="M280 206L330 42" /><path d="M300 206L348 52" /></g>
      <rect x="272" y="98" width="96" height="24" fill="#FFFFFF" opacity="0.8" />
      <g transform="translate(281.5 103) scale(0.12)">{MARK}</g>
      <path d="M358 132V172" stroke={ink} strokeWidth="5" strokeLinecap="round" />
      <rect x="408" y="112" width="40" height="24" rx="2" fill="#FFFFFF" stroke={ink} strokeWidth="1.5" />
      <path d="M415 121H441M415 128H434" stroke={soft} strokeWidth="1.5" />
      <g stroke={ink} strokeWidth="2" fill="#FFFFFF"><path d="M150 226L156 188H192L198 226Z" /></g>
      <g stroke={ink} strokeWidth="2" fill="none" strokeLinecap="round"><path d="M174 188C172 160 158 148 146 140" /><path d="M174 188C176 156 190 142 206 136" /><path d="M174 188C174 158 170 130 176 108" /><path d="M174 188C180 166 198 160 212 162" /><path d="M174 188C166 170 148 168 136 170" /></g>
    </svg>
  );
}

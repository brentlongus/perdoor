// The perdoor wordmark, drawn as strokes. The two o's in "door" are drawn as door panels.
// `per` and `door` can take different colors (on light backgrounds: grey per, navy door).
// `dotcom` adds a smaller ".com" in the same stroke style, sitting on the same baseline.
const S = 0.5; // size of ".com" relative to the main letters
export default function Wordmark({ width = 124, per = '#FFFFFF', door = '#FFFFFF', dotcom, label }) {
  const vbW = dotcom ? 856 : 653.8;
  return (
    <svg role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : 'true'} focusable="false"
      viewBox={`-4.0 -40.0 ${vbW} 185.0`} style={{ width: dotcom ? width * vbW / 653.8 : width, height: 'auto', display: 'block' }}
      fill="none" strokeWidth="22" strokeLinecap="round" strokeLinejoin="round">
      <g stroke={per}><circle cx="50.0" cy="50" r="39" /><path d="M11.0 11V130" /><path d="M112.5 50H190.5A39 39 0 1 0 181.4 75.1" /><path d="M214.0 89V11M214.0 50A39 39 0 0 1 266.3 13.4" /></g>
      <g stroke={door}><circle cx="317.0" cy="50" r="39" /><path d="M356.0 -25V89" /><rect x="379.5" y="11" width="78" height="78" rx="12" /><rect x="481.0" y="11" width="78" height="78" rx="12" /><path d="M582.5 89V11M582.5 50A39 39 0 0 1 634.8 13.4" /></g>
      {dotcom && (
        <g stroke={dotcom} strokeWidth="26" transform={`translate(656 ${89 * (1 - S)}) scale(${S})`}>
          <path d="M11 89h0" />
          <path d="M108.6 22.4A39 39 0 1 0 108.6 77.6" />
          <circle cx="193" cy="50" r="39" />
          <path d="M272 89V11M272 40A27 27 0 0 1 326 40V89M326 40A27 27 0 0 1 380 40V89" />
        </g>
      )}
    </svg>
  );
}

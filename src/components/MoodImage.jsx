// A quiet black-and-white workspace drawing for the About box: two screens with a deal summary,
// a laptop and a notepad. Drawn as lines so it matches the site and needs no photo license.
export default function MoodImage() {
  const ink = '#2B2F36', mid = '#8A9099', soft = '#C9CDD3', fill = '#F3F4F6';
  return (
    <svg viewBox="0 0 640 250" width="100%" role="img" aria-label="A clean desk with two screens showing a deal summary, a laptop and a notepad" style={{ display: 'block', borderRadius: 8, background: '#FAFAFA' }}>
      <rect x="0" y="0" width="640" height="250" fill="#FAFAFA" />
      <path d="M0 196H640" stroke={soft} strokeWidth="1.5" />
      <g fill="#FFFFFF" stroke={ink} strokeWidth="2">
        <rect x="118" y="40" width="200" height="126" rx="6" />
        <rect x="330" y="40" width="200" height="126" rx="6" />
      </g>
      <g stroke={ink} strokeWidth="2" fill="none"><path d="M218 166V184M190 186H246" /><path d="M430 166V184M402 186H458" /></g>
      <g fill={fill} stroke="none"><rect x="132" y="54" width="172" height="10" rx="2" /><rect x="344" y="54" width="172" height="10" rx="2" /></g>
      <g fill={mid}><rect x="140" y="128" width="14" height="22" /><rect x="162" y="118" width="14" height="32" /><rect x="184" y="108" width="14" height="42" /><rect x="206" y="122" width="14" height="28" /><rect x="228" y="98" width="14" height="52" /><rect x="250" y="104" width="14" height="46" /><rect x="272" y="90" width="14" height="60" /></g>
      <path d="M140 150H292" stroke={soft} strokeWidth="1.5" />
      <g fill={soft}><rect x="132" y="74" width="80" height="6" rx="2" /><rect x="132" y="84" width="54" height="6" rx="2" /></g>
      <g stroke={soft} strokeWidth="1.5">{[80, 94, 108, 122, 136, 150].map((y) => <path key={y} d={`M344 ${y}H516`} />)}</g>
      <g fill={mid}>{[73, 87, 101, 115, 129, 143].map((y, i) => <rect key={y} x="470" y={y} width={[30, 38, 26, 34, 40, 22][i]} height="5" rx="1.5" />)}</g>
      <g fill={soft}>{[73, 87, 101, 115, 129, 143].map((y) => <rect key={y} x="350" y={y} width="62" height="5" rx="1.5" />)}</g>
      <g stroke={ink} strokeWidth="2" fill="#FFFFFF"><path d="M168 228L186 198H286L304 228Z" /></g>
      <path d="M200 212H272M196 220H276" stroke={soft} strokeWidth="1.5" />
      <g transform="rotate(-6 470 215)"><rect x="430" y="198" width="76" height="38" rx="3" fill="#FFFFFF" stroke={ink} strokeWidth="2" /><path d="M440 210H494M440 219H484M440 228H490" stroke={soft} strokeWidth="1.5" /></g>
      <path d="M520 226L566 206" stroke={ink} strokeWidth="2.5" strokeLinecap="round" />
      <g stroke={ink} strokeWidth="2" fill="#FFFFFF"><path d="M560 158H588V190Q588 196 582 196H566Q560 196 560 190Z" /><path d="M588 166Q598 166 598 174Q598 182 588 182" fill="none" /></g>
    </svg>
  );
}

// Line icons used across the site (24x24, stroke).
const S = ({ size = 18, color = 'currentColor', w = 2.2, style, children }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: '0 0 auto', ...style }}>{children}</svg>
);
export const Lock = (p) => <S {...p}><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></S>;
export const Upload = (p) => <S {...p}><path d="M12 16V4M7 9l5-5 5 5" /><path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" /></S>;
export const Scan = (p) => <S {...p}><path d="M4 7V5a1 1 0 0 1 1-1h2M17 4h2a1 1 0 0 1 1 1v2M20 17v2a1 1 0 0 1-1 1h-2M7 20H5a1 1 0 0 1-1-1v-2" /><path d="M8 12h8" /></S>;
export const Clock = (p) => <S {...p}><circle cx="12" cy="13" r="8" /><path d="M12 9v4l2.5 2.5" /><path d="M9 2h6" /></S>;
export const Check = (p) => <S w={2.8} {...p}><path d="M4 12l5 5L20 6" /></S>;
export const Arrow = (p) => <S w={2.6} {...p}><path d="M5 12h14M13 6l6 6-6 6" /></S>;
export const Back = (p) => <S w={2.6} {...p}><path d="M19 12H5M11 6l-6 6 6 6" /></S>;
export const House = (p) => <S w={1.8} {...p}><path d="M3 21h18" /><path d="M5 21V8l7-5 7 5v13" /><path d="M9 21v-6h6v6" /></S>;
export const Dollar = (p) => <S w={1.8} {...p}><path d="M12 2v20" /><path d="M17 6H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" /></S>;
export const Gift = (p) => <S w={1.8} {...p}><rect x="3" y="8" width="18" height="4" rx="1" /><path d="M12 8v13" /><path d="M19 12v8a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-8" /><path d="M7.5 8a2.5 2.5 0 0 1 0-5C10 3 12 8 12 8s2-5 4.5-5a2.5 2.5 0 0 1 0 5" /></S>;
export const Chat = (p) => <S w={1.8} {...p}><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" /></S>;
export const Close = (p) => <S w={2.4} {...p}><path d="M5 5l14 14M19 5L5 19" /></S>;
export const ShareI = (p) => <S {...p}><path d="M12 15V3M7 8l5-5 5 5" /><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" /></S>;
export const Printer = (p) => <S {...p}><path d="M6 9V3h12v6" /><rect x="3" y="9" width="18" height="8" rx="2" /><path d="M6 14h12v7H6z" /></S>;
export const Sliders = (p) => <S {...p}><path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1" /><circle cx="15" cy="6" r="2" /><circle cx="9" cy="12" r="2" /><circle cx="17" cy="18" r="2" /></S>;
export const Chevron = (p) => <S w={2.4} {...p}><path d="M6 9l6 6 6-6" /></S>;
export const Table = (p) => <S {...p}><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 10h18M3 15h18M9 4v16" /></S>;
export const FileI = (p) => <S {...p}><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><path d="M14 3v5h5" /></S>;
export const Download = (p) => <S {...p}><path d="M12 4v12M7 11l5 5 5-5" /><path d="M4 20h16" /></S>;
export const Spinner = ({ size = 22 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className="spin"><circle cx="12" cy="12" r="9" fill="none" stroke="#DCE3F0" strokeWidth="3" /><path d="M21 12a9 9 0 0 0-9-9" fill="none" stroke="#1E3A8A" strokeWidth="3" strokeLinecap="round" /></svg>
);
export const Mail = (p) => <S {...p}><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></S>;
export const Msg = (p) => <S {...p}><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1.1-4.6A8 8 0 1 1 21 12z" /></S>;
export const Hash = (p) => <S {...p}><path d="M5 9h14M5 15h14M10 4 8 20M16 4l-2 16" /></S>;
export const InI = (p) => <S {...p}><rect x="3" y="3" width="18" height="18" rx="3" /><path d="M8 10v6M8 7.5v.01M12 16v-3.5a2 2 0 0 1 4 0V16M12 10v6" /></S>;
export const LinkI = (p) => <S {...p}><path d="M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1" /><path d="M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1" /></S>;

// Take a closer look: amber magnifying glass.
export const Look = ({ size = 16, title }) => (
  <span className="look-ic" role="img" aria-label={title ? 'Take a closer look: ' + title : 'Take a closer look'} title={title ? 'Take a closer look: ' + title : 'Take a closer look'} style={{ width: size, height: size }}>
    <svg viewBox="0 0 16 16" width={size * 0.62} height={size * 0.62} aria-hidden="true"><circle cx="6.6" cy="6.6" r="4.4" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M10 10l3.6 3.6" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" /></svg>
  </span>
);

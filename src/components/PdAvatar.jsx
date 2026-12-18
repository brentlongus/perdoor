// The small "pd" tile that marks perdoor's answers in Ask.
export default function PdAvatar({ size = 26 }) {
  return (
    <span className="pd-avatar" style={{ width: size, height: size }} aria-hidden="true">
      <svg viewBox="0 0 64 64" width="100%" height="100%"><rect width="64" height="64" rx="14" fill="#1E3A8A" /><g fill="none" stroke="#FFFFFF" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round"><rect x="21" y="23" width="22" height="22" rx="4" /><path d="M21 34V54" /><path d="M43 12V34" /></g></svg>
    </span>
  );
}

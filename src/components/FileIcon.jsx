// A file-type icon: a page with a folded corner and a colored label (PDF red, Excel green, CSV teal, other gray).
const FILE_COLORS = { PDF: '#DC2626', XLS: '#16A34A', XLSX: '#16A34A', XLSM: '#16A34A', CSV: '#0F766E', DOC: '#2563EB', DOCX: '#2563EB' };
export default function FileIcon({ ext }) {
  const e = String(ext || '').toUpperCase();
  const label = e === 'XLSX' || e === 'XLSM' ? 'XLS' : e === 'DOCX' ? 'DOC' : (e || 'FILE').slice(0, 4);
  const c = FILE_COLORS[e] || '#6B7280';
  return (
    <svg width="34" height="40" viewBox="0 0 34 40" aria-hidden="true">
      <path d="M4 2h18l8 8v26a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z" fill="#FFFFFF" stroke="#CBD2DC" strokeWidth="1.5" />
      <path d="M22 2v6a2 2 0 0 0 2 2h6" fill="#EEF1F5" stroke="#CBD2DC" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M8 15h14M8 19h18M8 23h12" stroke="#E3E7ED" strokeWidth="1.6" strokeLinecap="round" />
      <rect x="0" y="26" width={label.length > 3 ? 30 : 26} height="11" rx="2.5" fill={c} />
      <text x={label.length > 3 ? 15 : 13} y="34.2" textAnchor="middle" fontFamily="Inter, system-ui, sans-serif" fontSize="7.5" fontWeight="800" fill="#FFFFFF" letterSpacing=".3">{label}</text>
    </svg>
  );
}

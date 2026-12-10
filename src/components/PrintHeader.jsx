import Wordmark from './Wordmark.jsx';
import { today } from '../lib/fmt.js';

// Shown only on paper and in saved PDFs.
export default function PrintHeader({ title }) {
  return (
    <div className="print-only" style={{ justifyContent: 'space-between', alignItems: 'center', paddingBottom: 12, marginBottom: 6, borderBottom: '2px solid #0A0A0A' }}>
      <span style={{ display: 'inline-flex', alignItems: 'flex-end', gap: 3 }}><Wordmark width={104} per="#0A0A0A" door="#0A0A0A" /><span style={{ fontSize: 13, color: '#6B7280' }}>.com</span></span>
      <span style={{ fontSize: 12, color: '#55554F' }}>{title} · {today()}</span>
    </div>
  );
}

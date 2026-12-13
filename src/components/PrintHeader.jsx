import Wordmark from './Wordmark.jsx';
import { today } from '../lib/fmt.js';

// Shown only on paper and in saved PDFs.
export default function PrintHeader({ title }) {
  return (
    <div className="print-only" style={{ justifyContent: 'space-between', alignItems: 'center', paddingBottom: 12, marginBottom: 6, borderBottom: '2px solid #0A0A0A' }}>
      <Wordmark width={98} per="#9AA3B5" door="#1E3A8A" dotcom="#9AA3B5" label="perdoor.com" />
      <span style={{ fontSize: 12, color: '#55554F' }}>{title} · {today()}</span>
    </div>
  );
}

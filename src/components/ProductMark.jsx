import Wordmark from './Wordmark.jsx';

// The company logo with the product beside it: "perdoor | Underwrite".
export const PRODUCT = 'Underwrite';
export default function ProductMark({ width = 104, per = '#111827', door = '#1E3A8A', name = '#4B5563', line = '#D5DCEB', size }) {
  const fs = size || Math.round(Number(width) * 0.16);
  return (
    <span className="pmark" aria-label={'perdoor ' + PRODUCT}>
      <Wordmark width={width} per={per} door={door} />
      <span className="pmark-sep" aria-hidden="true" style={{ background: line, height: Math.round(fs * 1.25) }} />
      <span className="pmark-name" aria-hidden="true" style={{ color: name, fontSize: fs }}>{PRODUCT}</span>
    </span>
  );
}

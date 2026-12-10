import { useRef, useState } from 'react';
import { Upload, Scan } from './icons.jsx';

const ACCEPT = 'application/pdf,.pdf,.xlsx,.xlsm,.xls,.csv';

// The big dashed upload target. Click or drop a file.
export default function DropZone({ onFile, title = 'Drop an OM, rent roll or T12', chip = 'No need to say which. We work it out.', compact = false }) {
  const [over, setOver] = useState(false);
  const input = useRef(null);
  const pick = (f) => { if (f) onFile(f); if (input.current) input.current.value = ''; };
  return (
    <label className={'drop' + (over ? ' is-over' : '') + (compact ? ' compact' : '')}
      onDragOver={(e) => { e.preventDefault(); setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); pick(e.dataTransfer.files && e.dataTransfer.files[0]); }}>
      <input ref={input} type="file" accept={ACCEPT} onChange={(e) => pick(e.target.files && e.target.files[0])} />
      <span className="icon-tile"><Upload size={30} color="#1E3A8A" w={2} /></span>
      <strong className="title">{title}</strong>
      <span className="sub">or click to choose a file</span>
      {chip ? <span className="chip"><Scan size={16} color="#1E3A8A" />{chip}</span> : null}
      <span className="cta">Choose a file</span>
      <span className="fine"><strong>Free</strong> · PDF, Excel or CSV</span>
    </label>
  );
}

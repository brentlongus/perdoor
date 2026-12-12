import { useRef, useState } from 'react';
import { Upload, Scan } from './icons.jsx';

const ACCEPT = 'application/pdf,.pdf,.xlsx,.xlsm,.xls,.csv';

// The big dashed upload target. Click or drop a file.
export default function DropZone({ onFile, title = 'Drop your deal file here', chip = 'types', compact = false }) {
  const [over, setOver] = useState(false);
  const input = useRef(null);
  const pick = (f) => { if (f) onFile(f); if (input.current) input.current.value = ''; };
  return (
    <label className={'drop' + (over ? ' is-over' : '') + (compact ? ' compact' : '')}
      onDragOver={(e) => { e.preventDefault(); setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); pick(e.dataTransfer.files && e.dataTransfer.files[0]); }}>
      <input ref={input} type="file" accept={ACCEPT} onChange={(e) => pick(e.target.files && e.target.files[0])} />
      <span className="dz-icon" aria-hidden="true"><Upload size={28} color="#FFFFFF" w={2.2} /></span>
      <strong className="title">{over ? 'Drop it here' : title}</strong>
      {chip === 'types'
        ? <span className="dz-types"><em>OM</em><em>Rent roll</em><em>T12</em><small>Detected automatically</small></span>
        : chip ? <span className="chip"><Scan size={16} color="#1E3A8A" />{chip}</span> : null}
      <span className="dz-actions"><span className="cta"><Upload size={17} color="#FFFFFF" w={2.2} />Choose a file</span><span className="dz-or">or drag it in</span></span>
      {compact ? <span className="fine">PDF, Excel or CSV, up to 150 MB</span> : null}
    </label>
  );
}

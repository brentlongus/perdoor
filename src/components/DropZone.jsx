import { useRef, useState } from 'react';
import { Upload } from './icons.jsx';

const ACCEPT = 'application/pdf,.pdf,.xlsx,.xlsm,.xls,.csv';

// The big dashed upload target. Click or drop a file.
export default function DropZone({ onFile, onFiles, title = 'Drop your deal file here', chip = 'types', compact = false }) {
  const [over, setOver] = useState(false);
  const input = useRef(null);
  // With onFiles, several files can be dropped or picked at once (a whole deal, up to 4).
  const pick = (list) => {
    const fs = Array.from(list || []).filter(Boolean);
    if (onFiles && fs.length > 1) onFiles(fs.slice(0, 4)); else if (fs[0]) onFile(fs[0]);
    if (input.current) input.current.value = '';
  };
  return (
    <label className={'drop' + (over ? ' is-over' : '') + (compact ? ' compact' : '')}
      onDragOver={(e) => { e.preventDefault(); setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); pick(e.dataTransfer.files); }}>
      <input ref={input} type="file" accept={ACCEPT} multiple={!!onFiles} onChange={(e) => pick(e.target.files)} />
      <strong className="title">{over ? 'Drop it here' : title}</strong>
      <span className="dz-sub">{chip === 'types' ? 'OM, rent roll or T12 · PDF, Excel or CSV' : chip}</span>
      <span className="cta"><Upload size={17} color="#FFFFFF" w={2.2} />{onFiles ? 'Choose files' : 'Choose a file'}</span>
    </label>
  );
}

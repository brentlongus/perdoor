import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Chevron, FileI, Table, Printer } from './icons.jsx';
import { track } from '../lib/track.js';
import { PD_TILE } from '../xray/pdf.js';

// One Download button with a short menu: PDF report, Spreadsheet (CSV), Print.
export default function DownloadMenu({ onPdf, onXlsx, onPrint, printNote, busy, making, compact }) {
  const showMaking = making === undefined ? busy : making;
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const off = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', off); document.addEventListener('touchstart', off); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', off); document.removeEventListener('touchstart', off); document.removeEventListener('keydown', esc); };
  }, [open]);
  const pick = (fn) => () => { setOpen(false); fn(); };
  return (
    <div ref={box} className="dl" style={{ position: 'relative', display: 'inline-flex' }}>
      <button type="button" className="btn btn-ghost tool-btn" aria-haspopup="menu" aria-label="Download" aria-expanded={open} onClick={() => setOpen((o) => !o)} disabled={busy}>
        <Download size={17} /><span className="tool-lab">{busy ? 'Making PDF…' : 'Download or print'}</span><Chevron size={14} />
      </button>
      {open ? (
        <div role="menu" className="dl-menu">
          <button type="button" role="menuitem" onClick={() => { track('download_pdf'); pick(onPdf)(); }}><FileI size={17} /><span><strong>PDF report</strong><small>The full summary, ready to send</small></span></button>
          {onXlsx ? <button type="button" role="menuitem" onClick={() => { track('download_xlsx'); pick(onXlsx)(); }}><Table size={17} /><span><strong>Excel spreadsheet</strong><small>Formatted .xlsx, opens in Excel or Sheets</small></span></button> : null}
          <hr />
          {onPrint ? <button type="button" role="menuitem" onClick={() => { track('print'); pick(onPrint)(); }}><Printer size={17} /><span><strong>Print</strong><small>{printNote || 'Straight to your printer'}</small></span></button> : null}
        </div>
      ) : null}
      {showMaking ? createPortal((
        <div className="pdf-making no-print" role="status" aria-live="polite">
          <span className="pdf-making-tile" aria-hidden="true"><span dangerouslySetInnerHTML={{ __html: PD_TILE }} /><span className="scan" /></span>
          <span><strong>Making your PDF</strong><small>This takes a few seconds.</small></span>
          <span className="pdf-making-bar" aria-hidden="true"><i /></span>
        </div>
      ), document.body) : null}
    </div>
  );
}

import { useState } from 'react';
import { useAccount } from '../lib/account.js';
import { linkProps } from '../lib/router.js';

// "Prepared by / for" on a report: a small link to add names, the line itself once set (with Edit),
// and two short fields while editing. Names show on the page, the PDF, the Excel file and the share link.
export default function PreparedEdit({ by, forWho, onChange }) {
  const { account } = useAccount();
  const [open, setOpen] = useState(false);
  const [b, setB] = useState(by || '');
  const [f, setF] = useState(forWho || '');
  const line = [forWho ? 'Prepared for ' + forWho : '', by ? 'Prepared by ' + by : ''].filter(Boolean).join(' · ');
  const start = () => { setB(by || ''); setF(forWho || ''); setOpen(true); };
  const done = (e) => { if (e) e.preventDefault(); onChange({ by: b.trim().slice(0, 80), forWho: f.trim().slice(0, 80) }); setOpen(false); };
  if (open) {
    return (
      <form className="prep-edit no-print" onSubmit={done} aria-label="Prepared by and for">
        <input className="field" autoFocus value={b} onChange={(e) => setB(e.target.value)} placeholder="Prepared by (your name)" aria-label="Prepared by" maxLength={80} />
        <input className="field" value={f} onChange={(e) => setF(e.target.value)} placeholder="Prepared for (optional)" aria-label="Prepared for" maxLength={80} />
        <button type="submit" className="btn btn-primary">Done</button>
        {account ? <a className="prep-def" {...linkProps('/account#report-defaults')}>Change defaults</a> : null}
      </form>
    );
  }
  return (
    <span className="prep-line">
      {line ? <strong>{line}</strong> : null}
      <button type="button" className="textlink prep-go no-print" onClick={start}>{line ? 'Edit' : '+ Add your name'}</button>
    </span>
  );
}

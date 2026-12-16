import { useMemo, useState } from 'react';
import { usd, pct } from '../lib/fmt.js';
import { buildT12 } from './metrics.js';

// Value at a range of cap rates, for each income basis the file supports.
export function capGridRows(data, range) {
  const lo = Math.max(1, Math.min(range.lo, range.hi)), hi = Math.min(20, Math.max(range.lo, range.hi));
  const step = range.step > 0 ? range.step : 0.25;
  const caps = [];
  for (let c = lo; c <= hi + 1e-9 && caps.length < 25; c += step) caps.push(+c.toFixed(3));
  const bases = [['t12', 'T12'], ['t3', 'T3'], ['t1', 'T1']];
  const views = bases.map(([b, l]) => ({ l, v: buildT12(data, b) }));
  const cols = views[0].v.canAnn ? views : [views[0]];
  const units = views[0].v.units;
  return { caps, cols: cols.map((c) => ({ label: c.l, noi: c.v.noi })), units };
}

// The cap-rate range inputs, tucked behind a "Change range" link so the table leads.
export function RangeCtl({ range, onRange, num }) {
  const [open, setOpen] = useState(false);
  const f = (v) => (+v).toFixed(v % 0.25 ? 3 : 2).replace(/0$/, '');
  const stepS = (s) => s.toFixed(s < 0.25 && s !== 0.1 ? 3 : 2);
  if (!open) return <p className="range-note no-print">{f(Math.min(range.lo, range.hi))}% to {f(Math.max(range.lo, range.hi))}% in {stepS(range.step)}% steps · <button type="button" className="textlink" onClick={() => setOpen(true)}>Change range</button></p>;
  return (
    <div className="capg-ctl no-print">
      <label><span>Cap rate from</span><span className="uw-in"><input inputMode="decimal" value={range.loS ?? range.lo} onChange={(e) => onRange({ ...range, loS: e.target.value, lo: num(e.target.value) || range.lo })} /><em>%</em></span></label>
      <label><span>To</span><span className="uw-in"><input inputMode="decimal" value={range.hiS ?? range.hi} onChange={(e) => onRange({ ...range, hiS: e.target.value, hi: num(e.target.value) || range.hi })} /><em>%</em></span></label>
      <label><span>Step</span><select className="field" value={range.step} onChange={(e) => onRange({ ...range, step: num(e.target.value) })}>{[0.1, 0.125, 0.25, 0.5, 1].map((x) => <option key={x} value={x}>{stepS(x)}%</option>)}</select></label>
      <button type="button" className="textlink" onClick={() => setOpen(false)}>Done</button>
    </div>
  );
}

export const capCsv = (g) => [['Value at cap rate'], ['Cap rate', ...g.cols.map((c) => c.label + ' NOI ' + usd(c.noi))], ...g.caps.map((c) => [pct(c, 2), ...g.cols.map((x) => Math.round(x.noi / (c / 100)))])];

export default function CapGrid({ data, range, onRange, onClose }) {
  const g = useMemo(() => capGridRows(data, range), [data, range]);
  const set = (k, v) => onRange({ ...range, [k]: v });
  const num = (s) => { const n = parseFloat(s); return isFinite(n) ? n : 0; };
  return (
    <section className="capg" aria-label="Value at a range of cap rates">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12, flexWrap: 'wrap' }}>
        <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700, letterSpacing: '-0.02em', color: 'var(--ink2)' }}>Value at a range of cap rates</h2>
        {onClose ? <button type="button" className="textlink no-print" style={{ fontSize: 13, minHeight: 32, color: 'var(--muted)' }} onClick={onClose}>Close</button> : null}
      </div>
      <RangeCtl range={range} onRange={onRange} num={num} />
      <div tabIndex={0} role="region" aria-label="Value at cap rate table" style={{ overflowX: 'auto', border: '1px solid var(--line)', borderRadius: 8 }}>
        <table className="capg-t">
          <thead><tr><th>Cap rate</th>{g.cols.map((c) => <th key={c.label}>{c.label}<small>NOI {usd(c.noi)}</small></th>)}</tr></thead>
          <tbody>
            {g.caps.map((c) => (
              <tr key={c}>
                <td>{pct(c, 2)}</td>
                {g.cols.map((x) => <td key={x.label}><strong>{usd(x.noi / (c / 100))}</strong>{g.units ? <small>{usd(x.noi / (c / 100) / g.units)} / door</small> : null}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p style={{ margin: 0, fontSize: 13, color: 'var(--muted2)' }}>Value = NOI ÷ cap rate. {g.cols.length > 1 ? 'The shorter periods annualize recent income; expenses use the full 12 months.' : ''}</p>
    </section>
  );
}

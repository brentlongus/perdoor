import { useMemo } from 'react';
import { ok, usd, pct, signed, num, withCommas } from '../lib/fmt.js';
import { buildT12 } from './metrics.js';

// "Your underwriting" for a T12: start from the T12 line items, change any of them (plus reserves),
// and see the value of your NOI next to the reported NOI across a range of cap rates.
export const t12UwDefaults = () => ({ start: 't12', vals: {}, res: '250' });

// Keeps a leading minus (credit loss and concessions are negative income lines).
const wc = (v) => { const t = String(v == null ? '' : v); return t === '-' ? '-' : (t.startsWith('-') ? '-' : '') + withCommas(t); };

const START = [['t12', 'T12'], ['t3', 'T3'], ['t1', 'T1']];

export function t12UwCalc(data, a, range) {
  const base = buildT12(data, a.start || 't12');
  const units = base.units || null;
  const rows = (base.uwLines || []).map((l, i) => {
    const typed = a.vals && a.vals[i] != null && a.vals[i] !== '' && a.vals[i] !== '-';
    const yours = typed ? num(a.vals[i]) : l.total;
    return { ...l, i, yours, changed: typed && Math.round(yours) !== Math.round(l.total) };
  });
  const inc = rows.filter((r) => r.section === 'income');
  const exp = rows.filter((r) => r.section !== 'income');
  const sum = (xs, k) => xs.reduce((s, r) => s + (Number(r[k]) || 0), 0);
  const resDoor = num(a.res);
  const reserves = units ? resDoor * units : resDoor; // no unit count: the box is the annual amount
  const egi0 = sum(inc, 'total'), egi = sum(inc, 'yours');
  const opex0 = sum(exp, 'total'), opex = sum(exp, 'yours') + reserves;
  const noi0 = egi0 - opex0, noi = egi - opex;
  const lo = Math.max(1, Math.min(range.lo, range.hi)), hi = Math.min(20, Math.max(range.lo, range.hi));
  const step = range.step > 0 ? range.step : 0.25;
  const caps = [];
  for (let c = lo; c <= hi + 1e-9 && caps.length < 25; c += step) caps.push(+c.toFixed(3));
  return { base, units, inc, exp, egi0, egi, opex0, opex, noi0, noi, reserves, resDoor, caps, startLabel: (START.find((s) => s[0] === (a.start || 't12')) || START[0])[1] };
}

export function t12UwCsv(data, a, range) {
  const x = t12UwCalc(data, a, range);
  const line = (r) => [r.name, Math.round(r.total), Math.round(r.yours)];
  return [['Your underwriting', 'Reported (' + x.startLabel + ')', 'Yours'],
    ...x.inc.map(line), ['Effective gross income', Math.round(x.egi0), Math.round(x.egi)],
    ...x.exp.map(line), ['Replacement reserves', 0, Math.round(x.reserves)], ['Total operating expenses', Math.round(x.opex0), Math.round(x.opex)],
    ['Net operating income', Math.round(x.noi0), Math.round(x.noi)], [],
    ['Cap rate', 'Value at reported NOI', 'Value at your NOI'], ...x.caps.map((c) => [pct(c, 2), Math.round(x.noi0 / (c / 100)), Math.round(x.noi / (c / 100))])];
}

export const t12UwXlsx = (data, a, range) => {
  const x = t12UwCalc(data, a, range);
  return { startLabel: x.startLabel, units: x.units, resDoor: x.resDoor, caps: x.caps,
    inc: x.inc.map((r) => ({ name: r.name, t: Math.round(r.total), y: Math.round(r.yours) })),
    exp: x.exp.map((r) => ({ name: r.name, t: Math.round(r.total), y: Math.round(r.yours) })) };
};

export default function T12Underwrite({ data, canAnn, value, onChange, range, onRange, onClose }) {
  const x = useMemo(() => t12UwCalc(data, value, range), [data, value, range]);
  const setVal = (i, v) => onChange({ ...value, vals: { ...value.vals, [i]: v.replace(/[^0-9.-]/g, '').replace(/(?!^)-/g, '') } });
  const door = (v) => (x.units ? usd(v / x.units) : '');
  const chg = (a, b) => (ok(a) && ok(b) && Math.abs(b) > 0 && Math.round(a) !== Math.round(b) ? signed((a / b - 1) * 100) + '%' : '');
  const numIn = (s) => { const n = parseFloat(s); return isFinite(n) ? n : 0; };
  const mid = x.caps.length ? x.caps[Math.floor((x.caps.length - 1) / 2)] : null;
  const row = (r) => (
    <tr key={r.i} className={r.changed ? 'chg' : ''}>
      <th scope="row">{r.name}</th>
      <td>{usd(r.total)}</td>
      <td className="in"><span className="uw-in"><em>$</em><input inputMode="decimal" aria-label={'Your ' + r.name} value={value.vals[r.i] != null ? wc(value.vals[r.i]) : wc(String(Math.round(r.total)))} onChange={(e) => setVal(r.i, e.target.value)} /></span></td>
      <td>{door(r.yours)}</td>
      <td className="d">{chg(r.yours, r.total)}</td>
    </tr>
  );
  const sub = (label, a, b, cls) => <tr className={cls}><th scope="row">{label}</th><td>{usd(a)}</td><td className="tot">{usd(b)}</td><td>{door(b)}</td><td className="d">{chg(b, a)}</td></tr>;
  return (
    <section className="t12uw" aria-label="Your underwriting">
      <div className="t12uw-head">
        <h2>Your underwriting</h2>
        <span className="no-print">
          <button type="button" className="textlink" onClick={() => onChange({ ...value, vals: {}, res: '250' })}>Reset</button>
          {onClose ? <button type="button" className="textlink t12uw-close" onClick={onClose}>Close</button> : null}
        </span>
      </div>
      <p className="t12uw-lead">Starts from the T12. Change any line, add reserves, and see what your NOI is worth across a range of cap rates.</p>
      <div className="t12uw-ctl no-print">
        {canAnn ? (
          <label><span>Income starts from</span>
            <span className="t12uw-seg" role="group" aria-label="Income starts from">
              {START.map(([k, l]) => <button key={k} type="button" aria-pressed={(value.start || 't12') === k} className={(value.start || 't12') === k ? 'on' : ''} onClick={() => onChange({ ...value, start: k, vals: {} })}>{l}</button>)}
            </span>
          </label>
        ) : null}
        <label><span>Reserves {x.units ? 'per door / yr' : 'per year'}</span><span className="uw-in"><em>$</em><input inputMode="decimal" value={withCommas(value.res)} onChange={(e) => onChange({ ...value, res: e.target.value.replace(/[^0-9.]/g, '') })} /></span></label>
      </div>
      <div tabIndex={0} role="region" aria-label="Underwriting line items" className="t12uw-wrap">
        <table className="t12uw-t">
          <thead><tr><th>Line item</th><th>{x.startLabel === 'T12' ? 'T12' : x.startLabel + ' annualized'}</th><th>Yours</th><th>Per door</th><th>Change</th></tr></thead>
          <tbody>
            {x.inc.map(row)}
            {sub('Effective gross income', x.egi0, x.egi, 'sub')}
            {x.exp.map(row)}
            <tr><th scope="row">Replacement reserves</th><td>—</td><td className="tot">{usd(x.reserves)}</td><td>{door(x.reserves)}</td><td className="d" /></tr>
            {sub('Total operating expenses', x.opex0, x.opex, 'sub')}
            {sub('Net operating income', x.noi0, x.noi, 'noi')}
          </tbody>
        </table>
      </div>
      <div className="uw-out">
        <div><span>Your NOI</span><strong>{usd(x.noi)}</strong><small>{chg(x.noi, x.noi0) ? chg(x.noi, x.noi0) + ' vs. reported' : 'same as reported'}{x.units ? ' · ' + door(x.noi) + ' per door' : ''}</small></div>
        <div><span>Expense ratio</span><strong>{x.egi ? pct(x.opex / x.egi * 100) : '—'}</strong><small>{x.egi0 ? pct(x.opex0 / x.egi0 * 100) + ' reported' : ''}</small></div>
        <div><span>Value at {mid ? pct(mid, 2) : '—'} cap</span><strong>{mid ? usd(x.noi / (mid / 100)) : '—'}</strong><small>{mid && x.units ? usd(x.noi / (mid / 100) / x.units) + ' per door' : ''}</small></div>
      </div>
      <div className="capg-ctl no-print">
        <label><span>Cap rate from</span><span className="uw-in"><input inputMode="decimal" value={range.loS ?? range.lo} onChange={(e) => onRange({ ...range, loS: e.target.value, lo: numIn(e.target.value) || range.lo })} /><em>%</em></span></label>
        <label><span>To</span><span className="uw-in"><input inputMode="decimal" value={range.hiS ?? range.hi} onChange={(e) => onRange({ ...range, hiS: e.target.value, hi: numIn(e.target.value) || range.hi })} /><em>%</em></span></label>
        <label><span>Step</span><select className="field" value={range.step} onChange={(e) => onRange({ ...range, step: numIn(e.target.value) })}>{[0.1, 0.125, 0.25, 0.5, 1].map((s) => <option key={s} value={s}>{s.toFixed(s < 0.25 && s !== 0.1 ? 3 : 2)}%</option>)}</select></label>
      </div>
      <div tabIndex={0} role="region" aria-label="Value at cap rate table" className="t12uw-wrap">
        <table className="capg-t">
          <thead><tr><th>Cap rate</th><th>At reported NOI<small>{usd(x.noi0)}</small></th><th className="yours">At your NOI<small>{usd(x.noi)}</small></th></tr></thead>
          <tbody>
            {x.caps.map((c) => (
              <tr key={c} className={c === mid ? 'mid' : ''}>
                <td>{pct(c, 2)}</td>
                <td>{usd(x.noi0 / (c / 100))}{x.units ? <small>{usd(x.noi0 / (c / 100) / x.units)} / door</small> : null}</td>
                <td className="yours"><strong>{usd(x.noi / (c / 100))}</strong>{x.units ? <small>{usd(x.noi / (c / 100) / x.units)} / door</small> : null}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="t12uw-foot">Value = NOI ÷ cap rate. {x.startLabel !== 'T12' ? 'Income is annualized from the ' + x.startLabel + '; expenses start from the full 12 months.' : ''}</p>
    </section>
  );
}

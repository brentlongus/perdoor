import { useMemo, useState } from 'react';
import { ok, usd, pct, signed, num, withCommas } from '../lib/fmt.js';
import { buildT12 } from './metrics.js';

// "Your underwriting" for a T12: start from the T12 line items, change any of them (plus reserves),
// and see the value of your NOI next to the reported NOI across a range of cap rates.
export const t12UwDefaults = () => ({ start: 't12', vals: {}, res: '250', adj: '0' });

// Keeps a leading minus (credit loss and concessions are negative income lines).
const wc = (v) => { const t = String(v == null ? '' : v); return t === '-' ? '-' : (t.startsWith('-') ? '-' : '') + withCommas(t); };

const START = [['t12', 'T12'], ['t3', 'T3'], ['t1', 'T1']];

// Income deductions are underwritten as a % of gross potential rent, the way most people think about them.
const DED = [['loss_to_lease', 'Loss to lease'], ['vacancy', 'Vacancy'], ['concessions', 'Concessions'], ['bad_debt', 'Credit loss']];
const typedIn = (a, k) => a.vals && a.vals[k] != null && a.vals[k] !== '' && a.vals[k] !== '-';

export function t12UwCalc(data, a, range) {
  const base = buildT12(data, a.start || 't12');
  const units = base.units || null;
  const all = (base.uwLines || []).map((l, i) => ({ ...l, key: String(i) }));
  const money = (l) => {
    const yours = typedIn(a, l.key) ? num(a.vals[l.key]) : l.total;
    return { ...l, yours, changed: typedIn(a, l.key) && Math.round(yours) !== Math.round(l.total) };
  };
  const incAll = all.filter((l) => l.section === 'income');
  const gprLines = incAll.filter((l) => l.kind === 'gpr').map(money);
  const gpr0 = gprLines.reduce((s, l) => s + l.total, 0), gpr = gprLines.reduce((s, l) => s + l.yours, 0);
  let inc;
  if (gpr0 > 0) {
    const dedKinds = DED.map((d) => d[0]);
    const ded = DED.map(([k, label]) => {
      const m = incAll.filter((l) => l.kind === k);
      const total = m.reduce((s, l) => s + l.total, 0);
      const key = 'p:' + k;
      const p0 = -total / gpr0 * 100;
      const p = typedIn(a, key) ? num(a.vals[key]) : p0;
      return { key, kind: k, name: label, section: 'income', total, pct: true, p0, p, yours: -p / 100 * gpr, changed: typedIn(a, key) && Math.abs(p - p0) > 0.005 };
    });
    const rest = incAll.filter((l) => l.kind !== 'gpr' && !dedKinds.includes(l.kind)).map(money);
    inc = [...gprLines, ...ded, ...rest];
  } else {
    // No gross potential rent to take a % of: deductions stay in dollars, and a concessions line is always there.
    inc = incAll.map(money);
    if (!inc.some((l) => l.kind === 'concessions')) inc.splice(Math.min(1, inc.length), 0, money({ key: 'c:concessions', kind: 'concessions', name: 'Concessions', section: 'income', total: 0 }));
  }
  // Other income gets a monthly reference line (annual ÷ 12, and per door).
  inc = inc.map((l) => ({ ...l, monthly: l.kind === 'other_income' || (!l.pct && l.kind !== 'gpr' && l.total >= 0 && !['loss_to_lease', 'vacancy', 'concessions', 'bad_debt'].includes(l.kind)) }));
  const exp = all.filter((l) => l.section !== 'income').map(money);
  const sum = (xs, k) => xs.reduce((s, r) => s + (Number(r[k]) || 0), 0);
  const resDoor = num(a.res);
  const reserves = units ? resDoor * units : resDoor; // no unit count: the box is the annual amount
  // Expense adjustment per door per year: a minus is a saving ("we can save $1,000 a door"), a plus adds cost.
  const adjDoor = num(a.adj);
  const adjust = units ? adjDoor * units : adjDoor;
  const egi0 = sum(inc, 'total'), egi = sum(inc, 'yours');
  const opex0 = sum(exp, 'total'), opex = sum(exp, 'yours') + reserves + adjust;
  const noi0 = egi0 - opex0, noi = egi - opex;
  const lo = Math.max(1, Math.min(range.lo, range.hi)), hi = Math.min(20, Math.max(range.lo, range.hi));
  const step = range.step > 0 ? range.step : 0.25;
  const caps = [];
  for (let c = lo; c <= hi + 1e-9 && caps.length < 25; c += step) caps.push(+c.toFixed(3));
  return { base, units, inc, exp, egi0, egi, opex0, opex, noi0, noi, reserves, resDoor, adjust, adjDoor, caps, startLabel: (START.find((s) => s[0] === (a.start || 't12')) || START[0])[1] };
}

export function t12UwCsv(data, a, range) {
  const x = t12UwCalc(data, a, range);
  const line = (r) => [r.name + (r.pct ? ' (' + r.p.toFixed(1) + '% of GPR)' : ''), Math.round(r.total), Math.round(r.yours)];
  return [['Your underwriting', 'Reported (' + x.startLabel + ')', 'Yours'],
    ...x.inc.map(line), ['Effective gross income', Math.round(x.egi0), Math.round(x.egi)],
    ...x.exp.map(line), ['Replacement reserves', 0, Math.round(x.reserves)], ['Expense adjustment', 0, Math.round(x.adjust)], ['Total operating expenses', Math.round(x.opex0), Math.round(x.opex)],
    ['Net operating income', Math.round(x.noi0), Math.round(x.noi)], [],
    ['Cap rate', 'Value at reported NOI', 'Value at your NOI'], ...x.caps.map((c) => [pct(c, 2), Math.round(x.noi0 / (c / 100)), Math.round(x.noi / (c / 100))])];
}

export const t12UwXlsx = (data, a, range) => {
  const x = t12UwCalc(data, a, range);
  return { startLabel: x.startLabel, units: x.units, resDoor: x.resDoor, adjDoor: x.adjDoor, caps: x.caps,
    inc: x.inc.map((r) => ({ name: r.name, t: Math.round(r.total), y: Math.round(r.yours), gpr: r.kind === 'gpr', p: r.pct ? r.p / 100 : null, mo: !!r.monthly })),
    exp: x.exp.map((r) => ({ name: r.name, t: Math.round(r.total), y: Math.round(r.yours) })), pctRows: x.inc.some((r) => r.pct) };
};

export default function T12Underwrite({ onCopy, copyDefault, copyBusy, savedNote, saving, data, canAnn, value, onChange, range, onRange, onClose }) {
  const x = useMemo(() => t12UwCalc(data, value, range), [data, value, range]);
  // "Save as a copy": a named case (Downside, Lender view…) that starts from these numbers.
  const [copying, setCopying] = useState(null); // null, or the name being typed
  const [copied, setCopied] = useState('');
  const doCopy = () => { const nm = (copying || '').trim() || copyDefault; if (onCopy && onCopy(nm)) { setCopied(nm); setCopying(null); setTimeout(() => setCopied(''), 6000); } };
  const setVal = (k, v) => onChange({ ...value, vals: { ...value.vals, [k]: v.replace(/[^0-9.-]/g, '').replace(/(?!^)-/g, '') } });
  const setPct = (k, v) => onChange({ ...value, vals: { ...value.vals, [k]: v.replace(/[^0-9.]/g, '') } });
  const door = (v) => (x.units ? usd(v / x.units) : '');
  const mo = (v) => usd(v / 12) + ' / mo' + (x.units ? ' · ' + usd(v / 12 / x.units) + ' / door' : '');
  const chg = (a, b) => (ok(a) && ok(b) && Math.abs(b) > 0 && Math.round(a) !== Math.round(b) ? signed((a / b - 1) * 100) + '%' : '');
  const numIn = (s) => { const n = parseFloat(s); return isFinite(n) ? n : 0; };
  const mid = x.caps.length ? x.caps[Math.floor((x.caps.length - 1) / 2)] : null;
  const row = (r) => (
    <tr key={r.key} className={(r.changed ? 'chg' : '') + (r.pct ? ' pctrow' : '')}>
      <th scope="row">{r.name}</th>
      <td>{r.total ? usd(r.total) : '—'}{r.pct && r.total ? <small>{pct(r.p0, 1)} of GPR</small> : null}{r.monthly && r.total ? <small>{mo(r.total)}</small> : null}</td>
      <td className="in">
        {r.pct ? (
          <><span className="uw-in"><input inputMode="decimal" aria-label={'Your ' + r.name + ', % of gross potential rent'} value={value.vals[r.key] != null ? value.vals[r.key] : r.p0.toFixed(1)} onChange={(e) => setPct(r.key, e.target.value)} /><em>%</em></span><small className="uw-eq">{usd(r.yours)}</small></>
        ) : (
          <><span className="uw-in"><em>$</em><input inputMode="decimal" aria-label={'Your ' + r.name} value={value.vals[r.key] != null ? wc(value.vals[r.key]) : wc(String(Math.round(r.total)))} onChange={(e) => setVal(r.key, e.target.value)} /></span>{r.monthly ? <small className="uw-eq">{mo(r.yours)}</small> : null}</>
        )}
      </td>
      <td>{door(r.yours)}</td>
      <td className="d">{r.pct ? (r.changed ? signed(r.p - r.p0, 1) + ' pts' : '') : chg(r.yours, r.total)}</td>
    </tr>
  );
  const sub = (label, a, b, cls) => <tr className={cls}><th scope="row">{label}</th><td>{usd(a)}</td><td className="tot">{usd(b)}</td><td>{door(b)}</td><td className="d">{chg(b, a)}</td></tr>;
  return (
    <section className="t12uw" aria-label="Your underwriting">
      <div className="t12uw-head">
        <h2>Your underwriting</h2>
        {savedNote ? <span className={'uw-saved no-print' + (saving ? ' busy' : '')} aria-live="polite">{savedNote}</span> : null}
        <span className="no-print">
          {onCopy ? <button type="button" className="textlink" disabled={copyBusy} onClick={() => setCopying(copyDefault)}>Save as a copy</button> : null}
          <button type="button" className="textlink" onClick={() => onChange({ ...value, vals: {}, res: '250', adj: '0' })}>Reset</button>
          {onClose ? <button type="button" className="textlink t12uw-close" onClick={onClose}>Close</button> : null}
        </span>
      </div>
      {copying !== null ? (
        <form className="t12uw-copy no-print" onSubmit={(e) => { e.preventDefault(); doCopy(); }}>
          <label><span>Name this case</span><input className="field" autoFocus maxLength={40} value={copying} onChange={(e) => setCopying(e.target.value)} onFocus={(e) => e.target.select()} placeholder="Downside" /></label>
          <button type="submit" className="btn btn-primary" disabled={copyBusy}>Save copy</button>
          <button type="button" className="textlink" onClick={() => setCopying(null)}>Cancel</button>
          <small>Starts from the numbers below. Your current case stays as it is.</small>
        </form>
      ) : null}
      {copied ? <p className="t12uw-copied no-print" role="status">Saved as <strong>{copied}</strong>. Changes now go to this copy. Switch cases at the top of the report.</p> : null}
      <p className="t12uw-lead">Starts from the T12. Change any line, set reserves and an expense adjustment, and see what your NOI is worth across a range of cap rates. Loss to lease, vacancy, concessions and credit loss are set as a % of gross potential rent.</p>
      <div className="t12uw-ctl no-print">
        {canAnn ? (
          <label><span>Income starts from</span>
            <span className="t12uw-seg" role="group" aria-label="Income starts from">
              {START.map(([k, l]) => <button key={k} type="button" aria-pressed={(value.start || 't12') === k} className={(value.start || 't12') === k ? 'on' : ''} onClick={() => onChange({ ...value, start: k, vals: {} })}>{l}</button>)}
            </span>
          </label>
        ) : null}
      </div>
      <div tabIndex={0} role="region" aria-label="Underwriting line items" className="t12uw-wrap">
        <table className="t12uw-t">
          <thead><tr><th>Line item</th><th>{x.startLabel === 'T12' ? 'T12' : x.startLabel + ' annualized'}</th><th>Yours</th><th>Per door</th><th>Change</th></tr></thead>
          <tbody>
            {x.inc.map(row)}
            {sub('Effective gross income', x.egi0, x.egi, 'sub')}
            {x.exp.map(row)}
            <tr className="perdoor"><th scope="row">Replacement reserves<small>{x.units ? 'per door / yr' : 'per year'}</small></th><td>—</td><td className="in"><span className="uw-in"><em>$</em><input inputMode="decimal" aria-label={'Replacement reserves ' + (x.units ? 'per door per year' : 'per year')} value={withCommas(value.res)} onChange={(e) => onChange({ ...value, res: e.target.value.replace(/[^0-9.]/g, '') })} /></span><small className="uw-eq">{usd(x.reserves)} / yr</small></td><td>{door(x.reserves)}</td><td className="d" /></tr>
            <tr className={'perdoor' + (x.adjust ? ' chg' : '')}><th scope="row">Expense adjustment<small>{x.units ? 'per door / yr · minus = savings' : 'per year · minus = savings'}</small></th><td>—</td><td className="in"><span className="uw-in"><em>$</em><input inputMode="decimal" aria-label={'Expense adjustment ' + (x.units ? 'per door per year' : 'per year') + ', minus for savings'} value={wc(value.adj ?? '0')} onChange={(e) => onChange({ ...value, adj: e.target.value.replace(/[^0-9.-]/g, '').replace(/(?!^)-/g, '') })} /></span><small className="uw-eq">{usd(x.adjust)} / yr</small></td><td>{door(x.adjust)}</td><td className="d" /></tr>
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

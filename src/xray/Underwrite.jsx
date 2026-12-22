import { ok, usd, pct, signed, num, withCommas } from '../lib/fmt.js';

// "Your underwriting" for an OM: start from the OM's actual numbers, change any of them,
// and see your NOI and the value at your cap rate next to the asking price.
export function uwDefaults(d) {
  const p = d.property || {}, pf = d.broker_pro_forma || {}, ac = d.actual || {};
  const units = ok(p.units) ? p.units : null;
  if (!units) return null;
  const pick = (...xs) => xs.find(ok);
  const opex = (side) => (ok(side.opex_per_unit_annual) ? side.opex_per_unit_annual : ok(side.opex_total_annual) ? side.opex_total_annual / units : null);
  const rent = pick(ac.avg_rent_monthly, pf.avg_rent_monthly);
  if (!ok(rent)) return null;
  const occ = pick(ac.occupancy_pct, pf.occupancy_pct, 95);
  const cap = ok(d.asking_price) && ok(pf.noi_annual) ? pf.noi_annual / d.asking_price * 100 : 6;
  return {
    r: String(Math.round(rent)),
    v: String(+(100 - occ).toFixed(1)),
    o: String(Math.round(pick(ac.other_income_per_unit_monthly, pf.other_income_per_unit_monthly, 0))),
    e: String(Math.round(pick(opex(ac), opex(pf), 0))),
    c: String(+cap.toFixed(2)),
  };
}

export function uwCalc(d, a) {
  const units = (d.property || {}).units;
  const R = num(a.r), V = num(a.v), O = num(a.o), E = num(a.e), C = num(a.c);
  const egi = R * units * 12 * (1 - V / 100) + O * units * 12;
  const noi = egi - E * units;
  const value = C > 0 ? noi / (C / 100) : null;
  const price = d.asking_price;
  const pfNoi = (d.broker_pro_forma || {}).noi_annual, acNoi = (d.actual || {}).noi_annual;
  return { units, egi, noi, value, price, pfNoi, acNoi, C };
}

const FIELDS = [
  ['r', 'Rent per unit / mo', '$', ''],
  ['v', 'Vacancy + credit loss', '', '%'],
  ['o', 'Other income / door / mo', '$', ''],
  ['e', 'Expenses / door / yr', '$', ''],
  ['c', 'Your cap rate', '', '%'],
];

export function uwCsv(d, a) {
  const x = uwCalc(d, a);
  return [['Your underwriting'], ...FIELDS.map(([k, l, pre, suf]) => [l, pre + withCommas(a[k]) + suf]), ['Your NOI', usd(x.noi)], ['Value at your cap', usd(x.value)], ['Value per door', usd(x.value / x.units)], ['Vs. asking price', ok(x.price) && ok(x.value) ? signed((x.value / x.price - 1) * 100) + '%' : '—']];
}

export default function Underwrite({ data, value, onChange, defaults, onClose }) {
  const x = uwCalc(data, value);
  const set = (k, v) => onChange({ ...value, [k]: v.replace(/[^0-9.]/g, '') });
  const vsAsk = ok(x.price) && ok(x.value) ? (x.value / x.price - 1) * 100 : null;
  return (
    <section className="uw" aria-label="Your underwriting" style={{ display: 'flex', flexDirection: 'column', gap: 14, breakInside: 'avoid' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12, flexWrap: 'wrap' }}>
        <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700, letterSpacing: '-0.02em', color: 'var(--ink2)' }}>Your underwriting</h2>
        <span className="no-print" style={{ display: 'inline-flex', gap: 14 }}>
          <button type="button" className="textlink" style={{ fontSize: 13, minHeight: 32 }} onClick={() => onChange(defaults)}>Reset</button>
          {onClose ? <button type="button" className="textlink" style={{ fontSize: 13, minHeight: 32, color: 'var(--muted)' }} onClick={onClose}>Close</button> : null}
        </span>
      </div>
      <p style={{ margin: 0, fontSize: 13, lineHeight: 1.5, color: 'var(--muted2)' }}>Starts from the actual numbers in the OM. Change any of them to see your NOI and what the property is worth at your cap rate. Taxes and other expenses are inside expenses per door.</p>
      <div className="uw-grid">
        {FIELDS.map(([k, l, pre, suf]) => (
          <label key={k} className="uw-f">
            <span>{l}</span>
            <span className="uw-in">{pre ? <em>{pre}</em> : null}<input inputMode="decimal" value={withCommas(value[k])} onChange={(e) => set(k, e.target.value)} />{suf ? <em>{suf}</em> : null}</span>
          </label>
        ))}
      </div>
      <div className="uw-out">
        <div><span>Your NOI</span><strong>{usd(x.noi)}</strong><small>{ok(x.acNoi) ? signed((x.noi / x.acNoi - 1) * 100) + '% vs. actual' : ''}{ok(x.pfNoi) ? (ok(x.acNoi) ? ' · ' : '') + signed((x.noi / x.pfNoi - 1) * 100) + '% vs. broker' : ''}</small></div>
        <div><span>Value at {pct(x.C, 2)} cap</span><strong>{usd(x.value)}</strong><small>{ok(x.value) ? usd(x.value / x.units) + ' per door' : ''}</small></div>
        <div className={ok(vsAsk) && vsAsk < -2 ? 'warn' : ''}><span>Vs. asking price</span><strong>{ok(vsAsk) ? signed(vsAsk) + '%' : '—'}</strong><small>{ok(x.price) && ok(x.value) ? usd(Math.abs(x.value - x.price)) + (x.value < x.price ? ' below asking' : ' above asking') : 'no asking price in the OM'}</small></div>
      </div>
    </section>
  );
}

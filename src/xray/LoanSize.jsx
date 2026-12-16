import { useEffect, useState } from 'react';
import { ok, usd, pct, num, withCommas } from '../lib/fmt.js';

// Short money for grid cells: $1.25M, $310K.
const mfmt = (n) => { if (!ok(n)) return '—'; const a = Math.abs(n); return (a >= 1e6 ? '$' + (a / 1e6).toFixed(2).replace(/0$/, '') + 'M' : '$' + Math.round(a / 1000).toLocaleString('en-US') + 'K'); };
// The current loan balance, if entered: the new loan is compared with it (payoff before closing costs).
export const balanceOf = (a) => { const v = num(a && a.cb); return v > 0 ? v : 0; };

// Loan sizing on a T12: today's benchmark rate + a spread, then the largest loan that
// passes both the DSCR test and the LTV test. The smaller of the two sets the loan.

let ratesPromise = null;
export function loadRates() {
  if (!ratesPromise) {
    ratesPromise = fetch('/api/rates').then((r) => r.json()).then((j) => (j && j.treasury ? j : null)).catch(() => null);
    ratesPromise.then((j) => { if (!j) ratesPromise = null; }); // let a later open try again
  }
  return ratesPromise;
}

// Rate = 10-year Treasury + spread. Payment: amortizing over N years, or interest only.
export const loanDefaults = () => ({ base: '', s: '1.65', io: false, yrs: '30', by: 'dscr', d: '1.25', y: '8.0', c1: '5.25', c2: '5.75', c3: '6.25' });

// Loan to value at three cap rate scenarios: value = NOI ÷ cap rate, LTV = loan ÷ value.
export const LTV_NAMES = ['Strong market', 'Base case', 'Soft market'];
export function ltvRows(x, a) {
  const d = loanDefaults();
  return ['c1', 'c2', 'c3'].map((k, i) => {
    const cap = num(a[k] !== undefined && a[k] !== '' ? a[k] : d[k]);
    const value = cap > 0 && x.noi > 0 ? x.noi / (cap / 100) : null;
    return { k, name: LTV_NAMES[i], cap, value, door: value && x.units ? value / x.units : null, ltv: value && ok(x.loan) ? x.loan / value * 100 : null };
  });
}

export const liveBase = (rates) => {
  const v = rates && rates.treasury && rates.treasury.y10;
  return ok(v) && v > 0 ? v : null;
};

export function loanCalc(noi, units, a, rates) {
  const live = liveBase(rates);
  const base = a.base !== '' ? num(a.base) : live;
  const spread = num(a.s);
  const rate = ok(base) ? base + spread : null;
  const r = rate / 100, io = !!a.io;
  const n = io ? 0 : Math.max(1, num(a.yrs)) * 12;
  const constant = !ok(rate) || rate <= 0 ? null : io ? r : (r / 12) / (1 - Math.pow(1 + r / 12, -n)) * 12;
  const dscr = num(a.d), dyMin = num(a.y);
  const byDscr = constant && dscr > 0 && noi > 0 ? noi / dscr / constant : null;
  const byDy = dyMin > 0 && noi > 0 ? noi / (dyMin / 100) : null;
  const by = a.by === 'dy' ? 'dy' : 'dscr';
  const loan = by === 'dy' ? byDy : byDscr;
  const ds = ok(loan) && constant ? loan * constant : null;
  return {
    live, base, spread, rate, io, constant, byDscr, byDy, loan, ds, noi, units, by,
    dscrAt: ok(ds) && ds > 0 ? noi / ds : null,
    dy: ok(loan) && loan > 0 ? noi / loan * 100 : null,
    cf: ok(ds) ? noi - ds : null,
  };
}

const asOf = (d) => { if (!d) return ''; const t = new Date(d + 'T12:00:00Z'); return isNaN(t) ? d : t.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }); };

export function loanCsv(x, a, basisLabel, rates) {
  const g = loanGrid(x.noi, x.units, a, rates);
  const lt = ltvRows(x, a);
  const ltvCsv = [[], ['Loan to value', 'Cap rate', 'Value', 'Value per door', 'LTV'], ...lt.map((r) => [r.name, pct(r.cap, 2), usd(r.value), r.door ? usd(r.door) : '—', pct(r.ltv, 1)])];
  const sens = [[], ['Loan amount sensitivity', ...g.mins.map((m) => g.by === 'dy' ? pct(m, 1) + ' debt yield' : m.toFixed(2) + 'x DSCR')], ...g.rows.map((r) => ['Spread ' + pct(r.s, 2) + ' / rate ' + pct(r.rate, 2), ...r.cells.map((c) => Math.round(c.loan || 0))])];
  return [['Loan sizing'], ['NOI used', usd(x.noi) + ' (' + basisLabel + ')'], ['10-yr Treasury', pct(x.base, 2)], ['Spread', pct(x.spread, 2)], ['Interest rate', pct(x.rate, 2)],
    ['Payment', a.io ? 'Interest only' : 'Amortizing, ' + num(a.yrs) + ' years'], ['Sized by', x.by === 'dy' ? 'Debt yield' : 'DSCR'], ['Min DSCR', num(a.d).toFixed(2) + 'x'], ['Min debt yield', pct(num(a.y), 1)],
    ['Max loan by DSCR', usd(x.byDscr)], ['Max loan by debt yield', usd(x.byDy)], ['Max loan', usd(x.loan)],
    ...(balanceOf(a) ? [['Current loan balance', usd(balanceOf(a))], [ok(x.loan) && x.loan >= balanceOf(a) ? 'Covers the current loan, left over' : 'Short of the current loan', usd(ok(x.loan) ? Math.abs(x.loan - balanceOf(a)) : null)]] : []), ['Loan per door', x.units ? usd(x.loan / x.units) : '—'], ['Annual debt service', usd(x.ds)], ['Debt yield', pct(x.dy, 1)], ['Cash flow after debt service', usd(x.cf)], ...ltvCsv, ...sens];
}

// Sensitivity: rows = spread (so the rate), columns = the sizing minimum around the chosen one.
export function loanGrid(noi, units, a, rates) {
  const sp = num(a.s), by = a.by === 'dy' ? 'dy' : 'dscr';
  const lo = a.gf !== undefined && a.gf !== '' ? num(a.gf) : Math.max(0, sp - 0.5);
  const hi = a.gt !== undefined && a.gt !== '' ? num(a.gt) : sp + 0.5;
  const step = num(a.gs) > 0 ? num(a.gs) : 0.25;
  const spreads = [];
  for (let v = Math.min(lo, hi); v <= Math.max(lo, hi) + 1e-9 && spreads.length < 21; v += step) spreads.push(+v.toFixed(3));
  const mid = by === 'dy' ? num(a.y) : num(a.d);
  const d = by === 'dy' ? 0.5 : 0.05;
  const mins = [-2, -1, 0, 1, 2].map((k) => +(mid + k * d).toFixed(3)).filter((m) => m > 0);
  const rows = spreads.map((s) => {
    const cells = mins.map((m) => loanCalc(noi, units, { ...a, s: String(s), [by === 'dy' ? 'y' : 'd']: String(m) }, rates));
    return { s, rate: cells[0] && cells[0].rate, cells };
  });
  return { by, mins, rows, sp, mid };
}

export default function LoanSize({ noi, units, basisLabel, value: a, onChange, onClose, onRates, onUnits, noiChoices, noiPick, onNoiPick }) {
  const [rates, setRates] = useState(undefined); // undefined = loading, null = unavailable
  // The answer leads; the terms and the detail tables open on request.
  const [terms, setTerms] = useState(false);
  const [more, setMore] = useState(false);
  useEffect(() => { let on = true; loadRates().then((r) => { if (on) { setRates(r); onRates && onRates(r); } }); return () => { on = false; }; }, []);
  const x = loanCalc(noi, units, a, rates);
  const set = (k, v) => onChange({ ...a, [k]: v });
  const clean = (v) => v.replace(/[^0-9.]/g, '');
  const T = rates && rates.treasury;
  const field = (k, label, suf, pre) => (
    <label className="uw-f"><span>{label}</span><span className="uw-in">{pre ? <em>{pre}</em> : null}<input inputMode="decimal" value={a[k]} onChange={(e) => set(k, clean(e.target.value))} />{suf ? <em>{suf}</em> : null}</span></label>
  );
  return (
    <section className="loan" aria-label="Loan sizing">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12, flexWrap: 'wrap' }}>
        <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700, letterSpacing: '-0.02em', color: 'var(--ink2)' }}>Loan sizing</h2>
        <span className="no-print" style={{ display: 'inline-flex', gap: 14 }}>
          <button type="button" className="textlink" style={{ fontSize: 13, minHeight: 32 }} onClick={() => onChange(loanDefaults())}>Reset</button>
          {onClose ? <button type="button" className="textlink" style={{ fontSize: 13, minHeight: 32, color: 'var(--muted)' }} onClick={onClose}>Close</button> : null}
        </span>
      </div>

      {noi > 0 ? <>
        <div className="loan-hero">
          <div><span>Loan amount</span><strong>{usd(x.loan)}</strong></div>
          <div><span>Per door</span>{units ? <strong>{ok(x.loan) ? usd(x.loan / units) : '—'}</strong>
            : onUnits ? <label className="loan-units"><small>Units aren’t in the file. Enter them:</small><span className="uw-in"><input inputMode="numeric" placeholder="e.g. 120" aria-label="Number of units" onChange={(e) => onUnits(e.target.value.replace(/[^0-9]/g, ''))} /><em>units</em></span></label>
            : <strong>—</strong>}</div>
          {balanceOf(a) && ok(x.loan) ? (() => { const bal = balanceOf(a), diff = x.loan - bal, good = diff >= 0; return (
            <div className={'loan-vs ' + (good ? 'good' : 'bad')}>
              <i className="loan-vs-ic" aria-hidden="true">{good ? '✓' : '!'}</i>
              <div className="loan-vs-t">{good ? <>Covers the current loan of {usd(bal)}, with <b>{usd(diff)}</b> left over</> : <>Falls <b>{usd(-diff)}</b> short of the current loan of {usd(bal)}</>}<small>{pct(x.loan / bal * 100, 0)} of the payoff, before closing costs</small></div>
            </div>); })() : null}
          <p>{ok(x.ds) ? <>Payment {usd(x.ds / 12)} / month{x.io ? ', interest only' : ''} · DSCR {ok(x.dscrAt) ? x.dscrAt.toFixed(2) + 'x' : '—'} · Debt yield {pct(x.dy, 1)}</> : 'Enter the 10-year rate to size the loan.'}</p>
        </div>
        <div className="loan-terms">
          <span>{ok(x.rate) ? <>Rate <b>{pct(x.rate, 2)}</b> (10-yr {pct(x.base, 2)} + {pct(x.spread, 2)})</> : 'Rate not set'} · {a.io ? 'Interest only' : (num(a.yrs) || 30) + '-yr amortizing'} · {x.by === 'dy' ? 'Min debt yield ' + pct(num(a.y), 1) : 'Min DSCR ' + (num(a.d) || 1.25).toFixed(2) + 'x'}{balanceOf(a) ? ' · Current loan ' + usd(balanceOf(a)) : ''}{!balanceOf(a) && !terms ? <> · <button type="button" className="textlink no-print" onClick={() => setTerms(true)}>Compare with current loan</button></> : null}</span>
          <button type="button" className="textlink no-print" aria-expanded={terms || (!ok(x.rate) && rates !== undefined)} onClick={() => setTerms(!terms)}>{terms ? 'Done' : 'Change terms'}</button>
        </div>
        {terms || (!ok(x.rate) && rates !== undefined) ? <>
      <div className="loan-form no-print">
          {noiChoices && noiChoices.length > 1 ? (
            <div className="loan-row">
              <div className="loan-lab">NOI to size on<small>Your underwriting follows every change you make above.</small></div>
              <div className="loan-ctl">
                <span className="t12uw-seg" role="group" aria-label="NOI to size on">
                  {noiChoices.map((c) => <button key={c.k} type="button" aria-pressed={noiPick === c.k} className={noiPick === c.k ? 'on' : ''} onClick={() => onNoiPick(c.k)}>{c.label}<small className="loan-noi">{usd(c.noi)}</small></button>)}
                </span>
              </div>
            </div>
          ) : null}
          <div className="loan-row">
            <div className="loan-lab">Interest rate<small>{rates === undefined ? 'Getting today’s 10-year…' : T ? <><i className="loan-dot" />Live 10-year, {asOf(T.date)}</> : 'Live rate unavailable, type it in'}</small></div>
            <div className="loan-ctl loan-eq">
              <label className="loan-in"><span>10-yr Treasury</span><span className="uw-in"><input inputMode="decimal" aria-label="10-year Treasury" value={a.base !== '' ? a.base : ok(x.live) ? x.live.toFixed(2) : ''} placeholder="4.50" onChange={(e) => set('base', clean(e.target.value))} /><em>%</em></span></label>
              <b className="loan-op">+</b>
              <label className="loan-in"><span>Spread</span><span className="uw-in"><input inputMode="decimal" aria-label="Spread over the 10-year" value={a.s} onChange={(e) => set('s', clean(e.target.value))} /><em>%</em></span></label>
              <b className="loan-op">=</b>
              <div className="loan-in loan-rate"><span>Rate</span><strong className="loan-res">{pct(x.rate, 2)}</strong></div>
              {a.base !== '' && ok(x.live) ? <button type="button" className="textlink loan-uselive" onClick={() => set('base', '')}>Use live {pct(x.live, 2)}</button> : null}
            </div>
          </div>
          <div className="loan-row">
            <div className="loan-lab">Payment</div>
            <div className="loan-ctl">
              <div className="loan-seg" role="group" aria-label="Payment">
                <button type="button" aria-pressed={!a.io} className={!a.io ? 'on' : ''} onClick={() => set('io', false)}>Amortizing</button>
                <button type="button" aria-pressed={!!a.io} className={a.io ? 'on' : ''} onClick={() => set('io', true)}>Interest only</button>
              </div>
              {!a.io ? <label className="loan-in loan-small"><span className="uw-in"><input inputMode="numeric" aria-label="Amortization years" value={a.yrs} onChange={(e) => set('yrs', clean(e.target.value))} /><em>years</em></span></label> : null}
            </div>
          </div>
          <div className="loan-row">
            <div className="loan-lab">Size the loan by</div>
            <div className="loan-ctl">
              <div className="loan-seg" role="group" aria-label="Size the loan by">
                <button type="button" aria-pressed={x.by === 'dscr'} className={x.by === 'dscr' ? 'on' : ''} onClick={() => set('by', 'dscr')}>DSCR</button>
                <button type="button" aria-pressed={x.by === 'dy'} className={x.by === 'dy' ? 'on' : ''} onClick={() => set('by', 'dy')}>Debt yield</button>
              </div>
              {x.by === 'dscr'
                ? <label className="loan-in loan-small"><span className="uw-in"><em>min</em><input inputMode="decimal" aria-label="Minimum DSCR" value={a.d} onChange={(e) => set('d', clean(e.target.value))} /><em>x</em></span></label>
                : <label className="loan-in loan-small"><span className="uw-in"><em>min</em><input inputMode="decimal" aria-label="Minimum debt yield" value={a.y} onChange={(e) => set('y', clean(e.target.value))} /><em>%</em></span></label>}
            </div>
          </div>
          <div className="loan-row">
            <div className="loan-lab">Current loan balance<small>Optional. See how the new loan compares with today’s payoff.</small></div>
            <div className="loan-ctl">
              <label className="loan-in loan-bal"><span className="uw-in"><em>$</em><input inputMode="numeric" aria-label="Current loan balance" placeholder="e.g. 14,500,000" value={withCommas(a.cb || '')} onChange={(e) => set('cb', e.target.value.replace(/[^0-9.]/g, ''))} /></span></label>
              {balanceOf(a) ? <button type="button" className="textlink" style={{ fontSize: 13 }} onClick={() => set('cb', '')}>Clear</button> : null}
            </div>
          </div>
        </div>

        </> : null}
        <button type="button" className="loan-more no-print" aria-expanded={more} onClick={() => setMore(!more)}>{more ? 'Hide loan detail' : 'More loan detail: loan to value and sensitivity'}<span aria-hidden="true">{more ? '−' : '+'}</span></button>
        {more ? <>
        <div className="loan-ltv">
          <div className="loan-grid-head">
            <h3>Loan to value</h3>
            <span>Value is NOI ÷ cap rate. Change the cap rates to test your own view of the market.</span>
          </div>
          <div tabIndex={0} role="region" aria-label="Loan to value at three cap rates" style={{ overflowX: 'auto', border: '1px solid var(--line)', borderRadius: 8 }}>
            <table className="capg-t loan-lt">
              <thead><tr><th>Scenario</th><th>Cap rate</th><th>Value<small>NOI ÷ cap rate</small></th><th>LTV<small>loan ÷ value</small></th></tr></thead>
              <tbody>
                {ltvRows(x, a).map((r) => (
                  <tr key={r.k}>
                    <td>{r.name}</td>
                    <td className="loan-lt-cap"><span className="uw-in no-print"><input inputMode="decimal" aria-label={r.name + ' cap rate'} value={a[r.k] !== undefined ? a[r.k] : loanDefaults()[r.k]} onChange={(e) => set(r.k, clean(e.target.value))} /><em>%</em></span><span className="print-only">{pct(r.cap, 2)}</span></td>
                    <td><strong>{usd(r.value)}</strong>{r.door ? <small>{usd(r.door)} / door</small> : null}</td>
                    <td><strong className={ok(r.ltv) && r.ltv > 75 ? 'loan-lt-hi' : ''}>{pct(r.ltv, 1)}</strong>{ok(r.ltv) && r.ltv > 75 ? <small>above a typical 75% max</small> : null}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        {(() => { const g = loanGrid(noi, units, a, rates); return (
          <div className="loan-grid">
            <div className="loan-grid-head">
              <h3>Loan amount sensitivity</h3>
              <span>Rows change the spread, so the rate. Columns change the {g.by === 'dy' ? 'minimum debt yield' : 'minimum DSCR'}.</span>
              {balanceOf(a) ? <span className="loan-key"><i className="good" />Covers the current loan of {usd(balanceOf(a))}<i className="bad" />Falls short</span> : null}
            </div>
            <div className="capg-ctl no-print">
              <label><span>Spread from</span><span className="uw-in"><input inputMode="decimal" value={a.gf !== undefined && a.gf !== '' ? a.gf : Math.max(0, g.sp - 0.5).toFixed(2)} onChange={(e) => set('gf', clean(e.target.value))} /><em>%</em></span></label>
              <label><span>To</span><span className="uw-in"><input inputMode="decimal" value={a.gt !== undefined && a.gt !== '' ? a.gt : (g.sp + 0.5).toFixed(2)} onChange={(e) => set('gt', clean(e.target.value))} /><em>%</em></span></label>
              <label><span>Step</span><select className="field" value={a.gs || '0.25'} onChange={(e) => set('gs', e.target.value)}>{['0.1', '0.125', '0.25', '0.5'].map((v) => <option key={v} value={v}>{(+v).toFixed(v === '0.125' ? 3 : 2)}%</option>)}</select></label>
            </div>
            <div tabIndex={0} role="region" aria-label="Loan amount sensitivity table" style={{ overflowX: 'auto', border: '1px solid var(--line)', borderRadius: 8 }}>
              <table className="capg-t loan-gt">
                <thead><tr><th>Spread<small>rate</small></th>{g.mins.map((m) => <th key={m} className={Math.abs(m - g.mid) < 1e-9 ? 'cur' : ''}>{g.by === 'dy' ? pct(m, 1) : m.toFixed(2) + 'x'}<small>{g.by === 'dy' ? 'debt yield' : 'DSCR'}</small></th>)}</tr></thead>
                <tbody>
                  {g.rows.map((r) => (
                    <tr key={r.s}>
                      <td>{pct(r.s, 2)}<small>{pct(r.rate, 2)}</small></td>
                      {r.cells.map((c, k) => { const on = Math.abs(r.s - g.sp) < 1e-9 && Math.abs(g.mins[k] - g.mid) < 1e-9; const bal = balanceOf(a); const vs = bal && ok(c.loan) ? c.loan - bal : null; return (
                        <td key={k} className={(on ? 'on' : '') + (vs === null ? '' : vs >= 0 ? ' gd' : ' bd')}><strong>{usd(c.loan)}</strong><small>{vs !== null ? (vs >= 0 ? '+' : '−') + mfmt(vs) + (vs >= 0 ? ' over payoff' : ' short') : g.by === 'dy' ? (ok(c.dscrAt) ? c.dscrAt.toFixed(2) + 'x DSCR' : '') : units && ok(c.loan) ? usd(c.loan / units) + ' / door' : ''}</small></td>); })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>); })()}
        </> : null}
      </> : <p className="loan-muted" style={{ margin: 0 }}>NOI is zero or negative, so no loan can be sized.</p>}

      <p style={{ margin: 0, fontSize: 13, lineHeight: 1.55, color: 'var(--muted2)' }}>Based on NOI of {usd(noi)} ({basisLabel.toLowerCase()}). An estimate, not a loan quote.</p>
    </section>
  );
}

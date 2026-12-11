import { useEffect, useState } from 'react';
import { ok, usd, pct, num } from '../lib/fmt.js';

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
export const loanDefaults = () => ({ base: '', s: '1.65', io: false, yrs: '30', by: 'dscr', d: '1.25', y: '8.0' });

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

export function loanCsv(x, a, basisLabel) {
  return [['Loan sizing'], ['NOI used', usd(x.noi) + ' (' + basisLabel + ')'], ['10-yr Treasury', pct(x.base, 2)], ['Spread', pct(x.spread, 2)], ['Interest rate', pct(x.rate, 2)],
    ['Payment', a.io ? 'Interest only' : 'Amortizing, ' + num(a.yrs) + ' years'], ['Sized by', x.by === 'dy' ? 'Debt yield' : 'DSCR'], ['Min DSCR', num(a.d).toFixed(2) + 'x'], ['Min debt yield', pct(num(a.y), 1)],
    ['Max loan by DSCR', usd(x.byDscr)], ['Max loan by debt yield', usd(x.byDy)], ['Max loan', usd(x.loan)], ['Loan per door', x.units ? usd(x.loan / x.units) : '—'], ['Annual debt service', usd(x.ds)], ['Debt yield', pct(x.dy, 1)], ['Cash flow after debt service', usd(x.cf)]];
}

export default function LoanSize({ noi, units, basisLabel, value: a, onChange, onClose, onRates, onUnits }) {
  const [rates, setRates] = useState(undefined); // undefined = loading, null = unavailable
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
        <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800, letterSpacing: '-0.02em', color: 'var(--ink2)' }}>Loan sizing</h2>
        <span className="no-print" style={{ display: 'inline-flex', gap: 14 }}>
          <button type="button" className="textlink" style={{ fontSize: 13, minHeight: 32 }} onClick={() => onChange(loanDefaults())}>Reset</button>
          {onClose ? <button type="button" className="textlink" style={{ fontSize: 13, minHeight: 32, color: 'var(--muted)' }} onClick={onClose}>Close</button> : null}
        </span>
      </div>

      <div className="loan-form no-print">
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
      </div>

      {noi > 0 ? <>
        <div className="loan-hero">
          <div><span>Loan amount</span><strong>{usd(x.loan)}</strong></div>
          <div><span>Per door</span>{units ? <strong>{ok(x.loan) ? usd(x.loan / units) : '—'}</strong>
            : onUnits ? <label className="loan-units"><small>Units aren’t in the file. Enter them:</small><span className="uw-in"><input inputMode="numeric" placeholder="e.g. 120" aria-label="Number of units" onChange={(e) => onUnits(e.target.value.replace(/[^0-9]/g, ''))} /><em>units</em></span></label>
            : <strong>—</strong>}</div>
          <p>Based on NOI of {usd(noi)} ({basisLabel.toLowerCase()}) · sized at {x.by === 'dy' ? pct(num(a.y), 1) + ' debt yield' : num(a.d).toFixed(2) + 'x DSCR'} · {x.io ? 'interest only' : num(a.yrs) + '-year amortization'}{units ? ' · ' + units + ' units' : ''}</p>
        </div>
        <div className="loan-kv">
          <div><span>Debt service</span><b>{usd(x.ds)}</b><small>{ok(x.ds) ? usd(x.ds / 12) + ' / month' : ''}</small></div>
          <div><span>DSCR</span><b>{ok(x.dscrAt) ? x.dscrAt.toFixed(2) + 'x' : '—'}</b><small>NOI ÷ debt service</small></div>
          <div><span>Debt yield</span><b>{pct(x.dy, 1)}</b><small>NOI ÷ loan</small></div>
          <div><span>Cash flow after debt</span><b>{usd(x.cf)}</b><small>per year</small></div>
        </div>
        {(() => { const alt = x.by === 'dy' ? x.byDscr : x.byDy; return ok(alt) ? (
          <p className="loan-alt">Sized by {x.by === 'dy' ? num(a.d).toFixed(2) + 'x DSCR' : pct(num(a.y), 1) + ' debt yield'} instead: <b>{usd(alt)}</b>{units ? ' (' + usd(alt / units) + ' / door)' : ''}. <button type="button" className="textlink no-print" onClick={() => set('by', x.by === 'dy' ? 'dscr' : 'dy')}>Switch</button></p>) : null; })()}
      </> : <p className="loan-muted" style={{ margin: 0 }}>NOI is zero or negative, so no loan can be sized.</p>}

      <p style={{ margin: 0, fontSize: 13, lineHeight: 1.55, color: 'var(--muted2)' }}>Spreads are typical market estimates, not a quote. Lenders size on their own underwritten NOI and terms.</p>
    </section>
  );
}

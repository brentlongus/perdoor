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

export default function LoanSize({ noi, units, basisLabel, value: a, onChange, onClose, onRates }) {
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

      <div className="loan-rates" aria-live="polite">
        {rates === undefined ? <span className="loan-muted">Getting today’s rates…</span>
          : !T ? <span className="loan-muted">The live 10-year rate isn’t available right now. Type it below.</span>
          : <>
            <span className="loan-live"><i />Live</span>
            <span>10-year Treasury <b>{pct(T.y10, 2)}</b></span>
            <small>As of {asOf(T.date)} · {T.source}</small>
          </>}
      </div>

      <p className="loan-noi">Sized on NOI of <strong>{usd(noi)}</strong> <span>({basisLabel})</span></p>

      <div className="uw-grid no-print">
        <label className="uw-f"><span>10-yr Treasury{a.base !== '' && ok(x.live) ? <button type="button" className="loan-reset" onClick={() => set('base', '')}>use live</button> : ok(x.live) ? <em className="loan-tag">live</em> : null}</span>
          <span className="uw-in"><input inputMode="decimal" value={a.base !== '' ? a.base : ok(x.live) ? x.live.toFixed(2) : ''} placeholder="Type rate" onChange={(e) => set('base', clean(e.target.value))} /><em>%</em></span>
        </label>
        {field('s', 'Spread over the 10-year', '%')}
        <div className="uw-f loan-pay"><span>Payment</span>
          <div className="loan-seg" role="group" aria-label="Payment">
            <button type="button" aria-pressed={!a.io} className={!a.io ? 'on' : ''} onClick={() => set('io', false)}>Amortizing</button>
            <button type="button" aria-pressed={!!a.io} className={a.io ? 'on' : ''} onClick={() => set('io', true)}>Interest only</button>
          </div>
        </div>
        {!a.io ? field('yrs', 'Amortization', 'years') : null}
        <div className="uw-f loan-pay"><span>Size by</span>
          <div className="loan-seg" role="group" aria-label="Size by">
            <button type="button" aria-pressed={x.by === 'dscr'} className={x.by === 'dscr' ? 'on' : ''} onClick={() => set('by', 'dscr')}>DSCR</button>
            <button type="button" aria-pressed={x.by === 'dy'} className={x.by === 'dy' ? 'on' : ''} onClick={() => set('by', 'dy')}>Debt yield</button>
          </div>
        </div>
        {field('d', 'Min DSCR', 'x')}
        {field('y', 'Min debt yield', '%')}
      </div>

      {noi > 0 ? <>
        <div className="uw-out">
          <div><span>Max loan</span><strong>{usd(x.loan)}</strong><small>{units && ok(x.loan) ? usd(x.loan / units) + ' / door · ' : ''}sized by {x.by === 'dy' ? 'debt yield' : 'DSCR'}</small></div>
          <div><span>Interest rate</span><strong>{pct(x.rate, 2)}</strong><small>{ok(x.base) ? pct(x.base, 2) + ' 10-yr Treasury + ' + pct(x.spread, 2) : 'Enter the 10-year rate'}</small></div>
          <div><span>Annual debt service</span><strong>{usd(x.ds)}</strong><small>{ok(x.ds) ? usd(x.ds / 12) + ' / month' + (x.io ? ', interest only' : '') : ''}</small></div>
        </div>
        <div style={{ overflowX: 'auto', border: '1px solid var(--line)', borderRadius: 12 }}>
          <table className="capg-t loan-t">
            <thead><tr><th>Test</th><th>Max loan</th><th></th></tr></thead>
            <tbody>
              <tr className={x.by === 'dscr' ? 'on' : ''}><td>DSCR at {num(a.d).toFixed(2)}x<small>NOI ÷ DSCR ÷ loan constant {x.constant ? pct(x.constant * 100, 2) : '—'}</small></td><td><strong>{usd(x.byDscr)}</strong></td><td>{x.by === 'dscr' ? <em className="loan-binds">Sets the loan</em> : null}</td></tr>
              <tr className={x.by === 'dy' ? 'on' : ''}><td>Debt yield at {pct(num(a.y), 1)}<small>NOI ÷ debt yield</small></td><td><strong>{usd(x.byDy)}</strong></td><td>{x.by === 'dy' ? <em className="loan-binds">Sets the loan</em> : null}</td></tr>
            </tbody>
          </table>
        </div>
        <div className="loan-stats">
          <span>DSCR <b>{ok(x.dscrAt) ? x.dscrAt.toFixed(2) + 'x' : '—'}</b></span>
          <span>Debt yield <b>{pct(x.dy, 1)}</b></span>
          <span>Cash flow after debt <b>{usd(x.cf)}</b></span>
        </div>
      </> : <p className="loan-muted" style={{ margin: 0 }}>NOI is zero or negative, so no loan can be sized.</p>}

      <p style={{ margin: 0, fontSize: 13, lineHeight: 1.55, color: 'var(--muted2)' }}>Spreads are typical market estimates, not a quote. Lenders size on their own underwritten NOI and terms.</p>
    </section>
  );
}

import { useEffect, useState } from 'react';
import { ok, usd, pct, num } from '../lib/fmt.js';

// Loan sizing on a T12: today's benchmark rate + a spread, then the largest loan that
// passes both the DSCR test and the LTV test. The smaller of the two sets the loan.

let ratesPromise = null;
export function loadRates() {
  if (!ratesPromise) {
    ratesPromise = fetch('/api/rates').then((r) => r.json()).then((j) => (j && (j.treasury || j.sofr) ? j : null)).catch(() => null);
    ratesPromise.then((j) => { if (!j) ratesPromise = null; }); // let a later open try again
  }
  return ratesPromise;
}

export const LOAN_KINDS = [
  ['f10', '10-year fixed', 'y10', '10-yr Treasury'],
  ['f7', '7-year fixed', 'y7', '7-yr Treasury'],
  ['f5', '5-year fixed', 'y5', '5-yr Treasury'],
  ['flt', 'Floating', 'sofr', 'SOFR'],
];
const AMORT = [['30', '30 years'], ['35', '35 years'], ['25', '25 years'], ['io', 'Interest only']];

export const loanDefaults = () => ({ k: 'f10', base: '', sf: '1.65', sv: '2.75', am: '30', d: '1.25', l: '65', c: '5.50' });

export const liveBase = (rates, k) => {
  if (!rates) return null;
  const key = LOAN_KINDS.find((x) => x[0] === k)[2];
  const v = key === 'sofr' ? rates.sofr && rates.sofr.value : rates.treasury && rates.treasury[key];
  return ok(v) && v > 0 ? v : null;
};

export function loanCalc(noi, units, a, rates) {
  const live = liveBase(rates, a.k);
  const base = a.base !== '' ? num(a.base) : live;
  const spread = num(a.k === 'flt' ? a.sv : a.sf);
  const rate = ok(base) ? base + spread : null;
  const r = rate / 100, io = a.am === 'io';
  const n = io ? 0 : num(a.am) * 12;
  const constant = !ok(rate) || rate <= 0 ? null : io ? r : (r / 12) / (1 - Math.pow(1 + r / 12, -n)) * 12;
  const dscr = num(a.d), ltv = num(a.l), cap = num(a.c);
  const value = cap > 0 && noi > 0 ? noi / (cap / 100) : null;
  const byDscr = constant && dscr > 0 && noi > 0 ? noi / dscr / constant : null;
  const byLtv = ok(value) && ltv > 0 ? value * ltv / 100 : null;
  const loan = ok(byDscr) && ok(byLtv) ? Math.min(byDscr, byLtv) : ok(byDscr) ? byDscr : byLtv;
  const ds = ok(loan) && constant ? loan * constant : null;
  return {
    live, base, spread, rate, io, constant, value, byDscr, byLtv, loan, ds, noi, units,
    binds: ok(byDscr) && ok(byLtv) ? (byDscr <= byLtv ? 'dscr' : 'ltv') : null,
    dscrAt: ok(ds) && ds > 0 ? noi / ds : null,
    ltvAt: ok(loan) && ok(value) ? loan / value * 100 : null,
    dy: ok(loan) && loan > 0 ? noi / loan * 100 : null,
    cf: ok(ds) ? noi - ds : null,
  };
}

const kindOf = (k) => LOAN_KINDS.find((x) => x[0] === k);
const asOf = (d) => { if (!d) return ''; const t = new Date(d + 'T12:00:00Z'); return isNaN(t) ? d : t.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }); };

export function loanCsv(x, a, basisLabel) {
  const kd = kindOf(a.k);
  return [['Loan sizing'], ['NOI used', usd(x.noi) + ' (' + basisLabel + ')'], ['Loan type', kd[1]], ['Base rate (' + kd[3] + ')', pct(x.base, 2)], ['Spread', pct(x.spread, 2)], ['Interest rate', pct(x.rate, 2)],
    ['Amortization', AMORT.find((m) => m[0] === a.am)[1]], ['Min DSCR', num(a.d).toFixed(2) + 'x'], ['Max LTV', pct(num(a.l), 0)], ['Cap rate for value', pct(num(a.c), 2)],
    ['Max loan by DSCR', usd(x.byDscr)], ['Max loan by LTV', usd(x.byLtv)], ['Max loan', usd(x.loan)], ['Loan per door', x.units ? usd(x.loan / x.units) : '—'], ['Annual debt service', usd(x.ds)], ['Debt yield', pct(x.dy, 1)], ['Cash flow after debt service', usd(x.cf)]];
}

export default function LoanSize({ noi, units, basisLabel, value: a, onChange, onClose, onRates }) {
  const [rates, setRates] = useState(undefined); // undefined = loading, null = unavailable
  useEffect(() => { let on = true; loadRates().then((r) => { if (on) { setRates(r); onRates && onRates(r); } }); return () => { on = false; }; }, []);
  const x = loanCalc(noi, units, a, rates);
  const kd = kindOf(a.k);
  const set = (k, v) => onChange({ ...a, [k]: v });
  const clean = (v) => v.replace(/[^0-9.]/g, '');
  const T = rates && rates.treasury, S = rates && rates.sofr;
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
          : rates === null ? <span className="loan-muted">Live rates aren’t available right now. Type a base rate below.</span>
          : <>
            <span className="loan-live"><i />Live rates</span>
            {T ? <><span>10-yr Treasury <b>{pct(T.y10, 2)}</b></span><span>7-yr <b>{pct(T.y7, 2)}</b></span><span>5-yr <b>{pct(T.y5, 2)}</b></span></> : null}
            {S ? <span>SOFR <b>{pct(S.value, 2)}</b></span> : null}
            <small>As of {asOf((T || S).date)}{T && S && T.date !== S.date ? ' (SOFR ' + asOf(S.date) + ')' : ''} · {[T && T.source, S && S.source].filter(Boolean).join(', ')}</small>
          </>}
      </div>

      <p className="loan-noi">Sized on NOI of <strong>{usd(noi)}</strong> <span>({basisLabel})</span></p>

      <div className="uw-grid no-print">
        <label className="uw-f"><span>Loan type</span>
          <select className="field loan-sel" value={a.k} onChange={(e) => onChange({ ...a, k: e.target.value, base: '' })}>{LOAN_KINDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        </label>
        <label className="uw-f"><span>{kd[3]}{a.base !== '' && ok(x.live) ? <button type="button" className="loan-reset" onClick={() => set('base', '')}>use live</button> : ok(x.live) ? <em className="loan-tag">live</em> : null}</span>
          <span className="uw-in"><input inputMode="decimal" value={a.base !== '' ? a.base : ok(x.live) ? x.live.toFixed(2) : ''} placeholder="Type rate" onChange={(e) => set('base', clean(e.target.value))} /><em>%</em></span>
        </label>
        {field(a.k === 'flt' ? 'sv' : 'sf', 'Lender spread', '%')}
        <label className="uw-f"><span>Amortization</span>
          <select className="field loan-sel" value={a.am} onChange={(e) => set('am', e.target.value)}>{AMORT.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        </label>
        {field('d', 'Min DSCR', 'x')}
        {field('l', 'Max LTV', '%')}
        {field('c', 'Cap rate for value', '%')}
      </div>

      {noi > 0 ? <>
        <div className="uw-out">
          <div><span>Max loan</span><strong>{usd(x.loan)}</strong><small>{units && ok(x.loan) ? usd(x.loan / units) + ' / door' : x.binds ? '' : ' '}</small></div>
          <div><span>Interest rate</span><strong>{pct(x.rate, 2)}</strong><small>{ok(x.base) ? pct(x.base, 2) + ' ' + kd[3] + ' + ' + pct(x.spread, 2) : 'Enter a base rate'}</small></div>
          <div><span>Annual debt service</span><strong>{usd(x.ds)}</strong><small>{ok(x.ds) ? usd(x.ds / 12) + ' / month' + (x.io ? ', interest only' : '') : ''}</small></div>
        </div>
        <div style={{ overflowX: 'auto', border: '1px solid var(--line)', borderRadius: 12 }}>
          <table className="capg-t loan-t">
            <thead><tr><th>Test</th><th>Max loan</th><th></th></tr></thead>
            <tbody>
              <tr className={x.binds === 'dscr' ? 'on' : ''}><td>DSCR at {num(a.d).toFixed(2)}x<small>NOI ÷ DSCR ÷ loan constant {x.constant ? pct(x.constant * 100, 2) : '—'}</small></td><td><strong>{usd(x.byDscr)}</strong></td><td>{x.binds === 'dscr' ? <em className="loan-binds">Sets the loan</em> : null}</td></tr>
              <tr className={x.binds === 'ltv' ? 'on' : ''}><td>LTV at {pct(num(a.l), 0)}<small>Value {usd(x.value)} at a {pct(num(a.c), 2)} cap</small></td><td><strong>{usd(x.byLtv)}</strong></td><td>{x.binds === 'ltv' ? <em className="loan-binds">Sets the loan</em> : null}</td></tr>
            </tbody>
          </table>
        </div>
        <div className="loan-stats">
          <span>DSCR <b>{ok(x.dscrAt) ? x.dscrAt.toFixed(2) + 'x' : '—'}</b></span>
          <span>LTV <b>{pct(x.ltvAt, 1)}</b></span>
          <span>Debt yield <b>{pct(x.dy, 1)}</b></span>
          <span>Cash flow after debt <b>{usd(x.cf)}</b></span>
        </div>
      </> : <p className="loan-muted" style={{ margin: 0 }}>NOI is zero or negative, so no loan can be sized.</p>}

      <p style={{ margin: 0, fontSize: 13, lineHeight: 1.55, color: 'var(--muted2)' }}>Spreads are typical market estimates, not a quote. Lenders size on their own underwritten NOI, and floating loans usually also need a rate cap, which isn’t included here.</p>
    </section>
  );
}

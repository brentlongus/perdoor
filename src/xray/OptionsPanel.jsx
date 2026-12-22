import { OPTION_DEFS } from './options.js';
import { STATES } from '../lib/states.js';

// Toggles and two optional name fields for the report. Changes apply right away.
export default function OptionsPanel({ value, onChange, title = 'Build your report', sub, deal, onDeal, kind, namesOnly, extra }) {
  const set = (k, v) => onChange({ ...value, [k]: v });
  const setD = (k, v) => onDeal({ ...deal, [k]: v });
  return (
    <section className="opts" aria-label={title}>
      <div className="opts-head">
        <strong>{title}</strong>
        {sub ? <span>{sub}</span> : null}
      </div>
      {extra && extra.length ? <div className="opts-list">{extra.map((o) => (
        <label key={o.key} className="opt">
          <span className="opt-text"><span className="opt-l">{o.label}</span><span className="opt-h">{o.hint}</span></span>
          <input type="checkbox" role="switch" className="sr" checked={!!o.value} onChange={(e) => o.onChange(e.target.checked)} />
          <span className={'sw' + (o.value ? ' on' : '')} aria-hidden="true"><span /></span>
        </label>
      ))}</div> : null}
      {namesOnly ? null : <div className="opts-list">
        {OPTION_DEFS.filter((o) => !kind || !o.only || o.only.includes(kind)).map((o) => (
          <label key={o.key} className="opt">
            <span className="opt-text"><span className="opt-l">{o.label}</span><span className="opt-h">{(kind && o.kinds && o.kinds[kind]) || o.hint}</span></span>
            <input type="checkbox" role="switch" className="sr" checked={!!value[o.key]} onChange={(e) => set(o.key, e.target.checked)} />
            <span className={'sw' + (value[o.key] ? ' on' : '')} aria-hidden="true"><span /></span>
          </label>
        ))}
      </div>}
      {deal && onDeal ? (
        <div className="opts-sec">
          <div className="opts-sec-h"><strong>About this property <span style={{ fontWeight: 400, color: 'var(--muted2)' }}>(optional)</span></strong><span>{deal.auto ? 'Filled in from your file. Change anything that’s off.' : 'Used to label your report. It stays in your browser.'}</span></div>
          <div className="opts-deal">
            <label className="opts-field city"><span>City</span><input className="field" value={deal.city || ''} maxLength={60} placeholder="Phoenix" onChange={(e) => setD('city', e.target.value)} /></label>
            <label className="opts-field"><span>State</span><select className="field" value={deal.state || ''} onChange={(e) => setD('state', e.target.value)}><option value="">—</option>{STATES.map((st) => <option key={st} value={st}>{st}</option>)}</select></label>
            <label className="opts-field"><span>Units</span><input className="field" inputMode="numeric" value={deal.units || ''} maxLength={6} placeholder="120" onChange={(e) => setD('units', e.target.value.replace(/[^0-9]/g, ''))} /></label>
          </div>
        </div>
      ) : null}
      <div className="opts-fields">
        <label className="opts-field"><span>Prepared by <em>(optional)</em></span><input className="field" value={value.preparedBy} maxLength={80} placeholder="Your name or company" onChange={(e) => set('preparedBy', e.target.value)} /></label>
        <label className="opts-field"><span>Prepared for <em>(optional)</em></span><input className="field" value={value.preparedFor} maxLength={80} placeholder="Client, lender or investor" onChange={(e) => set('preparedFor', e.target.value)} /></label>
      </div>
    </section>
  );
}

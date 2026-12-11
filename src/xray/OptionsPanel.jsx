import { OPTION_DEFS } from './options.js';

// Toggles and two optional name fields for the report. Changes apply right away.
export default function OptionsPanel({ value, onChange, title = 'Build your report', sub }) {
  const set = (k, v) => onChange({ ...value, [k]: v });
  return (
    <section className="opts" aria-label={title}>
      <div className="opts-head">
        <strong>{title}</strong>
        {sub ? <span>{sub}</span> : null}
      </div>
      <div className="opts-list">
        <div className="opt opt-fixed">
          <span className="opt-text"><span className="opt-l">Key numbers</span><span className="opt-h">Always included</span></span>
          <span className="sw on fixed" aria-hidden="true"><span /></span>
        </div>
        {OPTION_DEFS.map((o) => (
          <label key={o.key} className="opt">
            <span className="opt-text"><span className="opt-l">{o.label}</span><span className="opt-h">{o.hint}</span></span>
            <input type="checkbox" role="switch" className="sr" checked={!!value[o.key]} onChange={(e) => set(o.key, e.target.checked)} />
            <span className={'sw' + (value[o.key] ? ' on' : '')} aria-hidden="true"><span /></span>
          </label>
        ))}
      </div>
      <div className="opts-fields">
        <label className="opts-field"><span>Prepared by <em>(optional)</em></span><input className="field" value={value.preparedBy} maxLength={80} placeholder="Your name or company" onChange={(e) => set('preparedBy', e.target.value)} /></label>
        <label className="opts-field"><span>Prepared for <em>(optional)</em></span><input className="field" value={value.preparedFor} maxLength={80} placeholder="Client, lender or investor" onChange={(e) => set('preparedFor', e.target.value)} /></label>
      </div>
    </section>
  );
}

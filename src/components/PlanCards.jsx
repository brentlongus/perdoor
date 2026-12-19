import { PLUS_PLAN } from '../lib/features.js';
import { Check } from './icons.jsx';
import { PRICES } from '../lib/account.js';

const money = (n) => '$' + (Number.isInteger(n) ? n : n.toFixed(2));
const per = (total, n) => '$' + (total / n).toFixed(2).replace(/\.00$/, '');

const PLAN_LIST = [
  {
    id: 'free', name: 'Free', tag: 'Try it on a live deal',
    features: ['3 X-Rays to start', 'OM, rent roll and T12', 'Chat with your deal', 'Excel, PDF and CSV downloads', 'Saved X-Rays and private share links'],
  },
  {
    id: 'pro', name: 'Pro', tag: 'For brokers, buyers and lenders who see deals every week', best: true,
    features: ['10 X-Rays a month', 'Everything in Free', 'T12 underwriting, cases and loan sizing', 'Extra X-Rays $5 each', 'Cancel anytime'],
  },
  {
    id: 'plus', name: 'Pro Plus', tag: 'For teams and high-volume deal flow',
    features: ['50 X-Rays a month', 'Everything in Pro', ['Your firm’s name and logo on reports', 'Coming soon'], 'Priority email support'],
  },
];

// The three plans side by side. `onPick(item)` gets 'free', 'pro_month', 'plus_year' and so on.
export default function PlanCards({ interval, current, onPick, busy, compact, hideFree }) {
  return (
    <div className={'plans' + (compact ? ' compact' : '') + (hideFree || !PLUS_PLAN ? ' two' : '')}>
      {PLAN_LIST.filter((p) => !(hideFree && p.id === 'free') && (PLUS_PLAN || p.id !== 'plus')).map((p) => {
        const price = PRICES[p.id];
        const yearly = interval === 'year';
        const mine = current === p.id;
        const item = p.id === 'free' ? 'free' : p.id + '_' + interval;
        return (
          <article key={p.id} className={'plan' + (p.best ? ' best' : '') + (mine ? ' mine' : '')} aria-label={p.name + ' plan'}>
            {p.best ? <span className="plan-flag">Most popular</span> : null}
            <h3 className="plan-name">{p.name}</h3>
            {!compact ? <p className="plan-tag">{p.tag}</p> : null}
            <div className="plan-price">
              {p.id === 'free' ? <><strong>$0</strong><span>3 X-Rays to try it</span></>
                : yearly ? <><strong>{money(Math.round((price.year / 12) * 100) / 100)}</strong><span>a month, billed {money(price.year)} a year</span></>
                  : <><strong>{money(price.month)}</strong><span>a month</span></>}
            </div>
            <p className="plan-unit">{p.id === 'free' ? 'No card needed. Just your email.' : `${price.xrays} X-Rays a month · about ${per(yearly ? price.year / 12 : price.month, price.xrays)} each`}</p>
            <button type="button" className={'btn ' + (p.best ? 'btn-primary' : 'btn-ghost') + ' plan-cta'} disabled={mine || busy === item} onClick={() => onPick(item)}>
              {mine ? 'Your plan' : busy === item ? 'Opening…' : p.id === 'free' ? 'Start free' : 'Choose ' + p.name}
            </button>
            {!compact ? (
              <ul className="plan-feats">
                {p.features.map((f) => {
                  const [txt, soon] = Array.isArray(f) ? f : [f];
                  return <li key={txt} className={soon ? 'soon' : ''}><Check size={15} color={soon ? '#9AA3B5' : '#1E3A8A'} /><span>{txt}{soon ? <em>{soon}</em> : null}</span></li>;
                })}
              </ul>
            ) : null}
          </article>
        );
      })}
    </div>
  );
}

export function IntervalSwitch({ value, onChange }) {
  return (
    <div className="ivl" role="radiogroup" aria-label="Billing period">
      <button type="button" role="radio" aria-checked={value === 'month'} className={value === 'month' ? 'on' : ''} onClick={() => onChange('month')}>Monthly</button>
      <button type="button" role="radio" aria-checked={value === 'year'} className={value === 'year' ? 'on' : ''} onClick={() => onChange('year')}>Annual <span className="ivl-save">2 months free</span></button>
    </div>
  );
}

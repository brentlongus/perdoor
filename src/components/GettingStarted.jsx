import { useEffect, useState } from 'react';
import { onb, markOnb } from '../lib/onboard.js';
import { useAccount } from '../lib/account.js';
import { KINDS, combineDealHref } from './DealList.jsx';
import { openHref } from '../xray/recent.js';

// Getting started, above Your properties: four first steps, ticked off as they happen, then a short "all set".
export default function GettingStarted({ deals }) {
  const { account, paywall } = useAccount();
  const [o, setO] = useState(onb);
  useEffect(() => { const f = () => setO(onb()); window.addEventListener('perdoor:onb', f); return () => window.removeEventListener('perdoor:onb', f); }, []);
  if (!deals || !deals.length || o.hide) return null;
  const go = (href) => window.location.assign(href);
  const first = deals[0];
  const multi = deals.find((d) => KINDS.filter((k) => d.by[k]).length >= 2);
  const steps = [
    { k: 'run', t: 'Run your first report', done: true },
    { k: 'add', t: 'Add a second report to a property', sub: 'A rent roll, T12 or location for the same property', done: !!multi, act: () => go(openHref(first.lead)), actT: 'Open ' + (first.lead.name || 'it') },
    { k: 'comb', t: 'Open its Combined report', sub: 'All of a property’s reports in one document', done: !!o.comb || deals.some((d) => d.by.comb), act: multi ? () => go(combineDealHref(multi)) : null, actT: 'Open it' },
    { k: 'share', t: 'Share or download a report', sub: 'One link or one PDF', done: !!(o.share || o.dl), act: () => go(openHref(first.lead)), actT: 'Open a report' },
  ];
  if (paywall && !account) steps.push({ k: 'acct', t: 'Create your free account', sub: 'Keeps going after your free reports', done: false, act: () => go('/signin'), actT: 'Sign in' });
  const n = steps.filter((s) => s.done).length;
  const all = n === steps.length;
  if (all && o.done) return null;
  if (all && !o.done) setTimeout(() => markOnb('done'), 6000);
  const next = steps.find((s) => !s.done);
  return (
    <section className={'gs' + (all ? ' gs-done' : '')} aria-label="Getting started">
      <div className="gs-head">
        <strong>{all ? 'You’re all set' : 'Getting started'}</strong>
        <span className="gs-count">{n} of {steps.length}</span>
        <span className="gs-bar" aria-hidden="true"><i style={{ width: (n / steps.length) * 100 + '%' }} /></span>
        <button type="button" className="gs-x" aria-label="Hide getting started" onClick={() => markOnb('hide')}>Hide</button>
      </div>
      {all ? <p className="gs-all">That’s the whole loop: add a property’s reports, combine them, share one link. Your properties stay right here.</p> : (
        <ol className="gs-steps">
          {steps.map((s) => (
            <li key={s.k} className={s.done ? 'done' : s === next ? 'next' : ''}>
              <span className="gs-dot" aria-hidden="true">{s.done ? <svg width="11" height="11" viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" /></svg> : null}</span>
              <span className="gs-t"><b>{s.t}</b>{s.sub && !s.done ? <small>{s.sub}</small> : null}</span>
              {!s.done && s.act && s === next ? <button type="button" className="textlink gs-go" onClick={s.act}>{s.actT} →</button> : null}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

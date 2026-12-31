import { useEffect, useState } from 'react';
import { Modal } from './Chrome.jsx';
import { useAccount } from '../lib/account.js';
import { navigate, linkProps } from '../lib/router.js';

// Onboarding moments: a welcome after the first sign-in, and a confirmation after upgrading (?paid=1).
const SEEN = 'perdoor.welcomed', DUE = 'perdoor.welcome';
export const queueWelcome = () => { try { if (!localStorage.getItem(SEEN)) localStorage.setItem(DUE, '1'); } catch (e) { /* ignore */ } };

export default function Welcome() {
  const { account } = useAccount();
  const [kind, setKind] = useState(null);
  useEffect(() => {
    if (!account) return;
    const q = new URLSearchParams(window.location.search);
    if (q.get('paid') === '1') {
      setKind('paid');
      q.delete('paid'); const s = q.toString();
      window.history.replaceState(null, '', window.location.pathname + (s ? '?' + s : '') + window.location.hash);
      return;
    }
    try { if (localStorage.getItem(DUE) === '1') setKind('welcome'); } catch (e) { /* ignore */ }
  }, [account]);
  if (!kind || !account) return null;
  const close = () => { try { localStorage.removeItem(DUE); localStorage.setItem(SEEN, '1'); } catch (e) { /* ignore */ } setKind(null); };
  const paidPlan = account.plan && account.plan !== 'free';
  const renews = account.renews ? new Date(account.renews).toLocaleDateString('en-US', { month: 'long', day: 'numeric' }) : '';
  const items = kind === 'paid'
    ? (paidPlan
      ? [[account.monthly + ' properties a month', renews ? 'Your plan renews ' + renews + '. Manage it anytime in your account.' : 'Manage it anytime in your account.'],
        ['Your properties, on every device', 'Turn on “Keep my reports in my account” to see them wherever you sign in.'],
        ['Questions and combined reports don’t count', 'Ask about any report and combine a property’s reports as often as you like.']]
      : [['One more X-Ray added', 'It’s ready whenever you are. Credits don’t expire.']])
    : [[(account.left || 0) + ' reports ready', 'Drop in an OM, rent roll or T12, or type an address for a location report.'],
      ['Everything groups by property', 'Add a property’s other reports, then open its Combined report: one document, one link.'],
      ['Keep it on every device', 'In your account, turn on “Keep my reports” and, if you like, your original files too.']];
  return (
    <Modal title={kind === 'paid' ? (paidPlan ? 'You’re on ' + account.planName : 'Thanks for your purchase') : 'Welcome to perdoor'} className="wl" onClose={close}>
      <ul className="wl-list">{items.map(([t, d]) => <li key={t}><span className="wl-ok" aria-hidden="true"><svg width="12" height="12" viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" /></svg></span><span><strong>{t}</strong>{d}</span></li>)}</ul>
      <div className="nxm-foot"><a className="textlink" {...linkProps('/account')} onClick={close}>Your account</a><span className="nxm-acts"><button type="button" className="btn btn-primary" onClick={() => { close(); navigate('/'); }}>{kind === 'paid' ? 'Back to my properties' : 'Get started'}</button></span></div>
    </Modal>
  );
}

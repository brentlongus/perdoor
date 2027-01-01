import { useEffect, useState } from 'react';
import { Modal } from './Chrome.jsx';
import { useAccount } from '../lib/account.js';
import { navigate, linkProps } from '../lib/router.js';

// Onboarding moments: a welcome after the first sign-in, and a confirmation after upgrading (?paid=1).
const SEEN = 'perdoor.welcomed', DUE = 'perdoor.welcome';
export const queueWelcome = () => { try { if (!localStorage.getItem(SEEN)) localStorage.setItem(DUE, '1'); } catch (e) { /* ignore */ } };

export default function Welcome() {
  const { account, paywall, beta } = useAccount();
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
    // First sign-in no longer opens a window: the empty Your properties page welcomes them instead.
    try { localStorage.removeItem(DUE); } catch (e) { /* ignore */ }
  }, [account]);
  if (!kind || !account || !account.name || !account.company) return null; // About you comes first
  const close = () => { try { localStorage.removeItem(DUE); localStorage.setItem(SEEN, '1'); } catch (e) { /* ignore */ } setKind(null); };
  const go = () => { close(); navigate('/'); };
  const paidPlan = account.plan && account.plan !== 'free';
  const renews = account.renews ? new Date(account.renews).toLocaleDateString('en-US', { month: 'long', day: 'numeric' }) : '';

  // After paying: one plain line about the plan (or the extra properties), and a way back.
  if (kind === 'paid') {
    const title = paidPlan ? 'You’re on ' + account.planName : 'Properties added';
    const lede = paidPlan
      ? `${account.monthly} properties a month${renews ? ', renews ' + renews : ''}. Need more anytime? Add 5 for $10 on your Account page.`
      : 'Your extra properties are ready, and they never expire.';
    return (
      <Modal title={title} className="wl" onClose={close}>
        <p className="wl-lede">{lede}</p>
        <div className="nxm-foot"><a className="textlink" {...linkProps('/account')} onClick={close}>Your account</a><span className="nxm-acts"><button type="button" className="btn btn-primary" onClick={go}>Back to my properties</button></span></div>
      </Modal>
    );
  }

  // First sign-in: what they get, then three simple steps.
  const lede = !paywall ? (beta ? 'You’re in the private beta. Everything is free while it runs.' : 'Everything is free for now.')
    : paidPlan ? `You have ${account.monthly} properties a month.` : 'Your first property is free.';
  const steps = [
    ['Drop in a file', 'An OM, rent roll or T12. Or type an address.'],
    ['Get your X-Ray', 'Ready in about 90 seconds.'],
    ['Combine and share', 'Put a property’s reports together, then share, print or save as PDF.'],
  ];
  return (
    <Modal title="Welcome to perdoor" className="wl" onClose={close}>
      <p className="wl-lede">{lede}</p>
      <ol className="wl-steps">{steps.map(([t, d], i) => <li key={t}><span className="wl-num" aria-hidden="true">{i + 1}</span><div><strong>{t}</strong>{d}</div></li>)}</ol>
      <div className="nxm-foot"><a className="textlink" {...linkProps('/account')} onClick={close}>Your account</a><span className="nxm-acts"><button type="button" className="btn btn-primary" onClick={go}>Get started</button></span></div>
    </Modal>
  );
}

import { useEffect, useRef, useState } from 'react';
import SignInForm from '../components/SignInForm.jsx';
import { AboutYouCard, needsAbout } from '../components/AboutYou.jsx';
import { Check, Spinner } from '../components/icons.jsx';
import { signInWithLink, billing, useAccount } from '../lib/account.js';
import { navigate, linkProps } from '../lib/router.js';

const safeNext = (s) => (s && s.length < 12000 && /^\/[A-Za-z0-9/_?=&.%#~-]*$/.test(s) && !s.startsWith('//') ? s : '');
const BUY = /^(pro|plus)_(month|year)$|^single$/;

// /signin            the email form
// /signin?t=…        opened from the email: signs in, then says where the X-Ray is
// /signin?buy=item   signs in, then goes straight to checkout
export default function SignIn({ search }) {
  const t = search.get('t');
  const next = safeNext(search.get('next'));
  const buy = BUY.test(search.get('buy') || '') ? search.get('buy') : '';
  const { account, loaded } = useAccount();
  const [linkState, setLinkState] = useState(t ? 'working' : '');
  const [err, setErr] = useState('');
  const ran = useRef(false);
  // Signing in on this page: keep the card up through every step (About you included) before moving on.
  const [flow, setFlow] = useState(false);
  useEffect(() => { if (loaded && !account) setFlow(true); }, [loaded, account]);

  const after = async () => {
    if (buy) { try { await billing('checkout', buy, '/account'); return; } catch (e) { setErr(e.message); return; } }
    navigate(next || '/', { replace: true }); // straight to Your properties, where the welcome is
  };

  useEffect(() => {
    if (!t || ran.current) return;
    ran.current = true;
    signInWithLink(t).then(() => { setLinkState('done'); window.history.replaceState({ pd: 1 }, '', '/signin?done=1'); }).catch((e) => { setErr(e.message); setLinkState('failed'); });
  }, [t]);

  // Already signed in and not here from an email link: carry on.
  useEffect(() => { if (!t && loaded && account && !linkState && !flow) after(); /* eslint-disable-next-line */ }, [loaded, !!account]);

  if (linkState === 'working') return <main className="tool-main narrow"><p className="signin-wait" style={{ marginTop: 48 }}><Spinner size={16} /> Signing you in…</p></main>;
  if (linkState === 'done' && needsAbout(account)) return <main className="tool-main narrow"><AboutYouCard /></main>;
  if (linkState === 'done') {
    return (
      <main className="tool-main narrow">
        <div className="signin done">
          <span className="signin-ic ok"><Check size={20} color="#FFFFFF" /></span>
          <h2>You’re signed in</h2>
          <p>If you started a report in another tab, it’s carrying on there now. You can close this tab.</p>
          <div className="signin-row"><a className="btn btn-primary" {...linkProps('/')}>Go to perdoor</a><a className="btn btn-ghost" {...linkProps('/account')}>Your account</a></div>
        </div>
      </main>
    );
  }
  return (
    <main className="tool-main narrow">
      {linkState === 'failed' ? <p className="signin-err" role="alert" style={{ marginTop: 24 }}>{err} Enter your email below for a new one.</p> : null}
      {!account || flow ? <SignInForm onDone={after} title={buy ? 'Sign in to continue to checkout' : 'Sign in to perdoor'} blurb={buy ? 'Enter your email. We send you a link and a code, then take you to checkout.' : 'No password. We email you a link and a code.'} /> : <p className="signin-wait" style={{ marginTop: 48 }}><Spinner size={16} /> One moment…</p>}
      {err && linkState !== 'failed' ? <p className="signin-err" role="alert">{err}</p> : null}
    </main>
  );
}

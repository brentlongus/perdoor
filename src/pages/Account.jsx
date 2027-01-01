import { inboxInfo } from '../xray/inbox.js';
import { EMAIL_IN } from '../lib/features.js';
import { GROUP_CHAT } from '../lib/features.js';
import { useEffect, useState } from 'react';
import SignInForm from '../components/SignInForm.jsx';
import { Check, Spinner } from '../components/icons.jsx';
import { useAccount, refreshAccount, billing, signOut, setMarketing, setSync, setPrefs, getActivity } from '../lib/account.js';
import TopUp from '../components/TopUp.jsx';
import { pullNow } from '../lib/sync.js';
import VaultCard from '../components/VaultCard.jsx';
import { navigate, linkProps } from '../lib/router.js';

const fmtDate = (t) => (t ? new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '');
const firstOfNext = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth() + 1, 1).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); };
const shortDate = (t) => new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
const KIND = { om: 'OM X-Ray', rent_roll: 'Rent roll X-Ray', t12: 'T12 X-Ray', location: 'Location X-Ray' };
const FROM = { free: 'your free property', plan: 'a monthly property', credit: 'an extra property' };
const money = (c) => (c ? '$' + (c / 100).toFixed(c % 100 ? 2 : 0) : '');
const PLAN_NAMES = { pro: 'Pro', plus: 'Pro Plus' };
function activityText(e) {
  if (e.ev === 'xray') return [KIND[e.kind] || 'X-Ray', 'New property · used ' + (FROM[e.from] || 'a property')];
  if (e.ev === 'single') return ['Bought one report', money(e.amount || 500)];
  if (e.ev === 'topup') return ['Added ' + (e.n || 5) + ' properties', money(e.amount || 1000)];
  if (e.ev === 'plan') return ['Started ' + (PLAN_NAMES[e.plan] || 'a plan'), e.interval === 'year' ? 'Annual' : e.interval === 'month' ? 'Monthly' : ''];
  if (e.ev === 'ended') return [(PLAN_NAMES[e.plan] || 'Plan') + ' ended', 'Back on Free'];
  if (e.ev === 'paid') return [e.reason === 'subscription_cycle' ? 'Plan renewed' : 'Plan payment', money(e.amount)];
  return ['Account change', ''];
}

// Email it in: the person's private address for forwarding emails with deal files.
// "Prepared by / for": filled in on every new report; each report can still be changed.
function ReportDefaults({ a }) {
  const [by, setBy] = useState(null);
  const [forWho, setFor] = useState(null);
  const [saved, setSaved] = useState(false);
  const b0 = a.prepBy || '', f0 = a.prepFor || '';
  const bv = by == null ? b0 : by, fv = forWho == null ? f0 : forWho;
  const dirty = bv.trim() !== b0 || fv.trim() !== f0;
  const save = async (e) => { e.preventDefault(); try { await setPrefs({ prepBy: bv.trim(), prepFor: fv.trim() }); setBy(null); setFor(null); setSaved(true); setTimeout(() => setSaved(false), 2000); } catch (x) { /* ignore */ } };
  return (
    <section className="acct-card" id="report-defaults" aria-label="Report defaults">
      <form className="acct-name acct-prep" onSubmit={save}>
        <label><strong>Report defaults</strong><span>Filled in on each new report. You can change them on any report.</span></label>
        <div className="acct-prep-f">
          <label className="opts-field"><span>Prepared by</span><input value={bv} onChange={(e) => setBy(e.target.value)} placeholder="Your name or company" maxLength={80} /></label>
          <label className="opts-field"><span>Prepared for</span><input value={fv} onChange={(e) => setFor(e.target.value)} placeholder="Client, lender or investor" maxLength={80} /></label>
        </div>
        <div><button type="submit" className="btn btn-ghost" disabled={!dirty}>{saved ? 'Saved' : 'Save'}</button></div>
      </form>
    </section>
  );
}

function MailIn() {
  const [info, setInfo] = useState(null);
  const [copied, setCopied] = useState(false);
  useEffect(() => { inboxInfo(false).then(setInfo).catch(() => setInfo({ ready: false })); }, []);
  const copy = async () => { try { await navigator.clipboard.writeText(info.address); } catch (e) { /* ignore */ } setCopied(true); setTimeout(() => setCopied(false), 1600); };
  return (
    <section className="acct-card" aria-label="Email it in">
      <strong>Email it in</strong>
      {info && info.ready && info.address ? <>
        <p className="acct-line muted" style={{ margin: '4px 0 10px' }}>Forward any email with an OM, rent roll or T12 attached to your private address. The X-Ray shows up in Your properties and we email you when it’s ready. Only email from your sign-in address is read, and files aren’t kept.</p>
        <div className="mailin-row"><code className="nx-code">{info.address}</code><button type="button" className="btn btn-ghost" onClick={copy}>{copied ? 'Copied' : 'Copy'}</button></div>
      </> : <p className="acct-line muted" style={{ margin: '4px 0 0' }}>{info ? 'Coming soon: forward an email with an OM, rent roll or T12 attached, and the report shows up in Your properties.' : 'Loading…'}</p>}
    </section>
  );
}

export default function Account({ search }) {
  const { account, loaded } = useAccount();
  // Signing in right here: keep the sign-in card up through About you, then show the account.
  const [signing, setSigning] = useState(false);
  useEffect(() => { if (loaded && !account) setSigning(true); }, [loaded, account]);
  const paid = search.get('paid') === '1';
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');

  // Right after checkout, Stripe's note can take a few seconds to arrive: check a few times.
  useEffect(() => {
    if (!paid) return undefined;
    let n = 0;
    const id = window.setInterval(() => { n += 1; refreshAccount(); if (n >= 8) window.clearInterval(id); }, 2500);
    return () => window.clearInterval(id);
  }, [paid]);

  const [activity, setActivity] = useState(null);
  const [moreSet, setMoreSet] = useState(false);
  const [allAct, setAllAct] = useState(false);
  const [syncBusy, setSyncBusy] = useState(false);
  const [syncErr, setSyncErr] = useState('');
  const email = account && account.email;
  useEffect(() => { if (email) getActivity().then(setActivity).catch(() => setActivity([])); }, [email, account && account.left]);
  const [nameIn, setNameIn] = useState(null);
  const [nameSaved, setNameSaved] = useState(false);
  const [coIn, setCoIn] = useState(null);
  const saveName = async (e) => { e.preventDefault(); try { await setPrefs({ name: String(nameIn == null ? a.name || '' : nameIn).trim(), company: String(coIn == null ? a.company || '' : coIn).trim() }); setNameIn(null); setCoIn(null); setNameSaved(true); setTimeout(() => setNameSaved(false), 2000); } catch (x) { /* ignore */ } };
  const toggleSync = async (want) => {
    setSyncErr('');
    if (!want && !window.confirm('Stop keeping your reports in your account? The copy in your account is deleted. The reports in this browser stay.')) return;
    setSyncBusy(true);
    try { await setSync(want); if (want) await pullNow(); } catch (e) { setSyncErr(e.message); }
    setSyncBusy(false);
  };
  const go = async (what, item) => {
    setErr(''); setBusy(what + (item || ''));
    try { await billing(what, item, '/account'); } catch (e) { setErr(e.message); setBusy(''); }
  };

  if (!loaded) return <main className="tool-main narrow"><p className="signin-wait" style={{ marginTop: 48 }}><Spinner size={16} /> Loading…</p></main>;
  if (!account || signing) return <main className="tool-main narrow"><SignInForm title="Sign in to your account" onDone={() => setSigning(false)} /></main>;

  const a = account;
  const isFree = a.plan === 'free';
  const usedLine = isFree
    ? (a.freeUsed >= a.freeTotal ? 'You’ve used your free property' : 'Your first property is free')
    : `${a.planLeft} of ${a.monthly} properties left this month · resets ${a.resets ? shortDate(a.resets) : firstOfNext()}`;
  const pct = isFree ? Math.min(1, a.freeUsed / a.freeTotal) : Math.min(1, a.usedMonth / Math.max(1, a.monthly));

  return (
    <main className="tool-main narrow acct">
      {paid ? <p className="acct-paid" role="status"><span className="signin-ic ok sm"><Check size={14} color="#FFFFFF" /></span>Thanks, your payment went through. If you were in the middle of a report, go back to that tab: it carries on by itself.</p> : null}
      <h1 className="page-title">Your account</h1>
      <p className="page-blurb">{a.email}</p>

      <section className="acct-card" aria-label="Your plan">
        <div className="acct-top">
          <div>
            <p className="sec-label" style={{ margin: 0 }}>Plan</p>
            <h2>{a.planName}{a.interval ? <span className="acct-ivl">{a.interval === 'year' ? 'Annual' : 'Monthly'}</span> : null}</h2>
          </div>
          {isFree ? <a className="btn btn-primary" {...linkProps('/pricing')}>See plans</a> : <a className="btn btn-ghost" {...linkProps('/pricing')}>Change plan</a>}
        </div>
        <div className="acct-meter" aria-hidden="true"><span style={{ width: (pct * 100).toFixed(1) + '%' }} /></div>
        <p className="acct-line">{usedLine}</p>
        {a.credits > 0 ? <p className="acct-line">Plus {a.credits} extra propert{a.credits === 1 ? 'y' : 'ies'}, used after your {isFree ? 'free one' : 'monthly ones'}. They never expire.</p> : null}
        {!isFree && a.renews ? <p className="acct-line muted">{a.cancelAt ? `Your plan ends ${fmtDate(a.cancelAt)}.` : `Renews ${fmtDate(a.renews)}.`}{a.status === 'past_due' ? ' Your last payment didn’t go through. Update your card under Billing.' : ''}</p> : null}
        <div className="acct-actions">
          <TopUp back="/account" />
          {a.billing ? <button type="button" className="btn btn-ghost" disabled={busy === 'portal'} onClick={() => go('portal')}>{busy === 'portal' ? 'Opening…' : 'Billing and receipts'}</button> : null}
        </div>
        {err ? <p className="signin-err" role="alert">{err}</p> : null}
      </section>

      <section className="acct-card" aria-label="Your reports on other devices">
        <label className="signin-check"><input type="checkbox" checked={!!a.sync} disabled={syncBusy} onChange={(e) => toggleSync(e.target.checked)} /> Keep my reports in my account</label>
        <p className="acct-line muted">{a.sync
          ? 'Your reports show on any device where you sign in. Your account keeps the reports, your underwriting and notes. Original files are kept only if you turn that on below. Turn this off to delete that copy.'
          : 'Off: your reports stay in this browser only. Turn it on to see them on your other devices. Your account would keep the reports, your underwriting and notes. Original files are kept only if you turn that on below.'}</p>
        {syncErr ? <p className="signin-err" role="alert">{syncErr}</p> : null}
      </section>

      <VaultCard />

      <ReportDefaults a={a} />

      {EMAIL_IN ? <MailIn /> : null}

      <section className="acct-card" aria-label="Key date reminders">
        <label className="signin-check"><input type="checkbox" checked={a.remind !== false} onChange={(e) => setPrefs({ remind: e.target.checked }).catch(() => {})} /> Email me the day before a key date</label>
        <p className="acct-line muted">Offer dates from OMs and any key dates you add to a property.</p>
      </section>

      <section className="acct-card" aria-label="About you">
        <form className="acct-about" onSubmit={saveName}>
          <strong>About you</strong>
          <div className="acct-about-row">
            <label><span>Name</span><input value={nameIn == null ? a.name || '' : nameIn} onChange={(e) => setNameIn(e.target.value)} placeholder="First and last name" maxLength={60} autoComplete="name" /></label>
            <label><span>Company</span><input value={coIn == null ? a.company || '' : coIn} onChange={(e) => setCoIn(e.target.value)} placeholder="Company" maxLength={80} autoComplete="organization" /></label>
            <button type="submit" className="btn btn-ghost" disabled={nameIn == null && coIn == null}>{nameSaved ? 'Saved' : 'Save'}</button>
          </div>
        </form>
      </section>

      <p><button type="button" className="textlink acct-moreset" aria-expanded={moreSet} onClick={() => setMoreSet(!moreSet)}>{moreSet ? 'Fewer settings' : 'More settings'}</button></p>
      {moreSet ? <>
      <section className="acct-card" aria-label="Activity">
        <p className="sec-label" style={{ margin: 0 }}>Activity</p>
        {activity == null ? <p className="acct-line muted"><Spinner size={14} /> Loading…</p>
          : !activity.length ? <p className="acct-line muted">Your reports and purchases will show here.</p>
          : <>
            <ul className="acct-act">
              {(allAct ? activity : activity.slice(0, 8)).map((e, i) => { const [what, how] = activityText(e); return <li key={i}><span className="acct-act-d">{shortDate(e.t)}</span><span className="acct-act-w">{what}</span><span className="acct-act-h">{how}</span></li>; })}
            </ul>
            {activity.length > 8 ? <button type="button" className="textlink acct-more" onClick={() => setAllAct(!allAct)}>{allAct ? 'Show less' : 'Show all ' + activity.length}</button> : null}
          </>}
        <p className="acct-line muted">Shows the type of report and the date, never the property or figures.{a.billing ? ' Receipts are under Billing and receipts.' : ''}</p>
      </section>

      <section className="acct-card" aria-label="Emails">
        {GROUP_CHAT ? <label className="signin-check"><input type="checkbox" checked={a.notify !== false} onChange={(e) => setPrefs({ notify: e.target.checked }).catch(() => {})} /> Email me when someone posts in my group chats</label> : null}
        <label className="signin-check"><input type="checkbox" checked={!!a.mkt} onChange={(e) => setMarketing(e.target.checked).catch(() => {})} /> Send me occasional perdoor news</label>
      </section>
      </> : null}


      <p><button type="button" className="ulink" onClick={async () => { await signOut(); navigate('/'); }}>Sign out</button></p>
    </main>
  );
}

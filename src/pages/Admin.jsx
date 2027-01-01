import { useEffect, useMemo, useState } from 'react';
import Wordmark from '../components/Wordmark.jsx';

// perdoor admin: one password, then activity, costs and sponsors. Data comes from /api/admin.
const api = async (method, body, qs = '') => {
  const r = await fetch('/api/admin' + qs, { method, headers: body ? { 'Content-Type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined, credentials: 'same-origin' });
  let j = {};
  try { j = await r.json(); } catch (e) { /* empty */ }
  return { status: r.status, ...j };
};
const usd = (v, d = 2) => '$' + (Number(v) || 0).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const int = (v) => (Number(v) || 0).toLocaleString('en-US');
const TYPE = { om: 'OM', rent_roll: 'Rent roll', t12: 'T12' };
const when = (t) => new Date(t).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/Phoenix' });

export default function Admin() {
  const [state, setState] = useState('checking'); // checking | signin | in
  const [configured, setConfigured] = useState(true);
  useEffect(() => {
    document.title = 'Admin · perdoor';
    let m = document.querySelector('meta[name=robots]');
    if (!m) { m = document.createElement('meta'); m.name = 'robots'; document.head.appendChild(m); }
    m.content = 'noindex, nofollow';
    api('GET', null, '?view=me').then((r) => { if (r.ok) setState('in'); else { setConfigured(r.configured !== false); setState('signin'); } });
  }, []);
  if (state === 'checking') return <div className="adm-center"><span className="adm-muted">Loading…</span></div>;
  if (state === 'signin') return <SignIn configured={configured} onIn={() => setState('in')} />;
  return <Dashboard onOut={() => setState('signin')} />;
}

function SignIn({ configured, onIn }) {
  const [pw, setPw] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const go = async (e) => {
    e.preventDefault();
    if (!pw) { setErr('Enter your password.'); return; }
    setBusy(true); setErr('');
    const r = await api('POST', { action: 'login', password: pw });
    setBusy(false);
    if (r.ok) onIn(); else setErr(r.error || 'Couldn’t sign in. Try again.');
  };
  return (
    <main className="adm-center">
      <form className="adm-login" onSubmit={go} aria-label="Admin sign in">
        <Wordmark width={130} per="#111827" door="#1E3A8A" label="perdoor" />
        <h1>Admin sign in</h1>
        {!configured ? <p className="adm-warn">No admin password is set yet. Add <code>ADMIN_PASSWORD</code> in Vercel → Settings → Environment Variables, then redeploy.</p> : null}
        <label htmlFor="adm-pw">Password</label>
        <input id="adm-pw" type="password" autoComplete="current-password" className="field" value={pw} onChange={(e) => { setPw(e.target.value); setErr(''); }} autoFocus />
        {err ? <p className="adm-err" role="alert">{err}</p> : null}
        <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
        <a href="/" className="adm-back">Back to perdoor.com</a>
      </form>
    </main>
  );
}

function Dashboard({ onOut }) {
  const [days, setDays] = useState(30);
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const load = () => api('GET', null, '?view=summary&days=' + days).then((r) => {
    if (r.status === 401) return onOut();
    if (r.error) setErr(r.error); else { setErr(''); setData(r); }
  });
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [days]);
  const out = async () => { await api('POST', { action: 'logout' }); onOut(); };

  const sum = useMemo(() => {
    if (!data) return null;
    const t = {};
    data.days.forEach((d) => Object.entries(d).forEach(([k, v]) => { if (k !== 'day') t[k] = (t[k] || 0) + (Number(v) || 0); }));
    const runs = t.runs || 0, fail = t.fail || 0, cost = (t.costMicros || 0) / 1e6;
    const views = t['ev:sponsor_view'] || 0, clicks = t['ev:sponsor_click'] || 0;
    const month = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Phoenix' }).slice(0, 7);
    const mtd = data.days.filter((d) => d.day.startsWith(month)).reduce((a, d) => a + (Number(d.costMicros) || 0) / 1e6, 0);
    const dom = Number(new Date().toLocaleDateString('en-CA', { timeZone: 'America/Phoenix' }).slice(8, 10));
    const [y, m] = month.split('-').map(Number);
    const dim = new Date(y, m, 0).getDate();
    return { t, runs, fail, ok: runs ? (runs - fail) / runs : 0, cost, avg: runs ? cost / runs : 0, views, clicks, ctr: views ? clicks / views : 0, mtd, proj: dom ? mtd / dom * dim : 0, avgSecs: runs ? (t.ms || 0) / runs / 1000 : 0 };
  }, [data]);

  return (
    <div className="adm">
      <header className="adm-top">
        <div className="adm-top-in">
          <a href="/" aria-label="perdoor home"><Wordmark width={100} per="#8E8A83" door="#FFFFFF" /></a>
          <span className="adm-tag">Admin</span>
          <span style={{ marginLeft: 'auto' }} />
          <select className="field adm-range" value={days} onChange={(e) => setDays(Number(e.target.value))} aria-label="Date range">
            <option value={7}>Last 7 days</option><option value={30}>Last 30 days</option><option value={90}>Last 90 days</option><option value={365}>Last 12 months</option>
          </select>
          <button type="button" className="adm-out" onClick={out}>Sign out</button>
        </div>
      </header>
      <main className="adm-main">
        <h1 className="sr-only">perdoor admin dashboard</h1>
        {err ? <p className="adm-warn">{err}</p> : null}
        <section className="adm-test">
          <div><strong>Test as a new customer</strong><span>Opens perdoor in test mode: a fresh start with your real reports set aside, simulated sign-in emails and payments, and Start over anytime. Exit test mode to get everything back.</span></div>
          <a className="btn btn-primary" href="/?preview=on" target="_blank" rel="noopener">Start test mode</a>
        </section>
        {data && !data.store ? <p className="adm-warn">The database isn’t connected, so there’s no activity to show yet.</p> : null}
        {!data ? <p className="adm-muted">Loading…</p> : <>
          <section className="adm-kpis">
            <Kpi label="X-Rays" value={int(sum.runs)} sub={`${Math.round(sum.ok * 100)}% worked · ${int(sum.t.asks || 0)} questions`} />
            <Kpi label="AI cost" value={usd(sum.cost)} sub={`${usd(sum.avg, 3)} per X-Ray`} />
            <Kpi label="This month" value={usd(sum.mtd)} sub={`on pace for ${usd(sum.proj)}`} />
            <Kpi label="Visits" value={int(sum.t['ev:visit'])} sub={`${int(sum.t['ev:upload'])} uploads`} />
            <Kpi label="Sponsor views" value={int(sum.views)} sub={`${int(sum.clicks)} clicks · ${(sum.ctr * 100).toFixed(1)}% CTR`} />
            <Kpi label="Avg time" value={sum.avgSecs ? Math.round(sum.avgSecs) + 's' : '—'} sub="per X-Ray" />
          </section>

          <Decide t={sum.t} runs={sum.runs} days={data.days.length} />

          {(() => { const t = data.days[data.days.length - 1] || {}; const runs = Number(t.runs) || 0, bad = Number(t.fail) || 0; return bad >= 3 && bad / Math.max(1, runs) > 0.2 ? <p className="adm-warn" role="alert">{bad} of today’s {runs} X-Rays didn’t work ({Math.round(bad / runs * 100)}%). Check “Recent X-Rays” below for the reasons.</p> : null; })()}
          <Limits limits={data.limits} today={data.days[data.days.length - 1]} onSaved={load} />

          <PrivateBeta />
          <Accounts />
          <Issues />
          <MarketData />
          <section className="adm-grid2">
            <Card title="X-Rays per day"><Bars days={data.days} get={(d) => Number(d.runs) || 0} fmt={int} /></Card>
            <Card title="AI cost per day"><Bars days={data.days} get={(d) => (Number(d.costMicros) || 0) / 1e6} fmt={(v) => usd(v)} /></Card>
          </section>

          <section className="adm-grid3">
            <Card title="By document">
              <List rows={[['OM', sum.t['type:om']], ['Rent roll', sum.t['type:rent_roll']], ['T12', sum.t['type:t12']], ['Didn’t work', sum.fail]]} />
            </Card>
            <Card title="Sharing and downloads">
              <List rows={[['Share links copied', sum.t['ev:share_copy']], ['Told a colleague', (sum.t['ev:tell_email'] || 0) + (sum.t['ev:tell_text'] || 0) + (sum.t['ev:tell_copy'] || 0)], ['Emailed / texted', (sum.t['ev:share_email'] || 0) + (sum.t['ev:share_text'] || 0)], ['Slack / LinkedIn', (sum.t['ev:share_slack'] || 0) + (sum.t['ev:share_linkedin'] || 0)], ['Shared links opened', sum.t['ev:shared_open']], ['PDF / Excel / print', `${int(sum.t['ev:download_pdf'])} / ${int((sum.t['ev:download_xlsx'] || 0) + (sum.t['ev:download_csv'] || 0))} / ${int(sum.t['ev:print'])}`]]} />
            </Card>
            <Card title="Top states (all time)">
              <List rows={Object.entries(data.states || {}).sort((a, b) => b[1] - a[1]).slice(0, 8)} empty="No locations yet." />
            </Card>
          </section>

          <Card title="Recent X-Rays" note="Newest first. No files, names or figures are kept.">
            <div className="adm-tablewrap" tabIndex={0} role="region" aria-label="Recent X-Rays table">
              <table className="adm-table">
                <thead><tr><th>When</th><th>What</th><th>Where</th><th className="r">Units</th><th>Result</th><th className="r">Time</th><th className="r">AI cost</th></tr></thead>
                <tbody>
                  {data.runs.length ? data.runs.slice(0, 100).map((r, i) => (
                    <tr key={i}>
                      <td>{when(r.t)}</td>
                      <td>{r.mode === 'ask' ? 'Question' : TYPE[r.type] || '—'}{r.compressed ? <small> · compressed</small> : null}</td>
                      <td>{[r.city, r.state].filter(Boolean).join(', ') || '—'}</td>
                      <td className="r">{r.units ? int(r.units) : '—'}</td>
                      <td>{r.ok ? <span className="adm-ok">Worked</span> : <span className="adm-bad">{r.err === 'not_supported' ? 'Not a deal doc' : 'Failed'}</span>}</td>
                      <td className="r">{r.ms ? Math.round(r.ms / 1000) + 's' : '—'}</td>
                      <td className="r">{usd(r.cost, 3)}</td>
                    </tr>
                  )) : <tr><td colSpan={7} className="adm-muted">No X-Rays yet.</td></tr>}
                </tbody>
              </table>
            </div>
          </Card>

          <Sponsors initial={data.sponsors} days={data.days} onSaved={load} />

          <p className="adm-foot">AI cost is estimated from token use at list price ($2 in / $10 out per million tokens). Hosting (Vercel) and the database (Upstash) are on free plans. Times are Arizona time.</p>
        </>}
      </main>
    </div>
  );
}

// The numbers that will decide sponsored vs. paid: is it used often, do people come back, does it spread.
function Decide({ t, runs, days }) {
  const n = (k) => Number(t[k]) || 0;
  const pct = (a, b) => (b ? Math.round(a / b * 100) + '%' : '—');
  const shares = n('ev:share_copy') + n('ev:share_email') + n('ev:share_text') + n('ev:share_slack') + n('ev:share_linkedin');
  const dls = n('ev:download_pdf') + n('ev:download_xlsx') + n('ev:download_csv') + n('ev:print');
  const per = (a) => (runs ? (a / runs).toFixed(2) : '—');
  const rows = [
    ['X-Rays per day', runs ? (runs / days).toFixed(1) : '—', `${int(n('type:om'))} OM · ${int(n('type:rent_roll'))} rent roll · ${int(n('type:t12'))} T12`],
    ['Return visits', pct(n('ev:visit_return'), n('ev:visit')), `${int(n('ev:visit_return'))} of ${int(n('ev:visit'))} visits were from browsers seen before`],
    ['Repeat users', pct(n('ev:upload_repeat'), n('ev:upload')), `${int(n('ev:upload_repeat'))} of ${int(n('ev:upload'))} uploads came from browsers that ran one before`],
    ['Shares per X-Ray', per(shares), `${int(shares)} shares (link, email, text)`],
    ['Downloads per X-Ray', per(dls), `${int(dls)} PDF, Excel or print`],
    ['Shared link → own X-Ray', pct(n('ev:upload_from_share'), n('ev:shared_open')), `${int(n('ev:upload_from_share'))} of ${int(n('ev:shared_open'))} people who opened a shared link then ran their own file`],
  ];
  return (
    <Card title="For the revenue decision" note="Return, repeat and shared-link counts started Dec 13, 2026.">
      <div className="adm-decide">
        {rows.map(([l, v, sub]) => <div key={l}><span>{l}</span><strong>{v}</strong><small>{sub}</small></div>)}
      </div>
    </Card>
  );
}
const Kpi = ({ label, value, sub }) => <div className="adm-kpi"><span>{label}</span><strong>{value}</strong><small>{sub}</small></div>;
// ZIP market data (Realtor.com): when it last loaded, and a button to load it now.
function MarketData() {
  const [m, setM] = useState(undefined);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  useEffect(() => { api('GET', null, '?view=rdc').then((r) => setM(r && !r.error ? r.meta : null)); }, []);
  const run = async () => {
    setBusy(true); setMsg('Loading… this can take a minute or two.');
    const r = await api('GET', null, '?job=rdc');
    setBusy(false);
    if (r && r.meta && !r.error) { setM(r.meta); setMsg('Done.'); } else setMsg((r && r.error) || 'That didn’t work.');
  };
  if (m === undefined) return null;
  return (
    <Card title="ZIP market data" note="Realtor.com® Economic Research listing data for the Location X-Ray. Loads itself on the 18th of each month.">
      <List rows={m ? [['Latest month', m.newest ? m.newest.slice(0, 4) + '-' + m.newest.slice(4) : '—'], ['ZIP codes', (m.zips || 0).toLocaleString('en-US')], ['Last loaded', when(m.ranAt)]] : [['Status', 'Not loaded yet']]} />
      <p style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap', margin: '12px 0 0' }}>
        <button type="button" className="btn btn-ghost" disabled={busy} onClick={run}>{busy ? 'Loading…' : 'Load it now'}</button>
        {msg ? <span style={{ fontSize: 13, color: 'var(--muted)' }}>{msg}</span> : null}
      </p>
    </Card>
  );
}

// Sign-ups: counts by plan, recent accounts, and a CSV of emails for marketing (opted-in only by default).
// "Something look wrong?" reports from users: what they picked and typed, newest first.
function Issues() {
  const [d, setD] = useState(null);
  useEffect(() => { api('GET', null, '?view=issues').then((r) => { if (!r.error) setD(r.issues || []); }); }, []);
  if (!d) return null;
  return (
    <Card title="Feedback" note={d.length ? 'Reports from users, newest first. Set ISSUES_EMAIL in Vercel to get each one by email.' : 'No reports yet. Set ISSUES_EMAIL in Vercel to get each one by email.'}>
      {d.length ? <div style={{ overflowX: 'auto' }}><table className="adm-table"><thead><tr><th>When</th><th>Report</th><th>Figure</th><th>Note</th></tr></thead><tbody>{d.map((x, i) => <tr key={i}><td>{new Date(x.at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</td><td>{x.kind}</td><td>{x.figure}</td><td style={{ whiteSpace: 'pre-wrap' }}>{x.note}</td></tr>)}</tbody></table></div> : null}
    </Card>
  );
}

// Private beta: the switch, invite links (one per person or group), and who's using it.
function PrivateBeta() {
  const [d, setD] = useState(null);
  const [label, setLabel] = useState('');
  const [msg, setMsg] = useState('');
  const [copied, setCopied] = useState('');
  const [emails, setEmails] = useState('');
  const load = () => api('GET', null, '?view=beta').then((r) => { if (!r.error) setD(r); });
  useEffect(() => { load(); }, []);
  const act = async (body) => { setMsg(''); const r = await api('POST', { action: 'beta', ...body }); if (r.error) setMsg(r.error); else if (r.beta) setD(r.beta); return r; };
  const linkOf = (code) => window.location.origin + '/?invite=' + code;
  const copy = async (code) => { try { await navigator.clipboard.writeText(linkOf(code)); } catch (e) { /* ignore */ } setCopied(code); setTimeout(() => setCopied(''), 1500); };
  if (!d) return null;
  return (
    <Card title="Private beta" note={d.on ? 'On: only approved emails, invite links and existing accounts can sign up or run X-Rays.' : 'Off: anyone can use perdoor.'}>
      <p style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', margin: '0 0 14px' }}>
        <button type="button" className={'btn ' + (d.on ? 'btn-ghost' : 'btn-primary')} onClick={() => act({ op: d.on ? 'off' : 'on' })}>{d.on ? 'Turn the beta off' : 'Turn the beta on'}</button>
        <span className="adm-muted">{d.on ? 'The home page and header show “Private beta”.' : 'Turn it on before you send invites.'}</span>
      </p>
      <h3 className="adm-sub">Approved emails</h3>
      <p className="adm-muted" style={{ margin: '0 0 8px' }}>People on this list sign in with their email and they’re in: no invite link needed, on any device. Payments are off while PAYWALL is off, so they use everything free.</p>
      <form style={{ display: 'flex', gap: 8, flexWrap: 'wrap', margin: '0 0 10px' }} onSubmit={async (e) => { e.preventDefault(); const r = await act({ op: 'allow', emails }); if (r.ok) setEmails(''); }}>
        <input className="field" style={{ flex: '1 1 320px' }} value={emails} onChange={(e) => setEmails(e.target.value)} placeholder="Emails, separated by commas or spaces" />
        <button type="submit" className="btn btn-primary">Approve</button>
      </form>
      {(d.allowed || []).length ? <div style={{ overflowX: 'auto', margin: '0 0 18px' }}><table className="adm-table"><thead><tr><th>Email</th><th>Signed in</th><th>X-Rays</th><th>Last used</th><th /></tr></thead><tbody>
        {d.allowed.map((x) => <tr key={x.email}>
          <td><strong>{x.email}</strong></td>
          <td>{x.joined ? 'Yes' : <span className="adm-muted">not yet</span>}</td>
          <td>{x.runs}</td>
          <td>{x.last ? when(x.last) : <span className="adm-muted">never</span>}</td>
          <td><button type="button" className="btn btn-ghost" onClick={() => act({ op: 'drop', email: x.email })}>Remove</button></td>
        </tr>)}
      </tbody></table></div> : <p className="adm-muted" style={{ margin: '0 0 18px' }}>No approved emails yet.</p>}
      <h3 className="adm-sub">Invite links</h3>
      <form style={{ display: 'flex', gap: 8, flexWrap: 'wrap', margin: '0 0 12px' }} onSubmit={async (e) => { e.preventDefault(); const r = await act({ op: 'invite', label }); if (r.code) { setLabel(''); copy(r.code); } }}>
        <input className="field" style={{ flex: '1 1 240px' }} value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Who it’s for, e.g. Jane Smith or Berkadia team" maxLength={60} />
        <button type="submit" className="btn btn-primary">Make an invite link</button>
      </form>
      {msg ? <p className="adm-warn">{msg}</p> : null}
      {d.codes.length ? <div style={{ overflowX: 'auto' }}><table className="adm-table"><thead><tr><th>For</th><th>Signed up</th><th>X-Rays</th><th>Last used</th><th /></tr></thead><tbody>
        {d.codes.map((c) => <tr key={c.code} style={c.off ? { opacity: 0.5 } : null}>
          <td><strong>{c.label}</strong><br /><small className="adm-muted">{c.code}</small></td>
          <td>{c.emails.length ? c.emails.join(', ') : <span className="adm-muted">not yet</span>}</td>
          <td>{c.runs}</td>
          <td>{c.last ? when(c.last) : <span className="adm-muted">never</span>}</td>
          <td style={{ whiteSpace: 'nowrap' }}><button type="button" className="btn btn-ghost" onClick={() => copy(c.code)}>{copied === c.code ? 'Copied' : 'Copy link'}</button> <button type="button" className="btn btn-ghost" onClick={() => act({ op: 'toggle-invite', code: c.code })}>{c.off ? 'Turn back on' : 'Pause'}</button></td>
        </tr>)}
      </tbody></table></div> : <p className="adm-muted">No invites yet. Make one per person (or per group) so you can see who’s using it.</p>}
      <p className="adm-muted" style={{ marginTop: 10 }}>“Something’s off” reports from the end of each report show under Issues.</p>
    </Card>
  );
}

function Accounts() {
  const [d, setD] = useState(null);
  useEffect(() => { api('GET', null, '?view=accounts').then((r) => { if (!r.error) setD(r); }); }, []);
  if (!d) return null;
  const pvN = (d.accounts || []).filter((x) => x.pv).length;
  const a = (d.accounts || []).filter((x) => !x.pv);
  const n = (p) => a.filter((x) => x.plan === p).length;
  const mrr = a.reduce((t, x) => t + (x.plan === 'pro' ? (x.interval === 'year' ? 190 / 12 : 19) : x.plan === 'plus' ? (x.interval === 'year' ? 390 / 12 : 39) : 0), 0);
  const subs = d.subscribers || [];
  // Everyone who asked for email: newsletter sign-ups plus accounts that ticked product news, once each.
  const optedIn = (() => { const m = new Map(); subs.forEach((x) => m.set(x.email.toLowerCase(), [x.email, 'newsletter', new Date(x.at).toISOString().slice(0, 10)])); a.filter((x) => x.mkt).forEach((x) => { if (!m.has(x.email.toLowerCase())) m.set(x.email.toLowerCase(), [x.email, 'account', new Date(x.created).toISOString().slice(0, 10)]); }); return [...m.values()]; })();
  const listCsv = () => {
    const rows = [['email', 'source', 'joined']].concat(optedIn);
    const blob = new Blob([rows.map((r) => r.map((c) => '"' + String(c).replace(/"/g, '""') + '"').join(',')).join('\n')], { type: 'text/csv' });
    const u = URL.createObjectURL(blob); const l = document.createElement('a'); l.href = u; l.download = 'perdoor-email-list-' + new Date().toISOString().slice(0, 10) + '.csv'; l.click(); setTimeout(() => URL.revokeObjectURL(u), 2000);
  };
  const csv = (all) => {
    const rows = [['name', 'company', 'email', 'plan', 'billing', 'signed_up', 'free_used', 'credits', 'product_news']].concat(a.filter((x) => all || x.mkt).map((x) => [x.name || '', x.company || '', x.email, x.plan, x.interval, new Date(x.created).toISOString().slice(0, 10), x.freeUsed, x.credits, x.mkt ? 'yes' : 'no']));
    const blob = new Blob([rows.map((r) => r.map((c) => '"' + String(c).replace(/"/g, '""') + '"').join(',')).join('\n')], { type: 'text/csv' });
    const u = URL.createObjectURL(blob); const l = document.createElement('a'); l.href = u; l.download = 'perdoor-accounts-' + new Date().toISOString().slice(0, 10) + '.csv'; l.click(); setTimeout(() => URL.revokeObjectURL(u), 1000);
  };
  return (
    <Card title="Accounts" note={(d.paywall ? 'Paid plans are on.' : 'Paid plans are off (PAYWALL isn’t set to on).') + (pvN ? ' ' + pvN + ' preview account' + (pvN === 1 ? '' : 's') + ' not counted.' : '')}>
      <List rows={[['Sign-ups', a.length], ['Free', n('free')], ['Pro', n('pro')], ['Pro Plus', n('plus')], ['Free users out of X-Rays', a.filter((x) => x.plan === 'free' && x.freeUsed >= 3).length], ['Monthly recurring revenue', usd(mrr, 0)]]} />
      <p style={{ display: 'flex', gap: 10, flexWrap: 'wrap', margin: '12px 0 0' }}>
        <button type="button" className="btn btn-ghost" onClick={listCsv} disabled={!optedIn.length}>Download email list ({optedIn.length}: {subs.length} newsletter sign-ups, {optedIn.length - subs.length} more from accounts)</button>
        <button type="button" className="btn btn-ghost" onClick={() => csv(true)} disabled={!a.length}>All accounts</button>
      </p>
      {a.length ? <div style={{ overflowX: "auto", marginTop: 12 }}><table className="adm-table"><thead><tr><th>Name</th><th>Company</th><th>Email</th><th>Plan</th><th>Signed up</th><th>X-Rays</th><th>Last X-Ray</th></tr></thead><tbody>{a.slice(0, 40).map((x) => <tr key={x.email}><td>{x.name || <span className="adm-muted">—</span>}</td><td>{x.company || <span className="adm-muted">—</span>}</td><td>{x.email}</td><td>{x.plan === 'plus' ? 'Pro Plus' : x.plan === 'pro' ? 'Pro' : 'Free'}{x.interval ? ' · ' + (x.interval === 'year' ? 'annual' : 'monthly') : ''}</td><td>{when(x.created)}</td><td>{x.runs}</td><td>{x.lastRun ? when(x.lastRun) : '—'}</td></tr>)}</tbody></table></div> : null}
    </Card>
  );
}

const Card = ({ title, note, children }) => <section className="adm-card"><div className="adm-card-h"><h2>{title}</h2>{note ? <small>{note}</small> : null}</div>{children}</section>;
const List = ({ rows, empty = '—' }) => (rows.length ? <ul className="adm-list">{rows.map(([k, v]) => <li key={k}><span>{k}</span><b>{typeof v === 'string' ? v : int(v)}</b></li>)}</ul> : <p className="adm-muted">{empty}</p>);

function Bars({ days, get, fmt }) {
  const vals = days.map(get);
  const max = Math.max(...vals, 0);
  const total = vals.reduce((a, b) => a + b, 0);
  const label = (d) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  return (
    <div>
      <div className="adm-bars" role="img" aria-label={`Total ${fmt(total)}`}>
        {days.map((d, i) => <span key={d.day} title={`${label(d.day)}: ${fmt(vals[i])}`} style={{ height: max ? Math.max(vals[i] ? 4 : 0, vals[i] / max * 100) + '%' : 0 }} />)}
      </div>
      <div className="adm-bars-x"><span>{label(days[0].day)}</span><span>Total {fmt(total)} · peak {fmt(max)}</span><span>{label(days[days.length - 1].day)}</span></div>
    </div>
  );
}

const blank = () => ({ id: '', live: false, name: '', logo: '', line: '', url: 'https://', cta: 'Learn more', target: {} });

// Daily limits: a site-wide AI spend cap and a per-visitor cap. Warns as today's spend nears the cap.
function Limits({ limits, today, onSaved }) {
  const [v, setV] = useState(() => ({ capUsd: String(limits ? limits.capUsd : 40), perDay: String(limits ? limits.perDay : 20), asksPerDay: String(limits ? limits.asksPerDay : 60) }));
  const [msg, setMsg] = useState('');
  const spent = ((today && Number(today.costMicros)) || 0) / 1e6;
  const cap = limits ? Number(limits.capUsd) : 0;
  const share = cap > 0 ? spent / cap : 0;
  const save = async () => {
    setMsg('Saving…');
    const r = await fetch('/api/admin', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'limits', capUsd: v.capUsd, perDay: v.perDay, asksPerDay: v.asksPerDay }) }).then((x) => x.json()).catch(() => ({}));
    setMsg(r.ok ? 'Saved. Takes effect right away.' : r.error || 'Couldn’t save.');
    if (r.ok && onSaved) onSaved();
  };
  const f = (k, label, pre, suf) => <label className="adm-lim-f"><span>{label}</span><span className="adm-lim-in">{pre ? <em>{pre}</em> : null}<input inputMode="decimal" value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value.replace(/[^0-9.]/g, '') })} />{suf ? <em>{suf}</em> : null}</span></label>;
  return (
    <Card title="Daily limits" note="Keeps the free tool free. Resets at midnight Arizona time.">
      {share >= 1 ? <p className="adm-warn" role="alert">Today’s AI spend ({usd(spent)}) has hit the {usd(cap)} cap. New X-Rays are paused until tomorrow.</p>
        : share >= 0.8 ? <p className="adm-warn" role="alert">Today’s AI spend is {usd(spent)}, {Math.round(share * 100)}% of the {usd(cap)} cap.</p> : null}
      <div className="adm-lim">
        <div className="adm-lim-now"><span>Spent today</span><strong>{usd(spent)}</strong><small>{cap > 0 ? `of ${usd(cap)} cap` : 'no cap set'}</small><i><b style={{ width: Math.min(100, share * 100) + '%', background: share >= 0.8 ? '#B45309' : 'var(--navy)' }} /></i></div>
        {f('capUsd', 'Daily AI spend cap', '$')}
        {f('perDay', 'X-Rays per visitor per day')}
        {f('asksPerDay', 'Questions per visitor per day')}
        <button type="button" className="btn btn-primary" onClick={save}>Save limits</button>
      </div>
      {msg ? <p className="adm-muted" role="status" style={{ margin: '8px 0 0' }}>{msg}</p> : null}
    </Card>
  );
}

function Sponsors({ initial, days, onSaved }) {
  const [list, setList] = useState(() => (initial || []).map((s) => ({ ...s, target: s.target || {} })));
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const stats = useMemo(() => {
    const o = {};
    days.forEach((d) => Object.entries(d).forEach(([k, v]) => { const m = /^sp:(.+):(v|c)$/.exec(k); if (m) { o[m[1]] = o[m[1]] || { v: 0, c: 0 }; o[m[1]][m[2]] += Number(v) || 0; } }));
    return o;
  }, [days]);
  const upd = (i, patch) => { setList((l) => l.map((s, j) => (j === i ? { ...s, ...patch } : s))); setDirty(true); setMsg(''); };
  const updT = (i, patch) => upd(i, { target: { ...list[i].target, ...patch } });
  const logoFile = (i, f) => {
    if (!f) return;
    if (f.size > 200 * 1024) { setMsg('That logo is over 200 KB. Use a smaller PNG or SVG.'); return; }
    const r = new FileReader();
    r.onload = () => upd(i, { logo: String(r.result) });
    r.readAsDataURL(f);
  };
  const save = async () => {
    setBusy(true); setMsg('');
    const r = await api('POST', { action: 'sponsors', sponsors: list });
    setBusy(false);
    if (r.ok) { setList(r.sponsors); setDirty(false); setMsg('Saved. Changes show on the site within a minute.'); onSaved && onSaved(); }
    else setMsg(r.error || 'Couldn’t save. Try again.');
  };
  return (
    <Card title="Sponsors" note="Live sponsors show on perdoor.com. Others show only on the test address (perdoor-nine.vercel.app).">
      <div className="adm-sponsors">
        {list.map((s, i) => {
          const st = stats[s.id] || { v: 0, c: 0 };
          return (
            <div key={i} className={'adm-sp' + (s.live ? ' live' : '')}>
              <div className="adm-sp-h">
                <div className="adm-sp-logo">{s.logo ? <img src={s.logo} alt="" /> : <span>{(s.name || '?').slice(0, 1)}</span>}</div>
                <div style={{ minWidth: 0 }}><strong>{s.name || 'New sponsor'}</strong><small>{int(st.v)} views · {int(st.c)} clicks · {st.v ? (st.c / st.v * 100).toFixed(1) : '0.0'}% CTR</small></div>
                <label className="adm-switch"><input type="checkbox" checked={!!s.live} onChange={(e) => upd(i, { live: e.target.checked })} /><span>{s.live ? 'Live' : 'Test only'}</span></label>
              </div>
              <div className="adm-form">
                <Field label="Company name"><input className="field" value={s.name} onChange={(e) => upd(i, { name: e.target.value })} /></Field>
                <Field label="Link"><input className="field" value={s.url} onChange={(e) => upd(i, { url: e.target.value })} placeholder="https://" /></Field>
                <Field label="Line of text" wide><input className="field" value={s.line} maxLength={240} onChange={(e) => upd(i, { line: e.target.value })} /></Field>
                <Field label="Button text"><input className="field" value={s.cta} maxLength={40} onChange={(e) => upd(i, { cta: e.target.value })} /></Field>
                <Field label="Logo (PNG, JPG or SVG, under 200 KB)">
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <label className="btn btn-ghost adm-file">Upload<input type="file" accept="image/png,image/jpeg,image/svg+xml,image/webp" onChange={(e) => logoFile(i, e.target.files[0])} /></label>
                    {s.logo ? <button type="button" className="textlink" onClick={() => upd(i, { logo: '' })}>Remove</button> : <span className="adm-muted">None, shows the name</span>}
                  </div>
                </Field>
                <Field label="Only in these states (blank = all)"><input className="field" value={(s.target.states || []).join(', ')} onChange={(e) => updT(i, { states: e.target.value.toUpperCase().split(/[^A-Z]+/).filter(Boolean) })} placeholder="AZ, TX, CO" /></Field>
                <Field label="Deal size, units (blank = any)">
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <input className="field" inputMode="numeric" value={s.target.minUnits || ''} onChange={(e) => updT(i, { minUnits: e.target.value.replace(/\D/g, '') })} placeholder="Min" />
                    <span className="adm-muted">to</span>
                    <input className="field" inputMode="numeric" value={s.target.maxUnits || ''} onChange={(e) => updT(i, { maxUnits: e.target.value.replace(/\D/g, '') })} placeholder="Max" />
                  </div>
                </Field>
              </div>
              <button type="button" className="textlink adm-del" onClick={() => { if (window.confirm(`Remove ${s.name || 'this sponsor'}?`)) { setList((l) => l.filter((_, j) => j !== i)); setDirty(true); } }}>Remove sponsor</button>
            </div>
          );
        })}
        <div className="adm-sp-actions">
          <button type="button" className="btn btn-ghost" onClick={() => { setList((l) => [...l, blank()]); setDirty(true); }}>+ Add sponsor</button>
          <button type="button" className="btn btn-primary" disabled={busy || !dirty} onClick={save}>{busy ? 'Saving…' : 'Save sponsors'}</button>
          {msg ? <span className="adm-msg" role="status">{msg}</span> : null}
        </div>
      </div>
    </Card>
  );
}
const Field = ({ label, wide, children }) => <label className={'adm-field' + (wide ? ' wide' : '')}><span>{label}</span>{children}</label>;

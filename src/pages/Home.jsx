import ToolGlyph from '../components/ToolGlyph.jsx';
import Wordmark from '../components/Wordmark.jsx';
import DropZone from '../components/DropZone.jsx';
import { Lock, Check, Arrow, House, Gift, Chat, Close } from '../components/icons.jsx';
import { XRAYS } from '../lib/tools.js';
import { linkProps, navigate } from '../lib/router.js';
import { setPending } from '../lib/pending.js';
import { useState } from 'react';
import HomeSponsor from '../components/HomeSponsor.jsx';
import { SPONSORS_ON } from '../lib/sponsors.js';
import { useAccount } from '../lib/account.js';
import { AccountNav } from '../components/Chrome.jsx';
import { listRecent, removeRecent, toggleStar, groupOf, openHref } from '../xray/recent.js';

// Units for a saved run: what was typed, else what the summary line recorded.
const unitsOf = (r) => { if (Number(r.units) > 0) return Number(r.units).toLocaleString('en-US'); const m = /([\d,]+) units/.exec(r.detail || ''); return m ? m[1] : ''; };
const clock = (t) => new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
// Today, Yesterday, then the date.
const when = (t) => {
  const d = new Date(t), now = new Date();
  const days = Math.round((new Date(now.toDateString()) - new Date(d.toDateString())) / 86400000);
  return days === 0 ? 'Today' : days === 1 ? 'Yesterday' : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
};

export default function Home({ onFeedback }) {
  const { paywall } = useAccount();
  const onFile = (f) => { setPending(f); navigate('/x-ray'); };
  const [recent, setRecent] = useState(listRecent);
  // One row per property: its most recently changed case, with a count when there are several.
  const groups = (() => { const m = new Map(); recent.forEach((x) => { const g = groupOf(x); const had = m.get(g); if (!had) m.set(g, { r: x, n: 1, all: [x] }); else { had.n += 1; had.all.push(x); if ((x.updated || x.when || 0) > (had.r.updated || had.r.when || 0)) had.r = x; } }); return [...m.values()]; })();
  const [confirming, setConfirming] = useState(null); // url of the run waiting for a yes
  return (
    <main>
      <section className="hero" aria-label="Upload a document">
        <div className="hero-photo" aria-hidden="true" />
        <div className="wrap hero-nav"><AccountNav dark /></div>
        <div className="wrap hero-in">
          <div className="hero-copy">
            <div className="hero-mark"><Wordmark width="100%" per="#8E8A83" door="#FFFFFF" label="perdoor" /><span className="scan" aria-hidden="true" /></div>
            <h1>Drop in a deal.<br /><span className="sky">{paywall ? 'Get the snapshot.' : 'Get the snapshot. Free.'}</span></h1>
            <p className="lede">Upload an OM, rent roll or T12 and get the numbers, the gaps and the questions to ask in about 90 seconds. Every X-Ray is saved in your browser and shares in one private link.{paywall ? ' Your first 3 X-Rays are free.' : ''}</p>
          </div>
          <div className="drop-col">
            <div className="drop-card">
              <DropZone onFile={onFile} />
            </div>
            <p className="priv"><Lock size={14} color="#D4DAE6" /><span><strong>Private.</strong> Read once, then deleted. Never stored or used to train AI. No cookies or trackers. <a className="priv-link" {...linkProps('/your-data')}>How it works</a></span></p>
          </div>
        </div>
      </section>

      <HomeSponsor />
      <section className="wrap tools" aria-label="Tools">
        {recent.length ? (
          <section className="recent" aria-label="Your recent X-Rays">
            <div className="recent-head"><p className="sec-label" style={{ margin: 0 }}>Your X-Rays</p><span className="recent-sub">Saved in this browser. Come back anytime.</span></div>
            <div className="recent-list">
              {groups.map(({ r, n, all }) => {
                const to = openHref(r);
                return (
                  <div key={r.id} className="recent-wrap">
                    <a className="recent-item" href={to} onClick={(e) => { e.preventDefault(); window.location.assign(to); }}>
                      <span className="recent-type">{String(r.title || 'X-Ray').replace(/ X-Ray$/, '')}</span>
                      <span className="recent-main"><strong>{r.name}{unitsOf(r) ? <span className="recent-units"> – {unitsOf(r)} units</span> : null}{n > 1 ? <span className="recent-cases">{n} cases</span> : null}</strong>{r.detail ? <small>{String(r.detail).replace(/^\s*[\d,]+ units(\s·\s)?/, '')}</small> : null}</span>
                      <span className="recent-date">{r.updated ? <><em>Updated</em>{when(r.updated) + ', ' + clock(r.updated)}<small className="recent-orig">Run {when(r.when) + ', ' + clock(r.when)}</small></> : when(r.when)}</span>
                    </a>
                    <div className="recent-peek" aria-hidden="true">
                      <div className="rp-h"><strong>{r.name}</strong>{unitsOf(r) && !/units/.test(r.facts || '') ? <span> – {unitsOf(r)} units</span> : null}</div>
                      {r.facts ? <div className="rp-f">{r.facts}</div> : null}
                      {r.keys && r.keys.length ? <div className="rp-k">{r.keys.map(([l, v]) => <div key={l}><span>{l}</span><b>{v}</b></div>)}</div> : (r.detail ? <div className="rp-f">{r.detail}</div> : null)}
                      {all.filter((x) => x.uw).length ? <div className="rp-uw">{all.filter((x) => x.uw).sort((a2, b2) => (a2.case ? 1 : 0) - (b2.case ? 1 : 0)).map((x) => <div key={x.id}><em>{x.case || (n > 1 ? 'Base' : 'Your underwriting')}</em>{x.uw}</div>)}</div> : null}
                      <div className="rp-d">Run {when(r.when) + ', ' + clock(r.when)}{r.updated ? ' · Updated ' + when(r.updated) + ', ' + clock(r.updated) : ''}{n > 1 ? ' · ' + n + ' cases' : ''}</div>
                    </div>
                    <button type="button" className={'recent-star' + (r.starred ? ' on' : '')} aria-pressed={!!r.starred} aria-label={(r.starred ? 'Unstar ' : 'Star ') + r.name} title={r.starred ? 'Starred: kept at the front' : 'Star to keep it'} onClick={() => setRecent(toggleStar(r.id))}>
                      <svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5l2.6 5.3 5.9.9-4.25 4.15 1 5.85L12 16.9l-5.25 2.8 1-5.85L3.5 9.7l5.9-.9z" fill={r.starred ? '#1E3A8A' : 'none'} stroke={r.starred ? '#1E3A8A' : 'currentColor'} strokeWidth="1.8" strokeLinejoin="round" /></svg>
                    </button>
                    <button type="button" className="recent-x" aria-label={'Remove ' + r.name + ' from recent X-Rays'} title="Remove" onClick={() => setConfirming(r.id)}><Close size={13} /></button>
                    {confirming === r.id ? (
                      <div className="recent-confirm" role="alertdialog" aria-label={'Remove ' + r.name + '?'} onKeyDown={(e) => { if (e.key === 'Escape') setConfirming(null); }}>
                        <span>Remove <strong>{r.name}</strong>{n > 1 ? ' and its ' + n + ' cases' : ''}? This can’t be undone.</span>
                        <button type="button" className="rc-yes" autoFocus onClick={() => { setRecent(removeRecent(r.id)); setConfirming(null); }}>Remove</button>
                        <button type="button" className="rc-no" onClick={() => setConfirming(null)}>Cancel</button>
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </section>
        ) : null}
        <section className="tools-band" aria-label="What you get back" style={{ display: 'flex', flexDirection: 'column', gap: 28 }}>
          <div className="tools-lead"><h2 className="h2-big">What you get back in <span className="accent">90 seconds</span></h2><p className="tools-sub">The same clean format every time, saved in one place to come back to, shared in one private link, and exported to Excel with live formulas. No digging through old AI chats.</p></div>
          <div className="prev-grid">
            {XRAYS.filter((t) => !t.hidden).map((t) => (
              <article key={t.id} className="pcard">
                <div className="pcard-head"><span className="pcard-name">{t.main} <span className="xr">X-Ray</span></span><span className="pcard-for">{{ om: 'From your offering memorandum', rrm: 'From your rent roll', tm: 'From your 12-month operating statement', loc: 'From a street address and ZIP' }[t.id]}</span></div>
                <a className="pcard-prev" {...linkProps(t.path + '?sample=1')} aria-label={'See a sample ' + t.name}>
                  <ToolGlyph type={t.type} />
                </a>
                <div className="pcard-body">
                  <ul className="checks">{t.rows.map((r) => <li key={r}><Check size={18} color="#1E3A8A" />{r}</li>)}<li className="checks-more"><span aria-hidden="true">+</span>And more in the full report</li></ul>
                  {t.input === 'address'
                    ? <span className="pcard-links"><a className="btn btn-ghost pcard-go" {...linkProps(t.path)}>Enter an address</a><a className="textlink" style={{ textDecoration: 'none' }} {...linkProps(t.path + '?sample=1')}>See a full sample<Arrow size={15} /></a></span>
                    : <a className="textlink" style={{ textDecoration: 'none' }} {...linkProps(t.path + '?sample=1')}>See a full sample<Arrow size={15} /></a>}
                </div>
              </article>
            ))}
          </div>
        </section>


        <div className="facts">
          <div className="fact"><span className="ic"><House color="#8C95A8" /></span><div><strong>Built by an operator</strong><span className="t">35+ years in multifamily. It gives you what you need in a simple, clean format.</span></div></div>
          {SPONSORS_ON ? <div className="fact"><span className="ic"><Gift color="#8C95A8" /></span><div><strong>How it’s free</strong><span className="t">A few small, clearly labeled mentions from hand-picked, top-tier industry sponsors we vet ourselves. Sponsors never see your files or your numbers. <a className="ulink" href="mailto:hello@perdoor.com?subject=Sponsoring%20perdoor">Want to sponsor?</a></span></div></div> : paywall ? <div className="fact"><span className="ic"><Gift color="#8C95A8" /></span><div><strong>3 free X-Rays</strong><span className="t">Sign in with just your email, no password or card. Then Pro from $19 a month, or $5 for a single X-Ray. <a className="ulink" {...linkProps('/pricing')}>See pricing</a></span></div></div> : <div className="fact"><span className="ic"><Gift color="#8C95A8" /></span><div><strong>Free to use</strong><span className="t">No fees, no paywall and no login. Run as many deals as you like.</span></div></div>}
          <div className="fact"><span className="ic"><Chat color="#8C95A8" /></span><div><strong>Ideas or corrections?</strong><span className="t">A tool you wish we had, or a number that looks off. <button type="button" className="ulink" onClick={onFeedback}>Tell us</button></span></div></div>
        </div>
      </section>
    </main>
  );
}

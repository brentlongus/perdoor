import Wordmark from '../components/Wordmark.jsx';
import DropZone from '../components/DropZone.jsx';
import { Lock, Clock, Check, Arrow, House, Gift, Chat, Close } from '../components/icons.jsx';
import { XRAYS } from '../lib/tools.js';
import { linkProps, navigate } from '../lib/router.js';
import { setPending } from '../lib/pending.js';
import { useState } from 'react';
import { listRecent, removeRecent, toggleStar } from '../xray/recent.js';

export default function Home({ onFeedback }) {
  const onFile = (f) => { setPending(f); navigate('/x-ray'); };
  const [recent, setRecent] = useState(listRecent);
  return (
    <main>
      <section className="hero" aria-label="Upload a document">
        <div className="wrap hero-in">
          <div className="hero-copy">
            <div className="hero-mark"><Wordmark width="100%" per="#8E8A83" door="#FFFFFF" label="perdoor" /><span className="scan" aria-hidden="true" /></div>
            <h1>Drop in a deal.<br /><span className="sky">Get the snapshot. Free.</span></h1>
            <p className="lede">Upload an OM, rent roll or T12. perdoor X-Rays it in about 90 seconds: the numbers, the gaps and the questions to ask.</p>
            <p className="priv"><Lock size={15} color="#9DB4FF" /><span><strong>Private.</strong> Read once, then deleted. Never stored, shared or used to train AI.</span></p>
          </div>
          <div className="drop-card">
            <DropZone onFile={onFile} />
            <div className="drop-foot">
              <span><b>PDF</b><b>Excel</b><b>CSV</b><small>up to 150 MB</small></span>
              <span className="drop-time"><Clock size={14} color="#1E3A8A" />Results in about 90 seconds</span>
            </div>
          </div>
        </div>
      </section>

      <section className="wrap tools" aria-label="Tools">
        {recent.length ? (
          <section className="recent" aria-label="Your recent X-Rays">
            <div className="recent-head"><p className="sec-label" style={{ margin: 0 }}>Your recent X-Rays</p><span className="recent-private" title="Saved in this browser only. perdoor doesn’t keep your runs, and no one else can see them." tabIndex={0}><Lock size={12} color="#1E3A8A" />Only on this device</span></div>
            <div className="recent-list">
              {recent.map((r) => {
                const to = (() => { try { const u = new URL(r.url, window.location.origin); u.searchParams.set('mine', '1'); return u.pathname + u.search + u.hash; } catch (e) { return r.url; } })();
                return (
                  <div key={r.url} className="recent-wrap">
                    <a className="recent-item" href={to} onClick={(e) => { e.preventDefault(); window.location.assign(to); }}>
                      <span className="recent-kind"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><path d="M14 3v5h5" /></svg>{String(r.title || 'X-Ray')}<i>·</i>{new Date(r.when).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</span>
                      <strong>{r.name}</strong>
                    </a>
                    <button type="button" className={'recent-star' + (r.starred ? ' on' : '')} aria-pressed={!!r.starred} aria-label={(r.starred ? 'Unstar ' : 'Star ') + r.name} title={r.starred ? 'Starred: kept at the front' : 'Star to keep it'} onClick={() => setRecent(toggleStar(r.url))}>
                      <svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5l2.6 5.3 5.9.9-4.25 4.15 1 5.85L12 16.9l-5.25 2.8 1-5.85L3.5 9.7l5.9-.9z" fill={r.starred ? '#1E3A8A' : 'none'} stroke={r.starred ? '#1E3A8A' : 'currentColor'} strokeWidth="1.8" strokeLinejoin="round" /></svg>
                    </button>
                    <button type="button" className="recent-x" aria-label={'Remove ' + r.name + ' from recent X-Rays'} title="Remove" onClick={() => setRecent(removeRecent(r.url))}><Close size={13} /></button>
                  </div>
                );
              })}
            </div>
          </section>
        ) : null}
        <section aria-label="What you get back" style={{ display: 'flex', flexDirection: 'column', gap: 28 }}>
          <h2 className="h2-big">What you get back in <span className="accent">90 seconds</span></h2>
          <div className="prev-grid">
            {XRAYS.map((t) => (
              <article key={t.id} className="pcard">
                <div className="pcard-head"><span className="pcard-name">{t.main} <span className="xr">X-Ray</span></span></div>
                <div className="pcard-body">
                  <ul className="checks">{t.rows.map((r) => <li key={r}><Check size={18} color="#1E3A8A" />{r}</li>)}</ul>
                  <a className="textlink" style={{ textDecoration: 'none' }} {...linkProps(t.path + '?sample=1')}>See a full sample<Arrow size={15} /></a>
                </div>
              </article>
            ))}
          </div>
        </section>


        <div className="facts">
          <div className="fact"><span className="ic"><House color="#8C95A8" /></span><div><strong>Built by an operator</strong><span className="t">25+ years in multifamily. It gives you what you need in a simple, clean format.</span></div></div>
          <div className="fact"><span className="ic"><Gift color="#8C95A8" /></span><div><strong>How it’s free</strong><span className="t">A few small, clearly labeled mentions from hand-picked, top-tier industry sponsors we vet ourselves. Sponsors never see your files or your numbers. <a className="ulink" href="mailto:hello@perdoor.com?subject=Sponsoring%20perdoor">Want to sponsor?</a></span></div></div>
          <div className="fact"><span className="ic"><Chat color="#8C95A8" /></span><div><strong>Ideas or corrections?</strong><span className="t">A tool you wish we had, or a number that looks off. <button type="button" className="ulink" onClick={onFeedback}>Tell us</button></span></div></div>
        </div>
      </section>
    </main>
  );
}

import { useEffect, useRef, useState } from 'react';
import Results from '../xray/Results.jsx';
import { buildView } from '../xray/metrics.js';
import { readShareHash, readShortLink } from '../xray/shareLink.js';
import { DEFAULT_OPTIONS } from '../xray/options.js';
import { findRecent } from '../xray/recent.js';
import { savePdf } from '../xray/pdf.js';
import { goBack, linkProps } from '../lib/router.js';
import { Back, Printer, Download } from '../components/icons.jsx';
import PrintHeader, { PrintFooter } from '../components/PrintHeader.jsx';
import { DISC_LEAD, DISC_LEGAL } from '../lib/disclaimer.js';
import { slug } from '../lib/fmt.js';
import { track } from '../lib/track.js';

// A combined report: several saved X-Rays of one deal on one page, with a short "at a glance" up top.
// It keeps its own copy of each report, so the originals in Your X-Rays are never changed.
const ORDER = { om: 0, rent_roll: 1, t12: 2, location: 3 };
const SHORT = { om: 'OM', rent_roll: 'Rent Roll', t12: 'T12', location: 'Location' };

async function openPart(url) {
  const u = new URL(url, window.location.origin);
  const sid = (u.pathname.match(/^\/r\/([A-Za-z0-9]{6,16})$/) || [])[1];
  return sid ? readShortLink(sid, u.hash) : readShareHash(u.hash);
}

export default function Combined({ search }) {
  const entry = findRecent(search.get('e'));
  const [parts, setParts] = useState(null);
  const [failed, setFailed] = useState(0);
  const [busy, setBusy] = useState(false);
  const artRef = useRef(null);
  useEffect(() => {
    if (!entry || !Array.isArray(entry.parts)) return;
    let off = false;
    Promise.all(entry.parts.map((p) => openPart(p.url).then((o) => ({ type: o.t, data: o.d, uw: o.a || null, opts: { ...DEFAULT_OPTIONS, ...(o.o || {}) } })).catch(() => null)))
      .then((list) => {
        if (off) return;
        const ok = list.filter(Boolean).sort((a, b) => (ORDER[a.type] ?? 9) - (ORDER[b.type] ?? 9)).map((p, i) => ({ ...p, id: 'part-' + (i + 1), view: buildView(p.type, p.data) }));
        setFailed(list.length - ok.length);
        setParts(ok);
      });
    return () => { off = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { if (entry) document.title = 'Combined report · ' + entry.name + ' · perdoor'; }, [entry]);
  useEffect(() => { document.body.toggleAttribute('data-result', true); return () => document.body.removeAttribute('data-result'); }, []);

  if (!entry || !Array.isArray(entry.parts)) {
    return (
      <main className="tool-main" style={{ paddingTop: 48 }}>
        <h1 className="page-title">Combined report not found</h1>
        <p className="page-blurb">Combined reports are saved in the browser where they were made. <a {...linkProps('/')}>Back to Your X-Rays</a>.</p>
      </main>
    );
  }
  const pdf = async () => { setBusy(true); track('download_pdf'); try { await savePdf(artRef.current, 'perdoor-combined-' + slug(entry.name) + '.pdf'); } catch (e) { window.print(); } setBusy(false); };
  const made = new Date(entry.when).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  return (
    <main className="tool-main wide">
      <article ref={artRef} className="xr-result cmb" style={{ display: 'flex', flexDirection: 'column', gap: 28 }}>
        <PrintHeader title="Combined report" />
        <div className="xr-topbar no-print">
          <span className="xr-topleft"><button type="button" className="xr-back" onClick={goBack}><Back size={20} />Back</button></span>
          <div className="xr-tools">
            <button type="button" className="btn btn-ghost tool-btn" onClick={pdf} disabled={busy || !parts}><Download size={17} /><span className="tool-lab">{busy ? 'Making PDF…' : 'Download PDF'}</span></button>
            <button type="button" className="btn btn-ghost tool-btn" aria-label="Print" onClick={() => { track('print'); window.print(); }}><Printer size={17} /><span className="tool-lab">Print</span></button>
          </div>
        </div>
        <header className="cmb-head">
          <span className="xr-kind">Combined report</span>
          <h1 style={{ margin: '4px 0 6px', lineHeight: 1.15, fontSize: 28, fontWeight: 700, letterSpacing: '-0.03em', color: 'var(--ink2)' }}>{entry.name}</h1>
          <span className="cmb-sub">{entry.parts.length} reports · Combined {made} · Saved in Your X-Rays</span>
        </header>

        {!parts ? <p className="page-blurb">Putting the reports together…</p> : <>
          {failed ? <div role="note" className="xr-missing">{failed === 1 ? 'One report' : failed + ' reports'} couldn’t be opened and {failed === 1 ? 'is' : 'are'} left out.</div> : null}
          <section className="xr-sec keep" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700, letterSpacing: '-0.02em', color: 'var(--ink2)' }}>At a glance</h2>
            <div className="cmb-glance">
              {parts.map((p) => (
                <a key={p.id} className="cmb-card" href={'#' + p.id} onClick={(e) => { e.preventDefault(); const el = document.getElementById(p.id); if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 16, behavior: 'smooth' }); }}>
                  <span className="cmb-type">{SHORT[p.type] || p.view.title}</span>
                  <strong>{p.view.name}</strong>
                  <dl>{(p.view.kpis || []).slice(0, 4).map((k) => <div key={k.l}><dt>{k.l}</dt><dd>{k.v}</dd></div>)}</dl>
                </a>
              ))}
            </div>
          </section>
          {parts.map((p) => (
            <section key={p.id} id={p.id} className="cmb-part">
              <Results embedded view={p.view} raw={{ type: p.type, data: p.data }} uwInit={p.uw} opts={p.opts} />
            </section>
          ))}
        </>}

        <div style={{ display: 'flex', flexDirection: 'column', gap: 18, breakInside: 'avoid' }}>
          <p className="xr-disc" style={{ margin: 0, paddingTop: 12, borderTop: '1px solid var(--line)', fontSize: 12.5, lineHeight: 1.6, color: 'var(--muted2)' }}>{DISC_LEAD} {DISC_LEGAL}</p>
          <PrintFooter />
        </div>
      </article>
    </main>
  );
}

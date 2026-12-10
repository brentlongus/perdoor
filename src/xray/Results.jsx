import Share from '../components/Share.jsx';
import PrintHeader from '../components/PrintHeader.jsx';
import { Download, Printer } from '../components/icons.jsx';
import { downloadCsv, slug } from '../lib/fmt.js';
import { byType } from '../lib/tools.js';

const H = ({ children }) => <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800, letterSpacing: '-0.02em', color: 'var(--ink2)' }}>{children}</h2>;
const Section = ({ title, children, note }) => (
  <section className="xr-sec" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
    <H>{title}</H>{children}{note ? <p style={{ margin: 0, fontSize: 13, lineHeight: 1.5, color: 'var(--muted2)' }}>{note}</p> : null}
  </section>
);

function Kpis({ kpis }) {
  return (
    <div className="xr-kpis" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(170px, 1fr))', gap: 12 }}>
      {kpis.map((k) => (
        <div key={k.l} style={{ padding: '14px 16px', borderRadius: 12, border: '1px solid ' + (k.tone === 'warn' ? 'var(--warn-line)' : 'var(--line)'), background: k.tone === 'warn' ? 'var(--warn-bg)' : '#FFFFFF', display: 'flex', flexDirection: 'column', gap: 4, breakInside: 'avoid' }}>
          <span style={{ fontSize: 13, color: 'var(--muted)' }}>{k.l}</span>
          <strong style={{ fontSize: 22, fontWeight: 700, letterSpacing: '-0.02em', color: 'var(--ink2)' }}>{k.v}</strong>
          {k.sub ? <span style={{ fontSize: 12, color: 'var(--muted2)', lineHeight: 1.4 }}>{k.sub}</span> : null}
        </div>
      ))}
    </div>
  );
}

function Table({ head, rows, firstWidth = '1.6fr' }) {
  const cols = `minmax(0, ${firstWidth}) ` + head.slice(1).map(() => 'minmax(0, 1fr)').join(' ');
  return (
    <div style={{ overflowX: 'auto', border: '1px solid var(--line)', borderRadius: 12 }}>
      <div role="table" style={{ display: 'grid', gridTemplateColumns: cols, minWidth: head.length > 4 ? 620 : 420, fontSize: 14 }}>
        {head.map((h, i) => <div key={'h' + i} role="columnheader" style={{ padding: '10px 12px', background: '#F4F6FB', fontWeight: 700, fontSize: 13, color: 'var(--text3)', textAlign: i ? 'right' : 'left' }}>{h}</div>)}
        {rows.map((r, ri) => r.cells.map((c, i) => (
          <div key={ri + '-' + i} role={i ? 'cell' : 'rowheader'} style={{ padding: '10px 12px', borderTop: '1px solid var(--line)', textAlign: i ? 'right' : 'left', fontWeight: r.strong ? 800 : r.sub ? 700 : 500, background: r.strong ? 'var(--navy-soft)' : r.sub ? '#F9FAFC' : '#FFFFFF', color: 'var(--ink2)', fontVariantNumeric: 'tabular-nums' }}>{c}</div>
        )))}
      </div>
    </div>
  );
}

function Flags({ items }) {
  if (!items.length) return null;
  return (
    <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column' }}>
      {items.map((f, i) => (
        <li key={i} style={{ display: 'flex', gap: 12, alignItems: 'flex-start', padding: '12px 0', borderTop: i ? '1px solid var(--line)' : 'none', breakInside: 'avoid' }}>
          {f.tag ? <span style={{ flex: '0 0 86px', textAlign: 'center', marginTop: 1, padding: '2px 8px', borderRadius: 6, fontSize: 11, fontWeight: 800, letterSpacing: '0.06em', background: f.tone === 'info' ? '#E8EEFB' : 'var(--warn-tag-bg)', color: f.tone === 'info' ? 'var(--navy)' : 'var(--warn-tag-fg)' }}>{f.tag}</span>
            : <span aria-hidden="true" style={{ flex: '0 0 8px', width: 8, height: 8, marginTop: 7, borderRadius: 99, background: 'var(--navy)' }} />}
          <span style={{ fontSize: 15, lineHeight: 1.55, color: 'var(--body)' }}>{f.text}</span>
        </li>
      ))}
    </ul>
  );
}

export default function Results({ view, sample, onAgain, truncated }) {
  const tool = byType(view.kind);
  const url = 'https://perdoor.com' + tool.path;
  return (
    <article className="xr-result" style={{ display: 'flex', flexDirection: 'column', gap: 28 }}>
      <PrintHeader title={view.title} />
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
          <span style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.12em', color: 'var(--navy)', textTransform: 'uppercase' }}>{view.title}{sample ? ' · Sample' : ''}</span>
          <h1 style={{ margin: 0, fontSize: 28, fontWeight: 800, letterSpacing: '-0.03em', color: 'var(--ink2)' }}>{view.name}</h1>
          {view.facts ? <span style={{ fontSize: 14, color: 'var(--muted)' }}>{view.facts}</span> : null}
        </div>
        {onAgain ? <button type="button" className="btn btn-ghost no-print" onClick={onAgain}>Upload another</button> : null}
      </header>
      {sample ? <div role="note" className="no-print" style={{ padding: '10px 14px', borderRadius: 12, background: 'var(--navy-soft)', fontSize: 14, color: 'var(--navy)' }}><strong>Sample result</strong> for a made-up property. Upload your own file to get yours.</div> : null}
      {truncated ? <div role="note" style={{ padding: '10px 14px', borderRadius: 12, background: 'var(--warn-bg)', border: '1px solid var(--warn-line)', fontSize: 14, color: 'var(--warn-tag-fg)' }}>This file was long, so some detail may be missing. Check the totals against the source.</div> : null}

      <Kpis kpis={view.kpis} />

      {view.kind === 'om' && <>
        {view.questions.length ? <Section title="Questions to ask"><Flags items={view.questions} /></Section> : null}
        {view.compare.length ? <Section title="Pro forma vs. actual" note="Gap is how far the broker’s pro forma is above (+) or below (−) the actual numbers.">
          <Table head={['Item', 'Broker pro forma', 'Actual', 'Gap']} rows={view.compare.map((r) => ({ cells: [r.label, r.pf, r.ac, r.gap], strong: r.total }))} />
        </Section> : null}
      </>}

      {view.kind === 'rent_roll' && <>
        {view.mix.length ? <Section title="Unit mix"><Table head={view.mixHead} firstWidth="1.4fr" rows={view.mix.map((m) => ({ cells: [m.name, m.units, m.sf, m.occ, m.inPlace, m.market, m.ltl] })).concat([{ cells: [view.mixTotal.name, view.mixTotal.units, view.mixTotal.sf, view.mixTotal.occ, view.mixTotal.inPlace, view.mixTotal.market, view.mixTotal.ltl], sub: true }])} /></Section> : null}
        {view.exp.length ? <Section title="Lease expirations, next 12 months" note={view.expNote}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {view.exp.map((e) => (
              <div key={e.m} style={{ display: 'grid', gridTemplateColumns: '64px minmax(0, 1fr) 36px', alignItems: 'center', gap: 10, fontSize: 13 }}>
                <span style={{ color: 'var(--muted)' }}>{e.m}</span>
                <span style={{ height: 14, borderRadius: 4, background: '#EEF1F6' }}><span style={{ display: 'block', height: '100%', width: e.w, borderRadius: 4, background: 'var(--navy)' }} /></span>
                <span style={{ textAlign: 'right', fontWeight: 600, color: 'var(--ink2)' }}>{e.n}</span>
              </div>
            ))}
          </div>
        </Section> : null}
        {view.flags.length ? <Section title="What stands out"><Flags items={view.flags.map((t) => ({ text: t }))} /></Section> : null}
      </>}

      {view.kind === 't12' && <>
        {view.flags.length ? <Section title="What stands out"><Flags items={view.flags.map((t) => ({ text: t }))} /></Section> : null}
        {view.bars.length ? <Section title="Monthly NOI" note={view.chartNote}>
          <div role="img" aria-label={view.chartNote} style={{ display: 'grid', gridTemplateColumns: `repeat(${view.bars.length}, minmax(0, 1fr))`, gap: 6, alignItems: 'end', height: 180 }}>
            {view.bars.map((b, i) => (
              <div key={i} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, minWidth: 0 }}>
                <span className="bar-v" style={{ fontSize: 10, color: 'var(--muted)', whiteSpace: 'nowrap' }}>{b.v}</span>
                <span style={{ width: '100%', height: b.h, borderRadius: '4px 4px 0 0', background: b.low ? '#9DB0DA' : 'var(--navy)' }} />
                <span className="bar-m" style={{ fontSize: 10, color: 'var(--muted2)', whiteSpace: 'nowrap' }}><span className="bar-m-long">{b.m}</span><span className="bar-m-short">{b.m.slice(0, 1)}</span></span>
              </div>
            ))}
          </div>
        </Section> : null}
        <Section title="Income and expenses" note={view.excluded ? 'Left out as below the line: ' + view.excluded : ''}>
          <Table head={['Line item', 'T12 total', 'Per door', '% of EGI']} rows={view.table.map((r) => ({ cells: [r.label, r.total, r.door, r.pct], sub: r.sub, strong: r.total_row }))} />
        </Section>
      </>}

      <p style={{ margin: 0, fontSize: 13, lineHeight: 1.55, color: 'var(--muted2)' }}>AI-read summary for quick review only. It can misread or miss items, so check it against the source document before relying on it. Not advice.</p>

      <div className="no-print" style={{ display: 'flex', gap: 10, flexWrap: 'wrap', paddingTop: 4 }}>
        <Share title={view.title + ' · ' + view.name} text={view.title + ': ' + view.share} url={url} />
        <button type="button" className="btn btn-ghost" onClick={() => window.print()}><Printer size={17} />Print / Save PDF</button>
        <button type="button" className="btn btn-ghost" onClick={() => downloadCsv(view.csv, 'perdoor-' + slug(tool.name) + '-' + slug(view.name) + '.csv')}><Download size={17} />Download CSV</button>
      </div>
    </article>
  );
}

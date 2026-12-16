import { goBack, linkProps } from '../lib/router.js';
import { Back } from '../components/icons.jsx';
import { XRAYS } from '../lib/tools.js';

// FAQ: how each X-Ray works (moved here from the bottom of each tool page) and a few common questions.
const GENERAL = [
  ['How long does an X-Ray take?', 'About 90 seconds for an OM, rent roll or T12, and about 30 seconds for a Location X-Ray.'],
  ['What happens to my file?', 'It is read once to build your summary, then discarded. perdoor never stores it or uses it to train AI. Your reports are saved only in your browser.'],
  ['Can I combine reports for one deal?', 'Yes. On the home page, under Your X-Rays, press Combine, tick the reports you want and create one combined report. The originals stay as they are.'],
  ['Is this my underwriting?', 'No. An X-Ray is a starting point for your underwriting, not a replacement for it. Always confirm the figures against the source documents.'],
];

export default function Faq() {
  const tools = XRAYS.filter((t) => !t.hidden);
  return (
    <main className="tool-main yd faq" style={{ paddingTop: 48 }}>
      <button type="button" className="xr-back" onClick={goBack}><Back size={20} />Back</button>
      <p className="xr-kind">FAQ</p>
      <h1 className="page-title" style={{ marginTop: 6 }}>How perdoor works</h1>
      <p className="page-blurb">What each X-Ray does, how the numbers are worked out, and where the data comes from.</p>

      {tools.map((t) => (
        <section key={t.id} id={t.id} className="xr-sec faq-tool">
          <h2>How the {t.name} works</h2>
          <p className="ex-p">{t.blurb}</p>
          <p className="formula">{t.formula}</p>
          <p className="ex-p">{t.explain}</p>
          <p className="ex-p"><strong>Who uses it:</strong> {t.who}</p>
          <a className="textlink" {...linkProps(t.path)}>Open the {t.name}</a>
        </section>
      ))}

      <section className="xr-sec"><h2>Common questions</h2>
        <dl className="faq-dl">{GENERAL.map(([q, a]) => <div key={q}><dt>{q}</dt><dd>{a}</dd></div>)}</dl>
      </section>

      <div className="yd-end">
        <button type="button" className="btn btn-ghost" onClick={goBack}><Back size={20} />Back</button>
        <p className="ex-p" style={{ margin: 0 }}>Another question? <a href="mailto:hello@perdoor.com">hello@perdoor.com</a></p>
      </div>
    </main>
  );
}

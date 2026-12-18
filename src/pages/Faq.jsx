import { goBack, linkProps } from '../lib/router.js';
import { Back } from '../components/icons.jsx';
import { XRAYS } from '../lib/tools.js';

// FAQ: how each X-Ray works (moved here from the bottom of each tool page) and a few common questions.
const GENERAL = [
  ['How long does an X-Ray take?', 'About 90 seconds for an OM, rent roll or T12, and about 30 seconds for a Location X-Ray.'],
  ['What happens to my file?', 'It is read once to build your summary, then discarded from perdoor’s side. It is never used to train AI. A copy stays in your browser with the saved report, so you can chat about it later or attach it to a share link if you choose. Your reports are saved in your browser, and in your account only if you turn that on.'],
  ['Can I ask questions about a deal?', 'Yes. Open a report and press Ask, tap a suggested question, or tap Ask next to any flag or question. Answers come from the report and your original documents, with page references. Keep a good answer with “+ Add to report” and it appears under Notes from Ask.'],
  ['What are the flags?', 'Closer Look flags figures and lines that look unusual, such as a cap rate on actuals below the broker’s or a one-time repair spike. Hover over or tap the flag to see why. The card on the home page shows how many a report has.'],
  ['Do I have to share?', 'No. Every report works solo, saved in your browser. When colleagues, a lender or partners need in, press Share with “Review together” on, or “Open a workroom”: the workroom has a chat where anyone can type @perdoor to ask the documents, a place for files, and comments on any Closer Look flag. It’s all encrypted in your browser, so perdoor can’t read it.'],
  ['How do I share a report?', 'Press Share for a private link. The report is scrambled in your browser before it leaves, so perdoor can’t read it. With Review together on, the link opens the workroom. You can also choose to attach the original files (kept 30 days).'],
  ['Can I combine reports for one deal?', 'Yes. On the home page, under Your X-Rays, press Combine, tick the reports you want and create one combined report. The originals stay as they are.'],
  ['Can I use it with my own Excel model?', 'Yes. The Excel download includes a Model inputs tab with the same rows on every deal (units, price, rents, every T12 line and more), each with a name like pd_noi. Link your model to it once and it works on every deal. Or use “Copy inputs for your model” under Download and paste into any spreadsheet.'],
  ['Is this my underwriting?', 'No. It doesn’t replace your underwriting; it supercharges it. You get the numbers, the flags and the questions in 90 seconds, and the Model inputs tab feeds your own model. Always confirm the figures against the source documents.'],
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

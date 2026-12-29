import { goBack, linkProps } from '../lib/router.js';
import { Back, Lock } from '../components/icons.jsx';
import { XRAYS } from '../lib/tools.js';

// Help: what perdoor is (formerly the About window), how each X-Ray works (moved here from the bottom of each tool page) and a few common questions.
const GENERAL = [
  ['How long does a report take?', 'About 90 seconds for an OM, rent roll or T12, and about 30 seconds for a Location X-Ray.'],
  ['What happens to my file?', 'It is read once to build your summary, then discarded from perdoor’s side. It is never used to train AI. A copy stays in your browser with the saved report, so you can chat about it later or attach it to a share link if you choose. Your reports are saved in your browser, and in your account only if you turn that on. You can also choose to keep your original files in your account, encrypted and visible only to you, so they open on any device.'],
  ['Can I ask questions about a deal?', 'Yes. Open a report and press Ask, tap a suggested question, or tap Ask next to any flag or question. Answers come from the report and your original documents, with page references. Keep a good answer with “+ Add to report” and it appears under Notes from Ask.'],
  ['What are the flags?', 'Closer Look flags figures and lines that look unusual, such as a cap rate on actuals below the broker’s or a one-time repair spike. Hover over or tap the flag to see why, or press Show in the Closer Look panel to jump to it. On the home page, each report’s card shows how many flags it has; hover to see the list.'],
  ['How do I share a report?', 'Press Share for a private link. The report is scrambled in your browser before it leaves, so perdoor can’t read it. You can also choose to attach the original files (kept 30 days).'],
  ['How are things organized?', 'Each file you run is a report: an OM, Rent Roll, T12 or Location X-Ray. Reports of the same property are grouped together on the home page, under Your properties. Open a property to see its reports as tabs, and drop in more files as they come in. Once a property has two or more reports, the Combined Report tab puts them together in one document, the Combined Property Report. Your original reports stay as they are.'],
  ['Is this my underwriting?', 'No. It doesn’t replace your underwriting; it supercharges it. You get the numbers, the flags and the questions in 90 seconds. Always confirm the figures against the source documents.'],
];

export default function Faq() {
  const tools = XRAYS.filter((t) => !t.hidden);
  return (
    <main className="tool-main yd faq" style={{ paddingTop: 48 }}>
      <button type="button" className="xr-back" onClick={goBack}><Back size={20} />Back</button>
      <p className="xr-kind">Help</p>
      <h1 className="page-title" style={{ marginTop: 6 }}>How perdoor works</h1>
      <p className="page-blurb">What perdoor is, what each X-Ray does, and answers to common questions.</p>

      <section className="xr-sec help-about">
        <h2>What perdoor is</h2>
        <p className="ex-p">AI reports of OMs, rent rolls and T12s, built for lenders, brokers, sponsors, owners and investors. Drop in a file, get the numbers, the flags and the questions to ask, and get back to the deal.</p>
        <p className="ex-p help-priv"><Lock size={15} color="#1E3A8A" /><span><strong>Private by design.</strong> Files are read once, then deleted, and never used to train AI. <a {...linkProps('/your-data')}>How it works</a></span></p>
        <p className="ex-p help-by"><strong>Made by perdoor Ventures</strong>, with 35+ years in multifamily finance, brokerage and investment. Inspired by great coffee, and by how hard but fun it is to dig into a deal’s rent rolls and T12s.</p>
      </section>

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

      <section className="help-contact">
        <div><strong>Still have a question?</strong><span>Send us a note. We read every one. Or email <a href="mailto:hello@perdoor.com">hello@perdoor.com</a>.</span></div>
        <button type="button" className="btn btn-primary" onClick={() => window.dispatchEvent(new Event('perdoor:feedback'))}>Send us a note</button>
      </section>
      <div className="yd-end">
        <button type="button" className="btn btn-ghost" onClick={goBack}><Back size={20} />Back</button>
      </div>
    </main>
  );
}

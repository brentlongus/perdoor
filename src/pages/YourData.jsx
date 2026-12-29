import { clearFiles } from '../xray/fileStore.js';
import { EMAIL_IN } from '../lib/features.js';
import { SPONSORS_ON } from '../lib/sponsors.js';
import { useState } from 'react';
import { linkProps, goBack } from '../lib/router.js';
import { Back } from '../components/icons.jsx';
import { track } from '../lib/track.js';

// "What happens to your file": the data path in plain steps, what is and isn't kept, and a one-click wipe.
const STEPS = [
  ['Your browser prepares the file', 'Large PDFs are compressed on your own device. Spreadsheets are turned into plain text there too.'],
  ['The AI reads it once', 'perdoor sends the file to Anthropic’s AI to read the numbers. perdoor does not save the file anywhere.'],
  ['perdoor does the math', 'The AI only pulls out the figures. Every calculation (cap rates, per-door figures, gaps) runs in your browser.'],
  ['The summary comes back to you', 'It is kept in this browser, in your recent reports, until you remove it or clear your data below. If you sign in and turn on “Keep my reports in my account”, a copy is kept in your account too.'],
];
const ROWS = [
  ['Your uploaded file', 'Not stored by perdoor', 'Read once to build your summary, then discarded. A copy stays in this browser with your saved report, so you can attach it when sharing if you choose'],
  ['Kept original files', 'Only if you turn it on', 'With “Keep my original files in my account” on, each file is encrypted in your browser with your account’s own key before it’s uploaded, so storage holds only scrambled bytes. Only you, signed in, can open them. Up to 1 GB. Delete one from Original files, or all of them in your account, anytime'],
  ['Your report', 'In this browser', 'Saved in your recent reports on this device. perdoor has no copy unless you sign in and turn on “Keep my reports in my account”, so they show on your other devices. Original files are kept only if you also turn on “Keep my original files”'],
  ['Your account', 'Only if you sign in', 'Your email, your plan, how many reports you’ve used and a short activity list: the type of report and the date, never the property or figures'],
  ['Shared links', 'Encrypted copy', 'Only when you press Share. Scrambled in your browser with a key that stays in the link, so perdoor can’t read it. The card preview text (property name and two headline figures) is readable so link previews work'],
  ['Attached files', 'Encrypted, 30 days', 'Only if you switch on “Include the original files” when sharing. Scrambled in your browser with a key that stays in the link, so perdoor can’t read them. Deleted after 30 days, or right away if you switch it off'],
  ['Emailed-in files', 'Not stored by perdoor', 'Only if you forward an email to your perdoor address. Each file is read once and discarded. The X-Ray result is kept encrypted until you next open perdoor (at most 7 days), then it becomes a normal saved report and perdoor’s copy is deleted'],
  ['Key date reminders', 'Only if you sign in', 'The deal name, what the date is for and the date, so perdoor can email you the day before. Turn reminders off in your account to stop them'],
  ['Usage counts', 'Anonymous', 'Kind of document, city, state, unit count, time taken and AI cost. Nothing ties these to you'],
  ['Return visits', 'A yes/no marker in this browser', 'So perdoor can count first visits vs. return visits, and whether a run came from a shared link. Only the totals reach perdoor. Clear my data removes it'],
  ...(SPONSORS_ON ? [['Sponsors', 'Nothing', 'Sponsors see only anonymous view and click counts. Sponsor matching happens in your browser']] : []),
  ['Cookies and trackers', 'None', 'No ad trackers, analytics cookies or third-party scripts'],
];

export default function YourData() {
  const [cleared, setCleared] = useState(false);
  const clear = () => {
    try { Object.keys(localStorage).filter((k) => k.startsWith('perdoor.')).forEach((k) => localStorage.removeItem(k)); } catch (e) { /* private mode */ }
    clearFiles();
    track('data_cleared');
    setCleared(true);
  };
  return (
    <main className="tool-main yd" style={{ paddingTop: 48 }}>
      <button type="button" className="xr-back" onClick={goBack}><Back size={20} />Back</button>
      <p className="xr-kind">Privacy and your data</p>
      <h1 className="page-title" style={{ marginTop: 6 }}>What happens to your file</h1>
      <p className="page-blurb">Offering memorandums, rent rolls and T12s are often confidential. perdoor is built so that it never keeps them unless you ask it to, and keeps as little else as possible.</p>

      <ol className="yd-steps">{STEPS.map(([t, d], i) => <li key={t}><b>{i + 1}</b><div><strong>{t}</strong><span>{d}</span></div></li>)}</ol>

      <section className="xr-sec"><h2>What perdoor keeps</h2>
        <div className="yd-table" role="table" aria-label="What perdoor keeps">
          {ROWS.filter(([a]) => EMAIL_IN || a !== 'Emailed-in files').map(([a, b, c]) => <div role="row" key={a}><span role="cell"><strong>{a}</strong></span><span role="cell" className="yd-k">{b}</span><span role="cell">{c}</span></div>)}
        </div>
      </section>

      <section className="xr-sec"><h2>The AI provider</h2>
        <p className="ex-p">perdoor uses AI from Anthropic, through Anthropic’s business service. Under Anthropic’s commercial terms, it does not train its AI on what perdoor sends. Anthropic may keep inputs for a limited time under its commercial data retention policy; perdoor is applying for zero data retention so that nothing is kept there either.</p>
      </section>

      <section className="xr-sec"><h2>Clear my data</h2>
        <p className="ex-p">Removes your recent reports, the original files kept with them, and the unit counts and addresses perdoor remembered for your properties, from this browser. It can’t be undone. Shared links you already sent keep working.</p>
        <div style={{ marginTop: 14 }}>{cleared ? <p role="status" className="yd-done">Cleared. Nothing from perdoor is left in this browser.</p> : <button type="button" className="btn btn-primary" onClick={clear}>Clear my data</button>}</div>
      </section>

      <div className="yd-end">
        <button type="button" className="btn btn-ghost" onClick={goBack}><Back size={20} />Back</button>
        <p className="ex-p" style={{ margin: 0 }}>Questions about privacy? <a href="mailto:hello@perdoor.com">hello@perdoor.com</a></p>
      </div>
      <p className="yd-disc">perdoor is for information only, not investment, legal or tax advice. <button type="button" className="textlink" onClick={() => window.dispatchEvent(new Event('perdoor:disclaimer'))}>Read the full disclaimer</button></p>
    </main>
  );
}

import { linkProps, goBack } from '../lib/router.js';
import { Back } from '../components/icons.jsx';

// Terms of service, in plain language. Draft for launch: have a lawyer review before charging customers.
const UPDATED = 'December 27, 2026';
const SECTIONS = [
  ['What perdoor is', 'perdoor makes tools for people who buy, sell, finance and run apartments. perdoor Screen reads offering memorandums, rent rolls, T12 operating statements and addresses you provide and returns reports: figures, flags, questions to ask and what’s missing.'],
  ['A starting point, not advice', 'Reports are produced with AI and can be wrong or incomplete. They’re a starting point for your own underwriting, not a replacement for it. Nothing perdoor shows is an appraisal, underwriting, loan quote, offer, or legal, tax, accounting or investment advice. Confirm key figures against the source documents and consult qualified professionals before you act.'],
  ['Your account', 'You can run a few reports as a guest. To keep going you sign in with your email; there’s no password. Keep access to your email secure, because anyone who can open your sign-in emails can use your account. You must be at least 18 and able to enter a binding agreement.'],
  ['Your files and reports', 'You keep all rights to the files you upload and the reports made from them. You give perdoor permission to process them only to provide the service to you: reading them, building your reports and, if you turn it on, keeping them in your account. perdoor never uses your files to train AI. Only upload files you have the right to share. How files are handled is described on the Privacy page.'],
  ['Plans and payment', 'Paid plans are billed in advance, monthly or yearly, through Stripe, and renew automatically until you cancel. You can cancel anytime in your account; your plan stays active until the end of the period you’ve paid for. Reports included in a plan reset each period and don’t roll over. Single X-Ray credits don’t expire. Prices can change; you’ll get notice before a change applies to your plan. Payments aren’t refundable except where the law requires, or at perdoor’s discretion.'],
  ['Fair use', 'Don’t misuse perdoor: no attempts to break or overload it, get around limits, reverse engineer it, resell it, upload anything unlawful or malicious, or use it to violate anyone’s rights. perdoor may suspend or close accounts that do.'],
  ['Changes and availability', 'perdoor may change, add or remove features, and may update these terms. If a change is significant, you’ll be told by email or on the site before it takes effect. The service is provided as is and as available, without warranties of any kind, to the extent the law allows.'],
  ['Limits on liability', 'To the extent the law allows, perdoor isn’t liable for indirect, incidental or consequential losses, or for lost profits, data or deals, arising from your use of the service. perdoor’s total liability for any claim is limited to the amount you paid perdoor in the 12 months before the claim.'],
  ['Ending', 'You can stop using perdoor and close your account anytime by writing to hello@perdoor.com. perdoor may end the service or your access with notice, or right away for misuse. Sections about advice, your files, liability and disputes continue after your account ends.'],
  ['Governing law', 'These terms are governed by the laws of the State of Arizona, without regard to its conflict-of-laws rules.'],
  ['Contact', 'Questions about these terms: hello@perdoor.com.'],
];
export default function Terms() {
  return (
    <main className="tool-main yd" style={{ paddingTop: 48 }}>
      <button type="button" className="xr-back" onClick={goBack}><Back size={20} />Back</button>
      <p className="xr-kind">Terms of service</p>
      <h1 className="page-title" style={{ marginTop: 6 }}>The terms, in plain language</h1>
      <p className="page-blurb">Last updated {UPDATED}. By using perdoor you agree to these terms and to how your data is handled on the <a className="textlink" {...linkProps('/your-data')}>Privacy</a> page.</p>
      <div className="tm">{SECTIONS.map(([t, d], i) => <section key={t}><h2>{i + 1}. {t}</h2><p>{d}</p></section>)}</div>
    </main>
  );
}

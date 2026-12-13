import { useState } from 'react';
import { track } from '../lib/track.js';
import { Mail, Msg, LinkI, Check } from './icons.jsx';

// "Tell a colleague": shares perdoor itself (never the report or the file).
const SITE = 'https://perdoor.com';
const MSG = 'Free tool I’ve been using: drop in an OM, rent roll or T12 and get a clean summary in about 90 seconds. No login.';
export default function TellColleague() {
  const [copied, setCopied] = useState(false);
  const enc = encodeURIComponent;
  const copy = async () => {
    track('tell_copy');
    try { await navigator.clipboard.writeText(SITE); } catch (e) { /* ignore */ }
    setCopied(true); setTimeout(() => setCopied(false), 1800);
  };
  return (
    <section className="tell no-print" aria-label="Tell a colleague about perdoor">
      <div><strong>Know someone who’d use this tool?</strong><span>Tell a colleague about perdoor. Only a link to the site is shared, never your report.</span></div>
      <div className="tell-ways">
        <a href={`mailto:?subject=${enc('A free tool for multifamily deals')}&body=${enc(MSG + '\n\n' + SITE)}`} onClick={() => track('tell_email')}><Mail size={15} />Email</a>
        <a href={`sms:?&body=${enc(MSG + ' ' + SITE)}`} onClick={() => track('tell_text')}><Msg size={15} />Text</a>
        <button type="button" onClick={copy}>{copied ? <><Check size={15} />Copied</> : <><LinkI size={15} />Copy link</>}</button>
      </div>
    </section>
  );
}

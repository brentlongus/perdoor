// One line under every property name, on screen and in print: the full address, then the units.
// Report facts lines drop the address and the unit count so they aren't said twice.
import { dealOf } from '../components/DealList.jsx';

export const unitsOfEntry = (x) => {
  if (!x) return '';
  if (Number(x.units) > 0) return Number(x.units).toLocaleString('en-US');
  const m = String([x.detail, x.facts].filter(Boolean).join(' ')).match(/(\d[\d,]*)\s*units/i);
  if (m) return m[1];
  const k = (x.keys || []).find(([l]) => /^units$/i.test(String(l)));
  return k ? String(k[1]).replace(/[^\d,]/g, '') : '';
};

// Address and units for a property: the saved property first, then what this report read.
export function propInfo({ entryKey, address, facts, units }) {
  const d = entryKey ? dealOf(entryKey) : null;
  const addr = (d && d.addr) || address || '';
  const fromFacts = (/(\d[\d,]*)\s*units/i.exec(facts || '') || [])[1] || '';
  const u = (d && d.all.map(unitsOfEntry).find(Boolean)) || (Number(units) > 0 ? Number(units).toLocaleString('en-US') : '') || fromFacts;
  const yr = (d && d.all.map((x) => (/\bbuilt (\d{4})\b/i.exec(String([x.facts, x.detail].filter(Boolean).join(' '))) || [])[1]).find(Boolean)) || (/\bbuilt (\d{4})\b/i.exec(facts || '') || [])[1] || '';
  return { address: addr, units: u, built: yr ? 'built ' + yr : '' };
}

// Address-like: "2422 S Loop 336 W, Conroe, TX 77304" (street number, commas, state and ZIP).
const looksLikeAddress = (t) => /^\d+\s+\S.*,.*\b[A-Z]{2}\b\s*\d{5}(-\d{4})?$/.test(t);
// The source and basis notes (Census ACS…, actuals: T12 ending…, as of…) go to a small footnote;
// "built 1998" stays with the address and units.
export function splitFacts(rest) {
  const parts = String(rest || '').split(' · ').map((t) => t.trim()).filter(Boolean);
  const built = parts.find((t) => /^built \d{4}$/i.test(t)) || '';
  const note = parts.filter((t) => t !== built).map((t) => (/^[A-Z][a-z]{2,8}\.? \d{4}\s*[–-]\s*[A-Z][a-z]{2,8}\.? \d{4}$/.test(t) ? 'T12 period: ' + t : t.charAt(0).toUpperCase() + t.slice(1))).join(' · ');
  return { built, note };
}
// Puts a footnote at the bottom of every printed page (browsers that print page margins; Chrome and Edge do).
// In a combined report each part names its pages, so each footnote stays on its own part's pages.
export function PageFootnote({ text, page }) {
  if (!text) return null;
  // Same layout as the saved PDF: the footnote, then the web address and email under it.
  const css = '@media print { @page' + (page ? ' ' + page : '') + ' { @bottom-left { content: ' + JSON.stringify(text) + ' "\\A perdoor.com  \\00B7  hello@perdoor.com"; white-space: pre; vertical-align: top; padding-top: 3pt; font-family: Inter, system-ui, sans-serif; font-size: 7.5pt; line-height: 1.5; color: #6B7280; } @bottom-right { padding-top: 14pt; } } }';
  return <style>{css}</style>;
}
export function stripProp(facts, ...addresses) {
  if (!facts) return '';
  const a = addresses.map((x) => String(x || '').trim().toLowerCase()).filter(Boolean);
  return String(facts).split(' · ').map((t) => t.trim()).filter((t) => t && !a.includes(t.toLowerCase()) && !looksLikeAddress(t) && !/^[\d,]+\s*units$/i.test(t)).join(' · ');
}

export default function PropLine({ address, units, built, className = '', children }) {
  if (!address && !units && !built && !children) return null;
  const href = address ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(address) : '';
  return (
    <div className={'prop-line ' + className}>
      {address ? <a className="prop-addr" href={href} target="_blank" rel="noopener noreferrer" title="Open in Google Maps">{address}</a> : null}
      {address && units ? <span aria-hidden="true">{"\u00a0·\u00a0"}</span> : null}
      {units ? <span>{units} units</span> : null}
      {built && (address || units) ? <span aria-hidden="true">{"\u00a0·\u00a0"}</span> : null}
      {built ? <span>{built}</span> : null}
      {children}
    </div>
  );
}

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
  return { address: addr, units: u };
}

// Address-like: "2422 S Loop 336 W, Conroe, TX 77304" (street number, commas, state and ZIP).
const looksLikeAddress = (t) => /^\d+\s+\S.*,.*\b[A-Z]{2}\b\s*\d{5}(-\d{4})?$/.test(t);
export function stripProp(facts, ...addresses) {
  if (!facts) return '';
  const a = addresses.map((x) => String(x || '').trim().toLowerCase()).filter(Boolean);
  return String(facts).split(' · ').map((t) => t.trim()).filter((t) => t && !a.includes(t.toLowerCase()) && !looksLikeAddress(t) && !/^[\d,]+\s*units$/i.test(t)).join(' · ');
}

export default function PropLine({ address, units, className = '', children }) {
  if (!address && !units && !children) return null;
  const href = address ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(address) : '';
  return (
    <div className={'prop-line ' + className}>
      {address ? <a className="prop-addr" href={href} target="_blank" rel="noopener noreferrer" title="Open in Google Maps">{address}</a> : null}
      {address && units ? <span aria-hidden="true">{"\u00a0·\u00a0"}</span> : null}
      {units ? <span>{units} units</span> : null}
      {children}
    </div>
  );
}

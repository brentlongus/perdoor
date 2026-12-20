// What "Search anything" on Your X-Rays looks through for each saved report, and the offer date for the badge.
// Built from the report itself when it's saved (or the first time the home page needs it), kept with the
// saved entry in this browser. Nothing is sent anywhere.

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

// "Dec 12, 2026", "December 12th at 5 PM", "12/12/26" → local midnight of that day. Anything else → null.
export function parseDue(s, now = Date.now()) {
  const t = String(s || '').toLowerCase();
  let mo, d, y = null, m;
  if ((m = t.match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(\d{4}))?/))) {
    mo = MONTHS.indexOf(m[1]); d = Number(m[2]); if (m[3]) y = Number(m[3]);
  } else if ((m = t.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/))) {
    mo = Number(m[1]) - 1; d = Number(m[2]); if (m[3]) y = Number(m[3]) < 100 ? 2000 + Number(m[3]) : Number(m[3]);
  } else return null;
  if (!(mo >= 0 && mo <= 11 && d >= 1 && d <= 31)) return null;
  if (y == null) { y = new Date(now).getFullYear(); if (new Date(y, mo, d).getTime() < now - 60 * 864e5) y += 1; }
  const at = new Date(y, mo, d).getTime();
  return Number.isFinite(at) ? at : null;
}

// [label, value] pairs worth searching, plus the offer date when the OM gives one.
export function searchInfo(view) {
  if (!view || !view.kind) return null;
  const out = [];
  const seen = new Set();
  const add = (l, v) => {
    const s = String(v || '').replace(/\s+/g, ' ').trim().slice(0, 160);
    if (!s || seen.has(s.toLowerCase())) return;
    seen.add(s.toLowerCase()); out.push([l, s]);
  };
  const x = view.exec || {};
  add('Address', view.address);
  if (view.place) add('Place', typeof view.place === 'string' ? view.place : [view.place.city, view.place.state, view.place.county].filter(Boolean).join(', '));
  add('Submarket', x.submarket);
  (x.terms || []).forEach(([k, v]) => { if (/broker/i.test(k)) add(k, v); });
  (x.contacts || []).slice(0, 6).forEach((c) => { if (c) add('Contact', [c.name, c.title, c.firm || x.firm].filter(Boolean).join(', ')); });
  add('Property', view.facts);
  const dueTxt = ((x.terms || []).find(([k]) => /offers due/i.test(k)) || [])[1] || '';
  if (dueTxt) add('Offers due', dueTxt);
  return { sx: out.slice(0, 14), due: view.kind === 'om' ? parseDue(dueTxt) : null };
}

// Sponsor slots. Edit this file to add, change or switch on a sponsor.
//
// Each slot holds a list. The first sponsor whose `target` matches the deal is shown;
// a sponsor with no `target` matches every deal, so put it last as the default.
//   target.states:   ['AZ', 'TX']   only deals in these states
//   target.minUnits / maxUnits      only deals in this size range
// `live: false` shows the sponsor only on the Vercel test address, or on perdoor.com with ?sponsor=preview.
// `logo`: put the sponsor's official logo file in /public (e.g. /sponsors/berkadia.svg) and set its path here.
// Matching happens in the visitor's browser. Nothing about the deal is sent to sponsors.
// The sponsor list is managed at /admin and loaded from /api/sponsors. This sample is the fallback.
let LIST = [
  {
    id: 'sampleco',
    live: false,
    name: 'SampleCo',
    logo: '/sponsors/sampleco.svg',
    line: 'Mortgage bankers for multifamily. Agency, bridge and construction loans from $2M to $100M.',
    url: 'https://example.com/',
    cta: 'Get a loan quote',
    target: {},
  },
];
let loading = null;
// Fetch logos ahead of time so the card appears complete.
function preloadLogos() {
  try { LIST.forEach((s) => { if (s.logo) { const i = new Image(); i.decoding = 'async'; i.src = s.logo; } }); } catch (e) { /* ignore */ }
}
export function loadSponsors() {
  if (!loading) {
    loading = fetch('/api/sponsors').then((r) => (r.ok ? r.json() : null)).then((j) => { if (j && Array.isArray(j.sponsors)) LIST = j.sponsors; preloadLogos(); return LIST; }).catch(() => LIST);
  }
  return loading;
}

const PREVIEW_KEY = 'perdoor.sponsorPreview';
export function sponsorPreview() {
  try {
    const q = new URLSearchParams(window.location.search).get('sponsor');
    if (q === 'preview') sessionStorage.setItem(PREVIEW_KEY, '1');
    if (q === 'off') sessionStorage.removeItem(PREVIEW_KEY);
    return sessionStorage.getItem(PREVIEW_KEY) === '1';
  } catch (e) { return false; }
}
// Test addresses (*.vercel.app, localhost) always show sponsors so they can be reviewed.
const isTestHost = () => { try { return /\.vercel\.app$|^localhost$|^127\.0\.0\.1$/.test(window.location.hostname); } catch (e) { return false; } };

const matches = (t, deal) => {
  if (!t) return true;
  const units = Number(deal.units) || 0;
  if (t.states && t.states.length && !t.states.includes(deal.state)) return false;
  if (t.minUnits && !(units >= t.minUnits)) return false;
  if (t.maxUnits && !(units && units <= t.maxUnits)) return false;
  return true;
};

// Sponsorship is parked for now. Flip to true to bring every placement back (home strip, loading card, shared-link intro).
export const SPONSORS_ON = false;

export function sponsorFor(slot, deal = {}) {
  if (!SPONSORS_ON && !sponsorPreview()) return null;
  const show = isTestHost() || sponsorPreview();
  return LIST.find((s) => (s.live || show) && matches(s.target, deal)) || null;
}

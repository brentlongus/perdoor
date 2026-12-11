// Sponsor slots. Edit this file to add, change or switch on a sponsor.
// `live: false` shows the slot only on the Vercel test address, or on perdoor.com with ?sponsor=preview.
// `logo`: put the sponsor's official logo file in /public (e.g. /sponsors/berkadia.svg) and set its path here.
export const SPONSORS = {
  xrayWorking: {
    live: false,
    name: 'Berkadia',
    logo: null,
    line: 'Commercial real estate mortgage banking, investment sales and servicing.',
    url: 'https://www.berkadia.com/',
    cta: 'Visit Berkadia',
  },
};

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
export const sponsorFor = (slot) => { const s = SPONSORS[slot]; return s && (s.live || isTestHost() || sponsorPreview()) ? s : null; };

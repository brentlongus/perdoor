// /r: the shared X-Ray page. Same app as everywhere else, but with link-preview tags
// (title, description, image) so iMessage, Slack, LinkedIn and email show a proper card.
import { readPreview } from './_preview.js';
import { redis } from './_store.js';

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
let cached = null;

export default async function handler(req, res) {
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  const proto = req.headers['x-forwarded-proto'] || 'https';
  const origin = `${proto}://${host}`;
  let html = cached;
  if (!html) {
    try { const r = await fetch(origin + '/index.html'); if (r.ok) html = cached = await r.text(); } catch (e) { /* below */ }
  }
  if (!html) { res.statusCode = 302; res.setHeader('Location', '/'); return res.end(); }
  let p = req.query && req.query.p;
  // Short links (/r/<id>): the preview card text is stored with the link.
  const id = req.query && req.query.id;
  if (!p && id && /^[A-Za-z0-9]{6,16}$/.test(String(id))) {
    try { const [raw] = (await redis([['GET', 'share:' + id]])) || []; if (raw) p = JSON.parse(raw).p || ''; } catch (e) { /* plain page */ }
  }
  const pv = p ? readPreview(p) : null;
  if (pv) {
    const title = `${pv.title}: ${pv.name}`;
    const desc = [pv.k.map(([l, v]) => `${l} ${v}`).join(' · '), pv.facts].filter(Boolean).join(' · ') + ' · Made with perdoor.com';
    const img = `${origin}/api/og?p=${encodeURIComponent(p)}`;
    const tags = [
      `<meta property="og:title" content="${esc(title)}">`,
      `<meta property="og:description" content="${esc(desc)}">`,
      `<meta property="og:image" content="${esc(img)}">`,
      '<meta property="og:image:width" content="1200">',
      '<meta property="og:image:height" content="630">',
      '<meta property="og:type" content="article">',
      '<meta name="twitter:card" content="summary_large_image">',
      `<meta name="twitter:title" content="${esc(title)}">`,
      `<meta name="twitter:description" content="${esc(desc)}">`,
      `<meta name="twitter:image" content="${esc(img)}">`,
    ].join('\n    ');
    // Drop the site-wide preview tags and use this report's instead.
    html = html
      .replace(/\s*<meta (property="og:[^"]+"|name="twitter:[^"]+")[^>]*>/g, '')
      .replace(/<title>[^<]*<\/title>/, `<title>${esc(title)} · perdoor</title>`)
      .replace('</head>', `    ${tags}\n  </head>`);
  }
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=86400');
  res.statusCode = 200;
  res.end(html);
}

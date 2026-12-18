// /api/og?p=... : the 1200×630 preview image for a shared X-Ray link.
import fs from 'node:fs';
import path from 'node:path';
import satori from 'satori';
import { Resvg } from '@resvg/resvg-js';
import { readPreview } from './_preview.js';

const font = (w) => fs.readFileSync(path.join(process.cwd(), 'api', '_og', `inter-latin-${w}-normal.woff`));
let FONTS = null;
// The wordmark as an image (grey per, white door with panel o's) for the dark card.
const MARK = 'data:image/svg+xml;base64,' + Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="-4 -40 654 185" width="236" height="67" fill="none" stroke-width="22" stroke-linecap="round" stroke-linejoin="round"><g stroke="#8E8A83"><circle cx="50" cy="50" r="39"/><path d="M11 11V130"/><path d="M112.5 50H190.5A39 39 0 1 0 181.4 75.1"/><path d="M214 89V11M214 50A39 39 0 0 1 266.3 13.4"/></g><g stroke="#FFFFFF"><circle cx="317" cy="50" r="39"/><path d="M356 -25V89"/><rect x="379.5" y="11" width="78" height="78" rx="12"/><rect x="481" y="11" width="78" height="78" rx="12"/><path d="M582.5 89V11M582.5 50A39 39 0 0 1 634.8 13.4"/></g></svg>').toString('base64');
const h = (type, style, ...children) => ({ type, props: { style, children: children.length <= 1 ? children[0] : children } });

export default async function handler(req, res) {
  const pv = readPreview(req.query && req.query.p) || { title: 'X-Ray', name: 'Drop in a deal. Get the snapshot.', facts: 'OM, rent roll and T12 reports in 90 seconds. Then chat with your deal.', k: [['Reports in', '90 sec'], ['Unusual figures', 'Flagged'], ['Then', 'Chat']] };
  if (!FONTS) FONTS = [{ name: 'Inter', data: font(400), weight: 400 }, { name: 'Inter', data: font(600), weight: 600 }, { name: 'Inter', data: font(800), weight: 800 }];
  const nameSize = pv.name.length > 44 ? 58 : pv.name.length > 30 ? 68 : 80;
  const tree = h('div', { width: 1200, height: 630, boxSizing: 'border-box', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: '64px 72px', background: '#0F1830', color: '#FFFFFF', fontFamily: 'Inter' },
    h('div', { display: 'flex', alignItems: 'center', justifyContent: 'space-between' },
      { type: 'img', props: { src: MARK, width: 236, height: 67, style: { display: 'flex' } } },
      h('div', { display: 'flex', padding: '10px 18px', borderRadius: 8, background: '#1E3A8A', fontSize: 24, fontWeight: 600, letterSpacing: '0.06em', textTransform: 'uppercase' }, pv.title)),
    h('div', { display: 'flex', flexDirection: 'column', gap: 18 },
      h('div', { display: 'flex', fontSize: nameSize, fontWeight: 800, letterSpacing: '-0.035em', lineHeight: 1.05 }, pv.name),
      pv.facts ? h('div', { display: 'flex', fontSize: 28, color: '#A7B3CC' }, pv.facts) : h('div', { display: 'flex' }, '')),
    h('div', { display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 24 },
      h('div', { display: 'flex', gap: 56 }, ...(pv.k.length ? pv.k : [['Multifamily', 'X-Ray']]).map(([l, v]) =>
        h('div', { display: 'flex', flexDirection: 'column', gap: 6 }, h('div', { display: 'flex', fontSize: 22, color: '#A7B3CC', fontWeight: 600 }, l), h('div', { display: 'flex', fontSize: 52, fontWeight: 800, letterSpacing: '-0.02em' }, v)))),
      h('div', { display: 'flex', fontSize: 22, color: '#8C95A8' }, 'perdoor.com')));
  const svg = await satori(tree, { width: 1200, height: 630, fonts: FONTS });
  const buf = new Resvg(svg, { fitTo: { mode: 'width', value: 1200 } }).render().asPng();
  res.setHeader('Content-Type', 'image/png');
  res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=604800, immutable');
  res.statusCode = 200;
  res.end(buf);
}

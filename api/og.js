// /api/og?p=... : the 1200×630 preview image for a shared X-Ray link.
import fs from 'node:fs';
import path from 'node:path';
import satori from 'satori';
import { Resvg } from '@resvg/resvg-js';
import { readPreview } from './_preview.js';

const font = (w) => fs.readFileSync(path.join(process.cwd(), 'api', '_og', `inter-latin-${w}-normal.woff`));
let FONTS = null;
const h = (type, style, ...children) => ({ type, props: { style, children: children.length <= 1 ? children[0] : children } });

export default async function handler(req, res) {
  const pv = readPreview(req.query && req.query.p) || { title: 'X-Ray', name: 'Free AI X-Rays for multifamily', facts: 'OMs, rent rolls and T12s in about 90 seconds', k: [] };
  if (!FONTS) FONTS = [{ name: 'Inter', data: font(400), weight: 400 }, { name: 'Inter', data: font(600), weight: 600 }, { name: 'Inter', data: font(800), weight: 800 }];
  const nameSize = pv.name.length > 44 ? 58 : pv.name.length > 30 ? 68 : 80;
  const tree = h('div', { width: 1200, height: 630, boxSizing: 'border-box', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: '64px 72px', background: '#0B1220', color: '#FFFFFF', fontFamily: 'Inter' },
    h('div', { display: 'flex', alignItems: 'center', justifyContent: 'space-between' },
      h('div', { display: 'flex', fontSize: 44, fontWeight: 800, letterSpacing: '-0.03em' }, h('span', { color: '#8E8A83' }, 'per'), h('span', { color: '#FFFFFF' }, 'door')),
      h('div', { display: 'flex', padding: '10px 18px', borderRadius: 8, background: '#1E3A8A', fontSize: 24, fontWeight: 600, letterSpacing: '0.06em', textTransform: 'uppercase' }, pv.title)),
    h('div', { display: 'flex', flexDirection: 'column', gap: 18 },
      h('div', { display: 'flex', fontSize: nameSize, fontWeight: 800, letterSpacing: '-0.035em', lineHeight: 1.05 }, pv.name),
      pv.facts ? h('div', { display: 'flex', fontSize: 28, color: '#A7B3CC' }, pv.facts) : h('div', { display: 'flex' }, '')),
    h('div', { display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 24 },
      h('div', { display: 'flex', gap: 56 }, ...(pv.k.length ? pv.k : [['Free', 'AI X-Ray']]).map(([l, v]) =>
        h('div', { display: 'flex', flexDirection: 'column', gap: 6 }, h('div', { display: 'flex', fontSize: 22, color: '#A7B3CC', fontWeight: 600 }, l), h('div', { display: 'flex', fontSize: 52, fontWeight: 800, letterSpacing: '-0.02em' }, v)))),
      h('div', { display: 'flex', fontSize: 22, color: '#8C95A8' }, 'perdoor.com')));
  const svg = await satori(tree, { width: 1200, height: 630, fonts: FONTS });
  const buf = new Resvg(svg, { fitTo: { mode: 'width', value: 1200 } }).render().asPng();
  res.setHeader('Content-Type', 'image/png');
  res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=604800, immutable');
  res.statusCode = 200;
  res.end(buf);
}

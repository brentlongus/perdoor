// GET /api/sponsors: the public sponsor list the site shows. Edited from /admin.
import { getSponsors } from './_store.js';

const PUBLIC = ['id', 'live', 'name', 'logo', 'line', 'url', 'cta', 'target'];
export default async function handler(req, res) {
  const list = (await getSponsors()).map((s) => Object.fromEntries(PUBLIC.map((k) => [k, s[k]])));
  res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=600');
  res.status(200).json({ sponsors: list });
}

// POST /api/event: anonymous counts (a visit, a share, a download, a sponsor view or click).
// No cookies, no IP or device is stored: only a +1 on today's tally.
import { logEvent } from './_store.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();
  let b = req.body;
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { b = {}; } }
  await logEvent(String((b && b.e) || '').slice(0, 40), b && typeof b.sp === 'string' ? b.sp.slice(0, 60) : null).catch(() => {});
  res.status(204).end();
}

// Email it in, on the browser's side: picks up X-Rays from forwarded emails, turns each into a normal
// saved report (built and encrypted here, like any other), and the server deletes its copy.
import { authHeader } from '../lib/account.js';
import { buildView } from './metrics.js';
import { makeShareUrl } from './shareLink.js';
import { saveRecent } from './recent.js';
import { loadOptions } from './options.js';
import { recentDetail } from '../pages/XRay.jsx';

let busy = null;
export async function inboxInfo(take) {
  const r = await fetch('/api/auth', { method: 'POST', headers: { 'Content-Type': 'application/json', ...authHeader() }, body: JSON.stringify({ action: 'inbox', take: !!take }) });
  if (!r.ok) throw new Error('inbox');
  return r.json();
}

// → number of reports added.
export function pickUpInbox() {
  if (busy) return busy;
  busy = (async () => {
    let j; try { j = await inboxInfo(true); } catch (e) { return 0; }
    let n = 0;
    for (const it of (j.items || [])) {
      try {
        const v = buildView(it.type, it.data);
        const url = await makeShareUrl(it.type, it.data, loadOptions());
        saveRecent({ url, name: v.name, title: v.title, detail: recentDetail(v), keys: (v.kpis || []).slice(0, 4).map((k) => [k.l, k.v]), facts: v.facts || '', via: 'email' });
        n += 1;
      } catch (e) { /* skip one that won't build */ }
    }
    return n;
  })().finally(() => { setTimeout(() => { busy = null; }, 1000); });
  return busy;
}

// "Keep my X-Rays in my account": when a signed-in person turns this on, their Your X-Rays list
// (the report links, notes and cases, never the original files) is copied to their account, so it
// shows on any device they sign in on. Each browser merges the account's copy in when it loads,
// and sends its list back a moment after anything changes.
import { onAccount, accountState, getReports, putReports } from './account.js';
import { listRecent, replaceRecent, listGone, keyOf, RECENT_EVT } from '../xray/recent.js';

const when = (x) => x.updated || x.when || 0;
let pulledFor = '', timer = null, merging = false, started = false;

export function mergeLists(local, remote, gone) {
  const goneAt = new Map();
  (gone || []).forEach((g) => { if (g && g.k) goneAt.set(g.k, Math.max(goneAt.get(g.k) || 0, g.at || 0)); });
  const out = new Map();
  [...(remote || []), ...(local || [])].forEach((x) => {
    if (!x || !x.url) return;
    const k = keyOf(x);
    if ((goneAt.get(k) || 0) >= when(x)) return;
    const had = out.get(k);
    if (!had || when(x) > when(had) || (when(x) === when(had) && (x.notes || []).length > (had.notes || []).length)) out.set(k, { ...x, starred: !!(x.starred || (had && had.starred)) });
    else if (x.starred) had.starred = true;
  });
  return [...out.values()];
}

const on = () => { const s = accountState(); return !!(s.account && s.account.sync); };

export async function pushNow() {
  if (!on()) return;
  try { await putReports({ list: listRecent(), gone: listGone() }); } catch (e) { /* tried again on the next change */ }
}
export async function pullNow() {
  if (!on()) return;
  try {
    const rep = await getReports();
    const gone = [...listGone(), ...((rep && rep.gone) || [])];
    merging = true;
    replaceRecent(mergeLists(listRecent(), rep ? rep.list : [], gone));
  } catch (e) { /* offline: try next load */ } finally { merging = false; }
  await pushNow();
}

export function startSync() {
  if (started) return; started = true;
  window.addEventListener(RECENT_EVT, () => {
    if (merging || !on()) return;
    clearTimeout(timer); timer = setTimeout(pushNow, 1500);
  });
  const check = (s) => {
    const id = s && s.account && s.account.sync ? s.account.email : '';
    if (id && id !== pulledFor) { pulledFor = id; pullNow(); }
    if (!id) pulledFor = '';
  };
  onAccount(check); check(accountState());
}

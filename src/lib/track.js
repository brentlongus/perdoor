// Anonymous counts for the admin page: a +1 on today's tally, nothing about the person.
export function track(e, sp) {
  try {
    if (/^\/admin/.test(window.location.pathname)) return;
    const body = JSON.stringify(sp ? { e, sp } : { e });
    if (navigator.sendBeacon && navigator.sendBeacon('/api/event', new Blob([body], { type: 'application/json' }))) return;
    fetch('/api/event', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true }).catch(() => {});
  } catch (err) { /* never block the page */ }
}
// One visit per browser tab session.
// Also counts whether this browser has been here before, using a yes/no marker kept in this browser only.
export function trackVisit() {
  try { if (sessionStorage.getItem('perdoor.v')) return; sessionStorage.setItem('perdoor.v', '1'); } catch (e) { /* ignore */ }
  track('visit');
  try {
    if (localStorage.getItem('perdoor.seen')) track('visit_return');
    else localStorage.setItem('perdoor.seen', '1');
  } catch (e) { /* private mode */ }
}
// An upload, plus whether this browser ran an X-Ray before and whether it first came in through a shared link.
export function trackUpload() {
  track('upload');
  try {
    if (localStorage.getItem('perdoor.ran')) track('upload_repeat');
    else localStorage.setItem('perdoor.ran', '1');
    if (localStorage.getItem('perdoor.via') === 'share') { track('upload_from_share'); localStorage.removeItem('perdoor.via'); }
  } catch (e) { /* private mode */ }
}
// Someone opened a link a colleague shared. Remembered (yes/no only) so a later upload counts as coming from a share.
export function trackSharedOpen() {
  track('shared_open');
  try { if (!localStorage.getItem('perdoor.ran')) localStorage.setItem('perdoor.via', 'share'); } catch (e) { /* private mode */ }
}

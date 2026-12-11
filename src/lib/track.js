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
export function trackVisit() {
  try { if (sessionStorage.getItem('perdoor.v')) return; sessionStorage.setItem('perdoor.v', '1'); } catch (e) { /* ignore */ }
  track('visit');
}

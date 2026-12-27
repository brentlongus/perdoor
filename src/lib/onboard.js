// Getting started: a few first steps shown on Your properties until they're done or hidden.
// Steps a report list can't show (shared, downloaded, opened a combined report) are marked here as they happen.
const K = 'perdoor.onb';
const read = () => { try { return JSON.parse(localStorage.getItem(K) || '{}') || {}; } catch (e) { return {}; } };
export const onb = read;
export function markOnb(step) {
  const o = read();
  if (o[step]) return;
  o[step] = Date.now();
  try { localStorage.setItem(K, JSON.stringify(o)); } catch (e) { /* private mode */ }
  try { window.dispatchEvent(new Event('perdoor:onb')); } catch (e) { /* ignore */ }
}

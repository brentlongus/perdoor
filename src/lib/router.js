import { useEffect, useState } from 'react';

// A tiny client-side router: real URLs, no hash, back button works.
export function navigate(to, o) {
  if (to === window.location.pathname + window.location.search) return;
  window.history[o && o.replace ? 'replaceState' : 'pushState']({ pd: 1 }, '', to);
  window.dispatchEvent(new Event('pd:navigate'));
  window.scrollTo(0, 0);
}

// Back: return to the previous perdoor page if there is one, otherwise go home.
export function goBack() {
  let fromSite = false;
  try { fromSite = !!document.referrer && new URL(document.referrer).origin === window.location.origin && !/\/admin/.test(document.referrer); } catch (e) { /* ignore */ }
  const st = window.history.state;
  if (window.history.length > 1 && ((st && st.pd) || fromSite)) window.history.back();
  else navigate('/');
}

export function useLocation() {
  const read = () => ({ path: window.location.pathname.replace(/\/+$/, '') || '/', search: new URLSearchParams(window.location.search) });
  const [loc, setLoc] = useState(read);
  useEffect(() => {
    const on = () => setLoc(read());
    window.addEventListener('popstate', on);
    window.addEventListener('pd:navigate', on);
    // A child may have navigated during first render, before this listener existed.
    if (read().path !== loc.path || window.location.search !== '?' + loc.search.toString() && (window.location.search || loc.search.toString())) on();
    return () => { window.removeEventListener('popstate', on); window.removeEventListener('pd:navigate', on); };
  }, []);
  return loc;
}

// Link that uses the router for plain left-clicks and lets the browser handle the rest.
export function linkProps(to) {
  return {
    href: to,
    onClick: (e) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      navigate(to);
    },
  };
}

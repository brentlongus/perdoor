import { useEffect, useState } from 'react';

// A tiny client-side router: real URLs, no hash, back button works.
export function navigate(to) {
  if (to === window.location.pathname + window.location.search) return;
  window.history.pushState({}, '', to);
  window.dispatchEvent(new Event('pd:navigate'));
  window.scrollTo(0, 0);
}

export function useLocation() {
  const read = () => ({ path: window.location.pathname.replace(/\/+$/, '') || '/', search: new URLSearchParams(window.location.search) });
  const [loc, setLoc] = useState(read);
  useEffect(() => {
    const on = () => setLoc(read());
    window.addEventListener('popstate', on);
    window.addEventListener('pd:navigate', on);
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

// The signed-in account, kept in one small store. The session is a random token in localStorage
// (not a cookie) and goes to the server as a Bearer header.
import { useEffect, useState } from 'react';

const KEY = 'perdoor.session';
const get = () => { try { return localStorage.getItem(KEY) || ''; } catch (e) { return ''; } };
const put = (t) => { try { if (t) localStorage.setItem(KEY, t); else localStorage.removeItem(KEY); } catch (e) { /* private mode */ } };

let state = { loaded: false, paywall: false, account: null };
const subs = new Set();
const emit = () => subs.forEach((f) => f(state));
const set = (patch) => { state = { ...state, ...patch }; emit(); };

export const authHeader = () => { const t = get(); return t ? { Authorization: 'Bearer ' + t } : {}; };

let inflight = null;
export function refreshAccount() {
  if (inflight) return inflight;
  inflight = fetch('/api/auth', { headers: authHeader() })
    .then((r) => r.json())
    .then((j) => { if (!j.account && get()) put(''); set({ loaded: true, paywall: !!j.paywall, account: j.account || null }); return state; })
    .catch(() => { set({ loaded: true }); return state; })
    .finally(() => { inflight = null; });
  return inflight;
}
export const accountState = () => state;
export function setAccount(account) { if (account) set({ account }); }

export function useAccount() {
  const [s, setS] = useState(state);
  useEffect(() => { subs.add(setS); if (!state.loaded) refreshAccount(); else setS(state); return () => subs.delete(setS); }, []);
  return s;
}

const post = async (body) => {
  let r;
  try { r = await fetch('/api/auth', { method: 'POST', headers: { 'Content-Type': 'application/json', ...authHeader() }, body: JSON.stringify(body) }); } catch (e) { throw new Error('We couldn’t reach perdoor. Check your connection.'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'Something went wrong. Please try again.');
  return j;
};
const signedIn = (j) => { put(j.session); set({ loaded: true, account: j.account }); return j.account; };

export const startSignIn = (email, mkt) => post({ action: 'start', email, mkt });
export const signInWithCode = (email, code) => post({ action: 'code', email, code }).then(signedIn);
export const signInWithLink = (token) => post({ action: 'link', token }).then(signedIn);
export const setMarketing = (mkt) => post({ action: 'prefs', mkt }).then((j) => { set({ account: j.account }); return j.account; });
export async function signOut() { await post({ action: 'signout' }).catch(() => {}); put(''); set({ account: null }); }

// Waits for the emailed link to be opened (on any device), then signs this tab in.
export function waitForLink(poll, onDone) {
  let stop = false;
  const tick = async () => {
    if (stop) return;
    try {
      const j = await (await fetch('/api/auth?poll=' + encodeURIComponent(poll))).json();
      if (j.state === 'done' && j.session) { put(j.session); await refreshAccount(); if (!stop) onDone(state.account); return; }
      if (j.state === 'expired') return;
    } catch (e) { /* try again */ }
    setTimeout(tick, 2500);
  };
  setTimeout(tick, 2500);
  return () => { stop = true; };
}

// Stripe: checkout opens a Stripe page. `newTab` keeps an X-Ray in progress on this page.
export async function billing(action, item, back, newTab) {
  const win = newTab ? window.open('', '_blank') : null;
  try {
    const r = await fetch('/api/billing', { method: 'POST', headers: { 'Content-Type': 'application/json', ...authHeader() }, body: JSON.stringify({ action, item, back }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.url) throw new Error(j.error === 'signin' ? 'Please sign in first.' : j.error || 'We couldn’t open checkout. Please try again.');
    if (win) win.location.href = j.url; else window.location.assign(j.url);
  } catch (e) {
    if (win) win.close();
    throw e;
  }
}

// Prices shown on the site (the server holds the real ones).
export const PRICES = {
  pro: { name: 'Pro', month: 19, year: 190, xrays: 10 },
  plus: { name: 'Pro Plus', month: 39, year: 390, xrays: 50 },
  free: { name: 'Free', xrays: 3 },
  single: 5,
};

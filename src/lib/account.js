// The signed-in account, kept in one small store. The session is a random token in localStorage
// (not a cookie) and goes to the server as a Bearer header.
import { useEffect, useState } from 'react';

const KEY = 'perdoor.session';
const get = () => { try { return localStorage.getItem(KEY) || ''; } catch (e) { return ''; } };
const put = (t) => { try { if (t) localStorage.setItem(KEY, t); else localStorage.removeItem(KEY); } catch (e) { /* private mode */ } };

// Preview mode for this browser: /?preview=on to start, /?preview=off to stop.
const PV = 'perdoor.preview';
// Test mode starts fresh, as a brand-new customer: your real saved reports, session and settings in this browser
// are set aside (perdoor.bk) and come back exactly as they were when you leave test mode.
const BK = 'perdoor.bk';
const ownKeys = () => Object.keys(localStorage).filter((k) => k.startsWith('perdoor.') && k !== PV && k !== BK);
const setAside = () => { const bk = {}; ownKeys().forEach((k) => { bk[k] = localStorage.getItem(k); localStorage.removeItem(k); }); localStorage.setItem(BK, JSON.stringify(bk)); };
const bringBack = () => { ownKeys().forEach((k) => localStorage.removeItem(k)); let bk = {}; try { bk = JSON.parse(localStorage.getItem(BK) || '{}'); } catch (e) { bk = {}; } Object.entries(bk).forEach(([k, v]) => { if (v != null) localStorage.setItem(k, v); }); localStorage.removeItem(BK); localStorage.removeItem(PV); };
try {
  const q = new URLSearchParams(window.location.search).get('preview');
  if (q === 'on' && localStorage.getItem(PV) !== '1') { if (!localStorage.getItem(BK)) setAside(); localStorage.setItem(PV, '1'); }
  if (q === 'off' && localStorage.getItem(PV) === '1') bringBack();
} catch (e) { /* ignore */ }
export const previewOn = () => { try { return localStorage.getItem(PV) === '1'; } catch (e) { return false; } };
export const stopPreview = () => { try { bringBack(); } catch (e) { /* ignore */ } window.location.assign('/'); };
// Start over in test mode: a new customer again (test reports, test account plan and guest X-Rays reset).
export async function restartPreview() {
  try { await fetch('/api/auth', { method: 'POST', headers: { 'Content-Type': 'application/json', ...authHeader() }, body: JSON.stringify({ action: 'preview-reset' }) }); } catch (e) { /* still clear locally */ }
  try { ownKeys().forEach((k) => localStorage.removeItem(k)); } catch (e) { /* ignore */ }
  window.location.assign('/');
}

let state = { loaded: false, beta: false, paywall: false, preview: false, account: null };
const subs = new Set();
const emit = () => subs.forEach((f) => f(state));
// While signed in, the account's "Prepared by / for" defaults are kept here so new reports can fill them in.
const PREP = 'perdoor.prepDefaults';
const keepPrep = (a) => { try { if (a) localStorage.setItem(PREP, JSON.stringify({ by: a.prepBy || '', for: a.prepFor || '' })); else localStorage.removeItem(PREP); } catch (e) { /* private mode */ } };
const set = (patch) => { state = { ...state, ...patch }; if ('account' in patch && (patch.account || state.loaded)) keepPrep(patch.account); emit(); };

// Guests: free X-Rays used without an account (the server keeps the real count; this mirrors it for the screens).
const GU = 'perdoor.guestUsed';
export const GUEST_FREE = 4; // one property's worth
export const guestUsed = () => { try { return Number(localStorage.getItem(GU)) || 0; } catch (e) { return 0; } };
export const setGuestUsed = (n) => { try { localStorage.setItem(GU, String(n)); } catch (e) { /* private mode */ } };
export const guestLeft = () => Math.max(0, GUEST_FREE - guestUsed());
// Private beta: an invite link (?invite=CODE) is kept in this browser and sent with X-Rays and sign-ups.
const INV = 'perdoor.invite';
try {
  const u = new URL(window.location.href);
  const c = u.searchParams.get('invite');
  if (c) { localStorage.setItem(INV, c.trim().toUpperCase().slice(0, 24)); u.searchParams.delete('invite'); window.history.replaceState(null, '', u.pathname + (u.search || '') + u.hash); }
} catch (e) { /* private mode */ }
export const inviteCode = () => { try { return localStorage.getItem(INV) || ''; } catch (e) { return ''; } };
export const authHeader = () => { const t = get(); const inv = inviteCode(); return { ...(t ? { Authorization: 'Bearer ' + t } : {}), ...(previewOn() ? { 'X-Perdoor-Preview': '1' } : {}), ...(inv ? { 'X-Perdoor-Invite': inv } : {}) }; };

let inflight = null;
export function refreshAccount() {
  if (inflight) return inflight;
  inflight = fetch('/api/auth', { headers: authHeader() })
    .then((r) => r.json())
    .then((j) => { if (!j.account && get()) put(''); set({ loaded: true, beta: !!j.beta, paywall: !!j.paywall, preview: !!j.preview, account: j.account || null }); return state; })
    .catch(() => { set({ loaded: true }); return state; })
    .finally(() => { inflight = null; });
  return inflight;
}
export const accountState = () => state;
export const onAccount = (fn) => { subs.add(fn); return () => subs.delete(fn); };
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
const signedIn = (j) => { put(j.session); try { if (!localStorage.getItem('perdoor.welcomed')) localStorage.setItem('perdoor.welcome', '1'); } catch (e) { /* ignore */ } set({ loaded: true, account: j.account }); return j.account; };

export const startSignIn = (email, mkt) => post({ action: 'start', email, mkt, invite: inviteCode() || undefined });
export const signInWithCode = (email, code) => post({ action: 'code', email, code }).then(signedIn);
export const signInWithLink = (token) => post({ action: 'link', token }).then(signedIn);
export const setPrefs = (prefs) => post({ action: 'prefs', ...prefs }).then((j) => { set({ account: j.account }); return j.account; });
export const setSync = (sync) => post({ action: 'prefs', sync }).then((j) => { set({ account: j.account }); return j.account; });
export const getActivity = () => post({ action: 'activity' }).then((j) => j.activity || []);
export const getReports = () => post({ action: 'reports' }).then((j) => j.reports);
export const putReports = (rep) => post({ action: 'reports', put: rep });
export const setMarketing = (mkt) => post({ action: 'prefs', mkt }).then((j) => { set({ account: j.account }); return j.account; });
export async function signOut() { await post({ action: 'signout' }).catch(() => {}); put(''); set({ account: null }); }

// Waits for the emailed link to be opened (on any device), then signs this tab in.
export function waitForLink(poll, onDone) {
  let stop = false;
  const tick = async () => {
    if (stop) return;
    try {
      const j = await (await fetch('/api/auth?poll=' + encodeURIComponent(poll), { headers: authHeader() })).json();
      if (j.state === 'done' && j.session) { put(j.session); await refreshAccount(); if (!stop) onDone(state.account); return; }
      if (j.state === 'expired') return;
    } catch (e) { /* try again */ }
    setTimeout(tick, 2500);
  };
  setTimeout(tick, 2500);
  return () => { stop = true; };
}

// Stripe: checkout opens a Stripe page. `newTab` keeps an X-Ray in progress on this page.
export async function previewBilling(action, item) {
  const r = await fetch('/api/billing', { method: 'POST', headers: { 'Content-Type': 'application/json', ...authHeader() }, body: JSON.stringify({ action, item }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'Something went wrong.');
  return j;
}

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
// Usage is by property: each property includes every X-Ray (OM, rent roll, T12, location).
export const PRICES = {
  pro: { name: 'Pro', month: 29, year: 290, props: 10 },
  plus: { name: 'Pro Plus', month: 39, year: 390, props: 50 },
  free: { name: 'Free', props: 1 },
  topup: { n: 5, price: 10 },
};

// Add 5 properties. Step one asks what it would charge (the card on file, or a checkout page);
// step two charges it. Returns { card } / { checkout }, then { account } or opens checkout.
export async function topUp(confirm, back, newTab) {
  const win = confirm && newTab ? window.open('', '_blank') : null;
  try {
    const r = await fetch('/api/billing', { method: 'POST', headers: { 'Content-Type': 'application/json', ...authHeader() }, body: JSON.stringify({ action: 'topup', confirm: !!confirm, back }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error === 'signin' ? 'Please sign in first.' : j.error || 'We couldn’t add properties. Please try again.');
    if (j.account) { if (win) win.close(); set({ account: j.account }); return j; }
    if (j.url) { if (win) win.location.href = j.url; else window.location.assign(j.url); return j; }
    if (win) win.close();
    return j;
  } catch (e) { if (win) win.close(); throw e; }
}

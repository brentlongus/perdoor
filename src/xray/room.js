// Live review: a "room" for a shared report where everyone with the link can comment and see each other's
// questions. Every entry is encrypted here (AES-GCM) with a key that travels only in the link after "#"
// as "~r<id>.<key>", so perdoor stores only scrambled text. Rooms are polled every few seconds while open.
import { useEffect, useRef, useState } from 'react';
import { accountState, authHeader } from '../lib/account.js';

const b64url = (bytes) => {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const unb64url = (str) => {
  const s = atob(str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4));
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
};
const keyOf = (k) => crypto.subtle.importKey('raw', unb64url(k), 'AES-GCM', false, ['encrypt', 'decrypt']);
async function seal(k, obj) {
  const key = await keyOf(k);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(obj))));
  const out = new Uint8Array(12 + ct.length); out.set(iv); out.set(ct, 12);
  return b64url(out);
}
async function unseal(k, str) {
  try {
    const key = await keyOf(k);
    const b = unb64url(str);
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.subarray(0, 12) }, key, b.subarray(12));
    return JSON.parse(new TextDecoder().decode(pt));
  } catch (e) { return null; }
}

// The "~r<id>.<key>" part of a link's "#", if any.
export function roomOf(hash) {
  const m = String(hash || '').match(/~r([A-Za-z0-9]{10,20})\.([A-Za-z0-9_-]{16,64})/);
  return m ? { id: m[1], k: m[2] } : null;
}
export const roomTag = (room) => (room ? '~r' + room.id + '.' + room.k : '');

export async function newRoom() {
  const r = await fetch('/api/share', { method: 'POST', headers: { 'Content-Type': 'application/json', ...authHeader() }, body: JSON.stringify({ op: 'room' }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.id) throw new Error('room');
  return { id: j.id, k: b64url(crypto.getRandomValues(new Uint8Array(32))) };
}

export async function postRoom(room, entry) {
  const c = await seal(room.k, { ...entry, at: Date.now() });
  const r = await fetch('/api/share', { method: 'POST', headers: { 'Content-Type': 'application/json', ...authHeader() }, body: JSON.stringify({ op: 'post', id: room.id, c }) });
  if (!r.ok) throw new Error(r.status === 409 ? 'This review is full.' : 'That didn’t send. Try again.');
  window.dispatchEvent(new Event('perdoor:room'));
}

async function readRoom(room, from) {
  const r = await fetch('/api/share?room=' + encodeURIComponent(room.id) + '&from=' + from, { cache: 'no-store' });
  if (!r.ok) throw new Error(r.status === 404 ? 'gone' : 'read');
  const j = await r.json();
  const items = await Promise.all((j.items || []).map((c) => unseal(room.k, c)));
  return { items, next: from + (j.items || []).length };
}

// Your name for comments, kept in this browser.
// Signed in with a name on the account? That's the name. Otherwise the one typed once in this browser.
export const myName = () => { const a = accountState().account; if (a && a.name) return a.name; try { return localStorage.getItem('perdoor.name') || ''; } catch (e) { return ''; } };
export const setMyName = (n) => { try { localStorage.setItem('perdoor.name', String(n).trim().slice(0, 40)); } catch (e) { /* ignore */ } };

// Live entries of a room: [{ t: 'c' | 'qa', by, text?, q?, a?, at }]. Polls every 5 seconds while the page is visible.
export function useRoom(room, fast) {
  const fastRef = useRef(fast); fastRef.current = fast;
  const [items, setItems] = useState([]);
  const [state, setState] = useState(room ? 'loading' : 'off');
  const next = useRef(0);
  const rid = room ? room.id : '';
  useEffect(() => {
    if (!room) { setState('off'); return undefined; }
    let on = true, timer = null;
    next.current = 0; setItems([]); setState('loading');
    const tick = async () => {
      if (!on) return;
      if (!document.hidden) {
        try {
          const { items: got, next: n } = await readRoom(room, next.current);
          if (!on) return;
          next.current = n;
          const ok = got.filter((x) => x && (x.t === 'c' || x.t === 'qa' || x.t === 'f'));
          if (ok.length) setItems((prev) => [...prev, ...ok]);
          setState('live');
        } catch (e) { if (on) setState(e.message === 'gone' ? 'gone' : 'error'); }
      }
      timer = setTimeout(tick, fastRef.current ? 3000 : 10000);
    };
    const now = () => { clearTimeout(timer); tick(); };
    tick();
    window.addEventListener('perdoor:room', now);
    return () => { on = false; clearTimeout(timer); window.removeEventListener('perdoor:room', now); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rid]);
  return { items, state };
}

// Who's here now: each open page posts its (encrypted) name every 20 seconds; names seen in the last 45 seconds count.
const CID = (() => { try { let c = sessionStorage.getItem('perdoor.cid'); if (!c) { c = Math.random().toString(36).slice(2, 12) + Math.random().toString(36).slice(2, 8); sessionStorage.setItem('perdoor.cid', c); } return c; } catch (e) { return 'x' + Math.random().toString(36).slice(2, 14); } })();
export function useHere(room, name) {
  const [here, setHere] = useState([]);
  const rid = room ? room.id : '';
  useEffect(() => {
    if (!room) return undefined;
    let on = true, timer = null;
    const beat = async () => {
      if (!on) return;
      if (!document.hidden) {
        try {
          const who = myName() || name || '';
          if (who) {
            const c = await seal(room.k, { n: who });
            await fetch('/api/share', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ op: 'here', id: room.id, cid: CID, c }) });
          }
          const r = await fetch('/api/share?room=' + encodeURIComponent(room.id) + '&here=1', { cache: 'no-store' });
          if (r.ok) {
            const j = await r.json();
            const names = (await Promise.all((j.here || []).map((c) => unseal(room.k, c)))).filter((x) => x && x.n).map((x) => String(x.n).slice(0, 40));
            if (on) setHere([...new Set(names)]);
          }
        } catch (e) { /* try again next beat */ }
      }
      timer = setTimeout(beat, 10000);
    };
    beat();
    return () => { on = false; clearTimeout(timer); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rid]);
  return here;
}

// What you've already seen in each room, so the home page can show "new" on a report's card.
const SEEN = 'perdoor.roomSeen';
export const seenOf = (id) => { try { return (JSON.parse(localStorage.getItem(SEEN) || '{}') || {})[id] || 0; } catch (e) { return 0; } };
export const markSeen = (id, n) => { try { const m = JSON.parse(localStorage.getItem(SEEN) || '{}') || {}; if ((m[id] || 0) !== n) { m[id] = n; localStorage.setItem(SEEN, JSON.stringify(m)); } } catch (e) { /* ignore */ } };
export async function roomCount(room) {
  const r = await fetch('/api/share?room=' + encodeURIComponent(room.id) + '&count=1', { cache: 'no-store' });
  if (!r.ok) return null;
  return (await r.json()).n || 0;
}

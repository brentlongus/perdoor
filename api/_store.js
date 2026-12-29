import { createHash } from 'node:crypto';
// Small helper for the Upstash Redis database (REST API, no extra packages).
// If the database isn't connected yet, every call quietly does nothing, so the site keeps working.
// What's stored: anonymous X-Ray activity (document type, city, state, unit count, cost, time,
// result), daily counts, sponsor views/clicks and the sponsor list. Never files, names or figures.

const env = (name) => process.env[name] || Object.entries(process.env).find(([k]) => k.toUpperCase() === name)?.[1];
const URL_ = () => env('KV_REST_API_URL') || env('UPSTASH_REDIS_REST_URL');
const TOKEN = () => env('KV_REST_API_TOKEN') || env('UPSTASH_REDIS_REST_TOKEN');

export const hasStore = () => !!(URL_() && TOKEN());

// Run several commands in one round trip. Returns an array of results (null on any failure).
export async function redis(cmds) {
  if (!hasStore() || !cmds.length) return null;
  try {
    const r = await fetch(URL_().replace(/\/$/, '') + '/pipeline', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + TOKEN(), 'Content-Type': 'application/json' },
      body: JSON.stringify(cmds),
    });
    if (!r.ok) { console.warn('[store] HTTP', r.status); return null; }
    const out = await r.json();
    return out.map((x) => (x && 'result' in x ? x.result : null));
  } catch (e) {
    console.warn('[store] failed:', e && e.message);
    return null;
  }
}

export const day = (t = Date.now()) => new Date(t).toLocaleDateString('en-CA', { timeZone: 'America/Phoenix' }); // YYYY-MM-DD, Arizona time
const KEEP_DAYS = 400;
const KEEP_RUNS = 5000;

// Sonnet list price: $2 in / $10 out per million tokens.
export function usageOf(msg) {
  const u = (msg && msg.usage) || {};
  const inT = (u.input_tokens || 0) + (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0);
  const outT = u.output_tokens || 0;
  return { inT, outT, cost: (inT * 2 + outT * 10) / 1e6 };
}

const ST = 'AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY'.split(' ');
export function placeOf(address) {
  const m = String(address || '').match(/([A-Za-z][A-Za-z .'-]{1,40}),\s*([A-Z]{2})\b/g);
  if (!m) return {};
  for (let i = m.length - 1; i >= 0; i--) {
    const [, city, st] = m[i].match(/([A-Za-z][A-Za-z .'-]{1,40}),\s*([A-Z]{2})\b/);
    if (ST.includes(st)) return { city: city.replace(/^.*\d\s+/, '').trim().slice(0, 40), state: st };
  }
  return {};
}

// One X-Ray or question. Kept as a short list of recent runs plus daily totals.
export async function logRun(run) {
  if (!hasStore()) return;
  const d = day(run.t || Date.now());
  const rec = JSON.stringify({ t: Date.now(), ...run });
  const k = 'd:' + d;
  const micros = Math.round((run.cost || 0) * 1e6);
  await redis([
    ['LPUSH', 'runs', rec],
    ['LTRIM', 'runs', '0', String(KEEP_RUNS - 1)],
    ['HINCRBY', k, run.mode === 'ask' ? 'asks' : 'runs', '1'],
    ...(run.mode !== 'ask' && run.type ? [['HINCRBY', k, 'type:' + run.type, '1']] : []),
    ...(run.ok ? [] : [['HINCRBY', k, 'fail', '1']]),
    ['HINCRBY', k, 'costMicros', String(micros)],
    ['HINCRBY', k, 'inTok', String(run.inT || 0)],
    ['HINCRBY', k, 'outTok', String(run.outT || 0)],
    ...(run.ms ? [['HINCRBY', k, 'ms', String(Math.round(run.ms))]] : []),
    ...(run.state ? [['HINCRBY', 'states', run.state, '1']] : []),
    ['EXPIRE', k, String(KEEP_DAYS * 86400)],
  ]);
}

// Anonymous page events and sponsor views/clicks, counted per day.
export const EVENTS = ['visit', 'subscribe', 'issue', 'visit_return', 'upload', 'upload_repeat', 'upload_from_share', 'share_open', 'share_copy', 'share_email', 'share_text', 'share_slack', 'share_linkedin', 'tell_email', 'tell_text', 'tell_copy', 'download_pdf', 'download_csv', 'download_xlsx', 'print', 'shared_open', 'sponsor_view', 'sponsor_click', 'accurate_yes', 'accurate_no'];
export async function logEvent(e, sponsor) {
  if (!hasStore() || !EVENTS.includes(e)) return;
  const k = 'd:' + day();
  const cmds = [['HINCRBY', k, 'ev:' + e, '1'], ['EXPIRE', k, String(KEEP_DAYS * 86400)]];
  if (sponsor && /^[a-z0-9-]{1,60}$/.test(sponsor) && (e === 'sponsor_view' || e === 'sponsor_click')) {
    cmds.push(['HINCRBY', k, 'sp:' + sponsor + ':' + (e === 'sponsor_view' ? 'v' : 'c'), '1']);
  }
  await redis(cmds);
}

// Sponsors: kept as one JSON value. Falls back to the built-in sample when none are saved.
export const DEFAULT_SPONSORS = [
  {
    id: 'sampleco',
    live: false,
    name: 'SampleCo',
    logo: '/sponsors/sampleco.svg',
    line: 'Mortgage bankers for multifamily. Agency, bridge and construction loans from $2M to $100M.',
    url: 'https://example.com/',
    cta: 'Get a loan quote',
    target: {},
  },
];
export async function getSponsors() {
  const r = await redis([['GET', 'sponsors']]);
  if (r && r[0]) { try { const v = JSON.parse(r[0]); if (Array.isArray(v)) return v; } catch (e) { /* fall through */ } }
  return DEFAULT_SPONSORS;
}
export async function saveSponsors(list) {
  const r = await redis([['SET', 'sponsors', JSON.stringify(list)]]);
  return !!(r && r[0] === 'OK');
}

// ---- Usage limits: a per-visitor daily cap and a site-wide daily AI spend cap ----
// Visitors are counted by a one-way hash of their IP address with a secret salt, kept for two days.
export const LIMIT_DEFAULTS = { capUsd: 40, perDay: 20, asksPerDay: 60 };
export async function getLimits() {
  const [raw] = (await redis([['GET', 'limits']])) || [];
  try { return { ...LIMIT_DEFAULTS, ...(raw ? JSON.parse(raw) : {}) }; } catch (e) { return { ...LIMIT_DEFAULTS }; }
}
export async function saveLimits(l) {
  const out = await redis([['SET', 'limits', JSON.stringify(l)]]);
  return !!(out && out[0] === 'OK');
}
const who = (ip) => createHash('sha256').update(String(ip || 'x') + '|' + (process.env.ADMIN_PASSWORD || 'perdoor')).digest('base64url').slice(0, 16);
// Returns null when the run may go ahead, or a short reason ('cap' or 'person') when it may not.
export async function checkLimits(ip, mode) {
  if (!hasStore()) return null;
  const d = day();
  const key = 'u:' + d + ':' + (mode === 'ask' ? 'a:' : 'x:') + who(ip);
  const lim = await getLimits();
  const out = await redis([['HGET', 'd:' + d, 'costMicros'], ['INCR', key], ['EXPIRE', key, '172800']]);
  if (!out) return null; // database hiccup: don't block people
  const spent = (Number(out[0]) || 0) / 1e6;
  if (lim.capUsd > 0 && spent >= lim.capUsd) return 'cap';
  const n = Number(out[1]) || 0;
  if (n > (mode === 'ask' ? lim.asksPerDay : lim.perDay)) return 'person';
  return null;
}

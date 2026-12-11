// Live benchmark rates for loan sizing.
// 5, 7 and 10-year Treasury yields from the U.S. Treasury's daily par yield curve,
// and SOFR from the New York Fed. FRED is the fallback for both. No keys needed.
// Cached at the edge for an hour, so this runs a few times a day, not per visitor.

const UA = { 'User-Agent': 'perdoor.com rates (hello@perdoor.com)' };

async function get(url, ms = 6000) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(url, { headers: UA, signal: ctl.signal });
    if (!r.ok) throw new Error(url + ' ' + r.status);
    return await r.text();
  } finally { clearTimeout(t); }
}

const csvRows = (txt) => txt.trim().split(/\r?\n/).map((l) => l.split(',').map((c) => c.replace(/^"|"$/g, '').trim()));
const isoFromUs = (s) => { const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s); return m ? `${m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}` : s; };

async function treasury() {
  const y = new Date().getUTCFullYear();
  for (const yr of [y, y - 1]) {
    const txt = await get(`https://home.treasury.gov/resource-center/data-chart-center/interest-rates/daily-treasury-rates.csv/${yr}/all?type=daily_treasury_yield_curve&field_tdr_date_value=${yr}&page&_format=csv`);
    const rows = csvRows(txt);
    if (rows.length < 2) continue;
    const h = rows[0].map((x) => x.toLowerCase());
    const col = (name) => h.indexOf(name);
    const iD = col('date'), i5 = col('5 yr'), i7 = col('7 yr'), i10 = col('10 yr');
    if (iD < 0 || i10 < 0) throw new Error('treasury columns');
    // newest first, but sort to be safe
    const data = rows.slice(1).map((r) => ({ date: isoFromUs(r[iD]), y5: +r[i5], y7: +r[i7], y10: +r[i10] })).filter((r) => isFinite(r.y10) && r.y10 > 0);
    data.sort((a, b) => (a.date < b.date ? 1 : -1));
    if (data.length) return { ...data[0], source: 'U.S. Treasury' };
  }
  throw new Error('treasury empty');
}

async function fredLatest(id) {
  const from = new Date(Date.now() - 45 * 864e5).toISOString().slice(0, 10);
  const rows = csvRows(await get(`https://fred.stlouisfed.org/graph/fredgraph.csv?id=${id}&cosd=${from}`)).slice(1)
    .filter((r) => r[1] && r[1] !== '.' && isFinite(+r[1]));
  if (!rows.length) throw new Error('fred ' + id);
  const last = rows[rows.length - 1];
  return { date: last[0], value: +last[1] };
}

async function treasuryFred() {
  const [a, b, c] = await Promise.all(['DGS5', 'DGS7', 'DGS10'].map(fredLatest));
  return { date: c.date, y5: a.value, y7: b.value, y10: c.value, source: 'FRED (U.S. Treasury)' };
}

async function sofr() {
  const j = JSON.parse(await get('https://markets.newyorkfed.org/api/rates/secured/sofr/last/1.json'));
  const r = (j.refRates || [])[0];
  if (!r || !isFinite(+r.percentRate)) throw new Error('sofr');
  return { date: r.effectiveDate, value: +r.percentRate, source: 'New York Fed' };
}

async function sofrFred() {
  const r = await fredLatest('SOFR');
  return { ...r, source: 'FRED (New York Fed)' };
}

const first = async (...fns) => { let err; for (const f of fns) { try { return await f(); } catch (e) { err = e; } } throw err; };

export default async function handler(req, res) {
  const [t, s] = await Promise.allSettled([first(treasury, treasuryFred), first(sofr, sofrFred)]);
  const out = {
    treasury: t.status === 'fulfilled' ? t.value : null,
    sofr: s.status === 'fulfilled' ? s.value : null,
    fetched: new Date().toISOString(),
  };
  if (!out.treasury) console.warn('[rates] treasury failed:', t.reason && t.reason.message);
  if (!out.sofr) console.warn('[rates] sofr failed:', s.reason && s.reason.message);
  const okAny = out.treasury || out.sofr;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', okAny ? 'public, s-maxage=3600, stale-while-revalidate=86400' : 'no-store');
  res.status(okAny ? 200 : 503).end(JSON.stringify(out));
}

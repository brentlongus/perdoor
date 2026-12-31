import { useEffect, useRef, useState } from 'react';
import { Check, Close } from '../components/icons.jsx';
import { prepareFile, runXray } from '../xray/client.js';
import { buildView, unitsFromPerUnit } from '../xray/metrics.js';
import { makeShareUrl } from '../xray/shareLink.js';
import { newFileKey, putFile } from '../xray/fileStore.js';
import { saveRecent, saveCombined, openHref } from '../xray/recent.js';
import { recallProp, rememberProp } from '../xray/props.js';
import { loadOptions } from '../xray/options.js';
import { takePendingDeal, takePendingDealKey } from '../lib/pending.js';
import { accountState, refreshAccount, guestLeft } from '../lib/account.js';
import { linkProps, navigate } from '../lib/router.js';
import { trackUpload } from '../lib/track.js';
import { recentDetail } from './XRay.jsx';

// Drop a whole deal: several files at once. Each runs as its own X-Ray (all at the same time),
// is saved on its own, and then they open together as one combined report.
const LABEL = { om: 'OM', rent_roll: 'Rent roll', t12: 'T12', location: 'Location' };
const RANK = { 'OM X-Ray': 0, 'Location X-Ray': 1, 'Rent Roll X-Ray': 2, 'T12 X-Ray': 3 };
const SHORT = { 'OM X-Ray': 'OM', 'Rent Roll X-Ray': 'Rent Roll', 'T12 X-Ray': 'T12', 'Location X-Ray': 'Location' };
const EXPECT = 90;
const norm = (s) => String(s || '').toLowerCase().replace(/\b(apartments?|apts?|the|homes|residences|community|at)\b/g, '').replace(/[^a-z0-9]/g, '');
// "2401 W Peoria Ave, Phoenix, AZ 85029" -> { street: "2401 W Peoria Ave", zip: "85029" }
const placeOf = (addr) => {
  const a = String(addr || '').trim();
  const zip = (a.match(/\b(\d{5})(?:-\d{4})?\s*$/) || [])[1];
  const street = a.split(',')[0].trim();
  return zip && /^\d+\s+\S/.test(street) ? { street, zip } : null;
};

// Each file as prepared for the AI, kept with the file so later questions needn't prepare it again.
const PREPS = new WeakMap();

export default function DealRun() {
  const [dealKey] = useState(() => takePendingDealKey()); // dropped on a deal card: everything joins that deal
  // Files dropped together are one property, so they count as one (the deal's key when dropped on a deal).
  const [propKey] = useState(() => dealKey || 'b:' + Math.random().toString(36).slice(2, 12));
  const [pend] = useState(() => { const d = takePendingDeal(); return Array.isArray(d) ? { files: d, adopt: {} } : d || { files: [], adopt: {} }; });
  const files = pend.files;
  const adopt = pend.adopt || {};
  const [rows, setRows] = useState(() => files.map((f, i) => ({ i, name: f.name, size: f.size, status: 'wait' })));
  const [addLoc, setAddLoc] = useState(true);
  const [loc, setLoc] = useState(null); // { status, place, ... }
  const [gate, setGate] = useState(null);
  const [ask, setAsk] = useState(false); // names differ: ask before combining
  const [started] = useState(Date.now());
  const [now, setNow] = useState(Date.now());
  const live = useRef(true);
  const done = useRef(false);
  const addLocRef = useRef(true);
  const locStarted = useRef(false);
  addLocRef.current = addLoc;
  const opts = useRef(loadOptions()).current;

  useEffect(() => { live.current = true; const t = setInterval(() => setNow(Date.now()), 300); return () => { live.current = false; clearInterval(t); }; }, []);
  useEffect(() => { if (!files.length) navigate('/', { replace: true }); }, [files.length]);

  const patch = (i, p) => setRows((rs) => rs.map((r) => (r.i === i ? { ...r, ...p } : r)));
  const save = (type, data, file) => {
    const v = buildView(type, data);
    const fk = file ? newFileKey() : undefined;
    if (file) putFile(fk, file, PREPS.get(file));
    return makeShareUrl(type, data, opts).then((url) => {
      const id = saveRecent({ url, fk, deal: dealKey || undefined, name: v.name, title: v.title, detail: recentDetail(v), keys: (v.kpis || []).slice(0, 4).map((k) => [k.l, k.v]), facts: v.facts || '' });
      return { id, url, fk, name: v.name, title: v.title, units: (data.property || {}).units };
    });
  };

  const runLocation = async (place) => {
    setLoc({ status: 'run', place });
    try {
      const out = await runXray({ street: place.street, zip: place.zip }, null, 'location', undefined, { key: propKey });
      const s = await save('location', out.data);
      if (live.current) setLoc({ status: 'done', place, saved: s });
    } catch (e) {
      if (live.current) setLoc({ status: 'fail', place, err: (e && e.message) || 'The location snapshot didn’t work.' });
    }
  };

  const runOne = async (i) => {
    const f = files[i];
    patch(i, { status: 'run', err: '', started: Date.now() });
    try {
      // A file that was already running when more were added: wait for that run instead of starting again.
      const job = adopt[i];
      delete adopt[i];
      const out = job ? await job : await runXray(await prepareFile(f, () => {}).then((d) => { PREPS.set(f, d); return d; }), null, undefined, undefined, { key: propKey });
      if (out.data && !out.data.property) out.data.property = {};
      const p = (out.data && out.data.property) || {};
      if (!(p.units > 0) && out.type === 't12') { const u = unitsFromPerUnit(out.data); if (u) { p.units = u; p.units_by = 'derived'; } }
      const mem = recallProp(p.name);
      if (!p.address && mem.address) p.address = mem.address;
      rememberProp(p.name, { units: p.units, address: p.address });
      const s = await save(out.type, out.data, f);
      if (!live.current) return;
      patch(i, { status: 'done', type: out.type, saved: s, address: p.address || '' });
      // The first document with a street address and ZIP starts the location snapshot.
      const place = placeOf(p.address);
      if (place && addLocRef.current && !locStarted.current) { locStarted.current = true; runLocation(place); }
    } catch (e) {
      if (!live.current) return;
      if (e && (e.code === 'signin' || e.code === 'upgrade')) { setGate(e.code); refreshAccount(); }
      patch(i, { status: 'fail', err: (e && e.message) || 'Something went wrong with this file.' });
    }
  };

  // Paid plans: check there are enough X-Rays for every file before starting.
  useEffect(() => {
    if (!files.length) return;
    (async () => {
      let s = accountState();
      if (!s.loaded) s = await refreshAccount();
      if (!live.current) return;
      const need = files.length - Object.keys(adopt).length;
      if (s.paywall && (s.account ? s.account.left < 1 : guestLeft() < need)) { setGate(s.account ? 'upgrade' : 'signin'); return; }
      trackUpload();
      files.forEach((_, i) => runOne(i));
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const ok = rows.filter((r) => r.status === 'done');
  const busy = rows.some((r) => r.status === 'run' || r.status === 'wait') || (loc && loc.status === 'run');
  const failed = rows.filter((r) => r.status === 'fail');
  const parts = [...ok.map((r) => r.saved), ...(loc && loc.status === 'done' ? [loc.saved] : [])].filter(Boolean);
  const docNames = [...new Set(ok.map((r) => norm(r.saved.name)).filter(Boolean))];

  const combine = () => {
    if (done.current || parts.length < 2) return;
    done.current = true;
    const chosen = parts.slice().sort((a, b) => (RANK[a.title] ?? 9) - (RANK[b.title] ?? 9));
    const lead = chosen.find((x) => x.title !== 'Location X-Ray') || chosen[0];
    const id = saveCombined({ name: lead.name, parts: chosen, detail: chosen.map((x) => SHORT[x.title] || x.title).join(' · '), units: lead.units });
    navigate(openHref({ url: '/combined', id }), { replace: true });
  };

  // When everything has finished: combine on its own, unless the documents look like different properties.
  useEffect(() => {
    if (busy || done.current || gate) return;
    if (parts.length >= 2 && !failed.length) { if (docNames.length > 1) setAsk(true); else combine(); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [busy, parts.length, failed.length]);

  if (!files.length) return null;
  const secs = (now - started) / 1000;
  const pct = busy ? Math.min(95, 100 * (1 - Math.exp(-secs / (EXPECT * 0.45)))) : 100;
  const left = Math.max(0, Math.round(EXPECT - secs));
  const Icon = ({ s }) => (s === 'done' ? <span className="dr-ic ok"><Check size={12} color="#FFFFFF" /></span> : s === 'fail' ? <span className="dr-ic bad"><Close size={11} color="#FFFFFF" /></span> : s === 'off' ? <span className="dr-ic off" /> : <span className="dr-ic spin" />);
  return (
    <main className="tool-main">
      <section className="work dr" aria-live="polite" aria-label="Running your property">
        <div className="work-body">
          <span className="work-kicker">{busy ? 'Running' : 'Done'}</span>
          <h1 className="work-title">Your deal, {files.length} files</h1>
          <span className="work-size">Each file runs as its own X-Ray, all at the same time. Then they open together as one report.</span>

          {gate ? (
            <div className="dr-gate">
              <strong>{gate === 'signin' ? 'Sign in to run this property.' : 'You’ve used this month’s properties.'}</strong>
              <span>{gate === 'signin' ? 'Use your email; it takes a minute.' : 'All of these files count as one property.'} <a className="textlink" {...linkProps(gate === 'signin' ? '/signin' : '/pricing')}>{gate === 'signin' ? 'Sign in' : 'Add more'}</a></span>
            </div>
          ) : null}

          <ul className="dr-list">
            {rows.map((r) => (
              <li key={r.i} className={'dr-row ' + r.status}>
                <Icon s={r.status} />
                <span className="dr-type">{r.type ? LABEL[r.type] : r.status === 'fail' ? 'Couldn’t read' : 'Reading…'}</span>
                <span className="dr-name" title={r.name}>{r.saved ? r.saved.name : r.name}<small>{r.saved ? r.name : r.status === 'fail' ? r.err : ''}</small></span>
                {r.status === 'fail' && !gate ? <button type="button" className="textlink" onClick={() => runOne(r.i)}>Try again</button> : null}
              </li>
            ))}
            <li className={'dr-row ' + (loc ? loc.status : 'off')}>
              <Icon s={loc ? (loc.status === 'run' ? 'run' : loc.status) : 'off'} />
              <span className="dr-type">Location</span>
              <span className="dr-name">{loc ? loc.place.street + ', ' + loc.place.zip : 'Add the location'}<small>{loc ? (loc.status === 'fail' ? loc.err : 'From the address in your documents') : busy ? 'Runs from the address in your documents' : 'No street address found in the documents'}</small></span>
              {!loc && busy ? <label className="dr-tick"><input type="checkbox" checked={addLoc} onChange={(e) => setAddLoc(e.target.checked)} /> Include</label> : null}
              {loc && loc.status === 'fail' ? <button type="button" className="textlink" onClick={() => runLocation(loc.place)}>Try again</button> : null}
            </li>
          </ul>

          <div className="work-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)} aria-label="Progress"><span style={{ width: pct + '%' }} /></div>
          <div className="work-time">
            <strong className="work-pct">{Math.round(pct)}%</strong>
            <span>{busy ? (secs < 3 ? 'Usually about 90 seconds. Keep this page open.' : left > 5 ? <>About <b>{left}s</b> to go</> : 'Almost there') : parts.length >= 2 && !failed.length && docNames.length < 2 ? 'Putting them together…' : 'Finished'}</span>
          </div>

          {!busy && ask ? (
            <div className="dr-ask">
              <strong>These look like different properties.</strong>
              <span>{[...new Set(ok.map((r) => r.saved.name))].join(' and ')}. Each report is saved either way.</span>
              <span className="dr-btns"><button type="button" className="btn btn-primary" onClick={combine}>Combine anyway</button><a className="btn btn-ghost" {...linkProps('/')}>Don’t combine</a></span>
            </div>
          ) : null}
          {!busy && !ask && failed.length && parts.length >= 2 ? (
            <div className="dr-ask">
              <strong>{failed.length === 1 ? 'One file' : failed.length + ' files'} didn’t work.</strong>
              <span>Try {failed.length === 1 ? 'it' : 'them'} again, or combine the {parts.length} that did.{docNames.length > 1 ? ' Note: ' + [...new Set(ok.map((r) => r.saved.name))].join(' and ') + ' look like different properties.' : ''}</span>
              <span className="dr-btns"><button type="button" className="btn btn-primary" onClick={combine}>Combine the {parts.length}</button></span>
            </div>
          ) : null}
          {!busy && parts.length < 2 && !gate ? (
            <div className="dr-ask">
              <strong>{parts.length === 1 ? 'Only one report worked, so there’s nothing to combine.' : 'None of the files worked.'}</strong>
              <span>{parts.length === 1 ? <>It’s saved in <a className="textlink" {...linkProps('/')}>Your properties</a>.</> : <>Try again above, or <a className="textlink" {...linkProps('/')}>go back</a>.</>}</span>
            </div>
          ) : null}
        </div>
      </section>
    </main>
  );
}

import { useEffect, useRef, useState } from 'react';
import DropZone from '../components/DropZone.jsx';
import { Check, Close } from '../components/icons.jsx';
import { prepareFile, runXray } from './client.js';
import { buildView, unitsFromPerUnit } from './metrics.js';
import { makeShareUrl } from './shareLink.js';
import { newFileKey, putFile } from './fileStore.js';
import { saveRecent, listRecent } from './recent.js';
import { recallProp, rememberProp } from './props.js';
import { loadOptions } from './options.js';
import { recentDetail } from '../pages/XRay.jsx';

// "Add a report" to a deal: drop new files (each runs as its own X-Ray and is saved to Your X-Rays)
// or pick reports already run. When they're ready, onDone gets them as [{ id, url, title, name, units }].
// have: the reports already in the deal (same shape), so they aren't offered again.
const LABEL = { 'OM X-Ray': 'OM', 'Rent Roll X-Ray': 'Rent roll', 'T12 X-Ray': 'T12', 'Location X-Ray': 'Location' };
const norm = (s) => String(s || '').toLowerCase().replace(/\b(apartments?|apts?|the|homes|residences|community|at)\b/g, '').replace(/[^a-z0-9]/g, '');
const placeOf = (addr) => {
  const a = String(addr || '').trim();
  const zip = (a.match(/\b(\d{5})(?:-\d{4})?\s*$/) || [])[1];
  const street = a.split(',')[0].trim();
  return zip && /^\d+\s+\S/.test(street) ? { street, zip } : null;
};

// The deal being added to, so its new X-Rays are included with the property already counted.
const propOf = (have) => { const x = (have || [])[0] || {}; return { key: x.deal || '', name: x.name || '' }; };

export default function AddToDeal({ have, onDone, onClose }) {
  const [rows, setRows] = useState([]); // { k, label, status, saved?, err? }
  const [picked, setPicked] = useState([]);
  const [ask, setAsk] = useState(null); // names that look like other properties
  const live = useRef(true);
  const locDone = useRef(have.some((x) => x.title === 'Location X-Ray'));
  const opts = useRef(loadOptions()).current;
  useEffect(() => () => { live.current = false; }, []);

  const haveIds = new Set(have.map((x) => x.id).filter(Boolean));
  const haveUrls = new Set(have.map((x) => x.url));
  const justRun = new Set(rows.map((r) => r.saved && r.saved.id).filter(Boolean));
  const others = listRecent().filter((x) => !Array.isArray(x.parts) && !haveIds.has(x.id) && !haveUrls.has(x.url) && !justRun.has(x.id));
  const baseName = (have.find((x) => x.title !== 'Location X-Ray') || have[0] || {}).name;

  const patch = (k, p) => setRows((rs) => rs.map((r) => (r.k === k ? { ...r, ...p } : r)));
  const save = (type, data, file) => {
    const v = buildView(type, data);
    const fk = file ? newFileKey() : undefined;
    if (file) putFile(fk, file);
    return makeShareUrl(type, data, opts).then((url) => {
      const id = saveRecent({ url, fk, name: v.name, title: v.title, detail: recentDetail(v), keys: (v.kpis || []).slice(0, 4).map((k) => [k.l, k.v]), facts: v.facts || '' });
      return { id, url, fk, name: v.name, title: v.title, units: (data.property || {}).units };
    });
  };
  const runPlace = async (place) => {
    const k = 'loc';
    setRows((rs) => [...rs, { k, label: place.street + ', ' + place.zip, status: 'run', kind: 'Location' }]);
    try { const out = await runXray({ street: place.street, zip: place.zip }, null, 'location', undefined, propOf(have)); const s = await save('location', out.data); if (live.current) patch(k, { status: 'done', saved: s }); } catch (e) { if (live.current) patch(k, { status: 'fail', err: (e && e.message) || 'The location snapshot didn’t work.' }); }
  };
  const runFile = async (f, k) => {
    patch(k, { status: 'run', err: '' });
    try {
      const out = await runXray(await prepareFile(f, () => {}), null, undefined, undefined, propOf(have));
      if (out.data && !out.data.property) out.data.property = {};
      const p = out.data.property;
      if (!(p.units > 0) && out.type === 't12') { const u = unitsFromPerUnit(out.data); if (u) { p.units = u; p.units_by = 'derived'; } }
      const mem = recallProp(p.name);
      if (!p.address && mem.address) p.address = mem.address;
      rememberProp(p.name, { units: p.units, address: p.address });
      const s = await save(out.type, out.data, f);
      if (!live.current) return;
      patch(k, { status: 'done', saved: s, kind: LABEL[s.title] });
      const place = placeOf(p.address);
      if (place && !locDone.current) { locDone.current = true; runPlace(place); }
    } catch (e) { if (live.current) patch(k, { status: 'fail', err: (e && e.message) || 'Something went wrong with this file.' }); }
  };
  const addFiles = (fs) => {
    const list = (Array.isArray(fs) ? fs : [fs]).filter(Boolean).slice(0, 4);
    const start = Date.now();
    const add = list.map((f, i) => ({ k: 'f' + start + '-' + i, label: f.name, status: 'wait', file: f }));
    setRows((rs) => [...rs, ...add]);
    add.forEach((r) => runFile(r.file, r.k));
  };

  const busy = rows.some((r) => r.status === 'run' || r.status === 'wait');
  const ready = [...rows.filter((r) => r.status === 'done').map((r) => r.saved), ...others.filter((x) => picked.includes(x.id))];
  const finish = (force) => {
    if (!ready.length) return;
    const odd = [...new Set(ready.filter((x) => x.title !== 'Location X-Ray' && baseName && norm(x.name) !== norm(baseName)).map((x) => x.name))];
    if (odd.length && !force) { setAsk(odd); return; }
    onDone(ready);
  };
  const Icon = ({ s }) => (s === 'done' ? <span className="dr-ic ok"><Check size={12} color="#FFFFFF" /></span> : s === 'fail' ? <span className="dr-ic bad"><Close size={11} color="#FFFFFF" /></span> : <span className="dr-ic spin" />);

  return (
    <section className="add-deal no-print" aria-label="Add a report">
      <div className="add-deal-head"><strong>Add to this property</strong><button type="button" className="textlink" onClick={onClose}>Close</button></div>
      <DropZone compact onFile={addFiles} onFiles={addFiles} title="Drop the OM, rent roll or T12" chip="Each file runs as its own X-Ray, is saved to Your properties and joins this report." />
      {rows.length ? (
        <ul className="dr-list">
          {rows.map((r) => (
            <li key={r.k} className={'dr-row ' + r.status}>
              <Icon s={r.status} />
              <span className="dr-type">{r.kind || (r.status === 'fail' ? 'Couldn’t read' : 'Reading…')}</span>
              <span className="dr-name" title={r.label}>{r.saved ? r.saved.name : r.label}<small>{r.status === 'fail' ? r.err : r.saved ? r.label : ''}</small></span>
              {r.status === 'fail' && r.file ? <button type="button" className="textlink" onClick={() => runFile(r.file, r.k)}>Try again</button> : <span />}
            </li>
          ))}
        </ul>
      ) : null}
      {others.length ? (
        <div className="add-deal-pick">
          <span className="add-deal-or">Or add reports you’ve already run</span>
          {others.slice(0, 8).map((x) => (
            <label key={x.id} className="add-deal-row"><input type="checkbox" checked={picked.includes(x.id)} onChange={() => setPicked((p) => (p.includes(x.id) ? p.filter((y) => y !== x.id) : [...p, x.id]))} /><b>{LABEL[x.title] || x.title}</b><span>{x.name}</span></label>
          ))}
        </div>
      ) : null}
      {ask ? (
        <div className="dr-ask"><strong>These look like a different property: {ask.join(' and ')}.</strong><span className="dr-btns"><button type="button" className="btn btn-primary" onClick={() => finish(true)}>Add anyway</button><button type="button" className="btn btn-ghost" onClick={() => setAsk(null)}>Cancel</button></span></div>
      ) : (
        <div className="add-deal-go">
          <span>{busy ? 'Reading your files… keep this page open.' : ready.length ? ready.length + (ready.length === 1 ? ' report' : ' reports') + ' ready to add' : 'Drop a file or tick a report above.'}</span>
          <button type="button" className="btn btn-primary" disabled={busy || !ready.length} onClick={() => finish(false)}>Add to this report</button>
        </div>
      )}
    </section>
  );
}

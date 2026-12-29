import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Modal } from '../components/Chrome.jsx';

// Fix the pin: click the building on the site aerial. The aerial is a Mapbox static image (640 x 400 at zoom 17,
// centered on the current pin, 512-pixel tiles), so a click maps straight back to a latitude and longitude.
const W = 640, H = 400, Z = 17, WORLD = 512 * 2 ** Z;
const toX = (lng) => ((lng + 180) / 360) * WORLD;
const toY = (lat) => { const r = (lat * Math.PI) / 180; return ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * WORLD; };
const fromX = (x) => (x / WORLD) * 360 - 180;
const fromY = (y) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / WORLD))) * 180) / Math.PI;

export default function FixPin({ site, point, onSave, onClose }) {
  const img = useRef(null);
  const [mark, setMark] = useState(null); // { px, py } as fractions of the image, and the spot
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const pick = (e) => {
    if (busy || !img.current) return;
    const r = img.current.getBoundingClientRect();
    const fx = (e.clientX - r.left) / r.width, fy = (e.clientY - r.top) / r.height;
    const x = toX(point.lng) + (fx * W - W / 2), y = toY(point.lat) + (fy * H - H / 2);
    setMark({ fx, fy, at: { lat: +fromY(y).toFixed(6), lng: +fromX(x).toFixed(6) } });
    setErr('');
  };
  const save = async () => {
    if (!mark) return;
    setBusy(true); setErr('');
    try { await onSave(mark.at); }
    catch (e) { setErr((e && e.message) || 'That didn’t work. Please try again.'); setBusy(false); }
  };
  return createPortal(
    <Modal title="Fix the pin" className="fixpin" onClose={busy ? () => {} : onClose}>
      <p className="fp-sub">Click the building itself. perdoor moves the pin there and updates every map, the drive times and the nearby numbers for this property. It doesn’t count as a new report.</p>
      <div className="fp-wrap"><div className="fp-map" onClick={pick} role="button" tabIndex={0} aria-label="Aerial of the site. Click the building to move the pin.">
        <img ref={img} src={site} alt="" crossOrigin="anonymous" draggable="false" />
        {mark ? <span className="fp-new" style={{ left: mark.fx * 100 + '%', top: mark.fy * 100 + '%' }} aria-hidden="true"><svg width="30" height="40" viewBox="0 0 30 40"><path d="M15 39s13-13.6 13-24A13 13 0 0 0 2 15c0 10.4 13 24 13 24z" fill="#FFC845" stroke="#0F172A" strokeWidth="2" /><circle cx="15" cy="15" r="5" fill="#0F172A" /></svg></span> : null}
      </div></div>
      <p className="fp-key"><span className="fp-dot old" /> Current pin <span className="fp-dot new" /> {mark ? 'New spot' : 'Click to set the new spot'}</p>
      {err ? <p className="fp-err" role="alert">{err}</p> : null}
      <div className="fp-acts">
        <button type="button" className="btn btn-ghost" disabled={busy} onClick={onClose}>Cancel</button>
        <button type="button" className="btn btn-primary" disabled={!mark || busy} onClick={save}>{busy ? 'Updating the maps…' : 'Use this spot'}</button>
      </div>
    </Modal>,
    document.body
  );
}

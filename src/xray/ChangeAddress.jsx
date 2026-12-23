import { useRef } from 'react';
import { Modal } from '../components/Chrome.jsx';
import PlaceFind from './PlaceFind.jsx';
import { setPendingDealKey, setPendingReplace } from '../lib/pending.js';
import { navigate } from '../lib/router.js';

// Change the address: find the right place, and a new Location X-Ray takes the old one's place in this property.
// The OM, rent roll, T12 and notes stay as they are.
export default function ChangeAddress({ d, onClose }) {
  const find = useRef(null);
  const old = d.by && d.by.loc && d.by.loc[0];
  const go = async () => {
    const r = find.current && await find.current.submit();
    if (!r) return;
    setPendingDealKey(d.key);
    setPendingReplace(old ? old.id : null);
    onClose();
    navigate('/location-xray?street=' + encodeURIComponent(r.street) + '&zip=' + r.zip);
  };
  return (
    <Modal title="Change the address" className="nxm chg" onClose={onClose}>
      <p className="nxm-lead">{d.addr ? <>Now: <strong>{d.addr}</strong><br /></> : null}Find the right place by name or address. {old ? 'A new Location X-Ray replaces the current one; ' : 'A Location X-Ray is added; '}the OM, rent roll, T12 and notes stay as they are.</p>
      <form onSubmit={(e) => { e.preventDefault(); go(); }}>
        <PlaceFind ref={find} id="chg" autoFocus onEnter={go} />
        <div className="nxm-foot"><span /><span className="nxm-acts"><button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button><button type="submit" className="btn btn-primary">Use this address</button></span></div>
      </form>
    </Modal>
  );
}

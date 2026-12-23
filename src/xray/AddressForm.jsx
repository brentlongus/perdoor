import { useRef } from 'react';
import PlaceFind from './PlaceFind.jsx';

// Location X-Ray input: one box for an address or a property name (with suggestions), then Get the snapshot.
export default function AddressForm({ onSubmit, initial }) {
  const find = useRef(null);
  const start = initial && (initial.street || initial.zip) ? [initial.street, initial.zip].filter(Boolean).join(', ') : '';
  const go = async () => { const r = find.current && await find.current.submit(); if (r) onSubmit(r); };
  return (
    <form className="addr addr-one" onSubmit={(e) => { e.preventDefault(); go(); }} aria-label="Property address">
      <label className="addr-f addr-street" htmlFor="addrf-in"><span>Address or property name</span></label>
      <PlaceFind ref={find} id="addrf" initial={start} autoFocus onEnter={go} button={<button type="submit" className="btn btn-primary addr-go">Get the snapshot</button>} />
    </form>
  );
}

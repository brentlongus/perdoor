import { useState } from 'react';

// Location X-Ray input: just a street address and a ZIP code.
export default function AddressForm({ onSubmit, initial }) {
  const [street, setStreet] = useState((initial && initial.street) || '');
  const [zip, setZip] = useState((initial && initial.zip) || '');
  const ready = street.trim().length >= 4 && /^\d{5}$/.test(zip);
  return (
    <form className="addr" onSubmit={(e) => { e.preventDefault(); if (ready) onSubmit({ street: street.trim(), zip }); }} aria-label="Property address">
      <label className="addr-f addr-street"><span>Street address</span><input className="signin-input" autoComplete="street-address" placeholder="e.g. 2401 W Peoria Ave" value={street} onChange={(e) => setStreet(e.target.value)} autoFocus /></label>
      <label className="addr-f addr-zip"><span>ZIP code</span><input className="signin-input" inputMode="numeric" autoComplete="postal-code" placeholder="85029" maxLength={5} value={zip} onChange={(e) => setZip(e.target.value.replace(/\D/g, '').slice(0, 5))} /></label>
      <button type="submit" className="btn btn-primary addr-go" disabled={!ready}>Get the snapshot</button>
    </form>
  );
}

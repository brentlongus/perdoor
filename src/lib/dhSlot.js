import { useEffect, useState } from 'react';

// The report's Download and Share buttons move into the property control panel (the gray band) when one is on the page.
// DealTrack registers the spot; the report pages render their tools there through a portal, or in the top bar when there's none.
let slot = null;
const subs = new Set();
export function setDhSlot(node) { slot = node; subs.forEach((f) => f(node)); }
export function useDhSlot() {
  const [s, setS] = useState(slot);
  useEffect(() => { subs.add(setS); setS(slot); return () => { subs.delete(setS); }; }, []);
  return s;
}

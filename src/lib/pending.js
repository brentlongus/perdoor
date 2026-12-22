// Hands a file dropped on the home page to the X-Ray page. Lives in memory only.
let pending = null;
export const setPending = (f) => { pending = f; };
export const takePending = () => { const f = pending; pending = null; return f; };
// Several files dropped at once: a whole deal.
let pendingDeal = null;
export const setPendingDeal = (fs) => { pendingDeal = fs; };
export const takePendingDeal = () => { const f = pendingDeal; pendingDeal = null; return f; };
// The deal a new file is being added to (from a deal's tabs), so the run is saved into that deal.
let pendingDealKey = null;
export const setPendingDealKey = (k) => { pendingDealKey = k || null; };
export const takePendingDealKey = () => { const k = pendingDealKey; pendingDealKey = null; return k; };

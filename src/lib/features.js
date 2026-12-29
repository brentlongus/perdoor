// Features that are built but parked. Flip to true to bring one back; its code stays in place.
// GROUP_CHAT: the group chat on shared reports (RoomPanel, room.js, api/share.js rooms), its home page section,
// "Discuss" on flags, the account name and email settings for it, and the "new" badge on cards.
export const GROUP_CHAT = false;
// ADD_FILES: "Add files to this deal" in a single report's header (Combine reports on the home page covers it).
export const ADD_FILES = false;
// COPY_INPUTS: "Copy inputs for your model" in the Download menu (the Excel file's Model inputs tab covers it).
export const COPY_INPUTS = false;
// PLUS_PLAN: the Pro Plus tier on the pricing cards (Free and Pro only for launch).
export const PLUS_PLAN = false;
// FULL_FOOTER: Disclaimer and Feedback in the footer (the disclaimer is on the Privacy page for launch).
export const FULL_FOOTER = false;
// MODEL_INPUTS: the "Model inputs" tab (named pd_* cells) in the Excel download, and "Works with your model" on the home page.
export const MODEL_INPUTS = false;
// "See what perdoor does" for returning users (footer link and the tour on the home page). Parked for now.
export const TOUR = false;
// EMAIL_IN: "Email it in" (a private forwarding address per account) on the New property window, the home page and Account.
// The server side (api/_inbound.js) stays dormant until INBOUND_DOMAIN and RESEND_WEBHOOK_SECRET are set.
export const EMAIL_IN = false;
// NEWSLETTER: "Get deal insights by email" sign-up on the home page (the Subscribe box). Parked for now.
export const NEWSLETTER = false;

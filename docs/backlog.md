# perdoor backlog

Parked ideas, to revisit after real users have tried the site. Newest first.

## Census demographics fallback (OM X-Ray)
- When an OM has no 1/3/5-mile demographics table, build one from U.S. Census data using the property address.
- Steps: geocode the address (Census Geocoder), pull ACS 5-year block-group data, add up block groups whose centers fall within 1, 3 and 5 miles.
- Label it clearly as "Census estimate, not from the OM". Figures will differ from broker (Esri) tables.
- Only as a fallback; the OM's own table always wins.

## Combined deal view
- Run the OM, rent roll and T12 for one property and roll them into a single page.

## Before launch
- Privacy Policy and Terms of Use (draft, then attorney review).
- Switch perdoor.com DNS from Wix to Vercel.

## Sponsorship
- See docs/sponsorship-ideas.md.

## Trademark (before launch)
Not legal advice; prices checked Dec 13, 2026.
- File on the wordmark "perdoor" (broader than the logo). Can file intent-to-use now, show use later.
- Classes: likely 42 (online software tools); ask about 36 (real estate financial analysis).
- USPTO: $350 per class base fee; +$100 per class if required info is missing. Two classes ≈ $700.
- Who to use, in order of help:
  1. Our own IP attorney (whoever handled the Adirondack chair mark), flat fee for search + filing + office-action reply.
  2. Flat Fee Trademark: $675 service fee + USPTO fee, attorney-led.
  3. LegalZoom attorney-led: $899 flat, up to two searches.
  4. Trademark Engine: from $99 with attorney review; cheapest, less help if the USPTO pushes back.
- Ask any provider: is the office-action response included?

## Map preview (parked)
Address on reports links to Google Maps (live). A hover aerial preview would need a map API key (Mapbox or Google), server-side proxy, and a line on the Your data page that addresses go to a map provider.

## Moat: why perdoor instead of ChatGPT (keep in mind for marketing and design)
Brent's framing: we need a moat vs. people just running files through a general AI.
Edges we have now:
- Same clean, institutional format every time (no prompt writing, no re-checking the math: the AI only extracts, perdoor computes).
- Every X-Ray saved in one place to come back to, instead of lost in old chats.
- Private, encrypted share links, with control over forwarding.
- Excel export with live formulas, PDF, print.
Edges to build toward (later):
- Login for portability: your X-Rays on every device, team folders (natural Pro feature).
- Combined deal view: OM + rent roll + T12 for one property, cross-checked against each other.
- Property memory: units and address remembered per property, history of runs on the same deal.
- Network effect from shares: every shared link is a branded perdoor report in front of a new user.

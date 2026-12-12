# ADR 0005 — DOOH test feed: a simulated OpenRTB 2.6 exchange before a real SSP

- **Status:** Accepted (test only).
- **Date:** 12 Dec 2026 (s3.4.040)
- **Owner:** Don Banyong
- **Related:** `docs/DOOH-TEST-FEED.md` · `docs/RECORD-OF-PROCESSING.md` (A7) · `docs/wiki/Data-Retention-Setup.md` · ADR 0004 (Si-nema ad network listings)

## Context

FloqMedia wants programmatic digital-out-of-home (DOOH) demand on FLOQR's physical screens (ShoutOut displays, WindowAds, LED posters and the other surfaces). The owner approved (12 Dec 2026) starting with a simulated feed and requesting Vistar Media sandbox keys. Vistar is the only major exchange with a public sandbox endpoint for its Ad Serving API. Its onboarding takes about 6–8 weeks and needs audited audience numbers. Exchanges price physical screen plays, not in-movie placements, so Si-nema films stay direct-sold (ADR 0004).

## Decisions

### D1. Speak the standard now
Test screens send the same request a real exchange expects: OpenRTB 2.6 with the `dooh` object (OpenOOH Venue Taxonomy 1.1, `venuetypetax: 5`), `imp.qty` (audience multiplier, source type, vendor when measured), `imp.dt` (display time), banner and/or video formats, and a floor price. `validateBidRequest` checks the rules a real exchange enforces. For example, a DOOH request must not carry `site` or `app`, and a vendor is required when a measurement vendor supplied the multiplier. Moving to Vistar changes the client and endpoint, not the screen setup.

### D2. Strict screen setup
Screen → venue type → display → audience. No step can be skipped. Every field is required, except the measurement-vendor domain, which is required only when a vendor measured the audience. The audience estimate must say how it was made (at least 20 characters), so nobody mistakes an estimate for an audited number. Saving a step server side refuses missing or invalid fields, and the form marks them.

### D3. Simulated auction from house campaigns only
The exchange answers from four house test campaigns using FLOQR's own brands (ShoutOut, BartR, FloqMedia), so the feed never shows a third-party mark. Eligibility covers format, size (exact or the same shape), duration, venue type, keywords and floor. The highest CPM wins. A no-bid returns the reason for each campaign. Every request carries `test: 1`, and nothing is billed.

### D4. Proof of play
A won ad counts only when its play is confirmed once, from the display time until 15 minutes after (Vistar's window for one-to-many screens). An unconfirmed play shows as missed. Cost per play is CPM × multiplier ÷ 1000.

### D5. Data storage and compliance
| Record | Contents | Retention | Enforced by |
|---|---|---|---|
| `doohSimScreens` | screen and venue name, city, venue type, keywords, size, formats, audience estimate and its basis, staff uid | 1 year after the last change | `expireAt` + Firestore TTL |
| `doohSimPlays` | screen id and name, request and display times, campaign, price, impressions, cost, request hash, staff uid | 90 days | `expireAt` + Firestore TTL |

- **No patron data.** Requests carry no `user` or `device` object, IP address, device id or location finer than a city. Staff are identified by uid only, with no email.
- **Access:** both collections are Functions-only (`allow read, write: if false`). Master Admin uses them through callables, and every write needs an SOS2FA session. Changes are audited in `adAuditLogs`.
- **DSAR:** not applicable. No patron data is stored, so `privacy.html` and the DSAR export / erasure are unchanged.
- **Residency:** `us-central1`, like the rest of the platform. No AI processing.

## Consequences
- We can test screen setups, request formats, auction outcomes and proof of play today, without a provider.
- Real demand needs a provider contract and audited audience numbers. Measurement-vendor multipliers are supported now (`sourcetype: 1` plus `vendor`).

## Open items
1. Switch on the TTL policies for `doohSimPlays` and `doohSimScreens` (with the others in `docs/wiki/Data-Retention-Setup.md`).
2. Vistar sandbox keys (the owner sends the request). Then add a Vistar client behind the same screen setup.
3. Real screen players (ShoutOut display pages) call the feed only after a provider is chosen. This test feed is driven from Master Admin.

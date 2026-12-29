# ADR 0054: Event tracking through Twilio Segment, only with a yes

Status: proposed (s3.6.045). Owner approved the work on Dec 29 2026: FloqR is for people 18 or over, and keep it simple.

## Context
FloqR had no measure of how its features are used, and no record of which ad brought someone. Twilio Segment can pass such events on to other tools, but it takes whatever it is given.

## Decision
- One way out: `functions/event-tracking.js`. It checks the switch, the person's answer, their age and a fixed list of fields before anything is sent. No Segment script runs in the browser.
- **No answer means no, in every country.** The approved plan let US events start before an answer, with an opt-out. The server can't yet tell reliably which country a visitor is in, and an unknown country has to be treated as the strictest one, so one rule for all is simpler. Changing this for the US later needs a trusted country signal.
- 18 or over only. A patron needs a saved age band of 18 or over; a visitor says so in the answer.
- My Privacy stays the one place for a patron's answer (`analyticsConsent`; `dataSharingConsent` for ads). Do Not Sell or Share and the browser's opt-out signal overrule an ads yes.
- Without a yes the event is dropped, not sent without a name.
- Segment sees a random id (`trackingIds`), never the account id or a code made from it. Deleting that record cuts the link.
- ShoutOuts, paid VIP bookings, rides and Translate chats are read from the saved record by the server, so a page can't invent them. Record ids are not sent.
- Off by default. `trackingSettings/global.on` turns it on; setting it to false stops it within a minute.

## Not built yet
- ShoutOut displayed, ad views, ad clicks and QR scans: they need the ad server and signed screens.
- Si-nema plays: they need their own video consent.
- The second Segment source for ad conversions: it belongs with the conversions work.
- A Google-certified consent banner: needed before Europe.

## Rejected
- Segment's browser library: it sets its own ids and collects page addresses before our checks.
- Segment Protocols: a paid check of the same fields after the data has already left.
- A keyed code made from the account id: it could be worked out again for as long as the key exists.

## Data
Purpose, retention and rights: `docs/RECORD-OF-PROCESSING.md` A30. Segment stores the events in the United States. EU storage must be settled before launch in Europe.

## Diagram
Not needed: one path, listed in `docs/FEATURE-WIRING.md`.

# ADR 0054: Event tracking through Twilio Segment, by the rule of the country someone lives in

Status: proposed (s3.6.067). Owner approved the work on Dec 29 2026: FloqR is for people 18 or over, and keep it simple.

## Context
FloqR had no measure of how its features are used, and no record of which ad brought someone. Twilio Segment can pass such events on to other tools, but it takes whatever it is given.

## Decision
- One way out: `functions/event-tracking.js`. It checks the switch, the person's answer, their age and a fixed list of fields before anything is sent. No Segment script runs in the browser.
- **Country of residence picks the rule** (owner, Dec 29 2026). A patron who confirmed they live in the US is counted until they say no. Everyone else, and every visitor who isn't signed in, is asked first; no answer means no.
- **A European connection asks first, whoever it is** (owner, Dec 30 2026, s3.6.078). European rules protect people who are in Europe, not only those who live there, so the US default doesn't apply on a European connection. The page looks up the country of the connection (GeoJS, already used for search; the device's time zone if that fails; asks if neither is known) only for a US patron who hasn't answered: everyone else is asked anyway. Their confirmed country stays the US, and the trip leaves no mark on the account (owner, Dec 30 2026, s3.6.080): `trackingIds/pause_{uid}`, kept a day, holds back the saved records the server reads by itself, and goes at the next page opened outside Europe. Then the US rule applies again. A yes or no the patron gives is their own answer, saved in My Privacy, and holds everywhere. s3.6.078 kept a lasting note on `users`; it was never written, because event tracking was off.
- Someone without an account can take back a yes on `privacy.html`, which shows a stop button on a device that said yes.
- **Country of residence is required and confirmed by the patron:** `users/{uid}.residenceCountry` + `residenceConfirmedAtMs`, written only by a tick on Create your profile, a choice in Profile & Settings, or a one-time question to existing members on Search and Profile & Settings. FloqR suggests it from the saved country, the phone number or the connection; a suggestion alone never counts. `countryCode` stays the address and phone country, because sign-up fills it from a guess.
- An untouched box is not an answer. Create your profile and My Privacy save `analyticsConsent` and `dataSharingConsent` only if the patron changed the box or had answered before, so a US default never becomes a "yes" after a move to France. A "no" saved earlier stays a no.
- For US patrons the same rule covers remembering the ad that brought them, unless they said no to counting, sharing or sale, or their browser sends the opt-out signal.
- 18 or over only. A patron needs a saved age band of 18 or over; a visitor says so in the answer.
- My Privacy stays the one place for a patron's answer (`analyticsConsent`; `dataSharingConsent` for ads). Do Not Sell or Share and the browser's opt-out signal overrule an ads yes.
- Where the answer is no, or missing where it is needed, the event is dropped, not sent without a name.
- Segment sees a random id (`trackingIds`), never the account id or a code made from it. Deleting that record cuts the link.
- ShoutOuts, paid VIP bookings, rides and Translate chats are read from the saved record by the server, so a page can't invent them. Record ids are not sent.
- Off by default. `trackingSettings/global.on` turns it on; setting it to false stops it within a minute.

## Not built yet
- ShoutOut displayed, ad views, ad clicks and QR scans: they need the ad server and signed screens.
- Si-nema plays: they need their own video consent.
- The second Segment source for ad conversions: it belongs with the conversions work.
- A Google-certified consent banner with the IAB framework: Google asks for one before it serves personalized Google ads in the EEA, the UK and Switzerland ([Google's rule](https://support.google.com/admanager/answer/13554116)). FloqR shows patrons no Google ads, so it comes with those. Google's own banner is on its certified list and needs the owner's Ad Manager account.

## Rejected
- Segment's browser library: it sets its own ids and collects page addresses before our checks.
- Segment Protocols: a paid check of the same fields after the data has already left.
- A keyed code made from the account id: it could be worked out again for as long as the key exists.

## Data
Purpose, retention and rights: `docs/RECORD-OF-PROCESSING.md` A30. Segment stores the events in the United States. EU storage must be settled before launch in Europe.

## Diagram
Not needed: one path, listed in `docs/FEATURE-WIRING.md`.

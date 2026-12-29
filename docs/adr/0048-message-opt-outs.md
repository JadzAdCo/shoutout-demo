# ADR 0048: One opt-out list and one consent check for every channel

Status: proposed (s3.6.038). Owner's request: Dec 29 2026.

## Context
STOP replies were saved, but only the ad intake read them, so a venue campaign or a WhatsApp notice could still reach someone who had said stop. A campaign text could lose its "Reply STOP" line when it was long, and a WhatsApp campaign did not have to have one. A bulk send went to anyone who had not said no. Marketing emails had no unsubscribe link because FLOQR sends none yet; the owner plans to send events to patrons who opt in.

## Decision
- `messageOptOuts` holds who said stop, under a hash of the number or address. The one function that sends every text and WhatsApp checks it, so no feature can skip it. Sign-in codes a person has just asked for still go out.
- STOP covers texts and WhatsApp for that number. START undoes it but does not agree to marketing. "Cancel", "End" and "Quit" count only on their own.
- Marketing needs a yes: Marketing consent and the tick for that channel in My Privacy. No answer means no. If the check fails, nothing is sent.
- Marketing email goes out only through `marketing-messages.js`, with an unsubscribe link, the privacy link, a postal address and the headers for one-click unsubscribe (RFC 8058). The link is signed and holds no address. Opening it stops nothing, because mail scanners open links; the button or the mail app's own Unsubscribe does.
- An email stop covers marketing only. Receipts and sign-in codes still arrive.

## Rejected
- Leaving SMS to Twilio's own STOP list: it does not cover WhatsApp, and FLOQR would still show consent as on.
- A stored token per email: one more record per person per send, where a signature does the same.
- A list per club: a person who says stop to a shared FLOQR number expects it to stop.

## Data
Purpose, retention (5 years, `expireAt` + TTL) and rights: `docs/RECORD-OF-PROCESSING.md` A29. The stop is kept after account deletion, as a hash.

## Diagram
Not needed: one list, read in one place per channel (`docs/FEATURE-WIRING.md`).

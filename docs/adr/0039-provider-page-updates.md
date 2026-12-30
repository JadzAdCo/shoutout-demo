# ADR 0039: Provider update forms, provider pages and first messages

Status: proposed (s3.5.095). Forms designed with the owner on a canvas, Dec 23-25 2026; owner's OK to build: Dec 25 2026.

## Context
FloqR finds clubs, events, promoters and DJs by itself, so their pages miss details or have wrong ones. The owner wants each provider to fill in a form made for its type, a public address `https://entity.floqr.app/{entityname}`, and a way to contact providers and build a relationship.

## Decision
- One page, `page-update.html`, draws eight forms from one definition (`functions/page-update-forms.js`) in 11 languages. No account: a private link, or "Is this your page?" on a public page.
- Nothing goes live from the form. Master Admin → AI Portal → Review & import → Page updates shows old and new values, and only ticked items are published. A value that changed on the page in the meantime is not overwritten. Confirmed fields are protected from later crawls (`ownerConfirmedFields`).
- Proof is a private link sent to the contact already on the page, a code to the provider's own domain, or a code answered from the Instagram account on the page. Without proof nothing is ticked in advance.
- Providers who don't write in English choose what the English page shows: their own words, Gemini's English or their own English. Gemini also corrects English they write, for the page and for events. The provider reads and accepts the result and may keep their wording. An answer that loses a number is refused.
- DJ dates are public only after Master Admin records that the DJ confirmed them, and only in the places the club ticked.
- First messages: FloqR writes. Master Admin sends the email from Outlook (Office 365) as info@floqmedia.com, one contact at a time and once per contact, with a stop link and a privacy policy link, or sends the Instagram message or calls (owner, Dec 29 2026). From Dec 25 to 29 the emails were set to go through SendGrid; none was sent. Written messages are offered for the US and France only; other countries need a call first. A "no" blocks every later message.
- Organizers, promoters, DJs and photographers get a new store, `entityProfiles`. `djProfiles` and `promoterProfiles` were not reused because they also hold role requests nobody approved.

## Rejected
- Bulk campaigns through SendGrid, Twilio or WhatsApp to found addresses: their rules need consent first. SendGrid's rules also cover single first emails, even to a business address found on a website, and the same account carries sign-in codes and receipts, so a suspension would stop those too.
- Publishing a form directly after an email code: one mistake or one former employee would change a public page.

## Data governance
See `docs/RECORD-OF-PROCESSING.md` A25. Purposes, minimal data, TTL on every store with personal data, stop link, export and erasure are in place. Waiting on the owner and counsel: legal basis per country, and the EU endpoint for Gemini before public launch.

## Consequences
- `entity.floqr.app` needs its hosting workflow and DNS records. Until then the pages answer at the function's address and forms at the site's address.
- The details each form adds (services, booking links, happy hour and so on) show on the provider page. `club-profile.html` shows the main fields, pictures, events and the DJ schedule.
- Venues that are not on FloqR yet still enter through Import to FloqR.

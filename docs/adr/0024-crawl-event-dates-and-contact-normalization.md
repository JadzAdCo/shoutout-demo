# ADR 0024 — Crawled events: venue-local dates, current-only search, club linking, contact normalization

- **Status:** Proposed (s3.5.039).
- **Date:** 17 Dec 2026
- **Owner:** Don Banyong

## Context
The AI Crawling audit (17 Dec 2026) found that crawled events could not be shown correctly:
- A page time without an offset ("23:00") was read as UTC, and the review card and public pages showed "22:00 UTC". Monaco and most non-US venues defaulted to the New York time zone.
- Patron event search showed every event, including past, retired and removed ones.
- Auto-published events had no `locationId`, so they never appeared on the club's public page or the club website feed. Their DJs were in `artistsOrDjs`, which those pages do not read.
- The daily past-event job read only the first 400 documents by id, so newer past events were never retired or removed.
- Auto-approve turned any 10-digit number into a US number (`01 44 55 66 77` → `+10144556677`).

## Decision
1. **One date shape** for crawled and published events: `eventStartIso` (UTC instant), `eventDate` / `eventTime` (local at the venue, 24 h), `eventDay` (weekday), `eventTimeZone` (IANA), `eventEndIso` (date-only events end at the end of their local day). Venue zone comes from the country (single-zone countries always win), US state or city, else the stored zone. Bare "Washington" stays Washington, DC.
2. **One "current event" rule** on every public surface: current until `eventEndIso`, else start + 12 h. Retired, removed, deleted, cancelled or inactive events never show. Browser: `floqr-event-lifecycle.js` (patron search, assistant, club page). Server: `discovery-normalize.js` and `club-public-feed-core.js`.
3. **Events link to their club.** Auto-publish sets `locationId` / `clubLocationId` from the live club with the same Google Places id (or the onboarded listing). An event whose club is not live stays in review. Master Admin publish does the same lookup. `artists` mirrors `artistsOrDjs`.
4. **No duplicates.** Same club + same title + start within 26 h = the same event, in the review queue and in live `events`. A venue with the same Places id keeps its existing live id. An onboarded venue (updates-only) is never auto-published again. Master Admin event ids now include the date, so a weekly night does not overwrite last week's.
5. **Normalization gate** before every queue write: phones to E.164 for the record's country (`libphonenumber-js`), the text as found kept in `telephoneRaw`; lower-case emails and handles; DJ / promoter / genre lists de-duplicated.
6. **Past-event job** pages through all of `events` and `aiDiscoveryQueue`, measures age from the event's end, and hides retired and removed events in `aiIndex`.

## Data governance
Business contact data for venues (already collected). One new field, `telephoneRaw` (the phone text as found on the venue's public page), kept with the queue row for review and covered by the queue's existing retention. No new personal data, no new AI call. Record of Processing: AI Crawling row unchanged in purpose.

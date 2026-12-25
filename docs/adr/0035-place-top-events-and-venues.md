# ADR 0035: Place SMARTview top events of the week and venue rotation

Status: proposed (owner request, Dec 24 2026)
Diagram: https://lucid.app/lucidchart/071d757b-4841-4956-be82-cddbde630a38/view (drawn as "ADR 0034"; renumbered 0035 at merge)

## Context
Place SMARTview cards show Things to do, Security and Commute. The owner wants two more spaces on every city card: the top events of the week (date, time and place, ranked by how famous the headline artist is) and a daily rotation of venues that mixes club types. Past events must never show.

## Decision
- New collection `placeEvents/{id}`: placeId, artist, event name, venue, start and end (UTC milliseconds) with the venue's IANA time zone, ticket link (https only), artist YouTube and Instagram handles, the public subscriber and follower counts as typed in with the date read, `pinned`, `hidden`, and `expireAt` (end + 1 day). Firestore rules: Master Admin read, Functions-write only.
- Master Admin → SMART → Events and venues: pick a city, add, edit or delete events. Callables `listPlaceEvents`, `savePlaceEvent`, `deletePlaceEvent`; saves and deletes need Master Admin, SOS2FA and a reason and are written to the chained audit log.
- Ranking (`place-events-core.js`): reach is the larger of YouTube subscribers and Instagram followers; pinned first; one event per artist (the earliest night); this week, or this month when fewer than two fall in the week; at most four; hidden and ended events never show.
- Reach counts are typed in by an admin for now. Pulling them automatically needs a YouTube Data API key and an Instagram professional-account approval and is a later step.
- Venues: the place record gets `venueList` (one `Name | type` per line, up to 24; types bigroom, underground, beach, lounge, live). With no list, the existing clubs and lounges names are used. The card shows four a day, picked with a seed from the city and the date, with at least three types when the list has them, and a "+N more venues: ask BOT DEE" line.
- Card: two new tabs, Top events and Venues, shown only when a city has rows. Event times are formatted in the patron's language and the venue's time zone.
- Not in this change: the FLOQR rating (patrons who checked in or held a ticket rate an event, feeding a "FLOQR top pick" mark). It stores personal data and needs its own purpose, retention and access/erasure work.

## Data governance
- Purpose: show patrons what is on in a city. Content is public place information typed by Master Admin. It holds no patron data and no IP address. Artist handles and follower counts are public business information about performers.
- Minimal data and retention: each event is deleted automatically one day after it ends (Firestore TTL on `expireAt`, group `placeEvents` on Master Admin → Legal & Retention → Data Retention, "Automatic deletion" line). `venueList` stays with the place record.
- No new processor, no AI call, no region change. EU patron data is not involved.
- Updated in this change: data classification (both copies), retention list, record of processing, rules, this ADR, tests. `privacy.html`, DSAR export and erasure are unchanged because no personal data is stored.

## Consequences
- Counts go stale; each event shows when they were read on the admin page, and the admin can pin or hide an event.
- Tab labels and the new admin strings are translated into all 11 languages.
- Follow-up: automatic reach counts, then the rating feature with its own ADR.

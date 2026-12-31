# ADR 0068: A venue hosts events, and every event has a venue

Status: proposed. Owner request, Dec 31 2026.

## Context
The owner found the Fillmore Silver Spring filed as an event, with none of its 43 shows. Causes:
- A "concert" search labelled every place it returned an event. Google Places returns places, not shows.
- The website of the Fillmore was not read in the Dec 31 crawl, and nothing recorded that.
- `/shows` was not in the list of pages worth following (`/events` was).
- At most 12 events were kept per page, and only Schema.org data was read. That data has no line-up, genre or age rule.
- The shows page holds 36 shows. The rest load while a person scrolls.

## Decision
- **Venue.** A club or any other establishment that hosts events. New category `liveVenue`, "Live Venue": concert hall, theatre, ballroom, live music venue. It needs no DJ(s)/Artist(s), because acts belong to its shows.
- **A place that hosts events and has no date is a venue**, whatever search found it (`isHostPlace`). For a dated record the `entityKind` a source gives stays final. Markets and festivals without a hosting place type are unchanged.
- **Every event has a venue.** An event without one shows "Venue" as missing and cannot be published. The CSV template gains an optional `venue` column.
- **Programme pages** (`functions/discovery-event-pages.js`): up to 3 listing pages, then up to 6 month pages from the last month found, at most 100 events per venue. Reading stops 150 seconds before the run ends.
- **Page data.** Next.js sites carry the full record in the page. It fills line-up, genre, age rule and description.
- **A show at another place** keeps that place as its venue and never takes the phone or email of the site it was found on.
- **Honest crawler.** The crawler keeps its own name. If a site refuses it, the failure is recorded (`websiteRead` on the record, `website_read_failed` in the crawl log) and not worked around. A time-out or server error is tried once more.
- **Real city.** In the United States a place keeps its own city and state, not the searched ones.
- **Two nights** of one tour at one venue are two events.

## Data
Public programme data only: titles, dates, performers' stage names, ticket links. No new collection, no patron data, no IP addresses. Retention stays as for `aiDiscoveryQueue` and past events.

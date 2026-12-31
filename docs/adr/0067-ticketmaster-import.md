# ADR 0067: Ticketmaster as an event source

Status: proposed. Owner request, Dec 31 2026: "We must also start integrating ticket master". Owner rule the same day: a venue is a club or any establishment that hosts events, and every event has a venue.

## Decision
- **Source.** Ticketmaster Discovery API v2: music and comedy, next 180 days, within 30 miles of each city in the saved crawl schedule. Family shows, classical, religious and children's music, parking and add-ons are left out.
- **By venue.** Any open or live venue whose queue row holds a `ticketmasterVenueId`, and that no city covered in the run, is read by that id. `runTicketmasterImport({venueId})` reads one venue only. This matters where a venue website refuses our crawler, as the Fillmore's does.
- **Venue first.** A venue FloqR does not have goes to the Review queue as `entityKind: venue`, `proposedType: liveVenue`, with its shows in `relatedEvents`. Shows become events only at a live venue, tied by `onboardedListingId`. A show without a venue or a date is not imported.
- **Duplicates.** The import compares with every club, event and queue row, using ADR 0064's rules, plus two exact keys: the event id in the Ticketmaster link (the venue's own website carries the same link) and the venue's Google Places id. A match only fills empty fields. What a person rejected, deleted or marked duplicate stays out.
- **Publishing.** The crawler's own classify, queue and auto-publish steps decide. This import adds no publishing rule.
- **Changes.** A moved date follows to the live event unless a person changed it. A canceled or postponed show is hidden (`status: deleted`), only on an event this import published.
- **On by default**, idle until `TICKETMASTER_API_KEY` holds a real key. The key is a GitHub repository secret that the deploy copies to Firebase.
- **Limits.** 2 calls a second and 5,000 a day. Cities take turns between runs. At most 60 new venues a run.

## Ticketmaster's terms (read Dec 31 2026; they say "last updated June 27, 2023")
- Event content may be stored only "for reasonable periods in order to provide the service". Rows are refreshed on each import and past events leave by the existing cleanup.
- Content must be removed within 24 hours when its owner asks: use Delete in Master Admin.
- The terms bar deriving revenue from use of the API and mention exceptions that the page does not list. Ticketmaster's affiliate program is its route for commercial apps. **The owner, with legal advice, decides this before the import is used commercially.**
- Images are linked, not copied. Every event links to its Ticketmaster page.

## Data
No new collection and no patron data. New fields on `aiDiscoveryQueue`: Ticketmaster event, venue and link ids, status, fingerprint, `relatedEventCount`. `aiCrawlerSchedules/ticketmaster` holds the last result. Firestore rules are unchanged.

## Not verified yet
No live call has been made, because there is no key. The tests use records shaped like Ticketmaster's documentation.

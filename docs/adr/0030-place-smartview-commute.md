# ADR 0030: Place SMARTview Commute lines

Status: accepted (owner decision, Dec 24 2026)
Diagram: https://lucid.app/lucidchart/6798e3c5-e7c5-4a4a-9629-91b4c2a5161f/view

## Context
The Place SMARTview card has a Commute tab, but the place record had no field for it. The tab only showed venue street addresses, which tell a patron where a club is, not how to get to the city or home late at night. The owner asked for a Commute field with meaningful content.

## Decision
- Add `commuteDetails` to `smartViewPlaces/{canonicalId}`: text, one point per line, up to 2,000 characters. The card shows up to 6 lines, each up to 240 characters.
- Edited in Master Admin → SMART → SMARTview Studio (box "Getting there") and in the older Place content form. Saving still needs SOS2FA and a reason and is audited like every other place field.
- Published places expose it through `publicPatronSlice`; drafts stay hidden.
- When a city has curated lines, they replace the venue-address rows on the Commute tab. With no curated lines, the old rows show as before.
- Recommended content per city: airport to centre by the best mode with a time range, one or two transit tips, how to get home late at night, and the ride apps that work there. Fares are left out unless sourced, because they change.

## Data governance
- Purpose: help patrons travel to and around a city. Content is public place information written by Master Admin. It holds no personal data and no IP address.
- Minimal data: one text field. Retention: kept while the place is published; removed with the place document.
- No new processor, no AI call, no region change. EU patron data is not involved.
- Updated in the same change: data classification (both copies), this ADR, tests. `docs/RECORD-OF-PROCESSING.md`, `privacy.html`, DSAR export and erasure are unchanged because no personal data is stored.

## Consequences
- Content must be checked for accuracy before publishing; transit details change. Draft lines for 20 cities are on the coverage canvas for review.
- Translation into the 11 languages is not part of this change (place copy is a single text today).

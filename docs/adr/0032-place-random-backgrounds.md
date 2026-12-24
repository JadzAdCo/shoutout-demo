# ADR 0032: Place SMARTview random background rotation

Status: proposed (owner request, Dec 24 2026)
Diagram: https://lucid.app/lucidchart/7f2f9bb3-f768-4923-a46e-df91cb83dec8/view

## Context
A Place SMARTview card has one SMARTbackground per city. The owner has several pictures for some cities (Washington, DC has three) and wants the card to vary: each time a place card is built, one of the city's backgrounds is picked at random.

## Decision
- The place look document `smartVisualOverrides/placeSmartView:<id>` gains `backgroundIds`: a list of up to 8 SMARTbackground ids, main one first. `backgroundId` stays the main one, so older readers keep working. With fewer than two ids the field is saved empty and nothing changes.
- Master Admin → SMART → SMARTview Studio → Look: the existing SMARTbackground box stays the main one, and one new multi-select ("More SMARTbackgrounds") adds the rest. Saving still needs SOS2FA and a reason.
- `setSmartVisualOverride` checks every extra id is either in the packaged catalog or an approved, published SMARTvisual, and refuses otherwise.
- BOT DEE (`applyPlaceVisualOverride`) picks one id with `Math.random()` each time a place card payload is built, then the existing step stamps that picture's URL. The pick is per card build, not per patron, and nothing about the patron is stored.
- Venue and event looks use the same override shape, so they rotate the same way when given a list.

## Data governance
- Purpose: visual variety on public place cards. Content is public place imagery chosen by Master Admin. No personal data, no IP address, no patron identifier, no AI call.
- Minimal data: one short list of asset ids on an existing document. Retention: kept while the look exists; removed with it.
- No new processor, no region change. EU patron data is not involved.
- Updated in this change: data classification (both copies), this ADR, tests. `docs/RECORD-OF-PROCESSING.md`, `privacy.html`, DSAR export and erasure are unchanged because no personal data is stored.

## Consequences
- A patron who reopens a city may see a different picture; that is the point. Pictures should suit the same card layout and stay under the 500 KB raster limit.
- Cached cards (an answer already on a patron's screen) keep their picture until they ask again.
- Possible later step: weights per picture or time-of-day sets. Not part of this change.

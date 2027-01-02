# ADR 0065: Place SMARTview pictures: upload from the computer, saved as key/value pairs, picked at random

Status: Built, waiting for the owner's merge. Date: 31 Dec 2026. Builds on ADR 0060.

## Context

A Place SMARTview background was chosen by a chain of tag rules. On 30 Dec 2026 the live Paris card showed the Paris Fashion Week illustration although Master Admin had assigned a Paris photo (checked on the live card: `data-sv-bg="bg-paris-fashion-week"`, tags paris and fashion). The server swaps in the Fashion Week background when a card carries both tags, whatever was saved. The owner asked that an assigned background for a place stays the assigned background, set the way a profile picture is set.

## Decision

1. **Browse, upload, save.** In SMARTview Studio, Place editor, the Master Admin browses to pictures on their computer. The browser shrinks each to under 500 KB and uploads it to Firebase Storage at `placeBackgrounds/<placeId>/<pictureId>.jpg`.
2. **The record carries the key/value pairs.** `smartViewPlaces/<placeId>.backgrounds = [{id, path, url}]`, up to 8. The server checks each entry: the path must sit under that place's folder and the address must be a Firebase Storage address.
3. **Several pictures mean random.** Each time a card is built, one saved picture is picked at random.
4. **A saved picture is final.** The card is marked `smartBackgroundLocked`, and neither the tag rules, the look override nor the published-overlay lookup replaces it. A place with no saved picture works as before.
5. **Rules.** Storage: anyone reads, only a Master Admin writes or deletes, pictures only, under 512 KiB. Firestore: unchanged (server writes through the audited save with SOS2FA and a reason).
6. **Typed rows in Studio (ADR 0060 Phase 2 and 3).** Things to do, Security, Commute (with a kind) and Venues (with a type and address) are edited as rows and saved as typed lists. The server rebuilds the old text fields from them so nothing reading the old fields goes stale. A callable `convertSmartViewPlaces` converts existing records: dry run first, flagged lines named, apply only when the flags are acknowledged. It adds the typed lists and leaves the old fields as they are.

## Data protection (GDPR)

- **Purpose:** show a picture of a city on its public card.
- **Data:** pictures of cities chosen by a Master Admin. No patron data and no personal data are expected. Do not upload pictures of identifiable people without a legal basis.
- **Retention:** a picture is kept while it is on the record. Removing it in Studio deletes the file when the record is saved. No automatic expiry is set because nothing personal is held; the owner has not asked for one.
- **Residency:** Firebase Storage, same project and region as the other pictures. No EU-specific change.
- **Access:** public read (it is shown on a public card), Master Admin write.
- **Export and erasure (DSAR, data subject access request):** not applicable; no patron data.

## Consequences

- A place's picture no longer depends on tag rules. Tag rules still apply to places with no saved picture.
- A picture uploaded and then abandoned before Save stays in Storage until someone removes it. It is not on any record.
- Retiring the old fields and the single card builder stay as ADR 0060 Phases 4 and 5.

## Diagram

Lucidchart: https://lucid.app/lucidchart/943c2780-4e8b-48b9-b208-46f16a9ddd1a/view

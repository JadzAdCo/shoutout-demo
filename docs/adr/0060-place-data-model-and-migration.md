# ADR 0060: Place SMARTview data: one typed record in Firestore, one card builder, a safe migration

Status: Accepted by the owner, 30 Dec 2026 (decisions below). Phase 0 and Phase 1 may be built. Date: 30 Dec 2026.

## Context

A Place SMARTview card (the BOT DEE city card) is assembled from several sources:

- **Content** in `smartViewPlaces/<id>` (Firestore). Things to do, Security, Commute and Venues are free-text strings split by line. Venues are `Name | Type | Address`, and the code reads only name and type. `clubs` and `lounges` repeat part of the venue list.
- **Look** (background, extra rotation backgrounds, stencil, tags) in `smartVisualOverrides/placeSmartView:<id>`, tried under three keys in turn.
- **Events** in `placeEvents` (query by `placeId`).
- **Packaged defaults** (`botdee-city-tokens.js`) plus an overlay in `botDeeCityTokens`.
- **Research drafts** kept in a design canvas, outside Firestore.

Problems seen on 29-30 Dec 2026 (all verified):

1. Saved content never reached the live card on the "show me the place card" path (fixed in s3.6.068). The card is built in four places (ask path, venue search, mini card, Open this place), each looking up the city id and the saved data on its own.
2. The ask sentence and card tags used the oldest city of the chat (fixed in PR #471).
3. Miami's main background read back as the old value after an earlier save. The record saves with `set(..., {merge: true})` and no revision check, so a stale form can overwrite a newer save without notice.
4. "Save draft" on an already published place keeps `published = 1` (see `saveSmartViewPlace`), so a draft edit goes live at once. Draft and live are one document.
5. Fields carry no meaning inside the text: a Commute line is not marked airport, transit or late night; a venue address is stored and ignored; an unknown venue type silently becomes "other".

## Decision (proposal)

1. **Firestore is the only master copy.** Research drafts in canvases or documents become read-only views, filled from Firestore, never edited as the source.
2. **One typed place record**, same document, schema version field `schemaV`. Lists of small maps replace text blocks:
   - `things: [{id, text}]`
   - `security: [{id, text}]`
   - `commute: [{id, kind: airport | transit | taxi | late_night | other, text}]`
   - `venues: [{id, name, type: club | lounge | bar | restaurant | other, address}]`
   - existing fields stay: `canonicalId`, `displayName`, `fullName`, `aliases`, `published`, `revision`.
   - Every string has a length cap; `kind` and `type` are closed lists; the server rejects unknown values instead of turning them into "other".
3. **Draft and live are separate.** `smartViewPlaces/<id>` holds the live record; edits go to `smartViewPlaceDrafts/<id>` and Publish copies the draft to live in one transaction. Saving a draft never changes what patrons see.
4. **Saves check the revision.** A save sends the revision it read; the server rejects it if the stored revision moved (optimistic concurrency), so a stale form cannot overwrite a newer save.
5. **Look stays as designed** (SMARTbackgrounds and rotation in `smartVisualOverrides`), with one change: the look is read once, with the three keys fetched in parallel, and an unchanged look is never rewritten by a content save.
6. **One card builder** (`buildPlaceCard(tokens, turn)`) used by all four paths. It resolves the city id once, reads record + look + events once, and returns the card. The paths pass only the city of the current turn (a bare "yes" passes the latest city of the chat).
7. **Retire `clubs` and `lounges`** in favour of `venues` after the migration.

## Migration plan

Each phase is its own PR with its own version, tests and rollback. Nothing is deleted until the last phase.

- **Phase 0, backup:** export every `smartViewPlaces`, `smartVisualOverrides` and `botDeeCityTokens` document to a dated JSON file in the protected backup bucket; keep it until Phase 5 is confirmed.
- **Phase 1, schema and reader:** add `schemaV: 2` fields and a reader that uses typed fields when present and falls back to the old text fields otherwise. Add the revision check to `saveSmartViewPlace`. Nothing visible changes.
- **Phase 2, convert (dry run first):** a script converts each place's text into typed lists and prints a report per place: lines converted, lines it could not classify (Commute kind unknown, venue without a type). The owner fixes the flagged lines in Studio. Only then run with `--apply`, which writes the typed fields next to the old ones.
- **Phase 3, Studio form:** Studio edits the typed lists (one row per entry, a dropdown for `kind` and `type`), writes drafts, and Publish copies draft to live.
- **Phase 4, one builder:** switch the four card paths to `buildPlaceCard`; delete the per-path lookups. Regression tests compare the old and new card for every one of the 20 cities.
- **Phase 5, retire old fields:** after one week with identical live cards, stop writing the text fields, then remove them in a later release.

Rollback at each phase: redeploy the previous version; old fields are untouched until Phase 5, and the Phase 0 export restores any record.

## Data governance (GDPR)

- Purpose: public destination information on a BOT DEE card. No personal data of patrons; no IP addresses; no patron identifiers in these records.
- Minimal data: the venue address is a public business address.
- Retention: records are content, not patron data, so no `expireAt`; each change keeps its `lastChangeReason`, editor and audit entry (already in `saveSmartViewPlace`). Backups from Phase 0 expire 90 days after the migration is confirmed (owner to confirm this period).
- Location: Firestore project region as today; nothing leaves it.
- To update with the build PRs: data classification entry for the new draft collection, `docs/RECORD-OF-PROCESSING.md`, Firestore rules (Master Admin read; Functions-write; no client write), DSAR export and erasure need no change (no patron data), and the privacy page needs no change.

## Performance

A card needs one document read for the record, one for the look (up to three today, one after Phase 4), and one events query. Typed lists inside the same document do not add reads. Draft documents are read only by Studio. Latency of a BOT DEE reply is dominated by the Gemini call and function cold starts, so the gain here is fewer duplicate reads, not a visible speedup. To be measured on the live function before and after Phase 4.

## Consequences

- Corrupt or ambiguous entries are rejected at save time instead of showing up on a card.
- Stale saves can no longer overwrite newer ones; drafts can no longer go live by accident.
- Studio gets longer forms (one row per entry).
- Phases 2 and 3 need the owner to review the flagged lines.

## Owner decisions (30 Dec 2026)

1. **Draft and live split, and the revision check on save: approved.** The owner added that a later move to Azure means code goes to the test branch first, then staging, then production, and that this is not a problem for this design. The draft and live collections are data, so they move with the project; the revision check and the reader fallback keep old and new code compatible while code moves through test, staging and production.
2. **Closed lists: approved** as listed (commute: airport, transit, taxi, late_night, other; venue: club, lounge, bar, restaurant, other). More kinds can be added later.
3. **Backup retention: 90 days, approved.**
4. **The canvas becomes read-only once the data is converted: approved.** Firebase is the only place anyone edits place content.

Diagram: [Lucidchart](https://lucid.app/lucidchart/65399568-995c-49f3-95e1-40bb72b8a744/view)

## Progress

- **Phase 1 (s3.7.002, draft PR):** `smartViewPlaces` records may carry `schemaV: 2` with typed lists `things`, `security`, `commute` (kind: airport, transit, taxi, late_night, other) and `venues` (type from the existing venue types, plus address). Every entry has an id. Unknown kinds and types are refused, not turned into "other". The card reader uses the typed lists when `schemaV` is 2 and falls back to the old text fields otherwise, so nothing changes until a place is converted. `saveSmartViewPlace` now takes `expectedRevision` and refuses a stale save in a transaction (failed-precondition); Studio sends the revision it loaded. No new collection, no new personal data, no new retention period.
- **Phase 0 (s3.7.004):** the backup lives on the Azure side, in a private `place-backups` container in the same storage account as the Terraform state (the state file stays in its own container). `backupSmartViewPlaces` (Master Admin, second-factor sign-in, reason) writes one dated JSON file holding the place records, their looks and the city catalog, with a write-only SAS (shared access signature) URL held as the Firebase secret `PLACE_BACKUP_SAS_URL`. Azure deletes each file after 90 days (Terraform lifecycle rule). The deploy creates the secret as `not-configured`, and the callable says the Azure location is not connected until the real value is set. No patron data is in the backup.

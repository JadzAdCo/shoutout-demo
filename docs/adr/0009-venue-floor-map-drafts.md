# ADR 0009: Venue floor-map drafts from Spatial Studio ("Publish to venue")

Status: Accepted (s3.4.050)

## Context
FloqMedia Spatial Studio turns a PDF or image of a floor plan into an editable plan. Don (owner) asked on Dec 12 2026 for a "Publish to venue" link: a Master Admin picks any club by search, and a venue admin picks only the venues they are linked to. On Dec 13 2026 he chose **draft first**. A Studio plan has walls and furniture but no sections, prices or capacity, so it lands as a draft for the venue admin and does not change the live VIP reserV map.

## Decision
- Studio calls `floqrVenueFloorMap`, an HTTP function, with its FloqR OIDC token, the same way it calls `floqrSpatialGrant`. Action `venues` lists clubs: a Master Admin searches by name or exact id, and a venue admin gets only their own venues. Action `publish` stores one draft per venue.
- Roles are decided on the server. Master Admin comes from Firebase Auth claims or the server email list (`admin-trust.js`). A venue admin is found through `clubLocations` admin lists and active `clubAdminAssignments`. Club ids are resolved to their canonical form in the same way as on the Club Admin page.
- The SVG is checked against an allowlist of elements, with no links, styles, event handlers or encoded schemes, and a size cap. The admin page shows it only through `<img>`.
- The Club Admin page shows a "Floor map from Spatial Studio" card with a preview, Download SVG and Discard. The section, price and capacity editor that turns a draft into the VIP reserV map is the next phase.

## Data
`venueFloorMapDrafts/{clubId}` holds the plan SVG, its size, its scale, the Studio project id and revision, and the publisher's role. It holds no uid, email or IP. Access is Functions-only. A new publish replaces the draft, and Discard deletes it. Firestore TTL on `expireAt` removes it after 180 days. The owner switches the TTL policy on for this collection group. See `docs/RECORD-OF-PROCESSING.md`.

## Turning a draft on (s3.4.051)
Don, Dec 13 2026: "build it". On the Club Admin card, the admin draws each bookable section on the draft and fills in its name, type, most guests, guests included, minimum spend, deposit and fee per extra guest. All of these are required, and the server checks them again. The admin then ticks that prices and capacity are correct and turns the map on. `turnOnVenueFloorMap` builds a `floqr.vipFloorPlan/2` plan (one "Main floor" area) and a pricing catalog in `venueFloorMaps/{clubId}`.
- VIP reserV (`vip-functions.js`) reads live maps through `vip-live-plans.js`, which refreshes at most every 15 s per instance, or right away after a turn on or turn off on that instance. The live map is used for the venue list, availability, holds and admin confirmation. The viewer loads it with `getVipLivePlan`, which builds the drawing's data URL from the raw SVG stored once in the document.
- (Superseded in s3.4.052, below.) The four venues with a FloqR-made static map could not turn on a Spatial Studio map, and BOT DEE read only static maps.
- Section names must stay unique after they become table ids. A turn-on that removes or renames a section that has bookings or holds from today on is refused.
- Turn off keeps the document as "off" with `expireAt` 180 days out.

## Static venues and BOT DEE (s3.4.052)
Don, Dec 13 2026, asked "Can this be fixed?" about both limits above.
- Decades, Lima Twist, Aurelia and Shôko can now switch. A section whose name matches a table on the map guests book now (the live map, else the static one), ignoring case, keeps that table's id. Bookings, holds, inventory and table numbers stay on it. A new table never takes an id that an old table had. The admin card lists the current table names to reuse.
- Event-night prices (`nightPricing`) and extra open nights (`extraNights`) carry over from the map in use, for the tables that remain.
- The bookings check now compares against the map in use, so dropping a static table that has bookings or holds from today on is refused. Turn off is refused too when it would drop a live-only table that has bookings (`off_has_bookings`).
- BOT DEE: `executeBotSession` refreshes `vip-live-plans` (which now also keeps each live plan without its drawing), and `headless-vip-core` looks up live first, then static, for venues, sections, plans and capacity. The chat card gets `planFile` `live:<clubId>` and loads the drawing through `getVipLivePlan`.

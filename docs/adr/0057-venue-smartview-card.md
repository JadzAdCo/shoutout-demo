# ADR 0057: Venue SMARTview card (club showcase)

Status: accepted by the owner on the canvas "Venue card: Commute, Hours, featured staff", 29 Dec 2026 (version s3.6.061).

## Context
A venue SMARTview used the Place card layout: BOT DEE badge, "Open this place" button and generic tabs, which often opened on an empty tab. The owner wants it to showcase the club.

## Decision
- New `renderVenueCard` in `botdee-smartview.js`: club logo, name and catch line, city and genres; an Hours row of its own (open or closed, tonight, an expandable full week); tabs Featured staff, Commute and DJs. No BOT DEE badge.
- Featured staff opens first. It shows up to 8 people on desktop and 4 on a phone, each with photo and job title (for example Barman, Waitress, Bottle-girl). "Show more staff" swaps in the next group.
- A tab with no data is left out, so the card never opens on "Nothing here yet".
- The venue mini card keeps its one size (88 px) and now shows city and first genre.
- Staff and DJs come from the club's own Featured staff and Featured DJs (`clubLocations`: `featuredStaff`, `featuredDjs`), read through `club-public-feed-core` (`staffView`, `djsView`), the same rules as the club's public page. Hours come from `hours` and `hoursWeek`. Metro and ride prices come from `nearestMetro`, `metroWalkMinutes` and `rideRates`, which no screen fills in yet. Nothing new is stored by this change and no new collection exists.

## Data governance (GDPR)
- Staff are already handled by the existing flow: staff give marketing media consent (version `mmc-2026-10`, `docs/../.cursor/rules/design-notes-staff-marketing-consent.mdc`) when they opt in as service members, they can withdraw it in My Profile, and the club attests the photos in Club Admin (`featuredStaffPhotoConsent`).
- The venue card shows a staff photo only when that club photo consent matches the photos (`staffPhotosConsented`), and honours the club's own section switch (`publicProfileSections.featuredStaff`). Without consent the person shows with an initial instead of a photo.
- Only `https` photos are used. Ride prices are approximate and labelled "not a quote".
- This change stores nothing new. Counsel review of the consent wording is already an open item on that flow.
- Still missing: a screen where a club enters Metro and ride prices. That is a separate task; nothing personal is involved.
- Record of processing: A33.

## Diagram
Lucidchart diagram: to be added with the staff entry flow (nothing in this change moves data).


## Addendum, s3.6.071: action tabs and Photos

- Three tabs for actions, placed on a top row on phones: VIP ReserV, VIP Pass and Guest List. Each has a headless button (it sends a sentence to BOT DEE, which does it in the chat) and an interactive one (it opens the existing screen). No new data is read or stored; the card only links to `vip.html`, `guest-list.html` and the Passes Vault.
- A Photos tab shows a swipeable carousel of the club's public gallery. The server reads `publicGallery` through `club-public-feed-core.galleryView`, so the club's own "gallery" section switch decides, only images, https only, at most 12. These pictures are already public on the club's page; nothing new is collected, copied or kept, and the card holds no copy.
- Retention, residency and rights are unchanged from the staff and DJ flow above.

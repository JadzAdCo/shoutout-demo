# ADR 0057: Venue SMARTview card (club showcase)

Status: accepted by the owner on the canvas "Venue card: Commute, Hours, featured staff", 29 Dec 2026 (version s3.6.061).

## Context
A venue SMARTview used the Place card layout: BOT DEE badge, "Open this place" button and generic tabs, which often opened on an empty tab. The owner wants it to showcase the club.

## Decision
- New `renderVenueCard` in `botdee-smartview.js`: club logo, name and catch line, city and genres; an Hours row of its own (open or closed, tonight, an expandable full week); tabs Featured staff, Commute and DJs. No BOT DEE badge.
- Featured staff opens first. It shows up to 8 people on desktop and 4 on a phone, each with photo and job title (for example Barman, Waitress, Bottle-girl). "Show more staff" swaps in the next group.
- A tab with no data is left out, so the card never opens on "Nothing here yet".
- The venue mini card keeps its one size (88 px) and now shows city and first genre.
- Data is read from the club record: `hours`, `hoursWeek`, `djs`, `featuredStaff` (name, title, photo), `nearestMetro`, `metroWalkMinutes`, `rideRates`. Nothing new is stored by this change and no new collection exists.

## Data governance (GDPR)
- Staff name, job title and photo are personal data about staff, shown publicly. Photos must be the staff member's own accepted venue profile picture; only `https` photos are used.
- This change adds no way to enter staff. The entry flow (staff accepts being shown, the club admin picks up to 48, removal on request) is a separate task and needs the owner's decisions on consent wording and retention before launch. Until then no staff are shown unless the club record already holds them.
- Ride prices are approximate and labelled "not a quote".
- Record of processing: A29. Deleting a staff member's account must remove them from `featuredStaff` (added to the entry-flow task).

## Diagram
Lucidchart diagram: to be added with the staff entry flow (nothing in this change moves data).

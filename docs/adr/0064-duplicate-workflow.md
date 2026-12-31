# ADR 0064: Duplicates are checked by a person once and stay out

Status: proposed (s3.7.006). Owner request, Dec 30 2026.

## Context
The owner marked a crawled "Zebbie's Garden" as a duplicate of the live Zebbies Garden DC, and it stayed in review. Four causes:
- Mark Duplicate set flags but left the status at pending review, and later crawls did not look at the flags.
- The apostrophe made "Zebbie's" and "Zebbies" different names.
- Any one shared detail counted as the same club, and the first match won. Zebbies Garden and The Mayflower DC share an address, so the record was tied to the Mayflower.
- Auto-publish did not check whether a person had already turned the record down.

## Decision
- **Score.** Each match gets a score. Same Google Places id 100, same name 70, similar name 50, address or phone 25 each, email, website or Instagram 20 each. Without a name match the score stops at 60.
- **Sure or possible.** 70 or more is sure. Below that it is a possible duplicate, never merged or tied to a live club by itself.
- **Best match, not first match.** Only a sure match lets a crawl fill empty fields on a live club.
- **Events** match on venue, day and title. Two parties at one venue on one night are two events.
- **Status `duplicate`.** Set by a person, or by a sure match to a record a person marked. Crawls, auto-publish, Import to FloqR and CSV import never bring it back. Records marked before this change count too.
- **Not a duplicate** is stored in `notDuplicateOf` and holds for both records.
- **Originals stay.** A copy marked as a duplicate of a record never hides that record. This holds for copies of copies too. "Keep out all sure matches" groups the copies of a club that is not live yet and keeps the most complete one.
- **Page:** Master Admin, AI Mgmt Portal, Review & import, Duplicates. It shows both records side by side, and what was kept out can be put back.

## Data
No new collection. The new fields hold record ids, a venue name and a score. They sit on `aiDiscoveryQueue`, which holds business contacts from public pages, and stay as long as the record: deleting it would let the copy return. No patron data, no IP addresses. Firestore rules are unchanged.

## Known limits
- Two clubs with the same name in one city are a sure match. Press Not a duplicate once.
- The crawl reads at most 5,000 marked records and the page 2,000.
- Clubs already live twice are not merged here. The existing alias tool does that.

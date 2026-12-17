# ADR 0022 — Shared chat background in the Translate chat

- **Status:** Proposed (s3.5.033, draft PR).
- **Date:** 17 Dec 2026
- **Owner:** Don Banyong
- **Diagram:** Lucidchart, [Shared chat background in the Translate chat (ADR 0022)](https://lucid.app/lucidchart/cf33ec37-5460-4128-99cb-5c969d45642a/edit)
- **Related:** `docs/RECORD-OF-PROCESSING.md` A18 · Mingl chat backgrounds (`mingl-chat-app.js`)

## Context
The owner asked for chat backgrounds in the Translate chat like Mingl: one side changes it, the other side accepts or rejects it, and it shows only in the message area (not headers, not the message bar). Sources: camera, a file from the device, and the patron's own public FLOQR pictures.

## Decision
1. Entry point: Chat settings → "Chat background" (one place only). Buttons: Take a photo, From this device, FLOQR pictures, Remove background.
2. The phone shrinks the picture to a JPEG (longest side 1024 px, at most about 240 KB). No Firebase Storage is used.
3. `proposeTranslateBackground` stores it in `translateRooms/{room}/translateBackgrounds/{id}` (Functions-write, member-read) with `expireAt` = the room's expiry, and sets a small `background` marker (no picture data) on the room. A new offer replaces the old picture. For "FLOQR pictures" the link must be one of the offerer's own public photos, read server-side.
4. `respondTranslateBackground`: each other member answers Accept or Reject. The answer is remembered in that browser and recorded on the offer so the offerer sees "X accepted / declined".
5. The picture is painted behind `#trRoomLog` only, with a dark overlay for readability. The offerer sees it at once; the others only after Accept.
6. Only the offerer can remove it for everyone; others can hide it for themselves.

## Data governance
- Purpose: decoration chosen by the room; consent of each viewer (Accept). Pictures may show faces: shown only to room members, never scanned. Moderation of offensive pictures is a point for counsel.
- Retention: 24 hours at most with the room (`expireAt`, TTL group `translateBackgrounds`); replaced or removed offers are deleted at once.
- Rights: export lists the patron's offers (`backgroundsYouOffered`); erasure deletes them and clears the room marker (tests in `translate-privacy.test.js`).
- Classification: `translateRooms/translateBackgrounds` in `functions/data-classification-core.js`. Privacy page key `pg.privacy.translateBackground` (11 languages).
- Waits on the owner: turning on automatic deletion for the new group (shown on Master Admin → Legal & Retention → Data Retention); counsel's view on pictures of third parties.

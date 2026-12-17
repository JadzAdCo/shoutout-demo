# ADR 0023 — Empty Phone to phone rooms are dropped after 5 minutes; Translate landing page tidy-up

- **Status:** Proposed (s3.5.035).
- **Date:** 17 Dec 2026
- **Owner:** Don Banyong
- **Diagram:** Lucidchart, [Empty Phone to phone room cleanup (ADR 0023)](https://lucid.app/lucidchart/5e1996ff-a167-419e-b817-1ed4db7642db/edit)

## Context
The owner's landing page listed many "Phone to phone · waiting for a friend" rooms that nobody joined. Each is a room, a host-only code doc, a join code and invite notices holding a name, held for up to 24 hours.

## Decision
1. `cleanTranslateEmptyRooms` (scheduled, every 5 minutes) deletes a Phone to phone room that is open, has only its host, no message and no scheduled start, once it is 5 minutes old, together with its host-only code doc, its join code and the invite notices sent for it. A room with a second member, a message (a prior chat) or a schedule is never touched. The log holds a count only.
2. The page also hides such rooms from "Your open conversations" at once, so the list never waits for the next run.
3. Landing page: no "Beta" pill in the title; the logo sits on the Back button's axis; "You hear" and "Got a code?" sit above the open conversations.
4. A BOT DEE answer carries the "See the full search results" link only when it is a list.

## Data governance
Shortens retention for empty rooms from 24 hours to 5 minutes (data minimisation). No new data. The existing 24-hour TTL stays as the backstop. Record of Processing A19.

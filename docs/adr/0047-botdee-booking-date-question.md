# ADR 0047: BOT DEE asks when a booking date has no year and has already passed

Status: accepted (s3.6.037, owner request 28 Dec 2026); extended to every booking feature in s3.6.042 (29 Dec 2026)

## Context
On 28 December 2026 a patron asked for a table on "January 7". BOT DEE took this year, so January 7, 2026, and marked the night invalid. The owner wants BOT DEE to ask: "Do you mean January 7, 2027?"

## Decision
Owner, 29 Dec 2026: "No assumptions", in all languages, and the same behaviour in every feature.

- **One date reader:** `functions/botdee-dates.js`, used by table requests, the VIP reserV card and its hold, and the VIP Door Pass. These are the only BOT DEE features that read a date from the patron's words.
- **11 languages:** month names ("7 janvier", "7 января", "٧ يناير"), tonight, tomorrow, the day after, weekdays and numbers. Day first outside English ("7.1.2027" is January 7). Everyday booking requests ("Reserviere einen Tisch", "Prenota un tavolo") now open the booking in German, Dutch, Russian, Italian and Polish too.
- **BOT DEE asks "Do you mean January 7, 2027?" when the words do not settle the date:** no year and the day has passed this year; a weekday; a number like 1/7 in English (January 7 in the US, 1 July in the UK).
- **No date at all:** "Which night would you like?" The card, the hold and the AI's own tools no longer fill in tonight.
- **Not asked:** days still ahead this year, dates with a year, tonight and tomorrow.
- **Question first:** before the interactive / headless question. Yes / No, thanks buttons, or a typed or spoken answer. If the venue is missing too, the venue comes first.
- **Yes** sets the night; club, time, party and table stay. **No** asks "Which date would you like?". **Another date** replaces the first.
- **Only while it was the last thing BOT DEE said.** A later "yes" to something else never sets a night. The answer goes to the feature that asked, without an AI call.
- **A hold already made stays** until the patron says yes to another night.
- **"interactive" / "headless" keeps the club, night and party.** Before s3.6.042 that answer wiped them and the card fell back to tonight.

## GDPR
One extra field, `dateAsk`, in the existing drafts (`reservationRoomDraft`, `headlessVipDraft`, `headlessDoorDraft`) on the patron's chat thread. Same purpose, access, export, erasure and retention as those drafts. No new collection. The answer is matched by code, not sent to the AI.

## Limits
- Dates are counted in New York time, as before.
- Party size still starts at 2 when the patron gives none; the card and the reply show it.
- Party size and times like "22h" are still read mostly from English wording.

## Diagram
Lucidchart: https://lucid.app/lucidchart/8163f8a3-70cf-420e-b013-d74ec8db852b/view

# ADR 0047: BOT DEE asks when a booking date has no year and has already passed

Status: accepted (s3.6.037, owner request 28 Dec 2026); extended to every booking feature in s3.6.042 and to guests and ShoutOut templates in s3.6.051 (29 Dec 2026)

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

## Extended to everything he used to fill in (s3.6.051)
Owner, 29 Dec 2026: "BOT DEE must be consistent in all areas. Never assume, always ask."

- **Guests:** `functions/botdee-party.js` reads the number in 11 languages ("für vier", "на четверых", "لأربعة"). Not said: "How many guests?" It used to become 2 in the card, the hold and the AI's hold tool. The card shows a dash until the patron says.
- **More guests than the table seats:** he says so and asks for another table or fewer guests. It used to be cut down to the table's size without a word.
- **ShoutOut template:** "Which ShoutOut template would you like?" Nothing is sent until one is chosen. It used to be Traditional Black and White. The AI's ShoutOut tool asks too. The API for other companies keeps its documented default.
- **Group floor plan:** the Guests box starts with the number of people in the room, and is empty when that is not known. It used to fall back to 2.
- **VIP Door Pass** already asked how many passes.

Fixed on the way: a ShoutOut draft's time was saved but not read back (since s3.6.010), so every draft counted as expired and "throw it" never sent anything.

## GDPR
One extra field, `dateAsk`, in the existing drafts (`reservationRoomDraft`, `headlessVipDraft`, `headlessDoorDraft`) on the patron's chat thread. Same purpose, access, export, erasure and retention as those drafts. No new collection. The answer is matched by code, not sent to the AI.

## Limits
- Dates are counted in New York time, as before.
- Times like "22h" are still read mostly from English wording.

## Diagram
Lucidchart: https://lucid.app/lucidchart/92cd434a-31a2-4e3d-9d6b-8d117287e853/view

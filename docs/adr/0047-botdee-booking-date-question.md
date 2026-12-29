# ADR 0047: BOT DEE asks when a booking date has no year and has already passed

Status: proposed (s3.6.037, owner request 28 Dec 2026)

## Context
On 28 December 2026 a patron asked for a table on "January 7". BOT DEE took this year, so January 7, 2026, and marked the night invalid. The owner wants BOT DEE to ask: "Do you mean January 7, 2027?"

## Decision
- **When:** a table request names a month and day, no year, and that day has passed this year. BOT DEE does not assume next year.
- **Question first:** it comes before the interactive / headless question. Yes / No, thanks buttons, or a typed or spoken answer, in 11 languages. The date always shows the year and is written the patron's way ("7 janvier 2027"). If the venue is also missing, the venue question comes first and the date question follows.
- **Yes:** the night is set. Club, time and party size stay. The reply repeats the full date.
- **No:** "Which date would you like?" The next date is read the same way.
- **Another date:** used in place of the first.
- **Only while it was the last thing BOT DEE said.** A later "yes" to something else never sets a night. Until a yes, `night` is empty.
- **Not asked:** days still ahead this year, and dates with a year. A past date with its year, or an impossible date (February 30), is still marked invalid.
- **VIP Door Pass:** already moves a passed date to next year and shows the order before payment. It now shows the year when the night is not in this year.

## GDPR
One extra field, `dateAsk`, in the existing `reservationRoomDraft` on the patron's chat thread. Same purpose, access, export, erasure and retention as the rest of that draft. No new collection. The answer is matched by code, not sent to the AI.

## Limits
Dates are read in English month names only ("January 7"), as before this change.

## Diagram
Lucidchart: https://lucid.app/lucidchart/c4f4917b-31bb-4165-8444-4827bc2dca17/view

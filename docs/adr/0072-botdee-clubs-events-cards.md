# ADR 0072: BOT DEE Clubs and Events SMARTview cards

Status: proposed (draft PR, beta, not merged). Date: 2 Jan 2027. Owner decision: 2 Jan 2027.

Diagram: https://lucid.app/lucidchart/7ec403e1-1a29-4e00-aedb-0f011c1e0a11/view

## Context
When a patron asks BOT DEE "What EDM clubs are there in Paris?" or "What events are going on tonight in Paris?", BOT DEE should answer with a card. The owner decided that clubs and events are two different card types: a club is always the same venue, while an event can be at any venue and can be anything (comedy, concert, club night). Design: Design canvas boards 5 and 6 (SMARTview proposed design).

## Decision
1. **Two intents.** The intent parser (`functions/botdee-intent-parser.js`) gains `club_search` and `event_search`, plus optional `genre`, `eventCategory`, `dateMention` and a language-neutral `dateKind` (tonight, tomorrow, weekend, specific, none). Both resolve to the existing venue workflow, with `cardKind` and `filters` added, so routing is unchanged until the card builder is switched on.
2. **Pure card builders.** `functions/botdee-clubs-events-card.js` turns venue and event records into card payloads. It never reads the database. "EDM" covers techno, house, electro and similar. "Tonight" runs until 06:00 so a 02:00 show counts.
3. **Never assume.** An event request whose date is not tonight or tomorrow returns `needsDate` and BOT DEE asks. An empty result returns `empty` and no card.
4. **Beta.** The parser stays off by default (`BOTDEE_INTENT_PARSER`), shadow first. The preview page `botdee-clubs-events-smartview-preview.html` uses sample data and touches no live data.
5. **Events data** comes from the venue and event model in ADR 0068 and the Ticketmaster import in ADR 0067. This ADR does not add event storage.

## Data protection (GDPR)
- No new collection, field or stored patron data. The builders handle venue and event records only.
- The parser logs intents, language and confidence, never the message text (unchanged).
- Keeping real patron phrases to improve BOT DEE is **not** part of this change. The owner agreed the purpose (fixing BOT DEE) on 2 Jan 2027. Retention period and patron notice are still to be decided by the owner, so nothing is stored.
- Because nothing new is stored, the data classification, Record of Processing, privacy page and DSAR export and erasure need no change in this PR.

## Not in this PR
- Rendering the cards inside the chat window (`bot-dee-chat.js` is being changed by PR #508; this waits for it).
- The event action list (Open event page, Get Event Ticket, VIP Table, Throw a ShoutOut, Contact / Ringl club, Add to calendar) is a proposal the owner has not confirmed.
- Price on event cards, and the event category chips, are open owner questions.
- A live Gemini run of `verify/parser-live-eval.js` (needs the API key). The mock run checks mechanics only.

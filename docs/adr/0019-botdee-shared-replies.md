# ADR 0019 — BOT DEE answers are shown to everyone in the Translate chat, and anyone can ask with "@Bot Dee"

- **Status:** Proposed (s3.5.025, draft PR). Replaces decision 5 of ADR 0015 ("never shown to the other person").
- **Date:** 17 Dec 2026
- **Owner:** Don Banyong
- **Diagram:** Lucidchart, [BOT DEE shared answers and @Bot Dee (ADR 0019)](https://lucid.app/lucidchart/427ed739-b363-4ec8-9313-0944b8e79613/edit)
- **Related:** ADR 0015 · ADR 0001 (Translate) · `docs/RECORD-OF-PROCESSING.md` A14 · `functions/translate-functions.js` (`translateBotDeeIdea`)

## Context

The owner found that BOT DEE's idea showed only on the phone that asked, and decided (16 Dec 2026) that everyone in the
chat should see what BOT DEE says, and that any member can ask BOT DEE a question by typing "@Bot Dee".

## Decision

1. BOT DEE's answer is written to the room as a turn (`isBot: true`, `askedByUid`, speaker "BOT DEE (AI)") with the same
   `expireAt` as every other turn. Each member reads it in the language they hear, from the same live list.
2. Typing "@Bot Dee" (any case) anywhere in a message sends the message as usual, then asks BOT DEE with the rest as the
   question. Any member who may speak can ask; a muted member, or one without the floor, cannot post through BOT DEE.
3. A question is answered for everyone, with no personal details, unless the asker's switch is on.
4. The "BOT DEE ideas" button and the asker's own public food choices and city still need the My Privacy switch. Because
   the answer is now shared, the switch counts only when ticked under the new wording: the checkbox also writes
   `botDeeChatShared`. Patrons who ticked it earlier see it unticked and must tick it again; until then their details are unused.
5. Grounding (owner, 16 Dec 2026): BOT DEE in the chat is grounded like its other sessions (shared character, tone and identity lines in `functions/botdee-persona-core.js`, the founder profile, the privilege guard, and the owner-approved published knowledge, `functions/botdee-translate-grounding.js`) but answers in plain text only: no tools, no SMART cards, no links, bookings or people lookups.
6. The My Privacy checkbox is a tile like the others and reads "Allow Bot Dee to join private chat"; the hint under it says what it uses and that everyone in the chat sees the answers.
7. The details themselves are still never stored or logged. The answer may hint at them, and the new wording says so.

## Legal basis and compliance (not legal advice; counsel to confirm)

- Consent, Art. 6(1)(a), refreshed: new wording, separate flag, off until re-ticked.
- Retention: no new group. BOT DEE turns expire with the room (24 hours after it opens, or scheduled start + 24 hours) by the existing TTL on `expireAt`.
- DSAR: export lists BOT DEE answers the patron asked for; erasure deletes them with the patron's own turns.
- Residency: unchanged. Personal details stay off for EU, UK, EEA, Switzerland and unknown country until `euAiReady`. A typed question goes to the AI provider the same way as any typed message (ADR 0001).
- Content risk: an answer is AI text shown to a group. It is labelled "(AI)", short, names no business, and declines harmful asks.

## In place / waiting on the owner

- In place: the code, the new wording in 11 languages (My Privacy, privacy notice), classification, record of processing, DSAR, tests.
- Waiting: counsel's review of the refreshed consent; the Vertex AI EU endpoint and `euAiReady` (as in ADR 0015).

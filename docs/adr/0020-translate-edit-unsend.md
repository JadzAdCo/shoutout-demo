# ADR 0020 — Edit and unsend your own message in a Translate chat

- **Status:** Proposed (s3.5.031, draft PR).
- **Date:** 17 Dec 2026
- **Owner:** Don Banyong
- **Diagram:** Lucidchart, [Edit and unsend your own Translate message (ADR 0020)](https://lucid.app/lucidchart/42d0a639-0a9b-4fb6-9cef-27f6340d9ac7/edit)
- **Related:** ADR 0001 (Translate) · ADR 0019 (BOT DEE shared answers) · `docs/RECORD-OF-PROCESSING.md` A17 · `functions/translate-functions.js` (`changeTranslateTurn`)

## Context

The owner asked (17 Dec 2026) for edit and unsend in the Translate chat, with a 5 minute limit for edits and 15 minutes for unsends.
Answers to the open design questions: an unsent message must **vanish completely** for everyone, and **mic messages can be edited** too.

## Decision

1. Both actions go through one callable, `changeTranslateTurn` (`edit` or `unsend`). Clients never write turns (the Firestore rules keep `turns` read-only), because an edit must change the words and every translation together.
2. Who and when: only the sender, on their own non-bot message, while the room is open. The **server clock** decides: edit for 5 minutes, unsend for 15. A muted member cannot edit (it creates a new translation) but may still unsend (taking words back).
3. **Edit** sends the new words through the same typed-message translation as sending, then rewrites `transcript`, `translations`, `sourceLanguage` and sets `editedAtMs`. Everyone sees the bubble change in place with "(edited)" in their own language. The new words are not read aloud again. The old words are not kept. Mic messages are edited as text (their transcript); no audio is ever stored.
4. **Unsend** deletes the turn document, and every BOT DEE answer whose `forTurnId` is that turn. No placeholder, no tombstone, no history: the other phones remove the bubble.
5. BOT DEE answers are linked to the question that asked for them by `forTurnId` (set from the sent message's id; validated to letters, digits, `-`, `_`).
6. Data governance: no new personal data, no new collection and no new retention. Every turn still expires with the room (24 hours). Export adds `editedAtMs`; erasure already removes the patron's own turns and the BOT DEE answers they asked for. Soft-delete was rejected: an audit trail of unsent words would conflict with data minimisation.
7. UI (owner): one vertical "⋮" to the right of the sender's own bubble, shown only while the 15 minutes last. One small menu (Edit while 5 minutes last, Unsend). Edit happens inside the bubble with Save and Cancel. No second copy of either command on the page.

## Consequences

- A message already spoken aloud on another phone cannot be taken back from that phone's speaker. The page only changes what is on screen.
- Editing a message that contained "@Bot Dee" does not ask BOT DEE again.
- Needs `[firebase-deploy-translate]` for the new callable.

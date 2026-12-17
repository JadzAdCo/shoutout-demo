# ADR 0015 — BOT DEE may use a patron's public food choices and city in a Translate chat, only with a switch

- **Status:** Accepted (s3.4.074). Decision 5 is replaced by ADR 0019 (s3.5.025): answers are now shown to everyone in the chat. The switch and its rules ship now. The "BOT DEE says:" suggestion shipped in s3.4.097 (`translateBotDeeIdea`, calls `chatContextFor` first).
- **Date:** 14 Dec 2026
- **Owner:** Don Banyong
- **Diagram:** Lucidchart, [BOT DEE chat context: consent gate (ADR 0015)](https://lucid.app/lucidchart/c87f43a2-41a9-4354-aab2-2d5320984ccb/edit)
- **Related:** `docs/RECORD-OF-PROCESSING.md` A14 · ADR 0001 (Translate) · `functions/botdee-chat-context-core.js`

## Context

The owner asked for BOT DEE to help in a Translate chat with food and location ideas, built from public Mingl data, and
only if the patron shares localization data with BOT DEE. Legal basis, an EU AI endpoint, a consent switch and an ADR
were required first (owner replies of 14 Dec 2026).

The data already exists: Mingl has "Food choices" (`foodChoices`) and a city (`city`) on `users/{uid}`, and a patron picks
which datapoints are public in My Privacy (`publicMinglDatapoints`). An earlier note in this project said no food field
existed; that was wrong. Only the BOT DEE consent was missing.

## Decision

1. One boolean on `users/{uid}`: `botDeeChatContext`. Absent or anything other than `true` means off. Default off.
2. It sits in My Privacy under "Public Datapoints for Mingl and Matching", one checkbox, no extra screen.
3. It only widens use to BOT DEE for the patron's own details, and only the datapoints already ticked public. A patron who
   never made a choice shares nothing with BOT DEE (Mingl's own "all public until chosen" default does not apply here).
4. EU, UK, EEA, Switzerland and unknown country stay off until the owner sets `euAiReady` once the AI call runs on a
   Vertex AI EU endpoint. Unknown counts as covered, not free.
5. Nothing new is stored: no copy, no log of the details. Details go to the AI provider only for the one reply and are never
   shown to the other person in the room.
6. Switching it off, or deleting the account, stops use at once. Both delete paths set it to `false`.

## Legal basis and compliance (not legal advice; counsel to confirm)

- Consent, Art. 6(1)(a): explicit, separate, off by default, as easy to withdraw as to give. Food choices can hint at
  religion or health, so use is limited to what the patron made public and chose to share.
- Retention: the switch lives as long as the account. No new patron-data collection, so no new `expireAt` or TTL.
- Chat logs: legal retention of conversation logs follows GRC per market (owner, 14 Dec 2026); nothing is hard-coded here.
- Residency: see decision 4.

## In place / waiting on the owner

- In place: switch and My Privacy checkbox (11 languages), privacy notice line (11 languages), data classification entry,
  records of processing A14, DSAR (export carries the switch with the profile; erasure sets it false), tests.
- In place (s3.4.097): the "BOT DEE ideas" button in the room chat and the `translateBotDeeIdea` callable. It reads `privacySettings/aiRouting.euAiReady` (absent = false), shows the idea to the asking patron only, stores and logs nothing.
- Waiting: the Vertex AI EU endpoint and setting `euAiReady`, and counsel's review of the legal basis.

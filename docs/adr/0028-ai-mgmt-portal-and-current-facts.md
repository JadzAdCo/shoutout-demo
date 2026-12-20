# ADR 0028 — AI Mgmt Portal, Import to FloqR, and Gemini's date and current facts

- **Status:** Proposed (s3.5.055). Builds on ADR 0024 and ADR 0025.
- **Date:** 20 Dec 2026
- **Owner:** Don Banyong

## Context
Master Admin → AI Crawling was one page with six flat tabs and up to four cards each. The owner asked for an AI Mgmt Portal with nested pages of one to three meaningful sections, and for a page that reviews crawled clubs, venues and events, selects them one by one or by group, and imports the normalized data into the FloqR inventory, with past and duplicate events filtered out.

The owner also asked (email, 20 Dec 2026) that Gemini know today's date and that BOT DEE answer facts that changed after Gemini's training (for example who the US president is) from the owner's own content.

## Decision
1. **Portal layout.** Five areas, each with its own pages: Home (Overview), Find (Run & schedule, Add data), Review & import (Review queue, Import to FloqR, Club Admin handoff), Rules (Scoring & publishing, Past events & Gemini), Insights (Collected data, Contacts & listings). Every page holds one to three cards. Old page keys (`overview`, `review`, `run`, `rules`, `import`, `insights`) still open the matching page.
2. **Import to FloqR.** Lists open queue rows (`pendingReview`, `needsResearch`) with what each becomes in FloqR (venue-local date and time, club link, address, phone). Rows are ticked one by one, by group (city, venue, type, date) or with Select all ready. Import calls the same `publishDiscoveryRecord` as Publish, so the publishing rule, the live-club protection and the past-event block still apply.
3. **Past events** are never offered: an event is past when it has ended (floqr-event-lifecycle.js), so tonight's party stays importable after it starts. The client stamp now uses the same rule.
4. **Duplicates.** An event is a duplicate when FloqR already has one on the same local day at the same venue with the same name, or the crawl found the same night twice (the most complete row is kept). `findDuplicates` (browser and server) no longer matches two events on different days, so a weekly night is not a duplicate of last week's. A club already live can be ticked on purpose; import then only fills its empty fields.
5. **Date for Gemini.** `botdee-current-facts-core.js clockLine()` puts the server date and time into the system instruction of BOT DEE chat, BOT DEE voice, BOT DEE web answers, the crawl page extractor and the AI Discovery JSON helper.
6. **Current facts.** `botDeeKnowledge/BOT-DEE_currentFacts {facts[]}` holds short owner-checked facts. BOT DEE answers from them instead of memory. Built-in default: the US president. Edited in Master Admin → Features Mgmt → BOT DEE → Knowledge → Current facts (SOS2FA + reason, audit log line), used within 5 minutes.

## Data governance
- **New stored data:** `botDeeKnowledge/BOT-DEE_currentFacts` holds product copy only, plus the saving Master Admin's uid and email for the audit trail, like the founder bio. No patron data. Functions-only (rules deny client read and write). No TTL: it is configuration, kept until edited.
- **Sent to Gemini:** the date and the facts list, in the system instruction. No patron data is added.
- **Import to FloqR** writes the same fields Publish already writes to `clubLocations` and `events`. Nothing new is stored.
- **Waiting on the owner:** the Vertex AI EU endpoint before public launch (ADR 0001 D6) applies here as it does to every Gemini call.

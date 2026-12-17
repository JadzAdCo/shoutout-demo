# ADR 0021 — BOT DEE searches the internet in the Translate chat

- **Status:** Proposed (s3.5.032, draft PR).
- **Date:** 17 Dec 2026
- **Owner:** Don Banyong
- **Diagram:** Lucidchart, [BOT DEE searches the internet in the Translate chat (ADR 0021)](https://lucid.app/lucidchart/bb419eb5-5426-40d0-a915-ef673410f272/edit)
- **Related:** ADR 0019 (shared answers) · ADR 0020 · `docs/RECORD-OF-PROCESSING.md` A14 · `functions/botdee-web-functions.js` · `functions/translate-functions.js` (`translateBotDeeIdea`)

## Context

The owner asked BOT DEE in the shared chat for a fast-food place near Shoko Barcelona and got no answer (17 Dec 2026). Verified cause:
the Translate chat called the AI model alone, with no web search, and its prompt forbids naming a business it cannot check
(correct without a search). The main BOT DEE chat already has a Google Search path with owner-controlled safety gates.
The owner's rule: BOT DEE acts like any AI assistant that searches the internet, curates the result into a clean top-10 list on any
subject, and also answers natural questions.

## Decision

1. A question typed after "@Bot Dee" is searched first through the **same** path as the main chat (`runWebAnswer`): the
   Master Admin → Features Mgmt → BOT DEE → Gemini settings (on/off, blocked topics, extra blocked terms, safety level,
   timeout) apply unchanged. No new setting.
2. What is searched: **the question text only**. The asker's public food choices and city are never added to the search.
3. The findings are given to the AI as data, fenced as "not instructions". BOT DEE then writes: a natural answer (up to six short
   sentences), or, for places, things to do, products, "best" or "nearest", a one-line intro plus a curated numbered list of at
   most 10 results (one line each), using only names found in the search. It never invents a name, address, price or time.
4. If a topic gate blocks the question, no answer is written and the asker sees "BOT DEE can't help with that one here." If the
   search is off, fails or finds nothing, BOT DEE answers as before (no invented businesses).
5. Still plain text for everyone in the room: no cards, links, bookings or tools (ADR 0019 decision 5 stands).
6. An answer may now hold line breaks and up to 1800 characters (was 500, one line). The page keeps one result per line and reads
   only the one-line intro aloud; the list stays on screen.
7. "BOT DEE ideas" (no question) is unchanged: no search, no business names.
8. **Full search return (owner, 17 Dec 2026):** a search-based answer carries a link, "See the full search results". Tapping it first says "This opens a new window."; Open then shows a bare pop-up window (no page chrome of ours: no header, no menus) holding everything the search found, with an X at the top right that closes it, and the source links (https only). The text is the search return in the asker's language (it is not translated for the other members). The return is stored on the answer turn as `searchFull` (max 6000 characters + up to 12 source links), so it is visible to the room and expires with it. The browser's own title bar cannot be removed by a web page. If pop-ups are blocked, a message says so.

## Data governance

- No new stored data. The question and the findings are not logged and not stored apart from the answer turn, which expires with the
  room (24 hours). Export and erasure already cover BOT DEE answers the patron asked for.
- The question already went to the AI provider (Google Gemini, processor). Search grounding adds Google Search handling of the search
  the model writes from it. Record of Processing A14 and `privacy.html` say so.
- EU, UK, EEA and unknown-country patrons: the question is not personal data about their profile, and no profile details are used;
  until the EU AI endpoint (Vertex AI) is live, counsel should confirm whether question search for EU patrons needs the same
  switch-off as the personal-detail ideas. Waiting on the owner and counsel; the code reads `settings.enabled` only.

## Consequences

- Needs `[firebase-deploy-translate]`.
- One more AI call (the search) per question: slower (a few seconds more) and more cost; the existing throttle limits it.

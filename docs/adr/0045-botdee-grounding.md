# ADR 0045 — BOT DEE grounding: the patron's clock, owner facts on every answering path, no unsourced web answers

- **Status:** Proposed (s3.6.023). Builds on ADR 0028 (date and current facts).
- **Date:** 27 Dec 2026
- **Owner:** Don Banyong

## Context
A review on 27 Dec 2026 found six ways BOT DEE could state something stale or unsupported: the clock was UTC only; the owner's current facts reached the main chat but not the Google Search answer path; a failed read of the facts silently dropped BOT DEE to the single built-in fact for five minutes; facts had no "last checked" date; a web answer with no sources was still shown as a web answer; and the main prompt had no general rule that venue hours, prices and dates come only from a tool.

## Decision
1. **Patron's clock.** The browser sends `localNow {date, time, zone}` with each BOT DEE turn. The server accepts it only if the shape, the calendar day, the time zone name and the distance from the server clock are plausible (`readLocalNow`). It is added to the prompt next to the UTC line. It is never stored and never logged.
2. **Facts on the web path.** The Google Search answer prompt gets the same clock and the owner's facts, and a fact wins over a search result that disagrees (`webGroundingInstruction`). Voice already sends facts questions to the main chat through `ask_botdee`, so it is unchanged.
3. **Last good facts.** `botdee-current-facts-store.js`: 5-minute cache on success; on a failed read the last good list is kept and the read is retried after 30 seconds. One shared copy serves the main chat and the web path; an owner's save clears it.
4. **Checked date.** The prompt says when the owner last saved the list. Past 90 days it tells BOT DEE to flag anything that can change as possibly out of date.
5. **No unsourced web answers.** A web answer with no sources is treated as "nothing found", not shown as a web answer.
6. **Venue facts rule.** The main prompt says hours, covers, prices, event dates and times, dress code and availability come only from a tool result in the same turn or a visible card, and never from another city.
7. **Question set.** `docs/botdee-grounding-questions.json` (23 questions) and `scripts/botdee-grounding-eval.js` run the prompt rules against Gemini with a fixed clock. Run before a BOT DEE deploy. Web questions are marked manual.

## Data governance
- **New stored data:** none. The patron's date, time and time zone name are sent to Gemini inside the prompt for that turn only (not stored, not logged, no account link).
- **Purpose and minimisation:** only what "today" and "tonight" need; the time zone is a region name, not a location.
- **Record of processing, privacy page, DSAR, retention:** unchanged, since nothing is stored. The existing Gemini row already covers BOT DEE prompts; EU patrons still wait on the Vertex AI EU endpoint (ADR 0001 D6).
- **Waiting on the owner:** the Lucidchart diagram for this feature (the Claude session had no Lucid editing in this run); a per-fact "as of" date in the Master Admin editor (the list-level date is in place).

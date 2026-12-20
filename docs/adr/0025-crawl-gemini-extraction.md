# ADR 0025 — AI Crawling: Gemini 3.8 Flash reads venue pages (structured output, page-checked)

- **Status:** Proposed (s3.5.048). Builds on ADR 0024.
- **Date:** 17 Dec 2026
- **Owner:** Don Banyong

## Context
Contacts, social handles, DJs and promoters were found with regex only. The regex DJ and promoter hints are noisy (for example "With Friends"). The review card's "Fill missing with Gemini" button called a regex extractor that never ran, because its callable used the old `(data, context)` signature under firebase-functions 6 and always answered "Sign in required".

## Decision
1. **Pre-cleaning** (`discovery-html-clean.js`): strip script, style, svg, noscript, iframe, head and cookie banners, convert to Markdown with Turndown so links survive, make links absolute, and cap at 12k characters per page and 30k per venue (keeping the header and footer).
2. **Structured output** (`discovery-gemini-extract.js`): `gemini-3.8-flash` (override: `FLOQR_CRAWL_GEMINI_MODEL`), `responseJsonSchema` covering emails, phoneNumbers, socialHandles, artistsOrDjs, promoters and confidenceScore, with `temperature` 0 and thinking LOW.
3. **Never invent:** every value must quote its evidence. The code drops any email, phone, handle or name it cannot find in the page, and drops "TBA" or "Resident DJs".
4. **Merge:** Gemini fills blank contacts and replaces aggregator emails. Verified DJ and promoter names replace the regex hints. Contacts already found are kept. The result then goes through the ADR 0024 normalization gate. Gemini's own confidence is stored as `geminiConfidence` and never feeds the 0.92 auto-publish score.
5. **Switch:** Master Admin → AI Crawling → Rules → "Gemini reads venue pages" is on by default since s3.5.053 (owner rule, 20 Dec 2026: features ship on), capped at 40 venues per run. An explicit "off" saved in Rules still turns it off. "Fill missing with Gemini" and Import → Extract details always use it, for Master Admin only.
6. **Monitoring:** calls are metered as `discoveryCrawl` in Cloud Usage. The first failure in a run is written to `geminiApiAccessLogs`. On any failure the regex result is kept.

## Data governance
- **Data sent to Gemini:** the text of a venue's own public web pages (business contact details and line-ups). No patron data.
- **Record of Processing:** the existing row "Google Gemini (API key) | Translate, BOT DEE, discovery | Not limited to the EU" already covers this. The planned move to the Vertex AI EU endpoint before public launch (ADR 0001 D6) applies here too.
- **Stored:** `geminiExtraction` (model, time, fields filled, confidence, count of dropped values) and `geminiConfidence` are kept on the queue row under its existing retention. No prompt or page text is stored.

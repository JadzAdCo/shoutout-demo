# ADR 0011 — BOT DEE learns about FloqMedia, Jadz Holdings and SPAAVS from their websites

- **Status:** Accepted (Release 3).
- **Date:** 13 Dec 2026
- **Owner:** Don Banyong
- **Diagram:** Lucidchart, [BOT DEE company knowledge from websites (ADR 0011)](https://lucid.app/lucidchart/57414a91-b316-4d5b-970d-128c1474039a/edit) (owner's Lucid account). The Mermaid source under "Data flow" is the same diagram; update both together.
- **Related:** ADR 0007 (knowledge workflow) · `docs/RECORD-OF-PROCESSING.md` A12 · `docs/FEATURE-WIRING.md` → BOT DEE company knowledge · `.cursor/rules/data-governance-retention.mdc`

## Context

The owner asked (13 Dec 2026) for BOT DEE to learn about FloqMedia and Jadz Holdings from their websites, refreshed weekly, with his approval before BOT DEE uses it. The same day he added SPAAVS (spaavs.com). All three companies belong to Jadz Holdings.

Until now BOT DEE had no approved text about these companies, so a question such as "who owns FloqR?" or "what is SPAAVS?" either fell to the founder bio or to Gemini's general knowledge, which can be wrong.

## Decisions

### D1. Three new knowledge documents on the Release 2 A workflow
- `floqmediaAbout`, `jadzAbout`, `spaavsAbout` in `botDeeKnowledge` (`FloqMedia_about`, `JadzHoldings_about`, `SPAAVS_about`).
- Each has a built-in English text written only from facts on its site (read 13 Dec 2026), used until the owner approves a version.
- They go through the same steps as the other documents: English original → Gemini correction → 11 languages → owner approval. Patrons only ever hear the **approved snapshot** or the built-in text.

### D2. Weekly refresh, plus a button and a webhook
- **Weekly:** `refreshBotDeeCompanyKnowledgeWeekly`, Mondays 09:00 New York time.
- **Button:** Master Admin → Features Mgmt → BOT DEE → Knowledge → "Refresh from websites now" (SOS2FA + reason).
- **Webhook:** `botDeeCompanyKnowledgeWebhook`, POST with header `X-Floqr-Webhook-Key`, so a site's CMS can trigger a run after publishing. The key is made in the same Knowledge panel, shown once, and stored only as a SHA-256 hash in Firestore (no new Secret Manager secret, so the deploy can't break on a missing secret). At most one webhook run every 10 minutes.

### D3. How a run reads a site
- Three pages per site (home, about, one more), with the user agent `FloqR-BOTDEE-KnowledgeBot/1.0` and robots.txt honoured.
- HTML is reduced to text (scripts, styles, navigation, headers and forms removed), 6,000 characters per page.
- If the text hash is unchanged since the last run, nothing else happens (no Gemini call).
- If a site can't be read (down, or text too short because it only renders in the browser), the run reports "unreadable" and BOT DEE keeps the current text.

### D4. Gemini summary, then the owner decides
- Gemini writes a 3–5 sentence factual summary (JSON), told to use only facts from the text and to leave out people's names, phone numbers, emails and street addresses.
- The summary becomes the new English original, is corrected and translated, and the document shows "awaiting approval". The approved snapshot is **never** touched by a run.
- Approval email: a Master Admin can tick "Email me when new text waits for approval". The address is that admin's own sign-in email, taken from their sign-in token, never typed in or hard-coded. Unticking deletes it.

### D5. Answering
- `classifyAsk` recognises the three companies (11-language base question words plus the names, "floqmedia.com", "Smart Parking & Autonomous Vehicle Services", and "who owns / runs / is behind FloqR"). "Who created FloqR?" still goes to the founder bio.
- Voice: the Gemini Live instruction routes questions about these companies to `ask_botdee`.

## Data governance
- **What is stored:** public business copy (not personal data); the page addresses and a hash of the page text (not the text itself); the opted-in admin's email (staff data); the webhook key hash.
- **Retention:** company texts are replaced on each approved refresh; the notify email is deleted when unticked; the key hash is replaced on rotation. No TTL needed: no patron data, and nothing accumulates (one document per company plus one status document).
- **Access:** `botDeeKnowledge` is Functions-only (`firestore.rules`, unchanged). Admin callables need Master Admin, SOS2FA and a reason.
- **EU:** no patron data is processed, so no EU-residency step is needed for this feature.
- **privacy.html:** unchanged, because no patron data is involved. The record of processing (A12) covers the staff email.
- **DSAR:** not applicable to patrons. A staff member's email is removed by unticking the box or on request.

## Consequences
- BOT DEE answers about the three companies from approved text, in 11 languages.
- New site copy reaches patrons only after the owner approves it, at most a week late (or at once with the button or webhook).
- If a site moves to browser-only rendering, the job reports "unreadable"; the owner can still edit the English original by hand.

## Data flow

```mermaid
flowchart TD
  Sched["Weekly job\nMondays 09:00 New York"] --> Run
  Btn["Master Admin → Features Mgmt → BOT DEE → Knowledge\nRefresh from websites now\nSOS2FA + reason"] --> Run
  Hook["Webhook POST\nX-Floqr-Webhook-Key\nhash checked, 10-min gap"] --> Run
  Run["runRefresh"] --> Read["Read 3 pages per site\nrobots.txt honoured\nfloqmedia.com · jadzholdings.com · spaavs.com"]
  Read --> Same{"Text hash\nchanged?"}
  Same -->|No| Skip["Unchanged\nno Gemini call"]
  Same -->|Unreadable| Keep["Keep current text"]
  Same -->|Yes| Sum["Gemini summary\nfacts only, no names,\nphones, emails, addresses"]
  Sum --> Proc["Correct + translate\n11 languages"]
  Proc --> Doc[("botDeeKnowledge\nFloqMedia_about · JadzHoldings_about · SPAAVS_about\nawaiting approval\npublic copy, no patron data")]
  Proc --> Mail["Approval email\nto the opted-in admin's own sign-in email"]
  Doc --> Approve["Owner approves\nMaster Admin → Features Mgmt → BOT DEE → Knowledge"]
  Approve --> Snap["Approved snapshot"]
  Snap --> Answer["BOT DEE answers\nchat + voice"]
  Patron["Patron: what is SPAAVS?"] --> Answer
```

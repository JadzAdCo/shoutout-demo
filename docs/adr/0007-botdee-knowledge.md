# ADR 0007 — BOT DEE knowledge: About, features, What's New and founder music

- **Status:** Accepted (s3.4.044, Release 2 A).
- **Date:** 11 Dec 2026
- **Owner:** Don Banyong
- **Diagram:** Lucidchart, [BOT DEE knowledge — approval flow and What's New log (ADR 0007)](https://lucid.app/lucidchart/31e66d41-9ace-4d27-9ab7-4f33e9b7086f/edit) (owner's Lucid account). The Mermaid source under "Data flow" is the same diagram; update both together.
- **Related:** `docs/FEATURE-WIRING.md` → BOT DEE knowledge · `docs/RECORD-OF-PROCESSING.md` A4 · `.cursor/rules/data-governance-retention.mdc` · ADR 0001 (governance pattern)

## Context

Patrons ask BOT DEE "tell me about yourself", "what can you do", "what can FloqR do", "what's new" and "what music do you like". Until now these were answered by Gemini improvising or by the Features SMARTview cards. The owner asked (11 Dec 2026) for:

- owner-written English copy, corrected for grammar and spelling by Gemini, translated into all 11 languages, and **approved by the owner** before any patron sees it (`aboutBOTDEE_en` … `aboutBOTDEE_ar`, `Features_en` … `Features_ar`);
- every feature listed with a simple name, how it helps patrons, the date it was implemented and its phase (Testing, Beta, Live);
- What's New showing only what was added since **that patron last asked** (`waslastlyRequested`);
- BOT DEE's music taste taken from the founder's own publicly shared profile, falling back to the Founder's Bio when there is no single match.

## Decisions

### D1. Three knowledge documents, owner-approved, no patron data
`botDeeKnowledge/BOT-DEE_about`, `BOT-DEE_features`, `FloqR_features`. Each holds `source_en` (the owner's original), the 11 language fields, `processedHash`, `approvedHash`, revision, and who changed or approved it and why. Approving copies the 11 language fields into an `approved` snapshot. BOT DEE reads only that snapshot, so a later edit or re-translation stays invisible until it is approved, and patrons keep the last approved copy in every language meanwhile. Until the first approval he uses built-in English written for this purpose. These documents hold product copy only.

### D2. Gemini corrects, then translates; dates and phases never come from the model
One correction call, then 10 translation calls in parallel (`gemini-3.6-flash` via the existing help-text REST path, logged in `geminiApiAccessLogs`). Brand and person names are protected in every prompt. Dates and phases are always copied from the English source. A failed language is listed as missing; the owner can rerun or write it by hand.

### D3. Changes need Master Admin, SOS2FA and a reason
The page is **Master Admin → Features Mgmt → BOT DEE → Knowledge** (next to Pronunciation; all BOT DEE administration lives under Features Mgmt → BOT DEE, owner rule Dec 13 2026).
`processBotDeeKnowledge`, `saveBotDeeKnowledgeTranslation` and `approveBotDeeKnowledge` follow the founder-bio pattern. Firestore rules deny all client access to `botDeeKnowledge`.

### D4. What's New log — the only personal data in this feature
`botDeeWhatsNewSeen/{uid}` = `{waslastlyRequested: {botdee|floqr: {askedAtMs, answeredAtMs}}, expireAt}`.
- **Purpose:** show only features implemented after the last answered ask.
- **Minimal:** two timestamps per subject. No question text, no IP.
- **Retention:** `expireAt` = 12 months after the last ask; Firestore TTL policy on `botDeeWhatsNewSeen`, switched on by the owner with Master Admin's "Turn on automatic deletion" (or the command in `docs/wiki/Data-Retention-Setup.md`).
- **Access:** Functions-only (rules + `rules-tests/firestore-botdee-knowledge.test.js`).
- **Rights:** export and erasure in `functions/botdee-privacy.js`, wired into both deletion paths and the export in `privacy-dsar-functions.js`. A failed erase keeps the deletion ticket pending, so Master Admin re-runs it.
- **Residency:** no AI call on this data. It moves to EU Firestore with the rest of the patron record before public launch.
- **Notice:** `pg.privacy.botDeeWhatsNew` in `privacy.html`, 11 languages.

### D5. Testing features stay private
Items in phase Testing are never shown to patrons in features or What's New.

### D6. Founder music from his public profile
BOT DEE finds the founder's own account from his sign-in email (`FLOQR_FOUNDER_EMAIL`, default the owner's Master Admin address), then runs the existing `lookupPublicProfiles` for "Don Banyong" / "Donald Banyong" and uses a result only if it is that account. Sharing toggles apply, so he only says what the founder shares publicly. Anyone else using the same display name is ignored. Account not found, profile not public, or no music shared → the music line from the Founder's Bio. No handle field, nothing stored.

### D7. Voice
On a voice call the same answers are spoken as a short list of names (55-word cap), and the live voice model is told to route these questions to BOT DEE rather than invent features.

## Data flow

```mermaid
flowchart LR
  Owner["Owner in Master Admin\n(SOS2FA + reason)"] -->|English original| Proc["processBotDeeKnowledge"]
  Proc -->|1 correction + 10 translations| Gemini["Gemini 3.6 Flash"]
  Gemini --> Proc
  Proc -->|source_en + 11 languages\nprocessedHash| KDoc[("botDeeKnowledge\nAbout / BOT DEE features / FloqR features\nproduct copy, no patron data")]
  Owner -->|edit a language| Edit["saveBotDeeKnowledgeTranslation"] --> KDoc
  Owner -->|approve| Appr["approveBotDeeKnowledge\nsnapshot all 11 languages"] --> KDoc
  Patron["Patron: what's new? / what can you do? / about you / your music?"] --> Bot["executeBotSession"]
  KDoc -->|approved snapshot only\nelse built-in English| Bot
  Bot <-->|last answered ask\nwrite askedAtMs + answeredAtMs| Seen[("botDeeWhatsNewSeen/uid\nexpireAt 12 months, TTL")]
  Bot -->|name lookup, his own account only| Profile["Founder's public profile\n(shared music only)"]
  Bot -->|not his account / nothing shared| Bio["Founder's Bio"]
  Seen -->|export / erase| DSAR["My Privacy DSAR\nbotdee-privacy.js"]
```

## Consequences

- Patrons only ever see owner-approved text; Gemini never publishes on its own.
- The Features SMARTview cards still appear under features and What's New answers.
- Phases and dates in the built-in lists are taken from the release history and are for the owner to confirm in Master Admin.

## Open items

- Owner: switch on automatic deletion for `botDeeWhatsNewSeen` (Master Admin → Legal & Retention → Turn on automatic deletion).
- Owner: run Correct and translate, check, and approve each of the three documents.
- Before public launch: EU Firestore for EU patrons (shared with ADR 0001 D6).

## Update s3.4.075 — BOT DEE knows Translate

Owner report (14 Dec 2026): asked about Translate, BOT DEE said he knew nothing. Cause: Translate was built without a help-repository entry, a search intent or a feature description beyond one line. Fix: two patron help entries (`help-translate-overview`, `help-translate-phone-to-phone`, 10 languages) in `botdee-help-repository.js` and `floqr-i18n-help.js`, a `translate` product intent in `intent-search.js`, and a fuller Translate row (phase Beta) in the built-in FloqR feature list. Once the owner has approved a FloqR features document in Master Admin → Features Mgmt → BOT DEE → Knowledge, BOT DEE uses that approved copy instead of the built-in list, so the owner needs to refresh and approve it to pick up the new Translate line. Rule going forward: a new patron feature is not done until BOT DEE can answer about it (`.cursor/rules/botdee-help-repository.mdc`).

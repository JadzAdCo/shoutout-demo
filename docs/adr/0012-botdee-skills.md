# ADR 0012 — BOT DEE Skills, Phase 1: approved knowledge, house skills first

- **Status:** Accepted (Phase 1).
- **Date:** 14 Dec 2026
- **Owner:** Don Banyong
- **Diagram:** Lucidchart, [BOT DEE Skills, Phase 1 (ADR 0012)](https://lucid.app/lucidchart/1665e974-ca67-4747-997a-8a4f33dcc518/edit) (owner's Lucid account). The Mermaid source under "Data flow" is the same diagram; update both together.
- **Supersedes:** Release 3 / PR #280 (company knowledge as three fixed documents), closed unmerged.
- **Related:** ADR 0007 (knowledge workflow) · `docs/RECORD-OF-PROCESSING.md` A12 · `docs/FEATURE-WIRING.md` → BOT DEE Skills · strategy doc "FloqR digital personalities: strategy" (Dec 14 2026) · `.cursor/rules/data-governance-retention.mdc`

## Context

On 13 Dec 2026 the owner asked for BOT DEE to learn about FloqMedia and Jadz Holdings (then SPAAVS) from their websites, refreshed weekly, with his approval before use. The same day he asked for this to be a paid product: third-party companies and patrons buy a skill so BOT DEE can answer about a service the venue's FloqR page doesn't cover (an after-party, late food, phone-charger rental), with administration in Master Admin and submission from the patron's management page.

The owner chose to rebuild Release 3 as that product and to ship it in phases. Phase 1 is the engine and the approval screen, with FloqR's own companies as the first "house" skills. Phase 2 adds selling (patron portal, Stripe, usage limits), Phase 3 location and hours, later file sources and live feeds.

## Decisions

### D1. A skill is approved knowledge with its own keywords
- `botDeeSkills/{id}`: name, kind (`house` or `partner`), the words patrons use to ask about it, a source (typed text, or a website with up to 3 pages), the 11-language text, and the approved snapshot.
- House skills (FloqMedia, Jadz Holdings, SPAAVS) are built in with text from each site (read 13 Dec 2026) and stay live with that text until a Master Admin approves a version. They can be paused, not deleted.
- BOT DEE answers when a question contains one of a skill's keywords as whole words; the longest match wins. "Who created FloqR?" stays with the founder bio.

### D2. Nothing reaches patrons without approval
- **Read and translate:** Gemini summarizes a website (or takes the typed text), corrects it, and translates it into the other 10 languages. The result is a pending version.
- **Approve and push live** freezes it as the approved snapshot. BOT DEE only ever says the snapshot, in the patron's language or English. Later edits and weekly refreshes stay invisible until approved again.
- Partner skills are introduced as "Partner info from {name}:" in the patron's language, so paid content never sounds like FloqR's own word (owner default, 13 Dec 2026).

### D3. A character cap per skill
- Default 1,500 characters of approved English, adjustable between 300 and 4,000 under Settings. Gemini is asked to fit it, the admin page counts characters, and approval is refused over the cap. Translations may run up to 25% longer.

### D4. Weekly refresh, a webhook and a button
- `refreshBotDeeSkillsWeekly` re-reads every website skill on Mondays at 09:00 New York time; unchanged sites cost no Gemini call. The webhook does the same on demand (key made in Settings, stored only as a hash, runs at least 10 minutes apart). "Read and translate" does it for one skill.
- Website safety: https only, no IP addresses, ports or internal names, DNS must resolve to public addresses, redirects must stay public, robots.txt honoured, own user agent, 10-second timeout, 400 KB per page.
- Approval email to the Master Admin who ticked "Email me when new text waits", using their own sign-in email.

### D5. Real usage for the cost model
- Each answer increments a per-skill, per-month counter split into chat and voice (`botDeeSkillUsage`, TTL 25 months). These replace the estimates in the skills cost model before Phase 2 prices are set.

## Data governance
- **Stored:** public business copy (not personal data); page addresses and a hash of page text (not the text); monthly answer counts with no patron identifier; the opted-in admin's email (staff data); the webhook key hash.
- **Retention:** skill text while the skill exists; deleting a non-house skill deletes its counts; counts expire after 25 months (TTL on `expireAt`, added to Master Admin → Legal & Retention); notify email deleted when unticked; key hash replaced on rotation.
- **Access:** all three collections Functions-only in `firestore.rules`; admin callables need Master Admin, SOS2FA and a reason, and each change is logged.
- **EU:** no patron data in Phase 1. Phase 2 (patron submissions and payments) brings the privacy notice, DSAR and EU processing work.
- **privacy.html / DSAR:** unchanged in Phase 1, because no patron data is involved.

## Consequences
- BOT DEE answers about FloqMedia, Jadz Holdings and SPAAVS now, and the owner can add skills by hand before Phase 2 opens them to buyers.
- Release 3's company documents are not added to the Knowledge page; skills have their own page.
- If a website only shows its text in a browser, the run reports it unreadable and a typed-text skill is the fallback.

## Data flow

```mermaid
flowchart TD
  Admin["Master Admin → Features Mgmt → BOT DEE → Skills\nSOS2FA + reason"] -->|Save| Skill[("botDeeSkills\nname, keywords, source\npublic copy, no patron data")]
  Admin -->|Read and translate| Proc["Read website or typed text\nGemini: summarize within cap,\ncorrect, translate 11 languages"]
  Weekly["Weekly job\nMondays 09:00 New York"] --> Proc
  Hook["Webhook POST\nkey hash checked, 10-min gap"] --> Proc
  Proc -->|pending version| Skill
  Proc --> Mail["Approval email\nto the opted-in admin's own email"]
  Admin -->|Approve and push live| Snap["Approved snapshot\nunder the character cap"]
  Snap --> Skill
  Patron["Patron: what is SPAAVS?"] --> Match["Keyword match\nlive skills only"]
  Skill --> Match
  Match --> Answer["BOT DEE answers\napproved text; partner skills labelled"]
  Answer --> Usage[("botDeeSkillUsage\nchat and voice counts\nTTL 25 months")]
```

## Update s3.5.036: dialect lexicon skills (West African Pidgin), 17 Dec 2026

- **What the audit found.** A skill (`botDeeSkills/{id}`) is approved text. It is chosen by keyword (`matchSkill`) and said back as the approved snapshot (`skillReply`); it is never placed in Gemini's `systemInstruction`. The founder bio (`botDeeKnowledge/BOT-DEE_whoamI`) is the part that is: `whoamiInstruction` in the main chat (`bot-dee-functions.js`) and in the Translate chat grounding (`botdee-translate-grounding.js`).
- **New skill type.** `skillType: "dialect_lexicon"` on the same collection, same page, same Save, Approve, Pause and audit trail. Fields: `lexicon.languageCode` (`pcm`), `lexicon.region` (`general | nigeria | cameroon`) and `lexicon.entries[]` (`term`, `meaning`, `entryType` word/phrase/greeting, `region`, `aliases[]`, `direction` both/to_pidgin/from_pidgin, `contextNote`). Text and website skills are unchanged and have no `skillType`.
- **Approval.** The table is approved as it is (`approved.lexicon` plus a hash). It is never read, summarized or translated by Gemini, so there is no Process step and no 11-language text. Edits stay invisible until approved again.
- **House skill.** `house_skill_west_african_pidgin` ("West African Pidgin (Naija & Kamtok)", 17 terms) is built in and live, and `seedHouseLexicons` writes it once (create-if-absent, never overwrites) when Master Admin → Features Mgmt → BOT DEE → Skills first loads.
- **Compiler.** `botdee-context-core.js` merges, in order: founder bio, the approved skill the question is about, then the compiled lexicon (`compileLexicon`): longest phrase first, `[NG]` and `[CM]` markers, aliases as "also heard as", greeting rules for voice and text, capped at 6000 characters. The main chat adds the lexicon after the founder bio; the Translate chat adds it to BOT DEE's grounding and to the interpreter prompts when Pidgin is spoken or heard.
- **Editor.** The existing Skills page gets a "Dialect lexicon (table of terms)" source and a table (Term, Meaning, Type, Region, Direction, Aliases, Context note). One Add term button; each row has its own remove. For a lexicon the keyword, text, website, translation and Read and translate controls are hidden.
- **Data governance.** No new collection, field category, processor, region or retention period. The lexicon is public linguistic content with no patron data. Same Gemini path as every other language (EU endpoint rule, ADR 0001 D6). The data-flow diagram is unchanged.
- **Open.** Native-speaker check of the seed terms, especially the Kamtok entries and the "Ohh-ga" and "Damm-eh" spellings (owner).

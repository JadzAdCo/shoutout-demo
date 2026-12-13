# ADR 0008 — BOT DEE patron feedback and Gen Z / Gen Alpha style

- **Status:** Accepted (s3.4.045, Release 2 B).
- **Date:** 12 Dec 2026
- **Owner:** Don Banyong
- **Diagram:** Lucidchart, [BOT DEE feedback and style (ADR 0008)](https://lucid.app/lucidchart/1430465f-368b-4611-9e2a-8eaf0692bb87/edit) (owner's Lucid account). The Mermaid source under "Data flow" is the same diagram; update both together.
- **Related:** ADR 0007 (BOT DEE knowledge) · `docs/RECORD-OF-PROCESSING.md` A10 · `docs/FEATURE-WIRING.md` → BOT DEE feedback and style · `.cursor/rules/data-governance-retention.mdc`

## Context

The owner asked (11 Dec 2026) for two things:

- Patrons can give feedback to BOT DEE. He reads it back, then sends it to **feedback@floqmedia.com** and keeps a copy under the data-governance rules.
- BOT DEE understands Gen Z and Gen Alpha slang (about 200 English phrases plus native slang in each language), detects when to use it, and mirrors each person's style. Owner: "just monitor how the individual speaks"; "It is OK for BOT DEE to speak or understand these things when ask… he needs to understand how to use them".

## Decisions

### D1. Feedback is read back and sent only on "yes"
"I have feedback" (11 languages) → BOT DEE asks for it, or takes it from the same message ("feedback: the map is slow") → reads it back word for word → "yes" sends, "no" cancels. Anything else while he waits drops the draft and the chat carries on. A send failure keeps the draft so "yes" can be retried, and BOT DEE never says it was sent unless it was. Voice calls go through the same path (`ask_botdee`).

### D2. The email carries the words, not the identity
To feedback@floqmedia.com from `login@floqr.com` (the allowed sender until floqr.app mail is verified): the words, language, chat or voice, the patron's uid, the app version and the time. No name, email or phone. The mail log keeps no body (`redactBody`).

### D3. Governed copy — `botDeePatronFeedback`
- `{autoId}`: uid, words, language, channel, app version, time, mail log id. Purpose: follow-up and an audit of what was sent. Kept **12 months after sending**.
- `state_{uid}`: the open draft and today's send count. Kept **1 hour** after the last change, or to the end of the day once something was sent (so the daily limit holds).
- Retention via `expireAt` and the Firestore TTL policy. `botDeePatronFeedback` is in `TTL_GROUPS`, so Master Admin's "Turn on automatic deletion" covers it.
- Functions-only rules, tested. DSAR export and erasure in `functions/botdee-privacy.js`, wired into both deletion paths. A failed erase keeps the deletion ticket pending.
- Erasure cannot recall an email already delivered to the feedback mailbox. That email carries only the uid, and the privacy notice says so.
- No AI call on feedback text.

### D4. Limits
5 sends per patron per day; 2,000 characters.

### D5. Style is read live and never stored
`functions/botdee-style-core.js` holds the phrase packs: 200 English entries, plus 15–28 per other language. Each turn, BOT DEE looks at the current message and the patron's last 6 messages in this conversation:
- Every slang word found is explained to Gemini, so he understands it.
- Everyday words ("fire", "bet") count half, and crude words count zero. A score of 1.5 means "mirror lightly"; 3 means "mirror their style".
- The voice model gets a standing line to mirror slang lightly.
- Nothing about how a patron talks is written anywhere. This is not profiling.

### D6. Three kinds of words
- Normal: BOT DEE may use them when mirroring.
- **Echo only** (e.g. "tweaking", "boludo", "chapado"): used only after the patron did, and only in the harmless sense. Never about drugs.
- **Understand only** (e.g. crude body comments, words used to mock groups, "unalive"): explained plainly if asked, never said.

He never mocks how anyone talks, and drops slang for safety, money, legal or privacy answers.

## Data flow

```mermaid
flowchart LR
  Patron["Patron: I have feedback… / yes / no"] --> Bot["executeBotSession\n(feedback branch)"]
  Bot <-->|open draft, today's count\nexpireAt 1 h or end of day| State[("botDeePatronFeedback/state_uid")]
  Bot -->|read back, wait for yes| Patron
  Bot -->|yes: words, language, uid, version| Mail["SendGrid → feedback@floqmedia.com\nmail log keeps no body"]
  Bot -->|copy, expireAt 12 months| Copy[("botDeePatronFeedback/id")]
  Copy -->|export / erase| DSAR["My Privacy DSAR\nbotdee-privacy.js"]
  State -->|export / erase| DSAR
  Talk["Patron's current message +\nlast 6 messages in this chat"] --> Style["botdee-style-core\nphrase packs, 11 languages"]
  Style -->|glossary + mirror level\nnothing stored| Gemini["Gemini system instruction"]
```

## Consequences

- The team gets feedback in its own words without patron contact details; to reply, staff look up the uid in Master Admin.
- Slang support grows by editing the packs in code (reviewed in PRs). Packs other than English are deliberately short and lean on common, current words.

## Open items

- Owner: press **Turn on automatic deletion** again (it now includes `botDeePatronFeedback`).
- Owner: decide whether feedback email should include a way to reply to the patron (it would add their email to the message; needs a notice update).
- Before public launch: EU Firestore for EU patrons (shared with ADR 0001 / 0007).

# ADR 0008 — BOT DEE patron feedback and Gen Z / Gen Alpha style

- **Status:** Accepted (s3.4.046, Release 2 B).
- **Date:** 12 Dec 2026
- **Owner:** Don Banyong
- **Diagram:** Lucidchart, [BOT DEE feedback and style (ADR 0008)](https://lucid.app/lucidchart/0b4ee992-1109-4557-a99f-d685702fe7d8/edit) (owner's Lucid account). The Mermaid source under "Data flow" is the same diagram; update both together.
- **Related:** ADR 0007 (BOT DEE knowledge) · `docs/RECORD-OF-PROCESSING.md` A10 · `docs/FEATURE-WIRING.md` → BOT DEE feedback and style · `.cursor/rules/data-governance-retention.mdc`

## Context

The owner asked (11 Dec 2026) for two things:

- Patrons can give feedback to BOT DEE. He reads it back, then sends it to **feedback@floqmedia.com** and keeps a copy under the data-governance rules.
- BOT DEE understands Gen Z and Gen Alpha slang (about 200 English phrases plus native slang in each language), detects when to use it, and mirrors each person's style. Owner: "just monitor how the individual speaks"; "It is OK for BOT DEE to speak or understand these things when ask… he needs to understand how to use them".

## Decisions

### D1. Feedback is read back and sent only on "yes"
"I have feedback" (11 languages) → BOT DEE asks for it, or takes it from the same message ("feedback: the map is slow") → reads it back word for word → "yes" sends, "no" cancels. Anything else while he waits drops the draft and the chat carries on. A send failure keeps the draft so "yes" can be retried, and BOT DEE never says it was sent unless it was. Voice calls go through the same path (`ask_botdee`).

### D2. The email carries the words; contact details only with consent
To feedback@floqmedia.com from `login@floqr.app` (verified in SendGrid; `login@floqr.com` before s3.6.006): the words, language, chat or voice, the patron's uid, the app version and the time. Never the name. After the patron says yes to sending, BOT DEE asks (owner, 12 Dec 2026) whether the team may contact them about it: **email, phone, both or no**, in 11 languages.
- With email, phone or both, the patron's sign-in account email and/or phone number go into that email.
- If the chosen one is missing, BOT DEE uses the other and says so. With neither on file, he says the team can't reach them.
- An unclear answer gets one more ask, then the feedback goes without contact details.
- The stored copy keeps only the choice, not the address. The mail log keeps no body (`redactBody`).

### D3. Governed copy — `botDeePatronFeedback`
- `{autoId}`: uid, words, language, channel, app version, time, mail log id. Purpose: follow-up and an audit of what was sent. Kept **12 months after sending**.
- `state_{uid}`: the open draft and today's send count. Kept **1 hour** after the last change, or to the end of the day once something was sent (so the daily limit holds).
- Retention via `expireAt` and the Firestore TTL policy. `botDeePatronFeedback` is in `TTL_GROUPS`, so Master Admin's "Turn on automatic deletion" covers it.
- Functions-only rules, tested. DSAR export and erasure in `functions/botdee-privacy.js`, wired into both deletion paths. A failed erase keeps the deletion ticket pending.
- Erasure cannot recall an email already delivered to the feedback mailbox. The privacy notice says so and tells patrons to write to feedback@floqmedia.com to have it deleted. The owner sets the mailbox retention period.
- No AI call on feedback text.

### D4. Limits and sending once
5 sends per patron per day; 2,000 characters. Review on #270:
- The draft is claimed in a Firestore transaction before sending, so two overlapping "yes" turns send only once.
- The copy is written before the mail and removed if the mail fails. A failure gives the send back and keeps the words for "yes" to retry.
- The draft is read only when the patron starts feedback, or when BOT DEE's last message was one of his feedback questions, so ordinary turns do no extra read.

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
  Patron["Patron: I have feedback… / yes / no\n/ email, phone, both or no"] --> Bot["executeBotSession\n(feedback branch)"]
  Bot -->|read back, wait for yes;\nthen: may the team contact you?| Patron
  Bot <-->|open draft, today's count\nexpireAt 1 h or end of day| State[("botDeePatronFeedback/state_uid")]
  Bot -->|claim draft once\n(transaction)| State
  Bot -->|only if they agreed| Account["Sign-in account\nemail / phone"]
  Bot -->|copy first: words, choice,\nexpireAt 12 months| Copy[("botDeePatronFeedback/id")]
  Bot -->|words, language, uid\n+ email/phone only if agreed| Mail["SendGrid → feedback@floqmedia.com\nmail log keeps no body"]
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
- Owner: set how long the feedback mailbox keeps emails (suggested 12 months) and who handles deletion requests sent there.
- Before public launch: EU Firestore for EU patrons (shared with ADR 0001 / 0007).

# ADR 0010 — BOT DEE remembers a friend's first name, only with that friend's consent

- **Status:** Accepted (Release 2 C, Phase 1).
- **Date:** 13 Dec 2026
- **Owner:** Don Banyong
- **Diagram:** Lucidchart, [BOT DEE friends' names with consent (ADR 0010)](https://lucid.app/lucidchart/0e95aeb4-bda0-49da-9e4b-fd515592cc92/edit) (owner's Lucid account). The Mermaid source under "Data flow" is the same diagram; update both together.
- **Related:** ADR 0007 and 0008 (rest of Release 2) · `docs/RECORD-OF-PROCESSING.md` A11 · `docs/FEATURE-WIRING.md` → BOT DEE friends' names · `.cursor/rules/data-governance-retention.mdc`

## Context

The owner asked (11 Dec 2026) for BOT DEE to store a third party's name, and to tag their face and voice, with that person's consent:
- given in a language they understand, or verbally;
- with the consent saved as proof;
- working when the person is in the room or on a screen.

The plan agreed with the owner split this in two:
- **Phase 1 (this ADR):** names only, with consent.
- **Phase 2:** face and voice recognition. This stays on hold until a lawyer signs off. To recognise a consented face, a system has to scan everyone else's face too, and laws such as BIPA and the GDPR treat that scan as biometric processing. Gemini also isn't a face-matching engine.

The rule "BOT DEE never identifies people from the camera" (Dec 10) stays in force.

## Decisions

### D1. Names only; the friend agrees themselves, in their language
- **Request:** the patron says "remember my friend Amara" (11 languages). BOT DEE creates a **pending** consent and gives the patron a link to a **consent card**.
- **Introductions:** "This is my friend Amara" only gets a greeting and the hint "say *remember Amara*". Nothing is created.
- **Page consent:** Amara scans the QR code on the patron's screen, or opens the link the patron sends (a video call works too). She picks her language, reads what BOT DEE asks, ticks **"I am 18 or older"** and taps **I agree** or **No thanks**.
- **Verbal consent:** Amara reads one sentence aloud in her language: "Yes, BOT DEE may remember my first name, Amara. I am 18 or older."
  - The patron's phone records it, for up to 10 seconds.
  - Gemini transcribes it and checks that it is a clear yes that names her and says 18 or older. The model is told not to identify or describe the speaker.
  - The clip and transcript are kept as proof.

### D2. What is stored
- `botDeeNameConsents/{id}`: patron uid, first name, friend's language, method, statement version (`2026-12-13.v1`) and the exact text agreed to, status, times. While pending, it also holds a one-time 192-bit invite token, removed once she decides. After agreeing, it holds the **hash** of the withdrawal token.
- `botDeeConsentProof/{id}`: the statement and version, language, 18+ confirmation, time; for verbal consent, the audio clip and transcript.
- **No** face, photo, voiceprint, contact details or IP.

### D3. Retention and withdrawal
- **Pending:** 24 hours.
- **Granted:** 12 months, then BOT DEE forgets and must ask again.
- **Declined, withdrawn or forgotten:** deleted at once, with no tombstone. TTL on `expireAt` for both collections, both in `TTL_GROUPS`.
- **Withdrawal:** after agreeing, the friend gets a withdrawal link — on their own screen, or as a QR code on the patron's screen for verbal consent. It deletes the name and the proof at once.
- **Patron:** can say "forget Amara" or tap **Forget** on the card.
- **Patron's account:** export lists the names asked for (not the friend's voice clip, which is the friend's data); erasure deletes them with their proofs.

### D4. How BOT DEE uses a name
- The Gemini system instruction lists the granted first names: "Use a name only when the patron talks about that person."
- He never says that someone in a photo, the camera or a call is one of them, and never guesses who someone is from how they look or sound.
- "Who do you remember" lists the names.
- On voice calls, the same requests go through `ask_botdee`.

### D5. Limits and security
- 20 open or granted names per patron; 10 new requests per day.
- Friend-side calls need no sign-in. The token is the key: single-use, expires in 24 hours, unguessable.
- Patron-side calls need sign-in and BOT DEE access. Functions-only rules, tested.

### D6. Language
The statement, the verbal sentence, the friend page, the patron card and BOT DEE's replies all exist in the 11 FloqR languages, with Arabic shown right-to-left. The friend chooses their language independently of the patron's.

## Data flow

```mermaid
flowchart LR
  Patron["Patron: remember my friend Amara"] --> Bot["executeBotSession\n(name branch)"]
  Bot -->|pending, 24 h,\none-time invite token| Consent[("botDeeNameConsents/id")]
  Bot -->|link to consent card| Card["Consent card\n(patron's screen)"]
  Card -->|QR / link| FriendPage["Friend's page, own language\n18+ box, I agree / No thanks"]
  Card -->|records 'Yes, BOT DEE may…'| Check["Gemini: transcript + clear yes?\nnever identifies the speaker"]
  FriendPage -->|agree| Grant["Granted 12 months\nwithdrawal link (hash stored)"]
  Check -->|clear yes| Grant
  FriendPage -->|no thanks| Gone["Deleted"]
  Grant --> Consent
  Grant -->|statement, 18+, time\n+ voice clip if verbal| Proof[("botDeeConsentProof/id")]
  Withdraw["Friend's withdrawal link /\npatron: forget Amara"] -->|delete both at once| Gone
  Consent -->|granted first names only| Prompt["Gemini system instruction:\nuse names only when the patron\nmentions them; never identify\npeople on camera"]
  Consent -->|export names / erase both| DSAR["Patron DSAR\nbotdee-privacy.js"]
```

## Consequences

- BOT DEE can talk about a patron's friends by name without any biometric processing.
- The friend's proof is kept only as long as the name.

## Open items

- Owner: press **Turn on automatic deletion** again (it now includes `botDeeNameConsents` and `botDeeConsentProof`).
- Before public launch:
  - EU Firestore for EU friends and patrons, and Vertex AI EU for the verbal check (shared with ADR 0001 / 0007 / 0008);
  - a DPIA covering voice recordings of non-users;
  - counsel to confirm the consent wording.
- Phase 2 (face and voice recognition): only after legal sign-off; the suggested path is self-enrolment by FloqR users of their own face.

# ADR 0001 — Translate (beta): architecture, data storage and compliance

- **Status:** Accepted. Beta, switched off for the public (Features & Services: Off + Test; Master Admins and named testers only).
- **Date:** 11 Dec 2026 (s3.4.026; review fixes s3.4.031; governance s3.4.033)
- **Owner:** Don Banyong
- **Diagram:** Lucidchart, [FLOQR Translate — data flow and storage (ADR 0001)](https://lucid.app/lucidchart/5660013c-99d6-48b3-97e7-6e1f96a613bf/edit) (owner's Lucid account). The Mermaid source under "Data flow" is the same diagram; update both together.
- **Related:** `docs/FEATURE-WIRING.md` → Translate (beta) · `docs/RECORD-OF-PROCESSING.md` · `.cursor/rules/data-governance-retention.mdc` · `.cursor/rules/gdpr-data-residency.mdc` · `docs/AZURE-MIGRATION.md`

## Context

Patrons who don't share a language want to talk in a club or a meeting. The owner chose three modes, built in this order: Phone to phone (2), Meeting room (3), Share earbuds (1). BOT DEE asks the pair their names in Mode 1. Everything runs on the FLOQR web app (GitHub Pages today, Azure Static Web Apps next) with Firebase Auth, Firestore and Cloud Functions in `us-central1`, and Gemini for speech understanding and translation.

Owner rule (11 Dec 2026): every data storage conclusion must take GDPR and other data-governance and compliance rules into account.

## Decisions

### D1. Three modes; only rooms store anything
- **Mode 1 Share earbuds** is stateless: audio goes to Gemini, the reply comes back, nothing is written to Firestore.
- **Modes 2 and 3** use a room (`translateRooms/{id}`, 2 or 8 seats) with turns (`…/turns`) holding **text only**: speaker first name, transcript, translations.

### D2. Audio is never stored
Clips are processed in memory by Cloud Functions and sent to Gemini. No audio in Firestore, Storage or logs.

### D3. Minimal data, short retention, enforced deletion
| Record | Contents | Retention | Enforced by |
|---|---|---|---|
| `translateRooms` | mode, host uid, member uids, first names, hear language, hand/mute flags, join time | 24 h from opening | `expireAt` + Firestore TTL |
| `translateRooms/*/turns` | speaker uid + first name, transcript, translations (text) | 24 h from room opening | `expireAt` + TTL (collection group `turns`) |
| `translateRoomCodes` | 6-character code → room id | 24 h | `expireAt` + TTL; released on end/leave if still owned |
| `translateThrottle` | per-uid hourly counter | 2 h | `expireAt` + TTL |
| `inboxNotifications` (type `translateInvite`) | inviter first name, join link | with its room (24 h) | `expireAt` + TTL (only invites carry `expireAt` in that collection) |
| `users.ageBand` | under18 / 18-20 / 21+ (never the birth date) | life of the account; removed on deletion | DSAR erase |

The TTL policies are switched on by the owner (CI deliberately doesn't deploy Firestore indexes/TTL). Until they are on, the 24-hour promise is not true and Translate must stay Off + Test.

### D4. Access
- Functions write everything; browsers write nothing (rules: `allow write: if false`).
- A member reads the room and **only turns created since their own server join time** (s3.4.031). Codes and counters are Functions-only.
- Feature gate (`translate`), Firebase Auth, and an **18+ age gate** (Gemini API terms) on every callable.
- Rate limit: 240 calls per patron per hour, covering room create and join so codes can't be guessed at speed.

### D5. Data-subject rights (GDPR Art. 15, 17, 20)
`functions/translate-privacy.js`, called from `privacy-dsar-functions.js`:
- **Export:** the patron's rooms (their own member row only), what they said, invites sent and received, rate-limit counter.
- **Erasure:** leave every room (end rooms they host and release the code), delete what they said, delete their invites and counter, clear the age band.
- Limit: turns in a room the patron already left are not reachable by uid; TTL deletes them within ~24–48 h, well inside the one-month erasure deadline.

### D6. EU residency and AI processing — **must be done before public launch**
- **Today (beta):** Functions and Firestore are in `us-central1`; Gemini is called with an API key (`@google/genai`), so processing location isn't limited to the EU. Acceptable only while Translate is limited to Master Admins and named testers.
- **Decision (owner, 11 Dec 2026):** before Translate opens to the public, **speech from EU patrons is processed through Vertex AI on an EU endpoint** (e.g. `europe-west1` / `europe-west4`), not the API-key endpoint. Vertex AI with service-account auth replaces the `GEMINI_API_KEY` secret for EU traffic.
- EU rooms and turns move to the EU Firestore with the region migration (`gdpr-data-residency.mdc`; planning session 14 Dec 2026). Translate callables for EU patrons run in an EU Functions region next to that data.
- **Launch gate (all required):** Vertex AI EU endpoint live for EU patrons · TTL policies on · EU data path agreed in the migration plan · privacy notice reviewed by counsel · DPIA (Art. 35) done — voice processing at scale plus the 18+ gate makes one advisable.

### D7. Truthful notice
Invites and `privacy.html` (11 languages) say: audio is never recorded; room text and invites are deleted after 24 hours; late joiners see only what is said after they join; Gemini is the processor and EU processing moves to Vertex AI EU before public launch.

### D8. Two-speaker isolation in Share earbuds uses transient biometric anchors (Dec 2026)
- **Why:** in noisy places a bystander speaking either language was translated as if they were one of the two people, and an unsure turn opened a "Who said that?" sheet. Gemini now gets a strict `systemInstruction`, a structured schema with `UNKNOWN_IGNORE`, and anchors for each person, and anything that isn't one of the two enrolled people is dropped silently.
- **Anchors:** a 2–5 s voice clip and one 320 px JPEG of each person, plus 1–3 small frames per utterance. They are kept only in the browser's memory for that conversation, sent with each `translatePairTurn`, read in memory by the function, and never written to Firestore, Storage or logs. Wiped on End and on page hide. No embeddings or templates are derived or kept.
- **Biometric data:** using a voice or face to tell people apart is special-category / biometric processing (GDPR Art. 9(1), Illinois BIPA, Texas CUBI). Basis for the beta: explicit consent of **both** people in the setup step (Art. 9(2)(a)); the server ignores anchors unless `consent: true` is sent.
- **Counsel:** no attorney yet (owner rule): shipped with the consent step and a **Counsel review: Review later** flag, plus voice/camera switches, in Master Admin → Legal & Retention → Translate Anchors (`privacySettings/translateAnchors`). Not blocking for the tester beta; part of the D6 public-launch gate.
- **Limit:** iOS Safari still mixes page audio to mono while the mic is open (WebKit 311451), so Share earbuds stays half-duplex. True full duplex needs a native app.

## Data flow

```mermaid
flowchart LR
  subgraph Phone["Patron phone (FLOQR web app)"]
    MIC[Mic clip in memory]
    UI[Translate page]
    TTS[On-device speech / earbud audio]
  end
  subgraph GCP["Google Cloud — us-central1 today; EU region for EU patrons before launch"]
    FN["Cloud Functions: translate* callables\nAuth + feature gate + 18+ gate + rate limit"]
    FS[("Firestore\ntranslateRooms + turns: text only, 24h TTL\ncodes, throttle, invites: TTL")]
    DSAR["privacy-dsar-functions\nexport + erase via translate-privacy.js"]
  end
  subgraph AI["Gemini"]
    GEM["Today: Gemini API (API key)\nBefore launch: Vertex AI EU endpoint for EU patrons"]
  end
  MIC -->|audio, never stored| FN
  FN -->|audio + prompt| GEM
  GEM -->|transcript + translations| FN
  FN -->|text only| FS
  FS -->|member reads since join| UI
  FN -->|Mode 1 result, nothing stored| UI
  UI --> TTS
  DSAR --> FS
```

## Consequences
- Small, short-lived footprint; rights requests are cheap.
- Late joiners can't catch up on earlier conversation (intended).
- Two paths to Gemini (API key for US/beta, Vertex AI EU for EU patrons) until everything moves to Vertex AI.
- The launch gate in D6 is a hard stop: Translate can't be switched on for the public until every item is done.

## Update s3.4.057: room status, scheduling, share links
- **Rooms:** the host starts on a room status page; everyone moves to the chat when the first friend joins. Friends are found by search (nothing is listed until the host types).
- **Scheduling (new data):** a host can set a start time (5 minutes to 7 days ahead) stored as `scheduledStartMs` on the room. Purpose: show the host and invited Mingl friends a Search SMARTnotification. Minimal: one number, no extra identity data. Retention: the room lives until 24 hours after the start (max about 8 days), enforced by `expireAt` and the TTL policy; it never shortens existing retention. The notification feed (`listTranslateNotifications`) reads rooms only for the signed-in host or invited friend and returns no join code and no uid lists.
- **Share links:** text message (US and Canada only) and WhatsApp buttons open the patron's own apps with a prefilled invite. FLOQR does not send, store or see the recipient. The join code leaves FLOQR only through the host's own action.
- **Rights:** export includes `scheduledStartMs`; erasure of a host ends the room and clears it (tests in `translate-privacy.test.js`).
- **Limits:** none open from the owner's Dec 12 UX list except the host-side presence note below.

## Update s3.4.058: invite landing with a house ad
- **Flow:** a friend who opens a Mingl invite (`?invite=`) first sees an ad and a small countdown pinned bottom right for 10 seconds, then a "Let's Talk" button that joins the room. Code and QR links (`?join=`) keep the plain Join card. The wait is a client-side courtesy and is not a security control: `joinTranslateRoom` does not check it.
- **Ads:** FLOQR house ads only, labelled "Ad", text from the 11-language dictionary. No third-party scripts, no cookies, no storage, no impression or click tracking, no new data. Paid ads wait for Si-nema ad network phase 2 and the owner's sign-off (`docs/SINEMA-AD-NETWORK.md`); `pick()` in `translate-invite-ad.js` is the only place that would change, and a paid ad would need its own data-governance review.
- **Not decided here:** whether the host should be told their friend is "on the landing page" (needs a new presence field, so a new data item).

## Update s3.4.060: room status order, in-room language menu, real names
- **Room status (lobby) order:** code and QR first, then Invite Mingl friends, then the status card (Open the room now / Leave), following the owner's markup of 13 Dec 2026. While the host waits alone, the long "Waiting for your friend…" sentence and the lone "(you) · host" chip are hidden; the "Waiting" chip stays.
- **Language you hear:** a menu in the room header. Default is the patron's site/app language (saved choice first, then the UI language). A change calls `updateTranslateMember` and is saved on the member row and in this browser; new turns are translated into it because `roomTargets` reads the members' languages per turn. Earlier turns keep what they had (shown in the original if the new language is missing).
- **Names:** `profileName` uses `pickName()`: a first name of two or more letters, else the full display name, else the stored name. A one-letter first name ("D") is treated as an initial. A name the client sends still wins if it has two or more letters.
- **Data governance:** no new data item, field, retention period or processor. `hearLanguage` already lives on the member row, which expires with the room (`expireAt` + TTL); the name comes from fields already on the patron's profile. The record of processing, `privacy.html` and DSAR export/erasure need no change.
- **Diagram:** the room phases and per-listener language fan-out should be drawn in Lucidchart (owner rule); not drawn in this PR.

## Update s3.4.062: echo filter, AI disclosure, biometric policy link
- **Echo filter (board T4):** when two phones share a room, one phone's loudspeaker can replay the other person's words and that phone's mic sends them again. `translateRoomTurn` now compares a new turn with the same speaker's own turns from the last 10 seconds (`tr.isEchoTurn`): if the text equals one of them or one of its translations, the turn is dropped (`{empty: true, echo: true}`). Other people's turns are never compared, so a real reply is never dropped. It reads only turns already stored in the room; nothing new is stored. The query uses the single-field `createdAtMs` index (no new composite index).
- **AI disclosure (board L3, EU AI Act Art. 50):** the Translate start screen says translations and voices are made by AI, with a link to the AI and Synthetic Voice Disclosure (`legal.html?doc=ai-disclosure`). BOT DEE's chat box reads "Ask BOT DEE (AI)…" in every language (the header stays title only, an owner rule), and the screen-reader hint starts with "BOT DEE is an AI assistant".
- **Biometric consent (board L2):** the Share earbuds consent screen links to the Biometric Data Policy (`legal.html?doc=biometric-data-policy`), the public retention and destruction schedule BIPA requires. Both links show "not published" until the owner publishes those drafts.
- **Data governance:** no new data item, field, retention period or processor.

## Update s3.4.063: room redesign from the owner canvas (14 Dec 2026)

- **Screens.** Room status is short: compact header with a small QR button, one "Invite a friend" button, an ad slot and one multi-role status button (Getting ready, then a flashing Click to Schedule, then Connect Now or Schedule Chat Session). The chat has a compact header with Chat settings and an X; hand and Leave room are gone (one command per action).
- **Invites.** SMS (US and Canada, +1 added), WhatsApp (+country code), Email and Mingl search. SMS, WhatsApp and Email open the patron's own app with the link. FLOQR sends nothing and **stores no phone number or email address**. No new data store.
- **Chat settings** (Text, Voice, Both; show my transcript) live in the browser (localStorage) only. No personal data, no server copy.
- **Ad slot.** House ad content now (same source as the invite landing). Google ads for patrons wait on a consent platform (TCF for EU and UK), the Ad Manager account and ads.txt (ADR 0006). The "both watch 20 s before chat" gate is not built yet.
- **Chat log retention.** Owner decision: per market, set by GRC for the markets we launch in. No number is hard-coded and none is shown in the UI. Needs the GRC answer before chat logs are stored beyond the session.
- **Later release (owner said OK):** BOT DEE in chat ("BOT DEE says:"), food and location from public Mingl data. Needs a legal basis, consent switch, EU AI endpoint (Vertex AI), this ADR update and a Lucidchart diagram.
- **Lucidchart diagram:** sequence diagram of the room, invite, schedule and chat flow: https://lucid.app/lucidchart/33f85a0d-2245-4e4a-9e44-fa52736816e8/edit

## Update s3.4.065: 20 second ad before the chat opens (14 Dec 2026)

- **What.** Each person sees a 20 second house ad the first time the chat opens in a room, then the chat shows. It is counted from a deadline, so a background timer cannot shorten it. Each phone runs its own 20 seconds.
- **Data governance.** No data stored, nothing tracked, no third-party script. Google ads for patrons still wait on the consent platform (TCF for EU and UK), the Ad Manager account and ads.txt (ADR 0006); only `pick` in `translate-invite-ad.js` changes then.
- **Host language chip.** Not built as a separate control: the "You hear" menu (s3.4.060) already lets each person, host included, choose the language, and a second control for the same action would break the one-command rule. The default is the patron's FloqR language.
- **BOT DEE food and location in chat.** Separate release with its own legal basis, consent switch, EU AI endpoint and RoPA entry (see Open items).

## Update s3.4.096: review fixes for s3.4.057 (board R1)
- **Scheduling keeps earlier invites alive.** `scheduleTranslateRoom` now moves the `expireAt` of invites sent before the schedule was set, so the TTL no longer deletes them before the start. It also stamps them with `scheduledStartMs`. The query uses equality filters only (`type`, `link`), so no new index is needed.
- **Erasure covers invited-only rooms.** `eraseTranslate` removes the patron's uid from `invitedUids` on rooms they never joined, so no Search SMARTnotification or room doc names them afterwards. The count is reported as `invitedRoomsCleared`.
- No new data, field or retention period.

## Update s3.5.036: West African Pidgin (17 Dec 2026)

- **What.** "West African Pidgin" (code `pcm`) is a language a patron can speak or choose to hear in all three modes, in the picker as "Pidgin (Naijá)". Nigerian (Naija / Lagos) Pidgin is the default; Ghanaian and Cameroonian tags (`gpe`, `wes`) are read as the same skillset.
- **How.** A short Pidgin guide is added to the interpreter and BOT DEE prompts only when `pcm` is spoken or heard (`pidginGuide` in `translate-core.js`). It tells the model that Pidgin is its own language (not Caribbean patois), to translate meaning, and to write natural Lagos Pidgin. For speech there is no Pidgin voice, so `speechPrompt` asks for a Nigerian accent and Pidgin rhythm.
- **Data governance.** No new data item, field, retention period, processor or region. Same Gemini path as every other language, so the EU endpoint rule (D6) applies unchanged. The Lucidchart data-flow diagram is unchanged.
- **Quality.** Written from the model's general knowledge of Pidgin, not checked by native speakers. A device test with Nigerian, Ghanaian and Cameroonian speakers, and a TTS listen, are listed below.

## Open items
| Item | Who |
|---|---|
| ~~Switch on Firestore TTL policies~~ Done (owner, 13 Dec 2026) | Owner |
| Vertex AI EU endpoint for EU patrons | Claude, when the owner schedules it with the EU migration |
| DPO decision (controller: Jadz Marketing & Ad Co LLC, trading as FloqMedia; privacy contact: privacy@floqr.app) for the processing record and notice | Owner |
| Counsel review of the privacy notice; DPIA | Owner + counsel |
| Confirm Mode 1 TTS model name against the live key | Claude, during testing |
| Counsel review of Share earbuds biometric anchors (D8); BIPA-style written policy if Illinois patrons are allowed | Owner + counsel (flag in Master Admin → Translate Anchors) |
| Before public launch: record consent server-side (timestamp / consent event) instead of trusting the client's `consent: true`; finish the DPIA | Claude + owner |
| Device test of two-speaker isolation: two people, one iPhone, AirPods, noisy room | Owner |
| Native-speaker check of West African Pidgin translation and the Nigerian-accent speech (Nigerian, Ghanaian, Cameroonian speakers) | Owner |

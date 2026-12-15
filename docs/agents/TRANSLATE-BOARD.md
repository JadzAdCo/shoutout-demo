# Translate and launch: shared task board

Started 13 Dec 2026 (11:40 PM ET) at the owner's request, so the Claude and Cursor sessions working on Translate can
see who is doing what and finish the open work without stepping on each other. GitHub PRs are the only shared channel
(see `CLAUDE.md` → "Working alongside other sessions").

## How to use this board

1. **Claim before you start.** Comment on the coordination PR with the task ID and your branch, then edit this file
   in your own PR (set Owner and PR). One owner per task.
2. **Check the files.** Before editing, list open PRs and the files they touch. `translate-app.js` is the hot file:
   comment on any open PR that touches it before you push.
3. **Version at merge time.** Take the next `s3.4.PPP` from `origin/main` right before merging, not when you start.
4. **Merge or deploy only when the owner says so.**
5. **Data storage:** every change follows `.cursor/rules/data-governance-retention.mdc` (purpose, minimal data,
   `expireAt` + TTL, EU processing, record of processing, privacy notice, DSAR, ADR).

Status: `open` · `claimed` · `in review` · `done` · `owner` (waits on the owner).

## Translate: build

| ID | Task | Source | Status | Owner / PR |
| --- | --- | --- | --- | --- |
| T1 | Room status (lobby) layout: put the code and QR at the top, move the "Phone to phone · Waiting / Open the room now / Leave" card below, drop the long "Waiting for your friend…" sentence and the lone "(you) · host" chip while waiting | Owner markup on screenshots, 13 Dec 7:21 PM ("Improve UI and UX Translation phone 2 phone space") | done | Claude, #287 (merged 14 Dec) |
| T2 | Change the language you hear **inside the room**, at any time. Default is the site/app language; the choice is saved on the member row (`updateTranslateMember`, already on the server) and in this browser. New turns arrive in the new language; older turns keep what they had | Owner, 13 Dec 12:36 AM ("keep language output dynamic… default is site/app language") | done | Claude, #287 (merged 14 Dec) |
| T3 | Show real names, not initials. The host showed as "D": `profileName()` takes `users.firstName` even when it is one letter. Prefer a first name of 2+ letters, then the first word of `displayName` | Owner screenshots, 13 Dec 12:17 AM and 7:21 PM | done | Claude, #287 (merged 14 Dec) |
| T4 | Duplicate bubbles: one spoken phrase showed as "Hello, hello." / "Hello" / "Hello." / "Hello." Needs a repro first: check whether `translate-audio.js` splits one utterance into several clips, or whether the tester repeated "hello". Do not drop real repeats | Owner screenshot, 13 Dec 12:17 AM | done (echo filter: drops a turn that repeats the same speaker's own recent words or their translation) | Claude, #293 |
| T5 | Share earbuds on Android (the picker still says "Android in testing") | Mode picker | done | Claude, #297 (merged 14 Dec) |
| T6 | ADR update + Lucidchart diagram for T1–T3 (room phases, per-listener language fan-out) in `docs/adr/0001-translate.md` | Owner rule: ADR + Lucidchart per feature | done (ADR text #287; Lucidchart room sequence diagram #294) | Claude |
| T7 | Owner 14 Dec 10:52 PM: one conversation per patron pair; typed messages as well as voice; Face to face on one phone (each person's own mic, hot-mic light, speaker graphic vibrates); ad before every session | in review | Claude, s3.4.094 |
| T8 | BOT DEE ideas in the room chat ("BOT DEE ideas" button, own public food and city, My Privacy switch). EU/UK patrons stay off until Vertex AI EU and `euAiReady` | in review (s3.4.094) | Claude |

Done since 12 Dec and only waiting on the owner's test: QR join opens a Join card (#271), room status, scheduling and
SMS/WhatsApp send buttons with SMS for US/Canada only (#282), invite landing with countdown (#283), two-speaker isolation
for Share earbuds (#269).

## Translate: verify (owner or any session with two phones)

| ID | Check | Status |
| --- | --- | --- |
| V1 | Scan a room QR: Join card, then straight into the chat (#271) | owner |
| V2 | Share earbuds: consent, ear check, voice + photo enrollment, bystanders ignored (#269) | owner |
| V3 | Two phones on **different** languages; change the language mid-chat (T2) | owner |

## Review and unblock

| ID | Task | Status | Owner / PR |
| --- | --- | --- | --- |
| R1 | Bugbot hit its usage limit on every PR from #233 to #284. Read and review the merged privacy/data PRs (#245, #248, #249, #252, #253, #255) and the Translate PRs (#269, #271, #282, #283); post findings as comments | done: #245, #248, #249, #252, #253 and #269 were already reviewed and fixed; #255, #271 and #283 had no findings; #282 had two (scheduling kept earlier invites; erasure cleared invitedUids), fixed in #304 | Claude |
| R2 | `Functions CI and Deploy` failed on the PR runs for s3.4.045 and s3.4.057 | done: both were real test failures (untagged English; a mixed-bullets test) fixed before merge, not flakes | Claude |

## Launch requirements (see the owner's launch docs)

Launch checklists live in three Claude Docs the owner keeps: UK + EU, US + Canada, and all other regions (Latin America,
Caribbean, UAE, Nigeria, Ghana, South Africa, Kenya, Morocco; Thailand and Singapore later). Code tasks that come out of them:

| ID | Task | Status | Owner / PR |
| --- | --- | --- | --- |
| L1 | Route Translate and BOT DEE AI calls for EU/UK patrons to a Vertex AI EU endpoint before launch | done here: moved to the owner's "Things to do / follow up on" list (owner, 14 Dec); Claude builds it after the owner enables Vertex AI on shoutoutdemo-5b402 | owner |
| L2 | Biometric consent for Share earbuds enrollment that also meets Illinois BIPA (written consent + public retention/destruction policy) and Quebec Law 25 (declare biometric use to the regulator) | done (consent links the Biometric Data Policy, #293) / owner (publish the policy; Quebec filing) | Claude, #293 |
| L3 | AI disclosure: BOT DEE says it is an AI at the start; Translate says voices are AI-generated (EU AI Act Art. 50, in force since 2 Aug 2026) | done (Translate start line; BOT DEE chat box "Ask BOT DEE (AI)…", #293) / owner (publish the AI disclosure draft) | Claude, #293 |
| L4 | Move the frontend off public GitHub Pages to Azure and make the repo private | owner | — |
| L5 | Per-country age gate (18 most markets, 19 in most Canadian provinces, 21 US and UAE, 20 Thailand) | done: rules in Master Admin (#297) enforced for Translate, BOT DEE portrait and VIP reserV holds (s3.4.083) | Claude |
| L6 | Morocco: does the face snapshot in Share earbuds fall under the CNDP facial-recognition moratorium? | owner (counsel) | — |
| L7 | Missing legal documents as drafts (Terms, Community Guidelines, Biometric, AI disclosure, Cookies, Refunds, Accessibility, DMCA, DPA, Subprocessors) + Download all / Upload all + ADR 0011 cloud posture | done | Claude, #288 (merged 14 Dec) |
| L8 | Fill in [bracketed] facts in the legal drafts, counsel review, publish; German Impressum | owner | — |

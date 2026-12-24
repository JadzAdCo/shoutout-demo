# ADR 0034: Age review and reset

Status: proposed (owner request, Dec 24 2026)
Diagram: https://lucid.app/lucidchart/38a169d2-8d19-48f8-a00e-2c493aab7a52/view

## Context
ADR 0033 made the age check a one-time confirmation. A patron who answers "under N" (or enters a young year) is blocked, and the answer cannot be changed by the patron. A patron who answered by mistake had no way back. The owner asked for a full workflow, including a reset after FLOQR has verified the patron.

## Decision
- **Patron asks:** a blocked patron sees "Ask FLOQR to review my age" on the age pop-up and in My Profile → Your age. The callable `requestAgeReview` records `users/{uid}.ageReview = {status: "pending", requestedAtMs, history[]}`. Only a patron who is actually blocked can ask. One pending request at a time. After a decline the patron can ask again after 24 hours.
- **FLOQR verifies outside the app** (for example a call). No ID document, photo or number is collected or stored by this feature.
- **Master Admin → Legal & Retention → Age Reviews** lists pending requests and can look up any patron by email or id. Two actions, each asking for a reason of at least 8 characters:
  - **Reset age** (`resetPatronAge`): needs the "FLOQR verified this patron" confirmation. Deletes `ageBand`, `ageYears` and `ageBandSetAtMs` in one transaction, so the patron sees the confirmation pop-up again like a new patron. Works with or without a request. Refused when no age is on record.
  - **Decline** (`declineAgeReview`): keeps the age and closes the request.
- **Audit:** `ageReview.history` keeps the last 5 events (requested, reset, declined) with the Master Admin uid, time and reason. The reason is short plain text: never an ID number.
- `ageReview` is backend-only in `firestore.rules`: members cannot write it. All writes go through the callables, which require Master Admin (`masterAdmin` claim or the server admin email) for list, reset and decline.
- Data governance (Record of Processing A2): purpose is to correct a wrongly recorded age; data is the status, times and short notes; retention is the life of the account; included in the patron's export (profile); erased with the account. `privacy.html` (11 languages) says so. No new collection and no new TTL group.
- Owner decision (Dec 24 2026): a basic certification is enough; no counsel review.

## Consequences
- A reset is only as strong as FLOQR's own verification; the admin confirms it each time and the reason is kept.
- Several Master Admins can reset; each action is traceable to a uid.
- Patrons who never ask stay blocked, as before.

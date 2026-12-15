# ADR 0003: Legal documents and retention settings in Master Admin

- **Status:** Accepted (12 Dec 2026)
- **Owner decision:** Don, 12 Dec 2026: "create a mgmt tab on Master Admin for creating or modifying legal contracts", "create a mgmt page to set and deploy" retention values, and "for decisions requiring attorneys, revert the decision for a later time". Iteration flow: build, create a simple document, go live.

## Context

Policies and contracts lived only in code (`privacy.html`, `vip-terms.html`) or nowhere. The receipt retention period (`privacySettings/retention`, ADR 0002) could only be set in the Firebase console, and the Firestore TTL policies that enforce retention could only be switched on from Cloud Shell. There is no counsel engaged yet, so counsel review must not block shipping.

## Decisions

### D1. Legal documents are Firestore records with an immutable version history

| Collection | Who reads | Who writes | Holds |
|---|---|---|---|
| `legalDocuments/{slug}` | Master Admin | Master Admin (rules-validated) | Working draft, status `draft`/`published`/`archived`, last editor uid |
| `legalDocuments/{slug}/versions/v{n}` | Master Admin | Master Admin, **create only** | Published snapshot: text, effective date, reason (≥ 8 chars), publisher uid, SHA-256 of the text |
| `legalPublished/{slug}` | Everyone | Master Admin | The live text only (no uid, no reason) |

- Publish runs in one transaction: version `n+1`, parent status, public copy. A version can never be edited or deleted (rules), so the history is a change-control record (ISO/IEC 27001 A.5.33 / A.8.32, SOC 2 CC8.1).
- Archive deletes the public copy and keeps every version.
- The public page is `legal.html?doc=<slug>` (list at `legal.html`). Text is a small Markdown subset rendered by `floqr-legal-docs.js`, which escapes everything; documents can't carry HTML, links or scripts.
- The first time the tab opens on an empty register it creates a **Data Retention and Deletion Policy** draft (ISO 27001 / SOC 2 aligned). It is a draft until a Master Admin publishes it.

### D2. Retention values are set and deployed from Master Admin

- `privacySettings` stays server-only in rules. Master Admin → Legal & Retention → Data Retention calls `getRetentionSettings`, `saveRetentionSettings`, `enableRetentionTtl` (`functions/retention-settings-functions.js`, Master Admin trust from `admin-trust.js`).
- Save writes `receiptRetentionYears` (1–15), `confirmedBy` (defaults to the signed-in admin), `confirmedAt` (defaults to today), `counselReview` (`later` | `done`) and a note, plus a `privacySettings/retention/history` row with the reason, before/after and admin uid.
- **Counsel review is a flag, not a gate.** `counselReview: "later"` is shown on the page and in the record of processing; it never stops a save, a publish or a TTL switch-on.
- "Turn on automatic deletion" PATCHes the Firestore Admin API TTL config on `expireAt` for the six collection groups in the record of processing, using the Functions service account. If the account lacks `datastore.indexes.update`, the page shows the error and the Cloud Shell steps in `docs/wiki/Data-Retention-Setup.md` still work.
- Default: 7 years for receipts. Neither ISO 27001 nor SOC 2 fixes a number; both need a documented, approved and enforced schedule. 7 years is the common financial-record period.

## Data governance

- **Purpose:** publish FLOQR's legal texts and keep an audit trail of what was in force when.
- **Personal data:** staff uids of the editor/publisher only (accountability). No patron data.
- **Retention:** legal documents and their versions are business records kept while in force and 7 years after they are replaced; no TTL (they carry no patron data). Retention history rows likewise. **Owner approved this 12 Dec 2026** (no `expireAt`/TTL); recorded as an exception in `.cursor/rules/data-governance-retention.mdc`.
- **Residency:** Firestore default region with the rest of the platform; no EU patron data involved.
- **DSAR:** no patron data, so export/erasure is unchanged. Staff uids on versions are kept as accountability records (GDPR Art. 17(3)(b), Art. 5(2)); counsel to confirm later.
- **Privacy notice:** unchanged; no new patron processing.

## Consequences

- Policies can be edited and republished without a deploy. `privacy.html` and `vip-terms.html` remain hard-coded for now; moving them onto this register is a follow-up.
- The Data Retention page needs the `[firebase-deploy-privacy]` functions to be deployed.

## Update s3.4.061: launch starter documents, download all, upload all (owner request, 13 Dec 2026)

- **Ten new starter drafts** in `floqr-legal-docs.js`: Terms of Service, Acceptable Use and Community Guidelines, Biometric Data Policy, AI and Synthetic Voice Disclosure, Cookie Policy, Refund and Cancellation Policy, Accessibility Statement, Copyright and DMCA Policy, Data Processing Addendum (venues), Subprocessor List. Each says "Draft for counsel review" and marks facts the owner must fill in with [square brackets]. Master Admin → Legal & Retention → Legal Documents → **Add missing starter drafts** creates a draft of each one not in the register yet. Nothing is published; Publish still asks for a reason and writes a version.
- **Download all** (Master Admin) saves one JSON file with every document's working text, type, summary, effective date, status and version number. It carries no staff uids, reasons or version history.
- **Upload all** (Master Admin) reads that file back. New link names become drafts; existing documents get the uploaded text as unpublished edits. Upload never writes `legalPublished` and never creates a version, so it can't change the live site. Invalid rows are skipped and listed.
- **Public download:** `legal.html` (list view) has **Download all documents**: one Markdown file built in the browser from the public copies already loaded.
- **Data governance:** document text only; no patron data, no new field or collection, no new processor. Retention is unchanged (A4 in the record of processing).

## Update s3.4.066: Age Rules per country (owner request, 14 Dec 2026)

- **Master Admin → Legal & Retention → Age Rules** keeps the minimum age to use FLOQR and the minimum age for venue, alcohol and nightlife bookings, per country (two-letter code). Starting values cover the launch markets (for example US 18/21, Canada 18/19, UAE 18/21, Thailand 18/20, most others 18/18) and must be confirmed with local counsel.
- **Storage:** `privacySettings/ageRules` (server-only; read and written through the `getAgeRules` and `saveAgeRules` Master Admin callables), with `privacySettings/ageRules/history` holding each change, its reason and the admin uid. No patron data.
- **Enforced (s3.4.083, board L5).** `functions/age-gate-functions.js` reads the rules (60 s cache) and applies them:
  - **Use FLOQR** (`assertAdult`: Translate, BOT DEE portrait; `getAgeBand.allowed` for the page gate): the patron's country from the profile (`countryCode`, or `country` as a code or English name; Country is required at sign-up since s3.4.069).
  - **Bookings** (`assertBookingAge`: VIP reserV holds): the venue's country, else the patron's. Only a patron whose recorded age (`ageYears`) is known to be under it is blocked; an unknown age, or a band-only profile from before s3.4.083, passes, and door ID checks stay the real proof. Asking every booker for a date of birth is an owner decision, not made here.
  - **Data:** the band alone can't express 19 or 20, so `setAgeBand` also keeps `users.ageYears`: whole years on the day it was answered, capped at 25 (the top of the allowed rule range). `lowerBound()` adds whole years passed since `ageBandSetAtMs`, so an age only counts up and is never overestimated. Profiles from before s3.4.083 use the band's floor (18 or 21) until the patron answers again; answering with the same band records `ageYears` counted back to the original stamp, without reopening the 15-minute change window.
  - Exported and erased with the account (DSAR), recorded in RECORD-OF-PROCESSING A2, data classification and privacy.html (11 languages).
- **Diagram:** [Age rules enforcement (ADR 0003)](https://lucid.app/lucidchart/dce98111-42a3-43b7-81b6-535dc2a12fbb/edit) in Lucidchart.
- Countries not listed fall back to 18 / 21 (`agesFor`).

```mermaid
flowchart TD
  A[Patron answers age check once<br/>date of birth, in memory only] --> B[setAgeBand<br/>stores ageBand, ageYears capped at 25,<br/>ageBandSetAtMs]
  R[Master Admin → Legal & Retention → Age Rules<br/>privacySettings/ageRules] --> C[Rules cache 60 s<br/>defaults if unsaved]
  B --> L[lowerBound = ageYears + whole years since stamp<br/>legacy profiles: band floor 18 or 21]
  subgraph UseFLOQR[Use FLOQR: Translate, BOT DEE portrait, page gate]
    P1[Country from profile<br/>countryCode or country] --> P2{lowerBound ≥ app age?}
    P2 -- yes --> P3[Allowed]
    P2 -- no --> P4[age_restricted with minAge<br/>'for people N and over in your country']
  end
  subgraph Book[VIP reserV hold]
    V1[Country from venue, else patron] --> V2{Age known?}
    V2 -- no --> V3[Allowed: door ID check is the proof]
    V2 -- yes --> V4{lowerBound ≥ bookings age?}
    V4 -- yes --> V3b[Allowed]
    V4 -- no --> V5[Blocked: 'for people N and over in this country']
  end
  C --> P2
  C --> V4
  L --> P2
  L --> V4
  B -. erased on account deletion, included in export .-> D[DSAR]
```

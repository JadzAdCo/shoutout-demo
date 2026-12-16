# ADR 0016 — Cloud Usage: see what FLOQR consumes from paid services

- **Status:** Accepted (s3.4.082, Release 1)
- **Date:** 14 Dec 2026
- **Owner:** Don Banyong
- **Diagram:** Lucidchart, [Cloud Usage (ADR 0016)](https://lucid.app/lucidchart/53a3eac1-1059-4bda-9953-34361c277f0d/edit). Same flow as below.
- **Related:** ADR 0011 (cloud posture) · `docs/RECORD-OF-PROCESSING.md` A15

## Context

BOT DEE's cloned voice stopped on 14 Dec 2026, most likely because the Anam Starter plan's 50 minutes ran out. Nothing in FLOQR showed
consumption, so the first sign was a failing feature. The owner asked for a table of consumption in Master Admin.

## Decisions

1. **Release 1 (this ADR):** Master Admin → Diagnostics → Cloud Usage shows (a) Anam minutes this plan period against the included
   minutes, warning above 80%, and (b) Gemini calls and tokens per feature per day for 7, 30 or 90 days.
2. **Gemini by feature** comes from our own counters, `cloudUsageDaily/{day}_{feature}`, incremented after each Gemini reply
   (`functions/cloud-usage-meter.js`). Wired today: Translate text and spoken reply, BOT DEE web answers, My AI portrait. The BOT DEE chat
   and discovery calls are added later; Voice and Face are under the owner review lock and stay untouched.
3. **Anam minutes** are read live from Anam's sessions API with the existing key. Anam's usage API is "coming soon"; until then the figure is
   approximate and Anam Lab is the bill.
4. **No personal data.** Counters hold feature, day, calls and token totals. No uid, prompt, reply or IP. Collections are server-only
   (`firestore.rules`), classified `secret`, expire after 400 days by TTL on `expireAt`.
5. **Metering never breaks a feature.** `recordGeminiUsage` is best effort and swallows its own errors.
6. **Release 2 (later):** the Google Cloud cost table (service, SKU, day) from the Cloud Billing export in BigQuery, once the owner switches
   the export on. Release 3 candidates: Twilio, SendGrid, Stripe.

## Flow

```mermaid
flowchart LR
  A[Translate / BOT DEE web / My AI portrait] -->|each Gemini reply| M[cloud-usage-meter]
  M -->|increment, no uid| C[(cloudUsageDaily, TTL 400 days)]
  ANAM[Anam sessions API] -->|minutes, read live| F[getCloudUsage]
  C --> F
  S[(cloudUsageSettings/anam)] --> F
  F -->|Master Admin only| P[Cloud Usage table]
```

## Consequences

- Counting starts at deploy; there is no history before it.
- Anam's plan size and reset day default to the Explorer plan (250 minutes, billing period ending on the 14th, $0.14 per extra minute; set 15 Dec 2026 from Anam's plan email); if the plan changes, set `cloudUsageSettings/anam` `{planMinutes, resetDay}`
  in Firestore (an edit form is a later release).
- Owner steps: switch on the Firestore TTL policy for `cloudUsageDaily` (list in `docs/RECORD-OF-PROCESSING.md`), and for Release 2 the
  Cloud Billing export.

# Record of processing activities (GDPR Art. 30)

Started 11 Dec 2026 (s3.4.033) under the owner's data-governance rule (`.cursor/rules/data-governance-retention.mdc`). Every feature that stores personal data adds an entry here in the same PR. This is an engineering record, not legal advice; counsel should review it before launch.

## Controller (owner to complete)

| Field | Value |
|---|---|
| Controller legal entity | _Owner to confirm (FLOQR / FloqMedia / Jadz Holdings entity)_ |
| Address | _Owner to confirm_ |
| Privacy contact | _Owner to confirm (published at `https://www.floqr.com/privacy.html` at cutover)_ |
| DPO / EU representative (Art. 27) | _Owner to decide whether required_ |

## Processors

| Processor | Used for | Location today | Plan |
|---|---|---|---|
| Google Firebase / Google Cloud (Auth, Firestore, Functions, Storage) | Whole platform | `us-central1` | EU patron data to EU region (`gdpr-data-residency.mdc`) |
| Google Gemini (API key) | Translate, BOT DEE, discovery | Not limited to the EU | Vertex AI EU endpoint for EU patrons before public launch (ADR 0001 D6) |
| Twilio / Meta WhatsApp | OTP sign-in | US | — |
| SendGrid | System email | US | — |
| Stripe | Payments | US/EU | — |

_The rest of the platform's activities (ShoutOut, Mingl, scheduling, payments, BOT DEE) still need entries: one row group per feature, same columns as below._

## Activities

### A1. Translate (beta) — real-time interpretation between patrons
- **Purpose:** let patrons who don't share a language talk (shared earbuds, phone to phone, meeting rooms).
- **Legal basis:** performance of the service the patron requests (Art. 6(1)(b)). _Counsel to confirm._
- **People:** signed-in patrons aged 18+ who use Translate, and people they invite (Mingl friends).
- **Data:** voice clips (processed in memory, **never stored**); first name; language heard; transcripts and translations (text); room membership and join time; hand/mute flags; per-uid call counters (translations, and room create/join `{uid}_rooms`; both exported and erased); invite (inviter first name, join link).
- **Not collected:** audio recordings, IP address, email, phone, birth date.
- **Recipients:** other members of the same room (only what is said after they joined); Google (Firebase, Gemini) as processors.
- **Transfers:** to the US today (beta only, testers). EU processing via Vertex AI EU and EU Firestore before public launch.
- **Retention:** 24 hours (rooms, turns, codes, invites), 2 hours (counter), enforced by Firestore TTL on `expireAt`.
- **Security:** Functions-only writes; member-only reads; feature gate; 18+ gate; rate limit. See ADR 0001 D4.
- **Rights:** export and erasure through My Privacy (`privacy-dsar-functions.js` → `translate-privacy.js`).
- **DPIA:** advisable before public launch (voice processing at scale). _Owner + counsel._
- **ADR:** `docs/adr/0001-translate.md`.

### A2. Age check (age gate)
- **Purpose:** keep features restricted to adults (BOT DEE, Translate; 21+ venue features later) away from under-18s.
- **Legal basis:** legal obligation / provider terms (Gemini API is 18+) and legitimate interest in protecting minors. _Counsel to confirm._
- **Data:** age band only (`under18`, `18-20`, `21+`) and when it was set. The birth date is used in memory to compute the band and is never stored.
- **Retention:** life of the account; removed on account deletion.
- **Rights:** included in export (profile); cleared on erasure.

### A3. Receipt retention after account deletion (tokenization)
- **Purpose:** keep records of sales for tax and accounting after a patron deletes their account.
- **Legal basis:** legal obligation (Art. 6(1)(c)); erasure exception Art. 17(3)(b). _Counsel to confirm._
- **People:** patrons who bought a paid ShoutOut or VIP reserV and then deleted their account.
- **Data kept:** receipt lines (service, reference, venue, date/time, status, paid at, invoice, total, Stripe payment reference) and ShoutOut status rows (venue, status, reference) under a random token. **Removed:** name/email, card digits, checkout IP, approximate location, links, titles, and the `shoutoutId` / `orderId` / `reservationId` / `createdByUid` links to records that still name the patron.
- **Completeness:** the deletion ticket stays `pending` until no Inbox row names the patron; the token is never stored on the ticket.
- **Re-identification:** `privacyTokens` (token → uid), server-only, for audits, disputes and chargebacks.
- **Retention:** configurable `privacySettings/retention.receiptRetentionYears` (1–15; default 7 per `docs/RETENTION-SCHEDULE.md`, confirmed once `confirmedBy`/`confirmedAt` are set) from the paid date; token map expires with the last receipt. Firestore TTL on `expireAt`.
- **Setup:** `docs/wiki/Data-Retention-Setup.md`. **ADR:** `docs/adr/0002-receipt-retention-tokenization.md`.
- **Not yet covered:** receipts of active accounts and payment-side records (ADR 0002 phase 2).

### A4. Legal documents register (Master Admin)
- **Purpose:** publish FLOQR policies and contracts and keep a record of each published version.
- **People:** FLOQR staff with Master Admin access (no patrons).
- **Data:** document text; staff uid of the last editor and of each publisher; publish reason; SHA-256 of the text.
- **Retention:** while in force plus 7 years after a version is replaced. No TTL: no patron data. Owner-approved 12 Dec 2026.
- **Access:** drafts and versions Master Admin only; versions immutable; live text public at `legal.html`.
- **ADR:** `docs/adr/0003-legal-documents.md`.

### A5. Retention settings changes (Master Admin)
- **Purpose:** record who set each retention period, when, and why (accountability, ISO 27001 A.5.33 / SOC 2 CC6.5).
- **Data:** period values, `confirmedBy` (name), `confirmedAt`, `counselReview` (`later` | `done`), reason, staff uid. Stored in `privacySettings/retention` and `privacySettings/retention/history` (server-only).
- **Counsel review:** a "review later" flag; it does not block the settings from taking effect.
- **Retention:** 7 years after the change. No TTL: no patron data. Owner-approved 12 Dec 2026.

### A6. Si-nema ad network listings (beta, s3.4.038)
- **Purpose:** let businesses and advertisers pay FloqMedia to appear in patrons' Si-nema films (their place or brand as a stencil, or their creative on FloqMedia ad surfaces), and let FloqMedia check their rights before a listing is offered to films.
- **Legal basis:** performance of the contract the business requests (Art. 6(1)(b)); keeping licence and payment evidence for disputes (Art. 6(1)(f), Art. 17(3)(e)). _Counsel to confirm._
- **People:** signed-in FLOQR account holders listing for a business, club, promotion group or themselves (Si-nema beta testers while the feature is gated); the person who signs the licences.
- **Data:** business or advertiser name and description, optional website, stencil tag or brand-kit / creative upload paths, scene categories, cities, exclusions, tags, portrayal rules, licence acceptance with signer name and role and licence version, price quote, status, FloqMedia review checklist and reason; private record: owner uid, account email, Stripe customer / subscription / checkout ids.
- **Not collected:** card details (Stripe holds them), IP address, birth date, ID documents.
- **Recipients:** FloqMedia Master Admins (review); Stripe (payment). Not shown to patrons until Phase 2 casts an approved listing into a film, and then only the brand, never the contact details.
- **Transfers:** US (`us-central1`, Stripe US/EU) today; EU region with the rest of the platform per `gdpr-data-residency.mdc`.
- **Retention:** drafts 90 days after the last edit; unpaid checkouts 30 days; pending and live listings 3 years after the last change (refreshed while the listing is in use); rejected, cancelled or expired listings 2 years. Firestore TTL on `expireAt` for `sinemaAdListings` and `sinemaAdListingPrivate`. Payment orders and invoices follow A3.
- **Security:** both collections are Functions-only (no client reads or writes, rules test); Si-nema feature gate; review needs a Master Admin SOS2FA session; every change goes to `adAuditLogs`.
- **Rights:** export and erasure through My Privacy (`privacy-dsar-functions.js` → `sinema-listing-privacy.js`). Erasure deletes unpaid listings and reduces paid ones to a tombstone without name, contact, signer or owner uid.
- **ADR:** `docs/adr/0004-sinema-ad-network-listings.md`.

## TTL policies (owner switches these on)

CI doesn't deploy Firestore indexes or TTL policies, because a full index deploy can delete live indexes. Step-by-step guide: `docs/wiki/Data-Retention-Setup.md`. Run these once in **Google Cloud Shell** (console.cloud.google.com, top-right terminal icon), project `shoutoutdemo-5b402`. They take effect within about a day and only delete documents that have an `expireAt` timestamp.

```bash
gcloud config set project shoutoutdemo-5b402
for g in translateRooms turns translateRoomCodes translateRoomPrivate translateThrottle inboxNotifications privacyTokens sinemaAdListings sinemaAdListingPrivate; do
  gcloud firestore fields ttls update expireAt --collection-group="$g" --enable-ttl --async
done
gcloud firestore fields ttls list
```

| Collection group | Why it's safe |
|---|---|
| `translateRooms`, `translateRoomCodes`, `translateThrottle` | Translate-only collections |
| `turns` | BOT DEE rooms also have a `turns` subcollection, but none of those documents carry `expireAt`, so only Translate turns are deleted |
| `inboxNotifications` | Only Translate invites and tokenized receipts / ShoutOut status rows of deleted accounts carry `expireAt`; every other inbox row has no such field and is untouched |
| `privacyTokens` | Token map for deleted accounts; expires with the last receipt |
| `sinemaAdListings`, `sinemaAdListingPrivate` | Si-nema ad network listings only (s3.4.038); every document carries `expireAt` |

Status: **not yet on** (11 Dec 2026). From s3.4.035 a Master Admin can switch them on from **Master Admin → Legal & Retention → Data Retention → Turn on automatic deletion**; the commands above remain the fallback. Translate stays Off + Test until it is.

# ADR 0002 — Receipt retention and tokenization on account deletion

- **Status:** Accepted. Phase 1 built (s3.4.033); phase 2 planned.
- **Date:** 11 Dec 2026
- **Owner:** Don Banyong
- **Diagram:** Lucidchart, [FLOQR receipt retention and tokenization (ADR 0002)](https://lucid.app/lucidchart/20a250e0-9f92-43b3-b576-47ef12246efe/edit) (owner's Lucid account). The Mermaid source below is the same diagram; update both together.
- **Setup guide:** `docs/wiki/Data-Retention-Setup.md`
- **Related:** ADR 0001 (Translate) · `docs/RECORD-OF-PROCESSING.md` A3 · `.cursor/rules/data-governance-retention.mdc`

## Context

When a patron deletes their account, GDPR gives them the right to erasure (Art. 17). FLOQR also has to keep records of what it sold for tax and accounting, and the erasure right doesn't apply to data kept to meet a legal obligation (Art. 17(3)(b)). Before this decision, deletion anonymized the profile but left every Inbox row, including receipts with the patron's email, card digits, checkout IP and approximate location, linked to the account forever.

Owner (11 Dec 2026): resolve it with a tokenization policy: keep a reference and the receipt, not the identity. Owner: make the retention period configurable, document it, and write a setup guide.

The EDPB is clear that tokenized (pseudonymised) data is still personal data while anyone can link it back. So tokenization lowers the risk but doesn't end it: every retained record still needs an end date.

## Decisions

### D1. Receipts are tokenized, everything else in the Inbox is deleted
On account deletion (`requestPatronDelete` and Master Admin `fulfillPatronDelete`), `functions/privacy-retention.js`:
- **Receipts** (`paidShoutoutReceipt`, `paidVipReservReceipt`): `recipientUid` becomes a random token (`ptk_` + 128 random bits). Email and link are cleared. The body keeps only Service, Reference, Venue, Address, Date, Time, Template, Table/section, Screen size, Status, Paid at, Invoice, Total and Stripe payment. Card digits, checkout IP, approximate location and greetings are removed. The title becomes a generic one (it can hold the ShoutOut text), and `shoutoutId`, `orderId`, `reservationId` and `createdByUid` are deleted, because the documents they point to still name the patron. `expireAt` = paid date + retention years.
- **ShoutOut status rows** (`shoutoutStatus`) are tokenized the same way and kept for the same period as an anonymous status history (venue, status, reference), instead of being deleted.
- **All other Inbox rows** for the patron are deleted.
- The step pages through the Inbox until no row names the patron (up to 10,000 rows per run). If rows remain, or any step fails, the `privacyConsents` ticket stays `pending` with a `pendingReason`, and Master Admin re-runs `fulfillPatronDelete`.
- The token is never written to the ticket or returned to the browser: the result carries counts and `tokenIssued` only.

### D2. One protected token map
`privacyTokens/{token}` = `{uid, purpose, receiptCount, retentionYears, expireAt}`. Server-only (rules deny every browser). It exists so FLOQR can answer an audit, a dispute or a chargeback. It is written **before** the first receipt is rewritten (with `expireAt` = now + retention years, the latest any receipt could expire), so a run that stops part-way never leaves a receipt that can't be traced; a re-run reuses the same token, and the end of the run sets the final `receiptCount` and `expireAt`. It expires with the patron's last receipt; after that the receipts can't be linked to anyone.

### D3. Retention period is configurable
Order of precedence (first valid value wins, 1–15 years):
1. Firestore `privacySettings/retention.receiptRetentionYears`, edited in the Firebase console (no deploy needed; read fresh on every deletion).
2. Functions environment `FLOQR_RECEIPT_RETENTION_YEARS` (needs a deploy).
3. Default **7 years**, the financial-record baseline in `docs/RETENTION-SCHEDULE.md` (ISO/IEC 27001 and SOC 2 aligned). It counts as confirmed only when counsel or the accountant fills `confirmedBy` and `confirmedAt`.

The policy counts as confirmed only when `confirmedBy` and `confirmedAt` are filled in. Invalid values are ignored and logged.

### D4. Deletion is automatic
Firestore TTL on `expireAt` deletes tokenized receipts (`inboxNotifications`) and token-map rows (`privacyTokens`). The owner switches the TTL policies on (see the setup guide).

## Data flow

```mermaid
flowchart TB
  DEL["Patron: My Privacy → Request Data Delete<br/>(or Master Admin fulfillPatronDelete)"] --> DSAR["privacy-dsar-functions<br/>anonymize profile, erase Translate, disable Auth"]
  DSAR --> RET["privacy-retention.tokenizeAccountRecords"]
  POL[("privacySettings/retention<br/>receiptRetentionYears (1–15)<br/>else env, else 7")] --> RET
  RET -->|receipts| TOK["Receipt kept, tokenized<br/>recipientUid → ptk_ token<br/>no email / card / IP / location<br/>expireAt = paid date + N years"]
  RET -->|other Inbox rows| GONE["Deleted now"]
  RET --> MAP[("privacyTokens/ptk_…<br/>token → uid, server-only<br/>expires with last receipt")]
  TOK -->|Firestore TTL| END1["Deleted after N years"]
  MAP -->|Firestore TTL| END2["Deleted: receipts no longer linkable"]
  AUD["Audit / dispute / chargeback"] -.->|server-side lookup only| MAP
```

## Cost
Per deleted account: one read per Inbox row plus the policy read, one write per receipt plus one token-map write, one delete per other Inbox row, and one TTL delete per kept row when it expires. At Firestore list prices that's a few thousandths of a cent per deletion; storage for 100,000 tokenized receipts is pennies a month.

## Consequences
- Erasure no longer leaves card digits, IPs or emails on old receipts.
- Receipts stay available for tax and accounting, without identity, for a period the owner controls.
- Re-identification is possible only server-side, for a stated purpose, until the last receipt expires.

## Phase 2 (planned, not built)
1. **Order ledger:** apply the same tokenization to the payment-side copies of a sale: `serviceOrders` (including its stored receipt with card digits and checkout IP), VIP reservations, floqCast requests and entitlements, and the payer fields on `shoutouts`. This touches the Stripe fulfillment path and needs its own PR and tests.
2. **Live accounts:** give every new receipt an `expireAt` when it is written, and backfill existing receipts, so storage limitation applies to active patrons too.
3. **Checkout IP on receipts:** decide whether the IP is needed at all (fraud evidence) and for how long; today it is copied onto the patron's receipt, which conflicts with the residency rule's "do not persist client IP".
4. **Per-country periods** if FLOQR files taxes in more than one country (`privacySettings/retention.byCountry`).

## Open items
| Item | Who |
|---|---|
| ~~Confirm the retention period; fill `confirmedBy` / `confirmedAt`~~ Done (owner, 13 Dec 2026); the value in force is in `privacySettings/retention` | Owner + accountant/counsel |
| ~~Switch on TTL policies~~ Done (owner, 13 Dec 2026) | Owner (setup guide) |
| Phase 2 | Claude, when scheduled |

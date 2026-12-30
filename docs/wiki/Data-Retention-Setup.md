# Data retention setup (receipts, Translate, TTL)

How to set FLOQR's data-retention periods, switch on automatic deletion, and check that it works. Written for the owner or a Master Admin; no code changes needed.

- Decisions behind this: [ADR 0001 Translate](../adr/0001-translate.md) · [ADR 0002 Receipt retention and tokenization](../adr/0002-receipt-retention-tokenization.md)
- Record of processing: [RECORD-OF-PROCESSING.md](../RECORD-OF-PROCESSING.md)
- Firebase project: `shoutoutdemo-5b402`

> This is an engineering guide, not legal advice. Your accountant or counsel sets the retention period.

---

## Quickest way: Master Admin (no console)

**Master Admin → Legal & Retention → Data Retention.** Set the receipt period, who approved it and when, mark counsel review as **Review later** or **Reviewed**, and press **Save and apply** (it asks for a reason). **Turn on automatic deletion** switches on the TTL policies in section 2. Every change is kept in the page's change history. Counsel review never blocks either button. The console steps below still work.

---

## 1. Set the receipt retention period (2 minutes, no deploy)

When a patron deletes their account, FLOQR keeps their receipts for tax and accounting with their identity replaced by a token, and deletes them after the retention period. Until you set a period, FLOQR uses a **7-year placeholder**.

1. Open the [Firebase console](https://console.firebase.google.com/) → project **shoutoutdemo-5b402** → **Firestore Database** → **Data**.
2. **Start collection** (or open it if it exists): `privacySettings`.
3. Document ID: `retention`.
4. Add these fields:

| Field | Type | Example | Meaning |
|---|---|---|---|
| `receiptRetentionYears` | number | `7` | Years to keep a receipt after its paid date. Must be 1–15; anything else is ignored and the fallback is used. |
| `confirmedBy` | string | `Jane Smith, CPA` | Who approved the period. |
| `confirmedAt` | string | `2026-12-15` | When it was approved. |
| `note` | string | `US federal + state; revisit if we file in the EU` | Optional reasoning. |

5. **Save.** The next account deletion uses the new value; there's nothing to deploy.

The policy shows as **confirmed** only when both `confirmedBy` and `confirmedAt` are filled in.

**Changing it later:** the new period applies to deletions from then on. Receipts already tokenized keep the retention date they were given.

### Fallback order
1. `privacySettings/retention.receiptRetentionYears` (this page)
2. Functions environment variable `FLOQR_RECEIPT_RETENTION_YEARS` (set in `functions/.env.shoutoutdemo-5b402`, then deploy)
3. 7 years (built-in default from the [retention schedule](../RETENTION-SCHEDULE.md))

Browsers can't read or change `privacySettings` directly; the Master Admin page goes through FLOQR's server, and the Firebase console still works.

---

## 2. Switch on automatic deletion (TTL), once (2 minutes)

Retention dates only work if Firestore's TTL (time-to-live) policies are on. CI can't do this safely, so it's a one-time step.

1. Open [Google Cloud Shell](https://console.cloud.google.com/?cloudshell=true) (sign in with the Google account that owns the Firebase project).
2. Paste:

```bash
gcloud config set project shoutoutdemo-5b402
for g in translateRooms turns translateRoomCodes translateRoomPrivate translateThrottle inboxNotifications privacyTokens sinemaAdListings sinemaAdListingPrivate clubAdSubscriptions adInvoices adCampaignPrivate doohSimPlays doohFeedPlays doohSimScreens adGamSettings botDeeWhatsNewSeen botDeeFounderTold botDeePatronFeedback venueFloorMapDrafts venueFloorMaps adEventDedupe adHourly adEventThrottle botDeeNameConsents botDeeConsentProof; do
  gcloud firestore fields ttls update expireAt --collection-group="$g" --enable-ttl --async
done
gcloud firestore fields ttls list
```

3. Wait until `ttls list` shows each one as **ACTIVE** (minutes to a few hours). Deletions then happen in the background, usually within 24 hours of a document's `expireAt`.

| Collection | What gets deleted | When |
|---|---|---|
| `translateRooms`, `turns`, `translateRoomCodes`, `translateRoomPrivate` | Translate rooms, what was said, join codes (host-only copy included) | 24 h after the room opens |
| `translateThrottle` | Translate rate-limit counters | 2 h |
| `inboxNotifications` | Translate invites; tokenized receipts and ShoutOut status rows of deleted accounts | With the room; after the receipt retention period |
| `privacyTokens` | Token → account links for deleted accounts | With the account's last receipt |
| `doohSimPlays`, `doohFeedPlays`, `doohSimScreens` | DOOH test feed: ad requests and plays; test ads shown in the app (no uid); test screen setups | Plays 90 days; screens 1 year after the last change |
| `adEventDedupe`, `adEventThrottle` | FloqMedia Ads view/click counting only (s3.5.001); hashed keys, every document carries `expireAt` (1 hour / 10 minutes) |
| `botDeeWhatsNewSeen` | When a patron last asked BOT DEE "what's new" | 12 months after their last ask |
| `botDeeFounderTold` | When BOT DEE last told a patron the founder story | 24 hours after the last telling |
| `botDeePatronFeedback` | Feedback patrons sent through BOT DEE, and open drafts | 12 months after sending; drafts 1 hour |
| `venueFloorMapDrafts` | Floor-map drafts published from Spatial Studio to a venue | 180 days, or until replaced or discarded |
| `venueFloorMaps` | VIP reserV maps a venue admin turned off | 180 days after Turn off (live maps stay) |
| `pageUpdateLinks`, `pageUpdates`, `providerContacts`, `pageUpdateThrottle` | Provider update forms and first messages | 30 days; 180 days, 90 days or 2 years; 1 to 3 years; 2 hours |
| `botDeeNameConsents` | Friends' first names BOT DEE may remember | 24 hours if not agreed; 12 months after agreeing |
| `botDeeConsentProof` | Proof of each friend's consent (statement; voice clip for spoken consent) | Same as the consent |
| `sinemaAdListings`, `sinemaAdListingPrivate` | Si-nema ad network listings and their contact / Stripe record | Drafts 90 days after the last edit; unpaid checkouts 30 days; open listings 3 years after the last change; closed listings 2 years |
| `clubAdSubscriptions` | Advertising accounts (s3.6.011, s3.6.013): accepted terms and price, plan, status, Stripe references; name and email of an outside company | 2 years after the paid period ends or the last use; unpaid checkouts and unaccepted invitations 30 days |
| `messageOptOuts` | Who said stop to texts, WhatsApp or marketing email (hashed) | 5 years after the stop |
| `trackingIds` | The random id used for event tracking | 13 months, then a new one |
| `adClicks` | Which ad brought a patron to FloqR, if they agreed | 90 days |

Only documents that have an `expireAt` field are affected. Other Inbox messages and BOT DEE room turns have no `expireAt` and are never touched.

**Console alternative:** Firestore → **Time-to-live** → **Create policy** → collection group (one of the seven above) → timestamp field `expireAt`.

---

## 3. Check it works (5 minutes, test account)

1. Sign in with a **test** patron that has at least one paid receipt in its Inbox (or use a test-mode Stripe purchase).
2. **My Privacy → Download My Data**: the export includes `inboxNotifications:recipientUid` and, if the account used Translate, a `translate` section.
3. **My Privacy → Request Data Delete** (type `delete`).
4. In the Firebase console:
   - `privacyConsents`: the newest `deleteRequest` row shows `status: completed` and an `erased` map, e.g. `retention.receiptsTokenized: 1`, `retention.tokenIssued: true`, `retention.retentionYears: 7`, `retention.policySource: "firestore"`. The token itself is not on the ticket. If it shows `status: pending`, read `pendingReason` and re-run **Fulfill delete** from Master Admin.
   - `inboxNotifications`: the receipt now has `recipientUid: ptk_…`, `pseudonymized: true`, an empty `recipientEmail`, no card / IP lines in `body`, a generic `title`, no `shoutoutId` / `orderId` / `reservationId`, and an `expireAt` date.
   - `privacyTokens/ptk_…`: one row with the test uid and the same `expireAt` as the last receipt.

---

## 4. Re-identifying a tokenized receipt (audit, dispute, chargeback only)

1. Have a written reason (auditor request, Stripe dispute id, chargeback).
2. Firebase console → `privacyTokens` → open the document named by the receipt's `recipientUid`. The `uid` field is the deleted account.
3. Record who looked and why in the audit log or ticket. Don't copy the uid anywhere else.

After the token row expires, the receipt can't be linked to anyone; that's intended.

---

## 5. When something looks wrong

| Symptom | Likely cause | Fix |
|---|---|---|
| `retention.policySource` is `default` although you set a value | Value outside 1–15, or stored as a string | Make `receiptRetentionYears` a **number** between 1 and 15 |
| Receipts past their date still exist | TTL policy not ACTIVE, or deletion not run yet | Check `gcloud firestore fields ttls list`; allow up to 24 h |
| `erased.retention.error` on a ticket | Firestore error during deletion | Master Admin re-runs `fulfillPatronDelete` for the ticket; it's safe to run twice |
| `erased.retention.more: true` | Patron had more than 500 Inbox rows | Re-run `fulfillPatronDelete` until `more` is false |

---

## Not covered yet (ADR 0002 phase 2)
Receipts of **active** accounts don't have a retention date yet, and payment-side records (`serviceOrders`, VIP reservations, floqCast) aren't tokenized on deletion yet.

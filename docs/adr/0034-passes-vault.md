# ADR 0034: Passes Vault

Status: Accepted (s3.5.080, extended in s3.5.090)

## Context
Owner, Dec 24 2026: every patron has a pass or ticket vault. A booking that needs 10 passes shows 10, grouped by club, venue or event, then by event date, with their details and the ability to reassign them.

## Decision
- **Feature & Orders → Passes Vault**, shown to every patron. Upcoming first, past passes folded away.
- Grouping: venue, club or event name → event date → booking → one ticket per person.
- A table for N is ticket 1 (the owner) and N-1 guest seats. A free seat is worked out from the party size; nothing is stored until it is assigned.
- Each ticket is a wallet-style pass. Each card shows its code on the right. Tapping it opens its details, where Assign, Reassign and Revoke live.
- **Select** picks tickets across bookings for **Send to group** (same send options, one person per ticket, sent one at a time) or bulk **Revoke**.
- **Assign** and **Reassign** use the ADR 0031 send form. Reassign (`distributePass` with `replacePassId`) stops the old pass only after the new one exists. Used passes cannot be reassigned.
- Tickets follow the patron's site theme and language, in the vault and on the pass page (owner, Dec 24 2026).
- Only the table owner assigns, reassigns or revokes. A guest holding a pass can ask the owner to pass it on (see Transfers).
- The QR, Assign and Revoke moved here from Guest List & reserV, which now shows booking status only.
- Guest-pass queries read up to 500 rows (were 40 and 80): reassigning leaves voided rows behind, and a small limit could miss a live pass.

## Data protection
`passTransferSettings/{venue}` holds only the on/off setting and dates, with no personal data. A guest's request is stored on their guest pass as `transferRequest` (new holder's name, and contact or FloqR friend id), removed when approved, declined or cancelled, and otherwise deleted with the pass by its 30-day TTL. The owner's Inbox notice carries the same `expireAt`. Export and erasure cover the person named in a request. The vault shows the patron's own passes, and to a table owner the guest name and contact they entered. A reassigned pass is a voided guest pass and keeps its 30-day TTL (ADR 0031, Record of Processing A21). Export and erasure are unchanged. Retention of all passes is set out under Retention (s3.5.096).

## Flow
Lucidchart: https://lucid.app/lucidchart/82ff4d5c-4cf5-4a57-9172-b4cd3a540b55/edit

```mermaid
flowchart LR
  A[Passes Vault] --> B[Venue, club or event] --> C[Event date] --> D[One ticket per person]
  D -->|yours| E[Code on the card]
  D -->|free seat| F[Assign] --> H[distributePass]
  D -->|unused guest| G[Reassign or Revoke] --> H
```

## One code per pass

- Owner, Dec 24 2026: guest tickets show their QR code to the table owner.
- The code is rebuilt from the pass id and a random key in `serverSecrets/passQr`, which only Functions can read. Passes still store only a hash. Showing or re-sending a pass no longer changes its code.
- Sending a pass to a contact other than the named guest gives it a new code.
- Owner and guest hold the same code. The door admits it once.
- The code holds no personal data. The pass record names the table owner who issued it.
- Guest passes made before this change have no Show QR button in the vault; reassigning one gives it the new kind of code.

## Transfers

- Owner, Dec 24 2026: a guest can hand their ticket on once the table owner approves. Tickets and passes are transferable at every club, venue and event unless its managers turn it off.
- Venue managers set it in Club Admin, Passes: for the whole venue, or for one date (passes are not linked to event records, so an event is set by its date).
- With transfers off, nobody can reassign a named ticket, hand it on, or re-send it to a different contact. A ticket the owner revokes stays used up, so revoke and re-send cannot move it. Assigning a never-used seat still works.
- A guest asks from their own ticket (FloqR friend, text message, WhatsApp or email). The owner is told in their FLOQR Inbox and approves or declines on that ticket. Approving makes a new pass and stops the old one.
- Only guests who hold the ticket in their own vault (sent to them as a FloqR friend) can ask. A guest who was sent only a link cannot yet.

Lucidchart: https://lucid.app/lucidchart/2e4cacfb-5f9c-4c8a-9638-e18b023401f3/edit

```mermaid
flowchart LR
  G[Guest opens own ticket] --> T{Transfers on for venue and date?}
  T -->|no| X[Ticket stays with the guest]
  T -->|yes, default| R[Hand on: ask the table owner]
  R --> O{Table owner decides}
  O -->|Decline or guest cancels| K[Request removed]
  O -->|Approve| N[New pass sent to new holder]
  N --> V[Old pass stops working]
```

## Four pass types, claim by scan, one send screen (s3.5.090)
Owner, Dec 24 and 25 2026.
- Types: **VIP Table Pass** (comes with a VIP reserV table), **VIP Door Pass** (bought on its own), **Event Ticket**, **Guest Pass** (joining a guest list). Each has its own colour and outline; status has its own colour.
- The code on a vault card is a **claim code**, signed by the server, not the door code. Scanning it opens `pass.html`, where a signed-in patron asks for the pass. The holder (or the table owner) approves. The door code is behind "Door code" in the pass details.
- One send screen: add people one at a time (SMS for US and Canada, WhatsApp, Email, FloqR mail), then one Send. Groups can be saved.
- FloqR mail search returns public profiles only.
- Guest Pass is issued when the list is joined: the app has no guest list approval step today.
- VIP Door Pass: offered at the top of VIP reserV, on the guest list, and booked by BOT DEE in chat. The venue sets the price (Club Admin, Passes); with no price it is not sold. Stripe takes payment and the server issues the pass after payment. A sandbox refund voids it.
- Storage: saved groups (`passGroups/{uid}`) hold names with a phone number, email or account and are deleted one year after the last change; export and erasure include them. Door Pass records hold no email. Record of Processing A21b.
- Open: server messages (Inbox, text, email, BOT DEE replies) are in English; EU residency unchanged from A21.

Lucidchart: https://lucid.app/lucidchart/aa8f7413-aaec-4c3e-8253-ba9efe68eaf4/edit

```mermaid
flowchart TD
  S[Scan card code] --> Q[Ask for the pass] --> O{Holder or table owner approves?}
  O -->|yes| M[Pass moves, new code]
  O -->|no| K[Request removed]
  V[VIP reserV, guest list or BOT DEE] --> R{Price set?}
  R -->|yes| X[Stripe checkout] --> D[VIP Door Pass issued]
  G[Join a guest list] --> P[Guest Pass per name]
```

## Retention and the EU AI lock (s3.5.096)

Owner, Dec 25 2026: the retention period is a Master Admin setting.

- **Master Admin → Legal & Retention → Data Retention**, Delete passes after expiry: 7 to 365 days, default 30. There is no statutory number; GDPR Art. 5(1)(e) requires a period that is justified and recorded. _Counsel to confirm._
- Every pass gets `expireAt` (TTL group `passes`). A pass with no date counts as ending a year after it was made (a table guest pass: the day it was made).
- A changed period applies to stored passes on save. `passRetentionSweep` runs daily for passes stored before this release and retries failures. A shorter period deletes passes already past it within about a day.
- Checking in a bought VIP Door Pass copies the pass id and time to its order (`serviceOrders.doorCheckIns`) as proof of entry for a card dispute. It follows the order's retention.
- Past passes leave the Passes Vault once deleted. Receipts stay.
- The privacy page reads the number in force (`getPublicRetention`, one number, no sign-in).
- EU AI lock: `privacySettings/aiRouting.euAiReady` alone no longer opens anything. The server must also confirm an EU endpoint (`functions/eu-ai-core.js`, false until the Vertex AI move). Data Retention shows the state; it is not a switch.

Lucidchart: https://lucid.app/lucidchart/c7fe3d54-6cb2-4b49-8ec1-d0e2c2fb9da8/edit

```mermaid
flowchart TD
  M[Master Admin sets days, 7 to 365, default 30] --> S[Saved period]
  S --> N[New pass gets a delete date]
  S --> E[Stored passes are re-dated on save and daily]
  C[Door check-in of a bought pass] --> P[Time copied to the payment record]
  P --> D[Automatic deletion removes the pass]
  N --> D
  E --> D
  S --> V[Privacy page shows the number]
```

## VIP Door Pass chat, placement and link (s3.6.003)

Owner, Dec 25 2026: the offer had no working flow and started before a club was chosen.

- BOT DEE asks for the club, the night and the number, confirms the total, and makes the Stripe link only on "yes". "Tomorrow", a weekday or "Dec 31" work. Replies are in English.
- The unfinished order (club, night, number) sits in `botDeeThreads/{uid}.headlessDoorDraft`. It counts for 30 minutes, is removed on "no", on a new subject or once the link is made, and goes with the chat thread.
- VIP reserV shows the offer only for a chosen club that sells the pass, under the club name. "Copy link to this offer" copies `vip.html?location=<club id>`, which holds no patron data.

Lucidchart: https://lucid.app/lucidchart/20802357-13fe-45f9-8ec1-349fe0c2b62b/edit

```mermaid
flowchart TD
  A[I would like a door pass] --> B{Club known?}
  B -- no --> C[Ask the club] --> B
  B -- yes --> S{Selling?}
  S -- no --> X[Say so and stop]
  S -- yes --> N[Ask night, then number]
  N --> T[Confirm total]
  T -- yes --> L[Stripe payment link]
  T -- no --> X
```

## Roadmap

- **Add to Apple Wallet and Google Wallet** (owner, Dec 24 2026: yes). Not built. Waits on the move to floqr.app, an Apple Developer Program membership with a Pass Type ID certificate, and a Google Wallet issuer account with publishing access. Pass details would be held by Apple and Google, so it needs its own decision record and a data-governance review first.

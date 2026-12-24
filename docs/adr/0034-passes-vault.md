# ADR 0034: Passes Vault

Status: Proposed (s3.5.080)

## Context
Owner, Dec 24 2026: every patron has a pass or ticket vault. A booking that needs 10 passes shows 10, grouped by club, venue or event, then by event date, with their details and the ability to reassign them.

## Decision
- **Feature & Orders → Passes Vault**, shown to every patron. Upcoming first, past passes folded away.
- Grouping: venue, club or event name → event date → booking → one ticket per person.
- A table for N is ticket 1 (the owner) and N-1 guest seats. A free seat is worked out from the party size; nothing is stored until it is assigned.
- Each ticket is a wallet-style pass. Tapping it opens its details, where Show QR, Assign, Reassign and Revoke live.
- **Select** picks several tickets of one booking for **Send to group** (same send options, one person per ticket, sent one at a time) or bulk **Revoke**.
- **Assign** and **Reassign** use the ADR 0031 send form. Reassign (`distributePass` with `replacePassId`) stops the old pass only after the new one exists. Used passes cannot be reassigned.
- Tickets follow the patron's site theme and language, in the vault and on the pass page (owner, Dec 24 2026).
- Only the table owner assigns, reassigns or revokes. A guest holding a pass can ask the owner to pass it on (see Transfers).
- The QR, Assign and Revoke moved here from Guest List & reserV, which now shows booking status only.
- Guest-pass queries read up to 500 rows (were 40 and 80): reassigning leaves voided rows behind, and a small limit could miss a live pass.

## Data protection
`passTransferSettings/{venue}` holds only the on/off setting and dates, with no personal data. A guest's request is stored on their guest pass as `transferRequest` (new holder's name, and contact or FloqR friend id), removed when approved, declined or cancelled, and otherwise deleted with the pass by its 30-day TTL. The owner's Inbox notice carries the same `expireAt`. Export and erasure cover the person named in a request. The vault shows the patron's own passes, and to a table owner the guest name and contact they entered. A reassigned pass is a voided guest pass and keeps its 30-day TTL (ADR 0031, Record of Processing A21). Export and erasure are unchanged. Open: retention of table passes, which the vault lists under past passes.

## Flow
Lucidchart: https://lucid.app/lucidchart/82ff4d5c-4cf5-4a57-9172-b4cd3a540b55/edit

```mermaid
flowchart LR
  A[Passes Vault] --> B[Venue, club or event] --> C[Event date] --> D[One ticket per person]
  D -->|yours| E[Show QR]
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

## Roadmap

- **Add to Apple Wallet and Google Wallet** (owner, Dec 24 2026: yes). Not built. Waits on the move to floqr.app, an Apple Developer Program membership with a Pass Type ID certificate, and a Google Wallet issuer account with publishing access. Pass details would be held by Apple and Google, so it needs its own decision record and a data-governance review first.

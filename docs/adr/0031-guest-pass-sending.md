# ADR 0031: Sending guest passes

Status: Proposed (s3.5.071)

## Context
A table owner could not find how to share passes after buying a table (owner, Dec 24 2026). The send form was only under My Profile, had no FloqR friends option, and emailed passes were written to a `mailOutbox` collection that nothing in the repository reads.

## Decision
- The door pass page shows one **Send to friends** link to the signed-in table owner. It opens the existing form without reissuing the table QR.
- The form sends to a FloqR friend (Inbox), SMS, WhatsApp, email, or gives a link.
- Friends are mutual Mingl friends, blocked pairs excluded, checked on the server (`listPassFriends`, `distributePass`).
- An Inbox pass only goes to the account the pass was made for.
- Email goes through SendGrid with the body left out of the mail log. A failed or dry-run send is reported, with the link to share by hand.

## Data protection
Guest passes and pass Inbox notices are deleted 30 days after expiry (Firestore TTL). Export and erasure include passes. See Record of Processing A21. Open: retention of table passes, EU residency, counsel review of the legal basis.

## Flow
Lucidchart: https://lucid.app/lucidchart/2ca0bf8b-2134-469a-be1b-bfcc48338a11/edit

```mermaid
flowchart LR
  A[Door pass page] -->|owner only| B[Send form]
  B --> C{Send by}
  C -->|FloqR friend| D[distributePass] --> E[Friend's Inbox]
  C -->|SMS or WhatsApp| F[Twilio]
  C -->|Email| G[SendGrid]
  C -->|Link| H[Owner shares it]
```

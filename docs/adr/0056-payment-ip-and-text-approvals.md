# ADR 0056: Checkout IP addresses, and replies to ShoutOut alerts

Status: accepted (s3.6.059). Decided by the owner, Donald Banyong, on Dec 29 2026.

## Context
The owner's rule is that IP addresses may be stored only in protected security logs, with a time limit (ADR 0055). Orders and receipts held the checkout address with no end date.

A venue can approve or reject a ShoutOut by replying to the alert with its code of the day. With more than one ShoutOut waiting, the reply didn't say which one it meant.

## Decision

### Checkout IP addresses
- Kept in `paymentIpLog`, one record per order, written and read only by the server. Never on the order, the receipt or the ShoutOut.
- Kept 12 months, or until 120 days after the event for something booked ahead, if that is later. An open card dispute pauses deletion. After account deletion, 120 days.
- Master Admin opens one at a time with a reason; each opening goes in the audit log.
- The order keeps the two-letter billing country Stripe reports, for sales tax.
- Recording never blocks a payment.

### Replies to alerts
- Each alert carries a three-digit number. The reply is `APPROVE code number` or `REJECT code number`.
- One ShoutOut waiting: the number can be left out. Several waiting and no number: nothing changes, and the reply lists them.
- Replies must be signed by Twilio, as ad messages already are.
- Five wrong codes pause replies from that phone for one hour, and the venue's admins get an Inbox message. The website keeps working.
- The code of the day is shown only in Club Admin, not sent in the test alert.
- Two venues can share one alert phone.

## Why 12 months
| Source | What it says |
|---|---|
| [Visa Compelling Evidence 3.0, in Stripe's guide](https://docs.stripe.com/disputes/api/visa-ce3) | A matching purchase IP address on earlier payments 120 to 365 days before a dispute helps show the cardholder paid |
| [Stripe: how disputes work](https://docs.stripe.com/disputes/how-disputes-work) | Disputes usually come within 120 days, counted from the event for bookings |
| GDPR Art. 5(1)(c) and (e); Cal. Civ. Code 1798.100 | Keep only what the purpose needs, for as long as it needs it |

Counsel has not reviewed the period, the legal basis or the notice.

## Rejected
- No IP addresses on payments: weakens the answer to card disputes.
- The address on the receipt for 7 years: tax records don't need it.
- Always approving the newest ShoutOut: another one can arrive while staff are typing.

## Data
`docs/RECORD-OF-PROCESSING.md` A32. Automatic deletion: `expireAt` on `paymentIpLog` and `clubTextApprovals`.

## Diagram
Not needed: see the table in `docs/FEATURE-WIRING.md`.

# ADR 0044: One email sender, set in Master Admin

Status: proposed (s3.6.016). Owner's request: Dec 26 2026. Replaces pull request #413.

## Context
The sender address was written in 11 places. Most used `floqr.com`, which SendGrid has not verified, and sign-in codes defaulted to a personal mailbox. Changing it meant a full deploy.

## Decision
- `mailSettings/sender` holds one address. `sendSystemMail`, which every FLOQR email goes through, reads it and ignores any other. Default: the `floqr.app` login address.
- Master Admin → Features → Twilio / SendGrid → Email Sender changes it, with SOS2FA and a reason, in the audit log. A change reaches every server within a minute, without a deploy.
- Before saving, FLOQR asks SendGrid whether the domain or address is verified. Not verified: refused. No answer (account under review): saved, and the page says it could not be checked.
- If SendGrid refuses the saved address when sending, that email is sent again from the default, so sign-in codes still arrive.
- "Send me a test email" goes to the signed-in Master Admin only and shows SendGrid's reason when it fails.

## Rejected
- A sender per kind of email: more settings to verify, and one wrong one is easy to miss.
- Reading the address from the deploy settings: each change would need a deploy.

## Data
One address and the email of the Master Admin who changed it. No patron data. Kept while it is in use.

## Diagram
Not needed: one setting read by one function.

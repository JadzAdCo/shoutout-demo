# FLOQR retention schedule (ISO/IEC 27001 and SOC 2 aligned)

Owner decision (12 Dec 2026): base retention on ISO/IEC 27001 and SOC 2 practice instead of an unexplained placeholder.

**What the standards do and don't say.** Neither ISO/IEC 27001 (Annex A 5.33, protection of records; 5.34, privacy and PII; 8.10, information deletion) nor SOC 2 (Confidentiality C1.2, Privacy P4.2 and P4.3) fixes a number of years. They require a **documented, approved retention schedule that matches legal and contractual duties, is enforced, and leaves evidence**. The numbers below are FLOQR's schedule under that requirement. The legal minimum for financial records is set by tax and accounting law, so counsel or the accountant still confirms the receipt period.

| Record | Retention | Why | Enforced by |
|---|---|---|---|
| Tokenized receipts and ShoutOut status rows of deleted accounts | **7 years** from the paid date | Common financial-record baseline (tax/accounting); ISO 27001 A.5.33 | `expireAt` + Firestore TTL on `inboxNotifications` |
| `privacyTokens` (token → account) | Until the last receipt it maps expires | Audit, dispute, chargeback only | `expireAt` + TTL on `privacyTokens` |
| Translate rooms, turns, invites | 24 hours (a scheduled room: 24 hours after its start, max about 8 days) | Data minimization (A.5.34) | `expireAt` + TTL |
| Deletion tickets (`privacyConsents`) | Keep as audit evidence; review yearly | SOC 2 evidence that requests were handled | Manual yearly review |
| Security and audit logs | 12 months minimum | SOC 2 Type II observation window | Log retention setting |

**How to change it.** Master Admin → Legal & Retention → Data Retention: set the years (1–15) and who approved it, then **Save and apply**. The owner can approve it; counsel review is a "Review later" flag that doesn't block anything. No deploy is needed. Console steps: `docs/wiki/Data-Retention-Setup.md`.

**Review.** Re-approve this schedule once a year (ISO 27001 clause 9.3 management review) and when a new data store is added.

**Status.** 7 years is in force as the default. No attorney is engaged yet, so counsel review is **deferred, not a blocker**: when counsel is available, review the receipt period (and the Art. 17(3)(b) legal basis in `docs/RECORD-OF-PROCESSING.md`) and change the value in `privacySettings/retention` if needed. Nothing needs a deploy to change it.

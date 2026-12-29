# ADR 0055: ShoutOut evidence log, and where IP addresses may be stored

Status: accepted (s3.6.055). Decided by the owner, Donald Banyong, on Dec 29 2026.
**Only the owner changes this decision.** An AI agent or contributor who thinks it should change asks first and does not edit the rule files that point here.

## Context
A ShoutOut is a public post, like a post on X. If someone disputes one, FLOQR must be able to show who sent it, what it said, when, and who approved it. The owner asked for this to follow ISO/IEC 27001 and NIST SP 800-53 Rev. 5.

The repository also carried a rule, "Do not persist client IP". It was written on Nov 14 2026 (commit 9989132e9) by an AI coding agent while it recorded the owner's requirement to keep European patrons' data in Europe. It sat under the same "Owner requirement" heading, so later work treated it as the owner's own. The owner has said they never set it.

## Decision

### IP address rule (replaces "Do not persist client IP")
**IP addresses may be stored only in protected security logs, with a time limit.**
- Protected: written by the server, not readable by patrons or venues, opened only by Master Admin.
- Time limit: 12 months for the ShoutOut evidence log. Any other log states its own limit.
- Still not allowed: an IP address on `users`, on a ShoutOut, or on any other patron or venue record.

### Evidence log
- One new entry per event: sent, saved, edited, approved, rejected, ended, cancelled, deleted, checkout started, legal hold on or off, and every time staff open the log.
- Each entry has: who (the account Firestore or the sign-in token confirms, contact details at the time, sign-in method), what (action, old and new status), the text and a SHA-256 fingerprint of the content and of the uploaded photo or video, when (server time, UTC), where (venue, and for a person's own request the IP address and browser), and the result.
- Entries are only added. Each one carries the hash of the one before it, so a change or a gap shows. A copy of each hash goes to Cloud Logging. A daily job checks the chain.
- An approval by text message records the phone number and message id. It is marked as not confirmed by sign-in, because the proof is the club's code of the day.
- Never recorded: sign-in codes, card numbers, precise location.

### Three records per event
| Collection | Holds | Kept |
|---|---|---|
| `shoutoutEvidence` | The linked entry: action, time, status, fingerprints. No name, contact, text or IP address | 7 years |
| `shoutoutEvidenceDetails` | Who, and the text | 7 years, or 90 days after the account is deleted |
| `shoutoutEvidenceSources` | IP address and browser | 12 months, or 90 days after the account is deleted |

The linked entry holds a salted hash of the other two. They can be deleted on time and the chain still checks out. A legal hold pauses deletion of all three, and of the media, for that ShoutOut.

## Why
| Source | What it asks for | Here |
|---|---|---|
| NIST AU-3 | What, when, where, source, outcome, identity | Fields above |
| NIST AU-3(3), ISO 27001 A.5.34 | Limit personal data in audit records | IP address and identity kept apart, each with its own end date |
| NIST AU-8, ISO 27001 A.8.17 | Reliable time | Server time, UTC |
| NIST AU-9, AU-9(3), ISO 27001 A.5.33 | Protect logs, with cryptography | Server-only, add-only, linked by hash |
| NIST AU-10 | Non-repudiation | Confirmed identity tied to a fingerprint of the content |
| NIST AU-11, ISO 27001 A.5.28, A.8.15 | Keep logs long enough, collect evidence | 7 years, legal hold |

**Why 12 months for IP addresses:** an address is only useful while the internet provider can still match it to a customer, and complaints about a public post usually arrive within months. 12 months is also the top of the 6 to 12 month range the French regulator (CNIL) recommends for logs. The owner chose it over 90 days and over keeping none.

This log supports those controls. It is not a certification, and counsel has not reviewed it.

## Rejected
- No IP addresses: the account alone does not show where a disputed post came from.
- IP addresses for 7 years: more personal data than the purpose needs.
- One record per event: an IP address could not be deleted without breaking the chain.
- Blocking a ShoutOut when the log fails: the ShoutOut matters more. The Firestore trigger retries for a day instead.

## Not covered
Payment orders keep the checkout address with the payment record. That is a separate decision for the owner.

## Data
Purpose, legal basis, retention and rights: `docs/RECORD-OF-PROCESSING.md` A31. Automatic deletion: `expireAt` on all three collections.

## Diagram
Not needed: every writer calls `functions/shoutout-evidence-functions.js` (`docs/FEATURE-WIRING.md`).

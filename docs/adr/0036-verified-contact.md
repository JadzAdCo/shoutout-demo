# ADR 0036: Verified email and mobile

Status: proposed (owner request, Dec 25 2026)
Diagram: https://lucid.app/lucidchart/69f900ef-91b3-4f11-8fd6-af05779f6970/view

## Context
Email and mobile are required profile fields, but a patron who signs in by mobile can type any email, and one who signs in with Google can type any mobile. Nothing proved either. A typed email could not be used safely, and a patron who later tried it to sign in got a second account (Yves, Dec 24 2026).

## Decision
- A contact is **verified** only when Firebase Auth holds it as confirmed: the emailed link (`verifyBeforeUpdateEmail`) or the texted code (`linkWithPhoneNumber`, SMS; WhatsApp where the code is delivered that way). A typed-only email or number is "not verified" and FLOQR does not use it.
- `syncVerifiedContact` (callable) reads the Auth record and writes `emailVerified`, `phoneVerified` and their times on `users/{uid}`. All are backend-only in `firestore.rules`.
- One account per verified email: `emailIndex/{e + SHA-256 of the email}` → uid, written only by Functions; the address itself is never stored in the index. A second account verifying the same email gets `email_in_use` and the existing duplicate-account flow (ADR 0017) decides. Mobiles already have `phoneIndex`.
- While one is missing, "My Profile" in the profile menu and the profile card blink red (owner decision Dec 25 2026: no banner). In My Profile each contact has one compact row with one button.
- Reminder: a system message in the patron's inbox, fixed id `contactVerify_{uid}_{kind}`, at most once a day per kind, removed when verified.
- The Age Reviews lookup (ADR 0034) also finds a patron by profile email, username or @handle.

## Data governance (Record of Processing A23)
Purpose: prove that FLOQR's email and mobile for a patron are theirs. Data: two booleans, two times, a reminder time, a hashed email index. Retention: life of the account; the index entry and reminders are erased with it (`privacy-dsar-functions.js`, tested). Export: the verification fields are in the profile export. `privacy.html` says so in 11 languages. No new collection needs a TTL: the index lives with the account.

## Not in this release
The email-login redirect to SMS (release 2, ADR 0037). Existing typed emails and numbers start as "not verified" until the patron verifies; emails that came from Google, Microsoft or Facebook sign-in are verified by Auth already.

## Consequences
- Patrons who sign in with Firebase email or Google are verified at once; mobile-only patrons see the red blink until they confirm an email.
- `verifyBeforeUpdateEmail` may ask for a recent sign-in; the patron is told to sign in again.
- A verified email also becomes the Auth email, so the existing email-code login finds the same account instead of making a new one.

# ADR 0065: Passkeys for SOS2FA

Status: proposed (s3.7.010). The owner asked for it on Dec 30 2026: "lets build one... and use that for SOS2FA".

## Context
SOS2FA is the second step before Entity Management and the other protected Master Admin pages. It sent a six-digit code by text or email. Someone who takes over a phone number or a mailbox receives those codes.

## Decision
- A Master Admin unlocks SOS2FA with a passkey: a fingerprint, face or PIN on a device, or a security key. The server requires that check every time (user verification).
- The passkey is used **on its own**. If a code still worked beside it, an attacker would use the code.
- Codes stay until the account has **two passkeys on floqr.app**. Then they turn off for that account, in the server, for good. Unlocks that a code opened end at that moment.
- The first passkey needs any SOS2FA unlock. Each later one, and each removal, needs an unlock by passkey or recovery key. Once codes are off, the last two can't be removed.
- Two buttons add a passkey: **Add this device**, and **Add a phone or security key**. The second skips the computer's own passkey, because Windows otherwise opens Windows Hello and hides the phone choice (found on the test site, Dec 30 2026).
- Phones are strict about the request, so it always carries a display name, asks for a passkey the phone can find by itself, and offers ES256 first.
- Server check: `@simplewebauthn/server`. Each challenge works once and for five minutes.

## Synced passkeys
Windows and iPhones can save a passkey in the owner's Microsoft or Apple account, which copies it to their other devices. Whoever takes over that account may then get closer to the passkey. FloqR accepts these passkeys and shows which ones can sync. A physical security key doesn't sync. Whether Master Admin should require one is the owner's open decision.

## Two addresses
A passkey belongs to one domain. Master Admin runs on jadzadco.github.io today and moves to floqr.app. Passkeys can be added on both, but only the ones on floqr.app count toward turning codes off. Otherwise the move would lock the owner out. A floqr.app passkey also works on admin.floqr.app.

**Until Master Admin runs on floqr.app, codes keep working, so passkeys add convenience but not yet protection.**

## Lost passkeys
- One lost: unlock with the other, remove the lost one, add a new one.
- Both lost: sign in to Master Admin and enter the **recovery key**.

## Recovery key
The owner agreed on Dec 30 2026 ("I like your recommendation. Lets go"). It follows NIST SP 800-63B-4, section 4.2.1.
- Issued when codes turn off, with the second passkey. 160 random bits, shown once to print or write down. FloqR stores only its hash.
- It works once, only after a normal Master Admin sign-in, with five tries an hour. Using it shows a new key straight away, so an interrupted recovery can't lock the owner out.
- An unlock by passkey or recovery key can make a new key, which cancels the old one.
- Using or replacing it is logged and emailed to the account. The email is best effort: it isn't sent while SendGrid is unpaid, so the page also shows when a key was last used.
- The shared recovery code stops working for an account once its codes are off, and unlocks it opened end. For other accounts it still ends on Jan 16 2027.
- Key and passkeys all lost: someone with Google Cloud access deletes `sos2faPasskeyAccounts/{uid}`. That turns codes back on, so it must be logged and followed by adding two passkeys.

## What this doesn't cover
SOS2FA is a second step for protected pages. Signing in to Master Admin itself is unchanged, and so is what the database rules allow a signed-in Master Admin to read.

## Rejected
- Passkey plus a code: more work, and no safer than a passkey that checks the person.
- Recovery key in a phone wallet: it would sit on the phone that was lost, and passes can be shared as full copies.
- Authenticator app codes: a fake page can still ask for them.

## Data
`docs/RECORD-OF-PROCESSING.md` A35. Staff only, so the patron privacy notice doesn't change.

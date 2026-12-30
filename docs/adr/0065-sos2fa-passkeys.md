# ADR 0065: Passkeys for SOS2FA

Status: proposed (s3.7.008). The owner asked for it on Dec 30 2026: "lets build one... and use that for SOS2FA".

## Context
SOS2FA is the second step before Entity Management and the other protected Master Admin pages. It sent a six-digit code by text or email. Someone who takes over a phone number or a mailbox receives those codes.

## Decision
- A Master Admin unlocks SOS2FA with a passkey: a fingerprint, face or PIN on a device, or a security key. The server requires that check every time (user verification).
- The passkey is used **on its own**. If a code still worked beside it, an attacker would use the code.
- Codes stay until the account has **two passkeys on floqr.app**. Then they turn off for that account, in the server, for good. Unlocks that a code opened end at that moment.
- The first passkey needs any SOS2FA unlock. Each later one, and each removal, needs an unlock by passkey. Once codes are off, the last two can't be removed.
- Server check: `@simplewebauthn/server`. Each challenge works once and for five minutes.

## Two addresses
A passkey belongs to one domain. Master Admin runs on jadzadco.github.io today and moves to floqr.app. Passkeys can be added on both, but only the ones on floqr.app count toward turning codes off. Otherwise the move would lock the owner out. A floqr.app passkey also works on admin.floqr.app.

**Until Master Admin runs on floqr.app, codes keep working, so passkeys add convenience but not yet protection.**

## Lost passkeys
- One lost: unlock with the other, remove the lost one, add a new one.
- Both lost: the existing recovery code works until Jan 16 2027. After that, someone with Google Cloud access deletes `sos2faPasskeyAccounts/{uid}`. That turns codes back on for that account, so it must be logged and followed by adding two passkeys.

## What this doesn't cover
SOS2FA is a second step for protected pages. Signing in to Master Admin itself is unchanged, and so is what the database rules allow a signed-in Master Admin to read.

## Rejected
- Passkey plus a code: more work, and no safer than a passkey that checks the person.
- Authenticator app codes: a fake page can still ask for them.

## Data
`docs/RECORD-OF-PROCESSING.md` A35. Staff only, so the patron privacy notice doesn't change.

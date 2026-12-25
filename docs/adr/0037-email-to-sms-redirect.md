# ADR 0037: A verified email sends a mobile patron to mobile sign-in

Status: proposed (owner request, Dec 25 2026). Builds on ADR 0036 (verified contact) and ADR 0017.
Diagram: https://lucid.app/lucidchart/edf8a8ab-0b07-4f9e-b82b-2a3bd130a090/view

## Context
A patron who first signed in with a mobile number and typed an email later forgets how they signed in, types that email on the email sign-in, and got a second account (Yves, Dec 24 2026).

## Decision
- Only a **verified** email redirects (ADR 0036 `emailIndex`). An email that was typed but never verified behaves as today.
- `emailSignInRoute {email}` returns `route: "sms"` when the verified email belongs to a live account whose only Firebase Auth sign-in is the mobile number. It returns the number masked to the last two digits. Anything else returns `route: "email"`.
- The email panel then explains the situation and asks for the full number. `checkSmsRedirectNumber {email, phone}` compares it with the account's Auth number. Three wrong tries lock that email for 24 hours (same rule as ADR 0017). A per-device throttle (12 asks an hour, keyed by a hash of the network address) slows guessing.
- On a match the app calls Firebase `signInWithPhoneNumber`. Firebase sends and checks the code, so signing in lands on the same account. FLOQR never sees or stores the code.
- Only the last two digits are shown, never the email's account name or the full number.

## Data governance (Record of Processing A24)
`smsRedirectAttempts/{emailIndexId}`: wrong tries and lock time, keyed by the hashed email, `expireAt` 24 hours, Firestore TTL. `smsRedirectThrottle/{hash of IP}`: counter, `expireAt` 1 hour, TTL. Neither holds a number, an address or an IP. Both are Functions-only in `firestore.rules`, in the data classification and in `privacy.html` (11 languages). Erasure removes the attempts record with the account (`eraseContactVerify`). Master Admin → Legal & Retention → Data Retention shows the two new TTL groups on its Automatic deletion line.

## Consequences
- The redirect confirms that a verified email has an account that signs in by mobile (a small disclosure the owner chose to accept; the lock and throttle limit abuse).
- The code channel follows the number: +1 numbers get the Firebase SMS code; every other number gets the WhatsApp code FLOQR already signs in with (`requestWhatsAppOtp`, `verifyWhatsAppOtp`, custom token on the same Auth user found by phone number).
- Verifying a typed number outside +1 (ADR 0036) uses the new callable `verifyContactPhoneWhatsApp`: it uses up the WhatsApp code, refuses a number another account holds, then sets it as the Auth phone number of the signed-in account.
- If anything in the route check fails, the normal email code is used.

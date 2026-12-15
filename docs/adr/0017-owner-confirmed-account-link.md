# ADR 0017 — Owner-confirmed account link: "Duplicate account detected. Know this person?"

- **Status:** Proposed (s3.4.092, draft PR)
- **Date:** 15 Dec 2026
- **Owner:** Don Banyong
- **Diagram:** Lucidchart, [Owner-confirmed account link (ADR 0017)](https://lucid.app/lucidchart/f1a9fc69-0197-4406-aab2-2758b080bebe/edit)
- **Related:** `functions/account-unifier-functions.js` (`checkSignInConflict`, `performPatronMerge`) · `docs/RECORD-OF-PROCESSING.md` A16

## Context

A patron who signed in a second way (for example an SMS login) got a second, empty account. Fixing it needed a Master
Admin to preview and merge. The sign-in check already told the patron "you already have an account" with a lightly
masked hint, but left no way to link the two.

## Decisions

1. **Ask, don't assume.** If the check finds an older account, keep the sign-in open and show "Duplicate account
   detected. Know this person?" with Yes and No. No signs out (as before) and records the decline.
2. **Mostly masked.** Only the edges show (`b••••••n@g••••.com`, `+1 •••••••88`), built on the server. The full
   identifier is never sent to the app.
3. **Yes must unlock.** The person types the full identifier. Three tries, then locked for 24 hours (requests are also
   limited to 15 minutes).
4. **Knowing is not owning.** After the typed identifier matches, the person signs in to the other account (Google,
   Microsoft or Facebook popup on a second Firebase app). The server checks that ID token is that account and under
   5 minutes old. An account that signs in another way (mobile code only) cannot be linked this way yet.
5. **Same merge as the admin.** The server merges this login into the older account with the shared
   `performPatronMerge` (audit `account.linked_by_owner`), then signs the person into the older account with a custom
   token. Later sign-ins with the linked method go straight to the main account (`accountLinkSignInAsMain`).
   Firebase Auth users are never deleted.
6. **GDPR.** Requests hold only uids, kind, tries and status; `expireAt` 15 minutes plus a Firestore TTL policy
   (group `accountLinkRequests`); Functions-only in `firestore.rules`; classified; in the record of processing (A16).

## Consequences

- A stranger who knows someone's email still cannot link: they also need that account's sign-in.
- Detection only fires on a shared email or mobile. Two logins with nothing in common (for example a test number) still
  need the Master Admin merge.
- The TTL policy for `accountLinkRequests` must be switched on in Master Admin → Legal & Retention. Until then the
  15-minute check in the code still blocks old requests; the rows just stay.

## Amendment, 15 Dec 2026: Master Admin merges also open the way in

A login that a Master Admin merge folded into a main account (for example the SMS number merged into the Google profile) was refused at sign-in with no way through, because only the owner-confirmed link set `linkedByOwnerAtMs`. `canSignInAsMain` (account-unifier-core.js) now accepts either record: `linkedByOwnerAtMs` on the merged profile, or the login's uid listed in the main profile's `linkedAuthUids` (written by every merge). The main account must still be live. Each such sign-in is audited as `account.signin_as_main`. No new data is stored.

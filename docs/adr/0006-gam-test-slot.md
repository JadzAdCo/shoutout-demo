# ADR 0006 — Google Ad Manager test slot in the app splash (staff only)

- **Status:** Accepted (test only, staff only).
- **Date:** 12 Dec 2026 (s3.4.041)
- **Owner:** Don Banyong
- **Related:** ADR 0005 (DOOH test feed) · `docs/RECORD-OF-PROCESSING.md` (A8) · `privacy.html` (processors)

## Context

The owner asked why the app's venue search and ShoutOut splash did not use a mobile ad network. FLOQR is a web app (PWA), and AdMob, AppLovin MAX, Unity LevelPlay and Meta Audience Network work only through native Android, iOS or Unity SDKs; Google states AdMob does not support PWAs. The web equivalent is Google Ad Manager with the Google Publisher Tag (GPT). The owner chose (12 Dec 2026) a staff-only Ad Manager test slot.

## Decisions

### D1. Staff only, off by default
"Staff" here means server admins (`isServerAdminAuth`), so in practice Master Admins; venue managers do not see the slot.
`adGamTestConfig` returns `{ enabled: false }` to anyone who is not a server admin, so patrons never load Google's script. A Master Admin turns the slot on per surface (venue search, ShoutOut) with an ad unit path and a reason; the change needs SOS2FA and is audited (`adGamTest.set`). The default ad unit is Google's own sample from the GPT guide (`/6355419/Travel`), which earns nothing. A FLOQR Ad Manager network code replaces it once the owner opens an account.

### D2. Consent before Google loads
Google's script loads on a device only after the staff member allows it, either in the splash ("Allow on this device") or in Master Admin. The choice is kept in that browser's local storage (`floqrGamTestConsent`, versioned) and can be withdrawn in Master Admin. Withdrawing does not unload a script already running in an open app tab; the panel tells the staff member to reload open tabs and clear the site's cookies. "Not now" holds for the browser session.

### D3. Placement and order
Paid and real campaigns always win. The GAM slot then replaces the packaged demo (ahead of the DOOH test feed). It is badged "Test ad", has no FLOQR click tracking, and is a fixed 300×250 slot.

### D4. Data and compliance
| Record | Contents | Retention | Enforced by |
|---|---|---|---|
| `adGamSettings/test` | on/off, surfaces, ad unit path, time, staff uid | 1 year after the last change (then the slot is off) | `expireAt` + Firestore TTL |

- **No patron data.** FLOQR sends Google no profile, uid, account id or location. Ads are requested as non-personalized (`setPrivacySettings({ nonPersonalizedAds: true })`). Google itself receives the staff device's IP address and user agent and may set cookies, as stated in the consent text and on `privacy.html`.
- **Access:** Functions-only collection (`allow read, write: if false`).
- **DSAR:** nothing stored about patrons, so patron export and erasure are unchanged. The only personal data is the staff uid of whoever last changed the switch (and the `adAuditLogs` row). A staff DSAR path for admin records is not built yet: waits on the owner, like the other Master Admin audit records.
- **Residency:** Google Ad Manager is a Google service outside FLOQR's control; this is why it is staff-only and needs consent. Before any patron rollout we need a consent management platform (Google-certified CMP with TCF for EU/UK) and an updated privacy notice.

## Consequences
- Staff can see a real GPT slot render in the splash today with no contract.
- Patron rollout is a separate decision: CMP, owner's Ad Manager account, ads.txt, and privacy updates.

## Open items
1. The owner opens a Google Ad Manager account and gives the network code.
2. Pick a CMP before patrons see any Google ad.

## Update s3.4.091: Translate surface

A third surface, `translate` ("FLOQR Translate: the pause before a session opens"), shows the same staff-only test slot in the 20 second pause before a Translate session (rooms, Face to face, Share earbuds). Same rules: staff only, consent on the device, non-personalized, no FLOQR data sent to Google. Patrons see FLOQR's own ad.

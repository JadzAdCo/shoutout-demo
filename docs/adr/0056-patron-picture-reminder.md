# ADR 0056: Patron profile picture reminder (T17)

Status: accepted by the owner, 29 Dec 2026 ("once at sign-in, in the app").

## Decision
A signed-in patron with no profile picture sees one small in-app notice per browser session, with a link to Profile and Settings. No SMS, WhatsApp or email.

## Data and compliance (GDPR)
- Purpose: help patrons fill the picture slot on the mini People SMARTcard.
- No new data is stored. The "already shown" mark is a `sessionStorage` key in the patron's own browser, gone when the tab closes. No server write, so no retention period, TTL, DSAR export or erasure entry is needed.
- Not shown on the admin hubs or on the portal page itself.
- Picture size and placement checks belong to the upload step in Profile and Settings, not to this notice.

## Diagram
Lucidchart diagram: sign-in -> profile read -> picture present? -> (no) show notice once per session -> link to Profile and Settings.

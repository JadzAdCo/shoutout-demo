# ADR 0004 — Si-nema ad network listings: strict workflow, payment, review and data storage

- **Status:** Accepted (phase 1 of 4 built, behind the Si-nema beta gate).
- **Date:** 12 Dec 2026 (s3.4.049)
- **Owner:** Don Banyong
- **Related:** `docs/SINEMA-AD-NETWORK.md` · `docs/SINEMA-STENCILS.md` · `docs/RECORD-OF-PROCESSING.md` (A6) · `docs/wiki/Data-Retention-Setup.md` · design doc "Si-nema: Ad Models, Unit Costs & Patron Pricing" (FloqMedia ad network, Ad surface stencils, Vehicle stencils, Required steps)

## Context

Businesses pay FloqMedia to appear in patrons' Si-nema films: their premises or brand as a stencil, or their creative on FloqMedia ad surfaces (LED truck, coffee trailer, digital billboard, WindowAds, ShoutOut display ...). The owner asked (12 Dec 2026) that every workflow be strict: no skipped steps, and required inputs such as tags and descriptions must be filled in unless the workflow fills them automatically. FLOQR already has an in-app ad system (`ad-core.js`, `ad-functions.js`) with posting identities, Stripe checkout, invoices, an admin approval queue with SOS2FA, and an audit log.

## Decisions

### D1. Separate listing record, reusing the ad system's plumbing
Listings live in `sinemaAdListings/{id}`, not in `spotAdCampaigns`, because a listing is not an in-app ad: it must never enter the splash or feed rotation. It reuses the ad system's posting identities (`postingContext`), upload check (`verifyUploadedMedia`, `adMedia/{uid}/` storage path), return-URL check, Master Admin list, Stripe checkout via `serviceOrders`, fulfilment in `finalizePaidOrder`, `adAuditLogs`, Inbox notifications and SOS2FA approval.

### D2. Strict, server-enforced steps
Business: identity → stencil → rules → licences → pricing. Surface: identity → creative → rules → licences → pricing. `sinema-listing-core.saveStep` refuses a step while an earlier one is incomplete, refuses missing required fields (name, description of at least 20 characters, at least one category, city and tag, explicit confirmation of exclusions and restricted categories, licence acceptances, signer name and role, a valid pack or CPM budget), and reopens later steps that no longer pass when an earlier step changes. Checkout is refused until every step is complete. The server fills contact email, licence version, quote and timestamps; the client never sends them. A submitted listing is locked.

### D3. Pricing from one config
Prices from the design doc live only in `sinema-listing-core.js`: $49/month listing fee; appearance packs of 5, 10 or 25 (business: background $25, location $75, prop $40; surfaces: arena wall $60, LED truck hero pull-up $45, pass-by $25, coffee trailer $35, ShoutOut display $35, billboard $30, WindowAds $30, delivery car $25, LED poster $20); or a prepaid CPM budget of $100 to $50,000. Checkout is a Stripe subscription (monthly listing fee) with the pack or budget as a one-time line on the first invoice.

### D4. Review before anything reaches a film
A paid listing waits in `pending_approval`. A Master Admin with an SOS2FA session must tick every check (rights verified, marks verified, and the stencil or creative checked) to approve, or give a reason to reject; rejection cancels the subscription (listings paid before s3.6.014 also get the first invoice refunded; see ADR 0042). Only `active` listings will be offered to films (phase 2).

### D5. Data storage and compliance
| Record | Contents | Retention | Enforced by |
|---|---|---|---|
| `sinemaAdListings` | listing steps (business name, description, stencil / creative refs, rules, tags, licence signer name and role, licence version), quote, status, review checklist | drafts 90 days after last edit; unpaid checkouts 30 days; pending / live 3 years after last change; closed 2 years | `expireAt` + Firestore TTL |
| `sinemaAdListingPrivate` | owner uid, account email, Stripe customer / subscription / checkout ids | same as its listing | `expireAt` + TTL |
| `serviceOrders`, invoices | payment order | ADR 0002 receipt retention | existing policy |

- **Purpose and minimisation:** only what FloqMedia needs to check rights, bill and contact the business. No card data, IP address or ID documents.
- **Access:** both collections are Functions-only (`allow read, write: if false`); owners read their listings through `sinemaListingMine`, Master Admins through `sinemaListingAdminQueue`.
- **DSAR:** `sinema-listing-privacy.js` exports listings and the private record; erasure deletes unpaid listings and reduces paid ones to a tombstone (kind, status "erased", licence version, paid date, expireAt) kept until its expireAt as dispute evidence (Art. 17(3)(e)).
- **Residency:** `us-central1` today, moving with the platform's EU plan. No AI processing in phase 1.

## Consequences
- Businesses can list and pay now; nothing appears in a film until phase 2 (Director matching, patron opt-in, brand preview, disclosure).
- `[firebase-deploy-sinema-ads]` deploys the seven callables plus the Stripe webhook, checkout confirm and DSAR functions.

## Open items
1. **TTL policies** for `sinemaAdListings` and `sinemaAdListingPrivate` must be switched on (Master Admin → Legal & Retention → Turn on automatic deletion, or the commands in `docs/wiki/Data-Retention-Setup.md`). Until then retention dates are recorded but not enforced.
2. **Billing on erasure:** erasure cannot cancel a live Stripe subscription (the DSAR function holds no Stripe key). The private tombstone carries `cancelBillingRequired: true`; a Master Admin cancels it in Stripe. Automating this is phase 4.
3. **Listing fee credit** against appearances, CPM draw-down and the 50/50 pool are phase 4 (ledger).
4. **Counsel review** of the licence text (`sinema-ad-licence-2026-12`) before the beta opens to outside businesses.

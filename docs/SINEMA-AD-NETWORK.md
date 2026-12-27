# Si-nema ad network (FloqMedia)

Businesses pay FloqMedia to appear in patrons' Si-nema films, either as a **business stencil** (their premises, logo or products) or as a creative on an **ad surface stencil** (LED ad truck, coffee or food trailer with an LED screen, digital billboard, ShoutOut display, WindowAds shopfront, delivery car with an LED panel, LED poster, arena LED wall). Si-nema is a beta feature, so every callable here checks the `sinema` feature gate.

Decisions and data storage: `docs/adr/0004-sinema-ad-network-listings.md`. Pricing and the 50/50 revenue share: design doc "Si-nema: Ad Models, Unit Costs & Patron Pricing".

## Build phases

| Phase | What | Status |
|---|---|---|
| 1 | Business and surface listings: strict stepper, pricing, Stripe checkout, FloqMedia review | **This release (s3.4.049)** |
| 2 | Director matches paid, active listings to a film's ad slots; brand preview; patron opt-in; paid-placement disclosure | Next |
| 3 | Patron Si-nema plans metered in render-seconds (Stripe) | Planned |
| 4 | Ad and subscription ledger, listing-fee credit, CPM draw-down, monthly 50/50 payouts (Stripe Connect) | Planned |

Nothing reaches a film until phase 2. An active listing is only offered to films whose scene rules match.

## Patron side: My Profile → Ad Campaigns → Si-nema ad listings

The card (`floqr-sinema-listing.js`, mounted by `patron-ad-campaigns.js`) is hidden unless `sinemaListingCatalog` succeeds, which needs a signed-in user with Si-nema access and at least one posting identity (club, promoter, promotion group, service member, business account; the same identities as in-app ads).

Steps run in order. The screen shows only the current step; later steps are locked; **the server refuses** a skipped step or a missing required field and returns `{field, code}` errors that the screen marks on the form.

| Step | Business listing | Surface listing | Required |
|---|---|---|---|
| 1 | Business | Business | Post-as identity, business name, description of 20+ characters. Website optional (https only). |
| 2 | Stencil: a captured location stencil the user owns, or a brand kit (logo + 1–12 images) | Creative: image, or video up to 30 seconds | Placement types (background / location / prop; location needs a captured stencil) or surface kinds. Uploads are re-checked on the server. |
| 3 | Scene rules | Scene rules | 1–5 scene categories, 1+ city, exclusions reviewed (empty is allowed only when confirmed), competitor category, 1–10 lowercase tags, content-rules confirmation. Portrayal rules optional. |
| 4 | Licences | Licences | Trademark licence; location licence when the stencil is captured; creative rights for surfaces; signer name and role. Licence version `sinema-ad-licence-2026-12`. |
| 5 | Pricing | Pricing | Appearance packs (5, 10 or 25 per placement or surface) **or** a prepaid CPM budget of $100–$50,000. |
| 6 | Review and pay | Review and pay | Server quote; Stripe Checkout. |

Changing an earlier step re-checks every later step and reopens any that no longer pass. A listing is locked once it leaves draft.

### Prices (one config: `functions/sinema-listing-core.js`)

Listing fee $49 a month (credited against appearances used that month, phase 4).

| Key | Per appearance | CPM |
|---|---|---|
| Business background / location / prop | $25 / $75 / $40 | $20 / $30 / $25 |
| Arena LED wall | $60 | $35 |
| LED ad truck, pulls up beside the hero | $45 | $30 |
| LED ad truck, passes by | $25 | $18 |
| Coffee or food trailer | $35 | $25 |
| ShoutOut display | $35 | $25 |
| Digital billboard | $30 | $20 |
| WindowAds shopfront | $30 | $20 |
| Delivery car with LED panel | $25 | $18 |
| LED digital poster | $20 | $15 |

Checkout is a Stripe subscription: the monthly listing fee plus the packs or CPM budget as one-time lines on the first invoice. Payment goes through `serviceOrders` (`orderType: "sinemaListing"`), `stripeFloqrWebhook` and `finalizePaidOrder`, which moves the listing to `pending_approval`. The payment return page shows "Si-nema listing paid".

## Master Admin side: Ad Management → Si-nema listings

`#sinemaListingQueue` (in `master-ad-management.js`), behind SOS2FA (Entity Management scope).

- Filter by status. Each card shows the business, poster identity, contact email, every step's answers, uploaded media links and the charge.
- **Approve** stays disabled until every review check is ticked: business — rights, marks, stencil; surface — rights, marks, creative. Approving an unpaid listing needs "Waive payment" and a reason.
- **Reject and refund** needs a reason (shown to the owner). It cancels the Stripe subscription and refunds the latest invoice.
- Every decision is written to `adAuditLogs`; the owner gets an Inbox message.

## Functions and deploy

| Callable | Who | Does |
|---|---|---|
| `sinemaListingCatalog` | signed-in, Si-nema access | Steps, options, prices, posting identities, owned stencil tags |
| `sinemaListingSave` | owner | Creates a listing or saves one step (strict order) |
| `sinemaListingMine` | owner | Own listings, newest first |
| `sinemaListingCheckout` | owner | Stripe Checkout for a complete listing |
| `sinemaListingCancel` | owner | Draft or unpaid → cancelled; live → cancels at period end |
| `sinemaListingAdminQueue` | Master Admin | Listings by status with contact email |
| `sinemaListingReview` | Master Admin + SOS2FA | Approve (checklist) or reject (reason; stops the subscription, refunds only listings bought before s3.6.014) |

Deploy with `[firebase-deploy-sinema-ads]` in the squash-merge title (also deploys `stripeFloqrWebhook`, `confirmFloqrCheckoutSession`, `exportPatronData`, `fulfillPatronDelete`). `firestore.rules` must be deployed for the two new deny-all collections.

## After deploy (owner)

1. Switch on the Firestore TTL policies for `sinemaAdListings` and `sinemaAdListingPrivate` (`docs/wiki/Data-Retention-Setup.md`).
2. Have counsel review the licence text before the beta opens to outside businesses.
3. Enable Si-nema beta for the test accounts (Features Mgmt) and run one business and one surface listing end to end in Stripe test mode.

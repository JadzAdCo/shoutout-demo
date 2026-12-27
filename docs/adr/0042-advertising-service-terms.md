# ADR 0042: Advertising service terms, price notice and outside companies

Status: proposed (s3.6.013). Owner's request: Dec 26 2026.

## Context
FLOQR advertising is free now and becomes a paid subscription when Master Admin sets a price (ADR 0040). The owner wants everyone to accept terms and conditions, with the price, before subscribing; a message with a link when the service goes from free to paid; no refunds on subscriptions; and the same path for a company without a FLOQR account.

## Decision
- **One gate.** `clubAdSubscriptions/{account}` has `isFloqRadsvcsubscribed`: 0, or 1 once the account accepted the current terms and price. `createClubAd` and the card checkout both refuse without it. This holds at $0 too, so a free user has also accepted.
- **One page.** `ad-service.html` shows the plan, the key points in the user's language, the full terms in English (the version that governs) and one checkbox that names the account, the price and the no-refund rule. The page returns the hash of the terms and the price it showed; the server refuses if either changed.
- **Accepted is not paid.** With a price, acceptance sets the value to 1 and opens the card checkout. Ads also need a live subscription. When a paid subscription ends, the value goes back to 0.
- **Free to paid.** Saving a price when both were $0 sets every accepted account back to 0 first, then messages the person who accepted: always the FLOQR Inbox, plus email and SMS as chosen in My Privacy → General Notifications, and WhatsApp if switched on. Nobody is charged by this. Master Admin sees which channels worked and can send the link again.
- **Outside companies.** Master Admin enters the name and email of a company that asked to advertise. The email has a private link (256 random bits, only the hash is stored). It works for 30 days, and for as long as the company is accepted. The company accepts, pays and makes its ads on the same page. A new link replaces the old one. A second link deletes the company's details.
- **No refunds on subscriptions**, stated in the terms, at the checkbox and at checkout. The terms keep rights that the law does not allow to be waived, and a double charge is corrected.
- **The text** is in `functions/ad-service-terms.js` until Master Admin publishes `advertising-service-terms` in Legal Documents. Every acceptance records the version and hash.

## Update (s3.6.014): no refunds on any ad form
Owner's decision, Dec 26 2026. The paid ad form (Club Admin and My Portal), the form behind the texted link, and the Si-nema listing now ask for the same terms before payment, and the server refuses without it.
- Ads and listings bought from now on have `noRefund: 1`. Rejecting one refunds nothing and stops its monthly payment; if Stripe cannot stop it, the rejection fails so nobody is charged for an ad that cannot run.
- Anything bought earlier was promised a refund on rejection and keeps it (no `noRefund`).
- The proof (terms version, hash, time) is `adTermsAcceptance` on `adCampaignPrivate` or `sinemaAdListingPrivate`, kept as long as that document.
- Double charges are still corrected. VIP reserV deposits have their own refund policy and are not changed.

## Rejected
- Charging existing free users automatically: they never agreed to a price.
- An account for each company: more data and more steps for someone who only wants to advertise.
- Translating the full terms: the site shows legal documents in English, the version that governs.

## Consequences
- A lawyer has to review the terms, the no-refund rule per country, and the 2-year period. The terms name the company and its address since s3.6.017; they name no governing law yet.
- Anyone with a company's link can manage its ads, so the email says to keep it private.

## Data
`docs/RECORD-OF-PROCESSING.md` A26. No new collection.

## Diagram
Lucidchart, https://lucid.app/lucidchart/57471ee6-90a1-42e8-903c-7720da18de08/view

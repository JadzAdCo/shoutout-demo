# ADR 0040: Club ads made from the club record

Status: proposed (s3.6.004). Designed with the owner on the "Club ad workflow" canvas, Dec 25 2026; owner's OK to build: Dec 25 2026.

## Context
The owner wants a club's information turned into an ad with one tap, shown in the ad spaces FLOQR already has, with Google Ad Manager as part of the ad chain. It is free at launch and becomes a paid campaign later.

## Decision
- **Club Admin → In-App Marketing → Make an ad.** One button drafts a headline and text from the club record (`brandName`, `activityDates` or `genres`, `city`). The club may edit both, then taps Submit. The 16:9 picture is drawn in the browser, so no design work and no upload step.
- **Spaces:** Translate (session gate and lobby), ShoutOut, and VIP reserV. VIP reserV's ad is the existing `clubs` slot, so the ad's slots are `translate`, `translate-lobby`, `shoutout`, `clubs`. BOT DEE has no ad space and none was built (owner, Dec 25 2026).
- **A subscription service, free at $0.** Master Admin → Ad Management holds two prices for FLOQR advertising: monthly (`clubAdMonthlyCents`) and yearly (`clubAdYearlyCents`), both $0 to start. At $0 every club makes ads for free. With a price, Make an ad shows the plans on offer (one or both), a club admin subscribes by card, and the club then makes ads without paying for each one. There is no separate paid switch, no free allowance and no per-ad charge (owner, Dec 26 2026).
  - `createClubAd` makes every club ad with `paymentMode: "free"`, `paymentStatus: "waived"`, price 0, status `pending_approval`, and refuses when a price is set and the club has no live subscription. Master Admin approves in the existing queue. `createAdCampaign` still refuses `free`.
  - `functions/club-ad-subscription.js` holds the rules: one document per club, one open checkout per club, only club admins and Master Admin may subscribe or cancel. A club ad poster can make ads but not buy.
  - Cancelling ends the subscription after the paid period. Ads already approved run to their end.
  - A price change applies to new subscriptions; current subscribers keep their price. Setting both prices back to $0 closes open checkouts and stops every renewal.
  - A late or repeated Stripe event cannot revive an ended subscription or overwrite a newer one. When a paid period has passed, the status is checked with Stripe directly.
- **Limits:** a club may have three club ads waiting for approval; 14 days per run; image only.
- **Google Ad Manager** stays where ADR 0018 put it: second in the chain, after FloqMedia campaigns (which now include club ads) and before house ads. For patrons it stays off until the owner's Ad Manager account and a consent tool exist. Club ads do not wait for it.

## Update (s3.6.011)
Replaces the "Club ads are paid" switch with the subscription above. `createClubAd` was missing from `functions/index.js` in s3.6.004, so it was never deployed and Make an ad could not submit; it is exported now and a test checks it.

Superseded in part by ADR 0042 (s3.6.013): the terms and the price are accepted on `ad-service.html` before any use, and outside companies can subscribe too.

## Rejected
- A paid switch with a free allowance and a price per 14-day run (pull request #412): the owner wants a subscription.
- A BOT DEE ad: BOT DEE has no ad space.
- Letting the paid portal accept `free`: anyone could post free ads.
- A separate approval queue: the existing queue already shows the ad, its poster and its audit trail.

## Data governance
See `docs/RECORD-OF-PROCESSING.md` A26. New collection `clubAdSubscriptions`: plan, price, status, paid-until date, Stripe references and the uid of the club admin who subscribed; no name, email or card data. Kept 2 years after the paid period ends, an unpaid checkout 30 days (`expireAt` + automatic deletion). Functions write it, Master Admin reads it. My Privacy export and erasure cover it: erasure removes the person and keeps the club's billing record, flagged so FLOQR stops the billing. Counsel has not confirmed the 2-year period. Waiting on the owner: the Ad Manager account and a consent tool before Google serves patrons.

## Consequences
- Removing a club does not cancel its Stripe subscription; Master Admin cancels it in Stripe. This matters only once a price is set.
- Club ads win over Google and house ads wherever they match, because FloqMedia campaigns go first.
- Translate's invite landing still shows only house ads; moving it onto the ad chain is a separate change.
- **Diagram:** Lucidchart, https://lucid.app/lucidchart/164b23ae-f888-438b-b74f-5e92f288ad7a/view
- **Subscription diagram:** Lucidchart, https://lucid.app/lucidchart/1d058dc8-894c-420a-8abc-fc1001eae468/view

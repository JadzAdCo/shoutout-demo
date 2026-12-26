# ADR 0040: Club ads made from the club record

Status: proposed (s3.6.004). Designed with the owner on the "Club ad workflow" canvas, Dec 25 2026; owner's OK to build: Dec 25 2026.

## Context
The owner wants a club's information turned into an ad with one tap, shown in the ad spaces FLOQR already has, with Google Ad Manager as part of the ad chain. It is free at launch and becomes a paid campaign later.

## Decision
- **Club Admin → In-App Marketing → Make an ad.** One button drafts a headline and text from the club record (`brandName`, `activityDates` or `genres`, `city`). The club may edit both, then taps Submit. The 16:9 picture is drawn in the browser, so no design work and no upload step.
- **Spaces:** Translate (session gate and lobby), ShoutOut, and VIP reserV. VIP reserV's ad is the existing `clubs` slot, so the ad's slots are `translate`, `translate-lobby`, `shoutout`, `clubs`. BOT DEE has no ad space and none was built (owner, Dec 25 2026).
- **Free, then paid.** `createClubAd` makes the campaign with `paymentMode: "free"`, `paymentStatus: "waived"`, price 0 and status `pending_approval`. Master Admin approves it in the existing queue. Master Admin → Ad Management has one switch, "Club ads are paid". When it is on, each club first gets `clubAdFreePerClub` free ads, then pays `clubAdPriceCents` per 14-day run through the same card checkout as every other ad, and approval follows payment. Both are set beside the switch. The allowance counts from the moment the switch goes on (`clubAdPaidSinceMs`), so launch ads do not use it up; rejected and cancelled ads do not count. The switch cannot go on without a price, and the price is at least $0.50, the least Stripe charges. The rule is `clubAdQuote` in `functions/ad-core.js`; Club Admin shows the same quote before the club submits. The regular paid form and its pricing are unchanged. `createAdCampaign` refuses `free`, so only `createClubAd` can make a free ad.
- **Limits:** a club may have three club ads waiting for approval; 14 days per run; image only.
- **Google Ad Manager** stays where ADR 0018 put it: second in the chain, after FloqMedia campaigns (which now include club ads) and before house ads. For patrons it stays off until the owner's Ad Manager account and a consent tool exist. Club ads do not wait for it.

## Update (s3.6.011)
Pricing and the free allowance above. `createClubAd` was missing from `functions/index.js` in s3.6.004, so it was never deployed and Make an ad could not submit; it is exported now and a test checks it.

## Rejected
- A BOT DEE ad: BOT DEE has no ad space.
- Letting the paid portal accept `free`: anyone could post free ads.
- A separate approval queue: the existing queue already shows the ad, its poster and its audit trail.

## Data governance
See `docs/RECORD-OF-PROCESSING.md` A26. No new collection, no new personal data. Purpose, minimal data and retention are those of every ad. Data classification is unchanged: `spotAdCampaigns` and `adCampaignPrivate` are already classified in both copies. Waiting on the owner: the Ad Manager account and a consent tool before Google serves patrons.

## Consequences
- Club ads win over Google and house ads wherever they match, because FloqMedia campaigns go first.
- Translate's invite landing still shows only house ads; moving it onto the ad chain is a separate change.
- **Diagram:** Lucidchart, https://lucid.app/lucidchart/164b23ae-f888-438b-b74f-5e92f288ad7a/view

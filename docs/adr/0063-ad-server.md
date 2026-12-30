# ADR 0063: Ads chosen, signed and counted on the server

Status: proposed (s3.6.085). The owner approved the work on Dec 30 2026. It serves nothing until a placement is given to it.

## Context
Today each page downloads the running campaigns and picks one, and says which ad was seen. Anyone can call the counter for an ad that was never shown, so the totals can't be billed per view. Venue screens, video and partners need one place that decides.

## Decision
- One function, `adServer`, with three requests: serve, impression and click.
- **Serve** picks with the rules the page uses today. A test compares both for every kind of ad, person and slot. The person's age and ad choice come from their saved profile, never from the request.
- **The decision is signed** (HMAC-SHA256, 15 minutes). A view or click counts only with a decision FloqR signed.
- **Counted once:** per decision, and per viewer, campaign and half hour (5 minutes for clicks), the limits used today, so old and new totals can be compared. The mark and the total are saved in one transaction.
- **Click** opens the address saved on the campaign, with only a FloqR click id added. A late click still opens; it isn't counted.
- **Campaigns** stay in `spotAdCampaigns`, where payment and approval work. The server reads a private copy without the poster or payment.

- **Side by side first (s3.6.086):** with one switch on, the page still chooses the ad, and the server signs and counts it too, if its own rules allow that ad there. Master Admin sees both totals by day. A placement moves to the server after two weeks of matching totals (plan item C5). Expected differences: people under 18 or with no known age for ads that use the profile, and visitors who block one of the two addresses.

## If something fails
No key, no switch record or no database means no ad (204 or 503). The page then shows FloqR's own ad.

## Stops
The switches of ADR 0062 apply within 15 seconds.

## Known limits
- The profile is not used under 18 or with no known age. That is stricter than the page is today.
- China is refused by the confirmed country of residence only. Refusing by location needs the visitor's country, which this address doesn't give.
- A script can still ask for an ad and report it seen. The per-viewer limits hold that down; screens and video add their own checks (plan groups D and E).
- Video progress and VAST come with the video work.
- A budget is checked once an hour, so a campaign can run up to an hour past it. Today every ad is sold at a flat price per week, so no campaign has a budget.

## Rejected
- Trusting age or consent sent by the page: anyone could change them.
- Moving payment and approval to the new record now: two places to edit.

## Data
`docs/RECORD-OF-PROCESSING.md` A17. Nothing new about a patron is saved, so export, deletion and the privacy page don't change.

## Diagram
```mermaid
flowchart LR
  A[Ads manager] --> B[(spotAdCampaigns)] --> C[(adCampaigns, private)]
  P[Page] -- serve --> S[adServer] -- signed decision --> P
  C --> S
  P -- impression, click --> S --> T[(adHourly)]
```

# ADR 0062: Off switches for ads and event tracking

Status: proposed (s3.6.096). The owner approved the work on Dec 30 2026.

## Context
Event tracking could only be turned on or off in the Firebase console, with no record of who did it. Ads had no single stop: Ads → Settings hides FloqR's own ads, and each paid ad had to be paused on its own. The ad server, venue screens and partners that come next need a stop that works without a release.

## Decision
- One page, Master Admin → Ads → Switches: all ads, ads in one place, all event tracking, one event. It needs the second sign-in step and a reason.
- `adControls/global` holds the ad switches. It is separate from `adSettings`, because saving that form must never undo a stop. Pages listen to it, so a stop reaches open pages within seconds. An ad already on screen stays until it closes.
- `trackingSettings/global` stays the tracking switch. Turning it on needs a saved Segment key; turning it off never does.
- The change and its log entry are saved in one transaction, in the existing hash-linked log (`featureServiceAuditLogs`). The page checks the latest 500 links each time it opens.

## If a switch can't be read
- Tracking: nothing is sent.
- Ads: the last answer stands. Paid ads come from the same database, so they would not load either. The ad server (plan item C2) must stop instead, because it will also bill.

## What a stop doesn't do
It does not pause, extend or refund paid campaigns, and it does not touch ads that Xibo plays on bar TVs. RydR and Translate show FloqR's own placeholder while people wait. Staff-only Google test ads in Translate are not covered.

## Rejected
- A second audit collection: the existing log already does this and has a check.
- Reusing `packagedAdsEnabled`: it covers only FloqR's own ads.

## Data
No patron data. The log holds the Master Admin's account: `docs/RECORD-OF-PROCESSING.md` A30.

## Diagram
Not needed: one page, two records.

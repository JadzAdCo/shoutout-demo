# DOOH test feed (simulated programmatic exchange)

Master Admin → Ad Management → **DOOH test feed** (`#doohSimFeed`). Test only: no patron data, nothing billed. Decisions: `docs/adr/0005-dooh-simulated-feed.md`.

## Try it

1. Unlock Entity Management with SOS2FA.
2. **New test screen** and fill the four steps in order (later steps stay locked until the earlier ones pass):
   - **Screen:** name, venue name, city, FLOQR surface (ShoutOut display, WindowAds shopfront, LED poster…).
   - **Venue type:** OpenOOH 1.1 venue (Night clubs 809, Bars 804, Casual dining 805…) and 1–10 lowercase keywords.
   - **Display:** width and height in pixels, formats it can play (PNG, JPEG, MP4), longest ad (5–60 s), muted or sound on.
   - **Audience:** people who see one play (the multiplier), who measured it (vendor, publisher or exchange; vendor needs its domain), how the number was made (20+ characters), floor price in cents per 1,000 impressions.
3. On the screen's card, choose when it plays (5 s to 10 min ahead) and **Request ad**. You see the OpenRTB 2.6 bid request, the exchange's response and the winning test creative, or a no-bid with the reason each campaign didn't match.
4. **Confirm play** from the display time until 15 minutes after. The play log shows requests, wins, plays, misses, impressions and the simulated spend.

## Test cases worth running

| Setup | Expected |
|---|---|
| Night club, 1920×1080, PNG, floor 500 | ShoutOut 1080p house campaign wins at $8 CPM |
| Bar, 1080×1080, keywords `drinks` | BartR square wins at $12 CPM |
| Night club, 1080×1920 portrait | FloqMedia portrait wins at $6 CPM |
| 800×600 | No bid: `size` |
| Floor 5000 | No bid: `floor` |
| MP4 only | No bid: `mime` (house creatives are images) |
| Confirm before the display time, twice, or after 15 min | Refused |

## The request a screen sends (example)

```json
{
  "id": "req…", "test": 1, "at": 1, "tmax": 500, "cur": ["USD"],
  "imp": [{
    "id": "1", "dt": 1797112830000, "exp": 930, "bidfloor": 5, "bidfloorcur": "USD",
    "qty": { "multiplier": 12.5, "sourcetype": 2 },
    "banner": { "w": 1920, "h": 1080, "mimes": ["image/png"] }
  }],
  "dooh": {
    "id": "screen…", "name": "Main bar wall", "venuetype": ["809"], "venuetypetax": 5,
    "publisher": { "id": "floqr", "name": "FLOQR", "domain": "floqr.app" },
    "domain": "floqr.app", "keywords": "nightlife,music",
    "ext": { "surfacekind": "shoutout_display", "city": "Washington DC", "maxduration": 15 }
  }
}
```

## App feed: venue search and ShoutOut splash

1. Master Admin → Ad Management → DOOH test feed → **App feed**. Choose **On**, tick the surfaces, give a reason (at least 8 characters), and save. Leaving out the surface or reason is refused with the field marked.
2. In the app, sign in and search for venues (or tap ShoutOut). When there is no paid ad, the splash shows the test ad marked "Test ad": BartR for venue search, ShoutOut for ShoutOut. Paid ads still come first.
3. The play log has an **App plays** list: one row each time a test ad has actually shown. Nothing is stored for an ad that was fetched but never shown.
4. Turn it off the same way. The app stops asking for the rest of the session.

## Deploy

`[firebase-deploy-dooh-sim]` deploys `doohSimCatalog`, `doohSimScreens`, `doohSimScreenSave`, `doohSimRetireScreen`, `doohSimRequestAd`, `doohSimProofOfPlay`, `doohSimPlayLog`, `doohSimSetFeed`, `doohFeedSplashAd` and `doohFeedSplashPlayed`. `firestore.rules` adds four deny-all matches. Switch on TTL for `doohSimPlays`, `doohFeedPlays` and `doohSimScreens`.

## Next: Vistar sandbox

When the owner has sandbox keys (`network_id`, `api_key`), add a Vistar client that maps the same screen setup to Vistar's `get_ad` request (`venue_id`, `display_area` with width, height and `supported_media`, `display_time`) at `sandbox-api.vistarmedia.com`, and call its `proof_of_play_url` on confirm. Keys go in Firebase secrets, never in git.

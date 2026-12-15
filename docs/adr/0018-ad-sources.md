# ADR 0018 — Ad sources: FloqMedia Ads first, Google and Meta switchable

- **Status:** Accepted (s3.5.001). FloqMedia Ads are live; Google stays staff-only and Meta stays off until the owner's accounts and a consent tool are in place.
- **Date:** 15 Dec 2026
- **Owner:** Don Banyong
- **Related:** ADR 0005 (DOOH test feed) · ADR 0006 (Google Ad Manager test slot) · ADR 0001 (Translate) · `docs/RECORD-OF-PROCESSING.md` (A17, A7, A8) · `privacy.html` (FloqMedia Ads line)
- **Diagram:** Lucidchart (link in `docs/adr/README.md`); Mermaid source below.

## Context

The owner asked (15 Dec 2026) for a flexible ad feature with several ad sources, one of them FloqMedia, and for FloqMedia to stand level with Google Ads and Meta Ads from the start. Asked what "equivalent" means, the owner chose both:

- **FloqMedia first:** FloqMedia's own campaigns fill every ad space first; Google and Meta fill what is left.
- **An ad platform for advertisers:** FloqMedia Ads works for advertisers the way Google Ads or Meta Ads Manager does: they create a campaign, target it, pay, and see views and clicks.

Before this release, the order of sources was hard-coded in the ShoutOut splash (campaign picker → Google test → DOOH test → packaged ad), and Translate's ad spaces showed only Translate's own house ads.

Meta Audience Network serves ads only through its iOS, Android and Unity SDKs. It has no web support, so on FLOQR's web app (PWA) Meta cannot fill a slot. It becomes usable with a native FLOQR app.

## Decisions

### D1. One ordered chain, one module
`floqr-ad-sources.js` holds the order and the choice. Every ad space calls `FLOQRAdSources.choose(slot, picked, adapters, context)`:

1. **FloqMedia Ads**: real campaigns from FLOQR's ads manager (`spotAdCampaigns`), picked by `FLOQRAdCampaigns.pickCampaign`. Always first.
2. **Google Ad Manager**: `FLOQRGamTest.chooseSplashAd`. Staff-only today (ADR 0006).
3. **Meta Audience Network**: used only when `context.nativeApp` is true (the FLOQR iOS or Android app). Off on the web.
4. **DOOH test feed**: `FLOQRDoohFeed.chooseSplashAd`, staff test ads (ADR 0005).
5. **House ads**: FLOQR's packaged ads, last.

Sources are adapters passed in by the page, so a source is added or switched off without touching the slots. The module is pure (no storage, no network) and unit-tested.

### D2. FloqMedia Ads in Translate
Translate's ad spaces (the lobby card `#trAdSlot`, the room gate `#trAdGate` and the session gate `#trSessGate`) now show a FloqMedia campaign first: a 16:9 image or muted looping video, the title and body, and the advertiser's link. After that come the Google test (staff), then Translate's own house ads. Packaged demo ads never show in Translate. Only `https` creatives and links are used. Links open with `rel="noopener noreferrer sponsored"`. Views and clicks are counted by the existing `recordAdEvent`.

Campaigns, ad settings and the patron's profile (for tag matching, which honours My Privacy opt-out and GPC) load after sign-in and the age check.

### D3. Master Admin shows the order
Master Admin → Ad Management → Settings opens with **Ad sources**: each source in order, its state ("On · 3 active campaigns", "Staff test only", "Off · web") and what it needs to switch on. It is read-only. The switches stay where they are (Google test slot, DOOH feed, packaged ads).

### D4. Data and compliance

| Record | Contents | Retention | Enforced by |
|---|---|---|---|
| `adStats`, `adStatsDaily` | Views and clicks per campaign, slot and day. No patron identifier | With the campaign | — (not personal data) |
| `adEventDedupe` | Hash of campaign, viewer key, event and time window | 1 hour | Firestore TTL on `expireAt` (new in s3.5.001) |
| `adEventThrottle` | Hash of the viewer key, count, window start | 10 minutes | Firestore TTL on `expireAt` (new in s3.5.001) |

- The viewer key is the uid when signed in, otherwise IP address and user agent; only a hash is stored.
- Before s3.5.001 these rows had only `expireAtMs`, a number. The hourly job cleared old dedupe rows, and throttle rows were never deleted. Both now carry a Timestamp `expireAt`, and the groups are in the Master Admin TTL list. The TTL policies must be turned on: Master Admin → Legal & Retention → Data Retention → Turn on automatic deletion.
- Advertisers see totals only.
- Google and Meta receive nothing from patrons in this release.
- Patron-facing Google or Meta ads need the owner's Ad Manager account, a consent tool (CMP, IAB TCF for the EU/UK), and an update to this ADR, the processing record and the privacy page.
- EU data residency follows ADR 0011: Firestore moves to the EU before public launch.

### D5. Later (phase 2, owner decisions)
- A priced Translate placement in the advertiser composer, so advertisers can target Translate on purpose. Today they reach it through "default" campaigns. Prices are the owner's call.
- Video ads with sound and a VAST/IMA path for Google once the CMP and Ad Manager account exist.
- The Meta adapter, with the native FLOQR app.

## Diagram

```mermaid
flowchart LR
  S[Ad space: splash, search, Translate lobby or gate] --> F{FloqMedia campaign for this slot?}
  F -- yes --> FM[Show FloqMedia ad and count view and click totals]
  F -- no --> G{Google Ad Manager on for this viewer?}
  G -- "yes (staff test; patrons after CMP)" --> GA[Show Google ad]
  G -- no --> M{Inside the FLOQR app?}
  M -- yes --> MA[Meta Audience Network]
  M -- "no (web)" --> D{DOOH test ad?}
  MA -- no fill --> D
  D -- "yes (staff)" --> DA[Show test ad]
  D -- no --> H[House ad, or nothing]
```

## Consequences

- Advertisers who buy FloqMedia Ads get first place everywhere, including Translate, which makes FloqMedia Ads worth buying in its own right.
- Adding Google for patrons or Meta later only changes an adapter and the consent setup, not the slots.
- Translate pages now load the ad picker and its data (about 80 KB before compression). Campaign queries are capped as on the app pages.

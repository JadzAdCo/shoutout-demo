# ADR 0036: Ask BOT DEE panel on the chat engine, and finding people by music

Status: proposed (owner approved the fixes on 25 Dec 2026)
Diagram: https://lucid.app/lucidchart/247cfe9d-4f61-4ce7-a5d3-c93c28ad756b/view

## Context
The quick "Ask BOT DEE" panel was a separate, simpler build than the BOT DEE chat: fixed English suggestions, a text list instead of venue cards, a dead "Start ShoutOut" link, no people search, and venue lists read from the built-in catalogue without Master Admin's removals.

## Decisions
1. The panel calls `executeBotSession`, the chat's engine. It draws its own light venue and people cards, so the home page does not load the chat's SMARTview code. If the call fails it falls back to a local venue and event search.
2. Suggestions come from the profile city, the first saved music taste, the day of the week. No behaviour tracking. Behaviour-based suggestions would need a separate opt-in.
3. Finding people by music uses the existing **Music interests** tick under Public Datapoints (`users/{uid}.publicMinglDatapoints`), which is on until the patron unticks it, saved or not (owner decision, Dec 25 2026, while this is a demo site). A patron appears only if it is ticked, their profile is Public, they are not recorded as under 18, the account is in use, and neither side has blocked the other. Only known music genres count. At most 8 cards; at most 300 public profiles are read per question (revisit before launch). **Before public launch:** a default-on tick is not GDPR consent, so counsel must confirm the legal basis or EU patrons must be switched to opt-in.
4. "Remove permanently" (Master Admin, Entities, Manage Entities) offboards a venue and stamps `retired: true`, which demo-data reloads (merge writes) keep. Volt Room (`temp-democlub-2`) is also retired in code.

## Data storage and governance
- No new data. New use of the existing public datapoint choice: listing a public profile by music taste. Legal basis for launch: open (counsel to confirm). Account deletion already clears the choice.
- Retention: with the account, like other profile settings. No separate `expireAt`: it is a current setting, not a record of activity. Account deletion sets it off. Data export includes it with the profile.
- Questions typed in the panel are now stored like chat messages (the patron's BOT DEE conversation, with its existing consent, retention, export and erasure). Before this, the panel kept no log.
- The background idea carried to Customize Background stays in the browser tab's session storage and is removed once used.
- Residency: unchanged. Profiles are in `us-central1` and BOT DEE uses a global Gemini key; EU hosting and Vertex AI are still open before public launch (ADR 0001 D6). The music question is answered without a model call.

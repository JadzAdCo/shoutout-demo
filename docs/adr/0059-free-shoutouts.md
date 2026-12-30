# ADR 0059: Free ShoutOuts at bars, run by FloqR

Status: accepted (s3.6.076). Design approved by the owner, Donald Banyong, on Dec 30 2026. Everything is off until Master Admin turns it on.

## Context
freeshoutouts.app is a small website for free ShoutOuts at bars. The owner decided that FloqR runs the whole workflow, and the website only shows it. People on floqr.app can post to the same bars.

## Decision

### Who can send
- The person must be at the bar. The TV shows a code that changes every 2 minutes; the current and the previous one work. A scan lasts one hour, for that bar only.
- One free ShoutOut per person and bar every 60 minutes. Master Admin can set 15, 30, 60, 120 or 240 minutes. After the free one, only paid ShoutOuts are offered until the hour is over.
- A guest confirms a phone number or email with a one-time code. A FloqR user is already signed in. The limit is counted by number, email and account, so switching between the two gives no second free one.
- A declined ShoutOut gives the turn back, up to five sends per wait.

### Who approves
- At bars in the United States, Gemini checks every free ShoutOut. It gets the words and the name, never the phone number or email.
- Master Admin picks per bar: a person, Gemini, or the venue chooses. With "a person", Gemini's answer is advice.
- With "Gemini", it approves or declines what it is sure of. Anything else goes to a person, and so does everything when Gemini can't be reached.
- Outside the United States nothing is sent to Gemini and a person always decides, until the AI calls run in the EU (ADR 0015).
- A person is a venue admin, or staff with the new duty `approveShoutOuts`.

### What plays
- FloqR's own templates without a price. The sender's name is the second line.
- Approved free ShoutOuts wait their turn and play for one minute each. They never replace a paid ShoutOut that is on the screen. One that can't play within 3 hours is dropped.

### Ads between ShoutOuts
- On bar TVs, Xibo plays the ads. They are saved on the stick, so they should keep playing if FloqR or the internet is down.
- When a ShoutOut goes up at such a bar, free or paid, `showShoutoutOverAds` adds one Xibo event above the ads that opens the bar's board, and the ads return when it ends. A free one gets 30 seconds more, for the TV to switch. If Xibo refuses, a free one goes back in line.
- Xibo gets times and its own numbers, never the words or the sender. Its key is the secret `XIBO_API_KEY`, as `clientId:clientSecret`.
- `free-shoutout-corner.html` is the changing code alone, for a small widget over the ads.
- LED boards and TVs without Xibo work as before.

### The API
- `freeShoutoutApi` serves the website. Each app signs in with its own Microsoft Entra managed identity. There is no shared key. The allowed identities are in `appApiClients`. FloqR checks the token's signature, tenant, audience and identity, and limits calls per minute.
- Google API Gateway sits in front. FloqR checks the token itself as well, so a mistake in the gateway doesn't open the API.

## Rejected
- A fixed QR code: one photo of it would work from anywhere, for ever.
- Phone location: many people refuse it, it is unreliable indoors, and it is personal data we don't need.
- A shared API key between Azure and Google: it can leak and has to be rotated.

## Data
`docs/RECORD-OF-PROCESSING.md` A33.

| Collection | What | Kept |
|---|---|---|
| `freeShoutoutSettings`, `freeShoutoutVenues` | Settings, and each bar's secret for its codes | While in use |
| `freeShoutoutTurns` | One-way code of a person and bar together | 10 minutes after the wait ends |
| `freeShoutoutGuestCodes` | One-time code (hashed), tries | 2 hours |
| `freeShoutoutGuests` | Confirmed number or email behind a random token | 2 hours |
| `freeShoutoutSends` | State of each ShoutOut, for the sender's page | 30 days |
| `shoutouts` (free ones) | The ShoutOut, with no phone number or email for a guest | 12 months |
| Evidence log (ADR 0055) | Who sent it and from which address | 12 months for free ones |
| `freeShoutoutApiCalls` | Calls per app and minute | 1 hour |
| `appApiClients` | Each app's Entra identity and call limit, no keys | While in use |

IP addresses go only in the evidence log. Pages can't create a free ShoutOut, change its words or change its deletion date (Firestore rules).

## Not proven yet
Real texts, WhatsApp and email codes, Gemini with the live key, a real Azure identity, the gateway, the code on a small LED board, and Xibo on a real Amazon Signage Stick: how fast the board comes up, that the ad returns, and whether Xibo counts an ad that was cut off as played.

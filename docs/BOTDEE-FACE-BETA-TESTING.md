# BOT DEE Face (beta) — setup and live test steps

The face sits on top of BOT DEE Voice. Finish `docs/BOTDEE-VOICE-BETA-TESTING.md` first.
Nothing here goes to patrons until every step below passes and the owner approves.

## 0. One-time setup (owner)

1. **Consent.** Sign the written likeness and voice release (face, and voice if you clone it). Keep it with admin records.
2. **Anam (free).** Sign up at lab.anam.ai on the Free plan. Create a custom avatar from one square photo of yourself:
   at least 1152x1152, head and shoulders with margin, neutral face, mouth closed, plain background, no hands.
   Copy the **avatar id** and create an **API key**.
3. **Cartesia (optional, $5/month).** Only if you want your own voice: Pro plan, Instant Voice Clone from 10 seconds to
   2 minutes of clean speech. Copy the **voice id** and an **API key**. Otherwise skip and use `none` below.
4. **Secrets** (from a terminal signed in to Firebase, or `scripts/seed-accounts-profile.js` section `botDeeFace`):
   - `BOTDEE_ANAM_API_KEY` = the Anam API key
   - `BOTDEE_CARTESIA_API_KEY` = the Cartesia API key, or `none`
5. **Deploy** (only with the owner's OK): Functions with commit tag `[firebase-deploy-face]`, Firestore rules, Pages.
6. **Settings doc.** Firestore → `botDeeFaceSettings/default`:

   | Field | Value |
   | --- | --- |
   | `avatarId` | Anam avatar id |
   | `voice` | `google` (default) or `donald` |
   | `cartesiaVoiceId` | Cartesia voice id (only for `donald`) |
   | `likenessName` | Name shown in the caption, e.g. `Donald Banyong` |
   | `portraitUrl` | Optional still image while the face sleeps (`./images/...` or `https://...`) |
   | `faceInRooms` | `false` (default: no face in Rooms) or `true` (a member-size 44px round tile, no big panel) |
   | `idleSeconds` | Optional, default `30` |

7. **Release Control.** Master Admin → Features / Svc Status Mgmt → **BOT DEE Face**: Enable Feature = 1, Beta = 1.
   Beta & Testing: tick **BOT DEE**, **Voice** and **Face** for each tester.

## 1. Gate

| Who | Expected on botdee.html after tapping the mic |
| --- | --- |
| Tester with Face ticked | Face panel with the **AI** badge and caption |
| Tester with Voice but not Face | Voice works, no face panel |
| Enable Feature = 0 | No face for anyone; voice unchanged |
| `avatarId` empty or secret `none` | No face panel; voice unchanged |

## 2. Private chat

1. Tap the mic. The portrait shows, pulses, then turns into the live face within about 2 seconds.
2. Ask "What's on in Miami this weekend?" Lips move with BOT DEE's voice; cards appear as usual.
3. Talk over BOT DEE. Voice and lips stop together.
4. Stay silent for 30 seconds. The face goes back to the still portrait. Ask again: it wakes; the first reply may be
   voice-only while it reconnects.
5. Ask "Are you a real person?" BOT DEE must say it is an AI.
6. Tap the mic off. The panel disappears.

## 3. Room / Room SMARTreservation

1. Open a Room and tap the mic. The still portrait shows; the face stays asleep.
2. Talk without saying BOT DEE for 30 seconds. The face must not wake.
3. Say "BOT DEE, which tables are free Friday?" The face wakes and answers.
4. "BOT DEE, hold the table / pay for it" must still not hold or pay.

## 4. Voice switch (only with a Cartesia key)

1. Set `voice` = `donald`. Start a new mic session. BOT DEE speaks in the cloned voice through the face.
2. Set `BOTDEE_CARTESIA_API_KEY` to a wrong key (or block `api.cartesia.ai` in DevTools). BOT DEE falls back to
   Google's voice within about 2 seconds and keeps the face. Console: `cloned voice failed, using Google's voice`.
3. Set `voice` back to `google`. The next mic session uses Google's voice.

## 5. Failure fallbacks

- Block `unpkg.com` or `api.anam.ai` in DevTools: voice still works, no face (console `BOT DEE face start failed`).
- Anam Free ends a session at 3 minutes: the face returns to the portrait and wakes on the next request.

## 6. Cost check (free plans)

Anam Free gives 30 minutes a month. Keep tests short and check usage in lab.anam.ai after each round.

## 7. What to send back if something fails

Time, device and browser, private or room, Google or cloned voice, what you said, and console lines starting with
`BOT DEE face` or `BOT DEE voice`. Server: Firestore `botDeeFaceSessions` and Functions logs for `startBotDeeFace`.

## 8. Decisions and revisits (owner, Dec 10 2026)

- **Rooms:** no face by default, so Rooms keep their space. `faceInRooms = true` shows only a member-size round tile.
- **Voice:** patrons get no voice toggle. BOT DEE is designed after the founder and uses a male voice.
- **Gemini's own cloned voice:** revisit when the Google project reaches Tier 3 ($1,000 paid and 30 days). Until then
  the founder's voice runs through Cartesia while the face is on.
- **Before the face goes beyond the beta group:** complete the AI disclosure legal check (Claude Doc "BOT DEE Face:
  AI disclosure legal check").

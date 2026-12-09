# BOT DEE Voice (beta) — live test steps

Live page: `https://jadzadco.github.io/shoutout-demo/botdee.html` (hard refresh after deploy).
Use Chrome or Safari on a laptop and on a phone. Headphones make the first test easier.

## 0. Turn the beta on (Master Admin, once)

1. Master Admin → **Features / Svc Status Mgmt** → unlock SOS2FA → **Release Control**.
2. If there is no **BOT DEE Voice** row, press Reload (seed creates it).
3. On **BOT DEE Voice**: Enable Feature = 1, Enable Beta Feature = 1 → Save (reason prompt).
4. **Beta & Testing**: tick **Voice** (and **BOT DEE**) for each tester → **Save feature access**.

## 1. Gate

| Who | Expected on botdee.html |
| --- | --- |
| Master Admin | Small mic button with a β badge beside Send |
| Beta tester with Voice ticked | Same |
| Beta tester without Voice, or a regular patron | No mic button |
| Enable Feature = 0 | No mic button for anyone |

## 2. Private chat

1. Tap the mic. Allow the microphone. Status shows **Starting voice…** then **Listening…**; the button turns red.
2. Say: “What's on in Miami this weekend?” Your words appear as a user bubble, BOT DEE's normal reply and cards appear, and BOT DEE speaks a short version.
3. While it is speaking, talk over it (“wait, stop”). Speech stops within about half a second (barge-in).
4. Type a message, then speak a follow-up that depends on it (“and the second one?”). The answer should use the typed context.
5. Tap the mic again. It turns off and the status clears.
6. Leave the mic on and stay silent for 5 minutes. It turns off with **Voice turned off after 5 minutes of silence.**

## 3. Room SMARTview / Room SMARTreservation

1. Open a Room SMARTview (Join Now) or a Room SMARTreservation pop-out, then tap the mic. Status shows **Listening in this room — start with “BOT DEE”.**
2. Talk normally without saying BOT DEE, or play music near the phone for 30 seconds. BOT DEE must stay silent and post nothing.
3. Say “BOT DEE, which tables are free Friday?” The request appears in the room transcript and BOT DEE answers.
4. Say “BOT DEE, hold the table” or “pay for it”. BOT DEE must not hold or pay; the Hold it / pay buttons stay the only way.
5. Close the pop-out with the mic on. Voice reconnects in private mode (status changes back to **Listening…**).

## 4. Edge cases

- Deny the microphone permission: status shows **Microphone access is blocked…** and typing still works.
- Keep a session going past 10 minutes: it should continue (Live reconnects with a resumption handle).
- Switch the UI language (e.g. French) and start voice: BOT DEE answers in that language.

## 5. What to send back if something fails

The time, device and browser, private or room, what you said, and the browser console lines that start with `BOT DEE voice`.
Server records: Firestore `botDeeVoiceSessions` (mode, status, end reason, counts) and Functions logs for `startBotDeeVoice`.

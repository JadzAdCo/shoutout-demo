# BOT-DEE Vision

Talk to an Anam AI avatar on your phone while it sees what your phone camera sees. Hold a pen up to the lens, ask "what am I holding?", and BOT-DEE answers out loud.

This is a standalone Node.js app. It is not part of the FLOQR site or Firebase functions in the rest of this repo, and nothing here is deployed by the repo's workflows.

## How it works

```
Phone browser                                   server.js                         Cloud
─────────────                                   ─────────                         ─────
Start ──────────── POST /api/session-token ───▶ Anam session token  ───────────▶ api.anam.ai
Anam SDK streams avatar video + listens to mic (speech-to-text runs at Anam)
User stops talking → MESSAGE_HISTORY_UPDATED
  grab one camera frame (≤640px JPEG, q0.7)
  POST /api/vision-chat {messages, imageBase64} ▶ Gemini 2.5 Flash  ───────────▶ Google GenAI
  ◀───────────── streamed plain-text chunks ────
  talkStream.streamMessageChunk(chunk) → avatar speaks with lip-sync
User talks over the avatar → TALK_STREAM_INTERRUPTED → fetch aborted → Gemini call aborted
```

- The session token uses `llmId: "CUSTOMER_CLIENT_V1"`, so Anam handles speech-to-text, voice and lip-sync, and the reply text comes from this app.
- Only one frame is sent per question, captured right when you finish speaking. That keeps mobile data and latency low.
- The frame goes into the same Gemini user turn as your latest question. Earlier turns are sent as text only (last 20 messages).
- Gemini "thinking" is turned off (`thinkingBudget: 0`) so the avatar starts talking quickly.
- API keys stay on the server. The browser only ever sees a short-lived Anam session token.

## Setup

Needs Node.js 20 or newer.

```bash
cd botdee-vision
npm install
cp .env.example .env      # then edit .env
```

Fill in `.env`:

| Variable | Where to get it |
|---|---|
| `ANAM_API_KEY` | [Anam Lab](https://lab.anam.ai) → API Keys |
| `ANAM_AVATAR_ID` | Anam Lab → Avatars (copy the avatar id) |
| `ANAM_VOICE_ID` | Anam Lab → Voices (copy the voice id) |
| `GEMINI_API_KEY` | [Google AI Studio](https://aistudio.google.com/apikey) |
| `ANAM_AVATAR_MODEL` (optional) | `cara-4.1-express` (default), `cara-4`, `cara-4-latest` or `cara-3` |
| `GEMINI_MODEL` (optional) | defaults to `gemini-2.5-flash` |
| `PORT` (optional) | defaults to `3000` |

`.env` is git-ignored. Never commit real keys.

## Run

```bash
npm run dev          # Vite + API on one port, with hot reload
# or
npm run build && npm start   # serves the built files from dist/
```

Open http://localhost:3000 on your computer, tap **Start Session**, and allow the camera and microphone. `http://localhost:3000/api/health` shows whether the keys are loaded.

## Testing on a phone (HTTPS required)

Phone browsers only allow the camera and microphone on `https://` pages (or `localhost`, which on a phone is the phone itself). So `http://192.168.x.x:3000` will load but the camera will be blocked. Use one of these:

### Option A: ngrok (easiest, works on any network)

1. Install ngrok from https://ngrok.com/download and run `ngrok config add-authtoken <your token>` once.
2. Start the app: `npm run dev`
3. In a second terminal: `ngrok http 3000`
4. Open the `https://….ngrok-free.app` URL on your phone (scan it with a QR generator if typing is a pain).

ngrok hostnames are already allowed in `vite.config.js`. Cloudflare's quick tunnel also works: `cloudflared tunnel --url http://localhost:3000` (`*.trycloudflare.com` is allowed too). If you use another tunnel, add its hostname to `server.allowedHosts` in `vite.config.js`.

Anyone with the tunnel URL can use your Anam and Gemini credits while it is running, so stop the tunnel when you are done.

### Option B: local HTTPS on your Wi-Fi with mkcert

1. Install [mkcert](https://github.com/FiloSottile/mkcert) and run `mkcert -install`.
2. Find your computer's LAN IP (the server prints it on startup, e.g. `192.168.1.20`).
3. Make a certificate:
   ```bash
   mkdir certs
   mkcert -key-file certs/key.pem -cert-file certs/cert.pem 192.168.1.20 localhost
   ```
4. Add to `.env`:
   ```
   SSL_KEY_FILE=./certs/key.pem
   SSL_CERT_FILE=./certs/cert.pem
   ```
5. `npm run dev`, then open `https://192.168.1.20:3000` on the phone (same Wi-Fi).
6. Make the phone trust the mkcert root CA (run `mkcert -CAROOT` to find `rootCA.pem`):
   - **iPhone:** AirDrop or email `rootCA.pem` to the phone, install the profile in Settings → General → VPN & Device Management, then turn it on in Settings → General → About → Certificate Trust Settings.
   - **Android:** Settings → Security → Encryption & credentials → Install a certificate → CA certificate, and pick `rootCA.pem`. Chrome on Android may still need the page opened once and "Advanced → Proceed".

Without step 6 you can usually tap through the browser warning, but iOS Safari sometimes blocks the camera on an untrusted certificate. ngrok avoids this.

## Using it

- **Start Session** opens the back camera (falls back to the front one), connects the avatar and greets you.
- **Flip Camera** toggles between the back (`environment`) and front (`user`) camera. The front preview is mirrored on screen; the frame sent to Gemini is not.
- **Stop** ends the Anam session and turns the camera off.
- Talk over the avatar to interrupt it. The in-flight Gemini request is cancelled.

Tips: on iPhone use Safari, keep the phone unmuted (ring/silent switch) so you hear the avatar, and use headphones if the avatar keeps hearing itself.

## Files

| File | What it does |
|---|---|
| `server.js` | Express server: `/api/session-token`, `/api/vision-chat`, `/api/health`, Vite in dev, `dist/` in prod, optional HTTPS |
| `index.html`, `src/main.js`, `src/style.css` | Mobile UI: avatar video, camera picture-in-picture, buttons, Anam SDK wiring, frame capture |
| `vite.config.js` | Build output and allowed tunnel hostnames |
| `.env.example` | Template for `.env` |

## Troubleshooting

- **"Could not start: Set ANAM_API_KEY…"**: `.env` is missing values, or you started the server from another folder. Run it from `botdee-vision/`.
- **"Anam did not return a session token"**: check the server log. A 401 means a bad `ANAM_API_KEY`; a 400 usually means a wrong avatar or voice id, or an avatar that does not support the chosen `ANAM_AVATAR_MODEL`.
- **Avatar never answers**: check the server log for `[vision-chat]` errors (bad `GEMINI_API_KEY`, quota).
- **Camera is black or blocked on the phone**: the page is not on HTTPS. See "Testing on a phone".
- **"Blocked request. This host is not allowed."**: add your tunnel hostname to `server.allowedHosts` in `vite.config.js`.

## Not production-ready yet

`/api/session-token` and `/api/vision-chat` have no login or rate limit. Before putting this on a public URL for longer than a test, put it behind auth (for example the FLOQR sign-in) and add per-user limits.

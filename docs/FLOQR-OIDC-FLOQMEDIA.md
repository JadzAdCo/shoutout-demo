# FloqR OIDC client for FloqMedia Spatial Studio

FloqR is the identity issuer. FloqMedia Spatial Studio is a **public** OIDC client (authorization code + PKCE S256). There is no FloqMedia signup and no second user database.

Authorize HTML is live on GitHub Pages. `issueFloqrOidcAuthCode` / `floqrOidcToken` deploy with `[firebase-deploy-spatial]`. Feature catalog writes (`setFeatureServiceFlags` / `seedFeatureServices`) deploy with `[firebase-deploy-features]`. Token HMAC is Secret Manager `FLOQR_OIDC_JWT_SECRET` (`defineSecret`). Production Firestore/Storage rules are not applied (`docs/spatial-studio-floqr-rules-draft.md`).

## Auth audit (this repo)

| Piece | Finding |
|---|---|
| Identity | Firebase Auth in `firebase-config.js` (`shoutoutdemo-5b402`). Providers: Google, Microsoft, Facebook, Email OTP, SMS, WhatsApp. |
| Private pages | `floqr-auth-gate.js` redirects unsigned visitors to Search `returnTo` (all methods). Master Admin keeps its own allow-listed UI. |
| Satellites | `floqr-session-shell.js` — `./?profileRequired=sign-in&returnTo=<file+query>` (strips `v`). Authorize + Si-nema bind this shell. |
| Parallel signup | None. OIDC authorize reuses `auth.currentUser`. `sub` is the Firebase uid. |

## Registration values FloqMedia must receive

Set these on the FloqMedia site (already read as `NEXT_PUBLIC_*`):

```
NEXT_PUBLIC_FLOQR_ISSUER=https://jadzadco.github.io/shoutout-demo
NEXT_PUBLIC_FLOQR_CLIENT_ID=floqmedia-spatial-studio
NEXT_PUBLIC_FLOQR_AUTHORIZE_URL=https://jadzadco.github.io/shoutout-demo/floqr-oidc-authorize.html
NEXT_PUBLIC_FLOQR_TOKEN_URL=https://us-central1-shoutoutdemo-5b402.cloudfunctions.net/floqrOidcToken
```

Authorize query (FloqMedia already sends): `response_type=code`, `scope=openid`, `code_challenge_method=S256`, `redirect_uri=https://studio.floqmedia.com/auth/callback`.

Allowed production redirects:

- `https://studio.floqmedia.com/auth/callback` (canonical; dedicated Spatial Studio host)
- `https://studio.floqmedia.com/spatial-studio/auth/callback`
- `https://www.floqmedia.com/spatial-studio/auth/callback` (legacy)
- `https://floqmedia.com/spatial-studio/auth/callback` (legacy)

Localhost redirects are **off** unless Functions env `FLOQR_OIDC_ALLOW_LOCALHOST=1`.

## Token

POST `application/x-www-form-urlencoded` to the token URL:

`grant_type=authorization_code&code=&redirect_uri=&client_id=floqmedia-spatial-studio&code_verifier=`

Response JWT (`id_token` and `access_token`, same HMAC-signed token): payload includes `sub` (Firebase uid), `iss`, `exp`, plus `name` / `preferred_username` / `email` when present. FloqMedia does **not** verify the signature in the browser. Production cloud save still needs a **server** that verifies HMAC with `FLOQR_OIDC_JWT_SECRET`. Do not put tokens in the spatial project file.

HMAC secret: Firebase Secret Manager `FLOQR_OIDC_JWT_SECRET` (`defineSecret` on `floqrOidcToken` / `floqrSpatialGrant`; accounts profile account `floqrOidc`). Never git, Pages, or FloqMedia `NEXT_PUBLIC_*`. Token exchange fails closed if the secret is missing. CI creates the secret once if absent (value not logged).

## Grant HTTP (after OIDC)

`POST https://us-central1-shoutoutdemo-5b402.cloudfunctions.net/floqrSpatialGrant`  
`X-Floqr-Authorization: Bearer <id_token>` (Studio sends this header; `Authorization: Bearer` is still read). Allow-headers include `X-Floqr-Authorization`. The token must have `aud` = `floqmedia-spatial-studio`.

Body is a grant **reference** only (`projectId`, destination, permissions, `pinRevisionId`). `editableUntil` is always `null` on the grant. Files stay on FloqMedia.

## Plan trace (guest import)

Spatial Studio posts a PDF, SVG, or still image from `/start`. Guests are allowed. FloqR does not store the file, the trace, a project, or a grant.

`POST https://us-central1-shoutoutdemo-5b402.cloudfunctions.net/floqmediaPlanTrace`

```json
{ "fileName": "lobby.png", "mime": "image/png", "dataBase64": "..." }
```

CORS origins: `https://studio.floqmedia.com`, `https://www.floqmedia.com`, `https://floqmedia.com`, `http://localhost:3000`, `http://127.0.0.1:3000`, `http://studio.localhost:3000`. Allow-headers: `Content-Type`, `Authorization`, `X-Firebase-AppCheck`. Spatial Studio sends a limited-use App Check pass on that header. FloqR verifies it once with `verifyToken(token, {consume:true})` and does not store the pass. Enforcement is the default: a missing, invalid, or reused pass returns 401 `{ok:false, error:"This request was not accepted."}` and Gemini is not called. Unset `FLOQR_APP_CHECK_ENFORCE` still enforces. `FLOQR_APP_CHECK_ENFORCE=0` is monitor mode for tests only. The deployed function is `1`. Every outcome is an `appLogs` row category `app-check`, and a rejected pass is also category `security`. Deploy with `[firebase-deploy-spatial]`. Do not turn on Firebase console enforcement for this function. Gemini secret is `GEMINI_API_KEY` (same as SmartView / BOT DEE). The prompt is floor-plan only. The Gemini access log records success/failure, model, and token counts only when Gemini ran — never the pass, `dataBase64`, or the SVG.

## Code exchange for the Studio callback

`POST https://us-central1-shoutoutdemo-5b402.cloudfunctions.net/floqmediaOidcExchange`

The Studio callback page posts `grant_type`, `code`, `redirect_uri`, `client_id`, `code_verifier`, and `nonce` here. Only the three production callbacks are accepted (`https://studio.floqmedia.com/auth/callback`, and `/spatial-studio/auth/callback` on www and the apex). Localhost is rejected. CORS is limited to those three origins. The code is read and marked used in one Firestore transaction (also now true for `floqrOidcToken`). The signed token is verified (HS256, `iss`, `aud`, `sub`, `exp`, `nonce`) before it is returned. The function does not log the code, the verifier, or the token. Deploy with `[firebase-deploy-spatial]`.

When the patron ticks the guest-draft box, the authorize page sends `draft_id` and the token carries `guest_attach_draft` for that one draft.

## Feature gates for Studio callers

`floqr-studio-access.js` verifies the Studio bearer (signature, `iss`, `aud`, `exp`) and then runs `assertFeatureAccess` for the verified `sub`, the same `features/{key}` + `betaTesters` check FloqR callables use. Si-nema endpoints called from Studio use it with key `sinema`, so a test-state feature stays limited to Master Admins and granted beta testers.

# Si-nema stencil library (FloqR side)

Si-nema is a FloqR feature in test state (`features/sinema`: `IsFeatureEnabled` 1, `IsTestFeature` 1 when the beta opens). Only Master Admins and beta testers granted `sinema` can call it. Studio calls are gated by `floqr-studio-access.js`, which uses the same check as FloqR callables. Plan and render balance (`sinemaEntitlements/{sub}`) come in a later change. They do not replace this beta gate.

## Endpoint

`POST https://us-central1-shoutoutdemo-5b402.cloudfunctions.net/sinemaStudioApi`

Header `X-Floqr-Authorization: Bearer <FloqR OIDC token>`. Body `{ "action": "...", "data": { ... } }`.

| Action | Data | Result |
| --- | --- | --- |
| `stencil.save` | `grantId`, `tag`, `name`, `cameras[{tag, cameraId, name}]`, `scaleProvenance`, `scaleConfidence` | `{ stencil }` |
| `stencil.list` | — | `{ stencils }` |
| `stencil.archive` | `stencilId` | `{ stencilId, status }` |
| `cast.save` | `tag`, `displayName`, `measurements`, `photos[{photoId, kind, attire}]`, `consent{accepted, version, scopes}`, `age{over18}` | `{ profile, usable }` |
| `cast.list` | — | `{ profiles }` |
| `cast.withdrawConsent` | `castId` | `{ profile }` |
| `shot.save` | `productionId`, `cameraTag`, `castTags`, `action`, `durationSec`, `sceneEnd`, `direction`, `modelRoute`, `placementSlots` | `{ shot }` |

## Tags

- Place stencil: `apt_bedroom`
- Camera preset: `apt_bedroom.cam_bedside`. The prefix must be the stencil tag.
- Cast profile: `patron2.profile`

## Rules

- A place stencil pins a Si-nema grant (`use_in_sinema`, active, owner = caller) at its `pinRevisionId`. FloqR stores only FloqMedia camera ids, not poses, photos, or geometry.
- A cast profile is the caller's own likeness. Reference photos use `attire: "fitted_clothing"`. Nude, underwear, and lingerie capture is refused. The profile needs consent version `sinema-cast-2026-12` with `likeness_in_own_films`, and `over18: true`. A client can only self-attest age. `id_verified` is set by a server-side verifier (`markAgeVerified`). A cast profile can be used in a shot only when its age is ID-verified and its consent is active. Withdrawing consent blocks use right away.
- Photo media goes to Cloud Storage at `sinema/cast/{uid}/{castId}/{photoId}`. Upload URLs come in a later change. `storage.rules` stays default-deny.
- Shot records carry `sceneEnd`, `placementSlots[]` (status `open → offered → sold → rendered → approved`, or `rejected`, which falls back to a fictional brand; `patronOptIn`; `campaignId`), and `attempts[]` as the cost meter. `buildAdBreaks` places episode `adBreaks[{breakId, atSec, afterShotId, maxPodSec, channels}]` only after `sceneEnd` shots.

Collections `sinemaStencils`, `sinemaCastProfiles`, and `sinemaShots` are Functions-write and are not in `firestore.rules` (default deny). Deploy with `[firebase-deploy-spatial]`, and only with approval.

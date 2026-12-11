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

## Screen surfaces (ad screens)

Every LED or display surface in a stencil is a screen: `stencil.save` takes `screens[{tag, kind, surfaceId, widthM, heightM, pixelWidth, pixelHeight, nits, face}]`. Tags look like `main_st.scr_billboard`. `surfaceId` is the FloqMedia plan object id; the quad geometry stays on FloqMedia.

| Kind | Mount | Min on screen | Brands per scene | Licence notes |
| --- | --- | --- | --- | --- |
| `arena_led_wall` | fixed | 3 s | 1 | No team, league or arena marks |
| `led_truck` | vehicle | 2 s (hero pull-up 4 s) | 1 | |
| `coffee_trailer` | vehicle | 4 s | 1 | Vendor brand is a separate business stencil |
| `shoutout_display` | fixed | 3 s | 1 | ShoutOut / FloqCAST / SponsorWall |
| `digital_billboard` | fixed | 2 s | 3 | |
| `window_ad` | fixed | 2 s | 1 | Shop location licence (or fictional shopfront) and advertiser trademark licence |
| `delivery_car_led` | vehicle | 2 s | 1 | No delivery-platform branding |
| `led_poster` | fixed | 2 s | 1 | |

A shot slot `{kind: "screen", screenTag, appearance, onScreenSec}` is checked against the surface minimum. It is marked `compositing: "post_composite"`: the guide clip shows a flat tracking pattern, the video model never draws the ad, and the creative is composited onto the tracked screen plane after generation. At render time the Director calls `bindScreenCreative(slot, {creativeId, mediaType, aspect, durationSec, startOffsetSec, fit})`, which only works on a sold, patron-opted-in slot. A creative more than 2% off the screen aspect is letterboxed unless the campaign asks for `cover`. `checkScreenRotation` enforces brands per scene. Re-saving a shot keeps the bound creative. Prices stay in the pricing config.

## Render adapters (Luma and Omni)

Stencil to guide to render. Spatial Studio renders a guide from a stencil camera and uploads it with `guide.upload` (start frame, optional end frame, optional MP4 guide clip up to 16 MB). `render.start` picks the model and writes a `sinemaRenderJobs` row. The `sinemaRenderWorker` Firestore trigger calls the model and saves the MP4 to `sinemaRenders/{uid}/{shotId}/{attemptId}.mp4`. `render.status` returns the state and, when done, the owner's download link.

- Routing (`chooseProvider`): `set_locked` goes to Luma, `face_closeup` to Gemini Omni, and `auto` goes to Luma when a guide clip exists, otherwise Omni.
- Luma Ray 3.2 (`https://agents.lumalabs.ai/v1/generations`, `Authorization: Bearer LUMA_AGENTS_API_KEY`). A guide clip becomes `type: "video_edit"` with `strength: adhere_2` and depth, pose and trajectory controls, so the room and camera move stay as rendered. Frames only become `type: "video"` with `start_frame` and `end_frame` (5 s). Status is polled; Luma output URLs expire after an hour, so the worker copies the video into Storage.
- Gemini Omni Flash (`https://generativelanguage.googleapis.com/v1beta/interactions`, `x-goog-api-key: GEMINI_API_KEY`, model `gemini-omni-1.2-flash`, override with `SINEMA_OMNI_MODEL`). Frames go inline with `<FIRST_FRAME> <LAST_FRAME>` prompt tags; a clip uses task `edit`. Delivery is `uri`, downloaded with the key and copied to Storage.
- Gates at render time: the `sinema` beta gate, shot ownership, `castUsable` for every cast tag (so no cast likeness renders until the age-check method is chosen), at most 6 attempts per shot, and an estimated $5 per owner per day. The attempt limit and the daily spend counter (`sinemaRenderSpend/{uid}_{day}`) are checked and charged in one transaction, so parallel starts cannot both pass; a request the provider never accepted is refunded. The guide clip's length is read from the MP4 on the server (mvhd, or fragment sample durations for MediaRecorder files), never from the client. Each attempt is a row in `shot.attempts` with provider, mode, billed seconds and estimated USD. Prices are estimates; the provider invoice is the record.
- Resolutions are checked per provider (Omni has no 540p) and an unsupported one is a 400. Omni clips over 10 s or 10 MB are sent as frames instead. A job the worker could not finish inside its 540 s timeout is finished by the next `render.status` (Luma polled once; anything else marked `timeout`).
- `shot.save` merges inside a transaction, so it never drops attempts or guide parts written by a render at the same time.
- Screens: the prompt keeps every screen on the tracking pattern and forbids real brands; campaign creative is composited afterwards.
- Keys: `LUMA_AGENTS_API_KEY` and `GEMINI_API_KEY` are Secret Manager secrets bound to `sinemaStudioApi` and `sinemaRenderWorker`. CI creates a `not-configured` Luma placeholder once so deploys do not fail; the adapters answer 503 `provider_not_configured` until the real key is set with `firebase functions:secrets:set LUMA_AGENTS_API_KEY`. The CI step never overwrites an existing secret.

## Cast: consent and ID check at the time of use

A cast profile (`cast.save`) can be saved with only a tag, name and height. Without
consent it is `pending` and never usable. The owner is always the person shown. Re-saving
without a photo list keeps the photos on file. A shot may name a pending cast member
(`shot.save` refuses only a missing or withdrawn one); `render.start` asks for the missing step.
Every profile write re-reads the stored row in a transaction, so a racing save or upload can
never undo a withdrawal.

| Action | Who | What it does |
| --- | --- | --- |
| `cast.photo.upload` | owner | Adds a clothed reference photo (JPEG/PNG by magic bytes, 8 MB max) at `sinema/cast/{uid}/{castId}/{photoId}`. |
| `cast.consent` | owner | Accepts consent `sinema-cast-2026-12` (scope `likeness_in_own_films`) and confirms 18+. Age becomes `self_attested`. Audited. |
| `cast.withdrawConsent` | owner | Withdraws active consent, removes `referenceSet` and sweeps its files. Audited. |
| `cast.cleanup` | owner | Runs the storage sweep for one profile (safe to repeat). |
| `cast.pendingIdChecks` | Master Admin | Lists consented profiles still waiting for an ID check (name, tag, owner uid; no photos). |
| `cast.verifyAge` | Master Admin | Records that they checked the person's ID (`id_verified`, verifier email, reason of 8+ characters), for any owner via `ownerFloqrSubject`. A Master Admin may verify their own profile; the audit row marks `selfVerified`. |
| `cast.reference.generate` | owner | Needs `castUsable()`. Builds one view per call (`view`: face_front, face_three_quarter_left, face_three_quarter_right, body_front; same `runId` for one set) with Gemini image (`SINEMA_CAST_IMAGE_MODEL`, default `gemini-3.1-flash-image`, 80 s per call) from up to 4 photos. Clothed, plain background. Stored under `.../reference/{runId}/`; a withdrawal during the call wins. Audited. |

When something is missing, `cast.reference.generate` returns `409 { error: "cast_needs", needs: [...] }` and
`render.start` returns `409 { error, castNeeds: [{ castTag, castId, needs }] }`, with needs from
`consent`, `adult` and `id_check`. Studio asks for that step in place. Events go to `sinemaCastAudit`.

`cast.save` ignores `consent`, `age` and `photos`: those change only through the audited actions above.

**Likeness files.** Nothing is ever overwritten. Each upload gets a server-minted photo id and its own path;
each reference view attempt is stored at `reference/{runId}/{view}-{random}.{ext}`. A new photo of the same
kind replaces the old one in the profile. Runs are ordered by start time: a call that continues a run that is no
longer current, or a run that started before the current one, gets `409 reference_run_superseded`.
Generation sends at most 14 MB of photos to Gemini (its inline limit is 20 MB), records the photo ids actually sent,
and returns `photo_missing` if stored photos are gone.

Cleanup is one idempotent sweep (`sweepCastStorage`). It lists `sinema/cast/{uid}/{castId}/` and deletes only files
the stored profile does not use, so it never touches a current path. Once consent is not active, reference images are
deleted at once (no reference can be saved then: every view is saved only under the same `consentId` it was made
under, else `409 consent_changed`). Every other unused file is deleted once it is 5 minutes old.
Before any file is stored, `sweepDueAtMs` is reserved for when its grace period ends, so a crash between storing and
recording still leaves the orphan swept; a refused or failed record deletes the new file. Actions that free a file set
`sweepDueAtMs` in their own transaction; a sweep clears it only if it still holds the exact value the sweep read and
is not a future reservation. Sweeps run best-effort after those actions (a failed sweep never fails the action), in
`cast.list` (up to 3 due profiles per call) and in `cast.cleanup`; Studio shows `cleanupPending` and offers a retry.
All views of one run use the photos its first view used (`reference_sources_changed` if one was replaced).
New tags are locked in `sinemaCastTags` inside the save transaction, so two "New profile" saves can't share a tag.
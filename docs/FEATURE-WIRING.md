# FLOQR Feature Wiring Registry

Living operational map: **what exists** and **how it is wired**.  
Architecture depth → `docs/FLOQR-TECHNICAL-BIBLE.md`.  
Agents: update this file in the same iteration as feature work (see `.cursor/rules/feature-wiring-records.mdc`).

| Field | Value |
|---|---|
| Live Pages | `https://jadzadco.github.io/shoutout-demo/` |
| Firebase | `shoutoutdemo-5b402` · Functions `us-central1` |
| Last registry touch | 2026-11-26 |
| Local copy | `http://127.0.0.1:4173/` — same files as Pages; browser calls still use live Firebase. See `docs/FLOQR-TECHNICAL-BIBLE.md` §13.4. |

---

## Patron Access switches (s3.4.071, ADR 0014)

**Master Admin → Features Mgmt → Patron Access** (moved from Entity Management). One switch per catalog feature
(`functions/feature-services-core.js` `PATRON_GATE_KEYS`; `feature-gates.js` keeps the same list, checked by
`functions/patron-access.test.js`). Stored in `platformSettings/patronFeatureGates` (missing key = on).

- **Off** hides the feature's Search tile, profile links and tabs (`floqr-feature-services.js` `patronGateAllows`)
  and refuses its server calls (`assertFeatureAccess`, `assertPatronFeature`) for everyone except Super Admin and
  beta testers granted that feature (owner, 14 Dec 2026), live and test features alike.
- **Release Control** still decides live / test / off. A feature shows only when both allow it.
- **Save** (`setPatronFeatureGates`, SOS2FA) must send every switch and the `updatedAtMs` it loaded; the form draws
  no switches and keeps Save off until the saved settings load, so a form of defaults can't re-enable features.

## Local Cloud Agent copy

**Purpose:** Edit and test this repo before a Pages publish or a Firebase deploy.

| Layer | Wiring |
|---|---|
| Live site | GitHub Pages `https://jadzadco.github.io/shoutout-demo/` |
| Live backend | Firebase `shoutoutdemo-5b402`: Auth, Firestore, Storage, Functions `us-central1` |
| Local UI | `http://127.0.0.1:4173/` and `http://127.0.0.1:4173/?start=search` |
| Client data | `firebase-config.js` has no emulator switch, so local pages read and write the live project |
| Functions check | `npm test` in `functions/` |
| Rules check | `npx --yes firebase-tools@15 emulators:exec --only firestore,storage --project demo-floqr-rules "npm --prefix rules-tests test"` |
| Detail | `docs/FLOQR-TECHNICAL-BIBLE.md` section 13.4 |

---

## Catalog seed page (`seed.html`)

**Purpose:** Master Admin one-shot Create / Update of packaged `templates`, `clubLocations`, and `events` from `shared-data.js`. Not a patron surface.

| Layer | Wiring |
|---|---|
| Surface | `seed.html` — Create / Update Records. Status on `#seedStatus`. |
| Client | `seed-app.js` — gated to `SHOUTOUT_ADMIN_EMAILS`. Firestore batches ≤450. Progress: templates N/M, clubs, events. Catalog write failures still fail the run (`e.code` + `e.message`; no write backdoor). Obsolete cleanup (`FLOQR_OBSOLETE_LOCATION_IDS` clubLocations/aiIndex + Heist Houston `aiDiscoveryQueue`) is split per collection; `permission-denied` is skipped and seed still reports **Done** with a warning. |
| Data | Client SDK `set({merge:true})` on `templates/{id}`, `clubLocations/{id}`, `events/{id}`. Rules: templates `canManageCatalogTemplates()` (Master Admin / FloqR Admin); clubs/events `isMasterAdmin()` (claim or verified listed email). |
| URL | `https://jadzadco.github.io/shoutout-demo/seed.html` — cache-bust `seed-app.js?v=s3.3.081&r=cleanup`. |

---

## Spatial Studio federation + Si-nema (FloqR side only)

**Purpose:** FloqMedia Spatial Studio already exists (`Jadz-Holdings/floqmedia.com`). FloqR reuses the current Firebase user, issues OIDC (code + PKCE S256) to that public client, stores **grant references** only, and loads a pinned revision as a Si-nema virtual set. Geometry stays on FloqMedia.

Pages `floqr-oidc-authorize.html` / `sinema.html` are live. OIDC + grant + Si-nema Functions deploy with `[firebase-deploy-spatial]`. Feature catalog writes (`setFeatureServiceFlags` / `seedFeatureServices`, including `sinema`) deploy with `[firebase-deploy-features]`. Production `firestore.rules` / `storage.rules` stay unchanged (draft only: `docs/spatial-studio-floqr-rules-draft.md`). Token HMAC is Firebase secret `FLOQR_OIDC_JWT_SECRET` (`defineSecret`, never git / Pages / FloqMedia `NEXT_PUBLIC_*`).

| Layer | Wiring |
|---|---|
| Identity | Existing Firebase Auth + `floqr-auth-gate.js` / `floqr-session-shell.js`. Authorize page `floqr-oidc-authorize.html` + `floqr-oidc-authorize.js`. `sub` = uid. No FloqMedia signup. |
| OIDC | Public client `floqmedia-spatial-studio`. Callable `issueFloqrOidcAuthCode`; HTTP `floqrOidcToken`. JWT HMAC `FLOQR_OIDC_JWT_SECRET`. Redirect `https://studio.floqmedia.com/auth/callback` (legacy www/apex `/spatial-studio/auth/callback` still allowed). |
| Grants | Collections `spatialGrantRefs`, `oidcAuthCodes` (Functions-write). HTTP `floqrSpatialGrant` (Bearer JWT). Callables `recordSpatialGrantRef`, `listMySpatialGrants`, `revokeSpatialGrantRef`, `attachGuestDraftToSubject` (confirm required). `editableUntil` always null on the grant. |
| Plan trace | Guest HTTP `floqmediaPlanTrace` (`POST https://us-central1-shoutoutdemo-5b402.cloudfunctions.net/floqmediaPlanTrace`). Spatial Studio posts `{fileName, mime, dataBase64}` (SVG as prompt text; PDF/image as Gemini inline data) and may send header `X-Firebase-AppCheck`. FloqR returns `{ok:true, trace}` or `{ok:false, error}` and **forgets the drawing** — no project, grant, or file write. CORS allow-headers: `Content-Type, Authorization, X-Firebase-AppCheck`. Origins: `studio.floqmedia.com` / `www.floqmedia.com` / `floqmedia.com` + local `localhost:3000` / `127.0.0.1:3000` / `studio.localhost:3000`. Gemini: `GEMINI_API_KEY` + `FLOQR_GEMINI_TEXT_MODEL` / `gemini-3.6-flash`. Gemini access log records model + token counts only when Gemini ran (never the pass, `dataBase64`, or the drawing). Cap 12 MB / 200 objects. Not a survey. |
| App Check | Enforcement is the default. Unset `FLOQR_APP_CHECK_ENFORCE` still rejects. `FLOQR_APP_CHECK_ENFORCE=0` or `deps.enforce === false` is monitor mode for tests only; the deployed function is set to `1` (onRequest `environmentVariables`, then a post-deploy merge that does not replace other variables). A missing, invalid, or reused pass returns 401 `{ok:false, error:"This request was not accepted."}` and does not call Gemini. One verifier: `inspectAppCheck` → `defaultVerifyAppCheck` → `getAppCheck().verifyToken(token, {consume:true})` in `functions/floqmedia-plan-trace-core.js` for web app Spatial Studio `1:858205816285:web:e586eb1c2d7c4567cfa234` (Fraud Defense / reCAPTCHA Enterprise). Outcomes: `verified`, `app_check_missing`, `app_check_invalid`, `app_check_reused`. A verified pass is consumed once and the trace still runs. Helper `functions/app-check-log.js` writes both rows to existing `appLogs` (no rules change, not `displayAccessLogs`): Diagnostics category `app-check` action `spatial-plan-trace` (verified = info, missing while off = warn, never critical, never category `gemini`); Security category `security` action `app-check` level error for a rejected pass. Security System Message (`inboxNotifications` type `appCheckRejected`, `messageCategory: security`, same feed as display denies) when enforcement is on and the pass is missing, invalid, or reused. Message has no token and no drawing. Master Admin → Diagnostics → Application Logging and Security → Security Logs → App Check. |
| Si-nema | Feature key `sinema` (off/test). Search tile `sinemaBtnCard` sits on the same Search row as FloqCAST (`shoutout-icon-card` + `chrome-photo-face`, `data-feature-key="sinema"`, chrome `data-floqr-chrome-icon="sinema"`). Face art is a **vector** clapper + film + wordmark (`scripts/build-sinema-chrome-icons.py`, SVG under `images/chrome/sinema-svg/`). Ink / accent / metal fills come from the six Site chrome palettes. Screen, sprocket holes, lid-stripe gaps, and hinge centers are **transparent** (never painted black). White/Black Search uses `sinema-whiteblack.png`; other packs stay JPG on the chrome field. Approved FloqMedia official mark `images/chrome/official/si-nema-blacktiffany.webp` is layout reference only. Tile stays `hidden` until Features & Services `searchVisible` (Master Admin sees it with a Beta pill in test). Satellite `sinema.html` + `sinema-app.js` (same chrome hero, no FloqR parent logo). Callables `createSinemaScene`, `saveSinemaScene`, `loadSinemaScene`. Pin `projectId` + `pinRevisionId`. 48h from `originalSavedAtMs`. Geometry preservation `not_exact`. Enable Feature 1 + Beta 1 in Features Mgmt (Save + reason ≥8) after `setFeatureServiceFlags` is live so the row is not Packaged default — otherwise the tile never unhides. |
| Si-nema ad network (phase 1) | Businesses and ad-surface owners list paid stencils for Si-nema movies. Strict stepper (business: identity, stencil, rules, licences, pricing; surface: identity, creative, rules, licences, pricing): a step cannot be skipped, mandatory tags and descriptions are enforced server side (`functions/sinema-listing-core.js`). Callables `sinemaListingCatalog`, `sinemaListingSave`, `sinemaListingMine`, `sinemaListingCheckout`, `sinemaListingCancel`, `sinemaListingAdminQueue`, `sinemaListingReview` (SOS2FA). Collections `sinemaAdListings`, `sinemaAdListingPrivate` (Functions-only, `expireAt` + TTL). Checkout uses `serviceOrders` `orderType: "sinemaListing"` through `stripeFloqrWebhook` / `finalizePaidOrder`. UI: Patron Portal → Ad Campaigns → Si-nema listings (`floqr-sinema-listing.js`); Master Admin → Ad Management → Si-nema listings (`#sinemaListingQueue`). Deploy `[firebase-deploy-sinema-ads]`. ADR `docs/adr/0004-sinema-ad-network-listings.md`; guide `docs/SINEMA-AD-NETWORK.md`. |
| Help | `help-sinema-virtual-set`, `help-floqr-oidc-floqmedia` (patron) + BOT DEE intent `sinema` |
| Out of scope | Spatial Studio UI, COLMAP/splats/survey, copying masters into FloqR, floor plans on FloqR marketing, production rules |

Resume: `@spatial-studio$` / `$sinema$`. Rule: `.cursor/rules/spatial-studio-architecture.mdc`.

---

## DOOH test feed (simulated programmatic exchange, test only)

**Purpose:** test FLOQR screens (ShoutOut displays, WindowAds, LED posters…) against a programmatic digital-out-of-home exchange before we connect a real one. Owner approved 12 Dec 2026; Vistar Media is the first real exchange (sandbox keys requested by the owner).

| Layer | Wiring |
|---|---|
| Core | `functions/dooh-sim-core.js` (pure): strict screen setup (screen → venue type → display → audience; no skipped steps, every field required except where marked), OpenRTB 2.6 bid request (`dooh` object with OpenOOH 1.1 `venuetype` / `venuetypetax: 5`, `imp.qty` multiplier, `imp.dt`, `test: 1`, no `site` / `app` / `user` / `device`), request validator, simulated auction over house test campaigns (FLOQR's own brands only), cost per play, proof of play (from display time to +15 min, once). |
| Functions | `doohSimCatalog`, `doohSimScreens`, `doohSimPlayLog` (Master Admin); `doohSimScreenSave`, `doohSimRetireScreen`, `doohSimRequestAd`, `doohSimProofOfPlay`, `doohSimSetFeed` (Master Admin + SOS2FA); `doohFeedSplashAd`, `doohFeedSplashPlayed` (any signed-in user; no uid stored). Deploy `[firebase-deploy-dooh-sim]`. |
| Data | `doohSimScreens` (1 year after last change), `doohSimPlays` (90 days), `doohFeedPlays` (app plays, 90 days, no uid), `doohSimSettings` (app feed switch, per-minute counter); Functions-only rules, `expireAt` + TTL, no patron data. Audit rows in `adAuditLogs`. |
| UI | Master Admin → Ad Management → DOOH test feed (`#doohSimFeed`, `master-ad-management.js`): set up a test screen, request an ad (shows the bid request and exchange response), confirm the play, play log with totals; App feed switch. App: `floqr-dooh-feed.js` (loaded in `index.html`) feeds `renderSplashAd` in `patron-app.js` for venue search (clubs, events, lounges, lounge-club, beach-clubs) and ShoutOut splash; paid ads win, test ads replace the packaged demo, proof of play on image load. |
| Next | Replace `simulateExchange` with a Vistar sandbox client behind the same screen setup (same request, real endpoint). |

ADR `docs/adr/0005-dooh-simulated-feed.md`. Guide `docs/DOOH-TEST-FEED.md`.

## Google Ad Manager test slot (staff only, test only)

**Purpose:** staff see a Google Publisher Tag ad in the app's venue search and ShoutOut splash. Owner chose 12 Dec 2026.

| Layer | Wiring |
|---|---|
| Core | `functions/ad-gam-test-core.js`: switch validation (on needs a surface; ad unit path `/network/unit`; reason 8+), staff-only config. |
| Functions | `adGamTestConfig` (signed-in; non-staff always `{enabled:false}`), `adGamTestSet` (Master Admin + SOS2FA, audited). Deploy `[firebase-deploy-gam-test]`. |
| Data | `adGamSettings/test`; Functions-only rules; no patron data. |
| App | `floqr-gam-test.js` (index.html, master-admin.html) → `renderSplashAd` in `patron-app.js`: paid/real ads win, then the GAM slot (consent step first), then the DOOH feed, then the packaged demo. |
| UI | Master Admin → Ad Management → DOOH test feed → Google Ad Manager test slot; "Allow / Withdraw Google ads on this device". |

ADR `docs/adr/0006-gam-test-slot.md`.

---

## GDPR data residency (security compliance — not migrated yet)

Owner requirement: **EU / EEA / UK patron PII must live on European Firebase/Firestore hosting** (GDPR). Live today is **`us-central1` only** — that is not the compliance end state. **Middle East location is undecided** (do not invent `me-central1` / `me-west1` / Europe). Do not run the split until the owner schedules it. IP addresses may be stored only in protected security logs, with a time limit (owner decision, ADR 0055; only the owner changes it). New PII stores must stay movable in-region.

Resume: `@gdpr$` / `$residency$`. Rule: `.cursor/rules/gdpr-data-residency.mdc`. Technical Bible §1.16 / §11.3.

---

## Language coverage (matchers, not only chrome)

**Purpose:** Every new or changed function must work in all 11 BOT DEE languages (`en de fr es it pt ru el pl nl ar`). Chrome/help key counts (`floqr-translation.mdc`) are not enough. City / venue / Place SMARTview token lists must include native-script aliases. **s3.3.085:** Master Admin → Features Mgmt → BOT DEE → **City / place tokens** (`#featuresBotDee-cities`) writes `botDeeCityTokens/{placeId}` (aliases in all 11 langs). Operator must pick language. Add runs packaged translate/autocomplete — **not** Gemini. `executeBotSession` primes the catalog; `normalizePlaceNeedle` keeps Unicode letters so ميامي / Μαϊάμι / Майами match. SOS2FA + `FLOQRReasonPrompt` + chained `botdee.city_token_upserted`.

Resume: `@lang-coverage$`. Rule: `.cursor/rules/design-notes-language-coverage.mdc`.

---

## Patron phone unifier + account merge (s3.3.052)

**Purpose:** One mobile = one person. Duplicate Auth/Firestore patrons (e.g. MsLorna vs another Lorna Gmail) are merged by Master Admin. New sign-up / profile complete refuses a second account when the E.164 mobile is already claimed. **Do not run the live Lorna merge or delete Auth until a Master Admin confirms.**

| Layer | Wiring |
|---|---|
| Unifier | Normalized E.164 on `phoneIndex/{p{digits}}` + `users.phoneE164`. Client `phone` remains writable; E.164 / merge fields are backend-only. |
| Patron | Search + My Profile require mobile (`validateMobile({required:true})`). `claimPatronPhone` before `users` save. `phone_in_use` signs out and returns to `./?profileRequired=sign-in&phoneInUse=1`. Merged docs (`accountStatus: merged` / `mergedInto`) bounce to existing sign-in. Helper `floqr-account-unifier.js`. |
| Master Admin | Combined on **Demo Worker Mgmt** (`#demoEmployees`, card `#demoPatronAccountMerge`) and still on Duplicate Records (`#duplicateRecords`, alias `#patronAccountMerge`) so the card does not leak onto other tabs. One **Find patron** per column plus Preview / Merge. Super Admin sign-in + reason + audit; **no SOS2FA** (owner decision Dec 14 2026). Callables `lookupPatronAccounts`, `previewPatronAccountMerge`, `mergePatronAccounts`. Moves Mingl connections, beta `features` union (incl. `mingl`), Inbox `recipientUid`, BOT DEE rooms/threads, blocks. **Never deletes Firebase Auth** (`authDeleted: false`). Chrome copy is operator-neutral (Master Admin, not a named person). |
| Audit | Chained `account.merged` on `featureServiceAuditLogs`. Unchained `account.phone_claimed` / `account.phone_denied`. Agent clients stamp `actorEmail: "agent"`. No client IP on `users` or `phoneIndex`. |
| Rules | `phoneIndex` Functions-only. `mergedInto`, `mergedFromUids`, `accountStatus`, `linkedAuthUids`, `phoneE164`, `phoneNormalized` in `hasBackendOnlyIdentityFields`. |
| Deploy | Functions subset tag `[firebase-deploy-accounts]` (claim/lookup/preview/merge). Pages cache-bust s3.3.069. |
| Help | `help-profile-mobile` (patron, required mobile) · `help-patron-account-merge` (masterAdmin, English). |
| Classification | `phoneIndex` secret PII; `users` merge/E.164 fields; system job `patronAccountUnifier`. Movable in-region; no stored IP. |
| Tests | `functions/account-unifier.test.js`, rules `phoneIndex` block, i18n chrome +12 keys × 11 langs. |

Mingl Search tile for Lorna is a separate change (`floqr-feature-services.js`). After a Master Admin confirms the live merge, the surviving uid must keep `betaTesters.features.mingl=1`.

## Demo Worker Mgmt (s3.3.069)

Master Admin → Entity Management → **Demo Worker Mgmt**. One-time sign-in codes for `temp_*@floqr-demo.com` workers when email OTP is not arriving.

| Layer | Wiring |
|---|---|
| Surfaces | Nav pill + panel h1 `master.demoEmployees` (“Demo Worker Mgmt”). Panel id / hash **`#demoEmployees`** (unchanged). Alias `#demoWorkerMgmt` → same panel. Redirect `demo-signin.html` → `#demoEmployees`. |
| Lookup | **Find demo worker** (`#demoEmpSearch`) + **Generate code**, and same-mobile **Find patron** / Preview / Merge (`#demoPatronAccountMerge`). Duplicate Records keeps `#patronAccountMerge`. |
| Client | `master-demo-employees.js` (`FLOQRMasterDemoEmployees.mount`). SOS2FA Entity Management gate. Reason via `FLOQRReasonPrompt` after Generate. |
| Backend | `issueDemoSignInCode`. Audit `demo.signin_code_issued`. |
| Help | `help-master-demo-signin` (masterAdmin). BOT DEE link label Demo Worker Mgmt, hash `#demoEmployees`. |
| Chrome | `master.demoEmployees` / `.find` / `.select` in all 11 langs. Operator-neutral (no named person). |
| Tests | `functions/demo-signin.test.js`. Diagnostics `s3-3-065-demo-worker-mgmt`. |

---

## Height unit + RydR pickup locale (s3.3.012)

Unit-first height and structured taxi pickup. Profile country wins; if empty, IP country (never stored) from `FLOQRGeoSearch.ipLocation`.

| Piece | Wiring |
|---|---|
| Module | `floqr-profile-locale.js` (`window.FLOQRProfileLocale`) — `bindHeightFields`, `bindPickupFields`, `validateHeight`, `usesZip` |
| Height | Choose **ft** or **m** first, then type. ft = `6'0"` (3'0–8'11); m = `1.78` (1.20–2.51). Mixing blocked. **United States defaults to ft.** Every other country (including Canada) and a non-US IP default to **m**. Typing the country field applies that default. Switching a valid value converts. Dual-read `heightUnit` `ftin`→`ft` |
| Pickup | Street # & Name (one box, saved as `taxiStreetNumber` + `taxiStreetName`), city, state/province (featured countries), ZIP (US resident) or postal (Canada / other / non-US IP). Composed `taxiPickupAddress` for RydR/commerce. Private on `users/{uid}` — not a Mingl public datapoint |
| Surfaces | Search welcome (`index.html`), My Profile (`patron-portal.html`), RydR (`pickup.html`) |
| Data | `users.taxiStreetNumber` / `taxiStreetName` / `taxiCity` / `taxiRegion` / `taxiRegionCode` / `taxiPostalCode` / `taxiPostalKind` / `taxiPickupAddress` — ownMaster PII, self-write |
| Help | `help-profile-height`, `help-profile-country`, `help-profile-mobile`, `help-taxi-pickup-address` (patron) |
| Tests | `functions/profile-locale.test.js`, `functions/geo-catalog.test.js` |

**ShoutOut nights / splash / editor + handle help (s3.3.017):** Venue cards list nights in calendar order with Oxford *and* (`Wed, Thu, Fri, and Sat`). Venue ShoutOut deep links paint `#adSplashPage` immediately (`html.floqr-shoutout-direct`) so Search never flashes blank; the 5s splash hold runs only for a paid/house creative or a Search-path (no venue yet). `showPage` always scrolls to top; Use a template focuses Message. FloqR / Mingl handle `?` sits on the label row (same as Country / Taxi), not in the input bubble — `hydrateInlineHelpButtons` swaps `button.floqr-help-popout` for the standard `details.help-popout`.

**VCC Dashboard queue links + FloqCAST label (s3.3.017):** Club Admin Dashboard `#metricPendingCard` / `#metricFloqCastDashCard` call `activatePanel("panelQueue"|"panelFloqCast")` when the count is **greater than 1**. Visible product name is **FloqCAST** (chrome `admin.floqcastQueue` / `cat.floqcast`); catalog key, files, and callables stay `floqCast`.

**AI Crawling publishing rules + CSV + logs (s3.3.019):** Master Admin → AI Crawling → **Publishing rule** per crawl type (`publishingRules` on `aiDiscoveryRatingCriteria/defaultNightlifeRating`). Nightclubs need Name, Genre, DJ(s), Address, City, Country, and Phone or Email; Promoter(s)/Instagram optional. Shared CSV template for sample / unpublished export / mass import. Review queue uses a real `discovery-queue-table` (not `.report-table`). Card actions are **Publish** (live) and **Save** (queue only). Publish always duplicate-checks. Past events ignored on crawl and cleaned via `retirePastCrawledEvents`. Auto-publish emails Master Admin. Categorized `appLogs` `category: aiCrawl` on Diagnostics → AI Crawling (`master-aicrawl-logging.js`). Modules: `functions/discovery-gates-core.js`, `functions/discovery-log-core.js`, `floqr-discovery-gates.js`.

**AI Crawling workspace (s3.3.020):** One `#aiCrawling` page with inner tabs (`data-ai-crawl-page`: overview / review / run / rules / import / insights). Review is the default tab. Instant Crawl Now and Run Discovery Crawl sit in the always-visible `.ai-crawl-primary-actions` header (not only on Run & schedule). `hideAllSubtabs` only targets `.admin-tabs .admin-subtabs` so in-page crawl tabs stay visible. Rollup KPIs are counts only; last crawl is `#aiCrawlLastRun`. `jumpToStatus` opens Review. Instant Crawl / Run Discovery / Preview / Save schedule bind via `FLOQRDiagnostics.ensureCrawlReady` + `#aiCrawling` `[data-ai-crawl-action]` delegation when AI Crawling mounts (Diagnostics panel is not required). Status writes `#aiDiscoveryStatus`. Clicked crawl buttons get `.is-busy` (grey, disabled, “Sending…” then “function received…”) until the callable returns. Queue `orderBy(createdAt)` empty result falls back to unordered + client sort. `queueCard` is one template (a stray `` ` `` after the opening div made `ai-discovery-service.js` fail to parse, so the queue never painted and Instant Crawl had no discovery handler). Gemini: Fill missing from official page, never invent TBA. Help: `help-ai-crawl-gemini`.

**AI Crawling KPI jump (s3.3.017):** Rollup cards Needs research / Approved / Pending review are buttons (`data-ai-status-filter`) that call `FLOQRAIDiscovery.jumpToStatus` → `#aiDiscoveryStatusFilter` + scroll `#aiDiscoveryQueueList`.

**IP preferred language + Prior / Future travel (s3.3.017):** `FLOQRProfileLocale.languagePlan` maps country/IP to a supported site language (Spain→es, Germany→de). UAE/Dubai prompts Arabic vs English. IP is never stored. Travel Interest split into Prior Travels + Future Travel Destination with `floqr-place-suggest.js` catalog then Gemini. Help: `help-prior-travels`, `help-future-travel`. Turkish pack not added this pass.

| Piece | Wiring |
|---|---|
| Nights | `floqr-feature-landing.js` `openDaysLabel` / `joinAndList` / `featureLanding.list.and` |
| Splash | `index.html` early-paint script; `styles.css` `html.floqr-shoutout-direct`; `patron-app.js` `showAdSplash` |
| Editor | `patron-app.js` `resetPageScroll` + `focusFirstEditorInput({preventScroll})` |
| Handle help | `index.html` / `patron-portal.html` `.label-inline-row` + `help-floqr-handle`; `help-attach.js` `hydrateInlineHelpButtons` |
| iOS select text (s3.3.030) | `styles.css` `select:not([multiple])` uses `appearance:none` + custom chevron. s3.3.030 used `height:auto` + 12/40 padding to stop iPhone clipping (Patron→Datron). |
| Select value centering (s3.3.035) | Same global rule: `height`/`line-height` **48px**, `padding: 0 40px 0 16px` (no block padding). Chromium top-aligns `appearance:none` values, so `line-height:1.35` made the selected text sit high. Site chrome form fills use `background-color` (not `background` shorthand) so the chevron survives. Applies to Search, Club Admin, Master Admin, patron satellites, feature landings — any page on `styles.css`. Xibo Display URLs stay `display.html?location=` / `display2.html?location=` (no `?v=`). |
| Account type | `#editAccountType` Personal (default patron) / Business (`IsBusinessAccount=1` → business name + Ad Campaigns tab). `?` is `help-profile-account-type` on `.label-inline-row`. `help-attach.js` never mounts help onto INPUT/SELECT (that emptied the Account type bubble). |
| Tests | `functions/shoutout-profile-ux.test.js`, `functions/feature-landing.test.js` |

**Country / mobile / taxi State (s3.3.014):** Static in-page catalog (`floqr-geo-catalog.js`) — not Firestore. Country dropdown: United States, Canada, `----`, featured nightlife markets A–Z (France, Germany, Italy, Russia, Spain, Turkey, UAE, UK), `----`, remaining countries A–Z. Featured countries ship State / Province / Region lists. Country fills mobile `(+dial)`; national digits validate to E.164 for SMS/WhatsApp. Redundant standalone City removed; Country sits above taxi; taxi includes State. Phone row is a compact `(+1)` + national input (no grid stretch).

| Piece | Wiring |
|---|---|
| Module | `floqr-geo-catalog.js` (`window.FLOQRGeoCatalog`) — ISO2, ITU dial, NSN length, subdivisions |
| Surfaces | `patron-portal.html` Edit Profile, Search create-profile (`index.html`), RydR `pickup.html` |
| Client | `patron-portal-app.js` / `patron-app.js` `bind()` + E.164 save; `floqr-profile-locale.js` compose includes region |
| Data | `users.country` (English name) + `countryCode`; `region` / `regionCode`; `phone` E.164; taxi region fields |
| Help | `help-profile-country`, `help-profile-mobile` |

**Site chrome on Back / login (s3.3.016):** Changing Site chrome then tapping **Back** (or opening login) no longer keeps the previous chrome until a manual refresh. Cross-document Back loads Search/login instead of bfcache; `floqr.isSiteChromeAt` stops `hydrateFromProfile` from restoring a stale `users/{uid}` snapshot; Search and the Welcome/login card force-repaint from localStorage.

**Portal tab restore + ShoutOut editor first field (s3.3.015):** Clicking **My Profile** (and every other portal tab) writes `?tab=` + `#panelId` via `history.replaceState`, same idea as Club Admin hashes. Hard refresh on My Profile reopens My Profile instead of Overview. SessionStorage is a reload-only fallback (a fresh Search → Portal navigate still lands on Overview unless `?tab=` is set). After Throw a ShoutOut → Use a template, `goToEditor` scrolls to and focuses the first visible composer field (`#mainText` Message, or Team / jersey fields when Message is hidden).

| Piece | Wiring |
|---|---|
| Module | `floqr-portal-tabs.js` (`window.FLOQRPortalTabs`) — `resolve` / `persistHref` |
| Surfaces | `patron-portal.html` tabs; Search `index.html` ShoutOut editor |
| Client | `patron-portal-app.js` `persistPortalTab` / `restorePortalTabFromUrl`; `patron-app.js` `focusFirstEditorInput` |
| URL | `patron-portal.html?tab=profile#portalProfile` (Overview drops `tab` and uses `#portalOverview`) |
| Tests | `functions/portal-tab-persist.test.js`, `functions/editor-first-field.test.js` |

**Save Profile crash (s3.3.013):** My Profile **Save Profile** reloads the portal after the Firestore write. `renderPolicies` called `FLOQRI18n.t(key, null)`, and `t()` did `Object.keys(null)` → `Cannot convert undefined or null to object`. `t` / `tIn` now coerce non-object vars to `{}`. Portal policy helper uses `vars || {}`. A failed reload after a successful write no longer reports the save as failed.

| Piece | Wiring |
|---|---|
| Surfaces | `patron-portal.html` → **Save Profile** (`#saveProfileBtn`) |
| Client | `floqr-i18n.js` `interpolationVars` · `patron-portal-app.js` `saveProfile` / `renderPolicies` |
| Tests | `functions/i18n-t-vars.test.js` |

---

## Stripe sandbox wiring (s3.3.007)

Stay on Stripe **test/sandbox keys**. Do not switch `STRIPE_SECRET_KEY` to live.

| Piece | Wiring |
|---|---|
| Checkout | Hosted Stripe Checkout via `FLOQRPayments.startCheckout` → `createFloqrCheckoutSession` (`functions/commerce-functions.js`). Critical pay CTAs (`submitShoutoutBtn` Continue to Checkout, VIP Pay deposit, floqCast pay) lock on the first tap (`FLOQRPayments.lockCriticalButton` → `.is-critical-busy`, greyed, `pointer-events:none`) so a slow session create cannot double-charge. |
| Connect binding | `stripeConnectAccounts/{connect_<sha>}` written by Functions only (`createFloqrConnectOnboardingLink`, `getFloqrConnectStatus`, `persistConnectStatus`) |
| VIP Club Stripe | `loadClubStripeReady` reads `stripeConnectAccounts` (club binding), then club flag fallback. Club Admin onboarding no longer leaves `clubLocations.stripeConnectAccountId` empty as a blocker |
| Destination charges | When Connect transfers are ready, Checkout sets `payment_intent_data.transfer_data.destination` + `application_fee_amount` for ShoutOut (80/20), floqCast, VIP `clubStripe`, and BartR. ShoutOut still works without Connect (`optionalReadyRecipient`) |
| Webhook | Same `stripeFloqrWebhook` + `STRIPE_WEBHOOK_SECRET`. Add Dashboard events: `account.updated`, `capability.updated`, `account.application.deauthorized`. Lookup uses `connectAccountIdFromWebhookEvent` (`acct_` only — never capability names or `ca_`). Do not require `STRIPE_CONNECT_WEBHOOK_SECRET` |
| Club flags | `persistConnectStatus` mirrors `stripeTransfersActive` / `stripeCapabilityTransfers` / `stripeConnectLivemode` onto `clubLocations` — **never** the `acct_` id. Client cannot write those fields (`preservesStripeBindingFields`) |
| Sandbox refund | Callable `refundFloqrCheckoutOrder` stays test-mode only (`reverse_transfer` + `refund_application_fee`) for webhook payout recovery. **Operator refunds are out of this pass** — no Master Admin “Refund sandbox order” control, no Pages QA. |
| Surfaces | Club Admin public profile Stripe card; Master Admin Application Logging; patron Checkout unchanged |
| Help | `help-vip-payment-collector` — Club Stripe uses Club Admin Connect onboarding |
| Deploy | Functions + webhook event list. Pages cache-bust `payment-service.js` / `admin-app.js` / diagnostics |

---

## Master Admin 5-min rollup (s3.3.013)

| | |
|---|---|
| **Purpose** | Precompute panel summary datapoints every 5 minutes so Master Admin strips do not run 27 collection counts / 1200-club duplicate scans / 750×3 commerce pulls on every panel open |
| **Schedule** | `scheduledMasterAdminRollup` — `every 5 minutes` UTC (`functions/master-admin-rollup-functions.js`) |
| **Callable** | `refreshMasterAdminRollup` — Master Admin only (`isServerAdminAuth`); writes same doc |
| **Doc** | `masterAdminRollups/current` — `diagnostics.collectionCounts`, `aiCrawl` status counts + last run, `duplicates` clusters, `commerce` paid aggregates, `templates`, `recommendations` |
| **Rules** | Master Admin read; client write `false` (Functions Admin SDK only) |
| **Client** | `master-admin-rollup.js` → `FLOQRMasterAdminRollup` — bind + load on sign-in; `paintForPanel` from `activatePanel`; Diagnostics **Refresh rollup** button |
| **Panel behavior** | Diagnostics mount paints rollup only (Run/Refresh Diagnostics = full live scan). Duplicate Records mount paints rollup; Refresh = live 1200 scan. AI Crawling `#aiCrawlingSummary` = rollup; `#aiDiscoverySummary` keeps how-to. Commerce/templates/recs metric cards from rollup |
| **Classification** | `floqr-data-classification.js` register + `masterAdminRollup` job collections |
| **Cache-bust** | `master-admin.html` / `master-admin-app.js` / `master-admin-rollup.js` / `ai-diagnostics-service.js` / `ai-discovery-service.js` / `duplicate-record-service.js` / `floqr-discovery-gates.js` / `floqr-data-classification.js` `?v=s3.3.018` |
| **Deploy** | Functions + Firestore rules required for live schedule/callable; Pages for client strips |

## PHILA front+back pair retired (s3.3.012)

| Piece | Wiring |
|---|---|
| Removed | `nbaPhiladelphia76ersPhila` (front+back / `nbaJerseyPair`) — no longer in catalog or picker |
| Kept | `nbaPhiladelphia76ers` — back-only 76ERS plate |
| Pair engine | Display `.nba-pair-kit-stack` / `paintIndependentPairFace` remains for unpublished Terps throwback pair |
| Test | `functions/phila-independent-pair.test.js` asserts pair gone + 76ers kept |

## PHILA White/Blue colorways (s3.3.004) — historical (pair retired)

| Piece | Wiring |
|---|---|
| Composer | `index.html` `#jerseyColorway` — shown when template has `jerseyColorways` (PHILA pair) |
| Catalog | `jersey-catalog.js` `nbaPhiladelphia76ersPhila.jerseyColorways` white\|blue + `FLOQRResolveJerseyColorway` |
| Assets | White `nba-76ers-phila-*-blank.png`; Blue Icon `nba-76ers-phila-blue-*-blank.png` |
| Display | `display-app.js` pair stage uses colorway URLs + `--nba-pair-ink` / `--nba-pair-outline` |
| Controls | White C + Blue LED-punch under `reports/nba-phila-jersey-v1/assets/control/` |

## PHILA white blanks + Terps gated QA (s3.3.003)

| Piece | Wiring |
|---|---|
| PHILA assets | `images/basketball/nba-76ers-phila-{front,back}-blank.png` — white Association RGBA cutouts; catalog overlays supply name / PHILA / number (no baked EMBIID) |
| Catalog | `nbaPhiladelphia76ersPhila` → blank URLs, `jerseyCssBack: false` |
| Pair chrome | `display-app.js` skips FloqMedia rail when `pairMode`; `display.css` hides identity rail + single-face `.display-background` on `.nba-jersey-pair` |
| Terps QA | `maryland-terps-pair-qa.html` — unlock key `terps-pair-qa`; hosts pair flags on published `nbaMarylandTerps` (front=back placeholder). Throwback Pair stays unpublished |
| Visual QA | `/cursor/stores/self/nba-jersey-pair-visual-qa.md` — PC agent must confirm render vs sample after deploy |

## Maryland Terps jersey pair v2 (s3.3.002)

| Piece | Wiring |
|---|---|
| Brief | `reports/maryland-terps-jersey-v2/` (CURSOR_MASTER_PROMPT, IMPLEMENTATION_CONTRACT, SOURCES, INTEGRATION, composition reference) |
| Catalog | `nbaMarylandTerpsThrowbackPair` — stable id `ncaa-umd-2026-27-2002-throwback-white-v2`, `nbaJerseyPair`, 7s/5s, `pairMessageTheme: maryland`, **`catalogPublished: false`** / **`productionAssetsReady: false`** (no front blank plate yet) |
| Live Terps | `nbaMarylandTerps` remains the published back-only LED kit |
| Gate | Unpublished pairs are omitted from `SHOUTOUT_TEMPLATES` / `FLOQR_JERSEY_TEMPLATE_IDS` / photo ids |
| Display | Shared pair stage; Maryland message gradient when theme set; pair requires front URL + assets ready |
| Engine | Same `floqr-jersey-scene.js` / FrameLoop as PHILA v1 — do not duplicate |
| Gated QA | `maryland-terps-pair-qa.html` (s3.3.003) — operator unlock only |

## PHILA jersey pair v1 (s3.3.001 → blanks s3.3.003)

| Piece | Wiring |
|---|---|
| Brief | `reports/nba-phila-jersey-v1/` (CURSOR_MASTER_PROMPT, IMPLEMENTATION_CONTRACT, SOURCES, reference PNG) |
| Catalog | `nbaPhiladelphia76ersPhila` — `nbaJerseyPair`, `jerseySceneMs:7000`, `messageSceneMs:5000`, `seasonStatus: reference-specific-unverified`, stable id `nba-phi-phila-white-reference-v1` |
| Timing | `floqr-jersey-scene.js` `sceneAt`; `floqr-frame-loop.js` `holdMsByPhase` + `includeCopy:false` when ShoutOut blank |
| Display | Pair stage back-left / front-right; optional ShoutOut panel; loads on `display.html` / `display2.html`; FloqMedia off on pair |
| Editor | Name + Number + optional ShoutOut (same chrome as NFL dual for PHILA) |
| Assets | White Association blanks `nba-76ers-phila-*-blank.png` (s3.3.003); legacy blue Icon `*-with-club.png` kept for other 76ers template |

## ShoutOut diagnostics + Baller face upload + PHILA dual (s3.2.101)

| Piece | Wiring |
|---|---|
| Decode error | Client `loadImageElement` — Storage URL → fetch blob → `createImageBitmap` / object URL; message **"Could not decode portrait image"** = composite could not load original/mask pixels (often after Gemini already returned a mask) |
| BG removal | `functions/gemini-portrait-mask.js` `parseSegmentationJson` repairs truncated JSON + box_2d fallback; client composite prefers local File blob |
| Baller Upload | Single **Upload photo** → chooser: Photo library / files **or** Camera — face guide (`openBallerFaceCameraCapture` oval). Standalone **Take photo** removed (duplicate of native sheet). Company max **18** UPPERCASE |
| Catalog | **Black Card** + **Black Card (Amex)** removed from `SHOUTOUT_TEMPLATES` / STANDARD. Keep **Baller's Alert** (+ Amex twin). Checkout refuses new `blackCard` / `blackCardAmex` |
| PHILA dual | Catalog `nbaPhiladelphia76ersPhila` (`nbaDualFaces`, `frontBackgroundUrl` + back kit). Display rotates front (PHILA + number) ↔ back (name + number) via `FLOQRFrameLoop` |
| Diagnostics | Master Admin → **Diagnostics → ShoutOut** (`#diagnosticsShoutOut`, `master-shoutout-logging.js` / `FLOQRShoutOutDiagnostics`). `appLogs` category `shoutout`; subsection groups `page_call` by `shoutoutTrailId` + time/template/location |
| Page trail | Starts on ShoutOut button (`shoutoutButton`) → Choose a venue (`shoutout-search.html` `shoutoutSearchPage`) → Throw ShoutOut Here (`throwShoutoutHere`) → `?start=shoutout` skips Search and opens splash (`adSplashPage`) → `templateSelectPage` → `editorPage` → `confirmationPage` → `checkoutRedirect` (Stripe host only) → `paymentReturn`. `FLOQRLog.shoutoutPageCall` in `floqr-logger.js`. Venue/template empty until chosen (never Zebbies/`blackwhite` defaults). Trail id rides `shoutoutTrailId` query + sessionStorage. Dead in-page `shoutoutLandingPage` removed. |

Cache-bust: `patron-app.js`, `styles.css`, `jersey-catalog.js`, `display-app.js`, `display.css`, `shared-data.js`, `master-admin.html`, `master-shoutout-logging.js`, `botdee-help-repository.js`, `floqr-i18n.js`, `floqr-i18n-help.js`, `ai-diagnostics-service.js` `?v=s3.2.101`.

## Passes / door QR (`passes`)

**Purpose:** One-time QR door passes for VIP reserV, guest entry, and promoter clients.

| Layer | Wiring |
|---|---|
| Feature | `featureServices/passes` — packaged **Live** (`IsFeatureEnabled:1`, `IsTestFeature:0`); seed via Master → Features Mgmt → Release Control → Reload |
| Venue gate | `clubLocations.featureGates.passes` (opt-in; seeded on for Aurelia / Decades / Lima Twist) — Club Admin tab visibility |
| Callables | `listMyPasses`, `listClubPasses`, `issuePass`, `revealPass`, `checkInPass`, `sharePass`, `resolvePassToken` (`functions/passes-functions.js` + `passes-core.js`) |
| VIP bridge | `getVipReservationPass` mirrors into `passes` via `__passesHelpers.upsertPassFromVipReservation` |
| Client QR | `floqr-qrcode-lib.js` + `floqr-qr.js` → `FLOQRQr.render` |
| Surfaces | `pass.html?t=` public viewer; My Profile → Guest List & reserV **Show pass**; Club Admin → **Feature Mgmt → Passes** (`admin-passes.js`, `#panelPasses`); VIP confirm → `patron-portal.html?tab=passes` |
| Deep links | `admin.html?location=<id>&tab=passes` / `#panelPasses` |
| Data | Firestore `passes/{passId}` — server-write only; patron/issuer may read own rows |
| Door | Club Admin / VIP Door still check in VIP via `checkInVipReservation`; Passes `checkInPass` for generalized kinds (ID 21+ required) |

---

## Baller company max 18 + UPPERCASE (s3.2.100)

| Piece | Wiring |
|---|---|
| Cap | `BALLER_COMPANY_MAX = 18` in `patron-app.js`; catalog/layout `maxSubCharacters:18`; `#ballerCustomCompany` `maxlength="18"` |
| UPPERCASE | `ballerCompanyNormalize` (composer + payload) + `display-app.js` company `toUpperCase()` on LED |
| Presets | `WE'RE OUTSIDE LLC`, `BAD BOY INC.`, `BADDB$CHES CORP` (≤18) |

Cache-bust: `patron-app.js` / `shared-data.js` / `display-app.js` / `index.html` / `floqr-i18n-help.js` / `botdee-help-repository.js` `?v=s3.2.100`. Manual test: `s3-2-100-baller-company-18`.

## LED — Terps number stroke weight −20% (s3.2.99)

| Piece | Wiring |
|---|---|
| Thinner outline | `floqr-varsity-numbers.js` SVG `stroke-width` **8.8** (was 11, −20%) |

Cache-bust: `floqr-varsity-numbers.js` `?v=s3.2.99`. Manual test: `s3-2-99-terps-stroke-thin`.

## LED — Terps number horizontal −30% (s3.2.98)

| Piece | Wiring |
|---|---|
| Narrower digits | `display.css` `.varsity-num { transform: scaleX(.7); transform-origin: center top }` — horizontal only; vertical size unchanged from s3.2.97 |

Cache-bust: `display.css` `?v=s3.2.98`. Manual test: `s3-2-98-terps-number-narrow`.

## LED + Saved — Terps varsity SVG +20% / Saved continue (s3.2.97)

| Piece | Wiring |
|---|---|
| Number inner encirclement | `display-app.js` NBA photo path paints `#displaySub` via `FLOQRVarsityNumbers.svg` (stroke + `fill-rule:evenodd` holes). Thin CSS text-shadow removed for NBA photo kits. |
| Number +20% vertical | `jersey-catalog.js` `BASKETBALL_JERSEY_OUTPUT.number` `one: 0.4968` / `two: 0.36432` (was 0.414 / 0.3036). |
| Stroke weight | `floqr-varsity-numbers.js` stroke-width `11` (was 9). |
| After Save opens Pending | `patron-portal-app.js` deep-link `id=` for `status:saved` now opens **Saved** pane (was always Pending). |
| Continue editing dead | Continue is a button → `continueSavedShoutout` → session draft with jersey fields + `openEditor` → Search `goToEditor()` (old `?start=editor&savedId=` was never handled). |

Cache-bust: `display.css` / `display-app.js` / `jersey-catalog.js` / `floqr-varsity-numbers.js` / `patron-app.js` / `patron-portal-app.js` / `ai-diagnostics-service.js` `?v=s3.2.97`. Manual test: `s3-2-97-terps-varsity-saved`.

## LED + My ShoutOuts — missing jersey number / past restore (s3.2.96)

| Piece | Wiring |
|---|---|
| Missing number + FloqMedia at collar | `display-app.js` NBA photo path used undeclared `digits` → `ReferenceError` before `#displaySub.textContent` and `pinJerseyFloqMediaRail`. Fix: `const digits = glyphLen(subText)`. |
| Attribution wiping mark | `patron-app.js` `syncAttribution` now skips all soccer/NBA/NFL kits (not only NFL dual); commit reads `#soccerJerseyNumber` for jersey `subText`. |
| Use Past ShoutOut | Restores `soccerManualName` + `soccerJerseyNumber` from past row; does not treat jersey mark as attribution. |
| Past memory | Failed `getPastShoutOutMemory` no longer caches empty forever; rows sorted by `submittedAt`. |
| My ShoutOuts empty Saved | Firestore had approved rows; Saved drafts can be zero. Portal auto-opens **Completed** when Saved+Pending empty and Completed has history. Query failures `console.warn`. |

Cache-bust: `display-app.js` / `patron-app.js` / `patron-portal-app.js` `?v=s3.2.96`. Manual test: `s3-2-96-jersey-number-my-shoutouts`.

## LED display fixes — Baller rim restore / jersey remnants / floqCast 100s / Gemini thinking (s3.2.95)

**Purpose:** Follow-up to s3.2.94 LED QA + Gemini/floqCast hardening (Nov 2026).

| Fix | Where |
|---|---|
| Baller ornate gold rim | `scripts/build-baller-card-photos.py` — exterior flood-fill only (no band luma/chroma wipe that deformed gold filigree); rebuild LED PNGs from package master |
| Terps / jersey remnants | `display-app.js` `isBoardRemnantText` + `jerseyRealText` — HAPPY HALLOWEEN / idle CTA never become kit name; stop Halloween finale + wipe classic overlays before jersey paint |
| NBA FloqMedia under hem | Portrait tanks use height-fit (`--nba-kit-h:86%`, `background-size:auto var(--nba-kit-h)`) so the hem stays on-board; rail `bottom:1.2%` + `pinJerseyFloqMediaRail` on canvas (s3.2.95) |
| floqCast default live | `floqcast-preview.js` + `functions/floqcast-functions.js` — allow **100s**, default **100** (was 90) |
| Gemini portrait mask | `functions/gemini-portrait-mask.js` — `thinkingLevel: LOW` for all 3.x; retry once without `thinkingConfig` if model rejects thinking args |
| Upload size | Keep FLOQR **8 MB** Gemini edit cap (`MAX_GEMINI_IMAGE_BYTES`) — do not remove; phone HEIC/JPEG can exceed Function/Gemini payload safely |

Cache-bust: `display.css` / `display-app.js` / `floqcast-preview.js` `?v=s3.2.95`. **Functions deploy required** for Gemini + floqCast duration. Manual test: `s3-2-95-baller-jersey-floqcast-gemini`.

## LED display fixes — Baller corners / Terps FloqMedia / Halloween grave (s3.2.94)

**Purpose:** Venue LED QA from live screenshots (Nov 2026).

| Fix | Where |
|---|---|
| Baller white corner wedges | `scripts/build-baller-card-photos.py` `scrub_led_corner_fringe` + black letterbox; `display.css` `.baller-card .display-background` radius `3.15%/5.1%` + black outline |
| Terps / NBA FloqMedia mid-jersey | Root cause: portrait kit + width-based `84% auto` cropped the hem, so screen-bottom FloqMedia sat mid-torso. Fix (s3.2.95): height-fit tank (`nbaPhotoKitLayout` / `--nba-kit-*`), remap jerseyOutput tops into that box, rail on canvas + `bottom:1.2%` + inline pin. Remnants: `isBoardRemnantText` / `clearClassicBoardRemnantsOnJersey` |
| Halloween RIP tomb | `display.css` `.hw-grave` top-left (`left:8%;top:4%`); ghosts start near grave (`hwGhostRush` from top-left) |

Cache-bust: `display.css` / `display-app.js` `?v=s3.2.94`. Manual test: `s3-2-94-led-display-fixes`.

## 2026 jersey backs — Maryland Terps + NBA icon + NFL home kits (s3.2.91)

**Purpose:** Photo LED backs. Maryland Terps basketball takes State, name, and number. All 30 NBA clubs use a 2026/27 icon tank (same cut as Terps); the club word, name, and number are typed on the kit. Every NFL club uses its 2026 home colors; the club word sits on the nameplate.

| Layer | Wiring |
|---|---|
| Art | `images/basketball/maryland-terps-2026-back.jpg`; `images/basketball/nba-*-back-with-club.png` from `scripts/build-nba-2026-jerseys.js`; `images/nfl/nfl-*-back-with-club.png` from `scripts/build-nfl-2026-jerseys.js` |
| Catalog | `jersey-catalog.js` — `jerseyOverlayWordmark`, `jerseyPlateLabel`, `jerseyStateField` (Terps only), `jerseyOutput` (basketball type: two-word places such as LOS ANGELES and OKLAHOMA CITY wrap to two lines at the regular size; a long single word shrinks; number is Alumni Sans Collegiate One at 41.4% / 30.4% with team-color fill and a white outline; word stays at 10.3%, name at 23.15%, number at 32.355%; number outline is an outside-only text-shadow ring so counters stay open; team/state word arches 25° end to end; NBA and Terps backs are photorealistic mesh fabric), `nflDualLayout` on NFL photos |
| Composer | `index.html` `#jerseyState` when `jerseyStateField`; name + mark already on `#soccerJerseyFields` |
| Board | `display-app.js` paints the plate word when `jerseyOverlayWordmark`; `display.css` places it on the NFL plate and on the Terps upper back. Once team, name, and number are real, the idle `Use ShoutOut @` line is not painted (`defaultMain` is deleted on approve and ignored on the board). |
| i18n | `editor.jerseyState` in all 11 chrome packs |

---

## Template selection — LED-true cards + Search lens (s3.2.21)

**Purpose:** Venue template pick uses the Search-page lens field, contextual template-only search, and a true LED preview at the venue primary display size.

| Layer | Wiring |
|---|---|
| Surface | `index.html` `#templateSelectPage` — `#templateSearchForm` / `#templateSearch` + `#templateSearchGo.category-botdee-lens` (always visible) |
| Client | `patron-app.js` — `templateLedPreviewHtml`, `mountTemplateLedPreviews`, `primaryTemplateFormat`; cards have Use, plus Customize Background (opens FLOQR Studio) when the template and club allow it (s3.5.057) |
| Preview | `floqr-template-preview.js` `previewUrl` + `sampleFor` stock text/media; `floqr-board-frame.js` mounts native aspect |
| Format | Venue `primaryDisplayScreenFormatId` (fallback overlapping formats); label on card head with template name |
| Search scope | Official / club-approved / personal / community via `floqrSearch` + tags/description/popularity ranking |
| CSS | `styles.css` `.template-select-*`; reuses `botdee-search.css` lens field |
| Help | `help-default-template`, `help-botdee-template-search` |
| Diagnostics | Manual test `s3-2-21-template-select-led-search` |

---


## PC Search composition (s3.2.29)

**Purpose:** On PC monitors, Search is one centered composition (FloqR mark + Search field + product icons), not left-docked Search with icons pinned to the viewport bottom.

| Layer | Wiring |
|---|---|
| Search field | `floqai-search.css` `.category-floqai-search` — `margin:0 auto 18px`, `max-width:720px` |
| Desktop layout | `styles.css` — `html.floqr-desktop-browser` + `@media(min-width:1181px)` center `#categoryPage` with `justify-content:center`; icon row stays under Search (`margin-top:28px`, not `auto`) |
| Shell | `html.floqr-desktop-browser .app` — `max-width:1180px; margin-left/right:auto` |
| Admin shells | `admin.css` — `html.floqr-desktop-browser .admin-shell` same 1180px centered column |
| Phone/tablet | Unchanged bottom-pin via `@media(max-width:1180px)` + `floqr-mobile-browser` / `floqr-tablet-browser` |
| Diagnostics | Manual test `s3-2-29-pc-search-centered` |

---

## Template Description / How it works / Tag (s3.2.28)

**Purpose:** Template gallery cards show three labeled lines — **Description:**, **How it works:** (venue primary LED size), and **Tag:** chips. Club Admin owns venue tags; Master Admin owns description + howitWorks.

| Layer | Wiring |
|---|---|
| Data | `SHOUTOUT_TEMPLATES.*.description` + `howitWorks: { "led-96x48", "led-64x48", "led-64x32" }` in `shared-data.js` / Firestore `templates`; venue tags via `venueTemplateTags` |
| Helper | `FLOQRTemplateCopy.howitWorks` / `.description`; `FLOQRTemplateTags.publicTagsFor` / `isClubOwnedTemplate` |
| Gallery (Patron) | `patron-app.js` — `.template-select-copy` with labeled `Description:` / `How it works:` / `Tag:` (`publicTagsForTemplate`) — view only |
| Club Admin | Template Mgmt cards show the same three lines (Description/How it works read-only); **Manage template tags** edits Tag only on club-owned; shared FloqR Tag read-only |
| Master Admin | Template Management edits Description + per-size howitWorks + catalog tags; list rows show labeled Description/How it works/Tag; save **preserves** `scope`/`venueIds` for club-owned |
| Data / security | `venueTemplateTags` docs require `ownership:"club"`; rules `templateOwnedByClub` via `clubLocations.clubOwnedTemplateIds` or `templates/{id}.venueIds`. Shared FloqR templates cannot be written. Classification: public read for patron cards; writes club-owned only (`data-classification-core.js`). Rules version `s3.2.28-club-owned-template-tags` (deploy Firestore rules). |
| i18n | `template.descriptionLabel` / `howItWorks` / `tagLabel` / `noTags`; `templateTags.venueEditable` / `clubOwned*` / `sharedReadOnly` / `seedFromCatalog`; `admin.templateCopyOwnership` |
| Diagnostics | Manual tests `s3-2-28-template-tag-labels`, `s3-2-27-template-howitworks` |

## Template howitWorks (s3.2.27)

**Purpose:** Patrons see a short general `description` plus size-specific **How it works** copy for the venue’s primary LED format. Superseded UI labels in s3.2.28; datapoint unchanged.

---
## Login + Search chrome (s3.2.26)

**Purpose:** Compact sign-in, short welcome, privacy links in page footer, FloqR wordmark without pill, Search lens-in-field, tile-palette Site chrome, Search product icons bottom-pinned on phone/tablet.

| Layer | Wiring |
|---|---|
| Login copy | `index.html` `.login-welcome-line.help-label` → `app.welcomeSignIn` = **Please signin or signup**; left-justified with `?` (`align-self:flex-start`); **80px** under FloqR mark (`.login-card > .floqr-home-link`) |
| Login legal | `footer.login-page-footer` — single **Privacy** link (`app.privacy` → `privacy.html`). CSS: `position:fixed; bottom:0` (+ safe-area). DNS/GPC controls remain under My Profile → My Privacy |
| Login Site chrome | Early localStorage paint (`floqr.isSiteChrome`) + `FLOQRChromeScheme` always paints last-used chrome on login/Search (does **not** demote to Nightlife when beta access is unresolved/denied). Cross-device: `hydrateFromProfile` reads `users.isSiteChrome` after sign-in and writes localStorage unless a **fresh** picker write (`floqr.isSiteChromeAt`, 30 min) is newer than the cached profile. Picker UI still gated by `siteChrome` beta |
| Login layout | `#loginActions` 2-column grid, half-height buttons; SMS/WhatsApp keep 2-line `has-sub` labels |
| Login colors | `#loginActions` stack = FloqR tile `cyan → violet → magenta` (`--floqr-tile-*`) |
| Logo | `images/floqr-color.png` — NL display tiles + white FloqR text, no charcoal pill; `?v=s3.2.26` |
| Logo → home | `floqr-nav.js` `bindHomeLogos()` / `data-floqr-home-logo` → `searchHome()` (`./?start=search`) |
| Back | Site-wide compact left-justified pill: `.global-back-btn` / `.floqr-back-btn` + `nav.backShort` (`< Back`) via `applyGlobalBack`. **Never** full-bleed (`width:auto!important`; excluded from mobile `.buttonlike{width:100%}`). Follows Site chrome (WB: white fill + shiny black text + black outline). Same-document click uses `history.back()`; **cross-document** Back (My Profile → Search / login) follows the `searchHome()` href so early-paint reads `floqr.isSiteChrome` instead of restoring bfcache. Headers: Back (left) → centered FloqR mark → page title |
| White/Black active controls (s3.2.52) | Active tabs/buttons stay **white fill + shiny black text** with thin **Tiffany** border (`--floqr-tiffany` / `#00d4fe` — FloqCAST T / BOT DEE). Never grey/black fill (was `--hot/--accent` both `#111` on `.admin-tab.active`). |
| Welcome OAuth | `patron-app.js` `signInProvider`: **popup first on every device** (user tap). Never redirect-first on mobile — GitHub Pages ↔ `*.firebaseapp.com` redirect often returns null under ITP (s3.2.35 regression: “full-page sign-in did not finish”). `auth/popup-blocked` → redirect last resort; never redirect on popup-closed. Failed redirect sets `floqr.authPreferPopup` and tells the patron to allow the popup or use Email/SMS OTP. `getRedirectResult` waits briefly for `onAuthStateChanged`. Portal Google (`patron-portal-app.js`) matches: popup first. |
| Create-profile card | `afterLogin` opens `#signupProfilePage` only when `profileAlreadySaved` is false. That helper is true for `profileCompleted` true/`1`/`"true"` or any saved `floqrHandle`/`username`. A miss confirms `users/{uid}` with `get({source:"server"})` before the card (SMARTview `?start=search&smartvisualInvite=`). Continue on an already `profileCompleted` doc does not write. Prefill still copies only Auth display name into an empty form. |
| Search | `#categoryBotDeeInput` placeholder `Search for Clubs, Lounge, Events, etc.`; submit is `#categoryBotDeeGo.category-botdee-lens` inside `.category-botdee-field` (no full-width Search button). `.category-botdee-search` is `max-width:720px; margin:0 auto` so the desktop bar centers under the FloqR logo. Icon faces: transparent + tile-palette halo (no `#000` tile). `#categoryBotDeeSpeech` (removed) + green `.category-or` removed |
| Template BOT DEE | Floating `#botDeeAgent` / speech **off** on `#templateSelectPage` (`botdee-search.js` `syncAgentVisibility` → intent only). Lens `#templateSearchPanel` stays |
| Search icon position | Phone/tablet (`max-width:1180px` + `floqr-mobile-browser` / `floqr-tablet-browser`): `#categoryPage` flex column, `.category-grid:has(.search-icon-row)` `margin-top:auto` so FloqCAST / ShoutOut / reserVIP / BOT DEE sit at the bottom of the viewport (safe-area aware). Wide desktop (`min-width:1181px`): icons stay under Search with centered max-width row — viewport width wins over `floqr-desktop-browser` so iPad “desktop site” still pins |
| Traditional login | `html[data-floqr-chrome="traditional"]` charcoal cards + soft tile accents on primary/login |
| Profile chip | `.user-menu-btn` hardcoded charcoal `linear-gradient(145deg,#4a4a4a,#1c1c1c 55%,#0e0e0e)` for nightlife/traditional/tiffany/dark-green/white-black — not Nightlife pink/cyan |
| Help | `help-welcome` OTP-only body (no Search and book…friends and family); all packs in `floqr-i18n-help.js` |
| i18n | `floqr-i18n.js` s3.2.26 — short welcome + login keys |
| Diagnostics | Manual tests `s3-2-26-template-no-float-floqai`, `s3-2-25-search-icons-bottom`, `s3-2-24-login-chrome-privacy`, `s3-2-23-login-welcome-help-layout` |

---

## Site chrome (beta — `siteChrome` / `isSiteChrome`)

**Purpose:** Granted beta testers switch the **whole FLOQR site** between **Nightlife**, **Traditional**, **Black Tiffany**, **White/Black**, **Purple & White**, and **Black & Dark Green**. Not on public Search. Brand accents come from the FloqR tile palette (`images/chrome/floqr-tile-palette-ref.png`).

| Layer | Wiring |
|---|---|
| Feature | `featureServices/siteChrome` — Release Control Stage (default Off, then Beta); empty `buttonIds` (no Search tile). Alias: `traditionalTheme` → `siteChrome` |
| Access | Master Admin → Features Mgmt → **Release Control** row **Site chrome**; invite/assign `betaTesters.features.siteChrome=1` |
| Preference | Firestore `users/{uid}.isSiteChrome` — `0` Nightlife, `1` Traditional, `2` Black Tiffany, `3` White/Black, `4` Purple & White, `5` Black & Dark Green (+ legacy `uiChrome` string). Browser-only `floqr.isSiteChromeAt` (not PII, not Firestore) timestamps the last picker write so a stale profile cache cannot revert Search/login |
| Default | `0` / Nightlife for new patrons; last-used chrome is painted from localStorage / profile even when beta access is off (login + Search). Picker UI fail-closed until `FLOQRFeatureServices.canAccess("siteChrome")` |
| Client | `floqr-chrome-scheme.js` → `FLOQRChromeScheme` (`data-floqr-chrome`, `data-is-site-chrome`, `syncAccessGate` paints stored chrome — does not force Nightlife; `hydrateFromProfile` for cross-device; `data-floqr-theme-panel` / `data-floqr-theme-locked` gated) |
| Live resync (s3.2.61 / s3.3.016) | `syncFromStorage` + listeners: `storage` (other tabs), `BroadcastChannel("floqr-chrome")`, `pageshow` (`force` when `persisted`) / `focus` / `visibilitychange`. Search `#categoryPage` and login `#landingPage` `showPage` force-repaint from localStorage. Soft sign-out dispatches `floqr:auth-signed-out` → force re-paint. Logout on Search stays in-document (no no-op `./` assign); logout from a satellite `replace("./")`. `hydrateFromProfile` will not clobber a picker write from the last 30 min with a stale Firestore cache |
| Icons | Packs under `images/chrome/*` — nightlife / traditional / `vip-blacktiffany` / `vip-blackdarkgreen` / `*-whiteblack.*` |
| Palette | `:root` `--floqr-tile-cyan\|azure\|violet\|magenta\|coral` + `--floqr-brand-gradient` / `-h` (s3.2.20) |
| CSS slices | Nightlife = full spectrum on black; Traditional = charcoal + soft brand; Traditional secondary buttons = View Club style (charcoal fill, `--floqr-tile-cyan` ink; active = thin cyan border); search-output pills (`.badge-row` / `.tag-row` on ShoutOut, VIP reserV, and floqCast cards) use that same cyan ink with `!important`; Black Tiffany = cyan/azure; White/Black = white surfaces + **white cards** + shiny-black outline CTAs/login (white fill, `#0a0a0a` border + ink); VIP `vip.css` also forces white `body.vip-page` under whiteBlack (overrides nightlife hero wash); Purple & White = violet/coral; Black & Dark Green = forest green |
| Classic B&W template | `className: classic-bw` — LED board + FloqR identity rail use **red/black letterboard art**. Vault select **card shell** follows Site chrome (Traditional charcoal, White/Black white); only the mini-preview/LED keeps red. |
| Letter fit tags | Patron template cards show `FLOQRTextLayout` maxima per venue size (`96×48: 3×15=45`). Caps sized for ~1–3 m on P1.56. |
| FloqR Admin (templates) | Firestore `floqrAdmins/{uid}` (status active) or claim `floqrAdmin`. Rules: `canManageCatalogTemplates()` → `templates` write. Master Admin → Entity Onboarding card assigns/revokes. FloqR Admin-only session opens Template Management. |
| Feature icons (s3.2.63) | Rounded-square Search / hero marks for FloqCast, ShoutOut, VIP ReserV, BOT DEE, BartR, RydR, **Settings** — all 6 Site chromes. FloqCast F + BOT DEE B tips padded inside square. VIP seats-removed lounge. ShoutOut traditional/WB tiffany **OUT**. Settings rebuilt square (no circular ring). Search tile CSS `border-radius:8.6%` (SQ_CORNER/S=88/1024) — never `50%` (clips square rings). Review `images/review/square-chrome-pack/`; live `images/chrome/*`. `ICON_V` s3.2.63 |
| VIP icons (legacy round) | `scripts/build-chrome-icons.py` v31 — thin ring (`RING_STROKE=8`), only `re` under ring, raised mark; superseded for Search tiles by s3.2.62+ square pack |
| Surfaces | My Profile → **Appearance** → **Site chrome** card picker (`.chrome-select-*`); Language Settings no longer hosts the picker. Release Control titles use white `h2.features-release-title` + `?` |
| Routes | `patron-portal.html?tab=appearance` (`portalAppearance`); aliases `chrome` / `site-chrome` / `theme` |
| Profile chrome | Page title `portal.title` = **Profile & Settings**; manage blurb in title `?` (`help-my-profile`); global Back = compact left `< Back` via `FLOQRNav.applyGlobalBack` after i18n; FloqR mark under Back (`.floqr-page-brand`) |
| Receipts | `payment-return.html` / `ad-invoice.html` / `pass.html` — early-paint `data-floqr-chrome` + `floqr-chrome-scheme.js`; payment-return hydrates `users.isSiteChrome` after auth |
| Email sender (ADR 0044) | `mailSettings/sender` → `functions/mail-sender.js` → `sendSystemMail` for every email. Set in Master Admin → Features → Twilio / SendGrid → Email Sender (`mailSender` callable, SOS2FA, audited). Rules: no client access |
| Ad invoices (ADR 0043) | `functions/ad-invoices.js` writes `adInvoices` for every ad, subscription, Si-nema and renewal payment. Read through `getAdInvoice` / `listAdInvoices` only (person billed, club admins, company link); rules: Master Admin read, no client write. Label: restricted. UI: `floqr-ad-invoices.js`, `ad-invoice.html`, Master Admin → Ads → Settings & billing |
| Chrome audit | `floqr-chrome-audit.js` — Master Admin switch starts a localStorage session; each loaded page probes expected vs actual → pass/fail. Master Admin → Diagnostics → Manual Feature Tests → **Read Site chrome audit** / **Copy chrome fix prompt** |
| i18n / help | `nav.appearance`, `appearance.*`, `chrome.*` (+ blurbs / `lockedHint`); BOT DEE `help-chrome-scheme` → Appearance; Master `help-chrome-audit` |

---

| Brand logos | `FLOQRChromeScheme.BRAND_LOGOS` + `applyBrandLogos` — Nightlife = white script + cyan→magenta neon border halo (`floqr-hero-nightlife-white-glow.png`); Traditional / Black Tiffany / White-Black / Purple & White / Black & Dark Green script heroes. Picker thumbs (`.chrome-select-logo`) are not overwritten. Wired on Search, login, VIP, pass, confirmation receipts |

## Post-feature QA email + Manual Feature Diagnostics

**Purpose:** After shipping features, email a test brief and track Succeed/Failed in Master Admin Diagnostics.

| Layer | Wiring |
|---|---|
| Rule | `.cursor/rules/post-feature-qa-email.mdc` |
| Email | `emailFloqrPreviewLinks` / `sendFloqrPreviewLinksEmail` — `note`, `qaGuide`, live links → `bans.don@gmail.com` |
| Diagnostics UI | Master Admin → Diagnostics → **Manual Feature Tests** (`#diagnosticsManualTests`) |
| Client | `ai-diagnostics-service.js` — `MANUAL_FEATURE_TESTS` (+ `troubleshoot`), Succeed/Failed + Codex resolution prompt |
| Package | `CURRENT_DIAGNOSTICS_PACKAGE_VERSION` / `PACKAGE_INSTALL_CHECKS` |

---

## Temp demo accounts (`temp_*@floqr-demo.com`)

**Purpose:** Removable QA pack for scheduling, public profiles, and delivery sinks.

| Layer | Wiring |
|---|---|
| Seed | `functions/scripts/seed-temp-demo-pack.js` + callable `seedTempDemoPack` (`functions/demo-seed-functions.js`) |
| Showcase names | `floqr-temp-qa-showcase.js` — **one** Priya Shah (`temp_waitress_1` / club 1). Waitress 2–4: Imani Cole, Sofia Alvarez, May Tran. Clubs 5–10: Keisha / Aaliyah / Noor / Camille / Elena / Zara (never re-cycle Priya). Seed re-syncs Auth `displayName` after showcase enrich. |
| Aurelia Gallery (s3.3.073) | Club Public Profile `club-profile.html?location=temp-democlub-1` gallery **does not** show the four DonPapi/VIP ShoutOut tiles (`vip-donpapi-led-hbd.png`, `vip-donpapi-led-checking-in.png`, `vip-donpapi-led-carry.png`, `club-aurelia-vip-shoutout.png`). Seed `publicGallery` in `floqr-temp-qa-showcase.js` starts at Happy Birthday Maya. `club-profile-app.js` `filterRetiredGallery` / `resolvePublicGallery` drops those tiles from Firestore `clubLocations.publicGallery` **and** `clubMedia` so a stale overlay cannot resurrect them. Next `seedTempDemoPack` writes the trimmed `publicGallery`. Keep Maya / Papi's ClubTech 64×48 tiles. Display URLs stay without `?v=`. |
| Search profile menu | `patron-app.js` prefers Firestore `displayName`/photo over Auth; `syncAuthDisplayNameFromProfile` heals stale `Temp Waitress N`; inbox counts = non-deleted `inboxNotifications` + `messages` by `recipientUid` (same as `global-profile-status.js`) |
| Rule | `.cursor/rules/temp-demo-accounts.mdc` |
| Auth / profiles | Firebase Auth + `userProfiles` / `users`; codes in `system/demoAccounts` |
| Clubs | `clubLocations/temp-democlub-{1..4}` full public profile + structured hours |
| Schedule | `schedulingSubscriptions/club:temp-democlub-1` active; `scheduleShifts` + `clubEmployeeDesignations` |
| Events | Featured genre nights on democlub_1 for `temp_dj_1..4` (Hip Hop / Afro House / EDM / Reggaeton·Latin) |
| Delivery | `functions/demo-delivery.js` → email `bans.don@gmail.com`, SMS `+12027330274` (receipts, Twilio messaging, **and email OTP** via `requestEmailOtp` / `sendEmailOtp`) |
| Sign-in (QA) | Home → Email sign-in → `temp_*@floqr-demo.com` → Send 6-minute code → **8-character** OTP arrives at `bans.don@gmail.com` with subject `[FLOQR demo → …]` → Verify. Seed sets `profileCompleted: true`. Club Admin skips SMS MFA for `@floqr-demo.com`. Table “QA ref” is tracking only (not the OTP). |
| Private pages | No Google-only login. Unsigned users redirect to home (`floqr-auth-gate.js` / `profile-access-guard.js`) with `returnTo`. |
| Welcome OAuth (s3.1.85) | `patron-app.js` `signInProvider`: Google/Facebook/Microsoft use **popup**. `auth/popup-closed-by-user` does **not** call `signInWithRedirect` (GitHub Pages ↔ `*.firebaseapp.com` often returns null and left Welcome stuck on “Redirecting to secure sign-in…”). Only `auth/popup-blocked` tries full-page redirect; `getRedirectResult` clears pending status. |
| Search beta tiles (s3.1.86) | `searchVisible` / `searchTileVisible`: test features show for **Master Admin** (Beta pill, QA) and granted beta testers. floqCast / VIP / BOT DEE stay `hidden` for regular patrons until Live or a beta grant. CSS: floqCast/VIP `<img>` marks no longer `height:100%` (was collapsing when face height is auto). |
| floqCast mark + live arm (s3.1.87) | `images/floqcast-icon.svg` must be valid UTF-8 (Windows-1252 `0x97` in a comment broke SVG-as-`<img>` → blank Search mark). Preview: `armFloqCastLiveDuration` only after stable ICE (`floqcast-webrtc.js` reports `answered` ≠ `connected`). `repairFloqCastPaidOrders` skips `ended`/`rejected` (no false “Moved N into queue”). Queue UI hides ended rows. |
| floqCast venue geo pick (s3.1.88) | `floqcast-search.html` loads `floqr-geo-search.js`. Empty search shows **top 4 nearest** floqCast venues (GPS → IP → profile city via `FLOQRGeoSearch.resolveUserLocation` / `sortNearest`). Typing matches club, brand, city, or `SHOUTOUT_EVENTS` event name. Status line shows nearest-of-N + place/source. Help: `help-floqcast-choose-venue`. |
| ShoutOut / floqCast fast venue paint (s3.2.86) | Landings paint from packaged catalog first (parallel `loadVenueRecord` in background). Must load `floqr-temp-qa-showcase.js` before `shared-data.js`, and rebuild rows via `FLOQRFeatureGates.getCachedVenue` so Firestore names (e.g. **Aurelia** / `temp-democlub-1`) enter the search haystack — do not rebuild from empty temp stubs only. |
| Feature landing standard (s3.2.44) | Shared `floqr-feature-landing.js` + `.css` (`FLOQRFeatureLanding`). **ShoutOut** `shoutout-search.html`, **VIP** `vip.html`, **floqCast** `floqcast-search.html`: Back → **product chrome icon only** (no FloqR parent) → title + `?` → Choose a venue → GPS nearest **4** cards with feature facts (ShoutOut: LED sizes + patron custom; VIP: open days / deposit / dress / age; floqCast: screen + sound). Search hub listing also uses fact cards + top-4 when the query is empty. Help: `help-shoutout-choose-venue`, `help-vip-choose-venue`, `help-floqcast-choose-venue`. Nav: `FLOQRNav.shoutoutHome()`. |
| Feature landing Site chrome (s3.2.51) | Landings follow selected Site chrome (not Nightlife-locked). Early-paint `data-floqr-chrome` on `floqcast-search.html` / `shoutout-search.html` / `vip.html` / `vip-terms.html`. Body washes per scheme in `floqr-feature-landing.css` for `body.floqcast-page` / `shoutout-search-page` / `vip-page`. Removed `!important` Nightlife lock from `floqcast-search.css` + `vip.css`. Auth hydrate: `hydrateFromProfile` on floqCast + ShoutOut landings (VIP already). |
| AI crawl daytime events (s3.1.98–100) | Crawler was nightlife-only (clubs/DJ), so daytime listings like The Parks DC **Flea + Fall Festival** never entered `aiDiscoveryQueue`. Added daytime event types (flea / farmers / community market, daytime + fall festival), Community/Festival/Market genres, Places `daytimeEvent` mapping, and daytime approval checklist (organizer + date/time; no DJ). **Washington places:** canonical markets `Washington, DC` (`washington-dc`) vs `Washington State` / `Seattle` (`washington-state` / `seattle-wa`). Bare “Washington” → capital. Places text + lat/lng bias differ (DC 38.91°N vs Seattle 47.61°N). Live schedule cities use **Washington, DC**. |
| Discovery crawl production upgrades (s3.1.101) | **Bounded concurrency:** `mapPool` (3) in `discoverPlacesForCriteria`; per-host HTML delay via `waitForHostBudget`. **Deterministic upserts:** queue ids `place_{placesId}` / `evt_{sha1(placesId\|start\|title)}` with `mergeQueuePolicy` (protects approved human fields). **Venue→event:** JSON-LD `Event`/`MusicEvent`/`ComedyEvent`/`Festival` → child dated docs (`attachEventsFromHtml`). **Auto-approve:** `processCrawledItem` (`discovery-auto-approve.js`) — identity anchors + schema gates + ≥92% confidence → live `clubLocations`/`events`; else `ADMIN_QUEUE`. **Past events:** `lifecycleStatus` upcoming/past/retired/removed; public feed `eventsView` vs `pastEventsView`; callable `retirePastCrawledEvents` + daily schedule. Modules: `discovery-crawl-core.js`, `discovery-auto-approve.js`, `discovery-past-events.js`. |
| floqCast ~10s drop / WebRTC hold (s3.1.102) | STUN-only + aggressive `displayJoins` rebuilds killed peers after brief ICE `disconnected` (~10s). Fix: `restartIce` before hard rebuild; `peerMediaAlive` / hold-media-alive; `DISPLAY_JOIN_DEBOUNCE_MS`; longer disconnect holds. |
| floqCast FLOQR TURN (s3.1.103+) | Public OpenRelay removed. Callable `getFloqCastIceServers` (`floqcast-functions.js`, **`invoker: "public"`**) returns STUN + **Twilio Network Traversal** tokens (existing `TWILIO_ACCOUNT_SID` / `TWILIO_AUTH_TOKEN`), optional env `FLOQR_TURN_*` Metered/coturn override. Cached in `systemConfig/floqcastIceServers`. Client `floqcast-webrtc.js` `resolveIceServers()` before `createPeer`. Display boards call without auth. Reconnect: `publishIceRestartOffer` (`createOffer({iceRestart:true})`), delta `peerMediaAlive`, display force-reattach after disconnect hold. |
| floqCast Aurelia blank + freeze reconnect (s3.1.97) | (1) After ICE connect, freeze→disconnect→immediate rebuild fought the board → reconnect errors. Fix: longer rebuild delay after a stable link; skip rebuild if ICE recovers; hold display after `hadVideoTrack`; resume paused preview canvas. (2) Select Aurelia → Go live opened `about:blank` then set **relative** `./floqcast-preview.html` → blank tab. Fix: `absoluteAppUrl` + same-tab on mobile. |
| floqCast Connecting hang (s3.1.96) | Board stuck **Connecting to patron…**: reattach killed the answering peer while answer SDP stayed → callee ICE ufrags ≠ answer (`saJX` vs `yyVO`/`RaMQ`/…). Fix: stick with peer after answer (disconnected ≠ dead); buffer callee ICE until answer write succeeds; phone filters by ufrag + clears candidate collections on new offer; `displayJoins` uses client Timestamp. **Rules deploy required** (candidate delete + `at is timestamp`). |
| floqCast retry storm (s3.1.95) | display2 treated every `*-error` as hard reattach, fighting `displayJoins` renegotiate → stuck **Retrying after error…** with SDP answered but ICE never stable. Fix: wait for phone rebuild on offer/rejoin errors; backoff + max reattach; show real error text. |
| floqCast upright from preview (s3.1.94) | Canvas send must paint from the **visible** `#floqcastPreviewVideo` (hidden 2×2 clones skip iOS orientation → forehead crop on LED). `resizeMode:"none"` + hard zoom reset. Safari **cannot** fuse multi-lens / Continuity — Front or Back only. |
| floqCast upright canvas send (s3.1.93) | iPhone local `<video>` applies orientation (full face) but raw WebRTC pixels stay landscape — Chrome LED shows forehead-only strip. Fix: `createUprightSendStream` (`video`→`canvas.captureStream`) before `addTrack`; preview keeps raw mirrored stream. Camera switch retargets canvas source (stable video sender). |
| floqCast framing + Switch camera (s3.1.92) | Do **not** force `1280×720` landscape — iPhone Safari crops a 16:9 **top strip** into WebRTC while local preview still looks upright. Switch camera now cycles Front↔Back (`switchCameraPool`, score &gt; -50) + `facingMode` toggle (was silent no-op: button showed for Back but pool was Front-only). Prefer VP8 / H264 baseline for Chrome LED. |
| floqCast LIVE black board (s3.1.91) | LIVE badge is Firestore (`suprstrLive`); video needs WebRTC. Bug: phone wrote `session.status: "answered"` which **blocked callee ICE** and renegotiate under rules. Fix: keep `connected`/`offering`; `displayJoins` for board refresh; phone `scheduleRebuild` on ICE failed; display `scheduleReattach` + Connecting status; preview warns if tab backgrounded (iOS stops camera). **Rules deploy required.** |
| floqCast camera framing (s3.1.90) | `floqcast-webrtc.js` prefers Front/FaceTime `deviceId`, skips Continuity/Telephoto/Ultra Wide, resets track zoom. Preview + board use `object-fit: contain` (no cover crop). Preview **Switch camera** + `replaceTrack` while live. Safari has no Apple fused multi-lens stream. |
| Search venue Select routing (s3.1.89) | Listing **Select** follows product intent from the query via `floqr-venue-actions.js` (`FLOQRVenueActions.resolve`). “Floqcast to Aurelia” → CTA **Go floqCast** → `floqcast-search.html?location=`. VIP phrases → `vip.html?location=`. Plain club browse still defaults to ShoutOut. Client routing is UX only; feature gates + satellite Auth + callables still enforce access (Bible §8.3 / §11). |
| UI | Master Admin → **Demo Accounts** (`master-admin-demo-accounts.js`) — removable |
| Callable bugfix | `demo-seed-functions.js` must init `const db = admin.firestore()` (missing `db` left Seed hanging on “Waiting…”); client uses 300s callable timeout + writes result to `masterActionFeedback` |
| Firestore rules | `system/{docId}` — Master Admin read for `system/demoAccounts` manifest (Admin SDK writes only); without this, Seed can succeed but Refresh shows misleading “Master Admin only” |
| Assets | `assets/demo-temp/avatars|icons/*.svg` + `manifest.json` |

---

## Structured club hours + crawl normalize

**Purpose:** Hour / minute / AM|PM stay as separate datapoints for scheduling, hail, and discovery — never a single opaque wall-clock string as the source of truth.

| Layer | Wiring |
|---|---|
| Shared | `shared-time.js` — `makeClock`, `normalizeWeekHours`, `normalizeCrawledHoursText`, `formatWeekHoursLines` |
| Public profile | `club-profile-app.js` Details → Monday–Sunday opening lines from `hoursStructured` |
| Crawl | `ai-diagnostics-service.js` extract + `ai-discovery-service.js` approve write `hoursStructured` / `hoursSource: crawl-normalized` |
| Data shape | `{ hour, minute, meridiem, hour24, display }` per open/close; week under `hoursStructured.days.{monday..sunday}` |

---

## Staff Scheduling ($20/mo)

**Purpose:** Club / promoter / DJ shift create + notify/approve.

| Layer | Wiring |
|---|---|
| UI | Club Admin Scheduling tab (`admin.html` + `admin-scheduling.js`); `scheduling.html` portal |
| Backend | `functions/scheduling-functions.js` — `getSchedulingAccess`, `createScheduleShift`, `listScheduleShifts`, `respondToScheduleShift` |
| Notify | `scheduleNotifyQueue` → `onScheduleNotifyQueued` (SMS/WhatsApp); inbox on create/respond |
| Data | `schedulingSubscriptions/{ownerType}:{ownerId}`; `scheduleShifts`; workers from `clubEmployeeDesignations` |
| Demo | `temp-democlub-1` pre-subscribed + seeded shifts (see Demo Accounts) |
| QA hub | `feature-tests-v29-09-122.html#scheduling` |

---

## Entity Management Venue Links (accurate Display URLs)

**Purpose:** Master Admin → Entity Management → **Venue Links** / Manage selected shows Club Admin, Display 1/2, and Xibo Diag for a club (or an event’s `clubLocationId`). Display URLs include the live board `?k=` when secrets exist.

| Layer | Wiring |
|---|---|
| UI | `entity-management.js` — `All venue links` + per-kind panels; Venue Links list hydrates via `revealVenueDisplayUrls` |
| Backend | `revealVenueDisplayUrls` (`display-security-functions.js`) — requires SOS2FA session; audited `reveal_venue_display_urls`; does not rotate tokens |
| Accuracy | `buildDisplayUrl(location, board, token)` — omit `k` only when no secret; never invent a token |
| Xibo Diag | `display-error.html?location=&board=1\|2&reason=xibo_page_load_error` (no `?v=`) |

---

## Display Security (IP + board tokens)

**Purpose:** Gate venue LED boards (`display.html` / `display2.html`) so idle/live content only shows when an allowlisted IP **or** a valid `?k=` board token unlocks the page (OR — not both required).

| Layer | Wiring |
|---|---|
| UI | Master Admin → Security → **Display Security Setting** (`master-admin.html#displaySecurity`) |
| Client | `master-display-security.js` — load/save settings, rotate tokens, access logs, security messages |
| Display gate | `display-app.js` → `enforceDisplayAccess()` **before** idle/live; deny UI is Floq Media / FloqR “not configured” copy |
| Backend | `functions/display-security-functions.js` — `checkDisplayAccess`, `setVenueDisplayIps`, `provisionVenueDisplayTokens`, `getVenueDisplayTokens`, rotate/clear, access logs |
| Data | `clubLocations/{id}`: `displayIpRestrictionEnabled`, `displayTokenRequired`, `approvedDisplayIps`, `displayIpNotes`; secrets in `displayBoardSecrets/{id}`: `primaryToken`, `secondaryToken` (not on public club docs) |
| Logs | `displayAccessLogs` (90-day); Master Admin **Security Logs** + **Security System Messages** (`inboxNotifications` type `displayAccessDenied`) |
| URL contract | Display 1: `display.html?location={id}&k={token}` — **no `?v=`**. Display 2: `display2.html?location={id}&k={token}`. Token lock default ON unless `displayTokenRequired === false`. |
| Gate logic | **OR:** allowlisted IP unlocks **or** valid `?k=` unlocks. Deny only when every configured gate fails. Reasons include `ip_or_token_ok`, `token_missing`, `token_denied`, `token_not_configured`, `ip_denied`, `restriction_enabled_empty_allowlist`, combined `ip_denied+token_missing`. |
| Token compare | Access logs + Security System Messages record **last 5** of provided `?k=` vs expected secret, plus redacted `pageUrl` (`k=…xxxxx`). Full secrets never logged. |
| Help | `help-display-security-setting` in `botdee-help-repository.js` |

**Ops notes**

- Venue name in a deny message is the **location being opened**, not client geography. Check **client IP** (e.g. US Comcast `2601:14d:…` vs Spain venue) before assuming Xibo failed.
- IP restriction OFF + `token_missing` ⇒ page loaded without `?k=` (browser test, wrong Xibo URI, or query stripped)—not “token unset” if obfuscated last digits exist in portal.
- With both ON: home/office IP not on the list can still open the board with the correct Xibo `?k=`; venue LAN IP can open without a token.
- Full `?k=` shown **once** on onboard/rotate; portal otherwise obfuscates (last 4).
- Ask Xibo which public egress IP(s) players use and whether Webpage query strings (`?k=`) are preserved.
---

## Xibo Trigger on Error / display load-error fallback

**Purpose:** When Xibo cannot load the board Webpage, a fallback layout opens `display-error.html`, logs a diagnostic event, and alerts Master Admin (Security System Messages). Detects dual-venue Xibo paste when the same player IP recently had allowed loads for a different `locationId`.

| Layer | Wiring |
|---|---|
| UI (Diagnostics) | Master Admin → Diagnostics → **Display / Xibo Load Errors** (`#diagnosticsDisplayErrors`) — build/copy fallback URL |
| UI (Security) | Master Admin → Security → **Security System Messages** — `displayLoadError` / `displayVenueMismatch` (also deny `displayAccessDenied`) |
| Client | `master-diagnostics-panels.js` (`buildFallbackUrl`); `master-display-security.js` (security feed includes load-error types); `display-error-app.js` |
| Page | `display-error.html` (stable URL — no `?v=`) |
| Backend | `reportDisplayLoadError` in `functions/display-security-functions.js` — `appLogs` + `notifyMasterAdminsDisplayLoadError`; lookback `displayAccessLogs` by `clientIp` (2h) via `pickVenueMismatch` |
| Data / logs | `appLogs` (displayFallback, 30-day); inbox `type` `displayLoadError` or `displayVenueMismatch` (`messageCategory: security`); cooldown `displayLoadErrorAlerts` (15 min) |
| URL contract | `display-error.html?location={id}&board=1\|2&reason=xibo_page_load_error` — no board token required; **fallback `location=` must match** the main `display.html` / `display2.html` venue |

**Example — Shôko Barcelona Display 1**

```
https://jadzadco.github.io/shoutout-demo/display-error.html?location=shoko-barcelona-spain&board=1&reason=xibo_page_load_error
```

Display 2: same with `board=2`.

Xibo’s *Trigger on page load error* is usually a **trigger code**; put the URL above on the **fallback Webpage** layout that that trigger opens.

---

## SOS2FA (Entity Management unlock)

**Purpose:** Gate Master Admin Entity Management / onboarding with a passkey or, until an account has two passkeys on floqr.app, an SMS and/or email code.

| Layer | Wiring |
|---|---|
| UI | `master-admin.html` SOS2FA gate + channel radios (Both / SMS / Email) |
| Styles | `admin.css` `.sos2fa-channel-option` (radio sizing); `styles.css` must not force radios to `width:100%` |
| Backend | `functions/sos2fa-functions.js` (+ Twilio / mail paths as deployed) |
| Passkeys (s3.7.010, ADR 0065) | `sos2fa-passkey.js` (gate button; list under Entity Management → Your SOS2FA passkeys) → `functions/sos2fa-passkey-functions.js`. Data: `sos2faPasskeyAccounts/{uid}`, `sos2faPasskeyChallenges` (TTL 5 min), both Functions-only. Two passkeys on floqr.app set `codesOff`, which also makes `requestSos2faCode`, `verifySos2faCode` and `verifySos2faRecoveryCode` refuse, and issue a one-time recovery key (`useSos2faRecoveryKey`, `replaceSos2faRecoveryKey`; only its hash is stored). Deploy `[firebase-deploy-sos2fa]`. |
| Recovery | Break-glass `SOS2FA_RECOVERY_CODE` (Secret Manager). Window `RECOVERY_UNTIL_ISO` = **2027-01-16T05:00:00Z** (extended 30 days on 16 Dec 2026, owner request). Listed Super Admin + verified email only. Deploy `verifySos2faRecoveryCode` with `[firebase-deploy-sos2fa]`. |
| Help | SOS2FA popouts + BOT DEE repository entries |

---

## Heist / jersey idle ghost (liveContent expiry)

**Purpose:** Expired soccer jersey ShoutOuts must not leave `backgroundUrl` on idle.

| Layer | Wiring |
|---|---|
| Backend | `expireLiveShoutouts` clears jersey/background fields (not merge-preserving ghosts) |
| Display | `display-app.js` treats `status:default` as clean idle on Display 1 |
| One-shot cleanup | `functions/scripts/clear-heist-livecontent-jersey.js` |

---

## Patron Portal auth shell

**Purpose:** My Profile and Settings must hide the Sign-in card whenever Firebase already has a session (global profile avatar is the signal).

| Layer | Wiring |
|---|---|
| UI | `patron-portal.html` — `#portalLogin` / `#portalPanel` |
| Client | `patron-portal-app.js` — `applyPortalAuthUi`, `bootPortalForUser`, `auth.onAuthStateChanged`, `auth.authStateReady`, `floqr:profile-access-ready`, short sync interval |
| Guard | `profile-access-guard.js` (does not own the Sign-in card on this page) |
| Global chrome | `global-profile-status.js` — avatar menu builds hrefs via `FLOQRNav.portalHome` / `minglChatHome` / etc. (no hardcoded `?v=`) |
| Nav | `floqr-nav.js` — `packageVersion()` from page `?v=` or `floqr-nav.js` script cache-bust; `stampAppAnchors()` on portal DOM ready |

**Bug fixed (v29.09.119):** Signed-in avatar could show while Sign-in card stayed visible — portal shell re-syncs from `auth.currentUser`.

**Bug fixed (v29.09.124):** `patron-portal-app.js` had a missing `}` after `fillProfileForm`, so the whole IIFE failed to parse and the UI stayed on “Checking sign-in…”. Profile-card links also pointed at stale hardcoded `?v=29.09.8`; they now go through `FLOQRNav`.

---

## FLOQR service receipts (site-wide)

**Purpose:** One VIP reserV–style receipt contract for every paid/fulfilled service. Rule: `.cursor/rules/floqr-service-receipts.mdc`.

| Layer | Wiring |
|---|---|
| Shared builder | `functions/receipt-delivery.js` — `shoutoutReceiptTitle`, `buildVipReservationReceipt`, `buildTempShoutoutReceipt`, `promoteShoutoutReceipt`, `deliverServiceReceipt({routeToInbox, sendEmail})` |
| Checkout / fulfill | `functions/commerce-functions.js` — descriptive `itemName`, `cardFieldsFromSession` (last4), VIP fulfill → Inbox+email; pending paid ShoutOut → `routeToInbox:false` / `sendEmail:false` |
| Club approve | `admin-app.js` `createStatusNotification` — completed → Inbox type `paidShoutoutReceipt` + Feature & Orders Completed deep link |
| Portal invoices | `patron-portal-app.js` My Invoices — title, venue, when, card •••• last4 |
| Datapoints | title (service + venue + when), `cardLast4`/`cardBrand`, `venueName`, `serviceDate`/`serviceTime`, `servicesRendered`, optional `clientIp`/`clientGeo` when lawful |
| Routing | Saved/Pending → Feature & Orders only; Completed/VIP deposit confirmed → FloqR Inbox + email when SendGrid healthy |

## ShoutOut paid receipt (screen + venue)

**Purpose:** Confirmation splash, Stripe return page, Feature & Orders, FloqR Inbox (completed only), email PDF, and SMS carry screen size + venue — not thin “FLOQR paid ShoutOut” stubs.

| Layer | Wiring |
|---|---|
| Patron confirm UI | `index.html` `#confirmationPage` — Venue, Address, Screen size; `patron-app.js` `showShoutoutConfirmation` |
| Save draft | `patron-app.js` `commitShoutout({mode:"saved"})` + `#saveShoutoutDraftBtn` → status `saved`; portal Saved pane |
| Payment return | `payment-return-app.js` shoutout receipt block |
| Submit payload | `patron-app.js` — `screenFormatId` / `screenFormatLabel`, address, `clientIp` |
| Backend | `functions/receipt-delivery.js` — shared deliverer |
| Checkout | `functions/commerce-functions.js` stores `order.receipt` at checkout create; promotes on paid |
| Delivery | Pending: Feature & Orders only. Completed: Inbox `paidShoutoutReceipt` + SendGrid PDF when available |

**Contract:** Titles like `Football Intro @ Aurelia — 2026-10-16`. Screen label prefers `FLOQR_DISPLAY_FORMATS`. Address prefers `fullAddress`.

---

## Birthday media template (split + rotate)

**Purpose:** Birthday ShoutOut with patron photo/video — readable on large panels and compact LEDs.

| Layer | Wiring |
|---|---|
| UI | Patron ShoutOut editor template `birthdayMedia`; display render on `display.html` |
| Client | `display-app.js` — `birthdayUsesRotate` / `startBirthdayRotate`; split uses `object-fit:cover`; rotate uses `contain` + decorative slot |
| Styles | `display.css` — `.birthday-media-layout`, `.birthday-rotate-layout`, phase classes |
| Data | `shared-data.js` profile `birthdayMedia` + `SHOUTOUT_TEMPLATES.birthdayMedia.screenFormatIds` (all six formats) |
| Backend normalize | `functions/commerce-functions.js` birthday caps (96×48: 3×15; 64×48: 4×8; 64×32: 4×10) |
| Contract | 96×48 split (~60/40); 64×48 boxed + 64×32 landscape rotate fullscreen picture ↔ 4-line text |
| Docs | `TEXT-LIMITS-V29-08-4.md` birthday notes |

---

## supRstar live duration + diagnostics

**Purpose:** Paid live minutes must not burn before the venue board ICE-connects; brief disconnects must be traceable.

| Layer | Wiring |
|---|---|
| UI | `suprstar-preview.html` + live pop-out; venue `display2.html` via `display-suprstr.js` |
| Client timer | `suprstar-preview.js` — arms only after **stable ICE/peer `connected`** (2.5s debounce); never on SDP answer alone |
| WebRTC | `suprstr-webrtc.js` — answer → status `answered`; true `connected` from `connectionState` / ICE |
| Backend | `startSuprstrLive` sets `liveEndsAtMs:0`; `armSuprstrLiveDuration` sets ends + `liveArmedAtMs` / `liveArmSource` |
| Diagnostics | `FLOQRLog` → Firestore `appLogs` category `floqCast` (legacy dual-read `suprstar`): `webrtc_status`, `ice_servers`, `live_timer_*`, `live_heartbeat`. Master Admin → **Diagnostics → FloqCast** (`#diagnosticsFloqCast`, `master-floqcast-logging.js` / `FLOQRFloqCastDiagnostics`). **ShoutOut** logs → **Diagnostics → ShoutOut** (`#diagnosticsShoutOut`, `master-shoutout-logging.js`) including `page_call` trails. Application Logging still shows the same rows under the broader filter. Phone must be signed in to write; display2 is anonymous (console-only). |
| Heartbeat | Preview emits `live_heartbeat` every 10s while broadcast handle is open |
| Cache bust | Preview + Master Admin FloqCast panel scripts `?v=s3.2.85` |

---

## Help verbiage enhancement

**Purpose:** One scheduled job rewrites a single help entry when its raw title or body changes. Patrons, service members, and venue admins read the published `lasttextenhun`. Master Admin help is enhanced too, and stays off the public Pages script.

| Layer | Wiring |
|---|---|
| Store | `helpVerbiage/{id}`: `beenModsincelasttextenhun` 0\|1, `lasttextenhun` `{title, body}`, `lasttextenhunSourceHash` SHA-256 of raw title + newline + body, `audiences`, `audienceLabel`, `locales` for de fr es it pt ru el pl nl ar. Functions set the flag. |
| Job | `scheduledHelpVerbiageEnhance` every 15 minutes UTC. One Gemini call per run (`FLOQR_GEMINI_TEXT_MODEL`, default `gemini-3.6-flash`). Steps on that entry: drop repeated sentences, grammar pass, contextual rewrite. Auto-publishes when checks pass. Legal help is never sent. Gemini failure leaves the previous `lasttextenhun` and the flag at 1. |
| Flag 0 | English `lasttextenhun` plus all 10 translations, together, for any patron / service member / venue admin audience. Master-only may stay English. |
| Seed | Patron What's New lines and Version SMARTview help are the first `lasttextenhun` (`seeded: 1`, flag 1) until that entry's scheduled pass publishes. |
| Pages | `help-verbiage-snapshot.js` and the copy inside `botdee-help-repository.js` (source for tests and the pack builder). Pages load `floqr-help-loader.js` only. The first `?` fetches `floqr-help-runtime.js`, `floqr-i18n-help-runtime.js`, and one audience pack. A patron page requests `floqr-help-pack-patron.js` only. It adds the service-member pack only when the viewer is a service member (s3.7.011). The venue-admin pack stays off that page. Master-only text is not in any pack. No Gemini on the version card, a `?` popout, or any paint path. Rebuild packs: `node scripts/build-help-audience-packs.js`. |
| Read | Callable `getHelpVerbiage` (signed in, `filterContent`). `contextualSearch` replaces a result label/blurb from a published non-master `lasttextenhun` when the session loads it. |
| Rules | `helpVerbiage` client read/write off. `helpVerbiageMasterSource` client read/write off. `helpVerbiageAudit` Master Admin read, client write off. Not `translationOverrides`. |
| Audit | Help id, flag before/after, `lasttextenhun` before/after, source hash, model id, outcome. No client IP. Agent probes: `actorRole` / `actorEmail` `agent`. Gemini rows also go to `geminiApiAccessLogs`. |
| Source split | Public entries: `functions/help-verbiage-public-source.json`. Master-only raw title and body: Firestore `helpVerbiageMasterSource/catalog`, read by `scheduledHelpVerbiageEnhance` with the Admin SDK. `functions/help-verbiage-master-audiences.json` stores id and audience only. Seed from a local file that is not committed: `node scripts/seed-help-verbiage-master.js --file <path>` (add `--apply --confirm-project shoutoutdemo-5b402` to write). Rebuild public catalogs: `node scripts/build-help-verbiage-sources.js`. |

## BOT DEE intent search (plain-language router)

**Purpose:** Map short / partial patron wording to products and help cards (e.g. `throw` / `shou` → Throw a ShoutOut; `sho` → Shows/events + ShoutOut; `hai` / `hail` → RydR). Stays the **feature-optimized fast path / fallback** under BOT DEE chat (and inside feature searches).

| Layer | Wiring |
|---|---|
| UI | Search still hosts the intent panel on `index.html` when used; `botdee.html` is **chat only** (Quick intent search removed s3.3.014). No `?` help bubble / no “Showing answers for…” scope line — type **help** (like **version**) for a local BOT DEE help reply |
| Client | `intent-search.js` — `PRODUCT_INTENTS`, `HELP_INTENTS`, `aliases`, `searchPhrases`, prefix `phraseScore` / `aliasScore` |
| Help seed | `botdee-help-repository.js` stays the catalog. Search pages do not load it on first paint. The first `?` loads the signed-in audience pack, then `intent-search.js` can read `FLOQRHelpRepository`. |
| Cache bust | `intent-search.js?v=` on `index.html` / `botdee.html` |

---

## BOT DEE chat (Phase 1 — `executeBotSession`)

**Purpose:** Headless BOT DEE agent: Auth + `botDee` feature gate + data classification → Gemini (`@google/genai`) + tools. Tools re-validate product gates and wrap existing VIP / ShoutOut / FloqCAST / checkout runners. Chat never collects card data.

| Layer | Wiring |
|---|---|
| UI | `botdee.html` — chrome icon left, **← Back to Search** (`FLOQRNav.searchHome()`, no `?v=`), transcript + input (`bot-dee-chat.css` / `bot-dee-chat.js`); Site chrome early-paint. Legacy `floqai.html` / `floqai-search.html` removed (404). |
| History collapse (s3.3.036) | Header **+** (44×44) top right opens **Chats**; same control becomes **−** to retract (Esc / backdrop too). Open lands on welcome / one-line pause status — does **not** auto-paint last 12 turns. Collapse is visual only: `hydrateHistory` keeps recall and Send still posts `history`; `executeBotSession` still loads last 12 `events`. **New chat** clears the canvas only. **This session** / earlier rows resume a slice. One thread per account (`botDeeThreads/{uid}`); + lists epochs from returned turns. Composer pinned (`100dvh`, transcript `min-height:0` + `overflow-y:auto`, `--botdee-kb` from `visualViewport`). i18n `botdee.chats*`. Pages-only. |
| SMARTview scroll + chat rename (s3.3.037) | People SMARTview in chat was clipped (View Full Profile / Mingl unreachable). Cause: `styles.css` `.page.active{display:block}` beat `.botdee-chat-page{display:flex}`, so the transcript had no bounded height and `.botdee-chat-page{overflow:hidden}` clipped the card. Fix: `.page.botdee-chat-page.active{display:flex!important; min-height:0}`; transcript `overflow:auto` + `touch-action:pan-y` (not split `overflow-x:hidden` / `overflow-y:auto`); messages `flex:0 0 auto`; bubble + `.botdee-sv-host` / People / Version / Room cards `overflow:visible`. History **+ / −** unchanged. **Rename:** ⋯ (44×44) or long-press on a Chats row opens an in-page title prompt (`#botDeeRenameDialog`, not `window.prompt`). Callable `renameBotDeeChat` writes `botDeeThreads/{uid}.chatTitles.{cv_<uuid>}` (minted once per conversation on the slice / events; last-12 restore and This session do not change the key). Leftover `live`/`current`/`archive` and hashed first-user keys migrate onto `conversationId` then `persistChatTitles` **replaces** the map (`tx.update`, not merge-set). `getBotDeeThread` rewrites titles only when slot keys remain. Titles are display labels — **never** sent to Gemini. i18n `botdee.chatsRename*`. Cache-bust `botdee.html` `bot-dee-chat.js` / `.css` / `botdee-smartview.css` / `floqr-i18n.js` `?v=s3.3.037`. Rename needs Functions deploy; scroll is Pages. |
| Client | `bot-dee-chat.js` → callable `executeBotSession`; `botdee-page.js` binds chat; `botdee-access.js` / `getBotDeeAccess` (alias `getFloqAiAccess`) for audience scope |
| Backend | `functions/bot-dee-functions.js` `executeBotSession` + `getBotDeeThread` + `renameBotDeeChat` + `saveBotDeePersonalization` + `setBotDeeSettings`; persist `functions/bot-dee-thread.js`; core `functions/bot-dee-core.js`; prefs `functions/botdee-personalization.js`; catalog `functions/bot-dee-search-catalog.json` (build: `scripts/build-bot-dee-search-catalog.js`); six-phase callables in `functions/botdee-upgrade-functions.js` (consent, export/delete, SMARTviews, legal gates, capability manifest) |
| Chat vs search | Greetings (`isChitchatPrompt`, including **Hello sir**) → time-aware short hello (`chitchatReply` / `greetingFor`) — **never** a product catalog. Mid-chat hi → `stillHereReply`. Mood/`how are you` (`isMoodPrompt` / `moodReply`) → friendly chat reply, never search. Mid-chat acks (`isAckPrompt`) → soft `ackReply`. Identity → `identityReply`. Privacy / keyboard / pause (`isPrivacyPrompt`) → `privacyReply`. **Client mirror** in `bot-dee-chat.js` answers locally first when durable threads are off. Search tool only for clear how-to intents; min score 3. |
| Composer (s3.3.023) | `#botDeeChatInput` placeholder is **Ask BOT DEE…** only. **Enter** = Send; **Shift+Enter** = new line (unchanged). Keyboard copy lives in `#botDeeComposerHint` (visually hidden) + typed **help** / **privacy** + `help-botdee-privacy-session`. Pause restore status is `botdee.sessionPaused` (“Session paused. Continue chatting.”) — not the five-minute privacy paragraph on the composer. |
| Personalization (s3.3.026) | Versioned first-use `botDeePersonalizationVersion` **2**. First visit: overlay `#botDeePersonalizationDialog` on `botdee.html` (no Settings bar). Later edits: **Profile & Settings → Feature & Orders → My BOT DEE**. Chat reset is **one-shot** via `botDeeSessionResetVersion` (old turns hidden until stamped; overlay skip / later Save do not wipe new chat). Overlay skip stamps `retrievalFromSeq` so pre-reset `events` stay stored but are not retrieved, painted, or sent to Gemini. `saveBotDeePersonalization`. Guest = `localStorage floqr.botDeePersonalization.guest`. Composer capture **skips** greetings / help / privacy. Product-dump intros (I'm BOT DEE + catalog) rewritten; real answers that name ShoutOut/VIP/floqCast stay. |
| My BOT DEE demeanor layout (s3.3.029) | `#foBotDeePane` radios use `.botdee-pref-demeanor-list` / `.botdee-pref-demeanor-option` on a `22px minmax(0,1fr)` grid with **custom** 22px radios (`appearance:none`) so iOS cannot stretch native controls. Panel-wide `overflow-wrap:break-word` / `writing-mode:horizontal-tb` (overrides `styles.css` `label{overflow-wrap:anywhere}` + `input{max-width:100%}`). Phone stacks 44px rows; ≥720px wraps as chips. Same markup on the first-use overlay. Package stamp **s3.3.029** cache-busts iPhone `admin.css?v=s3.3.028`. |
| Conversation idle (s3.2.70 / s3.3.046) | Client pause after `conversationIdleSeconds` (packaged default **300** / 5 minutes) with no message → pause bubble + `idleEnded` lease. Config: Firestore `botDeeSettings/default` (signed-in read; Functions-write). Master Admin → Features Mgmt → **BOT DEE** → Save via callable `setBotDeeSettings` (SOS2FA + reason ≥ 8). Clamp 15–600s. Pause does **not** delete conversations, memories, or workflows. **s3.3.046:** the 5-minute client timer **re-arms** (does not pause) while a ShoutOut SMARTpreview dock, VIP reserV dock, or active Room SMARTview (`data-rs-active=1`) is open. |
| Durable threads (s3.3.006 / recall repair) | Signed-in chats store under `botDeeThreads/{uid}` (doc id = uid) + `events` (pruned to 24). **Every** `executeBotSession` loads last 12 `events` (not only archive-on-idle), except a pending session reset — then events stay stored and are excluded from retrieval/UI. Idle splits **lease** (`status: idle_ended`, client timer) from **transcript cursor** (`turns` / `events` stay). Overlay skip stamps `retrievalFromSeq` (does **not** delete events). `execution.buildModelContext({turns, summary, memories, executions})` → `contextToContents` (cap 12 + short summary + discussed-vs-confirmed from `reservationClaimFromContext` + `botDeeExecutions`). Memories only if `consent.memory === 1`. Recap last two retrieved turns (skip post-pause hello); discussed ≠ booked unless an execution receipt exists. Flag `botDeeSettings.durableThreads` default **1**; `0` rolls back to tab-only history. Client still sends `history` for old Functions. Guessed `threadId` is ignored (`coerceThreadId` → uid). Composer locks (`restoreInFlight` + `setBusy`) until restore finishes so a local chitchat cannot race `restoreTurns`. Idle clock / `lastMessageAtMs` is **when the patron sent** (`receivedAtMs`), not persist time. Stored user text is `clipStoredText` (Shift+Enter newlines kept); `sanitizeUserPrompt` still flattens for Gemini/search. Tests: `functions/botdee-recall.test.js`. |
| City / place tokens (s3.3.085) | Master Admin → Features Mgmt → BOT DEE → **City / place tokens**. Language required. Add fills 11 langs from `functions/botdee-city-tokens.js` (no Gemini). Persist `botDeeCityTokens/{placeId}` Functions-write; Master Admin read; `executeBotSession` Admin SDK. Audit `botdee.city_token_upserted`. Help: `help-botdee-city-tokens`. |
| Place SMARTview Firestore (s3.3.093) | Collection `smartViewPlaces/{canonicalId}` (`SMARTtype: SMARTview`, `SMARTviewCategory: Places`): `displayName`, `aliases[]`, `IsThingstodo` / `thingsToDo[]`, `securityDetails`, optional `Isbackground` + `backgroundMedia`, `smartViewCss`, top-4 `clubs`/`lounges`/`events` refs (future), `published` 0\|1. Token → canonical id via `botdee-city-tokens` + `smartview-places-core.resolveCanonicalFromPlaceTokens` (Monaco ≡ Monte Carlo; Washington DC alias pack). Patron read: published slice only through `attachVenueSearch` / Admin SDK — not client Firestore. **City-only** turn (`Paris`) → single Place SMARTview card **`kind: travel`** (no VENUE chrome); overrides `placeSmartView:travel` or `placeSmartView:{placeId}` — not generic `placeSmartView:venue`. **Onboarded club** cards stay **`kind: venue`**. **No** cross-city club cards on city-only turns. **Clubs in Paris** → venue cards + strict `clubMatchesPlaceCanonical` (no `hay.includes` false positives). **Version / recently updated** → Version SMARTview; no history place walk. VIP follow-up may history-walk with `{allowHistoryPlace: true}` only. Master Admin: SMARTvisuals Studio → saved `placeSmartView:{id}` + **Place SMARTview content** panel (`smartvisuals-place-content.js`). Callables `listSmartViewPlaces` / `getSmartViewPlace` / `saveSmartViewPlace` / `publishSmartViewPlace` (SOS2FA + reason). Seed: `scripts/seed-smartview-places.js`. Tests: `functions/smartview-places.test.js`. Deploy: `[firebase-deploy-botdee]`. |
| Data / security | `botDeeSettings/{docId}`: P ops setting (idle seconds, `durableThreads`, revision, actor email, reason); not patron PII. Rules: signed-in read, write false. `botDeeCityTokens/{placeId}`: internal city aliases; Master Admin read; write false. `botDeeThreads` / `botDeeThreads/events`: owner read (`uid` + doc id match), write false (Admin SDK). `chatTitles` map is Functions-write, owner uid only, keyed by minted `conversationId` (`cv_` uuid on events + `currentConversationId` / `archiveConversationId`; `renameBotDeeChat` ignores client `threadId`; leftover live/current/archive keys are replaced, not merge-set). Callables re-check Auth + `botDee` feature gate. Classification: ownMaster + PII. Chat titles never go to Gemini. |
| Language coverage (always) | Same 11 langs as chrome (`en de fr es it pt ru el pl nl ar`) on **matchers and token lists**, not only `CHROME.*` keys. **s3.3.097 lookup phrases:** `botdee-lookup-phrases-pack.js` + `functions/botdee-lookup-phrases.js` — multilingual destination-about / who-is stems (packaged only; longest-first Unicode strip). Wired in `botdee-place-needle.js`, `botdee-smartcard-core.js`, client `bot-dee-chat.js` (pack loaded from `botdee.html`). **s3.3.085 city tokens:** packaged aliases + Firestore `botDeeCityTokens` (Master Admin BOT DEE sub-tab). `matchPlaces` uses Unicode word boundaries (not ASCII `\\b`). Help: `help-botdee-city-tokens`. Callables `listBotDeeCityTokens` / `previewBotDeeCityToken` / `upsertBotDeeCityToken`. Rule: `.cursor/rules/design-notes-language-coverage.mdc`. Resume: `@lang-coverage$`. |
| Place / dining search | **s3.3.100 (GO Dec 8 2026):** Parser-first routing when `BOTDEE_INTENT_PARSER=on`. Code default remains **off**; **production Functions deploy must set `BOTDEE_INTENT_PARSER=on`** in runtime env (see repo `.env.example` — not committed in `functions/.env`). Optional Firestore override: `botDeeSettings/default.intentParserMode` if Master Admin adds it later; today env is the GO path. `settings.intentParserMode` wins over env when set. `planParserRoute` runs after thread load / before chitchat, Room, VIP, ShoutOut gates and before local classifiers (`functions/botdee-parser-router.js` + `executeParserPlan`). Intents include `language_help` (translation / how-do-you-say → Gemini chat, no Place card). `place_info` = full Place card + optional ≤2-sentence Gemini intro (`geminiOnView`); chat intents may append `botDeePlaceMini` only. Cheap-turn parser skips gated by `BOTDEE_INTENT_PARSER_SKIP_CHEAP` (off by default). Eval: `verify/parser-live-eval.js`, `verify/parser-golden-set.json`. **s3.3.098–099:** Place vs People routing: phrase pack source of truth `functions/botdee-lookup-phrases-pack.js` (+ `scripts/sync-botdee-shared.js` for Pages root copy); live catalog `functions/botdee-city-catalog.js` (Firestore overlay, 60s TTL, `cityCatalog` on session); attach order ambiguous → venue (city-only) → People; whole-needle catalog rule; Unicode fold/names; ru/pl/el inflections; client catalog revision parity. Regression: `functions/botdee-routing-regression.test.js`, `verify/routing-probe.js`. **s3.3.099:** optional Gemini intent parser `functions/botdee-intent-parser.js` (`BOTDEE_INTENT_PARSER` off/shadow/on, default off; `@google/genai` ^2.31.0, `gemini-2.5-flash-lite`). **s3.3.097:** Non-English about-phrasing (`Parle-moi de Paris`, `حدثني عن باريس`, …) uses the same Place-before-People routing as English `tell me about {city}` via multilingual lookup phrases + city catalog. **s3.3.096:** Ambiguous catalog city + person-name needles (`Who is Paris`) probe `probeEligiblePeopleViews` (same haystack as `searchPeopleSmartCards`) before replying. ≥1 match → `botdee.place.ambiguousCityOrPersonWithPeople`, `kind: botDeePeopleMini` per person + `botDeePlaceMini`; no auto winner. Zero matches → **s3.3.095** city-or-person + Place mini only. **s3.3.095:** Clear destination turns (`tell me about {city}`, bare catalog city) return `botdee.place.tellAbout` + full Place SMARTview. Ambiguous single-token city/person needles (`Who is Paris`) return `botdee.place.ambiguousCityOrPerson` + `kind: botDeePlaceMini` SMARTlink (popout opens full card). Never `botdee.sc.none` for catalog cities. **s3.3.094:** Destination wrappers (`tell me about`, `what do you know about`, `describe`, `what about`) classify as **Place before People** when the inner needle resolves via `botdee-place-needle.js` + city catalog (`classifyPlaceSearchIntent` / `classifyPeopleSearchIntent` mutual exclusion; client `ensurePeopleSmartViews` skips catalog place needles). **s3.3.089:** Things to do / Security / Commute fill from onboarded FLOQR club fields only (`placeTabsFromClub` / `placeTabsFromCards` on `floqrPublicData.placeTabs`). Things = published nights / events / club names; Security = age, dress, door/ID amenities; Commute = address / neighborhood / hours. Links are `./club-profile.html?location=` (no Google/Yelp/Maps). Empty tabs keep “Nothing here yet.” Destination cards without ranked clubs stay stub. Derived in `executeBotSession` / `attachVenueSearch` — not stored, no IP. Help: `help-botdee-place-search`. **s3.3.088:** Patron Place SMARTview cards hide tag chips; tags stay on `data-sv-place-tag-list`. Sub-tabs Things to do / Security / Commute are empty stubs (`placeTabsHtml`). Search compact Place cards also hide chips. Room SMARTview destination chips stay. **s3.3.087:** Place SMARTview = (1) dynamic workflow verbiage (2) published SMARTbackground (3) place/topic tags. `executeBotSession` classifies session intents + datapoints (`functions/botdee-session-intent.js`), persists `botDeeThreads.sessionWorkflow` (multiple intents OK). Reserve + club + Milan + Fashion Week → headless VIP reserV + `bg-milan-fashion-week`. Place without product intent → Place card first, then natural copy (`botdee.place.askNamed` / `askUnnamed`) after the card — never spoken “Place SMARTview for … throw a ShoutOut”. Pasting that Place copy is `isBotPlaceSelfQuote` (not ShoutOut / VIP reserV). Talk-only → Don Papi joke. Native-script aliases (ar/el/ru). Studio Publish always writes `smartVisualPublished` (`bg-published-{draftId}` when no kit match) so the photo appears in the Place SMARTview assignment list. **Milan + Fashion Week tags** (`catalogBackgroundIdForTags`) keep `bg-milan-fashion-week`; `stampPublishedPlaceViews` re-stamps `smartBackgroundUrl` after workflow stamp so the Studio JPEG wins over leftover night SVG (`milan-fashion-week.svg`). Raster stamp cap is 900000 chars (Studio JPEG up to 500 KiB). Do not invent VIP on a place-only trip. Help: `help-botdee-place-search`. `attachVenueSearch` runs in `executeBotSession` before people search and Gemini. Dining or clubs-in-a-city (`classifyPlaceSearchIntent`) scans onboarded `clubLocations` only — never Google or Yelp. Miami / Paris / Ibiza / London / Atlanta / Vegas / Cancun / Mykonos are city tokens (`matchPlaces`), not leftover filters. `reservation(s)` is a venue cue. Leftover `room`/`smart`/`card` do not zero city club scores. Explicit Room SMARTview turns still attach Place SMARTview when the utterance names a city. **s3.3.080:** VIP reserV execute / follow-up no longer swallows Place attach. `classifyPlaceSearchFromConversation` reuses city tokens from recent user turns (reservations in Miami → at Aurelia / a night). `mergePlaceSmartViews` appends `kind: venue` (`bg-miami`) onto the VIP card. Help: `help-botdee-place-search`. Venue path returns `results: []` so only compact Place SMARTviews render (`club-profile.html?location=`, no `?v=`, no photo well). **s3.3.082:** a city-matched catalog SMARTbackground (`bg-miami`) is not replaced by a generic `placeSmartView:venue` assignment (`bg-bali` leftover, mixed milan/fashion/travel tags). Place-specific override `placeSmartView:miami` still applies. Studio Publish writes `smartVisualPublished/{catalogAssetId}`; Functions stamp `smartBackgroundUrl` (data URL) so the uploaded JPEG/PNG/WebP is the card art, not leftover `miami.svg`. `urlsFor` cache-busts git SVGs with `?c=` checksum. Renderer prefers `floqrPublicData.smartBackgroundUrl`. Unknown city or cuisine stays an empty catalog unless a destination Place card is stamped from place tokens. **s3.3.083:** Bali / Milan / Barcelona / Madrid / Lisbon / Seattle / Thailand are city tokens. A named city on this turn (`Let's plan for Bali`) is Place SMARTview even without club/restaurant cues, and does **not** reuse a prior Miami destination. `catalogPlaceIdFromTokens` → `placeSmartView:bali` + `smartVisualPublished/bg-bali` JPEG on `smartBackgroundUrl`. Needs `executeBotSession` + SMARTvisuals Functions deployed for live overlay stamps; packaged city/kind defaults still paint on Pages. **s3.3.084:** greetings (`Hey` / `Hi`) skip `attachVenueSearch` and conversation city reuse so BOT DEE greets instead of venue-miss copy. `Miami` / `let’s talk Miami` prepend Miami Place SMARTview (`bg-miami`) even when onboarded clubs are listed. |
| Tools | `contextualSearch`; `lookupPublicProfiles` (public patrons + published clubs, incl. image URLs); `classifyPlaceSearchIntent` / `attachVenueSearch`; `listShoutOutTemplates`; `startShoutOutCheckout` (flat `clubLocationId` + `message`; paid → `checkoutUrl`, free → pending `shoutoutId`); FloqR callable `createHeadlessShoutOutCheckout`; `getVipAvailability` / `createVipHold` / `recordVipConsent` / `createVipCheckout`; `createFloqCastRequest` / `createFloqCastCheckout` — each re-validates product gate then delegates (`functions/bot-dee-tools.js`) |
| ShoutOut throw from chat (s3.3.038 / s3.3.041 / s3.3.043 / s3.3.044 / s3.3.063 / s3.3.089) | **s3.3.089:** Traditional / Neon / … chips never become `clubQuery` (`isTemplateOnlyName` / `reclaimTemplateNamedClub`). Stuck drafts that stored Traditional as the club are cleared on the next turn. `Hello` / greetings skip a pending throw (`isGreetingPrompt` — not `yes`/`ok`). **Ver / Version / help / privacy** also skip the pending throw so the Version SMARTview live probe can run. `Show me other shoutout templates` lists boards (`isListTemplatesPrompt`) instead of looking up a club named Traditional. Failed club resolve clears the name and re-asks; chat must not paste `Club not found for "Traditional"`. `"throw a shoutout"` / `"send a shoutout"` is **execute**, not a help-catalog dump. `isShoutOutExecutePrompt` caps at `MAX_MESSAGE_CHARS`. It omits `contextualSearch` from Gemini tools (keeps `listShoutOutTemplates` + `startShoutOutCheckout`). `"how do I throw a shoutout"` stays search. **Headless compose (s3.3.041):** `functions/headless-shoutout-core.js` parses club + shoutout text (+ optional `templateId` / `screenFormatId` / `@handle` / media) from chat. `startShoutOutCheckout` accepts **flat** `clubLocationId` / `locationName` + `message` / `mainText` (no full shoutout object). Default template is Traditional `blackwhite`. Paid (`classicHalloween`) → `runCreateFloqrCheckoutSession` (`checkoutUrl`). Free → Admin SDK pending `shoutouts` + `portalHref` (My ShoutOuts). FloqR / third-party one-shot: `createHeadlessShoutOutCheckout` + `FLOQRPayments.startHeadlessShoutOut` — **does not use SMARTview**. **Template collectableInput1..N (s3.3.063):** each `templates/{id}` + catalog row stores numbered Firebase fields `collectableInput1` … `collectableInputN` `{fieldId, required: 0|1, prompt}` plus `collectableInputCount`. Family lists in `functions/shoutout-template-inputs.js` / `window.FLOQRTemplatePatronInputs` **seed** those slots (Traditional N=3 club+shoutout text+optional handle; photo N=4; jersey N=6; Heist name-only N=3; Baller's Alert N=5; Football Intro N=4). BOT DEE headless and Gemini `listShoutOutTemplates` **read the numbered fields** (Firestore overlay when present), not a hardcoded family table. Overlay loads **before** `applyBareInteractiveReply` / `isInteractiveFollowUp` so a custom required slot is filled on the next bare reply. Follow-up fill uses the **draft’s** template, not a newly parsed `templateId` — a bare `jersey` switch does not stuff `jerseyTeamId`. Template-switch skip only when no required slot is pending; answering a venue prompt with `Heist` fills the club. `combineHeadlessFill` does not restore Locked Up from `fillFromConversation` after that club fill. `submitFreeHeadlessShoutOut` passes the overlay into `isComposerOnlyTemplate`. Empty venue `templates=[]` returns no cards; no club still lists the packaged catalog. `fillFromConversation` reads prior user turns so a bare `throw a shoutout` with Aurelia + birthday already in thread is enough for Traditional — no canned phrase. `interactiveNeeds` iterates `collectableInput1..N` and asks **one missing required slot**; optional extras never block. When required slots are filled, ShoutOut SMARTpreview is **ready**; `throw it` / skip extras mints. Photo / jersey / Football Intro / Baller's Alert still open compose when a required photo slot cannot be filled in chat. Draft on `botDeeThreads.headlessShoutOutDraft`. Optional **ShoutOut SMARTpreview** (`kind: botDeeShoutOut`) docks above the BOT DEE composer (`#botDeeShoutOutPreviewDock`); composer preview is `display.html?preview=1` (never Xibo `?v=`). Core never imports SMARTview. Master Admin → Features Mgmt → BOT DEE → **SMARTpreview**. **Composer parity (s3.3.043):** payload uses catalog `className` (`classic-bw`), venue address, layout percents, identity rail. Bare `yes`/`ok` never mints a ready Traditional draft; `throw it` sends. A new complete `throw a shoutout at … that says …` resets leftover extras. Failed mint keeps the draft + dock. Club Admin **Approve & Push Live** copies packaged `className` onto `liveContent`. Chat still does not mint a live board — venue must approve. Never invent a checkout URL; never collect cards. Help: `help-shoutout-headless-smartview`. Functions deploy: `[firebase-deploy-botdee]` (includes `createHeadlessShoutOutCheckout`). |
| Locale (s3.3.005) | Client sends `uiLanguage` from `FLOQRI18n.getLanguage()`. Server localizes result cards + action-link labels via `functions/bot-dee-result-locales.json` (build: `scripts/build-bot-dee-result-locales.js` from help packs + chrome keys). Gemini system instruction requires reply in app language. Client `localizeResults` is a safety net. English catalog text must not show when UI is DE/FR/… |
| Feature access (s3.3.005) | **Least privilege:** session loads Features & Services via `canAccessFeature` (live / test+beta grant / Master Admin). Search cards, Gemini tools, pitches, and help blurbs include products **this viewer may use**; scrub sibling betas they lack (multi-product help too). Granted floqCast/VIP/etc. **must** stay visible. Client `scrubGatedBrands` + `FLOQRFeatureServices.canAccess` safety net. |
| Public profiles | `lookupPublicProfiles` is viewer-context: the same volunteered public datapoints a signed-in patron can already see (not PII/PCI — never email/phone/PAN/GPS). Cards include `sharedDatapoints` (opted-in keys) + `datapoints` (every filled value; lists up to 40). Default missing `publicMinglDatapoints` = all keys; explicit `[]` = share none. **About me:** query `me` / `isSelfQuery` returns the viewer's public card (`relation:"self"`). Unpublished self = identity-only. **Friends:** Mingl/chat connections preferred; public profiles only. Missing key = empty or opted out — never “FLOQR doesn’t track that.” Data class: public P fields; Functions Admin SDK read. |
| Public photos | `executeBotSession` returns `media[]` (https image URLs only). Gemini sees `photoCount`, not storage URLs. Client `.botdee-photo-gallery` thumbnails fly out (`.botdee-photo-flyout`) into a frameless `window.open` of `botdee-photo-popout.html` (X + Close; chat stays visible). Popup blocked → status, no covering overlay. |
| Version (s3.3.008 / s3.3.032 / s3.3.034 / s3.3.090) | Exact aliases **Ver / Vers / Version** (optional `?`) attach a **Version SMARTview** card (`kind: botDeeVersion`) and **no chat-bubble dump** (not package/model/six-phase/mock-integrations text). Longer questions like “what is your version?” still get a short package stamp plus the card. `version history` is not an alias. A pending ShoutOut / VIP draft does **not** swallow Version (`isVersionPrompt` is `chatLike`; `shoutExecute` and `vipExecute` both require `!chatLike`, including leftover `sessionWorkflow` `reserve`). **s3.3.090:** questions (`looksLikeQuestion`, 11 langs) skip ShoutOut/VIP follow-up, including leftover `reserve`. Master Admin Technical Details lists **Grounding settings** (`privileged.grounding`: FLOQR catalog only, Google Search tool off, AUTO tools, temperature 0.4, `geminiGroundingRole` patron, provider slots mock-only, legal gates blocked). Client durable-off local chat does **not** paint Version — that path used `localVersionPayload` (always Degraded). See **Version SMARTview**. |
| Mobile header (s3.3.008) | `botdee.html`: icon + `.feature-landing-title-row` (title + `?` beside title) + full-width `#botDeeScopeNote` under the row — fixes 1-char vertical scope text and far-right `?`. |
| VIP pay path | `createVipCheckout` reads hold + `loadClubPaymentSettings` → **`clubPos`**: `runConfirmVipReservationForClubPos` (Toast/SpotOn at door; `checkoutUrl:null` + `passHref`); **no deposit**: `runConfirmVipReservationWithoutDeposit`; **`floqrStripe`/`clubStripe`**: `runCreateFloqrCheckoutSession` → `checkoutUrl`. Same branching as `vip-terms-app.js` — never hardcode Stripe. |
| Secrets | `GEMINI_API_KEY` + `STRIPE_SECRET_KEY` (Stripe collectors only); local `contextualSearch` fallback if Gemini missing/fails |
| Gate | `assertFeatureAccess(..., "botDee")` on session; packaged seed `botDee` **Beta** (alias `floqAi`) (`IsFeatureEnabled:1`, `IsTestFeature:1`); product tools re-assert `shoutOut` / `vipReservations` / `floqCast` |
| Tests | `functions/bot-dee-core.test.js`, `functions/botdee-page.test.js` (durable thread helpers + `getBotDeeThread` wiring), `functions/botdee-upgrade.test.js` (six-phase gates, mock-only providers), `functions/botdee-recall.test.js` (idle retrieve, Mykonos synthetic, discussed vs booked) |
| Room SMARTreservation (s3.3.091 / parser yield s3.4.001) | Reservation utterances (`reserve`, named club or city) → **only** mini **`botDeeReservationRoom`** in chat (no Place / venue / travel SMARTview on the same command; `skipPlaceAttach` / `skipPlaceForReservation` / `stripPlaceSmartViews`, including `kind: travel` and `botDeePlaceMini`). **s3.3.100 parser-first:** `executeParserPlan` returns `{kind:"reservation"}` when `shouldOpenReservationSession` is true, so a `place_info` or `vip_reservation` parse does not attach a Place card or jump to headless VIP. `parserForceVip` cannot run on that same turn. Trigger language includes the 11-language reserve acts plus a reserve alias together with a known city (native script included). A parser `vip` dispatch that has reserve intent but is not a room open falls back to local routing instead of headless VIP. Ack lines stay off the card. Tap mini card → frameless session popout **~60% room / ~40% chat** (`.botdee-session-popout-rsv`). City-only: city SMARTbackground + **Choose a club** in room; named club: club hero from `clubLocations`, prefilled night/time/party; invalid night/time styled red (`.botdee-rsv-invalid`). Before booking: interactive vs headless prompt (buttons or reply `interactive`/`headless`); nested `view.vip` dock in popout. Thread `reservationRoomDraft` on `botDeeThreads/{uid}` (Functions-write via `persistReservationRoomDraft`). Ack prompts (`good to know`, `isAckPrompt`) do **not** attach a new card. Module `functions/botdee-reservation-room.js`; client `botdee-smartview.js` (`renderReservationMiniCard`, `openSessionPopout` kind `reservation`). i18n `botdee.rsv.*`. Tests: `functions/botdee-city-reservation-room.test.js`. Legacy `isCityReservationRoomAsk` remains for catalog/overlay only (no Mingl Room setup path). |
| Headless VIP reserV (s3.3.046 / s3.3.055 / s3.3.060 / s3.3.062 / s3.3.080) | `"book a table"` / `"hold a table at Aurelia"` / `"do a reservation"` after interactive/headless choice in Room SMARTreservation, or non-reservation VIP execute phrases. `isVipExecutePrompt` defers when `botdee-reservation-room.isReservationRoomUtterance`. **No Place attach** on reservation-first turns (see Room SMARTreservation). **s3.3.080 map:** Map popout loads `vip-floor-viewer.js` from Pages `vip-plans/{plan}` (`?kind=map&location=temp-democlub-1&plan=aurelia.json&area=`). Phone opens the first area. `window.open` features omit `noopener` so the opener can `postMessage`; plan + location also go on the query string and `localStorage` so iOS full-screen sheets still render the floor. Dock `hydrateVipMap` fetches `./vip-plans/aurelia.json` when callable `map.imageUrl` is missing. Functions `loadPlan` reads packaged `functions/vip-plans/` then repo `vip-plans/`. No stub “open from chat” sheet. Dock `#botDeeVipPreviewDock` stays in the BOT DEE session: night rail (closed nights listed), live table colors from `getVipFloorStatus` / `runGetVipAvailability` (green available, amber held, red booked), party clamp to `maxCapacity`, **Hold it** (only `confirmHold` — a second tap on V1 does **not** hold), mm:ss countdown, **Cancel hold**, Terms summary, **Change table** after pick. Map / Terms / Stripe / pass stay `botdee-vip-popout.html` — **not** `vip.html` / `vip-terms.html` / portal. Checkout payload `botDeePopout: true` returns Stripe to the popout (`kind=paid` / `kind=payCancel`) which `postMessage`s the opener. Pass popout uses `kind=pass` (same UI as paid — not the floor map). Stripe checkout keeps the hold draft so **Cancel hold** still releases; one dock clock (no leaked intervals). No card numbers in chat. Help: `help-botdee-headless-vip`. Functions deploy: `[firebase-deploy] [firebase-deploy-botdee]`. |
| Help | `help-botdee-page` (BOT DEE chat + Enter/Shift+Enter + chatable mood); `help-botdee-privacy-session` (pause vs saved history, keyboard, name/demeanor on My BOT DEE). Type **help** or **privacy** — no `?` on `botdee.html`. `help-botdee-headless-vip`. |
| Search Settings tile | `#settingsBtnCard` → `patron-portal.html?tab=appearance` (opens Appearance); chrome icons `settings-*` via `data-floqr-chrome-icon="settings"` |
| Search icon order | **1 ShoutOut · 2 BOT DEE · 3 VIP reserV · 4 Settings · 5 floqCast** (`index.html` `.search-icon-row`; tile label `cat.botdee` = **BOT DEE**) |
| BOT DEE verbiage (s3.2.60+) | Patron-facing chat/Search/help say **BOT DEE** (never FloqAi). Catalog key `botDee` with one-release dual-read from `floqAi`. Page file is `botdee.html`. Legacy `floqai.html` removed (s3.2.75). See `design-notes-botdee-rename.mdc`. |
| BOT DEE welcome (s3.2.65) | `botdee.chatWelcome` = **Hi, I am BOT DEE. How can I help you?** (all langs). |
| BOT DEE bubble chrome (s3.2.66–67) | Bot replies: CSS speech-origin tip (`.botdee-bubble-tail`) + **robot-head** avatar `images/botdee-chat-avatar.png` (s3.2.67 — not Site-chrome pack JPG). Header mark stays `data-floqr-chrome-icon="botDee"`. |
| BOT DEE club names | Tools resolve display names → slugs (`Aurelia` → `temp-democlub-1`) via `resolveClubLocationId` in `bot-dee-tools.js` before Firestore lookup. |
| BOT DEE Gemini (s3.2.67) | `executeBotSession` toolConfig = `FunctionCallingConfigMode.AUTO` **without** `allowedFunctionNames` (AUTO+names → Gemini 400 → silent `contextualSearch` fallback). Identity prompts (`isIdentityPrompt` / name pronunciation) answer locally. Help `?` panels: `fitHelpPopoutInViewport` in `helper-popouts.js` + `styles.css` `data-help-align`. |
| Privilege leak guard | Server still uses authz (`assertFeatureAccess`, `isMasterAdmin`, classification routing, Version SMARTview). **Gemini never sees this viewer’s privilege:** no `Viewer classification role`, no `isMasterAdmin` / claims / SOS2FA / beta-tester / Club Admin status in system instruction, tool JSON, memories, or last-12 turns. Master Admin–only help is grounded as **patron**. Hard instruction: refuse “am I a Master Admin?” with `botdee.privilegeRefuse` (“I don't have account-security details.”) — no confirm/deny. Post-filter `redactPrivilegeReply` replaces **first-person / viewer** leaks (“you are a Master Admin”, “I can see you as Master Admin”, this user’s SOS2FA/claims) with the same refusal; product glossary that names Master Admin / beta tester as FLOQR jobs (help-beta-booking-disclaimer, ads, Features & Services) stays. `"I can see you as wanting to throw a ShoutOut"` is **not** a leak (role required after `as`). Stripped empty blurbs keep `""` so `formatSearchFallback` never prints `undefined`. Session logs omit `role` / claims / allowedFeatures. Public display name, demeanor, `who am I` → `lookupPublicProfiles` stay. Module `functions/botdee-privilege-guard.js`. Tests `functions/botdee-privilege-guard.test.js`. No privilege text in logs. |
| FloqCast Go live CTA (s3.2.59) | Venue button + sticky: **Go live, start a cast** (`page.floqcast.goLiveCta` / `floqcast-search.js`). |
| Black & Dark Green icons (s3.2.58) | `BLACK_DARK_GREEN_ICONS` full pack (`*-blackdarkgreen.*`) — accent = Settings wordmark \"tings\" **`#5ac783`** (+ companion `#2e8a5a`). Build: `scripts/build-blackdarkgreen-icons.py`. CSS `html[data-floqr-chrome=blackDarkGreen] --accent:#5ac783`. |
| Profile chip chrome | Dark schemes: charcoal / accent face (`--floqr-profile-card-*`). **White/Black:** white face + shiny black initials — never list `whiteBlack` in the shared charcoal `.user-menu-btn` rule (`styles.css`). |
| Page title size | Shared schema: `.floqr-page-title` / `.floqr-page-title-row` + feature `.feature-landing-title-row`. Size = Appearance `h2` via `--floqr-page-title-size` (= `--floqr-title-size`). All title text (`.help-label-text`) inherits; `?` stays 11px badge. Profile & Settings one line (`admin.css` / `floqr-feature-landing.css`). |

---

## BOT DEE six-phase upgrade (spec v1.2)

**Purpose:** Upgrade existing `executeBotSession` with durable execution, opt-in archive, schema-driven SMARTviews, mock research, and mock actions. Third-party APIs stay `mock_only`. Later-fill slots hold enabled/secret **names**/evidence/expiry so keys can be added later without a new product path. **No live vendor HTTP** until a later Functions change.

| Layer | Wiring |
|---|---|
| UI | `botdee.html` — **chat + first-use overlay** (transcript + composer; no standing Settings button). First visit opens `#botDeePersonalizationDialog`. **My BOT DEE** = `patron-portal.html?tab=feature-orders&sub=botdee#portalFeatureOrders` → pane `#foBotDeePane`: standing name/tone form + saved chats & memories (`botdee-upgrade-ui.js`) + **What BOT DEE knows of me** (`loadKnows`) + **View my SMARTview** (`loadMySmartView` → `getPeopleSmartView` into `#botDeeSmartViewDemo` bubble). Master Admin → Features Mgmt → **BOT DEE**: `#botDeeMgmtSubtabs` always shows four tab buttons; `master-feature-services.js` `showBotDeeMgmtPage` toggles only `.botdee-mgmt-page` cards (Conversation Pause, Version & Legal Gates, **SMARTviews** mock host `#botDeeMasterSmartViewDemo`, **SMARTpreview** mock host `#botDeeMasterSmartPreviewDemo`). Deep links: `#featuresBotDee-smartviews`, `#botDeeMasterSmartViewDemo` → SMARTviews subtab; `#featuresBotDee-smartpreview`, `#botDeeMasterSmartPreviewDemo` → ShoutOut SMARTpreview subtab. Save buttons use `app.save`. No `?` on chat. Satellite `FLOQRSessionShell`. SMARTview action links resolve in `botdee-smartview.js` (`resolveSameOriginHref`) — venue `./club-profile.html?location=` (no `?v=`); profile `./patron-portal.html?tab=profile`; images `./images/chrome/` (asset `?v=` only). Callable fallback `botdee-smartview-mock.json` is **Master Admin only** for People/venue cards; ShoutOut SMARTpreview mocks are `botdee-smartpreview-mock.json` (Master Admin only — core never imports them). |
| Client | `bot-dee-chat.js` restores `archiveTurns` after idle when opted in; mounts `smartViews`. Version prompts include deployed / changed / limitations / integrations. `FLOQRBotDeeAccess.requireUsage` + `getBotDeeThread` / `getBotDeeConsent` / `getBotDeeAccess` check `hasUsedBotDee` **before** serving chat chrome (`floqr-feature-services.js` `guardPage` for `botDee`). `botdee-photo-popout.html` is a public photo viewer (no usage gate). |
| Backend | Same `executeBotSession` path. User turn persisted **before** Gemini. Archive under `botDeeThreads/{uid}/archive` (survives 300s idle). Checkpoints `botDeeExecutions`. Callables: `getBotDeeCapabilityManifest`, `get/setBotDeeConsent`, `list/upsert/deleteBotDeeMemory`, `exportBotDeeData`, `deleteBotDeeArchive`, `listBotDeeSmartViews`, People SMARTview v2 (`getPeopleSmartView`, `saveSmartSummary`, `queuePeopleSmartViewAnalysis`, `processSmartViewTranslationJob`, `onUserProfileSmartViewWrite`, `onSmartViewTranslationJobCreated`), `submitBotDeeEvidenceFeedback`, `disputeBotDeeIdentityMatch`, `get/setBotDeeLegalGate`, `getBotDeeProviderSlots` / `listBotDeeProviderSlots` / `setBotDeeProviderSlot`. Master Admin UI prefers `listBotDeeProviderSlots` (fresh Gen2 create) because `getBotDeeProviderSlots` can sit IAM-private after a cancelled first create. |
| Manifest | `functions/botdee-upgrade-manifest.js` — `deployedClaim: false`; never leaks secrets; Master Admin version reply lists implemented/tested/not-deployed. |
| Data | Classified: `botDeeThreads/archive\|memories\|research\|summaries\|executions`, `botDeeExecutions`, `botDeeFeedback`, `botDeeLegalGates`, `botDeeProviderSlots`, `botDeeCapabilityManifest`, `usercharacter_analysis/{uid}`, `smartViewTranslationJobs`, `botDeeSmartViewDiagnostics`. **`botDeeThreads/{uid}.hasUsedBotDee`** integer **0\|1** (never boolean): 0 = never used BOT DEE (first attempt / first-time Settings); 1 = has used. Functions-write on the existing thread/consent doc. Written `1` on first successful `persistUserTurn` / `executeBotSession` (and `markHasUsedBotDee` when durable threads are off). Fail-closed read → 0. **No stored IP.** Mingl `messages` never imported. Slots store `enabled` 0\|1, `secretName`, `legalEvidenceRef`, `expiresAtMs`, `billingAccountRef` — **never secret values**. |
| Legal / slots | Master Admin → Features Mgmt → BOT DEE. `setBotDeeLegalGate` and `setBotDeeProviderSlot` need SOS2FA + `FLOQRReasonPrompt`. Runtime mock unless `enabled=1` **and** named Firebase secret present **and** `legalEvidenceRef` set **and** not expired. Even then adapters do not call vendors. Ticketmaster is two slots: Discovery vs Partner. |
| Secrets | Accounts profile account `botDeeProviders` (`scripts/seed-accounts-profile.js`). Names: `BOTDEE_GOOGLE_PLACES_API_KEY`, `BOTDEE_GEMINI_GROUNDING_API_KEY`, `BOTDEE_YELP_API_KEY`, `BOTDEE_TICKETMASTER_DISCOVERY_API_KEY`, `BOTDEE_TICKETMASTER_PARTNER_API_KEY`, `BOTDEE_EVENTBRITE_API_KEY`. `readByCodeToday: false`. |
| Help | `help-botdee-memory`, `help-botdee-smartview`, `help-botdee-smartview-edit`, `help-botdee-smartview-translation`, `help-botdee-smartview-privacy`, `help-botdee-smartview-media`, `help-botdee-smartview-categories`, `help-botdee-smartview-chrome`, `help-botdee-smartview-review`, `help-botdee-smartview-troubleshoot`, `help-botdee-version-smartview`, `help-botdee-version-smartview-status`, `help-botdee-version-smartview-tabs`, `help-botdee-room-smartview`, `help-botdee-room-smartview-invite`, `help-botdee-room-smartview-join`, `help-botdee-room-smartview-end`, `help-botdee-room-smartview-tab`, `help-botdee-room-smartview-who-pays`, `help-botdee-room-smartview-kick`, `help-botdee-room-smartview-share`, `help-botdee-research-library`, `help-botdee-explain`, `help-botdee-privacy-assistant`, `help-bot-dee-mgmt` |
| Gate | Feature key `botDee`. |
| Docs | `docs/BOT-DEE-SIX-PHASE.md`, `docs/BOT-DEE-LEGAL-PROVIDER-GATE.md`, `docs/BOT-DEE-SMARTVIEW-V2.md` |

---

## People SMARTview v2 (s3.3.028)

**Purpose:** Inline People SMARTview inside BOT DEE chat (not a second profile page). Owner-authored **SMARTsummary** + async translation queue. The patron’s default UI language is the source locale (Gemini drafts and owner edits in that language). Save fans out to every other locale, including English. Compact hero + Photos/Videos overlay use the same `users.profileMediaSlots` as the FLOQR public page. Black Tiffany pack is illustration only — production inherits the viewing patron’s Site Chrome. No live Places/Yelp. Chat shell unchanged.

| Layer | Wiring |
|---|---|
| UI | People card in BOT DEE bubble (`bot-dee-chat.js` `appendBubble` → `FLOQRBotDeeSmartView.mount`) and **View my SMARTview** share one stacked layout (s3.3.039): (1) full-width public photo, (2) name + FLOQR handle on one row, (3) compact inline SMARTsummary (no min-height padded box; height = wrapped text), then compacted Bio / Location / Looking to meet / Socials `dl` (empty rows omitted) + Social / Dating / Dining / Future Travels + View Full Profile / Mingl. **s3.3.046:** the bordered details box (Music / Nightlife chips + genre tags) is flex, `max-height: none`, empty tags/notes hidden — no reserved spacer bands above/between/below chips. Overlays: photos/videos + SMARTsummary; X/Escape restores chat scroll + unsent draft. **My BOT DEE** (`#botDeeSmartViewPanel`): **View my SMARTview** + adjacent **Edit my SMARTsummary** (`.botdee-sv-mine-actions` nowrap only — Saved chats still wrap). `#botDeeSmartViewDemo` bubble auto-loads `getPeopleSmartView` with the viewer’s `uiLanguage`. Load failures use `botdee.sv.loadError` unless `functions/unauthenticated` (`botdee.sv.saveOffline`); a loaded card is not replaced. Master Admin → Features Mgmt → BOT DEE → **SMARTviews** (`#featuresBotDee-smartviews` / `#botDeeMasterSmartViewDemo`) is the mock catalog host (`Show mock SMARTviews`). Compact hero + Photos/Videos overlay use the same `users.profileMediaSlots` order as the FLOQR public page (`mediaSlotDefaults`: 8 photos + 2 videos). Missing slot 0 may fall back to `photoURL`; an empty stored slot 0 is skipped when later slots are filled. The first filled item is the compact hero, including video. Overlay keeps the Photos/Videos tab that matches that hero. |
| Client | `botdee-smartview.js` + `botdee-smartview.css` (tokens `--accent` `--hot` `--text` `--muted` `--floqr-ink`; no hardcoded Black Tiffany). Kind `patron` (not `person`). People payload in `floqrPublicData.peopleV2`. Chrome keys `botdee.sv.*`. Brand spelling **SMARTview** (never translate). Product term **SMARTsummary** (never translate). |
| Backend | `functions/botdee-smartview-v2-core.js` `publicPageMedia` + `functions/botdee-smartview-v2-functions.js`. `getPeopleSmartView` never calls Gemini; viewer locale is the **viewer’s** `uiLanguage` (request, then viewer profile — never the subject’s language). It copies `profileMediaSlots` (and Auth/legacy photo fallbacks) onto the People payload — not `photoURL` alone. `sourceLocale` = subject `uiLanguage`. Gemini analysis prompt writes SMARTsummary in that language; the deterministic draft (Gemini slow/unconfigured) is also in language B. Owner editor loads `editText` in profile language B, never a viewer translation. `saveSmartSummary` stamps `translations.{B}` as source, rejects a ready translation as the new source, and queues `smartViewTranslationJobs` for **every other locale, including `en`**. Profile writes `onUserProfileSmartViewWrite` draft Gemini unless owner-authored (conflict → review flag). New revision persist is `{merge:false}` **only** for that source write (stamped `translations.B` included). Fan-out persist is a **transactional `translations.{locale}` update** (sibling locales and a newer `saveSmartSummary` are not replaced). `onSmartViewTranslationJobCreated` is **onWrite** (export name kept): create, re-queued retries (`attempts++`), and regenerated overwrites with a new `sourceHash` all run. Job ids `{uid}_{revision}_{locale}_{sourceHash16}` so an in-flight translate cannot `cancelled_stale` the replacement. Paint uses **live** `categoriesFromSnapshot(snap)` so hidden fields / dating-off do not stick from frozen analysis. Persist also stamps `publicWithinFloqr` for SMARTcard live listeners. |
| Data | `usercharacter_analysis/{uid}` (`sourceText` + `sourceLocale` + `translations.{locale}`; Functions-write; owner read own; signed-in viewers may read when `publicWithinFloqr==1` and not blocked). English is a target locale unless the patron’s default is EN. `smartViewTranslationJobs/{jobId}` (uid/revision/hash/status; owner read own). `botDeeSmartViewDiagnostics` (Master Admin read; token counts, no summary text). Public-page media: `users.profileMediaSlots` only (plus `photoURL` when slot 0 is missing — same as public profile). Do not append `publicPhotos` / `galleryUrls` / `publicGallery`. Filter public-within-FLOQR fields before analysis and on read. Dating only with `lookingToMeet` + `publicMinglDatapoints` meet. **No stored IP.** |
| URL / contract | Chat: `botdee.html` (satellite, `data-floqr-feature="botDee"`). Portal edit: `patron-portal.html?tab=feature-orders&sub=botdee`. Master mock: `master-admin.html#featuresBotDee-smartviews`. Asset `./images/smartview/amara-mock.png` (`?v=` on assets only). Display boards never get `?v=`. |
| Security | Callables require signed-in + `assertFeatureAccess(botDee)`. Blocks via `userBlocks`. Firestore write `if false` on analysis/jobs/diagnostics. Gemini + translation secrets stay in Functions. |
| Observability | Diagnostics rows in `botDeeSmartViewDiagnostics` (usageMetadata token counts; `summaryTextLogged: false`). Manual Feature Tests `s3-3-028-people-smartview-v2`, `s3-3-031-smartsummary-locale-source`, `s3-3-031-smartview-public-media`. |
| Help | Patron ids listed in the six-phase Help row. Mock vs live called out. Photos/videos help matches public-page Profile Media. |
| Deploy | Live **s3.3.032** Pages + BOT DEE Functions (`getPeopleSmartView`, `searchPeopleSmartCards`, `executeBotSession`). Hard-refresh until `floqr-i18n.js?v=s3.3.032`. |

---

## People SMARTcard v6

**Purpose:** Compact People cards in BOT DEE chat for multi-match people search. Same authorized public profile + `usercharacter_analysis` as People SmartView — no second summary store. Deterministic eligibility; Gemini never decides existence. No Gemini on card view. Viewer Site Chrome only.

**s3.3.054 — Identity-only people search + compact picker:** `scorePerson` / `lookupPublicProfiles` (kind user) match **only** first name, last name, display name, FloqR / Mingl handle, and stored social handles (Instagram, TikTok, X, Facebook). Bios, likes, drinks, genres, SMARTview tags, and “Don Julio” in copy never score. Compact multi-match cards: photo, then name+handle tight, then bio — no empty band under the photo. Client `searchPeopleSmartCards` does not haystack bios. Exclusive self (`me` / `who am I` / `my profile`) is the only path that skips the public directory — a shared first name (`Who is Don` while signed in as Don) still lists other public Dons. Friend prompts (`my friend Don`) stay on connections and never inject the signed-in namesake.

**s3.3.040 — People alias match:** lookups match first+last, display name, squeezed display name (`DonPapi`), and handle with or without `@`. Follow-ups **What about …** / **How about …** stay on the People card (not Gemini prose + photo grid). Accented names and curly apostrophes fold before classify/score. `lookupPublicProfiles` scores identity aliases; `runPeopleSearch` does not skip the viewer when the needle is their own alias. Privilege strip unchanged.

**s3.3.039 — People card layout:** chat People cards and People SMARTview match: full-width photo first, name + handle, compact SMARTsummary, compacted facts. `peopleV2` now carries `bio` + `lookingToMeet` (gated by dating opt-in) so empty rows take no height. Compact multi-match cards use the same stacked header (`.botdee-sc-thumb` stays full-width). Chrome keys `botdee.sv.bio` / `location` / `lookingToMeet` / `socials` / `instagram` / `xNetwork`.

**s3.3.038 — People lookup in chat:** prompts like **What do you know of don banyong**, **tell me about {name}**, **what can you tell me about @handle**, and **Who is …** skip Gemini markdown dumps (`**Bio**` / Location / Details). Know-of / tell-me-about / describe require `isPersonNameNeedle` (so **tell me about group reservations** / **how to book VIP** stay Gemini/help). A trailing **profile** is a lookup only with a person-name needle (`don banyong's profile`), not **how do I edit my profile**. `executeBotSession` classifies first, `attachPeopleSearch` resolves via `lookupPublicProfiles` / public directory, and the transcript mounts a People SMARTview card (`botdee-sv-people`). One match = full card (name, handle, bio/SMARTsummary, location, looking-to-meet on Dating, socials). Many matches = compact cards. No match = short `botdee.sc.none` text, not a help-card dump. `peopleSearch` is returned on the session. Privilege keys (Master Admin / SOS2FA / claims) are stripped from the card payload. Chat `stripPeopleFieldDump` runs only when people intent is not `none`; a bold word plus Location/Instagram is not a dump. Chat also calls `searchPeopleSmartCards` with a canonical `Who is {name}?` when an older Functions deploy still answers in markdown.

| Layer | Wiring |
|---|---|
| UI | Compact cards (`botdee-smartview.js` `renderCompactPeopleCard`) use the same stacked header as full SMARTview: full-width photo, name + handle, compact SMARTsummary (4-line clamp on compact only). Tap → `getPeopleSmartView({subjectUid})` full SmartView in the same bubble. Live `onSnapshot` on `usercharacter_analysis/{uid}` then refetch callable (does not remount the host). Initial listen deny (unstamped / mock) keeps the search-authorized card. Missing analysis does not remove an owner SmartView — `getPeopleSmartView` decides. After a successful listen, hide/block refetches or removes. Full SmartView articles carry `data-subject-uid`; live patches never insert a new uid. Also listen to `userBlocks/{sortedPair}` so a block hides an open card. Pagination via `searchPeopleSmartCards` page. Chat: `bot-dee-chat.js` localizes `peopleSearch.replyKey`, classifies know-of prompts, and suppresses markdown field dumps when a People card is attached. |
| Client | `botdee-smartview.js` + `.botdee-sc-*` in `botdee-smartview.css` (tokens `--accent` `--text` `--muted`; never hardcoded Black Tiffany). Chrome keys `botdee.sc.*`. Feature key `botDee`. `bot-dee-chat.js` `classifyPeopleSearchIntent` / `ensurePeopleSmartViews` (keep in sync with `botdee-smartcard-core.js`). |
| Backend | `functions/botdee-smartcard-core.js` + `functions/botdee-smartcard-functions.js`. `executeBotSession` `attachPeopleSearch` before Gemini; people intents never fall through to a markdown Gemini dump. Callable `searchPeopleSmartCards`. Intent: self / person / empty (generic “this person”) / none. Know-of / tell-me-about person names are `person` (VIP / ShoutOut / BOT DEE / FloqR stay `none`). **People scoring** (`functions/bot-dee-tools.js` `scoreIdentity` / `scorePerson`): identity keys only — never `userHaystack` bios/likes. One match = full SmartView; many = compact cards; none/private/blocked = generic no-result (no name leak). Views pass `stripPrivilegeFromToolResult`. `loadAuthorizedPeopleView` and `getPeopleSmartView` both call `applyPublicPageMedia` so compact cards and full SMARTview use `users.profileMediaSlots` (not Auth `photoURL` alone). `getPeopleSmartView` private non-owner returns empty `views` (`hidden: true`). `persistAnalysis` / owner save stamp `publicWithinFloqr` + `summary_source`. |
| Data | Same `usercharacter_analysis/{uid}`. Discoverability stamp `publicWithinFloqr` 0\|1. Provenance `summary_source` `patron_edit`\|`gemini`. Diagnostics `people_smartcard_search` (latency, eligible count / mode; **no query text**). **No stored IP.** Public name / handle / bio / location / looking-to-meet / socials only. |
| URL / contract | Chat `botdee.html`. Subject selection by uid, not name. Display boards never get `?v=`. Asset `?v=` stays the current package (`s3.3.054`); bump script re-stamps on publish. |
| Security | Signed-in + `assertFeatureAccess(botDee)`. Firestore: owner or (`publicWithinFloqr==1` and not blocked). Functions-write. Blocks via sorted `userBlocks` pair id. Card JSON must not include `isMasterAdmin` / SOS2FA / claims. |
| Help | `help-botdee-smartcard`, `help-botdee-smartcard-search`, `help-botdee-smartcard-sync`. |
| Tests | `functions/botdee-smartcard.test.js`, `functions/bot-dee-tools.test.js` (Don vs bio Don Julio), stacked-layout asserts in `functions/botdee-smartview-v2.test.js`. Manual Feature Tests `s3-3-054-people-identity-only`, `s3-3-038-people-lookup-chat-card`, `s3-3-039-people-card-layout`, `s3-3-040-people-alias-match`. |
| Deploy | Needs Pages + Functions (`executeBotSession`, `searchPeopleSmartCards`, `getPeopleSmartView`, analysis persist/trigger) + Firestore rules from `origin/main`. Combined with SMARTsummary locale source fan-out (PR 101). Merged with PR 115 throw-ShoutOut on `s3.3.038`. |

---

## Version SMARTview (s3.3.032 / s3.3.034 / What's New catalog)

**Purpose:** Inline BOT DEE chat card for the exact aliases **Ver / Vers / Version**. Visual layout follows Don’s iPhone rendering (tabs, identity, rows, expander, composer stays in chat). Live numbers are **not** copied from that picture. Distinct from People SMARTview (`botdee.sv.*` / `botdee.sc.*`) and Room SMARTview (`botdee.rs.*`). **s3.3.034:** the card is the only audience-facing answer on those aliases — the six-phase chat dump is removed, not hidden or shortened. Status and AI model rows are **live probe values**, never placeholders. **What's New:** BOT DEE and Gemini notes only (catalogue the features). Master Admin / beta Find patron / Gray Save / Features SMARTview stay off this tab. README keeps the full package list. There is no separate Master Admin What's New surface yet.

| Layer | Wiring |
|---|---|
| UI | Card inside the BOT DEE bubble (`bot-dee-chat.js` `appendBubble` → `FLOQRBotDeeSmartView.mount`). Tabs: Overview, What's New, Help. Technical Details expander. Status pill is **Operational / Degraded / Unavailable** from this request’s probe (`data-status`). Composer and unsent draft stay. **Ver / Vers / Version** paint the card with **no bubble text** (no package / Part 1–6 / mock-integrations dump). AI model row shows the configured Gemini id (never “Not used this turn”). |
| Client | `botdee-smartview.js` `renderVersionCard` / `bindVersionCard` / `localVersionPayload`. What's New prefers `botdee.vs.note.{id}` when that chrome key exists, so the checked-in patron line shows before a Functions deploy. CSS `.botdee-sv-version*` uses Site Chrome tokens (`--accent` `--text` `--muted` `--floqr-ink`). Chrome keys `botdee.vs.*` including `statusOperational` / `statusDegraded`. Frontend package overlay from `FLOQRNav.appVersion` when the payload omits it. `localVersionPayload` is offline fallback only (Functions not in that request → Degraded + packaged `gemini-3.6-flash`). **Ver / Version always call `executeBotSession`** even when durable threads are off, so Service status is the live Gemini-key probe. Durable-on uses `executeBotSession.smartViews`. Alias replies stay empty. Restore skips empty model turns (no miss copy). |
| Backend | `functions/botdee-version-smartview.js` `buildVersionSmartView` + `probeVersionService` + `buildGroundingSettings`. This request: Functions reachable + `s3.*` package stamp + Gemini key bound → `operational`; Functions + package, no Gemini key → `degraded`; else `unavailable`. `lastCheckAtIso` is always stamped. `model.configuredId` / `sessionModel` = `manifest.textModelId()` (same as `executeBotSession` / `FLOQR_GEMINI_TEXT_MODEL` / `gemini-3.6-flash`). `versionReply` does **not** call `describeForRole`. `persistModelTurn({allowEmpty})` skips empty card-only replies. Raw notes: bundled `functions/botdee-version-changelog.json` (`text` stays the engineer note). **What's New filter:** `functions/botdee-whats-new-catalog.js` `forVersionWhatsNew` (rules at request time — **no live Gemini**). A checked-in `whatsNewText` that is plain patron language and still classifies as BOT DEE/Gemini is what the card shows. Authoring Gemini pass: `scripts/catalog-botdee-whats-new.js --patron` uses `functions/botdee-patron-language.js` and the same `gemini-3.6-flash` model (`FLOQR_GEMINI_TEXT_MODEL`, `GEMINI_API_KEY` from env only). `scripts/check-botdee-patron-language.js` fails if shown What's New or the version-command help still contains internal tokens (unmount, headless, six-phase, night rail, identity-only, compact picker, chat dump, executeBotSession). Privileged diagnostics only when viewer role is `master` (inside the card, not a chat dump). **s3.3.090:** `privileged.grounding` lists catalog, Google Search tool off, AUTO tools, temperature 0.4, `geminiGroundingRole` patron, pending-ShoutOut skip, provider slots (`botdee-provider-slots`, all `mock_only`, no secret values), and `PROVIDER_GATES`. Technical Details opens for Master Admin. |
| Data | **No new Firestore docs.** Payload is request-scoped on the callable response. Changelog JSON is packaged public release notes (no patron PII, **no stored IP**). People `usercharacter_analysis` and Room `botDeeRoom` untouched. EU patron PII not in this path. |
| URL / contract | `botdee.html` satellite (`data-floqr-feature="botDee"`). Display boards never get `?v=`. Asset cache-bust `s3.3.057` on app scripts (`floqr-i18n.js`, `floqr-i18n-help.js`, `botdee-smartview.js`). |
| Security | Same `assertFeatureAccess(botDee)` as chat. Privileged block is omitted unless `resolveViewerRole` is `master`. Client cannot mint Master diagnostics. Catalog rules fail closed for unknown product notes. Gemini review cannot invent bullets or override hard excludes. |
| Observability | Manual Feature Tests `s3-3-034-version-card-only`, `botdee-whats-new-catalog`. |
| Help | `help-botdee-version-smartview`, `help-botdee-version-smartview-status`, `help-botdee-version-smartview-tabs`. BOT DEE intent `help-botdee-version-smartview`. |
| Deploy | Pages + Functions both needed so the empty alias reply, live probe, and model id match. Merge to `origin/main` then publish Pages + Functions from the `origin/main` archive (`[firebase-deploy] [firebase-deploy-botdee]`). |

---

## Room SMARTview + Mingl session invites (s3.3.033 / join s3.3.046 / Mingl invites s3.3.050 / invite chips s3.3.070 / schedule s3.3.071 / invite+notify fix s3.3.076 / chip ack s3.3.077 / Miami Search Place SMARTview s3.3.078 / joined group chat s3.3.079 / after-invite how-to s3.3.081)

**Purpose:** BOT DEE recognizes Room SMARTview intents and opens an inline **Room SMARTview** card. Official name is **Room SMARTview** (never “Mingl Room SmartView”). **s3.3.051:** Natural Cancun trip phrasing (Let’s plan our Cancun trip, Let’s plan a trip to Cancun, plan a Cancun trip, Cancun trip with friends) mounts the same card as **Open Room SMARTview Cancun Trip** — `authorizedTitle` Cancun Trip, travel tags, kit art (`bg-bali` + `st-flight`), mock Ad Travel partner / Fly to Cancun. Not live flight/hotel booking. Nightlife-only asks (VIP tables tonight) stay VIP, not a trip card. **s3.3.050:** Mingl-friends-only session (host plus 7 guests). Guests can invite. Invite tokens are SHA-256 only, bound to `targetUid`, Inbox `type: botDeeRoomInvite` (**Review BOT DEE invite**, not a ShoutOut CTA). Join is **not** a payment. Shared tab is a later opt-in + FloqR Stripe (`orderType: botDeeRoomTab`). **s3.3.070:** Invite chips say That’s you / Already in this session. **s3.3.071:** **Join Now** vs **Set a schedule**. Schedule is the only path that sets `smartNotification: 1` and paints Search SMARTnotification for host + invitees. Join Now stays `smartNotification: 0`. **s3.3.076:** `Invite lorna` (lowercase) is a Room SMARTview named invite — not People SMARTview and not VIP reserV. Scheduled rooms stay inviteable (`roomIsInviteable`); `scheduleRoom` / `startRoom` persist `joinedRoomId`; Search `listBotDeeRoomNotifications` is host-scoped (`smartNotification==1`) and does not wait on `FLOQRFeatureServices.canAccess` before load. Join Now from Search accepts `botdee.html?room=` without `t=`. **Miami Place SMARTview:** `Open a room smart card for reservations in Miami` is Room SMARTview (not VIP reserV). Miami is a `matchPlaces` city token, not leftover text that zeroed club scores. Room explicit turns still attach Place SMARTview when the utterance names a city; Room cards paint catalog tags (`miami` on `bg-miami`). Studio Place assignment tags merge with catalog city tags instead of replacing them. **s3.3.077:** Room SMARTview Invite chips persist invited state. Tap MsLorna / Lorna greys the chip with **Invite sent** (inline ack above the list + toast). `listBotDeeRoomFriends` returns `pendingUids` from `botDeeRoomInvites` status pending; `createInvite` is idempotent (`alreadySent`) so a second tap does not mint another token. Chat `Invite lorna` still uses `inviteNamedGuests` and treats pending as success. Tracker SMA-30. **s3.3.078:** A scheduled Miami-tagged room paints Search SMARTnotification with **Place SMARTview** cards (`bg-miami`, city pills, compact Place cards), not a Mingl Room template. `authorizedFromUtterance` canonicalizes `Open a room smart card for reservations in Miami` to title **Miami** (Cancun Trip and Paris Fashion Week stay special). `publicNotification` re-resolves tags / `placeCards` from the stored title so already-scheduled prompt titles still get Miami Place cards. Join Now stays `botdee.html?room=` (never `mingl-chat.html`). Tracker SMA-31. **s3.3.079:** Search Join Now (`botdee.html?room=`, never `mingl-chat.html`) **attaches** the existing room on `executeBotSession` (`attachSession`). Host without a pending invite is `alreadyMember`. Due scheduled rooms go live for a current member. `joinedRoomId` is not wiped when Search opens a new conversation if `room=` is present. The join ack is not a new setup card. `getBotDeeRoom` returns named `members` + member-visible `turns`; BOT DEE paints roster + shared transcript and polls. Search overlay lists member names and hides the past scheduled CTA when live. Tracker SMA-32. **s3.3.081:** In-card Join Now / Set a schedule / RSVP call `attachRoomSession` so the BOT DEE composer binds to that room (not a second private thread). Invite ack tells the host to type in this BOT DEE room and tells Lorna Inbox → Review BOT DEE invite or Search → Join Now. Search overlay copy is BOT DEE Room Invitation / Use BOT DEE to: (Join Now still `botdee.html?room=`, never `mingl-chat.html`). Already-open `startRoom` persists `joinedRoomId`. Successful Search / card join never replies `botdee.rs.notLiveNote` (“Group rooms are not live yet”); host Join Now starts the room even if a schedule is still pending, and a still-scheduled join uses `botdee.rs.joinedWaiting` plus Join Now on the card. **s3.3.061:** Headless VIP reserV / ShoutOut picks on the room are shareable. Members vote Yes/No. Anyone can be host; a candidate is elected at **60% of currently joined members** (`Math.ceil(n * 0.60)`). Host leave no longer ends the room when others remain. Hold it / pay stay host-only; Stripe still a BOT DEE pop-out. TTL (`ROOM_TTL_MS` 4h) starts at **live open**. Last-logout close is additive (every remaining member gone or presence older than 15 min). Beta gates: `botDee` on chat, `mingl` on invite/join/create/tab/schedule. Distinct from Version SMARTview and People SMARTview.

| Layer | Wiring |
|---|---|
| UI | Card in the BOT DEE bubble (`bot-dee-chat.js` → `FLOQRBotDeeSmartView.mount`). Invite picker is Mingl friends only (chips: That’s you / Already in this session). Participants cap 8, itinerary / tab / members (host **Remove** + **Nominate host**) / Invite / End / **Shared picks** (Yes/No + Make me host). Joined session shows named roster + shared transcript (`data-rs-roster` / `data-rs-transcript`). Guest VIP dock is read-only + vote; map pop-out does not post table picks. Setup row is **Join Now** or **Set a schedule** (datetime sheet). `?room=&t=` (legacy `?join=`) stripped after capture; Search Join waits for restore then `executeBotSession` with `roomId` (does not clear the join before send). Failed invite tokens do **not** post “I joined”. Satellite `FLOQRSessionShell` on `botdee.html`. |
| Client | `botdee-room-smartview.js` (UMD, byte-identical to Functions). Classifier `isCancunTripAsk` treats close Cancun trip phrasing as explicit setup (same as Open Room SMARTview). `authorizedFromUtterance` canonicalizes those to title **Cancun Trip**. Join ack `I joined this Room SMARTview` is command `join`, not setup. `extractNamedNeedles` accepts lowercase `Invite lorna` / `@handle`. `botdee-smartview.js` `renderRoomCard` / `bindRoomCard` / `bindComposerToRoom` / `renderCollabStrip` / `applyCollabToVipCard` (`startBotDeeRoom`, `scheduleBotDeeRoom`, `rescheduleBotDeeRoom`, `rsvpBotDeeRoomInvite`, `touchBotDeeRoomPresence`, `listBotDeeRoomFriends`, `createBotDeeRoomInvite`, `kickBotDeeRoomMember`, `optInBotDeeRoomTab`, `endBotDeeRoom`, `voteBotDeeRoomTransaction`, `nominateBotDeeRoomHost`, `voteBotDeeRoomHost`). In-card Join Now passes `conversationId` and calls `FLOQRBotDeeChat.attachRoomSession`. People SMARTview Invite (`data-sv-invite-uid`) calls `createBotDeeRoomInvite` against `__floqrActiveBotDeeRoomId`. Extra VIP screens stay `botdee-vip-popout.html` pop-outs, not `vip.html`. Invite chips pass `roomId`, mark `inviteState` `self` / `already_member` / `invited` / `invite`. Invited chips stay greyed with Invite sent (`sessionStorage` + server `pendingUids`). `data-rs-room` is stamped from `stored.joinedRoomId` on later cards. Chrome `botdee.rs.*` + `botdee.room.*`. Inbox `inboxLinkLabel` → Review BOT DEE invite. Search compact `smartvisuals-view.js` `renderNotification` attaches `sv-place-cards` from `payload.placeCards` / `resolvePlaceCard`. Overlay `renderRoom` uses the same Place cards. Pills use destination labels (Miami / Reservations) instead of falling back to Mingl Room when `placeIds` exist. Search `listBotDeeRoomNotifications` (`us-central1`, `refreshSearchNotifications` after feature load) + Join Now → `FLOQRNav` `botdee.html?room=` (never `mingl-chat.html`; `t=` optional for the host). Overlay lists member names from `publicNotification.participants` and hides Join at Scheduled Time when live. Shared Itinerary is night-out notes; Set a schedule is the room clock. |
| Backend | Classifier `functions/botdee-room-smartview.js` (`isCancunTripAsk` / nightlife veto; named invite without a room → setup). `publicNotification` (`botdee-session-core.js`) resolves SMARTvisuals + `destinationPlaceViews` / Studio `loadPlaceVisualOverride("venue")` so Search gets `backgroundId`, `tags`, `placeCards`. `roomSeed` persists `smartBackgroundId` / `smartTags` / `placeCards`. Live I/O `functions/botdee-session-store.js` + thin `botdee-room-live.js` (`joinRoom` = `attachSession`; `kickMember` / `resolveKickTarget`; `inviteNamedGuests`). `attachSession` accepts pending invite or treats host/member without a pending token as `alreadyMember`, starts a scheduled room that is not yet open (host Join Now = live now; guest before due stays waiting), persists `joinedRoomId` onto the Search conversation. `createInvite` uses `classifyInviteTarget` (`self` / `already_member`) before friend-gate — not `used`. `listBotDeeRoomFriends` returns decorated chips + `roomFull` + `pendingUids`. `createInvite` returns `alreadySent` when a pending invite already exists for that `targetUid`. `acceptInvite` reads room+invite **inside** the transaction (`admitMember`); scheduled accept records RSVP without burning TTL. Host block is checked on guest invites. Callables in `functions/botdee-session-functions.js` (`scheduleBotDeeRoom` / `startBotDeeRoom` / `rescheduleBotDeeRoom` / `touchBotDeeRoomPresence` / `listBotDeeRoomNotifications` / `rsvpBotDeeRoomInvite` / invite / kick / end / tab / `proposeBotDeeRoomTransaction` / `voteBotDeeRoomTransaction` / `nominateBotDeeRoomHost` / `voteBotDeeRoomHost`). `getBotDeeRoom` returns `members` + `turns` (member-visible, displayName, no email). `scheduleRoom` / `startRoom` call `persistActorRoom`. `listNotifications` queries `hostUid` + `smartNotification==1` (composite index) with a hostUid-only fallback, then invitee pending/accepted, and attaches `participants` plus Place visual fields. Votes / host election / propose use `mutateRoom` (same room-doc transaction) so concurrent Yes/No ballots cannot drop. Host election rebuilds the VIP dock (Hold it / party / map). Host VIP/ShoutOut drafts auto-propose onto `botDeeRooms.sharedTransaction`. Propose `{ok:false}` returns; Hold it reloads the room and tallies that snapshot (does not fall through to `createVipHold`). Hold it / I agree gated at 60% yes when 2+ members; guests cannot hold or pay. Sweeper `expireBotDeeRooms` every 15 min UTC (`ttl` + `last_logout`). Tab accept/void is assignee (or host void) only. `executeBotSession` keeps scheduled `joinedRoomId` (`roomIsInviteable`); does not clear it on conversation mismatch when `room=` matches; Room commands take priority over VIP; named invite recovers `latestInviteableHostRoom`. Checkout `createFloqrCheckoutSession` `botDeeRoomTab` as paying uid; `last4` on payer receipt only. |
| Data | `botDeeRooms` + `turns`/`events` (member-read). Fields: `status` scheduled\|open\|ended\|expired\|cancelled, `scheduledStartMs`, `scheduledTimeZone`, `liveOpenedAtMs`, `smartNotification` 0\|1, `smartBackgroundId`, `smartStencilId`, `smartTags`, `placeCards` (public Place SMARTview snapshots; no patron PII), `lastPresenceAtMs`, `closeReason`, `sharedTransaction`, `hostBallot` (**no checkout URL on the shared snapshot**). `botDeeRoomMembers` (`rsvp`, `lastPresenceAtMs`). `botDeeRoomInvites` (Functions-only, SHA-256). `botDeeRoomTabs` + `lines` (no card last4), `botDeeRoomAudit`, invite/turn throttles. Search list is callable-only — **no public notification collection**. **No IP.** Classification in `data-classification-core.js` job `botDeeSession`. |
| URL / contract | `botdee.html?room=<id>&t=<token>` (no `?v=`). Display boards never get `?v=`. |
| Security | `assertFeatureAccess(botDee)` + `mingl` on session callables and tab checkout. Token bound to `targetUid`; wrong account / expired / revoked / non-friend / **host block** / cap 8 / past schedule refuse. Search notifications invitee-scoped. Kicked uid removed from `memberUids` (cannot read events). Agent probes `actorRole: agent`. |
| Observability | Manual Feature Tests `s3-3-081-botdee-after-invite-join`, `s3-3-080-botdee-vip-aurelia-map`, `s3-3-079-botdee-joined-group-chat`, `s3-3-078-search-miami-place-smartview`, `s3-3-077-botdee-lorna-chip-ack`, `s3-3-076-botdee-invite-search-notify`, `s3-3-050-botdee-mingl-session-invite`, `s3-3-051-botdee-cancun-trip-natural`, `s3-3-068-botdee-invite-self-member`, `s3-3-071-botdee-room-schedule`, `s3-3-061-botdee-room-collab`, `s3-3-060-botdee-vip-session-popouts`, `s3-3-062-botdee-vip-popout-hold`. |
| Help | `help-botdee-room-smartview`, `-schedule`, `-invite`, `-join`, `-end`, `-tab`, `-who-pays`, `-kick`, `-share`, `-collab`, `help-botdee-room-elect-host`; `help-smartvisuals-notification`, `help-smartvisuals-room` (11 langs). |
| Deploy | Pages + Functions + Firestore indexes (`hostUid` + `smartNotification`; `botDeeRoomInvites` `roomId`+`status` already present). Tags: `s3.3.081-botdee-after-invite-join`, `s3.3.079-botdee-joined-group-chat`, `s3.3.078-search-miami-place-smartview`, prior `s3.3.077-botdee-lorna-chip-ack`, `s3.3.076-botdee-invite-notify`, `s3.3.071-botdee-room-schedule`. Don typed merge — ship from a clean `origin/main` archive with `[firebase-deploy] [firebase-deploy-botdee]`. |

---

## BOT DEE session pop-out (Room SMARTview + Place SMARTview)

**Purpose:** A Room SMARTview opened from the live BOT DEE turn fills the screen in-app. Place SMARTview, People SMARTview, and Version SMARTview stay inline in the thread and scroll with it. Tapping an inline Place SMARTview fills the screen with that same card. Close only returns to the inline thread. The pop-out is the same transcript, composer, and conversation id — not a second chat and not `window.open`.

| Layer | Wiring |
|---|---|
| UI | `#botDeeSessionPopout` on `botdee.html` (fixed, `100dvh`, safe areas). Top: the Room or Place card with its existing controls (Join Now, Invite, itinerary, place tabs, public-page links). The frame adds Close (`botdee.pop.close`) and nothing else. Set a schedule (`.botdee-sv-schedule-overlay`) and People / summary sheets (`.botdee-sv-overlay`) are `z-index: 100`, above the pop-out. Esc on Set a schedule closes that sheet and leaves the session open; Tab stays inside the sheet. Cards in the bottom transcript still open; only the card on the stage (`[data-session-popout-canvas]`) is skipped. Bottom: the live `#botDeeTranscript`, status, and `#botDeeChatForm`, labeled BOT DEE. Headless VIP reserV / ShoutOut docks move with the room stage and keep their own controls. |
| Client | `botdee-smartview.js` `openSessionPopout` / `closeSessionPopout` / `armRoomPopout`. `bot-dee-chat.js` arms the room pop-out only on a live reply that includes `kind: "botDeeRoom"` (history restore does not). Place cards stay inline until tap or **Open this place**. Esc or Close restores the moved nodes to the chat page. Same `conversationId` (`FLOQRBotDeeChat.getConversationId`). |
| Backend | None. Does not change `isVipExecutePrompt`, `tryHeadlessVip`, or the `executeBotSession` VIP branch. |
| Data | No new collection or field. No IP. The thread stays on `botDeeThreads`. |
| URL / contract | `botdee.html` (no `?v=` on this navigation). Display boards never get `?v=`. Package **s3.3.090** cache-busts `botdee-smartview.js` / `.css`, `bot-dee-chat.js`, and `floqr-i18n.js` (same id on every page that loads them, including `master-admin.html` and `patron-portal.html`). |
| Security | Same satellite session and `data-floqr-feature="botDee"`. Pop-out does not add a write path. |
| Help | `help-botdee-session-popout` (patron / serviceMember / venueAdmin / masterAdmin, 11 langs). |
| Deploy | Pages only when published. No Functions deploy for this chrome. |

---

## SMARTvisuals (stencils + backgrounds)

**s3.3.086 Studio:** `#svStudioPlaceAssign` lists saved Place SMARTview cards (click to edit). Published Review photos overlay the catalog id and appear in the SMARTbackground list. Opening a library asset keeps that SMARTbackground — it does not snap to a saved venue override (Bali on Milan Fashion Week). Same-place kit rows collapse when a photo overlay exists.

**Studio Place assign (city/kind only):** Assignment UI uses `placeSmartView:{placeId}` from the library asset (`placeId` or `backgroundPlaceId`) plus kind overrides `restaurant` / `hotel` / `event` / `travel` only — **no** generic `placeSmartView:venue` and **no** demo club (Aurelia) in **Preview in Place SMARTview**. Studio previews call `resolvePlaceCard` with form stencil/background/tags; patron venue club cards stay on Club / BOT DEE flows, not the Studio library preview.

**Purpose:** Shared FLOQR visual service for **SMARTnotification**, **Room SMARTview**, and later SMARTviews. Packaged **SMARTstencils** (26) and **SMARTbackgrounds** (34) are original illustrations — not photographs and not official destination marks. Resolver is deterministic; Gemini is **off** on card view. Ads are a reserved labeled slot; **AdSense is never loaded**. Not a Features & Services Search tile (layers on `mingl` + `botDee`). Official spellings: SMARTvisuals, SMARTstencils, SMARTbackgrounds, SMARTview, SMARTpreview, SMARTnotification.

**Verified (not the kit proposal):** published source of truth is git-backed `smartvisuals/registry.json` + `smartvisuals/catalog.json`. Firestore holds unpublished drafts, authorized overrides, a title-hash selection cache (no titles stored), ad policy, and audit. Live Mingl-friends rooms exist on `botdee.html` (`ROOMS_LIVE=true`). Search SMARTnotification is **host + invitee** via `listBotDeeRoomNotifications` when a room was **scheduled** (`smartNotification: 1`) — the host sees their own scheduled card without `?smartvisualInvite=cancun`. Studio **Preview in Search SMARTnotification** keeps `?smartvisualInvite=cancun` (`demo: true`, synthetic Damon). Unsigned Search without that query does **not** fabricate a Damon invite. **s3.3.072:** compact Search card matches the original phone layout (header + thumbnail with TRAVEL/PLANNING + title/blurb + time/participants + View Invitation / Not Now). Cancun art is tropical lagoon + plane (`bg-bali`), not a temple/house. Labeled Ad stays on Room SMARTview, not the compact Search card. Join Now rooms never paint Search. Mock Ad fill is `resolver.selectAd` + `getSmartVisualAdPolicy`; AdSense is never loaded. **s3.3.076:** Search boot does not fail-closed on `FLOQRFeatureServices.canAccess` before load; callables use `us-central1`. Miami-tagged Place SMARTview is not dropped when Room SMARTview handles the turn; leftover `room`/`smart`/`card` tokens no longer zero Miami club scores; Studio assignment tags merge with catalog city tags. **s3.3.078:** Search SMARTnotification for a Miami-tagged scheduled room uses Place SMARTview cards (`bg-miami`) matching the compact Cancun hierarchy (View Invitation / Not Now, no Ad). The Room overlay Join Now stays `botdee.html?room=`. Already-scheduled rooms whose title is still the chat prompt are rewritten at `listBotDeeRoomNotifications` time.

| Layer | Wiring |
|---|---|
| UI | Search `#smartvisualNotificationHost` on `index.html` (compact Mingl Room Invitation). Room overlay `#smartvisualRoomHost`. BOT DEE Room SMARTview scenic hero from `authorizedTitle` / `authorizedDescription` on the request-scoped payload (current utterance only), plus catalog tag chips (`miami` on `bg-miami`). **Place SMARTview** (venue / restaurant / hotel / event / travel / …) is the compact BOT DEE club card — name, 2-line blurb, ratings, public-page CTA, 28px chrome, 28px SMARTstencil, tag chips; SMARTbackground CSS, no photo well. Distinct from People / Room / Features SMARTview. A named city on an explicit Room SMARTview turn still attaches Place SMARTview (Miami is a city token, not leftover filter text). Master Admin tab `#smartvisualStudio` (Library / Create / Tagging / Review / Diagnostics / Ads): **Review / Publish** select a queued draft → Asset detail shows that file → **Publish** (visible after select and on each queued row; SOS2FA + reason, not hidden solely because SOS2FA is locked). **Preview in Place SMARTview** + **Save Place SMARTview assignment** (SMARTstencil + SMARTbackground + tags). Library and Tagging filter by tag. Features SMARTview compact cards show catalog `category` tags and a tag filter (not Room SMARTvisuals). |
| Client | `smartvisuals-resolver.js` (UMD, byte-identical to Functions) including `selectAd` / `adPolicy` / `resolvePlaceCard`. `smartvisuals-view.js` / `.css` — `ensureCatalog()` fetches `./smartvisuals/catalog.json` on every page that loads the module (Search and `botdee.html`), not only when `#smartvisualNotificationHost` exists. Compact Search `renderNotification` is side-by-side thumbnail + copy (no Ad) plus compact **Place SMARTview** cards (`sv-place-cards`) when the room names a catalog city. Room SMARTview banner + BOT DEE `renderAdSlot` keep the labeled mock Ad. Signed-in Search calls `listBotDeeRoomNotifications` and mounts the first real payload (`demo: false`). Join Now → `FLOQRNav.pageUrl("./botdee.html", {room, t})` (never `mingl-chat.html`; no `?v=`). Place cards: `botdee-smartview.js` `renderPlaceCard` + `botdee-smartview.css` `.botdee-sv-place`. `botdee.html` also preloads the catalog. `smartvisuals-studio.js` / `.css` Review reads `smartVisualDrafts.svgXml` via `<img src="data:image/svg+xml">` or raster `imageBase64` as a data URL. Create/Edit **Art upload** accepts SVG + JPEG/PNG/WebP (stencils SVG-only). Draft submit (`publishSmartVisualDraft`), Review **Publish** (`approveSmartVisualDraft`), Place SMARTview assignment (`assignPlaceVisual` → stencil + background + tags), and Studio `classifySmartVisual` go through `studioCallable`: `FLOQRSOS2FA.getSessionId("entityManagement")` (same as Features Mgmt / Entity Management), `getIdToken(true)`, then `sos2faSessionId`. Live s3.3.064 called a non-existent `sessionId()`, so Save always sent an empty session even after SOS2FA unlock. A valid session is reused — no new code request. `#smartvisualStudio` is SOS2FA-gated. Ads tab previews mock fill. |
| Backend | `classifySmartVisual`, `publishSmartVisualDraft` (SOS2FA + `FLOQRReasonPrompt` ≥8 + `sanitizeSmartVisualUpload`; SVG persists `svgXml` + `svgChecksumSha256`; JPEG/PNG/WebP SMARTbackgrounds persist `imageBase64` + `imageChecksumSha256` + `contentType`; queues `approvalStatus: review`), `approveSmartVisualDraft` (SOS2FA + reason; sets `approvalStatus: published`, `catalogAssetId` e.g. Miami → `bg-miami`; writes `smartVisualPublished/{catalogAssetId}` so Place SMARTview can stamp the uploaded file; git SVG remains fallback), `setSmartVisualOverride` (`roomKey` `placeSmartView:{kind}` plus `placeSmartView:{placeId}` when the SMARTbackground has a catalog placeId; generic venue assignment does not clobber a city-matched `bg-miami`), `getSmartVisualAdPolicy` (extends packaged `resolver.adPolicy()`: `adsEnabled: false`, `adsenseApproved: false`, `mockFill: true`, `emptyWhen` private-chat / prompt-injection). Empty `sos2faSessionId` → `permission-denied` “Entity Management requires a valid SOS2FA session…” (not a WebP reject). `clubSmartView` stamps `floqrPublicData.smartBackgroundId` / `smartStencilId` / `smartTags` from `resolvePlaceCard` then Firestore override (`loadPlaceVisualOverride`). `functions/smartvisuals-svg-sanitize.js`. Gemini `geminiAllowed() === false`. |
| Data | Published: `smartvisuals/{stencils,backgrounds}/*.svg`, `registry.json`, `catalog.json`. Firestore Functions-write: `smartVisualDrafts` (sanitized `svgXml` or raster `imageBase64`; leftover `license` optional, not required on submit; `publishedAtMs` / `publishedByEmail` / `catalogAssetId` after Review Publish), `smartVisualPublished` (overlay keyed by `bg-miami` etc.; Master Admin read; patrons never read — Functions stamp `smartBackgroundUrl`), `smartVisualOverrides` (`backgroundId`, `stencilId`, `tags[]`; `placeSmartView:miami` vs generic `placeSmartView:venue`; no IP), `smartVisualSelections` (hash → IDs), `smartVisualAdPolicy`, `smartVisualAuditLogs`. Classification rows in `data-classification-core.js`. No stored client IP. Private BOT DEE chat `sourceKind: private-chat` → `publicNotification: false`. |
| Headless SMARTview | Public `botdee-smartview-headless.html` (`data-floqr-public`). `?mode=headless&q=` paints compact Place/info cards from authorized text via `botdee-smartview-headless.js` `cardsFromAuthorizedText` → `FLOQRBotDeeSmartView.mount` (`renderPlaceCard`). Optional `?tag=` filters the compact card by assigned SMARTview tags. `?mode=interactive` shows a paste box (same cards, still no `executeBotSession`). SPAAVS sample sentence / `ENTITY_RULES` / Load SPAAVS sample removed — that path no longer mints Product SPAAVS, Travel Mobility Hub, Product Autonomous docking equipment, or Vehicle Robotaxi fleet. Generic authorized text still yields one fallback compact card (stamped SMARTbackground / SMARTstencil / tags from the resolver). Not Search, not `features-smartview.html`. Gemini off. No Firestore write. Xibo `display.html` / `display2.html` unchanged (no `?v=`). |
| URL / contract | Demo Search: `./?start=search&smartvisualInvite=cancun`. Headless cards: `./botdee-smartview-headless.html?mode=headless&q=` (`?tag=` optional). Display boards never get `?v=`. Package stamp `s3.3.072`. |
| Security | Default-deny unpublished assets. Prompt-injection / remote URLs in titles → `prompt-injection-ignored` + neutral art. Override of draft IDs rejected. Studio publish needs Master Admin SOS2FA. Raster drafts magic-byte gated (JPEG/PNG/WebP); stencils cannot be raster. Rules: drafts/published/overrides/audit/adPolicy Master Admin read, write false; selections none. |
| Observability | Manual Feature Tests `s3-3-078-search-miami-place-smartview`, `s3-3-072-search-smartnotification-match`, `s3-3-038-smartvisuals-search-notification`, `s3-3-038-smartvisuals-studio`, `s3-3-064-smartvisuals-studio-upload`, `s3-3-065-smartvisuals-studio-sos2fa`, `s3-3-063-place-smartview-compact`, `s3-3-063-headless-smartview`, `s3-3-064-headless-smartview-no-spaavs`, `s3-3-066-place-smartview-stencil-tags`, `s3-3-067-smartvisuals-studio-review-publish`. Diagnostics package checks. |
| Help | `help-smartvisuals-notification`, `help-smartvisuals-room` (patron, 11 langs), `help-smartvisuals-studio` (masterAdmin), `help-smartvisuals-create` (Create/Edit `?`, upload types, 11 langs), `help-smartvisuals-place-assign` (Studio Place assignment `?`, masterAdmin). BOT DEE intents on those ids. |
| Deploy | Pages from `origin/main` after Don says merge. Functions `[firebase-deploy] [firebase-deploy-smartvisuals]` (`approveSmartVisualDraft` + existing Studio callables). No AdSense. |

Resume: `@smartvisuals$` / `$smartvisuals$`. Rule: `.cursor/rules/design-notes-smartvisuals.mdc`. Architecture: `docs/FLOQR-TECHNICAL-BIBLE.md` §2.3.

---

## VIP / Table reservations + Hail a Waitress (planned)

**Purpose:** Map-based VIP/table booking with VCC pricing/staffing; patron hail/chat to assigned waitress with shareable service refs.

### Pilot floor plans (assets received 2026-08-04)

Stored under `assets/table-maps/`:

| Venue map | File | Tables / sections (seed cutouts) |
|---|---|---|
| **Decades** | `decades-floor-plan.png` | **C1–C11**. Sections: Top VIP (C1–C5); Main floor (C6–C9, C6 by DJ); Bottom VIP (C10–C11). Landmarks: Bar, DJ Booth, Stairs, Emergency Exit |
| **Lima Twist DC** | `lima-twist-table-map.png` | Series cutouts: **200s** (209→201), **100s** (106→101), **500s** circular (503→501), **300s** U-booth (307–301), **400s** (403→401), **BAR1/BAR2** (service landmarks, not bookable by default) |

VCC editor will place hotspots on these JPEGs (full plan + section crops); zoom/pan on patron + admin views.

### Locked product calls (2026-08-04)

| Topic | Decision |
|---|---|
| Club cancel after pay | **Stripe auto-refund** on cancel (no manual Stripe console step for the happy path) |
| Friend with shared ref | **Join table party** is granted from the **original table reservation** (booker shares ref). Friend gets party access / chat as designed — **waitress does not accept** the join |
| Outside club hours | **Hard closed** for waitress hail/chat. Offer fallback: **text on-duty or assigned venue CSR** only |
| Hours source of truth | Club hours must be **structured and correct** in VCC/onboarding (`hoursStructured` / profile hours) — hail gating uses venue timezone + those hours |

### Surfaces (to build)

| Layer | Wiring |
|---|---|
| UI (VCC) | Table map upload, section cutouts, prices, staff↔section, reservation Approve / Cancel+auto-refund |
| UI (patron) | Zoomable floor/section views; reserve+pay; **Hail a Waitress** → Existing purchased (auto-ref) \| New service; share ref (Mingl / SMS / WhatsApp / email) |
| Backend | Reservation callables; cancel → Stripe refund; hours gate; party-join via ref (no waitress accept) |
| Data | Table maps/sections/reservations; section→waitress/CSR; activity `referenceNumber` on receipt + inbox |
| Hours | Require structured club hours before enabling live hail during “open” |
| Help / BOT DEE | “VIP table”, “hail waitress”, “table reservation”, “join table party” |

### Test methodology (abbrev.)

1. Pay → pending; Approve → active + ref on receipt.  
2. Cancel → **automatic Stripe refund** + notify; chat closed.  
3. Share ref → friend **Join table party** without waitress accept.  
4. Outside hours → hard block + CSR/on-duty text option; fix hours in VCC and retest open window.  
5. Existing hail auto-attaches ref; New-service hail allowed without prior VIP purchase.

**Manual QA hub (layouts, scheduling, today’s ship):** `feature-tests-v29-09-122.html` on the feature branch — deep links for Shôko Scheduling, birthday layouts, supRstar timer, display IP-or-token, BOT DEE cues.

When adding a section, use this skeleton:

```markdown
## Feature name

**Purpose:** …

| Layer | Wiring |
|---|---|
| UI | … |
| Client | … |
| Backend | … |
| Data | … |
| URL / contract | … |
| Observability | … |
| Help | … |
```

---

## Features Mgmt (`featuresServices` group)

| | |
|---|---|
| **NIC tab** | Parent **Features Mgmt** (`master.featuresServices`); sub-tabs: **Release Control** (`featuresReleaseControl`), **Beta & Testing** (`featuresBetaTesting`), **Audit Trail** (`featuresAuditTrail`) |
| **Release Control** | Feature list with one **Stage** each (Off, Test, Beta, Production) + **Test → live** promotion; loads flags only |
| **Beta & Testing** | Search beside Find patron; select radio; Note + Invite; active/pending lists. Packaged Mingl default is Off; **live `featureServices/mingl` wins** (Master Admin using Mingl as beta means Enable Feature 1 + Enable Beta 1 — checkboxes are not disabled). **Find patron (s3.3.049):** `findBetaPatron` (SOS2FA Master Admin) uses Auth `getUserByEmail` then `users.email` / `floqrHandle` equality — no 120-doc scan. Returns uid/email/handle + active-tester flag; no IP stored; no new collection (`users` / `betaTesters` already classified). Client falls back to `users.where(email ==)` if the callable is not deployed yet. **Tester Save:** `setBetaTesterFeatures` rejects “Nothing changed” **before** the audit-head transaction; UI does not await Audit Trail after Save (that N+1 `users/{uid}` read was the “took forever” hang). |
| **Save busy (s3.3.047)** | `floqr-save-busy.js` greys Save on click and sets **Command received…** when a callable/Firestore write starts. Loaded after `floqr-nav.js`. |
| **Features SMARTview (s3.3.056 / Production s3.3.059)** | Eight products: **BOT-DEE, Mingl, ShoutOut, RydR, floqCast, VIP reserV, Si-nema, Si-tube** (exact display names; not Room SMARTview, not Version SMARTview, not FloqR cards). Git catalog `features-smartview/catalog.json` (+ Functions copy) is Pages truth. Core `features-smartview-core.js` is byte-identical with `functions/features-smartview-core.js`. Satellite `features-smartview.html` (`FLOQRSessionShell`). Patron badges: **Production** (`IsFeatureEnabled=1`, `IsTestFeature=0`; ShoutOut packaged default), **Testing**, **Beta**, **In development**. Coming Soon is In development only. Live `featureServices` flags preferred. BOT DEE retrieval via `isFeaturesSmartViewPrompt` + `buildSmartView` (citations to `features-smartview.html?feature=`; never treats a plan as shipped). Editorial SOS2FA callables `getFeaturesSmartViewCatalog` / `approveFeaturesSmartViewCopy` / `rollbackFeaturesSmartViewCopy`. Firestore `featuresSmartviewApprovals` / `Drafts` / `AuditLogs` Functions-write. Ingest `scripts/ingest-features-smartview.js` (local `gh`; cache gitignored). Every feature `statusVerified: false`; What's New empty; Si-tube `presentInRepo: false`. Help `help-features-smartview` / `-status` / `-botdee`. |
| **Audit Trail** | Hash-chained activity log + Verify integrity; loads audit only |
| **Legacy deep link** | `#featuresServices` → `#featuresReleaseControl` |
| **Agent audit** | Scripted/agent denials log `actorEmail`/`actorRole` = `agent` (`isAgentClient`) |
| **Standing rule** | `.cursor/rules/feature-data-classification-security.mdc` — classify + harden rules on every feature (like translation) |
| **Load perf** | Sub-tabs lazy-load; Master Admin sign-in no longer scans 1000 users; Network Dashboard loads on demand. **s3.3.010:** sign-in also defers Diagnostics / AI crawl / duplicates / commerce / templates / recs until panel open. **s3.3.013:** those panels paint from `masterAdminRollups/current` (5-min schedule + Refresh rollup); full live scans only on Run/Refresh. |
| **Beta invite consent (s3.1.56 / clean UI s3.1.70)** | `beta-invite.html` + `beta-invite-app.js` — scrollable FloqR Beta Test & Prerelease Agreement; Booking Disclaimer body in `?` (`help-beta-booking-disclaimer`); invite intro in title `?` (`help-beta-tester`); no green “FLOQR Beta” eyebrow / “Signed in…” status. Required `checks.betaAgreement` + `checks.bookingDisclaimer`; success card after join. Server: `acceptBetaInvite` stores `consent` (`BETA_AGREEMENT` v2 — reverse-payments / non-refundable). Profile card via `global-profile-status.js`. |
| **Profile menu fail-closed** | Search `#userDropdown` + `global-profile-status` mint feature links hidden; `FLOQRFeatureServices.applyFeatureLinks` reveals only granted Live/Beta. CSS: `.user-dropdown … .hidden` / `[hidden]` must beat `display:block!important` (also injected in `ensureLinkStyles`). |
| **Profile card close (s3.2.61)** | In-card `.profile-menu-link` / `data-patron-menu` click closes the open card before navigate. `showPage` / `pageshow` / `popstate` / sign-out also close. Toggle refuses empty slim box until menu content is rendered (`menuReady` / `userDropdownHasContent`). |
| **Inbox Recipient autocomplete** | Compose uses `#composeRecipientSearch` only — results appear after 2+ typed characters; empty query never dumps the directory. One Club Admin row (not one per support mailbox). |
| **Inbox-first + New Message FAB (s3.1.58)** | `loadPortal` renders `messages` + `inboxNotifications` before shoutout history / directory scans. Compose sheet `#portalCompose` stays hidden until floating `#inboxNewMessageFab`. Recipient directory: CSR + Club Admin seed first, then `FLOQRPeople.listSafe("contacts")`; Club Admin email local-parts searchable (not displayed). Profile-menu counts skip soft-deleted inbox rows. Follow Service: `listSafe("services")` + token haystack (handle/club/genre) + loading status. Help: `help-floqr-inbox-rules`. |
| **Inbox paint gate (s3.1.59)** | `loadAndRenderInbox(user)` starts immediately after profile bootstrap — **before** `renderTemplateVariantSettings` / BartR / AI prefs (those awaits left Inbox on Loading while menu already showed 5/10). Fast path = `recipientUid` queries (same as profile menu) + 12s timeout; email-scoped rows enrich without blocking first paint. |
| **Read badge nowrap (s3.1.60)** | `.message-envelope-head span` — `white-space:nowrap; flex-shrink:0` so Read/Unread pills do not wrap mid-word next to long subjects on mobile. |
| **Beta invite email handoff (s3.1.61–62)** | Email/private browsers have no Firebase session — landing no longer sticks on Restoring/Checking. `ensureAuth()` initializes Firebase before `auth()`; stashes invite `t` in `FLOQR_BETA_INVITE_TOKEN`; **Sign in to accept this invite** → home OTP with `returnTo` keeping `t`. `createBetaInvite` Inbox `link` is absolute Pages URL. |
| **Profile card on satellites (s3.1.63)** | `global-profile-status.js` calls `initializeApp` before `onAuthStateChanged` so beta-invite (and other satellites) show photo/initials when signed in — not a stuck `?` pill. |
| **Active beta testers table (s3.1.63)** | Master Admin → Features Mgmt → Beta & Testing — compact `.beta-testers-table` (tester + feature columns + Save/Revoke), ≤3 visual lines per user. |
| **BOT DEE Search tile (s3.1.64)** | `#intentSearchBtnCard` uses `.shoutout-icon-card` / black `.botdee-icon-face`, reuses Search `.category-botdee-mark` + `floqr-tiles-transparent.png`, white BOT DEE word beside mark. |
| **Search icon tiles** | `#categoryPage .search-icon-row` order: **ShoutOut → BOT DEE → VIP reserV → Settings → floqCast** (BOT DEE key `botDee`). Chrome photo faces via `data-floqr-chrome-icon` + `FLOQRChromeScheme.ICON_PACK`. Mobile/tablet: 3 across; PC: one line. Display2 idle logo: `images/chrome/floqcast-nightlife.jpg` (`display-app.js` `FLOQCAST_LOGO`). |
| **Search BOT DEE box (s3.2.18)** | No speech bubble. Input placeholder (`cat.botdeePlaceholder`) = “Search for Clubs, Lounge, Events, etc.” (localized). |
| **floqCast board (s3.1.78)** | Always `display2.html?location=` + `suprstrLive/{id}__secondary`. Callables force `displayBoard: secondary`. Display 1 must not load `display-floqcast.js`. |
| **floqCast idle 64×48 (s3.1.108)** | Idle mark ~+30% (`36vh` / `60vw` vs base `28vh`/`46vw`) when `data-is-64x48=1` / `led-64x48`. `renderFloqCastIdleScreen` stamps format flags. Hello copy (`#displayMain.floqcast-idle-copy`) uses `margin-top:auto` so AWAITING / GO LIVE / idle note sit under the larger icon. Short-viewport media query must keep the 36vh/60vw scale (not shrink to 64×32 idle). |
| **Feature landing headers (s3.1.77)** | Site architecture: Back → FloqR logo → feature hero icon **under** FloqR → title + `?` (VIP pattern). floqCast uses `floqcast-hero-icon.svg` (not `suprstr-logo.png`, not side-by-side with FloqR). Venue pick = search + cards. Rule: `.cursor/rules/design-notes-feature-landing-pages.mdc`. |
| **floqCast venue picker (s3.1.88)** | `floqcast-search.js` + `floqr-geo-search.js` — empty = nearest 4; typeahead = club/event name match (same geo stack as Search ShoutOut listings). Deep link `?location=` preselects (Search Select → floqCast). |
| **Search venue Select (s3.1.89)** | `floqr-venue-actions.js` registry + `patron-app.js` `activateListingVenue`. Intent from query → CTA label + route. See “Venue Select routing” below. |

## Venue Select routing (scalable feature CTAs)

**Bug fixed (s3.1.89):** Natural Search “Floqcast to Aurelia” showed **Select** and always called `selectLocationForShoutOut` → template composer. Wrong when the query names another product.

**Pattern (add features without new if/else in the grid):**

1. Register one row in `floqr-venue-actions.js` `ACTIONS`: `id`, `featureKey`, `patterns` / `strip`, `ctaKey`, `buildUrl(locationId)` or `mode: "shoutout"`.
2. Listing reads `FLOQRVenueActions.resolve({query, listingType})` for label + click.
3. Satellite accepts `?location=` (floqCast / VIP already) and still runs `FLOQRFeatureServices` / session shell / callables.
4. Mirror patterns in `intent-search.js` `PRODUCT_INTENTS` for BOT DEE carpets (keep in sync when adding a product).
5. Tests: `functions/floqr-venue-actions.test.js` — intent → URL, gate deny → fallback, index script order.

**Security (Bible §8.3 / §11):** Query string and CTA are **UX only**. Authorization stays on: feature flags (`searchVisible` / `guardPage`), Firebase Auth + satellite session shell, Firestore rules, money/live callables. Never grant floqCast/VIP from a crafted `?location=` alone.

**Default:** No product cue → Select still starts ShoutOut (historical primary LED product). Explicit `listingType=shoutout` → “Throw ShoutOut Here”.
| **VIP catalog (s3.1.66)** | `vip-app.js` `vipCandidateIds` — only PLAN_BY_ID + `getVipBetaVenues` + static `featureGates.vipReservations===true` (never all ~590 `SHOUTOUT_CLUB_LOCATIONS`). `showApp` clears Restoring / unhides `#vipApp` before `loadSubscribedVenues`. |
| **Beta pill (s3.1.68)** | `.shoutout-icon-card.feature-beta::after` (same yellow pill as `.category-card`) — BOT DEE/floqCast/VIP tiles are shoutout-icon-card, not category-card.
| **Package** | s3.1.80 |

## Beta invite landing (`beta-invite.html`)

| Layer | Wiring |
|---|---|
| Surface | Inbox `type: betaInvite` → absolute `https://…/beta-invite.html?t=…` (account-bound, 7-day expiry); body also includes the URL for email clients |
| UX | Session shell; signed-out → Sign in CTA (not stuck Restoring); clean header (title + `?` only); Agreement scroll; Booking section title + `?` (disclaimer body in popout); two mandatory unchecked checkboxes; **I Agree and join beta** disabled until both; Decline; success acknowledgement card |
| Client | `beta-invite-app.js` stashes/restores `t`, wires `FLOQRSessionShell.loginHref()` returnTo, passes `{token, checks}` to `acceptBetaInvite`; `unlockAgreementUi` clears status (no Signed-in line) |
| Server | `functions/feature-services-functions.js` `createBetaInvite` / `respondToInvite` — absolute invite URL; refuses without both checks; stamps `agreementDocId` / `agreementVersion` / `agreementSha256` (canonical v2 FloqR, reverse-payments refund) |
| Data | `betaInvites/{hash}` + `betaTesters/{uid}.consent` |
| Help / BOT DEE | `help-beta-tester`, `help-beta-booking-disclaimer`; phrases: beta agreement, booking disclaimer, sign in to accept this invite |
| Link reuse | `betaInvites.isBetaLinkused` `0|1` — set `1` on successful accept (terms + subscribe); `evaluateInvite` denies reuse with clear “link already used” error |

## VIP reserV (`vipReservations`) — Phase 2

| Piece | Where |
|---|---|
| **Brand** | VIP reserV (never translate) |
| **Feature key** | `vipReservations` in `functions/feature-services-core.js` + `floqr-feature-services.js` — default `IsFeatureEnabled=0`, `IsTestFeature=1`, route `./vip.html?from=search` |
| **Search tile** | `index.html` `#vipReservBtnCard` `data-feature-key="vipReservations"` |
| **Patron page** | `vip.html` + `vip-app.js` + `vip.css` + `vip-floor-viewer.js` + `floqr-feature-landing.js` — VIP chrome icon hero (**no FloqR**). Title `?` (`help-vip-book-table`); Choose a venue `?` (`help-vip-choose-venue`); GPS nearest 4 + VIP fact cards; no green Signed-in status. Table tap opens centered pop-out (`#info` + `#vipTablePopoutBackdrop`). Inventory `isReserved` `0|1` on `vipInventory`. **Workflow:** venue search → floor map + night → hold → `vip-terms.html` → Stripe deposit → `vip.html?vipPaid=1` |
| **Terms page** | `vip-terms.html` + `vip-terms-app.js` — satellite session shell; hold via `sessionStorage` `FLOQR_VIP_HOLD` + `?holdId=`; single required `checks.terms` (server `expandConsentChecks` fills refund/noShow/age21/minimumSpend; marketing optional) |
| **Mobile map** | `vip-floor-viewer.css` ≤600px — selected table `#info` in document flow **below** the map (not fixed bottom sheet). Desktop sticky side panel unchanged |
| **Profile menu** | `global-profile-status.js` `featureLink("vipReservations", …, "VIP reserV")` — same Features & Services gate as Search tile |
| **VCC tab** | Club Admin `panelFloqCast` label forced to **floqCast** (never legacy `supRstar`) |
| **Door** | `vip-door.html` + `vip-door-app.js` (satellite session shell) — list, check-in, no-show |
| **My Profile** | Feature & Orders → Guest List & reserV (`?tab=guest-list-reserv` / legacy `?tab=reservations`) — list + Show pass |
| **Search + landing icon** | Chrome pack via `data-floqr-chrome-icon="vipReserv"` → `images/chrome/vip-nightlife.jpg` / `vip-traditional.jpg` (`FLOQRChromeScheme`). Landing `vip.html` / `vip-terms.html` hero same pack; hydrate `isSiteChrome` from profile in `vip-app.js`. Legacy SVG (`vip-reserv-icon.svg` / `vip-reserv-mark.svg`) retired from Search/landing. |
| **Floor plans** | Static `vip-plans/` (`decades.json`, `lima-twist.json`, `aurelia.json`, `shoko-barcelona.json`) + `functions/vip-beta-catalog.js`. Aurelia 2D published (`aurelia-floor-map.svg` bookable seats neutralized — no baked Available/Booked); 3D walk-through at `reports/vip-aurelia-demo/` (Explore 3D CTA on `vip.html`). **Shôko Barcelona** (`shoko-barcelona-spain`): NYE'27 map + pricing. Rebuild: `plan-svg.mjs` `neutralBookable: true` for Pages background art |
| **Night-scoped prices** | `vip-beta-catalog` / plan JSON `nightPricing[YYYY-MM-DD].sections[sectionId]` → `computePartyAmounts(..., {nightOverride})`. `extraNights` merge into `getVipAvailability` bookable nights (NYE beyond rolling horizon). Checkout uses `hold.amounts.currency` (EUR for Shôko). **Shôko:** standard (regular) minimum = NYE list ÷ 4; regular deposit = 25% of standard; NYE minimum = flyer list; NYE deposit = 50% of NYE list. |
| **POS (future)** | Research/design only: `reports/vip-pos-integrations.md` — top 4 Toast, Square, SpotOn, Clover; Generic CSV/manual fallback. Not built. |
| **Product chrome** | Same pink/cyan body + glass cards as ShoutOut — `styles.css` + scoped `vip-floor-viewer.css` (never global `:root`/`body` flat black). Rule: `.cursor/rules/design-notes-product-chrome.mdc` |
| **Session** | `floqr-session-shell.js` after `firebase-config.js` on `vip.html` / `vip-terms.html` / `vip-door.html`. Do not await a full clubLocations scan before clearing Restoring (see s3.1.66 `vipCandidateIds`). |
| **Callables** | `functions/vip-functions.js` — `getVipBetaVenues`, `getVipAvailability`, `createVipHold`, `releaseVipHold`, `recordVipConsent` (single Terms check + expand), `getMyVipReservations`, `getVipReservationPass`, `listVipReservations`, `checkInVipReservation`, `markVipNoShow`, `getVipClubSettings`, `saveVipClubSettings` (deposit + `refundPolicy`), `setVipSectionBlocked`, `confirmVipReservationWithoutDeposit`, `adminConfirmVipReservation`, `cancelVipReservation` (clears `isBooked`; FloqMedia/Club Stripe `refunds.create` by policy). Checkout: `createFloqrCheckoutSession` `orderType: "vipReservation"` (`holdId` + `consentId`). Fulfillment confirms reservation + `deliverServiceReceipt` Inbox |
| **Paid-before-booked** | Club `clubLocations.vipSettings.depositRequired` (default on when depositCents &gt; 0). Hold → `status:held` + `isReserved:0` only. Floor map `booked` / `isReserved:1` only after Stripe `fulfillVipReservationOrder` (paymentConfirmed=1), or `confirmVipReservationWithoutDeposit` when deposit not required, or Club Admin `adminConfirmVipReservation` with `paymentRecorded` when deposit required, or Club POS confirm (`confirmVipReservationForClubPos`). |
| **Payment collectors (VIP-B-01)** | `clubPos` (preferred for live Toast/SpotOn), `clubStripe`, `floqrStripe`, `manualCsv`. **Club Stripe** is ready when `stripeConnectAccounts` for the club binding has `transfersReady` (Club Admin → Stripe onboarding), not a typed `acct_` on `clubLocations`. **Aurelia demo (`temp-democlub-1`)** defaults to `floqrStripe` (FloqMedia Stripe). Setup help: BOT DEE `help-vip-floqr-stripe-aurelia`. Catalog: `functions/vip-payments-core.js`. Callables: `getVipPaymentCatalog`, `getVipPaymentSettings`, `saveVipPaymentSettings`, `beginVipPosConnect`, `confirmVipPosConnected`, `disconnectVipPos`, `confirmVipReservationForClubPos`, `exportVipReservationsCsv`, `listVipBillingStatements`, `setVipPosProviderEnabled`, `seedVipPosProviders`. |
| **POS providers** | Toast / SpotOn (open tab ★) / Square / Clover / Generic — sandbox flags: Toast, SpotOn, Square, Clover. Live OAuth/webhook adapters activate when partner credentials are deployed; Connect workflow + connection codes ship now. |
| **Club Admin** | `admin.html` → **Feature Mgmt** → **VIP reserV** (`#panelVipReserv`) — collector picker, POS connect (sandbox/live), CSV export, billing list, deposit policy, nights, check-in / cancel / block / walk-in. Help: `help-vip-club-admin`, `help-vip-deposit-settings`, `help-vip-payment-collector`. |
| **Club Admin Feature Mgmt (s3.1.84)** | Parent tab **Feature Mgmt** nests **ShoutOut** (sub: Queue Mgmt → `#panelQueue`, Display Mgmt → `#panelDisplaySecurity`, Template Mgmt → `#panelTemplateBackgrounds`), **FloqCAST** (`#panelFloqCast`, key `floqCast`), **VIP reserV**. Deep links `?tab=` / `#panel*` still activate nested parents. Dashboard Pending ShoutOuts / Pending FloqCAST link those queues when count > 1 (s3.3.017). |
| **Master Admin** | Features Mgmt → VIP reserV Payments (`#featuresVipPayments`) — enable providers, seed catalog, network billing statements. |
| **Per-table Firestore status** | `clubLocations/{clubLocationId}/vipNights/{night}/tables/{tableNumber}` — doc id = printed table number. Fields: `isBooked` (`"1"` / `"0"`), `isBookedYes` (`"yes"` / `"no"`), `status`, `reservationId`. **Booking-status control:** `getVipAvailability` marks a section booked only when `isBooked==="1"` (not legacy `vipInventory.isReserved` alone). Set to booked only after payment completes (Stripe fulfill, no-deposit confirm, Club POS confirm, admin walk-in with payment recorded). Cancel always clears `isBooked` to `"0"`. Rules: public read, Functions-only write. Classified as `clubLocations/vipNights`. |
| **Hold TTL + free table** | Hold datapoints: `vipHolds.expiresAtMs`, `vipInventory.status=held` + `expiresAtMs` (30 min via `HOLD_MS`). **Not booked** while held (`isReserved:0`, `isBooked:"0"`). `expireVipHolds` scheduled every 5 min frees inventory; `getVipAvailability` lazy-expires stale held rows. Client hold banner countdown clears UI at expiry. |
| **Open nights calendar** | Night picker uses `clubLocations.hoursStructured` + `hoursExceptions` (same datapoints as Club Public Profile / Guest List). `getVipAvailability` returns `bookableNights`; `createVipHold` rejects closed nights. Client also filters via `FLOQRVenueCalendar` when structured hours are on the venue row. |
| **Hold UX** | After successful hold, table popout closes and `#vipHoldBanner` (Continue to Terms) scrolls into view; hold errors surface in the popout. |
| **Cancel + refund (s3.1.83)** | Club Admin → VIP reserV Cancel. Always frees inventory + clears `isBooked`. FloqMedia Stripe / Club Stripe: optional Stripe refund (`processRefund`, default on) using `vipSettings.refundPolicy` — club cancel mode `full` (default) / `policy` (hours windows) / `none`. Club POS / CSV: table freed; POS void stays on Toast/SpotOn. UI: refund-on-cancel checkbox + policy hours. |
| **Data** | `vipInventory` (legacy night×section lock), `vipHolds`, `vipActiveHolds`, `vipConsents`, `vipReservations`, `clubLocations.vipSettings`, `clubLocations/.../vipNights/.../tables`, `vipPosConnections`, `vipPosProviders`, `vipPosStatements` (Functions-write) |
| **VIP-B-24** | `receipt-delivery.js` SMS via `sendTwilioMessagesApi`; `secret-redaction.js` protects `FLOQR-…` / `VR-…` invoice numbers |
| **Help / BOT DEE** | `help-vip-book-table`, `help-vip-floor-map`, `help-vip-terms-consent`, `help-vip-door-pass`, `help-vip-door-ops`, `help-vip-receipt-sms-redaction-fixes`; intent `vip-reserv` |
| **Gate** | Master Admin → Features & Services → seed/enable `vipReservations`; beta testers need grant. Venue opt-in: `clubLocations.featureGates.vipReservations` (default **false** in `feature-gates.js` **and** `functions/feature-gate-functions.js`). Entity Management → Save Venue Feature Gates. **s3.2.71 fix:** server `DEFAULT_VENUE_GATES` must include `vipReservations` + `passes` or ticks are stripped on save; refuse saves on merged duplicate club ids (e.g. `shoko-barcelona-beach-club-spain` → use `shoko-barcelona-spain`). Beta seeds: Decades, Lima Twist, Aurelia (`temp-democlub-1`), Shôko Barcelona (`shoko-barcelona-spain`) |
| **Shôko NYE'27 event** | `shared-data.js` event `shoko-nye-2027` (2026-12-31) + flyer `images/events/shoko-barcelona-nye-2027.png`; VIP night prices only for that date |
| **Not yet** | Promoter path, counsel Live Terms, Model B invoicing |
| **Design notes** | `.cursor/rules/design-notes-vip-reservations.mdc`, `.cursor/rules/design-notes-product-chrome.mdc`, `.cursor/rules/design-notes-aurelia-scene-standard.mdc` |
| **Owner decisions** | `reports/vip-owner-decision-sheet.md` |
| **Package** | s3.1.80 |

## Feature & Orders (patron portal)

| Piece | Where |
|---|---|
| **Tab** | `patron-portal.html` `#portalFeatureOrders` — renamed from Paid Services & Orders |
| **Nested** | Status (default), Guest List & reserV, My ShoutOuts (Saved/Pending/Completed/Archive/Templates), My FloqCasts, My Invoices |
| **JS** | `patron-portal-app.js` `showFeatureOrdersPane`, `renderFeatureOrdersStatus`, deep links `tab=feature-orders\|shoutouts\|guest-list-reserv\|invoices` |
| **i18n** | `nav.featureOrders`, `nav.guestListReserv`, `portal.fo.*`, `portal.savedShoutouts*` — all supported langs |

## Search category icon row (spots)

Visible order on Search (`index.html` `.search-icon-row`): **1 ShoutOut** · **2 Mingl** · **3 BOT DEE** · **4 VIP reserV** · **5 Settings** · **6 floqCast** · **7 Si-nema**. `#minglBtnCard` (`data-feature-key="mingl"`, chrome `data-floqr-chrome-icon="mingl"`) stays `hidden` until Features & Services `searchVisible` / `linkState` (test = granted beta tester or Master Admin). **s3.3.052:** test tiles **and** profile avatar / My Profile `data-floqr-feature-link="mingl"` links no longer AND the legacy `platformSettings/patronFeatureGates` kill switch — that uniquely hid Mingl while VIP/Si-nema (empty `patronGate`) showed. Search + `applyFeatureLinks` share `featureLinkAllowed`. Search reads `betaTesters/{signed-in uid}` only; a Mingl tick on a duplicate Lorna Auth account does not unhide the tile or profile Mingl Chat link for the other uid. BartR / RydR stay text cards after the icon row. Mingl face: v3 clean vector `images/chrome/mingl-svg/logos/mingl-color-master.svg` → transparent PNGs + `mingl-*.jpg` chrome tiles (`scripts/build-mingl-v3-logo.py`). Colorless SVG kit remains in `images/chrome/mingl-svg/` for compact / FloqMedia lockups. Resume `@mingl-icon$`.

## Mingl Chat / Gist Site chrome

| Piece | Where |
|---|---|
| **Surfaces** | `mingl-chat.html` (standalone chats), `mingl-gist.html` (stories). Feature key `mingl`. Satellite shell (`FLOQRSessionShell`). |
| **Chrome** | Same contract as BOT DEE / receipts: early-paint `html[data-floqr-chrome]` from `localStorage floqr.isSiteChrome`, then `floqr-chrome-scheme.js` + `floqr-chrome-audit.js`. Hero uses `data-floqr-chrome-icon="mingl"` + `floqr-page-title` (Appearance h2 size). Title **Mingl Chat** is a protected brand (never translated). |
| **Client** | `mingl-chat-app.js` / `mingl-gist-app.js` `hydrateSiteChrome` → `hydrateFromProfile(users/{uid})` after sign-in; `applyDocument` when signed out. Compose / bubbles / menus use `--hot` `--accent` `--floqr-ink` `--line` (`styles.css` + overlay `mingl-chat-chrome.css`). Gist **story viewer** stays a dark overlay. |
| **Data** | Reads existing `users.isSiteChrome` / `uiChrome` only. No new collection. No stored IP. |
| **Diagnostics** | Manual Feature Test `s3-3-046-mingl-chat-site-chrome`. |

## Mingl messaging, phase 1 (s3.7.012, ADR 0066)

| What | Wiring |
|---|---|
| Feature | `minglMessaging`, off by default; in test only Master Admin and granted beta testers |
| Rules: codes, countries, prompts, reports | `functions/mingl-messaging-core.js` |
| Ringl Codes | `ringlHome`, `changeRinglCode`, `findRingl`, `saveRingl`, `sendDirectRingl`, `answerDirectRingl`. Link: `mingl-chat.html?ringl=<code>`; waiting requests: `?ringls=1` |
| Translation and BOT DEE in a chat | `setMinglHelper({roomId, helper: "translate" or "botDee", on})` writes `chatRooms.{helper}.{yes, sinceMs}`; clients can't write those fields. `translateMinglMessages`, `askMinglBotDee`. `chatRooms.readLangs` tells each phone when to offer translation |
| Reports | `reportMinglMessage`; Master Admin → Features → Mingl Reports: `master-mingl-reports.js`, `listMinglReports`, `resolveMinglReport` |
| Screens | `mingl-messaging.js`, `mingl-messaging.css`, hooked into `mingl-chat-app.js`; `floqr-age-gate.js` |
| Emoji skin tone | `floqr-emoji-tone.js` (`FLOQREmoji`), loaded before `floqr-nav.js`; saved in `users.languageSettings.emojiSkinTone` |
| Export and deletion | `functions/mingl-privacy.js`, called by `privacy-dsar-functions.js` and `account-unifier` |

Deploy tag `[firebase-deploy-mingl-messaging]`. Tests: `functions/mingl-messaging.test.js`, `rules-tests/firestore-mingl-chat.test.js`.

## FLOQR Beta (s3.7.014, ADR 0068)
| Step | Wiring |
|---|---|
| Feature | `betaSite`, off by default. Not in the feature list: one line above it in Release Control, on the live site only. Applies to beta testers and Master Admins only, even if set live. No icon of its own |
| Home page and menus | `FLOQRFeatureServices.betaHref`: icons and links with the Beta label → `beta.html?back=<page>` (beta site), which starts the sign-in, or goes straight to the page when signed in |
| Code | `beta.html` (live) → `issueBetaSiteCode` → back to `beta.html` (beta site) |
| Sign-in | `betaSiteSignIn` (beta) → `betaSiteExchange` (live, server to server) → `betaTesters` copy + custom token with `floqrBeta` |
| Strip on beta pages | `floqr-nav.js` loads `floqr-beta-site.js`; asks the live list again after 12 hours |
| Daily | `sweepBetaSite` (beta only) ends old sessions and erases after 30 days |

Deploy tag for the live half: `[firebase-deploy-beta-site]`. Tests: `functions/beta-site.test.js`.

## Data access requests, access flags and the Test stage (s3.7.015, ADR 0069)
| What | Wiring |
|---|---|
| Feature | `dataAccess`, off by default, stage Test |
| Ask, list, open, check | Master Admin → Security → Data access requests: `master-data-access.js` → `createDataAccessRequest`, `listDataAccessRequests`, `openDataAccess`, `checkDataAccess` |
| Answer, stop | My Profile → My Privacy: `floqr-data-access.js` → `myDataAccessRequests`, `answerDataAccessRequest`, `stopDataAccess` |
| Rules and words | `functions/data-access-core.js` (pure), `functions/data-access-text.js` (11 languages) |
| Message | `functions/notice-sender.js`: `CHOSEN`, or `FLOQR_NOTICE_EMAIL` and `FLOQR_NOTICE_SMS` |
| Flags | `accessFlags`, `mayOpen` in `functions/data-classification-core.js`; `functions/access-flags.json`; `scripts/check-access-flags.js` in CI. After changing the register run it with `--write` |
| Older Master Admin screens (s3.7.016) | `floqr-admin-screens.js` (`FLOQRAdminScreens.rows`, `summary`, `find`) → `adminScreenList`, `adminFindPerson`; fields in `functions/admin-screens-core.js`; `masterReadsPatronData()` in `firestore.rules`. A new screen that shows patron records must use it |
| Test stage | `IsTestOnly` in `featureServices`; `featureState` returns `testOnly`; `FLOQRFeatureServices.betaHref` opens the test version |

Deploy tag `[firebase-deploy-data-access]`. Tests: `functions/data-access.test.js`, `functions/admin-screens.test.js`, `rules-tests/firestore-data-access-switch.test.js`.

## Private Mingl chats (s3.7.013, ADR 0067)

| What | Wiring |
|---|---|
| Feature | `minglPrivate`, off by default; also needs `minglMessaging` |
| Encryption library | `mingl-private-mls.js` (`FLOQRMls`), built from `scripts/mingl-private-mls/` with `npm ci && node build.mjs`. Don't edit the built file |
| Locking and opening | `mingl-private-core.js` (`FLOQRMinglPrivateCore`), no page or Firebase code in it |
| Page part | `mingl-private.js` (`FLOQRMinglPrivate`): keys in IndexedDB, Chat settings → Private, backup, devices, safety numbers. Used by `mingl-chat-app.js` and `mingl-messaging.js` |
| Server | `functions/mingl-private-core.js`, `functions/mingl-private-functions.js`: 13 callables named `minglPrivate…` |
| Turning private | The first `minglPrivateCommit` sets `chatRooms.private.sinceMs`, once both people have a device. From then on `firestore.rules` refuses a readable message in that chat |
| Other pages | `patron-portal-app.js` sends a private chat to `mingl-chat.html?room=` |
| Export and deletion | `__minglPrivateHelpers.exportPrivate` / `erasePrivate`, called by `privacy-dsar-functions.js` and `account-unifier-functions.js` |

Same deploy tag. Tests: `functions/mingl-private.test.js`, `rules-tests/firestore-mingl-chat.test.js`, `rules-tests/storage-mingl.test.js`.

## Mingl calls (s3.7.018, ADR 0070)

| What | Wiring |
|---|---|
| Feature | `minglCalls`, off by default; also needs `minglMessaging` and `minglPrivate` |
| Page part | `mingl-calls.js` (`FLOQRMinglCalls`), `mingl-calls.css`: call buttons in the chat header and New Ringl, ring and call screens. Used by `mingl-chat-app.js` and `mingl-messaging.js` |
| Call library | `mingl-calls-livekit.js` and `mingl-calls-livekit-worker.js`: `livekit-client` 2.26.3 as published, loaded only when a call starts. Don't edit them |
| Key | `FLOQRMinglPrivate.callKey(roomId, callId)`, from the chat's group (MLS exporter). It never leaves the phone |
| Server | `functions/mingl-calls-core.js`, `functions/mingl-calls-functions.js`: `startMinglCall`, `answerMinglCall`, `minglCallAlive`, `endMinglCall` |
| Secret | `LIVEKIT_ENV`: the three lines LiveKit's page offers to copy (`LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`). Without a real one, a call answers "Calls are not set up here yet". The secret must exist before a deploy |
| Export and deletion | `__minglCallHelpers.exportCalls` / `eraseCalls`, called by `privacy-dsar-functions.js` and `account-unifier-functions.js` |

Same deploy tag as Mingl messaging. Tests: `functions/mingl-calls.test.js`, `rules-tests/firestore-mingl-calls.test.js`.

## Chrome icon drafts (nightlife / traditional review)

| Piece | Where |
|---|---|
| **Rule / recipe** | `.cursor/rules/icon-chrome-build.mdc` (always) — type, ring layers, sizes, FIX PROMPT |
| **Builder** | `scripts/build-chrome-icons.py` — modular: ring once → graphic layers → type under/over → assemble |
| **Saved layers** | `images/chrome/layers/` — `ring-nightlife.png`, `floqcast-graphic.png`, `djbot-graphic.png`, `vip-graphic.png` (no type; reuse when only type moves) |
| **Review UI** | `icon-review-v4-chrome-compare.html`, `icon-review-square-green-halo.html`, `icon-review-mingl-chrome.html` |
| **FloqCAST** | Image 2 / V4 full mark: `images/chrome/floqcast-nightlife.jpg` (+ traditional / traditional-green). White/Black Search uses `floqcast-whiteblack.png`: **Image-2 geometry** on white (full-width FloqCAST via `place_floqcast_q_kiss`, ring `R=490`, dark ink + Tiffany T + tip halo) — same proportions as Nightlife chrome, WB palette only. Review SVGs: `images/review/floqcast-icon-{nightlife,traditional,whiteblack}.svg`. Search: `data-floqr-chrome-icon="floqCast"` → ICON_PACK (`ICON_V` s3.2.50). Display2 idle: `FLOQCAST_LOGO` → nightlife JPG (no `?v=`). |
| **BOT DEE** | `build_botdee_only()` / `--botdee-only` → `botdee-nightlife.jpg` / `-traditional.jpg` / `-whiteblack.jpg`; Search tile `data-floqr-chrome-icon="botDee"` (`ICON_V` s3.2.13). Centered headphones bot ×1.30 (no turntable / signal tray); stacked thin-border `BOT` (white) / `DEE` (tiffany) ≈ ShoutOut type size. Legacy `streetbot-*` + `floqbot-*` still written. |
| **djBOT** | `images/chrome/floqbot-nightlife.png` + `-spin.gif`; trad `floqbot-traditional*.png` (mirrors BOT DEE face) |
| **VIP reserVIP** | `images/chrome/vip-nightlife.jpg` / `vip-traditional.jpg`; actual `images/review/actual-icons/vip-reserv-actual.png` |
| **Mingl Search chrome (s3.3.042)** | Owner pack `Mingl_Cursor_Logo_White_Teal_Purple_v3` → clean vector `images/chrome/mingl-svg/logos/mingl-color-master.svg` (white glossy people, teal/purple trim, no orbit / no outer square) + `mingl-chrome-monochrome.svg` (`currentColor`). PNG 128/256/512/1024 in `mingl-svg/exports/`. Search tiles `images/chrome/mingl-*.jpg` composite that transparent mark onto Site Chrome squares (`scripts/build-mingl-v3-logo.py`; `build-mingl-chrome-icons.py` delegates). Brand keeps white/teal/purple on dark chromes; White/Black inverts. **Mingl™** is outlined Noto Sans Display Bold Italic: **Min** white, **gl** teal. `ICON_PACK.mingl` (`ICON_V` s3.3.042). `#minglBtnCard` stays hidden until Features & Services. Same CSS inset as peer tiles. Colorless compact kit unchanged (SMARTview). |
| **Layers** | bg → under-ring letters → ring → over-ring letters (Fl/d/reser+V under; T/IP over) |
| **Type** | NotoSansDisplay-Bold, shear 0.286, ×1.10 height; tiffany `(0,212,254)` accents |
| **Placement** | 2D search (left+top); reject any ink with max radial `> R-2`; tips target `R-10` |

## Baller metal cards (`ballersAlert` + Amex twin) — s3.2.91 / s3.2.101

Resume `@baller$`. Design notes: `.cursor/rules/design-notes-baller-cards.mdc`. Package: `reports/baller-cards/express-package/`.

| Piece | Where |
|---|---|
| **Catalog** | `shared-data.js` — public **`ballersAlert` only** ($100) in `SHOUTOUT_STANDARD_TEMPLATE_IDS`; private `ballersAlertAmex` (`masterAdminOnly`, Aurelia). **`blackCard` / `blackCardAmex` removed** (s3.2.101). Flags `ballerCard`, `ballerAlert`, `ballerBrand`, `requiresFacePhoto`, `textProfileId:'ballerCard'`; company `maxSubCharacters:18` (UPPERCASE) |
| **Art** | Package PNG `ballers-express-business.png` → `images/baller/ballers-alert-{2x1,4x3}.png` (+ `-amex-` twin) via `scripts/build-baller-card-photos.py`. Chip SVG/PNG: `images/baller/baller-emv-chip.svg` |
| **Composer** | `#ballerCardFields`: name or @handle + optional company (preset `WE'RE OUTSIDE LLC`, max 18, always UPPERCASE). Alert: single **Upload photo** → library/files or **Camera — face guide** (oval); no duplicate Take photo button. Immediate local + LED preview (`processBallerFaceSelection`), then Storage + Gemini mask on select; cancel keeps prior. File input uses `.baller-file-input-host`. Placement sliders `#ballerFaceScale` / `#ballerFacePosY` |
| **Display** | `placeBallerFaceSlot` + face oval; chip overlay above face (`z-index:5`); card layers `scale(0.935)` so flashing red halo sits in the black margin; `border-radius:2.9%/4.7%` clips residual silhouette fringe; name/company `top:64%` (64×48: `60%`), type `mainSize×0.92×1.5×1.1` vh (+10%); face slot `background:transparent`; metallic gold emboss; empty company hidden |
| **Checkout** | `functions/commerce-functions.js` `BALLER_CARD_PRICE_CENTS` + Amex requires `isServerAdminAuth` + Aurelia; `ballerCard` text caps (sub 25) |
| **Rules** | `firestore.rules` free-create excludes all four ids; `geminiApiAccessLogs` Master Admin / FloqR Admin read |
| **AI** | `functions/gemini-portrait-mask.js` (default `gemini-3.8-flash`, override `FLOQR_GEMINI_SEGMENTATION_MODEL` → full-frame alpha PNG / polygon) + `aiEnhanceShoutOutMedia` `baller-portrait-mask` (alias `baller-face-medallion` / `removeBallerPortraitBackground`). Client `destination-in` composite; original immutable |
| **Gemini audit** | `functions/gemini-api-access-log.js` → `geminiApiAccessLogs` + `appLogs` category `gemini` (success/failure + `failureReason`, failures `severity:"critical"`, 30-day). Hourly `checkGeminiApiAccessFailures` → inbox. Master Admin Application Logging → Gemini API Access card |
| **Critical log tab flash** | Standard: `floqr-critical-log-blink.js` (`FLOQRCriticalLogBlink`). Any registered critical failure flashes its subtab + parent group (same `.is-blink` / `criticalLogTabBlink` as Security). Sources: `securitySystemMessages`, `displayLoadErrors`, `geminiApiAccess`. Gemini: live failure watch + **Acknowledge critical failures** (session watermark). Resume `@critical-log-blink$` |
| **Help** | `help-black-card`, `help-ballers-alert`; intents `black-card`, `ballers-alert` |
| **Tests** | `functions/baller-card-template.test.js`, `functions/gemini-portrait-mask.test.js`, `functions/gemini-api-access-log.test.js` |

## Classic Halloween (`classicHalloween`) — seasonal ShoutOut template

Live package **s3.2.71**. Resume `@halloween$`.

| Piece | Where |
|---|---|
| **Design notes** | `.cursor/rules/design-notes-classic-halloween.mdc` |
| **Catalog** | `shared-data.js` `SHOUTOUT_TEMPLATES.classicHalloween` (`scope:'Shared'`, `seasonal`, `allowEmoji`, `halloweenFinale`, `Is96x48/Is64x48/Is64x32 = 1`, `priceCents:1500`) + `SHOUTOUT_STANDARD_TEMPLATE_IDS`. Packaged only — no Firestore `templates` doc needed |
| **Composer** | `patron-app.js` Seasonal section (`template.seasonalSection`), seasonal kept on `restrictTemplatesToLocationSet` venues, `isEmojiClassicBoardTemplate` (uppercase + grapheme caps, no HTML `maxlength`). `admin-app.js` `fitAdminEmojiText` for admin board writes |
| **Display** | `display-app.js` `syncHalloweenFinale` / `stopHalloweenFinale` on `FLOQRFrameLoop.cycle("halloween-finale")` (3 board phases + 1 finale phase × 6 s; no template timer); emoji branch `glyphSlice(cleanDisplayText(...))`. `display.css` `.classic-halloween` + `.halloween-finale` + reduced-motion block. Art `images/halloween/classic-halloween-2x1.svg` (96×48, 64×32) / `-4x3.svg` (64×48) |
| **Checkout** | `functions/commerce-functions.js` `CLASSIC_HALLOWEEN_PRICE_CENTS = 1500` in `normalizeCheckoutPayload` + `describeOrder` (server price wins); classic board text caps via `CLASSIC_BOARD_TEMPLATE_IDS` |
| **Rules** | `firestore.rules` `validFreePatronShoutoutCreate` refuses `template == 'classicHalloween'` (no free direct create of the paid template) |
| **Help** | `help-classic-halloween` (patron) in `botdee-help-repository.js`, `scripts/_help-en.json`, `floqr-i18n-help.js` (10 langs); BOT DEE intent `classic-halloween` in `intent-search.js`; regenerated `functions/botdee-content-classes.json` + `functions/bot-dee-search-catalog.json` |
| **Diagnostics** | Manual Feature Test `s3-2-71-classic-halloween`; package install checks `s3.2.71` |
| **Tests / QA** | `functions/classic-halloween-template.test.js`; visual QA `node reports/classic-halloween/halloween-qa.mjs` → `reports/classic-halloween/*.png` + `qa-results.json` |

## Features SMARTview (s3.3.056)

Product-discovery catalog. **Not** Room SMARTview / SMARTvisuals and **not** BOT DEE Version SMARTview. Resume from kit `internal/FLOQR_Features_SMARTview_Cursor_Package/`. **Do not merge or deploy until Don approves.**

| Layer | Wiring |
|---|---|
| Surfaces | Catalog page `features-smartview.html` (`data-floqr-public`, not Search). Mounts immediately; `FLOQRSessionShell.bind({ autoRedirect: false })` may restore a session for live `featureServices` flags but does not send visitors to Search. Close dismisses the product detail overlay (desktop + phone). Inline bind still calls `firebase.initializeApp(firebaseConfig)` when `firebase.apps.length` is 0. Master Admin → Features Mgmt → BOT DEE → SMARTviews → Show Features SMARTview. BOT DEE chat card via `botdee-smartview.js` `mountPayload`. |
| Products | Exact display names: BOT-DEE, Mingl, ShoutOut, RydR, floqCast, VIP reserV, Si-nema, Si-tube. Views: Overview, What's New, Feature Journey, All Features, Coming Soon, Past/Retired. Compact card + detail sheet. Try only when `statusVerified` + released/beta + availability + `canAccess`. |
| Client | `features-smartview-core.js`, `floqr-features-smartview.js` / `.css`, catalog `features-smartview/catalog.json`. Cache-bust `?v=s3.3.060` on `features-smartview.html` scripts. Empty `data-fsv-feature=""` does not fall back to `?feature=`. Host `.card` strips `backdrop-filter` so the overlay is not trapped. Nav links have no hardcoded `?v=`. Live `featureServices` flags via `FLOQRFeatureServices.ensureLoaded` preferred over packaged defaults. Evidence-backed Before / Now copy stays visible without `publicCopyApproved`. What's New still requires editorial approval. |
| Backend | `functions/features-smartview-functions.js` (`getFeaturesSmartViewCatalog`, `approveFeaturesSmartViewCopy`, `rollbackFeaturesSmartViewCopy`). SOS2FA via `assertAdmin`. Catalog copy `functions/features-smartview/catalog.json` must stay byte-identical. |
| Data | Git catalog is public Pages truth. Firestore `featuresSmartviewApprovals` / `featuresSmartviewDrafts` / `featuresSmartviewAuditLogs` — Master Admin read, Functions write. Classification in `data-classification-core.js`. Ingest cache gitignored. |
| BOT DEE | `isFeaturesSmartViewPrompt` wins over Version for product-scoped “what changed in Mingl”. Bare `Ver` stays Version. Room / Cancun / throw ShoutOut / hold VIP stay other cards. Citations are catalog pages, never private PR URLs. Chat prefetches `features-smartview/catalog.json` into `__FLOQR_FEATURES_SMARTVIEW_CATALOG` so local (durable-off) Features prompts never build against `{products:[],features:[]}`. BOT DEE cards scope to that retrieve’s product ids and render **raw catalog rows** for those products (tabs filter in the UI). They do not show the six-product switcher and do not bind to a What’s New slice. Compact **Read changes** honors `data-fsv-view-jump`. Apostrophes strip in `normalizePrompt` so “What's new in Mingl” still matches. |
| Help | `help-features-smartview`, `help-features-smartview-status`, `help-features-smartview-botdee` |
| Tests | `functions/features-smartview.test.js`, i18n coverage, Manual Feature Test `s3-3-056-features-smartview` |
| Status this PR | Patron badges: **Production** (IsFeatureEnabled=1 and IsTestFeature=0; badge **Production** / Prod), **Testing** (both 1), **Beta** (IsTestFeature=1 only), **In development** (Enable Feature off). ShoutOut packaged `{1,0}` is Production. Coming Soon is In development only. Feature Journey and All Features filter by those badges, not catalog `lifecycle`. Live Firestore `featureServices` flags win when loaded; packaged defaults otherwise. Catalog-wide BOT DEE replies never invent a FLOQR platform status. Dates stay Not verified — do not invent a release date. Every record `statusVerified: false`, `releaseDateVerified: false`, `publicCopyApproved: false`. What's New empty. Eight products including RydR and floqCast (brand spelling **floqCast**). Packaged rydr/floqCast/mingl `{0,1}` → Beta. Si-tube not in repo. SAMPLE_CATALOG.json unverified. |

---

## BOT DEE Voice (beta, `botDeeVoice`) — Gemini Live mic toggle

**Purpose:** Talk to BOT DEE. A small mic **Enable** toggle (β badge) beside Send on `botdee.html` turns on Gemini Live. Live is the ears and mouth only. Every real request goes through Live's `ask_botdee` tool → `FLOQRBotDeeChat.askFromVoice` → `executeBotSession`, so voice uses the same gates, intent parser, privilege guard, SMARTviews, rooms and durable thread as typing.

| Layer | Wiring |
|---|---|
| Gate | Features & Services key `botDeeVoice` (catalog `functions/feature-services-core.js` + mirror `floqr-feature-services.js`, `buttonIds: []`, no Search tile). Default `IsFeatureEnabled 0 / IsTestFeature 1`. Master Admin → Features Mgmt → Release Control: set Enable Feature = 1 (Beta stays 1), then tick **Voice** per beta tester. Mic shows only when `linkState("botDeeVoice", {surface:"page"}).show` **and** `canAccess("botDee")`, plus browser support (getUserMedia, AudioWorklet, WebSocket). Server re-checks both keys in `startBotDeeVoice`. |
| UI | `#botDeeVoiceBtn` in `#botDeeChatForm` (moves with the composer into the Room / Place / Room SMARTreservation pop-out). `aria-pressed`, `.is-on`, `.is-busy` pulse, `.is-beta` badge. Status line `#botDeeChatStatus` shows Starting voice… / Listening… / Listening in this room — start with “BOT DEE”. / a live caption of what was heard. Chrome `botdee.voice.*` (9 keys, 11 langs). |
| Client | `botdee-voice.js` (`FLOQRBotDeeVoice`): `startBotDeeVoice` → raw WebSocket to Gemini `BidiGenerateContentConstrained` with `access_token` = the one-use token and the server-built `setup`; seeds the last 12 thread turns (`clientContent`, `turnComplete:false`); mic via `botdee-voice-worklet.js` (16 kHz PCM16, ~100 ms frames, echoCancellation + noiseSuppression + autoGainControl); plays 24 kHz PCM; `serverContent.interrupted` flushes playback (barge-in); `toolCall` → `askFromVoice` → `toolResponse` with `scheduling: WHEN_IDLE`; `toolCallCancellation` ids are dropped; `sessionResumptionUpdate` handle + `goAway` → reconnect with a fresh token (max 3 tries). Off after 300 s without speech (BOT DEE idle). Private ↔ room mode switch restarts the Live session. `pagehide` stops; a hidden tab sends `audioStreamEnd`. |
| Room / reservation mode | `mode = "room"` when `FLOQRBotDeeChat.getGroupRoomId()` is set or `FLOQRBotDeeSmartView.sessionPopoutOpen()`. The Live persona then answers **only when addressed by name** (“BOT DEE, …”), ignores other voices, lyrics and announcements; VAD start LOW / end LOW / 800 ms silence. Voice never books, holds, pays, invites, kicks or votes: those stay on-screen buttons (Hold it, I agree, Stripe pop-out). Each member's mic is their own; rooms have no shared audio stream. |
| Chat hook | `bot-dee-chat.js` `sendMessage(raw, {source:"voice"})` returns `{reply}`; voice turns send `inputChannel: "voice"` and do not steal composer focus. Exports `askFromVoice`, `getGroupRoomId`. |
| Backend | `functions/botdee-voice-functions.js`: `startBotDeeVoice` (us-central1, secret `GEMINI_API_KEY`; Auth + `botDee` + `botDeeVoice`; throttle 30 tokens / 10 min / uid; opens or resumes `voiceSessionId`; `ai.authTokens.create` with `uses: 1`, 30 min expiry, 60 s to connect, `liveConnectConstraints` + `lockAdditionalFields: []`) and `endBotDeeVoice` (status ended + counts). Pure helpers `functions/botdee-voice-core.js`. `executeBotSession` passes `channel: "voice"` to `persistUserTurn` → event row `channel: "voice"`. Env: `FLOQR_GEMINI_LIVE_MODEL` (default `gemini-3.8-live`), `FLOQR_GEMINI_LIVE_API_VERSION` (default `v1alpha`, what `@google/genai` ^2.31 uses for ephemeral tokens). |
| Data | `botDeeVoiceSessions/{voiceSessionId}` (uid, mode, model, status, token count, 2 h expiry, end reason + counts). `botDeeVoiceThrottle/{uid}`. Both Functions-only in `firestore.rules` and classified in `data-classification-core.js`. No audio, no transcript in these docs, no IP. Spoken requests land in `botDeeThreads` exactly like typed ones. |
| Tests | `functions/botdee-voice.test.js` (catalog gate, persona and room rules, wire setup, ids, throttle, spoken text, Live URL, PCM decode, wiring). |
| Deploy | Functions (`startBotDeeVoice`, `endBotDeeVoice`, `executeBotSession`) + Firestore rules + Pages. Then Master Admin enables `botDeeVoice` and grants testers. |
| Pending | Help entry `help-botdee-voice` (11 langs) and a Diagnostics manual test; latency and cost logging; a hold-to-talk option if room mode proves noisy in venues. |

## BOT DEE Face (beta, `botDeeFace`) — Anam talking avatar over BOT DEE Voice

**Purpose:** Give BOT DEE Voice a lip-synced face (the owner's consented likeness). Display only: Gemini Live still hears, thinks via `ask_botdee` and speaks; Anam only animates the audio the browser forwards ("audio passthrough": no Anam LLM, voice, tools or mic). Optional cloned voice through Cartesia, behind an admin switch. Design: Claude Doc "BOT DEE Face: Talking Avatar Beta Design".

| Layer | Wiring |
|---|---|
| Gate | Features & Services key `botDeeFace` (catalog `functions/feature-services-core.js` + mirror `floqr-feature-services.js`, `buttonIds: []`, no Search tile, Beta & Testing column **Face**). Default `IsFeatureEnabled 0 / IsTestFeature 1`. The face shows only when `botDeeFace` **and** `botDeeVoice` link states show, `canAccess("botDee")`, and the browser has WebSocket + RTCPeerConnection. Server re-checks `botDee`, `botDeeVoice`, `botDeeFace` and that the caller owns an active `botDeeVoiceSessions` row. |
| UI | `#botDeeFace` panel above `#botDeeTranscript` on `botdee.html`: `<video id="botDeeFaceVideo">`, still `#botDeeFacePortrait` (admin `portraitUrl`, else the BOT DEE chrome image), a permanent **AI** badge and caption (`botdee.face.badge`, `botdee.face.caption`, `botdee.face.likeness` with `{name}`, 11 langs). `data-face-phase` = off / sleeping / connecting / live / disabled. CSS `.botdee-face-*` in `bot-dee-chat.css`. |
| Client | `botdee-face.js` (`FLOQRBotDeeFace`), loaded before `botdee-voice.js`. Lazily loads the pinned Anam UMD SDK (`@anam-ai/js-sdk@4.30.1`, SRI sha384) on first wake → `createClient(token, {disableInputAudio: true})` → `streamToVideoElement("botDeeFaceVideo")` (5 s timeout) → `createAgentAudioInputStream({pcm_s16le, 24000, mono})`. `botdee-voice.js` calls `faceHook(...)` (try/catch, a face error never breaks voice): `takeAudio` (true = face consumed the Gemini chunk, else voice plays it), `onInterrupted` (`interruptPersona` + `endSequence` + Cartesia cancel), `onInputText`, `onOutputText`, `onTurnComplete` (`endSequence`), `onVoiceStart`, `onVoiceStop`. A Gemini turn stays with whoever started it (no mid-sentence hand-off). |
| Sleep / wake | Private chat: wakes when voice starts. Room / reservation mode: sleeps (still portrait, nothing billed) until the input transcript names BOT DEE. Both: sleeps after `idleSeconds` (default 30) without BOT DEE speaking, or when Anam closes the session (Free plan 3-minute cap); wakes on the next request. 3 failed starts per voice session → voice-only until the mic is toggled. `face_not_configured` / `face_off_in_rooms` → panel hidden for that voice session. |
| Voice switch | `botDeeFaceSettings/default.voice` = `google` (default) or `donald`. `donald` needs `cartesiaVoiceId` and a real `BOTDEE_CARTESIA_API_KEY`; the browser then streams Gemini's output transcript to Cartesia (`wss://api.cartesia.ai/tts/websocket`, short-lived TTS-only access token, pcm_s16le 24 kHz) and sends that audio to Anam; Gemini's audio is kept only for a fallback replay. No Cartesia audio within 2 s, a socket error or a Cartesia error → Google's voice for the rest of the voice session (the turn's Gemini audio is replayed). The cloned voice only plays through the face; without a face, voice plays Google's audio as before. |
| Backend | `functions/botdee-face-functions.js` `startBotDeeFace` (us-central1, secrets `BOTDEE_ANAM_API_KEY`, `BOTDEE_CARTESIA_API_KEY`; value `none` = unset). Throttle 40 tokens / 10 min / uid. Anam `POST /v1/auth/session-token` with `personaConfig {avatarId, enableAudioPassthrough: true, avatarModel?, maxSessionLengthSeconds}`; Cartesia `POST /access-token` `{grants: {tts: true}, expires_in: 900}`. Returns tokens, voice, Cartesia voice id/model/version, portrait, likeness name, idle and max seconds; never API keys. Pure helpers `functions/botdee-face-core.js`. Persona line in `botdee-voice-core.js`: never claim to be human or a real person. |
| Data | `botDeeFaceSettings/default` (admin: `avatarId`, `avatarModel`, `voice`, `cartesiaVoiceId`, `cartesiaModel`, `portraitUrl`, `likenessName`, `faceInRooms`, `idleSeconds`, `maxSessionSeconds`), `botDeeFaceSessions/{voiceSessionId}` (uid, mode, voice used, token count, 2 h expiry), `botDeeFaceThrottle/{uid}`. All Functions-only in `firestore.rules`, classified in `data-classification-core.js` + client mirror. No audio, video, transcript or IP stored. |
| Tests | `functions/botdee-face.test.js` (gate, settings, voice switch, provider requests, no key leaks, throttle, wake word, Cartesia messages, wiring, plus a runtime simulation with fake Anam and Cartesia: private wake, room wake word, turn ownership, cloned voice, 2 s fallback, not configured). |
| Deploy | Owner OK first. Create both secrets (`scripts/seed-accounts-profile.js`, section `botDeeFace`), then commit tag `[firebase-deploy-face]` (deploys only `startBotDeeFace`; it is deliberately not in the full-deploy list so a missing secret cannot break other deploys) + Firestore rules + Pages. Then create `botDeeFaceSettings/default`, enable `botDeeFace` and tick **Face** per tester. Test steps: `docs/BOTDEE-FACE-BETA-TESTING.md`. |
| Pending | Help entry and BOT DEE intents once the beta is accepted; Master Admin UI for the voice switch (Firestore console today); latency logging (Gemini first audio → lips moving). |

## BOT DEE Face + Vision (beta, s3.4.022) — owner's cloned voice everywhere, patron camera

**Purpose:** BOT DEE is the owner's digital self, so he speaks in the owner's cloned voice (Anam voice `7c242650-5ade-4545-9e41-9f7e127d6a92`) whenever voice is on — with or without the face, camera on or off — and he can see what the patron's phone camera points at. Owner-approved Dec 10 2026 (Claude thread "Modify BOT-DEE vision avatar"); review-locked.

| Layer | Wiring |
|---|---|
| Engine | `botdee-voice.js` `start()` tries `botdee-clone-voice.js` (`FLOQRBotDeeCloneVoice`) first. Anam custom LLM (`llmId: CUSTOMER_CLIENT_V1`): Anam hears (its own mic + speech-to-text) and speaks in the clone; BOT DEE's brain answers via `FLOQRBotDeeChat.askFromVoice(text, {visionFrame})` → `executeBotSession` (same persona, tools, cards, thread, 11 languages); the reply goes back with `createTalkMessageStream().streamMessageChunk(reply, true)`. Gemini Live stays as the engine when the clone is not configured (`clone_voice_not_configured`). |
| Turns | Anam messages carry no documented id, so the client counts user turns per Anam session (`newUserTurn`). A newer utterance supersedes an older answer (still in the chat, not spoken). Room mode: only speech naming BOT DEE (`roomUtterance`). |
| Face | Same `#botDeeFace` panel; shown only with `botDeeFace` access (and in rooms only with `faceInRooms`). Without it the video element stays hidden and still carries the cloned voice. The audio-passthrough face (`botdee-face.js`) stays off while the clone runs (`cloneOwnsPanel`). |
| Camera | `#botDeeCameraBtn` (composer) + `#botDeeCameraDock` preview with Flip. Private chats only, `vision` setting on. One JPEG snapshot (max 640 px wide, quality 0.7) when the patron finishes speaking; camera turns off when the page is hidden. |
| Brain | `executeBotSession` accepts `visionFrame` only with `inputChannel: "voice"`, `botDeeVoice` access, `vision` on, private chat (`cleanVisionFrame`: raw base64 JPEG ≤ ~512 KB). Visual questions (`isVisualPrompt`, 11 languages) skip local People / Place routing → `runGeminiSession` with the frame in the last user turn, `visionInstruction()` added to BOT DEE's own instruction, `lookupPublicProfiles` removed. Follow-up turns also see the frame. The frame is never stored or logged. |
| Owner rule | BOT DEE never identifies a real person from the camera (no names, no guesses about identity or sensitive traits, no lookups from a picture). |
| Fallback | Anam session drops (plan length cap, network): up to 3 quiet reconnects. Then the patron's My BOT DEE choice `voiceFallback`: `captions` (default — voice turns off, answers stay in the chat) or `google` (Gemini Live, Google's voice). |
| Backend | `startBotDeeCloneVoice` in `functions/botdee-face-functions.js` (Auth + `botDee` + `botDeeVoice`; same throttle as the face). Opens/resumes the `botDeeVoiceSessions` row, mints the Anam token (`anamCloneTokenRequest`), records `voice: "anam"` and `showFace` in `botDeeFaceSessions`. Settings `botDeeFaceSettings/default`: the clone runs whenever the Anam key, `avatarId` and `anamVoiceId` (default: owner's) are set — the older `voice` field (`google`/`donald`) only steers the audio-passthrough face and no longer blocks the clone (s3.4.024 fix); emergency off switch `cloneVoice: false`; `vision` (default on), plus existing `avatarId`, `avatarModel`, `maxSessionSeconds`. |
| Cost | The clone path keeps one Anam session open while voice is on (Anam is the ears), so avatar minutes are billed for voice-only patrons too, including idle listening. Voice turns off after 1 minute of silence (owner rule, s3.4.022); at 30 seconds the patron sees a warning and, on the cloned voice, hears it from BOT DEE. BOT DEE speaking counts as activity. The patron can always turn the mic back on. |
| Tests | `functions/botdee-vision.test.js`; updated `botdee-face.test.js`, `botdee-voice.test.js`. |
| Deploy | Owner OK first. `[firebase-deploy-face]` (now `startBotDeeFace` + `startBotDeeCloneVoice`) and `[firebase-deploy-session]` (`executeBotSession`), plus Pages. |

## Room travel (beta, `roomTravel`) — Duffel / LiteAPI / Viator, mock-only (s3.4.001)

**Purpose:** Flights, hotels and experiences inside the BOT DEE Room (Room Flight / Hotel SMARTreservation). Beta ships **mock-only**: no vendor HTTP, no payment. Partners chosen for self-serve access and partner-as-merchant-of-record: **Duffel** (flights), **LiteAPI / Nuitee** (hotels), **Viator** (tours, experiences). Phase 2 rows (Expedia Rapid, Booking.com Demand API, Priceline Partner Network) are listed in the legal gate only.

| Layer | Wiring |
|---|---|
| Gate | Features & Services key `roomTravel` (catalog `functions/feature-services-core.js` + mirror `floqr-feature-services.js`, `buttonIds: []`, no Search tile). Default `IsFeatureEnabled 0 / IsTestFeature 1`. Master Admin → Features Mgmt → Release Control → Enable Feature = 1 (Beta stays 1), then tick **Travel** per beta tester. Server checks `botDee` + `roomTravel`. |
| Legal gate | `functions/botdee-upgrade-manifest.js` `PROVIDER_GATES`: `duffel_flights`, `liteapi_hotels`, `viator_experiences` (tier beta) and `expedia_rapid`, `booking_demand`, `priceline_ppn` (tier phase2). All `blocked` / `mock_only`. The old generic `hotels_flights` row is removed; `canonicalProviderId("hotels_flights")` → `liteapi_hotels` so an old Firestore gate doc still resolves. |
| Fill slots | `functions/botdee-provider-slots.js`: secrets `BOTDEE_DUFFEL_ACCESS_TOKEN`, `BOTDEE_LITEAPI_API_KEY`, `BOTDEE_VIATOR_API_KEY` (names only; values via `scripts/seed-accounts-profile.js --only botDeeProviders`). Evidence refs that look like Duffel / LiteAPI keys or a bare UUID are rejected. A filled slot still has `httpAllowed: false`. |
| Core | `functions/botdee-travel-partners.js`: partner catalog, `mockSearch` (beta partner per kind; car / vacation_rental / package → `phase2_only`), `resolvePhoto` (provider photo, else city SMARTbackground via `bot-dee-tools.cityBackgroundIdFromPlaceTags`), `orderPlan` (one partner order per payer, partner charges, markup 0, FLOQR Room fee as a separate Stripe charge split equally, host last, refunds to the paying card, no hold for flight / hotel / vacation rental), `bundlePlan` (separate orders shown together, `packageSeller: null`, `combinedPrice: false`). |
| Backend | `functions/botdee-travel-functions.js` → callable `searchRoomTravel` (us-central1; Auth + `botDee` + `roomTravel`; input `{kind, city, startDate, endDate, partySize}`; returns mock offers). Exported from `functions/index.js`. |
| Data | None stored yet. Itinerary capture (`tripItineraries`) and Room travel orders arrive in later PRs with `data-classification-core.js` rows. |
| Tests | `functions/botdee-travel-partners.test.js` (gate, legal rows, fill slots, mock search, photo fallback, order plan, bundle, callable gating). |
| Deploy | Functions (`searchRoomTravel`) + Pages (`floqr-feature-services.js`, `master-feature-services.js`). Then Master Admin enables `roomTravel` and grants testers. |
| Go-live | Per partner: sandbox account → record evidence in Version and legal gates → fill slot → a separate reviewed PR adds the live adapter. Duffel card mode = airline is merchant of record, no fare markup, platform liable for chargebacks. Viator Basic = redirect only; booking in-Room needs Full + Booking approval. |

## BOT DEE web answers (beta, `botDeeWebSearch`) — FloqR first, Gemini Google Search fallback (s3.4.011)

**Purpose:** When FloqR has no answer, BOT DEE searches the web with Gemini (Grounding with Google Search, web + image search) behind topic filters. The chat shows a short `{patron}` notice plus one fixed link; the full answer (text, images, sources) opens in a frameless pop-out and is saved with that chat turn.

| Layer | Wiring |
|---|---|
| Gate | Features & Services key `botDeeWebSearch` (`IsFeatureEnabled 0 / IsTestFeature 1`, no Search tile, Release Control column **Web**). Kill switch + filters on `botDeeSettings/geminiWeb` (Master Admin → Features Mgmt → BOT DEE → **Gemini** tab, `#featuresBotDee` `data-botdee-page="gemini"`, `master-feature-services.js` `loadBotDeeGeminiSettings` / `saveBotDeeGeminiSettings` → callable `setBotDeeGeminiWebSettings`, SOS2FA + reason). Off in Room SMARTview chats. |
| Decision | `executeBotSession` local routing (greetings, help, People / Place / VIP / ShoutOut / Room) runs first. Only the generic Gemini branch gets the extra `searchTheWeb` tool (`botdee-web-core.js` `webToolDeclaration` + `WEB_TOOL_INSTRUCTION`). If the FloqR Gemini session calls it, `runGeminiSession` stops and returns `webRequest`; `decideWebFallback` checks feature, kill switch, key, that no FloqR product tool acted this turn, and the Master Admin blocked words. Gate closed → local FloqR search reply. |
| Filters | 1) Blocked words (any script, NFKC + lower-case substring). 2) Gemini topic check on the **question** (JSON verdict; topics politics, sexual, religion, violence, hate, weapons_drugs, self_harm, conspiracy). 3) Gemini safety settings on every call (harassment, hate, sexual, dangerous; default Block most). 4) Topic check + blocked words on the **answer**. Any hit → localized "can't search the web for that topic" reply, nothing stored. |
| Notice | `fallbackNotice({lang, name, seed})`: 3 variants × 11 langs, named and no-name twins (never "Hi ,"). `{patron}` = `personalization.preferredAddressName` (My BOT DEE name) else profile first name, cleaned. The notice is the chat reply, so BOT DEE Voice / Face speak it with no change to the locked voice files. Empty / failed / timeout → localized status reply, no placeholder; failures logged to `geminiApiAccessLogs` (`operation: botdee_web_search`). |
| Data | `botDeeThreads/{uid}/webAnswers/{answerId}` (`wa_` + 24 hex): status, query, prompt, lang, notice, text, ordered `blocks` (text / image with https `src`, `sourceUri`, `domain`), `sources`, `searchQueries`, `searchEntryPoint` (Google Search Suggestions HTML), model, createdAtMs. Owner-read, Functions-write (`firestore.rules`, classification `botDeeThreads/webAnswers`). The model turn (thread `turns[]` + `events/{seq}`) carries only `webAnswerId`; `clipStoredTurns`, `eventsToTurns`, `publicTurn` keep it so `getBotDeeThread` restores the placeholder. Included in `exportBotDeeData` (`webAnswers`). |
| Client | `botdee-web-answer.js` (`FLOQRBotDeeWebAnswer`): `appendPlaceholder` (static label `botdee.web.placeholder`, one per turn, tied to its own id), `open` (cache from the `executeBotSession` response, else reads the Firestore doc; never calls Gemini), `close` (dismiss only). Layer `.botdee-web-pop` (z-index 2147483000, × only, Esc, focus trap, full screen ≤640px, RTL for Arabic). Images lazy-load with a shimmer; broken image → "Image unavailable. Open the source page."; a late load after close is dropped (`openToken`). Search Suggestions render in a sandboxed `srcdoc` iframe (no scripts). Hooks in `bot-dee-chat.js`: `appendBubble(..., {webAnswerId, webAnswer})`, `restoreTurns`, `cloneTurns`, `visitLiveTurns`. i18n `botdee.web.*` (9 keys) + `master.botDeeGemini*` (12 keys), 11 langs. |
| Backend | `functions/botdee-web-core.js` (pure), `functions/botdee-web-functions.js` (`runWebAnswer`, `webFallbackOutcome`, `setBotDeeGeminiWebSettings`). Model `FLOQR_GEMINI_TEXT_MODEL` (default `gemini-3.6-flash`); gate model `FLOQR_GEMINI_GATE_MODEL`. Image search falls back to text-only if the model refuses it. Billing: Gemini 3 grounding is per search query (5,000/month free, then $14 / 1,000). |
| Tests | `functions/botdee-web.test.js`. |
| Deploy | Functions `[firebase-deploy-botdee]` (`executeBotSession`, `getBotDeeThread`, `exportBotDeeData`, `setBotDeeGeminiWebSettings`) + Firestore rules + Pages. Then Master Admin sets `botDeeWebSearch` to Beta and ticks **Web** for testers. |

## BOT DEE card links (s3.4.011) — one line per SMART card, full card in the × layer

**Purpose:** Owner screenshots (Dec 9 2026, 7:35 and 7:45 PM) showed cards squeezed and clipped in the chat. The transcript now shows one line per card; the full card opens in the same frameless × layer as web answers.

| Layer | Wiring |
|---|---|
| Rule | `botdee-smartview.js` `paintHost` → `isTranscriptCardHost(el)` (inside `#botDeeTranscript`, not the session canvas, not the layer) → `paintCardLinks`: each VIP / ShoutOut / Place / Venue / Event / People / Version / Features card becomes `renderCardLink` (kind + title + "Tap to open ›"). Minis, Room SMARTreservation and Room SMARTview cards stay as they are (already links / own pop-out). People "Show more" stays. |
| Layer | `openCardPop(source)` / `closeCardPop()` — `.botdee-web-pop.botdee-card-pop`, × only, Esc, focus trap; body `[data-card-pop]` gets `mount(...)` so the full card keeps its bindings. Close = dismiss only. Place cards inside the layer do not open the session pop-out. |
| Docks | `paintVipDock` and `dockShoutOutPreview` render a one-line bar (`dockLinkHtml`, VIP shows "Table on hold" / "Pass ready"); tapping opens the live card in the layer, which repaints when the dock updates and closes when the dock clears. Inside the Room / reservation session canvas the docks still show full cards; `closeSessionPopout` turns them back into bars. |
| i18n | `botdee.cardLink.*` (6 keys, 11 langs). |
| Pending | Face panel height (`#botDeeFace`, `.botdee-face-*`) is review-locked — proposed, not changed. |

## BOT DEE chat cards batch (s3.4.011) — SMARTsearch layers, left bubbles, SMARTreservation venue step

- **People / venue results** (`botdee-smartview.js` `planChatCards`, `paintCardLinks`): 1–2 matches render Mini SMARTview cards inline; 3+ render one **multiPeople SMARTsearch** / **multiVenue SMARTsearch** link. Minis never open the session pop-out from the chat; they open the full card in a card layer.
- **Card layers stack** (`openCardPop` / `closeCardPop` / `closeAllCardPops`): opened from inside a layer, the new layer sits above it (z = 2147483000 + depth). × or Esc closes the top layer only. Docks (VIP, ShoutOut) always open a fresh stack.
- **Room SMARTreservation pop-out**: stage and chat are flex children (60/40), so the transcript scrolls (`botdee-smartview.css`).
- **Bubbles**: no per-reply BOT DEE icon. Bot replies are left speech bubbles with a bottom-left tail (`bot-dee-chat.css` `.botdee-bubble-tail`).
- **Venue step** (`functions/botdee-reservation-venue.js`, `reservationVenueStep` in `bot-dee-functions.js`):
  - venue named and has a floorplan → room as before;
  - venue exists but no floorplan / VIP reserV → "Sorry {BOT DEE name}, this feature is not available yet at this venue." + closest VIP reserV venues;
  - venue not found → ask to spell it (voice turn) or type it again (text); the next spelled ("D E C A D E S") or bare name continues the room (`awaitingVenue` on the draft); after 3 misses, venues are shown;
  - no venue named → the 3 closest VIP reserV venues (room stays). Location comes from the chat page (`floqr-geo-search.js`: GPS only if already allowed, else IP), sent as `geo` on each turn, rounded, never stored.
  - Replies are server text in 11 languages.
- **Feature SMARTview**: "What is my Mingl handle?" (personal account questions) no longer opens the Features card (`isPersonalAccountQuestion`, both copies of `features-smartview-core.js`). Friendlier replies. Tabs are a compact horizontal strip; Overview for one product shows a product summary first; `.floqr-fsv-root` resets `white-space` so chat pre-wrap no longer adds gaps.
- Tests: `functions/botdee-chat-cards.test.js`.

## SMARTview minis (beta, `smartViewMinis`) + SMARTview Studio β (s3.4.002)

**Purpose:** Minis per the owner spec, and a simpler Master Admin screen to create and edit SMARTviews.

| Layer | Wiring |
|---|---|
| Rule | A mini is a **SMARTlink**: the whole card opens the full SMARTview in the frameless session pop-out (X to close). In a BOT DEE **chat reply** BOT DEE shows one full SMARTview **or** minis, never both. Minis may still appear **inside** a full SMARTview card as links to other SMARTviews. |
| Gate | Features & Services key `smartViewMinis` (`IsFeatureEnabled 0 / IsTestFeature 1`, no Search tile, Master Admin column **Minis**). Gender tone, Place full name and venue logo/address ride along for everyone; the chat rule, Venue/Event minis and Used cards need the key. |
| Mini types | People: profile photo (or initial) on a toned background — blue `#2F6FED` male, pink `#E85A9B` female, Tiffany blue `#0ABAB5` not shared / unknown. Tone = `genderTone()` in `botdee-smartview-v2-core.js` from the **shared** gender datapoint only; excluded from `publicFieldsHash` so summaries do not regenerate. Venue: logo over the venue image + address (`floqrPublicData.venueLogoUrl / venueHeroUrl / address` from `publicClubCard` → `clubSmartView`). Event: name, day · time, venue address. Place: background + full name (`smartViewPlaces.fullName`, e.g. "Paris, France" → `pd.placeFullName`). |
| Client | `botdee-smartview.js`: `miniFromFull`, `applyChatMiniRule` (in `paintHost`), `renderVenueMiniCard` / `renderEventMiniCard`, `archiveMini` (opened mini removed from chat, kept in `#botDeeUsedMinis` "Used cards (n)" above the composer, sessionStorage `floqr.botdee.usedMinis`), cleared on `floqr-botdee-session-ended` (dispatched by `bot-dee-chat.js` `endConversation`). Styles in `botdee-smartview.css`. i18n `botdee.mini.*` (11 langs). |
| Studio | Master Admin tab **SMARTview Studio β** (`#smartviewStudioV2`, `smartview-studio-v2.js`, styles in `smartvisuals-studio.css`, SOS2FA panel). Types Place · Venue · Event · People · Room; list → editor (1 Content, 2 Look, 3 Save) → live Full + Mini preview. Place writes `saveSmartViewPlace` / `publishSmartViewPlace` + `setSmartVisualOverride placeSmartView:<id>`. Venue / Event write the kind look (`placeSmartView:venue` / `placeSmartView:event`); names, logos, photos, addresses stay owned by the Club Admin page. People is preview-only (patron owns it). Room is preview-only. Every write: SOS2FA + reason + audit. The old SMARTvisual Studio tab stays for upload / review / publish. |
| Tests | `functions/smartview-minis-studio.test.js`. |
| Deploy | Functions (BOT DEE subset incl. `executeBotSession`, People SMARTview callables, `list/get/save/publishSmartViewPlace`) + Features catalog + Pages. Then Master Admin enables `smartViewMinis` and grants testers. |
| Server rule | `functions/botdee-mini-policy.js` `applyMiniPolicy` runs at the end of `executeBotSession` for viewers with `smartViewMinis`: one place / venue / event card stays full; two or more, or any mini already in the reply, → all minis (mini keeps `placeView` / `peopleView` to open). People-search lists keep their compact cards. Client `applyChatMiniRule` mirrors it. |
| Per-venue / per-event looks | Override keys `placeSmartView:venue:<locationId>` and `placeSmartView:event:<locationId>:<event-slug>` (`venueLookKey` / `eventLookKey` in `bot-dee-tools.js`, same builders in the Studio). Venue cards use their own key first, then the city / all-venues look. Saving a scoped key never mirrors onto the city `placeSmartView:<place>` key. BOT DEE does not build Event SMARTviews yet, so event looks wait for that path. |

## Room: host decides, host transfer, FloorPlan + SharedPayment (s3.4.002)

| Layer | Wiring |
|---|---|
| Rules | Host = the patron who started the Room. **No voting** (`nominateHost`, `voteHost`, `voteSharedTransaction` removed). A guest asks to be host; the host accepts (transfer) or declines. Not while the group is paying. A departing host stays responsible while payments are open; otherwise the next joined member hosts. |
| Core | `functions/botdee-room-host-pay-core.js`: `requestHost`, `respondHostRequest`, `hostAfterExit`, `setFloorPlan` (host-only; confirm turns the section into the host's shared VIP pick), `startSharedPayment` (equal split or custom shares; service fee split equally; host last line), `prepareShareCheckout` / `payShare` (own line + own token; host locked until guests paid or T0+50 min; Stripe ref idempotent), `settleDeadline` (T0+60 min: unpaid shares → host `coverCents`), `cancelSharedPayment` (only before anyone paid), `publicSharedPayment` (only the viewer's pay token), `receiptFor` (general receipt + your portion; refunds to the card that paid). |
| Callables | `requestBotDeeRoomHost`, `respondBotDeeRoomHostRequest`, `setBotDeeRoomFloorPlan`*, `startBotDeeRoomSharedPayment`*, `cancelBotDeeRoomSharedPayment`; paying = `createFloqrCheckoutSession` `botDeeRoomShare` (*feature key `roomFloorPay`, beta). `getBotDeeRoom` now returns `collab` so every member's live Room listener opens / updates the pop-outs. Old voting callables are deleted by a deploy tagged `[firebase-delete-room-votes]`. |
| Client | `botdee-smartview.js` `renderCollabStrip` (Ask to be host · Accept / Decline · Open FloorPlan · Split payment · Payments), `openFloorPlanPopout` (frameless, X; venue / date / time / guests, 2D / 3D tilt, live availability from `getVipAvailability`, seats from `vip-plans/*.json`), `openSharedPaymentPopout` (breakdown, your pay button, countdown, receipt). Styles `.botdee-room-pop*` in `botdee-smartview.css` (bottom sheet on phones). i18n `botdee.room.*` (11 langs). |
| Payments | **FLOQR Stripe Checkout (s3.4.003).** "Pay my share" calls `createFloqrCheckoutSession` with `orderType: "botDeeRoomShare"`, payload `{roomId, payToken}`. Server re-reads the Room (`store.prepareShareCheckout`): only the caller's own line, own token, host-last, window open; amount = share + fee + cover from Firestore (never the client). Checkout opens in a small window → `payment-return.html?popup=1` → `confirmFloqrCheckoutSession` (and `stripeFloqrWebhook`) → `finalizePaidOrder` → `store.fulfillSharePayment` marks the line paid with the PaymentIntent id (idempotent). Unmatched payments (e.g. line already covered by host) set `serviceOrders.fulfillmentStatus = botdee-room-share-needs-review` for refund. Sandbox = Stripe test keys (card 4242 4242 4242 4242). Old `payBotDeeRoomShare` deleted (tag `[firebase-delete-room-votes]`). |
| Data | `botDeeRooms.hostRequest`, `.floorPlan`, `.sharedPayment` (classification rows); `hostBallot` retired. |
| Tests | `functions/botdee-session-collab.test.js` (rewritten), `functions/botdee-session-invite.test.js`. |

## BOT DEE Skills, Phase 1 (house skills, approvals)

Owner requests Dec 13 2026 (Release 3 rebuilt as a product; SPAAVS added). ADR `docs/adr/0012-botdee-skills.md`; record of processing A12. Nothing reaches patrons until a Master Admin approves it.

| Piece | Where |
|---|---|
| House skills (FloqMedia, Jadz Holdings, SPAAVS) with built-in text; validation; website reading; prompts; approval snapshot; character cap; matching; partner label in 11 languages | `functions/botdee-skills-core.js` |
| Callables `getBotDeeSkillsAdmin`, `saveBotDeeSkill`, `processBotDeeSkill`, `saveBotDeeSkillTranslation`, `approveBotDeeSkill`, `setBotDeeSkillPaused`, `deleteBotDeeSkill`, `setBotDeeSkillSettings`, `rotateBotDeeSkillsWebhookKey`, `setBotDeeSkillsNotify`; `refreshBotDeeSkillsWeekly` (Mondays 09:00 New York); `botDeeSkillsWebhook` (POST + `X-Floqr-Webhook-Key`) | `functions/botdee-skills-functions.js` (`[firebase-deploy-botdee]`) |
| Chat answer: `matchSkill` → `skillReply`, usage counted with `recordSkillUsage`; voice routes via `functions/botdee-voice-core.js` | `functions/bot-dee-functions.js` |
| Admin | Master Admin → Features Mgmt → BOT DEE → Skills (`master-admin.html` `data-botdee-page="skills"`, `master-feature-services.js`) |
| Firestore | `botDeeSkills`, `botDeeSkillSettings`, `botDeeSkillUsage` (TTL 25 months) — Functions-only |
| Tests | `functions/botdee-skills.test.js` |

## BOT DEE friends' names, with the friend's consent (Release 2 C, Phase 1)

Owner request Dec 11 2026. ADR `docs/adr/0010-botdee-name-consent.md`; record of processing A11. Names only; no faces or voiceprints.

| Piece | Where |
|---|---|
| Logic: statements, verbal sentence, page and card text and chat replies in 11 languages; chat detection; tokens; grant rows; verbal check prompt | `functions/botdee-name-consent-core.js` |
| Callables: friend `getBotDeeNameConsent`, `respondBotDeeNameConsent`, `withdrawBotDeeNameConsent` (no sign-in; token); patron `getBotDeeNameConsentManage`, `recordBotDeeVerbalConsent` (Gemini check), `forgetBotDeeName` | `functions/botdee-name-consent-functions.js` (`[firebase-deploy-botdee]`) |
| Chat: "remember my friend Amara", "forget Amara", "who do you remember", "this is my friend Amara" → `nameConsentOutcome`; granted names in the Gemini system instruction (`rememberedInstruction`) | `functions/bot-dee-functions.js` |
| Page | `botdee-name-consent.html` + `botdee-name-consent-app.js`: `?c=` friend, `?w=` withdraw, `?manage=` patron card (QR via `floqr-qr.js`, recording via MediaRecorder) |
| Firestore | `botDeeNameConsents`, `botDeeConsentProof` — Functions-only; TTL on `expireAt` (24 h pending, 12 months granted) |
| DSAR | `functions/botdee-privacy.js` (`rememberedNames` in export; erase deletes consents + proofs) |
| Notice | `privacy.html` `pg.privacy.botDeeNames` (11 languages) |
| Tests | `functions/botdee-name-consent.test.js`, `rules-tests/firestore-botdee-knowledge.test.js` |

## BOT DEE feedback and Gen Z / Gen Alpha style (s3.4.046)

Owner requests Dec 11 2026 (Release 2 B). ADR `docs/adr/0008-botdee-feedback-and-style.md`; record of processing A10.

| Piece | Where |
|---|---|
| Feedback logic: start phrases, yes/no and replies in 11 languages, read-back draft, 5 per day, email text, stored row | `functions/botdee-feedback-core.js` |
| Chat branch `feedbackTurn` → `feedbackOutcome` (after goodbye, before vision); SendGrid secret on `executeBotSession` only | `functions/bot-dee-functions.js` (`[firebase-deploy-botdee]`) |
| Firestore | `botDeePatronFeedback/{id}` (sent copy, 12 months) and `botDeePatronFeedback/state_{uid}` (draft + daily count) — Functions-only, TTL on `expireAt` |
| Mail | to feedback@floqmedia.com from `login@floqr.com`, kind `botdee-patron-feedback`, body not stored in `systemMailLogs` |
| DSAR | `functions/botdee-privacy.js` (`feedbackSent`, `feedbackDraft`; erase deletes both) |
| Style packs + detection (nothing stored) | `functions/botdee-style-core.js` → Gemini system instruction in `runGeminiSession`; `VOICE_STYLE_LINE` in `functions/botdee-voice-core.js` |
| Notice | `privacy.html` `pg.privacy.botDeeFeedback` (11 languages) |
| Tests | `functions/botdee-feedback-style.test.js`, `rules-tests/firestore-botdee-knowledge.test.js` |

## BOT DEE knowledge — About, features, What's New, founder music (s3.4.044)

Owner requests Dec 11 2026 (Release 2 A). ADR `docs/adr/0007-botdee-knowledge.md`; record of processing A9.

| Piece | Where |
|---|---|
| Pure logic: built-in copy, question matching (11 languages), Gemini prompts + workflow, approval check, What's New since last ask, replies | `functions/botdee-knowledge-core.js` |
| Admin callables (Master Admin, SOS2FA + reason): `getBotDeeKnowledgeAdmin`, `processBotDeeKnowledge`, `saveBotDeeKnowledgeTranslation`, `approveBotDeeKnowledge`; `loadPublishedKnowledge` (5-min cache) | `functions/botdee-knowledge-functions.js` (deploy tag `[firebase-deploy-botdee]`) |
| Chat branch `knowledgeAsk` → `knowledgeOutcome` (after vision, before ShoutOut); Features SMARTview cards stay attached; founder music via `lookupPublicProfiles` | `functions/bot-dee-functions.js` |
| Firestore | `botDeeKnowledge/BOT-DEE_about` (`aboutBOTDEE_xx`), `BOT-DEE_features` + `FloqR_features` (`Features_xx`); `botDeeWhatsNewSeen/{uid}` (`waslastlyRequested`, `expireAt` 12 months, TTL) — all Functions-only |
| DSAR | `functions/botdee-privacy.js` → `privacy-dsar-functions.js` export + both erase paths (deploy tag `[firebase-deploy-privacy]`) |
| Master Admin | Features Mgmt → BOT DEE → **Knowledge** (`master-admin.html`, `master-feature-services.js`) |
| Voice | `functions/botdee-voice-core.js` routes what's new / features / music to `ask_botdee`; spoken answers are names only |
| Notice | `privacy.html` `pg.privacy.botDeeWhatsNew` (11 languages) |
| Tests | `functions/botdee-knowledge.test.js`, `rules-tests/firestore-botdee-knowledge.test.js` |

Owner steps: switch on the `botDeeWhatsNewSeen` TTL policy (`docs/wiki/Data-Retention-Setup.md`), then Correct and translate → check → Approve each document. Testing-phase features are never shown to patrons.

## Translate (beta, `translate`) — Share earbuds · Phone to phone · Meeting room (s3.4.026)

Owner-approved Dec 11 2026 (design canvas "BOT DEE Translate (beta) proposal"). Ships **Off**; Master Admin sets **On + Test** in Features Mgmt and grants testers the `translate` key. Build order agreed: Mode 2 → Mode 3 → Mode 1.

**Data governance (s3.4.033):** ADR `docs/adr/0001-translate.md` (Lucidchart data-flow diagram linked there) · processing record `docs/RECORD-OF-PROCESSING.md` A1/A2 · DSAR export/erase `functions/translate-privacy.js` (called by `privacy-dsar-functions.js`; deploy tag `[firebase-deploy-privacy]`) · invites carry `expireAt` · TTL policies on `expireAt` for `translateRooms`, `turns`, `translateRoomCodes`, `translateThrottle`, `inboxNotifications` are switched on by the owner (commands in the processing record). **Launch gate:** Vertex AI EU endpoint for EU patrons, TTL on, EU data path, counsel review, DPIA.

| Piece | Where |
|---|---|
| Search tile | `index.html` `#translateBtnCard` (spot 4, after BOT DEE), `data-feature-key="translate"`; images `images/chrome/translate-{nightlife,traditional,whiteblack,blacktiffany,blackdarkgreen,purplewhite}.png` mapped in `floqr-chrome-scheme.js` (`translate`). Reuses the Si-nema photo-face classes. |
| Page | `translate.html` (guarded `data-floqr-feature="translate"`), `translate-app.js` (modes, rooms UI), `translate-audio.js` (mic + voice-activity detection → 16 kHz WAV clips, ChannelMerger Left/Right router, on-device `speechSynthesis`), `translate.css`. i18n `translate.*` + `cat.translate` (11 langs). |
| Mode 1 · Share earbuds | Strict setup, no skipping: Start → **consent** (`#trPairConsent`, both people tick I agree; `consent: true` is sent with every turn and the server drops all anchors without it) → ear check (tones in both / left / right; "We both heard it" shows the Mono Audio warning) → **enrollment** per side: pick language (required) → Say hello (`translateIntro` fills the name; the clip becomes the voice anchor) → Take photo (front camera, 320 px JPEG; only when camera anchors are on). Start talking stays disabled until both sides are complete. Live loop: noisy-room voice gate (`FLOQRTranslateAudio.VAD_NOISY`), 1–3 camera frames per utterance (`Camera.snapshot`), `translatePairTurn` (Gemini `systemInstruction` + `responseJsonSchema` `PAIR_SCHEMA`: `speaker` SPEAKER_LEFT \| SPEAKER_RIGHT \| UNKNOWN_IGNORE, `target_earbud`, `source_text`, `translated_text`, `confidence`; never decides by language alone) → UNKNOWN_IGNORE is dropped silently (counter "Ignored background speech: N" + "That was one of us" resends the last ignored clip with `forceSpeaker`) → `translateSpeech` (Gemini TTS, raw 24 kHz PCM) played only into the other person's earbud. **Half-duplex**: the mic closes while a translation plays (iOS Safari mixes audio to mono while the mic is open, WebKit 311451) and `navigator.audioSession` is set to playback. If TTS fails, the standard on-device voice plays in both ears with a notice. **Anchors are biometric**: voice clips, photos and frames live only in `translate-app.js` `pair` for that conversation, are wiped on End and pagehide, and are never stored or logged server-side. Switches: `getTranslatePairConfig` reads `privacySettings/translateAnchors` (60 s cache; defaults voice on, camera on). Needs real-device testing (two people, one iPhone, AirPods) before patrons. |
| Translate Anchors (Master Admin) | Legal & Retention → **Translate Anchors** (`#translateAnchors`, `master-translate-anchors.js`, i18n `master.translateAnchors`) → `getTranslateAnchorSettings` / `saveTranslateAnchorSettings` (`functions/translate-anchor-functions.js`, Master Admin only, reason required, transaction; change log `privacySettings/translateAnchors/translateAnchorHistory` with `expireAt` 7 years + TTL). Voice on/off, camera on/off, counsel review later/done (not blocking). |
| Modes 2 + 3 · rooms | `createTranslateRoom` (mode `p2p` cap 2 / `meeting` cap 8, 6-char code, 24 h) → share link `translate.html?join=CODE` or QR → the joiner lands on the **Join card** (`#trJoinView`: code, You hear, Join; s3.4.046, not the start page) → `joinTranslateRoom`. Mingl invites (`?invite=ROOMID`) open the same card. Each phone sends only its owner's speech: `translateRoomTurn` transcribes once and translates into every language members hear; turns land in `translateRooms/{id}/turns` and each phone speaks its own language with the on-device voice. Meeting: one speaker at a time (raise hand → host **Give floor**), `updateTranslateMember`, `hostTranslateRoom` (giveFloor, oneSpeaker, mute, muteAll, end), `leaveTranslateRoom` (host leaving ends the room). |
| Data | `translateRooms` (+ `turns`) member-read, Functions-write, text only, `expireAt` 24 h. The join code is host-only in `translateRooms/{id}/translateRoomPrivate/host` (#242); Mingl friend invites link `translate.html?invite=ROOMID` and only the invited uid (`invitedUids`) can join that way. **Turn on a Firestore TTL policy on `expireAt`** for `translateRooms`, `turns`, `translateRoomPrivate`, `translateRoomCodes`, `translateThrottle`. Audio is never stored. Throttle 240 translation calls / hour / uid (`translateThrottle/{uid}`); room create/join has its own 30 / hour (`translateThrottle/{uid}_rooms`, `room_busy`). |
| Server | `functions/translate-functions.js` (gates: Auth + `assertFeatureAccess("translate")` on every callable; anchor admin callables live in `translate-anchor-functions.js`), pure logic `functions/translate-core.js`. Models: `FLOQR_TRANSLATE_MODEL` (default `gemini-3.6-flash`), `FLOQR_TRANSLATE_TTS_MODEL` (default `gemini-2.5-flash-preview-tts`), voice `FLOQR_TRANSLATE_TTS_VOICE`. Secret `GEMINI_API_KEY` (existing). |
| Deploy | Commit tags `[firebase-deploy] [firebase-deploy-features] [firebase-deploy-translate]` (rules deploy with every functions deploy). |
| Mingl invites | `listTranslateFriends` (mutual Mingl friends via `botdee-session-store.listMinglFriends`, blocked pairs removed) and `inviteTranslateFriend` (`friendGate`, seat check, in-app `inboxNotifications` type `translateInvite` linking `translate.html?join=CODE`). The invitee still needs the `translate` grant to join. |
| Age gate | `floqr-age-gate.js` asks the date of birth once → `setAgeBand` stores only `users.ageBand` (`under18` \| `18-20` \| `21+`) + `ageBandSetAtMs` (backend-only in rules; 15-minute correction window, then support). Every Translate callable runs `assertAdult`. Next: BOT DEE and My Likeness. |
| Not yet | Patron's own cloned voice (My Likeness), EU region. See the migration follow-up. |
| Tests | `functions/translate-core.test.js`, catalog parity in `functions/feature-services-core.test.js`, classification rows in `functions/data-classification-core.js`. |

## My AI portrait (beta, `botDeePortrait`) — photo of yourself → clean photoreal portrait (s3.4.030)

Owner-approved Dec 11 2026 (Claude thread "Make Don's avatar with BOT DEE"). Built per person so it can open to patrons later. Ships **Off**; Master Admin sets **On + Test** in Features Mgmt and grants testers the `botDeePortrait` key (short label **Portrait**).

| Part | Where |
| --- | --- |
| Page | `botdee-portrait.html` (guarded `data-floqr-feature="botDeePortrait"`, no Search tile), `botdee-portrait-app.js`, `botdee-portrait.css`. i18n `portrait.*` (11 langs). 18+ via `floqr-age-gate.js`. The browser resizes the photo to ≤1600 px JPEG (drops EXIF/location) before sending. |
| Callables | `functions/botdee-portrait-functions.js`: `makeBotDeePortrait` (Auth + feature + 18+ + consent + 8/day throttle → Gemini image edit `FLOQR_PORTRAIT_IMAGE_MODEL` / `FLOQR_GEMINI_IMAGE_MODEL`, default `gemini-3.1-flash-image`, 1:1), `getBotDeePortrait`, `deleteBotDeePortrait` (no feature gate: anyone can always delete their own), `useBotDeePortraitForFace` (Master Admin only: sets `botDeeFaceSettings/default.portraitUrl`, the BOT DEE Face sleeping still). Deploy tag `[firebase-deploy-portrait]`; uses the existing `GEMINI_API_KEY`. |
| Pure logic | `functions/botdee-portrait-core.js`: fixed prompt (identity preserved, no beautifying, plain background, mouth closed); the person picks only the background (`studio` / `dark` / `white`); refuses with `PORTRAIT_REFUSED` when the photo is not exactly one adult face. Consent text version `portrait-consent-v1` is checked server-side and recorded with the time. |
| Data | `botDeePortraits/{uid}` (one row: URL, Storage path, background, model, consent, `usedForBotDeeFace`) and `botDeePortraitThrottle/{uid}`; both Functions-only. Storage `botDeePortraits/{uid}/portrait-<ms>.<ext>` (download-token URL); the row is swapped in a transaction and the previous file deleted after it commits (a file Storage refuses to delete is kept in `stalePaths` and retried). If the old portrait was the live BOT DEE Face still, Face moves to the new URL. Delete removes files first and keeps the row if Storage refuses (`portrait_delete_failed`). Failed makes give the day's use back. Files are served with `Content-Disposition: attachment`. The uploaded photo is never stored. |
| Not Si-nema | A portrait is **not** a Si-nema cast profile and does not pass `castUsable()` (consent + ID-verified 18+ stay required there). |
| Anam avatar | The talking avatar is still made in Anam Lab: download the portrait and create a custom avatar there, then set `avatarId` (see `docs/BOTDEE-FACE-BETA-TESTING.md`). |

## Legal & Retention (Master Admin) — legal documents and data retention settings (s3.4.035)

Owner-requested Dec 12 2026. ADR `docs/adr/0003-legal-documents.md`.

| Part | Where |
| --- | --- |
| Tabs | `master-admin.html` group `legalRetention`: panels `#legalDocuments`, `#dataRetention`; mounts in `master-admin-app.js`. i18n `master.legalRetention`, `master.legalDocuments`, `master.dataRetention` (11 langs). |
| Legal documents | `master-legal-documents.js` (list, editor with preview, Save draft, Publish and Archive with `FLOQRReasonPrompt`, version history); core `floqr-legal-docs.js` (slug, validation, safe Markdown subset, templates, seed). Firestore `legalDocuments` (+ `versions`, immutable) and public `legalPublished`. |
| Public page | `legal.html` + `legal-app.js`: `legal.html?doc=<slug>` or the list. Reads `legalPublished` only. |
| Data retention | `master-data-retention.js` → callables `getRetentionSettings`, `saveRetentionSettings`, `enableRetentionTtl` in `functions/retention-settings-functions.js` (pure logic `functions/retention-settings-core.js`). Deploy tag `[firebase-deploy-privacy]`. |
| Tests | `functions/legal-documents.test.js`. |


### BOT DEE chat context switch (s3.4.074)

| Part | Wiring |
|---|---|
| Switch | `#privacyBotDeeChat` in `patron-portal.html`, loaded and saved by `patron-portal-app.js` as `users/{uid}.botDeeChatContext` (default off). |
| Rules | `functions/botdee-chat-context-core.js` `chatContextFor(profile, {euAiReady})`: switch true, only public datapoints, EU/UK/EEA/unknown off until `euAiReady`. Any BOT DEE chat suggestion must call it first. |
| Privacy | `privacy.html` line `pg.privacy.botDeeChatContext`; classification row; RoPA A14; erasure sets false in `privacy-dsar-functions.js`. |
| Tests | `functions/botdee-chat-context.test.js`. ADR 0015. |

## Sending guest passes (s3.5.071, ADR 0031)
| Step | Where |
|---|---|
| Entry | `pass.html` **Send to friends** (signed-in table owner only; `resolvePassToken` returns `sendReservationId`) → `patron-portal.html?tab=passes&send=<reservationId>` |
| Friends | `listPassFriends` (mutual Mingl friends, blocked pairs excluded) |
| Create | `distributePass` (`friendUid` checked on the server) |
| Send | `sharePass`: Inbox, SMS, WhatsApp (Twilio), email (SendGrid) |
| Delete | `expireAt` TTL on guest passes; `functions/passes-privacy.js` for export and erasure |

## Ask BOT DEE panel and find-by-music (s3.5.094, ADR 0038)
| Part | Wiring |
|---|---|
| Surface | `index.html` panel, `ai-assistant-ui.js`; styles at the end of `styles.css` |
| Engine | callable `executeBotSession`; fallback `floqrSearch` on the built-in catalogue |
| Music people | `botdee-music-discovery-core.js` → `attachMusicPeople` (`botdee-smartcard-functions.js`); uses the Music interests datapoint (`users/{uid}.publicMinglDatapoints`) set on the `patron-portal.html` privacy tab |
| Background idea | sessionStorage `floqr.studioIdea` → `#studioAiPrompt` in `ai-template-studio.js` |
| Remove permanently | `entity-management.js` → `offboardEntity({permanent:true})` → `clubLocations.retired`; ids in `functions/retired-venues.js` and `FLOQR_OBSOLETE_LOCATION_IDS` |

## Provider update forms and first messages (s3.5.095, ADR 0039)
| Step | Where |
|---|---|
| Form | `page-update.html` + `page-update-app.js` + `page-update.css`; `#t=` private link, `#page=` from a public page, `#stop=` stop messages |
| Questions and words | `functions/page-update-forms.js` (eight forms), `functions/page-update-text.js` (11 languages) |
| Checks and live fields | `functions/page-update-record.js` (answers ↔ public record), `functions/page-update-core.js` (links, codes, proof, approval) |
| Gemini | `functions/page-update-english.js` (translate, correct, numbers must survive) |
| Server | `functions/page-update-service.js`; callables `pageUpdate`, `pageUpdateAdmin`, daily `scheduledPageUpdateCleanup` in `functions/page-update-functions.js`. Deploy tag `[firebase-deploy-crawl]` |
| Master Admin | AI Portal → Review & import → **Page updates** and **First messages** (`master-page-updates.js`). First emails: action `message` writes the text and saves the stop-link hash; Master Admin sends it from Outlook as info@floqmedia.com and presses "I sent it" (s3.6.060, Outlook since s3.6.064) |
| Public pages | `entityPage` (`functions/entity-page-core.js`): all provider types, `clubLocations` or `entityProfiles`; link on `club-profile.html` |
| DJ schedule | `clubLocations.djSchedule` → provider page, `club-profile.html`, website feed (`club-public-feed-core.js`) |
| Privacy | `functions/page-update-privacy.js`; TTL groups `pageUpdateLinks`, `pageUpdates`, `providerContacts`, `pageUpdateThrottle` |
| Tests | `functions/page-update-*.test.js`, `functions/first-contact-core.test.js`, `functions/entity-page.test.js`, `rules-tests/firestore-page-updates.test.js` |

## Opt-outs and event and offer messages (s3.6.038, ADR 0048)
| Channel | How a person stops | Where it is checked |
|---|---|---|
| SMS, WhatsApp | Reply STOP → `messagingInboundWebhook` / `adIntakeWebhook` → `recordStop`; START undoes it | `sendTwilioMessagesApi` (`functions/twilio-log.js`), for every feature except sign-in codes; campaigns also use `mayMarket` |
| Email | Link to `stop-messages.html`, or the mail app's own Unsubscribe → `messageStop`; SendGrid unsubscribe and spam events | `sendMarketingEmail` (`functions/marketing-messages.js`); `message` before writing a first email to a provider |
| FloqR Inbox | "Stop these messages" on rows with `messageCategory: "marketing"` | `sendMarketingInbox` |
| All | `patron-portal.html` → My Privacy → Event and offer messages (`users.marketing*`) | `mayMarket` (`functions/message-optout.js`) |

New marketing email or Inbox code must use `functions/marketing-messages.js`. Tests: `functions/message-optout.test.js`.

## Event tracking (s3.6.067, ADR 0054)
| Event | Comes from |
|---|---|
| Page Viewed | `floqr-tracking.js` on Search, My Profile, Translate, VIP, Rydr → `trackEvent` |
| Event Searched | `floqrSearch` in `ai-service.js` → `FLOQRTracking.searched` (never the words) → `trackEvent` |
| Shoutout Created, VIP Reservation Completed, Rydr Requested, Translation Session Completed | Firestore triggers in `functions/event-tracking-functions.js`, from the saved record |
| Mingl Connection Initiated | `trackMinglHourly`, city counts of ten or more |
| Ad that brought someone | `floqr-tracking.js` → `saveAdClick` → `adClicks`; joined to a paid booking as `click_id` |

Country of residence (required, picks the consent rule): `floqr-residence.js` on `index.html` (Create your profile, one-time question) and `patron-portal.html` (Edit Profile, My Privacy) → `users.residenceCountry`, `residenceConfirmedAtMs`. Tests: `functions/residence.test.js`.

Consent, age, the field list and Segment: `functions/event-tracking.js`. A new event goes in its `EVENTS` list first. Switch: `trackingSettings/global`. Setup: `docs/wiki/Event-Tracking-Setup.md`. Deploy tag `[firebase-deploy-tracking]`. Tests: `functions/event-tracking.test.js`, `rules-tests/firestore-event-tracking.test.js`.

## Ad server (s3.6.100, ADR 0063)
Off: it serves a placement only when `adControls/global.serverPlacements` lists it, and nothing sets that yet.

| What | Wiring |
|---|---|
| Requests | `adServer` in `functions/ad-server-functions.js`: `POST /v1/ad/serve {slot, venueId}`, `POST /v1/ad/impression {token}`, `GET /v1/ad/click?t=` |
| Rules | `functions/ad-server-core.js`: choosing (compared with `ad-campaigns.js` in the test), signing, click address |
| Campaigns | `spotAdCampaigns` stays the record people edit; `copyAdCampaign` and hourly `copyAdCampaigns` keep the private `adCampaigns` in step |
| Totals | `adHourly/{campaign}_{slot}_{hour}_{0-3}` (35 days); `totalAdHours` adds them up in `adDaily/{campaign}_{day}` each hour |
| Budget | `setAdBudget` (`flat`, `cpm`, `cpc`, in millionths of a dollar) → `totalAdHours` sets `spentMicros` and `budgetPaused` on `adCampaigns`. No page yet; it holds only for ads the server serves |
| Side by side | Master Admin → Ads → Switches → Side-by-side ad counting (`compareCounts`) → `floqr-ad-tracking.js` sends each paid ad to the server too → `getAdCountComparison` |
| Counted once | `adEventDedupe`, `adEventThrottle`, same limits as `recordAdEvent` |
| Key | Secret `AD_SIGNING_KEYS`, `id:64 hex digits`, comma-separated. The first signs, all are accepted. Made by the first deploy |

A change to how ads are chosen goes in both files until the page stops choosing. Deploy tag `[firebase-deploy-adserver]`. Tests: `functions/ad-server.test.js`.

## Ad and tracking switches (s3.6.096, ADR 0062)
| What | Wiring |
|---|---|
| Page | Master Admin → Ads → Switches: `mountSwitches` in `master-ad-management.js` → `getServiceSwitches`, `setServiceSwitch` (second step required) |
| Rules | `functions/service-switches-core.js`; saving and logging together in `service-switches-functions.js` |
| Ads | `adControls/global` (`stopped`, `stoppedPlacements`), listened to by `ad-campaigns.js`: `isStopped(slot)` |
| Tracking | `trackingSettings/global` (`on`, `blockedEvents`), read by `event-tracking.js` at most a minute late |
| Log | `featureServiceAuditLogs`, event `switch.change`, linked by hash; checked each time the page opens |

A new ad slot goes in `PLACEMENT_OF` in `ad-campaigns.js`; otherwise it counts as Search. Deploy tag `[firebase-deploy-tracking]`. Tests: `functions/service-switches.test.js`, `rules-tests/firestore-event-tracking.test.js`.

## BOT DEE guest alerts, test project only (ADR 0071)
| What | Wiring |
|---|---|
| Rules: test-project gate, Clover message, what each page sees | `functions/guest-alerts-core.js` |
| Staff: start a test, made-up order, waiting party, Ready, a table opened up | `guest-alerts.html` → `guestAlertsStaff` (Master Admin) |
| Orders from Clover's test system | staff page → `guestAlertsClover`, test project only, secret `CLOVER_TEST_LOGIN` |
| TV, guest's page, asking for and taking an open table | `guest-alerts.html#tv=`, `#a=`, `#join=` → `guestAlertsGuest` (random key, no sign-in) |
| Words in 11 languages | `guest-alerts-words.js` |
| Records | `guestAlertBoards`, `guestAlerts`: Functions-only, 24 hours |

Refused outside `floqr-test-…` and the emulator. Deploy tag `[firebase-deploy-guest-alerts]`. Tests: `functions/guest-alerts.test.js`, `rules-tests/firestore-free-shoutout.test.js`.

## Free ShoutOuts at bars (s3.6.079, ADR 0059)
| What | Wiring |
|---|---|
| Rules: codes, turns, who approves | `functions/free-shoutout-core.js`; storage and steps in `free-shoutout-service.js` |
| freeshoutouts.app | `freeShoutoutApi`, signed in with its Azure identity (`api-client-auth.js`, `appApiClients/{id}`) |
| floqr.app | `free-shoutout.html`, opened from the **Free ShoutOut** button on `shoutout-search.html`: `getFreeShoutoutBars`, `scanFreeShoutoutCode`, `sendFreeShoutout`, `getFreeShoutoutStatus` |
| Code on the bar's screen | `getFreeShoutoutScreenCodes`, with the display key from `displayBoardSecrets` |
| Gemini's check | `free-shoutout-review.js`, United States only |
| Approving | `listWaitingShoutouts`, `decideShoutout`, or a text reply; all through `text-approvals.decide` |
| Playing | on approval and every minute: `playFreeShoutouts` → `liveContent`, one minute each, never over another ShoutOut |
| Ads on bar TVs | `showShoutoutOverAds` on `liveContent/{clubId}` → `free-shoutout-xibo.js` adds a Xibo event over the ads. Code over the ads: `free-shoutout-corner.html`. Secret `XIBO_API_KEY` (`clientId:clientSecret`) |
| Settings | `getFreeShoutoutAdmin`, `saveFreeShoutoutAdmin` (Master Admin with the second step; a venue manager for their own bar) |
| Pages | Master Admin → Features → ShoutOut → Free ShoutOut, Club Admin → ShoutOut → Template Mgmt (settings) and Queue Mgmt: `floqr-free-shoutouts.js`. Staff phones: `approve-shoutouts.html`, duty `approveShoutOuts` in Role Activity & Permission. Bar's screen: `display-free-shoutout.js` |

Off until `freeShoutoutSettings/main.on` and a checked bar in `freeShoutoutVenues`. Deploy tag `[firebase-deploy-free-shoutout]`. Tests: `functions/free-shoutout.test.js`, `rules-tests/firestore-free-shoutout.test.js`.

## Checkout IP log and replies to ShoutOut alerts (s3.6.059, ADR 0056)
| What | Wiring |
|---|---|
| Checkout | `createFloqrCheckoutSession` → `payment-ip-functions.tryRecordCheckout` → `paymentIpLog/{orderId}` (never on the order or receipt) |
| Card dispute opens or closes | `stripeFloqrWebhook` → `recordDisputeEvent` → `tryFollowDispute` pauses or resumes deletion |
| Look up one address | Master Admin → Services & Commerce → order → **Show checkout IP** → `getPaymentIp` (reason required, recorded) |
| Older orders, receipts, Inbox receipts | `cleanPaymentIpsDaily` |
| Alert to the venue | `onShoutoutCreatedNotifyClub` adds a three-digit number from `text-approvals.numberFor` |
| Reply | `messagingInboundWebhook` → `text-approvals.handleReply`: code, number, then `decide` |

Tests: `functions/payment-ip.test.js`, `functions/text-approvals.test.js`, `rules-tests/firestore-shoutout-evidence.test.js`.

## ShoutOut evidence log (s3.6.055, ADR 0055)
| Event | Where it is recorded |
|---|---|
| Any write to `shoutouts/{id}` (sent, edited, approved, rejected, ended, deleted) | Firestore trigger `onShoutoutEvidenceWrite`, with the account Firestore confirms; it also takes any IP address off the ShoutOut |
| A person's own step on a page | `stampShoutoutActorContext` ({shoutoutId, action}), called by `patron-app.js`, `patron-portal-app.js`, `admin-app.js`: sign-in, IP address, browser |
| Paid ShoutOut | `createFloqrCheckoutSession` records `checkout_started` under `stripe_{orderId}` |
| Sent through BOT DEE | `functions/bot-dee-tools.js` |
| Approved or rejected by text message | `handleReply` (`functions/text-approvals.js`): phone number and message id |
| Master Admin → ShoutOut → Completed Log → **Evidence** / **Legal hold** | `getShoutoutEvidence`, `setShoutoutLegalHold` (both recorded too) |
| Daily check of the chain | `checkShoutoutEvidence` → `shoutoutComplianceMeta/evidence` |

New code that changes a ShoutOut needs nothing extra: the trigger sees it. Code that acts for a signed-in person should also call `recordSession`. IP addresses come from `functions/trusted-client-ip.js`. Tests: `functions/shoutout-evidence.test.js`, `rules-tests/firestore-shoutout-evidence.test.js`.

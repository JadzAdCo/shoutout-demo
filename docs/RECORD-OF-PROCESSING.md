# Record of processing activities (GDPR Art. 30)

Started 11 Dec 2026 (s3.4.033) under the owner's data-governance rule (`.cursor/rules/data-governance-retention.mdc`). Every feature that stores personal data adds an entry here in the same PR. This is an engineering record, not legal advice; counsel should review it before launch.

## Controller (owner to complete)

| Field | Value |
|---|---|
| Controller legal entity | Jadz Marketing & Ad Co LLC, trading as FloqMedia (FLOQR) |
| Address | 8 The Green, Ste B, Dover, DE 19901-3618, USA |
| Privacy contact | privacy@floqr.app (published on `privacy.html`) |
| DPO / EU representative (Art. 27) | _Owner to decide whether required_ |

## Processors

| Processor | Used for | Location today | Plan |
|---|---|---|---|
| Google Firebase / Google Cloud (Auth, Firestore, Functions, Storage) | Whole platform | `us-central1` | EU patron data to EU region (`gdpr-data-residency.mdc`) |
| Google Gemini (API key) | Translate, BOT DEE, discovery, patron search ranking (city and stated preferences only), Ask BOT DEE questions over public data, FLOQR Studio background prompts (not stored) | Not limited to the EU | Vertex AI EU endpoint for EU patrons before public launch (ADR 0001 D6) |
| Twilio / Meta WhatsApp | OTP sign-in | US | — |
| SendGrid | System email | US | — |
| Stripe | Payments | US/EU | — |

_The rest of the platform's activities (ShoutOut, Mingl, scheduling, payments, BOT DEE) still need entries: one row group per feature, same columns as below._

## Activities

### A1. Translate (beta) — real-time interpretation between patrons
- **Purpose:** let patrons who don't share a language talk (shared earbuds, face to face on one phone, phone to phone, meeting rooms).
- **Legal basis:** performance of the service the patron requests (Art. 6(1)(b)). _Counsel to confirm._
- **People:** signed-in patrons aged 18+ who use Translate, and people they invite (Mingl friends).
- **Data:** voice clips (processed in memory, **never stored**); typed messages (s3.4.097: up to 500 characters, sent to Gemini like a spoken turn and kept only as room text for the same 24 hours; in Face to face they are not kept at all); Share earbuds only: a reference voice clip and photo of each of the two people plus 1–3 camera frames per turn, used to tell them apart (biometric, Art. 9; explicit consent of both; browser memory only, sent with each turn, **never stored or logged**; switch in Master Admin → Translate Anchors); first name; language heard; transcripts and translations (text); room membership and join time; hand/mute flags; per-uid call counters (translations, and room create/join `{uid}_rooms`; both exported and erased); invite (inviter first name, join link); optional start time of a scheduled room (s3.4.057). Invited friends see a FLOQR house ad for 10 seconds before joining (s3.4.058): nothing is stored, tracked or sent to anyone for it.
- **Not collected:** audio recordings, IP address, email, phone, birth date.
- **Recipients:** other members of the same room (only what is said after they joined); Google (Firebase, Gemini) as processors. The 20 second pause before a session shows FLOQR's own ad to patrons; Google Ad Manager is a staff-only test slot (ADR 0006) and loads only after the staff member allows it on the device. The patron's own phone apps (text message, WhatsApp) when they choose to send the join link themselves: FLOQR sends nothing and never sees the recipient.
- **Transfers:** to the US today (beta only, testers). EU processing via Vertex AI EU and EU Firestore before public launch.
- **Retention:** 24 hours (rooms, turns, codes, invites; a room scheduled up to 7 days ahead lives until 24 hours after its start time, never longer than about 8 days), 2 hours (counter), enforced by Firestore TTL on `expireAt`.
- **Security:** Functions-only writes; member-only reads; feature gate; 18+ gate; rate limit. See ADR 0001 D4.
- **Rights:** export and erasure through My Privacy (`privacy-dsar-functions.js` → `translate-privacy.js`). Erasure also removes the patron's uid from `invitedUids` on rooms they were invited to but never joined (s3.4.093).
- **DPIA:** advisable before public launch (voice processing at scale; Share earbuds voice/face anchors are Art. 9 biometric data). _Owner + counsel._
- **ADR:** `docs/adr/0001-translate.md`.

### A2. Age check (age gate)
- **Purpose:** keep features restricted to adults (BOT DEE, Translate) away from people under their country's minimum age, and block VIP reserV bookings by patrons known to be under the venue country's bookings age (s3.4.083; ages set in Master Admin → Legal & Retention → Age Rules).
- **Legal basis:** legal obligation / provider terms (Gemini API is 18+) and legitimate interest in protecting minors. The owner decided (Dec 24 2026) that a basic confirmation, as on other websites that do not verify ID, is enough.
- **Data:** age band (`under18`, `18-20`, `21+`), age in whole years on that day capped at 25 (`ageYears`, s3.4.083; needed for minimums such as 19 or 20), and when it was set. The birth date is used in memory only and is never stored.
- **Retention:** life of the account; removed on account deletion.
- **Rights:** included in export (profile); cleared on erasure. Since s3.5.078 the gate asks for a one-time confirmation of age (kept as `ageBand: "18+"`, no birth date), and My Profile shows the patron their own age on record and takes an optional year of birth (converted to a lower-bound age; the year is not stored). **ADR:** `docs/adr/0033-profile-age-setting.md`.
- **Age review (s3.5.079):** a blocked patron can ask FLOQR to review their age. Stored on the same account record as `ageReview` (status, request and decision times, the last 5 events with the deciding Master Admin's uid and a short reason). FLOQR verifies the patron outside the app; no ID document or number is stored. A Master Admin reset clears `ageBand`, `ageYears` and `ageBandSetAtMs`, so the patron confirms again. Retention: life of the account; included in export; erased with the account. **ADR:** `docs/adr/0034-age-review.md`.

### A3. Receipt retention after account deletion (tokenization)
- **Purpose:** keep records of sales for tax and accounting after a patron deletes their account.
- **Legal basis:** legal obligation (Art. 6(1)(c)); erasure exception Art. 17(3)(b). _Counsel to confirm._
- **People:** patrons who bought a paid ShoutOut or VIP reserV and then deleted their account.
- **Data kept:** receipt lines (service, reference, venue, date/time, status, paid at, invoice, total, Stripe payment reference) and ShoutOut status rows (venue, status, reference) under a random token. **Removed:** name/email, card digits, checkout IP, approximate location, links, titles, and the `shoutoutId` / `orderId` / `reservationId` / `createdByUid` links to records that still name the patron.
- **Completeness:** the deletion ticket stays `pending` until no Inbox row names the patron; the token is never stored on the ticket.
- **Re-identification:** `privacyTokens` (token → uid), server-only, for audits, disputes and chargebacks.
- **Retention:** configurable `privacySettings/retention.receiptRetentionYears` (1–15; default 7 per `docs/RETENTION-SCHEDULE.md`, confirmed once `confirmedBy`/`confirmedAt` are set) from the paid date; token map expires with the last receipt. Firestore TTL on `expireAt`.
- **Setup:** `docs/wiki/Data-Retention-Setup.md`. **ADR:** `docs/adr/0002-receipt-retention-tokenization.md`.
- **Not yet covered:** receipts of active accounts and payment-side records (ADR 0002 phase 2).

### A4. Legal documents register (Master Admin)
- **Purpose:** publish FLOQR policies and contracts and keep a record of each published version.
- **People:** FLOQR staff with Master Admin access (no patrons).
- **Data:** document text; staff uid of the last editor and of each publisher; publish reason; SHA-256 of the text.
- **Retention:** while in force plus 7 years after a version is replaced. No TTL: no patron data. Owner-approved 12 Dec 2026.
- **Access:** drafts and versions Master Admin only; versions immutable; live text public at `legal.html`.
- **Bulk download / upload (s3.4.061):** the Download-all file holds document text only (no staff uids, reasons or version history); upload saves drafts only.
- **ADR:** `docs/adr/0003-legal-documents.md`.

### A5. Retention settings changes (Master Admin)
- **Purpose:** record who set each retention period, when, and why (accountability, ISO 27001 A.5.33 / SOC 2 CC6.5).
- **Data:** period values, `confirmedBy` (name), `confirmedAt`, `counselReview` (`later` | `done`), reason, staff uid. Stored in `privacySettings/retention` and `privacySettings/retention/history` (server-only).
- **Counsel review:** a "review later" flag; it does not block the settings from taking effect.
- **Retention:** 7 years after the change. No TTL: no patron data. Owner-approved 12 Dec 2026.
- **Age Rules (s3.4.066):** the same pattern for per-country minimum ages: `privacySettings/ageRules` and `privacySettings/ageRules/history` (reason, staff uid). No patron data.

### A6. Si-nema ad network listings (beta, s3.4.047)
- **Purpose:** let businesses and advertisers pay FloqMedia to appear in patrons' Si-nema films (their place or brand as a stencil, or their creative on FloqMedia ad surfaces), and let FloqMedia check their rights before a listing is offered to films.
- **Legal basis:** performance of the contract the business requests (Art. 6(1)(b)); keeping licence and payment evidence for disputes (Art. 6(1)(f), Art. 17(3)(e)). _Counsel to confirm._
- **People:** signed-in FLOQR account holders listing for a business, club, promotion group or themselves (Si-nema beta testers while the feature is gated); the person who signs the licences.
- **Data:** business or advertiser name and description, optional website, stencil tag or brand-kit / creative upload paths, scene categories, cities, exclusions, tags, portrayal rules, licence acceptance with signer name and role and licence version, price quote, status, FloqMedia review checklist and reason; private record: owner uid, account email, Stripe customer / subscription / checkout ids.
- **Not collected:** card details (Stripe holds them), IP address, birth date, ID documents.
- **Recipients:** FloqMedia Master Admins (review); Stripe (payment). Not shown to patrons until Phase 2 casts an approved listing into a film, and then only the brand, never the contact details.
- **Transfers:** US (`us-central1`, Stripe US/EU) today; EU region with the rest of the platform per `gdpr-data-residency.mdc`.
- **Retention:** drafts 90 days after the last edit; unpaid checkouts 30 days; pending and live listings 3 years after the last change (refreshed while the listing is in use); rejected, cancelled or expired listings 2 years. Firestore TTL on `expireAt` for `sinemaAdListings` and `sinemaAdListingPrivate`. Payment orders and invoices follow A3.
- **Security:** both collections are Functions-only (no client reads or writes, rules test); Si-nema feature gate; review needs a Master Admin SOS2FA session; every change goes to `adAuditLogs`.
- **Rights:** export and erasure through My Privacy (`privacy-dsar-functions.js` → `sinema-listing-privacy.js`). Erasure deletes unpaid listings and reduces paid ones to a tombstone without name, contact, signer or owner uid.
- **ADR:** `docs/adr/0004-sinema-ad-network-listings.md`.

### A7. DOOH test feed (Master Admin, test only)
- **Purpose:** test FLOQR screens against a simulated programmatic DOOH exchange (OpenRTB 2.6) before connecting a real one.
- **People:** FLOQR staff with Master Admin access. Signed-in patrons see test ads in the app's venue search and ShoutOut splash when staff turn the app feed on, but nothing about them is stored: the app sends only the surface name.
- **Data:** the app-feed switch (`doohSimSettings/feed`: on or off, surfaces, time, staff uid) and a per-minute play counter (no uid); app splash plays in `doohFeedPlays`, stored only once the ad has shown (surface, time, house test campaign, price; no uid, device or location); test screen setups (screen and venue names, city, venue type, size, audience estimate and how it was made); ad requests and plays (screen id, times, house test campaign, price, impressions); staff uid of whoever made each change. No patron data, device ids, IP addresses or locations finer than a city.
- **Retention:** plays (screen and app splash) 90 days; screen setups 1 year after the last change; the app-feed switch is one settings document kept while the feature exists. Firestore TTL on `expireAt` for `doohSimPlays`, `doohFeedPlays` and `doohSimScreens`.
- **Access:** Functions-only collections. Master Admin works through callables, and staff writes need SOS2FA. Any signed-in patron's app can fetch a test ad and report it shown (`doohFeedSplashAd`, `doohFeedSplashPlayed`); these write only an app play with no uid, only for the surface's current house ad, capped at 60 a minute across all users.
- **ADR:** `docs/adr/0005-dooh-simulated-feed.md`.

### A8. Google Ad Manager test slot (staff only, test only)
- **Purpose:** let FLOQR staff see a Google Ad Manager (GPT) ad in the app's venue search and ShoutOut splash before any patron rollout.
- **People:** FLOQR staff with Master Admin access. Patrons never get the slot.
- **Data FLOQR stores:** the switch (`adGamSettings/test`: on or off, surfaces, ad unit path, time, staff uid). The staff member's consent choice stays in their own browser (local storage).
- **Data Google receives:** the ad request from the staff device (IP address, user agent, page URL, cookies Google may set), only after the staff member allows it. FLOQR sends no profile, uid or location; ads are non-personalized.
- **Retention:** 1 year after the last change (Firestore TTL on `expireAt`); when it expires the slot is off.
- **Access:** Functions-only collection; Master Admin through callables; changes need SOS2FA and are audited.
- **ADR:** `docs/adr/0006-gam-test-slot.md`.

### A17. FloqMedia Ads and the ad-source order (s3.5.001)
- **Purpose:** show advertisers' FloqMedia Ads campaigns in FLOQR's ad spaces (ShoutOut splash, venue search, Translate's lobby and waiting screens) and give advertisers honest view and click totals. FloqMedia Ads fill each space first; Google Ad Manager, Meta Audience Network (FLOQR app only), the DOOH test feed and house ads fill what is left, in that order.
- **People:** patrons who see an ad; advertisers who buy campaigns.
- **Data FLOQR stores:** campaign totals (`adStats`, `adStatsDaily`: views and clicks per campaign, slot and day, no patron identifier). To stop double counting: `adEventDedupe` (a hash of campaign, viewer key, event and time window) and `adEventThrottle` (a hash of the viewer key, a count, a window start). The viewer key is the uid when signed in, otherwise a hash of IP address and user agent; only its hash is stored. Ad matching uses the patron's own profile tags in the browser and honours the opt-out in My Privacy and GPC (see the privacy page, Do Not Sell or Share).
- **Legal basis:** legitimate interests (Art. 6(1)(f)) in funding the free service with ads and giving advertisers accurate totals; the opt-out applies to tag-based matching.
- **Recipients:** Google (Firebase). Advertisers receive totals only. Google and Meta receive nothing from patrons until a consent tool (CMP) is in place and the owner's accounts exist; the Google slot stays staff-only (A8), and Meta serves only inside native apps.
- **Transfers:** US today (us-central1); EU patron data moves with the rest of Firestore to the EU before public launch.
- **Retention:** dedupe keys 1 hour, throttle rows 10 minutes (Firestore TTL on `expireAt`, groups `adEventDedupe` and `adEventThrottle` in Master Admin → Legal & Retention). Totals have no personal data and are kept with the campaign.
- **Rights:** nothing to export or erase per patron beyond hashed keys that are gone within a day; the opt-out stops tag-based matching.
- **Security:** Functions-only collections (`firestore.rules`); creatives and links must be https; advertiser links open with `rel="noopener noreferrer sponsored"`.
- **Ad server (s3.6.100, ADR 0063, off):** chooses the ad on the server from the same profile tags, with the same opt-outs, and never uses the profile of someone under 18 or of unknown age. The page sends the ad space and venue; the server reads the signed-in person's own profile and saves nothing about the choice. Counting writes the same two short-lived collections, with a keyed hash of the viewer (kept 1 hour at most), and totals with no patron identifier: `adHourly` (35 days, Firestore TTL) and `adDaily` (kept with the campaign). While side-by-side counting is on (s3.7.001), each paid ad view is counted by both counters. The advertiser's page receives a random-looking click id that holds no patron detail and isn't saved.
- **ADR:** `docs/adr/0018-ad-sources.md`.

### A9b. BOT DEE chat: export and deletion (s3.6.007)
- **Stores:** `botDeeThreads/{uid}` with its subcollections, and `botDeeExecutions` by owner.
- **Rights:** full export from both BOT DEE settings and My Privacy; "Delete saved history" keeps approved facts, research items and settings; account deletion removes all.
- **ADR:** `docs/adr/0041-botdee-chat-data-rights.md`.

### A9c. BOT DEE chat history (Clr and New chat, s3.6.028)
- **Purpose:** let a patron clear the chat and find the whole old chat again under Chats.
- **Legal basis:** providing the service the patron requested (Art. 6(1)(b)). _Counsel to confirm, including the open-ended retention._
- **People:** signed-in patrons who chat with BOT DEE.
- **Data:** every message of their chats (`botDeeThreads/{uid}/events`); per cleared chat its first line as a label, the time, and which messages belong to it (`savedChats`). A message may hold whatever the patron typed.
- **Recipients:** Google (Firebase) as processor. Cleared chats are never sent to Gemini again.
- **Transfers:** US today (us-central1); moves with the rest of Firestore to the EU for EU patrons before public launch.
- **Retention:** no end date (owner decision, 27 Dec 2026): until the patron deletes the history or the account. Before s3.6.028 only the newest 24 messages were kept.
- **Rights:** exported and erased with the BOT DEE chat (A9b); "Delete saved history" removes all of it.
- **ADR:** `docs/adr/0046-botdee-clear.md`.

### A9a. VIP Door Pass order in BOT DEE chat
- **Purpose:** put together the order the patron asked for and confirm it before a payment link is made.
- **Legal basis:** steps the patron requests before a contract (Art. 6(1)(b)). _Counsel to confirm._
- **People:** signed-in patrons who ask BOT DEE for a VIP Door Pass.
- **Data:** club id, night, number of passes, last step and time, in `botDeeThreads/{uid}.headlessDoorDraft`. No card data.
- **Recipients:** Google (Firebase) as processor. No AI call reads this field. Stripe receives the order only after "yes".
- **Retention:** used for 30 minutes at most; removed when the order ends or the subject changes, otherwise with the chat thread.
- **Rights:** export and erasure through My Privacy (`privacy-dsar-functions.js` → `botdee-privacy.js`).
- **ADR:** `docs/adr/0034-passes-vault.md`.

### A9. BOT DEE "What's New" log (`waslastlyRequested`)
- **Purpose:** when a patron asks BOT DEE "what's new", show only the features added since they last asked.
- **Legal basis:** performance of the service the patron requests (Art. 6(1)(b)). _Counsel to confirm._
- **People:** signed-in patrons who ask BOT DEE what's new.
- **Data:** per uid, for BOT DEE and for FloqR separately: when the patron last asked and when BOT DEE answered (two timestamps each). Stored in `botDeeWhatsNewSeen/{uid}`.
- **Not collected:** the question text (kept only by the normal chat history, if the patron turned it on), IP address, email, phone.
- **Recipients:** nobody else; Google (Firebase) as processor. No AI call on this data.
- **Transfers:** to the US today (Firestore us-central1). It is a two-timestamp record, so it can move to EU Firestore with the rest of the patron's data before public launch.
- **Retention:** 12 months after the last ask, enforced by Firestore TTL on `expireAt`.
- **Security:** Functions-only reads and writes (`firestore.rules`, tested in `rules-tests/firestore-botdee-knowledge.test.js`).
- **Rights:** export and erasure through My Privacy (`privacy-dsar-functions.js` → `botdee-privacy.js`).
- **ADR:** `docs/adr/0007-botdee-knowledge.md`.

The BOT DEE knowledge documents themselves (`botDeeKnowledge`: About, features, pronunciation, founder bio, current facts) are owner-approved product copy with no patron data. Gemini proofreads and translates them; the owner approves every version in Master Admin → Features Mgmt → BOT DEE → Knowledge before BOT DEE uses it.

### A10. BOT DEE patron feedback
- **Purpose:** pass a patron's feedback, suggestion or bug report to the FloqR team, after BOT DEE reads it back and the patron says yes; and, only if the patron agrees, let the team contact them about it.
- **Legal basis:** the patron's request (Art. 6(1)(b)); keeping a copy to follow up is legitimate interest (Art. 6(1)(f)); sharing their email or phone with the team is consent (Art. 6(1)(a)), asked each time. _Counsel to confirm._
- **People:** signed-in patrons who give feedback through BOT DEE (chat or voice).
- **Data:** `botDeePatronFeedback/{id}`: uid, their words, language, chat or voice, app version, time, mail log id, and their contact choice (email / phone / both / none — not the address). `botDeePatronFeedback/state_{uid}`: the open draft and today's send count. No name or IP stored. The email itself carries the account email and/or phone only when the patron chose to be contacted.
- **Recipients:** the FloqR team at feedback@floqmedia.com (email by SendGrid; the mail log keeps no body). Google (Firebase) as processor. No AI call on the feedback text.
- **Transfers:** to the US today (Firestore us-central1, SendGrid). Moves to EU Firestore with the rest of the patron's data before public launch.
- **Retention:** sent copies 12 months after sending; the draft 1 hour after the last change (end of day once something was sent, for the daily limit). Firestore TTL on `expireAt`. **Mailbox copy:** the email in feedback@floqmedia.com is outside FLOQR's erasure; the notice tells patrons to write to that address to have it deleted. _Owner: set a mailbox retention period (suggested 12 months) and who handles those requests._
- **Limits:** 5 sends per patron per day; 2,000 characters.
- **Security:** Functions-only (`firestore.rules`, `rules-tests/firestore-botdee-knowledge.test.js`).
- **Rights:** export and erasure through My Privacy (`botdee-privacy.js`). Erasure does not recall an email already delivered to the feedback mailbox; the email carries only the uid.
- **ADR:** `docs/adr/0008-botdee-feedback-and-style.md`.

Gen Z / Gen Alpha style mirroring (same ADR) stores nothing: BOT DEE reads the patron's recent messages in the current conversation to decide how to talk.

### Venue floor-map drafts from Spatial Studio (s3.4.050)
- **Purpose:** a venue admin or Master Admin publishes a floor plan made in FloqMedia Spatial Studio to a FloqR venue as a draft, to build the VIP reserV map from later (owner decision Dec 13 2026).
- **Data:** `venueFloorMapDrafts/{clubId}`: plan SVG, size in metres, scale (measured or estimated), Studio project id and revision, and the publisher's role. **No uid, email or IP.** Venue business data, not patron personal data.
- **Access:** Functions-only. Master Admin for any club; venue admins for clubs they manage.
- **Retention:** one draft per venue, replaced on each publish and deleted on Discard; otherwise 180 days (Firestore TTL on `expireAt`, policy for `venueFloorMapDrafts` switched on by the owner).
- **Turned on (s3.4.051):** the venue admin draws each bookable section on the draft and fills in name, type, most guests, guests included, minimum spend, deposit and extra-guest fee (all required), confirms, and turns it on. `venueFloorMaps/{clubId}` then holds the VIP reserV plan and pricing catalog (publisher role only, no uid, email or IP). It stays while the map is in use; Turn off sets it to "off" and it is deleted 180 days later (TTL on `expireAt`). Venues with a FloqR-made static VIP map cannot turn one on. Business data, not personal data.
- **ADR:** `docs/adr/0009-venue-floor-map-drafts.md`.

### A11. BOT DEE: friends' first names, with the friend's own consent (Release 2 C)
- **Purpose:** let BOT DEE remember the first name of a patron's friend, so he can talk about that friend in later conversations, only after the friend agrees.
- **Legal basis:** the friend's consent (Art. 6(1)(a)), given in their own language on the consent page (with an 18+ confirmation) or spoken aloud and recorded as proof; withdrawable at any time. _Counsel to confirm._
- **People:** friends of signed-in patrons (18+), who may not have a FloqR account; the patron who asked.
- **Data:** `botDeeNameConsents/{id}`: requesting patron's uid, the friend's first name, the friend's language, method (page or verbal), statement version and text, status, times, a one-time invite token while pending, and a hash of the withdrawal token. `botDeeConsentProof/{id}`: the statement agreed to, language, 18+ confirmation and time; for verbal consent, the audio clip and its transcript.
- **Not collected:** face, photo, voiceprint or any biometric template; contact details; IP address. BOT DEE never identifies people from the camera or a voice. Face and voice recognition (Phase 2) wait for legal review.
- **Recipients:** nobody else. Google (Firebase; Gemini for verbal consent only, to transcribe the clip and check it is a clear yes, with the instruction not to identify or describe the speaker).
- **Transfers:** to the US today (Firestore us-central1, Gemini). EU friends' data moves to EU Firestore and the Gemini check to Vertex AI EU before public launch.
- **Retention:** pending 24 hours; granted 12 months, after which BOT DEE forgets and must ask again; declined, withdrawn or forgotten = deleted at once. Firestore TTL on `expireAt` for both collections.
- **Rights:** the friend withdraws with the link shown after agreeing (QR on the patron's screen for verbal consent), which deletes the name and the proof at once; other requests via the privacy contact. The patron's export lists the names they asked for (not the friend's voice clip); the patron's erasure deletes them with their proofs. The patron can say "forget Amara" at any time.
- **Security:** Functions-only (`firestore.rules`, tested); invite tokens are 192-bit and single-use; withdrawal tokens are stored hashed.
- **DPIA:** advisable before public launch (voice recordings of non-users). _Owner + counsel._
- **ADR:** `docs/adr/0010-botdee-name-consent.md`.

### A12. BOT DEE Skills, Phase 1 (house skills from the FloqMedia, Jadz Holdings and SPAAVS websites)
- **Purpose:** let BOT DEE answer questions about companies, services and partner offers from approved text. Phase 1 holds only FloqR's own house skills; selling skills to third parties and patrons (Phase 2) will update this entry.
- **Data:** public business copy (`botDeeSkills/{id}`: name, keywords, typed text or website address and pages, an 11-language summary, the approved snapshot and who approved it). Website text itself is not stored, only a hash to detect changes and the page addresses. Gemini is told to leave out people's names, phone numbers, emails and street addresses.
- **Usage counts:** `botDeeSkillUsage/{id}_{yyyymm}`: chat and voice answer counts per skill per month. No patron identifier, no question text.
- **Staff data:** `botDeeSkillSettings/global` keeps the email of the Master Admin who ticked "Email me when new text waits for approval" (their own sign-in email, never typed in) and who last made a webhook key.
- **Legal basis:** legitimate interests (Art. 6(1)(f)) for the staff email: the admin opts in and out themselves. The skill copy and usage counts are not personal data.
- **Recipients:** Google (Firebase; Gemini to summarize, correct and translate); SendGrid for the approval email.
- **Transfers:** US today (us-central1, Gemini, SendGrid). No patron data is involved.
- **Retention:** skill text is kept while the skill exists; a non-house skill's text and usage counts are deleted with it. Usage counts expire after 25 months (Firestore TTL on `expireAt`). The notify email is deleted the moment the admin unticks the box. The webhook key is stored only as a SHA-256 hash and replaced when a new one is made.
- **Respecting websites:** at most three pages per skill once a week (plus manual or webhook runs, at most every 10 minutes), user agent `FloqR-BOTDEE-SkillsBot`, robots.txt honoured, public https addresses only.
- **ADR:** `docs/adr/0012-botdee-skills.md`.

### A13. Patron account profile at sign-up (s3.4.069)
- **Purpose:** create the patron's FLOQR account and let friends (Mingl) and BOT DEE address them.
- **Data (required at sign-up):** first name, last name, Mingl name (handle), email, cell phone (`users/{uid}`). These fields already existed (Profile & Settings); s3.4.069 only asks for them on the sign-up page. A patron who signed in by phone OTP may type an email, stored in the existing `email` field. Optional details are unchanged.
- **Lawful basis:** contract (account); optional details: consent by choosing to fill them in.
- **Retention:** while the account exists; deleted on account deletion (receipts per A3). DSAR export and erasure already cover `users/{uid}`.
- **ADR:** `docs/adr/0013-profile-step-and-back-navigation.md`.

### A16. Owner-confirmed account link ("Duplicate account detected. Know this person?", s3.4.087)
- **Purpose:** when a sign-in (for example SMS) matches an older account of the same person, let that person link the two themselves instead of keeping a duplicate, and sign in to the older one from then on.
- **Data:** `accountLinkRequests/{id}`: the two uids, which kind of identifier was masked (email or mobile), number of tries, status, timestamps. The identifier itself is never stored in the request, never sent to the app in full (only a masked hint, for example `b••••••n@g••••.com`), and never logged. The merge itself is the existing account merge (audit entry `account.linked_by_owner`).
- **Legal basis:** performance of the contract (Art. 6(1)(b)): the patron asks to use one account. Security of the old account is Art. 32: a stranger must know the full identifier, sign in to the old account within 5 minutes, and has three tries before a 24-hour lock.
- **Recipients:** Google (Firebase Authentication and Firestore). No one else.
- **Transfers:** US today (us-central1); EU patron data moves to EU Firestore before public launch, same as the account merge.
- **Retention:** requests expire after 15 minutes (Firestore TTL on `expireAt`, group `accountLinkRequests` in Master Admin → Legal & Retention). The audit entry follows the account-merge audit retention.
- **Rights:** access and erasure are covered by the account export and erasure; requests are gone within 15 minutes anyway.
- **Security:** Functions-only (`firestore.rules`, tested). 192-bit request ids bound to the signed-in uid. Auth accounts are never deleted.
- **ADR:** `docs/adr/0017-owner-confirmed-account-link.md`.

### A15. Cloud Usage counters (Master Admin → Diagnostics → Cloud Usage, s3.4.082)
- **Purpose:** let the owner see consumption of paid services (Gemini calls and tokens by feature, Anam minutes against the plan) to avoid running out of credits.
- **Data:** `cloudUsageDaily/{yyyy-mm-dd}_{feature}`: feature name, UTC day, call count, input and output token totals. `cloudUsageSettings/anam`: plan minutes and reset day. **No patron identifier, no prompt, no reply, no IP.** Not personal data.
- **Anam minutes** are read live from Anam's sessions API with the existing key and are not stored by FLOQR. Anam holds the session records under its own terms (A-listing under processors).
- **Legal basis:** legitimate interests (Art. 6(1)(f)) in running the service; no personal data involved, so no patron notice, export or erasure is needed.
- **Recipients:** Master Admin only (Functions-only collections, `firestore.rules` server-only). Google (Firebase).
- **Transfers:** US today (us-central1). Counters hold no EU patron data, so they stay where they are.
- **Retention:** about 13 months (400 days), enforced by Firestore TTL on `expireAt` for `cloudUsageDaily` (owner switches the policy on, list below).
- **DSAR:** nothing to export or erase, because nothing links to a person; `functions/cloud-usage.test.js` asserts the counter has no uid field.
- **ADR:** `docs/adr/0016-cloud-usage.md`.

### Device storage: Spatial Studio sign-in consent (s3.4.048)
- **Purpose:** after a patron presses Continue on the FloqR sign-in page for FloqMedia Spatial Studio, later Studio sign-ins on the same browser go straight through (owner decision Dec 12 2026: "same as FloqR").
- **Data:** one `localStorage` entry on the FloqR origin, `floqr-oidc-consent:<client_id>:<uid>`, whose value is an expiry time. Nothing is sent to or stored on FloqR servers.
- **Retention:** 90 days, or until the patron presses Cancel on that page. Clearing site data removes it.
- **Legal basis:** strictly necessary for the sign-in the patron asked for. _Counsel to confirm; privacy.html wording waits on counsel (Master Admin legal page)._

### SMS notification consent (sms-consent.html, corrected in s3.6.002)
- **Data:** `users/{uid}` `smsNotificationConsent`, its time and source, `notifySms`; a `privacyConsents` row per save.
- **Change:** granting SMS consent no longer sets `marketingSmsConsent`. Withdrawing, or unticking SMS notifications in My Privacy, turns the consent off.
- **Lawful basis:** consent. No new data, recipient or retention period.

### A29. Event and offer messages, and stopping them (s3.6.038, ADR 0048)
- **Purpose:** send events and offers only to patrons who agreed, on the channels they ticked, and never write again to someone who said stop.
- **Legal basis:** consent for the messages (Art. 6(1)(a)); legal obligation and legitimate interest for keeping the stop (Art. 6(1)(c) and (f), Art. 21(3)). _Counsel to confirm per country._
- **Data:** on `users/{uid}`: `marketingEmail`, `marketingEmailAt`, `marketingSmsConsent`, `marketingWhatsApp`, `marketingInbox`. `messageOptOuts/{SHA-256 of the phone or email}`: channels, how it came in, time. No number or address. A `privacyConsents` row per change.
- **Recipients:** Twilio (texts, WhatsApp) and SendGrid (email) as processors.
- **Retention:** choices with the account; a stop 5 years (`expireAt` + automatic deletion).
- **Residency:** US today (us-central1); EU residency is not yet in place.
- **Rights:** choices and stops are in the My Privacy export. Account deletion removes the choices and keeps the hashed stop, so a deleted account is not written to again.
- **ADR:** `docs/adr/0048-message-opt-outs.md`.

### A30. Event tracking (s3.6.067, ADR 0054)
- **Purpose:** count how FloqR's features are used, and see which ad led to a booking.
- **Legal basis:** consent (Art. 6(1)(a)); consent for keeping an id on the device. Patrons who confirmed they live in the US: notice when they confirm the country, and an opt-out in My Privacy. 18 or over only. _Counsel to confirm per country, including US state laws._
- **Country of residence:** `users/{uid}.residenceCountry` and `residenceConfirmedAtMs`, required and confirmed by the patron. Purpose: apply the right privacy rules. Kept with the account, exported with it, removed on deletion, not shown to other patrons.
- **European connection (s3.6.078):** a patron who lives in the US and has not answered is asked first when connecting from Europe. The browser asks GeoJS for the country of the connection (GeoJS sees the IP address; FloqR neither receives nor stores it), or uses the device time zone. Kept: `trackingIds/pause_{uid}`, a note without place or IP address that counting waits for an answer: one day (`expireAt` + automatic deletion), or until the next page opened outside Europe. Nothing is kept on the account (s3.6.089). Exported and erased with the rest.
- **Data sent to Segment:** a random id, the event and its listed fields (`EVENTS` in `functions/event-tracking.js`): page name, kind of referring site, kind of search and range of results, languages and length of a Translate chat, ShoutOut template, venue, paid booking amount, simulated or real ride. Mingl: a city's hourly count of ten or more, with no person. No name, contact details, IP address, typed words or record ids.
- **Data kept in FloqR:** `trackingIds/{uid}` (random id) and `adClicks/{id}` (uid, ad network, its click id, time). A visitor's answer, a random id and an ad click stay on their own device. A `privacyConsents` row per answer of a signed-in patron.
- **Recipients:** Twilio Segment as processor. Data processing agreement: to be accepted by the owner before switch-on.
- **Retention:** `trackingIds` 13 months, then a new id; `adClicks` 90 days (`expireAt` + automatic deletion); on the device 180 days. In Segment: the workspace's retention setting, to be set by the owner before switch-on.
- **Residency:** Segment stores in the US. EU storage is not in place and must be settled before launch in Europe.
- **Rights:** My Privacy export includes the random id and ad clicks. Account deletion erases both, after which FloqR can't tell which events were the person's. An erasure request that also names Segment is done by hand in Segment with the id from the export.
- **ADR:** `docs/adr/0054-event-tracking.md`.

- **Switches (s3.6.096, ADR 0062):** `trackingSettings/global` and `adControls/global` hold no personal data. Each change is logged in `featureServiceAuditLogs` with the Master Admin's account id, email, reason, time, shortened and hashed IP address and browser. Purpose: security and accountability (legitimate interest). Kept 7 years like the rest of that log; Master Admin only.

### A31. ShoutOut evidence log (s3.6.055, ADR 0055)
- **Purpose:** show who sent, changed, approved or removed a ShoutOut (a public post), what it said and when, if it is disputed, abusive or part of a legal case.
- **Legal basis:** legitimate interest in security and in establishing or defending legal claims (Art. 6(1)(f), Art. 17(3)(e)). _Counsel to confirm._
- **People:** patrons who send ShoutOuts; venue staff and FLOQR staff who approve, change or look at them.
- **Data:** `shoutoutEvidence`: action, time, status, venue, reference, SHA-256 fingerprints; no name, contact, text or IP address. `shoutoutEvidenceDetails`: account id, email, phone, sign-in method, the ShoutOut's text and media link. `shoutoutEvidenceSources`: IP address and browser.
- **Access:** Functions-only. Master Admin opens one ShoutOut at a time, and each opening is recorded.
- **Retention:** 7 years; IP address and browser 12 months; identity, text and IP address 90 days after the account is deleted. A legal hold pauses this for one ShoutOut. `expireAt` + automatic deletion. IP addresses on older ShoutOut records are taken off daily; on the older compliance log they are cleared at 12 months.
- **Processors:** Google Firebase / Google Cloud. Cloud Logging gets the entry number and hash only.
- **Residency:** US today (us-central1); EU residency is not yet in place.
- **Rights:** My Privacy export lists the person's own events, IP addresses included; other people are shown as "venue staff or FLOQR".
- **ADR:** `docs/adr/0055-shoutout-evidence-log.md`.

### A32. Checkout IP addresses (s3.6.059, ADR 0056)
- **Purpose:** answer card disputes and payment fraud.
- **Legal basis:** legitimate interest in preventing fraud and defending claims (Art. 6(1)(f)). _Counsel to confirm._
- **People:** anyone who starts a FLOQR checkout.
- **Data:** `paymentIpLog`: order id, account id, order type, IP address, browser, time. The order itself holds only the two-letter billing country, for sales tax.
- **Access:** Functions-only. Master Admin opens one order at a time with a reason, and each opening is recorded.
- **Retention:** 12 months after the checkout, or 120 days after a booked event if that is later. Paused while a card dispute is open. 120 days after the account is deleted. `expireAt` + automatic deletion. Addresses on older orders and receipts are moved or removed by the daily job `cleanPaymentIpsDaily`.
- **Processors:** Google Firebase / Google Cloud. Stripe collects its own fraud data as a payment processor.
- **Residency:** US today (us-central1); EU residency is not yet in place.
- **Rights:** listed in the My Privacy export (`paymentIps`).
- **ADR:** `docs/adr/0056-payment-ip-and-text-approvals.md`.

### A33. Free ShoutOuts at bars (s3.6.079, ADR 0059)
- **Purpose:** let people at a bar put a short message on its screen, one free per person, bar and wait; keep unsafe messages off the screen.
- **Legal basis:** performing the service the person asks for (Art. 6(1)(b)); legitimate interest in preventing abuse for the limit and the evidence log (Art. 6(1)(f)). _Counsel to confirm._
- **People:** guests of a bar (18 or over is not checked separately), FloqR users, venue staff who approve.
- **Data:** the words, the name shown, the bar and the time (`shoutouts`, marked `freeShoutout`; a guest is only a random id there). `freeShoutoutGuests`: confirmed phone number or email. `freeShoutoutGuestCodes`: hashed code and tries. `freeShoutoutTurns`: one-way code of person and bar. `freeShoutoutSends`: hashed key of the sender's status page. The evidence log (A31) holds who sent it and from which IP address.
- **Automatic check:** at bars in the United States Gemini gets the words and the name, never contact details. Master Admin chooses per bar whether a person or Gemini decides; what Gemini is unsure of goes to a person. Elsewhere nothing goes to Gemini and a person decides.
- **Access:** Functions-only. Venue staff see the words and the name, not who sent it.
- **Recipients:** freeshoutouts.app passes requests on and stores none of this. The words and the name are public on the bar's screen.
- **Processors:** Google Firebase / Google Cloud and Gemini API; Twilio and SendGrid for one-time codes; Microsoft Azure for the website.
- **Retention:** ShoutOut 12 months; its evidence, IP address included, 12 months; guest contact and codes 2 hours; turn 10 minutes after the wait; status key 30 days. `expireAt` + automatic deletion.
- **Residency:** US today (us-central1). EU residency is not yet in place, so bars in the EU stay off until it is.
- **Rights:** My Privacy export (`freeShoutouts`, `shoutoutEvidence`). Account deletion deletes the ShoutOuts; the evidence goes within 90 days. A guest has no account and writes to the privacy contact with the ShoutOut's reference.
- **ADR:** `docs/adr/0059-free-shoutouts.md`.

### A36. Mingl messaging and Ringl Codes (s3.7.012, ADR 0066)

- **Purpose:** let two patrons connect with a code and message each other, translate their chat or ask BOT DEE when both want that, and report a message.
- **Legal basis:** performing the service the person asks for (Art. 6(1)(b)); consent of both people for translation and BOT DEE (Art. 6(1)(a)); legitimate interest in keeping people safe for reports and limits (Art. 6(1)(f)). _Counsel to confirm._
- **People:** patrons aged 18 or over.
- **Data:** messages, pictures and matches (`chatMessages`, `chatRooms`, `minglConnections`); who agreed to translation and BOT DEE, when, and each person's reading language (on `chatRooms`); codes (`ringlCodes`, `ringlSettings`); saved Ringls (`ringlSaved`); requests with a short message (`ringlRequests`); a reported message, who sent it, who reported it and why (`minglReports`); counts per patron (`minglThrottle`); emoji skin tone (`users.languageSettings.emojiSkinTone`), never used for matching or ads.
- **Access:** the two people in the chat. Everything under Ringl and reports is Functions-only. Staff see a reported message after the second sign-in step, and each visit is logged.
- **Recipients:** the other person in the chat. When both agreed, Google Gemini gets messages sent after that: for translation the words only, for BOT DEE the question and recent messages with the names shown in the chat. Contact details are never added.
- **Processors:** Google Firebase / Google Cloud and Gemini API.
- **Retention:** messages until unsent or the account is deleted; requests 30 days; reports 1 year while open, 180 days after a decision, 90 days after the sender's account is deleted; counts up to 1 day. `expireAt` + automatic deletion. FLOQR stores no translations.
- **Residency:** US today (us-central1). Translation and BOT DEE stay off when either person lives in the EU, EEA, UK or Switzerland, or gave no country, until Gemini's EU address is in use.
- **Rights:** My Privacy export (`mingl`): what the person sent, matches, codes, requests and reports they made. Account deletion removes their messages, pictures, codes, matches and requests and closes the chats.
- **ADR:** `docs/adr/0066-mingl-messaging.md`.

### A37. Private Mingl chats (s3.7.013, ADR 0067)

- **Purpose:** lock messages between two patrons so that FLOQR can't read them.
- **Legal basis:** performing the service the person asks for (Art. 6(1)(b)); security of processing (Art. 32). _Counsel to confirm._
- **People:** patrons aged 18 or over.
- **Data:** locked messages and pictures (`chatMessages.sealed`, files under `mingl-chat/`); public keys and dates of a patron's phones and computers (`minglPrivateDevices`, `minglPrivatePackages`); who is in a chat's group and its locked changes (`minglPrivateRooms`, `minglPrivateCommits`, `minglPrivateWelcomes`); which message a new phone asked for again (`minglPrivateResends`); a locked backup that only the patron's passkey or recovery key opens (`minglPrivateBackups`, `minglPrivateHistory`); counts (`minglPrivateThrottle`).
- **What FLOQR still sees:** who writes to whom, when, how often, the size of each message, and how many devices each person has.
- **Access:** all nine collections are Functions-only. Nobody at FLOQR holds a key.
- **Recipients:** as in A36. The patron's phone sends the opened words for a translation, a BOT DEE question or a report, for that one job. FLOQR stores them only for a report.
- **Retention:** packages 90 days; group changes 120 days; invitations 90 days; requests to send again 30 days; counts up to 1 day, by `expireAt` + automatic deletion. Devices, groups and backups until removed or the account is deleted.
- **Residency:** US today (us-central1).
- **Rights:** My Privacy export (`minglPrivate`) lists devices and backup methods. The words are locked, so the patron saves them from Chat settings on their own phone. Account deletion removes everything above.
- **ADR:** `docs/adr/0067-private-mingl-chats.md`.

### A38. FLOQR Beta sign-in (s3.7.014, ADR 0068)

- **Purpose:** let people on the one beta list open the beta version with their FLOQR account.
- **Legal basis:** performing the beta agreement the person accepted (Art. 6(1)(b)). _Counsel to confirm._
- **People:** beta testers and Master Admins aged 18 or over. Residents of the EU, UK, EEA and Switzerland are refused until the EU project is ready.
- **Data:** live site: hash of a one-time code and the account ID (`betaSiteCodes`). Beta site: account ID and name (Firebase Authentication), a copy of the beta row with the last sign-in time (`betaTesters`), and what the person enters there.
- **Access:** `betaSiteCodes` is Functions-only. AI agents may not open testers' messages or records.
- **Recipients:** none outside FLOQR. Google Cloud stores both sites.
- **Retention:** code 1 hour or when used, by `expireAt` + automatic deletion. Beta data 30 days after the last sign-in, by the daily `sweepBetaSite`.
- **Residency:** US (us-central1).
- **Rights:** My Privacy on each site exports and deletes that site's data. Deleting the live account ends beta access within 12 hours; the beta data goes with the 30-day rule.
- **Device storage:** `floqr-beta-consent:{account ID}` (localStorage, 90 days): the person pressed Open FLOQR Beta before. `floqr.betaSignIn` (sessionStorage): the secret of a sign-in in progress.

### A39. Requests to see a patron's details (s3.7.015, ADR 0069)

- **Purpose:** ask a patron before anyone at FLOQR sees their details, and keep proof of who was allowed what.
- **Legal basis:** consent to the viewing (Art. 6(1)(a)), withdrawn with Stop; legitimate interest and accountability for the record (Art. 6(1)(f), 5(2)). _Counsel to confirm._
- **People:** patrons who are asked; the Master Admin who asks.
- **Data:** `dataAccessRequests`: account IDs, kinds of detail, reason, note, answer, times. Never the details. An Inbox row for the request and for each opening. The audit log holds the request ID, the kinds and the answer.
- **Older admin screens (s3.7.016):** while the feature is on, Master Admin lists carry a handle or account ID, status and totals, without names, contact details or message text; each search for one patron is in the audit log without what was typed.
- **Access:** server only. The person who asked opens what was ticked, for 15 minutes at a time and 24 hours at most. AI agents never.
- **Recipients:** none today: no sender is connected. Later Twilio (SendGrid) or Microsoft 365 for a message without personal details.
- **Retention:** one year by `expireAt` + automatic deletion; 90 days after account deletion, note removed at once. Inbox rows 30 days.
- **Residency:** US (us-central1).
- **Rights:** My Privacy export (`dataAccess`) and deletion.
- **ADR:** `docs/adr/0069-access-flags-and-data-access-requests.md`.

### A40. Mingl calls (s3.7.018, ADR 0070)

- **Purpose:** let two patrons who matched on Mingl call each other with sound or video.
- **Legal basis:** performing the service the person asks for (Art. 6(1)(b)); security of processing (Art. 32). _Counsel to confirm._
- **People:** patrons aged 18 or over, in a private Mingl chat.
- **Data:** who called whom, in which chat, sound or video, and when it rang, was answered and ended (`minglCalls`); the call that rings for a patron (`minglCallLines`); a line in the chat with the kind of call and its length; a missed-call note in the Inbox; a count of calls (`minglThrottle`). A decline is stored as "not answered".
- **Not stored:** sound, pictures, the call's key, IP addresses. Nothing is recorded.
- **Access:** only the call's two people can read `minglCalls`; only the patron can read their own `minglCallLines` document. Master Admin and AI agents can't read either.
- **Recipients:** LiveKit (call server) passes on the locked sound and picture. It gets a made-up name for each person and call. It sees each phone's IP address and the size and time of the traffic. _A data processing agreement and its retention of those details have to be settled before launch._
- **Retention:** `minglCalls` 1 day after the call; `minglCallLines` until the call ends, 1 day at most; by `expireAt` + automatic deletion. The line in the chat stays as long as the chat.
- **Residency:** US today. Refused when either person lives in the EU, EEA, UK or Switzerland (no European call server yet) or in the UAE (internet calling is regulated there).
- **Rights:** My Privacy export (`minglCalls`) lists the calls of the last day. Account deletion ends a running call and removes the records.
- **ADR:** `docs/adr/0070-mingl-calls.md`.

## TTL policies (owner switches these on)

CI doesn't deploy Firestore indexes or TTL policies, because a full index deploy can delete live indexes. Step-by-step guide: `docs/wiki/Data-Retention-Setup.md`. Run these once in **Google Cloud Shell** (console.cloud.google.com, top-right terminal icon), project `shoutoutdemo-5b402`. They take effect within about a day and only delete documents that have an `expireAt` timestamp.

```bash
gcloud config set project shoutoutdemo-5b402
for g in guestAlertBoards guestAlerts shoutouts sos2faPasskeyChallenges freeShoutoutTurns freeShoutoutGuestCodes freeShoutoutGuests freeShoutoutSends freeShoutoutApiCalls trackingIds adClicks paymentIpLog clubTextApprovals shoutoutEvidence shoutoutEvidenceDetails shoutoutEvidenceSources messageOptOuts translateRooms turns translateBackgrounds translateRoomCodes translateRoomPrivate translateThrottle inboxNotifications ringlRequests minglReports minglThrottle minglPrivatePackages minglPrivateCommits minglPrivateWelcomes minglPrivateResends minglPrivateThrottle minglCalls minglCallLines betaSiteCodes dataAccessRequests privacyTokens sinemaAdListings sinemaAdListingPrivate clubAdSubscriptions adInvoices adCampaignPrivate placeEvents botDeeFounderTold doohSimPlays doohFeedPlays doohSimScreens adGamSettings translateAnchorHistory botDeeWhatsNewSeen botDeePatronFeedback cloudUsageDaily venueFloorMapDrafts venueFloorMaps accountLinkRequests smsRedirectAttempts smsRedirectThrottle adEventDedupe adHourly adEventThrottle pageUpdateLinks pageUpdates providerContacts pageUpdateThrottle botDeeNameConsents botDeeConsentProof; do
  gcloud firestore fields ttls update expireAt --collection-group="$g" --enable-ttl --async
done
gcloud firestore fields ttls list
```

| Collection group | Why it's safe |
|---|---|
| `translateRooms`, `translateRoomCodes`, `translateThrottle`, `translateBackgrounds` | Translate-only collections |
| `turns` | BOT DEE rooms also have a `turns` subcollection, but none of those documents carry `expireAt`, so only Translate turns are deleted |
| `venueFloorMapDrafts` | Only Spatial Studio floor-map drafts; every draft carries `expireAt` (180 days) |
| `venueFloorMaps` | Only maps a venue admin turned off carry `expireAt` (180 days after Turn off); live maps have none |
| `cloudUsageDaily` | Only Cloud Usage counters; every document carries `expireAt` (400 days); no personal data |
| `inboxNotifications` | Only Translate invites and tokenized receipts / ShoutOut status rows of deleted accounts, and Direct Ringl notices (30 days, s3.7.012), carry `expireAt`; every other inbox row has no such field and is untouched |
| `privacyTokens` | Token map for deleted accounts; expires with the last receipt |
| `doohSimPlays`, `doohFeedPlays`, `doohSimScreens` | DOOH test feed only (s3.4.040); every document carries `expireAt` |
| `sos2faPasskeyChallenges` | One-time SOS2FA passkey challenges only (s3.7.010); every document carries `expireAt` (5 minutes) |
| `adEventDedupe`, `adEventThrottle` | FloqMedia Ads view/click counting only (s3.5.001); hashed keys, every document carries `expireAt` (1 hour / 10 minutes) |
| `botDeeWhatsNewSeen` | BOT DEE What's New log only; 12 months after the patron last asked |
| `botDeeFounderTold` | BOT DEE founder-story marker only (a uid key and two timestamps); every document carries `expireAt` (24 hours) |
| `placeEvents` | Events shown on Place SMARTview cards (artist, venue, dates, ticket link, public follower counts); public place info, no patron data; every document carries `expireAt` 1 day after the event ends |
| `translateAnchorHistory` | Translate Anchors change log only (staff uid + reason, no patron data); every entry carries `expireAt` 7 years after the change |
| `botDeePatronFeedback` | BOT DEE feedback copies (12 months after sending) and drafts (1 hour) |
| `botDeeNameConsents` / `botDeeConsentProof` | Friends' first names and proof of their consent; 24 h if not agreed, 12 months after agreeing |
| `pageUpdateLinks`, `pageUpdates`, `providerContacts`, `pageUpdateThrottle` | Provider update forms and first messages only (s3.5.095); every document carries `expireAt` |
| `sinemaAdListings`, `sinemaAdListingPrivate` | Si-nema ad network listings only (s3.4.049); every document carries `expireAt` |
| `clubAdSubscriptions` | Advertising accounts (s3.6.011, s3.6.013): accepted terms and price, plan, status, Stripe references; name and email of an outside company; every document carries `expireAt` |
| `messageOptOuts` | Hashed opt-outs only (s3.6.038); every document carries `expireAt` (5 years) |
| Azure Blob `place-backups` (not Firestore) | Dated JSON backups of Place SMARTview content (places, looks, city catalog; s3.7.004). No patron data. Private container, write-only key held as the Firebase secret `PLACE_BACKUP_SAS_URL`; Azure deletes each file after 90 days (lifecycle rule in `infra/terraform/place-backups`). Every backup writes an audit entry |
| `trackingIds`, `adClicks` | Event tracking only (s3.6.067); every document carries `expireAt` (13 months / 90 days) |
| `shoutoutEvidence`, `shoutoutEvidenceDetails`, `shoutoutEvidenceSources` | ShoutOut evidence log only (s3.6.055); every document carries `expireAt` unless a legal hold is on |
| `paymentIpLog` | Checkout IP addresses only (s3.6.059); every document carries `expireAt` unless a card dispute is open |
| `shoutouts` | Only free ShoutOuts at bars carry `expireAt` (12 months); paid ones have no such field, and pages can't set it |
| `guestAlertBoards`, `guestAlerts` | BOT DEE guest alerts test only (ADR 0071); every document carries a 24-hour `expireAt`; the live project never has any |
| `freeShoutoutTurns`, `freeShoutoutGuestCodes`, `freeShoutoutGuests`, `freeShoutoutSends`, `freeShoutoutApiCalls` | Free ShoutOuts only (s3.6.079); every document carries `expireAt` |
| `ringlRequests`, `minglReports`, `minglThrottle` | Mingl messaging only (s3.7.012); every document carries `expireAt` |
| `minglCalls`, `minglCallLines` | Mingl calls only (s3.7.018); every document carries `expireAt` |
| `minglPrivatePackages`, `minglPrivateCommits`, `minglPrivateWelcomes`, `minglPrivateResends`, `minglPrivateThrottle` | Private Mingl chats only (s3.7.013); every document carries `expireAt` |
| `betaSiteCodes` | FLOQR Beta sign-in only (s3.7.014); every document is a one-time code |
| `dataAccessRequests` | Requests to see a patron's details only (s3.7.015); every document carries `expireAt` |
| `clubTextApprovals` | Numbers in ShoutOut alerts and tries per phone (s3.6.059); every document carries `expireAt` (7 or 30 days) |
| `adInvoices` | Advertising invoices (s3.6.014); invoices from before that have no `expireAt` and stay |
| `adCampaignPrivate` | Private side of each ad (s3.6.014): contact, accepted terms, Stripe references; 2 years after the last payment. Records from before that have no `expireAt` |

Status: **on** (owner confirmed 13 Dec 2026). From s3.4.035 a Master Admin can switch them on from **Master Admin → Legal & Retention → Data Retention → Turn on automatic deletion**; the commands above remain the fallback. Translate stays Off + Test until it is.

### A17. Edit and unsend a Translate message (s3.5.031)
- **Purpose:** let a patron correct (within 5 minutes) or take back (within 15 minutes) a message they sent in a Translate chat.
- **Legal basis:** contract (the chat the patron asked for) and the patron's own wish to correct or erase their words; also supports Art. 16 (rectification) and Art. 17 (erasure) inside the chat.
- **Data:** no new data about the patron. An edit rewrites the existing turn (`transcript`, `translations`) and sets `editedAtMs`; the new typed words go to the AI provider (Google Gemini, processor) to be translated, like any typed message. A BOT DEE answer carries `forTurnId`.
- **Unsend:** the turn is deleted outright, with the BOT DEE answers it asked for. No placeholder, no copy of the old words.
- **Retention:** unchanged: every turn still expires with the room, 24 hours at most (`expireAt`).
- **Rights:** export includes `editedAtMs` with what the patron said; erasure already deletes the patron's own turns and the BOT DEE answers they asked for.
- **ADR:** `docs/adr/0020-translate-edit-unsend.md`.

### A18. Shared chat background in a Translate chat (s3.5.033)
- **Purpose:** let members of a Translate chat share a background picture behind the messages.
- **Legal basis:** consent of each viewer (Art. 6(1)(a)): every other member is asked and chooses Accept or Reject for themselves; the offering patron chooses to send it. _Counsel to confirm._
- **Data:** one JPEG of at most 300 KB (shrunk on the phone) or a link to one of the offering patron's own public FLOQR pictures; who offered it; each member's answer (accepted or declined) with their display name. The picture may show faces or other personal data, so it is shown only to room members and applies to a member only after they accept. Nothing is scanned.
- **Stored in:** `translateRooms/{room}/translateBackgrounds` (Functions-write, member-read) and a small `background` marker on the room (no picture data).
- **Retention:** `expireAt` = the room's expiry (24 hours at most); a new offer replaces the old picture at once; the offerer can remove it for everyone. Deletion with the room is enforced by the Firestore TTL group `translateBackgrounds` (Master Admin → Legal & Retention → Data Retention shows whether it is on).
- **Rights:** export and erasure cover the patron's own offers; the patron can remove their offer at any time.
- **ADR:** `docs/adr/0022-translate-shared-background.md`.

### A19. Empty Phone to phone rooms dropped after 5 minutes (s3.5.035)
- **Purpose:** data minimisation: a room nobody joined, with no message and no schedule, is deleted after 5 minutes (room, host-only code doc, join code, invite notices). Rooms with a second member, a message or a schedule are kept (24 hours at most, as before).
- **Mechanism:** scheduled function `cleanTranslateEmptyRooms` every 5 minutes; logs a count only.
- **ADR:** `docs/adr/0023-translate-empty-rooms-and-landing.md`.

### A20. BOT DEE Outfits (s3.5.043, ADR 0026)
- **Purpose:** BOT DEE's face changes outfit by the patron's hour, the season and how the patron talks.
- **Data:** `botDeeOutfits/default` only (outfit → Anam avatar id, windows, change lines, saving admin's email). Configuration, no patron data, Functions-only, no TTL needed.
- **Transient:** the patron's recent words, local hour and date are used in memory for one decision; not stored, not logged. Nothing is inferred about the patron; no voice, face or camera data is used.
- **Processors:** unchanged (Anam, Google; ADR 0011). Erasure and export: nothing per patron.

### A14. BOT DEE in Translate chat: public food choices and city (s3.4.074)
- **Purpose:** let BOT DEE suggest food and places during a Translate chat, using details the patron already made public in Mingl.
- **Legal basis:** consent, Art. 6(1)(a): a separate switch in My Privacy, off by default. _Counsel to confirm._
- **People:** signed-in patrons aged 18+ who switch it on.
- **Data:** two booleans `users/{uid}.botDeeChatContext` and `botDeeChatShared` (s3.5.025, ticked together under the "shown to everyone in the chat" wording). BOT DEE's answer is a room turn (`isBot`, `askedByUid`) kept with the room, 24 hours at most; a question typed after @Bot Dee is a typed message (A-Translate). When BOT DEE answers, the patron's own public food choices and city are sent to the AI provider for that one reply; BOT DEE keeps no copy.
- **Web search (s3.5.032):** a question typed after @Bot Dee is searched with Gemini Google Search grounding (the question text only, never the profile details), under the Master Admin web-answer settings; the search return (text and up to 12 source links) is kept on the answer turn as `searchFull` so the room can open it, and expires with the room (24 hours); nothing else is stored. The answer may be a list of up to 10 lines (1800 characters) and expires with the room. ADR 0021. _Counsel to confirm for EU/UK/EEA patrons._
- **Not collected:** anything not ticked public in Mingl, exact location, details of the other person.
- **Recipients:** Google Gemini as processor, for the single reply. Since s3.5.025 the answer is shown to everyone in the room (ADR 0019); the details behind it are not stored.
- **Transfers:** US today. Off for EU, UK, EEA, Switzerland and unknown country until the EU AI endpoint (Vertex AI) is live, which the server confirms (`eu-ai-core.js`), and the owner sets `euAiReady` (`privacySettings/aiRouting`). Live since s3.4.097 as the "BOT DEE ideas" button (`translateBotDeeIdea`).
- **Retention:** the switch lasts as long as the account; no new stored patron data, so no new TTL. Conversation logs follow GRC per market.
- **Rights:** export includes the switch with the profile and the BOT DEE answers the patron asked for; erasure sets both switches to false and deletes those answers.
- **ADR:** `docs/adr/0015-botdee-chat-context.md`, `docs/adr/0019-botdee-shared-replies.md`.

### A21. Guest passes sent by a table owner (s3.5.071, ADR 0031)
- **Purpose:** let the owner of a paid table give each guest their own door pass.
- **Legal basis:** performance of the booking contract, Art. 6(1)(b); for guests without an account, legitimate interests, Art. 6(1)(f). _Counsel to confirm._
- **Data:** guest name; phone number or email, only when sent that way; the friend's account id when sent to a FloqR friend; venue, night, table, hashed QR token.
- **Recipients:** Twilio (SMS, WhatsApp) and SendGrid (email) as processors. The pass link is not kept in the mail log.
- **Shown to:** the table owner in Passes Vault (name, contact, status) so they can reassign or revoke (s3.5.080, ADR 0034).
- **Ticket hand-on (s3.5.080, ADR 0034):** a guest's request stores the proposed new holder's name and phone, email or FloqR friend id on the guest pass (`transferRequest`), shown to the table owner to approve. Removed on approve, decline or cancel; otherwise deleted with the pass.
- **Retention:** since s3.5.096 every pass, table passes included, has `expireAt` = the days set in Master Admin → Legal & Retention → Data Retention (default 30) after it expires; TTL collection group `passes`. Pass Inbox notices keep 30 days (`inboxNotifications`).
- **Residency:** Firestore and Functions in the US today; EU residency is not yet in place.
- **Rights:** export and erasure in `functions/passes-privacy.js`.

### A21b. Claim by scan, saved groups, Guest Passes and VIP Door Passes (s3.5.090, ADR 0034)
- **Purpose:** let a patron ask for a pass by scanning its code; send passes to several people at once; issue a Guest Pass for each person on a guest list sign-up; sell VIP Door Passes.
- **Legal basis:** performance of the service or booking, Art. 6(1)(b); contact details of people who are not patrons, legitimate interests, Art. 6(1)(f). _Counsel to confirm._
- **Data:** claim: the asking patron's account id and name on the pass until answered. Saved groups (`passGroups/{uid}`): name with a phone number, email or account id. Guest Pass: each listed name, and the lead's phone and email. Door Pass: the buyer's name and the order.
- **Shown to:** patron search (name, Mingl handle, Instagram handle) returns only profiles the patron set to public.
- **Recipients:** Stripe (payment), Twilio and SendGrid (sending), as processors.
- **Retention:** saved groups one year after the last change (`expireAt`, TTL group `passGroups`); claim requests are removed when answered and otherwise go with the pass; orders follow the receipt retention period. Guest Pass and Door Pass records follow the pass period in A21. A bought Door Pass's check-in time (pass id and time) is copied to its order, kept with the order as proof of entry for payment disputes (legitimate interests, Art. 6(1)(f); _counsel to confirm_).
- **Residency:** US today; EU residency is not yet in place.
- **Rights:** export and erasure in `functions/passes-privacy.js`.

### A22. BOT DEE founder story told once (s3.5.077, ADR 0033)
- **Purpose:** BOT DEE tells the story of FLOQR's founder once per chat or day, not on every ask.
- **Legal basis:** performance of the service the patron requests, Art. 6(1)(b). _Counsel to confirm._
- **Data:** key/value record `botDeeFounderTold/{uid}`: when the highlights were last told and when the longer story was. No message text, no IP, no email, no phone.
- **Recipients:** nobody else; Google (Firebase) as processor. No AI call on this record.
- **Retention:** 24 hours after the last telling, enforced by Firestore TTL on `expireAt`.
- **Residency:** Firestore in the US today (us-central1); a two-timestamp record that can move to EU Firestore with the rest of the patron's data.
- **Rights:** export and erasure in `functions/botdee-privacy.js` (My Privacy).

### A23. Verified email and mobile (s3.5.091, ADR 0036)
- **Purpose:** prove that the email and mobile FLOQR holds for a patron are theirs, keep one account per verified email, and remind the patron while one is missing.
- **Legal basis:** performance of the service the patron requests, Art. 6(1)(b), and legitimate interest in preventing duplicate and impersonated accounts, Art. 6(1)(f).
- **Data:** on `users/{uid}`: `emailVerified`, `emailVerifiedAtMs`, `phoneVerified`, `phoneVerifiedAtMs`, `contactRemindedAtMs`. Collection `emailIndex`: SHA-256 of a verified email → uid (no address). Inbox reminder `contactVerify_{uid}_{kind}`.
- **Recipients:** nobody else; Google (Firebase Authentication) as processor sends the emailed link and the texted code.
- **Retention:** life of the account. The index entry and reminders are deleted by the erasure request.
- **Residency:** US today (us-central1); EU residency is not yet in place.
- **Rights:** export (profile) and erasure in `functions/privacy-dsar-functions.js`.

### A24. Email-to-mobile sign-in redirect (s3.5.092, ADR 0037)
- **Purpose:** send a patron who types a verified email to the mobile sign-in their account uses, so no second account is made, and slow down guessing.
- **Legal basis:** performance of the service the patron requests, Art. 6(1)(b), and legitimate interest in account security, Art. 6(1)(f).
- **Data:** `smsRedirectAttempts/{hash of the verified email}`: wrong tries and lock time. `smsRedirectThrottle/{hash of the network address}`: ask counter and window start. No email, number or IP is stored.
- **Recipients:** nobody else; Google (Firebase Authentication) as processor sends and checks the SMS code.
- **Retention:** attempts 24 hours, throttle 1 hour, both by Firestore TTL on `expireAt`; attempts are also erased with the account.
- **Residency:** US today (us-central1); EU residency is not yet in place.
- **Rights:** erasure in `functions/privacy-dsar-functions.js`. Nothing here describes the patron beyond the hashed email, so there is nothing to export.

### Find people by music taste, and the Ask BOT DEE panel (ADR 0038, s3.5.094)
- **Purpose:** let signed-in patrons who ask BOT DEE for a music genre see public profiles that share it.
- **Legal basis:** _open, counsel to confirm before public launch._ On by default in the demo (owner decision, Dec 25 2026); a default-on tick is not GDPR consent.
- **Data:** the existing `users/{uid}.publicMinglDatapoints` choice (`music`), music tastes and public card. No new field.
- **People:** patrons with a Public profile who have not unticked Music interests; never a recorded under-18; blocks honoured.
- **Retention:** with the account. No TTL collection.
- **Export / erasure:** exported with the profile; both deletion paths clear the choice.
- **Panel:** questions now go to the BOT DEE conversation (existing BOT DEE retention and controls).
- **Region / processors:** `us-central1`; no model call for the music question.

### A25. Provider update forms, provider pages and first messages (s3.5.095, ADR 0039)
- **Purpose:** let clubs, organizers, promoters, DJs and photographers correct and complete their public page, and let FloqR write to them once about it.
- **Legal basis:** legitimate interest for the first message and for checking an update (Art. 6(1)(f)); consent for later messages about working together (Art. 6(1)(a)). _Counsel to confirm, per country._ The app offers written first messages only for the United States and France; every other country needs a phone call first.
- **People:** staff and owners of commercial providers, and self-employed DJs, promoters and photographers. Never patrons.
- **Data:** `pageUpdateLinks/{hash}`: business name and city, draft answers, pictures, the hash of an email code. `pageUpdates/{id}`: the changes, events and DJ dates sent, proof, and the sender's name, role, email and optional phone. `providerContacts/{key}`: business name, email, phone, Instagram, the web page it came from, status, consent text and time. `entityProfiles/{id}`: the approved public page. `outreachSettings/default`: FloqR's sender name, sending address and postal address. `pageUpdateThrottle/{hour}`: a number. No IP address is stored.
- **Recipients:** Google (Firebase; Gemini for the public texts only, never the private contact), SendGrid (the email code and the answer to an update). The first email goes out from Master Admin's Office 365 mailbox as info@floqmedia.com, so Microsoft receives it and keeps the sent copy. Instagram messages and calls are made by a person.
- **Transfers:** to the US today (Firestore and Functions us-central1, Gemini). The Gemini step moves to Vertex AI EU, and EU contacts to EU Firestore, before public launch.
- **Retention:** links 30 days; updates 180 days while waiting, 90 days after a rejection, 2 years after an approval; contacts 1 year after a message is written or sent, 2 years after agreeing; after a "no" only the type and business name for 3 years. Firestore TTL on `expireAt`. Pictures that were not published are deleted with the decision, or after 31 days by `scheduledPageUpdateCleanup`. A public page stays until its owner asks to remove it.
- **Rights:** every first email and every email after an agreement carries a stop link that deletes the contact details at once; Master Admin has "They said no" and "Remove this page". A provider who also has a FloqR account gets the data in My Privacy export and erasure (`functions/page-update-privacy.js`, matched by confirmed email). Others use the privacy contact.
- **Security:** Functions-only stores (`firestore.rules`, tested); 256-bit link tokens stored as hashes and carried after `#`; codes go only to an address at the domain already on the public page, 5 tries, 15 minutes; every change needs Master Admin approval.
- **ADR:** `docs/adr/0039-provider-page-updates.md`.

### A26. Club ads from the club record (s3.6.004, ADR 0040)
- **Purpose:** let a club turn its own record (name, music nights, genres, city) into an ad that runs in Translate, ShoutOut and VIP reserV, and let a club subscribe to that service monthly or yearly once Master Admin sets a price ($0 now).
- **Legal basis:** performance of the service the club requests, Art. 6(1)(b). The ad shows business details the club already publishes; no patron data is used to make or target it.
- **Data:** the existing ad campaign document in `spotAdCampaigns` (headline, text, a picture drawn from them, `posterKey`, `source: "club-ad"`, `paymentMode: "free"`, `paymentStatus: "waived"`) and the club contact on `adCampaignPrivate`, both already classified. The picture is stored in `adMedia/{uid}/`. **Subscription (s3.6.011):** `clubAdSubscriptions/{clubId}` holds the plan, price, status, paid-until date, Stripe customer, subscription and checkout ids, and the uid of the club admin who subscribed. The order is on `serviceOrders` like every purchase. Card details stay with Stripe.
- **Terms, messages and outside companies (s3.6.013, ADR 0042):** the same document holds `isFloqRadsvcsubscribed` (1 once the terms and price are accepted), each acceptance (terms version and hash, price, plan, time, language, uid) and the last message with its channels. Purpose: proof of the agreement (Art. 6(1)(b), and 6(1)(f) for keeping it) and telling users that a free service now costs money. Messages go to the FLOQR Inbox and to the channels the patron chose; they are service messages, not marketing. For a company that asked to advertise: its name, contact email and a hash of its private link, from Master Admin. The email has a link that deletes them. Kept 30 days if not accepted, otherwise 2 years after the last use or paid period. Processors: SendGrid (email), Twilio (SMS, WhatsApp), Stripe. Since s3.6.014 the paid ad form and the Si-nema listing store the same proof (`adTermsAcceptance`: terms version, hash, time) on `adCampaignPrivate` and `sinemaAdListingPrivate`, kept as long as those documents.
- **Recipients:** Stripe (payment processor) for subscriptions. Patrons see the ad after Master Admin approves it. Google Ad Manager is not involved in club ads; it only fills a space when no FloqMedia ad matches, and for patrons it stays off until the Ad Manager account and a consent tool exist.
- **Retention:** same as every ad: it stops serving at its end date (14 days), expired ads and their pictures are cleared by the existing ad expiry job. Subscriptions: 2 years after the paid period ends; an unpaid checkout 30 days (`expireAt` + automatic deletion).
- **Residency:** US today (us-central1); EU residency is not yet in place.
- **Rights:** the club contact is covered by the existing export and erasure in `functions/privacy-dsar-functions.js` (ads published by that account). Subscriptions: exported; erasure removes the person and keeps the club's billing record, flagged so FLOQR stops the billing.
- **ADR:** `docs/adr/0040-club-ads.md`.

### A27. Advertising invoices (s3.6.014, ADR 0043)
- **Purpose:** one invoice per advertising payment (single ad, monthly ad, advertising subscription, Si-nema listing, each renewal), for the customer and for FLOQR's accounts.
- **Legal basis:** legal obligation to keep accounting records, Art. 6(1)(c); performance of the contract, Art. 6(1)(b). _Counsel to confirm the period per launch country._
- **People:** whoever pays for advertising: club staff, promoters, businesses, outside companies. Not patrons as such.
- **Data (label: restricted):** `adInvoices/{number}`: billed name and email, masked phone (and the full number for ads that came in by text, used only to send the invoice), item, amount, period, status, contract reference, Stripe payment and invoice ids, how it was sent. No card data. `adCampaignPrivate/{ad}`: contact, accepted terms, Stripe ids, and the approving Master Admin, which used to be on the public ad.
- **Access:** the person billed, admins of the club it is for, and an outside company by its private link, each through `getAdInvoice` / `listAdInvoices`, which leave out link hashes and full phone numbers. Master Admin in Ads, Settings & billing. Browsers cannot read either collection directly, Master Admin excepted. A number that is not yours gives the same answer as one that does not exist.
- **Recipients:** Stripe (payment), SendGrid (email with PDF), Twilio (text for ads that came in by text).
- **Retention:** the receipt retention period in force on the day of the invoice (`expireAt` + automatic deletion).
- **Residency:** US today (us-central1); EU residency is not yet in place.
- **Rights:** both collections are in the My Privacy export. On account deletion the invoice stays, as Art. 17(3)(b) allows, without name, email, phone or account id; ad contacts are deleted, or reduced to the Stripe reference while a monthly payment still has to be stopped. A company that uses its stop link gets the same.
- **ADR:** `docs/adr/0043-ad-invoices.md`.

### A35. BOT DEE guest alerts, test project only (ADR 0071)
- **Purpose:** try out telling a restaurant guest that an order or table is ready, or that a table opened up.
- **Data:** a made-up restaurant name, order or party numbers, their state, the page language the guest picked, random page keys and times. No name, phone number, email, account or IP address is stored.
- **People:** testers. The numbers are made up; real guests are not part of this.
- **Access:** Functions-only. The staff view needs a Master Admin sign-in; a guest's page needs that alert's random key.
- **Processors:** Google Firebase / Google Cloud. Clover's test system is asked for the orders of a made-up shop; only the order number is kept. Nothing goes to Twilio, Gemini or a voice provider. The spoken words use the voice in the browser.
- **Retention:** 24 hours from the start of a test, by `expireAt`; a board also stops answering at that time.
- **Residency:** US (us-central1), test project.
- **Rights:** nothing links a record to a person, so there is nothing to find for an export or erasure request.
- **Before real guests:** a real restaurant, phone numbers, texts or calls need their own entry here, consent wording, `privacy.html` in 11 languages, and export and erasure steps.
- **ADR:** `docs/adr/0071-botdee-guest-alerts.md`.

### A33. Featured staff and DJs on the venue SMARTview (s3.6.061, ADR 0057)
- **Purpose:** show a club's featured staff (photo, name, role) and DJs on the club's venue SMARTview, as it already does on the club's public page.
- **Legal basis:** consent of the staff member (marketing media consent `mmc-2026-10`, withdrawable in My Profile), Art. 6(1)(a); the club attests the photos. _Counsel review of the wording is already open on that flow._
- **People:** club staff and DJs the club chose to feature.
- **Data:** nothing new is stored. The venue SMARTview reads `featuredStaff` and `featuredDjs` from the club's profile through the same rules as the public page: the club's section switches, and photos only while the club's photo consent matches.
- **Recipients:** anyone who opens the venue SMARTview.
- **Retention and rights:** unchanged from the Featured staff flow (removal by the club, withdrawal of consent, account deletion).
- **Residency:** US today (us-central1).
- **ADR:** `docs/adr/0057-venue-smartview-card.md`.

### A34. Patron profile picture reminder (s3.6.063, ADR 0058)

- **Purpose:** remind a signed-in patron without a profile picture to add one, for the mini People SMARTcard.
- **Data:** none stored. A per-session "shown" flag in the patron's own browser (`sessionStorage`).
- **Retention:** ends with the browser tab. No server record.
- **ADR:** `docs/adr/0058-patron-picture-reminder.md`.

### A33 addendum. Venue card action tabs and Photos (s3.6.071, ADR 0057)

- **Purpose:** let a patron start a VIP reservation, show a pass or join a guest list from the venue card, and see the club's public photos.
- **Data:** none new. The card links to existing screens and sends a sentence to BOT DEE. Photos are the club's own public gallery pictures, filtered by the club's "gallery" section switch.
- **Retention and rights:** unchanged; the pictures stay with the club's public page.

### A35. Master Admin passkeys (s3.7.010, ADR 0065)

- **Purpose:** unlock SOS2FA with a passkey, so a stolen phone number or mailbox isn't enough.
- **People:** Master Admins only.
- **Data:** public key, use counter, how the key connects, whether it can sync to other devices, the name the person gave it, the site, when it was added and last used. A hash of the recovery key, and when it was made and last used; the key itself is shown once and not kept. No fingerprint, face or PIN: those never leave the device.
- **Security log:** adding, using, failing and removing a passkey, and using, failing and replacing the recovery key, go to `entityManagementAuditLogs` (90 days).
- **Retention:** until the person removes the passkey or the account is deleted. One-time challenges: 5 minutes (`expireAt`, TTL group `sos2faPasskeyChallenges`).
- **Rights:** in the data export (without the public key or the hash) and removed on account deletion.
- **Access:** server code only; rules deny every browser.
- **Residency:** US (us-central1).
- **ADR:** `docs/adr/0065-sos2fa-passkeys.md`.

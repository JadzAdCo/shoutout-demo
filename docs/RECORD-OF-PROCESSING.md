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

### A29. Featured staff and DJs on the venue SMARTview (s3.6.061, ADR 0057)
- **Purpose:** show a club's featured staff (photo, name, role) and DJs on the club's venue SMARTview, as it already does on the club's public page.
- **Legal basis:** consent of the staff member (marketing media consent `mmc-2026-10`, withdrawable in My Profile), Art. 6(1)(a); the club attests the photos. _Counsel review of the wording is already open on that flow._
- **People:** club staff and DJs the club chose to feature.
- **Data:** nothing new is stored. The venue SMARTview reads `featuredStaff` and `featuredDjs` from the club's profile through the same rules as the public page: the club's section switches, and photos only while the club's photo consent matches.
- **Recipients:** anyone who opens the venue SMARTview.
- **Retention and rights:** unchanged from the Featured staff flow (removal by the club, withdrawal of consent, account deletion).
- **Residency:** US today (us-central1).
- **ADR:** `docs/adr/0057-venue-smartview-card.md`.

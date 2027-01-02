# Architecture Decision Records

One file per significant feature or platform decision: `NNNN-short-name.md`. Each ADR records context, decisions, consequences and open items. Any ADR for a feature that stores personal data must also record the storage decision and its compliance reasoning (`.cursor/rules/data-governance-retention.mdc`). Diagrams are drawn in Lucidchart and linked from the ADR, with the Mermaid source kept in the ADR so it can be reviewed in pull requests.

| # | Title | Status | Diagram |
|---|---|---|---|
| [0001](0001-translate.md) | Translate (beta): architecture, data storage and compliance | Accepted (beta, Off + Test) | [Lucidchart](https://lucid.app/lucidchart/5660013c-99d6-48b3-97e7-6e1f96a613bf/edit) |
| [0002](0002-receipt-retention-tokenization.md) | Receipt retention and tokenization on account deletion | Accepted (phase 1 built) | [Lucidchart](https://lucid.app/lucidchart/20a250e0-9f92-43b3-b576-47ef12246efe/edit) |
| [0003](0003-legal-documents.md) | Legal documents and retention settings in Master Admin | Accepted | — |
| [0004](0004-sinema-ad-network-listings.md) | Si-nema ad network listings: strict workflow, payment, review and data storage | Accepted (phase 1, beta) | — |
| [0005](0005-dooh-simulated-feed.md) | DOOH test feed: simulated OpenRTB 2.6 exchange before a real SSP | Accepted (test only) | — |
| [0006](0006-gam-test-slot.md) | Google Ad Manager test slot in the app splash (staff only) | Accepted (test only) | — |
| [0007](0007-botdee-knowledge.md) | BOT DEE knowledge: About, features, What's New and founder music | Accepted (s3.4.044) | [Lucidchart](https://lucid.app/lucidchart/31e66d41-9ace-4d27-9ab7-4f33e9b7086f/edit) |
| [0008](0008-botdee-feedback-and-style.md) | BOT DEE patron feedback and Gen Z / Gen Alpha style | Accepted (s3.4.046) | [Lucidchart](https://lucid.app/lucidchart/0b4ee992-1109-4557-a99f-d685702fe7d8/edit) |
| [0009](0009-venue-floor-map-drafts.md) | Venue floor-map drafts from Spatial Studio ("Publish to venue") | Accepted (s3.4.050) | — |
| [0010](0010-botdee-name-consent.md) | BOT DEE remembers a friend's first name, only with that friend's consent (names only; no biometrics) | Accepted (Release 2 C) | [Lucidchart](https://lucid.app/lucidchart/0e95aeb4-bda0-49da-9e4b-fd515592cc92/edit) |
| [0011](0011-cloud-posture-azure-google.md) | Cloud posture: Google (Firebase, Gemini) and Microsoft Azure | Accepted (record of current posture) | [Lucidchart](https://lucid.app/lucidchart/7c4d9804-399a-49e1-8dd3-945066d30aaa/edit) |
| [0012](0012-botdee-skills.md) | BOT DEE Skills, Phase 1: approved knowledge with keywords, house skills (FloqMedia, Jadz Holdings, SPAAVS), weekly website refresh, character cap | Accepted (Phase 1) | [Lucidchart](https://lucid.app/lucidchart/1665e974-ca67-4747-997a-8a4f33dcc518/edit) |
| [0013](0013-profile-step-and-back-navigation.md) | One "profile finished" rule, required/optional sign-up profile, Back that never bounces, Translate resume | Accepted (s3.4.069) | [Lucidchart](https://lucid.app/lucidchart/b543463e-bc78-44d8-b433-3c7848078ac7/edit) |
| [0014](0014-patron-access-switches.md) | Patron Access: one switch per feature, off for patrons except Super Admin and granted beta testers; no save from defaults (replaces #202) | Accepted (s3.4.071) | [Lucidchart](https://lucid.app/lucidchart/9d68bb70-5da0-48a5-8e7f-1a2609992876/edit) |
| [0016](0016-cloud-usage.md) | Cloud Usage: Anam minutes against the plan and Gemini calls per feature in Master Admin; no personal data | Accepted (s3.4.082) | [Lucidchart](https://lucid.app/lucidchart/53a3eac1-1059-4bda-9953-34361c277f0d/edit) |
| [0018](0018-ad-sources.md) | Ad sources: FloqMedia Ads first in every ad space (Translate included), Google and Meta switchable; TTL on ad-event keys | Accepted (s3.5.001) | [Lucidchart](https://lucid.app/lucidchart/74521cb5-f959-4b0c-ae34-22dcace12c41/edit) |
| [0024](0024-crawl-event-dates-and-contact-normalization.md) | Crawled events: venue-local dates, current-only search, club linking, no duplicates, E.164 contacts, full past-event cleanup | Proposed (s3.5.047) | — |
| [0025](0025-crawl-gemini-extraction.md) | AI Crawling: Gemini 3.8 Flash reads venue pages (Markdown pre-cleaning, structured output, every value checked against the page), off by default | Proposed (s3.5.048) | — |
| [0026](0026-botdee-outfits.md) | BOT DEE Outfits: eight Anam avatars chosen by the hour, the season and how the patron talks; no patron data stored | Proposed (s3.5.043) | — |
| [0027](0027-gemini-studio-and-ask-botdee.md) | FLOQR Studio backgrounds and Ask BOT DEE use Gemini; both on by default; no chat log kept | Proposed (s3.5.054) | — |
| [0031](0031-guest-pass-sending.md) | Guest passes: send to FloqR friends, SMS, WhatsApp and email; delete guest details 30 days after expiry | Proposed (s3.5.071) | — |
| [0034](0034-passes-vault.md) | Passes Vault: every pass and ticket by venue and event date; a table for N is N tickets that can be reassigned | Proposed (s3.5.080) | — |
| [0028](0028-ai-mgmt-portal-and-current-facts.md) | AI Mgmt Portal (five areas, nested pages), Import to FloqR without past or duplicate events, Gemini gets the date and the owner's current facts | Proposed (s3.5.055) | — |
| [0033](0033-botdee-founder-told-once.md) | BOT DEE tells the founder story once per chat or day, tracked in a Firestore key/value record | Proposed (s3.5.077) | — |
| [0035](0035-place-top-events-and-venues.md) | Place SMARTview top events of the week and venue rotation; events expire one day after they end | Proposed (s3.5.088) | [Lucidchart](https://lucid.app/lucidchart/071d757b-4841-4956-be82-cddbde630a38/view) |
| [0038](0038-ask-panel-and-music-discovery.md) | Ask BOT DEE panel on the chat engine with venue and people cards; finding people by music uses the Music interests tick, on by default (demo) | Proposed (s3.5.094) | [Lucid](https://lucid.app/lucidchart/dafabb6b-791b-40b9-bb86-e17444ed93fb/view) |
| [0039](0039-provider-page-updates.md) | Provider update forms, public provider pages and first messages: nothing goes live without Master Admin, FloqR writes and a person sends | Proposed (s3.5.095) | — |
| [0043](0043-ad-invoices.md) | Advertising invoices: one per payment and renewal, one access check, restricted label, kept for the receipt period | Proposed (s3.6.014) | [Lucidchart](https://lucid.app/lucidchart/17e731e8-d8b9-447a-b590-ba144bfa46a4/view) |
| [0044](0044-email-sender.md) | One email sender for all FLOQR mail, set and tested in Master Admin | Proposed (s3.6.016) | — |
| [0047](0047-botdee-booking-date-question.md) | BOT DEE never assumes, he asks: date, guests, more guests than the table seats, ShoutOut template; one date reader and one guest reader in 11 languages | Accepted (s3.6.051) | [Lucidchart](https://lucid.app/lucidchart/92cd434a-31a2-4e3d-9d6b-8d117287e853/view) |
| [0048](0048-message-opt-outs.md) | One opt-out list and one consent check for texts, WhatsApp, marketing email and the Inbox | Proposed (s3.6.038) | — |
| [0054](0054-event-tracking.md) | Event tracking through Twilio Segment: one server check, by the rule of the confirmed country of residence, 18 or over, listed fields only, off by default | Proposed (s3.6.067) | — |
| [0055](0055-shoutout-evidence-log.md) | ShoutOut evidence log; IP addresses only in protected security logs with a time limit (owner decision, only the owner changes it) | Accepted (s3.6.055) | — |
| [0056](0056-payment-ip-and-text-approvals.md) | Checkout IP addresses in their own 12-month log; replies to ShoutOut alerts name the ShoutOut | Accepted (s3.6.059) | — |
| [0059](0059-free-shoutouts.md) | Free ShoutOuts at bars, run by FloqR: changing screen code, one free an hour, Gemini or a person approves, one API for freeshoutouts.app | Accepted (s3.6.079) | — |
| [0060](0060-place-data-model-and-migration.md) | Place SMARTview data: one typed record in Firestore, draft and live split, one card builder, phased migration | Accepted (30 Dec 2026) | [Lucidchart](https://lucid.app/lucidchart/65399568-995c-49f3-95e1-40bb72b8a744/view) |
| [0062](0062-service-switches.md) | Off switches for ads and event tracking in Master Admin, each change logged in the tamper-evident log | Proposed (s3.6.096) | — |
| [0063](0063-ad-server.md) | Ads chosen, signed and counted on the server, off until each placement is moved | Proposed (s3.6.100) | — |
| [0064](0064-duplicate-workflow.md) | Duplicate clubs, venues and events: scored matches, a Duplicates page, and marked records that never come back | Proposed (s3.7.006) | — |
| [0065](0065-sos2fa-passkeys.md) | SOS2FA with passkeys; text and email codes turn off once an account has two | Proposed (s3.7.010) | — |
| [0066](0066-mingl-messaging.md) | Mingl messaging, phase 1: Ringl Codes, translation and BOT DEE only once both people agree, reports, one emoji skin tone | Proposed (s3.7.012) | — |
| [0067](0067-private-mingl-chats.md) | Private Mingl chats: messages locked on the patrons' phones with MLS, keys FLOQR never holds, a backup only the patron can open | Proposed (s3.7.013) | — |
| [0068](0068-one-beta-program.md) | One beta program: live accounts and one beta list, and a beta site that runs the code from the test pipeline | Proposed |
| [0069](0069-access-flags-and-data-access-requests.md) | Two access flags (AI, staff), a patron's yes before anyone sees their details, and a Test stage for features | Proposed |
| [0070](0070-mingl-calls.md) | Mingl calls for two: sound and video through LiveKit, locked with a key only the two phones hold | Proposed |
| [0071](0071-botdee-guest-alerts.md) | BOT DEE tells restaurant guests when an order or table is ready: test version with made-up Clover orders, refused on the live project | Proposed | — |

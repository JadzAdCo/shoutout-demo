/* FLOQR data classification — packaged register, access model, rules exposure check.
   Same file is served to the browser as floqr-data-classification.js (byte-identical; a test enforces it).
   Design notes: .cursor/rules/design-notes-data-classification.mdc */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.FLOQRDataClassification = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const COLLECTION = "dataClassification";
  const TIERS = ["isPatronAccessible", "isRegularEmployeeAccessible", "isPrivilegedEmployeeAccessible", "isClubAdminAccessible", "isMasterAdminAccessible"];
  const FLAGS = ["isPublicAccessible", ...TIERS, "ownRecordReadable", "containsPII"];
  /** Platform server identity (Admin SDK jobs, BOT DEE resolver). Always 1, never editable, never a client role. */
  const SYSTEM_FLAG = "isSystemAccessible";
  const LEVELS = ["public", "internal", "clubConfidential", "restricted", "secret"];
  /** Owner's firm rule, Dec 31 2026 (ADR 0069): data at 1 is not opened by AI agents or by staff. A missing flag counts as 1. */
  const ACCESS_FLAGS = ["noAccessByAI", "noAccessByStaff"];
  const ROLES = ["anonymous", "patron", "regular", "privileged", "clubAdmin", "master", "system"];
  const CLIENT_ROLES = ROLES.filter(role => role !== "system");
  const ROLE_RANK = {patron: 1, regular: 2, privileged: 3, clubAdmin: 4};
  const MAX_RETENTION_DAYS = 3650;

  // public, patron, regular, privileged, clubAdmin, master, own
  const PRESETS = {
    public: [1, 1, 1, 1, 1, 1, 0],
    internal: [0, 1, 1, 1, 1, 1, 0],
    clubStaff: [0, 0, 1, 1, 1, 1, 0],
    clubPrivileged: [0, 0, 0, 1, 1, 1, 0],
    clubAdmin: [0, 0, 0, 0, 1, 1, 0],
    master: [0, 0, 0, 0, 0, 1, 0],
    secret: [0, 0, 0, 0, 0, 0, 0],
    own: [0, 0, 0, 0, 0, 0, 1],
    ownMaster: [0, 0, 0, 0, 0, 1, 1],
    ownClubStaff: [0, 0, 1, 1, 1, 1, 1],
    ownClubPrivileged: [0, 0, 0, 1, 1, 1, 1],
    ownClubAdmin: [0, 0, 0, 0, 1, 1, 1]
  };
  const CLUB_PRESETS = new Set(["clubStaff", "clubPrivileged", "clubAdmin", "ownClubStaff", "ownClubPrivileged", "ownClubAdmin"]);

  // [collection, preset, containsPII, description]
  const ROWS = [
    ["adAuditLogs", "master", 0, "Ad Management audit trail"],
    ["adCampaignPrivate", "ownMaster", 1, "Private side of each ad: poster uid, contact name, email and phone, accepted terms, Stripe ids, approving admin; Functions-only write, Master Admin read; the poster gets theirs in the data export; expireAt TTL (2 years after the last payment)"],
    ["adCampaigns", "master", 0, "Ads as the ad server reads them: creative, link, targeting, dates, budget; copied from spotAdCampaigns without the poster or payment; Functions write"],
    ["adHourly", "master", 0, "Ad views and clicks per campaign, slot and hour; no patron identifier; TTL 35 days; Functions write"],
    ["adDaily", "master", 0, "Ad views and clicks per campaign and day from the ad server; no patron identifier; Functions write"],
    ["adControls", "public", 0, "Ad switches: everything stopped, or one placement; no patron data; Functions write"],
    ["adEventDedupe", "secret", 0, "Ad event de-duplication keys (hashed campaign|viewer|event|window); expireAt 1 h, TTL; Functions-only"],
    ["adEventThrottle", "secret", 0, "Ad event rate limits per hashed viewer; expireAt 10 min, TTL; Functions-only"],
    ["adIntakeOptOuts", "master", 1, "STOP replies saved before s3.6.038 (hashed phone); still honoured, START removes them"],
    ["messageOptOuts", "secret", 1, "Who said stop to texts, WhatsApp or marketing email: hashed phone or email, channels, source, time; TTL 5 years; kept after account deletion so the stop is respected; DSAR export; Functions-only"],
    ["trackingSettings", "public", 0, "Event tracking switch and blocked event names; no patron data; Functions and console write"],
    ["trackingIds", "secret", 1, "The random id Twilio Segment sees instead of the account id; TTL 13 months; DSAR export and delete; Functions-only"],
    ["adClicks", "secret", 1, "Which Google, Meta, Microsoft or TikTok ad brought a patron here (uid, network, click id, time), only if they agreed; TTL 90 days; DSAR export and delete; Functions-only"],
    ["adIntakeSubmissions", "master", 1, "Ad requests received by SMS / WhatsApp"],
    ["adInvoiceAccounts", "master", 1, "Accounts allowed to pay later: poster key, billing email, contract reference, net days; Master Admin only"],
    ["adInvoices", "ownClubAdmin", 1, "Advertising invoices: billed name, email and masked phone, item, amount, status, Stripe references. Read by the person billed, admins of the club it is for (both only through getAdInvoice / listAdInvoices) and Master Admin; Functions-only write; expireAt TTL (receipt retention period)"],
    ["adPosterDelegations", "ownClubAdmin", 1, "Who may post ads for an advertiser"],
    ["adSettings", "public", 0, "Published ad prices"],
    ["adStats", "master", 0, "Ad impression totals"],
    ["adStatsDaily", "master", 0, "Daily ad impression totals"],
    ["aiAssistantMessages", "ownMaster", 1, "Patron conversations with the FLOQR assistant"],
    ["aiAssistantSessions", "ownMaster", 0, "Assistant conversation sessions"],
    ["aiCrawlerSchedules", "master", 0, "AI Crawling schedule"],
    ["aiCrawlRuns", "master", 0, "AI Crawling run history"],
    ["aiDiagnosticsReports", "master", 0, "Diagnostics reports"],
    ["masterAdminRollups", "master", 0, "Precomputed Master Admin summary datapoints (5 min schedule; counts only)"],
    ["aiDiscoveryQueue", "master", 1, "AI Crawling review queue (venue contacts: E.164 telephone + telephoneRaw as found on the public page, lower-case email and handles; venue-local event dates eventDate/eventTime/eventTimeZone + UTC eventStartIso; geminiExtraction audit (model, fields filled, confidence, dropped count; no page text) + geminiConfidence; duplicateMatch, entityKind; duplicate decisions duplicateMarked, duplicateOf, notDuplicateOf, record ids only)"],
    ["aiDiscoveryRatingCriteria", "master", 0, "AI Crawling rating weights, publishing rules, past-event policy"],
    ["aiDiscoverySources", "master", 0, "AI Crawling source websites"],
    ["aiIndex", "internal", 0, "Search index of published venues and events"],
    ["aiMediaEdits", "ownMaster", 0, "AI photo edits made by a patron"],
    ["aiRecommendations", "ownMaster", 0, "Personal recommendations"],
    ["aiSearchLogs", "master", 0, "BOT DEE search history"],
    ["aiTemplatePromptHistory", "ownMaster", 0, "Patron AI template prompts"],
    ["aiUserNotificationPreferences", "ownMaster", 0, "Patron notification choices"],
    ["aiUserSignals", "ownMaster", 0, "Patron interest signals"],
    ["appLogs", "master", 0, "Application logs, including App Check outcomes"],
    ["geminiApiAccessLogs", "master", 0, "Gemini API success/failure access audit (30-day; Master Admin or FloqR Admin)"],
    ["helpVerbiage", "secret", 0, "Enhanced help copy (lasttextenhun). Admin SDK only. Callable filters by audience. Not public. No patron PII. Master-only text is not copied to Pages."],
    ["helpVerbiageAudit", "master", 0, "Help verbiage enhancement audit (help id, flag, before/after, model). Master Admin read. No client IP. No patron profile."],
    ["helpVerbiageMasterSource", "secret", 0, "Raw Master Admin help catalog. Admin SDK only. Client read and write off. Not published to Pages or git."],
    ["approvedShoutOutLibrary", "public", 0, "Approved ShoutOut ideas"],
    ["audienceCampaigns", "clubAdmin", 0, "Club audience campaigns"],
    ["betaInvites", "master", 1, "Beta tester invitations"],
    ["betaTesters", "ownMaster", 0, "Beta testers and their features. On the beta site: a copy of the live list that runs out after 12 hours"],
    ["dataAccessRequests", "ownMaster", 1, "Requests by Master Admin to see some of a patron's details: which details, the reason, the patron's answer and each opening, never the details themselves; Functions-only; expireAt TTL 1 year, 90 days after the account is deleted"],
    ["betaSiteCodes", "secret", 0, "Beta site sign-in: hash of a code that works once for a minute, with the account id; Functions-only; deleted when used, expireAt TTL 1 hour"],
    ["chatMessages", "own", 1, "Private Mingl messages: the two people in the chat only. Staff see a message only when one of them reports it (minglReports)"],
    ["chatRooms", "own", 1, "Private Mingl rooms: names, last message line, reading languages, who agreed to translation and to BOT DEE; the two people in the chat only"],
    ["ringlCodes", "secret", 0, "Ringl Code to account id; Functions-only; deleted when the code is changed or the account is deleted"],
    ["ringlSettings", "ownMaster", 0, "A patron's own Ringl Codes and whether others may use them; Functions-only; deleted with the account"],
    ["ringlSaved", "ownMaster", 0, "Ringls a patron saved for later (account ids and code); Functions-only; deleted with either account"],
    ["ringlRequests", "ownMaster", 1, "Direct Ringl waiting for an answer, with its short message; Functions-only; expireAt TTL 30 days"],
    ["minglReports", "master", 1, "One Mingl message a patron reported, who sent it, who reported it and why; Functions-only, each opening is logged; expireAt TTL 1 year, 180 days after a decision, 90 days after account deletion"],
    ["minglThrottle", "master", 0, "Count of Ringl and Mingl chat calls per patron; Functions-only; expireAt TTL up to 1 day"],
    ["minglPrivateDevices", "own", 0, "Private Mingl chats: public key and dates of a patron's phones and computers; Functions-only; deleted with the account"],
    ["minglPrivatePackages", "own", 0, "Private Mingl chats: one-time public keys of a device; Functions-only; deleted when used, expireAt TTL 90 days"],
    ["minglPrivateRooms", "own", 0, "Private Mingl chats: public state of a chat's group; Functions-only; deleted with either account"],
    ["minglPrivateCommits", "own", 0, "Private Mingl chats: locked group changes; Functions-only; expireAt TTL 120 days"],
    ["minglPrivateWelcomes", "own", 0, "Private Mingl chats: locked invitation for a device; Functions-only; expireAt TTL 90 days"],
    ["minglPrivateResends", "own", 0, "Private Mingl chats: message ids a new device asked for again; Functions-only; expireAt TTL 30 days"],
    ["minglPrivateBackups", "secret", 0, "Private Mingl chats: backup key, locked by the patron's passkey or recovery key, which FLOQR never has; Functions-only; deleted with the account"],
    ["minglPrivateHistory", "own", 1, "Private Mingl chats: a patron's locked message copies, which FLOQR can't open; Functions-only; deleted with the account"],
    ["minglCalls", "own", 0, "Mingl calls: who called whom, when and for how long, never sound or picture; Functions-write, read by its two people; expireAt TTL 1 day"],
    ["minglCallLines", "own", 0, "Mingl calls: the call that rings for a patron; Functions-write, read by that patron; deleted when the call ends, expireAt TTL 1 day"],
    ["minglPrivateThrottle", "master", 0, "Count of private chat calls per patron; Functions-only; expireAt TTL up to 1 day"],
    ["clubAdminAssignments", "clubAdmin", 1, "Who administers each club"],
    ["clubAdminNotifications", "clubAdmin", 0, "Club Admin alerts"],
    ["clubDailyAuthCodes", "clubPrivileged", 0, "Daily door / staff codes"],
    ["clubEmployeeDesignations", "ownClubPrivileged", 1, "Club staff roster and roles"],
    ["clubLocationAliases", "public", 0, "Merged venue aliases"],
    ["clubLocations", "public", 0, "Published venue profiles; Connect transfer-ready flags only (no acct id)"],
    ["clubLocations/vipNights", "public", 0, "VIP reserV per-table isBooked status by night (tables/{tableNumber})"],
    ["clubMarketingCampaigns", "clubAdmin", 0, "Club marketing campaigns"],
    ["clubMedia", "public", 0, "Published venue photos and videos"],
    ["clubMessageDeliveries", "clubAdmin", 1, "Messages a club sent to patrons"],
    ["clubMessageInbound", "clubAdmin", 1, "Replies patrons sent to a club"],
    ["clubMessagingCredits", "clubAdmin", 0, "Club messaging credits"],
    ["clubNotificationSettings", "clubAdmin", 0, "Club notification settings and templates"],
    ["clubOnboardingRecords", "clubAdmin", 1, "Club onboarding paperwork"],
    ["clubRoleActivity", "clubPrivileged", 0, "Staff role activity"],
    ["clubRolePolicies", "clubStaff", 0, "Club staff role policies"],
    ["clubs", "public", 0, "Published clubs"],
    ["clubTemplateVariants", "public", 0, "Club ShoutOut template versions"],
    ["commerceProducts", "public", 0, "BartR store products"],
    ["dataClassification", "master", 0, "This classification register"],
    ["legalDocuments", "master", 1, "Legal document drafts (policies, contracts, terms) and status; staff uid of last editor; Master Admin read/write; no patron data"],
    ["legalDocuments/versions", "master", 1, "Immutable published versions of legal documents (text, effective date, reason, publisher staff uid, SHA-256); never updated or deleted"],
    ["legalPublished", "public", 0, "Live text of published legal documents (no uid, no reason); Master Admin write"],
    ["displayAccessLogs", "clubAdmin", 0, "Display board access logs"],
    ["displayBoardSecrets", "secret", 0, "Display board keys"],
    ["displayDevices", "public", 0, "Registered display devices (display boards read them without sign-in)"],
    ["djProfiles", "public", 0, "Published DJ profiles"],
    ["doohSimPlays", "master", 0, "DOOH test feed ad requests and proof-of-play log (Functions-only, 90-day TTL)"],
    ["doohSimScreens", "master", 0, "DOOH test feed screen setups (Functions-only, 1-year TTL)"],
    ["doohSimSettings", "master", 0, "DOOH test feed on/off for the app's venue search and ShoutOut splash, and the per-minute app play counter (Functions-only, no uid)"],
    ["adGamSettings", "master", 0, "Google Ad Manager test slot switch: on/off, surfaces, ad unit path, staff uid (Functions-only; 1-year TTL; no patron data)"],
    ["doohFeedPlays", "master", 0, "DOOH test feed plays shown in the app's venue search and ShoutOut splash: surface, campaign, time, price; no uid, device or location (Functions-only, 90-day TTL)"],
    ["emailOtpChallenges", "secret", 1, "Email sign-in codes (hashed)"],
    ["entityFollows", "ownMaster", 0, "Venues and people a patron follows"],
    ["events", "public", 0, "Published events"],
    ["featureServiceAccessThrottle", "secret", 0, "Feature access rate limits"],
    ["featureServiceAuditHead", "master", 0, "Audit chain head"],
    ["featureServiceAuditLogs", "master", 1, "Tamper-evident security audit trail"],
    ["featureServices", "internal", 0, "Feature switches"],
    ["botDeeSettings", "internal", 0, "BOT DEE conversation settings (idle pause); signed-in read, Functions-write"],
    ["botDeeCityTokens", "internal", 0, "BOT DEE city/place tokens (aliases in 11 langs); Master Admin read, Functions-write; no Gemini auto-learn; no IP"],
    ["placeEvents", "public", 0, "Events shown on Place SMARTview cards (artist, venue, start/end, ticket link, artist social handles and public follower counts; Master Admin read; Functions-write; expireAt 1 day after the event ends; no patron data, no IP)"],
    ["smartViewPlaces", "public", 0, "Published Place SMARTview slices (thingsToDo, securityDetails, commuteDetails, venueList, aliases; schemaV 2 adds typed things, security, commute and venues lists, ADR 0060); Master Admin read full doc; patron reads via executeBotSession only; Functions-write; no IP"],
    ["botDeeThreads", "ownMaster", 1, "BOT DEE chat thread per signed-in uid (last 12 turns + idle clock + consent + hasUsedBotDee 0|1 + personalization + userbotdeelastUsedtime + chatTitles + headlessShoutOutDraft + headlessVipDraft + headlessDoorDraft + reservationRoomDraft + sessionWorkflow + joinedRoomId + joinedRoomConversationId); spoken replies privilege-stripped (no Master Admin / Super Admin / SOS2FA / claims / beta-tester / Club Admin status); redaction does not log leaked text; Functions-write"],
    ["botDeeRooms", "ownMaster", 1, "BOT DEE Mingl session (hostUid, memberUids, status scheduled|open|ended|expired|cancelled, scheduledStart, liveOpened, smartNotification 0|1, expiresAt, sharedIntent); Functions-write; member-read; Search list is callable-only; no IP; no email/phone"],
    ["botDeeRooms/turns", "ownMaster", 1, "Shared Room SMARTview turns for joined BOT DEE sessions; Functions-write; no IP"],
    ["botDeeRooms/events", "ownMaster", 1, "Shared BOT DEE session events (same shape as private thread events); Functions-write; member-read; no IP; no private thread copy"],
    ["botDeeRoomMembers", "ownMaster", 0, "BOT DEE session membership (role host|guest, canInvite, rsvp, joined/left, lastPresenceAtMs); Functions-write; member-read of own row; no IP"],
    ["botDeeRoomInvites", "secret", 0, "BOT DEE session invite hashes (SHA-256 only, targetUid, TTL 24h); Functions-only; never client-readable"],
    ["translateRooms", "ownMaster", 1, "Translate beta room (mode p2p|meeting, hostUid, memberUids, members {name, hearLanguage, handRaised, muted}, floorUid, invitedUids of Mingl friends invited by members, scheduledStartMs (optional start time the host picks; the room then lives until 24h after it, at most about 8 days), expiresAt 24h; no join code since #242); Functions-write; member-read; no audio; no IP; no email/phone"],
    ["translateRooms/translateRoomPrivate", "ownMaster", 1, "Translate beta host-only doc: the room join code the host shares, hostUid, expireAt 24h; Functions-write; host-read only, never members"],
    ["translateRooms/turns", "ownMaster", 1, "Translate beta turns: speaker name + transcript + translations as text only (never audio), expireAt 24h; Functions-write; member-read; no IP. Since s3.5.025 BOT DEE answers are turns too (isBot, askedByUid, same 24h expireAt); the asker's food choices and city are never stored. Since s3.5.031 a turn may carry editedAtMs (set when its sender edits it within 5 minutes) and a BOT DEE answer carries forTurnId (the question it answers); an unsent message and its BOT DEE answers are deleted outright, no placeholder. Since s3.5.032 a BOT DEE answer may be up to 1800 characters with line breaks (a curated list); the question is searched with Google Search grounding and neither the question nor the findings are stored apart from the answer, except that the answer turn carries searchFull (the search text, max 6000 characters, plus up to 12 https source links) so the room can open the full search return; it expires with the room"],
    ["translateRooms/translateBackgrounds", "ownMaster", 1, "Translate shared chat background offer (s3.5.033): one small JPEG (max 300 KB, shrunk on the phone) or a link to one of the offering patron's own public FLOQR pictures, who offered it, how each other member answered (accepted or declined, with their display name), expireAt = the room's expiry (24h); Functions-write; member-read; it may show faces, so it is shown only to members and each chooses to accept; deleted with the room and when replaced or removed by its offerer; no IP"],
    ["translateRoomCodes", "secret", 0, "Translate beta 6-character join codes → roomId (TTL 24h); Functions-only; never client-readable"],
    ["translateThrottle", "secret", 0, "Translate beta per-uid hourly counters: {uid} for translations (240/h), {uid}_rooms for room create/join (30/h); Functions-only; no IP"],
    ["botDeeRoomTabs", "ownMaster", 0, "Shared BOT DEE tab (opt-in uids, FloqR Stripe collector, status); Functions-write; member-read; no card last4"],
    ["botDeeRoomTabs/lines", "ownMaster", 0, "Shared tab line items (item, amountCents, addedByUid, status); Functions-write; member-read; no PAN/last4"],
    ["botDeeRoomAudit", "master", 0, "Unchained BOT DEE session join/deny/end/pay/kick audit; Functions-write; Master Admin read; no IP"],
    ["botDeeRoomInviteThrottle", "secret", 0, "BOT DEE session invite rate limits per uid; Functions-only"],
    ["botDeeRoomTurnThrottle", "secret", 0, "BOT DEE session turn rate limits per room; Functions-only"],
    ["botDeeVoiceSessions", "ownMaster", 0, "BOT DEE Voice beta (Gemini Live) sessions: uid, mode private|room, model, status, token count, TTL 2h, end counts only; no audio, no transcript, no IP; Functions-only"],
    ["botDeeVoiceThrottle", "secret", 0, "BOT DEE Voice ephemeral-token rate limit per uid (30 / 10 min); Functions-only"],
    ["botDeeFaceSettings", "secret", 0, "BOT DEE Face beta admin settings: Anam avatar id, voice switch anam|google|donald, Anam cloned voice id, vision on/off, Cartesia voice id, portrait URL, likeness name; Functions-only; no API keys"],
    ["botDeeFaceSessions", "ownMaster", 0, "BOT DEE Face beta per voice session: uid, mode, voice used, face shown, token count, TTL 2h; no audio, no video, no camera frame, no transcript, no IP; Functions-only"],
    ["botDeeFaceThrottle", "secret", 0, "BOT DEE Face Anam token rate limit per uid (40 / 10 min); Functions-only"],
    ["botDeePortraits", "ownMaster", 1, "My AI portrait beta: one Gemini-made portrait per uid (Storage URL + path, background, model, consent version + time, used-for-Face flag); uploaded photo never stored; Functions-only; owner deletes any time"],
    ["accountLinkRequests", "secret", 1, "Owner-confirmed link request: fromUid, toUid, kind, tries, status; no identifier stored; expireAt 15 min; Functions-only"],
    ["smsRedirectAttempts", "secret", 1, "Email-to-mobile sign-in redirect: wrong tries and lock time per hashed verified email (no address, no number); expireAt 24 h; Functions-only"],
    ["smsRedirectThrottle", "secret", 0, "Email-to-mobile sign-in redirect: per-device ask counter keyed by a hash of the IP (no IP stored); expireAt 1 h; Functions-only"],
    ["botDeePortraitThrottle", "secret", 0, "My AI portrait rate limit per uid (8 / 24 h, expireAt); Functions-only"],
    ["botDeeKnowledge", "secret", 0, "BOT DEE knowledge docs (BOT-DEE_whoamI founder bio, BOT-DEE_pronunciation, BOT-DEE_about aboutBOTDEE_xx, BOT-DEE_features + FloqR_features Features_xx, BOT-DEE_currentFacts owner-checked current facts); owner-approved public copy, 11 languages; no patron data; Functions-only read"],
    ["entityPages", "public", 0, "Addresses of public provider pages (entity name, type, target id; older names redirect). Commercial providers only, never patrons; Functions-only store, shown through entityPage"],
    ["entityPageTargets", "public", 0, "Current page address of each provider (type, target id, address); Functions-only"],
    ["entityProfiles", "public", 0, "Public page of an organizer, promoter, DJ or photographer: only what they sent and Master Admin approved. Functions-only store, shown through entityPage; removed from Master Admin on request"],
    ["pageUpdateLinks", "secret", 0, "Private links to the provider update form: token hash, business name and city, draft answers, uploaded pictures, email-code hash; no private contact; 30-day TTL; Functions-only"],
    ["pageUpdates", "secret", 1, "Page updates sent by commercial providers: changes, events, DJ dates, proof, and the sender's private name, role, email and phone; TTL 180 days waiting, 90 days rejected, 2 years approved; DSAR export + erase; Functions-only"],
    ["providerContacts", "secret", 1, "Business contacts FloqR wrote to or who agreed to hear from FloqR: business name, email, phone, Instagram, where it was found, status, consent text and time, stop-link hash; TTL 1 year contacted, 2 years agreed; after a no only the name is kept for 3 years; DSAR export + erase; Functions-only"],
    ["pageUpdateThrottle", "secret", 0, "Update forms opened per hour, a number only; 2-hour TTL; Functions-only"],
    ["outreachSettings", "master", 0, "Sender name, postal address and reply address used in first messages; Functions-only"],
    ["botDeeNameConsents", "secret", 1, "A friend's first name a patron asked BOT DEE to remember, kept only after the friend agreed in their own language (page with 18+ box, or verbal): patronUid, name, friend's language, method, statement version + text, status, times, invite token (pending only), withdrawal-token hash; no face, voiceprint or contact details; pending 24 h, granted 12 months (TTL); withdrawal link deletes at once; patron DSAR export + erase; Functions-only"],
    ["botDeeConsentProof", "secret", 1, "Proof of a friend's consent to BOT DEE remembering their first name: statement text + version, language, 18+ confirmation, time; for verbal consent the audio clip and its transcript (Gemini checks it is a clear yes; it never identifies the speaker); same expiry as the consent (TTL); deleted on withdrawal, forget or the patron's erasure; Functions-only"],
    ["botDeeSkills", "secret", 0, "BOT DEE skills (ADR 0012): approved knowledge about companies, services and partner offers: name, keywords, source text or website, 11-language text, approved snapshot, who approved; public business copy, no patron data; Functions-only"],
    ["botDeeSkillSettings", "secret", 1, "BOT DEE skills settings: character cap, last website run, webhook-key hash, and the opted-in Master Admin's own sign-in email for approval mail (staff data, deleted when switched off); Functions-only"],
    ["botDeeOutfits", "internal", 0, "BOT DEE outfits: which Anam avatar id goes with each outfit, the night and Christmas windows and the change lines, set by Master Admin; no patron data; Functions-only"],
    ["botDeeSkillUsage", "secret", 0, "BOT DEE skill answer counts per skill per month (chat, voice); no patron data; TTL 25 months on expireAt; Functions-only"],
    ["cloudUsageDaily", "secret", 0, "Cloud Usage: Gemini calls and token totals per feature per UTC day ({day}_{feature}); no uid, no prompt, no reply; TTL about 13 months on expireAt; Functions-only; read by Master Admin through getCloudUsage"],
    ["cloudUsageSettings", "secret", 0, "Cloud Usage: optional Anam plan override {planMinutes, resetDay}; business settings, no personal data; Functions-only"],
    ["botDeePatronFeedback", "secret", 1, "Feedback a patron asked BOT DEE to send to the FLOQR feedback mailbox (uid, their words, language, chat/voice, time, mail log id, contact choice email/phone/both/none — the email carries their account email/phone only when they agree) plus state_{uid} (open draft + today's send count); no name, address or IP stored; no AI call; sent copies expire 12 months after sending, the draft 1 hour after the last change (TTL); DSAR export + erase; Functions-only"],
    ["botDeeWhatsNewSeen", "secret", 1, "BOT DEE What's New log per uid (waslastlyRequested {botdee|floqr: askedAtMs, answeredAtMs}) so What's New shows only features added since; no message text, no IP; expireAt 12 months after last ask (TTL); DSAR export + erase; Functions-only"],
    ["botDeeFounderTold", "secret", 1, "BOT DEE founder-story marker per uid (key = uid; highlightsAtMs, moreAtMs): so BOT DEE tells about its founder once per chat or day; no message text, no IP; expireAt 24 hours after the last telling (TTL); DSAR export + erase; Functions-only"],
    ["botDeeThreads/events", "ownMaster", 1, "Append-only BOT DEE chat events for one uid thread; Functions-write"],
    ["botDeeThreads/archive", "ownMaster", 1, "Opt-in BOT DEE durable messages; survives idle pause; Functions-write; no IP"],
    ["botDeeThreads/memories", "ownMaster", 1, "User-controlled BOT DEE memories; Functions-write; opt-in"],
    ["botDeeThreads/webAnswers", "ownMaster", 1, "BOT DEE web answers beta: full Gemini Google Search answer (text, image URLs, sources, Search Suggestions) linked to one model turn by webAnswerId; owner-read; Functions-write; reopen never re-calls Gemini"],
    ["botDeeThreads/research", "ownMaster", 1, "BOT DEE research library items (IDs/notes, not Google Places copies)"],
    ["botDeeThreads/savedChats", "ownMaster", 1, "Chats the patron cleared with Clr or New chat: label and which messages in events belong to it; no end date, kept until the patron deletes history or the account; owner-read; Functions-write; never sent to Gemini"],
    ["botDeeThreads/summaries", "ownMaster", 1, "BOT DEE conversation summaries; Functions-write"],
    ["botDeeThreads/executions", "ownMaster", 0, "Per-thread workflow checkpoints (legacy nested path)"],
    ["botDeeExecutions", "ownMaster", 0, "BOT DEE workflow checkpoints and idempotency receipts; Functions-write"],
    ["botDeeFeedback", "ownMaster", 0, "SMARTview evidence relevant/not-relevant votes and identity disputes; not consent"],
    ["botDeeLegalGates", "internal", 0, "Master Admin provider legal-approval records (no secrets)"],
    ["botDeeProviderSlots", "internal", 0, "BOT DEE later-fill integration slots: enabled 0|1, secret names, legalEvidenceRef, expiresAt; no secret values"],
    ["botDeeCapabilityManifest", "internal", 0, "BOT DEE version/capability registry; signed-in read, Functions-write"],
    ["botDeeSmartViewDiagnostics", "master", 0, "People SMARTview Gemini/translation token and job diagnostics (no summary text)"],
    ["botDeeAccessThrottle", "secret", 0, "BOT DEE access-denial log rate limits"],
    ["floqAiAccessThrottle", "secret", 0, "Legacy BOT DEE access-denial throttle id (pre-botDee rename; deny-all)"],
    ["floqrAdmins", "master", 1, "Assigned FloqR Admins (template catalog access)"],
    ["friendRequests", "ownMaster", 0, "Friend requests"],
    ["friendships", "ownMaster", 0, "Friend connections"],
    ["guestListCampaigns", "public", 0, "Published guest list offers"],
    ["guestListRequests", "ownClubStaff", 1, "Guest list sign-ups"],
    ["inboxNotifications", "ownMaster", 1, "Patron Inbox messages (recipientUid). Translate invites (type translateInvite) carry expireAt and are deleted with their room; on account deletion receipts and shoutoutStatus rows are tokenized (recipientUid → privacyTokens token; no email, card digits, IP, location, title or shoutoutId/orderId/reservationId links) and get expireAt = paid date + configured retention years; other rows are deleted; Firestore TTL (s3.4.033; live-account receipts and the order ledger: ADR 0002 phase 2)"],
    ["liveContent", "public", 0, "Content playing on display boards"],
    ["messages", "ownMaster", 1, "Mingl messages (participants only)"],
    ["minglAudit", "master", 0, "Mingl moderation audit"],
    ["minglConnections", "ownMaster", 0, "Mingl connections"],
    ["minglGists", "public", 0, "Public Mingl posts"],
    ["mobileTestRuns", "master", 0, "Mobile test runs"],
    ["notifications", "ownMaster", 0, "Patron notifications"],
    ["oidcAuthCodes", "secret", 0, "Short-lived OIDC authorization codes (PKCE) for FloqMedia Spatial Studio; Functions-write"],
    ["patronRanks", "public", 0, "Patron leaderboard"],
    ["patronShoutoutArchives", "ownMaster", 0, "A patron's ShoutOut history"],
    ["passes", "ownMaster", 1, "Digital pass / QR tokens (VIP and event check-in). Guest passes hold a guest name and contact and every pass carries expireAt (days after expiry set in Data Retention, default 30, TTL). A bought door pass copies its check-in time to the order (ADR 0034)"],
    ["passTransferSettings", "ownMaster", 1, "Per venue: whether tickets can be transferred, the dates it is off, and the VIP Door Pass price. No personal data (ADR 0034)"],
    ["passGroups", "ownMaster", 1, "A patron's saved send-to groups: names with a phone number, email or account id. Deleted a year after the last change (TTL) and on account deletion (ADR 0034)"],
  ["serverSecrets", "ownMaster", 1, "Server-only keys (passQr: the random key that pass QR codes are rebuilt from). No personal data; no client can read or write it (ADR 0034)"],
    ["patronTemplateVariants", "ownMaster", 0, "A patron's saved templates"],
    ["paymentLedger", "clubAdmin", 1, "Payments and payouts"],
    ["emailIndex", "secret", 1, "SHA-256 of a verified email → uid uniqueness index (doc id e{hash}); Functions-write; no address stored; erased with the account"],
    ["phoneIndex", "secret", 1, "E.164 mobile → uid uniqueness index (doc id p{digits}); Functions-write; same phone = same person; no IP"],
    ["pickupRequests", "ownMaster", 1, "RydR pickup requests"],
    ["platformSettings", "public", 0, "Public platform settings"],
    ["privacyConsents", "ownMaster", 1, "Privacy consent records"],
    ["privacySettings", "secret", 0, "Data-retention policy (retention/receiptRetentionYears, confirmedBy, confirmedAt, counselReview; retention/history change log with reason and admin uid). Server-only; set from Master Admin → Legal & Retention → Data Retention through Master Admin callables (docs/wiki/Data-Retention-Setup.md). ageRules: per-country minimum ages (use FLOQR / bookings), ageRules/history change log with reason and admin uid, set from Master Admin → Legal & Retention → Age Rules (no patron data). translateAnchors: Translate Share earbuds voice/camera anchor switches + counselReview, translateAnchors/translateAnchorHistory change log with reason and admin uid, expireAt 7 years + TTL (no voice clips or photos, which are never stored)"],
    ["privacyTokens", "secret", 1, "Receipt tokenization map token → uid for deleted accounts; server-only; re-identify only for audit, dispute or chargeback; expireAt = last receipt retention date (TTL)"],
    ["promoterOnboardingRecords", "ownMaster", 1, "Promoter onboarding paperwork"],
    ["promoterProfiles", "public", 0, "Published promoter profiles"],
    ["promotionGroups", "internal", 0, "Promotion groups"],
    ["roleRequests", "ownClubAdmin", 1, "Requests to join a club role"],
    ["scheduleNotifyQueue", "clubPrivileged", 1, "Pending staff schedule notifications"],
    ["scheduleShiftAudit", "clubPrivileged", 0, "Staff schedule change history"],
    ["scheduleShifts", "ownClubStaff", 0, "Staff schedule shifts"],
    ["schedulingSubscriptions", "clubAdmin", 0, "Club scheduling subscription"],
    ["serviceOrders", "ownClubAdmin", 1, "Paid service orders"],
    ["sinemaCastProfiles", "ownMaster", 1, "Si-nema cast likeness profiles (clothed reference photo refs, body measurements, consent record, 18+ age assurance); DLP labels tied to consent; Functions-write; no IP"],
    ["sinemaRenderSpend", "ownMaster", 0, "Si-nema per-owner daily render spend estimate (USD counter, day key); Functions-write"],
    ["sinemaCastTags", "ownMaster", 0, "Si-nema cast tag locks (owner uid, tag, cast id) so one owner never gets two profiles with the same tag; Functions-write"],
    ["sinemaCastAudit", "ownMaster", 1, "Si-nema cast consent, ID-check and reference-set events (cast id, owner uid, consent id, verifier email, reason); Functions-write"],
    ["sinemaRenderJobs", "ownMaster", 0, "Si-nema render jobs (provider, prompt, guide file paths, estimated cost, status, output path); provider keys never stored; Functions-write"],
    ["sinemaShots", "ownMaster", 0, "Si-nema shot records (stencil/camera/cast tags, scene_end, placement slots, attempts cost meter, render guide file refs); Functions-write"],
    ["sinemaStencils", "ownMaster", 0, "Si-nema place stencils (grant pin + named FloqMedia camera ids; no geometry copy); Functions-write"],
    ["sinemaAdListings", "ownMaster", 1, "Si-nema ad network listings (business or advertiser name, description, stencil or creative refs, scene rules, licence signer name and role, quote, status, review checklist); Functions-only read and write; expireAt TTL"],
    ["sinemaAdListingPrivate", "ownMaster", 1, "Si-nema ad network listing private record (owner uid, contact email, Stripe customer / subscription / checkout ids); Functions-only; expireAt TTL"],
    ["clubAdSubscriptions", "master", 1, "FLOQR advertising accounts (clubs and outside companies): isFloqRadsvcsubscribed, accepted terms version / price / time / language / uid, plan, status, paid-until date, Stripe ids, last message and its channels; for a company its name, contact email and link hash; Functions-write, Master Admin read; expireAt TTL"],
    ["sinemaScenes", "ownMaster", 0,"Si-nema scene pins (projectId + pinRevisionId + 48h clock); no geometry copy; Functions-write"],
    ["venueFloorMaps", "public", 0, "VIP reserV floor maps a venue admin turned on from a Spatial Studio draft (plan SVG, sections, capacity, prices, publisher role only; no uid, email or IP); Functions-only; read by VIP reserV through getVipLivePlan"],
    ["venueFloorMapDrafts", "ownClubAdmin", 0, "Venue floor-map drafts published from FloqMedia Spatial Studio (plan SVG, size, Studio project id and revision, publisher role only; no uid, email or IP); Functions-only; replaced on each publish, deleted on Discard"],
    ["spatialGrantRefs", "ownMaster", 0, "FloqMedia Spatial Studio grant references only (no files, no tokens); Functions-write"],
    ["shoutoutAudit", "clubAdmin", 0, "ShoutOut moderation history"],
    ["shoutoutEvidence", "master", 0, "ShoutOut evidence log: one hash-linked entry per event (action, time, status, fingerprints); no name, contact, text or IP; Functions-only, add-only; expireAt TTL 7 years"],
    ["shoutoutEvidenceDetails", "master", 1, "ShoutOut evidence log: who acted (uid, email, phone, sign-in method) and what the ShoutOut said; Functions-only; expireAt TTL 7 years, 90 days after account deletion"],
    ["shoutoutEvidenceSources", "master", 1, "ShoutOut evidence log: IP address and browser seen by the server; Functions-only; expireAt TTL 12 months, 90 days after account deletion"],
    ["shoutoutEvidenceHead", "master", 0, "ShoutOut evidence log: hash and number of the newest entry; Functions-only; no personal data"],
    ["paymentIpLog", "master", 1, "IP address and browser seen at checkout, one per order, for card disputes; Functions-only; expireAt TTL 12 months or 120 days after a booked event, 120 days after account deletion, paused while a dispute is open"],
    ["clubTextApprovals", "master", 0, "Short numbers in ShoutOut alerts to venues (venue id, ShoutOut id) and tries per phone (one-way code of the number); Functions-only; expireAt TTL 7 or 30 days"],
    ["freeShoutoutSettings", "master", 0, "Free ShoutOuts at bars: on or off, wait between free ones, who approves at new bars; Functions-only"],
    ["freeShoutoutVenues", "master", 0, "Free ShoutOuts: each bar's settings and the secret behind its changing screen code; Functions-only; no personal data"],
    ["freeShoutoutTurns", "master", 0, "Free ShoutOuts: one-way code of a person and bar, to allow one free an hour; Functions-only; expireAt TTL 10 minutes after the wait"],
    ["freeShoutoutGuestCodes", "master", 0, "Free ShoutOuts: hashed one-time codes and tries under a one-way code of the number or email; Functions-only; expireAt TTL 2 hours"],
    ["freeShoutoutGuests", "master", 1, "Free ShoutOuts: a guest's confirmed phone number or email; Functions-only; expireAt TTL 2 hours"],
    ["freeShoutoutSends", "master", 0, "Free ShoutOuts: hashed key that lets a sender see their own ShoutOut's state; Functions-only; expireAt TTL 30 days"],
    ["freeShoutoutApiCalls", "master", 0, "Calls per app and minute to the free ShoutOut API; Functions-only; no personal data; expireAt TTL 1 hour"],
    ["guestAlertBoards", "master", 0, "BOT DEE guest alerts, test project only: a made-up restaurant and its screen keys; Functions-only; no personal data; expireAt TTL 24 hours"],
    ["guestAlerts", "master", 0, "BOT DEE guest alerts, test project only: an order or party number, its state, language and the guest page's random key; no name or contact; Functions-only; expireAt TTL 24 hours"],
    ["appApiClients", "master", 0, "Apps that may call FloqR's API: their Microsoft Entra identity and call limit; Functions-only; no keys, no personal data"],
    ["shoutoutComplianceLogs", "master", 1, "ShoutOut compliance logs (an IP address from before the evidence log is cleared at 12 months)"],
    ["shoutoutComplianceMeta", "master", 0, "ShoutOut compliance settings"],
    ["shoutoutRecommendations", "internal", 0, "ShoutOut suggestions"],
    ["shoutouts", "ownClubStaff", 1, "ShoutOut requests (board text shows on the venue display); Functions-write for paid Stripe fulfill and headless pending submit"],
    ["smartVisualAdPolicy", "master", 0, "SMARTvisuals labeled-ad slot policy (AdSense off; mock fill from authorized tags)"],
    ["smartVisualAuditLogs", "master", 1, "SMARTvisual Studio publish/override/sanitizer denials (actor email; Functions-write)"],
    ["smartVisualDrafts", "master", 1, "SMARTstencil/SMARTbackground drafts; review until SOS2FA approve; patrons never read"],
    ["featuresSmartviewApprovals", "master", 0, "Editorial approval stamps for Features SMARTview public copy; Functions-write; no IP"],
    ["featuresSmartviewDrafts", "master", 0, "Unpublished Features SMARTview ingest drafts; patrons never read; Functions-write"],
    ["featuresSmartviewAuditLogs", "master", 1, "Features SMARTview approve/rollback audit (actor email; Functions-write; no IP)"],
    ["smartVisualOverrides", "master", 0, "Authorized host/admin SMARTvisual asset overrides (backgroundId, backgroundIds for random rotation, stencilId, tags; Functions-write; no IP)"],
    ["smartVisualPublished", "master", 1, "Studio-published SMARTbackground overlay keyed by catalog id (bg-miami); raster/svg for Place SMARTview; Functions-write; patrons never read; no IP"],
    ["smartVisualSelections", "secret", 0, "Cached classification hash → approved asset IDs (Functions-write; no titles stored)"],
    ["sos2faChallenges", "secret", 1, "SOS2FA sign-in challenges"],
    ["sos2faPasskeyAccounts", "secret", 1, "SOS2FA passkeys of each Master Admin: public key, the name given to it, site and times, and a hash of the recovery key; no fingerprint, face or PIN; kept until removed or the account is deleted; Functions-only"],
    ["sos2faPasskeyChallenges", "secret", 0, "One-time SOS2FA passkey challenges; expireAt 5 minutes, TTL; Functions-only"],
    ["sos2faRecoveryAttempts", "secret", 0, "SOS2FA recovery code attempts"],
    ["sos2faSessions", "secret", 0, "SOS2FA unlocked sessions"],
    ["sos2faTotp", "secret", 0, "SOS2FA authenticator secrets"],
    ["spotAdCampaigns", "public", 0, "Ads shown on display boards"],
    ["staffMarketingConsentLogs", "ownClubAdmin", 1, "Staff marketing media consent evidence"],
    ["staffMarketingConsentThrottle", "secret", 0, "Staff consent change rate limits"],
    ["stripeConnectAccounts", "clubAdmin", 1, "Club/seller Connect bindings (Functions-only acct id); VIP Club Stripe reads this, not clubLocations.stripeConnectAccountId"],
    ["stripeWebhookEvents", "secret", 0, "Payment processor events"],
    ["suprstarRequests", "ownClubAdmin", 1, "floqCast live video requests"],
    ["suprstrEntitlements", "ownMaster", 0, "floqCast purchases"],
    ["suprstrLive", "public", 0, "floqCast live pointer for display boards"],
    ["suprstrSessions", "public", 0, "floqCast live sessions for display boards"],
    ["suprstrSessions/calleeCandidates", "public", 0, "floqCast display connection details"],
    ["suprstrSessions/callerCandidates", "public", 0, "floqCast phone connection details"],
    ["suprstrSessions/displayJoins", "public", 0, "floqCast display rejoin pings for renegotiate"],
    ["system", "master", 0, "System records"],
    ["mailSettings", "master", 1, "Sender address of every FLOQR email, and the Master Admin who last changed it; Functions-only read and write"],
    ["systemMailLogs", "master", 1, "Email delivery logs"],
    ["templates", "public", 0, "ShoutOut templates"],
    ["translationOverrides", "public", 0, "Translation corrections"],
    ["translationSettings", "public", 0, "Translation settings"],
    ["twilioComplianceLogs", "master", 1, "SMS / WhatsApp compliance logs"],
    ["twilioDebuggerEvents", "master", 0, "Messaging error events"],
    ["twilioFeatureLogs", "master", 0, "Messaging feature logs"],
    ["twilioSmsLogs", "clubAdmin", 1, "SMS delivery logs"],
    ["twilioWhatsAppLogs", "clubAdmin", 1, "WhatsApp delivery logs"],
    ["smartViewTranslationJobs", "ownMaster", 0, "People SMARTview translation queue (revision/hash, locale, status; Functions-write)"],
    ["userBlocks", "ownMaster", 0, "Blocked people"],
    ["usercharacter_analysis", "ownMaster", 1, "Patron SMARTsummary source + per-locale translations (usercharacter_analysis/{uid}); Functions-write; signed-in viewers may read when publicWithinFloqr==1 and not blocked; no IP"],
    ["users", "ownMaster", 1, "Patron accounts (name, email, phone, preferences)"],
    ["venueTemplateRoles", "clubAdmin", 0, "Who may manage a venue's templates"],
    ["venueTemplateTags", "public", 0, "Club-owned template Tag chips only (read public for patron cards; writes denied for shared FloqR templates)"],
    ["workerAssociationRequests", "ownClubAdmin", 1, "Staff requests to join a club"]
  ];

  function flag(value) {
    return value === 1 || value === true || value === "1" ? 1 : 0;
  }

  function presetRow([collection, preset, pii, description]) {
    const p = PRESETS[preset];
    return {
      collection,
      description,
      scope: CLUB_PRESETS.has(preset) ? "club" : "platform",
      isPublicAccessible: p[0],
      isPatronAccessible: p[1],
      isRegularEmployeeAccessible: p[2],
      isPrivilegedEmployeeAccessible: p[3],
      isClubAdminAccessible: p[4],
      isMasterAdminAccessible: p[5],
      ownRecordReadable: p[6],
      containsPII: pii ? 1 : 0,
      retentionDays: 0
    };
  }

  // Field-level overrides inside a broader collection: [collection, field, preset, containsPII, description]
  const FIELD_ROWS = [
    ["adInvoices", "billToName", "ownClubAdmin", 1, "Who is billed; removed when the account is deleted"],
    ["adInvoices", "billToEmail", "ownClubAdmin", 1, "Billing email; removed when the account is deleted"],
    ["adInvoices", "billToPhoneMasked", "ownClubAdmin", 1, "Last digits of the phone an ad was texted from"],
    ["adInvoices", "stripePaymentIntentId", "ownClubAdmin", 0, "Stripe payment reference; no card data"],
    ["adInvoices", "deliverPhone", "master", 1, "Full phone number an ad was texted from; never returned to a browser other than Master Admin's"],
    ["adInvoices", "intakeTokenHash", "master", 0, "Hash of the private link of a texted ad; never returned by a callable"],
    ["adCampaignPrivate", "contactPhone", "master", 1, "Full phone number an ad was texted from"],
    ["adCampaignPrivate", "contactEmail", "ownMaster", 1, "Contact email of the poster"],
    ["adCampaignPrivate", "approvedByEmail", "master", 1, "Master Admin who approved the ad; moved off the public ad in s3.6.014"],
    ["users", "marketingMediaConsent", "ownClubAdmin", 1, "Staff consent to appear in a club's marketing media (Club Admins of the affiliated club)"],
    ["users", "email", "ownMaster", 1, "Account email"],
    ["users", "phone", "ownMaster", 1, "Account phone number (client-visible; claimPatronPhone also writes E.164)"],
    ["users", "phoneE164", "ownMaster", 1, "Normalized E.164 mobile; Functions-write via claimPatronPhone / mergePatronAccounts; no IP"],
    ["users", "botDeeChatContext", "ownMaster", 0, "Patron switch (boolean, off by default): lets BOT DEE use the patron's own public food choices and city in a Translate chat. BOT DEE answers are shown to everyone in the chat (s3.5.025); off for EU/UK/EEA or unknown country until the EU AI endpoint is live; cleared on account deletion"],
    ["users", "botDeeChatShared", "ownMaster", 0, "Patron switch (boolean, off by default), written by the same checkbox as botDeeChatContext under the s3.5.025 wording that BOT DEE answers are shown to everyone in the chat. Without it the older switch stays off; cleared on account deletion"],
    ["users", "ageBand", "ownMaster", 1, "Age band from the age check: under18 | 18-20 | 21+ | 18+ (s3.5.078: confirmed of age, no years). The birth date is never stored; Functions-write via setAgeBand"],
    ["users", "emailVerified", "ownMaster", 1, "True when Firebase Auth holds this email as confirmed (emailed link). A typed email is not used until then (s3.5.091); Functions-write via syncVerifiedContact"],
    ["users", "emailVerifiedAtMs", "ownMaster", 1, "When the email was first confirmed; Functions-write"],
    ["users", "phoneVerified", "ownMaster", 1, "True when Firebase Auth holds this mobile as confirmed (SMS or WhatsApp code); Functions-write via syncVerifiedContact"],
    ["users", "phoneVerifiedAtMs", "ownMaster", 1, "When the mobile was first confirmed; Functions-write"],
    ["users", "contactRemindedAtMs", "ownMaster", 0, "When the last verify-your-email / verify-your-mobile reminder was written, per kind (at most one a day); Functions-write"],
    ["users", "ageYears", "ownMaster", 1, "Age in whole years on the day the age check was answered, capped at 25 (s3.4.083), so per-country minimum ages from Master Admin → Legal & Retention → Age Rules can be applied; counts up with ageBandSetAtMs. The birth date is never stored; Functions-write via setAgeBand; exported and erased with the account"],
    ["users", "ageReview", "ownMaster", 1, "Request to FLOQR to review the age (s3.5.079): status pending | reset | declined, request and decision times, last 5 events each with the Master Admin uid and a short reason; no ID document or number; Functions-write; kept with the account"],
    ["users", "phoneNormalized", "ownMaster", 1, "Alias of phoneE164; Functions-write"],
    ["users", "mergedInto", "ownMaster", 0, "Survivor uid when this Auth account was merged; Functions-write; Auth is not deleted"],
    ["users", "mergedFromUids", "ownMaster", 0, "Auth uids merged into this survivor"],
    ["users", "accountStatus", "ownMaster", 0, "active | merged; Functions-write"],
    ["users", "linkedEmails", "ownMaster", 1, "Emails collected across merged Auth accounts"],
    ["users", "linkedAuthUids", "ownMaster", 0, "Auth uids linked by Master Admin merge"],
    ["emailIndex", "uid", "secret", 0, "Owner uid of this verified email"],
    ["phoneIndex", "uid", "secret", 0, "Owner uid of this mobile"],
    ["phoneIndex", "phoneE164", "secret", 1, "Normalized E.164 stored on the uniqueness index"],
    ["users", "countryCode", "ownMaster", 0, "ISO country from the static in-page catalog"],
    ["users", "residenceCountry", "ownMaster", 0, "Country the patron confirmed they live in (ISO code), required; picks the consent rule (ADR 0054). Not shown to other patrons; exported and erased with the account"],
    ["users", "residenceConfirmedAtMs", "ownMaster", 0, "When the patron confirmed that country"],
    ["users", "regionCode", "ownMaster", 0, "State / province / region code for taxi pickup"],
    ["users", "taxiPickupAddress", "ownMaster", 1, "Private RydR pickup line (composed street + city + ZIP/postal)"],
    ["users", "taxiStreetNumber", "ownMaster", 1, "Private RydR street number"],
    ["users", "taxiStreetName", "ownMaster", 1, "Private RydR street name"],
    ["users", "taxiCity", "ownMaster", 1, "Private RydR pickup city"],
    ["users", "taxiRegion", "ownMaster", 1, "Private RydR state / province / region name"],
    ["users", "taxiRegionCode", "ownMaster", 0, "Private RydR state / province / region code"],
    ["users", "taxiPostalCode", "ownMaster", 1, "Private RydR ZIP or postal code"],
    ["users", "taxiPostalKind", "ownMaster", 0, "Private RydR postal kind (zip vs postal)"],
    ["users", "priorTravels", "ownMaster", 1, "Patron prior travel cities/countries (Mingl travel datapoint when opted in)"],
    ["users", "travelInterests", "ownMaster", 1, "Legacy prior travel list (dual-read with priorTravels)"],
    ["users", "futureTravelDestinations", "ownMaster", 1, "Patron future travel cities/countries (Mingl travel datapoint when opted in)"],
    ["users", "preferredLanguage", "ownMaster", 0, "Patron preferred language (grammar / bio / site default)"],
    ["users", "uiLanguage", "ownMaster", 0, "Patron FloqR chrome language"],
    ["users", "profileMediaSlots", "ownMaster", 1, "Public profile gallery (8 photos + 2 videos); same hero/gallery as the FLOQR public page and SMARTview media overlay"],
    ["users", "photoURL", "ownMaster", 1, "Auth/legacy profile photo; public-page slot 0 fallback when Profile Media is empty"],
    ["usercharacter_analysis", "sourceText", "ownMaster", 1, "Owner-authored or Gemini-drafted SMARTsummary in the source locale (patron uiLanguage); Functions-write"],
    ["usercharacter_analysis", "translations", "ownMaster", 1, "Per-locale SMARTsummary translations keyed by locale + revision/hash; source locale is stored as translations.{B}"],
    ["usercharacter_analysis", "publicWithinFloqr", "ownMaster", 0, "0|1 discoverability stamp so signed-in SMARTcard viewers can listen without a second summary store; Functions-write"],
    ["usercharacter_analysis", "summary_source", "ownMaster", 0, "patron_edit or gemini editorial provenance on the same analysis doc; Functions-write"],
    ["smartViewTranslationJobs", "sourceHash", "ownMaster", 0, "Hash of the source summary for stale-job guards; no summary text"],
    ["botDeeThreads", "hasUsedBotDee", "ownMaster", 0, "0 never used BOT DEE (first attempt); 1 has used; integer 0|1 not boolean; Functions-write on botDeeThreads/{uid}"],
    ["botDeeThreads", "userbotdeelastUsedtime", "ownMaster", 0, "Last meaningful BOT DEE send time (ms); read-before-write; not updated on page open alone; Functions-write"],
    ["botDeeThreads", "personalization.preferredAddressName", "ownMaster", 1, "What BOT DEE should call the signed-in patron (chosen name or title); Functions-write"],
    ["botDeeThreads", "personalization.demeanor", "ownMaster", 0, "BOT DEE tone: sociallyCool | professional | balanced; Functions-write"],
    ["botDeeThreads", "personalization.remindWhereLeftOff", "ownMaster", 0, "0|1 recap last two meaningful turns on return; default 1 for this experience; Functions-write"],
    ["botDeeThreads", "personalization.botDeePersonalizationVersion", "ownMaster", 0, "Versioned first-use overlay marker; below current generation still asks name/tone"],
    ["botDeeThreads", "botDeeSessionResetVersion", "ownMaster", 0, "One-shot chat reset per generation; overlay skip does not wipe later turns"],
    ["botDeeThreads", "retrievalFromSeq", "ownMaster", 0, "Transcript cursor after one-shot session reset; events with seq below this stay stored but are not retrieved or painted"],
    ["botDeeThreads", "chatTitles", "ownMaster", 1, "User-chosen display titles for + Chats rows keyed by minted conversationId (cv_ uuid); Functions-write; owner uid only; never sent to Gemini"],
    ["botDeeThreads", "currentConversationId", "ownMaster", 0, "Stable BOT DEE conversation id for the current slice; minted once; Functions-write"],
    ["botDeeThreads", "archiveConversationId", "ownMaster", 0, "Stable BOT DEE conversation id for the previous slice after idle rotate; Functions-write"],
    ["botDeeThreads", "headlessShoutOutDraft", "ownMaster", 1, "In-progress BOT DEE headless ShoutOut draft (venue, shoutout text, template-required patron inputs, jersey/name/photo fields, optional handle); Functions-write; no IP; cleared on submit/cancel"],
    ["botDeeThreads", "headlessVipDraft", "ownMaster", 1, "In-progress BOT DEE headless VIP reserV draft (club, night, section, party, holdId); Functions-write; no IP; cleared on checkout/cancel"],
    ["botDeeThreads", "reservationRoomDraft", "ownMaster", 0, "Room SMARTreservation facts (city/club, night/time validity flags, bookingMode interactive|headless, roomOpen); Functions-write; no IP; cleared when reservation flow completes"],
    ["botDeeThreads", "sessionWorkflow", "ownMaster", 0, "Remembered BOT DEE session intents and datapoints (reserve, shoutout, places, Fashion Week topics); no PII, no IP; Functions-write"],
    ["botDeeThreads", "joinedRoomId", "ownMaster", 0, "Active Room SMARTview id for this uid; Functions-write"],
    ["botDeeThreads", "joinedRoomConversationId", "ownMaster", 0, "Conversation that owns the Room SMARTview pointer; cleared on new chat / leave / end; Functions-write"],
    ["botDeeRooms", "joinTokenHash", "secret", 0, "Legacy Room SMARTview open-join hash; unused for Mingl invites (botDeeRoomInvites); Functions-write"],
    ["botDeeRooms", "memberUids", "ownMaster", 0, "Joined BOT DEE room members (uid list, host + 7 guests); Functions-write"],
    ["botDeeRooms", "expiresAtMs", "ownMaster", 0, "BOT DEE session TTL (4 hours from live open; scheduled rooms wait until open); Functions-write"],
    ["botDeeRooms", "scheduledStartMs", "ownMaster", 0, "Future start for a scheduled BOT DEE room; 0 for Join Now; Functions-write"],
    ["botDeeRooms", "scheduledTimeZone", "ownMaster", 0, "IANA zone from host device at schedule save (display only; compare in UTC); Functions-write"],
    ["botDeeRooms", "liveOpenedAtMs", "ownMaster", 0, "When Join Now or early start actually opened the room; TTL clock starts here; Functions-write"],
    ["botDeeRooms", "smartNotification", "ownMaster", 0, "0|1 Search SMARTnotification; 1 only if a schedule was set; Join Now stays 0; Functions-write"],
    ["botDeeRooms", "authorizedTitle", "ownMaster", 0, "Authorized Room SMARTview title persisted for Search art; never private chat; Functions-write"],
    ["botDeeRooms", "authorizedDescription", "ownMaster", 0, "Authorized Room SMARTview description persisted for Search art; never private chat; Functions-write"],
    ["botDeeRooms", "smartBackgroundId", "ownMaster", 0, "Published SMARTbackground id for Search SMARTnotification / Place SMARTview (catalog city, e.g. bg-miami); Functions-write; no IP"],
    ["botDeeRooms", "smartStencilId", "ownMaster", 0, "Published SMARTstencil id paired with the room visual; Functions-write; no IP"],
    ["botDeeRooms", "smartTags", "ownMaster", 0, "Authorized SMARTview tags (miami, beach, destination:*) for Search pills; never private chat; Functions-write"],
    ["botDeeRooms", "placeCards", "ownMaster", 0, "Public Place SMARTview snapshots (city, catalog tags, public-page href); no patron PII, no IP; Functions-write"],
    ["botDeeRooms", "lastPresenceAtMs", "ownMaster", 0, "Max member heartbeat for last-logout sweeper; timestamp only; no IP; Functions-write"],
    ["botDeeRooms", "closeReason", "ownMaster", 0, "end | host_leave | ttl | last_logout | cancelled; Functions-write"],
    ["botDeeRooms", "sharedIntent", "ownMaster", 0, "Group itinerary draft (venue, night, party size, ticket/VIP); no other members' PII; not the room clock"],
    ["botDeeRooms", "sharedTransaction", "ownMaster", 0, "Host-decided headless VIP reserV or ShoutOut snapshot (no voting); no checkout URL, no card, no IP; Functions-write"],
    ["botDeeRooms", "hostRequest", "ownMaster", 0, "Guest uid asking to become host + time; host accepts or declines; Functions-write; no IP"],
    ["botDeeRooms", "floorPlan", "ownMaster", 0, "Host's FloorPlan SMARTview state (venue, night, time, section, party size, 2D/3D, confirmed); synced to joined members; Functions-write"],
    ["botDeeRooms", "sharedPayment", "ownMaster", 0, "SharedPayment SMARTview: per-member share / fee / host cover in cents, status, per-member pay token (only shown to that member), mock payment ref; no card data; Functions-write"],
    ["botDeeRoomMembers", "canInvite", "ownMaster", 0, "Guest may invite Mingl friends (default true); host can disable; Functions-write"],
    ["botDeeRoomMembers", "leftAtMs", "ownMaster", 0, "When a member left or was kicked; kicked uid cannot read further events"],
    ["botDeeRoomMembers", "lastPresenceAtMs", "ownMaster", 0, "Member heartbeat on a live BOT DEE room; timestamp only; no IP; Functions-write"],
    ["botDeeRoomMembers", "rsvp", "ownMaster", 0, "accepted | declined | pending for scheduled BOT DEE rooms; Functions-write"],
    ["botDeeRoomInvites", "targetUid", "secret", 0, "Invite bound to one Mingl friend uid; wrong account refuses"],
    ["botDeeRoomTabs", "optedInUids", "ownMaster", 0, "Uids who opted in to the shared tab; required before a line attaches"],
    ["botDeeRoomTabs/lines", "amountCents", "ownMaster", 0, "Tab line amount; members see item+amount; card last4 never stored here"],
    ["clubEmployeeDesignations", "workerEmail", "ownClubAdmin", 1, "Staff member email"],
    ["clubEmployeeDesignations", "workerPhone", "ownClubAdmin", 1, "Staff member phone number"],
    ["smartVisualDrafts", "svgXml", "master", 0, "Sanitized unpublished SVG markup for Studio Review; patrons never read"],
    ["smartVisualDrafts", "svgChecksumSha256", "master", 0, "SHA-256 of the sanitized draft SVG"],
    ["smartVisualDrafts", "imageBase64", "master", 0, "Unpublished SMARTbackground raster (JPEG/PNG/WebP) for Studio Review; patrons never read"],
    ["smartVisualDrafts", "imageChecksumSha256", "master", 0, "SHA-256 of the unpublished raster draft"],
    ["smartVisualDrafts", "contentType", "master", 0, "Draft media type image/svg+xml | image/jpeg | image/png | image/webp"],
    ["smartVisualDrafts", "license", "master", 0, "Optional leftover provenance on older drafts; not required on submit; not patron PII"],
    ["smartVisualDrafts", "publishedAtMs", "master", 0, "When a Master Admin published a queued draft from Review / Publish"],
    ["smartVisualDrafts", "publishedByEmail", "master", 1, "Master Admin email that published the queued draft"],
    ["smartVisualDrafts", "catalogAssetId", "master", 0, "Packaged registry id this draft overlays after approve (e.g. bg-milan)"],
    ["smartVisualPublished", "imageBase64", "master", 0, "Published SMARTbackground raster overlay for Place SMARTview; Functions stamp a data URL onto the card; patrons never read this collection"],
    ["smartVisualPublished", "svgXml", "master", 0, "Published SMARTbackground SVG overlay; Functions-write; patrons never read"],
    ["smartVisualPublished", "catalogAssetId", "master", 0, "Registry id this overlay replaces on Place SMARTview (e.g. bg-miami)"],
    ["featuresSmartviewApprovals", "publicCopy", "master", 0, "Reviewer-approved patron-facing feature copy; no PR bodies or secrets"],
    ["featuresSmartviewApprovals", "publicCopyReviewer", "master", 1, "Master Admin email that approved Features SMARTview copy"],
    ["templates", "collectableInputCount", "public", 0, "N for collectableInput1..N on this ShoutOut template; seed + Master Admin write"],
    ["templates", "collectableInput1", "public", 0, "Headless slot 1 {fieldId, required 0|1, prompt}; BOT DEE/Gemini collection"],
    ["templates", "collectableInput2", "public", 0, "Headless slot 2 {fieldId, required 0|1, prompt}"],
    ["templates", "collectableInput3", "public", 0, "Headless slot 3 {fieldId, required 0|1, prompt}"],
    ["templates", "collectableInput4", "public", 0, "Headless slot 4 {fieldId, required 0|1, prompt}"],
    ["templates", "collectableInput5", "public", 0, "Headless slot 5 {fieldId, required 0|1, prompt}"],
    ["templates", "collectableInput6", "public", 0, "Headless slot 6 {fieldId, required 0|1, prompt}"],
    ["templates", "collectableInput7", "public", 0, "Headless slot 7 {fieldId, required 0|1, prompt}; omit when N < 7"],
    ["templates", "collectableInput8", "public", 0, "Headless slot 8 {fieldId, required 0|1, prompt}; omit when N < 8"]
  ];

  const CATALOG = ROWS.map(presetRow);
  const FIELD_CATALOG = FIELD_ROWS.map(([collection, field, preset, pii, description]) => {
    const row = cumulative(presetRow([`${collection}.${field}`, preset, pii, description]));
    return {...row, parent: collection, field, [SYSTEM_FLAG]: 1, classificationLevel: deriveLevel(row), ...accessFlags(row)};
  });
  const BY_COLLECTION = Object.fromEntries(CATALOG.map(row => [row.collection, row]));
  const COLLECTIONS = CATALOG.map(row => row.collection);

  /** Tiers are cumulative upward: anything a lower tier reads, every higher tier reads. Public implies every tier. */
  function cumulative(row) {
    const out = {...row};
    if (out.isPublicAccessible) TIERS.forEach(key => { out[key] = 1; });
    for (let i = 1; i < TIERS.length; i += 1) {
      if (out[TIERS[i - 1]]) out[TIERS[i]] = 1;
    }
    if (out.ownRecordReadable && !out.isMasterAdminAccessible) out.isMasterAdminAccessible = 1;
    return out;
  }

  function deriveLevel(row) {
    if (!TIERS.some(key => row[key]) && !row.ownRecordReadable) return "secret";
    if (row.isPublicAccessible) return "public";
    if (row.isPatronAccessible) return "internal";
    if (row.isRegularEmployeeAccessible || row.isPrivilegedEmployeeAccessible) return "clubConfidential";
    return "restricted";
  }

  /**
   * Both access flags for a row. Worked out from the label, never read from the saved register, so a saved edit can't loosen one.
   * Staff includes Master Admin. Restricted data that isn't about a person (settings, totals, logs) stays open to staff.
   */
  function accessFlags(row) {
    const level = row ? row.classificationLevel || deriveLevel(row) : "";
    const personal = !!(row && (row.containsPII || row.ownRecordReadable));
    if (level === "public") return {noAccessByAI: 0, noAccessByStaff: 0};
    if (level === "internal") return {noAccessByAI: personal ? 1 : 0, noAccessByStaff: 0};
    if (level === "clubConfidential") return {noAccessByAI: 1, noAccessByStaff: 0};
    if (level === "restricted") return {noAccessByAI: 1, noAccessByStaff: personal ? 1 : 0};
    return {noAccessByAI: 1, noAccessByStaff: 1};
  }

  /** May this kind of viewer open the row? who: "ai" | "staff". consent: the person said yes to this very detail. Secret never opens. */
  function mayOpen(row, {who, consent = false} = {}) {
    const flags = {noAccessByAI: 1, noAccessByStaff: 1, ...(row || {})};
    if (who === "ai") return flags.noAccessByAI === 0;
    if (who !== "staff") return false;
    if (flags.noAccessByStaff === 0) return true;
    return consent === true && !!row && row.classificationLevel !== "secret";
  }

  /** Register row for one field ("users.email"), or for the collection it is in. */
  function fieldRow(collection, field) {
    return FIELD_CATALOG.find(row => row.parent === collection && row.field === field) || normalize(collection, null);
  }

  /** Every packaged flag as {"users.email": "11"}: AI first, then staff. The release check compares it (scripts/check-access-flags.js). */
  function accessFlagList() {
    return Object.fromEntries([...CATALOG.map(row => normalize(row.collection, null)), ...FIELD_CATALOG].map(row => [row.collection, ACCESS_FLAGS.map(key => row[key]).join("")]));
  }

  function docIdFor(collection) {
    return String(collection || "").split("/").join("__");
  }

  function collectionFromDocId(docId) {
    return String(docId || "").split("__").join("/");
  }

  function retention(value) {
    const n = Math.floor(Number(value) || 0);
    return Math.min(Math.max(n, 0), MAX_RETENTION_DAYS);
  }

  function normalize(collection, doc) {
    const base = BY_COLLECTION[collection];
    if (!base) return null;
    const data = doc || {};
    const row = {...base};
    FLAGS.forEach(key => { if (data[key] !== undefined) row[key] = flag(data[key]); });
    if (data.retentionDays !== undefined) row.retentionDays = retention(data.retentionDays);
    const out = cumulative(row);
    out[SYSTEM_FLAG] = 1;
    out.classificationLevel = deriveLevel(out);
    const packaged = accessFlags(cumulative(base));
    const edited = accessFlags(out);
    ACCESS_FLAGS.forEach(key => { out[key] = Math.max(packaged[key], edited[key]); });
    out.revision = Math.max(0, Math.floor(Number(data.revision) || 0));
    out.updatedByEmail = String(data.updatedByEmail || "");
    out.updatedAtMs = Number(data.updatedAtMs || 0);
    out.lastChangeReason = String(data.lastChangeReason || "");
    return out;
  }

  function invalid(message) {
    const error = new Error(message);
    error.code = "invalid-argument";
    return error;
  }

  /** Validates a Master Admin edit. Returns {collection, next, reason} with normalized flags. */
  function validateChange(data) {
    const collection = String(data?.collection || "").trim();
    if (!BY_COLLECTION[collection]) throw invalid("Unknown collection.");
    const reason = String(data?.reason || "").trim();
    if (reason.length < 8) throw invalid("Enter a reason of at least 8 characters.");
    if (reason.length > 500) throw invalid("Keep the reason under 500 characters.");
    const raw = {};
    FLAGS.forEach(key => { raw[key] = flag(data?.[key]); });
    raw.retentionDays = retention(data?.retentionDays);
    const anyTier = TIERS.some(key => raw[key]) || raw.ownRecordReadable || raw.isPublicAccessible;
    if (anyTier && !raw.isMasterAdminAccessible) {
      throw invalid("Master Admins can read anything other people can read. To hide a collection from everyone, turn every switch off (Secret).");
    }
    const next = {...cumulative(raw), [SYSTEM_FLAG]: 1};
    return {collection, next, reason};
  }

  const COMPARE_KEYS = [...FLAGS, "retentionDays"];

  function diff(before, after) {
    return COMPARE_KEYS.filter(key => Number(before[key] || 0) !== Number(after[key] || 0));
  }

  /** Firestore transactions allow 500 writes; Save all writes every row plus the audit record and chain head. */
  const MAX_TX_WRITES = 500;

  /** Validates a Save all request: every listed row must be a known, unique collection. Returns {next: {collection: row}, reason}. */
  function validateSaveAll(data) {
    const reason = String(data?.reason || "").trim();
    if (reason.length < 8) throw invalid("Enter a reason of at least 8 characters.");
    if (reason.length > 500) throw invalid("Keep the reason under 500 characters.");
    const list = Array.isArray(data?.rows) ? data.rows : [];
    if (!list.length) throw invalid("Nothing to save.");
    if (list.length > COLLECTIONS.length) throw invalid("Too many rows.");
    const next = {};
    list.forEach(row => {
      const {collection, next: values} = validateChange({...row, reason});
      if (next[collection]) throw invalid(`${collection} is listed twice.`);
      next[collection] = values;
    });
    return {next, reason};
  }

  /**
   * Plans a Save all against the stored register (saved: {collection: doc|undefined}).
   * Rows never saved are created (from the request, else the packaged default); saved rows are written only when they change.
   */
  function planSaveAll(next, saved) {
    const writes = [];
    const unchanged = [];
    COLLECTIONS.forEach(collection => {
      const doc = saved?.[collection] || null;
      const before = normalize(collection, doc);
      const wanted = next?.[collection] || (doc ? null : before);
      if (!wanted) {
        unchanged.push(collection);
        return;
      }
      const after = normalize(collection, {...wanted, revision: before.revision + 1});
      const changed = diff(before, after);
      if (doc && !changed.length) unchanged.push(collection);
      else writes.push({collection, created: !doc, before, after, changed});
    });
    if (writes.length + 2 > MAX_TX_WRITES) throw invalid("Too many rows for one save.");
    return {writes, unchanged};
  }

  // ---- Owner review guidance ----

  /** Packaged defaults that depend on how the venue uses the data; each has a recommendation key (dataClass.rec.<key>). */
  const REVIEW_RECOMMENDATIONS = {
    shoutouts: "shoutouts",
    patronRanks: "patronRanks",
    displayDevices: "displayDevices",
    suprstrSessions: "floqcastSessions",
    "suprstrSessions/calleeCandidates": "floqcastSessions",
    "suprstrSessions/callerCandidates": "floqcastSessions",
    "suprstrSessions/displayJoins": "floqcastSessions",
    minglGists: "minglGists",
    guestListRequests: "guestListRequests",
    clubEmployeeDesignations: "clubEmployeeDesignations",
    featureServices: "featureServices",
    aiIndex: "aiIndex",
    paymentLedger: "paymentLedger"
  };

  /**
   * decide: owner judgment (personal data opened to everyone / all patrons, or a default that depends on venue use).
   * fix: live rules broader than the register (fixed by a rules release, not on the screen).
   */
  function reviewNotes(row, issues = []) {
    const decide = [];
    const fix = [];
    if (!row) return {decide, fix, recommendation: ""};
    if (row.containsPII && row.isPublicAccessible) decide.push("piiPublic");
    else if (row.containsPII && row.isPatronAccessible) decide.push("piiPatron");
    const recommendation = REVIEW_RECOMMENDATIONS[row.collection] || "";
    if (recommendation) decide.push("judgment");
    (issues || []).filter(issue => issue.collection === row.collection).forEach(issue => {
      const code = issue.kind === "writeOpen" ? "rulesWrite" : "rulesRead";
      if (!fix.includes(code)) fix.push(code);
    });
    return {decide, fix, recommendation};
  }

  /** Row status for the grid: edited (unsaved changes) > default (never saved) > saved; needsReview while owner judgment is unconfirmed. */
  function rowStatus({saved, edited, notes}) {
    const status = edited ? "edited" : saved ? "saved" : "default";
    const decide = notes?.decide || [];
    const needsReview = decide.some(code => code !== "judgment") || (decide.includes("judgment") && status !== "saved");
    return {status, needsReview};
  }

  /** Groups exposure issues into the fix list shown to the owner. */
  const FIX_GROUPS = ["piiRead", "restrictedWrite", "clubRead", "publicWrite", "openWrite"];

  function fixGroupFor(issue) {
    if (issue.kind === "writeOpen") {
      if (issue.rule === "public") return "openWrite";
      return issue.level === "public" || issue.level === "internal" ? "publicWrite" : "restrictedWrite";
    }
    return issue.severity === "high" ? "piiRead" : "clubRead";
  }

  function fixList(issues) {
    const groups = Object.fromEntries(FIX_GROUPS.map(key => [key, []]));
    (issues || []).forEach(issue => {
      const list = groups[fixGroupFor(issue)];
      if (!list.includes(issue.collection)) list.push(issue.collection);
    });
    return FIX_GROUPS.map(key => ({group: key, collections: groups[key].sort()})).filter(entry => entry.collections.length);
  }

  /** viewer: {role, sameClub, own}. Returns "yes" | "own" | "no". */
  function access(row, viewer) {
    if (!row) return "no";
    const role = ROLES.includes(viewer?.role) ? viewer.role : "anonymous";
    if (role === "system") return viewer?.server === true ? "yes" : "no";
    if (row.classificationLevel === "secret" || deriveLevel(row) === "secret") return "no";
    if (role === "master") return row.isMasterAdminAccessible ? "yes" : "no";
    if (row.isPublicAccessible) return "yes";
    if (role === "anonymous") return "no";
    if (row.isPatronAccessible) return "yes";
    const rank = ROLE_RANK[role] || 1;
    const clubOk = row.scope !== "club" || viewer?.sameClub !== false;
    if (clubOk) {
      if (rank >= 2 && row.isRegularEmployeeAccessible) return "yes";
      if (rank >= 3 && row.isPrivilegedEmployeeAccessible) return "yes";
      if (rank >= 4 && row.isClubAdminAccessible) return "yes";
    }
    return viewer?.own && row.ownRecordReadable ? "own" : "no";
  }

  function simulate(rows, viewer) {
    return rows.map(row => ({collection: row.collection, level: row.classificationLevel || deriveLevel(row), access: access(row, viewer)}));
  }

  // ---- Security rules breadth (static read of firestore.rules) ----

  const BREADTH_RANK = {none: 0, master: 1, scoped: 2, signedIn: 3, public: 4};
  const SIGNED_IN = new Set(["signedIn()", "isSignedIn()", "request.auth != null", "request.auth!=null"]);
  const MASTER = new Set(["isMasterAdmin()"]);

  function splitTopLevelOr(expr) {
    const parts = [];
    let depth = 0;
    let start = 0;
    for (let i = 0; i < expr.length; i += 1) {
      const ch = expr[i];
      if (ch === "(" || ch === "[") depth += 1;
      else if (ch === ")" || ch === "]") depth -= 1;
      else if (depth === 0 && ch === "|" && expr[i + 1] === "|") {
        parts.push(expr.slice(start, i));
        start = i + 2;
        i += 1;
      }
    }
    parts.push(expr.slice(start));
    return parts.map(part => part.trim().replace(/^\((.*)\)$/s, "$1").trim()).filter(Boolean);
  }

  function exprBreadth(expr) {
    const e = String(expr || "").replace(/\s+/g, " ").trim();
    if (!e || e === "true") return "public";
    if (e === "false") return "none";
    const parts = splitTopLevelOr(e);
    if (parts.some(part => part === "true")) return "public";
    if (parts.some(part => SIGNED_IN.has(part))) return "signedIn";
    if (parts.every(part => MASTER.has(part))) return "master";
    if (parts.every(part => part === "false")) return "none";
    return "scoped";
  }

  function broader(a, b) {
    return BREADTH_RANK[a] >= BREADTH_RANK[b] ? a : b;
  }

  /** Parses firestore.rules into {collectionPath: {read, write}} using top-level `allow` statements per match block. */
  function parseRulesAccess(rulesText) {
    const src = String(rulesText || "").replace(/\/\/[^\n]*/g, "");
    const out = {};
    const stack = [];
    let depth = 0;
    let i = 0;
    const matchRe = /match\s+\/([A-Za-z_][A-Za-z0-9_]*)\/\{[^}]*\}[^{]*\{/y;
    const allowRe = /allow\s+([a-z,\s]+?)\s*(?::\s*if\s+([\s\S]*?))?;/y;
    const at = re => {
      if (/[A-Za-z0-9_.]/.test(src[i - 1] || "")) return null;
      re.lastIndex = i;
      return re.exec(src);
    };
    while (i < src.length) {
      const match = src[i] === "m" ? at(matchRe) : null;
      if (match) {
        depth += 1;
        const parent = stack.filter(entry => entry.name).map(entry => entry.name);
        const name = match[1] === "databases" || match[1] === "documents" ? "" : [...parent, match[1]].join("/");
        stack.push({name, depth});
        if (name && !out[name]) out[name] = {read: "none", write: "none"};
        i += match[0].length;
        continue;
      }
      const allow = src[i] === "a" ? at(allowRe) : null;
      if (allow) {
        const top = stack[stack.length - 1];
        const current = top && top.depth === depth && top.name ? top : null;
        if (current) {
          const ops = allow[1].split(",").map(op => op.trim());
          const breadth = exprBreadth(allow[2] === undefined ? "true" : allow[2]);
          if (ops.some(op => op === "read" || op === "get" || op === "list")) out[current.name].read = broader(out[current.name].read, breadth);
          if (ops.some(op => ["write", "create", "update", "delete"].includes(op))) out[current.name].write = broader(out[current.name].write, breadth);
        }
        i += allow[0].length;
        continue;
      }
      const ch = src[i];
      if (ch === "{") depth += 1;
      else if (ch === "}") {
        const top = stack[stack.length - 1];
        if (top && top.depth === depth) stack.pop();
        depth -= 1;
      }
      i += 1;
    }
    return out;
  }

  /** Collections where published rules allow more than the register. */
  function exposureReport(rows, rulesAccess) {
    const issues = [];
    rows.forEach(row => {
      const rule = rulesAccess[row.collection];
      if (!rule) return;
      const level = row.classificationLevel || deriveLevel(row);
      const readAllowed = row.isPublicAccessible ? "public" : row.isPatronAccessible ? "signedIn" : "scoped";
      if (BREADTH_RANK[rule.read] > BREADTH_RANK[readAllowed]) {
        issues.push({collection: row.collection, kind: "readBroader", rule: rule.read, level, severity: row.containsPII ? "high" : "medium"});
      }
      const writeOpen = rule.write === "public" || rule.write === "signedIn";
      if (writeOpen && level !== "internal") {
        issues.push({collection: row.collection, kind: "writeOpen", rule: rule.write, level, severity: level === "restricted" || level === "secret" || row.containsPII ? "high" : "medium"});
      }
    });
    const order = {high: 0, medium: 1};
    return issues.sort((a, b) => order[a.severity] - order[b.severity] || a.collection.localeCompare(b.collection));
  }

  // ---- Server identity (System tier) ----

  /** Least-privilege manifest: each server job states its purpose and the only collections it may read as System. */
  const SYSTEM_JOBS = {
    botDeeAccess: {purpose: "Resolve the caller's tier so BOT DEE shows only results their classification allows", collections: ["users", "clubAdminAssignments", "clubLocations", "clubEmployeeDesignations", "botDeeAccessThrottle", "floqAiAccessThrottle", "betaTesters", "botDeeCityTokens"]},
    venuePublicFeed: {purpose: "Publish a club's public profile, events and consented staff to its own website", collections: ["clubLocations", "events", "clubMedia", "scheduleShifts", "clubEmployeeDesignations"]},
    dataClassificationAdmin: {purpose: "Seed, save and edit the classification register for Master Admins", collections: ["dataClassification", "featureServiceAuditLogs", "featureServiceAuditHead"]},
    masterAdminRollup: {purpose: "Precompute Master Admin panel summary counts every 5 minutes", collections: ["masterAdminRollups", "users", "shoutouts", "liveContent", "guestListRequests", "messages", "inboxNotifications", "clubLocations", "clubLocationAliases", "events", "templates", "minglConnections", "minglAudit", "chatRooms", "chatMessages", "roleRequests", "clubEmployeeDesignations", "patronTemplateVariants", "aiIndex", "aiUserNotificationPreferences", "aiSearchLogs", "aiRecommendations", "aiDiscoverySources", "aiDiscoveryQueue", "aiDiscoveryRatingCriteria", "aiCrawlRuns", "aiCrawlerSchedules", "aiDiagnosticsReports", "serviceOrders", "audienceCampaigns", "pickupRequests", "shoutoutRecommendations"]},
    peopleDirectory: {purpose: "Show other members' profiles without private fields; club contacts only to that club's admins", collections: ["users", "clubLocations", "clubAdminAssignments", "clubEmployeeDesignations", "workerAssociationRequests", "minglConnections", "chatRooms"]},
    botDeeSession: {purpose: "Mingl-friends BOT DEE rooms, invites, shared thread, itinerary, FloqR Stripe tab, shared headless votes, and host election", collections: ["botDeeRooms", "botDeeRoomMembers", "botDeeRoomInvites", "botDeeRoomTabs", "botDeeRoomAudit", "botDeeRoomInviteThrottle", "botDeeRoomTurnThrottle", "minglConnections", "userBlocks", "users", "inboxNotifications"]},
    messageOptOut: {purpose: "Check consent and opt-outs before a text, WhatsApp, marketing email or marketing Inbox message, and record a stop", collections: ["messageOptOuts", "adIntakeOptOuts", "users", "privacyConsents", "outreachSettings", "inboxNotifications"]},
    eventTracking: {purpose: "Check consent and age, then send counts of pages, searches, chats, ShoutOuts, bookings and rides to Twilio Segment without names, contact details or typed words", collections: ["trackingSettings", "trackingIds", "adClicks", "users", "shoutouts", "pickupRequests", "translateRooms", "minglConnections"]},
    adServer: {purpose: "Choose an ad on the server and count its views and clicks once", collections: ["adCampaigns", "adControls", "adHourly", "adDaily", "adStatsDaily", "featureServiceAuditLogs", "featureServiceAuditHead", "adEventDedupe", "adEventThrottle", "spotAdCampaigns", "users"]},
    dataAccess: {purpose: "Open the details a patron agreed to show FLOQR, for 15 minutes at a time", collections: ["dataAccessRequests", "users", "featureServices", "messageOptOuts", "inboxNotifications", "featureServiceAuditLogs"]},
    adminScreens: {purpose: "Rows for Master Admin's older screens without names, contact details or message text, while the data access switch is on", collections: ["users", "systemMailLogs", "twilioSmsLogs", "twilioWhatsAppLogs", "twilioFeatureLogs", "twilioComplianceLogs", "clubMessageDeliveries", "paymentLedger", "serviceOrders", "pickupRequests", "betaTesters", "betaInvites"]},
    serviceSwitches: {purpose: "Turn ads and event tracking on or off for Master Admins, and log each change", collections: ["adControls", "trackingSettings", "featureServiceAuditLogs", "featureServiceAuditHead"]},
    shoutoutStories: {purpose: "Show approved ShoutOuts as Mingl Gist stories without the submitter's contact details", collections: ["shoutouts"]},
    smsRedirect: {purpose: "Send a patron who types a verified email to mobile sign-in: show the last two digits, check the full number, count wrong tries (3, then 24 h lock) and throttle per device", collections: ["emailIndex", "users", "smsRedirectAttempts", "smsRedirectThrottle"]},
    patronContactVerify: {purpose: "Record which email and mobile a patron verified with Firebase Auth, keep one account per verified email (hashed index), and remind the patron while one is missing", collections: ["users", "emailIndex", "phoneIndex", "inboxNotifications"]},
    patronAccountUnifier: {purpose: "Claim a required mobile as the patron record unifier and merge duplicate Auth accounts without deleting Auth or storing client IP", collections: ["users", "phoneIndex", "betaTesters", "minglConnections", "inboxNotifications", "botDeeThreads", "botDeeRooms", "botDeeRoomMembers", "botDeeRoomInvites", "userBlocks", "usercharacter_analysis", "featureServiceAuditLogs", "featureServiceAuditHead"]},
    featuresSmartViewIngest: {purpose: "Stamp editorial approval or rollback for Features SMARTview public copy without publishing git catalog automatically", collections: ["featuresSmartviewApprovals", "featuresSmartviewDrafts", "featuresSmartviewAuditLogs"]},
    helpVerbiageEnhance: {purpose: "Rewrite one changed help entry at a time and store lasttextenhun. No patron PII, secrets, chat, or client IP.", collections: ["helpVerbiage", "helpVerbiageAudit", "helpVerbiageMasterSource", "geminiApiAccessLogs", "appLogs"]}
  };

  function systemJob(job, collection) {
    const entry = SYSTEM_JOBS[job];
    if (!entry) throw invalid(`Unknown system job: ${job}`);
    if (!entry.collections.includes(collection)) throw invalid(`System job ${job} may not read ${collection}`);
    return {job, purpose: entry.purpose, collection, level: (normalize(collection, null) || {}).classificationLevel || "unclassified"};
  }

  /**
   * Caller tier from server-verified facts only. Never returns "system": the platform identity is not a role a
   * request can hold. facts: {signedIn, isMasterAdmin, clubAdminClubIds[], designations[{clubId, status, rolePermissions, roleElectionType}]}
   */
  function resolveViewerRole(facts = {}) {
    if (!facts.signedIn) return {role: "anonymous", clubIds: []};
    if (facts.isMasterAdmin === true) return {role: "master", clubIds: []};
    const adminClubs = new Set((facts.clubAdminClubIds || []).filter(Boolean).map(String));
    const staffClubs = new Set();
    let privileged = false;
    (facts.designations || []).forEach(row => {
      if (!row || String(row.status || "").toLowerCase() === "rejected") return;
      const clubId = String(row.clubId || "");
      if (/club admin/i.test(String(row.roleElectionType || ""))) {
        if (clubId) adminClubs.add(clubId);
        return;
      }
      if (clubId) staffClubs.add(clubId);
      if (Array.isArray(row.rolePermissions) && row.rolePermissions.some(Boolean)) privileged = true;
    });
    if (adminClubs.size) return {role: "clubAdmin", clubIds: [...adminClubs]};
    if (staffClubs.size) return {role: privileged ? "privileged" : "regular", clubIds: [...staffClubs]};
    return {role: "patron", clubIds: []};
  }

  /**
   * Tier for help articles only. A signed-in patron who elected to be a service member (users.IsServiceMember)
   * reads service-member help before any club has approved them. Help text is not venue data: never use this tier
   * for a club's records, those need resolveViewerRole.
   */
  function resolveHelpRole(facts = {}) {
    const {role} = resolveViewerRole(facts);
    return role === "patron" && facts.isServiceMember === true ? "regular" : role;
  }

  // ---- BOT DEE content (help entries, intents). Translations inherit the source id's class. ----

  const AUDIENCE_FLAG = {
    public: "isPublicAccessible",
    patron: "isPatronAccessible",
    serviceMember: "isRegularEmployeeAccessible",
    privilegedEmployee: "isPrivilegedEmployeeAccessible",
    venueAdmin: "isClubAdminAccessible",
    masterAdmin: "isMasterAdminAccessible"
  };
  const SOURCE_ID = /^(help|intent):[A-Za-z0-9][A-Za-z0-9_-]{0,119}$/;

  /** Builds a classification row from BOT DEE audiences; null when unclassified (fail closed). */
  function classifyAudiences(audiences, sourceId = "") {
    const list = (Array.isArray(audiences) ? audiences : []).filter(key => AUDIENCE_FLAG[key]);
    if (!list.length) return null;
    const row = {collection: sourceId, scope: "platform", ownRecordReadable: 0, containsPII: 0, retentionDays: 0};
    ["isPublicAccessible", ...TIERS].forEach(key => { row[key] = 0; });
    list.forEach(key => { row[AUDIENCE_FLAG[key]] = 1; });
    const out = cumulative(row);
    out[SYSTEM_FLAG] = 1;
    out.classificationLevel = deriveLevel(out);
    return out;
  }

  /** manifest: {help: {id: audiences}, intents: {id: audiences}}. Accepts "help:id", "intent:id", or a localized copy's id. */
  function contentRow(sourceId, manifest) {
    const id = String(sourceId || "");
    if (!SOURCE_ID.test(id)) return null;
    const [kind, key] = [id.slice(0, id.indexOf(":")), id.slice(id.indexOf(":") + 1)];
    const table = kind === "help" ? manifest?.help : manifest?.intents;
    if (!table || !Object.prototype.hasOwnProperty.call(table, key)) return null;
    return classifyAudiences(table[key], id);
  }

  /** Filters BOT DEE source ids for a viewer; unknown or malformed ids are denied. */
  function filterContent(sourceIds, manifest, viewer) {
    const allowed = [];
    const denied = [];
    (Array.isArray(sourceIds) ? sourceIds : []).forEach(id => {
      const row = contentRow(id, manifest);
      if (row && access(row, viewer) === "yes") allowed.push(id);
      else denied.push({id, level: row ? row.classificationLevel : "unclassified"});
    });
    return {allowed, denied};
  }

  const MAX_CONTENT_IDS = 60;
  const LOGGED_DENIAL_LEVELS = ["restricted", "secret", "unclassified"];

  /** Unique string ids, capped in count and length; anything else is dropped before classification. */
  function sanitizeSourceIds(raw, max = MAX_CONTENT_IDS) {
    const out = [];
    (Array.isArray(raw) ? raw : []).forEach(value => {
      if (typeof value !== "string") return;
      const id = value.trim().slice(0, 140);
      if (id && !out.includes(id) && out.length < max) out.push(id);
    });
    return out;
  }

  /** Denials worth an audit row: restricted / secret content, or ids the register does not know (probing). */
  function denialsToLog(denied) {
    return (Array.isArray(denied) ? denied : []).filter(row => LOGGED_DENIAL_LEVELS.includes(row?.level));
  }

  const CSV_COLUMNS = ["collection", "classificationLevel", "scope", ...FLAGS, SYSTEM_FLAG, ...ACCESS_FLAGS, "retentionDays", "description", "revision", "updatedByEmail", "updatedAtMs", "lastChangeReason"];

  function csvCell(value) {
    const s = String(value == null ? "" : value);
    const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
    return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, "\"\"")}"` : safe;
  }

  function toCsv(rows) {
    return [CSV_COLUMNS.join(","), ...rows.map(row => CSV_COLUMNS.map(key => csvCell(row[key])).join(","))].join("\n");
  }

  return {
    COLLECTION, TIERS, FLAGS, SYSTEM_FLAG, ACCESS_FLAGS, LEVELS, ROLES, CLIENT_ROLES, PRESETS, CATALOG, FIELD_CATALOG, COLLECTIONS, SYSTEM_JOBS, AUDIENCE_FLAG,
    flag, normalize, cumulative, deriveLevel, accessFlags, mayOpen, fieldRow, accessFlagList, validateChange, diff, docIdFor, collectionFromDocId,
    MAX_TX_WRITES, validateSaveAll, planSaveAll, REVIEW_RECOMMENDATIONS, reviewNotes, rowStatus, FIX_GROUPS, fixGroupFor, fixList,
    access, simulate, exprBreadth, parseRulesAccess, exposureReport, toCsv,
    systemJob, resolveViewerRole, resolveHelpRole, classifyAudiences, contentRow, filterContent,
    MAX_CONTENT_IDS, sanitizeSourceIds, denialsToLog
  };
});

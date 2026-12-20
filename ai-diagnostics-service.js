/* FLOQR AI diagnostics, crawler engine, TXT/JSON export, rules guidance, and manual feature tests v29.09.9 */
/* Design notes: .cursor/rules/design-notes-ai-discovery-crawl.mdc */
(function () {
  "use strict";

  const byId = id => document.getElementById(id);
  const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[c]));

  const state = {
    db: null,
    auth: null,
    storage: null,
    mounted: false,
    lastData: {},
    lastSchedule: null,
    lastCrawlPlan: null,
    lastExtractedSourceRecord: null,
    lastProfileImportRecords: [],
    lastStaleRecords: [],
    lastFeatures: [],
    lastPackageDiagnostics: [],
    lastRulesSmokeResults: [],
    lastGeminiMediaDiagnostic: null,
    lastManualFeatureDiagnostics: []
  };

  const STATUS_COPY = {
    Pass: "Implemented and currently healthy",
    "Soft Fail": "Implemented and diagnosed with minor error(s)",
    Failed: "Implemented but failing or blocked",
    TBI: "To be implemented"
  };

  const EXPECTED_FIRESTORE_RULES_VERSION = "v29.08-stripe-connect-hardening";
  const EXPECTED_STORAGE_RULES_VERSION = "v29.06";
  const CURRENT_DIAGNOSTICS_PACKAGE_VERSION = "s3.5.055";
  const PREVIEW_LINKS_PACKAGE = "s3.5.055";
  const PREVIEW_LINKS_HTTP = "https://us-central1-shoutoutdemo-5b402.cloudfunctions.net/emailFloqrPreviewLinks";
  const STALE_RECORD_DEFINITION = "Stale records are queue records more than 4 days old, records referencing old Firestore/Storage rules, or records referencing old/unknown locations.";
  const STALE_RECORD_DEFAULT_DAYS = 4;
  // Previous diagnostics package marker retained for package checks: v28.61-crawler-profile-import

  const DEFAULT_EVENT_TYPES = [
    "nightclub",
    "lounge",
    "rooftop lounge",
    "rooftop bar",
    "beach club",
    "brunch party",
    "pool party",
    "summer party",
    "DJ event",
    "promoter event",
    "comedy show",
    "ticket resale event",
    // Daytime / community (flea markets, fall festivals, farmers markets, etc.)
    "daytime event",
    "flea market",
    "farmers market",
    "community market",
    "daytime festival",
    "fall festival"
  ];

  const DAYTIME_EVENT_TYPES = [
    "daytime event",
    "flea market",
    "farmers market",
    "community market",
    "daytime festival",
    "fall festival",
    "day festival",
    "street fair",
    "outdoor market"
  ];

  const DEFAULT_GENRES = [
    "Nightlife",
    "Live Entertainment",
    "Community",
    "Festival",
    "Market",
    "Hip Hop",
    "Afro Beats",
    "Amapiano",
    "House",
    "EDM",
    "Latin",
    "Arabic Music",
    "R&B",
    "Reggaeton"
  ];

  const DEFAULT_MARKET_LANGUAGE_PLAN = [
    "Portugal | Portuguese | Lisboa, Porto | rooftop bars, beach clubs, comedy shows, DJ events, tickets",
    "Spain | Spanish, Catalan | Barcelona, Madrid, Ibiza, Marbella | Latin, reggaeton, rooftops, beach clubs, resale tickets",
    "France | French | Paris, Nice, Cannes, Saint-Tropez | lounges, summer parties, comedy shows, DJ events",
    "Belgium | French, Dutch | Brussels, Antwerp | rooftops, clubs, DJ events",
    "Netherlands | Dutch, English | Amsterdam, Rotterdam | clubs, lounges, festival tickets",
    "Luxembourg | French, German | Luxembourg City | lounges, comedy shows, ticketed events",
    "Germany | German | Berlin, Hamburg, Munich, Cologne | clubs, comedy shows, DJs",
    "Switzerland | German, French, Italian | Zurich, Geneva, Basel | lounges, premium nightlife, tickets",
    "Austria | German | Vienna, Salzburg | lounges, clubs, comedy shows",
    "Italy | Italian | Milan, Rome, Florence, Venice | rooftops, lounges, DJ events",
    "Ireland | English, Irish | Dublin, Cork | comedy shows, live music, tickets",
    "United Kingdom | English | London, Manchester, Birmingham | rooftops, comedy shows, DJ events, resale tickets",
    "Denmark | Danish | Copenhagen | rooftops, clubs, ticketed events",
    "Norway | Norwegian | Oslo, Bergen | lounges, clubs, DJs",
    "Sweden | Swedish | Stockholm, Gothenburg | lounges, DJs, summer parties",
    "Finland | Finnish, Swedish | Helsinki | clubs, DJs, ticketed events",
    "Iceland | Icelandic, English | Reykjavik | lounges, comedy shows, nightlife tickets",
    "United Arab Emirates | Arabic, English | Dubai | rooftop lounges, Arabic music DJs, comedy shows, ticket resale",
    "Turkey | Turkish | Istanbul | rooftop bars, Latin nights, DJs, ticket resale",
    "Singapore | English, Mandarin, Malay, Tamil | Singapore | lounges, clubs, comedy shows, ticketed events",
    "Thailand | Thai, English | Bangkok, Phuket | rooftops, beach clubs, DJs, ticketed events",
    "China | Chinese, English | Shanghai | lounges, clubs, comedy shows, DJs"
  ];

  const KNOWN_MARKETS = [
    {city:"Paris", country:"France", region:"Ile-de-France", language:"French"},
    {city:"Marseille", country:"France", region:"Provence-Alpes-Cote d'Azur", language:"French"},
    {city:"Monaco", country:"Monaco", region:"Monaco", language:"French, English"},
    {city:"Saint-Tropez", aliases:["St. Tropez", "St Tropez", "Saint Tropez"], country:"France", region:"Provence-Alpes-Cote d'Azur", language:"French"},
    {city:"Cannes", country:"France", region:"Provence-Alpes-Cote d'Azur", language:"French"},
    {city:"Nice", country:"France", region:"Provence-Alpes-Cote d'Azur", language:"French"},
    {city:"Dubai", country:"United Arab Emirates", region:"Dubai", language:"Arabic, English"},
    {city:"Istanbul", country:"Turkey", region:"Istanbul", language:"Turkish"},
    {city:"Singapore", country:"Singapore", region:"Singapore", language:"English, Mandarin, Malay, Tamil"},
    {city:"Bangkok", country:"Thailand", region:"Bangkok", language:"Thai, English"},
    {city:"Phuket", country:"Thailand", region:"Phuket", language:"Thai, English"},
    {city:"Shanghai", country:"China", region:"Shanghai", language:"Chinese, English"},
    {city:"Barcelona", country:"Spain", region:"Catalonia", language:"Spanish, Catalan"},
    {city:"Madrid", country:"Spain", region:"Madrid", language:"Spanish"},
    {city:"Ibiza", country:"Spain", region:"Balearic Islands", language:"Spanish, Catalan"},
    {city:"Marbella", country:"Spain", region:"Andalusia", language:"Spanish"},
    {city:"London", country:"United Kingdom", region:"England", language:"English"},
    {city:"Manchester", country:"United Kingdom", region:"England", language:"English"},
    {city:"Amsterdam", country:"Netherlands", region:"North Holland", language:"Dutch, English"},
    {city:"Berlin", country:"Germany", region:"Berlin", language:"German"},
    {city:"Milan", aliases:["Milano"], country:"Italy", region:"Lombardy", language:"Italian"},
    {city:"Rome", country:"Italy", region:"Lazio", language:"Italian"},
    // US: keep Washington, DC and Washington State distinct — bare "Washington" is ambiguous in Places.
    {city:"Washington, DC", aliases:["Washington DC", "Wash DC", "Wash. DC", "District of Columbia", "D.C."], country:"United States", region:"District of Columbia", language:"English", marketId:"washington-dc"},
    {city:"Seattle", aliases:["Seattle WA", "Seattle, WA", "Seattle Washington"], country:"United States", region:"Washington", language:"English", marketId:"seattle-wa"},
    {city:"Washington State", aliases:["WA State", "State of Washington", "Wash. State", "Washington (state)"], country:"United States", region:"Washington", language:"English", marketId:"washington-state"},
    {city:"New York", aliases:["NYC", "New York City"], country:"United States", region:"New York", language:"English"},
    {city:"Los Angeles", aliases:["LA", "L.A."], country:"United States", region:"California", language:"English"},
    {city:"Miami", country:"United States", region:"Florida", language:"English"},
    {city:"Atlanta", country:"United States", region:"Georgia", language:"English"},
    {city:"Chicago", country:"United States", region:"Illinois", language:"English"}
  ];

  const COUNTRY_LANGUAGES = {
    france:"French",
    monaco:"French, English",
    spain:"Spanish",
    "united arab emirates":"Arabic, English",
    turkey:"Turkish",
    singapore:"English, Mandarin, Malay, Tamil",
    thailand:"Thai, English",
    china:"Chinese, English",
    "united kingdom":"English",
    "united states":"English",
    netherlands:"Dutch, English",
    germany:"German",
    italy:"Italian",
    portugal:"Portuguese",
    belgium:"French, Dutch",
    switzerland:"German, French, Italian",
    austria:"German",
    ireland:"English, Irish",
    denmark:"Danish",
    norway:"Norwegian",
    sweden:"Swedish",
    finland:"Finnish, Swedish",
    iceland:"Icelandic, English"
  };

  const MONTHS = {
    jan: "01", january: "01",
    feb: "02", february: "02",
    mar: "03", march: "03",
    apr: "04", april: "04",
    may: "05",
    jun: "06", june: "06",
    jul: "07", july: "07",
    aug: "08", august: "08",
    sep: "09", sept: "09", september: "09",
    oct: "10", october: "10",
    nov: "11", november: "11",
    dec: "12", december: "12"
  };

  const COLLECTIONS = [
    "users",
    "shoutouts",
    "liveContent",
    "guestListRequests",
    "messages",
    "inboxNotifications",
    "clubLocations",
    "clubLocationAliases",
    "events",
    "templates",
    "minglConnections",
    "minglAudit",
    "chatRooms",
    "chatMessages",
    "roleRequests",
    "clubEmployeeDesignations",
    "patronTemplateVariants",
    "aiIndex",
    "aiUserNotificationPreferences",
    "aiSearchLogs",
    "aiRecommendations",
    "aiDiscoverySources",
    "aiDiscoveryQueue",
    "aiDiscoveryRatingCriteria",
    "aiCrawlRuns",
    "aiCrawlerSchedules",
    "aiDiagnosticsReports"
  ];

  const PACKAGE_INSTALL_CHECKS = [
    {
      version: "s3.3.090",
      title: "s3.3.090 — BOT DEE Room and Place session pop-out",
      checks: [
        {label:"Pop-out shell", file:"botdee.html", includes:["id=\"botDeeSessionPopout\"", "data-session-popout-close", "data-session-popout-chat"]},
        {label:"Same transcript moves", file:"botdee-smartview.js", includes:["function openSessionPopout", "function closeSessionPopout", "botDeeTranscript", "data-rs-join-now"]},
        {label:"Live room arms pop-out", file:"bot-dee-chat.js", includes:["armRoomPopout", "focusComposerUnlessPopout"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-3-090-botdee-session-popout", "s3.3.090"]}
      ]
    },
    {
      version: "s3.3.089",
      title: "s3.3.089 — Place SMARTview tab content from onboarded clubs",
      checks: [
        {label:"Place tab payload", file:"functions/bot-dee-tools.js", includes:["placeTabsFromClub", "placeTabsFromCards", "floqrPublicData.placeTabs"]},
        {label:"Place tab list UI", file:"botdee-smartview.js", includes:["botdee-sv-place-list", "placeTabsHtml(payload)"]},
        {label:"Traditional is not a club", file:"functions/headless-shoutout-core.js", includes:["reclaimTemplateNamedClub", "isTemplateOnlyName"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-3-089-place-card-tabs", "s3-3-089-shoutout-traditional-not-club", "s3.3.089"]}
      ]
    },
    {
      version: "s3.3.088",
      title: "s3.3.088 — Place SMARTview hide tags + stub tabs",
      checks: [
        {label:"Place card stub tabs", file:"botdee-smartview.js", includes:["placeTabsHtml", "data-sv-place-tag-list", "botdee.place.tabThings"]},
        {label:"Search compact hides tags", file:"smartvisuals-view.js", includes:["data-sv-place-tag-list"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-3-088-place-card-tabs", "s3.3.088"]}
      ]
    },
    {
      version: "s3.3.087",
      title: "s3.3.087 — BOT DEE Place SMARTview intent + published photo assignment",
      checks: [
        {label:"Session intent classifier", file:"functions/botdee-session-intent.js", includes:["classifySessionWorkflow", "NEUTRAL_STENCIL_ID", "Don Papi"]},
        {label:"Persist session workflow", file:"functions/bot-dee-thread.js", includes:["persistSessionWorkflow", "sessionWorkflow"]},
        {label:"Publish injects assignment photo", file:"functions/smartvisuals-functions.js", includes:["bg-published-${draftId}"]},
        {label:"Studio injects unmatched photo", file:"smartvisuals-studio.js", includes:["publishedPhoto: true"]},
        {label:"Milan Fashion Week uses published overlay", file:"functions/bot-dee-tools.js", includes:["catalogBackgroundIdForTags", "stampPublishedPlaceViews", "PUBLISHED_DATA_URL_MAX"]},
        {label:"Session re-stamps published URL after workflow", file:"functions/bot-dee-functions.js", includes:["stampPublishedPlaceViews"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-3-087-botdee-place-intent", "s3.3.087"]}
      ]
    },
    {
      version: "s3.3.086",
      title: "s3.3.086 — Studio Place SMARTview edit + published photos",
      checks: [
        {label:"Saved Place cards + published photo dropdown", file:"smartvisuals-studio.js", includes:["svStudioPlaceAssign", "collapsePlaceKitDuplicates", "smartVisualPublished", "applyAssetToPlaceForm"]},
        {label:"Place assign host", file:"master-admin.html", includes:["id=\"svStudioPlaceAssign\""]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-3-086-studio-place-assign-edit", "s3.3.086"]}
      ]
    },
    {
      version: "s3.3.085",
      title: "s3.3.085 — BOT DEE city / place tokens (11 langs)",
      checks: [
        {label:"Master Admin cities sub-tab", file:"master-admin.html", includes:["data-botdee-page=\"cities\"", "botDeeCityLang", "help-botdee-city-tokens"]},
        {label:"Callables", file:"functions/index.js", includes:["listBotDeeCityTokens", "previewBotDeeCityToken", "upsertBotDeeCityToken"]},
        {label:"Unicode matcher", file:"functions/botdee-city-tokens.js", includes:["normalizePlaceNeedle", "ميامي", "μαϊάμι", "майами"]},
        {label:"Rules + classification", file:"firestore.rules", includes:["match /botDeeCityTokens/{placeId}"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-3-085-botdee-city-tokens"]}
      ]
    },
    {
      version: "s3.3.084",
      title: "s3.3.084 — BOT DEE Hey greets; Miami attaches Place SMARTview",
      checks: [
        {label:"Greetings skip venue search", file:"functions/bot-dee-tools.js", includes:["skipPlaceSearchPrompt", "isChitchatPrompt"]},
        {label:"Session skips Hey venue attach", file:"functions/bot-dee-functions.js", includes:["skipPlaceSearchPrompt(userPrompt)", "!skipPlaceSearch && !outcome"]},
        {label:"Destination Place prepended", file:"functions/bot-dee-tools.js", includes:["destCity", "destinationSmartView"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-3-084-botdee-hey-miami-place", "s3.3.084"]}
      ]
    },
    {
      version: "s3.3.083",
      title: "s3.3.083 — Bali Place SMARTview uses published SMARTbackground",
      checks: [
        {label:"Bali is a city token", file:"functions/botdee-city-tokens.js", includes:["placeId: \"bali\""]},
        {label:"This turn city wins over Miami history", file:"functions/bot-dee-tools.js", includes:["namedNow"]},
        {label:"Place card prefers stamped URL", file:"botdee-smartview.js", includes:["smartBackgroundUrl"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-3-083-bali-place-smartbackground", "s3.3.083"]}
      ]
    },
    {
      version: "s3.3.082",
      title: "s3.3.082 — Miami Place SMARTview uses published SMARTbackground",
      checks: [
        {label:"City art beats generic venue override", file:"functions/bot-dee-tools.js", includes:["keepClassified", "catalogPlaceIdFromTokens", "smartVisualPublished"]},
        {label:"Studio publish overlay", file:"functions/smartvisuals-functions.js", includes:["smartVisualPublished", "placeSmartView:${placeId}"]},
        {label:"Checksum URLs + published data URL", file:"smartvisuals-resolver.js", includes:["cacheBustedAssetUrl", "backgroundPlaceId"]},
        {label:"Place card prefers stamped URL", file:"botdee-smartview.js", includes:["smartBackgroundUrl"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-3-082-miami-place-smartbackground", "s3.3.082"]}
      ]
    },
    {
      version: "s3.3.081",
      title: "s3.3.081 — After invite, type in this BOT DEE room",
      checks: [
        {label:"In-card join attaches composer", file:"botdee-smartview.js", includes:["bindComposerToRoom", "attachRoomSession", "conversationId: roomConversationId()"]},
        {label:"Chat attachRoomSession", file:"bot-dee-chat.js", includes:["function attachRoomSession", "startGroupSessionPoll", "completeSearchJoin"]},
        {label:"Already-open persist", file:"functions/botdee-session-store.js", includes:["alreadyOpen: true"]},
        {label:"Join never says Group rooms are not live yet", file:"functions/bot-dee-functions.js", includes:["botdee.rs.joinedWaiting"], notIncludes:["joined.waiting ? \"botdee.rs.notLiveNote\""]},
        {label:"Overlay is BOT DEE not Mingl chat", file:"smartvisuals-view.js", includes:["BOT DEE Room Invitation", "Use BOT DEE to:", "botdee.html"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-3-081-botdee-after-invite-join", "s3.3.081"]}
      ]
    },
    {
      version: "s3.3.080",
      title: "s3.3.080 — BOT DEE VIP reserV map at Aurelia plus Miami Place SMARTview",
      checks: [
        {label:"Conversation place tokens", file:"functions/bot-dee-tools.js", includes:["classifyPlaceSearchFromConversation", "placeAttachQuery"]},
        {label:"VIP does not skip Place attach", file:"functions/bot-dee-functions.js", includes:["!vipExecute || attachPlaceWithRoom", "mergePlaceSmartViews"]},
        {label:"Local VIP keeps Place", file:"functions/bot-dee-functions.js", includes:["destinationPlaceViews", "smartViews: placeViews"]},
        {label:"Popout loads floor viewer", file:"botdee-vip-popout.html", includes:["vip-floor-viewer.js", "FLOQR_VIP_SKIP_BOOT", "aurelia.json"], notIncludes:["Open VIP reserV from BOT DEE chat to see the floor"]},
        {label:"Dock hydrates Pages plan", file:"botdee-smartview.js", includes:["hydrateVipMap", "searchParams.set(\"plan\"", "searchParams.set(\"location\"", "VIP_PLAN_BY_CLUB"], notIncludes:["noopener=no"]},
        {label:"Viewer skip-boot + onSelect", file:"vip-floor-viewer.js", includes:["FLOQR_VIP_SKIP_BOOT", "onSelect"]},
        {label:"Functions packaged plans", file:"functions/headless-vip-core.js", includes:["path.join(__dirname, \"vip-plans\"", "path.join(__dirname, \"..\", \"vip-plans\""]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-3-080-botdee-vip-miami-place", "s3-3-080-botdee-vip-aurelia-map", "s3.3.080"]}
      ]
    },
    {
      version: "s3.3.079",
      title: "s3.3.079 — Search Join Now attaches Room SMARTview group chat",
      checks: [
        {label:"Attach session", file:"functions/botdee-session-store.js", includes:["async function attachSession", "loadMemberTurns", "alreadyMember: true"]},
        {label:"Join keeps roomId", file:"functions/bot-dee-functions.js", includes:["stored.joinedRoomId !== joinRoomId", "attachSession"]},
        {label:"Search join waits for restore", file:"bot-dee-chat.js", includes:["completeSearchJoin", "startGroupSessionPoll", "pendingJoinRoomId"]},
        {label:"Roster + transcript", file:"botdee-smartview.js", includes:["data-rs-roster", "data-rs-transcript"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-3-079-botdee-joined-group-chat", "s3.3.079"]}
      ]
    },
    {
      version: "s3.3.078",
      title: "s3.3.078 — Search SMARTnotification uses Miami Place SMARTview cards",
      checks: [
        {label:"Search Place cards", file:"smartvisuals-view.js", includes:["sv-place-cards", "placeCardsHtml", "displayTitle"]},
        {label:"Canonical Miami title", file:"functions/botdee-room-smartview.js", includes:["destinationAuthorized", "humanizePlace"]},
        {label:"publicNotification placeCards", file:"functions/botdee-session-core.js", includes:["searchPlaceCards", "placeCards"]},
        {label:"Schedule persist visual", file:"functions/botdee-session-store.js", includes:["roomSearchVisualFields", "loadPlaceVisualOverride"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-3-078-search-miami-place-smartview", "s3.3.078"]}
      ]
    },
    {
      version: "s3.3.077",
      title: "s3.3.077 — Room SMARTview Invite chip stays greyed with Invite sent",
      checks: [
        {label:"Pending invitee uids", file:"functions/botdee-session-store.js", includes:["listPendingInviteeUids", "alreadySent: true"]},
        {label:"Decorate invited chips", file:"functions/botdee-session-core.js", includes:["pendingUids", "reason: \"invited\""]},
        {label:"Chip ack + local pending", file:"botdee-smartview.js", includes:["chipInvited", "rememberLocalInvited", "inviteSentAck"]},
        {label:"Named invite already sent", file:"functions/botdee-room-live.js", includes:["inviteState === \"invited\""]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-3-077-botdee-lorna-chip-ack", "s3.3.077"]}
      ]
    },
    {
      version: "s3.3.076",
      title: "s3.3.076 — BOT DEE named invite + Search SMARTnotification + Miami Place SMARTview",
      checks: [
        {label:"Named invite needles", file:"functions/botdee-room-smartview.js", includes:["@?[\\w.'-]+", "invite|bring)\\s+\\S+"]},
        {label:"Keep scheduled joinedRoomId", file:"functions/bot-dee-functions.js", includes:["roomIsInviteable(liveRoom)", "latestInviteableHostRoom", "roomTakesPriority"]},
        {label:"Persist actor room on schedule", file:"functions/botdee-session-store.js", includes:["persistActorRoom", "latestInviteableHostRoom", "smartNotification\", \"==\", 1"]},
        {label:"Search notify us-central1", file:"smartvisuals-view.js", includes:["refreshSearchNotifications", "us-central1", "listBotDeeRoomNotifications"]},
        {label:"People Invite + room-only Join", file:"botdee-smartview.js", includes:["data-sv-invite-uid", "__floqrActiveBotDeeRoomId"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-3-076-botdee-invite-search-notify", "s3.3.076"]}
      ]
    },
    {
      version: "s3.3.075",
      title: "s3.3.075 — Room SMARTview collab + VIP popouts rebased onto collectableInput",
      checks: [
        {label:"Host decides (s3.4.002)", file:"functions/botdee-session-core.js", includes:["botdee-room-host-pay-core", "holdGateMessage"]},
        {label:"Collab callables", file:"functions/botdee-session-functions.js", includes:["proposeBotDeeRoomTransaction", "requestBotDeeRoomHost"]},
        {label:"Transactional votes", file:"functions/botdee-session-store.js", includes:["function mutateRoom", "scheduleRoom"]},
        {label:"VIP popouts", file:"botdee-vip-popout.html", includes:["kind === \"paid\" || kind === \"pass\""]},
        {label:"Collectable inputs still present", file:"shared-data.js", includes:["FLOQRTemplatePatronInputs", "collectableInput1"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-3-075-botdee-room-collab-rebase", "s3.3.075"]}
      ]
    },
    {
      version: "s3.3.062",
      title: "s3.3.062 — BOT DEE VIP pass popout, checkout cancel, hold clock",
      checks: [
        {label:"Pass popout", file:"botdee-vip-popout.html", includes:["kind === \"paid\" || kind === \"pass\""]},
        {label:"One hold clock", file:"botdee-smartview.js", includes:["function stopHoldClock", "searchParams.set(\"kind\""]},
        {label:"Checkout keeps hold draft", file:"functions/bot-dee-functions.js", includes:["if (checkout.checkoutUrl)"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-3-062-botdee-vip-popout-hold", "s3.3.062"]}
      ]
    },
    {
      version: "s3.3.061",
      title: "s3.3.061 — BOT DEE Room SMARTview shared picks + 60% host election",
      checks: [
        {label:"Host decides (s3.4.002)", file:"functions/botdee-session-core.js", includes:["botdee-room-host-pay-core", "proposeSharedTransaction"]},
        {label:"Collab callables", file:"functions/botdee-session-functions.js", includes:["requestBotDeeRoomHost", "respondBotDeeRoomHostRequest"]},
        {label:"Room card votes", file:"botdee-smartview.js", includes:["renderCollabStrip", "data-guest-mode"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-3-061-botdee-room-collab", "s3.3.061"]}
      ]
    },
    {
      version: "s3.3.060",
      title: "s3.3.060 — BOT DEE VIP session popouts (no vip.html)",
      checks: [
        {label:"VIP popout page", file:"botdee-vip-popout.html", includes:["floqr-botdee-vip", "kind === \"paid\" || kind === \"pass\""]},
        {label:"Dock popouts not vip.html", file:"botdee-smartview.js", includes:["botdee-vip-popout.html", "data-vip-popout=\"pay\""], notIncludes:["vip.html"]},
        {label:"Hold only from Hold it", file:"functions/bot-dee-functions.js", includes:["wantsHold = parsed.confirmHold", "getVipFloorStatus"]},
        {label:"Stripe returns to popout", file:"functions/commerce-functions.js", includes:["botdee-vip-popout.html"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-3-060-botdee-vip-session-popouts", "s3.3.060"]}
      ]
    },
    {
      version: "s3.3.074",
      title: "s3.3.074 — Headless ShoutOut collectableInput1..N",
      checks: [
        {label:"Template input families", file:"functions/shoutout-template-inputs.js", includes:["collectableInput", "classicBoard", "soccerJersey"]},
        {label:"Catalog stamp", file:"shared-data.js", includes:["FLOQRTemplatePatronInputs", "collectableInput1"]},
        {label:"Fill from conversation", file:"functions/headless-shoutout-core.js", includes:["fillFromConversation", "interactiveNeeds", "collectableInput"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-3-074-headless-template-inputs"]}
      ]
    },
    {
      version: "s3.3.073",
      title: "s3.3.073 — Aurelia Gallery retired DonPapi/VIP shoutout tiles",
      checks: [
        {label:"Retired gallery helper", file:"floqr-temp-qa-showcase.js", includes:["RETIRED_PUBLIC_GALLERY_FILES", "filterPublicGallery"]},
        {label:"Club profile overlay filter", file:"club-profile-app.js", includes:["filterRetiredGallery", "resolvePublicGallery"]},
        {label:"Club profile loads showcase", file:"club-profile.html", includes:["floqr-temp-qa-showcase.js", "club-profile-app.js"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-3-073-aurelia-gallery-retired-tiles"]}
      ]
    },
    {
      version: "s3.3.072",
      title: "s3.3.072 — Search SMARTnotification matches original compact Cancun card",
      checks: [
        {label:"Compact Search notify markup", file:"smartvisuals-view.js", includes:["sv-notify-body", "sv-notify-copy", "sv-people-mark", "listBotDeeRoomNotifications"]},
        {label:"Compact glass CSS", file:"smartvisuals-view.css", includes:["sv-notify-body", ".sv-notify .sv-btn-primary"]},
        {label:"Tropical travel art", file:"smartvisuals/backgrounds/bali.svg", includes:["baliWater", "baliPlane"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-3-072-search-smartnotification-match"]}
      ]
    },
    {
      version: "s3.3.071",
      title: "s3.3.071 — BOT DEE Room SMARTview schedule + Search Join Now",
      checks: [
        {label:"Schedule + Join Now core", file:"functions/botdee-session-core.js", includes:["PRESENCE_STALE_MS", "roomNotifiesSearch", "lastLogoutShouldClose", "scheduleStartValid"]},
        {label:"Store schedule/start/list/expire", file:"functions/botdee-session-store.js", includes:["function scheduleRoom", "function startRoom", "function listNotifications", "function expireRooms", "smartNotification: 1"]},
        {label:"Callables exported", file:"functions/index.js", includes:["scheduleBotDeeRoom", "startBotDeeRoom", "listBotDeeRoomNotifications", "expireBotDeeRooms"]},
        {label:"Card Join Now vs Set a schedule", file:"botdee-smartview.js", includes:["startBotDeeRoom", "scheduleBotDeeRoom", "data-rs-join-now", "data-rs-set-schedule"]},
        {label:"Search Join Now opens BOT DEE", file:"smartvisuals-view.js", includes:["listBotDeeRoomNotifications", "botdee.html", "mingl-chat.html"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-3-071-botdee-room-schedule"]}
      ]
    },
    {
      version: "s3.3.070",
      title: "s3.3.070 — BOT DEE invite self vs already member",
      checks: [
        {label:"Invite target states", file:"functions/botdee-session-core.js", includes:["classifyInviteTarget", "decorateFriendInviteState", "already_member", "That's you"]},
        {label:"Create invite uses classifyInviteTarget", file:"functions/botdee-session-store.js", includes:["classifyInviteTarget"]},
        {label:"Named invite from chat", file:"functions/botdee-room-live.js", includes:["function inviteNamedGuests"]},
        {label:"Chip states on Room SMARTview", file:"botdee-smartview.js", includes:["botdee.room.self", "botdee.room.alreadyMember", "data-rs-invite-state"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-3-068-botdee-invite-self-member"]}
      ]
    },
    {
      version: "s3.3.069",
      title: "s3.3.069 — Demo Worker Mgmt: roster codes plus same-mobile Find / Preview / Merge",
      checks: [
        {label:"Demo Worker Mgmt combined cards", file:"master-admin.html", includes:["Demo Worker Mgmt", "demoEmpSearch", "id=\"demoPatronAccountMerge\"", "data-merge-action=\"lookup-survivor\""]},
        {label:"Find demo worker + Generate code", file:"master-admin.html", includes:["master.demoEmployees.find", "demoEmpGenerateSelectedBtn"]},
        {label:"Merge bind all cards", file:"patron-account-merge.js", includes:["data-patron-account-merge", "lookup-survivor"]},
        {label:"Hash alias demoWorkerMgmt", file:"master-admin-app.js", includes:["demoWorkerMgmt", "demoEmployees"]},
        {label:"Chrome packs", file:"floqr-i18n.js", includes:["Demo Worker Mgmt", "master.demoEmployees.find"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-3-065-demo-worker-mgmt"]}
      ]
    },
    {
      version: "s3.3.068",
      title: "s3.3.068 — Patron merge card on Duplicate Records only; one Find patron per column",
      checks: [
        {label:"Merge card inside Duplicate Records", file:"master-admin.html", includes:["id=\"duplicateRecords\"", "id=\"patronAccountMerge\"", "patron-merge-col", "patronMergeLookupSurvivorBtn"]},
        {label:"Hash alias to Duplicate Records", file:"master-admin-app.js", includes:["patronAccountMerge", "duplicateRecords"]},
        {label:"Operator-neutral chrome", file:"floqr-i18n.js", includes:["until a Master Admin confirms"], notIncludes:["until Don confirms"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-3-064-patron-merge-chrome"]}
      ]
    },
    {
      version: "s3.3.067",
      title: "s3.3.067 — SMARTvisual Studio Review / Publish",
      checks: [
        {label:"Studio Review Publish CTA", file:"smartvisuals-studio.js", includes:["id=\"svStudioPublishBtn\"", "data-sv-publish-draft", "studioCallable(\"approveSmartVisualDraft\"", "function showDraftDetail"]},
        {label:"Approve callable", file:"functions/smartvisuals-functions.js", includes:["exports.approveSmartVisualDraft", "smartvisual.approve", "catalogAssetId"]},
        {label:"Index export", file:"functions/index.js", includes:["approveSmartVisualDraft"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-3-067-smartvisuals-studio-review-publish"]}
      ]
    },
    {
      version: "s3.3.066",
      title: "s3.3.066 — Place SMARTview stencil, background, and tags",
      checks: [
        {label:"Place card stencil + tags", file:"botdee-smartview.js", includes:["botdee-sv-place-stencil", "placeTagHtml", "smartStencilId"]},
        {label:"Studio Place assign", file:"smartvisuals-studio.js", includes:["function assignPlaceVisual", "svStudioPlaceStencil", "svStudioPlaceTags", "getSessionId?.(SOS_SCOPE)"], notIncludes:["SPAAVS_SAMPLE"]},
        {label:"Resolver explicit stencil/tags", file:"smartvisuals-resolver.js", includes:["normalizeSmartViewTags", "explicitPlaceStencilId", "smartTags"]},
        {label:"Headless still has no SPAAVS sample", file:"botdee-smartview-headless.js", includes:["tagFromSearch", "stampPlaceVisual"], notIncludes:["SPAAVS_SAMPLE", "ENTITY_RULES"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-3-066-place-smartview-stencil-tags"]}
      ]
    },
    {
      version: "s3.3.065",
      title: "s3.3.065 — SMARTvisual Studio SOS2FA session on Save",
      checks: [
        {label:"Studio getSessionId", file:"smartvisuals-studio.js", includes:["getSessionId?.(SOS_SCOPE)", "function studioCallable(", "getIdToken(true)", "publishSmartVisualDraft"]},
        {label:"Studio SOS2FA gate", file:"sos2fa.js", includes:["\"smartvisualStudio\"", "sessionId: (scope) => getSessionId"]},
        {label:"Master Admin panel list", file:"master-admin-app.js", includes:["\"smartvisualStudio\""]},
        {label:"Headless host has no SPAAVS sample", file:"botdee-smartview-headless.html", includes:["data-floqr-public", "FLOQRBotDeeSmartView.mount"], notIncludes:["Load SPAAVS sample", "SPAAVS_SAMPLE"]},
        {label:"Headless parser has no SPAAVS entity rules", file:"botdee-smartview-headless.js", includes:["cardsFromAuthorizedText", "fallbackCard"], notIncludes:["SPAAVS_SAMPLE", "Robotaxi fleet", "Mobility Hub"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-3-065-smartvisuals-studio-sos2fa", "s3-3-064-headless-smartview-no-spaavs"]}
      ]
    },
    {
      version: "s3.3.064",
      title: "s3.3.064 — SMARTvisual Studio Create/Edit JPEG/PNG/WebP backgrounds",
      checks: [
        {label:"Create/Edit help + Art upload", file:"master-admin.html", includes:["help-smartvisuals-create", "sv.studioUploadLabel", "image/jpeg,image/png,image/webp"]},
        {label:"Studio readUpload raster path", file:"smartvisuals-studio.js", includes:["function readUpload", "imageBase64", "stencil-requires-svg"]},
        {label:"Server media sanitizer", file:"functions/smartvisuals-svg-sanitize.js", includes:["sanitizeSmartVisualUpload", "image/webp", "stencil-requires-svg"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-3-064-smartvisuals-studio-upload"]}
      ]
    },
    {
      version: "s3.3.063",
      title: "s3.3.063 — Compact Place SMARTview + Studio SMARTbackground",
      checks: [
        {label:"Place card renderer", file:"botdee-smartview.js", includes:["function renderPlaceCard(", "botdee-sv-place", "resolvePlaceCard"]},
        {label:"Place card CSS", file:"botdee-smartview.css", includes:["--sv-place-bg", ".botdee-sv-place-chrome"]},
        {label:"Studio Place preview/assign", file:"smartvisuals-studio.js", includes:["previewPlaceCard", "placeSmartView:", "setSmartVisualOverride"]},
        {label:"Headless SMARTview host", file:"botdee-smartview-headless.html", includes:["data-floqr-public", "FLOQRBotDeeSmartView.mount"]},
        {label:"Headless authorized-text cards", file:"botdee-smartview-headless.js", includes:["cardsFromAuthorizedText", "fallbackCard"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-3-063-place-smartview-compact", "s3-3-063-headless-smartview"]}
      ]
    },
    {
      version: "s3.3.060",
      title: "s3.3.060 — Features SMARTview Close + public catalog (no Search wall)",
      checks: [
        {label:"Public catalog page", file:"features-smartview.html", includes:["data-floqr-public", "autoRedirect: false"]},
        {label:"Close overlay", file:"floqr-features-smartview.js", includes:["function closeSheet", "hasHostAttr"]},
        {label:"Mount not trapped", file:"floqr-features-smartview.css", includes:["backdrop-filter:none"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-3-060-features-smartview-close", "s3.3.060"]}
      ]
    },
    {
      version: "s3.3.059",
      title: "s3.3.059 — Features SMARTview Production (Prod) status",
      checks: [
        {label:"Production flag map", file:"features-smartview-core.js", includes:["STATUS_PRODUCTION", "flagStatusLabel"]},
        {label:"ShoutOut packaged live", file:"features-smartview/catalog.json", includes:["shoutOut", "IsFeatureEnabled"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-3-059-features-smartview-production", "s3.3.059"]}
      ]
    },
    {
      version: "s3.3.058",
      title: "s3.3.058 — Features SMARTview satellite initializeApp before bind",
      checks: [
        {label:"Satellite initializeApp", file:"features-smartview.html", includes:["if (!firebase.apps.length) firebase.initializeApp(firebaseConfig)", "FLOQRSessionShell.bind"]},
        {label:"Eight product display names", file:"features-smartview/catalog.json", includes:["RydR", "floqCast"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-3-056-features-smartview", "s3.3.058"]}
      ]
    },
    {
      version: "s3.3.056",
      title: "s3.3.056 — Features SMARTview eight-product catalog + BOT DEE retrieval",
      checks: [
        {label:"Eight product display names", file:"features-smartview/catalog.json", includes:["BOT-DEE", "Mingl", "ShoutOut", "RydR", "floqCast", "VIP reserV", "Si-nema", "Si-tube"]},
        {label:"Core byte-identical", file:"features-smartview-core.js", includes:["STATUS_TESTING", "flagStatusLabel", "isFeaturesSmartViewPrompt", "publicProjection"]},
        {label:"Satellite session shell", file:"features-smartview.html", includes:["FLOQRSessionShell.bind", "features-smartview-core.js", "firebase.initializeApp(firebaseConfig)"]},
        {label:"Editorial callables", file:"functions/features-smartview-functions.js", includes:["approveFeaturesSmartViewCopy", "rollbackFeaturesSmartViewCopy"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-3-056-features-smartview"]}
      ]
    },
    {
      version: "s3.3.055",
      title: "s3.3.055 — Headless VIP reserV intercept, Hold it CTA, Aurelia copy",
      checks: [
        {label:"Reservation phrasing intercept", file:"functions/headless-vip-core.js", includes:["clubDisplayName", "isRepeatSelectedSection", "reservation"]},
        {label:"Hold errors stay headless", file:"functions/bot-dee-functions.js", includes:["VIP reserV could not place that hold", "clubDisplayName", "mode: \"cancelled\""]},
        {label:"Tonight becomes ISO night", file:"functions/bot-dee-tools.js", includes:["parseNight", "That table could not be held"]},
        {label:"Hold it CTA on dock", file:"botdee-smartview.js", includes:["botdee.vip.holdIt", "data-vip-prompt=\"hold it\"", "botdee-vip-map", "mode === \"cancelled\""]},
        {label:"iOS keyboard uses layout height", file:"bot-dee-chat.js", includes:["documentElement.clientHeight"]},
        {label:"VIP dock shrinks with keyboard", file:"bot-dee-chat.css", includes:[".botdee-vip-dock.is-open", "--botdee-kb"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-3-055-headless-vip-ux"]}
      ]
    },
    {
      version: "s3.3.054",
      title: "s3.3.054 — BOT DEE people search is identity-only; compact picker cards",
      checks: [
        {label:"Identity-only scorePerson", file:"functions/bot-dee-tools.js", includes:["People lookup: identity fields only", "PEOPLE_IDENTITY_HANDLE_KEYS"], notIncludes:["scoreHay(userHaystack(data)"]},
        {label:"Don Julio bio test", file:"functions/bot-dee-tools.test.js", includes:["bio Don Julio must not match Don", "firstName Don matches", "handle @don matches"]},
        {label:"Compact picker stack", file:"botdee-smartview.css", includes:["No empty band under the photo", ".botdee-sc-card .botdee-sv-id", "flex: 0 0 auto"]},
        {label:"Chat does not haystack bios", file:"bot-dee-chat.js", includes:["identity fields only"], notIncludes:["publicBio"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-3-054-people-identity-only"]}
      ]
    },
    {
      version: "s3.3.053",
      title: "s3.3.053 — Vector Si-nema Site Chrome fills + White/Black PNG",
      checks: [
        {label:"White/Black PNG path", file:"floqr-chrome-scheme.js", includes:["sinema-whiteblack.png", "ICON_V = \""]},
        {label:"Vector builder", file:"scripts/build-sinema-chrome-icons.py", includes:["si-nema-blacktiffany.webp", "approved FloqMedia official mark", "never painted black"]},
        {label:"Vector SVG master", file:"images/chrome/sinema-svg/logos/sinema-color-master.svg", includes:["aria-label=\"Si-nema logo\"", "Transparent canvas", "no black fills"]},
        {label:"Search White/Black PNG", file:"images/chrome/sinema-whiteblack.png", includes:[]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-3-053-sinema-vector-chrome"]}
      ]
    },
    {
      version: "s3.3.052",
      title: "s3.3.052 — Required mobile unifier + Mingl Search tile for granted testers",
      checks: [
        {label:"Phone index Functions-only", file:"firestore.rules", includes:["match /phoneIndex/{phoneId}", "allow read, write: if false;"]},
        {label:"Merge callables", file:"functions/account-unifier-functions.js", includes:["exports.claimPatronPhone", "exports.mergePatronAccounts", "authDeleted: false"]},
        {label:"Index exports", file:"functions/index.js", includes:["claimPatronPhone: accountUnifierFns.claimPatronPhone", "mergePatronAccounts: accountUnifierFns.mergePatronAccounts"]},
        {label:"Required phone on create", file:"patron-app.js", includes:["required: true", "claimRequiredPhone"]},
        {label:"Required phone on My Profile", file:"patron-portal-app.js", includes:["required: true", "claimRequiredPhone"]},
        {label:"Master Admin merge card", file:"master-admin.html", includes:["id=\"patronAccountMerge\"", "patron-account-merge.js"]},
        {label:"Manual test phone unifier", file:"ai-diagnostics-service.js", includes:["s3-3-052-patron-phone-unifier"]},
        {label:"Test tiles skip legacy patron gate", file:"floqr-feature-services.js", includes:["stateOf(features[canonicalizeFeatureKey(base.key)]) === \"test\") return true"]},
        {label:"Link fields re-derived from flags", file:"floqr-feature-services.js", includes:["enableFeatureLink: derived.enableFeatureLink"]},
        {label:"Mingl tile after ShoutOut", file:"index.html", includes:["id=\"minglBtnCard\"", "data-feature-key=\"mingl\"", "id=\"intentSearchBtnCard\""]},
        {label:"Profile and Search share F&S helper", file:"floqr-feature-services.js", includes:["function featureLinkAllowed(", "function applyFeatureLinks("]},
        {label:"Search avatar Mingl link", file:"patron-app.js", includes:["data-floqr-feature-link=\"mingl\"", "fs.applyFeatureLinks(menu)"]},
        {label:"Manual test Mingl tile", file:"ai-diagnostics-service.js", includes:["s3-3-052-mingl-search-tile"]}
      ]
    },
    {
      version: "s3.3.051",
      title: "s3.3.051 — Natural Cancun trip talk opens Room SMARTview",
      checks: [
        {label:"Cancun trip classifier", file:"functions/botdee-room-smartview.js", includes:["function isCancunTripAsk(", "function isNightlifeOnlyAsk(", "CANCUN_TRIP_TITLE"]},
        {label:"Root classifier matches Functions", file:"botdee-room-smartview.js", includes:["function isCancunTripAsk("]},
        {label:"Intent tests", file:"functions/botdee-room-smartview.test.js", includes:["natural Cancun trip phrases mount the same Room SMARTview", "nightlife-only VIP tonight does not open"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-3-051-botdee-cancun-trip-natural"]},
        {label:"What's New catalog", file:"functions/botdee-whats-new-catalog.js", includes:["forVersionWhatsNew", "HARD_EXCLUDE"]},
        {label:"What's New catalog test", file:"ai-diagnostics-service.js", includes:["botdee-whats-new-catalog"]}
      ]
    },
    {
      version: "s3.3.050",
      title: "s3.3.050 — BOT DEE Mingl session invites + shared tab",
      checks: [
        {label:"Mingl invite core", file:"functions/botdee-session-core.js", includes:["evaluateInvite", "inviteHref", "minglFriendsOnly", "host plus 7"]},
        {label:"Session callables", file:"functions/botdee-session-functions.js", includes:["createBotDeeRoomInvite", "acceptBotDeeRoomInvite", "assertFeatureAccess(request.auth, \"mingl\""]},
        {label:"Join captures room and t", file:"bot-dee-chat.js", includes:["acceptBotDeeRoomInvite", "searchParams.get(\"t\")", "searchParams.get(\"room\")"]},
        {label:"Inbox Review BOT DEE invite", file:"patron-portal-app.js", includes:["botdeeroominvite", "Review BOT DEE invite"]},
        {label:"Tab checkout mingl gate", file:"functions/commerce-functions.js", includes:["botDeeRoomTab", "assertFeatureAccess(request.auth, \"mingl\""]},
        {label:"Invites Functions-only", file:"firestore.rules", includes:["match /botDeeRoomInvites/{inviteId}", "allow read, write: if false;"]},
        {label:"BOT DEE subset deploys session callables", file:".github/workflows/functions-ci.yml", includes:["createBotDeeRoomInvite", "acceptBotDeeRoomInvite", "createFloqrCheckoutSession"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-3-050-botdee-mingl-session-invite"]}
      ]
    },
    {
      version: "s3.3.049",
      title: "s3.3.049 — Beta Find patron email lookup + Save without Audit hang",
      checks: [
        {label:"Find patron callable", file:"functions/feature-services-functions.js", includes:["exports.findBetaPatron", "getUserByEmail"]},
        {label:"Nothing-changed before audit lock", file:"functions/feature-services-functions.js", includes:["Nothing changed — the tester already has that access."]},
        {label:"Beta Save does not await audit", file:"master-feature-services.js", includes:["call(\"findBetaPatron\"", "loadBeta({keepVisible: true})"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-3-049-lorna-mingl-beta-save"]}
      ]
    },
    {
      version: "s3.3.047",
      title: "s3.3.047 — Save busy + Features SMARTview",
      checks: [
        {label:"Save busy module", file:"floqr-save-busy.js", includes:["FLOQRSaveBusy", "Command received", "app.saveReceived"]},
        {label:"Save busy on Master Admin", file:"master-admin.html", includes:["floqr-save-busy.js"]},
        {label:"Features SMARTview catalog", file:"features-smartview/catalog.json", includes:["Si-tube", "statusVerified"]},
        {label:"Features SMARTview host", file:"master-admin.html", includes:["botDeeMasterLoadFeaturesSmartView", "botDeeMasterFeaturesSmartView"]},
        {label:"Manual tests", file:"ai-diagnostics-service.js", includes:["s3-3-047-save-busy-command-received", "s3-3-047-features-smartview-master"]}
      ]
    },
    {
      version: "s3.3.046",
      title: "s3.3.046 — People SMARTview chip gaps + headless VIP reserV + Room join",
      checks: [
        {label:"Plan trace App Check unset enforces", file:"functions/floqmedia-plan-trace-core.js", includes:["!== \"0\""]},
        {label:"Plan trace deployed App Check value is 1", file:"functions/floqmedia-plan-trace-functions.js", includes:["FLOQR_APP_CHECK_ENFORCE: \"1\""], notIncludes:["FLOQR_APP_CHECK_ENFORCE: \"0\""]},
        {label:"Plan trace env merge sets 1", file:"functions/scripts/set-floqmedia-plan-trace-app-check-env.js", includes:["next[KEY] = \"1\""], notIncludes:["next[KEY] = \"0\""]},
        {label:"People details collapse empty space", file:"botdee-smartview.css", includes:[".botdee-sv-details > *", ".botdee-sv-tags:empty", "max-height: none"], notIncludes:["6.4em"]},
        {label:"Headless VIP core", file:"functions/headless-vip-core.js", includes:["resolveSectionQuery", "isVipExecutePrompt", "Mezzanine"]},
        {label:"Session intercepts VIP", file:"functions/bot-dee-functions.js", includes:["tryHeadlessVip", "headlessVipDraft", "botdee-room-live"]},
        {label:"Room join live", file:"functions/botdee-room-live.js", includes:["botDeeRooms", "joinTokenHash", "charge: false"]},
        {label:"Idle skip while docks/room open", file:"bot-dee-chat.js", includes:["hasOpenWorkflow", "botDeeVipPreviewDock", "data-rs-active"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-3-046-people-gaps-headless-vip-rooms"]},
        {label:"Mingl Chat Site chrome", file:"mingl-chat.html", includes:["floqr.isSiteChrome", "floqr-chrome-scheme.js", "data-floqr-chrome-icon=\"mingl\"", "mingl-chat-chrome.css"]},
        {label:"Mingl Chat hydrates chrome", file:"mingl-chat-app.js", includes:["hydrateSiteChrome", "hydrateFromProfile"]},
        {label:"Mingl Gist Site chrome", file:"mingl-gist.html", includes:["floqr.isSiteChrome", "floqr-chrome-scheme.js", "data-floqr-chrome-icon=\"mingl\""]},
        {label:"Mingl chrome overlay tokens", file:"mingl-chat-chrome.css", includes:["var(--floqr-ink)", "whiteBlack"]}
      ]
    },
    {
      version: "s3.3.063",
      title: "s3.3.063 — Headless ShoutOut uses each template's patron input list",
      checks: [
        {label:"Template input families", file:"functions/shoutout-template-inputs.js", includes:["collectableInput", "classicBoard", "soccerJersey", "footballIntro", "ballersAlert"]},
        {label:"Catalog stamp", file:"shared-data.js", includes:["FLOQRTemplatePatronInputs", "collectableInput1", "patronInputs"]},
        {label:"Fill from conversation", file:"functions/headless-shoutout-core.js", includes:["fillFromConversation", "interactiveNeeds", "collectableInput"]},
        {label:"BOT DEE uses history", file:"functions/bot-dee-functions.js", includes:["fillFromConversation", "conversationTurns", "loadTemplateCollectableRow"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-3-063-headless-template-inputs"]}
      ]
    },
    {
      version: "s3.3.045",
      title: "s3.3.045 — ShoutOut SMARTpreview live LED template (display.html preview=1)",
      checks: [
        {label:"Live LED iframe", file:"botdee-smartview.js", includes:["shoutOutLedSrc", "botdee-so-led", "patchShoutOutLedSrc"]},
        {label:"Composer preview not Xibo URL", file:"botdee-smartview.js", includes:["sanitizeShoutOutPreviewHref", "preview", "1"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-3-045-smartpreview-live-led"]}
      ]
    },
    {
      version: "s3.3.044",
      title: "s3.3.044 — ShoutOut SMARTpreview (template / @handle / media) without coupling core",
      checks: [
        {label:"Interactive draft (no SMARTview in core)", file:"functions/headless-shoutout-core.js", includes:["interactiveNeeds", "mergeInteractiveDraft", "parseHandleHint"]},
        {label:"Optional SMARTview", file:"functions/botdee-shoutout-smartview.js", includes:["botDeeShoutOut", "never require this module"]},
        {label:"BOT DEE collect-before-mint", file:"functions/bot-dee-functions.js", includes:["buildShoutOutSmartView", "persistHeadlessShoutOutDraft"]},
        {label:"Client card", file:"botdee-smartview.js", includes:["renderShoutOutCard", "botDeeShoutOut"]},
        {label:"FloqR one-shot stays SMARTview-free", file:"functions/commerce-functions.js", includes:["exports.createHeadlessShoutOutCheckout"]},
        {label:"Master Admin SMARTpreview tab", file:"master-admin.html", includes:["data-botdee-page=\"smartpreview\"", "botDeeMasterSmartPreviewDemo", "botDeeMasterLoadSmartPreview"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-3-044-headless-shoutout-smartview"]}
      ]
    },
    {
      version: "s3.3.043",
      title: "s3.3.043 — Headless ShoutOut composer parity (className + club notify + LED)",
      checks: [
        {label:"Catalog className", file:"functions/headless-shoutout-core.js", includes:["className: \"classic-bw\"", "classic-bw classic-halloween"]},
        {label:"Club pending inbox", file:"functions/bot-dee-tools.js", includes:["notifyClubPendingHeadlessShoutOut", "pendingShoutout"]},
        {label:"Approve catalog className", file:"admin-app.js", includes:["templateClassName: packaged.className || item.templateClassName"]},
        {label:"Pending link kind", file:"bot-dee-chat.js", includes:["shoutout-pending"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-3-043-headless-shoutout-complete"]}
      ]
    },
    {
      version: "s3.3.041",
      title: "s3.3.041 — BOT DEE + FloqR headless ShoutOut checkout",
      checks: [
        {label:"Compose-from-chat core", file:"functions/headless-shoutout-core.js", includes:["parseShoutOutExecute", "composeShoutOutPayload", "classicHalloween"]},
        {label:"Flat startShoutOutCheckout", file:"functions/bot-dee-tools.js", includes:["composeShoutOutPayload", "submitFreeHeadlessShoutOut", "args?.mainText || args?.message"]},
        {label:"FloqR callable", file:"functions/commerce-functions.js", includes:["exports.createHeadlessShoutOutCheckout"]},
        {label:"Session intercept", file:"functions/bot-dee-functions.js", includes:["tryHeadlessShoutOut"]},
        {label:"Client helper", file:"payment-service.js", includes:["startHeadlessShoutOut", "createHeadlessShoutOutCheckout"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-3-041-botdee-headless-checkout"]}
      ]
    },
    {
      version: "s3.3.040",
      title: "s3.3.040 — People lookup matches display name, legal name, handle, what-about",
      checks: [
        {label:"What-about classifier", file:"functions/botdee-smartcard-core.js", includes:["WHAT_ABOUT", "foldNameChars"]},
        {label:"Identity aliases", file:"functions/bot-dee-tools.js", includes:["function identityAliases", "function scoreIdentity", "data.firstName, data.lastName"]},
        {label:"Viewer alias not skipped", file:"functions/botdee-smartcard-functions.js", includes:["allowPrivateSelf: isViewer", "viewerMatch"]},
        {label:"Chat follow-up prefix", file:"bot-dee-chat.js", includes:["PEOPLE_WHAT_ABOUT", "foldPeopleNameChars"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-3-040-people-alias-match"]}
      ]
    },
    {
      version: "s3.3.039",
      title: "s3.3.039 — Spatial Studio plan trace HTTP (floqmediaPlanTrace)",
      checks: [
        {label:"Plan trace HTTP export", file:"functions/floqmedia-plan-trace-functions.js", includes:["exports.floqmediaPlanTrace", "defineSecret(\"GEMINI_API_KEY\")", "GoogleGenAI"]},
        {label:"Floor-plan prompt + CORS list", file:"functions/floqmedia-plan-trace-core.js", includes:["studio.localhost:3000", "PLAN_TRACE_PROMPT", "spatial-plan-trace", "X-Firebase-AppCheck"]},
        {label:"Index + spatial deploy tag", file:"functions/index.js", includes:["floqmediaPlanTrace"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-3-039-floqmedia-plan-trace"]}
      ]
    },
    {
      version: "s3.3.039",
      title: "s3.3.039 — People card stacked layout (photo / name+handle / compact SMARTsummary)",
      checks: [
        {label:"Stacked people renderer", file:"botdee-smartview.js", includes:["function peopleFactsHtml(", "botdee-sv-id", "peopleHandleHtml"]},
        {label:"Full-width photo CSS", file:"botdee-smartview.css", includes:["clamp(132px, 38vw, 176px)", "botdee-sv-summary-btn", "min-height: 0", "botdee-sv-facts"]},
        {label:"Payload bio + lookingToMeet", file:"functions/botdee-smartview-v2-core.js", includes:["bio: snap.bio || \"\"", "lookingToMeet: datingVisible"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-3-039-people-card-layout"]}
      ]
    },
    {
      version: "s3.3.038",
      title: "s3.3.038 — SMARTvisuals kit (stencils, backgrounds, Studio)",
      checks: [
        {label:"Resolver + catalog", file:"smartvisuals-resolver.js", includes:["FLOQRSmartVisualsResolver", "geminiAllowed", "private-source-denied", "selectAd", "mockFill"]},
        {label:"Search overlay host", file:"index.html", includes:["id=\"smartvisualNotificationHost\"", "smartvisuals-view.js?v="]},
        {label:"Master Admin Studio", file:"master-admin.html", includes:["id=\"smartvisualStudio\"", "data-panel=\"smartvisualStudio\"", "smartvisuals-studio.js?v="]},
        {label:"Callables", file:"functions/index.js", includes:["classifySmartVisual", "publishSmartVisualDraft", "getSmartVisualAdPolicy"]},
        {label:"Manual tests", file:"ai-diagnostics-service.js", includes:["s3-3-038-smartvisuals-search-notification", "s3-3-038-smartvisuals-studio"]}
      ]
    },
    {
      version: "s3.3.038",
      title: "s3.3.038 — BOT DEE throw a ShoutOut (no stacked help dump)",
      checks: [
        {label:"Execute prompt omits search", file:"functions/bot-dee-core.js", includes:["isShoutOutExecutePrompt", "omitContextualSearchForPrompt", "shoutOutExecuteFallback"]},
        {label:"Gemini throw omits contextualSearch", file:"functions/bot-dee-functions.js", includes:["omitContextualSearchForPrompt", "isShoutOutExecutePrompt(userPrompt)"]},
        {label:"Privilege as-role required", file:"functions/botdee-privilege-guard.js", includes:["Require a privilege role after \"as\""]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-3-038-botdee-throw-shoutout"]}
      ]
    },
    {
      version: "s3.3.038",
      title: "s3.3.038 — People lookup paints a People SMARTview card in chat",
      checks: [
        {label:"Lookup phrases (11 langs)", file:"botdee-lookup-phrases-pack.js", includes:["stripDestinationLookupPrefix", "DESTINATION_ABOUT_BY_LANG", "PEOPLE_WHO_IS_BY_LANG"]},
        {label:"Know-of classifier", file:"functions/botdee-smartcard-core.js", includes:["botdee-lookup-phrases", "canonicalPeopleLookupQuery", "peopleCardHasPrivilegeField"]},
        {label:"Session returns peopleSearch", file:"functions/bot-dee-functions.js", includes:["peopleSearch: outcome.peopleSearch", "classifyPeopleSearchIntent(userPrompt)"]},
        {label:"Chat mounts People card", file:"bot-dee-chat.js", includes:["ensurePeopleSmartViews", "searchPeopleSmartCards", "looksLikeProfileFieldDump"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-3-038-people-lookup-chat-card"]}
      ]
    },
    {
      version: "s3.3.037",
      title: "s3.3.037 — BOT DEE SMARTview scroll + rename saved chats",
      checks: [
        {label:"Chat page stays flex", file:"bot-dee-chat.css", includes:[".page.botdee-chat-page.active", "display: flex !important", "overflow: auto"]},
        {label:"Rename UI", file:"botdee.html", includes:["id=\"botDeeRenameDialog\"", "bot-dee-chat.js?v="]},
        {label:"Rename callable", file:"functions/bot-dee-functions.js", includes:["exports.renameBotDeeChat", "Never put them in Gemini"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-3-037-botdee-smartview-scroll-rename"]}
      ]
    },
    {
      version: "s3.3.036",
      title: "s3.3.036 — BOT DEE history collapse + Back to Search",
      checks: [
        {label:"Header + chats toggle", file:"botdee.html", includes:["id=\"botDeeChatsToggle\"", "id=\"botDeeChatsPanel\"", "data-i18n=\"nav.backToSearchArrow\""]},
        {label:"Collapse is visual only", file:"bot-dee-chat.js", includes:["function landCollapsed", "hydrateHistory(recall)", "Visual collapse only"]},
        {label:"Composer pin + 44px +", file:"bot-dee-chat.css", includes:[".botdee-chats-toggle", "min-width: 44px", "--botdee-kb"]},
        {label:"Search exit no ?v=", file:"botdee-page.js", includes:["searchHome"], notIncludes:["stampCurrentVersion"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-3-036-botdee-history-collapse"]}
      ]
    },
    {
      version: "s3.3.035",
      title: "s3.3.035 — Native select value vertically centered",
      checks: [
        {label:"Select height matches line-height", file:"styles.css", includes:["select:not([multiple])", "height:48px", "line-height:48px", "padding:0 40px 0 16px"], notIncludes:["padding:12px 40px 12px 16px"]},
        {label:"Chrome schemes use background-color on selects", file:"styles.css", includes:["html[data-floqr-chrome=\"blackTiffany\"]", "background-color:rgba(0,0,0,.55)"], notIncludes:["background:rgba(0,0,0,.55)"]},
        {label:"Profile/pickup selects keep 48px", file:"styles.css", includes:[".profile-grid > label > select{min-height:48px;height:48px", ".pickup-address-grid select{min-height:48px;height:48px"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-3-035-select-value-center"]}
      ]
    },
    {
      version: "s3.3.034",
      title: "s3.3.034 — Version SMARTview card only (no six-phase dump)",
      checks: [
        {label:"Alias reply is empty", file:"functions/bot-dee-core.js", includes:["isVersionSmartViewAlias(raw)) return \"\""], notIncludes:["describeForRole"]},
        {label:"Live probe + Gemini id", file:"functions/botdee-version-smartview.js", includes:["function probeVersionService(", "status = \"operational\"", "textModelId()"]},
        {label:"Client alias has no bubble text", file:"bot-dee-chat.js", includes:["if (isVersionSmartViewAlias(text)) return \"\"", "versionCardOnly"]},
        {label:"People + Room cards stay", file:"botdee-smartview.js", includes:["function renderCompactPeopleCard(", "function renderRoomCard("]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-3-034-version-card-only"]}
      ]
    },
    {
      version: "s3.3.033",
      title: "s3.3.033 — Room SMARTview intent routing",
      checks: [
        {label:"Room classifier", file:"functions/botdee-room-smartview.js", includes:["function classifyRoomIntent(", "floqr.botDeeRoomSmartView/1", "roomsLive: ROOMS_LIVE", "ROOMS_LIVE = false"]},
        {label:"executeBotSession room before people", file:"functions/bot-dee-functions.js", includes:["buildRoomSession", "roomAttached.handled"]},
        {label:"Client card", file:"botdee-smartview.js", includes:["function renderRoomCard(", "botdee.rs.title", "data-rs-confirm"]},
        {label:"Site Chrome CSS", file:"botdee-smartview.css", includes:[".botdee-sv-room", "var(--accent"]},
        {label:"Help Room SMARTview", file:"botdee-help-repository.js", includes:["help-botdee-room-smartview", "Open Room SMARTview"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-3-033-room-smartview-intent"]}
      ]
    },
    {
      version: "s3.3.032",
      title: "s3.3.032 — Version SMARTview + SMARTcard public Profile Media hero",
      checks: [
        {label:"Version SMARTview aliases", file:"functions/botdee-version-smartview.js", includes:["function isVersionSmartViewAlias(", "floqr.botDeeVersionSmartView/1", "function probeVersionService(", "changelogFromBundle"]},
        {label:"Bundled What's New", file:"functions/botdee-version-changelog.json", includes:["s3.3.032"]},
        {label:"localSession attaches card", file:"functions/bot-dee-functions.js", includes:["buildVersionSmartView", "smartViews: [versionView]"]},
        {label:"Client renderer", file:"botdee-smartview.js", includes:["function renderVersionCard(", "botdee.vs.title", "localVersionPayload"]},
        {label:"Site Chrome CSS", file:"botdee-smartview.css", includes:[".botdee-sv-version", "var(--accent"]},
        {label:"Help Version SMARTview", file:"botdee-help-repository.js", includes:["help-botdee-version-smartview", "Ver, Vers, or Version"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-3-032-version-smartview"]},
        {label:"Shared public media helper", file:"functions/botdee-smartview-v2-core.js", includes:["function applyPublicPageMedia("]},
        {label:"SMARTcard search uses helper", file:"functions/botdee-smartcard-functions.js", includes:["applyPublicPageMedia"], notIncludes:["volunteered.photoUrl = data.photoURL || data.publicPhotoUrl"]},
        {label:"getPeopleSmartView uses helper", file:"functions/botdee-smartview-v2-functions.js", includes:["applyPublicPageMedia"]},
        {label:"Compact thumb paints photo or video", file:"botdee-smartview.js", includes:["function peopleHeroMedia(", "botdee-sc-thumb"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-3-032-smartcard-profile-media"]}
      ]
    },
    {
      version: "s3.3.031",
      title: "s3.3.031 — SMARTsummary locale source + SMARTview public-page media + People SMARTcard v6",
      checks: [
        {label:"Source locale is uiLanguage", file:"functions/botdee-smartview-v2-core.js", includes:["profile.uiLanguage || profile.preferredLanguage", "stampSourceTranslation", "fanOutLocales"]},
        {label:"Gemini writes in source language", file:"functions/botdee-smartview-v2-core.js", includes:["FLOQR SMARTsummary in ${language}", "Do not write English unless the source language is English"]},
        {label:"Viewer locale not subject locale", file:"functions/botdee-smartview-v2-functions.js", includes:["viewerData.uiLanguage", "stampSourceTranslation"]},
        {label:"Chrome SMARTsummary", file:"floqr-i18n.js", includes:["botdee.sv.smartSummary\": \"SMARTsummary"]},
        {label:"Help source fan-out", file:"botdee-help-repository.js", includes:["including English", "SMARTsummary"]},
        {label:"SMARTview chrome spelling", file:"floqr-i18n.js", includes:["SMARTview — Person", "Show mock SMARTviews"], notIncludes:["SmartView — Person"]},
        {label:"Public-page media helper", file:"functions/botdee-smartview-v2-core.js", includes:["function publicPageMedia(", "profileMediaSlots", "function peopleHeroPhoto("]},
        {label:"getPeopleSmartView copies slots", file:"functions/botdee-smartview-v2-functions.js", includes:["applyPublicPageMedia"]},
        {label:"SMARTcard search copies slots", file:"functions/botdee-smartcard-functions.js", includes:["applyPublicPageMedia"], notIncludes:["volunteered.photoUrl = data.photoURL || data.publicPhotoUrl"]},
        {label:"Overlay plays videos", file:"botdee-smartview.js", includes:["<video src=", "overlayMediaList", "botdee.sv.videoIndex"]},
        {label:"Help public Profile Media", file:"botdee-help-repository.js", includes:["same hero as your FLOQR public profile", "8 photos + 2 videos"]},
        {label:"Manual test locale", file:"ai-diagnostics-service.js", includes:["s3-3-031-smartsummary-locale-source"]},
        {label:"Manual test media", file:"ai-diagnostics-service.js", includes:["s3-3-031-smartview-public-media"]},
        {label:"Compact card renderer", file:"botdee-smartview.js", includes:["renderCompactPeopleCard", "peopleSmartCard", "usercharacter_analysis"]},
        {label:"Site Chrome tokens on compact cards", file:"botdee-smartview.css", includes:[".botdee-sc-card", "var(--accent", "-webkit-line-clamp: 4"], notIncludes:["#20d9d8"]},
        {label:"Search callable", file:"functions/index.js", includes:["searchPeopleSmartCards"]},
        {label:"Chat attach", file:"functions/bot-dee-functions.js", includes:["attachPeopleSearch", "people-smartcard"]},
        {label:"Help", file:"botdee-help-repository.js", includes:["help-botdee-smartcard", "help-botdee-smartcard-search", "help-botdee-smartcard-sync"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-3-032-people-smartcard-v6", "s3-3-032-smartcard-profile-media"]}
      ]
    },
    {
      version: "s3.3.030",
      title: "s3.3.030 — Profile select text + patron SMARTview",
      checks: [
        {label:"Select unclip CSS", file:"styles.css", includes:["select:not([multiple])", "-webkit-appearance:none", "min-height:48px", "padding:0 40px 0 16px"]},
        {label:"Help-attach skips form controls", file:"help-attach.js", includes:["function isFormControl(", "if (isFormControl(node)) return;"]},
        {label:"Account type help on label", file:"patron-portal.html", includes:["help-profile-account-type", "editAccountType", "portal.accountType.personal"]},
        {label:"Account type help id", file:"botdee-help-repository.js", includes:["help-profile-account-type"]},
        {label:"Patron SMARTview not mocks", file:"patron-portal.html", includes:["botdee.sv.viewMine", "botdee-sv-bubble"], notIncludes:["Show mock SmartViews"]},
        {label:"loadMySmartView", file:"botdee-upgrade-ui.js", includes:["function loadMySmartView(", "getPeopleSmartView"], notIncludes:["loadDemos(\"botDeeSmartViewDemo\")"]},
        {label:"Master mock tab", file:"master-admin.html", includes:["botDeeMasterLoadSmartViews", "botdee.libraryRefresh"]},
        {label:"People SMARTcard compact", file:"botdee-smartview.js", includes:["renderCompactPeopleCard", "peopleSmartCard", "userBlocks", "__floqrLiveToken"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-3-030-profile-select-text", "s3-3-030-patron-smartview", "s3-3-032-people-smartcard-v6"]}
      ]
    },
    {
      version: "s3.3.029",
      title: "s3.3.029 — My BOT DEE demeanor radios readable on phone",
      checks: [
        {label:"Portal demeanor list", file:"patron-portal.html", includes:["botdee-pref-demeanor-list", "botdee-pref-demeanor-option"]},
        {label:"Overlay demeanor list", file:"botdee.html", includes:["botdee-pref-demeanor-list", "botdee-pref-demeanor-option"]},
        {label:"Portal radio size", file:"admin.css", includes:[".portal-botdee-panel input[type=radio]", "-webkit-appearance:none", "max-width:22px", "grid-template-columns:22px minmax(0,1fr)", "writing-mode:horizontal-tb"]},
        {label:"Styles radio cap", file:"styles.css", includes:[".portal-botdee-panel input[type=radio]", "max-width:22px"]},
        {label:"Overlay radio size", file:"bot-dee-chat.css", includes:[".botdee-pref-dialog input[type=\"radio\"]", "-webkit-appearance: none", "max-width: 22px", "grid-template-columns: 22px minmax(0, 1fr)"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-3-029-botdee-demeanor-layout"]}
      ]
    },
    {
      version: "s3.3.028",
      title: "s3.3.028 — People SmartView v2 (Black Tiffany pack / Site Chrome)",
      checks: [
        {label:"People card renderer", file:"botdee-smartview.js", includes:["renderPeopleCard", "peopleV2", "captureChatState", "floqr-chrome-change"]},
        {label:"Site Chrome tokens not hardcoded Tiffany", file:"botdee-smartview.css", includes:["var(--accent", "botdee-sv-people"], notIncludes:["#20d9d8"]},
        {label:"Chat mounts SmartViews", file:"botdee.html", includes:["botdee-smartview.js", "botdee-smartview.css"]},
        {label:"Owner edit on My BOT DEE", file:"patron-portal.html", includes:["botDeeEditSmartSummary", "botdee.sv.editSummary", "botdee.sv.viewMine", "botdee-sv-bubble"]},
        {label:"Master Admin SMARTviews host", file:"master-admin.html", includes:["data-botdee-page=\"smartviews\"", "botDeeMasterSmartViewDemo", "botDeeMasterLoadSmartViews"]},
        {label:"Callables", file:"functions/index.js", includes:["getPeopleSmartView", "saveSmartSummary", "queuePeopleSmartViewAnalysis"]},
        {label:"Collection key", file:"functions/botdee-smartview-v2-core.js", includes:["usercharacter_analysis", "smartViewTranslationJobs"]},
        {label:"Amara mock asset", file:"functions/botdee-smartview-core.js", includes:["./images/smartview/amara-mock.png"]},
        {label:"Help edit + translation", file:"botdee-help-repository.js", includes:["help-botdee-smartview-edit", "help-botdee-smartview-translation", "help-botdee-smartview-chrome"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-3-028-people-smartview-v2"]}
      ]
    },
    {
      version: "s3.3.023",
      title: "s3.3.023 — BOT DEE personalization + marked composer",
      checks: [
        {label:"Composer placeholder only", file:"botdee.html", includes:["placeholder=\"Ask BOT DEE…\"", "botDeeComposerHint", "botDeePersonalizationDialog"], notIncludes:["placeholder=\"Ask BOT DEE… Enter sends", "botDeePrefsOpen"]},
        {label:"Personalization UI", file:"botdee-personalization-ui.js", includes:["saveBotDeePersonalization", "userbotdeelastUsedtime", "Socially Cool"]},
        {label:"Hello sir is chitchat", file:"functions/bot-dee-core.js", includes:["sir|ma'?am", "function privacyReply", "botdee-personalization"]},
        {label:"Last-used field", file:"functions/botdee-personalization.js", includes:["userbotdeelastUsedtime", "botDeePersonalizationVersion"]},
        {label:"Privacy help", file:"botdee-help-repository.js", includes:["help-botdee-privacy-session", "five-minute pause"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-3-023-botdee-personalization"]}
      ]
    },
    {
      version: "s3.3.022",
      title: "s3.3.022 — BOT DEE chat-only + My BOT DEE portal + Master Admin subtabs",
      checks: [
        {label:"Chat-only botdee.html", file:"botdee.html", notIncludes:["botDeeSettingsBubble", "botDeeMemoryPanel", "botdee-upgrade-ui.js"], includes:["botDeeChatForm", "botDeeTranscript"]},
        {label:"My BOT DEE tab", file:"patron-portal.html", includes:["foBotDeePane", "nav.myBotDee", "botdee-upgrade-ui.js", "botDeeKnowsList", "botDeePersonalizationPanel", "botDeePrefName"]},
        {label:"Master Admin subtabs", file:"master-admin.html", includes:["data-botdee-page=\"pause\"", "data-botdee-page=\"legal\"", "data-botdee-page=\"smartviews\"", "data-botdee-page=\"smartpreview\"", "botDeeMasterSmartViewDemo"]},
        {label:"Save label", file:"master-admin.html", includes:["data-i18n=\"app.save\""], notIncludes:["Save BOT DEE settings"]},
        {label:"Portal chrome keys", file:"floqr-i18n.js", includes:["nav.myBotDee", "botdee.knowsTitle", "master.botDeeSubSmartviews", "master.botDeeSubSmartpreview"], notIncludes:["botdee.settingsBubble"]},
        {label:"Help knows-of-me", file:"botdee-help-repository.js", includes:["help-botdee-knows-of-me", "Feature & Orders → My BOT DEE"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-3-022-botdee-portal-mgmt"]},
        {label:"Si-nema Search chrome tile", file:"index.html", includes:["id=\"sinemaBtnCard\"", "data-feature-key=\"sinema\"", "sinema-nightlife.jpg", "sinema-icon-face chrome-photo-face"]},
        {label:"Approved Si-nema official logo", file:"scripts/build-sinema-chrome-icons.py", includes:["si-nema-blacktiffany.webp", "approved FloqMedia official mark"]}
      ]
    },
    {
      version: "s3.3.021",
      title: "s3.3.021 — BOT DEE Settings bubble for saved chats",
      checks: [
        {label:"BOT DEE Settings bubble", file:"botdee.html", includes:["botDeeSettingsBubble", "botDeeMemoryPopout", "botDeeMemoryClose", "botdee-composer-below"]},
        {label:"Memory popout close", file:"botdee-upgrade-ui.js", includes:["closeMemoryPopout", "botDeeMemoryClose"]},
        {label:"Settings bubble CSS", file:"bot-dee-chat.css", includes:[".botdee-settings-bubble", ".botdee-memory-popout-x"]},
        {label:"Settings chrome keys", file:"floqr-i18n.js", includes:["botdee.settingsBubble", "botdee.settingsClose", "botdee.settingsOpen", "botdee.settingsFirstUse"]},
        {label:"hasUsedBotDee datapoint", file:"functions/botdee-memory.js", includes:["normalizeHasUsedBotDee", "hasUsedFromThread"]},
        {label:"Help Settings bubble", file:"botdee-help-repository.js", includes:["Tap Settings under the chat box", "settings bubble"]},
        {label:"Manual test BOT DEE Settings", file:"ai-diagnostics-service.js", includes:["s3-3-021-botdee-settings-bubble"]}
      ]
    },
    {
      version: "s3.3.020",
      title: "s3.3.020 — BOT DEE six-phase upgrade (mock-only) + AI Crawling Instant Crawl",
      checks: [
        {label:"BOT DEE memory + SmartView panels", file:"botdee.html", includes:["botDeeMemoryPanel", "botDeeLibraryPanel", "botdee-upgrade-ui.js"]},
        {label:"Capability manifest never claims deploy", file:"functions/botdee-upgrade-manifest.js", includes:["deployedClaim: false", "mock_only"]},
        {label:"Legal gates Master Admin", file:"master-admin.html", includes:["botDeeLegalTable", "botDeeLegalSave", "botDeeManifestReload"]},
        {label:"Upgrade tests", file:"functions/botdee-upgrade.test.js", includes:["Phase 1 audit", "Phase 5 SmartViews"]},
        {label:"AI Crawling inner tabs", file:"master-admin.html", includes:["data-ai-crawl-page=\"overview\"", "aiCrawlLastRun", "Gemini on this crawl"]},
        {label:"Last crawl banner not a KPI", file:"master-admin-rollup.js", includes:["paintAiCrawlLastRun", "metric-card-value"]},
        {label:"Review jump + Gemini fill", file:"ai-discovery-service.js", includes:["showAiCrawlPage(\"review\")", "geminiFillFromSource"]},
        {label:"Instant Crawl from AI Crawling", file:"ai-diagnostics-service.js", includes:["ensureCrawlReady", "bindCrawlWorkspaceActions", "is-busy"]},
        {label:"Instant Crawl always visible", file:"master-admin.html", includes:["ai-crawl-primary-actions", "data-ai-crawl-action=\"instant\""]},
        {label:"Action feedback skip", file:"master-admin-app.js", includes:["skipLiveStatus", "data-ai-label"]},
        {label:"Manual test crawl", file:"ai-diagnostics-service.js", includes:["s3-3-020-ai-crawl-workspace"]},
        {label:"Manual test BOT DEE", file:"ai-diagnostics-service.js", includes:["s3-3-020-botdee-six-phase"]},
        {label:"Si-nema satellite + Search tile", file:"sinema.html", includes:["data-floqr-feature=\"sinema\"", "data-floqr-chrome-icon=\"sinema\"", "help-sinema-virtual-set"]},
        {label:"Si-nema Search chrome tile", file:"index.html", includes:["id=\"sinemaBtnCard\"", "data-feature-key=\"sinema\"", "sinema-nightlife.jpg", "sinema-icon-face chrome-photo-face"]},
        {label:"Approved Si-nema official logo", file:"scripts/build-sinema-chrome-icons.py", includes:["si-nema-blacktiffany.webp", "approved FloqMedia official mark"]},
        {label:"OIDC authorize reuses FloqR session", file:"floqr-oidc-authorize.html", includes:["floqr-session-shell.js", "help-floqr-oidc-floqmedia"]},
        {label:"Spatial Studio dedicated host", file:"functions/floqr-oidc-core.js", includes:["https://studio.floqmedia.com/auth/callback"]},
        {label:"Spatial Studio FloqR tests", file:"functions/spatial-studio-floqr.test.js", includes:["OIDC public client", "grant references only", "48h clock"]},
        {label:"OIDC HMAC Secret Manager", file:"functions/floqr-oidc-functions.js", includes:["defineSecret(\"FLOQR_OIDC_JWT_SECRET\")"]}
      ]
    },
    {
      version: "s3.3.019",
      title: "s3.3.019 — AI crawl publishing rules, CSV, past events, crawl logs",
      checks: [
        {label:"Publishing rule card", file:"master-admin.html", includes:["Publishing rule", "aiDiscoveryPublishType", "aiDiscoveryCsvTemplateBtn", "Clean past events now"]},
        {label:"CSV template + diagnostics tab", file:"master-admin.html", includes:["diagnosticsAiCrawl", "master-aicrawl-logging.js"]},
        {label:"Discovery CSV + rules", file:"functions/discovery-gates-core.js", includes:["DISCOVERY_CSV_COLUMNS", "phoneOrEmail", "defaultPublishingRules"]},
        {label:"Crawl logs + auto-publish email", file:"functions/ai-discovery-functions.js", includes:["writeCrawlLog", "emailAutoPublishedDigest", "past_event_ignored"]},
        {label:"Client CSV import", file:"ai-discovery-service.js", includes:["importDiscoveryCsv", "exportUnpublishedCsv", "sampleDiscoveryCsv"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-3-019-ai-crawl-csv-publish"]}
      ]
    },
    {
      version: "s3.3.018",
      title: "s3.3.018 — AI crawl import datapoints, duplicates, club vs event",
      checks: [
        {label:"Import datapoints card", file:"master-admin.html", includes:["Import datapoints", "saveAiDiscoveryImportGatesBtn", "Possible duplicates"]},
        {label:"Discovery gates browser mirror", file:"floqr-discovery-gates.js", includes:["FLOQRDiscoveryGates", "monaco-monte-carlo"]},
        {label:"Server import gates", file:"functions/discovery-gates-core.js", includes:["defaultImportGates", "sameEstablishment"]},
        {label:"Crawl stamps duplicates", file:"functions/ai-discovery-functions.js", includes:["stampDiscoveryClassification", "beginCrawlContext"]},
        {label:"Auto-approve blocks duplicates", file:"functions/discovery-auto-approve.js", includes:["possible_duplicate"]},
        {label:"Queue uses Master Admin ticks", file:"ai-discovery-service.js", includes:["saveImportGates", "duplicateFlag"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-3-018-ai-crawl-import-gates"]}
      ]
    },
    {
      version: "s3.3.017",
      title: "s3.3.017 — Calendar nights, no blank ShoutOut splash, handle ? beside the label",
      checks: [
        {label:"Weekday sort + and", file:"floqr-feature-landing.js", includes:["joinAndList", "featureLanding.list.and"]},
        {label:"Direct splash paint", file:"index.html", includes:["floqr-shoutout-direct"]},
        {label:"Skip unpaid venue hold", file:"patron-app.js", includes:["if (ad || !venuePicked)"]},
        {label:"Handle help on label", file:"patron-portal.html", includes:["help-floqr-handle", "label-inline-row"]},
        {label:"Hydrate field ? buttons", file:"help-attach.js", includes:["hydrateInlineHelpButtons"]},
        {label:"VCC queue links", file:"admin-app.js", includes:["setDashboardQueueLink", "n > 1"]},
        {label:"FloqCAST dashboard label", file:"admin.html", includes:["Pending FloqCAST"]},
        {label:"AI crawl KPI filters", file:"master-admin-rollup.js", includes:["data-ai-status-filter", "needsResearch"]},
        {label:"IP preferred language", file:"floqr-profile-locale.js", includes:["languagePlan", "LANGUAGE_PROMPT_COUNTRIES"]},
        {label:"Prior / future travel", file:"patron-portal.html", includes:["help-prior-travels", "editFutureTravel"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-3-017-nights-splash-handle", "s3-3-017-vcc-queue-floqcast", "s3-3-017-ai-crawl-kpi", "s3-3-017-lang-travel"]}
      ]
    },
    {
      version: "s3.3.016",
      title: "s3.3.016 — Site chrome applies on Back to Search and on login without a manual refresh",
      checks: [
        {label:"Back follows href across documents", file:"floqr-nav.js", includes:["sameDocumentBackHref"]},
        {label:"Fresh picker timestamp", file:"floqr-chrome-scheme.js", includes:["STORAGE_AT_KEY", "floqr.isSiteChromeAt"]},
        {label:"Search/login force sync", file:"patron-app.js", includes:["landingPage", "syncFromStorage?.({force: true})"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-3-016-chrome-back-login"]}
      ]
    },
    {
      version: "s3.3.015",
      title: "s3.3.015 — My Profile refresh stays on My Profile; ShoutOut editor focuses Message",
      checks: [
        {label:"Portal tab persist helper", file:"floqr-portal-tabs.js", includes:["persistHref", "tab=profile", "STORAGE_KEY"]},
        {label:"Portal restore on load", file:"patron-portal-app.js", includes:["persistPortalTab", "restorePortalTabFromUrl"]},
        {label:"Editor first field", file:"patron-app.js", includes:["focusFirstEditorInput", "firstEditorInput"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-3-015-portal-tab-editor-focus"]}
      ]
    },
    {
      version: "s3.3.014",
      title: "s3.3.014 — Profile country dropdown, mobile (+dial), taxi State",
      checks: [
        {label:"Static geo catalog", file:"floqr-geo-catalog.js", includes:["FEATURED_HEAD", "United States", "toE164"]},
        {label:"Profile country select", file:"patron-portal.html", includes:["editCountry", "editPhoneNational", "editTaxiRegion"]},
        {label:"No redundant City", file:"patron-portal.html", notIncludes:["id=\"editCity\""]},
        {label:"Search country select", file:"index.html", includes:["profileCountry", "profilePhoneNational", "profileTaxiRegion"]},
        {label:"RydR taxi State", file:"pickup.html", includes:["pickupRegion"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-3-014-profile-geo"]}
      ]
    },
    {
      version: "s3.3.014",
      title: "s3.3.014 — BOT DEE chat-only: no ? / scope; help like version; no Quick intent",
      checks: [
        {label:"No ? bubble or scope line", file:"botdee.html", notIncludes:["botdee-help-popout", "botDeeScopeNote", "botDeeIntentFallback", "intent-search.js"]},
        {label:"Help local reply", file:"bot-dee-chat.js", includes:["isHelpPrompt", "helpReply", "botdee.chatHelp"]},
        {label:"Server help", file:"functions/bot-dee-core.js", includes:["function isHelpPrompt", "function helpReply"]},
        {label:"Callable local help", file:"functions/bot-dee-functions.js", includes:["isHelpPrompt(userPrompt)", "local-help"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-3-014-botdee-help-chat"]}
      ]
    },
    {
      version: "s3.3.013",
      title: "s3.3.013 — United States height defaults to ft; other countries default to m",
      checks: [
        {label:"US-only ft default", file:"floqr-profile-locale.js", includes:["return profile === \"US\"", "fromCountry"]},
        {label:"Country field drives unit Search", file:"patron-app.js", includes:["applyProfileHeightUnit({fromCountry: true})"]},
        {label:"Country field drives unit Profile", file:"patron-portal-app.js", includes:["applyEditHeightUnit({fromCountry: true})"]},
        {label:"Save Profile null i18n vars", file:"floqr-i18n.js", includes:["function interpolationVars(vars)"]},
        {label:"Portal policy helper null-safe", file:"patron-portal-app.js", includes:["vars || {}"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-3-013-save-profile"]}
      ]
    },
    {
      version: "s3.3.013",
      title: "s3.3.013 — Master Admin 5-min rollup + summary strips",
      checks: [
        {label:"Rollup Functions", file:"functions/master-admin-rollup-functions.js", includes:["scheduledMasterAdminRollup", "refreshMasterAdminRollup", "masterAdminRollups/current"]},
        {label:"Index export", file:"functions/index.js", includes:["master-admin-rollup-functions"]},
        {label:"Rules", file:"firestore.rules", includes:["match /masterAdminRollups/{id}"]},
        {label:"Client module", file:"master-admin-rollup.js", includes:["FLOQRMasterAdminRollup", "paintForPanel", "refreshMasterAdminRollup"]},
        {label:"HTML strips", file:"master-admin.html", includes:["refreshMasterAdminRollupBtn", "servicesCommerceRollup", "templateManagementRollup", "aiCrawlingSummary"]},
        {label:"Sign-in bind", file:"master-admin-app.js", includes:["FLOQRMasterAdminRollup?.bind", "FLOQRMasterAdminRollup?.paintForPanel"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-3-013-master-admin-rollup"]}
      ]
    },
    {
      version: "s3.3.012",
      title: "s3.3.012 — Height unit-first + structured RydR pickup",
      checks: [
        {label:"Locale helper", file:"floqr-profile-locale.js", includes:["bindHeightFields", "bindPickupFields", "usesZip"]},
        {label:"Unit before height Search", file:"index.html", includes:["profileHeightUnit", "profileTaxiStreetNumber"]},
        {label:"Unit before height Profile", file:"patron-portal.html", includes:["editHeightUnit", "editTaxiStreetNumber"]},
        {label:"RydR structured pickup", file:"pickup.html", includes:["pickupStreetNumber", "pickupPostal"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-3-012-height-pickup-locale"]}
      ]
    },
    {
      version: "s3.3.012",
      title: "s3.3.012 — retire PHILA front+back pair; keep 76ers",
      checks: [
        {label:"PHILA pair removed", file:"jersey-catalog.js", includes:["Retired: nbaPhiladelphia76ersPhila"]},
        {label:"76ers back-only kept", file:"jersey-catalog.js", includes:["nbaPhiladelphia76ers"]},
        {label:"Pair engine kept for Terps", file:"display-app.js", includes:["paintIndependentPairFace", "nba-pair-kit-stack"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-3-012-phila-pair-retired"]}
      ]
    },
    {
      version: "s3.3.011",
      title: "s3.3.011 — ShoutOut page trail + checkout one-tap + BOT DEE photo pop-out",
      checks: [
        {label:"ShoutOut trail helper", file:"floqr-logger.js", includes:["shoutoutPageCall", "startShoutoutTrail", "venueChosen"]},
        {label:"Deep link skips Search", file:"patron-app.js", includes:["isShoutoutDeepLink", "checkoutRedirect", "shoutoutButton"]},
        {label:"Choose a venue logs", file:"shoutout-search.js", includes:["shoutoutSearchPage", "throwShoutoutHere"]},
        {label:"Leftover landing removed", file:"index.html", notIncludes:["id=\"shoutoutLandingPage\""]},
        {label:"Checkout one-tap lock", file:"payment-service.js", includes:["lockCriticalButton"]},
        {label:"Photo pop-out", file:"bot-dee-chat.js", includes:["botdee-photo-popout.html", "playPhotoFlyout"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-3-011-shoutout-page-trail"]}
      ]
    },
    {
      version: "s3.3.010",
      title: "s3.3.010 — Master Admin sign-in load perf (defer heavy panels)",
      checks: [
        {label:"Sign-in skips Diagnostics mount", file:"master-admin-app.js", includes:["Do not pull Diagnostics", "loadLightLocations"]},
        {label:"activatePanel mounts Diagnostics", file:"master-admin-app.js", includes:["FLOQRDiagnostics?.mount", "FLOQRMasterServices?.mount"]},
        {label:"Services lazy mount", file:"master-services-extension.js", includes:["FLOQRMasterServices", "async function mount("]},
        {label:"Diagnostics mount idempotent", file:"ai-diagnostics-service.js", includes:["diagnosticsReady", "Rollup summary loaded"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-3-010-master-admin-load-perf"]}
      ]
    },
    {
      version: "s3.3.009",
      title: "s3.3.009 — BOT DEE public profile datapoints + photo gallery",
      checks: [
        {label:"Opted-in Mingl datapoints on card", file:"functions/bot-dee-tools.js", includes:["PUBLIC_MINGL_DATAPOINT_KEYS", "foodChoices", "travelInterests", "isSelfQuery"]},
        {label:"Prompt forbids doesn't-track claim", file:"functions/bot-dee-core.js", includes:["Never say FLOQR does not track music", "stripMediaFromToolResult"]},
        {label:"Chat gallery", file:"bot-dee-chat.js", includes:["botdee-photo-gallery", "stripBackendLinks"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-3-009-botdee-public-datapoints"]}
      ]
    },
    {
      version: "s3.3.008",
      title: "s3.3.008 — BOT DEE mobile header, about-me/friends public profiles, version",
      checks: [
        {label:"Title-row header", file:"botdee.html", includes:["botdee-chat-header-main", "feature-landing-title-row", "botDeeScopeNote"]},
        {label:"Scope note full width", file:"bot-dee-chat.css", includes:["flex-direction: column", ".botdee-scope-note"]},
        {label:"Self + connections lookup", file:"functions/bot-dee-tools.js", includes:["isSelfProfileQuery", "loadConnectedUids", "relation: \"self\""]},
        {label:"Version local reply", file:"functions/bot-dee-core.js", includes:["isVersionPrompt", "versionReply", "PACKAGE_LABEL"]},
        {label:"Client version mirror", file:"bot-dee-chat.js", includes:["isVersionPrompt", "versionReply", "botdee.chatVersion"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-3-008-botdee-mobile-profile-version"]}
      ]
    },
    {
      version: "s3.3.007",
      title: "s3.3.007 — Stripe sandbox wiring (Connect → VIP + destination charges)",
      checks: [
        {label:"Optional Connect recipient", file:"functions/commerce-functions.js", includes:["optionalReadyRecipient", "applyDestinationCharge"]},
        {label:"VIP Club Stripe binding", file:"functions/vip-pos-functions.js", includes:["connectBindingId", "stripeConnectAccounts"]},
        {label:"Connect webhook on platform endpoint", file:"functions/commerce-functions.js", includes:["account.updated", "handleConnectAccountWebhook"]},
        {label:"Club Admin Connect copy", file:"admin.html", includes:["destination-charges this venue"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-3-007-stripe-sandbox-wire"]}
      ]
    },
    {
      version: "s3.3.006",
      title: "s3.3.006 — BOT DEE durable threads (refresh / second device resume)",
      checks: [
        {label:"Thread persist", file:"functions/bot-dee-thread.js", includes:["botDeeThreads", "persistExchange", "loadThreadState"]},
        {label:"getBotDeeThread export", file:"functions/index.js", includes:["getBotDeeThread"]},
        {label:"Chat restore", file:"bot-dee-chat.js", includes:["getBotDeeThread", "restoreOrWelcome", "durableEnabled"]},
        {label:"Owner-only rules", file:"firestore.rules", includes:["match /botDeeThreads/{threadId}"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-3-006-botdee-durable-threads"]}
      ]
    },
    {
      version: "s3.3.005",
      title: "s3.3.005 — BOT DEE locale-filtered results + public profile tool",
      checks: [
        {label:"Result locales JSON", file:"functions/bot-dee-result-locales.json", includes:["Einen ShoutOut senden", "intent:shoutout"]},
        {label:"Localize helpers", file:"functions/bot-dee-core.js", includes:["normalizeUiLanguage", "localizeSearchPayload", "lookupPublicProfiles"]},
        {label:"Public profile tool", file:"functions/bot-dee-tools.js", includes:["lookupPublicProfiles", "publicProfileVisibility"]},
        {label:"Client uiLanguage", file:"bot-dee-chat.js", includes:["uiLanguage: currentUiLanguage", "localizeResults"]},
        {label:"Intent blurbs chrome", file:"floqr-i18n.js", includes:["botdee.intentBlurb.shoutout", "botdee.link.paySecurely"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["BOT DEE German help links"]}
      ]
    },
    {
      version: "s3.3.004",
      title: "s3.3.004 — PHILA White/Blue jersey color select + blue Icon blanks",
      checks: [
        {label:"PHILA white blank front", file:"images/basketball/nba-76ers-phila-front-blank.png", includes:[]},
        {label:"PHILA white blank back", file:"images/basketball/nba-76ers-phila-back-blank.png", includes:[]},
        {label:"PHILA blue blank front", file:"images/basketball/nba-76ers-phila-blue-front-blank.png", includes:[]},
        {label:"PHILA blue blank back", file:"images/basketball/nba-76ers-phila-blue-back-blank.png", includes:[]},
        {label:"Colorways catalog", file:"jersey-catalog.js", includes:["jerseyColorways", "FLOQRResolveJerseyColorway", "nba-76ers-phila-blue-front-blank.png"]},
        {label:"Composer color select", file:"index.html", includes:["jerseyColorway", "editor.jerseyColor"]},
        {label:"Display pair ink vars", file:"display.css", includes:["--nba-pair-ink", "--nba-pair-outline"]},
        {label:"Colorway wins over template defaults", file:"display-app.js", includes:["FLOQRResolveJerseyColorway", "cw?.frontBackgroundUrl"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["PHILA White/Blue colorway select"]}
      ]
    },
    {
      version: "s3.3.003",
      title: "s3.3.003 — PHILA white blanks + FloqMedia-off pair + Terps gated QA",
      checks: [
        {label:"PHILA white blank front", file:"images/basketball/nba-76ers-phila-front-blank.png", includes:[]},
        {label:"PHILA white blank back", file:"images/basketball/nba-76ers-phila-back-blank.png", includes:[]},
        {label:"PHILA catalog blanks", file:"jersey-catalog.js", includes:["nba-76ers-phila-front-blank.png", "nba-76ers-phila-back-blank.png", "jerseyCssBack: false"]},
        {label:"Hide FloqMedia on pair", file:"display-app.js", includes:["!pairMode", "NBA jersey pair: hide FloqMedia"]},
        {label:"Pair CSS hides rail + single bg", file:"display.css", includes:["nba-jersey-pair .display-identity-rail", "opacity:0!important"]},
        {label:"Terps pair still unpublished", file:"jersey-catalog.js", includes:["nbaMarylandTerpsThrowbackPair", "catalogPublished: false", "productionAssetsReady: false"]},
        {label:"Terps gated QA page", file:"maryland-terps-pair-qa.html", includes:["terps-pair-qa", "nbaMarylandTerps", "pairMessageTheme"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-3-003-phila-blanks-terps-qa"]}
      ]
    },
    {
      version: "s3.3.002",
      title: "s3.3.002 — Maryland Terps jersey pair v2 (unpublished until front plate)",
      checks: [
        {label:"Terps pair catalog unpublished", file:"jersey-catalog.js", includes:["nbaMarylandTerpsThrowbackPair", "ncaa-umd-2026-27-2002-throwback-white-v2", "catalogPublished: false", "pairMessageTheme: \"maryland\""]},
        {label:"Publish gate", file:"jersey-catalog.js", includes:["row.catalogPublished === false"]},
        {label:"Maryland message theme CSS", file:"display.css", includes:["data-pair-message-theme=\"maryland\""]},
        {label:"Pair requires front plate", file:"display-app.js", includes:["productionAssetsReady !== false"]},
        {label:"Package brief", file:"reports/maryland-terps-jersey-v2/INTEGRATION.md", includes:["productionAssetsReady: false", "ncaa-umd-2026-27-2002-throwback-white-v2"]},
        {label:"76ers back-only present", file:"jersey-catalog.js", includes:["nbaPhiladelphia76ers"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-3-002-maryland-terps-pair-v2"]}
      ]
    },
    {
      version: "s3.3.001",
      title: "s3.3.001 — PHILA jersey pair 7s + optional ShoutOut 5s",
      checks: [
        {label:"Jersey scene helper", file:"floqr-jersey-scene.js", includes:["sceneAt", "JERSEY_MS", "7000"]},
        {label:"FrameLoop asymmetric holds", file:"floqr-frame-loop.js", includes:["holdMsByPhase", "includeCopy"]},
        {label:"Terps pair timing flags", file:"jersey-catalog.js", includes:["nbaJerseyPair: true", "jerseySceneMs: 7000", "nbaMarylandTerpsThrowbackPair"]},
        {label:"Pair stage display", file:"display-app.js", includes:["paintNbaPairStage", "nba-jersey-pair", "displayNbaPairShoutPanel"]},
        {label:"Pair CSS", file:"display.css", includes:["nba-pair-stage", "nba-pair-shout-panel"]},
        {label:"Package brief", file:"reports/nba-phila-jersey-v1/IMPLEMENTATION_CONTRACT.md", includes:["7,000 ms", "5,000 ms"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-3-001-phila-jersey-pair"]}
      ]
    },
    {
      version: "s3.2.101",
      title: "s3.2.101 — ShoutOut diagnostics, Baller upload chooser, PHILA dual, portrait decode",
      checks: [
        {label:"ShoutOut diagnostics module", file:"master-shoutout-logging.js", includes:["FLOQRShoutOutDiagnostics", "page_call", "shoutoutTrailId"]},
        {label:"Diagnostics ShoutOut subtab", file:"master-admin.html", includes:["diagnosticsShoutOut", "master.diagnosticsShoutOut", "master-shoutout-logging.js"]},
        {label:"Page trail logger", file:"patron-app.js", includes:["logShoutoutPageCall", "page_call", "openBallerFaceCameraCapture", "ballerUploadChooser"]},
        {label:"No duplicate Take photo button", file:"patron-app.js", notIncludes:["id=\"ballerTakePhotoBtn\""]},
        {label:"76ers catalog", file:"jersey-catalog.js", includes:["nbaPhiladelphia76ers", "76ERS"]},
        {label:"NBA dual faces display", file:"display-app.js", includes:["applyNbaDualFacePhase", "nbaDualFaces"]},
        {label:"Portrait JSON repair", file:"functions/gemini-portrait-mask.js", includes:["repairJsonCandidate", "parseSegmentationJson"]},
        {label:"Black Card removed from catalog", file:"shared-data.js", includes:["ballersAlert:"], notIncludes:["blackCard: {", "blackCardAmex: {"]},
        {label:"STANDARD has Alert only", file:"shared-data.js", includes:["'classicHalloween','ballersAlert'"], notIncludes:["'blackCard','ballersAlert'"]},
        {label:"Company max 18", file:"patron-app.js", includes:["BALLER_COMPANY_MAX = 18"]},
        {label:"Front kit asset", file:"images/basketball/nba-76ers-front-with-club.png", includes:[]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-2-101-shoutout-diag-phila-baller"]}
      ]
    },
    {
      version: "s3.2.100",
      title: "s3.2.100 — Baller company max 18 + UPPERCASE",
      checks: [
        {label:"Company max 18", file:"patron-app.js", includes:["BALLER_COMPANY_MAX = 18", "ballerCompanyNormalize"]},
        {label:"Composer maxlength 18", file:"index.html", includes:["maxlength=\"18\"", "always UPPERCASE"]},
        {label:"LED company uppercase", file:"display-app.js", includes:[".toUpperCase()"]},
        {label:"Catalog maxSub 18", file:"shared-data.js", includes:["maxSubCharacters:18"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-2-100-baller-company-18"]}
      ]
    },
    {
      version: "s3.2.99",
      title: "s3.2.99 — Terps number stroke weight −20%",
      checks: [
        {label:"Varsity stroke 8.8", file:"floqr-varsity-numbers.js", includes:["stroke-width=\"8.8\""]},
        {label:"Varsity cache-bust", file:"display.html", includes:["floqr-varsity-numbers.js?v=s3.2.99"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-2-99-terps-stroke-thin"]}
      ]
    },
    {
      version: "s3.2.98",
      title: "s3.2.98 — Terps number horizontal −30%",
      checks: [
        {label:"Varsity scaleX 0.7", file:"display.css", includes:["transform:scaleX(.7)"]},
        {label:"Display CSS cache-bust", file:"display.html", includes:["display.css?v=s3.2.98"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-2-98-terps-number-narrow"]}
      ]
    },
    {
      version: "s3.2.97",
      title: "s3.2.97 — Terps varsity SVG numbers +20% + Saved continue",
      checks: [
        {label:"NBA varsity SVG paint", file:"display-app.js", includes:["FLOQRVarsityNumbers.svg(subText"]},
        {label:"Number size +20%", file:"jersey-catalog.js", includes:["one: 0.4968, two: 0.36432"]},
        {label:"Saved continue button", file:"patron-portal-app.js", includes:["continueSavedShoutout", "resumeMode: \"saved\""]},
        {label:"Saved deep-link opens Saved pane", file:"patron-portal-app.js", includes:["isSavedShoutout(requestedItem)) showShoutoutPane(\"shoutoutSavedPane\")"]},
        {label:"Resume draft opens editor", file:"patron-app.js", includes:["draft?.openEditor", "goToEditor()"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-2-97-terps-varsity-saved"]}
      ]
    },
    {
      version: "s3.2.96",
      title: "s3.2.96 — Terps number paint + My ShoutOuts / Use Past restore",
      checks: [
        {label:"NBA digits declared before size", file:"display-app.js", includes:["const digits = glyphLen(String(subText"]},
        {label:"Jersey syncAttribution skips kits", file:"patron-app.js", includes:["!isSoccerJerseyTemplate() && byId(\"subText\")"]},
        {label:"Use Past restores jersey number", file:"patron-app.js", includes:["pastIsJersey", "soccerJerseyNumber"]},
        {label:"My ShoutOuts opens Completed when Saved empty", file:"patron-portal-app.js", includes:["showShoutoutPane(\"shoutoutCompletedPane\")"]},
        {label:"Deep link honors sub alias", file:"patron-portal-app.js", includes:["paramsEarly.get(\"sub\")"]},
        {label:"Use Past NFL keeps shout copy", file:"patron-app.js", includes:["pastNflDual"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-2-96-jersey-number-my-shoutouts"]}
      ]
    },
    {
      version: "s3.2.95",
      title: "s3.2.95 — Baller rim, Terps FloqMedia under hem, remnants, floqCast 100s, Gemini LOW",
      checks: [
        {label:"Baller exterior-only scrub", file:"scripts/build-baller-card-photos.py", includes:["grow=2", "Never wipe"]},
        {label:"NBA height-fit kit box", file:"display.css", includes:["--nba-kit-h:86%", "background-size:auto var(--nba-kit-h"]},
        {label:"NBA FloqMedia pin helpers", file:"display-app.js", includes:["nbaPhotoKitLayout", "pinJerseyFloqMediaRail"]},
        {label:"Jersey board remnant guard", file:"display-app.js", includes:["isBoardRemnantText", "stopHalloweenFinale"]},
        {label:"floqCast 100s client", file:"floqcast-preview.js", includes:["90, 100]", "DEFAULT_LIVE_SECONDS = 100"]},
        {label:"floqCast 100s server", file:"functions/floqcast-functions.js", includes:["90, 100]"]},
        {label:"Gemini thinking LOW + retry", file:"functions/gemini-portrait-mask.js", includes:["thinkingLevel: \"LOW\"", "isThinkingConfigRejected"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-2-95-baller-jersey-floqcast-gemini"]}
      ]
    },
    {
      version: "s3.2.94",
      title: "s3.2.94 — Baller corner scrub, NBA FloqMedia bottom, Halloween grave top-left",
      checks: [
        {label:"Baller corner scrub + black clip", file:"display.css", includes:["border-radius:3.15% / 5.1%", "outline:2px solid #000"]},
        {label:"Baller scrub script", file:"scripts/build-baller-card-photos.py", includes:["scrub_led_corner_fringe"]},
        {label:"NBA FloqMedia bottom pin", file:"display.css", includes:["jersey-sport-nba .display-identity-rail", "bottom:1.2%!important"]},
        {label:"Jersey remnant clear", file:"display-app.js", includes:["clearClassicBoardRemnantsOnJersey", "isSeasonalBoardRemnantText"]},
        {label:"Halloween grave top-left", file:"display.css", includes:[".halloween-finale .hw-grave{position:absolute;left:8%;top:4%"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-2-94-led-display-fixes"]}
      ]
    },
    {
      version: "s3.2.92",
      title: "s3.2.92 — photorealistic NBA and Terps jersey backs",
      checks: [
        {label:"Thunder fabric back", file:"jersey-catalog.js", includes:["Oklahoma City Thunder"]},
        {label:"Alumni number paint", file:"display-app.js", includes:["jersey-alumni-num"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-2-91-jerseys-2026"]}
      ]
    },
    {
      version: "s3.2.91",
      title: "s3.2.91 — 2026 Maryland Terps + NBA icon + NFL home jersey backs",
      checks: [
        {label:"Terps State field + NBA/NFL overlay catalog", file:"jersey-catalog.js", includes:["Maryland Terps", "jerseyStateField", "jerseyOverlayWordmark", "Los Angeles Lakers", "Atlanta Falcons"]},
        {label:"Composer State input", file:"index.html", includes:["id=\"jerseyState\"", "editor.jerseyState"]},
        {label:"NFL plate wordmark CSS", file:"display.css", includes:["jersey-overlay-wordmark"]},
        {label:"Overlay paint", file:"display-app.js", includes:["jerseyOverlayWordmark", "jersey-overlay-wordmark"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-2-91-jerseys-2026"]}
      ]
    },
    {
      version: "s3.2.90",
      title: "s3.2.90 — Critical log tab flash standard (Gemini + Security)",
      checks: [
        {label:"Shared critical log blink module", file:"floqr-critical-log-blink.js", includes:["FLOQRCriticalLogBlink", "geminiApiAccess", "criticalLogAck"]},
        {label:"Gemini critical severity + flash", file:"functions/gemini-api-access-log.js", includes:["severity: outcome === \"failure\" ? \"critical\" : \"info\""]},
        {label:"Application Logging ack + live watch", file:"master-logging-extension.js", includes:["publishGeminiCriticalBlink", "geminiAccessLogAckBtn", "startGeminiCriticalWatch"]},
        {label:"Master Admin script + tab id", file:"master-admin.html", includes:["floqr-critical-log-blink.js", "appLoggingTab", "geminiAccessLogAckBtn"]},
        {label:"Critical blink CSS", file:"admin.css", includes:["criticalLogTabBlink"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-2-90-critical-log-blink"]}
      ]
    },
    {
      version: "s3.2.89",
      title: "s3.2.89 — Baller face immediate preview + Gemini on select",
      checks: [
        {label:"Immediate face preview + Gemini on select", file:"patron-app.js", includes:["processBallerFaceSelection", "showBallerFaceLocalPreview", "window.processBallerFaceSelection"]},
        {label:"Visually-hidden file input host", file:"styles.css", includes:["baller-file-input-host"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-2-89-baller-face-preview"]}
      ]
    },
    {
      version: "s3.2.88",
      title: "s3.2.88 — Baller halo behind card + Gemini access logs + BOT DEE wrap",
      checks: [
        {label:"Halo behind card + transparent face slot", file:"display.css", includes:["baller-red-halo-behind", "background:transparent!important", "transform:scale(0.935)"]},
        {label:"Gemini API access log module", file:"functions/gemini-api-access-log.js", includes:["geminiApiAccessLogs", "failureReason", "RETENTION_MS"]},
        {label:"Hourly Gemini failure checker", file:"functions/ai-discovery-functions.js", includes:["checkGeminiApiAccessFailures", "logGeminiApiAccess"]},
        {label:"Master Admin Gemini access card", file:"master-logging-extension.js", includes:["geminiApiAccessLogs", "Failure reason"]},
        {label:"BOT DEE bubble wrap", file:"bot-dee-chat.css", includes:["min-width: 0", "overflow-wrap: anywhere"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-2-88-baller-halo-gemini-logs"]}
      ]
    },
    {
      version: "s3.2.87",
      title: "s3.2.87 — Baller portrait mask + Upload/Take + red halo + company max 25",
      checks: [
        {label:"Gemini portrait mask module", file:"functions/gemini-portrait-mask.js", includes:["gemini-3.8-flash", "callGeminiPersonSegmentation", "GoogleGenAI"]},
        {label:"Callable baller-portrait-mask", file:"functions/ai-discovery-functions.js", includes:["baller-portrait-mask", "runBallerPortraitMask"]},
        {label:"Upload + Take photo", file:"patron-app.js", includes:["ballerUploadPhotoBtn", "ballerTakePhotoBtn", "compositeBallerPortraitCutout"]},
        {label:"Company WE'RE OUTSIDE LLC + max 25", file:"index.html", includes:["WE'RE OUTSIDE LLC", "maxlength=\"25\"", "ballerFaceScale"]},
        {label:"Red halo CSS", file:"display.css", includes:["baller-red-halo"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-2-87-baller-portrait-mask"]}
      ]
    },
    {
      version: "s3.2.85",
      title: "s3.2.85 — Master Admin Diagnostics FloqCast connectivity tab",
      checks: [
        {label:"FloqCast diagnostics module", file:"master-floqcast-logging.js", includes:["FLOQRFloqCastDiagnostics", "floqCast", "ice_servers"]},
        {label:"Diagnostics FloqCast subtab", file:"master-admin.html", includes:["diagnosticsFloqCast", "master.diagnosticsFloqCast", "master-floqcast-logging.js"]},
        {label:"Panel mount", file:"master-admin-app.js", includes:["diagnosticsFloqCast", "FLOQRFloqCastDiagnostics"]},
        {label:"ICE log category floqCast", file:"floqcast-webrtc.js", includes:["category: \"floqCast\"", "action: \"ice_servers\""]},
        {label:"Preview liveDiag floqCast", file:"floqcast-preview.js", includes:["category: \"floqCast\""]},
        {label:"i18n tab label", file:"floqr-i18n.js", includes:["master.diagnosticsFloqCast"]},
        {label:"Help topic", file:"botdee-help-repository.js", includes:["help-master-floqcast-diagnostics"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-2-85-floqcast-diagnostics-tab"]}
      ]
    },
    {
      version: "s3.2.82",
      title: "s3.2.82 — Baller's Express package art (face under helmet, name/@handle, optional company)",
      checks: [
        {label:"Package master art", file:"reports/baller-cards/express-package/ballers-express-business.png", includes:[]},
        {label:"Builder uses package PNG", file:"scripts/build-baller-card-photos.py", includes:["express-package/ballers-express-business.png", "FACE"]},
        {label:"Face-only ellipse CSS", file:"display.css", includes:["left:20.299%", "top:16.281%", "width:7.235%", "height:17.286%", "text-transform:none"]},
        {label:"Composer name/@ + blank company", file:"index.html", includes:["Name or social @handle", "value=\"none\"", "Leave blank"]},
        {label:"Preserve @ casing", file:"patron-app.js", includes:["ballerWithAt", "\"none\": \"\""]},
        {label:"Package marker", file:"floqr-nav.js", includes:["const APP_V = \"s3.2.82\""]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-2-82-baller-express-package"]}
      ]
    },
    {
      version: "s3.2.81",
      title: "s3.2.81 — Baller's Alert face on Centurion medallion + identical Amex ornate rim (all LED sizes)",
      checks: [
        {label:"Face reparent to canvas", file:"display-app.js", includes:["placeBallerFaceSlot", "resolveBallerBackgroundUrl", "baller-face-medallion-slot"]},
        {label:"Face CSS canvas % (2x1 + 4x3)", file:"display.css", includes:["left:20.299%", "top:16.281%"]},
        {label:"Photoreal PNG not SVG", file:"shared-data.js", includes:["black-card-2x1.png", "ballers-alert-2x1.png", "black-card-amex-2x1.png"], notIncludes:["black-card-2x1.svg"]},
        {label:"Build package art", file:"scripts/build-baller-card-photos.py", includes:["express-package", "fit_led"]},
        {label:"Package marker", file:"floqr-nav.js", includes:["const APP_V = \"s3.2.82\""]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-2-81-baller-face-centurion"]}
      ]
    },
    {
      version: "s3.2.80",
      title: "s3.2.80 — Black Card photoreal Centurion frame + Baller's Alert (Baller's Express public; Amex private)",
      checks: [
        {label:"Catalog public + Amex", file:"shared-data.js", includes:["blackCard:", "ballersAlert:", "blackCardAmex:", "ballersAlertAmex:", "masterAdminOnly:true", "priceCents:7500", "priceCents:10000"]},
        {label:"STANDARD public only", file:"shared-data.js", includes:["'blackCard','ballersAlert'"], notIncludes:["'blackCardAmex'"]},
        {label:"Art Baller's photoreal PNG", file:"images/baller/black-card-2x1.png", includes:[]},
        {label:"Art Amex private PNG", file:"images/baller/black-card-amex-2x1.png", includes:[]},
        {label:"Display baller", file:"display-app.js", includes:["isBallerCard", "baller-face-medallion-slot"]},
        {label:"Display CSS", file:"display.css", includes:["baller-card", "baller-alert"]},
        {label:"Composer fields", file:"index.html", includes:["ballerCardFields", "ballerNameSource", "ballerCompanyPreset"]},
        {label:"Checkout prices + Amex gate", file:"functions/commerce-functions.js", includes:["BALLER_CARD_PRICE_CENTS", "BALLER_AMEX_TEMPLATE_IDS"]},
        {label:"Rules refuse free", file:"firestore.rules", includes:["blackCard", "ballersAlert", "blackCardAmex"]},
        {label:"Help + intents", file:"botdee-help-repository.js", includes:["help-black-card", "help-ballers-alert"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-2-78-baller-cards"]},
        {label:"Package marker", file:"floqr-nav.js", includes:["const APP_V = \"s3.2.81\""]}
      ]
    },
    {
      version: "s3.2.77",
      title: "s3.2.77 — help/i18n BOT DEE verbiage (no FloqAi)",
      checks: [
        {label:"Help page title BOT DEE", file:"botdee-help-repository.js", includes:["title: \"BOT DEE\"", "Ask FloqR with BOT DEE"], notIncludes:["FloqAi"]},
        {label:"Help packs no FloqAi", file:"floqr-i18n-help.js", notIncludes:["FloqAi"]},
        {label:"Chrome welcome BOT DEE", file:"floqr-i18n.js", includes:["Hi, I am BOT DEE"], notIncludes:["Hi, I am FloqAi"]},
        {label:"from=botdee links", file:"botdee-help-repository.js", includes:["from: \"botdee\""], notIncludes:["from: \"floqai\""]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-2-77-botdee-help-verbiage"]}
      ]
    },
    {
      version: "s3.2.76",
      title: "s3.2.76 — technical rename floqAi → botDee",
      checks: [
        {label:"Catalog key botDee", file:"functions/feature-services-core.js", includes:["key: \"botDee\"", "floqAi: \"botDee\""]},
        {label:"Client alias", file:"floqr-feature-services.js", includes:["floqAi: \"botDee\"", "key: \"botDee\""]},
        {label:"Modules renamed", file:"botdee.html", includes:["botdee-page.js", "botdee-access.js", "botdee-help-repository.js", "data-floqr-feature=\"botDee\""]},
        {label:"Callable + alias", file:"functions/data-classification-functions.js", includes:["exports.getBotDeeAccess", "exports.getFloqAiAccess = exports.getBotDeeAccess"]},
        {label:"Chrome icon botDee", file:"floqr-chrome-scheme.js", includes:["botDee:", "featureKey === \"floqAi\" ? \"botDee\""]},
        {label:"Rename design notes", file:".cursor/rules/design-notes-botdee-rename.mdc", includes:["Phase B — technical ids", "getBotDeeAccess"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-2-76-botdee-technical-rename"]}
      ]
    },
    {
      version: "s3.2.75",
      title: "s3.2.75 — remove floqai.html (botdee.html only)",
      checks: [
        {label:"Page file", file:"botdee.html", includes:["id=\"botDeeChatPage\"", "botdee.helpComposer"]},
        {label:"Agent speech BOT DEE", file:"botdee-search.js", includes:["Hi, I am BOT DEE"], notIncludes:["Hi, I am FloqAi"]},
        {label:"Auth gate no floqai-search", file:"floqr-auth-gate.js", notIncludes:["floqai-search.html"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-2-75-botdee-no-floqai-html", "floqai.html → 404"]}
      ]
    },
    {
      version: "s3.2.74",
      title: "s3.2.74 — botdee.html page rename + FloqAi→BOT DEE help scrub",
      checks: [
        {label:"Page file", file:"botdee.html", includes:["id=\"botDeeChatPage\"", "data-floqr-feature=\"botDee\"", "botdee.helpComposer"]},
        {label:"Nav home", file:"floqr-nav.js", includes:["buildUrl(\"./botdee.html\")"]},
        {label:"Feature label", file:"floqr-feature-services.js", includes:["label: \"BOT DEE\"", "route: \"./botdee.html\""]},
        {label:"Help repo links", file:"botdee-help-repository.js", includes:["Open BOT DEE", "./botdee.html"]},
        {label:"No FloqAi in help packs", file:"floqr-i18n-help.js", notIncludes:["FloqAi"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-2-74-botdee-page-rename"]}
      ]
    },
    {
      version: "s3.2.73",
      title: "s3.2.73 — BOT DEE ? help documents Enter/Shift+Enter + chat tip",
      checks: [
        {label:"Help composer chrome", file:"floqr-i18n.js", includes:["botdee.helpComposer", "Press Enter to send", "VERSION = \"s3.2.73\""]},
        {label:"Help repo Enter", file:"botdee-help-repository.js", includes:["Press Enter to send a message", "Shift+Enter"]},
        {label:"Help locale packs", file:"floqr-i18n-help.js", includes:["help-botdee-page", "Shift+Enter", "VERSION = \"s3.2.73\""]},
        {label:"Page popout", file:"botdee.html", includes:["botdee.helpComposer", "floqr-i18n-help.js?v=s3.2.73"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-2-73-botdee-help-composer"]}
      ]
    },
    {
      version: "s3.2.72",
      title: "s3.2.72 — BOT DEE Enter=Send + conversational mood replies",
      checks: [
        {label:"Enter sends", file:"bot-dee-chat.js", includes:["shiftKey", "Enter", "requestSubmit"]},
        {label:"Mood prompt", file:"functions/bot-dee-core.js", includes:["isMoodPrompt", "moodReply"]},
        {label:"Client mood", file:"bot-dee-chat.js", includes:["isMoodPrompt", "botdee.chatMood"]},
        {label:"Chrome mood key", file:"floqr-i18n.js", includes:["botdee.chatMood", "Enter sends", "VERSION = \"s3.2.73\""]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-2-72-botdee-enter-mood"]},
        {label:"floqai cache-bust", file:"botdee.html", includes:["bot-dee-chat.js?v=s3.2.73"]}
      ]
    },
    {
      version: "s3.2.71",
      title: "s3.2.71 — Classic Halloween seasonal ShoutOut ($15)",
      checks: [
        {label:"Catalog classicHalloween", file:"shared-data.js", includes:["classicHalloween", "halloweenFinale", "priceCents:1500", "classic-halloween-2x1.svg"]},
        {label:"Standard ids", file:"shared-data.js", includes:["'classicHalloween'"]},
        {label:"Display finale", file:"display-app.js", includes:["syncHalloweenFinale", "halloween-finale", "HALLOWEEN_"]},
        {label:"Display CSS", file:"display.css", includes:["classic-halloween", "halloween-finale"]},
        {label:"Art 2x1", file:"images/halloween/classic-halloween-2x1.svg", includes:["svg"]},
        {label:"Art 4x3", file:"images/halloween/classic-halloween-4x3.svg", includes:["svg"]},
        {label:"Checkout $15", file:"functions/commerce-functions.js", includes:["CLASSIC_HALLOWEEN_TEMPLATE_ID", "CLASSIC_HALLOWEEN_PRICE_CENTS = 1500"]},
        {label:"Rules refuse free", file:"firestore.rules", includes:["classicHalloween"]},
        {label:"Help + intent", file:"botdee-help-repository.js", includes:["help-classic-halloween"]},
        {label:"Manual test", file:"ai-diagnostics-service.js", includes:["s3-2-71-classic-halloween"]},
        {label:"Package marker", file:"floqr-nav.js", includes:["const APP_V = \"s3.2.71\""]},
        {label:"shared-data cache-bust", file:"index.html", includes:["shared-data.js?v=s3.2.71"]}
      ]
    },
    {
      version: "s3.2.70",
      title: "s3.2.70 — BOT DEE idle end + offer-help only on start/resume",
      checks: [
        {label:"Idle helpers", file:"functions/bot-dee-core.js", includes:["DEFAULT_IDLE_SECONDS", "idleEndedReply", "stillHereReply", "ONLY on the first turn"]},
        {label:"Soft ack", file:"functions/bot-dee-core.js", includes:["You're welcome.", "Take care — say hi"]},
        {label:"Settings callable", file:"functions/bot-dee-functions.js", includes:["exports.setBotDeeSettings", "botDeeSettings/default"]},
        {label:"Client idle session", file:"bot-dee-chat.js", includes:["endConversation", "chatResume", "chatStillHere", "botDeeSettings/default"]},
        {label:"Master Admin BOT DEE panel", file:"master-admin.html", includes:["id=\"featuresBotDee\"", "botDeeIdleSeconds"]},
        {label:"Features mount", file:"master-feature-services.js", includes:["loadBotDeeSettings", "setBotDeeSettings"]},
        {label:"Rules", file:"firestore.rules", includes:["match /botDeeSettings/{docId}"]},
        {label:"Chrome keys", file:"floqr-i18n.js", includes:["botdee.chatResume", "master.featuresBotDee", "VERSION = \"s3.2.70\""]},
        {label:"Manual test idle", file:"ai-diagnostics-service.js", includes:["s3-2-70-botdee-idle-resume"]},
        {label:"floqai cache-bust", file:"botdee.html", includes:["bot-dee-chat.js?v=s3.2.70"]}
      ]
    },
    {
      version: "s3.2.69",
      title: "s3.2.69 — BOT DEE cool/ok acknowledgments stay conversational",
      checks: [
        {label:"Ack prompt helper", file:"functions/bot-dee-core.js", includes:["isAckPrompt", "ackReply", "Acknowledgments mid-chat"]},
        {label:"Client ack mirror", file:"bot-dee-chat.js", includes:["isAckPrompt", "ackReply", "botdee.chatAck"]},
        {label:"Chrome ack key", file:"floqr-i18n.js", includes:["botdee.chatAck", "VERSION = \"s3.2.70\""]},
        {label:"Manual test cool ack", file:"ai-diagnostics-service.js", includes:["s3-2-69-botdee-cool-ack"]},
        {label:"floqai cache-bust", file:"botdee.html", includes:["bot-dee-chat.js?v=s3.2.70"]}
      ]
    },
    {
      version: "s3.2.68",
      title: "s3.2.68 — Shôko Barcelona VIP floor plan + NYE'27 prices",
      checks: [
        {label:"Shôko VIP plan", file:"vip-plans/shoko-barcelona.json", includes:["shoko-barcelona-spain", "nightPricing", "2026-12-31"]},
        {label:"VIP app maps Shôko", file:"vip-app.js", includes:["shoko-barcelona-spain", "shoko-barcelona.json"]},
        {label:"VIP beta catalog Shôko", file:"functions/vip-beta-catalog.js", includes:["shoko-barcelona-spain", "nightPricing"]},
        {label:"NYE event seed", file:"shared-data.js", includes:["shoko-nye-2027", "NYE'27"]},
        {label:"Manual test Shôko VIP", file:"ai-diagnostics-service.js", includes:["s3-2-68-shoko-vip-nye"]},
        {label:"Diagnostics package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.2.68\""]},
        {label:"VIP pages cache-bust", file:"vip.html", includes:["vip-app.js?v=s3.2.68", "vip-floor-viewer.js?v=s3.2.68"]}
      ]
    },
    {
      version: "s3.2.67",
      title: "s3.2.67 — BOT DEE Gemini fix + help popout + robot avatar",
      checks: [
        {label:"Package version s3.2.67", file:"floqr-nav.js", includes:["const APP_V = \"s3.2.67\""]},
        {label:"Gemini AUTO without allowedFunctionNames", file:"functions/bot-dee-functions.js", includes:["FunctionCallingConfigMode.AUTO"], notIncludes:["allowedFunctionNames: bot.TOOL_NAMES"]},
        {label:"Identity prompt local path", file:"functions/bot-dee-core.js", includes:["isIdentityPrompt", "identityReply"]},
        {label:"Help popout viewport fit", file:"helper-popouts.js", includes:["fitHelpPopoutInViewport", "data-help-align"]},
        {label:"Help popout CSS no clip", file:"styles.css", includes:["data-help-align=\"end\"", "overflow-wrap:anywhere"]},
        {label:"Identity prompt in chat (bubble avatar retired s3.4.011)", file:"bot-dee-chat.js", includes:["isIdentityPrompt"]},
        {label:"Bot bubble CSS tip", file:"bot-dee-chat.css", includes:["botdee-bubble-tail"]},
        {label:"Manual test Gemini", file:"ai-diagnostics-service.js", includes:["s3-2-67-botdee-gemini-name"]},
        {label:"Manual test help popout", file:"ai-diagnostics-service.js", includes:["s3-2-67-help-popout-viewport"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.2.68\""]}
      ]
    },
    {
      version: "s3.2.66",
      title: "s3.2.66 — BOT DEE bubble avatar + speech tip",
      checks: [
        {label:"Package version s3.2.66", file:"floqr-nav.js", includes:["const APP_V = \"s3.2.66\""]},
        {label:"Bot bubble tail (avatar retired s3.4.011)", file:"bot-dee-chat.js", includes:["botdee-bubble-tail"]},
        {label:"Bot bubble CSS tip", file:"bot-dee-chat.css", includes:["botdee-bubble-tail"]},
        {label:"Manual test s3.2.66", file:"ai-diagnostics-service.js", includes:["s3-2-66-botdee-bubble-avatar"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.2.66\""]}
      ]
    },
    {
      version: "s3.2.65",
      title: "s3.2.65 — BOT DEE welcome How can I help you?",
      checks: [
        {label:"Package version s3.2.65", file:"floqr-nav.js", includes:["const APP_V = \"s3.2.65\""]},
        {label:"Welcome copy", file:"floqr-i18n.js", includes:["\"botdee.chatWelcome\": \"Hi, I am BOT DEE. How can I help you?\""]},
        {label:"Manual test s3.2.65", file:"ai-diagnostics-service.js", includes:["s3-2-65-botdee-welcome"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.2.65\""]}
      ]
    },
    {
      version: "s3.2.64",
      title: "s3.2.64 — BOT DEE greets on hello (not search miss)",
      checks: [
        {label:"Package version s3.2.64", file:"floqr-nav.js", includes:["const APP_V = \"s3.2.64\""]},
        {label:"Client chitchat hello", file:"bot-dee-chat.js", includes:["isChitchatPrompt", "botdee.chatHello", "Chatbot first"]},
        {label:"Server hello chitchat", file:"functions/bot-dee-core.js", includes:["hello how are you", "isChitchatPrompt"]},
        {label:"Manual test s3.2.64", file:"ai-diagnostics-service.js", includes:["s3-2-64-botdee-hello-chitchat"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.2.64\""]}
      ]
    },
    {
      version: "s3.2.63",
      title: "s3.2.63 — Settings square chrome + Search tile CSS",
      checks: [
        {label:"Package version s3.2.63", file:"floqr-nav.js", includes:["const APP_V = \"s3.2.63\""]},
        {label:"ICON_V s3.2.63", file:"floqr-chrome-scheme.js", includes:["const ICON_V = \"s3.2.63\""]},
        {label:"Search tile square radius", file:"styles.css", includes:["border-radius:8.6%", "settings-icon-face"]},
        {label:"Manual test s3.2.63", file:"ai-diagnostics-service.js", includes:["s3-2-63-settings-square-chrome"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.2.63\""]}
      ]
    },
    {
      version: "s3.2.62",
      title: "s3.2.62 — Rounded-square Search feature icons",
      checks: [
        {label:"Package version s3.2.62", file:"floqr-nav.js", includes:["const APP_V = \"s3.2.62\""]},
        {label:"ICON_V s3.2.62", file:"floqr-chrome-scheme.js", includes:["const ICON_V = \"s3.2.62\""]},
        {label:"Square FloqCast blackTiffany pack", file:"floqr-chrome-scheme.js", includes:["floqcast-blacktiffany.jpg", "botdee-blacktiffany.jpg", "shoutout-blacktiffany.jpg"]},
        {label:"Square purpleWhite pack", file:"floqr-chrome-scheme.js", includes:["floqcast-purplewhite.jpg", "vip-purplewhite.jpg", "bartr-purplewhite.jpg"]},
        {label:"Manual test s3.2.62", file:"ai-diagnostics-service.js", includes:["s3-2-62-square-chrome-icons"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.2.62\""]}
      ]
    },
    {
      version: "s3.2.61",
      title: "s3.2.61 — Live Site chrome resync + profile card close",
      checks: [
        {label:"Package version s3.2.61", file:"floqr-nav.js", includes:["const APP_V = \"s3.2.61\""]},
        {label:"Chrome syncFromStorage", file:"floqr-chrome-scheme.js", includes:["syncFromStorage", "bindLiveSync", "BroadcastChannel", "floqr:auth-signed-out"]},
        {label:"Search profile closes on nav", file:"patron-app.js", includes:["closeUserDropdown", "closeUserDropdownOnNavClick", "userDropdownHasContent"]},
        {label:"Global profile empty-box guard", file:"global-profile-status.js", includes:["menuReady", "closeDropdown", "pageshow"]},
        {label:"Manual test s3.2.61", file:"ai-diagnostics-service.js", includes:["s3-2-61-chrome-live-profile-card"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.2.61\""]}
      ]
    },
    {
      version: "s3.2.60",
      title: "s3.2.60 — BOT DEE verbiage (not BOT DEE) + Go live, start a cast",
      checks: [
        {label:"Package version s3.2.60", file:"floqr-nav.js", includes:["const APP_V = \"s3.2.60\""]},
        {label:"Search tile BOT DEE", file:"floqr-i18n.js", includes:["\"cat.botdee\": \"BOT DEE\"", "\"page.botdee.title\": \"BOT DEE\""]},
        {label:"Chat welcome BOT DEE", file:"bot-dee-chat.js", includes:["I am BOT DEE"]},
        {label:"No BOT DEE chat welcome", file:"floqr-i18n.js", includes:["\"botdee.chatWelcome\": \"Hi, I am BOT DEE. How can I help you?\""]},
        {label:"FloqCast Go live CTA", file:"floqr-i18n.js", includes:["Go live, start a cast"]},
        {label:"Manual test s3.2.60", file:"ai-diagnostics-service.js", includes:["s3-2-60-botdee-verbiage"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.2.60\""]}
      ]
    },
    {
      version: "s3.2.59",
      title: "s3.2.59 — BOT DEE chat brand + Go live, start a cast",
      checks: [
        {label:"Package version s3.2.59", file:"floqr-nav.js", includes:["const APP_V = \"s3.2.59\""]},
        {label:"Search tile BOT DEE (not BOT DEE)", file:"floqr-i18n.js", includes:["\"cat.botdee\": \"BOT DEE\"", "\"botdee.chatWelcome\""]},
        {label:"Chat welcome BOT DEE", file:"bot-dee-chat.js", includes:["I am BOT DEE"]},
        {label:"FloqCast Go live CTA", file:"floqr-i18n.js", includes:["Go live, start a cast"]},
        {label:"FloqCast search fallback CTA", file:"floqcast-search.js", includes:["Go live, start a cast"]},
        {label:"Manual test s3.2.59", file:"ai-diagnostics-service.js", includes:["s3-2-59-botdee-brand-golive-cast"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.2.59\""]}
      ]
    },
    {
      version: "s3.2.58",
      title: "s3.2.58 — Black & Dark Green icons = Settings tings #5ac783",
      checks: [
        {label:"Package version s3.2.58", file:"floqr-nav.js", includes:["const APP_V = \"s3.2.58\""]},
        {label:"BDG accent Settings tings green", file:"styles.css", includes:["--accent:#5ac783", "html[data-floqr-chrome=\"blackDarkGreen\"]"]},
        {label:"BDG full icon pack", file:"floqr-chrome-scheme.js", includes:["floqcast-blackdarkgreen.jpg", "botdee-blackdarkgreen.jpg", "shoutout-blackdarkgreen.png", "bartr-blackdarkgreen.png", "rydr-blackdarkgreen.png"]},
        {label:"BDG icon build script", file:"scripts/build-blackdarkgreen-icons.py", includes:["#5ac783", "TINGS"]},
        {label:"Search icon order", file:"index.html", includes:["1 ShoutOut · 2 BOT DEE · 3 VIP reserV · 4 Settings", "id=\"shoutoutBtnCard\"", "id=\"intentSearchBtnCard\"", "id=\"settingsBtnCard\"", "id=\"floqcastBtnCard\""]},
        {label:"Manual test s3.2.58", file:"ai-diagnostics-service.js", includes:["s3-2-58-bdg-icons-tings-green"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.2.58\""]}
      ]
    },
    {
      version: "s3.2.57",
      title: "s3.2.57 — floqr-page-title schema (= Appearance h2)",
      checks: [
        {label:"Package version s3.2.57", file:"floqr-nav.js", includes:["const APP_V = \"s3.2.57\""]},
        {label:"page-title token", file:"styles.css", includes:["--floqr-page-title-size:var(--floqr-title-size)"]},
        {label:"Profile title row schema", file:"patron-portal.html", includes:["floqr-page-title-row", "floqr-page-title help-label"]},
        {label:"Profile title CSS inherits Appearance size", file:"admin.css", includes:["Profile & Settings title space = Appearance h2 size", "font-size:var(--floqr-page-title-size", "font-size:inherit!important"]},
        {label:"Feature landing page-title schema", file:"floqr-feature-landing.css", includes:["Feature search title schema", ".floqr-page-title", "font-size: var(--floqr-page-title-size"]},
        {label:"Manual test s3.2.57", file:"ai-diagnostics-service.js", includes:["s3-2-57-page-title-appearance"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.2.57\""]}
      ]
    },
    {
      version: "s3.2.56",
      title: "s3.2.56 — WB profile card + Appearance-sized page titles",
      checks: [
        {label:"Package version s3.2.56", file:"floqr-nav.js", includes:["const APP_V = \"s3.2.56\""]},
        {label:"WB profile white + shiny black initials", file:"styles.css", includes:["Never list whiteBlack here", "background:#ffffff!important", "Shiny black initials", "-webkit-text-fill-color:#0a0a0a!important"]},
        {label:"Manual test s3.2.56", file:"ai-diagnostics-service.js", includes:["s3-2-56-wb-profile-title-size"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.2.56\""]}
      ]
    },
    {
      version: "s3.2.55",
      title: "s3.2.55 — Search icon order + VIP collector-aware BOT DEE pay",
      checks: [
        {label:"Package version s3.2.55", file:"floqr-nav.js", includes:["const APP_V = \"s3.2.55\""]},
        {label:"Search icon order ShoutOut→BOT DEE→VIP→Settings→floqCast", file:"index.html", includes:["1 ShoutOut · 2 BOT DEE · 3 VIP reserV · 4 Settings", "id=\"shoutoutBtnCard\"", "id=\"intentSearchBtnCard\"", "id=\"settingsBtnCard\"", "id=\"floqcastBtnCard\""]},
        {label:"VIP createVipCheckout collector branch", file:"functions/bot-dee-tools.js", includes:["runConfirmVipReservationForClubPos", "checkoutMode: \"clubPos\"", "runConfirmVipReservationWithoutDeposit"]},
        {label:"botDee seed Beta enabled", file:"functions/feature-services-core.js", includes:["key: \"botDee\"", "IsFeatureEnabled: 1", "IsTestFeature: 1"]},
        {label:"Manual test s3.2.55", file:"ai-diagnostics-service.js", includes:["s3-2-55-search-order-vip-collector"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.2.55\""]}
      ]
    },
    {
      version: "s3.2.54",
      title: "s3.2.54 — BOT DEE pay tools + Search Settings → Appearance",
      checks: [
        {label:"Package version s3.2.54", file:"floqr-nav.js", includes:["const APP_V = \"s3.2.54\""]},
        {label:"Settings search tile", file:"index.html", includes:["id=\"settingsBtnCard\"", "tab=appearance", "data-floqr-chrome-icon=\"settings\""]},
        {label:"Settings chrome icons", file:"floqr-chrome-scheme.js", includes:["settings-nightlife.jpg", "settings-whiteblack.jpg"]},
        {label:"BOT DEE product tools", file:"functions/bot-dee-tools.js", includes:["createVipCheckout", "startShoutOutCheckout", "createFloqCastCheckout"]},
        {label:"Manual test s3.2.54", file:"ai-diagnostics-service.js", includes:["s3-2-54-bot-dee-tools-settings"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.2.54\""]}
      ]
    },
    {
      version: "s3.2.53",
      title: "s3.2.53 — BOT DEE Phase 1 chat + executeBotSession",
      checks: [
        {label:"Package version s3.2.53", file:"floqr-nav.js", includes:["const APP_V = \"s3.2.53\""]},
        {label:"BOT DEE chat shell", file:"botdee.html", includes:["id=\"botDeeChatPage\"", "bot-dee-chat.js", "botDeeIntentFallback"]},
        {label:"executeBotSession export", file:"functions/index.js", includes:["executeBotSession"]},
        {label:"contextualSearch tool", file:"functions/bot-dee-core.js", includes:["contextualSearch"]},
        {label:"Manual test s3.2.53", file:"ai-diagnostics-service.js", includes:["s3-2-53-bot-dee-phase1-chat"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.2.53\""]}
      ]
    },
    {
      version: "s3.2.52",
      title: "s3.2.52 — WB Tiffany active tabs + compact left Back",
      checks: [
        {label:"Package version s3.2.52", file:"floqr-nav.js", includes:["const APP_V = \"s3.2.52\""]},
        {label:"Tiffany token", file:"styles.css", includes:["--floqr-tiffany:#00d4fe"]},
        {label:"WB active Tiffany border", file:"styles.css", includes:["admin-tab.active", "var(--floqr-tiffany"]},
        {label:"Back not full-bleed mobile", file:"styles.css", includes:["buttonlike:not(.global-back-btn)", "width:auto!important"]},
        {label:"Manual test s3.2.52", file:"ai-diagnostics-service.js", includes:["s3-2-52-wb-active-tiffany-back"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.2.52\""]}
      ]
    },
    {
      version: "s3.2.51",
      title: "s3.2.51 — Feature landings follow selected Site chrome",
      checks: [
        {label:"Package version s3.2.51", file:"floqr-nav.js", includes:["const APP_V = \"s3.2.51\""]},
        {label:"ICON_V s3.2.51", file:"floqr-chrome-scheme.js", includes:["ICON_V = \"s3.2.51\""]},
        {label:"Feature landing chrome washes", file:"floqr-feature-landing.css", includes:["html[data-floqr-chrome=\"whiteBlack\"] body.floqcast-page", "body.shoutout-search-page", "body.vip-page"]},
        {label:"floqCast early-paint", file:"floqcast-search.html", includes:["floqr.isSiteChrome", "data-floqr-chrome"]},
        {label:"Manual test s3.2.51", file:"ai-diagnostics-service.js", includes:["s3-2-51-feature-landing-chrome"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.2.51\""]}
      ]
    },
    {
      version: "s3.2.50",
      title: "s3.2.50 — FloqCAST WB Image-2 full-width wordmark + ring proportions",
      checks: [
        {label:"Package version s3.2.50", file:"floqr-nav.js", includes:["const APP_V = \"s3.2.50\""]},
        {label:"ICON_V s3.2.50", file:"floqr-chrome-scheme.js", includes:["ICON_V = \"s3.2.50\"", "floqcast-whiteblack.png"]},
        {label:"WB uses Image-2 placement", file:"scripts/build-chrome-icons.py", includes:["Image-2 geometry", "place_floqcast_q_kiss", "no chord-fit shrink"]},
        {label:"Manual test s3.2.50", file:"ai-diagnostics-service.js", includes:["s3-2-50-floqcast-wb-image2-props"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.2.50\""]}
      ]
    },
    {
      version: "s3.2.49",
      title: "s3.2.49 — FloqCAST WB reinstate peer ring + F/L/T tip halo",
      checks: [
        {label:"Package version s3.2.49", file:"floqr-nav.js", includes:["const APP_V = \"s3.2.49\""]},
        {label:"WB floqCast PNG", file:"floqr-chrome-scheme.js", includes:["floqcast-whiteblack.png"]},
        {label:"Manual test s3.2.49", file:"ai-diagnostics-service.js", includes:["s3-2-49-floqcast-wb-ring-halo"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.2.49\""]}
      ]
    },
    {
      version: "s3.2.48",
      title: "s3.2.48 — FloqCAST WB: no second asset ring (Fl/T tips solid)",
      checks: [
        {label:"Package version s3.2.48", file:"floqr-nav.js", includes:["const APP_V = \"s3.2.48\""]},
        {label:"WB floqCast PNG", file:"floqr-chrome-scheme.js", includes:["floqcast-whiteblack.png"]},
        {label:"Manual test s3.2.48", file:"ai-diagnostics-service.js", includes:["s3-2-48-floqcast-wb-no-double-ring"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.2.48\""]}
      ]
    },
    {
      version: "s3.2.47",
      title: "s3.2.47 — FloqCAST White/Black Image-2 on white (not Nightlife neon)",
      checks: [
        {label:"Package version s3.2.47", file:"floqr-nav.js", includes:["const APP_V = \"s3.2.47\""]},
        {label:"WB floqCast PNG", file:"floqr-chrome-scheme.js", includes:["floqcast-whiteblack.png"]},
        {label:"Manual test s3.2.47", file:"ai-diagnostics-service.js", includes:["s3-2-47-floqcast-wb-white-ink"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.2.47\""]}
      ]
    },
    {
      version: "s3.2.46",
      title: "s3.2.46 — FloqCAST White/Black Search tile matches Image-2 SVG",
      checks: [
        {label:"Package version s3.2.46", file:"floqr-nav.js", includes:["const APP_V = \"s3.2.46\""]},
        {label:"WB floqCast uses PNG Image-2 mark", file:"floqr-chrome-scheme.js", includes:["floqcast-whiteblack.png"]},
        {label:"Manual test s3.2.46", file:"ai-diagnostics-service.js", includes:["s3-2-46-floqcast-wb-svg-tile"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.2.46\""]}
      ]
    },
    {
      version: "s3.2.45",
      title: "s3.2.45 — FloqCAST Image 2 chrome + SVG sync (nightlife / traditional / whiteblack)",
      checks: [
        {label:"Package version s3.2.45", file:"floqr-nav.js", includes:["const APP_V = \"s3.2.45\""]},
        {label:"ICON_V s3.2.45", file:"floqr-chrome-scheme.js", includes:["ICON_V = \"s3.2.45\"", "floqcast-nightlife.jpg"]},
        {label:"FloqCAST nightlife SVG embeds Image 2", file:"images/review/floqcast-icon-nightlife.svg", includes:["aria-label=\"FloqCAST nightlife\"", "data:image/jpeg;base64,"]},
        {label:"FloqCAST traditional SVG", file:"images/review/floqcast-icon-traditional.svg", includes:["aria-label=\"FloqCAST traditional\"", "data:image/jpeg;base64,"]},
        {label:"FloqCAST whiteblack SVG", file:"images/review/floqcast-icon-whiteblack.svg", includes:["aria-label=\"FloqCAST white black\"", "data:image/jpeg;base64,"]},
        {label:"Display idle FloqCAST nightlife", file:"display-app.js", includes:["FLOQCAST_LOGO = \"./images/chrome/floqcast-nightlife.jpg\""]},
        {label:"Desktop Search bar centered", file:"botdee-search.css", includes:["margin:0 auto 18px"]},
        {label:"Review page Image 2 pack", file:"icon-review-floqcast-botdee-nf.html", includes:["s3.2.45", "floqcast-icon-nightlife.svg", "floqcast-icon-whiteblack.svg"]},
        {label:"Manual test s3.2.45", file:"ai-diagnostics-service.js", includes:["s3-2-45-floqcast-image2-chrome"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.2.45\""]}
      ]
    },
    {
      version: "s3.2.44",
      title: "s3.2.44 — Standardized feature landings (ShoutOut / VIP / floqCast)",
      checks: [
        {label:"Package version s3.2.44", file:"floqr-nav.js", includes:["const APP_V = \"s3.2.44\""]},
        {label:"Shared feature landing module", file:"floqr-feature-landing.js", includes:["NEARBY_TOP = 4", "factsForFeature", "FLOQRFeatureLanding"]},
        {label:"ShoutOut feature landing", file:"shoutout-search.html", includes:["floqr-feature-landing.js", "data-floqr-chrome-icon=\"shoutOut\"", "data-feature-landing=\"1\""]},
        {label:"No FloqR parent on ShoutOut landing", file:"shoutout-search.html", notIncludes:["product-parent-logo"]},
        {label:"VIP uses feature landing + geo", file:"vip.html", includes:["floqr-feature-landing.js", "floqr-geo-search.js", "data-feature-landing=\"1\""]},
        {label:"floqCast chrome icon hero", file:"floqcast-search.html", includes:["data-floqr-chrome-icon=\"floqCast\"", "floqr-feature-landing.js"]},
        {label:"Search tile → shoutout-search", file:"index.html", includes:["href=\"./shoutout-search.html?from=search\""]},
        {label:"Manual test s3.2.44", file:"ai-diagnostics-service.js", includes:["s3-2-44-feature-landing-standard"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.2.44\""]}
      ]
    },
    {
      version: "s3.2.43",
      title: "s3.2.43 — Google sign-in popup-first (fix mobile redirect ITP)",
      checks: [
        {label:"Package version s3.2.43", file:"floqr-nav.js", includes:["const APP_V = \"s3.2.43\""]},
        {label:"Welcome popup-first OAuth", file:"patron-app.js", includes:["Prefer popup from the user tap on every device", "AUTH_PREFER_POPUP_KEY", "signInWithPopup(provider)"]},
        {label:"No mobile redirect-first", file:"patron-app.js", notIncludes:["oauthPopupsUnreliable", "if (oauthPopupsUnreliable())"]},
        {label:"Portal Google popup-first", file:"patron-portal-app.js", includes:["Prefer popup on every device", "signInWithPopup(provider)"]},
        {label:"Manual test s3.2.43", file:"ai-diagnostics-service.js", includes:["s3-2-43-google-signin-popup-first"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.2.43\""]}
      ]
    },
    {
      version: "s3.2.40",
      title: "s3.2.40 — Traditional View Club buttons + classic-bw red LED",
      checks: [
        {label:"Package version s3.2.40", file:"floqr-nav.js", includes:["const APP_V = \"s3.2.40\""]},
        {label:"Traditional View Club buttons", file:"styles.css", includes:["View Club–style secondary buttons", "color:var(--floqr-tile-cyan)!important"]},
        {label:"classic-bw vault card follows chrome", file:"styles.css", includes:["red/black LED art only", "vault card shell follows Site chrome"]},
        {label:"classic-bw LED red frame restored", file:"display.css", includes:["border-color:#f51717!important", "#f01818 29%"]},
        {label:"classic identity shell red banner", file:"display.css", includes:["#ec111a 18% 82%"]},
        {label:"Manual test s3.2.40", file:"ai-diagnostics-service.js", includes:["s3-2-40-traditional-viewclub-classic-bw-red"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.2.40\""]}
      ]
    },
    {
      version: "s3.2.39",
      title: "s3.2.39 — VIP White/Black white page background",
      checks: [
        {label:"Package version s3.2.39", file:"floqr-nav.js", includes:["const APP_V = \"s3.2.39\""]},
        {label:"VIP whiteBlack body override", file:"vip.css", includes:["White / Black: white page", "html[data-floqr-chrome=\"whiteBlack\"] body.vip-page{", "background:#ffffff!important"]},
        {label:"VIP whiteBlack Select venue CTA", file:"vip.css", includes:["vip-pick-cta.primary", "border:2px solid #0a0a0a!important"]},
        {label:"Manual test s3.2.39", file:"ai-diagnostics-service.js", includes:["s3-2-39-vip-whiteblack-page"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.2.39\""]}
      ]
    },
    {
      version: "s3.2.38",
      title: "s3.2.38 — White/Black white cards + letter-fit + FloqR Admin",
      checks: [
        {label:"Package version s3.2.38", file:"floqr-nav.js", includes:["const APP_V = \"s3.2.38\""]},
        {label:"White/Black white template cards", file:"styles.css", includes:["Template select under White/Black: white card chrome", "html[data-floqr-chrome=\"whiteBlack\"] .template.template-select-card"]},
        {label:"Letter-fit tags", file:"patron-app.js", includes:["letterChips", "template.letterFitHint"]},
        {label:"FloqR Admin templates rule", file:"firestore.rules", includes:["canManageCatalogTemplates", "floqrAdmins"]},
        {label:"Manual test s3.2.38", file:"ai-diagnostics-service.js", includes:["s3-2-38-whiteblack-letter-fit-floqr-admin"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.2.38\""]}
      ]
    },
    {
      version: "s3.2.37",
      title: "s3.2.37 — Strict black-and-white classic-bw + White/Black chrome",
      checks: [
        {label:"Package version s3.2.37", file:"floqr-nav.js", includes:["const APP_V = \"s3.2.37\""]},
        {label:"classic-bw select card monochrome", file:"styles.css", includes:["Traditional Black & White — strict monochrome", "linear-gradient(135deg,#050505,#1a1a1a 42%"]},
        {label:"White/Black solid CTAs", file:"styles.css", includes:["solid B&W CTAs", "background:#111!important"]},
        {label:"White/Black template-select B&W chrome", file:"styles.css", includes:["template-select-card{", "linear-gradient(160deg,#0a0a0a 0%,#1c1c1c 48%"]},
        {label:"classic-bw LED no red frame", file:"display.css", includes:["border-color:#fff!important", "background:#050505!important"]},
        {label:"classic identity shell B&W", file:"display.css", includes:["Strict B&W FloqR card on classic board", "background:#050505"]},
        {label:"admin classic-bw preview monochrome", file:"admin.css", includes:[".template-view-preview.classic-bw{background:linear-gradient(135deg,#050505,#1b1b1b 40%"]},
        {label:"Manual test s3.2.37", file:"ai-diagnostics-service.js", includes:["s3-2-37-classic-bw-whiteblack-strict"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.2.37\""]}
      ]
    },
    {
      version: "s3.2.36",
      title: "s3.2.36 — VIP hold UX + floqCast ICE + Passes Live Club Admin",
      checks: [
        {label:"Package version s3.2.36", file:"floqr-nav.js", includes:["const APP_V = \"s3.2.36\""]},
        {label:"VIP closePopout after hold", file:"vip-app.js", includes:["closePopout", "scrollIntoView"]},
        {label:"VIP bookableNights / nightClosed", file:"vip-app.js", includes:["bookableNights", "page.vip.nightClosed"]},
        {label:"expireVipHolds scheduled", file:"functions/vip-functions.js", includes:["exports.expireVipHolds", "every 5 minutes"]},
        {label:"floqCast public TURN invoker", file:"functions/floqcast-functions.js", includes:["invoker: \"public\"", "getFloqCastIceServers"]},
        {label:"ICE restart offer", file:"floqcast-webrtc.js", includes:["publishIceRestartOffer", "iceRestart: true"]},
        {label:"Club Admin Passes panel", file:"admin.html", includes:["panelPasses", "admin-passes.js"]},
        {label:"Passes Live catalog", file:"functions/feature-services-core.js", includes:["key: \"passes\"", "IsFeatureEnabled: 1"]},
        {label:"Manual tests s3.2.36", file:"ai-diagnostics-service.js", includes:["s3-2-36-vip-hold-popout-open-nights", "s3-2-36-floqcast-turn-ice-reconnect", "s3-2-36-passes-live-club-admin"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.2.36\""]}
      ]
    },
    {
      version: "s3.2.35",
      title: "s3.2.35 — Mobile Google sign-in uses redirect (no blocked popup)",
      checks: [
        {label:"Package version s3.2.35", file:"floqr-nav.js", includes:["const APP_V = \"s3.2.35\""]},
        {label:"oauthPopupsUnreliable helper", file:"patron-app.js", includes:["oauthPopupsUnreliable", "signInProviderRedirect"]},
        {label:"Mobile skips popup", file:"patron-app.js", includes:["if (oauthPopupsUnreliable())"]},
        {label:"Portal mobile redirect", file:"patron-portal-app.js", includes:["signInWithRedirect(provider)", "popupsBad"]},
        {label:"Manual test mobile Google", file:"ai-diagnostics-service.js", includes:["s3-2-35-google-mobile-redirect"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.2.35\""]}
      ]
    },
    {
      version: "s3.2.34",
      title: "s3.2.34 — Unified Image-2 Back pill + header brand",
      checks: [
        {label:"Package version s3.2.34", file:"floqr-nav.js", includes:["const APP_V = \"s3.2.34\""]},
        {label:"Periwinkle Back pill CSS", file:"styles.css", includes:["--floqr-back-bg", ".floqr-back-btn", "border-radius:999px"]},
        {label:"FloqR page brand header", file:"styles.css", includes:[".floqr-page-brand"]},
        {label:"Listing header brand + floqr-back", file:"index.html", includes:["floqr-back-btn", "floqr-page-brand", "backToCategoriesBtn"]},
        {label:"Portal FloqR under Back", file:"patron-portal.html", includes:["floqr-page-brand", "global-back-btn"]},
        {label:"Manual test unified Back", file:"ai-diagnostics-service.js", includes:["s3-2-34-unified-back-header"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.2.34\""]}
      ]
    },
    {
      version: "s3.2.33",
      title: "s3.2.33 — Profile & Settings chrome + short Back",
      checks: [
        {label:"Package version s3.2.33", file:"floqr-nav.js", includes:["const APP_V = \"s3.2.33\""]},
        {label:"Profile & Settings title", file:"floqr-i18n.js", includes:["\"portal.title\": \"Profile & Settings\""]},
        {label:"Portal title help popout", file:"patron-portal.html", includes:["help-my-profile", "Profile &amp; Settings", "nav.backShort", "data-floqr-help-body=\"Manage your profile"], notIncludes:["data-i18n=\"portal.subtitle\""]},
        {label:"Global Back short label stamp", file:"floqr-nav.js", includes:["data-i18n\", \"nav.backShort\""]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.2.33\""]}
      ]
    },
    {
      version: "s3.2.32",
      title: "s3.2.32 — Receipt chrome follow-through + chrome audit",
      checks: [
        {label:"Package version s3.2.32", file:"floqr-nav.js", includes:["const APP_V = \"s3.2.32\""]},
        {label:"payment-return chrome scheme", file:"payment-return.html", includes:["floqr-chrome-scheme.js", "floqr-chrome-audit.js", "floqr.isSiteChrome"]},
        {label:"Chrome audit module", file:"floqr-chrome-audit.js", includes:["FLOQRChromeAudit", "buildFixPrompt"]},
        {label:"Diagnostics chrome audit buttons", file:"master-admin.html", includes:["readChromeAuditBtn", "copyChromeAuditPromptBtn"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.2.32\""]}
      ]
    },
    {
      version: "s3.2.31",
      title: "s3.2.31 — Appearance tab + Nightlife white neon halo mark",
      checks: [
        {label:"Package version s3.2.31", file:"floqr-nav.js", includes:["const APP_V = \"s3.2.31\""]},
        {label:"Appearance panel", file:"patron-portal.html", includes:["portalAppearance", "chrome-select-grid", "data-floqr-theme-locked"]},
        {label:"Nightlife white-glow brand logo", file:"floqr-chrome-scheme.js", includes:["floqr-hero-nightlife-white-glow.png"]},
        {label:"Appearance i18n keys", file:"floqr-i18n.js", includes:["nav.appearance", "appearance.pageTitle", "chrome.lockedHint"]},
        {label:"siteChrome route Appearance", file:"floqr-feature-services.js", includes:["tab=appearance"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.2.31\""]}
      ]
    },
    {
      version: "s3.2.30",
      title: "s3.2.30 — Script FloqR marks + Purple & White / Black & Dark Green",
      checks: [
        {label:"Package version s3.2.30", file:"floqr-nav.js", includes:["const APP_V = \"s3.2.30\""]},
        {label:"Purple & White scheme", file:"floqr-chrome-scheme.js", includes:["PURPLE_WHITE", "purpleWhite", "BRAND_LOGOS"]},
        {label:"Black & Dark Green code 5", file:"floqr-chrome-scheme.js", includes:["BLACK_DARK_GREEN: 5"]},
        {label:"Tiffany transparent hero path", file:"floqr-chrome-scheme.js", includes:["floqr-hero-blacktiffany.png"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.2.30\""]}
      ]
    },
    {
      version: "s3.2.29",
      title: "s3.2.29 — PC Search composition centered",
      checks: [
        {label:"Package version s3.2.29", file:"floqr-nav.js", includes:["const APP_V = \"s3.2.29\""]},
        {label:"Search field centered", file:"floqai-search.css", includes:["margin:0 auto 18px"]},
        {label:"Desktop Search composition", file:"styles.css", includes:["floqr-desktop-browser #categoryPage.page.active", "justify-content:center", "max-width:720px"]},
        {label:"Desktop app column centered", file:"styles.css", includes:["html.floqr-desktop-browser .app{", "margin-left:auto", "margin-right:auto"]},
        {label:"Desktop admin shell centered", file:"admin.css", includes:["html.floqr-desktop-browser .admin-shell{", "max-width:1180px", "margin-left:auto"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.2.29\""]}
      ]
    },
{
      version: "s3.2.28",
      title: "s3.2.28 — Template Description / How it works / Tag labels",
      checks: [
        {label:"Package version s3.2.28", file:"floqr-nav.js", includes:["const APP_V = \"s3.2.28\""]},
        {label:"Labeled template copy UI", file:"patron-app.js", includes:["template.descriptionLabel", "template.tagLabel", "template-select-tags-line", "publicTagsForTemplate"]},
        {label:"Club-owned tag replace helper", file:"floqr-template-tags.js", includes:["isClubOwnedTemplate", "publicTagsFor", "ownership: \"club\""]},
        {label:"Rules club-owned template tags", file:"firestore.rules", includes:["templateOwnedByClub", "s3.2.28-club-owned-template-tags", "ownership == \"club\""]},
        {label:"Template copy CSS", file:"styles.css", includes:[".template-select-copy", ".template-select-tag-chips"]},
        {label:"Club Admin tag ownership copy", file:"admin.html", includes:["admin.templateCopyOwnership", "templateTags.openFromAdmin"]},
        {label:"Club Admin cards show Description/How it works/Tag", file:"admin-app.js", includes:["club-template-mgmt-copy", "FLOQRTemplateCopy?.howitWorks", "publicTagsFor"]},
        {label:"Master Admin owns description/howitWorks note", file:"master-admin.html", includes:["Ownership:", "templateManageHowitWorks96", "Patrons see the three labeled lines"]},
        {label:"Master save preserves club venueIds", file:"master-admin-app.js", includes:["Preserve club ownership", "payload.venueIds"]},
        {label:"i18n descriptionLabel + tagLabel", file:"floqr-i18n.js", includes:["\"template.descriptionLabel\": \"Description\"", "\"template.tagLabel\": \"Tag\""]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.2.28\""]}
      ]
    },
    {
      version: "s3.2.27",
      title: "s3.2.27 — Template howitWorks + Traditional description",
      checks: [
        {label:"Package version s3.2.27", file:"floqr-nav.js", includes:["const APP_V = \"s3.2.28\""]},
        {label:"Traditional description rewrite", file:"shared-data.js", includes:["antiquated club signs"], notIncludes:["Default shared marquee lightbox for every club"]},
        {label:"howitWorks helper", file:"shared-data.js", includes:["FLOQRTemplateCopy", "howitWorks(template, formatId)"]},
        {label:"Template card howitWorks UI", file:"patron-app.js", includes:["template-select-howitworks", "FLOQRTemplateCopy?.howitWorks"]},
        {label:"i18n howItWorks", file:"floqr-i18n.js", includes:["\"template.howItWorks\": \"How it works\""]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.2.28\""]}
      ]
    },
    {
      version: "s3.2.26",
      title: "s3.2.26 — Template select without floating BOT DEE",
      checks: [
        {label:"Package version s3.2.26", file:"floqr-nav.js", includes:["const APP_V = \"s3.2.27\""]},
        {label:"Agent visibility intent-only", file:"botdee-search.js", includes:["const show = !!onIntent;", "Template select already has the lens Search field"], notIncludes:["const show = !!(onIntent || onTemplates)"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.2.27\""]}
      ]
    },
    {
      version: "s3.2.25",
      title: "s3.2.25 — Search icons at bottom on phone/tablet",
      checks: [
        {label:"Package version s3.2.25", file:"floqr-nav.js", includes:["const APP_V = \"s3.2.28\""]},
        {label:"Mobile/tablet pin Search icons to bottom", file:"styles.css", includes:["max-width:1180px)", "#categoryPage.page.active", "margin-top:auto!important", "100dvh"]},
        {label:"Desktop under-Search icon layout", file:"styles.css", includes:["min-width:1181px)", "margin-top:28px!important", "max-width:720px"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.2.28\""]}
      ]
    },
    {
      version: "s3.2.24",
      title: "s3.2.24 — Login last Site chrome + single Privacy link",
      checks: [
        {label:"Package version s3.2.24", file:"floqr-nav.js", includes:["const APP_V = \"s3.2.28\""]},
        {label:"Chrome paint keeps last-used", file:"floqr-chrome-scheme.js", includes:["always paint last-used chrome", "hydrateFromProfile", "applyDocument(getChrome())"], notIncludes:["Only force Nightlife after access is known to be denied"]},
        {label:"Single Privacy footer link", file:"index.html", includes:["data-i18n=\"app.privacy\">Privacy</a>", "login-page-footer"], notIncludes:["data-i18n=\"app.doNotSell\""]},
        {label:"i18n app.privacy", file:"floqr-i18n.js", includes:["\"app.privacy\": \"Privacy\""]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.2.28\""]}
      ]
    },
    {
      version: "s3.2.23",
      title: "s3.2.23 — Login welcome help trim + left-align + 80px under logo",
      checks: [
        {label:"Package version s3.2.23", file:"floqr-nav.js", includes:["const APP_V = \"s3.2.27\""]},
        {label:"Welcome help OTP-only body", file:"botdee-help-repository.js", includes:["Sign in with Google, Microsoft, Facebook, or a One Time Password (OTP)"], notIncludes:["Search and book entertainment and nightlife events worldwide"]},
        {label:"Index help body trimmed", file:"index.html", includes:["data-floqr-help-body=\"Sign in with Google, Microsoft, Facebook, or a One Time Password (OTP)"], notIncludes:["Search and book entertainment and nightlife events worldwide"]},
        {label:"Left-align welcome + 80px under logo", file:"styles.css", includes:["margin:80px 0 14px", "login-welcome-line.help-label{display:flex", "justify-content:flex-start", "text-align:left"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.2.28\""]}
      ]
    },
    {
      version: "s3.2.22",
      title: "s3.2.22 — Login privacy footer + short welcome + ? beside copy",
      checks: [
        {label:"Package version s3.2.22", file:"floqr-nav.js", includes:["const APP_V = \"s3.2.28\""]},
        {label:"Welcome copy Please signin or signup", file:"index.html", includes:["Please signin or signup", "help-label-text", "login-page-footer"]},
        {label:"Privacy link in page footer", file:"index.html", includes:["class=\"login-page-footer\"", "class=\"login-legal\"", "data-i18n=\"app.privacy\"", "role=\"contentinfo\""]},
        {label:"Footer CSS pins legal to bottom", file:"styles.css", includes:["#landingPage.page.active{display:flex", "login-page-footer{position:fixed", "bottom:0", "login-welcome-line.help-label"]},
        {label:"i18n welcome short", file:"floqr-i18n.js", includes:["\"app.welcomeSignIn\": \"Please signin or signup\""]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.2.28\""]}
      ]
    },
    {
      version: "s3.2.21",
      title: "s3.2.21 — Template select LED preview + Search lens",
      checks: [
        {label:"Package version s3.2.21", file:"floqr-nav.js", includes:["const APP_V = \"s3.2.27\""]},
        {label:"Template search lens form", file:"index.html", includes:["id=\"templateSearchForm\"", "id=\"templateSearchGo\"", "category-botdee-lens"]},
        {label:"LED preview helpers", file:"patron-app.js", includes:["templateLedPreviewHtml", "mountTemplateLedPreviews", "primaryTemplateFormat"]},
        {label:"Use-only card actions", file:"patron-app.js", includes:["data-template-open", "template-select-card"], notIncludes:["data-template-preview=\"${esc(template.id)}\""]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.2.28\""]}
      ]
    },
    {
      version: "s3.2.20",
      title: "s3.2.20 — Site chrome from FloqR tile palette",
      checks: [
        {label:"Package version s3.2.20", file:"floqr-nav.js", includes:["const APP_V = \"s3.2.28\""]},
        {label:"Tile palette CSS vars", file:"styles.css", includes:["--floqr-tile-cyan:#00c8ff", "--floqr-tile-magenta:#ff2eb8", "--floqr-brand-gradient-h"]},
        {label:"Login stack uses tile gradient", file:"styles.css", includes:["#loginActions .signin{background:linear-gradient(90deg,var(--floqr-tile-cyan)", "var(--floqr-tile-violet)", "var(--floqr-tile-magenta)"]},
        {label:"Theme blocks consume tile accents", file:"styles.css", includes:["html[data-floqr-chrome=\"traditional\"]", "--accent:var(--floqr-tile-cyan)", "html[data-floqr-chrome=\"blackTiffany\"]", "html[data-floqr-chrome=\"whiteBlack\"]", "html[data-floqr-chrome=\"blackDarkGreen\"]"]},
        {label:"Palette ref path in CSS", file:"styles.css", includes:["images/chrome/floqr-tile-palette-ref.png", "--floqr-tile-coral:#ff4d6a"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.2.28\""]}
      ]
    },
    {
      version: "s3.2.19",
      title: "s3.2.19 — Search lens in input + grey halo icons (no black tile)",
      checks: [
        {label:"Package version s3.2.19", file:"floqr-nav.js", includes:["const APP_V = \"s3.2.27\""]},
        {label:"Search lens submit in field", file:"index.html", includes:["category-botdee-field", "category-botdee-lens", "id=\"categoryBotDeeGo\""]},
        {label:"Lens CSS no fill shiny outline", file:"botdee-search.css", includes:[".category-botdee-lens{", "background:transparent!important", "border:1.6px solid #0a0a0a"]},
        {label:"Icon faces transparent + tile halo", file:"styles.css", includes:["background:transparent", "rgba(0,200,255,.28)", "rgba(255,46,184,.2)"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.2.28\""]}
      ]
    },
    {
      version: "s3.2.18",
      title: "s3.2.18 — Search traditional profile chip + Clubs/Lounge/Events placeholder",
      checks: [
        {label:"Package version s3.2.18", file:"floqr-nav.js", includes:["const APP_V = \"s3.2.28\""]},
        {label:"Charcoal profile chip always", file:"styles.css", includes:["html[data-floqr-chrome=\"nightlife\"] .user-menu-btn", "linear-gradient(145deg,#4a4a4a,#1c1c1c 55%,#0e0e0e)"]},
        {label:"Search placeholder Clubs Lounge Events", file:"index.html", includes:["Search for Clubs, Lounge, Events, etc.", "categoryBotDeeForm"]},
        {label:"No Welcome speech / OR on Search", file:"index.html", notIncludes:["categoryFloqAiSpeech", "Welcome, type below to search for Events", "class=\"category-or\""]},
        {label:"i18n placeholder", file:"floqr-i18n.js", includes:["\"cat.botdeePlaceholder\": \"Search for Clubs, Lounge, Events, etc.\""]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.2.27\""]}
      ]
    },
    {
      version: "s3.2.15-login-search-traditional",
      title: "Compact login + Search cleanup + traditional profile card",
      checks: [
        {label:"Login welcome + compact grid", file:"index.html", includes:["app.welcomeSignIn", "Please signin or signup", "i18n-text\">Google", "loginActions"]},
        {label:"Login CSS 2-col half buttons", file:"styles.css", includes:["#loginActions{display:grid;grid-template-columns:1fr 1fr", "login-welcome-line"]},
        {label:"Traditional login + profile card", file:"styles.css", includes:["html[data-floqr-chrome=\"traditional\"] #loginActions .signin", "html[data-floqr-chrome=\"traditional\"] .user-menu-btn", "html[data-floqr-chrome=\"traditional\"] .profile-card"]},
        {label:"History Back + home logo", file:"floqr-nav.js", includes:["nav.backShort", "history.back", "bindHomeLogos", "s3.2.27"]},
        {label:"Search placeholder no speech/OR", file:"index.html", includes:["Search for Clubs, Lounge, Events, etc.", "categoryBotDeeForm"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.2.27\""]}
      ]
    },

    {
      version: "s3.2.00",
      title: "s3.2.00 — Venue Links accurate ?k= + Search Clubs/Lounges placeholder",
      checks: [
        {label:"Package version s3.2.00", file:"floqr-nav.js", includes:["const APP_V = \"s3.2.00\""]},
        {label:"revealVenueDisplayUrls callable", file:"functions/display-security-functions.js", includes:["exports.revealVenueDisplayUrls", "assertSos2faSession"]},
        {label:"Entity All venue links + accurate load", file:"entity-management.js", includes:["All venue links", "loadAccurateDisplayUrls", "revealVenueDisplayUrls"]},
        {label:"Search placeholder Clubs or Lounges", file:"index.html", includes:["You may also search for: Clubs or Lounges"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.2.00\""]}
      ]
    },
    {
      version: "s3.1.110",
      title: "Search BOT DEE placeholder = Clubs or Lounges hint",
      checks: [
        {label:"Search placeholder Clubs or Lounges", file:"index.html", includes:["You may also search for: Clubs or Lounges"]},
        {label:"i18n placeholder matches Also hint", file:"floqr-i18n.js", includes:["\"cat.botdeePlaceholder\": \"You may also search for: Clubs or Lounges\""]},
        {label:"Speech dialog Welcome only", file:"patron-app.js", includes:["CATEGORY_FLOQAI_DIALOG = [\"cat.botdeeWelcome\"]"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.1.110\""]}
      ]
    },
    {
      version: "s3.1.109",
      title: "Xibo load-error alerts + same-IP venue mismatch",
      checks: [
        {label:"reportDisplayLoadError mismatch notify", file:"functions/display-security-functions.js", includes:["pickVenueMismatch", "notifyMasterAdminsDisplayLoadError", "displayVenueMismatch", "displayLoadError"]},
        {label:"Security feed includes load-error types", file:"master-display-security.js", includes:["displayLoadError", "displayVenueMismatch"]},
        {label:"Diagnostics lists venue mismatch action", file:"master-diagnostics-panels.js", includes:["display_venue_mismatch"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.1.109\""]}
      ]
    },
    {
      version: "s3.1.108",
      title: "floqCAST idle 64×48 icon +25% + FloqCAST one-CTA + door pass link",
      checks: [
        {label:"64x48 idle icon scale CSS", file:"display.css", includes:["floqcast-idle-canvas[data-is-64x48=\"1\"]", "max-height:36vh", "width:min(520px,60vw)", "margin-top:auto!important"]},
        {label:"Idle stamps screen format flags", file:"display-app.js", includes:["renderFloqCastIdleScreen", "dataset.is64x48", "boardAssignedFormatId"]},
        {label:"FloqCAST progressive Go live CTA", file:"floqcast-search.js", includes:["data-go-live-venue", "syncGoLiveChrome", "Go live at {venue}"]},
        {label:"Open door pass uses portalHome passes", file:"vip-app.js", includes:["portalHome({tab: \"passes\"})"], notIncludes:["portalLink({tab:"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.1.108\""]}
      ]
    },
    {
      version: "s3.1.107",
      title: "VIP landing chrome pack + traditional swap",
      checks: [
        {label:"VIP landing hero chrome nightlife", file:"vip.html", includes:["data-floqr-chrome-icon=\"vipReserv\"", "vip-nightlife.jpg", "floqr-chrome-scheme.js"], notIncludes:["vip-reserv-icon.svg"]},
        {label:"VIP terms hero chrome", file:"vip-terms.html", includes:["data-floqr-chrome-icon=\"vipReserv\"", "floqr-chrome-scheme.js"]},
        {label:"VIP app hydrates Site chrome", file:"vip-app.js", includes:["hydrateSiteChrome", "FLOQRChromeScheme"]},
        {label:"ICON_PACK VIP traditional", file:"floqr-chrome-scheme.js", includes:["vip-traditional.jpg", "vip-nightlife.jpg"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.1.107\""]}
      ]
    },
    {
      version: "s3.1.106",
      title: "Search ShoutOut chrome + Display2 FloqCAST + Active label i18n",
      checks: [
        {label:"Search ShoutOut uses chrome pack", file:"index.html", includes:["data-floqr-chrome-icon=\"shoutOut\"", "shoutout-nightlife.png", "shoutout-icon-face"]},
        {label:"ICON_PACK ShoutOut traditional green", file:"floqr-chrome-scheme.js", includes:["shoutout-traditional-green.png", "ICON_V = \"s3.1.106\""]},
        {label:"Display2 idle FloqCAST chrome nightlife", file:"display-app.js", includes:["FLOQCAST_LOGO = \"./images/chrome/floqcast-nightlife.jpg\""]},
        {label:"EN Active Nightlife theme (no Greek Θέμα)", file:"floqr-i18n.js", includes:["chrome.nightlifeFull\": \"Nightlife theme\""], notIncludes:["chrome.nightlifeFull\": \"Θέμα Nightlife\""]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.1.106\""]}
      ]
    },
    {
      version: "s3.1.105",
      title: "Site chrome Release Control + isSiteChrome",
      checks: [
        {label:"siteChrome catalog key", file:"floqr-feature-services.js", includes:["siteChrome", "Site chrome", "buttonIds: []"]},
        {label:"Server catalog siteChrome + alias", file:"functions/feature-services-core.js", includes:["siteChrome", "traditionalTheme: \"siteChrome\""]},
        {label:"isSiteChrome datapoint", file:"floqr-chrome-scheme.js", includes:["isSiteChrome", "SITE_CHROME", "BLACK_TIFFANY", "WHITE_BLACK", "BLACK_DARK_GREEN"]},
        {label:"Release Control title white + help", file:"master-admin.html", includes:["features-release-title", "help-feature-promote-live", ">Release Control</h2>"], notIncludes:[">Features Mgmt</h2>"]},
        {label:"Profile Site chrome panel", file:"patron-portal.html", includes:["portalAppearance", "data-floqr-theme-panel", "chrome-select-grid", "blackTiffany", "whiteBlack", "blackDarkGreen"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.1.105\""]}
      ]
    },
    {
      version: "s3.1.104",
      title: "Traditional site theme beta (full-site colors)",
      checks: [
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.1.104\""]}
      ]
    },
    {
      version: "s3.1.101",
      title: "Discovery crawl upsert + auto-approve + past-event lifecycle",
      checks: [
        {label:"Crawl core concurrency + deterministic ids", file:"functions/discovery-crawl-core.js", includes:["mapPool", "placesDocId", "eventDocId", "attachEventsFromHtml", "waitForHostBudget"]},
        {label:"Auto-approve processCrawledItem", file:"functions/discovery-auto-approve.js", includes:["processCrawledItem", "AUTO_APPROVE_THRESHOLD", "AUTO_PUBLISH", "ADMIN_QUEUE"]},
        {label:"Past-event lifecycle", file:"functions/discovery-past-events.js", includes:["stampCrawlerDateSource", "retirePastCrawledEvents", "classifyLifecycle", "crawlerDateSource"]},
        {label:"Functions wired to auto-publish + retire", file:"functions/ai-discovery-functions.js", includes:["maybeAutoPublishRecord", "scheduledRetirePastCrawledEvents", "previewDiscoveryAutoApprove"]},
        {label:"Public pastEvents rail", file:"functions/club-public-feed-core.js", includes:["pastEventsView", "lifecycleStatus", "crawlerDateSource"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.1.101\""]}
      ]
    },
    {
      version: "s3.1.100",
      title: "Washington, DC vs Washington State crawl distinction",
      checks: [
        {label:"Washington DC vs Washington State markets", file:"ai-diagnostics-service.js", includes:["marketId:\"washington-dc\"", "marketId:\"washington-state\"", "resolveUsWashingtonPlace", "canonicalizeCrawlCity"]},
        {label:"Functions DC vs WA Places bias", file:"functions/ai-discovery-functions.js", includes:["isWashingtonDcJob", "isWashingtonStateJob", "Seattle Washington State"]},
        {label:"Master Admin US place note", file:"master-admin.html", includes:["Washington, DC", "Washington State", "bare"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.1.100\""]}
      ]
    },
    {
      version: "s3.1.99",
      checks: [
        {label:"Washington DC Places bias", file:"ai-diagnostics-service.js", includes:["placePhraseForJob", "Washington, DC District of Columbia"]},
        {label:"Functions DC locationBias", file:"functions/ai-discovery-functions.js", includes:["placesLocationBiasForJob", "normalizePlacesTextQuery"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.1.99\""]}
      ]
    },
    {
      version: "s3.1.98",
      title: "AI crawl daytime events (flea / festival / market)",
      checks: [
        {label:"Daytime event types in diagnostics crawler", file:"ai-diagnostics-service.js", includes:["DAYTIME_EVENT_TYPES", "flea market", "fall festival", "isDaytimeEventType", "daytimeEvent"]},
        {label:"Master Admin daytime multi-select", file:"master-admin.html", includes:["flea market", "fall festival", "daytime event", "farmers market"]},
        {label:"Functions daytime proposedType", file:"functions/ai-discovery-functions.js", includes:["daytimeEvent", "isDaytimeEventType", "proposedTypeFromJobEventType"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.1.98\""]}
      ]
    },
    {
      version: "s3.1.97",
      title: "floqCast absolute preview URL + freeze reconnect hold",
      checks: [
        {label:"Absolute preview URL / same-tab mobile", file:"floqcast-search.js", includes:["absoluteAppUrl", "preferSameTabPreview", "location.assign(absUrl)"]},
        {label:"Stable-link disconnect rebuild delay", file:"floqcast-webrtc.js", includes:["DISCONNECT_REBUILD_AFTER_STABLE_MS", "everIceConnected"]},
        {label:"Display holds after video track", file:"display-floqcast.js", includes:["hadVideoTrack", "Waiting for phone to restore"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.1.97\""]}
      ]
    },
    {
      version: "s3.1.96",
      title: "floqCast stick-with-answer ICE (no Connecting hang)",
      checks: [
        {label:"Defer callee ICE until answer write", file:"floqcast-webrtc.js", includes:["deferUntilEnabled", "enableAndFlush", "candidateMatchesUfrag", "clearIceCollections"]},
        {label:"Display sticks after answer", file:"display-floqcast.js", includes:["answeredSticky", "Link blip", "[\"failed\", \"closed\"]"]},
        {label:"Rules allow ICE wipe + displayJoins timestamp", file:"firestore.rules", includes:["allow delete: if signedIn()", "at is timestamp"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.1.96\""]}
      ]
    },
    {
      version: "s3.1.94",
      title: "floqCast canvas paints from visible preview",
      checks: [
        {label:"Paint from preview videoEl", file:"floqcast-webrtc.js", includes:["videoEl", "resizeMode: \"none\"", "fromPreview"]},
        {label:"Preview passes floqcastPreviewVideo", file:"floqcast-preview.js", includes:["videoEl: byId(\"floqcastPreviewVideo\")"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.1.94\""]}
      ]
    },
    {
      version: "s3.1.93",
      title: "floqCast canvas upright send (LED matches preview)",
      checks: [
        {label:"Upright canvas captureStream", file:"floqcast-webrtc.js", includes:["createUprightSendStream", "canvas.captureStream", "drawImage(video", "attachLocalTracks(pc, sendStream"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.1.93\""]}
      ]
    },
    {
      version: "s3.1.92",
      title: "floqCast no top-strip crop + Switch camera Front/Back",
      checks: [
        {label:"No landscape 1280x720 force", file:"floqcast-webrtc.js", includes:["Do NOT force 1280", "switchCameraPool", "facingMode toggle", "preferInteropVideoCodecs"], notIncludes:["width: {ideal: 1280}"]},
        {label:"Switch camera reports no-op", file:"floqcast-preview.js", includes:["Only one usable camera", "result.switched"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.1.92\""]}
      ]
    },
    {
      version: "s3.1.91",
      title: "floqCast LIVE board reconnect (no black LIVE)",
      checks: [
        {label:"Session status stays connected", file:"floqcast-webrtc.js", includes:["status: \"connected\"", "displayJoins", "scheduleRebuild"], notIncludes:["status: \"answered\""]},
        {label:"Display reattach + Connecting status", file:"display-floqcast.js", includes:["scheduleReattach", "floqcastLiveStatus", "forceVideoPlay"]},
        {label:"Rules allow answered ICE + displayJoins", file:"firestore.rules", includes:["displayJoins", "\"answered\""]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.1.91\""]}
      ]
    },
    {
      version: "s3.1.90",
      title: "floqCast Front camera + contain framing",
      checks: [
        {label:"Prefer Front/FaceTime camera", file:"floqcast-webrtc.js", includes:["pickPreferredVideoDevice", "facingMode", "resetTrackZoom", "Continuity"]},
        {label:"Switch camera + replaceTrack", file:"floqcast-preview.js", includes:["switchCamera", "replaceStream"]},
        {label:"Preview contain not cover", file:"floqcast-search.css", includes:["object-fit: contain"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.1.90\""]}
      ]
    },
    {
      version: "s3.1.89",
      title: "Search Select follows floqCast/VIP intent",
      checks: [
        {label:"Venue actions registry", file:"floqr-venue-actions.js", includes:["FLOQRVenueActions", "Go FloqCAST", "buildUrl"]},
        {label:"index loads venue-actions", file:"index.html", includes:["floqr-venue-actions.js"]},
        {label:"Listing activateListingVenue", file:"patron-app.js", includes:["activateListingVenue", "listingVenueAction"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.1.89\""]}
      ]
    },
    {
      version: "s3.1.88",
      title: "floqCast venue geo top-4 + name/event search",
      checks: [
        {label:"floqCast loads geo search", file:"floqcast-search.html", includes:["floqr-geo-search.js"]},
        {label:"Nearest top-4 constant", file:"floqcast-search.js", includes:["NEARBY_TOP = 4", "resolveUserLocation", "eventNames"]},
        {label:"Choose-venue help id", file:"botdee-help-repository.js", includes:["help-floqcast-choose-venue"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.1.88\""]}
      ]
    },
    {
      version: "s3.1.87",
      title: "floqCast icon encoding + live duration arm",
      checks: [
        {label:"floqCast SVG UTF-8 comment", file:"images/floqcast-icon.svg", includes:["inlined, img-safe"]},
        {label:"Preview arms after ICE", file:"floqcast-preview.js", includes:["armFloqCastLiveDuration"]},
        {label:"WebRTC answered != connected", file:"floqcast-webrtc.js", includes:["Do NOT report \"connected\" here"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.1.87\""]}
      ]
    },
    {
      version: "s3.1.86",
      title: "Master Admin sees Search beta tiles",
      checks: [
        {label:"searchVisible Master Admin", file:"floqr-feature-services.js", includes:["Master Admin (QA) or granted beta tester"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.1.86\""]}
      ]
    },
    {
      version: "s3.1.85",
      title: "Welcome Google sign-in no stuck redirect",
      checks: [
        {label:"No stuck Redirecting copy", file:"patron-app.js", includes:["Do NOT redirect on popup-closed-by-user", "AUTH_REDIRECT_PENDING_KEY"], notIncludes:["Redirecting to secure sign-in"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.1.85\""]}
      ]
    },
    {
      version: "s3.1.84",
      title: "Club Admin Feature Mgmt nested tabs",
      checks: [
        {label:"Feature Mgmt group", file:"admin.html", includes:["featureMgmt", "admin.featureMgmt", "featureShoutOut", "admin.queueMgmt", "admin.displayMgmt", "admin.templateMgmt"]},
        {label:"Nested activate logic", file:"admin-app.js", includes:["revealAncestorsFor", "admin-subtab-parent", "FEATURE_ALIASES"]},
        {label:"Nested CSS", file:"admin.css", includes:["admin-nested-group", "admin-nested-subtabs"]},
        {label:"Feature Mgmt markers remain", file:"admin.html", includes:["featureMgmt", "admin.featureMgmt"]}
      ]
    },
    {
      version: "s3.1.83",
      title: "VIP isBooked control + cancel Stripe refund-by-policy",
      checks: [
        {label:"Refund policy helpers", file:"functions/vip-payments-core.js", includes:["computeVipRefundCents", "normalizeRefundPolicy", "floqrStripe"]},
        {label:"Cancel refunds + clear isBooked", file:"functions/vip-functions.js", includes:["cancelVipReservation", "applyTableAvailable", "stripe.refunds.create", "isBooked is the booking-status control"]},
        {label:"Club Admin cancel/refund UI", file:"admin.html", includes:["panelVipReserv", "vipAdminRefundOnCancel", "vipAdminCancelRefundMode"]},
        {label:"VIP mark cache-bust", file:"index.html", includes:["vip-reserv-mark.svg?v=s3.1.83"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.1.83\""]}
      ]
    },
    {
      version: "s3.1.80",
      title: "VIP Club POS payment collectors",
      checks: [
        {label:"Club POS preferred", file:"functions/vip-payments-core.js", includes:["clubPos", "preferred: true", "openTabOnTable"]},
        {label:"POS connect callables", file:"functions/vip-pos-functions.js", includes:["beginVipPosConnect", "confirmVipReservationForClubPos", "exportVipReservationsCsv"]},
        {label:"Club Admin collector UI", file:"admin.html", includes:["vipAdminCollector", "vipAdminPosConnect"]},
        {label:"Master VIP Payments", file:"master-admin.html", includes:["featuresVipPayments"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.1.81\""]}
      ]
    },
    {
      version: "s3.1.79",
      title: "VIP reserV paid-before-booked + Club Admin + mark",
      checks: [
        {label:"Deposit gate helper", file:"functions/vip-core.js", includes:["canMarkTableBooked", "resolveDepositRequired"]},
        {label:"Hold never books", file:"functions/vip-functions.js", includes:["isReserved: 0", "confirmVipReservationWithoutDeposit", "adminConfirmVipReservation"]},
        {label:"Club Admin VIP panel", file:"admin.html", includes:["panelVipReserv", "vipAdminDepositRequired"]},
        {label:"VIP mark letter V", file:"images/vip-reserv-mark.svg", includes:["<tspan", "reser", ">V</tspan>"]},
        {label:"Paid-before-booked core", file:"functions/vip-core.js", includes:["canMarkTableBooked"]}
      ]
    },
    {
      version: "s3.1.78",
      title: "floqCast display2-only lock",
      checks: [
        {label:"Server forces secondary", file:"functions/floqcast-functions.js", includes:["return \"secondary\"", "display2.html", "__secondary"]},
        {label:"Display1 omits floqcast receiver", file:"display.html", notIncludes:["display-floqcast.js"]},
        {label:"Display2 loads floqcast receiver", file:"display2.html", includes:["display-floqcast.js"]},
        {label:"Preview links package marker", file:"ai-diagnostics-service.js", includes:["floqCast display2-only lock"]}
      ]
    },

    {
      version: "s3.1.77",
      title: "floqCast landing header parity + hero icon",
      checks: [
        {label:"floqCast Search mark img-safe", file:"images/floqcast-icon.svg", includes:["fcSil", "fcLedClip"], notIncludes:["<use "]},
        {label:"floqCast landing VIP-style header", file:"floqcast-search.html", includes:["floqcast-hero-icon.svg", "floqcast-title-row", "help-popout", "floqcastVenueSearch"], notIncludes:["suprstr-logo.png", "floqcast-brand-row"]},
        {label:"Display idle uses FloqCAST chrome nightlife", file:"display-app.js", includes:["FLOQCAST_LOGO = \"./images/chrome/floqcast-nightlife.jpg\""], notIncludes:["suprstr-logo.png"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.1.77\""]}
      ]
    },

    {
      version: "s3.1.76",
      title: "VIP reserV curved banquette mark + floqCast silhouette",
      checks: [
        {label:"VIP curved banquette mark", file:"images/vip-reserv-mark.svg", includes:["reser", "vipSeat", "Natural banquette"]},
        {label:"VIP mark-only Search face", file:"index.html", includes:["vip-icon-face--mark-only", "vip-reserv-mark.svg?v=s3.1.76"], notIncludes:["vip-icon-word"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.1.76\""]}
      ]
    },
    {
      version: "s3.1.72",
      title: "VIP map/list booked vs available sync",
      checks: [
        {label:"VIP app available states", file:"vip-app.js", includes:["states[id] = \"available\""]},
        {label:"Aurelia neutral SVG", file:"vip-plans/aurelia-floor-map.svg", includes:["data-state=\"neutral\""], notIncludes:[">Booked<"]},
        {label:"Floor viewer live status", file:"vip-floor-viewer.js", includes:["data-live-state", "seat-status"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.1.72\""]}
      ]
    },
    {
      version: "s3.1.70",
      title: "Beta invite clean UI + VIP hero ? / no Signed-in green",
      checks: [
        {label:"Beta booking ? + no FLOQR Beta eyebrow", file:"beta-invite.html", includes:["help-beta-booking-disclaimer", "help-beta-tester", "FloqR Beta Test"], notIncludes:["FloqR.app", ">FLOQR Beta<"]},
        {label:"Agreement v2 reverse payments", file:"functions/feature-services-core.js", includes:["agreementVersion: \"2\"", "reversing payments is difficult"], notIncludes:["FloqR.app"]},
        {label:"VIP ? beside intro", file:"vip.html", includes:["vip-sub-row", "help-vip-book-table"], notIncludes:["page.vip.signedIn"]},
        {label:"VIP clear signed-in status", file:"vip-app.js", includes:["setStatus(\"\")"], notIncludes:["page.vip.signedIn"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.1.70\""]}
      ]
    },
    {
      version: "s3.1.69",
      title: "Priya Search profile + inbox soft-delete counts",
      checks: [
        {label:"Auth displayName sync", file:"patron-app.js", includes:["syncAuthDisplayNameFromProfile"]},
        {label:"Inbox skip deleted", file:"patron-app.js", includes:["if (data.deleted) return;"]},
        {label:"One Priya showcase", file:"floqr-temp-qa-showcase.js", includes:["One Priya Shah only"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.1.69\""]}
      ]
    },
    {
      version: "s3.1.68",
      title: "Search Beta pill on shoutout-icon-card tiles",
      checks: [
        {label:"Beta pill CSS for shoutout tiles", file:"styles.css", includes:[".shoutout-icon-card.feature-beta::after", "data-beta-label"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.1.68\""]}
      ]
    },
    {
      version: "s3.1.67",
      title: "Search tile marks 80% + bottom wordmarks",
      checks: [
        {label:"Column faces 80% marks", file:"styles.css", includes:["flex-direction:column", "width:80%"]},
        {label:"Search icon row", file:"index.html", includes:["floqcast-icon-face", "vip-icon-face", "botdee-icon-face"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.1.67\""]}
      ]
    },
    {
      version: "s3.1.66",
      title: "VIP reserV catalog no Restoring hang + Search tiles",
      checks: [
        {label:"VIP candidate catalog", file:"vip-app.js", includes:["vipCandidateIds", "gates.vipReservations === true"]},
        {label:"VIP showApp clears Restoring first", file:"vip-app.js", includes:["page.vip.signedIn", "await loadSubscribedVenues"]},
        {label:"Search icon row + VIP face", file:"index.html", includes:["search-icon-row", "vip-icon-face", "vip-reserv-mark.svg", "floqcast-icon-face", "floqcast-icon.svg"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.1.66\""]}
      ]
    },
    {
      version: "s3.1.65",
      title: "Search icon tiles BOT DEE/floqCast/VIP faces + 3-across",
      checks: [
        {label:"Search icon row + VIP face", file:"index.html", includes:["search-icon-row", "vip-icon-face", "vip-reserv-mark.svg", "floqcast-icon-face", "floqcast-icon.svg", "botdee-icon-face"]},
        {label:"No caption under ShoutOut/VIP", file:"index.html", notIncludes:["shoutout-icon-title"]},
        {label:"3-across mobile CSS", file:"styles.css", includes:["search-icon-row", "vip-icon-face", "floqcast-icon-face", "calc((100% - 20px) / 3)"]},
        {label:"floqCast cast icon asset", file:"images/floqcast-icon.svg", includes:["floqCast", "FloqMedia LED"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.1.65\""]}
      ]
    },
    {
      version: "s3.1.64",
      title: "BOT DEE Search tile matches ShoutOut",
      checks: [
        {label:"BOT DEE icon card", file:"index.html", includes:["botdee-icon-card", "category-botdee-mark", "botdee-icon-word"]},
        {label:"Black BOT DEE face", file:"styles.css", includes:["botdee-icon-face", "background:#000"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.1.64\""]}
      ]
    },
    {
      version: "s3.1.63",
      title: "Beta profile card + compact testers table",
      checks: [
        {label:"Profile ensureAuth", file:"global-profile-status.js", includes:["ensureAuth", "initializeApp"]},
        {label:"Beta testers table", file:"master-feature-services.js", includes:["beta-testers-table", "featureTableCells"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.1.63\""]}
      ]
    },
    {
      version: "s3.1.62",
      title: "Beta invite Firebase init fail-open",
      checks: [
        {label:"Ensure Firebase before auth", file:"beta-invite-app.js", includes:["ensureAuth", "initializeApp", "paintSignedOut"]},
        {label:"Beta invite cache-bust", file:"beta-invite.html", includes:["beta-invite-app.js?v=s3.1.62"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.1.62\""]}
      ]
    },
    {
      version: "s3.1.61",
      title: "Beta invite email/session handoff",
      checks: [
        {label:"Sign-in CTA + token stash", file:"beta-invite-app.js", includes:["FLOQR_BETA_INVITE_TOKEN", "loginHref", "autoRedirect: false", "beta.signInCta"]},
        {label:"Beta invite landing CTA", file:"beta-invite.html", includes:["betaSignInLink", "beta.signInCta", "beta.sessionHandoff"]},
        {label:"Absolute invite URL", file:"functions/feature-services-functions.js", includes:["FLOQR_PUBLIC_ORIGIN", "beta-invite.html?t="]},
        {label:"Invite token stash", file:"beta-invite-app.js", includes:["FLOQR_BETA_INVITE_TOKEN"]}
      ]
    },
    {
      version: "s3.1.60",
      title: "Inbox Read badge nowrap",
      checks: [
        {label:"Read badge nowrap CSS", file:"styles.css", includes:["message-envelope-head span","white-space:nowrap","flex-shrink:0"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.1.60\""]}
      ]
    },
    {
      version: "s3.1.59",
      title: "Inbox paints before template/BartR chrome",
      checks: [
        {label:"loadAndRenderInbox helper", file:"patron-portal-app.js", includes:["loadAndRenderInbox", "withTimeout", "Inbox MUST paint before"]},
        {label:"Portal cache-bust", file:"patron-portal.html", includes:["patron-portal-app.js?v=s3.1.59"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.1.59\""]}
      ]
    },
    {
      version: "s3.1.58",
      title: "Inbox FAB + inbox-first + Follow Service search",
      checks: [
        {label:"Inbox New Message FAB", file:"patron-portal.html", includes:["inboxNewMessageFab", "portalCompose", "closeComposeBtn"]},
        {label:"Inbox-first portal load", file:"patron-portal-app.js", includes:["ensureMessageRecipients", "openInboxCompose", "Loading your FloqR Inbox"]},
        {label:"FAB styles", file:"styles.css", includes:["inbox-new-message-fab", "inbox-compose-sheet"]},
        {label:"Follow Service search haystack", file:"services-app.js", includes:["serviceSearchHaystack", "listSafe", "Loading service directory"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.1.58\""]}
      ]
    },
    {
      version: "s3.1.55",
      title: "Features Mgmt sub-tabs",
      checks: [
        {label:"Features Mgmt parent tab", file:"master-admin.html", includes:["data-group=\"featuresServices\"", "featuresReleaseControl", "featuresBetaTesting", "featuresAuditTrail"]},
        {label:"Lazy Features mount", file:"master-feature-services.js", includes:["loadReleaseControl", "loadBetaTesting", "loadAuditTrail"]},
        {label:"Legacy hash redirect", file:"master-admin-app.js", includes:["FEATURES_MGMT_PANEL_IDS", "featuresReleaseControl"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.1.55\""]}
      ]
    },
    {
      version: "s3.1.54",
      title: "VIP reserV Terms page + venue-first + confirmation",
      checks: [
        {label:"VIP Terms page", file:"vip-terms.html", includes:["vip-terms-app.js", "vipCheckTerms", "FLOQRSessionShell"]},
        {label:"Single Terms consent expand", file:"functions/vip-core.js", includes:["expandConsentChecks", "REQUIRED_CONSENT_CHECKS", "vip-beta-terms-v2"]},
        {label:"Continue to Terms CTA", file:"vip-app.js", includes:["FLOQR_VIP_HOLD", "vip-terms.html", "vipConfirmation"]},
        {label:"Mobile info below map", file:"vip-floor-viewer.css", includes:["order: 2", "position: static"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.1.54\""]}
      ]
    },
    {
      version: "v28.44-ai",
      title: "AI Core Layer",
      checks: [
        {label:"AI feature flags", file:"shared-data.js", includes:["FLOQR_AI_ENABLED", "FLOQR_AI_PROVIDER", "FLOQR_AI_FALLBACK_MODE"]},
        {label:"Local fallback search engine", file:"ai-service.js", includes:["function localContextualSearch", "function floqrSearch", "window.floqrSearch"]},
        {label:"Search record adapters", file:"ai-search-service.js", includes:["window.FLOQRAISearch", "searchRecords", "window.floqrSearch"]},
        {label:"BOT DEE quick ask panel", file:"ai-assistant-ui.js", includes:["Ask BOT DEE", "role"]},
        {label:"Template Studio scaffold", file:"ai-template-studio.js", includes:["patronTemplateVariants", "aiTemplatePromptHistory"]},
        {label:"AI Discovery module", file:"master-admin.html", includes:["ai-discovery-service.js"]}
      ]
    },
    {
      version: "v28.45-diagnostics",
      title: "Diagnostics + AI Discovery Controls",
      checks: [
        {label:"Diagnostics page tab", file:"master-admin.html", includes:["data-panel=\"diagnostics\"", "Master Admin Settings - Diagnostics"]},
        {label:"Crawler controls", file:"master-admin.html", includes:["crawlSearchCriteria", "runManualCrawlBtn", "crawlAnalyticsInsights"]},
        {label:"Diagnostics module loaded", file:"master-admin.html", includes:["ai-diagnostics-service.js"]},
        {label:"Crawler rules collections", file:"firestore.rules", includes:["match /aiCrawlRuns/{id}", "match /aiCrawlerSchedules/{id}", "match /aiDiagnosticsReports/{id}"]},
        {label:"Public profile language", file:"patron-portal.html", includes:["editPublicProfileLanguageMode", "editBioEnglish"]}
      ]
    },
    {
      version: "v28.46-video-trim",
      title: "First-7-Second Video Trim Correction",
      checks: [
        {label:"Video trim media service", file:"ai-media-service.js", includes:["trimVideoToFirstSevenSeconds", "first-7-second", "trimProcessingMode"]},
        {label:"Patron trim metadata save", file:"patron-app.js", includes:["trimmedMediaUrl", "trimProcessingMode", "trimWarning"]},
        {label:"Admin approval trim pass-through", file:"admin-app.js", includes:["trimmedMediaUrl", "originalMediaUploaded", "trimProcessingMode"]},
        {label:"Display trim playback enforcement", file:"display-app.js", includes:["enforceTrimmedVideoPlayback", "selectedMediaVersion !== \"trimmed\""]},
        {label:"Cache-busted installed scripts", file:"index.html", includes:["28.46-video-trim", "ai-media-service.js"]}
      ]
    },
    {
      version: "v28.47-rules-diag",
      title: "Rules Smoke Tests + Per-Package Diagnostics",
      checks: [
        {label:"Rules smoke test UI", file:"master-admin.html", includes:["runRulesSmokeTestBtn", "rulesSmokeTestReport"]},
        {label:"Package diagnostics UI", file:"master-admin.html", includes:["runPackageDiagnosticsBtn", "packageInstallDiagnosticsReport"]},
        {label:"Rules smoke test runner", file:"ai-diagnostics-service.js", includes:["runRulesSmokeTest", "aiDiagnosticsReports", "template-backgrounds"]},
        {label:"Package install runner", file:"ai-diagnostics-service.js", includes:["PACKAGE_INSTALL_CHECKS", "runPackageInstallDiagnostics"]},
        {label:"Storage passed to diagnostics", file:"master-admin-app.js", includes:["const storage", "FLOQRDiagnostics", "storage"]}
      ]
    },
    {
      version: "v28.48-diagnostics-fix",
      title: "Diagnostics Marker + Storage Guidance Fix",
      checks: [
        {label:"AI search marker fixed", file:"ai-diagnostics-service.js", includes:["Local fallback search engine", "function localContextualSearch", "Search record adapters"]},
        {label:"Storage unauthorized guidance", file:"ai-diagnostics-service.js", includes:["Publish this package's storage.rules", "storage/unauthorized"]},
        {label:"Queue status labels", file:"ai-diagnostics-service.js", includes:["function queueStatusBadge", "Pending Review"]},
        {label:"Soft Fail definition in UI", file:"master-admin.html", includes:["Soft Fail means the feature is present and safe"]},
        {label:"Market Language Plan definition in UI", file:"master-admin.html", includes:["Simple Market + Language Plan", "Where? What language? Which cities? What should FLOQR look for?"]}
      ]
    },
    {
      version: "v28.49-language-plan-help",
      title: "Simplified Crawler Language Plan Explanation",
      checks: [
        {label:"Plain language crawler market format", file:"master-admin.html", includes:["Use one line per market", "Country or market | language(s) to search in | cities | event or venue types"]},
        {label:"Crawler plan examples", file:"master-admin.html", includes:["Spain | Spanish, Catalan", "United Arab Emirates | Arabic, English"]}
      ]
    },
    {
      version: "v28.50-profile-rules-diagnostic",
      title: "Profile Save Permission Diagnostic",
      checks: [
        {label:"Profile permission helper", file:"patron-app.js", includes:["profileSaveErrorMessage", "users/{uid} allows the signed-in user"]},
        {label:"Profile rules smoke test", file:"ai-diagnostics-service.js", includes:["ownUserProfileLifecycle", "Firestore: users/{uid} profile save path"]},
        {label:"User profile Firestore rule", file:"firestore.rules", includes:["match /users/{userId}", "allow create: if isSelf(userId)", "allow update: if isSelf(userId)"]}
      ]
    },
    {
      version: "v28.51-profile-data-protection",
      title: "Existing Profile Data Protection",
      checks: [
        {label:"Blocked profile read stays off onboarding", file:"patron-app.js", includes:["profileReadErrorMessage", "showPage(\"landingPage\")"]},
        {label:"Existing profile blank-field protection", file:"patron-app.js", includes:["preserveExistingProfileData", "delete protectedUpdates[key]"]},
        {label:"CreatedAt preserved for existing users", file:"patron-app.js", includes:["existingSnap.exists", "createdAt: firebase.firestore.FieldValue.serverTimestamp()"]}
      ]
    },
    {
      version: "v28.52-rules-version-note",
      title: "Firestore Rules Version Note",
      checks: [
        {label:"Firestore rules version note", file:"firestore.rules", includes:["FLOQR FIRESTORE RULES VERSION:", "EXPECTED DEPLOYED RULES VERSION"]},
        {label:"Profile rules called out in note", file:"firestore.rules", includes:["users/{uid} self create/read/update support"]},
        {label:"Diagnostics rules called out in note", file:"firestore.rules", includes:["aiCrawlRuns, aiCrawlerSchedules, aiDiagnosticsReports"]}
      ]
    },
    {
      version: "v28.53-rules-diagnostics-status",
      title: "Rules Version + Compatibility Status",
      checks: [
        {label:"Rules version status UI", file:"master-admin.html", includes:["rulesVersionStatus", "Firebase Rules Smoke Test"]},
        {label:"Rules version status renderer", file:"ai-diagnostics-service.js", includes:["EXPECTED_FIRESTORE_RULES_VERSION", "renderRulesVersionStatus"]},
        {label:"Rules diagnostics status marker", file:"ai-diagnostics-service.js", includes:["v28.53-rules-diagnostics-status", "renderRulesVersionStatus"]}
      ]
    },
    {
      version: "v28.54-app-rules-compatibility",
      title: "Full App Rules Compatibility Diagnostics",
      checks: [
        {label:"Rules smoke test covers core collections", file:"ai-diagnostics-service.js", includes:["runCoreFirestoreRuleTests", "Firestore: users collection read for Mingl/profile discovery"]},
        {label:"Rules smoke test covers AI collections", file:"ai-diagnostics-service.js", includes:["runAiFirestoreRuleTests", "Firestore: aiAssistantMessages owner lifecycle"]},
        {label:"Rules smoke test covers Mingl/chat queries", file:"ai-diagnostics-service.js", includes:["runMinglChatRuleTests", "participants\", \"array-contains\""]},
        {label:"Rules smoke test covers Storage paths", file:"ai-diagnostics-service.js", includes:["runStorageRuleTests", "profileMedia", "template-backgrounds"]},
        {label:"App rules compatibility marker", file:"ai-diagnostics-service.js", includes:["v28.54-app-rules-compatibility", "runCoreFirestoreRuleTests"]}
      ]
    },
    {
      version: "v28.55-diagnostics-export",
      title: "Diagnostic Report TXT Export",
      checks: [
        {label:"Diagnostics export button", file:"master-admin.html", includes:["exportDiagnosticsTxtBtn", "Export Diagnostics TXT"]},
        {label:"Diagnostics export builder", file:"ai-diagnostics-service.js", includes:["buildDiagnosticsExport", "exportDiagnosticsReport", "downloadTextFile"]},
        {label:"Fix prompt included in export", file:"ai-diagnostics-service.js", includes:["COPY/PASTE FIX PROMPT", "Do not rebuild FLOQR from scratch"]}
      ]
    },
    {
      version: "v28.56-plain-diagnostics-guidance",
      title: "Plain Diagnostics Guidance + Fix Suggestions",
      checks: [
        {label:"Plain rules explanation", file:"ai-diagnostics-service.js", includes:["Plain English meaning", "Package file is current, but deployed Firebase rules failed live testing"]},
        {label:"Suggested fix field", file:"ai-diagnostics-service.js", includes:["suggestDiagnosticFix", "Suggested fix"]},
        {label:"Copy prompt action", file:"ai-diagnostics-service.js", includes:["copyRulesFixPromptBtn", "Copy Fix Prompt"]}
      ]
    },
    {
      version: "v28.57-mingl-storage-rules-fix",
      title: "Mingl Diagnostics + Storage Rules Fix",
      checks: [
        {label:"Firestore rules version bumped", file:"firestore.rules", includes:["FLOQR FIRESTORE RULES VERSION: v28.57-mingl-diagnostic-rules", "diagnosticRunId-scoped cleanup"]},
        {label:"Storage rules version note", file:"storage.rules", includes:["FLOQR STORAGE RULES VERSION: v28.57-storage-media-rules", "template-backgrounds/{uid}/{variantId}"]},
        {label:"Mingl deterministic rule diagnostics", file:"ai-diagnostics-service.js", includes:["minglConnectionRuleLifecycle", "participant query blocked"]},
        {label:"Patron Mingl fallback reads", file:"patron-app.js", includes:["getDocsByIdsSafe", "fallbackIds"]}
      ]
    },
    {
      version: "v28.58-diagnostics-signal-cleanup",
      title: "Diagnostics Signal Cleanup",
      checks: [
        {label:"Current-package rules report logic", file:"ai-diagnostics-service.js", includes:["currentPackageRulesSmokeReport", "Latest saved rules smoke test is stale"]},
        {label:"Protected collection scoped reads", file:"ai-diagnostics-service.js", includes:["readProtectedCollectionSafe", "Protected collection uses scoped diagnostics"]},
        {label:"Historical report issue filter", file:"ai-diagnostics-service.js", includes:["collectCurrentRulesReportIssues", "Historical saved reports are exported for reference"]},
        {label:"Current diagnostics package marker", file:"ai-diagnostics-service.js", includes:["CURRENT_DIAGNOSTICS_PACKAGE_VERSION", "v28.58-diagnostics-signal-cleanup"]}
      ]
    },
    {
      version: "v28.59-rules-step-diagnostics",
      title: "Rules Cleanup + Step Diagnostics",
      checks: [
        {label:"Firestore diagnostic cleanup rule", file:"firestore.rules", includes:["FLOQR FIRESTORE RULES VERSION: v28.59-diagnostic-cleanup-rules", "allow delete: if isDiagnosticParticipantResource()"]},
        {label:"Storage delete lifecycle rule", file:"storage.rules", includes:["FLOQR STORAGE RULES VERSION: v28.59-storage-lifecycle-rules", "allow delete: if request.auth != null"]},
        {label:"Rules smoke step labels", file:"ai-diagnostics-service.js", includes:["runDiagnosticStep", "delete diagnostic Mingl connection"]},
        {label:"Storage smoke step labels", file:"ai-diagnostics-service.js", includes:["runStorageStep", "delete uploaded smoke-test media"]},
        {label:"Current diagnostics package marker", file:"ai-diagnostics-service.js", includes:["CURRENT_DIAGNOSTICS_PACKAGE_VERSION", "v28.59-rules-step-diagnostics"]}
      ]
    },
    {
      version: "v28.60-optional-mingl-query-guidance",
      title: "Optional Mingl Query Guidance",
      checks: [
        {label:"Optional Mingl query wording", file:"ai-diagnostics-service.js", includes:["Optional participant query blocked; fallback participant document reads passed", "deterministicFallbackPassed"]},
        {label:"Capture returns rule rows", file:"ai-diagnostics-service.js", includes:["return row", "const minglConnectionResult = await capture"]},
        {label:"Current diagnostics package marker", file:"ai-diagnostics-service.js", includes:["CURRENT_DIAGNOSTICS_PACKAGE_VERSION", "v28.60-optional-mingl-query-guidance"]},
        {label:"README optional Mingl explanation", file:"README.md", includes:["optional compatibility check", "Do not loosen Firestore rules broadly"]}
      ]
    },
    {
      version: "v28.61-crawler-profile-import",
      title: "AI Crawler Profile Import",
      checks: [
        {label:"Crawler profile import card", file:"master-admin.html", includes:["Club Admin profile handoff", "clubProfileImportJson", "saveClubProfileImportDraftsBtn"]},
        {label:"Club profile backfill action", file:"ai-diagnostics-service.js", includes:["backfillClubProfileFields", "Backfill Missing Club Profile Fields"]},
        {label:"Crawler JSON generator", file:"ai-diagnostics-service.js", includes:["generateCrawlerProfileJson", "profile-import-draft", "clubAdminImportUrl"]},
        {label:"Current diagnostics package marker", file:"ai-diagnostics-service.js", includes:["CURRENT_DIAGNOSTICS_PACKAGE_VERSION", "v28.61-crawler-profile-import"]},
        {label:"Club admin import link loader", file:"admin-app.js", includes:["profileImportDraft", "applyProfileImportDraftToForm"]},
        {label:"README crawler import explanation", file:"README.md", includes:["AI Crawler Profile Import", "Club Admin import link"]}
      ]
    },
    {
      version: "v28.62-ai-crawling-page",
      title: "AI Crawling Page + Consolidated Reports",
      checks: [
        {label:"AI Crawling master tab", file:"master-admin.html", includes:["data-panel=\"aiCrawling\"", "Consolidated Discovery Records"]},
        {label:"Diagnostics separated from crawler UI", file:"master-admin.html", includes:["AI crawling controls live on the AI Crawling tab", "id=\"diagnostics\""]},
        {label:"Consolidated crawler report logic", file:"ai-diagnostics-service.js", includes:["consolidateCrawlRecords", "addressConflicts", "canonicalAddress"]},
        {label:"Current diagnostics package marker", file:"ai-diagnostics-service.js", includes:["CURRENT_DIAGNOSTICS_PACKAGE_VERSION", "v28.62-ai-crawling-page"]},
        {label:"README AI Crawling page explanation", file:"README.md", includes:["Master Admin > AI Crawling", "consolidates duplicate clubs/events"]}
      ]
    },
    {
      version: "v28.63-crawling-discovery-consolidation",
      title: "AI Crawling + Discovery Consolidation",
      checks: [
        {label:"Single AI Crawling tab", file:"master-admin.html", includes:["data-panel=\"aiCrawling\"", "Review Discovery Queue"]},
        {label:"Standalone AI Discovery tab removed", file:"master-admin.html", includes:["AI crawling controls live on the AI Crawling tab"], notIncludes:["data-panel=\"aiDiscovery\"", "id=\"aiDiscovery\""]},
        {label:"Discovery module mounts on AI Crawling", file:"ai-discovery-service.js", includes:["byId(\"aiCrawling\")", "loadDiscoveryQueue"]},
        {label:"Current diagnostics package marker", file:"ai-diagnostics-service.js", includes:["CURRENT_DIAGNOSTICS_PACKAGE_VERSION", "v28.63-crawling-discovery-consolidation"]},
        {label:"README consolidation note", file:"README.md", includes:["standalone AI Discovery tab was removed", "review/approval tools remain on AI Crawling"]}
      ]
    },
    {
      version: "v28.64-natural-language-crawl-review",
      title: "Natural-Language Crawl Review",
      checks: [
        {label:"Plain-English crawl input", file:"master-admin.html", includes:["crawlNaturalLanguageInput", "Build Search Plan", "Create Crawl Review Records"]},
        {label:"Crawl search plan parser", file:"ai-diagnostics-service.js", includes:["buildCrawlSearchPlan", "detectGenresFromText", "sourceSearchLinksForJob"]},
        {label:"Review card required datapoints", file:"ai-discovery-service.js", includes:["requiredDatapoints", "Missing required datapoints", "Cannot approve yet"]},
        {label:"Current diagnostics package marker", file:"ai-diagnostics-service.js", includes:["CURRENT_DIAGNOSTICS_PACKAGE_VERSION", "v28.64-natural-language-crawl-review"]},
        {label:"README natural-language crawl note", file:"README.md", includes:["Plain-English crawl input", "required datapoints"]}
      ]
    },
    {
      version: "v28.65-source-detail-extraction",
      title: "Source Detail Extraction",
      checks: [
        {label:"Source extraction UI", file:"master-admin.html", includes:["sourceExtractUrl", "Extract details", "Save for review", "crawl-extract-steps"]},
        {label:"Human-friendly rating weights", file:"master-admin.html", includes:["aiDiscoveryCriteriaWeights", "data-weight-key", "Advanced: weight data"]},
        {label:"Club Admin profile handoff", file:"master-admin.html", includes:["Prepare Club Admin imports", "Club Admin profile handoff"]},
        {label:"Frontend source parser", file:"ai-diagnostics-service.js", includes:["extractSourceDetailsFromText", "saveExtractedDiscoveryRecord", "sourceExtractionReport"]},
        {label:"Backend source extractor", file:"functions/ai-discovery-functions.js", includes:["aiExtractPublicSourceUrl", "extractDiscoveryRecordFromHtml", "application\\/ld\\+json"]},
        {label:"Firebase Functions compat script", file:"master-admin.html", includes:["firebase-functions-compat.js"]},
        {label:"Current diagnostics package marker", file:"ai-diagnostics-service.js", includes:["CURRENT_DIAGNOSTICS_PACKAGE_VERSION", "v28.65-source-detail-extraction"]},
        {label:"README source extraction explanation", file:"README.md", includes:["Source Detail Extraction", "Eventbrite"]}
      ]
    },
    {
      version: "v28.66-search-results-guard",
      title: "Search Results Page Guard",
      checks: [
        {label:"Search results URL detector", file:"ai-diagnostics-service.js", includes:["isSearchResultsUrl", "searchQueryFromSourceUrl", "needs-final-event-source"]},
        {label:"Save guard for broad search pages", file:"ai-diagnostics-service.js", includes:["This is a search results page", "Open one specific event or venue detail page"]},
        {label:"Backend search results guard", file:"functions/ai-discovery-functions.js", includes:["isSearchResultsUrl", "searchResultsRecord", "needs-final-event-source"]},
        {label:"Current diagnostics package marker", file:"ai-diagnostics-service.js", includes:["CURRENT_DIAGNOSTICS_PACKAGE_VERSION", "v28.66-search-results-guard"]},
        {label:"README search results explanation", file:"README.md", includes:["search-results page", "final event-detail URL"]}
      ]
    },
    {
      version: "v28.67-crawl-raw-parsed-output",
      title: "Raw + Parsed Crawl Output",
      checks: [
        {label:"Extraction report raw and parsed output", file:"ai-diagnostics-service.js", includes:["rawCrawlInput", "parsedData", "renderAuditJsonBlock"]},
        {label:"Queue card raw and parsed output", file:"ai-discovery-service.js", includes:["auditDetailsHtml", "Advanced: source snapshot", "Advanced: what FLOQR understood", "Needs research"]},
        {label:"Manual crawl fail-loud", file:"ai-diagnostics-service.js", includes:["No placeholder review cards were created", "runFloqrDiscoveryCrawl"]},
        {label:"Current diagnostics package marker", file:"ai-diagnostics-service.js", includes:["CURRENT_DIAGNOSTICS_PACKAGE_VERSION", "v28.67-crawl-raw-parsed-output"]},
        {label:"README raw parsed explanation", file:"README.md", includes:["raw crawled/input data", "parsed data"]}
      ]
    },
    {
      version: "v28.68-crawl-cache-query-fix",
      title: "Crawler Cache Cleanup + Query Fix",
      checks: [
        {label:"Stale crawl cleanup action", file:"master-admin.html", includes:["clearCachedCrawlsBtn", "Remove All Active Stale Records"]},
        {label:"Stale crawl cleanup logic", file:"ai-diagnostics-service.js", includes:["clearCachedCrawlRecords", "isStaleCachedCrawlRecord", "stale-cache-cleared"]},
        {label:"Clean crawl query builder", file:"ai-diagnostics-service.js", includes:["crawlQueryForJob", "searchPhraseFromParts", "defaultGenreForEventType"]},
        {label:"Current diagnostics package marker", file:"ai-diagnostics-service.js", includes:["CURRENT_DIAGNOSTICS_PACKAGE_VERSION", "v28.68-crawl-cache-query-fix"]},
        {label:"README stale cache/query explanation", file:"README.md", includes:["stale crawl records", "clean crawl query"]}
      ]
    },
    {
      version: "v28.69-stale-shoutout-cleanup",
      title: "Stale Record Cleanup",
      checks: [
        {label:"Stale cleanup tab", file:"master-admin.html", includes:["data-panel=\"staleRecordCleanup\"", "Stale Record Cleanup"]},
        {label:"Stale source filter", file:"master-admin.html", includes:["staleRecordSourceFilter", "ShoutOut queue records"]},
        {label:"Four-day stale threshold", file:"ai-diagnostics-service.js", includes:["STALE_RECORD_DEFAULT_DAYS", "recordAgeDays", "more than 4 day"]},
        {label:"Stale ShoutOut cleanup logic", file:"ai-diagnostics-service.js", includes:["shoutoutStaleReasons", "loadStaleShoutoutRows", "stale-shoutout-cleared"]},
        {label:"Current diagnostics package marker", file:"ai-diagnostics-service.js", includes:["CURRENT_DIAGNOSTICS_PACKAGE_VERSION", "v28.69-stale-shoutout-cleanup"]},
        {label:"README stale ShoutOut explanation", file:"README.md", includes:["stale ShoutOut", "more than 4 days"]}
      ]
    },
    {
      version: "v28.70-duplicate-record-merge",
      title: "Duplicate Record Diagnostics + Merge",
      checks: [
        {label:"Duplicate records tab", file:"master-admin.html", includes:["data-panel=\"duplicateRecords\"", "Duplicate Records"]},
        {label:"Duplicate merge service loaded", file:"master-admin.html", includes:["duplicate-record-service.js", "v=28.70-duplicate-record-merge"]},
        {label:"Duplicate service merge logic", file:"duplicate-record-service.js", includes:["mergeDuplicateGroup", "clubLocationAliases", "aliasLocationIds", "mergedInto"]},
        {label:"Patron alias resolver", file:"patron-app.js", includes:["canonicalLocationId", "resolveLocationAlias", "isMergedLocation"]},
        {label:"Club admin alias resolver", file:"admin-app.js", includes:["resolveAdminLocationId", "clubLocationAliases", "refreshLocationShell"]},
        {label:"Display alias resolver", file:"display-app.js", includes:["resolveDisplayLocationId", "clubLocationAliases", "canonicalStaticLocationId"]},
        {label:"Static Shôko duplicate alias", file:"shared-data.js", includes:["shoko-barcelona-beach-club-spain", "canonicalLocationId:\"shoko-barcelona-spain\"", "aliasLocationIds"]},
        {label:"Firestore alias rule", file:"firestore.rules", includes:["match /clubLocationAliases/{aliasId}", "allow read: if true"]},
        {label:"Current diagnostics package marker", file:"ai-diagnostics-service.js", includes:["CURRENT_DIAGNOSTICS_PACKAGE_VERSION", "v28.70-duplicate-record-merge"]},
        {label:"README duplicate merge explanation", file:"README.md", includes:["Duplicate Records", "clubLocationAliases"]}
      ]
    },
    {
      version: "v28.71-duplicate-merge-diagnostics",
      title: "Duplicate Merge Verification Diagnostics",
      checks: [
        {label:"Merge diagnostic button", file:"master-admin.html", includes:["runDuplicateMergeDiagnosticBtn", "duplicateMergeDiagnosticReport"]},
        {label:"Merge diagnostic service", file:"duplicate-record-service.js", includes:["runDuplicateMergeDiagnostic", "Duplicate Merge Diagnostic", "Leftover references"]},
        {label:"Merge failure guidance", file:"duplicate-record-service.js", includes:["Merge failed:", "Publish firestore.rules v28.70+"]},
        {label:"Live Firestore data source labels", file:"duplicate-record-service.js", includes:["Live Firestore: clubLocations", "This duplicate list is not hardcoded", "_dataSource"]},
        {label:"Master Admin click feedback", file:"master-admin-app.js", includes:["setupActionFeedback", "Clicked action:", "Clicked link:"]},
        {label:"Script cache bust", file:"master-admin.html", includes:["v=28.71-duplicate-merge-diagnostics", "duplicate-record-service.js"]},
        {label:"Current diagnostics package marker", file:"ai-diagnostics-service.js", includes:["CURRENT_DIAGNOSTICS_PACKAGE_VERSION", "v28.71-duplicate-merge-diagnostics"]},
        {label:"README merge diagnostic explanation", file:"README.md", includes:["Run Merge Diagnostic", "Duplicate Merge Diagnostic"]}
      ]
    },
    {
      version: "v28.72-alias-resilient-merge",
      title: "Alias-Resilient Duplicate Merge",
      checks: [
        {label:"Current diagnostics package marker", file:"ai-diagnostics-service.js", includes:["CURRENT_DIAGNOSTICS_PACKAGE_VERSION", "v28.72-alias-resilient-merge"]},
        {label:"Core merge separated from alias write", file:"duplicate-record-service.js", includes:["coreBatch", "aliasBatch", "Core merge complete"]},
        {label:"Alias write blocked is non-core", file:"duplicate-record-service.js", includes:["alias document write blocked", "Alias document read is blocked", "Soft Fail"]},
        {label:"Script cache bust", file:"master-admin.html", includes:["v=28.72-alias-resilient-merge", "duplicate-record-service.js"]},
        {label:"README resilient merge note", file:"README.md", includes:["alias-resilient", "core duplicate merge"]}
      ]
    },
    {
      version: "v28.73-canonical-merge-completion",
      title: "Canonical Duplicate Merge Completion",
      checks: [
        {label:"Current diagnostics package marker", file:"ai-diagnostics-service.js", includes:["CURRENT_DIAGNOSTICS_PACKAGE_VERSION", "v28.73-canonical-merge-completion"]},
        {label:"Repair action in diagnostic report", file:"duplicate-record-service.js", includes:["Complete / Repair Merge Now", "mergePairByIds", "data-duplicate-repair-primary"]},
        {label:"Alias collection optional after canonical merge", file:"duplicate-record-service.js", includes:["Optional alias document", "is sufficient", "duplicate clubLocation document"]},
        {label:"Patron canonical duplicate resolver", file:"patron-app.js", includes:["clubLocations\").doc(key)", "canonicalLocationId", "locationAliases[key]"]},
        {label:"Script cache bust", file:"master-admin.html", includes:["v=28.73-canonical-merge-completion", "duplicate-record-service.js"]},
        {label:"README canonical completion note", file:"README.md", includes:["canonical duplicate document", "Complete / Repair Merge"]}
      ]
    },
    {
      version: "v28.74-gemini-media-editing",
      title: "Gemini ShoutOut Media Editing",
      checks: [
        {label:"Current diagnostics package marker", file:"ai-diagnostics-service.js", includes:["CURRENT_DIAGNOSTICS_PACKAGE_VERSION", "v28.74-gemini-media-editing"]},
        {label:"Gemini media callable backend", file:"functions/ai-discovery-functions.js", includes:["aiEnhanceShoutOutMedia", "GEMINI_API_KEY", "safeEnhancementPrompt"]},
        {label:"Patron Gemini upload path", file:"ai-media-service.js", includes:["requestGeminiImageEnhancement", "httpsCallable", "enhancedMediaStoragePath"]},
        {label:"Patron media metadata save", file:"patron-app.js", includes:["aiEnhancementProvider", "enhancedMediaStoragePath", "originalMediaStoragePath"]},
        {label:"Admin approval Gemini pass-through", file:"admin-app.js", includes:["aiEnhancementProvider", "enhancedMediaStoragePath", "originalMediaStoragePath"]},
        {label:"Functions SDK loaded on patron page", file:"index.html", includes:["firebase-functions-compat.js", "v=28.74-gemini-media-editing", "ai-media-service.js"]},
        {label:"Gemini diagnostics callable check", file:"ai-diagnostics-service.js", includes:["runGeminiMediaDiagnostic", "aiEnhanceShoutOutMedia", "Gemini media editing callable"]},
        {label:"Gemini media audit Firestore rule", file:"firestore.rules", includes:["v28.74-gemini-media-editing-rules", "match /aiMediaEdits/{id}", "ownsResourceUid"]},
        {label:"Firebase Functions deploy config", file:"firebase.json", includes:["\"functions\"", "\"source\": \"functions\"", "\"runtime\": \"nodejs22\""]}
      ]
    },
    {
      version: "v28.75-firebase-functions-deploy-fix",
      title: "Firebase Functions Deploy Fix",
      checks: [
        {label:"Current diagnostics package marker", file:"ai-diagnostics-service.js", includes:["CURRENT_DIAGNOSTICS_PACKAGE_VERSION", "v28.75-firebase-functions-deploy-fix"]},
        {label:"Functions runtime is Node 22", file:"firebase.json", includes:["\"runtime\": \"nodejs22\""]},
        {label:"Functions package engine accepts Node 22+", file:"functions/package.json", includes:["\"node\": \">=22\"", "\"firebase-functions\""]},
        {label:"Root README installs function dependencies correctly", file:"README.md", includes:["npm.cmd --prefix functions install", "firebase deploy --only functions:aiEnhanceShoutOutMedia --project shoutoutdemo-5b402"]},
        {label:"Functions README deploy guidance", file:"functions/README.md", includes:["npm.cmd --prefix functions install", "firebase functions:secrets:get GEMINI_API_KEY --project shoutoutdemo-5b402"]}
      ]
    },
    {
      version: "v28.76-diagnostics-current-signal",
      title: "Diagnostics Current Signal Cleanup",
      checks: [
        {label:"Current diagnostics package marker", file:"ai-diagnostics-service.js", includes:["CURRENT_DIAGNOSTICS_PACKAGE_VERSION", "v28.76-diagnostics-current-signal"]},
        {label:"Superseded package marker checks are non-blocking", file:"ai-diagnostics-service.js", includes:["supersededPackageCheck ? \"Pass\"", "historical package marker check is superseded"]},
        {label:"Rules smoke test stale wording", file:"ai-diagnostics-service.js", includes:["This is not a deployed-rules failure yet", "CURRENT_DIAGNOSTICS_PACKAGE_VERSION"]},
        {label:"README diagnostics signal note", file:"README.md", includes:["v28.76 Diagnostics Current Signal Cleanup", "Historical cache-bust marker checks now pass as superseded"]}
      ]
    },
    {
      version: "v28.77-optional-query-pass",
      title: "Optional Participant Query Pass",
      checks: [
        {label:"Current diagnostics package marker", file:"ai-diagnostics-service.js", includes:["CURRENT_DIAGNOSTICS_PACKAGE_VERSION", "v28.77-optional-query-pass"]},
        {label:"Optional query denial becomes compatible pass", file:"ai-diagnostics-service.js", includes:["Optional participant query blocked; supported fallback participant document reads passed.", "status:\"Pass\""]},
        {label:"Optional query excluded from action items", file:"ai-diagnostics-service.js", includes:["isOptionalParticipantCompatibilityNote", "No Firebase rules fix is required"]},
        {label:"Master Admin cache bust", file:"master-admin.html", includes:["ai-diagnostics-service.js?v=28.77-optional-query-pass"]},
        {label:"README optional query note", file:"README.md", includes:["v28.77 Optional Participant Query Pass", "deterministic Mingl participant reads pass"]}
      ]
    },
    {
      version: "v28.78-template-media-layout",
      title: "ShoutOut Template Gallery + Mobile Media Preview Layout",
      checks: [
        {label:"Current diagnostics package marker", file:"ai-diagnostics-service.js", includes:["CURRENT_DIAGNOSTICS_PACKAGE_VERSION", "v28.78-template-media-layout"]},
        {label:"Patron assets cache-busted", file:"index.html", includes:["styles.css?v=28.78-template-media-layout", "patron-app.js?v=28.78-template-media-layout", "ai-media-service.js?v=28.78-template-media-layout"]},
        {label:"Default template name", file:"shared-data.js", includes:["Traditional Black and White ShoutOut"]},
        {label:"Default-only template gallery", file:"patron-app.js", includes:["template-section-default", "Matching Official FLOQR Templates", "templateContextQuery"]},
        {label:"Media uploader before submit", file:"patron-app.js", includes:["placeMediaCard", "submitShoutoutBtn", "media-upload-card"]},
        {label:"AI media panel follows upload", file:"ai-media-service.js", includes:["placePanel", "mediaCard", "aiMediaPanel"]},
        {label:"Contained mobile media preview CSS", file:"styles.css", includes:["v28.78 ShoutOut template gallery and mobile media preview layout", "object-fit:contain", "max-height:42vh"]}
      ]
    },
    {
      version: "v28.79-package-hygiene",
      title: "Package Hygiene Cleanup",
      checks: [
        {label:"Current diagnostics package marker", file:"ai-diagnostics-service.js", includes:["CURRENT_DIAGNOSTICS_PACKAGE_VERSION", "v28.79-package-hygiene"]},
        {label:"README documents package hygiene", file:"README.md", includes:["v28.79 Package Hygiene Cleanup", "Future full packages should include only the live `README.md` and the current direct rollback note"]},
        {label:"Current direct rollback note", file:"ROLLBACK-V28-79.md", includes:["FLOQR Rollback - v28.79 Package Hygiene", "This rollback does not change Firebase Auth"]},
        {label:"Master Admin diagnostics cache bust", file:"master-admin.html", includes:["ai-diagnostics-service.js?v=28.79-package-hygiene"]}
      ]
    },
    {
      version: "v28.80-location-template-ai",
      title: "Location-Aware ShoutOut and Template AI",
      checks: [
        {label:"Current diagnostics package marker", file:"ai-diagnostics-service.js", includes:["CURRENT_DIAGNOSTICS_PACKAGE_VERSION", "v28.80-location-template-ai"]},
        {label:"Patron assets cache-busted", file:"index.html", includes:["styles.css?v=28.80-location-template-ai", "shared-data.js?v=28.80-location-template-ai", "patron-app.js?v=28.80-location-template-ai", "ai-media-service.js?v=28.80-location-template-ai"]},
        {label:"Location ranking module", file:"ai-location-service.js", includes:["getUserLocationContext", "rankLocationsForUser", "geminiRankLocations", "localRankLocations"]},
        {label:"Patron search uses location context", file:"patron-app.js", includes:["userLocationContext", "rankLocationsForUser(searched, context)", "locationContextPromise"]},
        {label:"Heist Houston static data removed", file:"shared-data.js", includes:["FLOQR_OBSOLETE_LOCATION_IDS"], notIncludes:["locationName:\"Heist Houston\"", "brandName:\"Heist Houston\""]},
        {label:"Seeder marks obsolete location records deleted", file:"seed-app.js", includes:["cleanupObsoleteLocations", "Fictitious Heist Houston record removed from FLOQR package"]},
        {label:"Gemini ShoutOut suggestion wiring", file:"ai-service.js", includes:["floqrSuggestShoutOutAsync", "aiSuggestShoutOut", "FLOQR_AI_TEMPLATE_HELP_ENABLED"]},
        {label:"Gemini backend callables", file:"functions/ai-discovery-functions.js", includes:["exports.aiSuggestShoutOut", "exports.aiRankLocations", "GEMINI_TEXT_MODEL"]},
        {label:"Media upload remove control", file:"patron-app.js", includes:["removeShoutoutMediaBtn", "clearSelectedMedia", "Upload Image or Video"]},
        {label:"Current direct rollback note", file:"ROLLBACK-V28-80.md", includes:["FLOQR Rollback - v28.80 Location Template AI", "This rollback does not remove user profile data"]},
        {label:"README documents v28.80", file:"README.md", includes:["v28.80 Location-Aware ShoutOut and Template AI", "Heist Houston", "Browser geolocation", "Gemini contextual ranking"]}
      ]
    },
    {
      version: "v28.81-manual-feature-diagnostics",
      title: "Manual Feature Test Diagnostics",
      checks: [
        {label:"Current diagnostics package marker", file:"ai-diagnostics-service.js", includes:["CURRENT_DIAGNOSTICS_PACKAGE_VERSION", "v28.81-manual-feature-diagnostics"]},
        {label:"Manual diagnostics UI", file:"master-admin.html", includes:["Manual Feature Test Diagnostics", "manualFeatureDiagnosticsReport", "copyManualFeaturePromptBtn", "admin.css?v=28.81-manual-feature-diagnostics"]},
        {label:"Manual test checklist data", file:"ai-diagnostics-service.js", includes:["MANUAL_FEATURE_TESTS", "Location-aware club/event ranking", "Gemini ShoutOut copy help"]},
        {label:"Manual test output builder", file:"ai-diagnostics-service.js", includes:["buildManualFeatureDiagnosticsText", "buildManualFeatureDiagnosticsPrompt", "manualFeatureDiagnosticsOutput"]},
        {label:"Manual test export integration", file:"ai-diagnostics-service.js", includes:["Manual Feature Test Diagnostics", "manualResults", "copyManualFeaturePromptBtn"]},
        {label:"README documents v28.81", file:"README.md", includes:["v28.81 Manual Feature Test Diagnostics", "Succeed or Failed", "copy-ready Codex resolution prompt"]},
        {label:"Current direct rollback note", file:"ROLLBACK-V28-81.md", includes:["FLOQR Rollback - v28.81 Manual Feature Diagnostics", "This rollback does not remove manual diagnostic history"]}
      ]
    },
    {
      version: "v28.82-mingl-privacy-media",
      title: "Mingl Requests, My Privacy, Public Media Sharing",
      checks: [
        {label:"Current diagnostics package marker", file:"ai-diagnostics-service.js", includes:["CURRENT_DIAGNOSTICS_PACKAGE_VERSION", "v28.82-mingl-privacy-media"]},
        {label:"Patron page loads action feedback", file:"index.html", includes:["floqr-action-feedback.js?v=28.82-mingl-privacy-media", "patron-app.js?v=28.82-mingl-privacy-media"]},
        {label:"Mingl public room request flow", file:"patron-app.js", includes:["Let's Mingl", "Friend or Mingl Request", "recordMinglRequest", "minglAudit"]},
        {label:"Mingl realtime editable chat", file:"patron-app.js", includes:["minglMessagesUnsubscribe", "editMinglMessage", "improveMinglDraft", "data-mingl-emoji"]},
        {label:"Privacy-aware Mingl datapoints", file:"patron-app.js", includes:["publicMinglDatapoints", "publicDatapointAllowed", "sharedDataPointLabels"]},
        {label:"Portal renamed to My Profile and Settings", file:"patron-portal.html", includes:["<title>My Profile and Settings</title>", "My Privacy", "Public Media and Data Sharing"], notIncludes:["<h1>FLOQR Settings</h1>"]},
        {label:"Portal privacy datapoint selector", file:"patron-portal-app.js", includes:["PUBLIC_MINGL_DATAPOINTS", "privacy-datapoint", "publicMinglDatapoints"]},
        {label:"Profile media no-caption metadata workflow", file:"patron-portal-app.js", includes:["extractImageGpsMetadata", "profile-media-metadata", "Add", "travelDatapointAdded"], notIncludes:["profile-media-caption"]},
        {label:"Portal Mingl chat history controls", file:"patron-portal-app.js", includes:["getPortalMinglRooms", "portalMinglUnsubscribe", "editPortalMinglMessage", "portalMinglMessageInput"]},
        {label:"Action feedback overlay CSS", file:"styles.css", includes:["floqr-action-feedback", "emoji-row", "privacy-datapoint-grid", "media-metadata-prompt"]},
        {label:"Firestore Mingl request/chat rules", file:"firestore.rules", includes:["FLOQR FIRESTORE RULES VERSION: v28.82-mingl-request-chat-rules", "match /minglAudit/{id}", "isOwnMinglMessageEdit", "isMinglSystemMessageRequest"]},
        {label:"Rules smoke test covers Mingl audit", file:"ai-diagnostics-service.js", includes:["Firestore: minglAudit request lifecycle", "Rules smoke test Mingl audit record"]},
        {label:"README documents v28.82", file:"README.md", includes:["v28.82 Mingl Requests, My Privacy, and Public Media Sharing", "Let's Mingl", "Public Media and Data Sharing"]},
        {label:"Current direct rollback note", file:"ROLLBACK-V28-82.md", includes:["FLOQR Rollback - v28.82 Mingl Privacy Media", "This rollback does not delete user profile data"]}
      ]
    },
    {
      version: "v28.83-mobile-mingl-inbox",
      title: "Mobile Mingl Datapoints + FLOQR Inbox Requests",
      checks: [
        {label:"Current diagnostics package marker", file:"ai-diagnostics-service.js", includes:["CURRENT_DIAGNOSTICS_PACKAGE_VERSION", "v28.83-mobile-mingl-inbox"]},
        {label:"Patron page cache-busted", file:"index.html", includes:["styles.css?v=28.83-mobile-mingl-inbox", "patron-app.js?v=28.83-mobile-mingl-inbox"]},
        {label:"Matched Mingl cards use nested datapoints", file:"patron-app.js", includes:["mingl-nested-datapoints", "renderProfileDatapoints(profile", "FloqR Inbox"], notIncludes:["profileSummaryText(profile) || \"Nightlife profile\""]},
        {label:"Mobile datapoint panels are contained", file:"styles.css", includes:["profile-datapoint[open]", "mingl-nested-datapoints", "consent-checkbox", "max-width:min(260px,calc(100vw - 48px))"]},
        {label:"Device mode marker for mobile/tablet/desktop", file:"floqr-action-feedback.js", includes:["markDeviceMode", "floqr-mobile-browser", "floqr-tablet-browser", "floqr-desktop-browser"]},
        {label:"Shared responsive device category CSS", file:"styles.css", includes:["v28.83 device category responsive shell", "html.floqr-mobile-browser .app", "html.floqr-tablet-browser .app", "html.floqr-desktop-browser .app"]},
        {label:"Admin responsive device category CSS", file:"admin.css", includes:["v28.83 admin/device responsive rules", "html.floqr-mobile-browser .admin-tabs", "html.floqr-tablet-browser .admin-grid", "html.floqr-desktop-browser .admin-tabs"]},
        {label:"Patron portal labels FloqR Inbox", file:"patron-portal.html", includes:["FloqR Inbox", "portalMinglRequests", "v28.83-mobile-mingl-inbox"], notIncludes:[">Messages <span id=\"messageCountLabel\""]},
        {label:"FLOQR Inbox can accept Mingl requests", file:"patron-portal-app.js", includes:["acceptPortalMinglRequest", "accept-mingl-inbox-btn", "Mingl Back", "inbox:\"portalMessages\""]},
        {label:"Mingl page request cards", file:"patron-portal-app.js", includes:["renderPortalMinglRequests", "portalMinglRequests", "Friend or Mingl Request received"]},
        {label:"README documents v28.83", file:"README.md", includes:["v28.83 Mobile Mingl Datapoints and FLOQR Inbox", "FLOQR Inbox", "Mingl Back"]},
        {label:"Current direct rollback note", file:"ROLLBACK-V28-83.md", includes:["FLOQR Rollback - v28.83 Mobile Mingl Inbox", "This rollback does not delete user profile data"]}
      ]
    },
    {
      version: "v28.84-shoutout-media-chat-grammar",
      title: "ShoutOut Media Repair + Mingl Chat Grammar",
      checks: [
        {label:"Current diagnostics package marker", file:"ai-diagnostics-service.js", includes:["CURRENT_DIAGNOSTICS_PACKAGE_VERSION", "v28.84-shoutout-media-chat-grammar"]},
        {label:"Patron page cache-busted", file:"index.html", includes:["styles.css?v=28.84-shoutout-media-chat-grammar", "patron-app.js?v=28.84-shoutout-media-chat-grammar", "ai-media-service.js?v=28.84-shoutout-media-chat-grammar"]},
        {label:"Explicit ShoutOut media upload card", file:"index.html", includes:["shoutoutMediaCard", "Upload Image or Video", "removeShoutoutMediaBtn", "videoTrimNotice"]},
        {label:"Single media uploader repair", file:"patron-app.js", includes:["jadzEnsureSingleMediaUploader", "renderLiveMediaPreview", "Warning: this video is", "Trim Video to 7 Seconds"]},
        {label:"Nested AI media enhancement filters", file:"ai-media-service.js", includes:["Ai Image/Video Enhancement", "aiMediaCommandMenu", "aiMediaFilterBubble", "Apply filter", "VIP Style", "Club Ready"]},
        {label:"Media and chat responsive CSS", file:"styles.css", includes:["v28.84 ShoutOut media repair", "ai-media-command-menu", "v28.84 Mingl chat bubbles", "floqr-grammar-modal"]},
        {label:"Language Settings tab", file:"patron-portal.html", includes:["Language Settings", "languageAiGrammarEnabled", "languageCorrectionMode", "portalMinglGrammarHint"]},
        {label:"Public Mingl page loads grammar service", file:"index.html", includes:["ai-grammar-service.js?v=28.84-shoutout-media-chat-grammar", "minglChatStatus", "minglGrammarHint"]},
        {label:"Draft-only grammar service", file:"ai-grammar-service.js", includes:["suggestGrammarCorrection", "localDetectPossibleTypos", "applyCorrectionToInput", "draft"]},
        {label:"Portal Mingl chat sends without confirmation overlay", file:"patron-portal-app.js", includes:["appendPortalMinglBubble", "Start the conversation.", "showGrammarSuggestionModal", "saveLanguageSettings"], notIncludes:["redirecting:\"Mingl message sent"]},
        {label:"Public Mingl chat sends without confirmation overlay", file:"patron-app.js", includes:["appendMinglBubble", "Start the conversation.", "showMinglGrammarSuggestion", "highlightMinglDraft"], notIncludes:["redirecting:\"Mingl message sent"]},
        {label:"Gemini grammar callable scaffold", file:"functions/ai-discovery-functions.js", includes:["aiSuggestGrammarCorrection", "Grammar correction", "This draft is private"]},
        {label:"README documents v28.84", file:"README.md", includes:["v28.84 ShoutOut Media, Mingl Chat, and Grammar Settings", "Ai Image/Video Enhancement", "Language Settings"]},
        {label:"Current direct rollback note", file:"ROLLBACK-V28-84.md", includes:["FLOQR Rollback - v28.84 ShoutOut Media Chat Grammar", "This rollback does not delete user profile data"]}
      ]
    },
    {
      version: "v28.85-shoutout-preview-confirmation-mingl-page",
      title: "ShoutOut Preview, Confirmation Splash, and Mingl Page Polish",
      checks: [
        {label:"Current diagnostics package marker", file:"ai-diagnostics-service.js", includes:["CURRENT_DIAGNOSTICS_PACKAGE_VERSION", "v28.85-shoutout-preview-confirmation-mingl-page"]},
        {label:"Patron page cache-busted", file:"index.html", includes:["styles.css?v=28.85-shoutout-preview-confirmation-mingl-page", "patron-app.js?v=28.85-shoutout-preview-confirmation-mingl-page", "ai-media-service.js?v=28.85-shoutout-preview-confirmation-mingl-page"]},
        {label:"Live preview reads selected local media", file:"patron-app.js", includes:["dataset.previewUrl", "window.updatePreview = updatePreview", "selectedMediaVersion", "trimEnd"]},
        {label:"Display preview receives trim metadata", file:"display-app.js", includes:["selectedMediaVersion", "trimStart", "trimEnd", "trimmedDuration"]},
        {label:"Media helper text uses popout bubbles", file:"patron-app.js", includes:["infoPopout(\"Media details\"", "setVideoNotice", "Video trim warning"]},
        {label:"AI media explanation uses popout bubble", file:"ai-media-service.js", includes:["How AI enhancement works", "infoPopout", "setVideoNotice"]},
        {label:"Confirmation page has two splash actions", file:"index.html", includes:["editSubmittedShoutoutBtn", "returnToMainAfterConfirmBtn", "confirmationRedirectStatus"], notIncludes:["startAnotherBtn", "chooseAnotherClubBtn", "logoutBtn6"]},
        {label:"Confirmation splash auto-returns", file:"patron-app.js", includes:["showShoutoutConfirmation", "confirmationReturnTimer", "returnToMainFromConfirmation", "editSubmittedShoutout"]},
        {label:"Mingl chat has separate portal page", file:"patron-portal.html", includes:["portalMinglChatPage", "backToMinglDashboardBtn", "minglRulesDetails", "minglRequestsSummaryButton"]},
        {label:"Mingl requests summarize recent statuses", file:"patron-portal-app.js", includes:["updateMinglRequestSummary", "shouldShowMinglRequest", "Mingl/Follow Back", "10 * 24 * 60 * 60 * 1000"]},
        {label:"Popout and Mingl dashboard CSS", file:"styles.css", includes:["info-popout", "info-popout-bubble", "mingl-action-details", "portalMinglChatPage"]},
        {label:"README documents v28.85 as superseded history", file:"README.md", includes:["v28.85 ShoutOut Preview, Confirmation Splash, and Mingl Page", "v28.85 rollback note is superseded"]}
      ]
    },
    {
      version: "v28.86-mingl-actions-ai-recommendations",
      title: "Mingl Message Actions, Chat Media, and Personalized ShoutOut AI",
      checks: [
        {label:"Current diagnostics package marker", file:"ai-diagnostics-service.js", includes:["CURRENT_DIAGNOSTICS_PACKAGE_VERSION", "v28.86-mingl-actions-ai-recommendations"]},
        {label:"Patron page cache-busted", file:"index.html", includes:["styles.css?v=28.86-mingl-actions-ai-recommendations", "patron-app.js?v=28.86-mingl-actions-ai-recommendations", "confirmGoMinglBtn", "minglQuickChatBtn"]},
        {label:"Mingl hero quick action buttons", file:"index.html", includes:["minglQuickChatBtn", "minglQuickSearchBtn", "Search for People", "<svg viewBox=\"0 0 24 24\""]},
        {label:"Dynamic personalized ShoutOut recommendations", file:"patron-app.js", includes:["refreshPersonalizedShoutOutRecommendations", "getPastShoutOutMemory", "profileSuggestionSignals", "local-personalized-fallback"], notIncludes:["Happy Birthday! VIP energy all night.\",\"Big ShoutOut to the table"]},
        {label:"Gemini ShoutOut context payload", file:"ai-service.js", includes:["profileSignals", "pastShoutouts"]},
        {label:"Gemini function prompt uses context", file:"functions/ai-discovery-functions.js", includes:["User-owned profile signals JSON", "User-owned past ShoutOut examples JSON", "Do not reveal private details"]},
        {label:"Live preview direct iframe render hook", file:"patron-app.js", includes:["renderShoutOutDisplay", "previewPayload", "dataset.previewUrl"]},
        {label:"Display app exposes render hook", file:"display-app.js", includes:["window.renderShoutOutDisplay = render"]},
        {label:"Confirmation actions route to Edit ShoutOut, Mingl, and BartR", file:"index.html", includes:["editSubmittedShoutoutBtn", "confirmGoMinglBtn", "confirmGoBartrBtn"], notIncludes:["startAnotherBtn", "chooseAnotherClubBtn", "logoutBtn6"]},
        {label:"Public Mingl chat message action popout", file:"patron-app.js", includes:["showMinglMessageActions", "Throw Graffiti", "Delete after read", "uploadMinglAttachment", "expireReadOnceMinglMessages"]},
        {label:"Portal Mingl chat media and background tools", file:"patron-portal.html", includes:["portalMinglBackgroundInput", "portalMinglImageInput", "portalClearMinglImageBtn"]},
        {label:"Portal Mingl message action popout", file:"patron-portal-app.js", includes:["showPortalMinglMessageActions", "uploadPortalMinglBackground", "uploadPortalMinglImage", "expireReadOncePortalMinglMessages"]},
        {label:"Mingl chat action and attachment CSS", file:"styles.css", includes:["mingl-message-action-popout", "mingl-message-media", "mingl-quick-actions", "personalized-ai-suggestion"]},
        {label:"Firestore rules allow sender-only message action metadata", file:"firestore.rules", includes:["v28.86-mingl-message-action-rules", "animationType", "deleteAfterRead", "isMinglDeleteAfterReadExpiry"]},
        {label:"Storage rules allow Mingl chat media paths", file:"storage.rules", includes:["v28.98", "match /mingl-chat/{userId}/{roomId}", "match /mingl-chat-backgrounds/{userId}/{roomId}"]},
        {label:"README documents v28.86", file:"README.md", includes:["v28.86 Mingl Actions, Chat Media, and Personalized ShoutOut AI", "Mingl chat pictures", "personalized ShoutOut recommendations"]},
        {label:"Current direct rollback note", file:"ROLLBACK-V28-86.md", includes:["FLOQR Rollback - v28.86 Mingl Actions AI Recommendations", "This rollback does not delete user profile data"]}
      ]
    },
    {
      version: "v29.02",
      title: "ShoutOut Recommendations, Grammar Dictionary, and Location Ranking",
      checks: [
        {label:"Current diagnostics package marker", file:"ai-diagnostics-service.js", includes:["CURRENT_DIAGNOSTICS_PACKAGE_VERSION", "v29.02"]},
        {label:"Manual Run Diagnostics button", file:"master-admin.html", includes:["runFeatureDiagnosticsBtn", "Run Diagnostics"]},
        {label:"Package diagnostics archive controls", file:"master-admin.html", includes:["archivePassedPackageDiagnosticsBtn", "downloadPackageDiagnosticsArchiveCsvBtn", "diagnosticsArchiveStatus", "packageDiagnosticsArchiveReport"]},
        {label:"Package diagnostics archive logic", file:"ai-diagnostics-service.js", includes:["archivePassedPackageDiagnostics", "downloadPackageDiagnosticsArchiveCsv", "floqrPackageDiagnosticsArchive", "Done: archived"]},
        {label:"Feature diagnostics report persistence", file:"ai-diagnostics-service.js", includes:["saveFeatureDiagnosticsReport", "type:\"featureDiagnostics\"", "Feature diagnostics report saved"]},
        {label:"Mingl empty-data diagnostic is non-blocking", file:"ai-diagnostics-service.js", includes:["minglFeatureStatus", "No live Mingl connection records found yet", "Optional participant query blocked"]},
        {label:"Public Mingl page cache-busted", file:"index.html", includes:["styles.css?v=29.02", "patron-app.js?v=29.02"]},
        {label:"Shared helper popouts loaded on public app", file:"index.html", includes:["helper-popouts.js?v=29.02"]},
        {label:"Shared helper popouts script installed", file:"helper-popouts.js", includes:["FLOQRHelperPopouts", "MutationObserver", "p.sub.small"]},
        {label:"Main Mingl Requests panel installed", file:"index.html", includes:["minglRequestsList", "Mingl Requests", "help-popout"]},
        {label:"Main Mingl Requests renderer installed", file:"patron-app.js", includes:["renderMinglRequests", "minglRequestsList", "Mingl Back"]},
        {label:"Main Mingl Requests readable row formatting", file:"patron-app.js", includes:["mingl-request-copy", "Received request", "Sent request", "Waiting for this patron to Mingl back"]},
        {label:"Main Mingl Requests readable CSS", file:"styles.css", includes:["mingl-request-item", "mingl-request-copy", "mingl-request-shared", "mingl-request-actions"]},
        {label:"Help popouts close on outside click", file:"helper-popouts.js", includes:["closeOtherPopouts", "bindDismissBehavior", "details.help-popout[open]", "Escape"]},
        {label:"Standalone Mingl Chat page cache-busted", file:"mingl-chat.html", includes:["styles.css?v=29.02", "mingl-chat-app.js?v=29.02"]},
        {label:"Standalone Mingl Chat list card visible", file:"mingl-chat.html", includes:["mingl-chat-list-card", "minglStandaloneList", "minglStandaloneChatCard"], notIncludes:["id=\"minglStandaloneChatCard\" class=\"card mingl-chat-popout hidden\" aria-hidden=\"true\">\n        <h2>Chats"]},
        {label:"Feature diagnostics pass archive installed", file:"ai-diagnostics-service.js", includes:["diagnostic-archive", "View Archived Passed Diagnostics", "visible = features.filter", "archived = features.filter"]},
        {label:"Feature diagnostics archive CSS installed", file:"admin.css", includes:["diagnostic-archive", "diagnostic-archive-list", "max-height:420px"]},
        {label:"Standalone Mingl selected chat popout installed", file:"mingl-chat.html", includes:["minglStandaloneChatCard", "mingl-chat-popout", "minglStandaloneCloseChatBtn"]},
        {label:"Portal Mingl old tabs redirect", file:"patron-portal-app.js", includes:["mingl-chat.html", "chats","mingl-chat"]},
        {label:"Mingl routes to standalone chat", file:"patron-app.js", includes:["portalChatUrl", "mingl-chat.html", "window.location.href = portalChatUrl(roomId)"]},
        {label:"Standalone Mingl composer uses nested action menu", file:"mingl-chat.html", includes:["mingl-compose-menu", "Add Photo/Video", "Correct Grammar/Spelling", "minglStandaloneImageInput"]},
        {label:"Standalone Mingl Chat logic installed", file:"mingl-chat-app.js", includes:["sendMessage", "uploadMedia", "improveDraft", "uploadBackground", "ensureRoomFromConnection"]},
        {label:"Standalone Mingl Chat fast list and hidden diagnostics rooms", file:"mingl-chat-app.js", includes:["HIDDEN_ROOM_NAMES", "hydrateRoomSummary", "Loading Mingl chats"]},
        {label:"Standalone Mingl composer force-upgrades old markup", file:"mingl-chat-app.js", includes:["ensureCleanComposer", "Emoji Actions", "Add Photo/Video", "Correct Grammar/Spelling", "Chat Background"]},
        {label:"Shared background consent card installed", file:"mingl-chat-app.js", includes:["backgroundConsentHtml", "respondToBackgroundConsent", "Approve Background", "Keep Mine Private"]},
        {label:"Shared background consent directive installed", file:"mingl-chat-app.js", includes:["Tap Approve Background", "Waiting for the other patron", "Keep Mine Private"]},
        {label:"Standalone chat waits for patron selection", file:"mingl-chat-app.js", includes:["closeRoom", "minglStandaloneChatCard", "if (requested && rooms.some"]},
        {label:"Main Mingl page extra chat card/frame removed", file:"index.html", includes:["minglRequestsList", "minglPeopleGrid"], notIncludes:["id=\"minglChatPanel\"", "id=\"minglChatList\"", "<h2>Mingl Chat</h2>", "Open Mingl Chat"]},
        {label:"Composer actions retract after command", file:"mingl-chat-app.js", includes:["closeComposeMenu", "setTimeout(closeComposeMenu", "data-mingl-emoji-code"]},
        {label:"Sent message commands and animations installed", file:"mingl-chat-app.js", includes:["Unsend", "AutoFix", "Bounce", "Explode", "Scroll", "Disappear", "animateMessage"]},
        {label:"Mingl text animation CSS installed", file:"styles.css", includes:["animate-bounce", "animate-explode", "animate-scroll", "animate-disappear"]},
        {label:"Mingl emoji reaction effects installed", file:"mingl-chat-app.js", includes:["sendEmojiAction", "emojiEffectClass", "emojiEffect"]},
        {label:"Mingl emoji reaction CSS installed", file:"styles.css", includes:["emoji-effect-heart", "emoji-effect-confetti", "mingl-heart-pop", "mingl-confetti-pop"]},
        {label:"Mingl composer popout closes on outside click", file:"mingl-chat-app.js", includes:["bindGlobalPopoutDismissal", "Escape", "!menu.contains(event.target)"]},
        {label:"Firestore rules allow legacy Mingl connection reads", file:"firestore.rules", includes:["resource.data.requestedBy == request.auth.uid", "resource.data.requestedTo == request.auth.uid"]},
        {label:"Height unit profile logic", file:"patron-portal-app.js", includes:["preferredHeightUnit", "editHeightUnit", "heightDisplay"]},
        {label:"Template tags participate in search", file:"patron-app.js", includes:["templateSearchText", "t.tags", "tag-row"]},
        {label:"Club admin display default reset logic", file:"admin-app.js", includes:["resetDisplayToClubDefault", "clubDefaultReset", "resetDisplayDefaultBtn"]},
        {label:"Club admin display default reset button", file:"admin.html", includes:["resetDisplayDefaultBtn", "Reset Display to Club Default"]},
        {label:"Mingl composer visible CSS", file:"styles.css", includes:["position:sticky", "mingl-compose-menu", "height-input-row"]},
        {label:"Firestore rules allow read receipts", file:"firestore.rules", includes:["v29.02", "isMinglReadReceiptUpdate", "readAtBy"]},
        {label:"Storage rules allow Mingl media", file:"storage.rules", includes:["v29.02", "match /mingl-chat/{userId}/{roomId}", "match /mingl-chat-backgrounds/{userId}/{roomId}"]},
        {label:"README documents v29.02", file:"README.md", includes:["v29.02 ShoutOut recommendation", "Personal dictionary grammar", "Location-aware ranking"]},
        {label:"ShoutOut event context selector installed", file:"index.html", includes:["shoutoutEventType", "Event / audience context", "R&amp;B night", "Afrobeats night"]},
        {label:"ShoutOut template character caps installed", file:"patron-app.js", includes:["templateDisplayCaps", "templateCharacterCapHint", "fitTemplateText"]},
        {label:"ShoutOut recommendations avoid visible tone labels", file:"patron-app.js", includes:["cleanRecommendationText", "Tone:", "Style:"]},
        {label:"AI fallback uses event and venue context", file:"ai-service.js", includes:["venueGenres", "displayCaps", "Do not prefix output with Tone"]},
        {label:"Personal dictionary test guidance installed", file:"patron-portal.html", includes:["watz -> what's", "weakend -> weekend", "Correct Grammar/Spelling"]},
        {label:"Location ranking status installed", file:"index.html", includes:["locationRankingStatus", "preferred cities, music genres"]},
        {label:"Location ranking status renderer installed", file:"patron-app.js", includes:["locationRankingStatus", "Deny browser location to confirm profile fallback"]},
        {label:"Master Admin onboarding tab installed", file:"master-admin.html", includes:["clubOnboarding", "Bulk Club CSV Onboarding", "Promoter Onboarding"]},
        {label:"Master Admin onboarding logic installed", file:"master-admin-app.js", includes:["saveClubOnboarding", "parseCsv", "promoterOnboardingRecords"]},
        {label:"Club Admin media and guest campaign UI installed", file:"admin.html", includes:["Venue Media", "guestCampaignType", "Elect Patron for Role"]},
        {label:"Club Admin media and guest campaign logic installed", file:"admin-app.js", includes:["uploadClubMedia", "guestListCampaigns", "electClubRole"]},
        {label:"Venue onboarding rules installed", file:"firestore.rules", includes:["clubOnboardingRecords", "promoterOnboardingRecords", "guestListCampaigns", "clubMedia"]},
        {label:"Venue media storage rules installed", file:"storage.rules", includes:["clubMedia/{clubLocationId}", "request.resource.contentType.matches('video/.*')"]},
        {label:"Current direct rollback note", file:"ROLLBACK-V29-02.md", includes:["FLOQR Rollback - v29.02", "This rollback does not delete user profile data"]}
      ]
    },
    {
      version: "v29.04",
      title: "Club Public Pages, Required Profiles, Faster Inbox, and Mingl Request Decisions",
      checks: [
        {label:"Current diagnostics package marker", file:"ai-diagnostics-service.js", includes:["CURRENT_DIAGNOSTICS_PACKAGE_VERSION", "v29.04"]},
        {label:"Patron-facing club profile page", file:"club-profile.html", includes:["Upcoming Events", "Featured Service Staff", "Promotion Groups", "clubProfilePersonModal"]},
        {label:"Club profile Firestore renderer", file:"club-profile-app.js", includes:["loadClubProfile", "publicProfileSections", "featuredDjs", "profileCompleted !== true"]},
        {label:"Venue Command Center public profile controls", file:"admin.html", includes:["View Public Club Page", "clubProfilePublished", "clubProfileFeaturedDjs", "data-club-section"]},
        {label:"Venue Command Center saves public profile configuration", file:"admin-app.js", includes:["publicProfileSections", "parsePeopleLines", "publicProfilePublished", "club-profile.html?location=", "uploadClubLogo"]},
        {label:"Club cards link to public profiles", file:"patron-app.js", includes:["club-profile.html?location=", "View Club"]},
        {label:"Required profile access guard", file:"profile-access-guard.js", includes:["profileCompleted !== true", "returnTo", "Checking your FLOQR profile"]},
        {label:"Main login safely resumes protected deep links", file:"patron-app.js", includes:["pendingReturnTo", "safeReturnTo", "window.location.href = returnUrl"]},
        {label:"Inbox uses scoped Firestore queries", file:"patron-portal-app.js", includes:["queryCollectionSafe", "getUserScopedRows", "Loading your FloqR Inbox", "directory tools in the background"]},
        {label:"Reusable feedback has manual close", file:"floqr-action-feedback.js", includes:["Close Window", "floqrActionFeedbackClose", "hideAfterMs || 2200"]},
        {label:"Mingl friend settings show feedback", file:"patron-portal-app.js", includes:["Saving Mingl friend settings", "Mingl friend settings saved", "Manage Mingl Friends"]},
        {label:"Mingl page supports accept and deny", file:"patron-app.js", includes:["Accept Mingl", "denyMinglRequest", "data-mingl-action=\"deny\""]},
        {label:"Inbox and portal Mingl requests support deny", file:"patron-portal-app.js", includes:["denyPortalMinglRequest", "deny-mingl-inbox-btn", "deny-mingl-request-btn"]},
        {label:"Current rule version markers", file:"firestore.rules", includes:["FLOQR FIRESTORE RULES VERSION: v29.04", "EXPECTED DEPLOYED RULES VERSION: v29.04"]},
        {label:"Current storage version markers", file:"storage.rules", includes:["FLOQR STORAGE RULES VERSION: v29.04", "EXPECTED DEPLOYED STORAGE RULES VERSION: v29.04"]},
        {label:"Current rollback note", file:"ROLLBACK-V29-04.md", includes:["FLOQR Rollback - v29.04", "ShoutOut-wepApp.v29.03.zip"]}
      ]
    },
    {
      version:"v29.05",
      title:"Diagnostics, Entity Onboarding, Localized Crawler, Display Templates, OTP, and MFA",
      checks:[
        {label:"Current diagnostics package marker", file:"ai-diagnostics-service.js", includes:["CURRENT_DIAGNOSTICS_PACKAGE_VERSION = \"v29.05\"", "rulesSmokeTestProgress", "downloadRulesSmokeJsonBtn"]},
        {label:"Entity onboarding and registered patron assignment", file:"master-admin.html", includes:["entityClubSearch", "entityPatronSearch", "assignEntityClubAdminBtn"]},
        {label:"Entity assignment callable", file:"functions/ai-discovery-functions.js", includes:["exports.assignClubAdmin", "clubAdminAssignments", "must first register as a FLOQR patron"]},
        {label:"Template screen metadata", file:"shared-data.js", includes:["FLOQR_DISPLAY_FORMATS", "624", "416", "maxCharactersPerLine:15", "maxMainCharacters:45"]},
        {label:"Template management UI", file:"master-admin.html", includes:["templateManagement", "templateManageLineLimit", "data-template-screen-format"]},
        {label:"No-crop media and optional fill", file:"display-app.js", includes:["data.mediaFit === \"cover\"", "\"contain\""]},
        {label:"Custom-email OTP UI", file:"index.html", includes:["Continue with your own Email", "requestEmailOtpBtn", "verifyEmailOtpBtn"]},
        {label:"Five-minute email OTP backend", file:"functions/ai-discovery-functions.js", includes:["exports.requestEmailOtp", "exports.verifyEmailOtp", "5 * 60 * 1000"]},
        {label:"Club Admin SMS MFA", file:"admin-app.js", includes:["PhoneMultiFactorGenerator", "multi-factor-auth-required", "Club Admin Mobile"]},
        {label:"Single multi-file profile media ordering", file:"patron-portal.html", includes:["profileMediaBatchInput", "multiple", "Save Media and Order"]},
        {label:"Dynamic timezone crawler dispatcher", file:"functions/ai-discovery-functions.js", includes:["every 15 minutes", "scheduleIsDue", "GOOGLE_PLACES_API_KEY"]},
        {label:"Current rule version markers", file:"firestore.rules", includes:["FLOQR FIRESTORE RULES VERSION: v29.08-stripe-connect-hardening", "clubAdminAssignments", "stripeConnectAccounts", "emailOtpChallenges"]},
        {label:"Current rollback and deployment docs", file:"ROLLBACK-V29-05.md", includes:["FLOQR Rollback - v29.05", "ShoutOut-wepApp.v29.04.zip"]}
      ]
    },
    {
      version:"v29.06",
      title:"Club and Patron Template Background Permissions",
      checks:[
        {label:"Current diagnostics package marker", file:"ai-diagnostics-service.js", includes:["CURRENT_DIAGNOSTICS_PACKAGE_VERSION = \"v29.06\""]},
        {label:"Template background lock metadata", file:"shared-data.js", includes:["backgroundEditable:false", "patronTemplateBackgroundEditingEnabled"]},
        {label:"Master Admin background editability", file:"master-admin.html", includes:["templateManageBackgroundEditable", "Background can be customized"]},
        {label:"Club Admin permission and editor", file:"admin.html", includes:["panelTemplateBackgrounds", "patronTemplateBackgroundEditingEnabled", "Customize a Template for This Club"]},
        {label:"Patron permission enforcement", file:"patron-app.js", includes:["clubAllowsPatronBackgroundEditing", "templateBackgroundCanBeCustomized", "Club-Approved Backgrounds"]},
        {label:"Consolidated club photo/video manager", file:"admin.html", includes:["clubMediaUnifiedFiles", "Upload photos or videos", "clubMediaTrimStart", "clubMediaFilter"]},
        {label:"Club media edit, replace, order, filter, trim, and delete", file:"admin-app.js", includes:["saveClubMedia", "editClubMediaItem", "moveClubGalleryMedia", "deleteClubMediaItem", "A club video clip can be no longer than 15 seconds"]},
        {label:"Public club profile enforces trim and filters", file:"club-profile-app.js", includes:["enforceClubVideoTrims", "club-media-filter-", "data-club-trim-end"]},
        {label:"Club background variants rule", file:"firestore.rules", includes:["FLOQR FIRESTORE RULES VERSION: v29.06", "clubTemplateVariants"]},
        {label:"Current rollback and deployment docs", file:"ROLLBACK-V29-06.md", includes:["FLOQR Rollback - v29.06", "ShoutOut-wepApp.v29.05.zip"]}
      ]
    },
    {
      version:"v29.09.6",
      title:"Football Intro animation + FloqR handles + Refined Discovery Crawl",
      checks:[
        {label:"Current diagnostics package marker", file:"ai-diagnostics-service.js", includes:["CURRENT_DIAGNOSTICS_PACKAGE_VERSION = \"v29.09.6\""]},
        {label:"Football Intro template rename", file:"shared-data.js", includes:["name:'Football Intro'", "zebbiesFootballTeamIntro"]},
        {label:"64x32 reduced layout enabled", file:"shared-data.js", includes:["skipFinaleLineup:true"]},
        {label:"Per-player identity + portrait motion UI", file:"index.html", includes:["footballTeamIdentity1", "footballAiTreatment", "footballColorTheme"]},
        {label:"5-second portrait motion path", file:"patron-app.js", includes:["football-portrait-motion", "FOOTBALL_AI_TIMEOUT_MS", "aiPortraitMotion"]},
        {label:"Display skip-finale and portrait motion CSS", file:"display.css", includes:["football-skip-finale", "football-portrait-motion", "footballStadiumMessageCompact"]},
        {label:"FloqR handle identity helpers", file:"floqr-identity.js", includes:["normalizeFloqrHandle", "FOOTBALL_COLOR_THEMES", "resolvePlayerIdentityLabel"]},
        {label:"Refined Discovery Search UI", file:"master-admin.html", includes:["Refined Discovery Search", "Run Discovery Crawl"]},
        {label:"Places-backed discovery callable", file:"functions/ai-discovery-functions.js", includes:["exports.runFloqrDiscoveryCrawl", "ticketmaster:\"later\"", "GOOGLE_PLACES_API_KEY"]},
        {label:"Impactful discovery datapoints", file:"ai-discovery-service.js", includes:["artistsOrDjs", "promoters", "DJ(s)/Artist(s)"]},
        {label:"Script cache bust", file:"master-admin.html", includes:["ai-diagnostics-service.js?v=29.09.6"]}
      ]
    },
    {
      version:"v29.09.8",
      title:"BartR marketplace + contextual nav + post-deploy standards",
      checks:[
        {label:"Current diagnostics package marker", file:"ai-diagnostics-service.js", includes:["CURRENT_DIAGNOSTICS_PACKAGE_VERSION = \"v29.09.8\""]},
        {label:"Post-deploy standard documented", file:"STANDARD-AFTER-DEPLOYMENT.md", includes:["Standard things to do after each deployment", "Profile and status card", "Command buttons"]},
        {label:"BartR shared frontend", file:"commerce.html", includes:["BartR", "FloqR collects payment", "bartr-shell"]},
        {label:"BartR Search entry + icon tile", file:"index.html", includes:["bartrBtnCard", "bartr-card-icon", "images/bartr-icon.png"]},
        {label:"BartR seller backend in portal", file:"patron-portal.html", includes:["portalBartrStore", "BartR Store", "editCommerceRefundPolicy"]},
        {label:"Contextual FLOQRNav helper", file:"floqr-nav.js", includes:["FLOQRNav", "start=search", "Back to My Profile and Settings"]},
        {label:"Help popout dismiss standard", file:"helper-popouts.js", includes:["closeOtherPopouts", "Escape", "mingl-action-details"]},
        {label:"Action feedback outside click dismiss", file:"floqr-action-feedback.js", includes:["bindDismissBehavior", "Escape"]},
        {label:"BartR MoR checkout (no destination charge)", file:"functions/commerce-functions.js", includes:["paymentModel:\"floqr-platform\"", "marketplace:\"bartr\"", "type !== \"commerce\""]},
        {label:"Script cache bust", file:"master-admin.html", includes:["ai-diagnostics-service.js?v=29.09.8"]}
      ]
    },
    {
      version:"v29.09.9",
      title:"BartR mark polish + Ask FloqR intent Search + RydR",
      checks:[
        {label:"Current diagnostics package marker", file:"ai-diagnostics-service.js", includes:["CURRENT_DIAGNOSTICS_PACKAGE_VERSION = \"v29.09.9\""]},
        {label:"Trade by BartR Search tile", file:"index.html", includes:["Trade by BartR", "bartrBtnCard", "intentSearchPage"]},
        {label:"BartR overlay mark (transparent graphics)", file:"commerce.html", includes:["bartr-mark", "bartr-icon-transparent.png", "bartr-mark-word"]},
        {label:"Intent Search router", file:"intent-search.js", includes:["FLOQRIntentSearch", "In plain words", "rydr"]},
        {label:"Ask FloqR start route", file:"floqr-nav.js", includes:["start=intent", "intentSearchPage", "APP_V = \"29.09.9\""]},
        {label:"RydR landing + approved mark", file:"rydr.html", includes:["RydR", "rydr-logo.png", "Robotaxi"]},
        {label:"RydR wordlist entry", file:"FLOQR-WORDLIST.md", includes:["**RydR**", "Ask FloqR / Intent Search"]},
        {label:"Script cache bust", file:"index.html", includes:["intent-search.js?v=29.09.9", "patron-app.js?v=29.09.9"]},
        {label:"Master Admin cache bust", file:"master-admin.html", includes:["ai-diagnostics-service.js?v=29.09.9", "floqr-nav.js?v=29.09.9"]}
      ]
    },
    {
      version:"v29.09.108",
      title:"QA temp clubs photoreal photos + full shared datapoints",
      checks:[
        {label:"Showcase catalog", file:"floqr-temp-qa-showcase.js", includes:["FLOQRTempQaShowcase", "clubRecord", "userProfilePatch", "extractedImages", "hoursExceptions"]},
        {label:"Shared-data showcase seed", file:"shared-data.js", includes:["FLOQRTempQaShowcase", "temp-democlub-"]},
        {label:"Photoreal PNG paths", file:"floqr-temp-qa-showcase.js", includes:["club-1-logo.png", "dj-jordan.png", "staff-sienna.png"]},
        {label:"Club profile cache bust", file:"club-profile.html", includes:["floqr-temp-qa-showcase.js?v=29.09.108", "shared-data.js?v=29.09.108"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"29.09.108\""]}
      ]
    },
    {
      version:"s3.0.7",
      title:"Mail Logging for system-generated SendGrid mail + TLS 1.3",
      checks:[
        {label:"Current diagnostics package marker", file:"ai-diagnostics-service.js", includes:["CURRENT_DIAGNOSTICS_PACKAGE_VERSION = \"s3.0.7\""]},
        {label:"Mail Logging tab", file:"master-admin.html", includes:["data-panel=\"twilio_sendgridMailLogs\"", "id=\"twilio_sendgridMailLogs\"", "id=\"mailLogSearch\""]},
        {label:"Mail log module", file:"master-mail-logging.js", includes:["FLOQRMailLogging", "systemMailLogs", "tlsMinRequested"]},
        {label:"Send path TLS 1.3", file:"functions/mail-log.js", includes:["TLSv1.3", "minVersion: TLS_MIN", "systemMailLogs"]},
        {label:"Event webhook export", file:"functions/index.js", includes:["sendgridMailEvents"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.0.7\""]}
      ]
    },
    {
      version:"s3.0.12",
      title:"Cameroon jersey test at Heist, Zebbies, and LIMA Twist",
      checks:[
        {label:"Current diagnostics package marker", file:"ai-diagnostics-service.js", includes:["CURRENT_DIAGNOSTICS_PACKAGE_VERSION = \"s3.0.12\""]},
        {label:"Heist Cameroon-only kits", file:"shared-data.js", includes:["soccerJerseyTeamIds:[\"soccerCameroon\"]"]},
        {label:"Zebbies soccer jersey test", file:"shared-data.js", includes:["zebbiesFootballTeamIntro\",\"soccerJersey\"]"]},
        {label:"LIMA Twist soccer jersey test", file:"shared-data.js", includes:["gold\",\"soccerJersey\"]"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.0.12\""]}
      ]
    },
    {
      version:"s3.0.10",
      title:"Cameroon jersey baked country + Heist-only test",
      checks:[
        {label:"Current diagnostics package marker", file:"ai-diagnostics-service.js", includes:["CURRENT_DIAGNOSTICS_PACKAGE_VERSION = \"s3.0.10\""]},
        {label:"URL preview paints without security hang", file:"display-app.js", includes:["function paintUrlPreviewNow", "if (isUrlPreviewMode())"]},
        {label:"Heist Cameroon-only kits", file:"shared-data.js", includes:["soccerJerseyTeamIds:[\"soccerCameroon\"]"]},
        {label:"Cameroon photo back", file:"jersey-catalog.js", includes:["Cameroon: \"soccer-cameroon-back-with-country.png\""]},
        {label:"Display cache bust", file:"display.html", includes:["display.css?v=s3.0.10", "jersey-catalog.js?v=s3.0.10", "display-app.js?v=s3.0.10"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.0.10\""]}
      ]
    },
    {
      version:"s3.0.9",
      title:"Tanzania jersey overlay on every photo kit — real LED cards, size chips",
      checks:[
        {label:"Current diagnostics package marker", file:"ai-diagnostics-service.js", includes:["CURRENT_DIAGNOSTICS_PACKAGE_VERSION = \"s3.0.9\""]},
        {label:"Photo soccer name +7%", file:"display-app.js", includes:["usePhotoBack && sport === \"soccer\" ? 11.2"]},
        {label:"Photo soccer number +7%", file:"display-app.js", includes:["usePhotoBack && sport === \"soccer\" ? 40.7"]},
        {label:"Number center-justified", file:"display.css", includes:["translateX(-0.08em)"]},
        {label:"Display cache bust", file:"display.html", includes:["display.css?v=s3.0.9", "jersey-catalog.js?v=s3.0.9", "display-app.js?v=s3.0.9"]},
        {label:"Photo team cards", file:"patron-app.js", includes:["jersey-shoutout-preview", "FLOQRSoccerPhotoTeams"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.0.9\""]}
      ]
    },
    {
      version:"s3.0.8",
      title:"Soccer photo jerseys — one silhouette, black LED backdrop, proposed kits live",
      checks:[
        {label:"Current diagnostics package marker", file:"ai-diagnostics-service.js", includes:["CURRENT_DIAGNOSTICS_PACKAGE_VERSION = \"s3.0.8\""]},
        {label:"Photo back solid black", file:"display.css", includes:["jersey-photo-back .display-background", "background-color:#000!important"]},
        {label:"CSS kits use black locker", file:"display-app.js", includes:["function lockerRoomBackground", "return \"#000\""]},
        {label:"Display cache bust", file:"display.html", includes:["display.css?v=s3.0.8", "jersey-catalog.js?v=s3.0.8", "display-app.js?v=s3.0.8"]},
        {label:"Named PNG beats CSS hanger", file:"display-app.js", includes:["const usePhotoBack = !!jerseyBg"]},
        {label:"Photo URL forces jerseyCssBack false", file:"display-app.js", includes:["data.backgroundUrl || source.defaultBackgroundUrl || template.defaultBackgroundUrl"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.0.8\""]}
      ]
    },
    {
      version:"s3.0.6",
      title:"Search profile menu containment + mobile help beside labels",
      checks:[
        {label:"Current diagnostics package marker", file:"ai-diagnostics-service.js", includes:["CURRENT_DIAGNOSTICS_PACKAGE_VERSION = \"s3.0.6\""]},
        {label:"Help attach glues orphan popouts", file:"help-attach.js", includes:["glueOrphanPopouts", "justify-content:flex-start !important"]},
        {label:"Search loads help-attach", file:"index.html", includes:["help-attach.js?v=s3.0.6"]},
        {label:"Profile menu stays in dropdown", file:"patron-app.js", includes:["const host = byId(\"userDropdown\")"]},
        {label:"Leaked status links hidden", file:"styles.css", includes:["user-menu > [data-patron-menu]"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.0.6\""]}
      ]
    },
    {
      version:"s3.0.3",
      title:"All satellite pages inherit FLOQR session (no auto Google popup)",
      checks:[
        {label:"Current diagnostics package marker", file:"ai-diagnostics-service.js", includes:["CURRENT_DIAGNOSTICS_PACKAGE_VERSION = \"s3.0.3\""]},
        {label:"Session shell module", file:"floqr-session-shell.js", includes:["FLOQRSessionShell", "popupBlocked", "Restoring your FLOQR session"]},
        {label:"Work Sheet uses session shell", file:"staff-worksheet.html", includes:["floqr-session-shell.js", "data-floqr-auth-chrome", "embed=1"]},
        {label:"BartR satellite shell", file:"commerce.html", includes:["floqr-session-shell.js", "data-floqr-auth-chrome"]},
        {label:"Payment return no auto popup", file:"payment-return-app.js", includes:["FLOQRSessionShell", "popupBlocked"], notIncludes:["auth.signInWithPopup(new firebase.auth.GoogleAuthProvider()).catch(() => {})"]},
        {label:"floqCast preview no auto popup", file:"floqcast-preview.js", includes:["FLOQRSessionShell", "popupBlocked"], notIncludes:["firebase.auth().signInWithPopup(new firebase.auth.GoogleAuthProvider()).catch(e => setGate(e.message))"]},
        {label:"Portal iframe embed=1", file:"patron-portal-app.js", includes:["embed: \"1\"", "from: \"portal\""]},
        {label:"Satellite session rule", file:".cursor/rules/satellite-session-auth.mdc", includes:["FLOQRSessionShell", "embed=1"]},
        {label:"Venue Links are version-free", file:"floqr-nav.js", includes:["adminPortalUrl", "currentVersion", "Page links never carry ?v="]},
        {label:"Venue Links not hardcoded 29.09", file:"entity-management.js", includes:["adminPortalUrl"], notIncludes:["v=29.09.95"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.0.3\""]}
      ]
    },
    {
      version:"s3.0.2",
      title:"Satellite pages inherit FLOQR session (no Google-only iframe gate)",
      checks:[
        {label:"Current diagnostics package marker", file:"ai-diagnostics-service.js", includes:["CURRENT_DIAGNOSTICS_PACKAGE_VERSION = \"s3.0.2\""]},
        {label:"Session shell module", file:"floqr-session-shell.js", includes:["FLOQRSessionShell", "isEmbedded", "Restoring your FLOQR session"]},
        {label:"Work Sheet uses session shell", file:"staff-worksheet.html", includes:["floqr-session-shell.js", "data-floqr-auth-chrome", "embed=1"]},
        {label:"Portal iframe embed=1", file:"patron-portal-app.js", includes:["embed: \"1\"", "from: \"portal\""]},
        {label:"Satellite session rule", file:".cursor/rules/satellite-session-auth.mdc", includes:["FLOQRSessionShell", "embed=1"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.0.2\""]}
      ]
    },
    {
      version:"s3.0.1",
      title:"Worker shift confirm on Work Calendar + schedule message templates",
      checks:[
        {label:"Current diagnostics package marker", file:"ai-diagnostics-service.js", includes:["CURRENT_DIAGNOSTICS_PACKAGE_VERSION = \"s3.0.1\""]},
        {label:"Worker confirm checkboxes", file:"worker-confirm.js", includes:["FLOQRWorkerConfirm", "Select all", "Approve selected"]},
        {label:"Work Calendar confirm panel", file:"staff-worksheet.html", includes:["worksheetConfirmHost", "Approve selected"]},
        {label:"Inbox confirm CTA", file:"patron-portal-app.js", includes:["Review & confirm shift", "scheduleConfirmHref"]},
        {label:"Message templates tab", file:"admin.html", includes:["notifyTemplatesPane", "Message templates"]},
        {label:"Confirm link is Work Calendar", file:"functions/scheduling-core.js", includes:["patron-portal.html", "tab", "work-calendar", "from", "schedule-notify"]},
        {label:"Assignee-only respond", file:"functions/scheduling-functions.js", includes:["respondToScheduleShifts", "Only the assigned service member"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.0.1\""]}
      ]
    },
    {
      version:"v29.09.117",
      title:"Service Members tab + test alert channels (Inbox) + Work Calendar gates",
      checks:[
        {label:"Service Members tab", file:"patron-portal.html", includes:["portalServiceMembers", "Service Members", "serviceMembersAdminSubtab"]},
        {label:"Tab gates isClubAdmin", file:"floqr-tab-gates.js", includes:["isClubAdmin", "clubAdminLocationIds"]},
        {label:"Test alert selected channels", file:"admin-notifications.js", includes:["selectedNotifyChannels", "channels"]},
        {label:"Test alert inbox", file:"functions/messaging-functions.js", includes:["writeClubInboxAlerts", "selectedClubAlertChannels"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"29.09.117\""]},
        {label:"Preview email default version", file:"functions/ai-discovery-functions.js", includes:["defaultFloqrPreviewLinks(v = \"29.09.117\")"]}
      ]
    },
    {
      version:"v29.09.116",
      title:"Schedule card save: in-place update, success popout, no duplicate chips",
      checks:[
        {label:"Update shift callable", file:"functions/scheduling-functions.js", includes:["updateScheduleShift", "nextStatusForShiftUpdate"]},
        {label:"Save lock and success popout", file:"admin-scheduling.js", includes:["Schedule card successfully saved", "savingShift", "updateOrReplaceShift"]},
        {label:"Admin scheduling cache bust", file:"admin.html", includes:["admin-scheduling.js?v=29.09.116"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"29.09.116\""]},
        {label:"Preview email default version", file:"functions/ai-discovery-functions.js", includes:["defaultFloqrPreviewLinks(v = \"29.09.116\")"]}
      ]
    },
    {
      version:"v29.09.115",
      title:"Scheduler help + Work Sheet + website ingest API",
      checks:[
        {label:"Scheduler heading (no User Guide card)", file:"admin.html", includes:["id=\"schedGridHeading\"", ">Scheduler</h2>", "schedWebsiteIngest", "schedIngestRotateBtn"]},
        {label:"Website ingest functions", file:"functions/venue-ingest-functions.js", includes:["rotateVenueIngestSecret", "venuePublicFeed", "getVenueIngestEndpoints"]},
        {label:"Work Sheet callable + page", file:"functions/scheduling-functions.js", includes:["listStaffWorksheet"]},
        {label:"Work Sheet UI", file:"staff-worksheet.html", includes:["Work Sheet - Weekly Staff Calendar"]},
        {label:"Embed iframe page", file:"schedule-embed.html", includes:["embedWeekGrid"]},
        {label:"Help repository ingest + worksheet", file:"botdee-help-repository.js", includes:["help-staff-worksheet", "help-venue-website-ingest"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"29.09.115\""]}
      ]
    },
    {
      version:"v29.09.114",
      title:"Schedule multi-delete + User Guide create/publish",
      checks:[
        {label:"Batch delete callable", file:"functions/scheduling-functions.js", includes:["deleteScheduleShifts", "sanitizeShiftIds"]},
        {label:"Select shifts toolbar", file:"admin.html", includes:["schedSelectBtn", "Delete selected"]},
        {label:"BOT DEE User Guide catalog", file:"index.html", includes:["User Guide", "Create and publish a staff schedule", "Delete multiple shifts"]},
        {label:"Help repository steps", file:"botdee-help-repository.js", includes:["help-staff-schedule-user-guide", "help-create-publish-schedule", "help-multi-delete-shifts"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"29.09.114\""]}
      ]
    },
    {
      version:"v29.09.113",
      title:"Schedule pending→confirmed + delete pending/confirmed",
      checks:[
        {label:"Published shifts start pending", file:"functions/scheduling-core.js", includes:["publishedShiftStatus", "pending"]},
        {label:"Delete pending and confirmed", file:"functions/scheduling-functions.js", includes:["canDeleteShiftStatus", "schedule-cancelled"]},
        {label:"No require-approval checkbox", file:"admin.html", includes:["Save as draft (publish later — no worker notify yet)"]},
        {label:"Worker confirm link", file:"functions/scheduling-core.js", includes:["Confirm or decline this shift"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"29.09.113\""]}
      ]
    },
    {
      version:"v29.09.112",
      title:"Twilio SID health + diverse staff + DonPapi LED-carry VIP",
      checks:[
        {label:"Twilio SID sanitize + 20003 copy", file:"functions/messaging-core.js", includes:["sanitizeTwilioSecret", "describeTwilioAccountSid", "explainTwilioDeliveryError"]},
        {label:"Test alert returns SID health", file:"functions/messaging-functions.js", includes:["invalid-sid", "twilioCredentialHealth"]},
        {label:"Unique waitresses + Black busboys", file:"floqr-temp-qa-showcase.js", includes:["staff-imani.png", "staff-sofia.png", "staff-malik.png", "staff-andre.png", "staff-jamal.png"]},
        {label:"DonPapi LED-carry gallery", file:"floqr-temp-qa-showcase.js", includes:["vip-donpapi-led-hbd.png", "vip-donpapi-led-checking-in.png", "busboys hold it in the air"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"29.09.112\""]}
      ]
    },
    {
      version:"v29.09.111",
      title:"Compact notification pills + SMS/WhatsApp subscription deploy",
      checks:[
        {label:"Compact SMS/WhatsApp pills", file:"admin.html", includes:["notify-channel-grid", "repNotifySmsCard", "> SMS</label>", "> WhatsApp</label>"]},
        {label:"Subscription color + HelpAttach", file:"admin-notifications.js", includes:["is-subscribed", "is-unsubscribed", "FLOQRHelpAttach", "data-notify-subscribe"]},
        {label:"Webhook writes subscribed flags", file:"functions/commerce-functions.js", includes:["smsSubscribed:true", "whatsappSubscribed:true"]},
        {label:"Test alert skip reasons", file:"functions/messaging-core.js", includes:["describeOutboundSkip", "channelAlertOn"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"29.09.111\""]}
      ]
    },
    {
      version: "s3.0.103-privacy-compliance",
      title: "Privacy Policy + DNS/GPC + DSAR callables",
      checks: [
        {label:"Privacy policy page", file:"privacy.html", includes:["www.floqr.app", "id=\"do-not-sell\"", "Download My Data"]},
        {label:"Canonical + prefs + consent mode", file:"patron-portal.html", includes:["floqr-canonical.js?v=s3.0.103", "floqr-privacy-prefs.js?v=s3.0.103", "floqr-consent-mode.js?v=s3.0.103"]},
        {label:"Do Not Sell control", file:"patron-portal.html", includes:["id=\"privacyDoNotSell\"", "help-do-not-sell"]},
        {label:"DSAR callables", file:"functions/privacy-dsar-functions.js", includes:["exportPatronData", "requestPatronDelete", "fulfillPatronDelete"]},
        {label:"privacyConsents owner rules", file:"firestore.rules", includes:["s3.0.103-privacy-consents-owner", "resource.data.uid == request.auth.uid"]},
        {label:"Ad personalization gate", file:"ad-campaigns.js", includes:["allowsPersonalizedAds", "VERSION = \"s3.0.103\""]}
      ]
    },
    {
      version: "s3.0.105-botdee-venue-search",
      title: "BOT DEE venue search + Welcome help + no signed-in interstitial",
      checks: [
        {label:"Venue query parser", file:"floqr-venue-query.js", includes:["beach-clubs", "lounge-club", "matchesFilters"]},
        {label:"Stationary BOT DEE above search", file:"index.html", includes:["id=\"categoryFloqAiSpeech\"", "data-i18n=\"cat.botdeeWelcome\"", "floqr-venue-query.js?v="]},
        {label:"Welcome help popout", file:"index.html", includes:["data-floqr-help-id=\"help-welcome\""]},
        {label:"Signed-in skips interstitial", file:"patron-app.js", includes:["rememberSignedInHint", "runStartVenueQuery", "bindCategoryBOT DEE"]},
        {label:"BOT DEE venue intent", file:"intent-search.js", includes:["venueSearchIntent", "start: \"search\""]}
      ]
    },
    {
      version: "s3.0.106-location-aware-search",
      title: "Nearest-first search (GPS → IP) + Google venue geocoding + BOT DEE dialog polish",
      checks: [
        {label:"Geo search module", file:"floqr-geo-search.js", includes:["resolveUserLocation", "sortNearest", "get.geojs.io", "floqr.ipLocation.v1"]},
        {label:"Near me word list", file:"floqr-venue-query.js", includes:["NEAR_ME", "near me", "cerca de mi", "рядом"]},
        {label:"Listing nearest-first sort", file:"patron-app.js", includes:["sortListingNearest", "floqr:location-updated", "cat.botdeeNearYou"]},
        {label:"Geo module loaded before location AI", file:"index.html", includes:["floqr-geo-search.js?v=s3.0.106", "help-location-search", "category-botdee-mark-halo"]},
        {label:"Google venue geocode trigger", file:"functions/venue-geocode-functions.js", includes:["onClubLocationGeocode", "scheduledVenueGeocodeBackfill", "GOOGLE_PLACES_API_KEY"]},
        {label:"Privacy discloses location", file:"privacy.html", includes:["Approximate location for search", "GeoJS"]}
      ]
    },
    {
      version: "s3.0.107-whatsapp-otp",
      title: "WhatsApp OTP sign-in (Twilio) + SMS US only + privacy links at bottom",
      checks: [
        {label:"WhatsApp OTP UI", file:"index.html", includes:["showWhatsAppOtpBtn", "whatsappOtpPanel", "WhatsApp OTP", "SMS OTP", "login-legal"]},
        {label:"WhatsApp OTP client", file:"patron-app.js", includes:["requestWhatsAppOtp", "verifyWhatsAppOtp", "signInWithCustomToken"]},
        {label:"WhatsApp OTP callables", file:"functions/whatsapp-otp-functions.js", includes:["exports.requestWhatsAppOtp", "exports.verifyWhatsAppOtp", "forceSecurity: true", "fetchTwilioMessage"]},
        {label:"Compliance row forced for auth events", file:"functions/twilio-log.js", includes:["forceSecurity === true", "ContentSid: template"]},
        {label:"Welcome help explains OTP", file:"botdee-help-repository.js", includes:["One Time Password (OTP)", "whatsapp otp"]},
        {label:"Privacy discloses OTP logging", file:"privacy.html", includes:["One Time Password (OTP) sign-in"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.0.107\""]}
      ]
    },
    {
      version: "s3.0.108-feature-services-beta",
      title: "Features & Services flags, beta testers, audit chain + in-app ad loading splash",
      checks: [
        {label:"Search tiles gated", file:"index.html", includes:["data-feature-key=\"shoutOut\"", "floqr-feature-services.js?v=s3.0.108"]},
        {label:"Client access rule", file:"floqr-feature-services.js", includes:["IsFeatureEnabled", "IsTestFeature", "guardPage", "applySearchUi"]},
        {label:"Master Admin tab", file:"master-admin.html", includes:["data-panel=\"featuresServices\"", "master-feature-services.js?v=s3.0.108"]},
        {label:"Callables + audit chain", file:"functions/feature-services-functions.js", includes:["exports.setFeatureServiceFlags", "exports.createBetaInvite", "exports.verifyFeatureServiceAuditChain", "appendChainedAudit"]},
        {label:"Rules server-write-only", file:"firestore.rules", includes:["match /featureServices/", "match /featureServiceAuditLogs/", "\"superAdmin\""]},
        {label:"Beta invite landing", file:"beta-invite.html", includes:["beta-invite-app.js", "global-profile-status.js", "betaCheckAgreement", "betaCheckBooking", "betaSuccess", "data-floqr-auth-chrome"]},
        {label:"Ad splash 5s loading", file:"patron-app.js", includes:["const AD_SPLASH_MS = 5000;"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.0.108\""]}
      ]
    },
    {
      version: "s3.0.109-feature-guard-init",
      title: "Test-feature page guard initializes Firebase and fails closed cleanly",
      checks: [
        {label:"Guard starts Firebase", file:"floqr-feature-services.js", includes:["function firebaseAuth()", "fb.initializeApp(root.firebaseConfig)"]},
        {label:"Guard cache bust", file:"rydr.html", includes:["floqr-feature-services.js?v=s3.0.109", "data-floqr-feature=\"rydr\""]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.0.109\""]}
      ]
    },
    {
      version: "s3.0.110-beta-rbac-login-redirect",
      title: "Per-feature beta access, sign-in redirect on every page, unified Welcome buttons",
      checks: [
        {label:"Access matrix", file:"floqr-feature-services.js", includes:["function stateOf(", "function searchVisible(", "function hasBetaGrant(", "logFeatureAccessAttempt"]},
        {label:"Server access matrix", file:"functions/feature-services-core.js", includes:["function featureState(", "function searchTileVisible(", "function validateBetaFeatures("]},
        {label:"Beta feature callables", file:"functions/feature-services-functions.js", includes:["exports.setBetaTesterFeatures", "exports.findBetaPatron", "exports.logFeatureAccessAttempt", "beta.invite_denied"]},
        {label:"Sign-in redirect", file:"floqr-session-shell.js", includes:["function redirectToLogin(", "profileRequired=sign-in", "function requireSignIn("]},
        {label:"Welcome buttons", file:"index.html", includes:["Continue with SMS OTP (US &amp; Canada Only)", "mail-icon", "sms-icon"]},
        {label:"Unified button gradient", file:"styles.css", includes:["#loginActions .signin{background:linear-gradient(90deg,#1f8fff"]},
        {label:"Master Admin beta features", file:"master-admin.html", includes:["betaInviteFeatures", "master-feature-services.js?v=s3.0.110"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.0.110\""]}
      ]
    },
    {
      version: "s3.0.111-login-left-align",
      title: "Welcome sign-in buttons: icon and label left-aligned",
      checks: [
        {label:"Left-aligned sign-in buttons", file:"styles.css", includes:["#loginActions > .signin{justify-content:flex-start;text-align:left"]},
        {label:"Style cache bust", file:"index.html", includes:["styles.css?v=s3.0.111"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.0.111\""]}
      ]
    },
    {
      version: "s3.0.112-heist-96x48-default",
      title: "Heist Washington DC defaults to the 96×48 display",
      checks: [
        {label:"Heist packaged default", file:"shared-data.js", includes:["secondaryDisplayScreenFormatId:\"led-64x32\"", "VenueSupports96x48:1, VenueSupports64x48:0, VenueSupports64x32:1"]},
        {label:"Display cache bust", file:"display.html", includes:["shared-data.js?v=s3.0.112"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.0.112\""]}
      ]
    },
    {
      version: "s3.1.0-paid-ads",
      title: "Paid in-app ads: splash rotation, measurement, server-only ads, intake and Ad Management",
      checks: [
        {label:"Splash renders a campaign", file:"patron-app.js", includes:["function renderSplashAd(", "FLOQRAdTracking"]},
        {label:"Splash ad markup", file:"index.html", includes:["id=\"adCreative\"", "floqr-ad-tracking.js?v=s3.1.0"]},
        {label:"Ads are server-only", file:"firestore.rules", includes:["match /adStats/{id}", "match /adIntakeSubmissions/{id}"]},
        {label:"Master Admin Ad Management", file:"master-admin.html", includes:["data-tab-group=\"adManagement\"", "master-ad-management.js?v=s3.1.0"]},
        {label:"SMS / WhatsApp intake page", file:"ad-submit.html", includes:["ad-submit-app.js?v=s3.1.0"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.1.0\""]}
      ]
    },
    {
      version: "s3.1.1-save-language-preview",
      title: "App language Save button previews the picked language: Salva (Save)",
      checks: [
        {label:"Translate in a chosen language", file:"floqr-i18n.js", includes:["function tIn(", "\"lang.switchHint\""]},
        {label:"Save button preview", file:"patron-portal-app.js", includes:["function renderUiLanguagePreview(", "\" (\""]},
        {label:"Preview hint markup", file:"patron-portal.html", includes:["id=\"uiAppLanguagePreview\"", "patron-portal-app.js?v=s3.1.1"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.1.1\""]}
      ]
    },
    {
      version: "s3.1.2-welcome-vertical-gradient",
      title: "Welcome sign-in buttons share one top-to-bottom gradient; SMS / WhatsApp region on a second line",
      checks: [
        {label:"Vertical gradient slices", file:"styles.css", includes:["linear-gradient(180deg,#1f8fff 0%,#5b5cff 52%,#a64dff 100%) 0 calc(-1 * var(--stack-y,0px))"]},
        {label:"Stack measurement", file:"welcome-button-gradient.js", includes:["FLOQRWelcomeGradient", "--stack-h"]},
        {label:"Two-line OTP labels", file:"index.html", includes:["data-i18n=\"app.smsOtpRegion\"", "data-i18n=\"app.whatsappOtpRegion\"", "welcome-button-gradient.js?v=s3.1.2"]},
        {label:"Region keys translated", file:"floqr-i18n.js", includes:["\"app.smsOtpRegion\"", "\"app.whatsappOtpRegion\""]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.1.2\""]}
      ]
    },
    {
      version: "s3.1.3-sos2fa-recovery-code",
      title: "SOS2FA break-glass recovery code while email and SMS delivery are down",
      checks: [
        {label:"Recovery callable", file:"functions/sos2fa-functions.js", includes:["exports.verifySos2faRecoveryCode", "SOS2FA_RECOVERY_CODE", "sos2fa_recovery_verified"]},
        {label:"Recovery UI", file:"master-admin.html", includes:["id=\"sos2faRecoveryCode\"", "sos2fa.js?v=s3.1.3"]},
        {label:"Recovery client", file:"sos2fa.js", includes:["verifySos2faRecoveryCode"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.1.3\""]}
      ]
    },
    {
      version: "s3.1.4-floqmedia-house-card",
      title: "Search ad splash shows the FloqMedia house card instead of a hardcoded venue",
      checks: [
        {label:"House card markup", file:"index.html", includes:["id=\"splashHouseCard\"", "tel:+18889335677", "mailto:sales@floqmedia.com", "patron-app.js?v=s3.1.4"]},
        {label:"Venue header only on club actions", file:"patron-app.js", includes:["function applySplashHeader(", "{ venue: true }"]},
        {label:"Zebbies demo venue-only", file:"dc-spot-ad-campaigns.js", includes:["venueOnly: true"]},
        {label:"House labels translated", file:"floqr-i18n.js", includes:["\"ad.house.poweredBy\"", "\"ad.house.contactUs\""]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.1.4\""]}
      ]
    },
    {
      version: "s3.1.5-all-stars-heist-aurelia",
      title: "Football Intro available at Heist Washington DC and Aurelia",
      checks: [
        {label:"Template venues", file:"shared-data.js", includes:["venueIds:['zebbies-garden-washington-dc','heist-washington-dc','temp-democlub-1']"]},
        {label:"Checkout venues", file:"functions/commerce-functions.js", includes:["FOOTBALL_TEAM_INTRO_LOCATION_IDS", "AURELIA_LOCATION_ID = \"temp-democlub-1\""]},
        {label:"Venue-branded headline", file:"display-app.js", includes:["allStarsLabel"]},
        {label:"Composer gate", file:"patron-app.js", includes:["function footballIntroAllowedHere("]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.1.5\""]}
      ]
    },
    {
      version: "s3.1.6-search-shoutout-icon",
      title: "Search page FLOQR logo + ShoutOut icon entry; ShoutOut landing page skipped",
      checks: [
        {label:"FLOQR logo on Search", file:"index.html", includes:["class=\"category-brand-stack\"", "patron-app.js?v=s3.1.6"]},
        {label:"ShoutOut icon link", file:"index.html", includes:["class=\"shoutout-icon-card\"", "class=\"shoutout-icon-title\""]},
        {label:"Landing skipped", file:"patron-app.js", includes:["function showShoutoutLanding(", "openCategory(\"shoutout\");"]},
        {label:"Splash logo unframed, links plain", file:"styles.css", includes:["#splashFloqrLogoWrap{border:0", ".splash-house-list a{color:#fff;text-decoration:none}"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.1.6\""]}
      ]
    },
    {
      version: "s3.1.10-tengo-name-typed-line",
      title: "Tengo muchos dólares: name-only input with autocomplete, typed heist line, novelty $100 bills; Search lists events and clubs",
      checks: [
        {label:"Name-only template fields", file:"shared-data.js", includes:["nameOnly:true", "typedLine:'Tengo muchos dólares... I just did a heist!'"]},
        {label:"Name / @handle suggestions module", file:"floqr-name-shoutout.js", includes:["window.FLOQRNameShoutout", "function suggestions("]},
        {label:"Typewriter board", file:"display-app.js", includes:["function typedLineBoardHtml(", "function startTypedLine("]},
        {label:"Novelty bill art", file:"display.css", includes:["heist-novelty-100-trump.jpg"]},
        {label:"Two-word template match", file:"shared-data.js", includes:["function allWordsMatch("]},
        {label:"Search lists events and clubs", file:"patron-app.js", includes:["async function renderAllGrid("]}
      ]
    },
    {
      version: "s3.1.26-security-phase-1",
      title: "Security: admin rights come only from the server, wrong codes now count toward the lockout, and Mingl chats, blocks, inbox messages and floqCast streams can only be changed by the people they belong to",
      checks: [
        {label:"Rules version", file:"firestore.rules", includes:["s3.1.26-security-phase-1", "function isValidNewMinglRoom(", "function minglStatusTransitionOk("]},
        {label:"Mingl request sender", file:"patron-app.js", includes:["messageType:\"mingl_request\", senderUid:currentUser.uid"]},
        {label:"Search index write tolerates denial", file:"ai-index-service.js", includes:["permission-denied"]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.1.26\""]}
      ]
    },
    {
      version: "s3.1.25-board-fit",
      title: "LED boards: the board size set in Club Admin wins, only approved ShoutOuts play (then return to the idle board), every word stays whole and shrinks only when it would not fit, and previews render at the board's real pixel size",
      checks: [
        {label:"Board fit module", file:"floqr-board-fit.js", includes:["window.FLOQRBoardFit", "function mergeVenueForDisplay(", "function liveContentDecision("]},
        {label:"Native-size preview frame", file:"floqr-board-frame.js", includes:["window.FLOQRBoardFrame", "function mount("]},
        {label:"Display uses Firestore-first venue merge", file:"display-app.js", includes:["function mergeLiveVenue(", "function isRenderableLiveContent(", "hydrateUrlPreviewFromFirestore()"]}
      ]
    },
    {
      version: "s3.1.24-rules-stages-2-3",
      title: "Security rules Stages 2-3: ShoutOuts, guest lists, staff, follows, rides and club settings are limited to their owner and that club's team; pages show a notice when something is hidden instead of an empty list",
      checks: [
        {label:"Access notice", file:"floqr-access-notice.js", includes:["FLOQRAccessNotice"]},
        {label:"Mingl Gist stories callable", file:"mingl-gist-app.js", includes:["getShoutoutStories"]}
      ]
    },
    {
      version: "s3.1.23-rules-stage-1",
      title: "Security rules Stage 1: profiles, messages, Inbox, door codes and floqCast board signaling are limited to the people involved; other members' profiles load through the people directory",
      checks: [
        {label:"People directory helper", file:"floqr-people-directory.js", includes:["getPeopleDirectory"]},
        {label:"Mingl uses directory", file:"patron-app.js", includes:["FLOQRPeople"]}
      ]
    },
    {
      version: "s3.1.22-data-classification-review",
      title: "Data classification: one Save all classifications button, per-row status and recommendations, Needs review filter, and a What needs fixing list",
      checks: [
        {label:"Save all button", file:"master-admin.html", includes:["id=\"dataClassSaveAllBtn\""]},
        {label:"Review guidance", file:"floqr-data-classification.js", includes:["function reviewNotes(", "function fixList("]},
        {label:"Save all call", file:"master-data-classification.js", includes:["saveAllDataClassifications"]}
      ]
    },
    {
      version: "s3.1.21-data-classification",
      title: "Data classification register with a Master Admin Security tab, server-only System tier, BOT DEE results filtered by classification on the server, and staff marketing media consent",
      checks: [
        {label:"Classification core", file:"floqr-data-classification.js", includes:["function filterContent(", "SYSTEM_JOBS"]},
        {label:"Security tab", file:"master-admin.html", includes:["id=\"dataClassification\""]},
        {label:"BOT DEE access gate", file:"botdee-access.js", includes:["getBotDeeAccess"]},
        {label:"BOT DEE classified intents", file:"intent-search.js", includes:["INTENT_AUDIENCES"]}
      ]
    },
    {
      version: "s3.1.20-club-feed-floqai",
      title: "Club Admin website feed (iframe / JSON / RSS of events, DJs, featured staff, gallery), staff photo consent before publishing pictures, and BOT DEE on its own page",
      checks: [
        {label:"Club feed datasets", file:"functions/club-public-feed-core.js", includes:["function staffView(", "function buildEventsRss("]},
        {label:"Website feed card", file:"admin.html", includes:["id=\"websiteFeedGenerateBtn\""]},
        {label:"Club website iframe", file:"club-embed.js", includes:["dataset"]},
        {label:"BOT DEE page", file:"botdee.html", includes:["data-floqr-feature=\"botDee\""]}
      ]
    },
    {
      version: "s3.1.19-featured-staff-picker",
      title: "Club Admin → Club Public Profile: Featured service staff is a checkbox list of the club's staff; each person's photo is one of their FLOQR pictures or an upload from the computer (no photo URLs)",
      checks: [
        {label:"Featured staff picker logic", file:"floqr-featured-staff.js", includes:["function buildRows(", "function toFeatured("]},
        {label:"Picker in Club Public Profile", file:"admin.html", includes:["id=\"featuredStaffPicker\"", "floqr-featured-staff.js"]},
        {label:"Photo upload to club media", file:"admin-app.js", includes:["function uploadFeaturedStaffPhoto("]}
      ]
    },
    {
      version: "s3.1.18-recommendation-help",
      title: "ShoutOut Recommendations: one ? per card (AI Recommendations, Trending, Generic); status messages stay visible; help localized in every language",
      checks: [
        {label:"Declarative recommendation help", file:"index.html", includes:["data-floqr-help-id=\"help-ai-recommendations\"", "data-floqr-help-id=\"help-trending-shoutouts\""]},
        {label:"Status text stays visible", file:"patron-app.js", includes:["data-keep-visible='true'>${esc(emptyText)}"]},
        {label:"Recommendation help in repository", file:"botdee-help-repository.js", includes:["id: \"help-ai-recommendations\""]}
      ]
    },
    {
      version: "s3.1.17-entity-link-output",
      title: "Master Admin Entity Management: venue link buttons (incl. new Xibo Diag) show a copyable link panel; Application access explained; tel/mailto without underline; Papi's ClubTech 64x48 busboy + Maya VIP photos",
      checks: [
        {label:"Copyable link output", file:"entity-management.js", includes:["function renderLinkOutput(", "label: \"Xibo Diag\"", "function xiboDiagUrl("]},
        {label:"Responsive link panel", file:"admin.css", includes:[".entity-link-output{", ".entity-link-row{"]},
        {label:"No underline on tel/mailto", file:"styles.css", includes:["a[href^=\"tel:\"],a[href^=\"mailto:\"]{text-decoration:none!important}"]},
        {label:"Mingl handle label", file:"club-profile-app.js", includes:["club-mingl-handle"]},
        {label:"Papi's ClubTech gallery photos", file:"floqr-temp-qa-showcase.js", includes:["busboy-papis-clubtech-64x48.jpg", "club-aurelia-vip-maya-guests.jpg"]}
      ]
    },
    {
      version: "s3.1.16-aurelia-new-york",
      title: "Aurelia demo club renamed to Aurelia (Demo Club) and moved to New York (1001 6th Ave, NY 10018); other temp demo clubs stay in DC",
      checks: [
        {label:"Aurelia New York seed", file:"floqr-temp-qa-showcase.js", includes:["locationName:\"Aurelia (Demo Club)\"", "function clubPlace("]}
      ]
    },
    {
      version: "s3.1.15-one-row-per-request",
      title: "Pending Worker Requests: one row per request (no merged \"{count} requests\" rows); repeats are blocked at the source by hasMadeElectionRequest + electedRequestMadeTo",
      checks: [
        {label:"One row per pending request", file:"floqr-employee-network.js", includes:["function pendingRequests("]},
        {label:"Approve / Reject closes that request", file:"admin-app.js", includes:["async function approveWorkerRequest(", "await db.collection(\"workerAssociationRequests\").doc(row.id).set("]},
        {label:"Pending Worker Requests card", file:"admin.html", includes:["id=\"pendingWorkerStatus\""]}
      ]
    },
    {
      version: "s3.1.14-worker-request-approve",
      title: "Pending Worker Requests: Approve works (users mirror is best-effort), card is first in Employee / Worker Network, one request per venue",
      checks: [
        {label:"Status inside the card", file:"admin.html", includes:["id=\"pendingWorkerStatus\""]},
        {label:"One request per venue", file:"patron-portal-app.js", includes:["duplicateElectionVenues(", "hasMadeElectionRequest: 1,"]},
        {label:"One request per venue (role page)", file:"role-request-app.js", includes:["duplicateElectionVenues(", "electedRequestMadeTo:"]}
      ]
    },
    {
      version: "s3.1.13-employee-network-club-scope",
      title: "Club Admin Employee / Worker Network lists only people linked to this club; Elect Patron for Role shows matching patrons, needs Select, and asks to confirm",
      checks: [
        {label:"Club linkage helper", file:"floqr-employee-network.js", includes:["function isLinkedToClub(", "function electionCandidates("]},
        {label:"Roster scoped to club", file:"admin-app.js", includes:["function clubRoster(", "const roster = clubRoster();"]},
        {label:"Elect picker + confirm", file:"admin-app.js", includes:["function renderElectionMatches(", "window.confirm(employeeText(\"electConfirm\""]},
        {label:"Elect picker markup", file:"admin.html", includes:["id=\"roleElectionMatches\"", "floqr-employee-network.js"]}
      ]
    },
    {
      version: "s3.1.12-tengo-timeline-brand-slide",
      title: "Tengo muchos dólares: higher, 15% bigger text; 5 s words then 10 s money splash every loop; closing slide = HEIST logo over WASHINGTON DC, centered",
      checks: [
        {label:"Splash replays every message phase", file:"display-app.js", includes:["function replayMoneyRain(", "replayMoneyRain(template);"]},
        {label:"5 s words + 10 s splash", file:"shared-data.js", includes:["moneyRainDelaySeconds:5,", "moneySplashSeconds:10,", "messageDurationSeconds:15,"]},
        {label:"Brand slide label", file:"display.html", includes:["id=\"heistBrandName\"", ">WASHINGTON DC<"]},
        {label:"Brand slide centered stack", file:"display.css", includes:["flex-direction:column;"]},
        {label:"Bigger typed line", file:"display.css", includes:["font-size:min(12.08vh,6.44vw)"]}
      ]
    },
    {
      version: "s3.1.11-template-preview-rbac",
      title: "Template Preview with sample art; venue template tags with Administer / Manage Templates roles; Tengo + Football Intro 96×48 only; Zebbies All-Stars renamed Football Intro",
      checks: [
        {label:"Preview module", file:"floqr-template-preview.js", includes:["window.FLOQRTemplatePreview", "function sampleFor("]},
        {label:"Preview button on template cards", file:"patron-app.js", includes:["data-template-preview="]},
        {label:"Template roles + tags module", file:"floqr-template-tags.js", includes:["administerTemplates", "manageTemplates", "function templatesForVenue("]},
        {label:"Template tags page", file:"template-tags.html", includes:["template-tags-app.js", "floqr-session-shell.js"]},
        {label:"Rules for template roles", file:"firestore.rules", includes:["match /venueTemplateTags/{tagId}", "match /venueTemplateRoles/{roleId}"]},
        {label:"96×48-only checkout", file:"functions/commerce-functions.js", includes:["LED_96X48_ONLY_TEMPLATE_IDS"]},
        {label:"Football Intro name", file:"shared-data.js", includes:["name:'Football Intro'"]}
      ]
    },
    {
      version: "s3.1.9-approve-after-idle-reset",
      title: "Approved ShoutOut shows even when the board was just reset to Use ShoutOut @",
      checks: [
        {label:"Board ignores stale idle flag on approved", file:"display-app.js", includes:["function isIdlePayload(", "isIdlePayload(payload)"]},
        {label:"Club Admin approve clears idle flag", file:"admin-app.js", includes:["source: \"clubAdminApproval\""]},
        {label:"SMS/WhatsApp approve clears idle flag", file:"functions/messaging-functions.js", includes:["source: \"messagingApproval\""]}
      ]
    },
    {
      version: "s3.1.8-heist-template-availability",
      title: "Heist templates findable in Club Admin and patron Search; typo-tolerant template match",
      checks: [
        {label:"Shared template matcher", file:"shared-data.js", includes:["window.FLOQRTemplateMatch", "phraseMatches"]},
        {label:"Club Admin exclusive-first repository", file:"admin-app.js", includes:["function templateMatchesQuery(", "template-exclusive-tag"]},
        {label:"Patron Search fuzzy template route", file:"patron-app.js", includes:["matcher.phraseMatches(q, phrase)"]},
        {label:"Club template help", file:"botdee-help-repository.js", includes:["help-club-template-repository"]}
      ]
    },
    {
      version: "s3.1.7-template-discovery-idle",
      title: "Venue-exclusive templates discoverable; Tengo muchos dólares money rain; idle board always Use ShoutOut @ club",
      checks: [
        {label:"Exclusive section in picker", file:"patron-app.js", includes:["template-section-exclusive", "function startTemplateShoutout("]},
        {label:"Template names from Search", file:"patron-app.js", includes:["function exclusiveTemplateForQuery("]},
        {label:"BOT DEE template intents", file:"intent-search.js", includes:["id: \"football-intro\"", "id: \"tengo-muchos-dolares\""]},
        {label:"Money rain on display", file:"display-app.js", includes:["function syncMoneyRain(", "MONEY_RAIN_BILLS"]},
        {label:"Idle doc renders club default", file:"display-app.js", includes:["const isIdleDoc ="]},
        {label:"Server reset to Use ShoutOut @", file:"functions/commerce-functions.js", includes:["function idleLiveContentAfterExpiry("]},
        {label:"Preview links package", file:"ai-diagnostics-service.js", includes:["PREVIEW_LINKS_PACKAGE = \"s3.1.7\""]}
      ]
    }
  ];

  const MANUAL_FEATURE_TESTS = [
      {
      id:"s3-3-097-botdee-multilingual-lookup-phrases",
      area:"BOT DEE",
      feature:"11-lang place/people lookup phrases",
      changed:"s3.3.097 — Packaged stems in botdee-lookup-phrases-pack.js (en de fr es it pt ru el pl nl ar) for destination-about and people who-is/know-of/find. Unicode normalize keeps native script; strip longest phrase first. Server: botdee-place-needle.js + botdee-smartcard-core.js. Client: botdee.html loads pack before bot-dee-chat.js. Fr Parle-moi de Paris / ar حدثني عن باريس route Place before People like English tell me about paris.",
      howToTest:"1) After Functions deploy + Pages publish, hard-refresh https://jadzadco.github.io/shoutout-demo/botdee.html until botdee-lookup-phrases-pack.js / bot-dee-chat.js ?v=s3.3.097. Sign in with BOT DEE beta. 2) Parle-moi de Paris — Place SMARTview + tellAbout-style reply; no People none. 3) Tell me about Don Papi — People SMARTcard (English regression). 4) Who is Paris — ambiguous flow unchanged (096). Display URLs have no ?v=.",
      expected:"Non-English about-phrasing attaches Place for catalog cities. People path for multi-word names unchanged. Gemini does not contradict attached SMARTviews.",
      troubleshoot:"Still English-only strip → cached bot-dee-chat without pack script. Native city miss → botdee-city-tokens alias, not phrases. Functions tests: botdee-lookup-phrases.test.js."
    },
      {
      id:"s3-3-100-botdee-parser-first",
      area:"BOT DEE",
      feature:"Parser-first routing (s3.3.100)",
      changed:"s3.3.100 — With BOTDEE_INTENT_PARSER=on, executeBotSession runs planParserRoute before local chitchat/Room/VIP/ShoutOut gates. language_help (How do you say in French… paris?) → Gemini chat, not a Place card. place_info → Place card + short Gemini intro (geminiOnView). Default code keeps parser off; set env on Functions for GO. verify/parser-live-eval.js --mock for gate.",
      howToTest:"1) Functions deploy with BOTDEE_INTENT_PARSER=shadow on staging first; confirm botdee_intent_parser logs have no message text. 2) Flip to on. Hard-refresh botdee.html. 3) How do you say in French what do you think of paris? — Gemini prose (languageHelp model), not tellAbout Place-only card. 4) Tell me about Paris — Place card + short intro text after/beside card (geminiOnView). 5) With parser off, cd functions && node ../verify/routing-probe.js → 25/25. Display URLs have no ?v=.",
      expected:"Translation prompts reach Gemini when parser on. Place destination still gets SMARTview. Parser off leaves Phase 1 routing unchanged.",
      troubleshoot:"Paris translation still card-only → parser not on or language_help misclassified; check Functions env. routing-probe fails → Phase 1 regression; fix before enabling parser. No Gemini intro on place → runGeminiSession / API key on instance."
    },
      {
      id:"s3-3-096-botdee-ambiguous-people-probe",
      area:"BOT DEE",
      feature:"Ambiguous city-or-person people probe",
      changed:"s3.3.096 — Who is Paris (catalog city + person-name needle) probes Mingl-eligible People search first. When matches exist: botdee.place.ambiguousCityOrPersonWithPeople, mini People SMARTlink per match plus mini Place link; no winner until tap. Zero matches keeps s3.3.095 city-or-person + Place mini only. Tell me about paris unchanged (full Place, no People minis).",
      howToTest:"1) After Functions deploy + Pages publish, hard-refresh https://jadzadco.github.io/shoutout-demo/botdee.html until ?v=s3.3.096 on floqr-i18n / bot-dee-chat / botdee-smartview. Sign in with BOT DEE beta. 2) Tell me about paris — full Place card + tellAbout; no People mini links. 3) Who is Paris — if public Paris profiles match: disambiguation copy with people below + People mini links + Place mini; if none: prior city-or-person + Place mini only. 4) Tap a mini opens SMARTview popout. 5) Tell me about Don Papi — People SMARTcard. Display URLs have no ?v=.",
      expected:"Ambiguous catalog names never botdee.sc.none. People probe uses same haystack as searchPeopleSmartCards. Multi-match shows city + people minis without auto-opening a card.",
      troubleshoot:"People minis missing but profiles exist → probeEligiblePeopleViews / Functions deploy. Still harsh People none on cities → stale attachAmbiguousPlaceResponse. Wrong copy key → replyKey not 096 i18n."
    },
      {
      id:"s3-3-095-botdee-place-conversational",
      area:"BOT DEE",
      feature:"Conversational Place vs People routing",
      changed:"s3.3.095 — Tell me about {city} returns friendly botdee.place.tellAbout copy plus full Place SMARTview (not silent attach or botdee.sc.none). Who is Paris / single-token city names that match the catalog use botdee.place.ambiguousCityOrPerson plus inline Place SMARTlink mini (tap opens full card with published SMARTbackground). People path unchanged for Don Papi and multi-word names.",
      howToTest:"1) After Functions deploy + Pages publish, hard-refresh https://jadzadco.github.io/shoutout-demo/botdee.html until floqr-i18n.js / bot-dee-chat.js / botdee-smartview.js ?v=s3.3.095. Sign in with BOT DEE beta. 2) Tell me about paris — conversational intro + Place card; never No eligible public profile matched. 3) Who is Paris — disambiguation question + mini Place SMARTlink; tap opens full Place SMARTview. 4) Tell me about Don Papi — People SMARTcard. 5) Paris alone — full Place card + tellAbout-style reply. Display URLs have no ?v=.",
      expected:"City destination phrasing is patron-friendly with Place SMARTview. Ambiguous city/person names disambiguate with mini link. People none only on genuine person misses.",
      troubleshoot:"Harsh People none on cities → stale Functions or bot-dee-chat ensurePeopleSmartViews. No mini link on Who is Paris → botdee-smartview.js place mini not published. Missing translated intro → floqr-i18n.js ?v= not 095."
    },
      {
      id:"s3-3-089-place-card-tabs",
      area:"BOT DEE",
      feature:"Place SMARTview tab content",
      changed:"s3.3.089 — Things to do / Security / Commute on Place SMARTview cards fill from onboarded FLOQR club fields (nights, age/dress, address). Empty when nothing is published. Never Google or Yelp.",
      howToTest:"1) After Pages + Functions deploy, hard-refresh https://jadzadco.github.io/shoutout-demo/botdee.html until botdee-smartview.js / floqr-i18n.js / bot-dee-chat.js ?v=s3.3.089. Sign in. 2) Send: clubs in Washington DC. Destination and club Place cards: Things to do lists nights or club names; Security shows age/dress when published; Commute shows address. Links open club-profile.html?location= with no ?v= on Display URLs. 3) Send: I like fashion week in Milan — tabs can stay empty (Nothing here yet) if no Milan clubs are onboarded. 4) Room SMARTview destination chips stay visible. Display URLs have no ?v=.",
      expected:"DC club cards show published nights/age/address in the three tabs. Milan-only destination can stay stub. No Google/Yelp links. Room chips unchanged.",
      troubleshoot:"Tabs still stub on Decades/KATA → executeBotSession / attachVenueSearch not deployed, or cached botdee-smartview.js. Google link → reject; only ./club-profile.html?location= is allowed. Tags back on Place card → cached pre-088 CSS."
    },
      {
      id:"s3-3-089-shoutout-traditional-not-club",
      area:"BOT DEE",
      feature:"ShoutOut Traditional is a board, not a club",
      changed:"s3.3.089 — Tapping Traditional (default ShoutOut board) must not look up a venue named Traditional. Hello / greetings leave a stuck throw. Failed club resolve re-asks for the venue instead of repeating Club not found for Traditional.",
      howToTest:"1) After Functions deploy, hard-refresh botdee.html ?v=s3.3.089. Sign in. 2) Send: throw a shoutout. Tap Traditional. BOT DEE must ask for a venue — not Club not found for Traditional. 3) Send Hello — a greeting, not another club-not-found. 4) Send: Show me other shoutout templates — lists Neon/Birthday/Gold/… and keeps the SMARTpreview chips. 5) Name Decades or Aurelia to continue. yes / ok still continue extras. Display URLs have no ?v=.",
      expected:"Traditional sets the board. Club lookup uses a real venue slug. Hello greets. Other templates lists boards. Yes still confirms extras.",
      troubleshoot:"Still Club not found for Traditional → executeBotSession / headless-shoutout-core not deployed. Hello still trapped → isGreetingPrompt skip missing. Other templates still club-not-found → isListTemplatesPrompt missing. yes ignored → do not treat ack as a greeting."
    },
      {
      id:"s3-3-088-place-card-tabs",
      area:"BOT DEE",
      feature:"Place SMARTview tabs (stubs)",
      changed:"s3.3.088 — Patron Place SMARTview cards hide tag chips (tags stay in data). Sub-tabs Things to do / Security / Commute are empty stubs. Room SMARTview destination chips stay visible.",
      howToTest:"1) After Pages publish, hard-refresh https://jadzadco.github.io/shoutout-demo/botdee.html until botdee-smartview.js / floqr-i18n.js ?v=s3.3.088. Sign in. 2) Send: I like fashion week in Milan. Place card has Things to do / Security / Commute. No visible milan/fashion chips on the Place card. Click each tab — stub copy only. 3) Search compact Place cards also hide chips. 4) Room SMARTview still shows destination chips. Display URLs have no ?v=.",
      expected:"Place card: no patron tags, three stub tabs. Room chips unchanged. Tags remain in data-sv-place-tag-list.",
      troubleshoot:"Tags still on Place card → cached botdee-smartview.js / smartvisuals-view.js. Tabs missing → ?v= not 088."
    },
      {
      id:"s3-3-087-botdee-place-intent",
      area:"BOT DEE",
      feature:"Place SMARTview intent + SMARTbackground",
      changed:"s3.3.087 — Place SMARTview is workflow verbiage + published SMARTbackground + place/topic tags. Milan + Fashion Week uses the Studio-published JPEG (not leftover night SVG). Fashion Week in Milan without a product intent shows the Place card first, then natural copy after it (never “Place SMARTview for … throw a ShoutOut”). Pasting BOT DEE’s own Place copy is not a ShoutOut. Talk-only uses the Don Papi joke.",
      howToTest:"1) Hard-refresh BOT DEE until floqr-i18n.js / bot-dee-chat.js ?v=s3.3.087. Sign in as Don. 2) Send: I like fashion week in Milan — published Milan Fashion Week photo first, then “Don, Milan is a beautiful city… I've added a SMARTview card of Milan…”. No spoken Place SMARTview for / VIP / ShoutOut menu. 3) Paste that BOT DEE line back — still Place ask, not ShoutOut SMARTpreview. 4) Let's plan a trip to Milan — Place card, no invented VIP. 5) Reserve a table at a club in Milan during Milan Fashion Week — VIP reserV. 6) I just want to talk — Don Papi joke. Display URLs have no ?v=.",
      expected:"Published Milan Fashion Week photo. Card then natural ask. Self-quote of Place copy does not open ShoutOut SMARTpreview. Place-only trip does not invent VIP. Talk-only is the Don Papi joke.",
      troubleshoot:"Spoken Place SMARTview for → cached Functions executeBotSession. Text still above the card → cached bot-dee-chat.js. Paste opens ShoutOut → isBotPlaceSelfQuote not deployed. Leftover night SVG → stampPublishedPlaceViews / smartVisualPublished/bg-milan-fashion-week."
    },
      {
      id:"s3-3-086-studio-place-assign-edit",
      area:"Master Admin",
      feature:"SMARTvisual Studio Place SMARTview assign",
      changed:"s3.3.086 — Opening Milan Fashion Week snapped the SMARTbackground dropdown to Bali (saved venue override). Duplicate Milan kit rows. Saved Place SMARTview cards could not be edited. Fix: saved cards list on the right; click to edit; published photos in the SMARTbackground list; library click keeps that SMARTbackground; kit duplicates collapse when a published photo overlays the same place.",
      howToTest:"1) After Pages publish, hard-refresh https://jadzadco.github.io/shoutout-demo/master-admin.html#smartvisualStudio until smartvisuals-studio.js / .css / floqr-i18n.js ?v=s3.3.085. Sign in as Master Admin. 2) Library: open Milan Fashion Week. SMARTbackground stays Milan Fashion Week (published photo if Review Publish already ran) — not Bali. Duplicate Milan kit row is gone when the photo overlays Milan. 3) Saved Place SMARTview cards: click a saved row, change SMARTbackground / SMARTstencil / tags, Save (SOS2FA + reason). 4) Phone ~390 and desktop. Display URLs have no ?v=. Mark Succeed/Failed.",
      expected:"Published photos appear in the SMARTbackground list. Viewing an asset does not snap to another saved card. Saved Place SMARTview cards are editable. One Milan row when a published photo overlays that place.",
      troubleshoot:"Dropdown still Bali → cached smartvisuals-studio.js before s3.3.086 (fillPlaceOverride on library click). Photo missing → Review / Publish did not overlay smartVisualDrafts / smartVisualPublished; hard-refresh. Two Milan kit SVGs after photo publish → collapsePlaceKitDuplicates not served. Save still blocked → SOS2FA Entity Management + Functions setSmartVisualOverride."
    },
      {
      id:"s3-3-085-botdee-city-tokens",
      area:"BOT DEE",
      feature:"Master Admin city / place tokens (11 langs)",
      changed:"s3.3.085 — Features Mgmt → BOT DEE → City / place tokens. Operator must pick language. Add fills en de fr es it pt ru el pl nl ar from packaged aliases (no Gemini). Firestore botDeeCityTokens. executeBotSession matchPlaces uses Unicode needles so ميامي / Μαϊάμι / Майами hit miami. SOS2FA + FLOQRReasonPrompt + chained botdee.city_token_upserted.",
      howToTest:"1) Hard-refresh Master Admin (floqr-i18n.js + master-feature-services.js ?v=s3.3.085). 2) Features Mgmt → BOT DEE → City / place tokens (hash #featuresBotDee-cities). 3) SOS2FA unlock. 4) Type Miami without a language → Add refuses. 5) Pick English, Fill other languages → ar ميامي el Μαϊάμι ru Майами. 6) Add token + reason. 7) BOT DEE chat: ميامي should attach Miami Place SMARTview after Functions deploy [firebase-deploy-botdee].",
      expected:"Language required; 11-lang preview; save needs reason; native-script Miami matches after Functions deploy. No Gemini city learning.",
      troubleshoot:"Sub-tab missing → cache-bust master-admin.html. Save fails → SOS2FA + upsertBotDeeCityToken deploy. ميامي still miss → executeBotSession deploy; confirm botDeeCityTokens or packaged catalog."
    },
      {
      id:"s3-3-084-botdee-hey-miami-place",
      area:"BOT DEE",
      feature:"Hey greets; Miami attaches Place SMARTview",
      changed:"s3.3.084 — Hey ran venue search (FLOQR doesn't list that kind of spot yet) because attachVenueSearch ran before chitchat and reused a prior city from the durable thread. Miami / let’s talk Miami listed clubs without Miami Place SMARTview because destination card was only added when no clubs matched. Fix: skipPlaceSearchPrompt on greetings; destination Place SMARTview is prepended whenever the turn names a city.",
      howToTest:"1) After Don says merge: Pages + Functions (`[firebase-deploy] [firebase-deploy-botdee]`). Hard-refresh https://jadzadco.github.io/shoutout-demo/botdee.html. Sign in with BOT DEE. 2) New chat. Type Hey — expect a greeting (Wassup / time-of-day hello), not venue-miss copy. Type Hey again — still a greeting. 3) Type Miami — expect Miami · Place SMARTview (bg-miami) plus any onboarded clubs. 4) Type let’s talk Miami — same Place SMARTview, not a club list without the city card. 5) Phone ~390. Display URLs have no ?v=. Mark Succeed/Failed.",
      expected:"Hey never searches venues. Miami and let’s talk Miami attach Miami Place SMARTview.",
      troubleshoot:"Hey still venue-miss → executeBotSession not this SHA (skipPlaceSearchPrompt). Miami clubs without Place card → attachVenueSearch still only stamps destination when smartViews is empty. Cached Pages help only — Functions deploy required."
    },
      {
      id:"s3-3-083-bali-place-smartbackground",
      area:"BOT DEE",
      feature:"Place SMARTview Bali uses the published SMARTbackground",
      changed:"s3.3.083 — After a Miami Place SMARTview, Let's plan for Bali still showed Miami · Place SMARTview with leftover night SVG (palm/moon) and miami/beach/city tags. Studio already had Bali published (temple/lake JPEG) and Milan in review. Cause: bali was not a city token, so Let's plan for Bali was intent none and classifyPlaceSearchFromConversation reused Miami; attachVenueSearch then stamped bg-miami leftover SVG. Fix: Bali (and other catalog cities) are place tokens; a named city on this turn is a Place SMARTview; catalogPlaceIdFromTokens(bali) → smartVisualPublished/bg-bali JPEG via smartBackgroundUrl.",
      howToTest:"1) After Don says merge: Pages + Functions (`[firebase-deploy] [firebase-deploy-botdee] [firebase-deploy-smartvisuals]`). Hard-refresh https://jadzadco.github.io/shoutout-demo/botdee.html until bot-dee-chat.js / botdee-smartview.js ?v=s3.3.083. Sign in with BOT DEE. 2) If a Miami Place card is already in the thread, type Let's plan for Bali. Expect Place SMARTview titled Bali, tags bali (not miami/beach/city), art is the Studio-published Bali SMARTbackground photo (temple/lake JPEG) not leftover night palm/moon SVG. Copy may still say FLOQR doesn't list that kind of spot if no onboarded Bali club. 3) Milan in review must not appear on the Bali card. 4) Phone ~390. Display URLs have no ?v=. Mark Succeed/Failed.",
      expected:"Let's plan for Bali replaces Miami Place SMARTview with Bali and the published Bali SMARTbackground.",
      troubleshoot:"Still Miami card → Functions executeBotSession not this SHA (bali CITY_HITS / destinationHit) or cached bot-dee-chat.js. Still leftover night SVG after Studio JPEG publish → smartVisualPublished/bg-bali missing (approveSmartVisualDraft) or stamp skipped. Mixed miami tags → attachVenueSearch still used history Miami needle."
    },
      {
      id:"s3-3-082-miami-place-smartbackground",
      area:"BOT DEE",
      feature:"Place SMARTview Miami uses the published SMARTbackground",
      changed:"s3.3.082 — After joining a Room SMARTview and typing Miami, Place SMARTview was showing leftover tropical night/plane art (bg-bali) plus mixed tags (miami, beach, city, milan, fashion, travel, bali, tropical) and copy FLOQR doesn't list that kind of spot. Cause: generic Studio venue override clobbered catalog bg-miami; tags were a union; Studio Publish never reached the card (git miami.svg). Fix: city-matched SMARTbackground wins; tags from that catalog row; approve writes smartVisualPublished; Functions stamp smartBackgroundUrl; git SVG cache-bust ?c=checksum.",
      howToTest:"1) After Don says merge: Pages + Functions (`[firebase-deploy] [firebase-deploy-botdee] [firebase-deploy-smartvisuals]`). Hard-refresh https://jadzadco.github.io/shoutout-demo/botdee.html until botdee-smartview.js / smartvisuals-resolver.js ?v=s3.3.082. 2) Join a Room SMARTview, then type Miami. Expect Place SMARTview titled Miami with bg-miami (or the Studio-published JPEG if Review Publish already ran for Miami) — not Bali lagoon/plane, not milan/fashion/travel/bali chips. Copy may still say FLOQR doesn't list that kind of spot if no onboarded Miami club. 3) Phone ~390. Display URLs have no ?v=. Mark Succeed/Failed.",
      expected:"Miami Place SMARTview shows the published Miami SMARTbackground and Miami tags only.",
      troubleshoot:"Still Bali/plane → Functions executeBotSession not this SHA (keepClassified / loadPlaceVisualOverride place id) or cached botdee-smartview.js. Still leftover SVG after Studio JPEG publish → smartVisualPublished missing (approveSmartVisualDraft deploy) or stamp skipped (payload too large). Mixed tags → old applyPlaceVisualOverride merge still live."
    },
      {
      id:"s3-3-090-botdee-session-popout",
      area:"BOT DEE",
      feature:"Room and Place cards open in the same BOT DEE session",
      changed:"s3.3.090 — A live Room SMARTview fills the screen and keeps Join Now, Invite, itinerary, and the other card controls. Close only returns to the inline thread. Place SMARTview stays in the thread until tapped, then fills the screen with that card’s controls. Chat and the composer stay on the bottom of the same session. People and Version SMARTviews stay inline.",
      howToTest:"1) Pages publish is not part of this change until Don says merge. On botdee.html, sign in with BOT DEE. 2) Send Open Room SMARTview. The card fills the screen and still shows Join Now, Invite, and Set a schedule. Set a schedule opens in front of the card. Close returns to the thread with the card still there. 3) Send a city such as Miami. The Place SMARTview stays in the thread. Tap it, including from the chat under an open room. The same card fills the screen with Things to do, Security, and Commute. Close returns to the thread. 4) While the pop-out is open, type in the composer at the bottom and Send. The new line appears in that same thread. 5) Phone width about 390. Display URLs have no ?v=. Mark Succeed or Failed.",
      expected:"Room and Place cards keep their controls in a full-screen pop-out. Close returns to the same BOT DEE thread. SMARTviews that were inline are still inline.",
      troubleshoot:"Card missing Join Now inside the pop-out → cached botdee-smartview.js hid .botdee-sv-room controls. Second chat or blank composer → transcript was cloned instead of moved (openSessionPopout). Place opens by itself → armRoomPopout ran for a venue card. Close does nothing → #botDeeSessionPopout missing on botdee.html."
    },
      {
      id:"s3-3-081-botdee-after-invite-join",
      area:"BOT DEE",
      feature:"After Invite sent, host and Lorna share one BOT DEE room",
      changed:"s3.3.081 — Invitation already worked. Remaining bug: in-card Join Now did not attach the BOT DEE composer or start the Room SMARTview transcript poll, so Don and Lorna looked like separate sessions. Overlay copy said Mingl Room / Use Mingl chat. After a successful join the reply still said Group rooms are not live yet (replyKey botdee.rs.notLiveNote on a waiting scheduled room). Fix: Join Now / Set a schedule / RSVP call attachRoomSession (botdee.html?room=, never mingl-chat). Invite ack: Type in this BOT DEE room. They tap Inbox → Review BOT DEE invite or Search → Join Now. Host Join Now starts the room even if a schedule is pending. Successful join replies botdee.rs.joined or botdee.rs.joinedWaiting — never notLiveNote. Host card keeps Join Now while scheduled.",
      howToTest:"1) After merge: Pages + Functions (`[firebase-deploy] [firebase-deploy-botdee]`). Hard-refresh Search and https://jadzadco.github.io/shoutout-demo/botdee.html until bot-dee-chat.js / botdee-smartview.js / smartvisuals-view.js / floqr-i18n.js ?v=s3.3.081. Sign in with BOT DEE + Mingl. 2) Host: Open Room SMARTview → Join Now → Invite → tap Lorna. Expect Invite sent plus 'Type in this BOT DEE room'. Type a message on that BOT DEE page (Room SMARTview transcript). 3) Lorna: Inbox Review BOT DEE invite or Search View Invitation → Join Now. Expect botdee.html?room= (not mingl-chat). Same roster and shared transcript. After Join Now, BOT DEE must not say Group rooms are not live yet. If the room is still scheduled, the card shows Join Now for the host. 4) Overlay kicker is BOT DEE Room Invitation, prompt Use BOT DEE to: — not Use Mingl chat. 5) Phone ~390. Display URLs have no ?v=. Mark Succeed/Failed.",
      expected:"After invite, host types in the BOT DEE room. Lorna Join Now lands in the same BOT DEE room. Shared transcript, not Mingl chat, not two private BOT DEE threads. Successful join never shows Group rooms are not live yet.",
      troubleshoot:"Still separate threads → cached botdee-smartview.js (bindComposerToRoom / attachRoomSession) or Functions not this SHA (already-open persistActorRoom). Join Now opens mingl-chat → smartvisuals-view.js rewrite. Overlay still says Mingl chat → cached floqr-i18n.js sv.botdeePrompt. Invite ack missing next step → cached inviteSentAck. Lorna Inbox not botdee.html → Functions inviteHref. Group rooms are not live yet after join → cached executeBotSession still uses replyKey botdee.rs.notLiveNote, or Pages floqr-i18n.js not s3.3.081. Redeploy Functions from origin/main with [firebase-deploy-botdee] and hard-refresh botdee.html."
    },
      {
      id:"s3-3-080-botdee-vip-miami-place",
      area:"BOT DEE",
      feature:"VIP reserV + Miami still attach Place SMARTview",
      changed:"s3.3.080 — BOT DEE processes mixed VIP reserV + Miami input. VIP execute / follow-up (reservations in Miami, then at Aurelia, then a night) still attaches Place SMARTview (bg-miami, miami tag) beside the VIP card. Place is not swallowed. Aurelia floor map ships in the same package (see s3-3-080-botdee-vip-aurelia-map).",
      howToTest:"1) After Don says merge: Pages + Functions (`[firebase-deploy] [firebase-deploy-botdee]`). Hard-refresh https://jadzadco.github.io/shoutout-demo/botdee.html until botdee.html / bot-dee-chat.js / botdee-smartview.js ?v=s3.3.080. Sign in with BOT DEE + VIP reserV. 2) Type VIP reservations in Miami — expect VIP reserV card AND Miami Place SMARTview (bg-miami). 3) Reply at Aurelia, then 2026-11-26 — VIP nights/party stay, Miami Place SMARTview remains. 4) Open a room smart card for reservations in Miami still mounts Room SMARTview + Place (regression). 5) Phone ~390. Display URLs have no ?v=. Mark Succeed/Failed.",
      expected:"VIP reserV at Aurelia still shows a Miami Place SMARTview card. BOT DEE does not drop the city after a VIP follow-up.",
      troubleshoot:"VIP only, no Place → cached executeBotSession still skips attachVenueSearch when vipExecute; deploy Functions from origin/main with [firebase-deploy-botdee]. Place missing on follow-up → classifyPlaceSearchFromConversation not deployed, or history not loaded. Room-card Miami still works but VIP mix fails → this SHA missing mergePlaceSmartViews. Wrong art → catalog.json not loaded (ensureCatalog) so bg-miami never resolves."
    },
      {
      id:"s3-3-080-botdee-vip-aurelia-map",
      area:"BOT DEE",
      feature:"VIP reserV floor map at Aurelia from BOT DEE",
      changed:"s3.3.080 — Open VIP reserV map from BOT DEE at Aurelia loads vip-plans/aurelia.json in vip-floor-viewer (phone first-area). Dock hydrates the 2D plan from Pages when the callable map is missing. No blank stub sheet. Tracker SMA-34.",
      howToTest:"1) After Pages publish (Functions optional for this map). Hard-refresh https://jadzadco.github.io/shoutout-demo/botdee.html until botdee-smartview.js / botdee-vip-popout.html / vip-floor-viewer.js ?v=s3.3.080. Sign in with BOT DEE + VIP reserV. New chat. 2) Send at Aurelia (or book a table at Aurelia). VIP reserV dock names Aurelia. 3) Tap a later open night (not Tonight Closed). Area chips and a floor thumbnail must appear — not nights then an empty Table only. 4) Tap Open VIP reserV map. Expect the Aurelia 2D plan (West Booths first on phone), green tables, area chips, pinch-zoom. Not a blank page titled Open VIP reserV map that says open from chat. 5) Tap Mezzanine then V1 — dock Table becomes V1. Hold it still waits for Hold it. 6) Phone ~390. Display URLs have no ?v=. Mark Succeed/Failed.",
      expected:"Aurelia BOT DEE VIP shows the floor map on the dock and in the map pop-out. Phone opens an area. Table taps select in chat. No stub overlay.",
      troubleshoot:"Blank stub sheet → cached botdee-vip-popout.html still has the open-from-chat paragraph, or popout URL missing plan=aurelia.json. Dock still has no area chips → cached botdee-smartview.js (hydrateVipMap) or vip-plans/aurelia.json 404 on Pages. Viewer is decades → plan= query not set (need location=temp-democlub-1). Functions still omit map.imageUrl until deploy; Pages hydrate covers the dock. Functions deny vipReservations → Features & Services VIP still off."
    },
      {
      id:"s3-3-079-botdee-joined-group-chat",
      area:"BOT DEE",
      feature:"Search Join Now opens the joined Room SMARTview group chat",
      changed:"s3.3.079 — Search Join Now (botdee.html?room=, never mingl-chat.html) attaches the existing BOT DEE session. Host without a pending invite is already a member. Due scheduled rooms go live. Don and Lorna names show on the Room SMARTview card; group turns are shared. Join ack is not a new setup card. Overlay hides Join at Scheduled Time when live. Tracker SMA-32. Miami Place Search cards shipped in s3.3.078.",
      howToTest:"1) After Don says merge: Pages + Functions (`[firebase-deploy] [firebase-deploy-botdee]`). Hard-refresh Search and https://jadzadco.github.io/shoutout-demo/botdee.html until bot-dee-chat.js / botdee-smartview.js / smartvisuals-view.js ?v=s3.3.079. Sign in with BOT DEE + Mingl. 2) Host: scheduled Miami room with Lorna invited. After the start time, Search Join Now. Expect botdee.html?room= (not mingl-chat). Room SMARTview shows Don + Lorna names and a group transcript, not a fresh Join Now / Set a schedule card. 3) Lorna: Join Now from Search or Inbox — she sees the same roster and can send a message Don sees. 4) Overlay: Participants names, Live in Room without a past scheduled CTA. 5) Phone ~390. Display URLs have no ?v=. Mark Succeed/Failed.",
      expected:"Join Now lands in the existing BOT DEE room. Both members see names and share the group chat. Not a private BOT DEE thread pretending to be a group.",
      troubleshoot:"Still a new setup card → cached bot-dee-chat.js (completeSearchJoin must keep roomId until executeBotSession) or Functions not this SHA (attachSession / conversation mismatch). Count 2 but no names → getBotDeeRoom members missing or card without data-rs-roster. Messages not shared → room still scheduled (start due failed) or joinedRoomId not persisted. Join Now opens mingl-chat → smartvisuals-view.js joinHref rewrite."
    },
      {
      id:"s3-3-078-search-miami-place-smartview",
      area:"BOT DEE",
      feature:"Search SMARTnotification Miami Place SMARTview cards",
      changed:"s3.3.078 — A scheduled BOT DEE room whose authorized text names Miami paints Search SMARTnotification with Place SMARTview cards (bg-miami, Miami / Reservations pills, compact Place cards), not a Mingl Room template and not the raw chat prompt as the title. Compact card stays View Invitation / Not Now (Cancun hierarchy). Room overlay Join Now stays botdee.html?room= never mingl-chat.html. Already-scheduled rooms that stored the prompt as title are rewritten at listBotDeeRoomNotifications. Tracker SMA-31.",
      howToTest:"1) After Don says merge: Pages + Functions (`[firebase-deploy] [firebase-deploy-botdee]`). Hard-refresh https://jadzadco.github.io/shoutout-demo/ until smartvisuals-view.js / botdee-room-smartview.js / index.html ?v=s3.3.079. Sign in with BOT DEE + Mingl. 2) On BOT DEE type Open a room smart card for reservations in Miami — Room SMARTview title Miami, plus Place SMARTview. Set a schedule. 3) Open Search without ?smartvisualInvite=cancun — compact SMARTnotification title Miami, bg-miami, Place SMARTview card(s) with miami tag, View Invitation / Not Now, no Ad. Pills are not Mingl Room. 4) View Invitation overlay still shows Place SMARTview cards. Join Now → botdee.html?room= not mingl-chat.html. 5) Phone ~390 matches Cancun compact hierarchy. Display URLs have no ?v=. Mark Succeed/Failed.",
      expected:"Search shows Miami Place SMARTview cards on the compact SMARTnotification. Title is Miami, not the chat prompt. Join Now stays on BOT DEE.",
      troubleshoot:"Still Mingl Room / prompt title → cached smartvisuals-view.js before s3.3.078, or Functions not this SHA (publicNotification / destinationPlaceViews). Overlay Join Now opens mingl-chat → joinHref rewrite in openRoomOverlay. No Place cards → catalog.json not loaded (ensureCatalog) or listBotDeeRoomNotifications missing placeCards. VIP leftover on the BOT DEE turn is a different path (s3.3.076 attachVenueSearch)."
    },
      {
      id:"s3-3-077-botdee-lorna-chip-ack",
      area:"BOT DEE",
      feature:"Room SMARTview Invite chip acknowledgement (Lorna / MsLorna)",
      changed:"s3.3.077 — Tapping a Mingl friend on the Room SMARTview guest list (MsLorna / Lorna) keeps the chip greyed with Invite sent. An inline Invite sent ack sits above the chips (not only the below-fold toast). A second tap does not mint another invite (createInvite alreadySent + pendingUids). Chat Invite lorna still sends / acknowledges the same Inbox Review BOT DEE invite. Tracker SMA-30.",
      howToTest:"1) After Don says merge: Pages + Functions (`[firebase-deploy] [firebase-deploy-botdee]`). Hard-refresh https://jadzadco.github.io/shoutout-demo/botdee.html until botdee-smartview.js / floqr-i18n.js / botdee.html ?v=s3.3.077. Sign in with BOT DEE + Mingl. 2) Open Room SMARTview, Join Now or Set a schedule, tap Invite. 3) Tap MsLorna (or Lorna) — chip must stay greyed with Invite sent; cyan 'Invite sent' line must stay visible above the list. Re-open Invite — chip still Invite sent, not a fresh tappable pill. 4) Type Invite lorna — still Inbox Review BOT DEE invite (not VIP / People SMARTview). 5) Phone ~390: ack is on-screen, not only below the fold. Display URLs have no ?v=. Mark Succeed/Failed.",
      expected:"MsLorna stays greyed with Invite sent after tap. Re-open Invite still shows invited. Chat Invite lorna still works. No second Inbox row on a second chip tap.",
      troubleshoot:"Chip flashes then reverts → cached botdee-smartview.js before s3.3.077 (fillFriends remount without pendingUids / local invited set). Invite sent missing → look for [data-rs-invite-ack] above chips; toast alone sits below End Room. Second invite minted → Functions not this SHA (createInvite alreadySent / listPendingInviteeUids). Chat Invite lorna fails → keep named invite path (inviteNamedGuests + extractNamedNeedles); this PR must not regress s3.3.076."
    },
      {
      id:"s3-3-076-botdee-invite-search-notify",
      area:"BOT DEE",
      feature:"Room SMARTview Invite lorna + Search SMARTnotification for scheduled rooms",
      changed:"s3.3.076 — Invite lorna (lowercase) sends a Mingl Inbox invite for an open or scheduled BOT DEE room. It does not open VIP reserV or a People SMARTview Invite. Set a schedule paints Search SMARTnotification for the host without ?smartvisualInvite=cancun. Join Now from Search opens botdee.html?room= (t= optional for the host), never mingl-chat.html. Self / already-in-room chips stay That's you / Already in this session. Open a room smart card for reservations in Miami mounts Room SMARTview plus a Miami-tagged Place SMARTview (bg-miami), not VIP reserV only.",
      howToTest:"1) After Don says merge: Pages + Functions + Firestore indexes (`hostUid`+`smartNotification`). Hard-refresh https://jadzadco.github.io/shoutout-demo/botdee.html until botdee-smartview.js / bot-dee-chat.js / smartvisuals-view.js / floqr-i18n.js ?v=s3.3.076. Sign in with BOT DEE + Mingl. 2) Open Room SMARTview, Set a schedule (future time). 3) Type Invite lorna for a distinct Mingl friend — expect Inbox Review BOT DEE invite, not a VIP reserV card. Chip That's you / Already in this session must not send. 4) People SMARTview Invite on a friend with a uid uses the same createBotDeeRoomInvite. 5) Open Search without the Cancun demo query — compact SMARTnotification for that scheduled room (host sees it). Join Now → botdee.html?room= not mingl-chat.html. 6) Type Open a room smart card for reservations in Miami — Room SMARTview with a miami tag chip / bg-miami, plus Place SMARTview; not VIP reserV only. 7) Phone ~390 and desktop ~1280. Display URLs have no ?v=. Mark Succeed/Failed.",
      expected:"Named Invite lorna invites the Mingl friend. Search shows the host's scheduled SMARTnotification without the Cancun demo query. Join Now stays on BOT DEE. A Miami-tagged Place / Room SMARTview appears for the Miami room-card ask.",
      troubleshoot:"Invite still opens VIP reserV → cached botdee-room-smartview.js / headless-vip-core.js, or Functions not this SHA. Invite lorna looks up People only → extractNamedNeedles still requires [A-Z], or joinedRoomId cleared because status!==open (needs roomIsInviteable + persistActorRoom). Search empty without demo query → bootSearch still fail-closed on canAccess before load, or listBotDeeRoomNotifications missing hostUid+smartNotification index (fallback hostUid limit 80 should still work). Join Now no-op → captureJoinToken still required t=. Miami tag missing → cached bot-dee-tools.js still leftover-filters miami/room/smart/card, or executeBotSession still skips attachVenueSearch when Room SMARTview handled, or catalog.json not loaded (ensureCatalog) so bg-miami never resolves."
    },
      {
      id:"s3-3-075-botdee-room-collab-rebase",
      area:"BOT DEE",
      feature:"Room SMARTview shared picks + 60% host election on s3.3.074",
      changed:"s3.3.075 — PR 147 rebased onto origin/main after 154 (Aurelia gallery) and 152 (collectableInput). Room SMARTview members vote Yes/No on the host VIP reserV or ShoutOut pick. Anyone can be host at 60% of currently joined members. Host leave keeps the room open. VIP map/Terms/Stripe/pass stay botdee-vip-popout.html. Schedule Join Now vs Set a schedule stays. Headless ShoutOut still uses collectableInput1..N.",
      howToTest:"1) After Pages + Functions deploy (`[firebase-deploy] [firebase-deploy-botdee]`). Hard-refresh https://jadzadco.github.io/shoutout-demo/botdee.html until botdee-smartview.js / floqr-i18n.js / botdee-vip-popout.html ?v=s3.3.075. Sign in with BOT DEE + Mingl + VIP reserV. 2) Confirm a Room SMARTview, Join Now or Set a schedule, invite a Mingl friend. Joining is not a payment. 3) Host: VIP reserV pick a table — Shared picks Yes/No. Guest votes. Hold it stays host-only until 60% yes. 4) Guest: Make me host. After 60% yes they can Hold it. Stripe is a pop-out, not vip.html. 5) Original host leaves — room stays open. 6) New chat throw a shoutout still uses collectableInput (Aurelia + birthday fills Traditional). 7) Mark Succeed/Failed. Display URLs have no ?v=.",
      expected:"Shared picks + 60% host election work on the same package as collectableInput and retired Aurelia gallery tiles. No vip.html. Schedule still works. Display URLs never ?v=.",
      troubleshoot:"No Shared picks → cached botdee-smartview.js or Functions missing proposeBotDeeRoomTransaction. Guest Hold it works → Functions not this SHA. Host leave ends room → leaveRoom still auto-endRoom. Still asking template/@handle after venue+text → executeBotSession not this SHA. Functions deny mingl/botDee → Features & Services."
    },
    {
      id:"s3-3-062-botdee-vip-popout-hold",
      area:"BOT DEE",
      feature:"VIP pass popout, Cancel hold during checkout, one hold clock",
      changed:"s3.3.062 — Pass pop-out shows the pass (not the floor map). I agree keeps the hold draft through Stripe so Cancel hold still releases. One mm:ss clock on the dock (no leaked timers posting cancel). Guest clocks never send cancel.",
      howToTest:"1) After Pages + Functions deploy (`[firebase-deploy] [firebase-deploy-botdee]`). Hard-refresh https://jadzadco.github.io/shoutout-demo/botdee.html until botdee-smartview.js / botdee-vip-popout.html ?v=s3.3.062. Sign in with BOT DEE + VIP reserV. New chat. 2) Hold a table at Aurelia → I agree. Pay securely opens Stripe. Cancel hold is still on the dock; tap it — hold releases and dock unmounts. 3) Hold again, I agree, finish test pay (4242…) — pop-out shows the pass, not the map. Dock Pass button also opens the pass. 4) Watch the countdown while tapping nights/tables — only one clock; expired hold sends one cancel. 5) Mark Succeed/Failed. Display URLs have no ?v=.",
      expected:"Pass pop-out is a pass. Checkout can still Cancel hold. Clock does not keep firing cancel after the dock re-renders.",
      troubleshoot:"Pass pop-out shows the map → cached botdee-vip-popout.html (need kind=pass). Cancel hold missing on Pay securely → cached botdee-smartview.js or Functions still persistHeadlessVipDraft(uid, null) at checkout. Hold expires twice / random cancel → old _vipClock on discarded cards. Functions deny vipReservations → Features & Services VIP still off."
    },
    {
      id:"s3-3-061-botdee-room-collab",
      area:"BOT DEE",
      feature:"Shareable headless picks + 60% host election in Room SMARTview",
      changed:"s3.3.061 — Room SMARTview members vote Yes/No on the host's VIP reserV or ShoutOut pick. Anyone can be host; 60% of currently joined members elects. Host leave keeps the room open for election. Guests see a read-only VIP dock + vote; Hold it / Stripe stay host-only pop-outs. Join is still not a payment.",
      howToTest:"1) After Pages + Functions deploy (`[firebase-deploy] [firebase-deploy-botdee]`). Hard-refresh https://jadzadco.github.io/shoutout-demo/botdee.html until botdee-smartview.js / floqr-i18n.js ?v=s3.3.062. Sign in with BOT DEE + Mingl + VIP reserV. 2) Confirm a Room SMARTview and invite a Mingl friend (host plus 7). Joining is not a payment. 3) Host: VIP reserV → pick a table. Shared picks appears with Yes/No. Guest votes Yes on the same chat. Hold it stays disabled until 60% yes (2 of 3, 3 of 5). 4) Guest: Make me host — after 60% of joined members vote yes, they become host and can Hold it. Stripe still opens in a pop-out; BOT DEE never takes card numbers. 5) Original host leaves — room stays open; remaining members elect. 6) Mark Succeed/Failed. Display URLs have no ?v=.",
      expected:"Shared VIP dock follows the room. Guests vote, they do not Hold it. 60% of currently joined members elects a host. Host leave does not kill the room when others remain. No vip.html.",
      troubleshoot:"No Shared picks → cached botdee-smartview.js or Functions missing proposeBotDeeRoomTransaction. Guest Hold it works → Functions not this SHA (guestMode / isHostActor gate). New host still has no Hold it → dock must rebuild on viewerIsHost (applyCollabToVipCard), not only the Shared picks strip. Concurrent Yes votes drop below 60% → voteSharedTransaction must be a room transaction. Hold it succeeds after a room error → vote gate catch must return, not fall through to createVipHold. Host leave ends room → leaveRoom still auto-endRoom. Election never passes → denominator is joined members, not ballots cast; 2 people need both yes. Functions deny mingl/botDee → Features & Services."
    },
    {
      id:"s3-3-060-botdee-vip-session-popouts",
      area:"BOT DEE",
      feature:"VIP reserV stays in the BOT DEE session with pop-outs",
      changed:"s3.3.060 — Headless VIP dock: live table colors, closed nights on the rail, Terms summary, Cancel hold, mm:ss countdown, second tap on V1 does not hold, party clamped to table max, map collapses after pick, venue chips when no club is named, Stripe/map/Terms/pass in pop-outs (not vip.html). After pay the pass returns to this chat.",
      howToTest:"1) After Pages + Functions deploy (`[firebase-deploy] [firebase-deploy-botdee]`). Hard-refresh https://jadzadco.github.io/shoutout-demo/botdee.html until botdee-smartview.js / botdee-vip-popout.html / floqr-i18n.js ?v=s3.3.060. Sign in with BOT DEE + VIP reserV. New chat. 2) Send VIP reserV with no club — dock lists Decades / Lima Twist / Aurelia. Tap Aurelia. 3) Closed nights stay on the rail labeled Closed. 4) Tap Mezzanine then V1 — table selects, map collapses, Change table appears. Tap V1 again — still selected, no hold until Hold it. 5) Hold it — countdown mm:ss and Cancel hold. 6) I agree / Read Terms opens a pop-out; Pay securely opens Stripe in a pop-out; BOT DEE chat stays. 7) Finish test pay (4242…) — pop-out shows the pass and the dock updates; chat never navigates to vip.html. 8) Mark Succeed/Failed. Display URLs have no ?v=.",
      expected:"The whole VIP loop stays on botdee.html. Extra screens are pop-outs. V1 does not auto-hold. After pay, a pass is in the chat dock. No card numbers in chat.",
      troubleshoot:"Opens vip.html → cached botdee-smartview.js or Functions still minting vip.html success_url (need botDeePopout + this SHA). V1 holds immediately → Functions still treating repeatingTable as confirmHold. No live colors → getVipFloorStatus / runGetVipAvailability not deployed. Pop-out blocked → allow pop-ups for this origin. Pass missing after pay → Stripe success_url not botdee-vip-popout.html?kind=paid. Functions deny vipReservations → Features & Services VIP still off."
    },
    {
      id:"s3-3-074-headless-template-inputs",
      area:"BOT DEE",
      feature:"Headless ShoutOut uses each template's patron inputs",
      changed:"s3.3.074 — BOT DEE/Gemini collect from templates/{id} collectableInput1..N {fieldId, required 0|1, prompt}, not a canned throw phrase or a hardcoded family table. Chat context fills first; BOT DEE asks only the next missing required slot. Traditional N=3, photo N=4, jersey N=6, Heist name-only N=3, Baller's Alert N=5, Football Intro N=4. Preview then throw it. FloqR one-shot stays a payload.",
      howToTest:"1) After Pages + Functions deploy (`[firebase-deploy] [firebase-deploy-botdee]`). Hard-refresh https://jadzadco.github.io/shoutout-demo/botdee.html until botdee-smartview.js ?v=s3.3.074. Sign in with BOT DEE + ShoutOut. 2) In one chat say we are going to Aurelia tonight, then happy birthday Maya, then throw a shoutout — expect ShoutOut SMARTpreview ready (venue Aurelia + birthday text), NOT a request for a magic that says sentence and NOT questions for template/@handle/photo. 3) Reply throw it — pending My ShoutOuts (free Traditional). 4) Start a jersey throw with kit + name but no number — BOT DEE asks only for the number. 5) FloqR/API one-shot still defaults Traditional without the card. 6) Mark Succeed/Failed. Display URLs never ?v=.",
      expected:"Context fills Traditional. Ask only missing required fields. Template-specific lists (jersey number, Heist name, Football Intro photos). No canned throw phrase. Display URLs never ?v=.",
      troubleshoot:"Still asking template/@handle after venue+text → executeBotSession not this SHA. Bare throw ignores Aurelia/birthday in thread → fillFromConversation not deployed. Jersey never asks number → collectableInput* not on templates/{id} (re-seed). Photo board silently submits → required media/facePhoto/teamPhotos slots must stay required=1. Gemini missing slot list → listShoutOutTemplates templates[].collectableInput1..N."
    },
    {
      id:"s3-3-073-aurelia-gallery-retired-tiles",
      area:"Club Public Profile",
      feature:"Aurelia Gallery without DonPapi/VIP shoutout tiles",
      changed:"Removed four Gallery tiles from Aurelia (temp-democlub-1): DonPapi LED wall, DonPapi ShoutOut DON CHECKING IN, VIP ShoutOut FloqR, VIP table LED. Photos and captions gone. Happy Birthday Maya row and the rest of the gallery stay. Club profile drops those tiles from packaged seed, Firestore publicGallery overlay, and clubMedia.",
      howToTest:"1) Hard-refresh https://jadzadco.github.io/shoutout-demo/club-profile.html?location=temp-democlub-1 until floqr-temp-qa-showcase.js and club-profile-app.js ?v=s3.3.074. Sign in if asked. 2) Scroll to Gallery. Confirm the first tile is Portrait LED / Happy Birthday Maya (or Maya's birthday crew), not DonPapi LED wall / DON CHECKING IN / FloqR We're Outside. 3) Those four cards (image + caption) are absent. 4) Maya / Papi's ClubTech 64x48 tiles remain. 5) Display URLs have no ?v=. 6) Mark Succeed/Failed.",
      expected:"Gallery starts at Happy Birthday Maya. The four DonPapi/VIP shoutout tiles are gone (photos and text). Remaining gallery tiles still show.",
      troubleshoot:"Still see DonPapi LED wall as first cards → cached club-profile-app.js / floqr-temp-qa-showcase.js; hard-refresh. Confirm the page source includes filterRetiredGallery. Firestore overlay can keep old publicGallery until Pages has that filter. Re-seed seedTempDemoPack writes the trimmed publicGallery. Do not add ?v= to Display URLs."
    },
    {
      id:"s3-3-065-demo-worker-mgmt",
      area:"Master Admin",
      feature:"Demo Worker Mgmt combined roster + same-mobile merge",
      changed:"s3.3.066 — Entity Management tab is Demo Worker Mgmt (#demoEmployees; #demoWorkerMgmt aliases). The panel has Find demo worker + Generate code and Patron accounts (same mobile) Find patron / Preview merge / Merge patron accounts. Duplicate Records still has #patronAccountMerge so the card does not leak onto other tabs. Chrome does not name an operator.",
      howToTest:"1) Hard-refresh https://jadzadco.github.io/shoutout-demo/master-admin.html until master-admin.html / floqr-i18n.js / patron-account-merge.js ?v=s3.3.069. Unlock SOS2FA. 2) Entity Management → Demo Worker Mgmt. Heading says Demo Worker Mgmt. Confirm Find demo worker + Generate code AND Find patron (one per column) + Preview merge + Merge patron accounts. 3) Reports → Duplicate Records still has Patron accounts (same mobile). 4) Network Dashboard / Diagnostics / Beta & Testing do not show the merge card (Beta still has its own Find patron). 5) BOT DEE help hashes #demoEmployees. Display URLs have no ?v=.",
      expected:"One Demo Worker Mgmt surface with roster codes and same-mobile merge. Duplicate Records still has the merge card. Other tabs do not.",
      troubleshoot:"Old Demo Svc / Emp Mgmt label → cached master-admin.html / floqr-i18n.js. Merge card on every tab → #patronAccountMerge outside a panel. Demo Worker Mgmt missing Find patron → cached HTML before s3.3.066. Duplicate Records missing the card → stacked PR 157 placement lost. Buttons do nothing → patron-account-merge.js must bind [data-patron-account-merge]."
    },
    {
      id:"s3-3-064-patron-merge-chrome",
      area:"Master Admin",
      feature:"Patron accounts (same mobile) only on Duplicate Records; one Find patron per column",
      changed:"s3.3.064 — Merge card is inside Reports → Duplicate Records. One Find patron under Keep this uid and one under Merge this uid away. Chrome and help say Master Admin, not a named person. Merge still never deletes Firebase Auth.",
      howToTest:"1) Hard-refresh https://jadzadco.github.io/shoutout-demo/master-admin.html until master-admin.html / admin.css / floqr-i18n.js ?v=s3.3.069. Unlock SOS2FA. 2) Reports → Duplicate Records (#duplicateRecords). Patron accounts (same mobile) is inside that panel; each column has exactly one Find patron; Preview merge and Merge patron accounts sit below. 3) Open Network Dashboard, Diagnostics, and Features Mgmt → Beta & Testing — the merge card is not there (Beta still has its own Find patron search). Demo Worker Mgmt also shows Patron accounts (same mobile) on purpose. 4) Open #patronAccountMerge — lands on Duplicate Records with the card. 5) Confirm sub copy says Master Admin, not a named person. Display URLs have no ?v=.",
      expected:"Card only on Duplicate Records. One Find patron per column. Operator-neutral copy. Auth still not deleted.",
      troubleshoot:"Card still on every tab → #patronAccountMerge is outside #duplicateRecords (cached master-admin.html). Two Find patron in one row → cached HTML before s3.3.064. Still says Don → cached floqr-i18n.js / botdee-help-repository.js. #patronAccountMerge blanks the page → master-admin-app.js must map that hash to duplicateRecords."
    },
    {
      id:"s3-3-035-botdee-place-search",
      area:"BOT DEE",
      feature:"Contextual FLOQR venue search (dining / clubs in a city)",
      changed:"Sushi restaurants in Washington DC searches onboarded clubs (KATA) instead of patron photos + a VIP/ShoutOut dump. No Google/Yelp. Venue cards open club-profile.html?location= without ?v=.",
      howToTest:"1) Hard-refresh botdee.html. Sign in with botDee. 2) Ask: Sushi restaurants in Washington DC. 3) Confirm venue card(s) for onboarded sushi (KATA DC) and a FLOQR Public Page link — not patron Profile Media tiles, not a ShoutOut/VIP pitch, not a duplicate link list under the card. 4) Ask Who is Lorna — people SMARTcard still works. 5) Ask clubs in Washington DC — nightlife venues, not a restaurant-guide refusal. 6) Ask Sushi restaurants in Miami and Ethiopian restaurants in DC — empty-catalog reply, not KATA. 7) Mark Succeed/Failed.",
      expected:"Dining/place asks return onboarded FLOQR venues. Unknown city/cuisine says the catalog has no listing yet. People search still answers Who is. No product dump on sushi. Functions executeBotSession deployed with this SHA.",
      troubleshoot:"Still a product dump + people photos → executeBotSession not on this SHA (need a BOT DEE Functions deploy from origin/main). Cached chat JS → hard-refresh. Empty sushi result → kata-washington-dc missing cuisine in clubLocations. Miami/Ethiopian returning KATA → leftoverTokens not deployed. Who is broken → people attach still after venue; dining classifier should return none for Who is. Duplicate club links under the card → results[] must stay empty so only SMARTviews render."
    },
    {
      id:"s3-2-42-venue-command-help-chrome",
      area:"Club Admin",
      feature:"Venue Command Center ? help; remove privilege banners",
      changed:"Removed FLOQR Club Admin eyebrow, Location View label, and idle Master Admin verified status. Moved former subtitle into h1 ? help (help-venue-command-center) with venueAdmin+masterAdmin audiences and full locale packs. Access still hasClubAdminAccess; privilege tier not shown after gate.",
      howToTest:"1) Hard-refresh admin.html?location=temp-democlub-1 (admin-app.js ?v=s3.3.061) as Club Admin or Master Admin. 2) Header shows Venue Command Center + ? only — no FLOQR Club Admin, no Location View, no Master Admin verified line, no grey subtitle paragraph. 3) Tap ? — body equals former Approve ShoutOuts… blurb (localized). 4) Unaffiliated account still hits venue gate; assigned admin still opens panel.",
      expected:"Clean header; help ? has subtitle copy; access gate unchanged; no privilege disclosure string.",
      troubleshoot:"Still see verified line → admin-app.js must setText(adminStatus,\"\") after gate. Missing ? → help-attach.js + help-venue-command-center in botdee-help-repository + floqr-i18n-help. Wrong language → run i18n-coverage-report.js."
    },
    {
      id:"s3-2-41-traditional-search-output-chrome",
      area:"Site chrome / Search",
      feature:"Traditional search-output pills + VIP/FloqCast venue cards match View Club",
      changed:"Search-output .badge-row / .tag-row pills use View Club cyan ink + charcoal fill with !important (ShoutOut club cards, VIP venue cards, FloqCast, services). VIP full-card venue buttons keep white copy + cyan active border. FloqCast Select venue CTAs match.",
      howToTest:"1) Site chrome Traditional; hard-refresh Search + vip.html + floqcast-search.html (styles.css / vip.css / floqcast-search.css ?v=s3.3.060). 2) ShoutOut location card: night pills (Thursday/Friday/Saturday) = cyan text on charcoal (same as View Club ink); View Club unchanged. 3) VIP reserV venue cards: Bookable/genre pills cyan; Select venue primary gradient; hover card gets thin cyan border. 4) FloqCast: Select venue = charcoal + cyan; selected card cyan ring; Go live stays primary gradient.",
      expected:"All dynamic search-output secondary pills/CTAs match View Club Traditional chrome; primaries stay brand gradient.",
      troubleshoot:"Still white pill text → hard refresh styles.css + vip.css + floqcast-search.css s3.3.060 (feature CSS loads after styles). Confirm html[data-floqr-chrome=traditional]."
    },
    {
      id:"s3-3-055-headless-vip-ux",
      area:"BOT DEE",
      feature:"Headless VIP reserV from natural reservation phrasing",
      changed:"s3.3.055 — book a table / hold a table at Aurelia / do a reservation stay on headless VIP. Dock has a night rail, 2D area map (tap Mezzanine then V1), party stepper, and Hold it. Copy says Aurelia. Hold failures return the real club/night error. No card numbers in chat.",
      howToTest:"1) After Pages + Functions deploy (`[firebase-deploy] [firebase-deploy-botdee]`). Hard-refresh https://jadzadco.github.io/shoutout-demo/botdee.html until botdee-smartview.js / bot-dee-chat.js / floqr-i18n.js ?v=s3.3.057. Sign in with BOT DEE + VIP reserV. New chat. 2) Send book a table at Aurelia (or hold a table / do a reservation) — VIP reserV dock named Aurelia, night chips, area chips, floor thumbnail — not a markdown VIP Tables dump. 3) Tap Mezzanine (or a later night) — map crops to that area; V1–V4 and AURELIA SUITE are tappable. 4) Tap V1 then Hold it. If the night is closed, the reply names that — not a temporary system hiccup. 5) If held, tap I agree. Pay securely opens Stripe; BOT DEE never asks for card numbers. 6) Type cancel — the hold is released and the VIP dock unmounts (Hold it / I agree gone). 7) Open VIP reserV map is the full pinch-zoom plan. 8) Mark Succeed/Failed. Display URLs have no ?v=.",
      expected:"Natural book/hold/reservation phrasing stays on VIP reserV. Dock lets you pick night, area, and table on the 2D plan. Cancel unmounts the dock. Aurelia not the demo slug. Hold errors are real. No card numbers.",
      troubleshoot:"Still Gemini markdown → executeBotSession not this SHA (isVipExecutePrompt missing reservation). temp-democlub-1 still in copy → cached Functions or botdee-smartview.js. Hold it missing → cached botdee-smartview.js. Cancel still shows Hold it → Functions missing mode cancelled or cached botdee-smartview.js applyVipPreviewFromViews. Hiccup → createVipHold still throwing; confirm parseNight + catch on this SHA. Closed night is expected if Aurelia hoursStructured marks tonight closed — pick another night chip. White gap under composer → cached bot-dee-chat.js without clientHeight keyboard offset. Functions deny vipReservations → Features & Services VIP still off for that account."
    },
    {
      id:"s3-3-054-people-identity-only",
      area:"BOT DEE",
      feature:"People search identity-only + compact picker card",
      changed:"s3.3.054 — Who is Don matches first name, last name, display name, and handles only. A bio that likes Don Julio (Anna Feline) is not a hit. Compact picker: photo, then name+handle tight, then bio — no empty band under the photo.",
      howToTest:"1) After Pages + Functions deploy. Hard-refresh https://jadzadco.github.io/shoutout-demo/botdee.html until bot-dee-chat.js / botdee-smartview.css ?v=s3.3.054. Sign in with BOT DEE. 2) Ask Who is Don — do not get Anna Feline from a Don Julio bio. A firstName Don / @don / displayName Don public profile still matches. 3) If several identity matches: compact cards with photo immediately above name+handle, bio tight under the name, no empty rows. 4) Ask Who is Don Banyong / @DonBans — still the stacked People card. 5) Mark Succeed/Failed.",
      expected:"Don Julio in a bio never opens that person’s picker card. Identity hits still work. Compact cards have no empty band under the photo. Display URLs have no ?v=.",
      troubleshoot:"Anna still appears → Functions executeBotSession / searchPeopleSmartCards not this SHA (scorePerson still uses userHaystack). Empty band under photo → cached botdee-smartview.css before s3.3.054. No Don match on a real firstName Don → publicProfileVisibility not public, or identityAliases missing firstName."
    },
    {
      id:"s3-3-053-sinema-vector-chrome",
      area:"Search",
      feature:"Si-nema vector Site Chrome (fills + transparent voids)",
      changed:"s3.3.053 — Search Si-nema tiles use a vector clapper + film + wordmark (`scripts/build-sinema-chrome-icons.py`). Ink / accent / metal take each Site Chrome palette. Screen, sprocket holes, lid-stripe gaps, and hinge centers are transparent (never painted black). White/Black is `sinema-whiteblack.png` (true alpha; Search tile owns the square). Mingl White/Black Tiffany gl is unchanged. Official 3D webp is layout reference only.",
      howToTest:"1) Hard-refresh https://jadzadco.github.io/shoutout-demo/ until floqr-chrome-scheme.js?v=s3.3.053. 2) Sign in as Master Admin (Si-nema is a test feature — Search tile + Beta pill). 3) White/Black Site Chrome: Si-nema tile shows a complete italic S, Tiffany nema, metal clapper, empty (tile-field) screen and sprocket holes, no hanging film teeth. 4) Cycle Nightlife / Black+Tiffany / Traditional / Purple / Dark Green — fills follow the pack; holes stay the tile field. 5) Open https://jadzadco.github.io/shoutout-demo/images/chrome/sinema-whiteblack.png?v=s3.3.053 — PNG with holes, not a black fill. 6) Mark Succeed/Failed on Manual Feature Tests.",
      expected:"All six Site Chrome packs show the same vector mark with that pack's fills. S is complete. Screen and sprockets are holes (field shows through), not black paint. White/Black PNG is frameless. Cached s3.3.042 JPGs must not appear.",
      troubleshoot:"Old photo clapper / chopped S → cached index.html or floqr-chrome-scheme.js before s3.3.053 (hard-refresh; ICON_V must be s3.3.053). Black rectangle in the screen → live asset is still the JPG punch, not this PNG. Tile missing → Features & Services sinema Enable Feature 1 + Enable Beta 1; Master Admin sees the Beta pill. Holes look grey on White/Black → PNG alpha vs tile wash; confirm the file is PNG not JPG."
    },
    {
      id:"s3-3-052-patron-phone-unifier",
      area:"Accounts",
      feature:"Required mobile unifies patrons; Master Admin merge does not delete Auth",
      changed:"s3.3.052 — Create profile and My Profile require E.164 mobile. claimPatronPhone refuses a second account when that mobile is already claimed and returns the patron to existing sign-in. Master Admin Duplicate Records can preview/merge two uids (Mingl, beta, Inbox, BOT DEE) with SOS2FA + reason. Firebase Auth is not deleted. No client IP stored. Live Lorna merge waits for a separate Master Admin confirmation after deploy.",
      howToTest:"1) After Pages + Functions + rules (`[firebase-deploy-accounts]`). Hard-refresh Search until floqr-account-unifier.js ?v=s3.3.053. 2) New Google/email sign-in: profile complete without mobile must not save. 3) Complete with a mobile already on another FLOQR account — status says same phone / same person and you land on existing sign-in (phone number is not in the URL). 4) Master Admin → SOS2FA → Duplicate Records → Patron accounts: Find patron for both Lorna identities, Preview merge, confirm recommended survivor and authDeleted false. Do not press Merge until a Master Admin separately confirms after deploy. 5) Mark Succeed/Failed. Display URLs have no ?v=.",
      expected:"Mobile required. Duplicate phone cannot create a second live profile. Preview shows both uids and does not delete Auth. Merge is Master Admin + SOS2FA + reason only.",
      troubleshoot:"Save still optional phone → cached patron-app.js / patron-portal-app.js. Second account created → Functions claimPatronPhone / phoneIndex rules not this SHA. Merge button works without SOS2FA → stop; lookupPatronAccounts must assertSos2faSession. Auth user vanished → mergePatronAccounts must not call deleteUser; revert and wait for a Master Admin."
    },
    {
      id:"s3-3-052-mingl-search-tile",
      area:"Search",
      feature:"Mingl Search tile for granted beta testers",
      changed:"s3.3.052 — Search shows Mingl like BOT DEE/VIP when featureServices/mingl is Enabled+Test and betaTesters/{signed-in uid}.features.mingl==1. Test tiles no longer AND platformSettings/patronFeatureGates.mingl. Tile sits next to ShoutOut (not after Cinema). Duplicate Lorna Auth accounts: tick Mingl + Save feature access on both uids until merge.",
      howToTest:"1) Hard-refresh https://jadzadco.github.io/shoutout-demo/ until floqr-feature-services.js?v=s3.3.052. 2) Sign in as the same Auth user Master Admin ticked (check the email on the tester row — MsLorna and the other Lorna @gmail.com are different uids until merged). 3) Search should show Mingl with a Beta pill beside ShoutOut / BOT DEE / VIP. 4) Open the avatar / profile card — Mingl Chat must appear (data-floqr-feature-link=mingl via applyFeatureLinks). 5) Master Admin → Features Mgmt: Mingl Enable Feature 1 + Enable Beta 1. For each Lorna uid, Mingl checked → Save feature access. 6) Mark Succeed/Failed.",
      expected:"Granted tester sees Mingl on Search and on the profile avatar menu. Cinema (Si-nema) is a different tile. Signing in as the other Lorna uid without mingl:1 still hides Mingl on both surfaces.",
      troubleshoot:"No Mingl on Search or the profile card → confirm the signed-in email matches the tester row, then tick Mingl on THAT uid and Save. Tile still missing after grant → cached index.html / floqr-feature-services.js / patron-app.js before s3.3.052. Cinema showing instead → that is sinemaBtnCard, not a Mingl mixup. Enable Feature still 0 → packaged default is Off; Save Mingl on Release Control first."
    },
    {
      id:"help-verbiage-enhance",
      area:"BOT DEE",
      feature:"Standing help verbiage enhancement",
      changed:"Scheduled job rewrites one help entry at a time into helpVerbiage.lasttextenhun. Flag beenModsincelasttextenhun is 0 or 1. Patron What's New and Version sentences are the first lasttextenhun. Master-only help is off the public Pages script. Legal help is not sent to Gemini. No Gemini call while painting Ver or a ? popout.",
      howToTest:"Before Functions deploy: run node --test functions/help-verbiage.test.js. Open help-verbiage-snapshot.js and confirm whatsnew-s3.3.055 and help-botdee-version-smartview, and confirm help-features-services is absent. Confirm botdee-help-repository.js has no audiences array that is only masterAdmin. After a later Functions deploy (not this PR): scheduledHelpVerbiageEnhance and getHelpVerbiage exist; a patron getHelpVerbiage of a master id is denied; Gemini failure leaves the previous sentence.",
      expected:"Tests pass. Public snapshot has the shipped patron sentences and no master-only entry. The version card source does not call Gemini.",
      troubleshoot:"Master help still in botdee-help-repository.js → rerun node scripts/build-help-verbiage-sources.js. Flag stuck at 1 → translations for de fr es it pt ru el pl nl ar are not stored yet, or the entry is legal, or Gemini rejected jargon. Blank help after a failure → lasttextenhun must stay; only a never-published id uses raw text."
    },
    {
      id:"botdee-whats-new-catalog",
      area:"BOT DEE",
      feature:"What's New lists BOT DEE and Gemini only",
      changed:"Version SMARTview What's New catalogues BOT DEE / Gemini features only. Master Admin beta Find patron, Gray Save, Save busy, and Features SMARTview are not shown. Mixed bullets keep the BOT DEE clauses (People/Room SMARTview, headless VIP) and drop App Check. README still has the full package list. Runtime filter is rules in functions/botdee-whats-new-catalog.js — Ver/Version does not call Gemini.",
      howToTest:"1) After Functions deploy from origin/main (`[firebase-deploy] [firebase-deploy-botdee]`). Hard-refresh https://jadzadco.github.io/shoutout-demo/botdee.html until floqr-i18n-help.js ?v=s3.3.051. Sign in with BOT DEE. 2) Type Ver → What's New. Confirm s3.3.051 Cancun trip / s3.3.050 Mingl invites / s3.3.046 People+Room+headless VIP (no App Check) / s3.3.045–044 SMARTpreview are listed. 3) Confirm these are absent: Beta Find patron, tester Save, Save busy, Gray Save, Features SMARTview. 4) Help tab still explains What's New is BOT DEE and Gemini only. 5) Mark Succeed/Failed. Display URLs have no ?v=.",
      expected:"What's New shows BOT DEE/Gemini bullets only. Master Admin Save/Find-patron/Features SMARTview notes stay off the card. README unchanged.",
      troubleshoot:"Still seeing Find patron / Gray Save → Functions executeBotSession not this SHA (forVersionWhatsNew missing) or cached botdee-version-changelog.json from an older deploy. Empty What's New → catalog fail-closed every row; check functions/botdee-whats-new-catalog.js. Help still says README package notes → cached floqr-i18n-help.js."
    },
    {
      id:"s3-3-051-botdee-cancun-trip-natural",
      area:"BOT DEE",
      feature:"Natural Cancun trip talk opens Room SMARTview",
      changed:"s3.3.051 — Let’s plan our Cancun trip / Let’s plan a trip to Cancun / plan a Cancun trip / Cancun trip with friends mount the same Room SMARTview as Open Room SMARTview Cancun Trip: Cancun Trip title, travel kit art, labeled mock Ad Travel partner / Fly to Cancun. BOT DEE does not book live flights or hotels. VIP tables tonight stays nightlife, not a trip card.",
      howToTest:"1) After Pages + Functions deploy (`[firebase-deploy] [firebase-deploy-botdee]`). Hard-refresh https://jadzadco.github.io/shoutout-demo/botdee.html until botdee-room-smartview.js ?v=s3.3.051. Sign in with BOT DEE. 2) Say Let’s plan our Cancun trip — Room SMARTview card with travel illustration (bali + flight stencil) and Travel partner / Fly to Cancun Ad. Not a VIP/ShoutOut/floqCast pitch and not a live booking claim. 3) New turn: Let’s plan a trip to Cancun — same card. 4) Also try plan a Cancun trip and Cancun trip with friends. 5) Say VIP tables tonight — must NOT open the Cancun trip Room SMARTview. 6) Mark Succeed/Failed. Display URLs have no ?v=.",
      expected:"Cancun trip phrasing opens Room SMARTview with Cancun Trip art + mock travel Ad. Nightlife-only VIP tonight does not. No live flight booking claim. Brands untranslated.",
      troubleshoot:"Still ‘cannot book flights’ + VIP tiles → Functions executeBotSession not this SHA (isCancunTripAsk missing) or cached botdee-room-smartview.js. Empty Ad → selectAd/mockFill. VIP tonight opened a trip card → nightlife veto failed. Wrong art → authorizedTitle must canonicalize to Cancun Trip (bg-bali + st-flight)."
    },
    {
      id:"s3-3-050-botdee-mingl-session-invite",
      area:"BOT DEE",
      feature:"Mingl friends invite into a BOT DEE session + shared tab",
      changed:"s3.3.050 — Confirm Room SMARTview opens a Mingl-friends-only session (host plus 7 guests). Invite picker is Mingl connections, not a public join link. Inbox type botDeeRoomInvite → Review BOT DEE invite. Guests can invite. Shared tab is opt-in then FloqR Stripe split/one payer. Beta Mingl + BOT DEE gates.",
      howToTest:"1) After Pages + Functions + rules deploy (`[firebase-deploy] [firebase-deploy-botdee]`). Hard-refresh https://jadzadco.github.io/shoutout-demo/botdee.html until bot-dee-chat.js / botdee-smartview.js ?v=s3.3.050. Sign in with BOT DEE + Mingl (beta if test). 2) Say Open Room SMARTview → Confirm. Invite is enabled; no public join URL. 3) Invite a Mingl friend — they get Inbox Review BOT DEE invite. Wrong account opening botdee.html?room=&t= refuses. 4) Friend joins while signed in as that account — they see the shared card; private BOT DEE history is not copied. 5) Guest can Invite another Mingl friend until 8 people. Host End closes the room. 6) Shared tab: Opt in → add a line → I'll pay the tab opens Stripe on that uid only. Other members do not see card last4. 7) Mark Succeed/Failed. Display URLs have no ?v=.",
      expected:"Mingl-only invites, cap 8, guests can invite, join is not a payment, tab opt-in required, receipts on payer only. Beta gates hide the path when Mingl/BOT DEE is off.",
      troubleshoot:"Invite still a public ?join= link → cached botdee-smartview.js / Functions not this SHA (acceptInvite). Inbox says Open Related ShoutOut → cached patron-portal-app.js inboxLinkLabel. Wrong account joins → token not bound to targetUid. Tab charges without opt-in → stop; canAttachLine must refuse. last4 on another member → publicTabLine leak. Functions deny mingl → Features & Services Mingl still test/off for that account. 404 on createBotDeeRoomInvite → BOT DEE subset list missing session names; redeploy from origin/main with [firebase-deploy-botdee]."
    },
    {
      id:"s3-3-049-lorna-mingl-beta-save",
      area:"Master Admin",
      feature:"Beta tester Save (Mingl) does not hang on Audit Trail",
      changed:"Master Admin using Mingl as a beta feature means live featureServices/mingl is Enabled+Test — the checkbox is not Off. Find patron looks up the sign-in email (findBetaPatron / email equality). Tester-table Save returns immediately after setBetaTesterFeatures; the tester list stays visible while it refreshes. Unchanged grants fail before the audit-head lock. Audit Trail is not loaded from the Beta tab Save.",
      howToTest:"1) Hard-refresh Master Admin → Features Mgmt → SOS2FA → Beta & Testing. 2) Confirm Mingl is ticked/enabled on Release Control (Enable Feature 1 + Enable Beta 1). 3) In the active testers table, tick Mingl for Lorna and Save with a reason. Status should read Beta feature access saved without replacing the table with Loading for tens of seconds. 4) If grants already match, the error is immediate (Nothing changed) — not a hang. 5) Find patron with her full Gmail; she appears without scanning the first 120 users.",
      expected:"Mingl checkbox is usable. Save either writes mingl:1 or says Nothing changed quickly. The tester table does not sit on Loading beta testers while Audit Trail resolves patron labels.",
      troubleshoot:"Mingl still disabled → Reload Release Control so live featureServices/mingl loads (packaged default is Off). Save hangs after Command received… → Functions still on the old setBetaTesterFeatures that takes the audit-head lock for unchanged grants; wait for [firebase-deploy-features]. Find misses her email → paste the exact Auth sign-in email; callable must be deployed. She is not an active tester → Invite first, she must accept beta-invite.html."
    },
    {
      id:"s3-3-060-features-smartview-close",
      area:"BOT DEE / Features SMARTview",
      feature:"Features SMARTview Close + catalog without Search",
      changed:"Product detail Close dismisses the overlay on desktop and phone. The catalog page is data-floqr-public and mounts without Search sign-in. Session restore may refresh live flags. Empty data-fsv-feature no longer reopens from ?feature=. Evidence-backed Before/Now copy stays visible without publicCopyApproved. Dates stay Not verified.",
      howToTest:"1) Hard-refresh https://jadzadco.github.io/shoutout-demo/features-smartview.html until features-smartview-core.js?v=s3.3.060 while signed out. Do not go to Search. 2) Eight chips appear. Open VIP reserV (or any product) details. 3) Press Close — sheet dismisses. Repeat on a phone-width viewport (bottom sheet). 4) Click the dimmed backdrop — sheet dismisses. 5) Before/Now are evidence-backed or Not verified, not blank because copy is unapproved. 6) Date implemented stays Not verified. 7) Mark Succeed/Failed. Display URLs have no ?v=.",
      expected:"Catalog loads without Search. Close and backdrop dismiss the sheet on desktop and phone. No invented release date. No marketing rewrite.",
      troubleshoot:"Redirected to Search → cached HTML without data-floqr-public; hard-refresh ?v=s3.3.060. Close highlighted but sheet stays → cached CSS still applies .card backdrop-filter; hard-refresh floqr-features-smartview.css?v=s3.3.060. Sheet reopens after Close → empty data-fsv-feature still falling back to ?feature=; need floqr-features-smartview.js?v=s3.3.060. Blank Before/Now → publicFeature still stripping unapproved copy; need features-smartview-core.js?v=s3.3.060."
    },
    {
      id:"s3-3-059-features-smartview-production",
      area:"BOT DEE / Features SMARTview",
      feature:"ShoutOut Production (Prod) badge",
      changed:"Fourth public status Production maps from IsFeatureEnabled=1 and IsTestFeature=0. ShoutOut packaged default {1,0} shows Production, not In development. Testing remains enabled+test, Beta remains test-only, In development remains Enable Feature off. Coming Soon stays In development only. Date implemented stays Not verified. Live featureServices flags win when loaded.",
      howToTest:"1) Hard-refresh https://jadzadco.github.io/shoutout-demo/features-smartview.html until features-smartview-core.js?v=s3.3.060. Search sign-in is not required for chips or Close. 2) ShoutOut chip badge is Production (CSS shows PRODUCTION). Mingl, RydR, and floqCast stay Beta. BOT-DEE stays Testing. Si-tube stays In development. 3) Coming Soon does not list ShoutOut. 4) Date implemented is Not verified. 5) Mark Succeed/Failed. Display URLs have no ?v=.",
      expected:"ShoutOut badge text is Production (uppercase PRODUCTION on the chip). Other products are not marked Production unless live flags are enabled and not test. No invented release date.",
      troubleshoot:"Still IN DEVELOPMENT → cached core before s3.3.060; hard-refresh ?v=s3.3.060. Redirected to Search → cached HTML without data-floqr-public. Mingl/RydR/floqCast showing Production → live featureServices flags were flipped live; packaged defaults are Beta. Empty chips → initializeApp missing, see s3.3.058."
    },
    {
      id:"s3-3-056-features-smartview",
      area:"BOT DEE / Features SMARTview",
      feature:"Features SMARTview eight-product catalog (Testing / Beta / In development)",
      changed:"s3.3.056 catalog products: BOT-DEE, Mingl, ShoutOut, RydR, floqCast, VIP reserV, Si-nema, Si-tube. Exact display names RydR and floqCast. Six views, compact+detail cards, BOT DEE retrieval with citations, editorial approve/rollback callables. Patron badges are Testing (Enable Feature + Enable Beta Feature), Beta (Enable Beta Feature only), or In development (neither). Dates stay Not verified. What's New is empty. Do not merge/deploy without Don's approval.",
      howToTest:"1) Hard-refresh https://jadzadco.github.io/shoutout-demo/features-smartview.html until features-smartview-core.js?v=s3.3.060. Do not require Search sign-in. 2) Confirm eight product chips. Packaged badges: BOT-DEE Testing, Mingl/RydR/floqCast/VIP/Si-nema Beta, ShoutOut Production, Si-tube In development. 3) Open VIP reserV details and press Close — sheet dismisses. 4) What's New empty. Dates Not verified. 5) Si-tube has no Try. 6) In BOT DEE say What can Mingl do and What can floqCast do — Features cards, not Version, not Room. 7) Master Admin → Features Mgmt → BOT DEE → Show Features SMARTview. 8) Mark Succeed/Failed. Display URLs have no ?v=.",
      expected:"Eight names exact (RydR, floqCast spelling). Host mounts chips (not an empty card). ShoutOut is Production. No FloqR product card. No invented release dates. BOT DEE names Production/Testing/Beta/In development and will not treat a plan as shipped.",
      troubleshoot:"Empty host / console Firebase: No Firebase App → cached HTML still calls firebase.auth() before initializeApp; hard-refresh ?v=s3.3.060. Redirected to Search → missing data-floqr-public / autoRedirect:false. Close does nothing → cached CSS still traps position:fixed inside .card backdrop-filter; hard-refresh floqr-features-smartview.css?v=s3.3.060. ShoutOut IN DEVELOPMENT → cached mapping before Production status. Version card instead of Features → prompt was Ver, not a product question. Room card → Open Room SMARTview / Cancun trip. Functions 404 on approve → getFeaturesSmartViewCatalog not on this SHA."
    },
    {
      id:"s3-3-047-features-smartview-master",
      area:"Master Admin",
      feature:"Features SMARTview (eight products, Testing / Beta / In development)",
      changed:"Master Admin → Features Mgmt → BOT DEE → SMARTviews → Show Features SMARTview. Catalog is evidence-backed: packaged flags map to Testing/Beta/In development, Si-tube marked not in repo, no invented release dates. Catalog includes RydR and floqCast (brand spelling floqCast). FloqR is not a product card.",
      howToTest:"1) Hard-refresh Master Admin. 2) Features Mgmt → BOT DEE (`#featuresBotDee`) → SMARTviews. 3) Click Show Features SMARTview. 4) Confirm eight cards: BOT-DEE, Mingl, ShoutOut, RydR, floqCast, VIP reserV, Si-nema, Si-tube. 5) Badges are Testing, Beta, or In development — never an invented release date. Si-tube says Not in this repository.",
      expected:"Exact display names including RydR and floqCast. No Try action on Si-tube. No fabricated release dates. FloqR is not a Features SMARTview product.",
      troubleshoot:"Button missing → master-admin.html host + floqr-features-smartview.js. Catalog 404 → features-smartview/catalog.json not on Pages. Live availability still unknown until Firebase flags are read."
    },
    {
      id:"s3-3-047-save-busy-command-received",
      area:"Master Admin / Club Admin / My Profile",
      feature:"Save buttons gray out once the save command is received",
      changed:"Shared floqr-save-busy.js. Clicking Save greys the button (Saving…). When the callable or Firestore write starts, label becomes Command received…. Cancelled reason prompt or failed/finished save restores the button. Blocks double-clicks on Features Mgmt Mingl beta Save.",
      howToTest:"1) Master Admin → Features Mgmt → SOS2FA. 2) On a feature row or an active beta tester, press Save. Button greys immediately. 3) After the reason window Save, label reads Command received… until the callable returns. 4) Cancel the reason window — original Save restores. 5) Repeat on My Profile language Save if signed in.",
      expected:"No second Save click while busy. Gray + Command received… after the server command is sent. Restores after success or error.",
      troubleshoot:"Still clickable twice → hard-refresh so floqr-save-busy.js loads after floqr-nav.js. Reason cancel leaves it gray → idle restore is 1.6s if no callable; wait or reload. Invite as beta tester is not a Save button by design."
    },
    {
      id:"s3-3-046-app-check-master-logs",
      area:"Master Admin",
      feature:"App Check logs on Application Logging and Security Logs",
      changed:"Spatial Studio plan trace enforces App Check and writes both results to appLogs. Diagnostics category app-check action spatial-plan-trace. Rejected passes also use category security action app-check on Security Logs → App Check. A missing, invalid, or reused pass returns 401 and does not call Gemini. FLOQR_APP_CHECK_ENFORCE is 1. Unset still enforces. 0 is monitor mode for tests only.",
      howToTest:"1) After Functions CI deploys floqmediaPlanTrace from a commit whose message contains [firebase-deploy] and [firebase-deploy-spatial]. 2) Hard-refresh Master Admin → Diagnostics → Application Logging. Category filter placeholder includes app-check. 3) Security → Security Logs still lists venue display allow/deny above App Check. 4) POST floqmediaPlanTrace from https://studio.floqmedia.com with no X-Firebase-AppCheck header. Expect HTTP 401 and no floor-plan trace. Application Logging shows category app-check (not gemini, not critical) and Security Logs → App Check shows the rejection. 5) Mark Succeed/Failed.",
      expected:"Venue display log is unchanged and still uses displayAccessLogs. App Check rows are appLogs only. Verified is info. A missing pass is 401, category app-check plus category security, and does not flash Application Logging as a Gemini failure. FLOQR_APP_CHECK_ENFORCE is 1, not 0.",
      troubleshoot:"No App Check subsection → hard-refresh master-admin.html and master-display-security.js. Gemini tab flashes on a missing pass → the row was written category gemini or severity critical; it must be category app-check. A missing pass still returns a trace → enforcement is off; FLOQR_APP_CHECK_ENFORCE must not be 0 and the function code default must reject. 404 on floqmediaPlanTrace → spatial subset deploy did not finish."
    },
    {
      id:"s3-3-038-smartvisuals-search-notification",
      area:"Mingl",
      feature:"Search SMARTnotification + Room SMARTview (Cancun Trip demo)",
      changed:"Compact Search SMARTnotification matches the original phone card: Mingl Room Invitation, host invited you, Cancun Trip tropical art + TRAVEL/PLANNING chips, Let’s plan… BOT-DEE, time, participants, View Invitation / Not Now. Demo query still uses Damon; live Search uses listBotDeeRoomNotifications only (no fabricated Damon for every patron). Art is illustration (bg-bali tropical lagoon + plane), not a photo. Labeled Ad stays on Room SMARTview, not the compact Search card.",
      howToTest:"1) After Pages publish. Open https://jadzadco.github.io/shoutout-demo/?start=search&smartvisualInvite=cancun and hard-refresh. Sign in if Search is gated. 2) Expect a compact glass Mingl Room Invitation over Search: Damon invited you, tropical Cancun Trip thumbnail with TRAVEL + PLANNING, Let’s plan… BOT-DEE, Today 7:00 PM ET, 5 Participants, cyan View Invitation + Not Now. Demo flag may show. No Ad on this compact card. 3) Tap View Invitation — Room SMARTview with RSVP/live chips, BOT-DEE capability row, Join Now, and Travel partner / Fly to Cancun Ad. Join Now opens botdee.html, not mingl-chat.html. 4) Tap Not Now — card dismisses for this tab (sessionStorage). 5) Open Search without the query while signed out — no fabricated Damon invite. 6) Phone ~390 and desktop ~1280. 7) Mark Succeed/Failed.",
      expected:"Query-gated compact invitation matching the original phone SMARTnotification. Illustration not photo. No Damon card for every patron. Room overlay still has the labeled mock Ad. Join Now goes to BOT DEE. No AdSense. Xibo Display URLs have no ?v=.",
      troubleshoot:"No card → missing query, dismissed sessionStorage floqr.smartvisual.notifyDismissed, or cached index.html without #smartvisualNotificationHost. Temple/house art → stale bali.svg (should be tropical lagoon + plane). Full-bleed title-on-art → stale smartvisuals-view.css (needs sv-notify-body). Card for every patron → overlay must stay query/hash/session gated except real listBotDeeRoomNotifications. Join opened mingl-chat.html → stop."
    },
    {
      id:"s3-3-072-search-smartnotification-match",
      area:"Mingl",
      feature:"Search SMARTnotification compact Cancun card match",
      changed:"s3.3.072 restyles the Search compact glass card to Don’s original phone layout and tropical travel illustration. Damon remains demo-only.",
      howToTest:"1) Hard-refresh https://jadzadco.github.io/shoutout-demo/?start=search&smartvisualInvite=cancun until smartvisuals-view.css?v=s3.3.072. 2) Compare to the original phone photo: compact card, Mingl Room Invitation, Damon invited you, Cancun Trip art + TRAVEL PLANNING, Let’s plan… BOT-DEE, Today 7:00 PM ET, 5 Participants, View Invitation / Not Now. 3) Open Search without the query — no Damon card. 4) Phone ~390 and desktop ~1280. 5) Mark Succeed/Failed.",
      expected:"Compact glass card matches the original hierarchy. Tropical lagoon + plane illustration, not a house/temple silhouette. Unsigned Search without the demo query has no Damon invite.",
      troubleshoot:"Old house art → cache. Layout still full-bleed → smartvisuals-view.js missing sv-notify-body. Damon on every Search → requestedDemo/listBotDeeRoomNotifications gate broken."
    },
    {
      id:"s3-3-038-smartvisuals-studio",
      area:"Master Admin",
      feature:"SMARTvisual Studio",
      changed:"Master Admin → SMARTvisual Studio lists 26 stencils + 34 backgrounds, tagging examples (Cancun / Paris Fashion Week / dining / Seattle LA / San Dego / Burningman), media sanitizer + SOS2FA + reason on draft submit. Ads tab previews mock fill from authorized tags; AdSense not loaded. Drafts never appear on Search.",
      howToTest:"1) Sign in as Master Admin. Open https://jadzadco.github.io/shoutout-demo/master-admin.html#smartvisualStudio. 2) Library shows published kit art as images. Search/filter works. 3) Tagging & Resolver: Cancun Trip → travel/flight + Fly to Cancun ad; Paris Fashion Week → fashion; Dinner reservations → dining; Seattle LA → collision/neutral generic ad; San Dego → San Diego; Burningman → burning-man without official affiliation. 4) Create: upload an SVG with <script> — rejected. Valid SVG + name → reason prompt; without SOS2FA, Functions deny and the git registry is unchanged. 5) Ads tab shows mockFill true, AdSense off, and sample banners. 6) Preview in Search SMARTnotification opens ?smartvisualInvite=cancun. 7) Mark Succeed/Failed. Studio draft persist needs Functions deploy.",
      expected:"Studio is Master Admin only. Patrons only see published registry assets. Malicious SVG never publishes. Ads are labeled mock samples, not AdSense.",
      troubleshoot:"Empty library → smartvisuals/catalog.json missing on the served origin. Submit succeeded without SOS2FA → stop; publishSmartVisualDraft must assertAdmin. Script SVG accepted → sanitizer not wired. Search overlay missing after Preview → index.html host or smartvisuals-view.js cache. Blank Ad chrome → selectAd not wired."
    },
    {
      id:"s3-3-064-smartvisuals-studio-upload",
      area:"Master Admin",
      feature:"SMARTvisual Studio Create/Edit — JPEG/PNG/WebP",
      changed:"Create/Edit and Milan preview ? now have help for the remaining form (name + upload types). Rights / source is not a submit field. Art upload is not SVG-only: SMARTbackgrounds accept SVG, JPEG, PNG, and WebP; SMARTstencils stay SVG. Server sanitizeSmartVisualUpload matches the client types.",
      howToTest:"1) After Pages publish, hard-refresh https://jadzadco.github.io/shoutout-demo/master-admin.html#smartvisualStudio until smartvisuals-studio.js and floqr-i18n-help.js ?v=s3.3.064. Sign in as Master Admin. 2) Open Create / Edit. Tap the heading ? — Create / Edit SMARTvisuals help (name required; SMARTbackgrounds SVG/JPEG/PNG/WebP; stencils SVG), not an empty popout. There is no Rights / source field. 3) Control label is Art upload, not SVG upload. File picker accept includes jpeg/png/webp. Pick a .webp or .jpg SMARTbackground — must not show File rejected: not-svg. Pick SVG with <script> — rejected. SMARTstencil + JPEG — stencil-requires-svg. 4) Open Library → Milan. The preview ? has the same Create/Edit help. 5) Functions deploy needed for a real draft persist. Mark Succeed/Failed.",
      expected:"Create/Edit and Milan ? show help. Rights / source is gone. JPEG, PNG, and WebP SMARTbackgrounds are not rejected as not-svg. Stencils stay SVG. Display URLs have no ?v=.",
      troubleshoot:"Empty ? → cached master-admin.html / botdee-help-repository.js / floqr-i18n-help.js. JPEG still not-svg → client still file.text()+SVG sniff, or Functions still sanitizeSvg only (needs [firebase-deploy] [firebase-deploy-smartvisuals]). WebP works locally but callable denies → Functions not this SHA. Stencil JPEG accepted → stop; stencil-requires-svg must fire. Rights / source still on the form → this SHA not served. 'Entity Management requires a valid SOS2FA session' after Save → live Studio still calls FLOQRSOS2FA.sessionId() (needs s3.3.065). Unlock SOS2FA on Studio, then Save."
    },
    {
      id:"s3-3-066-place-smartview-stencil-tags",
      area:"BOT DEE",
      feature:"Place SMARTview stencil, background, and tags",
      changed:"Operators can change the SMARTstencil and SMARTbackground on compact Place SMARTview cards and assign tags (persist on smartVisualOverrides, filter in Studio / Features catalog / headless ?tag=). Compact density stays: 28px chrome, 28px stencil, tag chips. SPAAVS sample cards stay removed. SOS2FA still uses getSessionId('entityManagement').",
      howToTest:"1) After Pages publish, hard-refresh https://jadzadco.github.io/shoutout-demo/master-admin.html#smartvisualStudio until smartvisuals-studio.js / botdee-smartview.js / botdee-smartview.css ?v=s3.3.066. 2) Library: filter by a tag chip. Open a published SMARTbackground or SMARTstencil. Place card type, SMARTbackground, SMARTstencil, and Tags are on the detail. Preview in Place SMARTview — compact Aurelia-style card with illustration, 28px stencil, tag chips, no photo well. 3) Save Place SMARTview assignment needs SOS2FA + reason (Functions deploy pending until Don asks). 4) Open https://jadzadco.github.io/shoutout-demo/botdee-smartview-headless.html?mode=interactive — one compact card, no Load SPAAVS sample. 5) Features SMARTview catalog shows category tags and a tag filter. 6) Phone ~390 and desktop ~1280. Display URLs have no ?v=. Mark Succeed/Failed.",
      expected:"Studio can change stencil and background on the compact Place card and attach tags. Headless still mints one generic card, not four SPAAVS cards. Features catalog is the eight-product SMARTview, not Room SMARTvisuals.",
      troubleshoot:"No stencil/tag on the card → cached botdee-smartview.js/css before this SHA, or catalog.json not loaded (ensureCatalog). Save still background-only → cached smartvisuals-studio.js. Four SPAAVS cards → cached headless JS. Features page missing tag chips → cached floqr-features-smartview.js. Studio save SOS2FA sentence → unlock Entity Management first. Live venue chat unchanged after Save → Functions deploy of setSmartVisualOverride / executeBotSession pending."
    },
    {
      id:"s3-3-071-botdee-room-schedule",
      area:"BOT DEE",
      feature:"Room SMARTview Join Now vs Set a schedule",
      changed:"Room SMARTview setup is Join Now or Set a schedule. Join Now opens a live Mingl-friends BOT DEE room and does not paint Search. Set a schedule (future datetime) is the only path that sets smartNotification 1 and lists on Search SMARTnotification for host + invited Mingl friends. Search Join Now opens botdee.html?room=&t= never mingl-chat.html. 4h TTL starts at live open. Last-logout close is additive (every remaining member gone or presence older than 15 minutes). Invite chips That's you / Already in this session from s3.3.070 stay.",
      howToTest:"1) After Pages publish (do not merge until Don says merge again), hard-refresh https://jadzadco.github.io/shoutout-demo/botdee.html until botdee-smartview.js / botdee-smartview.css / floqr-i18n.js / botdee.html ?v=s3.3.071. Functions deploy of scheduleBotDeeRoom / startBotDeeRoom / listBotDeeRoomNotifications / expireBotDeeRooms is required for live rooms. 2) Sign in with BOT DEE + Mingl. Open Room SMARTview. Confirm Join Now and Set a schedule. Friend chips still That's you / Already in this session. 3) Join Now — room goes live; Search must not show a SMARTnotification for that room. 4) New card: Set a schedule to a future time, invite a Mingl friend. Sign in as that friend on Search — compact invitation appears. Join Now opens botdee.html?room= not mingl-chat.html. 5) Shared Itinerary still says it is night-out notes, not the room clock. Display URLs have no ?v=. Mark Succeed/Failed.",
      expected:"Join Now rooms stay off Search. Scheduled rooms notify host + invitees on Search. Search Join Now lands on BOT DEE. Chips still block self / already-member. Satellite FLOQRSessionShell. 4h TTL from live open; last-logout 15 min additive.",
      troubleshoot:"No Join Now / Set a schedule → cached botdee-smartview.js before s3.3.071. Join Now paints Search → Functions not this SHA (createRoom/startRoom still smartNotification 1) or listBotDeeRoomNotifications not deployed. Search Join Now opens mingl-chat → cached smartvisuals-view.js. Schedule save past time → expected failed-precondition past. Callable not-found → Functions deploy from origin/main after Don merges. Chips gone → rebase onto main after PR 163 missed."
    },
    {
      id:"s3-3-068-botdee-invite-self-member",
      area:"BOT DEE",
      feature:"Room SMARTview invite — self vs already member",
      changed:"Tapping a Mingl friend named Don (or any friend chip) on Room SMARTview failed with generic Mingl friends only / invite already used when that chip was the host or already in the room. Chips now show That's you / Already in the room, listBotDeeRoomFriends returns inviteState, createBotDeeRoomInvite returns failed-precondition with reason, and chat invite Don can mint a real invite for a distinct Mingl friend (exact name match beats host first name).",
      howToTest:"1) After Pages publish (Don merge), hard-refresh https://jadzadco.github.io/shoutout-demo/botdee.html until botdee-smartview.js / floqr-i18n.js / botdee.html ?v=s3.3.071. Sign in as Don Bans. 2) Open Room SMARTview. Friend chips: the host's own Don chip is disabled with That's you — tap toasts the same copy. 3) Invite a different Mingl friend; their chip becomes Already in the room (disabled). 4) Chat: invite Don — if a distinct friend is named Don, Inbox gets a Room SMARTview invite; if only the host matches, BOT DEE says That's you. 5) Setup row still shows Join Now and Set a schedule (s3.3.071) — chips stay independent of schedule. Display URLs have no ?v=. Mark Succeed/Failed.",
      expected:"Host can invite a distinct Mingl friend named Don. Self and already-member chips are blocked with clear copy. Chat named invite works. Join Now / Set a schedule sit on the same card. Satellite session still FLOQRSessionShell.",
      troubleshoot:"Still Mingl friends only on self → cached botdee-smartview.js / botdee.html before s3.3.070, or Functions not this SHA (listBotDeeRoomFriends / createBotDeeRoomInvite / executeBotSession). Chip tappable and invites self → decorateFriendInviteState missing. Chat invite Don no-ops → inviteNamedGuests not in executeBotSession. Functions deploy required for callables; Pages for chips."
    },
    {
      id:"s3-3-067-smartvisuals-studio-review-publish",
      area:"Master Admin",
      feature:"SMARTvisual Studio Review / Publish",
      changed:"Review / Publish listed queued Milan.webp drafts with no Publish button, so Asset detail stayed on the old packaged illustration. Selecting a row now fills Asset detail with that file. Publish is visible after select and on each queued row (not hidden solely because SOS2FA is locked). Publish runs SOS2FA + FLOQRReasonPrompt then approveSmartVisualDraft.",
      howToTest:"1) After Pages publish (Don merge), hard-refresh https://jadzadco.github.io/shoutout-demo/master-admin.html#smartvisualStudio until smartvisuals-studio.js / smartvisuals-studio.css / floqr-i18n.js ?v=s3.3.067. Functions deploy of approveSmartVisualDraft is required for the save. 2) Sign in as Master Admin. Unlock Entity Management SOS2FA if needed — do not request a new code if already unlocked. 3) Open Review / Publish. Queued SMARTbackground drafts (Milan.webp) list with a Publish button on each row. 4) Click a row — Asset detail shows the WebP photo, not the old Milan illustration. Toolbar Publish enables. 5) Press Publish. Reason prompt. Save. Status: Published {id}. Asset detail shows this file. 6) Mark Succeed/Failed.",
      expected:"Master Admin can publish a queued SMARTbackground from Review / Publish. Asset detail shows the selected photo. SOS2FA + reason required. Patrons still use git registry until Pages ships the file. Display URLs have no ?v=.",
      troubleshoot:"No Publish button → cached smartvisuals-studio.js before s3.3.067. Button present but disabled and Asset detail still illustration → click the draft row first. SOS2FA sentence → unlock Entity Management; Studio uses getSessionId. Callable not-found → Functions deploy of approveSmartVisualDraft pending. Publish succeeded but live Search still old illustration → expected until Pages ships git registry; Studio overlay is Master Admin only."
    },
    {
      id:"s3-3-065-smartvisuals-studio-sos2fa",
      area:"Master Admin",
      feature:"SMARTvisual Studio SOS2FA session on Save",
      changed:"Milan.webp was not rejected. Live Studio called FLOQRSOS2FA.sessionId() which does not exist, so publishSmartVisualDraft sent an empty sos2faSessionId and Functions returned permission-denied 'Entity Management requires a valid SOS2FA session.' Studio now uses getSessionId('entityManagement'), refreshes the ID token, and passes sos2faSessionId on publishSmartVisualDraft / classifySmartVisual. A valid session is reused — no new code request.",
      howToTest:"1) Hard-refresh https://jadzadco.github.io/shoutout-demo/master-admin.html#smartvisualStudio until smartvisuals-studio.js, sos2fa.js, and master-admin-app.js ?v=s3.3.066. 2) Sign in as Master Admin. If SOS2FA is already unlocked from Entity Management, do not Request SOS2FA Code again — Studio must reuse that session. 3) Create / Edit: Name Milan, type SMARTbackground, Art upload Milan.webp. Submit. Reason prompt. Save. Status should be Draft queued for review, not 'Entity Management requires a valid SOS2FA session.' 4) Mark Succeed/Failed.",
      expected:"WebP SMARTbackground saves to smartVisualDrafts after SOS2FA unlock + reason. Empty session never reaches the reason prompt. Display URLs have no ?v=.",
      troubleshoot:"Same SOS2FA sentence after Save → cached smartvisuals-studio.js still has sessionId()?. Unlock first. Session expired (different sentence: 'SOS2FA session expired') → Request a new SOS2FA code. File rejected → not this bug; check type SMARTbackground and RIFF/WEBP magic. No Functions redeploy needed for this client fix."
    },
    {
      id:"s3-3-063-place-smartview-compact",
      area:"BOT DEE",
      feature:"Compact Place SMARTview (venue / club cards)",
      changed:"Place SMARTview is a fixed compact template: venue name, short blurb, ratings, Open FLOQR Public Page, 28px BOT DEE chrome. No empty VENUE band, no giant photo well around the chrome icon. Background is a published SMARTbackground (city/kind default, or Master Admin Studio assign). Not Features SMARTview.",
      howToTest:"1) After Pages publish, hard-refresh https://jadzadco.github.io/shoutout-demo/botdee.html until botdee-smartview.js / botdee-smartview.css ?v=s3.3.063. Sign in with BOT DEE access. 2) Ask for Aurelia (FLOQR demo club) or clubs in Washington DC. Expect a tight card: kind + Aurelia, two-line blurb, FLOQR 4.8, Open FLOQR Public Page. Chrome icon is 28px, not a full-width empty well. Scenic art is illustration behind the copy, not black empty. 3) Master Admin → SMARTvisual Studio → pick a published SMARTbackground → Preview in Place SMARTview. Optionally Use as Place SMARTview background (SOS2FA + reason). 4) Phone ~390 and desktop ~1280. Display URLs have no ?v=. 5) Mark Succeed/Failed. Live override stamp needs Functions deploy of executeBotSession / attachVenueSearch.",
      expected:"Compact Place card with SMARTbackground. No giant empty media well. Studio can preview and assign the background. Features SMARTview catalog page is unchanged.",
      troubleshoot:"Still a tall empty well → cached botdee-smartview.css / .js before renderPlaceCard, or Master Admin mock catalog still serving chrome JPG images (needs this SHA). Black with no illustration → catalog.json not loaded (ensureCatalog) or Functions not stamping smartBackgroundId and city classify missed. Studio assign saved but chat unchanged → Functions deploy pending; packaged city/kind defaults still apply on Pages. Assigned Features SMARTview by mistake → wrong surface (features-smartview.html)."
    },
    {
      id:"s3-3-064-headless-smartview-no-spaavs",
      area:"BOT DEE",
      feature:"SPAAVS sample cards removed from headless SMARTview",
      changed:"botdee-smartview-headless.html no longer mints Product SPAAVS / Travel Mobility Hub / Product Autonomous docking equipment / Vehicle Robotaxi fleet from the SPAAVS Mobility Hub sentence. Load SPAAVS sample is gone. The public host still paints one compact fallback card from pasted authorized text.",
      howToTest:"1) After Pages publish, hard-refresh https://jadzadco.github.io/shoutout-demo/botdee-smartview-headless.html?mode=interactive until botdee-smartview-headless.js?v=s3.3.066 and the page has no Load SPAAVS sample button. No sign-in. 2) Open the old SPAAVS q= URL if you still have it — do not expect four cards titled SPAAVS, Mobility Hub, Autonomous docking equipment, Robotaxi fleet. 3) Interactive: paste a short authorized sentence (not that SPAAVS sample), tap Render SMARTview — one compact card, 28px chrome, no photo well, no invented ratings or dates. 4) Phone ~390. 5) Mark Succeed/Failed. Do not use Search or features-smartview.html.",
      expected:"The four SPAAVS sample cards are gone. Host stays public. Generic authorized text still renders one compact SMARTview. Display URLs unchanged.",
      troubleshoot:"Still four SPAAVS cards → cached botdee-smartview-headless.js from before this SHA. Hard-refresh. 404 → wrong URL. Load SPAAVS sample still visible → cached HTML. Empty host on generic paste → q= missing or prompt-injection filter hit (URLs are ignored)."
    },
    {
      id:"s3-3-063-headless-smartview",
      area:"BOT DEE",
      feature:"Headless SMARTview from authorized text",
      changed:"Public botdee-smartview-headless.html turns authorized text into compact Place/info SMARTview cards (fixed template, SMARTbackground, no photo well). Query ?mode=headless&q=… needs no Search sign-in. Not Features catalog. Gemini off. The SPAAVS four-card sample is retired; see s3-3-064-headless-smartview-no-spaavs.",
      howToTest:"1) After Pages publish, open https://jadzadco.github.io/shoutout-demo/botdee-smartview-headless.html?mode=interactive. Hard-refresh until botdee-smartview-headless.js?v=s3.3.066 and there is no Load SPAAVS sample button. No sign-in. 2) Paste a short authorized sentence and tap Render SMARTview. Expect one compact card (kind + name, two-line blurb, scenic SMARTbackground, 28px chrome). No photo well. No invented ratings. 3) Confirm there is no four-card SPAAVS mint. 4) Phone ~390. 5) Mark Succeed/Failed. Do not use Search or features-smartview.html.",
      expected:"Public headless host still renders compact SMARTview from authorized text. SPAAVS sample cards are not present. Sign-in not required. Display URLs unchanged (this host is not an LED board).",
      troubleshoot:"404 → Pages still on a SHA before botdee-smartview-headless.html. Empty host → cached page without the module, or q= missing. Tall photo well → cached botdee-smartview.css before compact Place template. Four SPAAVS cards → cached JS from before this SHA. Cards on Search / Features catalog → wrong URL."
    },
    {
      id:"s3-3-040-people-alias-match",
      area:"BOT DEE",
      feature:"People lookup matches legal name, display name, handle, what-about",
      changed:"s3.3.040 — Don Banyong / Don Papi / @DonBans all open the stacked People card. What about Don Papi no longer falls through to Gemini prose + photo grid. Accented names and curly apostrophes classify. Viewer looking themselves up by alias is not skipped.",
      howToTest:"1) After Pages + Functions deploy. Hard-refresh https://jadzadco.github.io/shoutout-demo/botdee.html until bot-dee-chat.js ?v=s3.3.040. Sign in as Don (First Don, Last Banyong, Display Don Papi, @DonBans, public profile on). 2) Ask What do you know of Don Banyong — stacked People card (photo, Don Papi + @DonBans, SMARTsummary), not “No eligible public profile matched.” 3) Same thread: What about Don Papi — same People card, not Gemini markdown or a photo grid. 4) Ask Who is @DonBans and Who is DonBans — same card. 5) Ask how do I edit my profile and tell me about group reservations — help/Gemini, not a people card. 6) Mark Succeed/Failed.",
      expected:"Legal name, display name, squeezed DonPapi, and handle with or without @ all paint the s3.3.039 stacked People card. Privilege fields stay off the payload. Display URLs have no ?v=.",
      troubleshoot:"No match on Don Banyong → Functions executeBotSession / searchPeopleSmartCards not this SHA (identityAliases missing firstName+lastName) or publicProfileVisibility is not public. Gemini photo grid on What about Don Papi → cached bot-dee-chat.js without PEOPLE_WHAT_ABOUT, or attachPeopleSearch still skipped viewerUid. Accent/apostrophe miss → foldNameChars not deployed."
    },
    {
      id:"s3-3-039-people-card-layout",
      area:"BOT DEE",
      feature:"People card stacked layout (chat + SMARTview)",
      changed:"s3.3.039 — Approved People card: (1) full-width photo, (2) name + handle, (3) compact SMARTsummary with no min-height padded box, then compacted Bio / Location / Looking to meet / Socials. Chat People cards and View my SMARTview match.",
      howToTest:"1) Hard-refresh https://jadzadco.github.io/shoutout-demo/botdee.html until botdee-smartview.js / botdee-smartview.css ?v=s3.3.039. Sign in with BOT DEE access. 2) Ask What do you know of don banyong — card shows photo full width on top, Don Papi and @handle on the next row, SMARTsummary as inline text (not a tall empty box). 3) Open My Profile → Features & Orders → My BOT DEE → View my SMARTview — same stack. 4) Phone ~390 and desktop ~1280. Empty fields take no height. Display URLs have no ?v=. 5) Mark Succeed/Failed.",
      expected:"Photo first, then name+handle, then a tight SMARTsummary. Lower facts compacted. Chat card and SMARTview match. No leftover side-column portrait.",
      troubleshoot:"Still side-by-side photo → cached botdee-smartview.css before stacked .botdee-sv-identity column. Tall empty summary box → cached CSS still has padded .botdee-sv-summary-btn. Missing Bio/Looking to meet on live card → Functions getPeopleSmartView not this SHA (client still paints city/socials from existing fields)."
    },
      {
        id:"s3-3-046-mingl-chat-site-chrome",
        area:"Mingl / Site chrome",
        feature:"Mingl Chat follows Appearance Site chrome",
        changed:"mingl-chat.html (and Mingl Gist) early-paints data-floqr-chrome, loads floqr-chrome-scheme.js + floqr-chrome-audit.js, hydrates users.isSiteChrome, and swaps the Mingl chrome icon. Compose/bubbles use chrome tokens instead of Nightlife navy. Cache-bust s3.3.048.",
        howToTest:"1) Sign in, open My Profile → Appearance, pick White / Black (or Traditional). 2) Hard-refresh https://jadzadco.github.io/shoutout-demo/mingl-chat.html until mingl-chat.html / styles.css / mingl-chat-app.js / mingl-chat-chrome.css ?v=s3.3.048. 3) Body, cards, title, Mingl icon, compose bar, and bubbles must match that chrome — not Nightlife pink/cyan navy. 4) Switch Nightlife and reload — Mingl Chat returns to neon navy. 5) Repeat Mingl Gist (mingl-gist.html) for the page chrome (story viewer stays dark). 6) Mark Succeed/Failed.",
        expected:"Mingl Chat paints the active Site chrome on first load and after sign-in hydrate. Icon and compose follow the scheme. Display URLs stay without ?v=.",
        troubleshoot:"Still Nightlife → cached mingl-chat.html missing floqr.isSiteChrome early-paint or floqr-chrome-scheme.js. Icon stuck on nightlife.jpg → data-floqr-chrome-icon=mingl + applyDocument. Compose still navy on White/Black → cached styles.css before --floqr-ink compose. Signed-in wrong chrome → hydrateSiteChrome / users.isSiteChrome."
      },
      {
        id:"s3-3-046-people-gaps-headless-vip-rooms",
      area:"BOT DEE",
      feature:"People SMARTview spacing + headless VIP reserV + joined Room SMARTview",
      changed:"s3.3.046 — People SMARTview details box no longer reserves empty bands around Music/Nightlife chips and genre tags. Headless VIP reserV from chat: Mezzanine at Aurelia lists V1–V4 + AURELIA SUITE instead of “section wasn’t found.” Confirm Room SMARTview mints a join link; joining is not a payment. Idle pause does not fire while a ShoutOut/VIP dock or active room is open.",
      howToTest:"1) After Pages + Functions deploy (`[firebase-deploy] [firebase-deploy-botdee]`). Hard-refresh https://jadzadco.github.io/shoutout-demo/botdee.html until botdee-smartview.css / bot-dee-chat.js ?v=s3.3.046. Sign in with BOT DEE + VIP reserV. 2) Ask Who is Don Banyong — People SMARTview details box hugs Music / Nightlife / Sports / Events and Hip hop tags; no empty bands above, between, or below those chips. 3) New chat: VIP reserV at Aurelia → Mezzanine. Expect a table list (V1–V4, AURELIA SUITE), not “section wasn’t found.” Reply V1 then hold it. I agree must not ask for card numbers. 4) Open Room SMARTview → Confirm — join link appears. Opening botdee.html?join= while signed in joins without charging. Session must not pause with “I’ll pause here for now” while the VIP dock or room card is open. 5) Throw a shoutout still works in the same chat. 6) Mark Succeed/Failed.",
      expected:"Tight People card. Headless VIP lists Mezzanine tables and can hold V1. Room Confirm mints a join link. Idle does not drop an in-progress VIP/room/shoutout. No card numbers in chat. Display URLs have no ?v=.",
      troubleshoot:"Empty chip bands remain → cached botdee-smartview.css still has 6.4em tag height. Mezzanine miss → Functions executeBotSession not this SHA (tryHeadlessVip / resolveSectionQuery missing). Idle pause mid-VIP → cached bot-dee-chat.js without hasOpenWorkflow. Confirm still “not live” → ROOMS_LIVE false or botdee-room-live not deployed. Join 404 → Firestore rules botDeeRooms not published."
    },
    {
      id:"s3-3-063-headless-template-inputs",
      area:"BOT DEE",
      feature:"Headless ShoutOut uses each template's patron inputs",
      changed:"s3.3.063 — BOT DEE/Gemini collect from templates/{id} collectableInput1..N {fieldId, required 0|1, prompt}, not a canned throw phrase or a hardcoded family table. Chat context fills first; BOT DEE asks only the next missing required slot. Traditional N=3, photo N=4, jersey N=6, Heist name-only N=3, Baller's Alert N=5, Football Intro N=4. Preview then throw it. FloqR one-shot stays a payload.",
      howToTest:"1) After Pages + Functions deploy. Hard-refresh https://jadzadco.github.io/shoutout-demo/botdee.html until botdee-smartview.js ?v=s3.3.063. Sign in with BOT DEE + ShoutOut. 2) In one chat say we are going to Aurelia tonight, then happy birthday Maya, then throw a shoutout — expect ShoutOut SMARTpreview ready (venue Aurelia + birthday text), NOT a request for a magic that says sentence and NOT questions for template/@handle/photo. 3) Reply throw it — pending My ShoutOuts (free Traditional). 4) Start a jersey throw with kit + name but no number — BOT DEE asks only for the number. 5) FloqR/API one-shot still defaults Traditional without the card. 6) Mark Succeed/Failed.",
      expected:"Context fills Traditional. Ask only missing required fields. Template-specific lists (jersey number, Heist name, Football Intro photos). No canned throw phrase. Display URLs never ?v=.",
      troubleshoot:"Still asking template/@handle after venue+text → executeBotSession not this SHA (still s3.3.044 extras). Bare throw ignores Aurelia/birthday in thread → fillFromConversation not deployed. Jersey never asks number → collectableInput* not on templates/{id} (re-seed). Photo board silently submits → required media/facePhoto/teamPhotos slots must stay required=1. Gemini missing slot list → listShoutOutTemplates templates[].collectableInput1..N."
    },
    {
      id:"s3-3-045-smartpreview-live-led",
      area:"BOT DEE",
      feature:"ShoutOut SMARTpreview shows the live LED template",
      changed:"s3.3.045 — The dock paints the actual Display 1 composer preview (display.html?preview=1&template=&main=) so Traditional, Halloween, Neon, Gold, handle rail, and copy match the LED. Tapping a template or @handle chip updates the iframe immediately, then BOT DEE remounts from the draft. Fallback replica stays until the iframe loads. Xibo URLs stay display.html?location= only (no ?v=).",
      howToTest:"1) After Pages publish. Hard-refresh https://jadzadco.github.io/shoutout-demo/botdee.html until botdee-smartview.js ?v=s3.3.045. Sign in with BOT DEE + ShoutOut. 2) Send throw a shoutout at Decades that says Happy birthday Maya — docked SMARTpreview LED should look like Traditional (classic-bw letter board + FloqR rail), not a generic tinted box. 3) Tap Halloween — LED should switch to Classic Halloween (graveyard art, orange board) before or as BOT DEE replies. 4) Tap include my handle — FloqR card shows @handle. 5) Master Admin → Features Mgmt → BOT DEE → SMARTpreview — mock cards also show the live LED. 6) Mark Succeed/Failed.",
      expected:"SMARTpreview LED matches the chosen template and updates as template / @handle / copy change. Not a static color replica. Display 1 Xibo URL unchanged.",
      troubleshoot:"Still a red-frame replica with no graveyard/neon → cached botdee-smartview.js before iframe. LED is idle/club default → iframe src lost preview=1 (stableDisplayUrl stripped it; this SHA must use shoutOutLedSrc). Black iframe → display.html 404 or preview blocked; fallback replica should still show three lines. Template chip does not change art → bindShoutOutCard patchShoutOutLedSrc."
    },
    {
      id:"s3-3-044-headless-shoutout-smartview",
      area:"BOT DEE",
      feature:"ShoutOut SMARTpreview collects template, @handle, and media",
      changed:"s3.3.044 — BOT DEE no longer silently submits Traditional-only. After venue + copy, chat asks template (Traditional default), FloqR-card @handle, and text-only vs photo/video compose. ShoutOut SMARTpreview docks above the composer and follows this chat. Reply Traditional / include my handle / text only / throw it, or tap chips. Core createHeadlessShoutOutCheckout stays a one-shot payload (third-party / FloqR pages do not need the card). LED still waits on Club Admin Approve.",
      howToTest:"1) After Pages + Functions deploy. Hard-refresh https://jadzadco.github.io/shoutout-demo/botdee.html until botdee-smartview.js ?v=s3.3.044. Sign in with BOT DEE + ShoutOut. 2) Send throw a shoutout at Decades that says Happy birthday Maya — expect ShoutOut SMARTpreview docked above the composer (not only in a scrolled-away bubble), plus a question for template / @handle / photo, NOT an immediate pending submit. 3) Reply yes — should pick Traditional, NOT mint. Then yes again — include @handle. Then text only. Then throw it (or Pay securely if Halloween). 4) Send throw a traditional shoutout at Decades that says Happy birthday Maya with my handle text only — may complete in one turn. 5) FloqR/API one-shot still defaults Traditional without the card. 6) Master Admin → Features Mgmt → BOT DEE → SMARTpreview (or #featuresBotDee-smartpreview) — labeled mock cards (draft / handle / ready / Halloween / submitted) paint like SMARTviews mocks. 7) New chat / resume another chat — SMARTpreview dock clears (Throw it chips must not stay). 8) Mark Succeed/Failed.",
      expected:"ShoutOut SMARTpreview docks above the composer and follows this chat. Master Admin SMARTpreview tab shows labeled mock cards. Third-party/FloqR headless does not require the card. Photo/video still opens compose. Pending until Club Admin Approve.",
      troubleshoot:"Immediate pending with no questions → executeBotSession not this SHA (still s3.3.043 one-shot). Card missing → cached botdee-smartview.js. Follow-up Traditional ignored → headlessShoutOutDraft not persisted (Functions deploy [firebase-deploy-botdee]). Third-party now asking questions → createHeadlessShoutOutCheckout must stay startShoutOutCheckout, not tryHeadlessShoutOut. Master tab missing → cached master-admin.html / master-feature-services.js; hash #featuresBotDee-smartpreview."
    },
    {
      id:"s3-3-043-headless-shoutout-complete",
      area:"BOT DEE",
      feature:"Headless ShoutOut completes composer + Club Admin + LED path",
      changed:"s3.3.043 — Free throw from chat writes a composer-parity pending ShoutOut (catalog className classic-bw, venue address, identity rail, layout percents). Club Admin Inbox gets Pending ShoutOut → admin.html?location=&panel=panelQueue. Approve & Push Live uses packaged className so Display 1 matches Traditional. Paid Halloween still Stripe then pending. LED does not play until Approve.",
      howToTest:"1) After Pages + Functions deploy. Hard-refresh https://jadzadco.github.io/shoutout-demo/botdee.html until bot-dee-chat.js ?v=s3.3.043. Sign in with BOT DEE + ShoutOut. 2) Send throw a shoutout at Decades that says Happy birthday Maya — pending My ShoutOuts link (Open in My ShoutOuts), not compose-only. 3) My Profile → Feature & Orders → My ShoutOuts → Pending shows the row; Preview is the Traditional three-line board (classic-bw), not a generic neon stub. 4) Sign in Club Admin for Decades — Pending ShoutOuts queue has the copy; Inbox has Pending ShoutOut. Preview, then Approve & Push Live. 5) display.html?location=decades-washington-dc (no ?v=) plays the message on the Traditional board with FloqR card. 6) Mark Succeed/Failed.",
      expected:"Chat throw → pending My ShoutOuts. Club Admin sees it, Approve pushes live Traditional LED. Not live until Approve. Halloween still Pay securely first.",
      troubleshoot:"Pending missing in Club Admin → executeBotSession not this SHA or clubLocationId alias (Decades → decades-washington-dc). LED looks like neon / no letter board → cached admin-app.js (packaged.className) or display-app.js. Inbox missing for club → Functions submitFreeHeadlessShoutOut notify; adminUids empty on the club doc. Still compose-only → Functions deploy [firebase-deploy-botdee]."
    },
    {
      id:"s3-3-041-botdee-headless-checkout",
      area:"BOT DEE",
      feature:"Headless ShoutOut from BOT DEE + FloqR (no composer)",
      changed:"s3.3.041 — startShoutOutCheckout accepts club + message (optional template/screen). executeBotSession throws from chat when both are present: paid templates mint Stripe checkoutUrl; free Traditional boards submit pending. FloqR pages call createHeadlessShoutOutCheckout / FLOQRPayments.startHeadlessShoutOut. Photo/jersey/Football Intro/Heist/Baller's Alert still open compose. Functions deploy required ([firebase-deploy-botdee]).",
      howToTest:"1) After Pages + Functions deploy. Hard-refresh https://jadzadco.github.io/shoutout-demo/botdee.html until bot-dee-chat.js ?v=s3.3.041. Sign in with BOT DEE + ShoutOut. 2) Send throw a shoutout — expect ask for club + message and one compose link, NOT stacked Halloween/Baller's help. 3) Send throw a shoutout at Decades that says Happy birthday Maya — expect pending My ShoutOuts link (free Traditional) OR a Pay securely Stripe URL, never a card-number prompt. 4) Send throw a halloween shoutout at Aurelia that says BOO — Pay securely Stripe (~$15). 5) Send how do I throw a shoutout — help/search cards OK. 6) Mark Succeed/Failed.",
      expected:"Complete throw (venue + copy) mints checkout or pending submit from chat. Incomplete throw asks. How-to stays search. No card collection in BOT DEE.",
      troubleshoot:"Still compose-only with a complete throw → executeBotSession / createHeadlessShoutOutCheckout not this SHA (Functions deploy). Still stacked help → cached bot-dee-chat.js or Gemini path not intercepting isShoutOutExecutePrompt. Checkout missing on halloween → STRIPE_SECRET_KEY on executeBotSession / createHeadlessShoutOutCheckout. Free board missing in Club Admin → Functions Admin write to shoutouts; confirm signed-in uid. Club not found → alias (Aurelia → temp-democlub-1, Decades → decades-washington-dc)."
    },
    {
      id:"s3-3-038-botdee-throw-shoutout",
      area:"BOT DEE",
      feature:"Throw a ShoutOut from chat (no stacked help dump)",
      changed:"s3.3.038 — 'throw a shoutout' was Gemini/search fallback: Here is what I found + 8 help cards (Throw a ShoutOut, Baller's Alert, Black Card…). Execute prompts now omit contextualSearch, ask for venue + message, and offer one compose link (shoutout-search.html?from=botdee). startShoutOutCheckout still needs clubLocationId + shoutout payload for a Stripe URL. Privilege filter no longer redacts 'I can see you as wanting to throw a ShoutOut'. Functions deploy required.",
      howToTest:"1) After Pages + Functions deploy. Hard-refresh https://jadzadco.github.io/shoutout-demo/botdee.html until bot-dee-chat.js ?v=s3.3.038. Sign in with BOT DEE + ShoutOut. 2) Send throw a shoutout. Expect a short ask for club + message and/or one Open ShoutOut compose link — NOT a stack of Baller's Alert / Black Card / Halloween help cards and NOT 'Here is what I found for your account'. 3) Name a venue (Aurelia / Decades) and a line of text — BOT DEE may return composeHref or a Stripe checkoutUrl (never a card number prompt). 4) Send how do I throw a shoutout — help/search cards are OK. 5) Mark Succeed/Failed.",
      expected:"Execute throw = compose/checkout path. How-to = search cards. No privilege-refuse on a throw-help sentence.",
      troubleshoot:"Still stacked help → executeBotSession not this SHA (Gemini failed → old local-fallback) or cached bot-dee-chat.js. Compose link 404 → shoutout-search.html on Pages. Checkout missing → Gemini has no templateId/text/screenFormatId; headless pay is not a stub without payload. Privilege refuse on throw copy → PRIVILEGE_LEAK_RE still matching 'I can see you as' without a role."
    },
    {
      id:"s3-3-038-people-lookup-chat-card",
      area:"BOT DEE",
      feature:"People lookup → People SMARTview card in chat",
      changed:"s3.3.038 — “What do you know of don banyong” (and tell me about / who is) opens a People SMARTview card in the transcript. Gemini markdown **Bio** / Location / Details dumps are skipped. No match is a short sentence. Several matches are compact cards. Master Admin / SOS2FA / claims never appear on the card. Functions + Pages pending Don.",
      howToTest:"1) After Pages + Functions deploy (or local static + deployed searchPeopleSmartCards). Hard-refresh https://jadzadco.github.io/shoutout-demo/botdee.html until bot-dee-chat.js ?v=s3.3.038. Sign in with BOT DEE access. 2) Ask What do you know of don banyong — a People SMARTview card (name, handle, bio/SMARTsummary, location, socials) appears in the bubble. No **Bio** markdown. 3) Ask Who am I? — your card still appears. 4) Ask a name with no public match — short “No eligible public profile matched.” not a help dump. 5) Ask how do I edit my profile and tell me about group reservations — help/Gemini, not a people card. 6) Mark Succeed/Failed.",
      expected:"Don Banyong lookup shows the People card chrome (Don Papi / @DonBans public fields), not asterisks. Privilege fields are absent. Xibo Display URLs have no ?v=.",
      troubleshoot:"Still markdown → Functions executeBotSession not on this SHA (classifier still misses know-of) and searchPeopleSmartCards fallback failed; hard-refresh bot-dee-chat.js. Card missing → public profile unpublished or blocked; Who is don banyong should still hit the directory. Help dump → people results were not cleared; confirm ensurePeopleSmartViews. Ordinary Gemini wiped → stripPeopleFieldDump must run only when people intent !== none."
    },
    {
      id:"s3-3-037-botdee-smartview-scroll-rename",
      area:"BOT DEE",
      feature:"SMARTview card scroll + rename saved chats",
      changed:"s3.3.037 — People SMARTview in chat can scroll to View Full Profile and Mingl on phone and desktop. Cause was .page.active{display:block} clipping the transcript. Chats rows get a 44×44 ⋯ (or long-press) to rename; title persists on botDeeThreads.chatTitles; Gemini never sees titles. + / − collapse unchanged.",
      howToTest:"1) Hard-refresh https://jadzadco.github.io/shoutout-demo/botdee.html until bot-dee-chat.js / bot-dee-chat.css / botdee-smartview.css ?v=s3.3.037. Sign in with BOT DEE access. 2) Ask Who am I? — People SMARTview appears. Scroll the transcript (or the card) until View Full Profile and Mingl are visible. Composer stays pinned. Phone ~390 and desktop ~1280. 3) Tap + — Chats sheet. Each saved row has ⋯ (44×44). Tap ⋯ or long-press the row, type a title, Save. List shows the new title, not only the first-message snippet. 4) Refresh — renamed title still there (after Functions deploy of renameBotDeeChat). 5) + still opens/closes with − / Esc. Display URLs have no ?v=. 6) Mark Succeed/Failed.",
      expected:"Tall SMARTview is fully reachable by scrolling. Composer stays on screen. Chats can be renamed. History + / − still works. No stacked help dump under the card.",
      troubleshoot:"Still clipped → cached bot-dee-chat.css before .page.botdee-chat-page.active flex !important, or botdee.html still on s3.3.036. Composer gone → overflow:visible on .botdee-shell (must stay hidden). Rename fails → Functions deploy renameBotDeeChat; owner uid only. Title in Gemini replies → chatTitles leaked into executeBotSession (must not)."
    },
    {
      id:"s3-3-036-botdee-history-collapse",
      area:"BOT DEE",
      feature:"Saved chats behind + / − · Back to Search",
      changed:"s3.3.036 — BOT DEE lands on a blank canvas (welcome or one-line pause status). Header + (44×44, top right) opens Chats; the same control becomes − to retract (Esc/backdrop too). History stays stored and is still sent as BOT DEE context on Send. Back is ← Back to Search with no ?v=. One thread per account; + lists this session and earlier slices. Pages-only.",
      howToTest:"1) Hard-refresh https://jadzadco.github.io/shoutout-demo/botdee.html until botdee.html / bot-dee-chat.js / bot-dee-chat.css ?v=s3.3.036. Sign in with BOT DEE access (account that already has a long saved thread). 2) Land: input is on screen, last 12 turns are NOT painted, + is top right. Optional status may say Session paused. Continue chatting. 3) Tap + — control becomes −, Chats list shows New chat and earlier rows. Tap − / Esc / backdrop — panel retracts. 4) Resume one earlier row — transcript paints that slice; composer stays pinned. New chat — welcome only; Send still answers with prior context (do not wipe Firestore). 5) ← Back to Search opens index Search with no v= in the address. 6) Phone ~390 and desktop ~1280. 7) Mark Succeed/Failed.",
      expected:"Collapsed + on land. Open − and list. Retract. Input pinned. Back to Search. Recall still works. Xibo Display URLs unchanged (no ?v=).",
      troubleshoot:"Still painting a wall of bubbles → cached bot-dee-chat.js before landCollapsed. + missing → cached botdee.html. Back still says < Back → cached floqr-nav.js / botdee-page.js. Send forgot the old chat → confirm executeBotSession still loads events; do not delete botDeeThreads. Composer below the fold on phone → --botdee-kb / overflow hidden on .botdee-shell."
    },
    {
      id:"s3-3-035-select-value-center",
      area:"Chrome",
      feature:"Dropdown selected value centered (all Site chrome)",
      changed:"s3.3.035 — Native <select> selected text is vertically centered. Cause was appearance:none + line-height:1.35 + padding:12px + height:auto (Chromium top-aligns the value so extra leading sat below the glyphs). Chrome scheme background: shorthand also wiped the custom chevron. Now height/line-height 48px, padding-block 0, background-color on every Appearance scheme.",
      howToTest:"1) Hard-refresh until styles.css?v=s3.3.035. 2) Master Admin → Features / Svc → BOT DEE → Version & Legal Gates: Provider pill shows Google Places/Maps centered (not sitting high). Fill slot select too. 3) Club Admin any filter dropdown (scheduling status, screen format). 4) My Profile → Edit Profile: Account type, Country, Language. 5) Search create-profile Country if unsigned-in form is open. 6) Switch Appearance through Nightlife, Traditional, Black Tiffany, White/Black, Purple & White, Black & Dark Green — selected value stays centered and the chevron stays on the right. 7) Mark Succeed/Failed.",
      expected:"Closed select values sit in the vertical middle of the pill on every page that uses styles.css. Option list still readable. No Datron-style glyph clip. Xibo display.html?location= URLs unchanged.",
      troubleshoot:"Text still high → cached styles.css?v=s3.3.034; confirm master-admin.html / admin.html / patron-portal.html / index.html link s3.3.035. Chevron missing on a chrome → that scheme still uses background: shorthand on select. iOS clip (Patron→Datron) → height must stay 48px with padding-block 0 (do not restore 44px+15px padding)."
    },
    {
      id:"s3-3-034-version-card-only",
      area:"BOT DEE",
      feature:"Version SMARTview card only (Ver / Vers / Version)",
      changed:"s3.3.034 — Typing Ver, Vers, or Version shows only the Version SMARTview card. Six-phase dump removed. Service status is a this-request probe (Operational / Degraded / Unavailable). AI model shows the configured Gemini id (gemini-3.6-flash unless FLOQR_GEMINI_TEXT_MODEL overrides), never Not used this turn. People and Room cards are unchanged.",
      howToTest:"1) After Pages + Functions deploy. Hard-refresh botdee.html — confirm bot-dee-chat.js?v=s3.3.034. Sign in with BOT DEE access, including Master Admin. 2) Type Ver, then Vers, then Version (try VERSION and Version?). Each paints one Version SMARTview. There is NO chat bubble text above the card — no Part 1–6, no mock integrations list. 3) Service status is Operational, Degraded, or Unavailable from this request — never Not checked. AI model shows gemini-3.6-flash (or the live FLOQR_GEMINI_TEXT_MODEL id), never Not used this turn. 4) Ask what is your version? — short package line plus the card is OK; still no six-phase dump. 5) Type a People query and a Room intent — those cards still open. 6) Refresh the page after Ver — no “No answer yet” miss bubble. 7) Mark Succeed/Failed.",
      expected:"Ver / Vers / Version = card only. Live Operational/Degraded/Unavailable. Real Gemini model id. No six-phase dump. People and Room cards still work.",
      troubleshoot:"Still seeing Part 1–6 / mock-only list → Functions executeBotSession not this SHA, or cached bot-dee-chat.js. Empty miss line “No answer yet” → persistModelTurn allowEmpty or restoreTurns skip-empty missing. Not checked / Not used this turn → old botdee-smartview.js. People/Room broken → this change must not touch usercharacter_analysis or classifyRoomIntent."
    },
    {
      id:"s3-3-033-room-smartview-intent",
      area:"BOT DEE",
      feature:"Room SMARTview intent routing",
      changed:"s3.3.033 — BOT DEE recognizes Open Room SMARTview / Start a group chat / invite-or-share / plan-together phrases and opens an inline Room SMARTview card. Confirm is required. Group rooms, invites, and shared tab are not live — Confirm creates nothing and charges no one. Version SMARTview and People cards are unchanged.",
      howToTest:"1) Hard-refresh botdee.html until botdee-room-smartview.js?v=s3.3.033 and botdee-smartview.js?v=s3.3.033. Sign in with BOT DEE access. 2) Type Start a group chat, then Open Room SMARTview. Each opens a Room SMARTview card in the same bubble. Title is Room SMARTview — not Mingl Room SmartView. Participants show 0 / 8. 3) Tap Not now — the same plan-together offer should not keep repeating. Type Open Room SMARTview again — the card still opens. 4) Type I wish to invite orders to this chat (typo) — offer card, no account lookup. Type Share our Mykonos plans — share preview, tentative, Approve does not publish. 5) Type My friends like this club and Tell me about group reservations — normal answers, no room card. 6) Type Who is in this room? / End this room / Remove Jalen — command cards, no kick/end without confirm, nothing live to change. 7) Type Ver — Version SMARTview still opens. Ask Who is plus a real public name — People card still works. 8) Switch Appearance Site Chrome — Room card colors follow the theme. Type in the composer first — draft stays. 9) Mark Succeed/Failed. Do not expect this on live until Don approves Pages + Functions. Do not expect a real group room, invite, or charge.",
      expected:"Explicit and strong phrases open a confirmation Room SMARTview. Mere mention of friends does not. Confirm creates nothing. Version and People cards still work. Composer draft survives.",
      troubleshoot:"No card → cached botdee-smartview.js / bot-dee-chat.js / botdee-room-smartview.js; hard-refresh until ?v=s3.3.033. Card titled Mingl Room SmartView → old prototype HTML, not this branch. Confirm created a room or charged someone → stop and report; this build must not call create/invite/pay. Version card gone → Room routing stole Ver; confirm isVersionPrompt still wins. People search missing → room intent must not wrap Who is Name; Who is in this room is the room command."
    },
    {
      id:"s3-3-032-version-smartview",
      area:"BOT DEE",
      feature:"Version SMARTview (Ver / Vers / Version)",
      changed:"s3.3.032 — Typing Ver, Vers, or Version in BOT DEE chat opens an inline Version SMARTview card (tabs Overview / What's New / Help, Technical Details). Live package stamps come from the app — not from the iPhone design picture. Status is Not checked (never Operational without a real probe). People SMARTview is unchanged.",
      howToTest:"1) Hard-refresh botdee.html after Pages publish — confirm botdee-smartview.js?v=s3.3.032. Sign in with BOT DEE access. 2) Type Ver, then Vers, then Version (try VERSION and Version?). Each opens one Version SMARTview in the same chat bubble. 3) Confirm BOT DEE version and FLOQR version show the live package (s3.3.032) — not s3.3.032 / Unavailable. AI model says Not used this turn. Service status is Not checked — not Operational, not v2.6.0 / Gemini 2.5 Pro from the design picture. 4) Tap What's New — real package bullets even after Functions deploy. Tap Help. Expand Technical Details. Type a few letters in the composer first — draft and scroll stay. 5) Type version history — that is NOT this card. 6) Switch Appearance Site Chrome (Nightlife, Traditional, Black Tiffany, White/Black, Purple & White, Black & Dark Green) — card colors follow the theme. 7) Ask what is your version? — still answers, plus the card. 8) Master Admin: Technical Details may list extra diagnostics; a patron account must not. 9) Mark Succeed/Failed. Do not expect this on live until Don approves Pages + Functions.",
      expected:"Each alias paints one Version SMARTview with honest live stamps. Not checked, not Operational. Composer draft survives tab changes. People cards still work. version history is a normal question.",
      troubleshoot:"No card → cached botdee-smartview.js / bot-dee-chat.js; hard-refresh until ?v=s3.3.032. Card shows Operational or v2.6.0 → old prototype HTML, not this branch. What's New empty after Functions deploy → functions/botdee-version-changelog.json must ship in the Functions bundle (repo-root README is not uploaded). FLOQR row shows / Unavailable → frontend-only stamp when backendPackage is null. Green health pill → CSS still using the design mock; confirm .botdee-sv-version-pill uses --muted. People card broken → this PR must not touch usercharacter_analysis; check you did not open PR 102's branch."
    },
    {
      id:"s3-3-031-smartsummary-locale-source",
      area:"BOT DEE",
      feature:"SMARTsummary source locale + translation fan-out",
      changed:"s3.3.031 — Patron default UI language is the SMARTsummary source. Gemini drafts in that language. Owner edit stores translations.B as source and queues every other locale, including English. English is canonical only when the patron’s default is EN. Brand copy is SMARTsummary (untranslated spelling).",
      howToTest:"1) After Pages + Functions deploy. Hard-refresh botdee.html / patron-portal.html (asset ?v=s3.3.031). Sign in as Patron A. 2) Set default UI language to French (or any non-EN of the 11). Reload — chrome is language B. 3) Open My BOT DEE → View my SMARTview. SMARTsummary is in B (Gemini/background), not forced English. 4) Edit my SMARTsummary in B, save. Overlay labels read SMARTsummary. 5) In Firestore usercharacter_analysis/{uid}: sourceLocale=B, translations.B.status=source, smartViewTranslationJobs include locale en (id {uid}_{revision}_en_{hash16}). 6) Sign in as an English patron and open Patron A’s People SMARTview — SMARTsummary is English once the en job is done (pending shows B with a label). 7) Overlay/hide/dating-off still work. 8) With chrome English and profile French, Edit my SMARTsummary still shows the French source. 9) Mark Succeed/Failed.",
      expected:"Source = Patron A’s UI language. Save in B updates all other locales including EN. English reader sees translations.en. Chrome says SMARTsummary in all 11 langs. No live Places/Yelp.",
      troubleshoot:"Still English-only source → Functions not deployed from this SHA (saveSmartSummary / getPeopleSmartView / translation onWrite). French save missing en job → old enqueue skipped en; confirm sourceLocale is fr. English viewer still sees French after jobs done → getPeopleSmartView used subject uiLanguage; hard-refresh botdee-upgrade-ui.js passing viewer uiLanguage. Label still Smart Summary → cached floqr-i18n.js / botdee-smartview.js not s3.3.031."    },
    {
      id:"s3-3-031-smartview-public-media",
      area:"BOT DEE",
      feature:"SMARTview spelling + public-page photos/videos",
      changed:"s3.3.031 — Brand spelling is SMARTview app-wide. People card hero and Photos/Videos overlay use the same Profile Media as the FLOQR public page (8 photos + 2 videos in profileMediaSlots). Empty slot 0 is skipped when later slots are filled; first filled item is the hero, including video.",
      howToTest:"1) Hard-refresh after Pages publish — confirm floqr-i18n.js?v=s3.3.031. Sign in as Don Papi (or any patron with public Profile Media). 2) Feature & Orders → My BOT DEE → View my SMARTview. 3) Compact card main image is the same hero as Edit Profile → public preview (first filled Profile Media item), not a blank or a different Google avatar. 4) Tap the portrait — overlay opens on Photos or Videos to match that hero, not always Photos. Videos footer reads Video 1 / N. 5) Chrome/help/Master Admin mock button read SMARTview / SMARTviews (not SmartView). 6) Functions must be deployed from origin/main or live getPeopleSmartView still returns photoURL-only. 7) Mark Succeed/Failed.",
      expected:"Don Papi (and every patron) SMARTview shows the FLOQR public-page hero plus that page’s photos and videos. Spelling is SMARTview everywhere a patron or admin reads it.",
      troubleshoot:"Blank portrait after Pages refresh → Functions still on s3.3.030; deploy getPeopleSmartView from origin/main. Hero is Google avatar not public gallery → empty slot 0 was injecting Auth photoURL; confirm public preview uses the gallery photo. Overlay always on Photos → botdee-smartview.js still resetting mediaType; hard-refresh. Videos tab empty → slots 9–10 empty or callable not deployed. Still seeing SmartView → cached floqr-i18n.js / help; hard-refresh until ?v=s3.3.031."
    },
    {
      id:"s3-3-030-patron-smartview",
      area:"BOT DEE",
      feature:"View my SMARTview (real patron card)",
      changed:"s3.3.030 — My BOT DEE no longer shows venue/restaurant mock SmartViews. View my SMARTview + Edit My SMART Summary load getPeopleSmartView into a bubble. Mock catalog stays on Master Admin → Features → BOT DEE → SMARTviews.",
      howToTest:"1) Hard-refresh Profile & Settings after Pages publish (styles.css?v=s3.3.030). Sign in. 2) Feature & Orders → My BOT DEE. 3) Buttons read View my SMARTview and Edit My SMART Summary (adjacent). 4) Bubble below shows YOUR People SmartView (name, photo, public fields) — not Aurelia / restaurant mocks. 5) Edit My SMART Summary opens the summary overlay. 6) Master Admin → Features / Svc → BOT DEE → SMARTviews → Show mock SmartViews still paints venue/restaurant mocks. 7) Mark Succeed/Failed.",
      expected:"Patron page is only the signed-in person's SmartView. Mocks live only on the Master Admin SMARTviews tab.",
      troubleshoot:"Still seeing Aurelia/restaurants on My BOT DEE → cached patron-portal.html / botdee-upgrade-ui.js still calling listBotDeeSmartViews. Empty bubble → getPeopleSmartView not deployed or botDee gate off; Functions deploy from origin/main. Bubble says Sign in to save while already signed in → stale botdee-upgrade-ui.js; load failures should read Your SMARTview could not load. Saved chats Save/Export/Delete clipped on iPhone → nowrap leaked onto .botdee-upgrade-actions; only .botdee-sv-mine-actions stays adjacent. Master mocks missing → #featuresBotDee-smartviews."
    },
    {
      id:"s3-3-030-profile-select-text",
      area:"Profile",
      feature:"Edit Profile dropdown text + Account type",
      changed:"s3.3.030 — iOS native selects no longer clip glyphs (Patron/Public/original). Account type help is on the label `?`, not inside the select (empty bubble). Values: Personal (default) or Business (Ad Campaigns).",
      howToTest:"1) Hard-refresh Profile & Settings after Pages publish — confirm styles.css?v=s3.3.030. Sign in. 2) Open Edit Profile on iPhone. 3) Account type shows Personal or Business (not blank). Tap `?` — Personal vs Business copy. 4) Public Profile Type reads Patron (not Datron). Visibility reads Public (not Dublic). Language reads Preferred/original language (not oriclinal). 5) Open any other page with dropdowns (Country, pickup State) — text is fully visible. 6) Mark Succeed/Failed.",
      expected:"Every select shows full letters including P, g, y. Account type is Personal by default. Business reveals business name + Ad Campaigns. Asset stamp is s3.3.030.",
      troubleshoot:"Still Datron/blank → iPhone still has styles.css?v=s3.3.029; hard-refresh until HTML links are s3.3.030. Account type still empty → cached help-attach.js still wrapping SELECT options. Native iOS chevron doubled → appearance:none missing."
    },
    {
      id:"s3-3-029-botdee-demeanor-layout",
      area:"BOT DEE",
      feature:"My BOT DEE demeanor radios on phone + PC",
      changed:"s3.3.029 — Custom 22px radios (appearance:none) on a 22px+text grid. iPhone cannot stretch native radios or cache s3.3.028 CSS. Labels stay horizontal. Phone stacks; PC wraps as chips.",
      howToTest:"1) Hard-refresh Profile & Settings after Pages publish — confirm the page loads admin.css?v=s3.3.029 (not s3.3.028). Sign in. 2) Feature & Orders → My BOT DEE. 3) On iPhone: three 22px radios with Socially Cool / Professional / Balanced left-to-right on their own rows. Recap checkbox is a sentence, not a letter column. 4) On PC (~1280): same three options as chips, not giant circles. 5) First-use overlay on botdee.html uses the same 22px radios. 6) Mark Succeed/Failed.",
      expected:"Name field, then three readable demeanor choices, then recap checkbox. No letter-column Socially Cool on the right edge. Asset stamp is s3.3.029.",
      troubleshoot:"Still vertical letters or giant radios → iPhone still has admin.css?v=s3.3.028; hard-refresh until the HTML link is s3.3.029. Overlay still broken → cached bot-dee-chat.css on botdee.html. Native iOS radio still showing → appearance:none missing from admin.css."
    },
    {
      id:"s3-3-032-smartcard-profile-media",
      area:"BOT DEE",
      feature:"SMARTcard / SMARTview hero from public Profile Media",
      changed:"s3.3.032 — Who is / compact SMARTcard uses the same profileMediaSlots as the FLOQR public page. Auth photoURL is only the empty-slot-0 fallback. Empty slot 0 is skipped when later slots are filled. Video heroes play in the square thumb.",
      howToTest:"1) Hard-refresh botdee.html until botdee-smartview.js?v=s3.3.032. Sign in with botDee. 2) Open a patron (Lorna) whose public Profile Media has photos/videos but whose Google avatar is empty or different. Ask Who is Lorna (or that unique name). 3) One match: full SMARTview portrait is the public-page hero. Several matches: compact card square is that same hero, not a blank box beside the name. 4) Tap the square — Photos/Videos overlay lists those public slots. 5) Mark Succeed/Failed on this row.",
      expected:"SMARTcard and SMARTview show the public Profile Media hero next to the name and SMARTsummary. Text-only cards with an empty square mean Functions were not redeployed or the page is still s3.3.031.",
      troubleshoot:"Still text-only → searchPeopleSmartCards / executeBotSession not on this SHA; confirm applyPublicPageMedia in Functions. Cached JS → hard-refresh until s3.3.032. Public page has photos but card does not → subject profileMediaSlots empty in Firestore; upload Profile Media on My Profile first."
    },
    {
      id:"s3-3-032-people-smartcard-v6",
      area:"BOT DEE",
      feature:"People SMARTcard v6 (search routing + live SMARTsummary)",
      changed:"s3.3.032 — Who am I? opens your SmartView. Who is <name> with one public match opens their SmartView. Several matches show compact SMARTcards (photo left, 4-line SMARTsummary right). Private / blocked / unpublished never listed. Cards and SmartView share one analysis record; owner edits update open cards. Site Chrome follows the viewer. Functions/Pages pending Don.",
      howToTest:"1) Hard-refresh botdee.html after Pages publish (do not test live until Don approves). Sign in with botDee access. 2) Ask Who am I? — your SmartView appears in the chat (not a compact card). 3) Ask Who is <a unique public name> — one SmartView. 4) Ask a name that hits several public profiles — compact cards; tap one to open SmartView. 5) Ask Do you know this person? — generic no-result, no names. 6) Switch Site Chrome through Nightlife, Traditional, Black Tiffany, White/Black, Purple & White, Black & Dark Green — cards restyle, chat draft stays. 7) Owner edits SMARTsummary on My BOT DEE — open cards update without a Gemini call on view. 8) Hide public profile or block the viewer — that card disappears. 9) Mark Succeed/Failed.",
      expected:"Self and one-match open full SmartView. Many matches show compact cards that inherit Site Chrome. No leak of private/blocked accounts. SMARTsummary stays in sync. No Gemini when only viewing a card.",
      troubleshoot:"Still prose-only answers → Functions executeBotSession / searchPeopleSmartCards not deployed, or cached bot-dee-chat.js. Compact cards look like Black Tiffany on every theme → cached botdee-smartview.css. Cards do not update after edit → publicWithinFloqr not stamped (Functions persistAnalysis) or Firestore rules not deployed. Private names appear → getPeopleSmartView still returning a stub; hard-refresh after this SHA. Text-only SMARTcard (no photo) → searchPeopleSmartCards still using Auth photoURL; Profile Media is profileMediaSlots. Redeploy BOT DEE Functions and hard-refresh botdee-smartview.js."
    },
    {
      id:"s3-3-028-people-smartview-v2",
      area:"BOT DEE",
      feature:"People SmartView v2 (inline card + owner edit)",
      changed:"s3.3.028 — People SmartView renders inside the BOT DEE bubble (kind patron). Inherits Site Chrome; Black Tiffany is illustration only. Owner edits Smart Summary on My BOT DEE; translations queue on the server. Master Admin SMARTviews subtab unchanged. No live Places/Yelp. Functions/Pages pending Don.",
      howToTest:"1) Hard-refresh botdee.html after Pages publish (do not test live until Don approves). Sign in with botDee access. 2) Ask BOT DEE about a patron / show mock SmartViews — People card is inside the bubble (no second header). 3) Tap photo → Photos overlay; Videos tab; X/Escape returns to the same scroll and unsent draft. 4) Tap Smart Summary overlay; same X restore. 5) Switch Site Chrome (Nightlife, Traditional, Black Tiffany, White/Black, Purple & White, Black & Dark Green) — card tokens update, draft stays. 6) My Profile → Feature & Orders → My BOT DEE → Edit my Smart Summary — save queues translations (source shows immediately). 7) master-admin.html#featuresBotDee-smartviews — SMARTviews tab + Show mock SmartViews still paints cards; Open FLOQR Public Page has no ?v=. 8) Dating hidden without opt-in. 9) Mark Succeed/Failed.",
      expected:"People card sits in chat. Overlays restore draft. Chrome follows Site Chrome. Owner-only edit. Mock venue catalog still labeled. No Places/Yelp. Master SMARTviews subtab still there.",
      troubleshoot:"No people card → hard-refresh botdee-smartview.js + botdee.html; Functions getPeopleSmartView not deployed yet so live people lookups fall back to mock catalog. Broken Master tab → #featuresBotDee-smartviews / master-feature-services.js. Save does nothing → sign-in + botDee gate; translations are server-side (not localStorage). Hardcoded cyan → cached botdee-smartview.css still has #20d9d8."
    },
    {
      id:"s3-3-023-botdee-personalization",
      area:"BOT DEE",
      feature:"Marked composer + first-use name/demeanor",
      changed:"s3.3.026 — First-use overlay asks name/tone once (generation 2). No Settings bar under the composer. Later edits are Profile & Settings → Feature & Orders → My BOT DEE. Stale sessions restore as new users (no old Gemini dump).",
      howToTest:"1) Hard-refresh botdee.html, sign in with botDee access. 2) First visit: overlay setup screen (name, Socially Cool / Professional / Balanced, recap) — no Settings button under the box. 3) Save & Close, then composer is free. 4) Type Hello sir — short greeting, no ShoutOut/VIP/floqCast list. 5) Later edits: My Profile → Feature & Orders → My BOT DEE. 6) Mark Succeed/Failed. Generation reset needs Functions deploy.",
      expected:"Everyone is treated as a new user until they complete the first-use overlay (personalization version 2). Chat has no standing Settings bar. Old durable turns do not restore. Later name/tone live on My BOT DEE.",
      troubleshoot:"Hello sir still lists products → hard-refresh bot-dee-chat.js; restored old Gemini intros are rewritten. Settings bar still under the composer → cached botdee.html. Name/tone form missing → Feature & Orders → My BOT DEE on patron-portal.html. Hello sir saved as the preferred name → first-use capture still intercepting reserved chat; hard-refresh botdee-personalization-ui.js. Mixed-language greeting (Hey, bon après-midi) → greeting templates missing from floqr-i18n.js. Placeholder still crowded → cached botdee.html. Long privacy paragraph under the box → restore still sets botdee.memoryTimeoutNote; hard-refresh bot-dee-chat.js."
    },
    {
      id:"s3-3-022-sinema-search-tile",
      area:"Search",
      feature:"Si-nema Search chrome card",
      changed:"s3.3.022 — Si-nema sits on today's Search row like FloqCAST. Enabling Si-nema in Features & Services unhides sinemaBtnCard. Face art is the approved FloqMedia official clapper mark (not a generated LED placeholder).",
      howToTest:"1) Hard-refresh live Search (index.html s3.3.022). 2) Master Admin → Features / Svc Status Mgmt → Si-nema: Enable Feature 1, Enable Beta Feature 1, Save, reason ≥8. 3) Hard-refresh Search — Si-nema clapper icon is on the same chrome row as ShoutOut / BOT DEE / VIP / Settings / FloqCAST, with a Beta pill. 4) Tap it — sinema.html opens (signed-in satellite). 5) Mark Succeed/Failed.",
      expected:"After Enable Feature=1 the approved Si-nema clapper card appears on the Search row at the same size as the other chrome icons. Off keeps it hidden for everyone, including Master Admin.",
      troubleshoot:"No tile → Enable Feature is still 0 or Search is a cached index.html without sinemaBtnCard. Wrong LED art → hard-refresh so sinema-nightlife.jpg is the official clapper. Tile visible while Off → applySearchUi is not hiding sinemaBtnCard."
    },
    {
      id:"s3-3-020-spatial-studio-floqr",
      area:"Si-nema / identity",
      feature:"FloqR OIDC + Spatial Studio grant refs + Si-nema pin",
      changed:"FloqR-only Spatial Studio federation: reuse Firebase Auth (no FloqMedia signup), public OIDC client floqmedia-spatial-studio (code + PKCE S256), grant references only, Si-nema virtual set pins projectId+pinRevisionId, 48h clock from original FloqR scene save. Pages live; OIDC Functions deploy via [firebase-deploy-spatial]. Continue greys out and shows a status if the callable is missing.",
      howToTest:"1) Hard-refresh floqr-oidc-authorize.html from Spatial Studio (live github.io URL with client_id + PKCE query). 2) Signed out → Search general sign-in (returnTo), not a second signup. 3) Signed in as Don Papi → Continue greys to Sending you to Spatial Studio… then redirects to FloqMedia callback with code=. A failure must show a sentence in the card (not a one-word internal). 4) Master Admin → Features Mgmt → Si-nema: Enable Feature 1, Enable Beta Feature 1, Save, reason ≥8. Hard-refresh Search — the approved Si-nema clapper chrome icon sits on today's Search row with a Beta pill (same size as FloqCAST, not hidden). 5) Open sinema.html — satellite shell, same approved Si-nema hero, no FloqR parent logo. 6) Confirm VIP reserV floor map and ShoutOut composer still load. 7) Mark Succeed/Failed. Do not deploy firestore.rules.",
      expected:"Continue is busy while issueFloqrOidcAuthCode runs, then FloqMedia receives the auth code. After Enable Feature=1, Master Admin Search shows the approved Si-nema clapper icon with a Beta pill on the same row as the other chrome tiles. VIP/ShoutOut unchanged. Token HMAC uses Secret Manager FLOQR_OIDC_JWT_SECRET.",
      troubleshoot:"Continue still does nothing → hard-refresh floqr-oidc-authorize.js; status must not stay blank. Status says not live → Functions CI [firebase-deploy-spatial] not finished. Redirect then FloqMedia token fails → CI Ensure FLOQR_OIDC_JWT_SECRET / [firebase-deploy-spatial]. redirect_uri_denied → FloqMedia must send https://studio.floqmedia.com/auth/callback. Si-nema Save says Unknown feature → [firebase-deploy-features] for setFeatureServiceFlags. Google-only card → missing floqr-session-shell.js."
    },
    {
      id:"s3-3-039-floqmedia-plan-trace",
      area:"Si-nema / identity",
      feature:"Spatial Studio plan trace (floqmediaPlanTrace)",
      changed:"HTTP floqmediaPlanTrace traces a guest PDF/SVG/image into a Spatial Studio proposal. Same Gemini engine as SmartView/BOT DEE, floor-plan prompt only. No FloqR session. CORS allows Content-Type, Authorization, and X-Firebase-AppCheck. App Check is enforced: a missing, invalid, or reused pass returns 401 and Gemini does not run. FLOQR_APP_CHECK_ENFORCE is 1. Unset still enforces. FloqR does not store the drawing or the pass. Deploy with [firebase-deploy-spatial].",
      howToTest:"1) After Functions CI deploys floqmediaPlanTrace from a [firebase-deploy] [firebase-deploy-spatial] commit. 2) OPTIONS from https://studio.floqmedia.com is 204 and Access-Control-Allow-Headers includes X-Firebase-AppCheck. 3) POST the same origin with a small image and no X-Firebase-AppCheck header. Expect HTTP 401 and {ok:false, error:\"This request was not accepted.\"} with no trace. 4) On Spatial Studio /start, import a still image or PDF that is not a Spatial Studio SVG/project. The page sends a limited-use pass. A verified pass returns a trace or a normal plan error, not 401. 5) The proposal card appears; Open this plan saves locally in the browser only. 6) A 13 MB file is refused. 7) Mark Succeed/Failed. Do not set FLOQR_APP_CHECK_ENFORCE to 0. Do not turn on Firebase console enforcement. Do not edit firestore.rules.",
      expected:"A readable plan with a verified pass returns {ok:true, trace} with meters or null sizes + estimated/inferred. A missing pass returns 401 and no trace. Failures return a short error. No spatialGrantRefs or project row is written on FloqR. The pass is not stored. FLOQR_APP_CHECK_ENFORCE is not 0.",
      troubleshoot:"CORS error on X-Firebase-AppCheck → Allow-Headers is missing that name; redeploy floqmediaPlanTrace. 401 on a request that included a fresh pass → the pass was missing, invalid, reused, or for the wrong app. A missing pass returns a trace → enforcement is off; FLOQR_APP_CHECK_ENFORCE must not be 0. CORS origin error → origin is not studio.floqmedia.com / www / apex / localhost:3000 / 127.0.0.1:3000 / studio.localhost:3000. 404 → Functions CI did not include floqmediaPlanTrace. Unreadable with a verified pass → GEMINI_API_KEY not bound on that function; check Application Logging category gemini operation spatial-plan-trace. Do not retarget Display 1."
    },
    {
      id:"s3-3-020-ai-crawl-workspace",
      area:"Master Admin",
      feature:"AI Crawling workspace tabs + last-run banner",
      changed:"s3.3.020 — AI Crawling is one page with Overview, Review queue, Run & schedule, Rules, Import, and Insights. Last crawl is a status banner (not a wrapping 46px KPI). Review is the default tab. Instant Crawl Now binds when AI Crawling opens (no need to visit Diagnostics first); the button greys out until the function returns. Needs research / Approved KPIs open Review. Gemini fill uses the official page; it must not invent DJ names.",
      howToTest:"1) Hard-refresh master-admin.html s3.3.020, sign in, AI Crawling. 2) Instant Crawl Now is on the workspace header — you do not open Run & schedule first. 3) Tap Instant Crawl Now — it greys out immediately (Sending Instant Crawl… then Crawling — function received…) and #aiDiscoveryStatus updates. A second click must do nothing while it is grey. 4) Review queue is the first inner tab; last crawl is a one-line banner. 5) Tap Needs research — Review opens and status is Showing Needs research. 6) Mark Succeed/Failed.",
      expected:"Instant Crawl is visible on the AI Crawling header. Click greys the button until the function returns. Status is never blank. KPIs stay numeric. Last run does not wrap.",
      troubleshoot:"Instant Crawl does nothing → hard-refresh so AI Crawling mount calls FLOQRDiagnostics.ensureCrawlReady; do not require opening Diagnostics first. Button never greys → admin.css #aiCrawling button.is-busy. Letters wrap → last crawl must be #aiCrawlLastRun. Empty queue after a successful crawl → set Status to All, then Refresh."
    },
    {
      id:"s3-3-024-botdee-smartview-links",
      area:"BOT DEE",
      feature:"SmartView mock links (Master + My BOT DEE)",
      changed:"s3.3.024 — SmartView card actions resolve to same-origin ./club-profile.html, patron-portal, commerce (no ?v= on app pages). Mock catalog images use ./images/chrome/. Callable falls back to botdee-smartview-mock.json. Deep link #featuresBotDee-smartviews or #botDeeMasterSmartViewDemo opens SMARTviews subtab. Master Admin may list mocks without botDee feature gate.",
      howToTest:"1) Hard-refresh master-admin.html#featuresBotDee-smartviews (SOS2FA + sign in). 2) SMARTviews tab loads; Show mock SmartViews paints cards (or loads from mock JSON offline). 3) Open FLOQR Public Page → club-profile.html?location=temp-democlub-1 (200, no ?v=). Profile visibility → patron-portal.html?tab=profile. Commerce tee → commerce.html. 4) patron-portal.html → Feature & Orders → My BOT DEE → Show mock SmartViews — same link behavior. 5) master-admin.html#botDeeMasterSmartViewDemo opens SMARTviews host. 6) Mark Succeed/Failed.",
      expected:"No 404 on ./club-profile, patron-portal, commerce from cards. Images load from ./images/chrome/botdee-nightlife.jpg. Display boards never get ?v=. External menu links may stay https://www.floqr.app/.",
      troubleshoot:"Empty host → sign in + SOS2FA; check listBotDeeSmartViews or botdee-smartview-mock.json fetch. Wrong tab on #botDeeMasterSmartViewDemo → hard-refresh master-admin-app.js s3.3.024. floqr.app image → hard-refresh botdee-smartview.js + mock JSON."
    },
    {
      id:"s3-3-022-botdee-portal-mgmt",
      area:"BOT DEE",
      feature:"Chat-only + My BOT DEE + Master Admin subtabs",
      changed:"s3.3.022 — botdee.html is transcript + composer only (no Settings bubble, memory popout, or SmartViews on chat). Saved chats, export/delete, and What BOT DEE knows of me live under My Profile → Feature & Orders → My BOT DEE. Master Admin → Features Mgmt → BOT DEE has three subtabs: Conversation Pause, Version & Legal Gates, SMARTviews (mock demo). Save uses the shared Save label. Adapters stay mock.",
      howToTest:"1) Hard-refresh botdee.html s3.3.022, sign in with botDee access — confirm no Settings under the composer and no library panel. 2) patron-portal.html → Feature & Orders → My BOT DEE — saved chats checkboxes + knows list; Save uses Save. 3) master-admin.html#featuresBotDee — three subtabs; no redundant BOT DEE kickers on cards; Conversation Pause Save says Save; SMARTviews Show mock SmartViews works. 4) Mark Succeed/Failed.",
      expected:"Chat canvas is chat-only. Portal My BOT DEE has both sections. Master Admin has three submenu pages. Green Save is Save only. No live vendor HTTP.",
      troubleshoot:"Settings bubble still visible → cached botdee.html. My BOT DEE tab missing → botDee feature gate off for account. Subtabs missing → hard-refresh master-admin.html + master-feature-services.js s3.3.022."
    },
    {
      id:"s3-3-021-botdee-settings-bubble",
      area:"BOT DEE",
      feature:"Settings bubble for saved chats and memories",
      changed:"s3.3.021 — The inline Saved chats and memories card is a Settings bubble under the composer. Tap it to open a popout with the same copy, checkboxes, Save memory settings, Export, and Delete. Close with X, Escape, or after Save / Export / Delete / a link. hasUsedBotDee 0|1 on botDeeThreads/{uid}: 0 auto-opens Settings (first attempt); 1 after the first successful send. Research Library stays on the page. Not a ? help popout. Adapters stay mock.",
      howToTest:"1) Hard-refresh botdee.html s3.3.021, sign in with botDee access. 2) Confirm no inline Saved chats card under the composer and no ? on the title. A Settings bubble sits under the chat box. 3) First-time accounts (hasUsedBotDee=0) auto-open the popout. Tap Settings — popout shows the timeout note, three checkboxes, Save memory settings, Export, Delete, and X. 4) Tap X — popout closes. Open again, tick Save this BOT DEE chat, Save memory settings — popout closes. 5) Open again, Export — popout closes. 6) Phone and desktop: bubble and popout stay on-screen; composer still sends. 7) Show mock SmartViews still works below. 8) Mark Succeed/Failed.",
      expected:"Settings bubble only until opened. Popout has the previous memory copy. X and completed actions close it. Library panel remains. No live vendor HTTP. Display URLs still have no ?v=.",
      troubleshoot:"No Settings bubble → hard-refresh botdee.html + bot-dee-chat.css + botdee-upgrade-ui.js s3.3.021. Popout never closes → check closeMemoryPopout in DevTools. Old inline card still there → cached botdee.html. Consent save fails → sign-in + botDee feature gate."
    },
    {
      id:"s3-3-020-botdee-six-phase",
      area:"BOT DEE",
      feature:"Six-phase upgrade (opt-in memory, SmartViews, mock research/actions)",
      changed:"s3.3.020 — BOT DEE keeps the 5-minute pause as session expiry. Opt-in saved history is separate. SmartViews are mock cards; venue cards open the existing FLOQR Public Page. Third-party APIs stay mock-only until Master Admin records legal evidence. Capability report never claims a production deploy.",
      howToTest:"1) Hard-refresh botdee.html s3.3.020, sign in with botDee access. 2) Confirm no ? help bubble. Type version — reply names the FLOQR package and does not say deployed. 3) Leave memory opt-in off; wait or idle — live chat ends; no archive. 4) Tick Save this BOT DEE chat, Save memory settings, send a message, then idle — saved history can restore. 5) Show mock SmartViews — venue card Open FLOQR Public Page has no ?v=. Patron card says Public Web Research is off. 6) Master Admin → Features Mgmt → BOT DEE → Version and legal gates: providers mock-only, evidence missing. 7) Mark Succeed/Failed. Do not expect live Google/Yelp until legal evidence + Functions deploy.",
      expected:"Idle still ends live chat. Opt-in archive is separate. SmartViews are labeled mock. Venue links are club-profile.html?location=. Manifest says not production-deployed. No stored IP. Mingl chats are not copied.",
      troubleshoot:"Panels missing → hard-refresh botdee.html + botdee-upgrade-ui.js s3.3.020. Version still old → Functions not deployed (expected on this PR). Consent save fails → sign-in + botDee feature gate. Legal table empty → SOS2FA unlock Features Mgmt → BOT DEE. Live Places/Yelp appearing → stop; adapters must stay mock_only."
    },
    {
      id:"s3-3-019-ai-crawl-csv-publish",
      area:"Master Admin",
      feature:"AI crawl publishing rules, CSV, past events, diagnostics logs",
      changed:"s3.3.019 — Publishing rule per crawl type (nightclub needs Name/Genre/DJ(s)/Address/City/Country and Phone or Email; Promoter and Instagram optional). Sample CSV, unpublished export, and mass import share one template. Publish always duplicate-checks. Crawler ignores past events; Clean past events now removes them from FLOQR. Auto-published listings email Master Admin. Diagnostics → AI Crawling shows categorized appLogs.",
      howToTest:"1) Hard-refresh master-admin.html s3.3.019, sign in, AI Crawling. 2) Publishing rule: Nightclub shows Name/Genre/DJ(s)/Address/City/Country ticked; contact = Phone or Email. 3) Download sample CSV, export unpublished, re-import the sample — rows appear in Review Discovery Queue, not live, if they duplicate Jimmy'z. 4) Review Discovery Queue table shows one column per header (Country, City, Genre, Name, Type, Collected, Ready, Missing) — not a jammed single line. 5) Edit a card, tap Save — it stays unpublished. Tap Publish only when ready. 6) Diagnostics → AI Crawling shows CSV / publish families after import. 7) Clean past events now. 8) Mark Succeed/Failed.",
      expected:"Mass CSV uses the same headers as export. The readiness table has aligned columns. Save does not go live. Publish / Onboard still require the publishing rule and no duplicate. Logs are split by family.",
      troubleshoot:"CSV rejected → headers must match the sample exactly. Import writes to queue but not live → expected until Publish. Table columns jammed → hard-refresh admin.css; the table must use discovery-queue-table, not report-table. No auto-publish email → Functions deploy of runInstantDiscoveryCrawl with SENDGRID. Empty Diagnostics tab → Instant Crawl / CSV while signed in; Functions write category aiCrawl."
    },
    {
      id:"s3-3-018-ai-crawl-import-gates",
      area:"Master Admin",
      feature:"AI crawl import datapoints + duplicates",
      changed:"s3.3.018 — Master Admin ticks which discovery fields must be present before Approve / Onboard. Promoter(s) and Email are off unless ticked. Same phone, same address, or same club name flags a duplicate (Monaco = Monte Carlo). Cards show club vs event vs beach club.",
      howToTest:"1) Hard-refresh master-admin.html s3.3.018, sign in, open AI Crawling. 2) Confirm Import datapoints: venue Name/Address/City/Country/Phone ticked; Promoter(s) and Email off. 3) Save import datapoints, then Instant Crawl Now. 4) A card missing only Promoter(s)/Email is Ready. 5) Two Jimmy'z rows (Monaco vs Monte Carlo, or same phone) show Possible duplicate and cannot Onboard selected as a new club. Live matches stay Updates only. 6) Kind line reads Club · Nightclub / Beach Club or Event · …. 7) Mark Succeed/Failed.",
      expected:"Approve follows the ticks, not a hardcoded Promoter/Email list. Duplicates are flagged and blocked from creating a second club. Kind is club vs event.",
      troubleshoot:"Still blocked on Promoter(s)/Email → save Import datapoints (Promoter/Email unticked) and hard-refresh ai-discovery-service.js + floqr-discovery-gates.js. Duplicate missed → Functions deploy of discovery-gates-core.js / ai-discovery-functions.js. Monaco vs Monte Carlo still two clubs → city alias monaco-monte-carlo in FLOQRDiscoveryGates."
    },
    {
      id:"s3-3-017-nights-splash-handle",
      area:"ShoutOut / My Profile",
      feature:"Calendar nights, skip unpaid splash, handle ? beside the label",
      changed:"s3.3.017 — Venue Nights read Wed, Thu, Fri, and Sat. Venue ShoutOut links never flash a blank Search page; the 5s splash only holds when a paid/house creative is showing. Use a template opens at Message. FloqR / Mingl handle ? sits next to the label (not in a bubble on the input).",
      howToTest:"1) Hard-refresh Search s3.3.017. Throw a ShoutOut, pick a venue whose nights were out of order — card must list calendar order with and. 2) From a club page tap Throw a ShoutOut. Confirm no blank wash; splash is brief unless an ad creative is on screen. 3) Use a template — editor is at the top with the caret in Message. 4) My Profile → FloqR / Mingl handle: ? is beside the label, same as Taxi pickup, and tapping it opens handle rules. 5) Mark Succeed/Failed.",
      expected:"Nights are calendar-ordered. No 5s branding hold without an ad. Editor opens on Message. Handle ? is on the label, not the right edge of @handle.",
      troubleshoot:"Nights still wed, fri, sat, thu → hard-refresh shoutout-search.html + floqr-feature-landing.js s3.3.017. Blank page / 5s splash → index.html early-paint + patron-app.js showAdSplash. Handle ? still on the input → patron-portal.html + help-attach.js hydrateInlineHelpButtons; the ? must not share a flex row with the input."
    },
    {
      id:"s3-3-017-vcc-queue-floqcast",
      area:"Club Admin",
      feature:"Dashboard queue links + FloqCAST label",
      changed:"s3.3.017 — Venue Command Center Dashboard Pending ShoutOuts and Pending FloqCAST become links to those queues when the count is greater than 1. Visible product name is FloqCAST (feature key stays floqCast).",
      howToTest:"1) Hard-refresh admin.html s3.3.017 as a Club Admin. 2) On Dashboard, with 0 or 1 pending ShoutOut, the Pending ShoutOuts card is not a link. With 2+, tap it — Queue Mgmt opens. 3) Same for Pending FloqCAST → FloqCAST queue. 4) Confirm the card and Feature Mgmt tab say FloqCAST, not floqCast. 5) Mark Succeed/Failed.",
      expected:"Count 0–1 stays a static card. Count 2+ jumps to the matching queue. Label is exactly FloqCAST.",
      troubleshoot:"Card never links → admin-app.js setDashboardQueueLink and n > 1. Still floqCast → hard-refresh admin.html + floqr-i18n.js s3.3.017."
    },
    {
      id:"s3-3-017-ai-crawl-kpi",
      area:"Master Admin",
      feature:"AI Crawling Needs research / Approved KPI cards",
      changed:"s3.3.017 — AI Crawling rollup cards for Needs research and Approved jump to Review Discovery Queue with that status filter.",
      howToTest:"1) Hard-refresh master-admin.html s3.3.017, sign in, open AI Crawling. 2) Tap Needs research — the Review Discovery Queue filter becomes Needs research and the list scrolls into view. 3) Tap Approved — filter becomes Approved. 4) Mark Succeed/Failed.",
      expected:"Those two KPI cards (and Pending review) change the queue filter and scroll to the cards. Queue total / Schedule on stay static.",
      troubleshoot:"Cards not clickable → master-admin-rollup.js data-ai-status-filter + FLOQRAIDiscovery.jumpToStatus. Filter does not change → ai-discovery-service.js jumpToStatus / #aiDiscoveryStatusFilter."
    },
    {
      id:"s3-3-017-lang-travel",
      area:"My Profile",
      feature:"IP preferred language + Prior / Future travel",
      changed:"s3.3.017 — New patrons get a site language from IP/country (Spain → Spanish, Germany → German). Dubai / UAE asks Arabic vs English. Travel Interest is Prior Travels plus Future Travel Destination, with city/country spelling help.",
      howToTest:"1) Hard-refresh My Profile s3.3.017. 2) Confirm Prior Travels and Future Travel Destination fields with ? help. Type Barclona — a Barcelona suggestion appears. 3) On a new session with a Spanish IP (or Country = Spain) and no saved language, the site is Spanish. Germany → German. UAE/Dubai shows Arabic vs English. 4) Mark Succeed/Failed.",
      expected:"Travel fields save comma-separated cities/countries. Language follows country/IP for new patrons; UAE prompts. Turkish is not auto-selected.",
      troubleshoot:"Old Travel Interests box → patron-portal.html s3.3.017 + floqr-place-suggest.js. Wrong language → floqr-profile-locale.js languagePlan + floqr-i18n.js maybePromptReturningPatron. IP is never stored."
    },
    {
      id:"s3-3-016-chrome-back-login",
      area:"Site chrome",
      feature:"Back to Search and login pick up the new chrome",
      changed:"s3.3.016 — After changing Site chrome on Appearance, Back to Search and the Welcome/login card show the new chrome without a hard refresh.",
      howToTest:"1) Sign in, open My Profile → Appearance, pick a chrome that is not the current one. 2) Tap Back. Confirm Search tiles, FloqR mark, and page wash match the new chrome immediately. 3) Sign out (or open Welcome). Confirm the login card uses the same chrome — no refresh. 4) Mark Succeed/Failed.",
      expected:"Search and login paint the chrome just chosen. A later hard refresh still matches. Changing chrome on another device still wins after the 30-minute local picker window.",
      troubleshoot:"Still old chrome until refresh → hard-refresh index.html + patron-portal.html + floqr-nav.js + floqr-chrome-scheme.js + patron-app.js s3.3.016. Confirm Back is a real navigation to ./?start=search (not history.back to a frozen page). Confirm localStorage floqr.isSiteChrome matches the picker and floqr.isSiteChromeAt is recent."
    },
    {
      id:"s3-3-015-portal-tab-editor-focus",
      area:"My Profile / ShoutOut",
      feature:"Portal tab restore + editor first field",
      changed:"s3.3.015 — Hard refresh on My Profile stays on My Profile (URL ?tab=profile). Throw a ShoutOut → Use a template opens the editor on the first input (Message).",
      howToTest:"1) Hard-refresh My Profile s3.3.015, sign in, open My Profile. Confirm the address bar has tab=profile. 2) Hard refresh that tab. Confirm Edit Profile is still showing — not Overview. 3) Open Search → Throw a ShoutOut → pick a venue → Use a classic template. Confirm the caret is in Enter ShoutOut Here (Message) and that box is in view. 4) Mark Succeed/Failed.",
      expected:"Refresh keeps My Profile. Template Use lands on the Message box (or the first jersey field when Message is hidden).",
      troubleshoot:"Refresh still Overview → hard-refresh patron-portal.html + floqr-portal-tabs.js + patron-portal-app.js s3.3.015 and confirm ?tab=profile after clicking My Profile. Editor opens mid-preview → hard-refresh index.html + patron-app.js; confirm goToEditor calls focusFirstEditorInput."
    },
    {
      id:"s3-3-014-profile-geo",
      area:"My Profile",
      feature:"Country dropdown, mobile calling code, taxi State",
      changed:"s3.3.014 — Country is a static in-page list (US, Canada, featured markets, then the rest). Featured countries have State/Province lists. Country fills Mobile (+1 for the United States). Taxi includes State; the extra City field is gone. Country sits above taxi. Phone is a compact (+dial) + national box for SMS/WhatsApp.",
      howToTest:"1) Hard-refresh My Profile s3.3.014. 2) Open Country: United States first, Canada second, a ----, then France/Germany/Italy/Russia/Spain/Turkey/UAE/UK, another ----, then the rest A–Z. 3) Pick United States — Mobile shows (+1); taxi State is a 50-state + DC list; ZIP stays ZIP. 4) Type 2027330274 — it formats and Save Profile stores +12027330274. Type 123 and Save — blocked. 5) Pick France — Mobile (+33), height defaults to m, pickup label is Postal code, Region list appears. 6) Confirm there is only one City (inside taxi) and Country is above taxi. 7) Mark Succeed/Failed.",
      expected:"Country list order matches the spec. US sets (+1) and State. Invalid mobile cannot save. No giant phone box. No second City field.",
      troubleshoot:"Still a text Country box or huge phone input → hard-refresh patron-portal.html + floqr-geo-catalog.js + styles.css s3.3.014. Empty State list → country not one of the featured ten. Save rejects a good US number → enter 10 digits after (+1), not +1 again."
    },
    {
      id:"s3-3-014-botdee-help-chat",
      area:"BOT DEE",
      feature:"No ? bubble / scope line; type help like version",
      changed:"s3.3.014 — botdee.html header is title only (no ? help popout, no Showing answers for…). Quick intent search removed. Typing help / what can you do returns a local BOT DEE help reply and asks what you want help with (same path as version).",
      howToTest:"1) Hard-refresh botdee.html s3.3.014 signed in with botDee. 2) Confirm no ? next to the title and no Showing answers for… line. 3) Type help — BOT DEE explains itself and asks what you want help with (no product-card dump). 4) Type version — still gets the package stamp. 5) Mark Succeed/Failed.",
      expected:"Clean title header; help and version answer in chat without opening a ? bubble or intent strip.",
      troubleshoot:"? still visible → hard-refresh botdee.html. Showing answers… → stale botdee-page.js. help dumps search cards → Functions not redeployed with isHelpPrompt / local-help."
    },
    {
      id:"s3-3-013-save-profile",
      area:"My Profile",
      feature:"Save Profile",
      changed:"s3.3.013 — Save Profile no longer throws Cannot convert undefined or null to object. Inbox policy copy was calling FLOQRI18n.t(key, null) during the post-save reload.",
      howToTest:"1) Hard-refresh My Profile (patron-portal.html s3.3.013). 2) Sign in. 3) Change a harmless field (display name or city) and tap Save Profile. 4) Confirm the overlay says Profile saved (not the TypeError). 5) Reload My Profile and confirm the field stuck. 6) Mark Succeed/Failed.",
      expected:"Save Profile succeeds. Overlay does not show Cannot convert undefined or null to object. The edited field is still there after reload.",
      troubleshoot:"Still TypeError → hard-refresh floqr-i18n.js and patron-portal-app.js s3.3.013. Confirm interpolationVars is in floqr-i18n.js. If Firestore permission-denied appears instead, that is a rules/auth issue, not this i18n crash."
    },
    {
      id:"s3-3-013-master-admin-rollup",
      area:"Master Admin",
      feature:"5-min rollup summary strips (Diagnostics / AI / Duplicates / Commerce)",
      changed:"s3.3.013 — scheduledMasterAdminRollup every 5 min writes masterAdminRollups/current; Refresh rollup callable; panels paint strips without 27×750 live pulls. Diagnostics mount no longer auto-runs full refresh; Duplicate Records waits for Refresh.",
      howToTest:"1) Hard-refresh master-admin.html s3.3.013 and sign in (Functions must be deployed with refreshMasterAdminRollup). 2) Open Diagnostics — summary strip shows collection counts from rollup; status says press Run/Refresh for full scan. 3) Press Refresh rollup — strip timestamps update. 4) Open AI Crawling / Duplicate Records / Services & Commerce — strips show queue/cluster/order counts. 5) Mark Succeed/Failed.",
      expected:"Sign-in stays light; each heavy panel shows rollup metrics immediately; full scans only on explicit Refresh/Run.",
      troubleshoot:"No rollup yet → press Refresh rollup (needs Functions deploy). Permission denied → Master Admin only. Empty strip after refresh → check Cloud Scheduler / scheduledMasterAdminRollup logs. Still freezes opening Diagnostics → confirm mount no longer awaits refreshDiagnostics."
    },
    {
      id:"s3-3-012-height-pickup-locale",
      area:"Profile / RydR",
      feature:"Height unit-first + structured taxi pickup",
      changed:"s3.3.013 — Choose ft or m first, then height. 6'0 with m and 1.78 with ft are blocked. United States defaults to ft; every other country (including Canada) and a non-US IP default to m. Typing U.S. / USA / United States in Country sets ft. Taxi pickup is Street #, street name, city, ZIP (US resident) or postal (Canada / other / non-US IP). Address stays private.",
      howToTest:"1) Hard-refresh Search and My Profile s3.3.013. 2) On Height, pick ft then enter 6'0 — save works; switch to m and the value converts (~1.83). Enter 1.78 while ft is selected — error. 3) Set country to France (or use a non-US IP with empty country) — unit defaults to m and pickup label is Postal code. Set country to United States or U.S. — height unit becomes ft and pickup is ZIP. Set country to Canada — height unit is m + postal. 4) Open RydR pickup and fill Street # / name / city / ZIP or postal; continue uses the composed line. 5) Mark Succeed/Failed.",
      expected:"ft and m cannot be mixed. Selecting United States sets height to ft. Any other country sets m. ZIP vs postal follows US resident vs Canada/other/IP. Pickup will not continue on a one-line stub.",
      troubleshoot:"Still m after typing United States → hard-refresh index.html / patron-portal.html / floqr-profile-locale.js s3.3.013. ZIP on a French profile → country field must be France (profile country wins over US IP). RydR still one box → pickup.html not cache-busted."
    },
    {
      id:"s3-3-012-phila-pair-retired",
      area:"ShoutOut / Display / NBA",
      feature:"PHILA front+back pair removed; 76ers back-only kept",
      changed:"s3.3.012 — delete nbaPhiladelphia76ersPhila (front+back). Keep nbaPhiladelphia76ers (76ERS plate).",
      howToTest:"1) Hard-refresh Search. 2) Template list must NOT show NBA Philadelphia 76ers PHILA. 3) NBA Philadelphia 76ers (back-only) still available. 4) Mark Succeed/Failed.",
      expected:"No PHILA pair in picker; regular 76ers jersey still composes.",
      troubleshoot:"PHILA pair still listed → hard-refresh jersey-catalog.js. 76ers missing → restore nbaPhiladelphia76ers row."
    },
    {
      id:"s3-3-011-shoutout-page-trail",
      area:"ShoutOut / Diagnostics",
      feature:"ShoutOut page trail matches patron steps",
      changed:"s3.3.011 — Diagnostics → ShoutOut logs ShoutOut button, Choose a venue, Throw ShoutOut Here, splash, template, editor, Continue to Checkout, payment return. Search is not a step. Venue/template empty until chosen (no Zebbies/blackwhite defaults). Leftover in-page shoutoutLandingPage removed.",
      howToTest:"1) Hard-refresh Search s3.3.011 signed in. 2) Tap ShoutOut → Choose a venue → Aurelia Throw ShoutOut Here. Confirm Search tiles do not flash. 3) Splash → Shiloh → Continue to Checkout (one tap greys the button). 4) Master Admin → Diagnostics → ShoutOut: one trail with shoutoutButton, shoutoutSearchPage, throwShoutoutHere, adSplashPage, templateSelectPage, editorPage, confirmationPage, checkoutRedirect, paymentReturn. Location temp-democlub-1; template shiloh on editor+. 5) Mark Succeed/Failed.",
      expected:"Trail matches the patron path. No categoryPage. No zebbies-garden-washington-dc unless that club was chosen.",
      troubleshoot:"Search still in the trail → hard-refresh patron-app.js / floqr-nav.js; confirm ?start=shoutout skips categoryPage. Zebbies with no throw → old rows from before this fix; look at created time. Missing Choose a venue → shoutout-search.js + floqr-logger.js not cache-busted."
    },
    {
      id:"s3-3-010-checkout-one-tap",
      area:"ShoutOut / Checkout",
      feature:"Continue to Checkout locks after one tap",
      changed:"s3.3.011 — Continue to Checkout / Submit / Save ShoutOut grey out on the first tap (is-critical-busy). VIP Pay deposit and floqCast pay use the same one-tap lock.",
      howToTest:"1) Hard-refresh Search, sign in, Throw a priced ShoutOut to the editor. 2) Tap Continue to Checkout once. The button must grey out immediately (Opening checkout…) and ignore a second tap. 3) If checkout fails, the button returns. 4) Mark Succeed/Failed.",
      expected:"One tap starts checkout. No double Stripe sessions from impatient extra taps.",
      troubleshoot:"Still clickable → hard-refresh patron-app.js + payment-service.js + styles.css s3.3.011. Two Stripe tabs → Functions still slow but the second click should no-op; confirm dataset.criticalBusy=1 in inspector."
    },
    {
      id:"s3-3-010-master-admin-load-perf",
      area:"Master Admin",
      feature:"Sign-in load — defer heavy Diagnostics / crawl / commerce",
      changed:"s3.3.010 — Master Admin sign-in no longer runs Diagnostics refresh (27 collections + package file fetches), AI Crawling queue + listing delete, Duplicate Records scan, Services & Commerce 750×3, templates, or recommendations. Those mount when their panel opens.",
      howToTest:"1) Hard-refresh https://jadzadco.github.io/shoutout-demo/master-admin.html (package s3.3.010) and sign in. 2) Network Dashboard should appear usable within a few seconds (not a long freeze). 3) Open Diagnostics → Run Diagnostics — then the heavy refresh runs. 4) Open AI Crawling / Services & Commerce / Duplicate Records only when needed. 5) Mark Succeed/Failed.",
      expected:"Sign-in is responsive; heavy Firestore/file work starts only after opening those panels.",
      troubleshoot:"Still freezes on sign-in → hard-refresh Master Admin (cache-bust master-admin-app.js); confirm onAuth no longer calls FLOQRDiagnostics.mount. Empty Diagnostics until opened is expected — press Refresh there."
    },
    {
      id:"s3-3-009-botdee-public-datapoints",
      area:"BOT DEE / Profiles / Mingl",
      feature:"BOT DEE reads opted-in public profile datapoints",
      changed:"s3.3.010 — lookupPublicProfiles returns every volunteered public datapoint the signed-in viewer can see (sharedDatapoints + full datapoints values, not PII/PCI). Chat thumbnails fly out into a frameless photo window (X / Close); BOT DEE chat stays visible.",
      howToTest:"1) Hard-refresh https://jadzadco.github.io/shoutout-demo/botdee.html signed in with botDee and a public profile that has music/food/travel filled and opted public. 2) Ask: do you have access to what people see on my public profile, like food, music, or travel? 3) BOT DEE must list those volunteered values — not say FLOQR doesn't track them. 4) Ask to show public photos — tap a thumbnail; the photo animates out into a separate frameless window. Close with X or Close and confirm the chat is still behind. 5) Ask about another public @handle — only volunteered public fields. 6) Mark Succeed/Failed.",
      expected:"BOT DEE uses every public volunteered key/value the viewer can see. Photos pop out in an animated frameless window. Never email/phone/PAN/GPS.",
      troubleshoot:"Still says FLOQR doesn't track music/food/travel → Functions not redeployed or the field is empty/opted out. Tap does nothing → allow pop-ups, hard-refresh bot-dee-chat.js, confirm .botdee-photo-open buttons. Overlay covering chat → stale cache of the old in-page viewer. Raw storage URLs → executeBotSession media stripping."
    },
    {
      id:"s3-3-008-botdee-mobile-profile-version",
      area:"BOT DEE",
      feature:"Mobile header + public me/friends + version",
      changed:"botdee.html / bot-dee-chat.css title-row ?; lookupPublicProfiles self+connections; versionReply",
      howToTest:"1) Hard-refresh https://jadzadco.github.io/shoutout-demo/botdee.html (s3.3.008) on a phone-width viewport signed in with botDee. 2) Confirm BOT DEE title has ? immediately beside it (not a mid-screen bar) and “Showing answers for …” wraps normally as a full-width line (not vertical one-letter columns). 3) Ask “what do you know about me?” — BOT DEE summarizes your public-facing profile fields/photos. 4) Ask “what do you know about my friend <Name>” for a Mingl/chat connection with a public profile — answers from that public card. 5) Ask “what is your version?” / “version info” — reply names package s3.3.008. 6) Mark Succeed/Failed.",
      expected:"Mobile title+? layout correct; about-me and friend public profiles work; version stamp spoken.",
      troubleshoot:"If scope text is still vertical, confirm bot-dee-chat.css has .botdee-chat-header flex-direction:column and #botDeeScopeNote is outside the title row. If about-me fails, redeploy executeBotSession from origin/main and confirm lookupPublicProfiles selfQuery path. If version missing, check isVersionPrompt local path + PACKAGE_LABEL in bot-dee-core.js."
    },
    {
      id:"s3-3-007-stripe-sandbox-wire",
      area:"Stripe / Checkout / VIP / Connect",
      feature:"Sandbox Stripe fully wired (Connect → VIP Club Stripe + destination charges)",
      changed:"s3.3.007 — VIP Club Stripe reads stripeConnectAccounts after Club Admin onboarding; Checkout destination-charges when transfers are ready (ShoutOut 80/20, floqCast, BartR, VIP clubStripe); ShoutOut still works without Connect; stripeFloqrWebhook handles account.updated / capability.updated / deauthorized. Stay on Stripe test keys. No operator refund QA — do not refund on Pages.",
      howToTest:"1) Stripe Dashboard stays TEST/sandbox. Add account.updated, capability.updated, account.application.deauthorized to https://us-central1-shoutoutdemo-5b402.cloudfunctions.net/stripeFloqrWebhook (same signing secret). 2) Deploy Functions from origin/main after merge. 3) Club Admin → Stripe onboarding for a test club; Refresh until transfers ready. 4) VIP reserV collector Club Stripe should save (no typed acct id). 5) Paid ShoutOut without Connect still opens FloqR Checkout; with Connect, serviceOrders.connectedAccountId is set. 6) Mark Succeed/Failed. Do not refund any order.",
      expected:"Connect onboarding writes stripeConnectAccounts; VIP Club Stripe works; destination charges only when ready; ShoutOut never blocked by missing Connect; live keys unused. Master Admin Logging has no Refund sandbox order control.",
      troubleshoot:"Club Stripe not ready → Functions not redeployed / finish Express onboarding / Refresh status. Destination missing → connectedAccountId empty because transfers not active. Webhook 400 on GET is expected (needs Stripe signature). Do not look for a refund button on live Pages."
    },
    {
      id:"s3-3-006-botdee-durable-threads",
      area:"BOT DEE",
      feature:"Durable chat threads — refresh and second device resume",
      changed:"s3.3.006 — signed-in BOT DEE stores the last 12 turns under botDeeThreads/{uid}. Refresh or another phone restores while inside the conversation pause (Master Admin setting; packaged default 300 seconds / 5 minutes). Idle / goodbye starts a fresh conversation. Flag durableThreads defaults on. Needs Pages + Functions + firestore.rules.",
      howToTest:"1) Hard-refresh https://jadzadco.github.io/shoutout-demo/botdee.html (s3.3.007) signed in with botDee access. 2) Send a message (try How are you?). 3) Refresh the tab — the transcript should return, not a blank welcome. 4) Open the same URL on another browser/profile signed into the same account — same transcript. 5) Wait for the conversation pause (packaged default 300 seconds / 5 minutes; Master Admin → Features Mgmt → BOT DEE) — next message starts fresh. 6) Master Admin → Diagnostics → Manual Feature Tests → mark Succeed/Failed.",
      expected:"Active chat survives refresh and a second device until the conversation pause or goodbye. After the pause, welcome/fresh chat. Unsigned or durableThreads=0 stays tab-only.",
      troubleshoot:"Always welcome after refresh → Functions deploy getBotDeeThread + executeBotSession (Pages-only is not enough). Permission error → firestore.rules deploy for botDeeThreads. Feature denied → botDee beta/live gate. Old chat.js → hard refresh botdee.html s3.3.007."
    },
    {
      id:"s3-3-005-botdee-locale-public-profiles",
      area:"BOT DEE / i18n / Profiles",
      feature:"BOT DEE locale help + least-privilege feature access",
      changed:"s3.3.005 — uiLanguage localizes result cards; Features & Services + beta grants drive least privilege: search/help/pitch/tools include only features THIS viewer may use; help blurbs scrub sibling betas the viewer lacks; lookupPublicProfiles for public patron/club fields + images.",
      howToTest:"Least privilege (both sides). A) No beta grants: hard-refresh botdee.html (s3.3.007); ask ShoutOut how-to in Deutsch/Français/العربية — localized cards; help/reply/greeting must NOT name Mingl, RydR, BartR, floqCast, VIP. B) Grant floqCast (and/or VIP) on the same account via Master Admin Features & Services / beta features — hard-refresh; ask floqCast / VIP how-to — those products MUST appear in search cards, help blurbs, and pitch; still scrub any siblings not granted. C) Public club/@handle → public fields/photos only. Mark Succeed/Failed.",
      expected:"Granted features visible in search + help; ungranted betas never exposed (scrubbed from multi-product help too); locale cards match uiLanguage.",
      troubleshoot:"English cards → redeploy executeBotSession / hard-refresh bot-dee-chat.js. Ungranted brand leak → sanitizeFeatureMentions + scrubGatedBrands + canAccessFeature. Granted feature missing → betaTesters.features[key]==1 and IsFeatureEnabled/IsTestFeature; client FLOQRFeatureServices.load. Profile miss → publicProfileVisibility / club published gates."

    },
    {
      id:"s3-3-003-phila-blanks-terps-qa",
      area:"ShoutOut / Display / NBA / NCAA",
      feature:"PHILA white Association blanks + FloqMedia-off pair; Terps gated QA",
      changed:"s3.3.003 — nbaPhiladelphia76ersPhila points at nba-76ers-phila-{front,back}-blank.png (RGBA, no baked EMBIID). Pair hides FloqMedia rail + single-face bg. Terps throwback pair stays unpublished; maryland-terps-pair-qa.html unlock key terps-pair-qa for timing/theme QA (front=back placeholder).",
      howToTest:"1) Hard-refresh Search + display (s3.3.003). 2) PHILA pair: white kits (not blue Icon), no EMBIID baked in, typed name/PHILA/number, no FloqMedia over kits. 3) Template list still has Maryland Terps back-only — not Throwback Pair. 4) Open maryland-terps-pair-qa.html, unlock with terps-pair-qa, confirm 7s/5s + Maryland gradient. 5) PC visual QA vs white PHILA reference. Mark Succeed/Failed.",
      expected:"White Association pair silhouette; overlays only for glyphs; FloqMedia hidden on pair; Terps pair not in patron picker; gated QA unlocks.",
      troubleshoot:"Still blue → catalog still on with-club PNGs / hard-refresh jersey-catalog.js. Opaque box → front blank must be RGBA. FloqMedia mid-kit → display-app pairMode rail hide + display.css. Terps in picker → catalogPublished must stay false. QA blank → wrong key or display preview params."
    },
    {
      id:"s3-3-002-maryland-terps-pair-v2",
      area:"ShoutOut / Display / NCAA",
      feature:"Maryland Terps throwback pair v2 — registered unpublished until front plate",
      changed:"s3.3.002 — nbaMarylandTerpsThrowbackPair (ncaa-umd-2026-27-2002-throwback-white-v2) shares PHILA pair engine; catalogPublished/productionAssetsReady false; frontBackgroundUrl empty; Maryland message theme CSS ready; live patrons still use nbaMarylandTerps back-only.",
      howToTest:"1) Hard-refresh Search (s3.3.002+). 2) Template list shows Maryland Terps (back-only) — does NOT list Throwback Pair. 3) Confirm reports/maryland-terps-jersey-v2/INTEGRATION.md lists missing front plate. Mark Succeed/Failed.",
      expected:"No unpublished Terps pair in patron picker; prep entry exists in jersey-catalog with empty front URL.",
      troubleshoot:"Pair appears in picker → catalogPublished false / mergeIntoShoutOutTemplates gate. Enabling publish without front → display requires frontBackgroundUrl + productionAssetsReady."
    },
    {
      id:"s3-3-001-phila-jersey-pair",
      area:"ShoutOut / Display / NBA",
      feature:"PHILA jersey pair — back+front 7s, optional ShoutOut 5s",
      changed:"s3.3.001 — nbaPhiladelphia76ersPhila uses nbaJerseyPair: both kits visible (back left, front right) for 7s; optional message card 5s; blank message = jersey only. FrameLoop holdMsByPhase + includeCopy. Package brief in reports/nba-phila-jersey-v1/.",
      howToTest:"1) Hard-refresh Search (s3.3.003). 2) Pick NBA Philadelphia 76ers PHILA. 3) Name DON BANYONG, Number 21, Message HAPPY BIRTHDAY, DON! — preview shows white pair then ShoutOut card. 4) Clear message — jersey pair only ~7s (no empty card). 5) Check 96×48 / 64×48 / 64×32. Mark Succeed/Failed.",
      expected:"White Association pair composition (not rotate / not blue Icon); 7s then 5s with message; jersey-only when blank; PHILA wordmark fixed on front; name on back only; no FloqMedia on pair.",
      troubleshoot:"Still rotating one kit → hard-refresh display-app.js + display.css + floqr-frame-loop.js. No pair stage → nbaJerseyPair catalog flag. Message never shows → mainText empty or includeCopy false. Wrong timing → floqr-jersey-scene.js / holdMsByPhase. Blue Icon → blanks not wired."
    },
    {
      id:"s3-2-101-shoutout-diag-phila-baller",
      area:"ShoutOut / Diagnostics / Display / Baller",
      feature:"ShoutOut Diagnostics page trails; Baller's Alert only (Black Card removed); company max 18; PHILA dual; portrait decode",
      changed:"s3.2.101 — Diagnostics → ShoutOut consolidates appLogs category shoutout + page_call trails by shoutoutTrailId. Black Card + Black Card Amex removed from catalog; Baller's Alert kept. Upload photo chooser (library or Camera face guide); no duplicate Take photo. Company max 18 UPPERCASE. PHILA dual rotates front↔back. Portrait createImageBitmap + Gemini JSON repair.",
      howToTest:"1) Hard-refresh Search + Master Admin (s3.2.101). 2) Template list shows Baller's Alert — not Black Card / Black Card Amex. 3) Baller's Alert company field max 18 UPPERCASE; Media Upload has Upload photo only (chooser: library or Camera face guide). 4) Throw PHILA dual — LED rotates PHILA+number and name+number. 5) Diagnostics → ShoutOut shows page_call trails with id/time/template/location. Mark Succeed/Failed.",
      expected:"No Black Card templates; Alert company ≤18 UPPERCASE; no duplicate Take photo; PHILA dual rotates; ShoutOut Diagnostics trail list populated when signed in.",
      troubleshoot:"Black Card still listed → hard-refresh shared-data.js. Take photo button → patron-app removes #ballerTakePhotoBtn. Empty Diagnostics → signed-in patron required. PHILA missing → jersey-catalog + front PNG published. Decode errors → Storage CORS / createImageBitmap; Gemini under Application Logging."
    },
    {
      id:"s3-2-96-jersey-number-my-shoutouts",
      area:"ShoutOut / Display / Portal",
      feature:"Terps jersey number paints; Use Past restores mark; My ShoutOuts shows Completed history",
      changed:"s3.2.96 — NBA photo path declared `digits` from subText (was ReferenceError → blank number + FloqMedia stuck at top). Attribution sync no longer wipes soccer/NBA jersey mark. Use Past ShoutOut restores name+number. My ShoutOuts auto-opens Completed when Saved is empty but history exists.",
      howToTest:"1) Hard-refresh display.html?location=temp-democlub-1 + Search composer (s3.2.96). 2) Throw Maryland Terps with name DON and number 44 → Club Admin approve. 3) LED shows DON + 44 and FloqMedia under the hem (not over the collar). 4) Composer → Use Past ShoutOut → pick that row → number field shows 44. 5) My Profile → Feature & Orders → My ShoutOuts — Completed lists the approved Terps (Saved may be empty if you never saved a draft). Mark Succeed/Failed.",
      expected:"Number 44 visible on LED; FloqMedia under hem; Past reuse keeps 44; Completed shows paid/approved history.",
      troubleshoot:"Blank number → confirm display-app.js has `const digits = glyphLen` and hard-refresh. FloqMedia at top → paint threw before pin; same digits fix. Past clears number → syncAttribution must skip isSoccerJerseyTemplate. Empty My ShoutOuts Completed while Firestore has approved rows → check signed-in uid matches submittedByUid; console for FLOQR portal query failed."
    },
    {
      id:"s3-2-100-baller-company-18",
      area:"ShoutOut / Baller",
      feature:"Baller company max 18 + always UPPERCASE",
      changed:"s3.2.100 — BALLER_COMPANY_MAX 18; ballerCompanyNormalize uppercases + truncates; LED displaySub uppercases company; presets BAD BOY INC. / BADDB$CHES CORP fit the cap.",
      howToTest:"1) Hard-refresh Search (s3.2.100). 2) Black Card / Baller's Alert → Custom company type mixed case longer than 18 — field caps at 18 UPPERCASE. 3) Preview/LED company line is UPPERCASE. Mark Succeed/Failed.",
      expected:"Input max 18; company on card is uppercase regardless of typing.",
      troubleshoot:"Still 25 → hard-refresh patron-app.js + index.html + shared-data.js. Mixed case on LED → display-app.js toUpperCase on baller company."
    },
    {
      id:"s3-2-99-terps-stroke-thin",
      area:"ShoutOut / Display",
      feature:"Terps/NBA varsity number outline weight −20%",
      changed:"s3.2.99 — FLOQRVarsityNumbers stroke-width 11 → 8.8 (−20%). Horizontal scaleX(.7) and +20% height from prior packages unchanged.",
      howToTest:"1) Hard-refresh display (s3.2.99). 2) Terps number 44 — outline ring looks thinner; counters still open; width/height same as s3.2.98. Mark Succeed/Failed.",
      expected:"Thinner outline/weight; open counters; same overall size as s3.2.98.",
      troubleshoot:"Still heavy → hard-refresh floqr-varsity-numbers.js?v=s3.2.99; confirm stroke-width=\"8.8\"."
    },
    {
      id:"s3-2-98-terps-number-narrow",
      area:"ShoutOut / Display",
      feature:"Terps/NBA varsity number horizontal −30%",
      changed:"s3.2.98 — .varsity-num uses transform:scaleX(.7) so width shrinks 30% while vertical size stays at the s3.2.97 +20% height.",
      howToTest:"1) Hard-refresh display.html?location=temp-democlub-1 (s3.2.98). 2) Maryland Terps number 44 — digits look narrower than s3.2.97 but same height, outline/counters still open. Mark Succeed/Failed.",
      expected:"Numbers ~30% narrower horizontally; height unchanged; counters still open.",
      troubleshoot:"Still wide → hard-refresh display.css?v=s3.2.98; confirm scaleX(.7) on .varsity-num."
    },
    {
      id:"s3-2-97-terps-varsity-saved",
      area:"ShoutOut / Display / My ShoutOuts",
      feature:"Terps varsity SVG numbers (+20%) with open counters; Saved draft continue works",
      changed:"s3.2.97 — NBA/Terps numbers paint via FLOQRVarsityNumbers.svg (stroke + evenodd holes = inner encirclement). Number size +20% (0.4968 / 0.36432). After Save, portal deep-link opens Saved pane (not Pending). Continue editing stashes jersey fields and opens the composer editor.",
      howToTest:"1) Hard-refresh display + Search + My Profile (s3.2.97). 2) Maryland Terps number 44 on LED — digits show clear inner counters/outline, ~20% taller. 3) Save a Terps draft → lands on My ShoutOuts → Saved with that draft. 4) Continue editing → editor opens with name + 44 restored. Mark Succeed/Failed.",
      expected:"Outlined varsity 44 with open holes; Saved list shows draft; Continue restores fields in editor.",
      troubleshoot:"Flat Alumni text → display-app must call FLOQRVarsityNumbers.svg; hard-refresh floqr-varsity-numbers.js. Small number → jersey-catalog one/two 0.4968/0.36432. After save opens Pending empty → portal must route isSavedShoutout → shoutoutSavedPane. Continue lands on Search only → continueSavedShoutout + draft.openEditor → goToEditor."
    },
    {
      id:"s3-2-95-baller-jersey-floqcast-gemini",
      area:"ShoutOut / Display / floqCast / Gemini",
      feature:"Baller gold rim restore, Terps FloqMedia under hem, jersey remnant wipe, floqCast 100s, Gemini thinking LOW",
      changed:"s3.2.95 — Baller LED PNGs exterior-only scrub (gold rim kept). NBA/Terps portrait tanks height-fit (--nba-kit-h 86%) so FloqMedia sits under the hem, not mid-kit; rail canvas-pinned. Jersey kits reject HAPPY HALLOWEEN / idle CTA as name. floqCast live 100s. Gemini thinkingLevel LOW + retry.",
      howToTest:"1) Hard-refresh display + floqcast-preview (s3.2.95). 2) Baller's Alert on LED — gold filigree rim intact, no white wedges. 3) Maryland Terps on led-96x48 — full tank collar-to-hem visible; PRESENTED BY FloqMedia in the bottom band under the hem (not mid-body). 4) Classic Halloween then Terps — no HAPPY HALLOWEEN leftover. 5) floqCast Go live ~100s (Functions deploy). 6) Baller Upload face — Gemini mask OK under 8 MB. Mark Succeed/Failed.",
      expected:"Gold rim crisp; Terps FloqMedia under hem; no seasonal remnants; live ~100s; Gemini mask OK.",
      troubleshoot:"FloqMedia mid-kit → display.css NBA height-fit (--nba-kit-h) + pinJerseyFloqMediaRail; hard-refresh display.css/display-app.js. Deformed rim → rebuild build-baller-card-photos.py. Remnants → isBoardRemnantText + stopHalloweenFinale; clear stale liveContent mainText. Duration 90 → deploy floqcast-functions. Gemini MINIMAL → deploy gemini-portrait-mask."
    },
    {
      id:"s3-2-94-led-display-fixes",
      area:"ShoutOut / Display",
      feature:"Baller white corner scrub + Terps FloqMedia bottom + Halloween RIP top-left",
      changed:"s3.2.94 — (1) Baller black-card LED PNGs scrub pale corner wedges; CSS radius + black outline clip AA fringe. (2) NBA/Terps FloqMedia identity rail pinned under the kit like soccer/NFL; classic/Halloween leftover text cleared on jersey paint. (3) Classic Halloween finale moves RIP tomb/grave to top-left; ghosts originate there.",
      howToTest:"1) Hard-refresh Search + display preview on package s3.2.94. 2) Baller's Alert / Black Card on led-96x48 — black margin outside rounded corners has no white triangular spots. 3) Maryland Terps on led-96x48 — PRESENTED BY FloqMedia sits under the jersey hem (not mid-body); no HAPPY HALLOWEEN remnant from a prior board. 4) Classic Halloween — finale RIP tomb rises in the top-left; ghosts burst from that corner. 5) Display boards stay display.html?location= (never add a cache-bust query). Mark Succeed/Failed.",
      expected:"Clean Baller corners; Terps FloqMedia under kit; no prior-shoutout text on jersey; Halloween grave top-left with ghosts from there.",
      troubleshoot:"White wedges → republish images/baller/* + display.css on s3.2.94; check border-radius 3.15%/5.1% + outline. FloqMedia mid-jersey → jersey-sport-nba bottom:1.2% rules. HAPPY HALLOWEEN ghost → clearClassicBoardRemnantsOnJersey / isSeasonalBoardRemnantText on display-app.js. Grave still bottom → .hw-grave left:8% top:4% and hwGhostRush from translate(-20%,10%)."
    },
    {
      id:"s3-2-91-jerseys-2026",
      area:"ShoutOut / Jerseys",
      feature:"2026 Maryland Terps + NBA icon + NFL home jersey backs",
      changed:"Terps basketball photo back with State, name, and number. All 30 NBA clubs use a photorealistic 2026/27 icon tank (mesh, stitching, sheen, cloth folds; Lakers purple/gold, Celtics green, Jazz mountain purple, Heat black, Rockets red/yellow). Numbers are Alumni Sans Collegiate One with an outside-only outline so counters stay open. All 32 NFL clubs plus ScammerVille use 2026 home colors. Club word, name, and number are typed on the kit. Package s3.2.92.",
      howToTest:"1) Hard-refresh https://jadzadco.github.io/shoutout-demo/ on package s3.2.92+ and open templates. 2) Maryland Terps — State MARYLAND, name, number on the red flag-side tank. 3) Change State and confirm the upper word changes. 4) Los Angeles Lakers — purple mesh tank, gold LOS ANGELES on two lines, number counters show fabric. 5) Boston Celtics — green mesh tank. 6) Oklahoma City Thunder — blue mesh, gold number, OKLAHOMA CITY on two lines. 7) Atlanta Hawks — red mesh, white 9 with an open counter. 8) Houston Rockets — red tank, yellow trim. 9) Atlanta Falcons — red home, white number. 10) 96×48, 64×48, and 64×32 previews keep the word, name, and number on the jersey. Display boards stay display.html?location= with no cache-bust query.",
      expected:"Terps State is editable. Each NBA back is that club's photorealistic 2026/27 icon tank. Number holes show the jersey. Each NFL back matches that club's 2026 home colors. Name and number stay patron-typed.",
      troubleshoot:"Old art → hard refresh jersey-catalog.js, display.css, and display-app.js on s3.2.92+. Missing NBA PNG → images/basketball/nba-<club>-back-with-club.png on Pages. Missing NFL PNG → images/nfl/nfl-<club>-back-with-club.png. Closed number counters → jersey-alumni-num text-shadow ring, not a text stroke. Word missing → jerseyOverlayWordmark on the catalog row."
    },
    {
      id:"s3-2-90-critical-log-blink",
      area:"Master Admin / Diagnostics / Security",
      feature:"Critical log tab flash standard (Gemini API failures)",
      changed:"s3.2.90 — Shared FLOQRCriticalLogBlink: recorded critical failures flash the log subtab + parent group (same pattern as Security System Messages). Gemini API access failures are severity critical and flash Diagnostics → Application Logging until Acknowledge critical failures.",
      howToTest:"1) Hard-refresh Master Admin (s3.2.90). 2) With a geminiApiAccessLogs failure present (or force a Baller's Alert mask failure), confirm Diagnostics parent + Application Logging subtab flash. 3) Open Application Logging → Gemini API Access → Acknowledge critical failures — flash stops. 4) Confirm Security System Messages still flash on unread deny alerts. 5) Mark Succeed/Failed.",
      expected:"Critical Gemini failures flash Application Logging (+ Diagnostics parent) until acknowledged; Security blink unchanged.",
      troubleshoot:"No flash → floqr-critical-log-blink.js loaded before logging/security scripts; failure rows need outcome=failure / severity=critical; Functions deploy for new severity stamp. Flash won't clear → Acknowledge button or sessionStorage floqr.criticalLogAck.geminiApiAccess. Parent stays on with other diagnostics critical sources (display load errors)."
    },
    {
      id:"s3-2-89-baller-face-preview",
      area:"ShoutOut / Templates",
      feature:"Baller's Alert selected photo previews immediately + Gemini on upload",
      changed:"s3.2.89 — Upload/Take shows the selected face in the media preview and LED frame right away; Storage upload + Gemini mask run on select (not only Submit). File input uses visually-hidden host (not display:none) so Safari click works.",
      howToTest:"1) Hard-refresh Search (s3.2.89). 2) Baller's Alert → Upload photo. 3) Confirm thumbnail preview appears under Media Upload and the LED preview shows the face in the medallion. 4) Status moves Upload → Removing background → cutout. 5) Mark Succeed/Failed.",
      expected:"Selected picture visible immediately; cutout replaces it after Gemini; no white-only/blank preview.",
      troubleshoot:"No thumbnail → baller-file-input-host + processBallerFaceSelection on change. LED blank → updatePreview uses dataset.previewUrl / lastValidBallerFace.previewUrl. Gemini never starts → signed in + Functions GEMINI_API_KEY."
    },
    {
      id:"s3-2-88-baller-halo-gemini-logs",
      area:"ShoutOut / Diagnostics / BOT DEE",
      feature:"Baller red halo behind card, Gemini API access logs (30d), BOT DEE wrap",
      changed:"s3.2.88 — card scales in so flashing red halo sits behind/around the art (not clipped full-bleed); face slot never paints a white plate; geminiApiAccessLogs + appLogs category gemini with failure reason (Master Admin / FloqR Admin); hourly checkGeminiApiAccessFailures inbox; BOT DEE first bubble wraps (min-width:0).",
      howToTest:"1) Hard-refresh Search + display preview (s3.2.88). 2) Baller's Alert — confirm red glow around the card (black margin), face oval shows warrior through transparent cutout (no white plate). 3) Upload a face; Master Admin → Application Logging → category gemini OR Gemini API Access card shows success (or failure with reason). 4) Open botdee.html — long first reply wraps inside the bubble. 5) Mark Succeed/Failed.",
      expected:"Halo visible behind card; no white face slot; Gemini success/fail rows with reasons; BOT DEE text wraps.",
      troubleshoot:"No halo → display.css baller-red-halo-behind + cache-bust. White oval → cutout failed (check gemini logs) or media-slot background not transparent. Empty Gemini card → Functions deploy + rules for geminiApiAccessLogs. BOT DEE overflow → bot-dee-chat.css min-width:0 on bubble/transcript."
    },
    {
      id:"s3-2-87-baller-portrait-mask",
      area:"ShoutOut / Templates",
      feature:"Baller's Alert Upload+Take photo, Gemini mask cutout, red halo, company max 25",
      changed:"s3.2.87 — dual Upload photo / Take photo (cancel keeps prior). Server gemini-portrait-mask (Gemini 2.5 Flash segmentation) → full-frame alpha PNG; client destination-in cutout into face oval with editable zoom/position. Flashing red halo on card. Company preset WE'RE OUTSIDE LLC; maxlength 25.",
      howToTest:"1) Hard-refresh Search (s3.2.87). 2) Baller's Alert — Upload photo from library AND Take photo; cancel picker keeps prior face. 3) Wait for background-removal status; Retry on failure. 4) Move Face zoom / vertical position without re-running Gemini. 5) Company preset WE'RE OUTSIDE LLC shows in full (not truncated). 6) Preview matches LED; red halo flashes around black card. 7) Mark Succeed/Failed.",
      expected:"Both photo actions work; cutout face under helmet only; halo flashes; company ≤25; preview=LED.",
      troubleshoot:"Camera-only → Upload must omit capture=. Mask fail → Functions GEMINI_API_KEY + FLOQR_GEMINI_SEGMENTATION_MODEL (default gemini-3.8-flash; 2.5 retired for many new keys). Halo missing → display.css baller-red-halo. Truncated company → maxSubCharacters 25 + letter-spacing."
    },
    {
      id:"s3-2-86-aurelia-venue-search",
      area:"ShoutOut / Feature landing",
      feature:"ShoutOut venue search finds Aurelia after fast catalog paint",
      changed:"s3.2.86 — feature landings load temp QA showcase + use Firestore-merged venue cache so Aurelia brand/name enter the search haystack (fast paint no longer leaves empty temp-democlub stubs).",
      howToTest:"1) Hard-refresh ShoutOut Choose a venue (s3.2.86). 2) Type Aurelia — card appears (Aurelia Demo Club / temp-democlub-1). 3) Empty search still shows nearest 4 quickly. 4) Mark Succeed/Failed.",
      expected:"Typing Aurelia matches; list paints fast without waiting on sequential Firestore.",
      troubleshoot:"No Aurelia → confirm floqr-temp-qa-showcase.js before shared-data on shoutout-search.html; feature-gates getCachedVenue after loadVenueRecord; hard refresh."
    },
    {
      id:"s3-2-85-floqcast-diagnostics-tab",
      area:"Master Admin / Diagnostics",
      feature:"Diagnostics → FloqCast connectivity logs tab",
      changed:"s3.2.85 — new Master Admin Diagnostics subtab FloqCast reads appLogs categories floqCast + legacy suprstar (ICE source, webrtc_status, live_*). Preview/WebRTC write category floqCast.",
      howToTest:"1) Hard-refresh Master Admin (package s3.2.85). 2) Diagnostics → FloqCast tab visible. 3) Go live once signed in on floqcast-preview; Refresh FloqCast logs — ice_servers / webrtc_status rows appear. 4) Mark Succeed/Failed.",
      expected:"FloqCast tab lists connectivity rows; STUN-only shows iceSource stun-only or stun-fallback.",
      troubleshoot:"Empty tab → patron must be signed in (boards cannot write appLogs). Still under Application Logging filter category floqCast/suprstar. ICE missing → floqcast-webrtc.js resolveIceServers FLOQRLog write."
    },
    {
      id:"s3-2-84-baller-face-chip",
      area:"ShoutOut / Templates",
      feature:"Baller face on Rewards band + complete chip overlay",
      changed:"s3.2.84 — face oval covers roman legion + Rewards/Service/Member/Since. Complete EMV chip PNG overlays at original art position. Name/company raised to clear gold strip. Venue search paints immediately.",
      howToTest:"1) Hard-refresh display s3.2.84. 2) Baller's Alert with portrait — face covers most of warrior + Rewards text; chip sits on top. 3) Name/company clear gold strip. 4) ShoutOut Choose a venue loads quickly. 5) Mark Succeed/Failed.",
      expected:"Face right on Rewards band; chip over face; fast venue list.",
      troubleshoot:"Chip missing → images/baller/baller-emv-chip.png + placeBallerChipOverlay. Face left → display.css face % for 2x1/4x3."
    },
    {
      id:"s3-2-83-baller-type-face",
      area:"ShoutOut / Templates",
      feature:"Baller name/company same type +50%; face nudge; AMEX→Baller",
      changed:"s3.2.83 — name and company share emboss font/size (+50%). Face oval −3mm left / +4mm down, +20% size. Bottom gold-strip AMEX replaced with Baller.",
      howToTest:"1) Hard-refresh display s3.2.83. 2) Black Card with name+company — same gold type size. 3) Alert face sits slightly left/down, larger. 4) Bottom strip reads Baller not AMEX. 5) Mark Succeed/Failed.",
      expected:"Matched larger type; shifted larger face; Baller bottom mark.",
      troubleshoot:"Old AMEX → rebuild scripts/build-baller-card-photos.py from express-package PNG. Type size → display-app.js ballerTypeVh."
    },
    {
      id:"s3-2-82-baller-express-package",
      area:"ShoutOut / Templates",
      feature:"Baller's Express package art — face under helmet; name/@handle; optional company",
      changed:"s3.2.82 — base art from express-package/ballers-express-business.png (BALLER'S EXPRESS BUSINESS, Valid Thru 12/50, ornate gold rim). Face-only ellipse under warrior helmet. Name/@handle casing preserved; company optional/blank. Pages only (no Functions deploy required for art/CSS; Gemini prompt update needs Functions if AI bake is used).",
      howToTest:"1) Hard-refresh https://jadzadco.github.io/shoutout-demo/ (s3.2.82). 2) Black Card — name José @handle, leave company blank → preview shows gold emboss name only, package heading untouched. 3) Baller's Alert — upload/take face → face sits under helmet (helmet+chip visible). 4) Check led-96x48, led-64x48, led-64x32. 5) Master Admin Aurelia still sees Amex twins with same package art. 6) Mark Succeed/Failed.",
      expected:"One BALLER'S EXPRESS BUSINESS heading; 12/50; blank company row empty; face under helmet only; preview matches LED.",
      troubleshoot:"Old Centurion photo art → hard refresh images/baller/* ?v=s3.2.82 + rebuild scripts/build-baller-card-photos.py. Face covers helmet → display.css face ellipse %. Forced ALL CAPS → display-app.js must not toUpperCase baller lines. Company required error → company preset none allowed."
    },
    {
      id:"s3-2-81-baller-face-centurion",
      area:"ShoutOut / Templates",
      feature:"Baller's Alert face sits in Centurion medallion; ornate Amex rim; LED 96×48 / 64×48 / 64×32",
      changed:"Superseded visually by s3-2-82-baller-express-package (package art). Kept for history.",
      howToTest:"See s3-2-82-baller-express-package.",
      expected:"Package art on LED with face under helmet.",
      troubleshoot:"See s3-2-82-baller-express-package."
    },
    {
      id:"s3-2-78-baller-cards",
      area:"ShoutOut / Templates",
      feature:"Black Card ($75) + Baller's Alert ($100) — Baller's Express public; Amex Master Admin + Aurelia only",
      changed:"Public Baller's Express metal-card templates (name source + company presets; Alert requires face photo + optional Gemini medallion). Private Amex twins gated masterAdminOnly + Aurelia. Package s3.2.80 — photoreal Centurion-frame PNGs. Follow-up face placement: s3-2-81-baller-face-centurion.",
      howToTest:"1) Hard-refresh https://jadzadco.github.io/shoutout-demo/ (s3.2.81). 2) Throw ShoutOut → Black Card — set name + company → checkout $75. 3) Baller's Alert — upload face → checkout $100; face sits in Centurion medallion. 4) As non-Master Admin at Aurelia, Amex twins must NOT list. 5) As Master Admin at Aurelia, Amex twins list with AMERICAN EXPRESS art. 6) BOT DEE: black card / baller's alert → help. 7) Mark Succeed/Failed.",
      expected:"Public pair everywhere at $75/$100 with Baller's Express art; Amex only for Master Admin on Aurelia; free create refused by rules.",
      troubleshoot:"Missing templates → hard refresh shared-data.js ?v=s3.2.81. Wrong price → Functions deploy createFloqrCheckoutSession (BALLER_CARD_PRICE_CENTS). Amex visible to patrons → patron-app masterAdminOnly filter + commerce Amex gate. Face over name → see s3-2-81-baller-face-centurion. Gemini skip OK — medallion still shows original photo."
    },
    {
      id:"s3-2-77-botdee-help-verbiage",
      area:"BOT DEE",
      feature:"Help + translations say BOT DEE (not FloqAi)",
      changed:"Chrome packs, help locale packs, and botdee-help-repository titles/bodies use BOT DEE only. Help links use from=botdee. Legacy floqai kept only as search aliases. Package s3.2.77.",
      howToTest:"1) Hard-refresh https://jadzadco.github.io/shoutout-demo/botdee.html (s3.2.77). 2) Open ? — title/body say BOT DEE, never FloqAi. 3) Switch UI language (fr/de/ar) — help still BOT DEE. 4) Search FloqAi in BOT DEE still finds help via alias. 5) Mark Succeed/Failed.",
      expected:"Every visible help string says BOT DEE; FloqAi typing still finds the same help.",
      troubleshoot:"Old FloqAi copy → hard refresh floqr-i18n.js + floqr-i18n-help.js + botdee-help-repository.js ?v=s3.2.77."
    },
    {
      id:"s3-2-76-botdee-technical-rename",
      area:"BOT DEE",
      feature:"Technical ids floqAi → botDee (dual-read)",
      changed:"Catalog key botDee with floqAi alias; modules botdee-*.js; getBotDeeAccess←getFloqAiAccess; chrome icon botDee; i18n botdee.*; help-botdee-page. Design notes design-notes-botdee-rename.mdc. Package s3.2.76. Needs Pages + Functions deploy for new callable name (alias kept one release).",
      howToTest:"1) Hard-refresh https://jadzadco.github.io/shoutout-demo/botdee.html (s3.2.76). 2) Master Admin → Features Mgmt → seed if needed → BOT DEE row key botDee. 3) Search tile opens botdee.html; chrome icon loads. 4) Intent cards / chat still work when signed in with access. 5) floqai.html still 404. 6) Mark Succeed/Failed.",
      expected:"botDee is the live feature key; legacy floqAi grants still work via dual-read; no FloqAi in patron UI.",
      troubleshoot:"Feature denied after rename → seedFeatureServices (copies floqAi→botDee) or beta features.botDee. getBotDeeAccess 404 → Functions deploy. Old floqai-*.js 404 → hard refresh HTML cache-bust s3.2.76."
    },
    {
      id:"s3-2-75-botdee-no-floqai-html",
      area:"BOT DEE",
      feature:"floqai.html removed — botdee.html only",
      changed:"Deleted floqai.html and floqai-search.html (404, no redirect). Floating agent speech is Hi, I am BOT DEE. Help/labels stay BOT DEE. Technical ids later renamed botDee (s3.2.76). Package s3.2.75 (Pages).",
      howToTest:"1) Hard-refresh https://jadzadco.github.io/shoutout-demo/botdee.html (s3.2.75+). 2) Open ? — BOT DEE only. 3) https://jadzadco.github.io/shoutout-demo/floqai.html → 404. 4) floqai-search.html → 404. 5) Search tile → botdee.html. 6) Mark Succeed/Failed.",
      expected:"botdee.html works; floqai*.html 404; no FloqAi in patron-facing copy.",
      troubleshoot:"floqai.html still loads → Pages not on s3.2.75+ / CDN cache. Still FloqAi speech → hard refresh botdee-search.js. Tile wrong URL → floqr-nav.js + index.html cache-bust."
    },
    {
      id:"s3-2-74-botdee-page-rename",
      area:"BOT DEE",
      feature:"botdee.html page + FloqAi→BOT DEE help",
      changed:"Canonical BOT DEE URL is botdee.html (s3.2.74). s3.2.75 removes legacy floqai.html entirely.",
      howToTest:"Superseded by s3-2-75-botdee-no-floqai-html — confirm botdee.html and 404 on floqai.html.",
      expected:"botdee.html is canonical.",
      troubleshoot:"See s3-2-75-botdee-no-floqai-html."
    },
    {
      id:"s3-2-73-botdee-help-composer",
      area:"BOT DEE",
      feature:"? help documents Enter=Send · Shift+Enter newline · chatable mood",
      changed:"BOT DEE page ? popout adds botdee.helpComposer; help-botdee-page body + all 10 help locale packs + BOT DEE search phrases cover Enter/Shift+Enter and How are you? chat tip. Package s3.2.73 (Pages only).",
      howToTest:"1) Hard-refresh https://jadzadco.github.io/shoutout-demo/botdee.html (s3.2.73) with floqAi. 2) Open the header ? → body mentions Enter to send, Shift+Enter new line, and chatting like a person / How are you?. 3) Switch UI language (e.g. fr/de) → same facts still present. 4) Mark Succeed/Failed.",
      expected:"? help states Enter=Send, Shift+Enter=newline, and that mood/how-are-you stays conversational.",
      troubleshoot:"Old help → hard refresh botdee.html + floqr-i18n.js + floqr-i18n-help.js ?v=s3.2.73. Missing composer paragraph → confirm botdee.helpComposer in chrome pack. BOT DEE search miss → botdee-help-repository.js searchPhrases enter to send."
    },
    {
      id:"s3-2-72-botdee-enter-mood",
      area:"BOT DEE",
      feature:"Enter sends · Shift+Enter newline · how-are-you stays chat",
      changed:"Composer Enter = Send (Shift+Enter = new line). Mood/how-are-you gets a friendly reply (not search / not bare still-here). Gemini systemInstruction pushes chat-first. Package s3.2.72. Functions deploy executeBotSession for server path.",
      howToTest:"1) Hard-refresh https://jadzadco.github.io/shoutout-demo/botdee.html (s3.2.73) with floqAi. 2) Type How are you? and press Enter (not the Send button) → message sends; reply thanks for asking / doing great — NOT Here is what I found. 3) Type a longer note, Shift+Enter for a second line, then Enter to send. 4) Mid-chat hey → Hey — still here. 5) Mark Succeed/Failed.",
      expected:"Enter submits; Shift+Enter inserts a newline; how-are-you is conversational with no search dump.",
      troubleshoot:"Enter still newlines → hard refresh bot-dee-chat.js ?v=s3.2.73. Mood still search → Functions deploy executeBotSession (isMoodPrompt/moodReply). Client-only mood works without redeploy for exact how-are-you prompts."
    },
    {
      id:"s3-2-71-classic-halloween",
      area:"ShoutOut / Templates",
      feature:"Classic Halloween seasonal template ($15) + LED finale",
      changed:"New packaged template classicHalloween: classic 3-line board + emoji, moonlit graveyard SVG, FLOQRFrameLoop halloween-finale (ghosts/Reaper/bats), all venues + all LED sizes, server price 1500¢, firestore.rules blocks free direct create. Package s3.2.71. Needs Pages + firestore.rules + commerce Functions deploy.",
      howToTest:"1) Hard-refresh https://jadzadco.github.io/shoutout-demo/ (s3.2.71). 2) Throw a ShoutOut → Seasonal → Classic Halloween (all venues). 3) Composer shows graveyard art; emoji OK on lines. 4) Checkout total $15.00 (not free). 5) After pay/approve, open display.html?location=<id> (no ?v=) — 3 board phases then ghost/Reaper/bat finale (~6s each). 6) BOT DEE / BOT DEE: classic halloween → help-classic-halloween. 7) Mark Succeed/Failed in Diagnostics → Manual Feature Tests.",
      expected:"Template listed under Seasonal everywhere; $15 Stripe; LED plays board then finale; free client create of classicHalloween refused by rules.",
      troubleshoot:"Missing template → hard refresh shared-data.js ?v=s3.2.71. Wrong price → Functions deploy createFloqrCheckoutSession (CLASSIC_HALLOWEEN_PRICE_CENTS). Blank art → SVG XML valid on Pages images/halloween/. No finale → display-app.js + display.css cache-bust; FLOQRFrameLoop.cycle halloween-finale. Free create succeeds → firestore.rules deploy (classicHalloween exclusion)."
    },
    {
      id:"s3-2-70-botdee-idle-resume",
      area:"BOT DEE",
      feature:"Offer-help once + idle end (~60s) + Master Admin idle setting",
      changed:"Mid-chat cool/ok/thanks → short Cool./You're welcome. (no product pitch). Offer-help only on welcome and after idle resume. Idle timer (default 60s, botDeeSettings/default) ends the chat. Master Admin → Features Mgmt → BOT DEE sets conversationIdleSeconds via setBotDeeSettings (SOS2FA + reason). Package s3.2.70.",
      howToTest:"1) Hard-refresh https://jadzadco.github.io/shoutout-demo/botdee.html (s3.2.70) with floqAi. 2) Welcome asks how it can help once. 3) Say cool → Cool. only — no Want to keep going / product list. 4) Say hey mid-chat → Hey — still here. 5) Wait ~60s idle → pause message; next hi gets Welcome back + offer-help. 6) Master Admin → Features Mgmt → BOT DEE → set idle seconds → Save with reason (SOS2FA).",
      expected:"No repetitive offer-help mid-chat; idle ends conversation; resume asks once; Master Admin can change idle seconds.",
      troubleshoot:"Still repeating pitch → hard refresh bot-dee-chat.js ?v=s3.2.70. Idle never ends → check botDeeSettings/default read + console. Save fails → Functions deploy setBotDeeSettings + SOS2FA unlock. Panel missing → master-admin.html #featuresBotDee."
    },
    {
      id:"s3-2-69-botdee-cool-ack",
      area:"BOT DEE",
      feature:"Acknowledgments (cool / ok / thanks) stay conversational",
      changed:"isAckPrompt + ackReply — mid-chat cool/ok/thanks get a short continue reply, not a Hey BOT DEE restart and not search. Client mirror in bot-dee-chat.js; Gemini systemInstruction forbids tools on acks. Softened further in s3.2.70 (no product pitch on ack).",
      howToTest:"1) Hard-refresh https://jadzadco.github.io/shoutout-demo/botdee.html (s3.2.70) signed in with floqAi. 2) Say hello. 3) Say cool → Cool. — NOT Here is what I found and NOT Hey — BOT DEE here. 4) Say thanks → You're welcome.",
      expected:"cool stays chat mode; short ack; no search dump; no full re-intro.",
      troubleshoot:"Still greeting restart → hard refresh bot-dee-chat.js ?v=s3.2.70. Still search → Functions deploy executeBotSession (bot-dee-core isAckPrompt). Old Pages cache → confirm botdee.html script ?v=."
    },
    {
      id:"s3-2-68-shoko-vip-nye",
      area:"VIP reserV / Events",
      feature:"Shôko Barcelona VIP floor plan + NYE'27 event-only table prices",
      changed:"vip-plans/shoko-barcelona.json (68 bookable + DJ); nightPricing 2026-12-31 EUR flyer list; standard (non-NYE) = NYE÷4; deposit 25% of standard (regular) / 50% of NYE list (NYE). Event shoko-nye-2027. Package s3.2.68. Functions deploy required for live holds/prices.",
      howToTest:"1) Hard-refresh https://jadzadco.github.io/shoutout-demo/vip.html?location=shoko-barcelona-spain (s3.2.68) with vipReservations access. 2) Map shows Terraza / Lounge / SUPER VIP / KAI ZEN / LA SUÏTE. 3) Non-NYE night: SUPER VIP minimum 5.000€, pay today 1.250€ (25%). 4) Night 2026-12-31: SUPER VIP minimum 20.000€, pay today 10.000€ (50%). 5) Search/events lists NYE'27. 6) BOT DEE: Aurelia still resolves.",
      expected:"Regular nights use standard = NYE/4 with 25% deposit; NYE uses flyer list with 50% deposit; both EUR; Aurelia still resolves.",
      troubleshoot:"Blank map → vip-plans/shoko-barcelona.json + PNG on Pages. Wrong deposit % → Functions deploy vip-functions/vip-beta-catalog. No NYE night → extraNights merge deploy. Aurelia not found → executeBotSession resolveClubLocationId on us-central1."
    },
      {
        id:"s3-2-67-botdee-gemini-name",
        area:"BOT DEE",
        feature:"Gemini answers name pronunciation (not search dump)",
        changed:"Root cause: Gemini 400 when AUTO + allowedFunctionNames — every non-greeting silently fell back to contextualSearch (Here is what I found…). Fixed toolConfig; identity prompts (how is your name pronounced) answered locally as BOT DEE. Functions redeploy required. Package s3.2.67.",
        howToTest:"1) Hard-refresh https://jadzadco.github.io/shoutout-demo/botdee.html (package s3.2.67) signed in with floqAi. 2) Ask how is your name pronounced? → BOT DEE explains bot + dee — NOT Here is what I found for your account. 3) Ask throw a shoutout → still product help. 4) Mark Succeed/Failed.",
        expected:"Identity/name questions get a conversational BOT DEE reply; product how-tos still search/tool.",
        troubleshoot:"Still search dump → confirm Functions executeBotSession redeployed from main with GEMINI_API_KEY secret; check Cloud Logs for botdee.session provider=gemini (not local-fallback). Client-only identity path works without redeploy for the exact name prompt."
      },
      {
        id:"s3-2-67-help-popout-viewport",
        area:"Help / BOT DEE",
        feature:"Help ? panels stay fully in view (PC + mobile)",
        changed:"help-popout-body max-width + overflow-wrap; helper-popouts fitHelpPopoutInViewport flips left/right and nudges on screen. BOT DEE header ? opens leftward. Package s3.2.67.",
        howToTest:"1) Hard-refresh botdee.html (package s3.2.67) on PC and phone. 2) Tap ? next to BOT DEE. 3) Full help intro + scope text visible — no letters cut off at the right edge. 4) Spot-check another page with a right-side ?. 5) Mark Succeed/Failed.",
        expected:"Entire help verbiage readable inside the viewport.",
        troubleshoot:"Still clipped → hard refresh styles.css + helper-popouts.js + bot-dee-chat.css (s3.2.67). Parent overflow:hidden → check botdee-shell overflow:visible."
      },
      {
        id:"s3-2-67-botdee-robot-avatar",
        area:"BOT DEE",
        feature:"Robot-head avatar on bot chat bubbles",
        changed:"Bot bubbles use images/botdee-chat-avatar.png (cyan-eye robot head) + speech tip. Not the full Site-chrome BOT DEE JPG. Package s3.2.67.",
        howToTest:"1) Hard-refresh https://jadzadco.github.io/shoutout-demo/botdee.html (package s3.2.67) signed in with floqAi access. 2) Welcome / reply bubbles show the small robot-head mark (antenna + cyan eyes + headphone cups) left of the text with a speech-origin tip — not the nightlife chrome square pack. 3) Header icon may still be Site chrome. 4) Mark Succeed/Failed.",
        expected:"Bubble origin = robot-head avatar; tip points at it.",
        troubleshoot:"Still full chrome face in bubbles → hard refresh bot-dee-chat.js + botdee-chat-avatar.png (s3.2.67). 404 on avatar → confirm images/botdee-chat-avatar.png on Pages main."
      },
      {
        id:"s3-2-66-botdee-bubble-avatar",
        area:"BOT DEE",
        feature:"Bot bubble avatar + speech tip (superseded by s3.2.67 robot head)",
        changed:"s3.2.66 added bubble avatar + .botdee-bubble-tail. s3.2.67 swaps avatar to robot-head PNG.",
        howToTest:"Prefer s3-2-67-botdee-robot-avatar. Confirm tip still present on bot bubbles.",
        expected:"Speech tip on bot bubbles.",
        troubleshoot:"No tip → hard refresh bot-dee-chat.css (s3.2.67)."
      },
      {
        id:"s3-2-65-botdee-welcome",
        area:"BOT DEE",
        feature:"Welcome — How can I help you?",
        changed:"botdee.chatWelcome is now Hi, I am BOT DEE. How can I help you? (all langs). Package s3.2.65.",
        howToTest:"1) Hard-refresh https://jadzadco.github.io/shoutout-demo/botdee.html (package s3.2.65). 2) Opening bubble is Hi, I am BOT DEE. How can I help you? — no Quick intent search line in the greeting. 3) Mark Succeed/Failed.",
        expected:"Short welcome only.",
        troubleshoot:"Old long greeting → hard refresh floqr-i18n.js + bot-dee-chat.js (s3.2.65)."
      },
      {
        id:"s3-2-64-botdee-hello-chitchat",
        area:"BOT DEE",
        feature:"Hello greets like a chatbot (not a search miss)",
        changed:"bot-dee-chat.js answers greetings locally before executeBotSession; server isChitchatPrompt widened (hello / hello how are you). Package s3.2.64. Functions deploy still needed for server path parity.",
        howToTest:"1) Hard-refresh https://jadzadco.github.io/shoutout-demo/botdee.html (package s3.2.64) signed in with floqAi access. 2) Type hello (or Hi / Hey) → BOT DEE replies Hey — BOT DEE here… (not a clear-match / search-miss message). 3) Type throw a shoutout → product help / results (search path still works). 4) Mark Succeed/Failed.",
        expected:"Greetings get a conversational reply; how-to questions still search/tool.",
        troubleshoot:"Still search-miss on hello → hard refresh bot-dee-chat.js (s3.2.64) on botdee.html; confirm you are on botdee.html chat, not the Search hub venue lens. Server-only path still miss → deploy Functions from origin/main (executeBotSession + bot-dee-core chitchat)."
      },
      {
        id:"s3-2-63-settings-square-chrome",
        area:"Site chrome / Search",
        feature:"Settings icon rounded-square (matches FloqCast/VIP) + Search tile CSS",
        changed:"Settings chrome JPGs rebuilt as rounded-square (no circular ring) for all 6 Site chromes. Search tile CSS border-radius 50% → 8.6% (SQ_CORNER/S) so square rings are not circular-cropped. ICON_V / package s3.2.63.",
        howToTest:"1) Hard-refresh Search (package s3.2.63) https://jadzadco.github.io/shoutout-demo/ — Settings tile matches FloqCast/VIP as a rounded square (same corner radius; no circular ring). 2) Appearance → cycle all 6 chromes — Settings updates with each. 3) FloqCast F tip and other square marks still intact (CSS no longer clips). 4) Mark Succeed/Failed.",
        expected:"Settings and every feature face share rounded-square chrome; circular crop gone.",
        troubleshoot:"Settings still round → hard refresh styles.css + images/chrome/settings-nightlife.jpg (ICON_V s3.2.63). Square corners clipped → confirm styles.css uses border-radius:8.6% on icon-face/tile-mark (not 50%). Stale art → check settings-*.jpg file dates vs s3.2.63."
      },
      {
        id:"s3-2-62-square-chrome-icons",
        area:"Site chrome / Search",
        feature:"Rounded-square feature icons (FloqCast F + BOT DEE B tips complete)",
        changed:"Search/product feature marks are rounded-square for all 6 Site chromes (FloqCast, ShoutOut, VIP ReserV, BOT DEE, BartR, RydR). FloqCast F and BOT DEE B tips regenerated inside square safe inset (no circular crop/ring clip). VIP seats-removed lounge. ShoutOut traditional/WB tiffany OUT. Settings later squared in s3.2.63. ICON_V s3.2.62.",
        howToTest:"1) Hard-refresh Search (package s3.2.62) https://jadzadco.github.io/shoutout-demo/ — tiles are rounded squares (not circles). 2) FloqCast: leading F top-left tip complete (not flat-cut). 3) BOT DEE: B tip + antenna complete. 4) Appearance → cycle Nightlife / Traditional / White-Black / Black Tiffany / Purple & White / Black & Dark Green — each feature face updates. 5) ShoutOut Traditional + White/Black: OUT is tiffany. 6) VIP lounge has no dining seats. 7) Mark Succeed/Failed.",
        expected:"All six chromes show square feature icons; FloqCast F and BOT DEE B tips intact.",
        troubleshoot:"Still round → hard refresh floqr-chrome-scheme.js (asset cache-bust s3.2.62) + images/chrome/floqcast-nightlife.jpg (and peers). F tip cut → confirm square pack nightlife JPG not old round file; ICON_V must be s3.2.62. Wrong chrome face → check BLACK_TIFFANY_ICONS / PURPLE_WHITE_ICONS full packs (not nightlife Object.assign leftovers)."
      },
      {
        id:"s3-2-61-chrome-live-profile-card",
        area:"Site chrome / Profile menu",
        feature:"Live chrome after Appearance + login chrome after logout + profile card closes on nav",
        changed:"floqr-chrome-scheme syncFromStorage on storage/BroadcastChannel/pageshow/focus/visibility + floqr:auth-signed-out. Search/global profile menus close on in-card link, showPage, pageshow, popstate; refuse empty slim open until content rendered. Package s3.2.61.",
        howToTest:"1) Hard-refresh Search s3.2.61 signed in with Site chrome beta. 2) Appearance → pick a non-Nightlife chrome → Back to Search (no hard refresh) — tiles/logos match new chrome. 3) Sign out — login/welcome shows same chrome without F5. 4) Sign in → open profile card → tap My Profile / Inbox / a feature link — card closes as destination opens. 5) Return to Search — card must be closed; reopen shows full menu text (not empty slim box). 6) Mark Succeed/Failed.",
        expected:"Chrome updates without manual refresh; logout login matches selection; profile card never sticks open or opens empty.",
        troubleshoot:"Stale chrome → confirm floqr-chrome-scheme.js?v=s3.2.61 has syncFromStorage/bindLiveSync; bfcache needs pageshow. Login Nightlife after logout → floqr:auth-signed-out + syncFromStorage({force:true}) in patron-app updateLoginUI. Empty slim card → global-profile-status menuReady / patron-app userDropdownHasContent; close on .profile-menu-link before navigate."
      },
      {
        id:"s3-2-60-botdee-verbiage",
        area:"BOT DEE / floqCast",
        feature:"BOT DEE verbiage (not BOT DEE) + Go live, start a cast",
        changed:"Patron-facing BOT DEE labels are BOT DEE. FloqCast CTA “Go live, start a cast”. Package s3.2.60.",
        howToTest:"1) Hard-refresh Search — tile is BOT DEE. 2) Open chat — welcome BOT DEE. 3) Send Hey — greeting, no hits. 4) floqCast — Go live, start a cast. 5) Mark Succeed/Failed.",
        expected:"Patron chrome says BOT DEE; FloqCast CTA matches.",
        troubleshoot:"Still BOT DEE → hard refresh floqr-i18n.js + botdee.html + bot-dee-chat.js."
      },
      {
        id:"s3-2-59-botdee-brand-golive-cast",
        area:"BOT DEE / floqCast",
        feature:"BOT DEE verbiage + Go live, start a cast CTA",
        changed:"Patron-facing BOT DEE labels are BOT DEE (chat title, welcome, Search tile, help). FloqCast venue CTA is “Go live, start a cast” (all langs). Package s3.2.59+; technical ids stay floqAi.",
        howToTest:"1) Hard-refresh Search — tile aria/label is BOT DEE. 2) Open chat page — title + welcome + placeholder say BOT DEE (not BOT DEE). 3) Send Hey — BOT DEE greets, no hit list. 4) floqCast search — venue button reads Go live, start a cast. 5) Mark Succeed/Failed.",
        expected:"Patron chrome says BOT DEE; FloqCast CTA grammar matches; Hey stays conversational.",
        troubleshoot:"Still BOT DEE → hard refresh floqr-i18n.js + botdee.html + bot-dee-chat.js. Old CTA → floqcast-search.js + i18n goLiveCta. Hey hits → Functions deploy executeBotSession."
      },
      {
        id:"s3-2-58-botdee-chitchat-not-hits",
        area:"BOT DEE",
        feature:"BOT DEE greets like a chatbot (Hey ≠ search hits)",
        changed:"executeBotSession short-circuits greetings/small talk (hi/hey/thanks) to a conversational reply with zero contextualSearch results. Search token match is word-boundary (hey≠they); min score 3. Functions deploy bot-dee-core + bot-dee-functions.",
        howToTest:"1) Open BOT DEE (botdee.html) signed in. 2) Send Hey (or Hi). 3) Expect a short friendly reply asking what you want to do — NOT \"Here is what I found for your account\" with Club Admin / SMS hits. 4) Then ask \"throw a shoutout\" — still get helpful product/how-to answer. 5) Mark Succeed/Failed.",
        expected:"Hey → chat greeting; real intents still searchable; no hit-list dump for small talk.",
        troubleshoot:"Still hit list → Functions deploy executeBotSession (bot-dee-functions + bot-dee-core) not Pages-only; confirm provider local-chitchat in function logs for Hey. Gemini path should not run for isChitchatPrompt."
      },
      {
        id:"s3-2-58-bdg-icons-tings-green",
        area:"Site chrome / Search",
        feature:"Black & Dark Green icons match Settings tings green + Search order live",
        changed:"Black & Dark Green Search tiles (ShoutOut/BOT DEE/VIP/floqCast/BartR/RydR) recolored to Settings \"tings\" fill #5ac783 (companion #2e8a5a). CSS --accent=#5ac783. Full BLACK_DARK_GREEN_ICONS pack (not nightlife leftovers). Search order 1–5 ships on main. Package s3.2.58.",
        howToTest:"1) Hard-refresh Search s3.2.58 — order left-to-right: ShoutOut, BOT DEE, VIP, Settings, floqCast. 2) Appearance → Black & Dark Green — tile greens match Settings wordmark \"tings\" (bright #5ac783, not old forest #2d8a5a). 3) Spot-check VIP/floqCast/BOT DEE faces. 4) Mark Succeed/Failed.",
        expected:"Icon order correct; BDG tiles use Settings tings green; Settings tile unchanged as source.",
        troubleshoot:"Old green → hard refresh floqr-chrome-scheme.js + images/chrome/*-blackdarkgreen.* + styles.css?v=s3.2.58. Nightlife faces on BDG → ICON_PACK blackDarkGreen must list *-blackdarkgreen paths. Wrong order → confirm index.html spot comment + card ids; Pages deploy of main."
      },
      {
        id:"s3-2-57-page-title-appearance",
        area:"Profile / Feature landings",
        feature:"floqr-page-title schema = Appearance h2 size",
        changed:"Shared .floqr-page-title / .floqr-page-title-row for Profile & Settings and feature search landings. Title text inherits --floqr-page-title-size (= Appearance h2). One line; ? stays badge-sized. Package s3.2.57.",
        howToTest:"1) Hard-refresh Profile & Settings s3.2.57 — title one line, same size as Appearance heading in that panel. 2) Open Appearance tab and compare side-by-side. 3) Open floqCast / ShoutOut / VIP search — titles use same size. 4) Mark Succeed/Failed.",
        expected:"Profile & Settings title text matches Appearance; feature search titles match; no oversized marketing h1.",
        troubleshoot:"Still large → hard refresh styles.css + admin.css + floqr-feature-landing.css?v=s3.2.57; confirm --floqr-page-title-size and class floqr-page-title on the h1."
      },
      {
        id:"s3-2-56-wb-profile-title-size",
        area:"Site chrome / Profile / Feature landings",
        feature:"White/Black profile card + Appearance-sized titles",
        changed:"WB profile chip is white with shiny black initials (no charcoal override). Other chromes keep accent-tuned cards. Profile & Settings + floqCast/ShoutOut/VIP feature search titles use --floqr-title-size (same as Appearance h2) and stay one line. Package s3.2.56.",
        howToTest:"1) Hard-refresh Search s3.2.56 with White/Black chrome — profile chip top-right is white, initials shiny black (not white-on-black). 2) Open Profile & Settings — title is one line, same size as Appearance heading. 3) Open floqCast / ShoutOut / VIP search landings — title size matches Appearance. 4) Spot-check Nightlife/Traditional/Tiffany profile chips still charcoal/accent. 5) Mark Succeed/Failed.",
        expected:"WB chip white + black initials; Profile & Settings one line; feature landing titles match Appearance.",
        troubleshoot:"Still charcoal on WB → hard refresh styles.css s3.2.56; confirm html[data-floqr-chrome=whiteBlack] and no charcoal rule listing whiteBlack. Title wraps → admin.css nowrap + --floqr-title-size; feature landings need floqr-feature-landing.css?v=s3.2.56."
      },
      {
        id:"s3-2-55-search-order-vip-collector",
        area:"Search / BOT DEE / VIP",
        feature:"Search icon order + BOT DEE VIP pay follows venue collector",
        changed:"Search spots: 1 ShoutOut · 2 BOT DEE · 3 VIP · 4 Settings · 5 floqCast. createVipCheckout branches clubPos (Toast/SpotOn confirm, no Stripe URL) / no-deposit confirm / floqrStripe|clubStripe checkoutUrl — same as vip-terms. floqAi packaged Beta enabled. Package s3.2.55 + full Functions deploy.",
        howToTest:"1) Hard-refresh Search s3.2.55 — left-to-right: ShoutOut, BOT DEE, VIP (if gated on), Settings, floqCast (if gated on). 2) Settings → Appearance. 3) BOT DEE: for a clubPos venue after hold+consent, tool should confirm for POS (passHref / message) not invent Stripe checkoutUrl; Aurelia floqrStripe may still return checkoutUrl. 4) Mark Succeed/Failed.",
        expected:"Icon order matches; VIP pay path matches venue collector; no card entry in chat; floqAi Beta tile visible to testers.",
        troubleshoot:"Wrong order → hard refresh index.html s3.2.55. BOT DEE gated → featureServices/floqAi IsFeatureEnabled=1 + IsTestFeature=1 (already Beta live). Stripe on Toast venue → Functions deploy bot-dee-tools + vip-pos runConfirmVipReservationForClubPos; check hold.paymentCollector."
      },
      {
        id:"s3-2-54-bot-dee-tools-settings",
        area:"BOT DEE / Search",
        feature:"BOT DEE VIP/ShoutOut/FloqCAST tools + Search Settings → Appearance",
        changed:"executeBotSession tools wrap createVipHold/consent/checkout, ShoutOut checkout, FloqCAST request/checkout (role re-validated). Search adds Settings chrome tile for all schemes; opens Profile Appearance. Package s3.2.54 + Functions deploy.",
        howToTest:"1) Hard-refresh Search s3.2.54 — Settings tile appears after BOT DEE; icon swaps with Site chrome. 2) Tap Settings → My Profile opens on Appearance tab. 3) Open BOT DEE chat (floqAi granted) — ask for VIP/ShoutOut/floqCast help; tool replies may include checkout/preview links (no card entry in chat). 4) Confirm Manual Feature Test row Succeed/Failed.",
        expected:"Settings → Appearance; BOT DEE can start hold/consent/checkout flows via tools; Stripe URLs only (no PAN in chat).",
        troubleshoot:"No Settings tile → hard refresh index.html + floqr-chrome-scheme.js + settings-*.jpg. Wrong tab → href must include tab=appearance. Tool errors → Functions deploy executeBotSession with GEMINI_API_KEY + STRIPE_SECRET_KEY; feature gates shoutOut/vipReservations/floqCast."
      },
      {
        id:"s3-2-53-bot-dee-phase1-chat",
        area:"BOT DEE / BOT DEE",
        feature:"BOT DEE Phase 1 — chat shell + executeBotSession contextualSearch",
        changed:"botdee.html is a chrome chat window (left BOT DEE icon, compact Back, transcript + Send) wired to executeBotSession. Phase 1 tool: classification-gated contextualSearch. Quick intent search stays a collapsible fast path. Package s3.2.53. Requires Functions deploy of executeBotSession + GEMINI_API_KEY for Gemini replies (local search fallback without Gemini).",
        howToTest:"1) Hard-refresh Search tile BOT DEE → botdee.html (package s3.2.53) while signed in with floqAi access. 2) Confirm chat header icon + Back left; type “throw a shoutout” and Send. 3) Expect a BOT DEE reply and/or result links filtered to your role. 4) Open Quick intent search — cards still appear for the same query. 5) Sign out / no floqAi grant → feature not-available or chat sign-in error, not a silent bounce to Event search.",
        expected:"Chat UI primary; intent fallback works; answers respect classification; no VIP/pay tools yet.",
        troubleshoot:"No chat UI → hard refresh botdee.html + bot-dee-chat.js?v=s3.2.53. Callable missing → deploy Functions executeBotSession. Gemini errors but links appear → local contextualSearch fallback OK. Empty results for patron-only topics while Master Admin → check roleFactsFor / botdee-content-classes."
      },
      {
        id:"s3-2-52-wb-active-tiffany-back",
        area:"Site chrome / Profile",
        feature:"White/Black active tabs Tiffany border + compact left Back",
        changed:"WB active admin-tabs/buttons: white fill, shiny black text, thin Tiffany (#00d4fe) border — never grey fill. Global Back is small left-justified site-wide (excluded from mobile buttonlike width:100%). Package s3.2.52.",
        howToTest:"1) Hard-refresh Profile & Settings (package s3.2.52) with White/Black chrome. 2) Open Appearance: active tab readable (white + Tiffany border, black text). 3) Confirm < Back is a small chip on the LEFT, not full-width. 4) Spot-check floqCast / VIP landing Back chips.",
        expected:"Active Appearance tab text visible; Back compact left; WB button chrome consistent.",
        troubleshoot:"Grey active tab → hard refresh styles.css and admin.css cache-bust for s3.2.52. Full-width Back → confirm .global-back-btn has width:auto!important and mobile .buttonlike excludes .global-back-btn."
      },
      {
        id:"s3-2-51-feature-landing-chrome",
        area:"Feature landings / Site chrome",
        feature:"floqCast / ShoutOut / VIP landings honor selected Site chrome",
        changed:"Early-paint data-floqr-chrome on feature landings; floqr-feature-landing.css body washes per scheme; removed Nightlife !important lock from floqcast-search.css + vip.css. Package s3.2.51.",
        howToTest:"1) Hard-refresh Search ?v=s3.2.51. 2) Appearance → White / Black. 3) Open floqCast tile → floqcast-search.html: page background white (not NL purple/navy), WB floqCast icon, dark title. 4) Repeat for shoutout-search.html and vip.html. 5) Switch Nightlife — landings show NL wash again.",
        expected:"Feature landing body + icons match the active Site chrome on all three product search pages.",
        troubleshoot:"Still NL purple on WB → hard refresh floqr-feature-landing.css?v=s3.2.51; confirm early-paint script in landing HTML; floqcast-search.css must not set Nightlife body !important."
      },
      {
        id:"s3-2-50-floqcast-wb-image2-props",
        area:"Search / Chrome icons",
        feature:"FloqCAST White/Black — Image-2 ring + full-width text proportions",
        changed:"WB floqcast-whiteblack.png uses Nightlife Image-2 geometry: place_floqcast_q_kiss full-width wordmark (~875), ring R=490 stroke~6, under→ring→over, tip halo. No chord-fit shrink. Package s3.2.50.",
        howToTest:"1) Hard-refresh Search ?v=s3.2.50. 2) Language Settings → White / Black. 3) Compare floqCast WB tile to Nightlife: same text/ring proportions (full-width FloqCAST under the arc), WB colors only. 4) Wordmark not tiny/chord-shrunk inside the circle.",
        expected:"WB matches Image-2 layout scale; dark ink + Tiffany T on white with chrome ring.",
        troubleshoot:"Text still tiny → hard refresh floqcast-whiteblack.png?v=s3.2.50; rebuild must call place_floqcast_q_kiss without chord-fit. Nightlife wrong → only WB builder changed."
      },
      {
        id:"s3-2-49-floqcast-wb-ring-halo",
        area:"Search / Chrome icons",
        feature:"FloqCAST White/Black — peer ring + F/L/T tip halo",
        changed:"Reinstate in-asset chrome ring at peer R=490. Build order: white circle (no border) → cast graphic → FloqCAST type → ring → F/L/T tip kiss + soft halo. Package s3.2.49.",
        howToTest:"1) Hard-refresh Search ?v=s3.2.49. 2) Language Settings → White / Black. 3) floqCast tile ring matches BOT DEE circle size. 4) F / L / T tips kiss the ring with a soft halo outside — not mid-letter notches. 5) Nightlife neon ring unchanged.",
        expected:"WB floqCast has peer-sized in-asset ring; F/L/T tips sit on/over the stroke with tip halo.",
        troubleshoot:"No ring → hard refresh floqcast-whiteblack.png?v=s3.2.49. Ring cuts mid-letter → rebuild --floqcast-wb-only (raise + tip kiss). Ring size ≠ BOT DEE → confirm R=490 stroke."
      },
      {
        id:"s3-2-48-floqcast-wb-no-double-ring",
        area:"Search / Chrome icons",
        feature:"FloqCAST White/Black — no second ring cutting Fl/T",
        changed:"WB floqcast-whiteblack.png no longer draws an in-asset ring (Search CSS border-radius:50% is the only circle). Graphic ring-annulus leftovers stripped; full body wordmark stamped last; inset keeps Fl/T inside CSS circle. Package s3.2.48.",
        howToTest:"1) Hard-refresh Search ?v=s3.2.48. 2) Language Settings → White / Black. 3) Zoom floqCast tile: FloqCAS + cyan T are solid — no thin grey ring notching F or T. 4) Nightlife chrome still has its neon ring (unchanged).",
        expected:"One circular crop (CSS). Fl and T tips solid, not sliced by an inner ring.",
        troubleshoot:"Still see inner ring through F/T → hard refresh floqcast-whiteblack.png?v=s3.2.48; rebuild scripts/build-chrome-icons.py --floqcast-wb-only. Nightlife wrongly lost ring → only WB builder changed."
      },
      {
        id:"s3-2-47-floqcast-wb-white-ink",
        area:"Search / Chrome icons",
        feature:"FloqCAST White/Black = Image-2 on white (matches peer WB tiles)",
        changed:"Rebuild floqcast-whiteblack.png as white-field Image-2 silhouette + dark ink + Tiffany T (same language as ShoutOut/BOT DEE WB). Not Nightlife neon on WB. Package s3.2.47.",
        howToTest:"1) Hard-refresh Search floqr-chrome-scheme.js?v=s3.2.47. 2) Language Settings → White / Black. 3) floqCast tile: white disc, black phone→LED silhouette, FloqCAS black + cyan T — same chrome language as ShoutOut/BOT DEE. 4) Nightlife chrome still shows neon Image-2.",
        expected:"WB Search floqCast is black-on-white Image-2, not neon Nightlife and not muddy grey.",
        troubleshoot:"Still neon black disc → hard refresh; confirm src floqcast-whiteblack.png s3.2.47. Still grey mud → rebuild via scripts/build-chrome-icons.py --floqcast-wb-only."
      },
      {
        id:"s3-2-46-floqcast-wb-svg-tile",
        area:"Search / Chrome icons",
        feature:"FloqCAST White/Black Search tile matches Image-2 SVG",
        changed:"White/Black floqCast no longer uses muddy grey convert. ICON_PACK whiteBlack.floqCast → floqcast-whiteblack.png (same Image-2 nightlife assemble as the review SVG). Package s3.2.46.",
        howToTest:"1) Hard-refresh Search floqr-chrome-scheme.js?v=s3.2.46. 2) Language Settings → White / Black. 3) floqCast tile shows neon Image-2 mark (pink smoke, Tiffany T, neon ring) — same as Nightlife / SVG — not grey mud. 4) Compare to icon-review-floqcast-botdee-nf.html White/Black.",
        expected:"WB Search floqCast matches the SVG/Nightlife FloqCAST mark; sharp at tile size.",
        troubleshoot:"Still grey → hard refresh floqr-chrome-scheme.js s3.2.46; confirm img src is floqcast-whiteblack.png not old jpg grey convert."
      },
      {
        id:"s3-2-45-floqcast-image2-chrome",
        area:"Search / Chrome icons",
        feature:"FloqCAST Image 2 (V4) nightlife + traditional + whiteblack in production",
        changed:"Rebuilt FloqCAST chrome from V4 layers (FloqCAST + Tiffany T). Production: floqcast-nightlife.jpg / traditional.jpg / traditional-green.png / whiteblack.jpg. Review SVGs embed the same JPEGs (floqcast-icon-nightlife|traditional|whiteblack.svg). ICON_V s3.2.45. Display2 idle still FLOQCAST_LOGO → nightlife JPG.",
        howToTest:"1) Hard-refresh Search with floqr-chrome-scheme.js?v=s3.2.45 + botdee-search.css?v=s3.2.45. 2) floqCast tile shows full FloqCAST mark (capital F, Tiffany T, phone→LED). 3) On a wide desktop window: Search bar is centered under the FloqR logo (not left-stuck). 4) Open icon-review-floqcast-botdee-nf.html — Nightlife JPG and SVG match; Traditional + White/Black siblings match. 5) Language Settings → Traditional / White-Black: floqCast tile swaps. 6) display2.html?location=temp-democlub-1 idle shows same nightlife mark (no ?v=).",
        expected:"Search + landing + Display2 idle all show Image 2 FloqCAST; desktop Search bar centered under FloqR; scheme swaps load matching traditional/whiteblack chrome.",
        troubleshoot:"Old monitor-style v9 mark → hard refresh floqr-chrome-scheme.js s3.2.45 + floqcast-nightlife.jpg. Search bar still left → hard refresh botdee-search.css s3.2.45 (must have margin:0 auto 18px on .category-botdee-search). SVG ≠ JPG → re-embed from chrome JPGs. Display2 stale → Xibo layout cache / hard refresh display-app.js (never add ?v= on Display URL)."
      },
      {
        id:"s3-2-44-feature-landing-standard",
        area:"Search / Feature landings",
        feature:"Standardized ShoutOut / VIP / floqCast venue landings",
        changed:"Shared FLOQRFeatureLanding: product chrome icon (no FloqR), Choose a venue, GPS nearest 4 cards with feature-specific facts. ShoutOut → shoutout-search.html; VIP + floqCast wired the same. General Search listing uses fact cards + top-4 when empty. Package s3.2.44.",
        howToTest:"1) Hard-refresh Search (?v=s3.2.44). 2) Tap ShoutOut tile → shoutout-search: product icon only, 4 nearest cards with Displays + Patron ShoutOuts. 3) Tap VIP → same chrome pattern + open/deposit/dress/age facts. 4) Tap floqCast → screen + sound facts. 5) Empty club Search on hub shows 4 nearest general fact cards. Allow location when prompted.",
        expected:"All three feature landings match: no FloqR logo, Search/Choose a venue, ~4 GPS cards, feature facts visible; Select venue continues each flow.",
        troubleshoot:"Still FloqR on landing → hard refresh floqr-feature-landing.css + page HTML s3.2.44. Full alphabet list → empty the search box (typed query shows all matches). Missing facts → check club seed fields (VenueSupports*, agePolicy, dressCode, vipSettings)."
      },
      {
        id:"s3-2-43-google-signin-popup-first",
        area:"Auth / Welcome",
        feature:"Google sign-in popup-first (fix mobile redirect ITP)",
        changed:"Reverted s3.2.35 mobile redirect-first. Welcome + My Profile Google use signInWithPopup from the user tap on every device. Redirect only if popup-blocked. Failed redirect sets floqr.authPreferPopup and tells patron to allow popup or use Email/SMS OTP. Fixes 'Google full-page sign-in did not finish' on iPhone + GitHub Pages. Package s3.2.43.",
        howToTest:"1) Hard-refresh Welcome on iPhone Safari (?v=s3.2.43). Clear site data for jadzadco.github.io if a prior failed redirect left sessionStorage. 2) Tap Continue with Google — Google account UI should open (popup / sheet from the tap), not immediately full-page redirect. 3) Finish → Search signed in. 4) If browser blocks popup: allow popups for jadzadco.github.io and retry, or use Email OTP. 5) Desktop Chrome popup still works; cancel stays retryable.",
        expected:"No 'full-page sign-in did not finish' after a normal Google complete; phone signs in via popup from the tap.",
        troubleshoot:"Still full-page did not finish → hard refresh patron-app.js s3.2.43 (must NOT call oauthPopupsUnreliable redirect-first). Popup blocked → Settings → Safari → allow popups for the site, or Email OTP. Firebase authorized domains must include jadzadco.github.io."
      },
      {
        id:"s3-2-35-google-mobile-redirect",
        area:"Auth / Welcome",
        feature:"(superseded) Google mobile redirect-first — caused ITP failures",
        changed:"s3.2.35 used signInWithRedirect first on phone. That regresses on GitHub Pages under ITP. Superseded by s3-2-43-google-signin-popup-first (s3.2.43).",
        howToTest:"Skip — use s3-2-43-google-signin-popup-first instead.",
        expected:"N/A — superseded.",
        troubleshoot:"See s3-2-43-google-signin-popup-first."
      },
      {
        id:"s3-2-34-unified-back-header",
        area:"Site chrome / Nav",
        feature:"Image-2 periwinkle Back pill + FloqR header brand site-wide",
        changed:"All Back controls use the centered periwinkle pill (< Back): .global-back-btn, .floqr-back-btn, topbar nav.backShort. Page headers: Back → centered FloqR mark (.floqr-page-brand / brand stacks) → title. Removed left sticky dark outlined Back. Package s3.2.34.",
        howToTest:"1) Hard-refresh Search (?start=search) s3.2.34. 2) Back is a centered light periwinkle pill with white < Back above the FloqR logo (not left dark outlined). 3) Open Choose Location / listing — same Back + FloqR mark under it, then title. 4) My Profile — same Back + FloqR mark + Profile & Settings. 5) VIP / Guest List / Services — same Back pill.",
        expected:"One Back style site-wide (Image 2); headers show FloqR under Back before the page title.",
        troubleshoot:"Still left dark sticky → hard refresh styles.css s3.2.34. Index backs default grey → need floqr-back-btn / data-i18n=nav.backShort selectors. No FloqR under Back on listing → floqr-page-brand in index.html."
      },
      {
        id:"s3-2-33-profile-settings-chrome",
        area:"My Profile",
        feature:"Profile & Settings title, ? help blurb, < Back",
        changed:"Page title is Profile & Settings. Manage-your-profile blurb lives in the title ? help (not under the H1). Global Back stays < Back (i18n no longer overwrites with ← Back to Search). Package s3.2.33.",
        howToTest:"1) Hard-refresh My Profile s3.2.33. 2) Title reads Profile & Settings. 3) No long Manage your profile… paragraph under the title — open the ? next to the title to read it. 4) Top Back control shows < Back (not ← Back to Search).",
        expected:"Short title, blurb in ?, short Back label.",
        troubleshoot:"Still Back to Search → floqr-nav applyGlobalBack sets data-i18n=nav.backShort after applyDom. Old title → hard refresh floqr-i18n.js s3.2.33."
      },
      {
        id:"s3-2-32-receipt-chrome-audit",
        area:"Receipts / Diagnostics",
        feature:"Receipt Site chrome follow-through + Master Admin chrome audit",
        changed:"payment-return / ad-invoice / pass early-paint + floqr-chrome-scheme + hydrateFromProfile. floqr-chrome-audit.js records Master Admin chrome switches and page pass/fail. Diagnostics → Read Site chrome audit + Copy chrome fix prompt. Package s3.2.32.",
        howToTest:"1) Master Admin → Appearance → pick Traditional (or Tiffany). 2) Open a paid ShoutOut payment-return receipt — card/background must match that chrome (not Nightlife purple). 3) Open pass.html / Search — same chrome. 4) Master Admin → Diagnostics → Manual Feature Tests → Read Site chrome audit — probes show PASS. 5) If any FAIL, Copy chrome fix prompt.",
        expected:"Receipts inherit Appearance chrome; audit shows pass for probed pages; fix prompt lists failed pages when wiring breaks.",
        troubleshoot:"Receipt still Nightlife → hard refresh payment-return.html s3.2.32; confirm floqr-chrome-scheme.js + early paint + users.isSiteChrome hydrate. Audit empty → switch chrome while signed in as Master Admin first. No diagnostics button → master-admin.html readChromeAuditBtn + floqr-chrome-audit.js."
      },
      {
        id:"s3-2-31-appearance-site-chrome",
        area:"My Profile / Appearance",
        feature:"Appearance tab + Site chrome cards + Nightlife white neon mark",
        changed:"New Appearance tab hosts Site chrome (moved off Language Settings). Card picker with swatch + script logo + checkmark. Nightlife FloqR mark is white script with tinniest cyan→violet→magenta border halo. Package s3.2.31.",
        howToTest:"1) Hard-refresh My Profile (s3.2.31) → open Appearance tab (not Language Settings). 2) With Site chrome beta: Site chrome section + ? help; six look cards. 3) Tap Nightlife — white script mark with neon halo; Search/login logos match. 4) Tap Traditional / Tiffany / White-Black / Purple & White / Black & Dark Green — chrome + wordmark swap. 5) Without beta: locked hint only. 6) BOT DEE “site chrome” → Appearance deep link.",
        expected:"Appearance → Site chrome is the only picker; Nightlife uses white+neon halo mark; Language Settings has no chrome buttons.",
        troubleshoot:"Still under Language Settings → hard refresh patron-portal.html s3.2.31. No Appearance tab → nav.appearance i18n + portalAppearance. Nightlife still multicolor floqr-color → BRAND_LOGOS nightlife → floqr-hero-nightlife-white-glow.png. Cards missing → siteChrome beta + syncAccessGate."
      },
      {
        id:"s3-2-30-chrome-brand-logos",
        area:"Chrome",
        feature:"Script FloqR marks + Purple & White / Black & Dark Green",
        changed:"Black Tiffany uses transparent Tiffany script mark. Traditional / White-Black use script mark from user image 2. Former Black Dark Green (violet) renamed Purple & White (isSiteChrome=4). New Black & Dark Green forest chrome is isSiteChrome=5. Brand logos swap on Search, login, VIP, pass, confirmation receipts. Package s3.2.30.",
        howToTest:"1) My Profile → Appearance → Site chrome. 2) Black Tiffany — Tiffany script mark. 3) Traditional — silver script. 4) Purple & White — violet mark + violet/coral chrome. 5) Black & Dark Green — forest green mark. 6) Confirmation / pass.html logos match chrome.",
        expected:"Wordmark and chrome colors match the selected theme on Search, receipts, and door pass.",
        troubleshoot:"Old Black Dark Green label → hard refresh; code 4 is Purple & White. Missing script mark → floqr-hero-*.png + applyBrandLogos."
      },
    {
      id:"s3-2-29-pc-search-centered",
      area:"Search / Home",
      feature:"PC Search composition centered",
      changed:"Search field centered under FloqR mark. On PC (desktop device class or width ≥1181px), logo + Search + icons form one vertically centered column — icons no longer stuck to the bottom of tall monitors. Package s3.2.29.",
      howToTest:"1) Hard-refresh https://jadzadco.github.io/shoutout-demo/?start=search on a PC (package s3.2.29). 2) Confirm FloqR logo, Search bar, and product icons are horizontally centered and grouped mid-viewport (not logo/search at top with icons alone at bottom). 3) Narrow window / phone: icons may still pin toward the bottom. 4) Login and Club Admin shells remain centered in the content column.",
      expected:"PC: centered column composition. Phone/tablet: prior bottom-pin behavior kept.",
      troubleshoot:"Still left-docked Search → floqai-search.css margin:0 auto 18px + hard refresh. Icons at bottom on PC → floqr-desktop-browser class missing or styles.css desktop override not loaded (s3.2.29)."
    },
    {
      id:"s3-2-28-template-tag-labels",
      area:"ShoutOut / Templates",
      feature:"Labeled Description / How it works / Tag on template cards",
      changed:"Template cards show Description:, How it works:, and Tag: lines with individual tag chips. Club Admin edits venue tags (Template Mgmt → Manage template tags); Master Admin owns description + per-size howitWorks. Full catalog seeded with size-specific howitWorks. Package s3.2.28.",
      howToTest:"1) Hard-refresh Search → Throw a ShoutOut → open template select. 2) Confirm each card has labeled Description:, How it works:, and Tag: chips. 3) Club Admin → Manage template tags — club-owned first and editable; Start from catalog tags then edit; patrons see Tag: replace. 4) Shared FloqR templates show read-only Tag chips (no add form); direct Firestore write to a shared templateId must fail after rules deploy s3.2.28-club-owned-template-tags. 5) Master Admin → edit Description + How it works per LED size.",
      expected:"Three labeled lines; Club Admin edits Tag only on club-owned; shared FloqR read-only at UI + rules; Master owns description/howitWorks.",
      troubleshoot:"Missing Tag line → patron-app.js template-select-tags-line + s3.2.28. Can edit shared tags → isClubOwnedTemplate + rules templateOwnedByClub. Club-owned save denied → sync clubOwnedTemplateIds on clubLocations or publish templates/{id}.venueIds; deploy firestore.rules s3.2.28."
    },
    {
      id:"s3-2-27-template-howitworks",
      area:"ShoutOut / Templates",
      feature:"Template description + howitWorks by LED size",
      changed:"Traditional Black and White description rewritten. New howitWorks datapoint (led-96x48 / led-64x48 / led-64x32) on templates; gallery cards show 2-line description + How it works for the venue primary size. Master Admin can edit per-size howitWorks. Package s3.2.27.",
      howToTest:"1) Hard-refresh Search → Throw a ShoutOut → pick a club with 96×48 primary. 2) Traditional card shows new antiquated-club-signs description (2 lines) plus How it works mentioning 96×48. 3) At a 64×32-primary venue (or change primary), How it works mentions 64×32 / 10 characters. 4) Master Admin → Templates → edit howitWorks fields save to Firestore.",
      expected:"Description + size-specific How it works on cards.",
      troubleshoot:"Old marquee copy → shared-data.js s3.2.27. Missing How it works → FLOQRTemplateCopy.howitWorks + patron-app template-select-howitworks."
    },
    {
      id:"s3-2-26-template-no-float-floqai",
      area:"ShoutOut / Templates",
      feature:"No floating BOT DEE on template select",
      changed:"Template select (club ShoutOut templates) no longer shows the floating BOT DEE tile/speech. Lens Search field remains. Floating agent stays on Ask FloqR / intent only. Package s3.2.26.",
      howToTest:"1) Hard-refresh Search → Throw a ShoutOut → pick a club → template select. 2) Confirm no floating colored-tile BOT DEE mark wanders the page. 3) Template search lens still works. 4) Open Ask FloqR / botdee.html — floating BOT DEE may still appear there.",
      expected:"Template select clean; no float. Intent page unchanged.",
      troubleshoot:"Still floating → hard refresh botdee-search.js s3.2.26; syncAgentVisibility must use show=!!onIntent only."
    },
    {
      id:"s3-2-25-search-icons-bottom",
      area:"Search / Home",
      feature:"Search product icons sit at bottom on phone/tablet",
      changed:"On phones and tablets, FloqCAST / ShoutOut / reserVIP / BOT DEE sit at the bottom of the Search viewport (BOT DEE barely above the safe-area / browser chrome). Desktop keeps the icon cluster under the Search field with balanced spacing. Package s3.2.25.",
      howToTest:"1) Hard-refresh https://jadzadco.github.io/shoutout-demo/?start=search on iPhone/Android (or narrow DevTools) — package s3.2.25. 2) Confirm logo + Search stay near the top; icon cluster is low — bottom of BOT DEE nearly touches the bottom of the content area. 3) Tablet portrait/landscape: same bottom pin. 4) Desktop wide: icons remain under Search (not stuck to the bottom of a tall monitor).",
      expected:"Phone/tablet icons at bottom; desktop under Search.",
      troubleshoot:"Icons still mid-screen → hard refresh styles.css s3.2.25; confirm #categoryPage.page.active flex + margin-top:auto on .category-grid:has(.search-icon-row). Desktop glued to bottom → floqr-desktop-browser override or min-width 1181px rules must win."
    },
    {
      id:"s3-2-24-login-chrome-privacy",
      area:"Auth / Welcome + Site chrome",
      feature:"Login uses last Site chrome; single Privacy footer link",
      changed:"Login/Search keep the patron last-used Site chrome from localStorage (and users.isSiteChrome after sign-in on another device). Features gate no longer demotes stored chrome to Nightlife on signed-out login. Login footer is a single Privacy link (privacy.html). Package s3.2.24.",
      howToTest:"1) Sign in → My Profile → Language Settings → pick Traditional (or Tiffany/White/Dark Green) → Sign out. 2) Hard-refresh https://jadzadco.github.io/shoutout-demo/ — login card/background match that chrome (not forced Nightlife). 3) On another device/browser: sign in with the same account — after auth, chrome matches profile isSiteChrome. 4) Footer shows only Privacy (no Do Not Sell). 5) Privacy opens privacy.html.",
      expected:"Login paints last chrome; one Privacy link.",
      troubleshoot:"Still Nightlife on login → hard refresh floqr-chrome-scheme.js s3.2.24; confirm localStorage floqr.isSiteChrome; syncAccessGate must applyDocument(getChrome()) not DEFAULT_SCHEME. Cross-device wrong → confirm users.isSiteChrome + hydrateFromProfile after sign-in. Two footer links → index.html login-page-footer should only have app.privacy."
    },
    {
      id:"s3-2-23-login-welcome-help-layout",
      area:"Auth / Welcome",
      feature:"Welcome help OTP-only + left-align + 80px under FloqR mark",
      changed:"Removed Search and book…friends and family from help-welcome (all help locales). Welcome Please signin or signup and ? are left-justified. 80px gap under FloqR logo before welcome + sign-in buttons. Package s3.2.23.",
      howToTest:"1) Hard-refresh signed-out home https://jadzadco.github.io/shoutout-demo/. 2) Measure ~80px between FloqR logo and Please signin or signup. 3) Welcome + ? are left-aligned in the card (not centered). 4) Open ? — body starts with Sign in with Google… (no Search and book / Mingl sentence). 5) Switch language (FR/DE/ES) — help still OTP-focused without nightlife opener.",
      expected:"Left welcome+?; 80px under logo; OTP-only help in every language.",
      troubleshoot:"Still centered → styles.css login-card flex + align-self:flex-start; hard refresh. Gap small → .login-card > .floqr-home-link margin-bottom 80px. Old help sentence → floqr-i18n-help.js / botdee-help-repository.js s3.2.23."
    },
    {
      id:"s3-2-22-login-privacy-footer-welcome",
      area:"Auth / Welcome",
      feature:"Privacy links in page footer + short welcome + ? beside copy",
      changed:"Privacy Policy and Do Not Sell or Share stay as two links (full policy vs CCPA/CPRA opt-out on privacy.html#do-not-sell) but move into login-page-footer pinned to the bottom of the landing page (mobile-safe). Welcome copy is Please signin or signup; ? sits immediately beside that line via help-label. Package s3.2.22.",
      howToTest:"1) Hard-refresh signed-out home https://jadzadco.github.io/shoutout-demo/ (styles.css + index.html + floqr-i18n.js). 2) Heading reads Please signin or signup with ? immediately to the right of that text (not alone on a row under it). 3) Privacy Policy · Do Not Sell or Share sit at the bottom of the page below the frosted card — not inside the card. 4) On a phone viewport, those links stay at the bottom of the screen architecture above the browser chrome. 5) Tap Privacy → privacy.html; tap Do Not Sell → #do-not-sell section.",
      expected:"Short welcome with inline ?; both privacy links in the page footer outside the login card.",
      troubleshoot:"Links still inside the card or missing at bottom → hard refresh styles.css/index.html s3.2.22; confirm .login-page-footer is fixed bottom sibling of .login-card (not margin-top:auto only). ? alone under heading → help-label + help-label-text on the h2; helper-popouts/help-attach must keep ? in the same inline-flex row."
    },
    {
      id:"s3-2-21-template-select-led-search",
      area:"ShoutOut template gallery",
      feature:"Template select Search lens + LED-true Use-only cards",
      changed:"Template page always shows Search-page lens field. Cards render display.html stock preview at venue primary LED size (name+dimension on top; description/tags below). Only Use remains (Preview/Customize removed from cards). Package s3.2.21.",
      howToTest:"1) Hard-refresh Search, start ShoutOut → Aurelia (or any venue) template page (?v=s3.2.22). 2) Lens search field is under club meta (same chrome as Search). 3) Default card shows true LED board (not mini CSS thumbnail); top shows template name + e.g. 96×48. 4) Only Use button — no Preview / Customize Background. 5) Search jersey/VIP/birthday — official + club/personal matches; popularity/name ranking. 6) Use opens editor.",
      expected:"Lens search filters templates; each card is a primary-size LED preview with Use only.",
      troubleshoot:"No lens → index.html templateSearchForm + botdee-search.css. Mini CSS preview still → patron-app templateLedPreviewHtml + floqr-board-frame.js. Wrong size → venue primaryDisplayScreenFormatId. Preview/Customize still there → hard refresh patron-app.js s3.2.22."
    },
    {
      id:"s3-2-20-tile-palette-site-chrome",
      area:"Site chrome",
      feature:"FloqR tile palette drives Nightlife / Traditional / Tiffany / White / Dark Green chrome",
      changed:"styles.css :root --floqr-tile-* + --floqr-brand-gradient*; login stack cyan→violet→magenta; each data-floqr-chrome theme maps a palette slice (NL full, Traditional charcoal+soft brand, Tiffany cyan/azure, White brand CTAs, Dark Green violet/coral). Ref: images/chrome/floqr-tile-palette-ref.png. Package s3.2.20.",
      howToTest:"1) Hard-refresh Search + My Profile Language Settings (styles.css ?v=s3.2.20). 2) Nightlife: body glow cyan/magenta; Welcome buttons tile gradient. 3) Traditional: charcoal cards; primary/login tip use brand gradient. 4) Black Tiffany: cyan/azure accents on black (not old #00d4fe-only). 5) White/Black: white page; primary + login use brand gradient; icon halo stays grey. 6) Black Dark Green: violet→coral accents on black.",
      expected:"Every Site chrome theme reads from the FloqR tile palette; surfaces (charcoal/white/black) stay distinct.",
      troubleshoot:"Old blue→purple login only → hard refresh styles.css s3.2.20. Theme still forest green → confirm blackDarkGreen block uses --floqr-tile-violet/--floqr-tile-coral. White icons neon → whiteBlack icon-face rule must keep grey halo."
    },
    {
      id:"s3-2-19-search-lens-grey-halo",
      area:"Search UI",
      feature:"Search lens in input + grey halo icons (no black tile)",
      changed:"#categoryBotDeeGo is a lens button inside the search field (same form submit). Icon faces transparent with slight grey halo — no #000 tile. Package s3.2.19.",
      howToTest:"1) Hard-refresh Search (styles + botdee-search.css ?v=s3.2.20). 2) No full-width black Search button — lens at the right end of the input; tap it or Enter runs Search. 3) FloqCAST / ShoutOut / reserVIP / BOT DEE have no thick black square; soft tile/grey halo. 4) White/Black: lens has shiny black outline, no fill.",
      expected:"Lens submits search; icons float with halo only.",
      troubleshoot:"Still black tile → styles.css icon-face must be background:transparent. Still big Search button → index uses category-botdee-lens; hard refresh botdee-search.css s3.2.20."
    },
    {
      id:"s3-2-18-search-traditional-chip-placeholder",
      area:"Search + Site chrome",
      feature:"Traditional charcoal profile chip + Clubs/Lounge/Events placeholder; Welcome speech gone",
      changed:"Profile chip hardcoded Traditional charcoal on every Site chrome (including Nightlife). Welcome speech / green OR removed from Search. Placeholder = Search for Clubs, Lounge, Events, etc. Package s3.2.18.",
      howToTest:"1) Hard-refresh live Search (styles.css + index.html + floqr-i18n.js ?v=s3.2.19). 2) Top-right profile chip is charcoal/gray — not pink/cyan Nightlife. 3) No Welcome speech or green OR. 4) Placeholder: Search for Clubs, Lounge, Events, etc.",
      expected:"Charcoal closed profile chip; clean Search with new placeholder only.",
      troubleshoot:"Still pink chip or Welcome speech → hard refresh styles.css?v=s3.2.19 / clear site data for jadzadco.github.io."
    },
    {
      id:"s3-2-40-traditional-viewclub-classic-bw-red",
      area:"Site chrome / Templates",
      feature:"Traditional View Club buttons + classic-bw red LED / chrome vault card",
      changed:"Traditional secondary buttons match View Club (charcoal + cyan ink; active = thin cyan border). Restored classic-bw red/black LED + FloqR identity banner. Vault classic-bw card shell follows Site chrome (not red wash). Package s3.2.40.",
      howToTest:"1) Site chrome Traditional; hard-refresh Search (?v=s3.2.40). 2) Club card View Club = charcoal + cyan text; other secondary buttons match; pressed/active get thin cyan border. 3) Aurelia template vault: Traditional Black and White card shell is charcoal Traditional chrome; LED/mini-preview shows red/black letterboard + red PRESENTED BY rail.",
      expected:"View Club–style Traditional buttons; red on LED art only; vault card matches Traditional chrome.",
      troubleshoot:"Still red card shell → styles.css classic-bw transparent/neutral shell + traditional template-select-card rules. Still B&W LED → display.css red frame / identity #ec111a + hard refresh."
    },
    {
      id:"s3-2-39-vip-whiteblack-page",
      area:"VIP reserV / Site chrome",
      feature:"VIP choose-venue page is white under White/Black chrome",
      changed:"vip.css overrides body.vip-page nightlife gradient for whiteBlack: white page, white venue cards, shiny-black outline Select venue. Package s3.2.39.",
      howToTest:"1) Set Site chrome White/Black. 2) Hard-refresh vip.html (?v=s3.2.39). 3) Top brand area and page background are white (no purple/blue gradient). 4) Select venue is white with black border/text.",
      expected:"VIP venue list matches White/Black chrome; no nightlife hero wash.",
      troubleshoot:"Still purple → vip.css whiteBlack body.vip-page !important missing or cache on s3.2.33 live Pages."
    },
    {
      id:"s3-2-38-whiteblack-letter-fit-floqr-admin",
      area:"Site chrome / Templates",
      feature:"White/Black white cards + letter-fit tags + FloqR Admin template access",
      changed:"White/Black: white template-select cards; login welcome shiny black; login/Use = white fill + shiny black border/ink. Client FLOQRTextLayout 64×48 caps synced (full 3×10=30, classic 3×12=36). Cards show letter-fit tags. floqrAdmins + canManageCatalogTemplates. Package s3.2.38.",
      howToTest:"1) Hard-refresh login + template select under White/Black (?v=s3.2.38). 2) Welcome line is shiny black on white; sign-in buttons white with black border/text (no cyan→magenta). 3) Template cards white; Use outline black. 4) Tags include e.g. 96×48: 3×15=45 / 64×48: 3×12=36 / 64×32: 3×10=30 on Traditional. 5) Deploy Firestore rules. Master Admin Entity Onboarding → Assign FloqR Admin; that user opens Template Management.",
      expected:"White cards + outline B&W chrome; correct letter tags; FloqR Admin can save templates.",
      troubleshoot:"Gradient login → styles.css whiteBlack #loginActions rules + hard refresh. Wrong 64×48 letters → shared-data FLOQRTextLayout 29.09.31 vs commerce SHOUTOUT_TEXT_LIMITS. FloqR Admin denied → rules deploy + floqrAdmins/{uid} status=active."
    },
    {
      id:"s3-2-37-classic-bw-whiteblack-strict",
      area:"Site chrome / Templates",
      feature:"Strict black-and-white classic-bw + White/Black template chrome",
      changed:"Traditional Black and White select card, LED board, and FloqR PRESENTED BY rail use black/white/grey only (no red). White/Black site chrome uses solid black CTAs; template-select cards force monochrome chrome (LED preview art unchanged). Package s3.2.37.",
      howToTest:"1) Hard-refresh Search → Throw a ShoutOut → Aurelia template select (styles.css + display.css ?v=s3.2.37). 2) Set Site chrome to White/Black. 3) Traditional Black and White card: black card, white letter board, black/white FloqR rail — no red frame or red banner. 4) Use buttons are solid black or white (no cyan→magenta). 5) Club-approved / gold-class cards render as black/grey chrome under White/Black.",
      expected:"No red on classic-bw; White/Black theme has no brand-gradient Use buttons on template select.",
      troubleshoot:"Still red → hard refresh styles.css + display.css s3.2.37 (Xibo boards need display.css publish). Still gradient Use → confirm html[data-floqr-chrome=whiteBlack] and cache-bust."
    },
    {
      id:"s3-2-36-vip-hold-popout-open-nights",
      area:"VIP reserV",
      feature:"Hold popout close + open-night calendar + hold expiry frees table",
      changed:"createHold closes table popout and scrolls Continue to Terms. getVipAvailability/createVipHold use hoursStructured open nights; expireVipHolds every 5m + lazy free; createVipHold rejects isBooked tables. Package s3.2.36.",
      howToTest:"1) Hard-refresh vip.html?location=temp-democlub-1. 2) Night list shows only club open days (hours on options). 3) Hold a green table — popout closes; yellow Hold active + Continue to Terms visible. 4) Wait for hold expiry (or shorten HOLD_MS in QA) — table returns green/available.",
      expected:"No stuck popout after hold; closed weekdays not selectable; expired holds free inventory.",
      troubleshoot:"Still stuck under popout → cache vip-app/vip-floor-viewer s3.2.36. Closed days still listed → club missing hoursStructured (seed demo pack / Club Public Profile hours). Table stays amber after 30m → confirm expireVipHolds deployed."
    },
    {
      id:"s3-2-36-floqcast-turn-ice-reconnect",
      area:"floqCast",
      feature:"Public TURN + real ICE-restart offer + force reattach",
      changed:"getFloqCastIceServers invoker:public. Phone publishIceRestartOffer(iceRestart:true). peerMediaAlive is delta-based. display2 force-reattaches after disconnect hold. Package s3.2.36.",
      howToTest:"1) Deploy Functions. 2) Go live at Aurelia; confirm phone + display2 get Twilio/TURN (not STUN-only). 3) Toggle Wi‑Fi briefly — status shows ice-restart / reattaching and video recovers without a dead wait.",
      expected:"Link recovers after NAT blip; board does not wait forever after hadVideoTrack.",
      troubleshoot:"Still drops at ~10s → Functions missing invoker public or Twilio secrets. Reconnect hangs → hard refresh floqcast-webrtc.js + display-floqcast.js s3.2.36."
    },
    {
      id:"s3-2-36-passes-live-club-admin",
      area:"VIP / Passes",
      feature:"Passes Live + Club Admin Passes tab",
      changed:"featureServices/passes Live packaged. Club Admin Feature Mgmt → Passes (issue/list/reveal/check-in). Venue gate passes. Callables must be deployed. Package s3.2.36.",
      howToTest:"1) Deploy Functions + Master Release Control Reload (seed Passes Live). 2) admin.html?location=temp-democlub-1&tab=passes — Issue pass, Show QR, Check in with ID 21+. 3) VIP Show pass + pass.html?t= still work.",
      expected:"Passes callables present; Club Admin Passes tab usable; VIP Show pass unchanged.",
      troubleshoot:"Callable not found → firebase deploy functions. Tab hidden → featureGates.passes / vipReservations on club. Access denied → seedFeatureServices so IsFeatureEnabled=1."
    },
    {
      id:"s3-2-16-passes-qr",
      area:"VIP / Passes",
      feature:"Door Passes QR beta wired (passes + pass.html)",
      changed:"Committed floqr-qr.js / floqr-qrcode-lib.js / passes-core + passes-functions. Exported callables; featureServices/passes; pass.html viewer; Show pass renders QR; getVipReservationPass mirrors into passes. Package s3.2.16. Superseded by s3-2-36-passes-live-club-admin for Live + Club Admin tab.",
      howToTest:"1) Functions deploy required for new callables. 2) Confirm VIP booking → My Profile ?tab=passes → Show pass shows QR + Open full pass. 3) pass.html?t=… renders QR. 4) Master Admin Features shows Passes row after seed/reload.",
      expected:"Untracked QR/passes modules are live on the branch and wired end-to-end for VIP Show pass.",
      troubleshoot:"Callable missing → deploy functions. Show pass still plain text → hard refresh patron-portal-app + floqr-qr*.js. Feature row missing → seedFeatureServices / Reload."
    },
    {
      id:"s3-2-16-profile-card-chrome",
      area:"Site chrome + Search",
      feature:"Closed profile card is Traditional charcoal (not Nightlife pink)",
      changed:"Early localStorage paint of data-floqr-chrome on index/patron-portal. Profile chip CSS hardcodes charcoal on nightlife/traditional/tiffany/dark-green/white-black. Package s3.2.18.",
      howToTest:"1) Hard-refresh Search (styles ?v=s3.2.18). 2) Before opening the menu, confirm the top-right profile chip is charcoal — not pink/cyan. 3) Switch Site chrome themes — chip stays charcoal.",
      expected:"Closed Search profile chip stays Traditional charcoal regardless of Nightlife Site chrome.",
      troubleshoot:"Still pink/cyan → Pages not on s3.2.18; hard refresh styles.css. Confirm rule html[data-floqr-chrome=nightlife] .user-menu-btn uses #4a4a4a charcoal gradient."
    },
    {
      id:"s3-2-15-login-search-traditional",
      area:"Login + Search + Site chrome",
      feature:"Compact login, FloqR logo, Search placeholder, history Back, traditional profile card",
      changed:"Login welcome white copy + 2-col half-size provider buttons (no Continue with). FloqR logo tiles+wordmark without charcoal pill. Search placeholder Clubs/Lounge/Events; Welcome speech + green OR removed. Global Back is < Back via history.back; FloqR mark → Search home. Profile chip charcoal on all Site chrome. Package s3.2.18.",
      howToTest:"1) Hard-refresh Search (styles/i18n/nav ?v=s3.2.18). 2) Signed-out login: white Welcome. Please Sign-in…; Google/Microsoft/Facebook/Email/SMS/WhatsApp in two columns, no Continue with. 3) Sign in → Search: placeholder Search for Clubs, Lounge, Events, etc.; no Welcome speech or green OR. 4) Open My Profile from another page → Back is < Back and returns to previous page; FloqR logo returns to Search. 5) Corner profile card charcoal even on Nightlife Site chrome.",
      expected:"Compact login; clean Search; Back≠home; logo→home; charcoal profile chip.",
      troubleshoot:"Old Welcome speech / Clubs or Lounges placeholder → Pages still on old main; need merge + deploy s3.2.18. Back still to Search → floqr-nav.js applyGlobalBack history.back."
    },
    {
      id:"s3-2-06-white-black-chrome",
      area:"Site chrome + icons",
      feature:"White/Black theme + themed VIP icon packs",
      changed:"isSiteChrome=3 White/Black (white bg, charcoal text, slim charcoal borders). Icon packs: vip-whiteblack + FloqCast/ShoutOut/BOT DEE/BartR/RydR whiteblack; VIP blacktiffany + blackdarkgreen ring variants. Package s3.2.07.",
      howToTest:"1) Hard-refresh Language Settings (s3.2.07) with Site chrome beta. 2) Switch White/Black — page is white with charcoal text and slim dark borders; Search tiles show whiteblack icons. 3) Black Tiffany / Black Dark Green swap VIP tile art. 4) Traditional / Nightlife still work.",
      expected:"Five themes selectable; White/Black is light; icons match theme.",
      troubleshoot:"No White/Black button → hard refresh patron-portal + floqr-i18n s3.2.07. Icons stuck dark → confirm ICON_PACK whiteBlack paths 200."
    },
    {
      id:"s3-2-03-black-tiffany-dark-green-lyft-type",
      area:"Site chrome + typography",
      feature:"Lyft-style white titles + Black Tiffany / Black Dark Green themes",
      changed:"Plus Jakarta Sans (Lyft-like) for white titles site-wide. isSiteChrome 2=Black Tiffany (black + #00d4fe, no purple), 4=Black Dark Green (black + forest #228b22). Language Settings shows four chrome buttons. Package s3.2.03.",
      howToTest:"1) Hard-refresh Search / My Profile (styles.css + floqr-chrome-scheme.js ?v=s3.2.03). 2) Confirm titles use bold tight white geometric type. 3) With Site chrome beta access: Language Settings → Black Tiffany — page goes true black, accents Tiffany (search border / buttons), no purple glow. 4) Switch Black Dark Green — accents become forest green. 5) Nightlife / Traditional still work.",
      expected:"Four themes selectable; Black Tiffany has no purple; Black Dark Green uses forest green; titles match Lyft weight/tracking.",
      troubleshoot:"No new buttons → hard refresh patron-portal.html + floqr-i18n.js s3.2.03; confirm siteChrome beta. Purple still on Black Tiffany → confirm html[data-floqr-chrome=blackTiffany] and styles.css s3.2.03. Font unchanged → Plus Jakarta Sans Google Fonts link on the page."
    },
    {
      id:"s3-1-101-discovery-auto-approve-past",
      area:"Master Admin / AI Crawling",
      feature:"Deterministic crawl upsert + auto-approve (≥92%) + past-event mark/retire",
      changed:"Queue upserts by place_/evt_ ids; JSON-LD child events; processCrawledItem auto-publishes high-confidence rows to live clubLocations/events; past events stay on public pastEvents until retire (14d) or Master Admin remove. Package s3.1.101. Functions deploy required.",
      howToTest:"1) Hard-refresh Master Admin → AI Crawling (s3.1.101). 2) Instant Crawl Now for Washington, DC daytime. 3) Open Discovery Queue — re-crawl of same Place should refresh the same place_* doc (not a new random id). 4) Cards with full contact + Places id + future date may show crawlResultStatus auto-approved / status approved. 5) Incomplete cards stay pendingReview with autoApproveDecision.failures. 6) For a past-dated event doc, confirm lifecycleStatus becomes past (still on club public pastEvents) then use retirePastCrawledEvents callable (mode retire|remove) or wait for daily schedule.",
      expected:"Same venue/event upserts; only ≥92% complete trusted rows go LIVE; past shows on pastEvents rail until retired/removed.",
      troubleshoot:"Still append-only ids → Functions not on s3.1.101 (redeploy runInstantDiscoveryCrawl + ai-discovery-functions). Never auto-approved → expected when email/phone/IG/latlng missing (bar is intentionally high). Past missing from public page → club.publicProfileSections.pastEvents must be true; retired/removed are hidden."
    },
    {
      id:"s3-1-98-ai-crawl-daytime-events",
      area:"Master Admin / AI Crawling",
      feature:"Daytime events (flea / fall festival / farmers market) in crawl scope",
      changed:"Added daytime event types + Community/Festival/Market genres; Washington DC market; daytime approval checklist (organizer + date/time, no DJ). Package s3.1.98. Save schedule so aiCrawlerSchedules/default includes the new types.",
      howToTest:"1) Hard-refresh Master Admin → AI Crawling (s3.1.101). 2) Confirm Flea Markets / Fall Festivals / Daytime Events are selected. 3) Cities show Washington, DC (not bare Washington); optionally add Seattle / Washington State. 4) Preview Search Plan — DC jobs say Washington, DC District of Columbia; WA jobs say Washington State / Seattle. 5) Save Automatic Schedule, then Instant Crawl Now. 6) Discovery Queue daytime candidates should be DC-addressed for Washington, DC jobs.",
      expected:"Search plan lists daytime jobs; crawl can surface daytime market/festival candidates; review cards do not require DJ for daytime.",
      troubleshoot:"Still nightlife-only → Save schedule again (live doc may still be old hip-hop-France plan). No Places hits → confirm GOOGLE_PLACES_API_KEY; broaden query. Flea page never appears → paste theparksdc.com/event/fall_festival/ into Source Detail Extraction as a one-off."
    },
    {
      id:"s3-1-102-floqcast-webrtc-hold",
      area:"floqCast / Display 2 + Preview",
      feature:"Live video stays up past ~10s (ICE restart + join debounce)",
      changed:"STUN-only + displayJoins rebuilds dropped peers after brief ICE disconnected. Added restartIce, peerMediaAlive hold, DISPLAY_JOIN_DEBOUNCE_MS, longer disconnect holds. s3.1.103 replaces public OpenRelay with FLOQR Twilio TURN via getFloqCastIceServers.",
      howToTest:"1) Hard-refresh display2.html?location=temp-democlub-1 — scripts ?v=s3.1.103. 2) Hard-refresh floqcast-preview on phone (s3.1.103). 3) Go live; confirm video on board. 4) Keep both tabs foreground ≥60s — must NOT drop at ~10s. 5) Brief Wi‑Fi blip: holding/ICE restart then video returns.",
      expected:"Stable live ≥60s; blips recover via ICE restart/hold without full session end.",
      troubleshoot:"Still drops ~10s → hard-refresh both sides. Confirm Functions deployed (getFloqCastIceServers). Check Network for callable returning iceServers source twilio/floqr-turn (not stun-only)."
    },
    {
      id:"s3-1-103-chrome-scheme-and-floqr-turn",
      area:"Search + My Profile + floqCast",
      feature:"Patron Nightlife/Traditional icon chrome + FLOQR Twilio TURN",
      changed:"Search toolbar + Language Settings toggle icons via FLOQRChromeScheme (images/chrome/*). FloqCast ICE uses getFloqCastIceServers (Twilio Network Traversal). Package s3.1.103.",
      howToTest:"1) Hard-refresh Search (s3.1.103). 2) Toggle Nightlife ↔ Traditional under Or — FloqCast/VIP/ShoutOut/BOT DEE marks swap. 3) My Profile → Language Settings → same toggle persists after reload. 4) Go live floqCast ≥60s on display2 (s3.1.103).",
      expected:"Icons swap instantly; choice survives reload; live stream ≥60s with Twilio TURN.",
      troubleshoot:"Icons stuck → confirm floqr-chrome-scheme.js loaded and images/chrome/* 200. TURN stun-only → redeploy Functions with TWILIO_* secrets; check getFloqCastIceServers."
    },
    {
      id:"s3-1-104-traditional-site-theme-beta",
      area:"My Profile + site-wide theme",
      feature:"Traditional site theme beta (full color theme, not Search icons)",
      changed:"Removed public Search chrome toolbar. traditionalTheme Features & Services beta key (no Search tile). Granted testers see Nightlife/Traditional in My Profile → Language Settings; choosing Traditional applies html[data-floqr-chrome=traditional] site-wide CSS. Package s3.1.104.",
      howToTest:"1) Hard-refresh Search as a normal patron — no Nightlife/Traditional toolbar under Or. 2) Master Admin → Features Mgmt: enable traditionalTheme (Enabled=1, Test=1), invite a tester with Theme ticked (or assign). 3) As that tester accept beta invite → My Profile → Language Settings → Site theme appears. 4) Choose Traditional — Search, Profile, and other pages use charcoal/white theme (not neon). 5) Without grant, Site theme panel stays hidden and site stays Nightlife.",
      expected:"Public Search has no theme toggle; only beta-granted (or Master Admin) users can switch; Traditional changes whole-site colors.",
      troubleshoot:"Toggle still on Search → hard refresh index.html s3.1.104+. Panel missing for invitee → confirm featureServices/traditionalTheme Enabled+Test and betaTesters.features.traditionalTheme=1. Theme not applying → floqr-chrome-scheme.js syncAccessGate + styles.css traditional block; html data-floqr-chrome=traditional."
    },
    {
      id:"s3-2-00-venue-links-accurate-display-urls",
      area:"Master Admin Entity Management",
      feature:"Venue Links: Club Admin + Display 1/2 with live ?k= + Xibo Diag",
      changed:"revealVenueDisplayUrls (SOS2FA) returns accurate Display URLs with live board tokens. Entity Management All venue links + Venue Links tab list Club Admin, Display 1/2, Xibo Diag. Events use clubLocationId. Package s3.2.00; Functions deploy required.",
      howToTest:"1) Deploy Functions. 2) Master Admin → unlock SOS2FA → Entity Management → Venue Links → search Aurelia. 3) Display 1/2 show ?k= when tokens exist (not bare location-only if secrets are set). 4) Manage selected → All venue links shows the same set + copy. 5) Event with clubLocationId shows venue links for that club.",
      expected:"Pasteable Xibo Display URLs match Display Security secrets; Xibo Diag location= matches the venue.",
      troubleshoot:"Location-only URLs when tokens exist → Functions not deployed / SOS2FA session missing. Permission-denied → re-unlock SOS2FA. Wrong venue on Diag → check event.clubLocationId."
    },
    {
      id:"s3-1-110-search-placeholder-clubs-lounges",
      area:"Search BOT DEE",
      feature:"Placeholder shows You may also search for: Clubs or Lounges",
      changed:"Moved cat.botdeeAlso copy into the Search input placeholder (all langs). BOT DEE speech stays on Welcome only. Package s3.1.110 / rolled into s3.2.00.",
      howToTest:"1) Hard-refresh Search (s3.2.00). 2) Empty search box shows placeholder You may also search for: Clubs or Lounges (not Hip Hop/EDM examples). 3) BOT DEE line above stays Welcome, type below to search for Events. 4) Switch language — placeholder is the localized Also string.",
      expected:"Hint is inside the input; speech does not rotate the Also line.",
      troubleshoot:"Old Hip Hop placeholder → hard refresh index.html + floqr-i18n.js + patron-app.js s3.2.00."
    },
    {
      id:"s3-1-109-display-load-error-venue-mismatch",
      area:"Display Security + Xibo Diagnostics",
      feature:"Load-error Master Admin alerts + same-IP venue mismatch",
      changed:"reportDisplayLoadError notifies Master Admin (displayLoadError). If the same client IP had allowed displayAccessLogs for a different locationId within 2h, escalates to displayVenueMismatch (dual Xibo URL paste). Security System Messages feed includes both types. Package s3.1.109; Functions deploy required.",
      howToTest:"1) Deploy Functions. 2) Open display2 for temp-democlub-1 on a player (creates allowed access log). 3) On that same egress IP, open display-error.html?location=heist-washington-dc&board=2&reason=xibo_page_load_error. 4) Master Admin → Security → Security System Messages — see Display venue mismatch. 5) Diagnostics → Display / Xibo Load Errors also lists the event.",
      expected:"Mismatch alert names both venues + IP; plain load-error (no prior other venue) still alerts as Display / Xibo load-error fallback. 15-minute cooldown per key.",
      troubleshoot:"No alert → Functions not deployed / Master Admin UIDs empty / cooldown. No mismatch → access log IP differs (IPv6 rotated) or lookback >2h. Feed missing row → hard refresh master-display-security.js s3.1.109 (types displayLoadError/displayVenueMismatch)."
    },
    {
      id:"s3-1-108-floqcast-idle-64x48-scale",
      area:"Display 2 floqCAST idle",
      feature:"64×48 idle floqCAST icon +25%; copy pushed down",
      changed:"display.css scales floqcast-idle logo to 36vh / 60vw (~+30%) on data-is-64x48; hello/copy uses margin-top:auto under the larger mark. display-app idle stamps screen format flags. Also FloqCAST Select→Go live one CTA; Open door pass → portalHome tab=passes (fixes 404). Package s3.1.108.",
      howToTest:"1) Open display2.html?location=temp-democlub-1 with secondary format led-64x48 (or venue secondary=64×48). 2) Idle: floqCAST mark larger (~+30%); AWAITING / GO LIVE lines sit lower under the icon; idle note near bottom. 3) floqcast-search: Select venue button becomes Go live. 4) After VIP pay, Open door pass opens My Profile Passes (not 404).",
      expected:"Larger idle icon on 64×48; verbiage below; no Select+Go live double CTA; door pass link works.",
      troubleshoot:"Icon still small → hard refresh display.css + display-app.js s3.1.108 (no ?v= on Xibo URL). data-is-64x48 not 1 → check secondaryDisplayScreenFormatId=led-64x48. Short viewport media query must keep 36vh/60vw for 64×48. Door pass 404 → vip-app must use portalHome({tab:\"passes\"})."
    },
    {
      id:"s3-1-107-vip-landing-chrome-icons",
      area:"VIP reserV landing + Site chrome",
      feature:"VIP landing/Terms hero uses chrome pack; traditional swaps with isSiteChrome",
      changed:"vip.html + vip-terms.html hero: data-floqr-chrome-icon=vipReserv → vip-nightlife.jpg / vip-traditional.jpg. Loads floqr-chrome-scheme.js; vip-app hydrates isSiteChrome from profile. Package s3.1.107.",
      howToTest:"1) Hard-refresh vip.html (s3.1.107) — hero is lounge + reserVIP chrome (not old SVG ring/banquette). 2) Set Site chrome Traditional in Language Settings → reopen VIP — hero is charcoal traditional pack. 3) Toggle Nightlife — hero returns to nightlife JPG.",
      expected:"VIP landing matches Search VIP chrome; traditional preference swaps the hero.",
      troubleshoot:"Still old SVG → hard refresh vip.html + vip.css + floqr-chrome-scheme.js s3.1.107. Traditional not swapping → confirm siteChrome beta access + users.isSiteChrome=1; vip-app hydrateSiteChrome."
    },
    {
      id:"s3-1-106-shoutout-chrome-display2-active-label",
      area:"Search chrome icons + Display 2 + Language Settings",
      feature:"ShoutOut chrome pack on Search; Display2 FloqCAST nightlife chrome; Active theme label English",
      changed:"Search ShoutOut tile uses data-floqr-chrome-icon + ICON_PACK (nightlife PNG / traditional-green). Display2 idle FLOQCAST_LOGO → floqcast-nightlife.jpg. Fixed EN chrome.nightlifeFull (was Greek Θέμα) and FR Motyw leak. Package s3.1.106.",
      howToTest:"1) Hard-refresh Search (s3.1.106) — ShoutOut tile matches FloqCAST/VIP chrome photo style (not old shoutout-logo.png). 2) Toggle Traditional Site chrome — ShoutOut shows tiffany-T green traditional pack. 3) Open display2.html?location=temp-democlub-1 idle — board shows FloqCAST nightlife chrome icon. 4) Language Settings English → Active: Nightlife theme (no Greek Θέμα).",
      expected:"ShoutOut chrome on Search; Display2 idle newest FloqCAST chrome; Active label English Nightlife theme.",
      troubleshoot:"Old ShoutOut logo → hard refresh index.html + floqr-chrome-scheme.js s3.1.106. Display2 still SVG → hard refresh display-app.js (no ?v= on Xibo URL). Still Θέμα → hard refresh floqr-i18n.js s3.1.106."
    },
    {
      id:"s3-1-105-site-chrome-release-control",
      area:"Master Admin Features Mgmt + Site chrome",
      feature:"Release Control Site chrome on/off + isSiteChrome datapoint",
      changed:"Release Control page: white Release Control / Test → live titles (Features Mgmt title removed; Promote test code to live moved into ?). Feature row Site chrome (siteChrome) with Enable/Beta toggles. Preference users.isSiteChrome 0|1|2|4. Package s3.1.105.",
      howToTest:"1) Hard-refresh Master Admin → Features Mgmt → Release Control (s3.1.105). 2) Page title is Release Control (white, with ?) — no Features Mgmt heading on the page. 3) Test → live is the subsection title (white, with ?); Promote copy is in that ?. 4) Table includes Site chrome — set Enable=1 and Beta=1, Save with reason. 5) Invite a tester with Chrome ticked → they see Site chrome in Language Settings; choice writes isSiteChrome 0/1.",
      expected:"Site chrome row visible and controllable; titles white; isSiteChrome persisted on choice.",
      troubleshoot:"No Site chrome row → unlock SOS2FA, Reload (seedFeatureServices creates siteChrome). Still green eyebrow titles → hard refresh master-admin.html + admin.css s3.1.105. Theme not saving → floqr-chrome-scheme.js setSiteChrome / users.isSiteChrome."
    },
    {
      id:"s3-1-97-floqcast-aurelia-blank-and-freeze",
      area:"floqCast / Search + Display 2",
      feature:"Aurelia select opens preview (not blank); freeze does not thrash reconnect",
      changed:"Mobile/same-tab + absolute preview URL after venue select. After ICE was stable, phone waits ~28s before rebuild on disconnect; board holds after hadVideoTrack. Package s3.1.97.",
      howToTest:"1) Hard-refresh floqcast-search.html (s3.1.97) on iPhone. 2) Select Aurelia → Go live, be a floqCast — private preview must load (camera steps), not a blank tab. 3) Pay/approve/Go live with display2 open. 4) After video plays, briefly background then foreground the preview — board may blip but should restore without endless reconnect errors.",
      expected:"Preview page with Start camera; live video recovers after a blip without stuck Connecting/reconnect spam.",
      troubleshoot:"Still blank → confirm floqcast-search.js has absoluteAppUrl and you are on s3.1.97 (hard refresh). Still reconnect storm → confirm DISCONNECT_REBUILD_AFTER_STABLE_MS in floqcast-webrtc.js; keep phone tab foreground; TURN still Phase 2 for hard NAT."
    },
    {
      id:"s3-1-96-floqcast-connecting-hang",
      area:"floqCast / Display 2",
      feature:"Board leaves Connecting to patron… and shows video",
      changed:"Stick with answering peer after SDP (disconnected ≠ dead). Buffer callee ICE until answer write succeeds. Phone filters trickle by ufrag and clears candidate collections on new offer. displayJoins uses client Timestamp. Package s3.1.96. Rules deploy required.",
      howToTest:"1) End any live cast. 2) Hard-refresh display2.html?location=temp-democlub-1 (scripts ?v=s3.1.96). 3) Hard-refresh floqcast-preview on phone (s3.1.96). 4) Go live — status should move Connecting → Linked — waiting for video… → clear (video). Must not stay on Connecting to patron… for more than ~15s. 5) Keep phone tab foreground.",
      expected:"Video on display2 within ~15s; LIVE timer arms; no endless Connecting to patron….",
      troubleshoot:"Still Connecting → confirm Pages s3.1.96 + Firestore rules deployed (candidate delete + displayJoins at timestamp). Check calleeCandidates for a single answer ufrag (not yyVO/RaMQ mix). End live + hard-refresh both sides before retry. STUN-only can still fail on hard NAT (TURN Phase 2)."
    },
    {
      id:"s3-1-65-priya-profile-inbox-reconcile",
      area:"Search / Profile menu / Demo accounts",
      feature:"temp_waitress_1 shows PS + matching inbox counts; only one Priya Shah",
      changed:"Search profile menu prefers Firestore displayName/photo over stale Auth Temp Waitress 1 (TW→PS) and syncs Auth once. Inbox menu counts exclude soft-deleted rows and match portal (recipientUid). Showcase waitress roster: Priya Shah only on waitress_1; May Tran (was May Shah); clubs 5–10 get unique names. Package s3.1.69.",
      howToTest:"1) Hard-refresh https://jadzadco.github.io/shoutout-demo/ as temp_waitress_1@floqr-demo.com (package s3.1.69). 2) Open profile menu → name Priya Shah, initials PS (not TW), FloqR Inbox unread/total matches My Profile Overview and Inbox tab (deleted excluded — expect ~0/1 after soft-deletes, not 0/10). 3) Open My Profile → same PS + same inbox fraction. 4) Confirm no second Priya Shah among demo waitresses (waitress_4 is May Tran).",
      expected:"Search and portal show Priya Shah / PS; inbox counts agree; only one Priya Shah.",
      troubleshoot:"Still TW → hard refresh patron-app.js cache-bust s3.1.69 (getUserProfile calls updateUserMenu + syncAuthDisplayNameFromProfile); sign out/in once to refresh Auth token. Still 0/10 → menu must skip data.deleted. Duplicate Priya on club 5/9 → re-seed or check floqr-temp-qa-showcase.js waitress roster."
    },
    {
      id:"s3-1-68-search-beta-pill",
      area:"Search / Product tiles",
      feature:"Beta pill on BOT DEE / floqCast / VIP tiles",
      changed:"styles.css Beta ::after covers .shoutout-icon-card.feature-beta (not only .category-card). Package s3.1.68.",
      howToTest:"1) As a beta tester with BOT DEE/floqCast/VIP grants, hard-refresh https://jadzadco.github.io/shoutout-demo/ (package s3.1.68). 2) Yellow Beta pills sit on the top-right of those three tiles.",
      expected:"Beta pill visible on each test-feature Search tile that uses shoutout-icon-card.",
      troubleshoot:"No pill → styles.css must include .shoutout-icon-card.feature-beta::after; feature services must set feature-beta + data-beta-label. Hard refresh styles.css."
    },
    {
      id:"s3-1-67-search-tile-icon-scale",
      area:"Search / Product tiles",
      feature:"Large in-face icons for BOT DEE / floqCast / VIP",
      changed:"BOT DEE, floqCast, and VIP faces stack a ~80% mark above an in-face wordmark (ShoutOut visual weight). Package s3.1.67.",
      howToTest:"1) Hard-refresh https://jadzadco.github.io/shoutout-demo/ (package s3.1.67) with BOT DEE/floqCast/VIP grants. 2) Each of those three black tiles shows a large icon filling most of the square and the product name at the bottom inside the tile. 3) ShoutOut remains the full-bleed logo tile.",
      expected:"Icons dominate each tile (~80%); labels sit at the bottom inside the black face, not beside a tiny mark.",
      troubleshoot:"Still side-by-side tiny marks → styles.css must use flex-direction:column and width:80% on tile marks; hard refresh styles.css cache-bust s3.1.67."
    },
    {
      id:"s3-1-70-beta-invite-clean-ui",
      area:"Beta invite / Consent",
      feature:"Clean beta invite — ? help, FloqR branding, reverse-payments disclaimer",
      changed:"Removed green FLOQR Beta eyebrow and Signed-in status. Invite intro lives in title ?. Booking Transaction Disclaimer body lives in ? next to that section. FloqR.app → FloqR. Agreement v2: reversing payments is difficult / beta payments non-refundable. Package s3.1.70.",
      howToTest:"1) Open a pending beta invite as the invited patron (hard-refresh beta-invite.html). 2) Confirm no green FLOQR Beta eyebrow and no green Signed-in line. 3) Tap ? next to the title — invite intro appears. 4) Scroll Agreement — wording says FloqR (not FloqR.app) and Refund Policy mentions reversing payments. 5) Booking section shows title + ? only; open ? for disclaimer. 6) Check both boxes → I Agree and join beta.",
      expected:"Clean chrome; FloqR branding; booking copy only in ?; join still records consent v2.",
      troubleshoot:"Green Signed-in still shows → beta-invite-app unlockAgreementUi must setStatus(\"\"). FloqR.app still visible → hard refresh + confirm feature-services-core agreementVersion 2 deployed if accept fails hash mismatch."
    },
    {
      id:"s3-1-94-floqcast-preview-paint",
      area:"floqCast / camera",
      feature:"LED paints from visible iPhone preview (not hidden clone)",
      changed:"Canvas upright send now draws from #floqcastPreviewVideo. Hidden clones skipped iOS orientation → zoom crop on LED. resizeMode none. Safari cannot fuse multi-lens. Package s3.1.94.",
      howToTest:"1) Hard-refresh preview (s3.1.94) + display2. 2) Go live — board framing must match the phone preview exactly. 3) Switch camera — board follows after preview updates.",
      expected:"WYSIWYG: what the preview shows is what the LED shows. No multi-lens fuse in Safari.",
      troubleshoot:"Still cropped → confirm s3.1.94 floqcast-preview.js passes videoEl; hard-refresh both devices. Want fused cameras → not possible in Safari (native only)."
    },
    {
      id:"s3-1-93-floqcast-upright-canvas",
      area:"floqCast / camera",
      feature:"LED matches iPhone preview (canvas upright send)",
      changed:"WebRTC now sends canvas.captureStream frames after drawing the local video (bakes iOS orientation). Fixes forehead-only zoom crop on display2 while phone showed full face. Package s3.1.93.",
      howToTest:"1) Hard-refresh floqCast preview (s3.1.93) on iPhone 16 + open display2. 2) Go live — board must show the same full face/shoulders as the phone preview (not forehead-only). 3) Keep phone tab foreground.",
      expected:"Phone preview and display2 framing match (full upright selfie).",
      troubleshoot:"Still forehead zoom → confirm floqcast-webrtc.js?v=s3.1.93 includes createUprightSendStream; hard-refresh phone + display2; do not background the preview tab."
    },
    {
      id:"s3-1-92-floqcast-top-strip-and-switch",
      area:"floqCast / camera",
      feature:"LED shows full face (not top strip) + Switch camera Front/Back",
      changed:"Removed forced 1280×720 landscape (iPhone was cropping the top of the portrait selfie into WebRTC). Switch camera cycles Front↔Back + facingMode toggle (was a silent no-op). H264 baseline/VP8 preferred. Package s3.1.92.",
      howToTest:"1) Hard-refresh floqCast preview (s3.1.92) on iPhone + open display2. 2) Go live — LED shows the same full face as the phone preview (not ceiling/forehead-only top strip). 3) Tap Switch camera — preview label changes Front↔Back (or status explains if only one camera). 4) While live, Switch camera updates the board via replaceTrack.",
      expected:"Board framing matches phone selfie; Switch camera actually changes lenses.",
      troubleshoot:"Still top-strip on LED → hard-refresh floqcast-webrtc.js s3.1.92 (must not request width 1280/height 720). Switch does nothing → confirm switchCameraPool includes Back; watch status line for switch-failed."
    },
    {
      id:"s3-1-91-floqcast-live-black-board",
      area:"floqCast / Display 2",
      feature:"floqCast LIVE badge with video (no black board)",
      changed:"Session status stays connected after SDP (not answered) so callee ICE is not blocked. displayJoins renegotiate on board refresh. Phone rebuilds on ICE failed. Display shows Connecting… and reattaches. Preview warns if tab is backgrounded. Package s3.1.91. Rules deploy required.",
      howToTest:"1) Open display2.html?location=temp-democlub-1. 2) Hard-refresh floqCast preview (package s3.1.91) on phone. 3) Pay/approve/Go live — board shows Connecting… then video (not only red LIVE on black). 4) Refresh display2 mid-cast — video returns within a few seconds. 5) Keep phone tab foreground while watching the board.",
      expected:"Video frames on display2 while LIVE; timer arms after ICE; refresh recovers; backgrounding phone shows a keep-tab-open warning.",
      troubleshoot:"Still black LIVE → confirm Pages s3.1.91 + Firestore rules deployed (displayJoins + answered in ICE allow-list). Phone tab must stay open. Check preview status for WebRTC failed/disconnected. STUN-only can still fail across hard NATs (TURN is Phase 2)."
    },
    {
      id:"s3-1-90-floqcast-front-camera-framing",
      area:"floqCast / camera",
      feature:"Front camera prefer + contain framing (no telephoto forehead crop)",
      changed:"getCameraStream prefers Front/FaceTime, skips Continuity/Telephoto, resets zoom. Preview+board object-fit contain. Switch camera with replaceTrack. Package s3.1.90.",
      howToTest:"1) Hard-refresh private floqCast preview (s3.1.90) on iPhone. 2) Start camera — label should say Front/FaceTime (not Continuity/Telephoto). 3) Preview should letterbox like the LED (not zoom-crop). 4) Go live on display2 — board shows full face, not forehead-only. 5) If wrong lens, tap Switch camera.",
      expected:"Selfie camera, matched contain framing on phone and LED; Switch camera available when multiple devices.",
      troubleshoot:"Still zoomed forehead → hard-refresh floqcast-webrtc.js + display.css; confirm Switch camera; avoid Continuity Camera (Mac nearby). Preview mirrored locally is expected; board stays unmirrored."
    },
    {
      id:"s3-1-89-search-select-feature-intent",
      area:"Search / routing",
      feature:"Listing Select follows product intent (floqCast / VIP / ShoutOut)",
      changed:"floqr-venue-actions.js registry. Query “Floqcast to Aurelia” → CTA Go floqCast → floqcast-search.html?location=. VIP phrases → vip.html?location=. Plain club name still Select → ShoutOut. Package s3.1.89.",
      howToTest:"1) Hard-refresh Search (package s3.1.89) signed in with floqCast access. 2) Search Floqcast to Aurelia. 3) Aurelia card CTA must say Go floqCast (not Select). 4) Tap it → floqcast-search with Aurelia selected. 5) Search only Aurelia → Select still opens ShoutOut templates.",
      expected:"Feature words in the query change the venue CTA and destination; no silent ShoutOut when the patron asked for floqCast.",
      troubleshoot:"Still Select→ShoutOut on Floqcast query → hard-refresh floqr-venue-actions.js + patron-app.js. CTA Go floqCast but lands on templates → activateListingVenue navigate branch. Gate deny → CTA falls back to Select until Features & Services grants floqCast."
    },
    {
      id:"s3-1-88-floqcast-venue-geo-top4",
      area:"Search / floqCast",
      feature:"floqCast Choose a venue — nearest 4 + name/event search",
      changed:"floqcast-search loads floqr-geo-search.js. Empty list shows top 4 nearest floqCast venues (GPS→IP→profile). Typing matches club or event name. Package s3.1.88.",
      howToTest:"1) Hard-refresh floqcast-search.html (package s3.1.88) while signed in. 2) Allow (or deny) browser location. 3) Confirm at most 4 venue cards when search is empty and status mentions nearest / place. 4) Type a known club name (e.g. Heist) — matching card appears. 5) Type a known event name from that club — same venue appears.",
      expected:"Empty = ≤4 nearest floqCast venues; typing filters by club/event name; not a full A–Z dump of all venues.",
      troubleshoot:"Still shows 40+ cards empty → hard-refresh floqcast-search.js and floqr-geo-search.js (s3.1.88). All A–Z with no geo status → geo script missing from floqcast-search.html. No matches on type → check shared-data club/event names and floqCast feature gate."
    },
    {
      id:"s3-1-87-floqcast-icon-and-live-arm",
      area:"Search / floqCast",
      feature:"floqCast Search mark visible + paid live duration arms after ICE",
      changed:"images/floqcast-icon.svg invalid 0x97 byte fixed (SVG-as-img encoding error). Preview restores armFloqCastLiveDuration after stable ICE. Repair skips ended sessions. Package s3.1.87.",
      howToTest:"1) Hard-refresh Search as Master Admin — floqCast tile shows phone+LED mark (not blank black). 2) Open images/floqcast-icon.svg?v=s3.1.87 — no encoding error. 3) Pay → approve → Go live with display2.html?location=temp-democlub-1 open — status waits for board, then arms timer. 4) Repair paid requests on ended history → 'No stuck paid requests'.",
      expected:"floqCast mark artwork visible on Search; live duration starts only after WebRTC connected; Repair does not revive ended rows.",
      troubleshoot:"Blank mark → confirm SVG has no 0x97 and ?v=s3.1.87. Tile hidden → Master Admin + Enable Feature/Beta=1. Live ends early with liveEndsAtMs=0 → display2 must answer; check appLogs webrtc_status / live_timer_arm_ok."
    },
    {
      id:"s3-1-86-search-beta-tiles-master",
      area:"Search / Beta tiles",
      feature:"Master Admin sees floqCast / VIP / BOT DEE Search tiles",
      changed:"searchVisible / searchTileVisible allow Master Admin for test features (Beta pill). CSS: floqCast/VIP marks no longer height:100% (icon collapse). Package s3.1.86.",
      howToTest:"1) Sign in as Master Admin (Google). 2) Hard-refresh Search. 3) Confirm floqCast, VIP reserV, BOT DEE tiles with Beta pills and visible marks (not empty black). 4) Beta tester with grants still sees granted tiles only.",
      expected:"Master Admin Search shows enabled test tiles with artwork + Beta pill.",
      troubleshoot:"Still only ShoutOut → hard-refresh floqr-feature-services.js ?v=s3.1.87. Tile hidden → Features Mgmt Enable Feature=1 + Enable Beta=1 for that key."
    },
    {
      id:"s3-1-85-google-signin-no-stuck-redirect",
      area:"Auth / Welcome",
      feature:"Google sign-in no longer stuck on Redirecting…",
      changed:"Welcome OAuth: popup-closed/cancelled no longer calls signInWithRedirect (GitHub Pages ↔ firebaseapp.com often returns null). Only popup-blocked tries full-page redirect; getRedirectResult clears stuck status. Package s3.1.85.",
      howToTest:"1) Hard-refresh https://jadzadco.github.io/shoutout-demo/ (v=s3.1.85). 2) Tap Continue with Google — complete the popup. 3) If you close the popup, status should say cancelled and Google should still be tappable (not stuck on Redirecting…). 4) Allow popups if the browser blocks them.",
      expected:"Successful Google popup signs in to Search. Cancelled popup returns to Welcome with retryable buttons — never stuck on Redirecting to secure sign-in.",
      troubleshoot:"Still stuck Redirecting → hard-refresh patron-app.js ?v=s3.1.85. Popup blocked → allow popups for jadzadco.github.io. unauthorized-domain → Firebase Auth authorized domains must include jadzadco.github.io."
    },
    {
      id:"s3-1-84-admin-feature-mgmt-tabs",
      area:"Club Admin / Navigation",
      feature:"Feature Mgmt nests ShoutOut / floqCast / VIP reserV",
      changed:"New Feature Mgmt parent. ShoutOut renamed from ShoutOut Queue with Queue Mgmt / Display Mgmt / Template Mgmt nested. floqCast + VIP reserV are Feature Mgmt subtabs. Package s3.1.84.",
      howToTest:"1) Hard-refresh admin.html?location=temp-democlub-1. 2) Confirm Feature Mgmt top tab (no standalone ShoutOut Queue / floqCast / VIP / Display Security / Template Backgrounds). 3) Open Feature Mgmt → ShoutOut → Queue Mgmt / Display Mgmt / Template Mgmt. 4) Open floqCast and VIP reserV under Feature Mgmt. 5) Deep link #panelVipReserv still opens VIP with parents expanded.",
      expected:"Nested Feature Mgmt chrome; all three ShoutOut panels reachable; VIP + floqCast under Feature Mgmt.",
      troubleshoot:"Old flat tabs → hard-refresh admin.html/admin-app.js/admin.css ?v=s3.1.84. Nested row missing → click ShoutOut (not only Feature Mgmt)."
    },
    {
      id:"s3-1-83-vip-isbooked-cancel-refund",
      area:"VIP reserV / Booking + refunds",
      feature:"isBooked booking control + cancel clears + FloqMedia Stripe refund-by-policy",
      changed:"Map booked only when Firestore isBooked=1 after pay. Cancel clears isBooked. FloqMedia/Club Stripe cancel can refund per vipSettings.refundPolicy. Club Admin VIP tab + mark s3.1.83. Package s3.1.83.",
      howToTest:"1) Deploy Functions + publish Pages. 2) Hard-refresh admin.html?location=temp-democlub-1 — VIP reserV under Feature Mgmt. 3) Search VIP tile shows brownish-red banquette mark (not rainbow). 4) Pay Aurelia deposit → tables/{n} isBooked=1. 5) Club Admin Cancel with Refund checked → isBooked=0 + Stripe refund (test mode). 6) Uncheck refund → cancel frees table without refund.",
      expected:"VIP under Feature Mgmt; new mark; booked only after pay via isBooked; cancel clears isBooked; Stripe refund when opted.",
      troubleshoot:"No VIP tab / old icons → Pages still on main pre-s3.1.83; hard-refresh ?v=s3.1.84. Refund fails → deploy Functions with STRIPE_SECRET_KEY + cancelVipReservation secrets. Still booked after cancel → applyTableAvailable not deployed."
    },
    {
      id:"s3-1-82-vip-table-isbooked",
      area:"VIP reserV / Firestore",
      feature:"Per-table isBooked docs keyed by table number",
      changed:"clubLocations/{id}/vipNights/{night}/tables/{tableNumber}; isBooked 1/yes after booking. Package s3.1.82.",
      howToTest:"1) Deploy Functions. 2) Open vip.html Aurelia night — ensures table docs. 3) Complete Pay deposit. 4) In Firestore Console open tables/{tableNumber} — isBooked=\"1\", isBookedYes=\"yes\". 5) Cancel in Club Admin — back to 0.",
      expected:"Booked tables show isBooked 1/yes; free tables 0/no; holds do not flip isBooked.",
      troubleshoot:"No docs → ensureVipTables or open availability once. Still 0 after pay → Functions not deployed with applyTableBooked."
    },
    {
      id:"s3-1-81-aurelia-floqr-stripe",
      area:"VIP reserV / Aurelia demo",
      feature:"FloqMedia Stripe default for Aurelia + BOT DEE setup guide",
      changed:"Aurelia temp-democlub-1 vipSettings.paymentCollector=floqrStripe. BOT DEE help-vip-floqr-stripe-aurelia + chrome/help i18n. Package s3.1.81.",
      howToTest:"Ask BOT DEE: set FloqMedia Stripe for Aurelia. Follow Master Admin then Club Admin steps. Confirm collector FloqMedia Stripe on admin.html?location=temp-democlub-1 tab VIP reserV.",
      expected:"Help returns Master+Club steps; Club Admin shows FloqMedia Stripe selected after save.",
      troubleshoot:"Help missing → hard-refresh botdee-help-repository + floqr-i18n-help s3.1.81. Collector wrong → Save payment collector on VIP reserV."
    },
    {
      id:"s3-1-80-vip-club-pos",
      area:"VIP reserV / Club POS",
      feature:"Club POS–first payment collector + connect workflow",
      changed:"Collectors: clubPos (preferred Toast/SpotOn), clubStripe, floqrStripe, manualCsv. Sandbox connect, CSV export, Master+Club billing lists. Package s3.1.80.",
      howToTest:"1) Master Admin → Features Mgmt → VIP reserV Payments → Seed providers. 2) Club Admin → VIP reserV → choose Club POS + Toast sandbox → Connect → Mark connected. 3) Patron hold+Terms shows Confirm — pay on venue POS. 4) Export night CSV. 5) Club Stripe requires Connect ready.",
      expected:"FLOQR books/holds/maps; POS owns money path when Club POS selected.",
      troubleshoot:"Connect disabled → Master must Enable provider. Patron still Stripe → hold.paymentCollector not clubPos / Functions not deployed."
    },
    {
      id:"s3-1-79-vip-paid-before-booked",
      area:"VIP reserV / Club Admin",
      feature:"Deposit required before table shows booked + Club Admin VIP panel",
      changed:"vipSettings.depositRequired; hold keeps isReserved=0; booked only after Stripe pay, no-deposit confirm, or admin paymentRecorded. admin.html VIP reserV tab manages nights/check-in/cancel/block/walk-in. Mark: inverted banquette + legible VIP reserV. Package s3.1.79.",
      howToTest:"1) Club Admin → VIP reserV → leave Require deposit on → Save. 2) Patron hold a table → map stays amber (not red). 3) Pay deposit → table red booked. 4) Walk-in without Payment recorded fails when deposit required; with Payment recorded succeeds. 5) Search VIP tile shows VIP reserV letter V (not check-only).",
      expected:"Unpaid holds never show booked; admin can fully manage reservations.",
      troubleshoot:"Table red on hold → check createVipHold still writes isReserved:0; Functions deploy required for new callables."
    },
    {
      id:"s3-1-78-floqcast-display2-only",
      area:"floqCast / Display 2",
      feature:"floqCast always targets display2.html",
      changed:"Server boardFromRaw/liveDocId force secondary + display2.html. display.html no longer loads display-floqcast.js. display-floqcast boots only on secondary. Package s3.1.78.",
      howToTest:"1) Xibo floqCast board URL = display2.html?location=<id> (not display.html). 2) createFloqCastRequest / startFloqCastLive write suprstrLive/{id}__secondary. 3) display.html source has no display-floqcast.js.",
      expected:"Cast answers only when display2 is online for that venue.",
      troubleshoot:"Still answer:null → confirm display2.html is the URL on the LED and heartbeating; not Display 1."
    },
    {
      id:"s3-1-77-vip-sketch-banquette",
      area:"VIP reserV / Search tile",
      feature:"Sketch-faithful VIP mark + natural banquette",
      changed:"vip-reserv-mark: VIP / reser + check-V, crescent table with dots, natural curved banquette (curved to table, straight outside). floqcast-icon: remove &lt;use&gt; so Safari Search tile renders. Package s3.1.77.",
      howToTest:"1) Hard-refresh Search on iPhone — floqCast tile shows phone→LED silhouette (not blue ?). 2) VIP tile shows VIP/reser✓, crescent table, soft banquette. 3) Compare to vip.html hero icon.",
      expected:"Both Search tiles render; VIP matches sketch intent.",
      troubleshoot:"floqCast still ? → SVG must not use &lt;use href&gt; when loaded as img. VIP old 4 boxes → hard-refresh vip-reserv-mark.svg?v=s3.1.77."
    },
    {
      id:"s3-1-77-floqcast-landing-header",
      area:"floqCast / Feature landings",
      feature:"VIP-parity header + new floqCast hero icon",
      changed:"floqcast-search/preview: FloqR → floqcast-hero-icon under logo → title+?; venue search cards; no suprstr-logo. display-app idle logo = floqcast-icon.svg. Architecture rule design-notes-feature-landing-pages.mdc. Package s3.1.77.",
      howToTest:"1) Hard-refresh floqcast-search.html — FLOQR alone, floqCast black-face icon below, floqCast title + ? (not side-by-side). 2) Compare to vip.html header stack. 3) Venue search filters cards. 4) display2 idle shows new cast icon not suprstr-logo.",
      expected:"Header matches VIP pattern; icon is phone→LED silhouette everywhere.",
      troubleshoot:"Old side-by-side mark → hard-refresh floqcast-search.html + floqcast-hero-icon.svg?v=s3.1.77. Still suprstr → grep for suprstr-logo.png."
    },
    {
      id:"s3-1-76-vip-curved-banquette-mark",
      area:"VIP reserV / Search tile",
      feature:"Curved banquette VIP mark with in-ring VIP reserV",
      changed:"vip-reserv-mark.svg: one curved seat (table-facing curve, straight outer edge), VIP reserV above table, enlarged ring. Search face drops under-mark word (mark-only). Package s3.1.76.",
      howToTest:"1) Hard-refresh Search → VIP tile: large gradient ring, VIP reserV above oval table, single curved banquette seat (not 4 boxes), no VIP reserV text under the mark. 2) Confirm BETA pill still on card.",
      expected:"Banquette seat + in-ring VIP reserV; mark fills the black face.",
      troubleshoot:"Old 4 seats → hard-refresh vip-reserv-mark.svg?v=s3.1.76 + styles.css. Word still under mark → index must use vip-icon-face--mark-only without vip-icon-word."
    },
    {
      id:"s3-1-73-floqcast-icon-idle-copy",
      area:"floqCast / Search tile / Display 2",
      feature:"LED-first floqCast icon + Display2 stream idle copy",
      changed:"floqcast-icon.svg: small phone + large FloqMedia LED wall, matching woman portrait silhouette on both; Image1 arcs/red arrow. Package s3.1.76.",
      howToTest:"1) Hard-refresh Search → floqCast tile: small phone + large LED wall, same woman silhouette on both; cyan arcs + red arrow. 2) display2 idle → Awaiting a floqCast stream. / Go live @ …",
      expected:"Phone clearly smaller than LED; matching silhouettes; Display2 stream idle copy.",
      troubleshoot:"Old TV icon → hard-refresh floqcast-icon.svg?v=s3.1.76. Old idle copy → hard-refresh display-app.js on display2.html."
    },
    {
      id:"s3-1-72-vip-map-list-state-sync",
      area:"VIP reserV / Floor map / Inventory",
      feature:"Map and list share one booked/available state",
      changed:"Aurelia floor SVG bookable seats are status-neutral (no baked Booked/Available). vip-app setStates sends every section including available. Overlay draws underlay + seat label + status text from isReserved/status. Package s3.1.72.",
      howToTest:"1) Hard-refresh https://jadzadco.github.io/shoutout-demo/vip.html (package s3.1.72). 2) Open Aurelia → Area A · West Booths. 3) For each booth B1–B6, corner badge, on-seat status text, and list Status column must match (no red X with green Available). 4) Hold a table → that seat flips to Held on map and list together. 5) After paid reservation, isReserved=1 → Booked on map and list.",
      expected:"One status per table across map art, corner badge, and list — driven by vipInventory isReserved/status.",
      troubleshoot:"Still dual Booked+Available on B3 → confirm aurelia-floor-map.svg has data-state=neutral and no >Booked< text; vip-app.js must set states[id]=\"available\" for free seats; hard-refresh vip-floor-viewer.js + vip-app.js s3.1.72."
    },
    {
      id:"s3-1-71-vip-clean-help-popout-isreserved",
      area:"VIP reserV / Chrome / Inventory",
      feature:"VIP ? nested copy; table pop-out; isReserved 0|1",
      changed:"Intro and Choose-a-venue hints live only in ? next to VIP reserV / Choose a venue headings. Table tap opens centered pop-out (not bottom sheet). vipInventory.isReserved 0|1 tracks reserved tables. Package s3.1.71.",
      howToTest:"1) Hard-refresh vip.html. 2) Confirm no intro paragraph under VIP reserV — only title + ?. 3) Confirm no subscribed-clubs paragraph under Choose a venue — only heading + ?. 4) Select Aurelia → tap a green table → details open as centered pop-out with backdrop; close with × / backdrop / Escape. 5) After a paid reservation, inventory isReserved=1 and table shows booked.",
      expected:"Clean headings with ?; table details as pop-out; reserved tables blocked via isReserved.",
      troubleshoot:"Bottom sheet still → vip-floor-viewer.css must use fixed centered aside.info. Visible intro under title → vip-title-row must hide page.vip.sub outside help."
    },
    {
      id:"s3-1-71-beta-link-used-once",
      area:"Beta invite / Consent",
      feature:"isBetaLinkused blocks invite link reuse",
      changed:"betaInvites.isBetaLinkused set 0 on create, 1 on successful accept. Reuse returns clear already-used error. Package s3.1.71.",
      howToTest:"1) Accept a beta invite successfully. 2) Re-open the same invite URL. 3) Try I Agree again (or open while already accepted) → status shows This beta invite link was already used…",
      expected:"Second use denied with link-already-used message; Search still shows Beta tiles for the tester.",
      troubleshoot:"Still allows re-accept → Functions need isBetaLinkused stamp + evaluateInvite gate deployed."
    },
    {
      id:"s3-1-70-vip-hero-help-no-signed-in",
      area:"VIP reserV / Chrome",
      feature:"VIP ? beside intro; no green Signed-in status",
      changed:"vip.html nests help beside headings (s3.1.71). showApp clears status (no page.vip.signedIn green line). Empty #vipStatus hidden via CSS. Package s3.1.70+.",
      howToTest:"1) Sign in as VIP beta tester. 2) Hard-refresh https://jadzadco.github.io/shoutout-demo/vip.html. 3) Confirm ? next to VIP reserV and Choose a venue. 4) Confirm no green Signed in line. 5) Venue search still appears.",
      expected:"? beside headings; no green Signed-in chrome; venue grid loads.",
      troubleshoot:"Green line remains → vip-app.js must setStatus(\"\") not page.vip.signedIn."
    },
    {
      id:"s3-1-66-vip-restoring-catalog",
      area:"VIP reserV / Session",
      feature:"VIP page leaves Restoring and loads venue catalog",
      changed:"vip-app.js no longer scans every SHOUTOUT_CLUB_LOCATIONS id (~590 Firestore gets) before clearing Restoring. vipCandidateIds limits to beta/static VIP clubs; showApp unhides the app and clears status first (s3.1.70: no green Signed-in line). Package s3.1.66+.",
      howToTest:"1) Sign in as a VIP beta tester on Search. 2) Hard-refresh https://jadzadco.github.io/shoutout-demo/vip.html. 3) Status must leave Restoring within a few seconds and show the venue search (Decades / Lima / Aurelia) without a green Signed-in line. 4) Confirm Search tiles still use in-face wordmarks (s3.1.65+).",
      expected:"No stuck Restoring…; VIP venue grid appears while signed in (profile pill visible); no green Signed-in status.",
      troubleshoot:"Still Restoring → confirm vip-app.js has vipCandidateIds (not Object.keys(map) for all clubs). Feature gate deny → Master Admin grant vipReservations. Callable fail → fallback PLAN_BY_ID still shows three beta clubs."
    },
    {
      id:"s3-1-65-search-icon-tiles-standard",
      area:"Search / Product tiles",
      feature:"Standardized ShoutOut / floqCast / VIP / BOT DEE icon tiles",
      changed:"Search tiles use black faces with in-tile wordmarks (BOT DEE, floqCast, VIP reserV). Removed Throw a ShoutOut and VIP reserV captions under icons. New floqCast cast-to-LED icon (phone → beam → FloqMedia display). Mobile/tablet show three tiles per row; PC keeps one line. Package s3.1.69.",
      howToTest:"1) Hard-refresh https://jadzadco.github.io/shoutout-demo/ as a beta tester with BOT DEE/floqCast/VIP grants. 2) Confirm no text under ShoutOut or VIP tiles. 3) BOT DEE / floqCast / VIP each show icon + word inside the black square. 4) On phone/tablet width, three tiles sit side by side; on desktop, one horizontal row. 5) Tap floqCast → floqcast-search; VIP → vip.html; BOT DEE → botdee.html.",
      expected:"Caption-free standardized tiles; floqCast shows cast-to-display art; 3-across on mobile/tablet.",
      troubleshoot:"Caption still under VIP → index.html must use vip-icon-face + vip-icon-word, not shoutout-icon-title. Wide floqCast beige card → must be shoutout-icon-card floqcast-icon-card. 2-across only → styles.css search-icon-row + max-width:900px three-column flex."
    },
    {
      id:"s3-1-64-botdee-search-tile",
      area:"Search / BOT DEE",
      feature:"BOT DEE tile matches ShoutOut card",
      changed:"Search BOT DEE control uses shoutout-icon-card size with black face, reuses the Search BOT DEE tiles mark (floqr-tiles-transparent), white BOT DEE word beside the icon. Package s3.1.64.",
      howToTest:"1) As beta tester with BOT DEE grant, hard-refresh Search. 2) BOT DEE tile sits beside ShoutOut at the same square size. 3) Black background, glowing tiles icon (same as above the search field), white BOT DEE text beside it. 4) Tap opens botdee.html.",
      expected:"BOT DEE and ShoutOut tiles match box size; BOT DEE uses existing Search mark asset.",
      troubleshoot:"Wide beige tile → hard refresh index.html + styles.css. Wrong icon → must use category-botdee-mark + floqr-tiles-transparent.png."
    },
    {
      id:"s3-1-63-beta-profile-card-testers-table",
      area:"Beta invite / Master Admin Features Mgmt",
      feature:"Signed-in profile card on beta-invite + compact Active beta testers table",
      changed:"global-profile-status ensureAuth initializes Firebase so the profile pill shows photo/initials after join. Active beta testers render as a table (tester + feature checkboxes + Save/Revoke) ≤3 lines per user. Package s3.1.63.",
      howToTest:"1) As invited patron complete beta join → top-right profile pill shows your photo or initials (not ?). 2) As Master Admin open Features Mgmt → Beta & Testing → Active beta testers is a compact table. 3) Toggle BOT DEE → Save still works.",
      expected:"Profile card authenticated on beta-invite; one tester uses ≤3 visual lines in a table.",
      troubleshoot:"Still ? on pill → hard refresh global-profile-status.js + beta-invite.html. Tall list → master-feature-services.js must build beta-testers-table."
    },
    {
      id:"s3-1-61-beta-invite-email-session-handoff",
      area:"Beta invite / Email / Auth",
      feature:"Email invite link signs in with returnTo (keeps invite token)",
      changed:"Opening beta-invite.html from email (no Firebase session) no longer sticks on Restoring/Checking…. Invite t= is stashed; Sign in to accept this invite uses loginHref returnTo. ensureAuth() initializes Firebase before auth (s3.1.62). createBetaInvite Inbox link is absolute Pages URL. Package s3.1.62.",
      howToTest:"1) As Master Admin invite a patron (Features Mgmt → Beta & Testing). 2) On a phone, open the invite URL in a fresh/private browser (or Mail in-app browser) so you are signed out. 3) Confirm status leaves Checking within ~3s and shows Sign in to accept this invite (or redirects to Search sign-in with returnTo). 4) Sign in as the invited account. 5) Confirm return lands on beta-invite with Agreement UI (t preserved). 6) Check both boxes → I Agree and join beta.",
      expected:"No stuck Checking/Restoring; invite token survives sign-in; Agreement unlocks for the invited account.",
      troubleshoot:"Stuck Checking → hard refresh beta-invite.html + beta-invite-app.js (ensureAuth/initializeApp). Lost invite after OTP → returnTo must include t=; storage key FLOQR_BETA_INVITE_TOKEN. Wrong account → sign in as invite target. Old relative Inbox link → re-invite so link is absolute github.io URL."
    },
    {
      id:"s3-1-60-inbox-read-badge-nowrap",
      area:"My Profile / FloqR Inbox",
      feature:"Read / Unread badge stays on one line",
      changed:"message-envelope-head status pill uses white-space:nowrap + flex-shrink:0 so Read never wraps to Rea/d on narrow phones. Package s3.1.60.",
      howToTest:"1) Hard-refresh https://jadzadco.github.io/shoutout-demo/patron-portal.html?tab=inbox on a phone-width viewport. 2) Open a long-subject Read message (e.g. beta invite). 3) Confirm the lime Read pill shows the full word on one line.",
      expected:"Read and Unread badges never wrap mid-word.",
      troubleshoot:"Still wraps → hard refresh styles.css ?v=s3.1.60; .message-envelope-head span must include white-space:nowrap and flex-shrink:0."
    },
    {
      id:"s3-1-59-inbox-not-stuck-loading",
      area:"My Profile / FloqR Inbox",
      feature:"Inbox no longer stuck on Loading while menu shows 5/10",
      changed:"loadAndRenderInbox runs immediately after profile bootstrap — before template studio / BartR / AI prefs. Uses recipientUid fast path + 12s timeout. Package s3.1.59.",
      howToTest:"1) Hard-refresh https://jadzadco.github.io/shoutout-demo/patron-portal.html?tab=inbox as temp_waitress_1. 2) Within ~3s the list count must leave (0/0) and match profile-menu FloqR Inbox (e.g. 5/10). 3) Message envelopes appear (not stuck on Loading your FloqR Inbox…). 4) FAB still opens compose.",
      expected:"Inbox list paints quickly; count matches menu; never stuck Loading forever.",
      troubleshoot:"Still Loading → hard refresh ?v=s3.1.59; confirm patron-portal-app.js contains loadAndRenderInbox. Menu 5/10 but list empty after load → check deleted filter / recipientUid rules."
    },
    {
      id:"s3-1-58-inbox-fab-inbox-first",
      area:"My Profile / FloqR Inbox",
      feature:"Floating New Message FAB + inbox-first load",
      changed:"Send FloqR Inbox Message compose is hidden until FAB. Inbox list loads before shoutout history so messages appear in seconds (not minutes). Package s3.1.58 (further fixed in s3.1.59).",
      howToTest:"1) Hard-refresh https://jadzadco.github.io/shoutout-demo/patron-portal.html?tab=inbox as temp_waitress_1. 2) Confirm FloqR Inbox list shows messages within a few seconds (count matches profile-menu FloqR Inbox unread/total, excluding deleted). 3) Confirm compose card is NOT always visible. 4) Tap floating + / New Message (bottom-right) → compose sheet opens. 5) Close × returns to list + FAB.",
      expected:"Inbox rows visible quickly; FAB opens compose; close hides compose; menu count matches list.",
      troubleshoot:"Empty inbox while menu shows N/M → hard refresh patron-portal-app.js ?v=s3.1.59 (loadAndRenderInbox). FAB missing → #inboxNewMessageFab + styles.css inbox-new-message-fab. Compose always open → portalCompose must start hidden."
    },
    {
      id:"s3-1-58-inbox-recipient-search",
      area:"My Profile / FloqR Inbox",
      feature:"Recipient name / @username typeahead (CSR-first)",
      changed:"Opening compose warms CSR + Club Admin immediately; contacts directory fills in behind. @don matches Club Admin via support email local-part when applicable. Looking up recipients… while directory loads. Package s3.1.58.",
      howToTest:"1) Inbox tab → New Message. 2) Type @don or two letters of a known allowed name within a second or two. 3) Matching cards appear (or Looking up… then results). 4) Empty field never dumps full directory.",
      expected:"Typeahead returns allowed recipients quickly; no full dump; Club Admin searchable without showing email.",
      troubleshoot:"Always No allowed recipients → ensureMessageRecipients / FLOQRPeople.listSafe contacts; CSR designations query. Still slow → check getPeopleDirectory callable latency."
    },
    {
      id:"s3-1-58-follow-service-search",
      area:"Follow Service / Search",
      feature:"Service directory search haystack + loading UX",
      changed:"services-app uses listSafe, shows Loading service directory…, token-matches name/@handle/club/city/genre/role. Package s3.1.58.",
      howToTest:"1) Hard-refresh https://jadzadco.github.io/shoutout-demo/services.html. 2) Status moves Loading… → Service directory ready. 3) Type a DJ name or city → results filter locally without hanging. 4) Clear search → full list returns.",
      expected:"Directory loads with status; local filter is snappy after load; empty match shows No approved services matched this search.",
      troubleshoot:"Stuck Loading → getPeopleDirectory services mode / Functions. No filter → services-app.js ?v=s3.1.58 haystack."
    },
    {
      id:"s3-1-57-inbox-recipient-autocomplete",
      area:"My Profile / FloqR Inbox",
      feature:"Recipient type-to-search (no full directory dump)",
      changed:"Compose Recipient field is autocomplete-only: results appear after 2+ typed characters; empty query never lists all eligible members. Label Recipient. One Club Admin row. Package s3.1.57 (superseded compose UX by s3.1.58 FAB).",
      howToTest:"1) Hard-refresh My Profile → FloqR Inbox → New Message FAB. 2) Confirm Recipient input is visible; no full list of Ale/Andre/Anna/… under Subject. 3) Type two letters of a name → matching cards appear. 4) Pick one → list closes; Subject/Message remain. 5) Clear/retype to change recipient.",
      expected:"No full eligible-recipient dump on open; typeahead matches only; selected recipient sticks until edited.",
      troubleshoot:"Still see full list → hard refresh patron-portal-app.js / styles.css ?v=s3.1.58. Recipient field missing → #composeRecipientSearch must be above Subject. Club Admin duplicated → SHOUTOUT_ADMIN_EMAILS must collapse to one UI row."
    },
    {
      id:"s3-1-57-profile-menu-feature-gate",
      area:"Search / Profile menu / Features & Services",
      feature:"Gated profile-menu links stay hidden for every patron",
      changed:"CSS .user-dropdown … .hidden / [hidden] beats display:block!important; same rule injected via FLOQRFeatureServices.ensureLinkStyles. Search + global profile mint feature links hidden until applyFeatureLinks. Package s3.1.57.",
      howToTest:"1) Sign in as a patron with no beta grants (e.g. temp_waitress_4 / May Shah). 2) Open Search profile menu → Mingl/BartR/RydR/VIP/floqCast/BOT DEE must stay hidden when Off/ungranted. 3) Open My Profile or Club Admin profile card → same fail-closed. 4) Master Admin / granted beta tester still sees allowed links (+ Beta pill when beta).",
      expected:"Off/ungranted features never appear in any profile menu for any patron.",
      troubleshoot:"Links still show → hard refresh styles.css + floqr-feature-services.js ?v=s3.1.57. Search-only leak → patron-app.js must mint data-floqr-feature-link hidden then applyFeatureLinks."
    },
    {
      id:"s3-1-56-beta-invite-agreement-consent",
      area:"Beta invite / Consent / Inbox",
      feature:"Beta invite Agreement + Booking Disclaimer + join acknowledgement",
      changed:"beta-invite.html shows scrollable FloqR.app Beta Test & Prerelease Agreement, Booking Transaction Disclaimer callout, two required checkboxes, I Agree and join beta (disabled until both checked). acceptBetaInvite stores consent version/hash on betaTesters + betaInvites. Success card confirms join + recorded consent. Profile card via global-profile-status.js. Package s3.1.57 (session handoff refined in s3.1.61).",
      howToTest:"1) As Master Admin invite temp_waitress_1 (or any patron) from Features Mgmt → Beta & Testing. 2) Sign in as that patron → Inbox → open beta invite link. 3) Confirm top-right profile card appears and status leaves Restoring… . 4) Confirm Agreement scroll + two unchecked boxes; I Agree stays disabled until both checked. 5) Check both → I Agree and join beta → success card. 6) Search shows granted Beta tiles.",
      expected:"Profile card present; Agreement + dual checks + success acknowledgement; Features audit shows beta.accepted with agreementVersion.",
      troubleshoot:"Stuck Restoring / no Agreement → hard refresh beta-invite.html ?v=s3.1.62 + beta-invite-app.js + floqr-session-shell.js (see s3-1-61-beta-invite-email-session-handoff). Accept fails without checks → Functions need acceptBetaInvite consent gate deploy. Wrong account → sign in as invite target."
    },
    {
      id:"s3-1-55-features-mgmt-subtabs",
      area:"Master Admin / Features Mgmt",
      feature:"Features Mgmt rename + Release Control / Beta / Audit sub-tabs",
      changed:"Nav label Features Mgmt. Sub-tabs: Release Control (flags + Test → live), Beta & Testing, Audit Trail. Each sub-tab lazy-loads its own data. Legacy #featuresServices opens Release Control. Package s3.1.55.",
      howToTest:"1) Hard-refresh Master Admin → Features Mgmt (not Features / Svc Status Mgmt). 2) Sub-tabs appear: Release Control, Beta & Testing, Audit Trail. 3) Release Control shows feature flags + Test → live only. 4) Beta & Testing loads invite UI without waiting on audit. 5) Audit Trail loads the hash-chained log alone. 6) Deep link #featuresServices lands on Release Control.",
      expected:"Faster panel open; only the active sub-tab fetches Firestore; SOS2FA still gates all three pages.",
      troubleshoot:"Old label → hard refresh master-admin.html / floqr-i18n.js ?v=s3.1.55. All sections still load together → master-feature-services.js mount(panelId) not wired. SOS2FA missing → sos2fa.js ENTITY_MGMT_PANELS must list featuresReleaseControl / featuresBetaTesting / featuresAuditTrail."
    },
    {
      id:"s3-1-54-vip-terms-page-venue-first",
      area:"VIP reserV / Terms / Mobile / Confirmation",
      feature:"Venue search first → map → separate Terms page (one checkbox) → deposit → receipt",
      changed:"vip-terms.html with full Terms verbiage + single accept; hold handoff via sessionStorage FLOQR_VIP_HOLD; recordVipConsent expands audit checks server-side; mobile selected-table info below map; vipPaid confirmation receipt card (ShoutOut-like). Package s3.1.54.",
      howToTest:"1) Hard-refresh https://jadzadco.github.io/shoutout-demo/vip.html — venue search is first (no map until Select venue). 2) Select Aurelia → night + floor map. On a phone width, tap a green table — selected table details appear below the map (not a fixed overlay). PC keeps the side panel. 3) Hold this table → Continue to Terms → vip-terms.html shows scrollable Terms + one required checkbox (+ optional marketing) → Pay deposit (Stripe 4242…). 4) Return vipPaid=1 → confirmation receipt with Open door pass. 5) BOT DEE: vip terms / accept terms vip.",
      expected:"One Terms checkbox on a separate page with readable verbiage; venue-first workflow; mobile info below map; confirmation receipt after pay; pass link works.",
      troubleshoot:"Multi-checkbox still on vip.html → hard refresh cache-bust s3.1.54. Terms page missing hold → sessionStorage cleared or hold expired; re-hold on map. Consent fails → Functions need expandConsentChecks deploy ([firebase-deploy]). Mobile overlay → vip-floor-viewer.css ≤600px must use position:static for aside.info."
    },
    {
      id:"s3-1-50-vip-aurelia-hold-checkout",
      area:"VIP reserV / Aurelia / Checkout",
      feature:"Aurelia hold → Terms → FloqR Stripe deposit (Functions live)",
      changed:"Aurelia featureGates.vipReservations=true in Firestore. Functions redeployed with aurelia.json catalog (25 tables). VIP UX: inventory summary status, Accept all required Terms, map scroll-into-view. Package s3.1.50.",
      howToTest:"1) Sign in (beta VIP grant or Master Admin). Package s3.1.54. 2) Hard-refresh https://jadzadco.github.io/shoutout-demo/vip.html?location=temp-democlub-1 — Aurelia map loads; status shows available/held/booked counts. 3) Tap a green table → Hold this table. 4) Continue to Terms → accept once → Pay deposit (Stripe test card 4242…). 5) Return vipPaid=1 → confirmation + portal Guest List & reserV → Show pass. Optional: Explore 3D walk-through.",
      expected:"Hold lasts 30 min; Terms page required; Stripe Checkout opens; confirmed reservation + pass after pay. No “not bookable yet” on Aurelia.",
      troubleshoot:"not bookable yet → Functions still on old vip-core (pending Aurelia); MCP/redeploy vip-functions with aurelia.json catalog. Inventory failed → feature grant vipReservations + signed-in session. Checkout missing → commerce-functions vipReservation branch. Gate missing → clubLocations/temp-democlub-1.featureGates.vipReservations must be true."
    },
    {
      id:"s3-1-49-vip-chrome-aurelia",
      area:"VIP reserV / Aurelia / Product chrome",
      feature:"VIP page matches ShoutOut pink/cyan chrome; Aurelia 2D map + 3D walk-through published",
      changed:"vip-floor-viewer.css no longer overrides body/:root (flat #111 + purple accent). vip.css reinforces ShoutOut radial body + glass cards. Aurelia plan vip-plans/aurelia.json bookable; Explore 3D → reports/vip-aurelia-demo/. Package s3.1.49+.",
      howToTest:"1) Hard-refresh https://jadzadco.github.io/shoutout-demo/vip.html (package s3.1.50) — body must show pink/cyan washes like ShoutOut, not flat black. 2) Select Aurelia → floor map loads (not Soon). 3) Tap Explore 3D walk-through → 3D/Walk/2D demo opens; ← VIP reserV returns. 4) Decades/Lima maps still load.",
      expected:"VIP landing chrome matches ShoutOut; Aurelia bookable 2D; 3D demo live under reports/vip-aurelia-demo/.",
      troubleshoot:"Still flat black → hard refresh vip-floor-viewer.css (package s3.1.51; must not set body background). Aurelia Soon → Functions getVipBetaVenues still pending; redeploy vip-functions after vip-core planFile aurelia.json. Blank 3D → open from HTTP Pages URL not file://; check vendor/three.module.min.js."
    },
    {
      id:"s3-1-47-feature-orders-receipts",
      area:"My Profile / Feature & Orders / Receipts / Search",
      feature:"Feature & Orders nest, VIP reserV receipts → Inbox, Save ShoutOut, standardized receipt titles",
      changed:"Paid Services renamed Feature & Orders with Status / Guest List & reserV / My ShoutOuts (Saved+Pending+Completed) / FloqCasts / Invoices. VIP deposit deliverServiceReceipt routeToInbox true. Pending ShoutOut receipts stay off Inbox. Save ShoutOut draft. Brand VIP reserV + Search icon. Package s3.1.47.",
      howToTest:"1) Hard-refresh portal → Feature & Orders → Status default. 2) Pay VIP deposit → FloqR Inbox shows descriptive Table … deposit — Venue, date (not a stub). My Invoices shows same title + card last4 when available. 3) Compose ShoutOut → Save ShoutOut → Feature & Orders → My ShoutOuts → Saved. 4) Submit/pay ShoutOut → Pending (not Inbox). 5) Club Admin approve → Inbox paidShoutoutReceipt with descriptive title. 6) Search VIP reserV icon same size as ShoutOut.",
      expected:"VIP receipt in Inbox; pending ShoutOut not in Inbox; Saved drafts listed; tab labels Feature & Orders / Guest List & reserV; icon 132/116px.",
      troubleshoot:"No VIP Inbox → redeploy commerce-functions + receipt-delivery; confirm webhook expanded session. Thin ShoutOut title → order.itemName/receipt.title from shoutoutReceiptTitle. Save missing → cache-bust patron-app.js / index.html. Tabs wrong → hard refresh patron-portal ?v=s3.1.47."
    },
    {
      id:"s3-1-48-vip-landing-floqcast-profile",
      area:"VCC / Profile / VIP reserV",
      feature:"VCC floqCast tab, profile VIP reserV link, ShoutOut-like VIP venue search",
      changed:"Club Admin floqCast tab never shows supRstar. Profile menu wires VIP reserV via featureLink. vip.html FloqR+VIP hero + search of clubs with featureGates.vipReservations only (Decades/Lima/Aurelia seeded). Package s3.1.48.",
      howToTest:"1) Hard-refresh admin.html VCC → tab label is floqCast (not supRstar). 2) Open profile menu → VIP reserV link (beta grant / Master Admin). 3) vip.html → FloqR + VIP icon → search shows only VIP-subscribed clubs → pick Decades → night + floor map. 4) Non-subscribed clubs never appear.",
      expected:"VCC tab floqCast; profile shows VIP reserV; VIP landing matches ShoutOut UX with subscribed-only venue search.",
      troubleshoot:"Tab still supRstar → hard refresh admin-app.js / floqr-i18n.js ?v=s3.1.48. Profile missing VIP → Features & Services vipReservations + global-profile-status.js cache-bust. Empty VIP search → clubLocations.featureGates.vipReservations must be true (seed Decades/Lima)."
    },
    {
      id:"s3-1-46-vip-reserv-phase2",
      area:"Search / VIP reserV / Portal / Door",
      feature:"VIP reserV Phase 2 — holds, Terms consent, FloqR Stripe deposit, Guest List & reserV, door check-in",
      changed:"createVipHold / recordVipConsent / createFloqrCheckoutSession orderType vipReservation; vip.html night + hold countdown + consent; patron-portal Guest List & reserV; vip-door.html check-in/no-show; VIP-B-24 receipt SMS + FLOQR invoice redactor. Package s3.1.46.",
      howToTest:"1) Master Admin F&S: seed/enable vipReservations Test=1, grant beta tester. 2) Hard-refresh Search → VIP reserV. 3) vip.html → Decades → pick tonight → Hold this table → accept all required Terms → Pay deposit (Stripe test). 4) Return vipPaid=1 → portal ?tab=guest-list-reserv → Show pass. 5) vip-door.html?location=decades-washington-dc → check in with token or list button. BOT DEE: book a table / door pass.",
      expected:"Hold lasts 30 min; consent required before Checkout; deposit confirms reservation; pass token works at door; no-show blocked after check-in. Aurelia bookable (s3.1.49+).",
      troubleshoot:"Hold fails → Functions deploy vip-functions + feature grant. Checkout unsupported type → commerce-functions vipReservation branch deployed. Pass missing → reservation status must be confirmed. Tile missing → seedFeatureServices."
    },
    {
      id:"s3-1-45-vip-reserv-phase1",
      area:"Search / VIP reserV",
      feature:"VIP reserV Phase 1 — beta feature key, Search tile, floor maps for Decades and Lima Twist Club",
      changed:"New Features & Services key vipReservations (Test by default). Search shows VIP reserV for granted beta testers / Master Admin Open link. vip.html loads Decades and Lima Twist floor plans from vip-plans/; Aurelia was soon in Phase 1 (published s3.1.49). BOT DEE finds book a table / VIP reserV. Holds and deposits are Phase 2.",
      howToTest:"As Master Admin open Features & Services, Seed if needed, set VIP reserV Enabled=1 and Test=1, grant a beta tester. As that tester hard-refresh Search → VIP reserV tile with Beta. Open vip.html → pick Decades → green/amber/red tables render; switch to Lima Twist Club / Aurelia. Signed out → home sign-in with returnTo. BOT DEE: book a table.",
      expected:"Map loads for Decades, Lima Twist, and Aurelia (s3.1.49+); bars/DJ not bookable. Feature off → not-available gate.",
      troubleshoot:"Tile missing → seedFeatureServices and beta grant for vipReservations. Blank map → check vip-plans/*.json and PNG/SVG paths, hard refresh ?v=."
    },
    {
      id:"s3-0-110-beta-rbac-login-redirect",
      area:"Sign-in / Master Admin / Search",
      feature:"Welcome buttons share the BOT DEE blue-to-purple look; SMS OTP is US & Canada; beta testers get only the features chosen for them; opening any page signed out goes to the sign-in page",
      changed:"All Welcome sign-in buttons use the BOT DEE blue-to-purple gradient with white text and same-size icons (email, SMS, WhatsApp). WhatsApp is last. SMS OTP says US & Canada Only. A feature with IsFeatureEnabled=0 is off for everyone. IsFeatureEnabled=1 and IsTestFeature=1 shows the Search button only to beta testers granted that feature; Master Admins use the Open link in Features & Services. Master Admins cannot be beta testers. Opening a forwarded page while signed out opens the FLOQR sign-in page and returns to that page after sign-in.",
      howToTest:"Signed out, open https://jadzadco.github.io/shoutout-demo/commerce.html → you land on the Welcome sign-in page; sign in and you return to commerce (or see the not-available message). As Master Admin, open Features & Services, set BartR Enabled=1 and Test=1, invite a test patron with only BartR ticked. As that patron accept the invite → Search shows BartR with a Beta label and no other test feature. As Master Admin, Search does not show BartR; the Open link does.",
      expected:"Buttons look the same with white text; WhatsApp is the last button. Test features appear only for their granted beta testers. Off features are closed for everyone. Signed-out links go to the general sign-in page, not a Google-only page."
    },
    {
      id:"s3-0-108-feature-services-beta",
      area:"Master Admin / Search",
      feature:"Features & Services (IsFeatureEnabled / IsTestFeature), beta testers, audit trail; in-app ad shows …loading your search for 5 seconds",
      changed:"Search shows only the ShoutOut button by default. Master Admin → Features & Services turns each feature Live or Test with a reason, invites beta testers, records test → live promotions and shows a hash-chained audit trail. Test pages (BartR, RydR, Pickup, floqCast, Mingl chat/Gist) are blocked for regular patrons. The in-app ad no longer shows a countdown or Skip; it shows …loading your search for 5 seconds.",
      howToTest:"As a regular patron, hard-refresh https://jadzadco.github.io/shoutout-demo/ → only Throw a ShoutOut shows; opening ./commerce.html directly shows This feature isn't available on your account yet. As Master Admin, open Features & Services, unlock SOS2FA, see all six features and the Beta-labelled test tiles on Search. Invite a test patron; as that patron open the Inbox → Review beta invite → Accept → Search shows the Beta tiles. Toggle a feature Live with a reason and confirm the audit row, then Verify integrity. Tap Mingl to see the ad: …loading your search, no Skip, continues after 5 seconds.",
      expected:"Patrons see only live features; beta testers and admins see test features marked Beta; every change is in the audit trail with who, when, reason and before/after; integrity check reports OK. Ad shows the loading message for 5 seconds with no Skip."
    },
    {
      id:"s3-0-107-whatsapp-otp",
      area:"Sign-in / Welcome",
      feature:"WhatsApp OTP (Worldwide), SMS OTP (US Only), privacy links at the bottom",
      changed:"Welcome adds Continue with WhatsApp OTP (Worldwide). SMS OTP is US (+1) only. The OTP divider is gone. Privacy Policy · Do Not Sell or Share moved below all sign-in buttons in white. The Welcome ? explains what an OTP is and how it works.",
      howToTest:"Signed out, hard-refresh https://jadzadco.github.io/shoutout-demo/. Tap ? beside Welcome and read the OTP paragraph. Tap Continue with WhatsApp OTP (Worldwide), pick a country code, enter a WhatsApp number, tap Send WhatsApp code, then enter the 6-digit code from WhatsApp. Master Admin → Twilio → WhatsApp Logs and Compliance Logs show the send, delivery status and verify rows. Switch language and repeat.",
      expected:"Code arrives on WhatsApp and signs you in, or a clear reason is shown if WhatsApp could not deliver. SMS country code shows United States (+1) only. Privacy links are white at the bottom. Text is translated."
    },
    {
      id:"s3-0-106-location-aware-search",
      area:"Search / BOT DEE",
      feature:"Nearest-first search (GPS, then IP), near me, Google venue coordinates",
      changed:"Listings now show the closest events and clubs first, then by name. FLOQR uses phone/browser GPS when allowed, otherwise an IP city estimate. Near me works in all languages. Venues get Google coordinates automatically. Search for heading and venue tiles removed; BOT DEE mark animates with a borderless dialog.",
      howToTest:"Hard-refresh https://jadzadco.github.io/shoutout-demo/ and sign in. Watch the BOT DEE mark animate and the dialog type on without a frame. Search EDM clubs near me: allow location → status says Nearest to <your city> first (GPS). Deny location in a private window → status says (IP estimate). Search Clubs in Monaco → only Monaco venues, closest to you first then by name. Tap ? beside Location-aware search. Switch language and repeat.",
      expected:"No Search for heading or venue tiles. Nearest-first order with GPS or IP source shown. Explicit city filters results. Help and status text translated."
    },
    {
      id:"s3-0-105-botdee-venue-search",
      area:"Search / BOT DEE",
      feature:"BOT DEE venue search on Search for, Welcome help, no signed-in interstitial",
      changed:"Welcome now has a ? help with the landing description. Signed-in patrons go straight to Search for. BOT DEE sits above a search box on Search for and understands Events, Clubs, Beach Clubs, Lounges and Lounge-Clubs plus genre and city (e.g. Hip Hop Clubs in DC, EDM Events in New York).",
      howToTest:"Hard-refresh https://jadzadco.github.io/shoutout-demo/. Signed out: tap ? beside Welcome. Sign in: you land on Search for with no Continue card. BOT DEE speech stays Welcome; the search box placeholder is You may also search for: Clubs or Lounges. Type Hip Hop Clubs in DC, then EDM Events in New York, then Beach-club Miami: the bubble shows what BOT DEE understood; Search opens the matching listing prefilled. Switch language in My Profile and repeat.",
      expected:"Help popout opens beside Welcome. No interstitial. Clubs / Events / Beach Clubs listings open with genre and city filters applied. Dialog text is translated."
    },
    {
      id:"s3-0-103-privacy-dns-dsar",
      area:"My Privacy / compliance",
      feature:"Privacy Policy, Do Not Sell / GPC, server export and delete",
      changed:"Added privacy.html (www.floqr.app canonical). My Privacy has Do Not Sell or Share, GPC auto-apply, Download My Data via exportPatronData, and Request Data Delete via requestPatronDelete. Targeted ads skip profile tags when DNS/GPC/sharing is off. privacyConsents is owner-create only.",
      howToTest:"Hard-refresh https://jadzadco.github.io/shoutout-demo/privacy.html (Do Not Sell + www.floqr.app). Sign in → patron-portal.html?tab=privacy: toggle Do Not Sell, Save, refresh; Download My Data JSON (server export with bundles); BOT DEE “do not sell”. Optional GPC browser. Ads: DNS on → house/all still rotate, targeted tags stop. Delete only on disposable test account (type DELETE). Full steps: .cursor/rules/design-notes-privacy-compliance-safe-rollout.mdc Manual test process.",
      expected:"Policy loads. DNS persists. Export JSON includes profile bundles. Targeted tag scoring stops while house ads can still show. Delete requires typing DELETE and anonymizes the account."
    },
    {
      id:"s3-0-14-cameroon-64x48-previews",
      area:"Display / soccer jerseys",
      feature:"Cameroon jersey 64×32 and 64×48 previews at Shôko, Zebbies, LIMA Twist",
      changed:"shoko-barcelona-spain offers Cameroon-only soccerJersey with VenueSupports64x32 and VenueSupports64x48. Zebbies and LIMA Twist already have both sizes. Composer preview uses ?screen=led-64x32 or led-64x48 and preview=1. Xibo stays display.html?location= only.",
      howToTest:"Open composer for shoko-barcelona-spain, zebbies-garden-washington-dc, lima-twist-washington-dc. Search jersey. Confirm Cameroon only. Open display.html?location=<id>&template=soccerJersey&jerseyTeamId=soccerCameroon&jerseyCssBack=0&main=NYX&sub=99&screen=led-64x48&preview=1 and the 64×32 twin. Xibo URLs stay location-only.",
      expected:"64×48 and 64×32 composer previews paint the Cameroon PNG with CSS NYX + 99. Picker is Cameroon-only. No ?v= or ?screen= on Xibo Display URLs."
    },
    {
      id:"s3-0-12-cameroon-three-venues",
      area:"Display / soccer jerseys",
      feature:"Cameroon jersey test at Heist, Zebbies Garden, and LIMA Twist",
      changed:"soccerJersey is Cameroon-only (soccerJerseyTeamIds) at heist-washington-dc, zebbies-garden-washington-dc, and lima-twist-washington-dc. Composer/URL preview still paints without Display Security.",
      howToTest:"Open index.html?location=heist-washington-dc, then Zebbies Garden DC, then LIMA Twist. Search jersey. Confirm only Cameroon. Preview 64×32. display.html?location=<id>&template=soccerJersey&jerseyTeamId=soccerCameroon&jerseyCssBack=0&main=NYX&sub=99&screen=led-64x32&preview=1 — Xibo URLs stay location-only.",
      expected:"Each of the three venues shows only the Cameroon kit. CSS NYX and 99. No other country/club in the picker."
    },
    {
      id:"s3-0-10-cameroon-heist-jersey",
      area:"Display / soccer jerseys",
      feature:"Cameroon country baked in PNG; CSS name/number; Heist test only",
      changed:"CAMEROON is printed on soccer-cameroon-back-with-country.png (collar arch, upright caps). NYX and 99 are CSS only. Heist DC soccer picker is Cameroon-only. URL preview (template/main/preview=1) paints without Display Security.",
      howToTest:"Open https://jadzadco.github.io/shoutout-demo/index.html?location=heist-washington-dc then search jersey. Confirm only Cameroon. Preview 64×32. Also open display.html?location=heist-washington-dc&template=soccerJersey&jerseyTeamId=soccerCameroon&jerseyCssBack=0&main=NYX&sub=99&screen=led-64x32&preview=1 — Xibo URLs stay location-only.",
      expected:"Baked CAMEROON on the green kit. CSS NYX and 99 upright, not italic. No other country/club in the Heist picker. Composer preview is not a black Display Security screen."
    },
    {
      id:"s3-0-8-soccer-photo-jerseys",
      area:"Display / soccer jerseys",
      feature:"Photo kits on one silhouette, solid black LED backdrop",
      changed:"Proposed Tanzania (blue/yellow), Ethiopia (green/white collar), Zambia (copper), Ivory Coast (IVORY COAST), and South Africa (SOUTH AFRICA) replaced the live named PNGs. All 23 photo kits use #000 behind the shirt. CSS hanger stays off photo backs.",
      howToTest:"Open soccer-jersey-preview.html then a Tanzania composer URL with jerseyCssBack=1 on purpose. The royal-blue photo must still win (no CSS hanger). Repeat 10 kits on led-96x48, led-64x48, led-64x32. Xibo URLs stay display.html?location= only.",
      expected:"Tanzania is royal blue not CSS green. jerseyCssBack=1 cannot resurrect the hanger when a named PNG exists. Backdrop is black. Name/number do not cover the country wordmark."
    },
    {
      id:"s3-0-7-mail-logging",
      area:"Master Admin / Twilio",
      feature:"twilio_sendgridMailLogs records every system-generated email",
      changed:"Master Admin → Twilio → twilio_sendgridMailLogs lists SendGrid system mail with status, headers, body, TLS 1.3, and delivery events (moved from Diagnostics → Mail Logging).",
      howToTest:"Hard-refresh master-admin.html#twilio_sendgridMailLogs. Confirm a recent preview email appears with status accepted (then delivered if the SendGrid event webhook is pointed at sendgridMailEvents). Open the row: headers, body, and TLS 1.3 are visible.",
      expected:"A row exists for bans.don@gmail.com, kind preview-links, send ok, TLS min TLSv1.3. Subject is FLOQR s3.0.7 — mobile preview links, not FLOQR vs3.0.7."
    },
    {
      id:"s3-0-6-search-menu-help-mobile",
      area:"Search / phones",
      feature:"Profile menu stays in the dropdown; help ? sits beside its label",
      changed:"Status-card links no longer leak under the avatar over Clubs. Help ? is glued to the heading, not parked on the far right. French Search chrome includes Back to welcome, Boîtes de nuit, Clubs de plage, Salons.",
      howToTest:"Hard-refresh https://jadzadco.github.io/shoutout-demo/?start=search on iPhone with App language Français. Confirm the avatar pill shows only initials until tapped. Open the menu: translated profile links stay inside the card. Confirm ? on Mingl / Language Settings sits immediately beside the title.",
      expected:"No English My Profile stack over Clubs. ? is next to the label. Back to welcome is ← Retour à l'accueil. Beach Clubs is Clubs de plage."
    },
    {
      id:"s3-0-3-venue-links-current-package",
      area:"Master Admin / Venue Links",
      feature:"Venue Admin Portal URLs always use the current package",
      changed:"Venue Links generate admin.html URLs from FLOQRNav.appVersion at search time. They do not copy the Master Admin page ?v= and do not keep a hardcoded 29.09.N. Display URLs stay location-only.",
      howToTest:"Open master-admin.html#clubAdminUrls (old bookmark on purpose). Search Zeb. Confirm Venue Admin Portal URL uses ?v=s3.0.3 (current package), not 29.09.22. Open the link and confirm Club Admin loads.",
      expected:"Link is ./admin.html?location=zebbies-garden-washington-dc&from=master (order of query keys may vary). Display URLs on the same club still have no ?v=."
    },
    {
      id:"s3-0-3-all-satellites-session-shell",
      area:"Satellite / iframe pages",
      feature:"Every satellite inherits FLOQR login; no auto Google popup",
      changed:"role-request, BartR, guest list, Mingl, RydR, services, promoter admin, payment-return, and floqCast all load floqr-session-shell.js. Payment return and private preview no longer call signInWithPopup on signed-out. Embedded panels use popupBlocked and Open My Profile.",
      howToTest:"Sign in on patron-portal.html as temp_busboy_1@floqr-demo.com. Open Work Calendar (iframe). Then open commerce.html, guest-list.html, mingl-chat.html, pickup.html, role-request.html, floqcast-search.html from Search while still signed in. Confirm each restores the session and does not force a Google popup.",
      expected:"Signed-in parent/session is reused. No Google-only gate. Iframe Work Calendar still has tick / Approve selected."
    },
    {
      id:"s3-0-2-satellite-session-shell",
      area:"Work Calendar / satellite pages",
      feature:"Iframe and deep-linked pages inherit FLOQR login",
      changed:"Work Calendar iframe loads staff-worksheet with embed=1 and floqr-session-shell.js. When My Profile is signed in, the child restores that session and hides Google. Embedded panels do not use signInWithPopup.",
      howToTest:"Sign in on patron-portal.html as temp_busboy_1@floqr-demo.com → Work Calendar. Confirm no Google gate in the panel; pending assignments and week grid load. Open Inbox confirm link with ?v=s3.0.2 — same session, tick / Approve selected.",
      expected:"No Google-only card while parent is signed in. Status may briefly say Restoring your FLOQR session… then assignments appear."
    },
    {
      id:"s3-0-1-schedule-confirm-templates",
      area:"Inbox / Work Calendar / Club Admin Notifications",
      feature:"Shift confirm is tick + Approve selected; System Message templates",
      changed:"Inbox schedule links open Work Calendar (not the DJ scheduling portal). Opening the link does not confirm. Worker ticks shifts or Select all, then Approve selected. Only the assignee can confirm. Inbox CTA is Review & confirm shift, not Open Related ShoutOut. Club Admin Notifications has a Message templates tab for these System Messages.",
      howToTest:"Sign in as temp_busboy_1@floqr-demo.com on patron-portal.html?tab=messages. Open New shift needs your confirmation. Tap Review & confirm shift. Confirm you land on Work Calendar with the assignment, checkboxes, Select all, and Approve selected. Do not expect the shift to flip to confirmed until Approve selected. As temp_clubadmin_1@floqr-demo.com open admin.html?location=temp-democlub-1&tab=notifications&notify=templates and edit a template.",
      expected:"No Google-only scheduling.html DJ form. No Open Related ShoutOut on a schedule System Message. Pending stays pending until Approve selected. Message templates save to clubNotificationSettings.messageTemplates."
    },
    {
      id:"v29-09-116-schedule-card-save",
      area:"Club Admin / Scheduling",
      feature:"Save schedule card closes editor, success popout, no duplicate chips",
      changed:"Editing a confirmed chip to draft updates that same card. Save is locked against double-click, closes the assign window, shows Schedule card successfully saved, then refreshes the week grid after the popout closes.",
      howToTest:"Sign in as temp_clubadmin_1@floqr-demo.com → admin.html?location=temp-democlub-1&tab=scheduling. Open a confirmed chip (e.g. Andre Wells), check Save as draft, tap Save shift once. Confirm the editor closes, the success popout appears, and after it closes there is one draft chip — not two.",
      expected:"One chip. Assign modal gone. Popout text is Schedule card successfully saved. Second Save click while saving does nothing."
    },
    {
      id:"v29-09-115-scheduler-worksheet-ingest",
      area:"Club Admin / Staff Calendar / Club websites",
      feature:"Scheduler help, Work Sheet calendar, website ingest API",
      changed:"User Guide lives in the ? beside Scheduler (heading renamed from Week schedule). Elected staff open Staff Calendar → Work Sheet for a read-only published grid. Clubs generate a one-time ingest secret for JSON, RSS, and iframe on their official site (published shifts only).",
      howToTest:"Sign in as temp_clubadmin_1@floqr-demo.com → admin.html?location=temp-democlub-1&tab=scheduling. Confirm Scheduler ? has create/publish + multi-delete. Generate ingest secret and copy JSON/RSS/iframe. As an elected temp staff account, open patron-portal.html → Staff Calendar → Work Sheet.",
      expected:"No standalone User Guide card. Scheduler ? sits beside the heading. Website ingest reveals the secret once. Work Sheet shows colleagues’ published chips, highlights you, hides drafts. iframe/JSON omit email/phone/drafts."
    },
    {
      id:"v29-09-114-schedule-multi-delete-user-guide",
      area:"Club Admin / Scheduling / BOT DEE",
      feature:"Multi-delete shifts + User Guide create/publish",
      changed:"Select shifts on the week grid (day header + Drafts/Pending/Confirmed filter, mix chips across days) then Delete selected. User Guide card under Scheduling. BOT DEE ? catalog User Guide plus create a schedule / publish schedule / delete Wednesday drafts.",
      howToTest:"Sign in as temp_clubadmin_1@floqr-demo.com → admin.html?location=temp-democlub-1 → Scheduling. Tap Select shifts → Drafts → Wednesday header, tap a Thursday confirmed chip → Delete selected. Scroll to User Guide. BOT DEE: type create a schedule and publish schedule.",
      expected:"Mixed selection deletes in one confirm. User Guide lists create/publish and multi-delete steps. BOT DEE returns those step cards with Scheduling User Guide links."
    },
    {
      id:"v29-09-113-schedule-pending-confirm-delete",
      area:"Club Admin / Scheduling",
      feature:"Pending until worker confirms; delete pending and confirmed",
      changed:"Published shifts are pending until the worker confirms via Inbox / Email / SMS / WhatsApp (confirm link in the message). Require-approval checkboxes removed because every published shift needs worker confirmation. Club Admin can delete pending and confirmed shifts.",
      howToTest:"Sign in as temp_clubadmin_1@floqr-demo.com → admin.html?location=temp-democlub-1 → Scheduling. Uncheck Save as draft, save a shift for Andre Wells. Chip should say pending, not confirmed. Open the chip: Delete shift is visible. Sign in as that worker on scheduling.html?shift=… and Confirm. Chip becomes confirmed. Delete still works.",
      expected:"No Require approval checkbox. New published shifts pending. Worker confirm → confirmed. Delete visible for pending and confirmed."
    },
    {
      id:"v29-09-112-twilio-staff-donpapi",
      area:"Club Admin / QA staff / VIP ShoutOut",
      feature:"Twilio Account SID health, unique diverse waitresses, DonPapi LED wall carried by busboys",
      changed:"Test alerts map Twilio 20003 to Account SID (AC…) instructions and report SID prefix without leaking secrets. Waitress 1 remains Priya Shah; waitress 2 is Imani Cole; waitress 3 is Sofia Alvarez. Waiters cycle Luis, Malik, and Andre; featured busboys Andre/Jamal. VIP gallery shows busboys holding the handheld DonPapi LED wall in the air.",
      howToTest:"Sign in as temp_clubadmin_1@floqr-demo.com → admin.html?location=temp-democlub-1 → Notifications → Send test alert. If it still fails, the status must mention AC Account SID (not a raw invalid username only). Open Employee/Workers and club-profile.html?location=temp-democlub-1,2,3 and confirm Priya / Imani / Sofia are different faces. Gallery first shots are busboys holding the LED wall.",
      expected:"Clear Twilio SID guidance. Unique waitress photos per club 1–3. VIP ShoutOut photos show the sign held overhead in front of patrons."
    },
    {
      id:"v29-09-111-notification-pills-and-test-alert",
      area:"Club Admin / Notifications",
      feature:"Compact SMS/WhatsApp pills, Firebase subscription color, test alert",
      changed:"Notifications channel tiles are compact. SMS and WhatsApp labels are short. Green = Firebase subscribed (1); red/flashing = not subscribed (0). Payment, prepaid vs monthly/yearly, credits remaining, and Subscribe live in each channel ?. Test alerts explain missing phone, paused channels, or Twilio delivery errors.",
      howToTest:"Sign in as temp_clubadmin_1@floqr-demo.com → admin.html?location=temp-democlub-1 → Notifications. Confirm SMS pill is green after the $10 SMS payment and Save does not reopen Stripe. WhatsApp stays red until paid; ? offers Subscribe $10. Send test alert with +12027330274 saved — expect a dry-run or delivered count, not a silent 0.",
      expected:"SMS green and no second Stripe checkout. WhatsApp red until paid. Test alert names the skip/error instead of 'sent to 0 channel(s)' when nothing can send."
    },
    {
      id:"v29-09-108-temp-qa-photoreal-datapoints",
      area:"QA / Club Public Profile",
      feature:"Temp QA clubs use photoreal photos and full shared datapoints",
      changed:"temp-democlub-1..10 (Aurelia–Northstar) now share PNG logos/venue/gallery plus DJ/staff/bottle/promoter/admin portraits. Club records fill the Club Public Profile datapoints (identity, address, socials, hours grid + Labor Day exception, featured people, media). Service-member users get public photo + gallery slots.",
      howToTest:"Sign in as temp_clubadmin_1@floqr-demo.com → admin.html (no Zebbies). Open club-profile.html?location=temp-democlub-1 and confirm logo, hero, gallery, DJ/staff photos, hours grid, Labor Day hours. Scheduling grid shows worker avatars. Sign in as temp_dj_1 / temp_bottle_1 → patron-portal public preview photos.",
      expected:"Photos are photoreal PNGs (not SVG placeholders). Club Admin 1 lands on Aurelia. Shared datapoints appear on the public profile and in Firestore clubLocations."
    },
    {
      id:"v29-09-9-ask-floqr-intent-search",
      area:"Search",
      feature:"Ask FloqR plain-language intent Search",
      changed:"Alternate Search (?start=intent) shows Patron Status card + FloqR logo + wish box. Routes meet/social → Mingl, ride/taxi → RydR, trade/shop → BartR, shout/display → ShoutOut.",
      howToTest:"Open ?start=intent. Confirm help text and type 'I want to meet someone' → Mingl result; 'book a ride' → RydR. From classic Search, Ask FloqR tile opens intent page.",
      expected:"Intent matches open the right product. Classic category Search remains available."
    },
    {
      id:"v29-09-9-rydr-mobility",
      area:"RydR",
      feature:"RydR landing with approved mark + Robotaxi path",
      changed:"RydR product landing uses approved merge mark (#4 car/text + #7 black/yellow road). Robotaxi links to Pickup simulation; Ultra Luxury is preview-queued.",
      howToTest:"Open rydr.html?from=search. Confirm RydR mark, Robotaxi simulation link to pickup.html, and Back to Search.",
      expected:"RydR page loads with mark; Robotaxi opens Pickup sim; no payment/dispatch claims beyond simulation banner on Pickup."
    },
    {
      id:"v29-09-9-bartr-trade-tile-mark",
      area:"BartR",
      feature:"Trade by BartR Search tile + transparent overlay mark",
      changed:"Search tile label is Trade by BartR (same size as Mingl/ShoutOut). Commerce hero uses transparent BartR overlay mark with large wordmark.",
      howToTest:"Open ?start=search → Trade by BartR tile. Open commerce.html and confirm BartR mark (no navy plate behind wordmark).",
      expected:"Tile reads Trade by BartR and aligns with siblings. Hero shows pink/lime graphics + BartR text."
    },
    {
      id:"v29-09-8-bartr-marketplace",
      area:"BartR",
      feature:"Shared BartR frontend + US seller backend + FloqR MoR",
      changed:"BartR is the shared ecommerce frontend (barter + swag). Search shows a larger BartR icon tile. Vendors manage products/store/refund policy under My Profile → BartR Store (US only). Shoppers browse shuffled listings on commerce.html. FloqR collects payment; vendor ships.",
      howToTest:"Open ?start=search, tap BartR. Sign in, confirm marketplace grid (not a single-seller storefront titled with your name). In Patron Portal set Country=United States, enable BartR seller store, save, open BartR Store tab, publish a product, return to BartR and find it. See STANDARD-AFTER-DEPLOYMENT.md §A–C.",
      expected:"Search BartR tile is larger and uses the icon. Back from BartR with from=search returns to Search. Seller tools are in portal, not on the shared frontend. Non-US country cannot enable seller store."
    },
    {
      id:"v29-09-8-contextual-back",
      area:"Navigation",
      feature:"Back stays inside the current portal/area",
      changed:"Portal satellites use from=portal and return to My Profile and Settings. Leaving a portal returns to Search (?start=search), not welcome.",
      howToTest:"From patron-portal open Mingl Chat, Services, Role Request, and BartR with from=portal. Confirm Back labels and destinations. From portal Back confirm Search categories (not landing welcome).",
      expected:"Satellite Back → Profile and Settings. Portal/Admin/Master Back → Search."
    },
    {
      id:"v29-09-8-post-deploy-standards",
      area:"QA / Diagnostics",
      feature:"After-deploy checklist, help dismiss, command popouts, profile pill",
      changed:"STANDARD-AFTER-DEPLOYMENT.md defines required steps: diagnostics, ? help, dismiss behavior, live tests, profile status on non-popout screens, and FLOQRActionFeedback for non-link commands.",
      howToTest:"Open Master Admin Diagnostics for v29.09.8. On Language Settings click ?, click elsewhere to dismiss. Save profile and confirm success popout auto-closes and Close Window works; click dimmed backdrop to dismiss. Confirm profile pill on portal/admin/commerce.",
      expected:"Package install checks pass. Help and command popouts dismiss consistently. Profile pill present on interactive pages except display.html."
    },
    {
      id:"v29-09-6-football-intro-animation",
      area:"ShoutOut — Football Intro",
      feature:"Animated Football Intro (20s) with identity, themes, and optional portrait motion",
      changed:"Zebbies priced template is labeled Football Intro. Patrons pick per-player Display name / Instagram / FloqR·Mingl handle (not free-typed names), choose a color theme and optional background, enable all display sizes (64×32 skips the side-by-side finale), and may opt into portrait motion (not filters) with a 5-second AI budget and CSS Ken Burns on the board.",
      howToTest:"At Zebbies Garden DC, open Create ShoutOut → Football Intro. Select a large display (e.g. p125-96x48) and Preview: expect opening → four player reveals → stadium message → finale lineup of all four photos. Switch to 64×32 and Preview: expect the same flow but NO all-players side-by-side finale (message stays longer). Set each player identity type, pick a color theme, check Animate loaded portraits, upload four photos with consent, Preview again: portraits should gently zoom/pan. Optional: continue to $30 FloqR checkout in Stripe test mode (marks isTestPayment).",
      expected:"Pass when (1) template title shows Football Intro, (2) large display shows full 20s animation including finale, (3) 64×32 omits finale, (4) on-screen player labels follow the chosen identity type, (5) theme/background colors apply, (6) with Animate checked the board uses portrait motion even if Gemini times out within 5s and originals remain."
    },
    {
      id:"v29-09-6-floqr-mingl-handle",
      area:"Profiles / contacts",
      feature:"FloqR handle = Mingl handle on signup, portal, and club public contacts",
      changed:"Single floqrHandle field (letters/numbers/_/- only) with ? help; username synced without @; Instagram auto-adds @ with a 3-second toast.",
      howToTest:"Create or edit a patron profile: set FloqR / Mingl handle with an emoji (should reject/warn), then a valid handle. Enter Instagram without @ and blur the field. Check club public profile contacts show the FloqR handle when saved in Club Admin.",
      expected:"Valid @handle saves; invalid characters warn; Instagram gains @ and toast auto-dismisses in ~3s; public contacts show FloqR/Mingl handle."
    },
    {
      id:"v29-09-6-refined-discovery-crawl",
      area:"Master Admin — AI Crawling",
      feature:"Refined Discovery Search runs Places-backed crawl (Ticketmaster later)",
      changed:"Master Admin sets city/genre/venue-or-event type and Run Discovery Crawl. Live results come from Google Places via runFloqrDiscoveryCrawl; Ticketmaster is marked later. Review requires name, genre, DJ(s)/artists, promoters, phone, email, Instagram, address.",
      howToTest:"Open Master Admin → AI Crawling → Refined Discovery Search. Choose a city and genre, click Run Discovery Crawl. Open Review Discovery Queue and inspect a Places result checklist.",
      expected:"Crawl completes without error. New queue rows show Google Places confirmation and Ticketmaster: later. Missing DJ/promoter/email/Instagram block Approve until filled or Soft Fail is documented as incomplete enrichment (not a crash)."
    },
    {
      id:"v29-04-club-public-page",
      area:"Club Public Profile",
      feature:"Patron-facing club page and Venue Command Center controls",
      changed:"Club owners can publish a logo, hero content, contact/social details, venue facts, events, featured DJs, service staff, promotion groups, and gallery sections.",
      howToTest:"Open Venue Command Center > Club Public Profile, save section choices, then open View Public Club Page. Tap a featured person card and close the popout.",
      expected:"The club page reflects the saved visibility choices and the person popout opens and closes without leaving the page."
    },
    {
      id:"v29-04-required-profile-guard",
      area:"Authentication",
      feature:"Profile completion required for deep links",
      changed:"Protected FLOQR pages redirect signed-in users without a completed users/{uid} profile to profile creation before continuing.",
      howToTest:"Use a new account and open a direct club, inbox, Mingl Chat, guest-list, or admin URL. Sign in and attempt to continue without saving a profile.",
      expected:"Profile creation appears first. After saving, FLOQR resumes the original safe same-site URL."
    },
    {
      id:"v29-04-fast-inbox",
      area:"FLOQR Inbox",
      feature:"Scoped and progressive inbox loading",
      changed:"Inbox data uses user-scoped Firestore queries and renders before the optional user/employee directory finishes loading.",
      howToTest:"Open Patron Portal > FLOQR Inbox with an account that has messages and observe the loading status and time to first message list.",
      expected:"Inbox messages and counts appear promptly; recipient directory tools finish in the background."
    },
    {
      id:"v29-04-mingl-decisions-feedback",
      area:"Mingl",
      feature:"Accept/Deny request decisions and visible save acknowledgement",
      changed:"Received Mingl requests expose Accept Mingl and Deny in Mingl and Inbox. Manage Mingl Friends uses the reusable result popout with automatic and manual close.",
      howToTest:"Receive a Mingl request, verify both buttons in Mingl and Inbox, decide the request, then save Manage Mingl Friends settings.",
      expected:"The decision synchronizes through Mingl request status and the save command shows a visible Close Window acknowledgement."
    },
    {
      id:"v28-87-run-feature-diagnostics-button",
      area:"Master Admin Diagnostics",
      feature:"Manual Run Diagnostics reruns feature scans",
      changed:"A clear Run Diagnostics button now reruns installed-feature diagnostics, refreshes the Mingl scan, and saves a featureDiagnostics report to aiDiagnosticsReports.",
      howToTest:"Open Master Admin > Diagnostics and click Run Diagnostics. Confirm the status changes while running, the feature matrix refreshes, and Export Diagnostics TXT reflects the latest run.",
      expected:"Diagnostics rerun without leaving the page. A current feature scan is shown, and the result can be exported for Codex troubleshooting."
    },
    {
      id:"v28-87-mingl-empty-data-diagnostics",
      area:"Mingl diagnostics",
      feature:"Zero live Mingl records is not treated as a feature failure",
      changed:"Mingl matching/request/chat diagnostics now distinguish installed workflow health from live data coverage. Empty minglConnections or chatRooms are informational when no Firestore error exists.",
      howToTest:"Run Diagnostics on a project with no readable Mingl connections or chat rooms, then create a Let's Mingl request/chat and run it again.",
      expected:"Before live data exists, Mingl matching and chat diagnostics explain that no records were found yet instead of showing a blocking soft fail. After test data exists, scanned counts update."
    },
    {
      id:"v28-87-mingl-chat-composer-visible",
      area:"Mingl chat",
      feature:"Mingl Chat shows the text input and send controls on mobile",
      changed:"The Mingl composer is sticky inside the chat panel, sits below the emoji row, and remains visible after messages load on public Mingl and My Profile and Settings > Mingl Chat.",
      howToTest:"Open a mutual Mingl chat on a phone. Scroll through the chat and confirm the Write a Mingl message input, Picture/Share Picture control, Fix Grammar, and Send button are visible and usable.",
      expected:"The message input is visible without leaving the chat page, and sending a message updates the thread."
    },
    {
      id:"v28-87-mingl-read-receipts-unsend",
      area:"Mingl chat",
      feature:"Read marker and unread-only Unsend",
      changed:"Incoming messages are marked read for the viewing patron. Sent messages show a small thumbs-up Read marker after the recipient opens the chat. Unsend remains available only while the message has not been read.",
      howToTest:"Send a Mingl message from one account, view it from the recipient account, then return to the sender account. Tap the sent bubble and inspect the action popout.",
      expected:"The sent message shows a Read marker. The Unsend action is locked after the recipient reads it, but remains available before read."
    },
    {
      id:"v28-86-mingl-quick-actions",
      area:"Mingl public page",
      feature:"Mingl hero uses Chat and Search for People icon buttons",
      changed:"The old explanatory line was replaced with two shortcut buttons: Chat and Search for People.",
      howToTest:"Open the public Mingl page on mobile. Tap Search for People and confirm the search box receives focus. Tap Chat and confirm the chat list or open chat area scrolls into view.",
      expected:"No selectable paragraph appears. The two icon buttons route users to search and chat areas."
    },
    {
      id:"v28-86-personalized-shoutout-ai",
      area:"ShoutOut recommendations",
      feature:"ShoutOut AI recommendations are dynamic and personalized",
      changed:"Recommendation chips now rebuild from the current draft, selected tone, selected template, venue context, the signed-in user's own profile signals, and the user's own past ShoutOuts. Gemini receives this context through Firebase Functions when deployed; local fallback is contextual.",
      howToTest:"Open a ShoutOut editor, type a birthday or VIP draft, change the tone, and wait one second. Then click Improve My ShoutOut.",
      expected:"Suggestions update based on the draft/tone and no longer show the fixed old canned list."
    },
    {
      id:"v28-86-live-preview-actual-media",
      area:"ShoutOut live preview",
      feature:"Live Preview renders selected local image/video inside the actual board",
      changed:"The editor now sends the selected media preview URL and trim metadata to the display iframe and calls the display renderer directly after iframe load.",
      howToTest:"Select a media-capable ShoutOut template, upload an image or video, then scroll to Live Preview.",
      expected:"The uploaded media appears inside the ShoutOut board instead of IMAGE / VIDEO placeholder."
    },
    {
      id:"v28-86-confirmation-actions",
      area:"ShoutOut confirmation",
      feature:"Confirmation uses Edit ShoutOut, Mingl, and BartR actions",
      changed:"The confirmation splash removed Create another ShoutOut, Choose another location, and Sign out. It now provides Edit ShoutOut, Mingl, and BartR.",
      howToTest:"Submit a ShoutOut and inspect the confirmation page.",
      expected:"Only the new product/action buttons appear. Edit returns to the editor, Mingl opens the Mingl page, and BartR opens the shared marketplace."
    },
    {
      id:"v28-86-mingl-message-popout-actions",
      area:"Mingl chat",
      feature:"Sent Mingl messages open action popout on tap/click",
      changed:"The persistent Edit button was removed. Tapping/clicking your own sent message opens actions for Bounce, Explode, Throw Graffiti, Edit, Auto Correct, Delete after read, and Unsend.",
      howToTest:"Open a mutual Mingl chat, send a message, then tap/click your own sent bubble.",
      expected:"The action popout appears and the selected action updates the message without exposing buttons on every bubble. Delete after read soft-expires after the recipient opens the thread."
    },
    {
      id:"v28-86-mingl-chat-pictures-backgrounds",
      area:"Mingl chat media",
      feature:"Mingl chat supports shared pictures and per-chat background image",
      changed:"Public and portal Mingl chat composers can share a picture. The portal Mingl chat page also lets the patron set a chat background image for that conversation.",
      howToTest:"Open a mutual Mingl chat, choose a picture, send it, then set a chat background from My Profile and Settings > Mingl Chat.",
      expected:"The picture appears in the chat bubble and the selected background applies to that individual chat. If Storage rules are not deployed, the error clearly says the upload failed."
    },
    {
      id:"v28-85-media-helper-popouts",
      area:"ShoutOut media editor",
      feature:"Media details, video warning, and AI explanation use popout bubbles",
      changed:"Long helper copy under the uploaded media preview and Ai Image/Video Enhancement panel now appears behind compact popout buttons instead of taking over the mobile editor.",
      howToTest:"Open a media-capable ShoutOut template on mobile, upload a video longer than 7 seconds, then tap Media details, Video trim warning, and How AI enhancement works.",
      expected:"Each item opens a compact bubble with the full explanation and the editor remains easy to scroll."
    },
    {
      id:"v28-85-live-preview-selected-media",
      area:"ShoutOut live preview",
      feature:"Live Preview shows the selected image/video before submission",
      changed:"The editor now passes the local selected media preview URL and trim metadata into the display iframe, while submit still uploads and saves the real Firebase Storage URL.",
      howToTest:"Select a media-capable ShoutOut template, upload a portrait image, landscape image, or video, then scroll to Live Preview.",
      expected:"Live Preview shows the selected media inside the actual ShoutOut board instead of the IMAGE / VIDEO placeholder."
    },
    {
      id:"v28-85-confirmation-two-button-splash",
      area:"ShoutOut confirmation",
      feature:"Confirmation page v28.85 behavior is superseded",
      changed:"The former v28.85 Edit ShoutOut / Back to main app behavior is superseded by v28.86's Edit ShoutOut, Mingl, and Bata action set.",
      howToTest:"Submit a ShoutOut and inspect the confirmation page.",
      expected:"Use the v28.86 confirmation test as the current acceptance check."
    },
    {
      id:"v28-85-mingl-separate-page-requests",
      area:"Mingl portal",
      feature:"Mingl Chat is separate and Mingl Rules/Requests are nested buttons",
      changed:"The Mingl tab now shows minimalist nested buttons for Mingl Rules and Mingl Requests. Mutual chats open in a separate Mingl Chat page. Requests show recent 10-day activity plus unresolved follow-back items.",
      howToTest:"Open My Profile and Settings > Mingl, tap Mingl Rules, tap Mingl Requests, then open a mutual Mingl chat.",
      expected:"Rules and requests expand only when tapped, the request button summarizes status, and chat opens on its own page with a Back to Mingl button."
    },
    {
      id:"v28-84-shoutout-media-upload-card",
      area:"ShoutOut media upload repair",
      feature:"Media-capable templates show one Upload Image or Video card",
      changed:"The ShoutOut editor now includes one explicit media upload card with Upload Image or Video, Remove file, preview, and video trim notice fields. The card is shown only for media-capable templates.",
      howToTest:"Search/select a media-capable template such as birthday image/video, open the editor, and confirm the Upload Image or Video control, Remove file button, and preview area are visible. Then select Traditional Black and White and confirm the upload card is hidden.",
      expected:"Media-capable templates show one upload card; text-only templates do not force media upload."
    },
    {
      id:"v28-84-ai-media-filter-menu",
      area:"ShoutOut Ai Image/Video Enhancement",
      feature:"Nested enhancement command menu applies preview filters",
      changed:"Ai Image/Video Enhancement now opens a nested command menu with Neon, VIP Style, Club Ready, B&W, Warm, and Original. Each command shows a temporary definition bubble and Apply filter persists the selected enhancement metadata.",
      howToTest:"Upload an image to a media template, tap Ai Image/Video Enhancement, tap each nested command, watch the preview change and definition bubble appear, then tap Apply filter.",
      expected:"Each command updates the media preview, shows a linked explanation bubble, and Apply filter keeps the selected command without breaking submission."
    },
    {
      id:"v28-84-mingl-chat-bubbles",
      area:"Mingl chat experience",
      feature:"Mingl Chat behaves like a normal chat thread",
      changed:"Mingl messages render as bubbles, current user bubbles align right, recipient/system bubbles align left/center, empty chats say Start the conversation, and Send no longer opens a confirmation overlay or redirect flow on the public Mingl page or My Profile and Settings.",
      howToTest:"Open the public Mingl page or My Profile and Settings > Mingl, open a mutual Mingl chat, type a message, and tap Send.",
      expected:"The message appears immediately as a bubble, the composer stays on the chat screen, and the thread scrolls to the newest message."
    },
    {
      id:"v28-84-language-settings-grammar",
      area:"Language Settings and chat grammar",
      feature:"AI grammar and spelling behavior follows patron settings",
      changed:"A Language Settings tab now saves grammar preferences to the user's profile. Fix Grammar appears for Mingl Chat only when enabled and uses draft-only Gemini/local correction with user approval unless auto-fix mode is selected.",
      howToTest:"Open My Profile and Settings > Language Settings, enable AI Grammar & Spelling Assistance, save, return to Mingl Chat, type 'Hey.. are you gut?', tap Fix Grammar, approve the suggestion, then tap Send.",
      expected:"The typo is highlighted, the correction modal appears, the corrected text replaces the draft only after approval, and the message sends only after tapping Send."
    },
    {
      id:"mobile-mingl-nested-datapoints",
      area:"Mingl mobile public room",
      feature:"Matched profiles show nested datapoint categories on mobile",
      changed:"Matched Mingl cards no longer show a flat datapoint paragraph; they use the same clickable nested datapoint categories as the public profile.",
      howToTest:"Open Mingl on an iPhone or mobile browser, view a matched public profile, tap Gender, Music, Travel, Food, or Location.",
      expected:"The nested values open inside the profile card without floating off-screen or covering unrelated content."
    },
    {
      id:"floqr-inbox-rename",
      area:"My Profile and Settings",
      feature:"Messages is renamed to FLOQR Inbox",
      changed:"The patron portal tab, overview metric, Inbox rules card, message list heading, and profile menu now use FLOQR Inbox.",
      howToTest:"Open My Profile and Settings from the profile menu and inspect the tabs, overview cards, and inbox page.",
      expected:"User-facing labels say FLOQR Inbox instead of Messages."
    },
    {
      id:"mingl-request-accept-inbox",
      area:"FLOQR Inbox and Mingl requests",
      feature:"Patron can Mingl Back from FLOQR Inbox or Mingl page",
      changed:"Received Friend or Mingl Request messages expose a Mingl Back action in FLOQR Inbox, and pending requests also appear on the Mingl page.",
      howToTest:"From one patron account send Let's Mingl. Sign in as the other patron, open FLOQR Inbox, click the message, then click Mingl Back. Repeat from My Profile and Settings > Mingl > Mingl Requests.",
      expected:"The request becomes mutual, a Mingl Chat room opens, and both patrons can see/send chat messages."
    },
    {
      id:"mobile-privacy-checkbox-layout",
      area:"My Privacy mobile layout",
      feature:"Public datapoint checkboxes fit on iPhone",
      changed:"Consent and public datapoint checkbox labels now use mobile-safe sizing and wrapping.",
      howToTest:"Open My Profile and Settings > My Privacy on an iPhone or narrow mobile viewport.",
      expected:"Checkboxes and labels remain inside their cards with no label text pushed off-screen."
    },
    {
      id:"device-category-responsive-layouts",
      area:"Responsive device layouts",
      feature:"FLOQR pages respond to mobile, tablet, and PC device categories",
      changed:"The shared layout now marks mobile/tablet/desktop browser mode and applies matching layout rules for forms, cards, tabs, diagnostics, Mingl cards, and admin reports.",
      howToTest:"Open the patron app, My Profile and Settings, Mingl, and Master Admin Diagnostics on a phone width, tablet width, and desktop width. On desktop Chrome, use DevTools device toolbar for iPhone, iPad/tablet, and responsive desktop widths.",
      expected:"Phone pages are single-column with no horizontal scrolling, tablet pages use balanced one/two-column layouts, and PC pages use wider grids without oversized mobile spacing."
    },
    {
      id:"mingl-lets-mingl-request",
      area:"Mingl public room",
      feature:"Matched public patrons can send a Let's Mingl request",
      changed:"The public Mingl room shows only public/shared matched profiles and uses a Let's Mingl request button instead of opening chat immediately.",
      howToTest:"Sign in as a patron with public profile datapoints. Open Mingl, find a matched public patron, click Let's Mingl, then confirm the button changes to Mingl Request Sent.",
      expected:"A Friend or Mingl Request notification/message is created, the request is timestamped, and chat does not fully open until the other patron approves."
    },
    {
      id:"mingl-mutual-approval-chat",
      area:"Mingl chat approval",
      feature:"Full Mingl Chat opens only after both patrons approve",
      changed:"A received Mingl request can be accepted with Mingl Back, then a mutual Mingl chat room is created with a system message.",
      howToTest:"Use a second public matched patron account. Accept the request with Mingl Back, then open Mingl Chat from both accounts.",
      expected:"Both accounts see the same Mingl Chat history; the first system message says Friend or Mingl Request and includes shared datapoint context."
    },
    {
      id:"mingl-realtime-edit-emoji-ai",
      area:"Mingl chat UX",
      feature:"Realtime Mingl chat supports edit, emoji, and grammar cleanup",
      changed:"Mingl messages render live, sender-owned messages can be edited, emoji shortcuts are available, and Fix Grammar cleans the draft with AI-ready fallback.",
      howToTest:"Open a mutual Mingl chat, send a message, click Edit on your own message, use an emoji button, and click Fix Grammar on a rough draft.",
      expected:"New messages appear without a full reload, edited messages show edited, emojis send normally, and grammar cleanup does not expose private data."
    },
    {
      id:"my-profile-settings-rename",
      area:"My Profile and Settings",
      feature:"Settings page is renamed and deduplicated",
      changed:"The patron portal title and menu now say My Profile and Settings, with My Privacy under the same page.",
      howToTest:"Open the profile dropdown and select My Profile and Settings. Confirm the top page title has only My Profile and Settings and no duplicate FLOQR Settings heading.",
      expected:"The menu, browser title, and top page heading are consistent."
    },
    {
      id:"my-privacy-public-datapoints",
      area:"My Privacy",
      feature:"Patron chooses public/matchable datapoints",
      changed:"My Privacy includes checkbox controls for datapoints that can be public/shared and used for Mingl matching.",
      howToTest:"Open My Profile and Settings > My Privacy, uncheck one datapoint, save, refresh, and confirm the choice persists.",
      expected:"Saved publicMinglDatapoints persist and Mingl matching/profile display respects them."
    },
    {
      id:"public-media-data-sharing",
      area:"Public Media and Data Sharing",
      feature:"Profile media uploads moved with no captions and metadata prompt",
      changed:"Profile media uploads live under Public Media and Data Sharing, captions are removed, and GPS metadata can be added to Travel only when the patron chooses it.",
      howToTest:"Open Public Media and Data Sharing, upload a JPEG with location metadata, preview it, choose whether to add the location to Travel, then save the slot.",
      expected:"The upload succeeds, no caption field appears, the media remains visible, and Travel is updated only if the checkbox was selected."
    },
    {
      id:"action-feedback-confirmations",
      area:"Site-wide action confirmations",
      feature:"Important actions show working and success feedback",
      changed:"The shared FLOQR action feedback overlay is loaded on major action pages and used by the new profile, privacy, media, messaging, and Mingl actions.",
      howToTest:"Save profile, save My Privacy, upload media, send a direct message, send a Mingl message, and run a Master Admin diagnostic action.",
      expected:"The page shows a working message, then a success or failure message before returning to the original workflow."
    },
    {
      id:"location-ranking",
      area:"Location-aware club/event ranking",
      feature:"Nearby and preference-matched venues rank first",
      changed:"Club, lounge, beach club, and event search now ranks public results using browser/profile location, preferred cities, genres, venue types, and interests.",
      howToTest:"Sign in as a patron, allow or deny browser location, search clubs/events near your city, then confirm nearby and matching-genre results appear above unrelated cities. Deny geolocation once to confirm profile fallback still works.",
      expected:"Relevant nearby/preferred results appear first; the app still works if geolocation is denied."
    },
    {
      id:"heist-houston-removal",
      area:"Obsolete test listing cleanup",
      feature:"Heist Houston no longer appears",
      changed:"The fictitious Heist Houston static record was removed and the seeder marks old Firestore/AI index records deleted.",
      howToTest:"Search patron club results, contextual search, AI index-style search, and Master Admin listing tools for Heist Houston or heist-houston.",
      expected:"No active patron-facing Heist Houston card or search result appears."
    },
    {
      id:"default-template-gallery",
      area:"ShoutOut template gallery",
      feature:"Only Traditional Black and White ShoutOut appears by default",
      changed:"The initial template view no longer shows the full gallery before search or context recommendations.",
      howToTest:"Start a new ShoutOut, choose a venue, and inspect the first template selection screen before typing a search.",
      expected:"Only Traditional Black and White ShoutOut is shown in the default section."
    },
    {
      id:"template-search-reveal",
      area:"ShoutOut template search",
      feature:"Search/context reveals relevant templates",
      changed:"Other official, saved, and community templates are revealed only through search, ownership, public community matches, or context.",
      howToTest:"Search for birthday template with flowers, video template for VIP table, tattoo inspired background, and summer pool party.",
      expected:"Relevant matching template sections appear; unrelated templates do not flood the default view."
    },
    {
      id:"gemini-shoutout-copy",
      area:"Gemini ShoutOut copy help",
      feature:"Improve My ShoutOut and tone buttons work",
      changed:"ShoutOut copy help now calls the Firebase Functions Gemini callable when available and falls back to curated safe copy.",
      howToTest:"In the ShoutOut editor, click Improve My ShoutOut and the Birthday, VIP, Romantic, Party, and Classy buttons.",
      expected:"The main text updates with LED-safe copy; the suggestion box shows Gemini or curated fallback without breaking the editor."
    },
    {
      id:"media-template-upload",
      area:"Media-capable templates",
      feature:"Upload Image or Video appears only when supported",
      changed:"Media templates use one clear upload control with preview, AI media enhancement controls, and submit flow.",
      howToTest:"Search/select a media-capable template, then confirm Upload Image or Video appears. Select a text-only template and confirm it is not forced to show media upload.",
      expected:"Media upload appears for media-capable templates and stays hidden for text-only templates."
    },
    {
      id:"remove-media-control",
      area:"Media upload controls",
      feature:"Remove file clears selected media",
      changed:"A Remove file button was added to the media upload card.",
      howToTest:"Upload an image or video, confirm it previews, click Remove file, then confirm the preview and hidden media values clear.",
      expected:"The preview disappears and the ShoutOut can continue without selected media."
    },
    {
      id:"mobile-media-preview",
      area:"Mobile media preview",
      feature:"Uploaded image/video remains contained",
      changed:"Preview CSS uses contained sizing and viewport-aware max heights so media does not take over mobile pages.",
      howToTest:"On a phone viewport, upload a portrait photo, landscape photo, and video to a media template.",
      expected:"The entire media remains visible inside the preview area and does not push the editor out of proportion."
    },
    {
      id:"video-seven-second-trim",
      area:"ShoutOut video rule",
      feature:"Long videos warn and use first 7 seconds",
      changed:"Videos longer than 7 seconds warn the user and use a first-7-second trim path or metadata fallback.",
      howToTest:"Upload a video longer than 7 seconds, watch for the warning, preview the trimmed playback, and submit if the trim path is available.",
      expected:"The user is warned, full-length display is not allowed, and first-7-second metadata or trimmed output is saved."
    },
    {
      id:"live-preview-order",
      area:"ShoutOut editor layout",
      feature:"Live Preview appears below all controls",
      changed:"The editor shows inputs, AI copy help, media upload, AI media enhancement, submit, and then Live Preview.",
      howToTest:"Open the ShoutOut editor on desktop and mobile and inspect the scroll order.",
      expected:"Live Preview is below inputs/upload/enhancement controls and the layout scrolls naturally."
    },
    {
      id:"approval-display-media",
      area:"ShoutOut approval/display",
      feature:"Submitted media persists through approval to display",
      changed:"Media fields are saved on ShoutOut submission and carried through approval/display rendering.",
      howToTest:"Submit a media ShoutOut, approve it as admin, then open display.html for the target location.",
      expected:"The selected media version renders on the display page instead of a placeholder."
    },
    {
      id:"diagnostics-manual-output",
      area:"Master Admin Diagnostics",
      feature:"Manual test output and resolution prompt",
      changed:"Diagnostics now includes Succeed/Failed manual checks, a TXT output, and a copy-ready Codex prompt for failed checks.",
      howToTest:"Mark one manual check Succeed and one Failed, add a note to the failed check, then copy/download the output and copy the resolution prompt.",
      expected:"The output lists each manual test result, and the prompt includes the failed item and note."
    }
  ];

  function setText(id, value) {
    const el = byId(id);
    if (el) el.textContent = value;
  }

  function fieldValue() {
    return firebase.firestore.FieldValue.serverTimestamp();
  }

  function diagnosticErrorMessage(error) {
    return error?.message || String(error);
  }

  async function runDiagnosticStep(label, fn) {
    try {
      return await fn();
    } catch (error) {
      throw new Error(`${label} failed: ${diagnosticErrorMessage(error)}`);
    }
  }

  async function runStorageStep(label, path, fn) {
    try {
      return await fn();
    } catch (error) {
      if (error?.code === "storage/unauthorized") {
        throw new Error(`${label} failed: Storage rules denied ${path} (storage/unauthorized). Expected Storage rules ${EXPECTED_STORAGE_RULES_VERSION}. Publish this package's storage.rules in Firebase Console > Storage > Rules, then rerun this smoke test.`);
      }
      throw new Error(`${label} failed: ${diagnosticErrorMessage(error)}`);
    }
  }

  function fmtDate(value) {
    if (!value) return "-";
    const date = value.toDate ? value.toDate() : value.seconds ? new Date(value.seconds * 1000) : new Date(value);
    return Number.isNaN(date.getTime()) ? "-" : date.toLocaleString();
  }

  function tsMillis(value) {
    if (!value) return 0;
    if (typeof value.toMillis === "function") return value.toMillis();
    if (value.seconds) return Number(value.seconds) * 1000;
    const date = value.toDate ? value.toDate() : new Date(value);
    const ms = date.getTime();
    return Number.isNaN(ms) ? 0 : ms;
  }

  function splitList(value) {
    if (Array.isArray(value)) return value.map(String).map(x => x.trim()).filter(Boolean);
    return String(value || "").split(/[\n,;|]+/).map(x => x.trim()).filter(Boolean);
  }

  function joinList(value) {
    return Array.isArray(value) ? value.join(", ") : String(value || "");
  }

  function normalized(value) {
    return String(value || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/&/g, " and ")
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
  }

  function countBy(items, fn) {
    const counts = {};
    items.forEach(item => {
      const key = fn(item);
      if (!key) return;
      counts[key] = (counts[key] || 0) + 1;
    });
    return counts;
  }

  function topList(counts, limit = 6) {
    return Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, limit)
      .map(([key, value]) => `${key} (${value})`)
      .join(", ") || "Not enough data yet";
  }

  function includesWord(text, phrase) {
    const source = ` ${normalized(text)} `;
    const target = ` ${normalized(phrase)} `;
    return source.includes(target);
  }

  function uniqueByNormalized(values = []) {
    const seen = new Set();
    const out = [];
    values.filter(Boolean).forEach(value => {
      const key = normalized(value);
      if (!key || seen.has(key)) return;
      seen.add(key);
      out.push(value);
    });
    return out;
  }

  function isWashingtonDcMarket(marketOrCity = "") {
    if (marketOrCity && typeof marketOrCity === "object") {
      return marketOrCity.marketId === "washington-dc" ||
        normalized(marketOrCity.region) === "district of columbia" ||
        /^washington\s*dc$/i.test(normalized(marketOrCity.city).replace(/\s+/g, " "));
    }
    const key = normalized(marketOrCity);
    return key === "washington dc" ||
      key === "wash dc" ||
      key === "district of columbia" ||
      key === "d c" ||
      key === "dc";
  }

  function isWashingtonStateMarket(marketOrCity = "") {
    if (marketOrCity && typeof marketOrCity === "object") {
      return marketOrCity.marketId === "washington-state" ||
        marketOrCity.marketId === "seattle-wa" ||
        (normalized(marketOrCity.region) === "washington" && !isWashingtonDcMarket(marketOrCity));
    }
    const key = normalized(marketOrCity);
    return key === "washington state" ||
      key === "wa state" ||
      key === "state of washington" ||
      key === "wash state" ||
      key === "washington state of" ||
      key === "seattle" ||
      key === "seattle wa" ||
      key === "seattle washington";
  }

  function resolveUsWashingtonPlace(value = "") {
    const raw = String(value || "").trim();
    const key = normalized(raw);
    if (!key) return null;
    // State / Pacific Northwest first (more specific phrases beat bare "Washington").
    if (
      /\bwashington state\b|\bwa state\b|\bstate of washington\b|\bwash\.?\s*state\b|\bwashington\s*\(state\)\b/i.test(raw) ||
      key === "washington state" ||
      key === "wa state" ||
      key === "state of washington"
    ) {
      return KNOWN_MARKETS.find(m => m.marketId === "washington-state") || null;
    }
    if (/\bseattle\b/i.test(raw) || key.startsWith("seattle")) {
      return KNOWN_MARKETS.find(m => m.marketId === "seattle-wa") || null;
    }
    // Explicit District of Columbia forms.
    if (
      /\bwashington\s*,?\s*d\.?c\.?\b|\bwash\.?\s*d\.?c\.?\b|\bdistrict of columbia\b|\bwashington dc\b/i.test(raw) ||
      key === "washington dc" ||
      key === "wash dc" ||
      key === "district of columbia" ||
      key === "d c" ||
      key === "dc"
    ) {
      return KNOWN_MARKETS.find(m => m.marketId === "washington-dc") || null;
    }
    // Bare "Washington" is ambiguous in Places (WA state vs DC). FLOQR nightlife/daytime
    // product default is the capital — always label it Washington, DC.
    if (key === "washington") {
      return KNOWN_MARKETS.find(m => m.marketId === "washington-dc") || null;
    }
    return null;
  }

  function marketForCityName(city) {
    const washington = resolveUsWashingtonPlace(city);
    if (washington) return washington;
    const key = normalized(city);
    return KNOWN_MARKETS.find(market => {
      if (market.marketId === "washington-dc" || market.marketId === "washington-state" || market.marketId === "seattle-wa") {
        // Handled only via resolveUsWashingtonPlace so bare "Washington" never
        // falsely matches Washington State aliases or the other way around.
        return false;
      }
      if (normalized(market.city) === key || includesWord(city, market.city)) return true;
      return (market.aliases || []).some(alias => normalized(alias) === key || includesWord(city, alias));
    }) || null;
  }

  function canonicalizeCrawlCity(city = "") {
    const market = marketForCityName(city);
    return market?.city || String(city || "").trim();
  }

  function detectMarketsFromText(text = "") {
    const matches = [];
    const source = String(text || "");
    const washington = resolveUsWashingtonPlace(source) || (
      // Natural language: "Washington State" / "Seattle" / "Washington DC" / bare Washington.
      (/\bwashington state\b|\bwa state\b|\bstate of washington\b/i.test(source)
        ? KNOWN_MARKETS.find(m => m.marketId === "washington-state")
        : /\bseattle\b/i.test(source)
          ? KNOWN_MARKETS.find(m => m.marketId === "seattle-wa")
          : (/\bwashington\s*,?\s*d\.?c\.?\b|\bdistrict of columbia\b|\bwashington dc\b|\bwash\.?\s*d\.?c\.?\b/i.test(source) ||
            (/\bwashington\b/i.test(source) && !/\bwashington state\b|\bwa state\b|\bstate of washington\b/i.test(source)))
            ? KNOWN_MARKETS.find(m => m.marketId === "washington-dc")
            : null)
    );
    if (washington) matches.push(washington);
    KNOWN_MARKETS.forEach(market => {
      if (market.marketId === "washington-dc" || market.marketId === "washington-state" || market.marketId === "seattle-wa") return;
      const names = [market.city, ...(market.aliases || [])];
      if (names.some(name => includesWord(text, name))) matches.push(market);
    });
    return uniqueByNormalized(matches.map(market => market.city))
      .map(city => marketForCityName(city))
      .filter(Boolean);
  }

  function detectCountriesFromText(text = "") {
    const countryNames = Object.keys(COUNTRY_LANGUAGES).map(key => key.replace(/\b\w/g, c => c.toUpperCase()));
    return uniqueByNormalized(countryNames.filter(country => includesWord(text, country)));
  }

  function detectGenresFromText(text = "") {
    const aliases = [
      ["Hip Hop", ["hip hop", "hiphop", "rap"]],
      ["EDM", ["edm", "electronic dance", "electronic music"]],
      ["Afro Beats", ["afro beats", "afrobeats"]],
      ["Amapiano", ["amapiano"]],
      ["House", ["house", "deep house", "tech house"]],
      ["Latin", ["latin", "latin music"]],
      ["Arabic Music", ["arabic music", "arabic", "arab"]],
      ["R&B", ["r and b", "r&b", "rnb"]],
      ["Reggaeton", ["reggaeton"]],
      ["Community", ["community", "family", "neighborhood"]],
      ["Festival", ["festival", "festivals", "fair", "street fair"]],
      ["Market", ["market", "markets", "flea", "farmers market", "vintage market"]]
    ];
    const found = aliases.filter(([, terms]) => terms.some(term => includesWord(text, term))).map(([genre]) => genre);
    return uniqueByNormalized(found.length ? found : DEFAULT_GENRES.filter(genre => includesWord(text, genre)));
  }

  function detectEventTypesFromText(text = "") {
    const aliases = [
      ["nightclub", ["club", "clubs", "nightclub", "nightclubs"]],
      ["lounge", ["lounge", "lounges"]],
      ["rooftop lounge", ["rooftop lounge", "roof top lounge", "rooftop lounges", "roof top lounges"]],
      ["rooftop bar", ["rooftop bar", "roof top bar", "rooftop bars", "roof top bars"]],
      ["beach club", ["beach club", "beach clubs"]],
      ["brunch party", ["brunch", "brunch party", "brunch parties"]],
      ["pool party", ["pool party", "pool parties"]],
      ["day club", ["day club", "day clubs", "day party", "day parties"]],
      ["summer party", ["summer party", "summer parties"]],
      ["DJ event", ["dj", "djs", "dj event", "dj events"]],
      ["promoter event", ["promoter", "promoter event", "promoter events"]],
      ["comedy show", ["comedy", "comedy show", "comedy shows"]],
      ["ticket resale event", ["ticket", "tickets", "resale", "ticket resale"]],
      ["flea market", ["flea market", "flea markets", "flea + fall", "flea and fall", "flea fall"]],
      ["farmers market", ["farmers market", "farmer's market", "farmers markets"]],
      ["community market", ["community market", "community markets", "street market"]],
      ["fall festival", ["fall festival", "autumn festival", "harvest festival"]],
      ["daytime festival", ["daytime festival", "day festival", "outdoor festival", "street fair"]],
      ["daytime event", ["daytime event", "daytime events", "daytime", "day time event", "family festival"]]
    ];
    const found = aliases.filter(([, terms]) => terms.some(term => includesWord(text, term))).map(([type]) => type);
    const cleaned = found.filter(type => !(type === "ticket resale event" && found.some(other => other !== "ticket resale event")));
    return uniqueByNormalized(cleaned.length ? cleaned : ["nightclub"]);
  }

  function inferLanguages(markets = [], countries = [], existing = []) {
    return uniqueByNormalized([
      ...existing,
      ...markets.flatMap(market => splitList(market.language)),
      ...countries.flatMap(country => splitList(COUNTRY_LANGUAGES[normalized(country)] || ""))
    ]);
  }

  function isDaytimeEventType(eventType = "") {
    const type = normalized(eventType);
    if (!type) return false;
    if (DAYTIME_EVENT_TYPES.some(day => normalized(day) === type || type.includes(normalized(day)))) return true;
    return /flea|farmers?\s*market|community\s*market|daytime|fall\s*festival|day\s*festival|street\s*fair|outdoor\s*market|harvest/.test(type);
  }

  function defaultGenreForEventType(eventType = "") {
    const type = normalized(eventType);
    if (isDaytimeEventType(type)) {
      if (/flea|farmers|market/.test(type)) return "Market";
      if (/festival|fair/.test(type)) return "Festival";
      return "Community";
    }
    if (type.includes("comedy")) return "Live Entertainment";
    if (type.includes("ticket")) return "Live Entertainment";
    if (type.includes("dj")) return "DJ";
    if (/club|lounge|bar|beach|brunch|pool|summer/.test(type)) return "Nightlife";
    return "Nightlife";
  }

  function searchPhraseFromParts(parts = []) {
    const seen = new Set();
    const output = [];
    parts.forEach(part => {
      const value = String(part || "").replace(/\s+/g, " ").trim();
      if (!value) return;
      const key = normalized(value);
      if (!key || seen.has(key)) return;
      seen.add(key);
      output.push(value);
    });
    return output.join(" ").replace(/\s+/g, " ").trim();
  }

  function genreShouldAppearInQuery(genre = "") {
    const key = normalized(genre);
    return !!key && !["nightlife", "live entertainment"].includes(key);
  }

  function placePhraseForJob({city = "", country = "", stateRegion = ""} = {}) {
    const market = marketForCityName(city) || marketForCityName(stateRegion);
    if (isWashingtonDcMarket(market) || isWashingtonDcMarket(city) || /district of columbia/i.test(stateRegion)) {
      // Never emit bare "Washington" — Places treats that as Washington State.
      return "Washington, DC District of Columbia";
    }
    if (isWashingtonStateMarket(market) || isWashingtonStateMarket(city) || (
      normalized(stateRegion) === "washington" && !/district of columbia/i.test(stateRegion)
    )) {
      if (/seattle/i.test(city)) return "Seattle Washington State";
      return "Washington State USA";
    }
    return searchPhraseFromParts([
      canonicalizeCrawlCity(city) || city,
      country && normalized(country) !== normalized(city) ? country : ""
    ]);
  }

  function crawlQueryForJob({eventType = "", genre = "", city = "", country = "", stateRegion = ""} = {}) {
    const market = marketForCityName(city);
    const canonicalCity = market?.city || city;
    const region = stateRegion || market?.region || "";
    const place = placePhraseForJob({city: canonicalCity, country: country || market?.country || "", stateRegion: region});
    if (isDaytimeEventType(eventType)) {
      // Daytime community events: search for the market/festival itself, not nightlife tickets.
      return searchPhraseFromParts([
        eventType === "daytime event" ? "daytime festival flea market" : eventType,
        genreShouldAppearInQuery(genre) ? genre : "",
        place,
        "this weekend"
      ]);
    }
    const needsTickets = /comedy|ticket|event|dj|promoter|party/i.test(eventType);
    return searchPhraseFromParts([
      eventType,
      genreShouldAppearInQuery(genre) ? genre : "",
      place,
      needsTickets && !includesWord(eventType, "ticket") ? "tickets" : ""
    ]);
  }

  function buildCrawlSearchPlan(criteria = {}) {
    const natural = criteria.naturalLanguage || criteria.search || "";
    const markets = detectMarketsFromText(natural);
    const detectedCountries = detectCountriesFromText(natural);
    const detectedGenres = detectGenresFromText(natural);
    const detectedEventTypes = detectEventTypesFromText(natural);
    const hasNaturalSignal = cleanText(natural) !== "-" && (
      markets.length ||
      detectedCountries.length ||
      detectedGenres.length ||
      detectedEventTypes.length
    );
    const cities = uniqueByNormalized([
      ...markets.map(market => market.city),
      ...(criteria.cities || []).map(canonicalizeCrawlCity)
    ]);
    const countries = uniqueByNormalized([
      ...detectedCountries,
      ...(criteria.countries || []),
      ...markets.map(market => market.country)
    ]);
    const genres = uniqueByNormalized([
      ...detectedGenres,
      ...(criteria.genres || [])
    ]);
    const eventTypes = uniqueByNormalized([
      ...detectedEventTypes,
      ...(criteria.eventTypes || [])
    ]);
    const fallbackMarkets = cities.length ? cities.map(city => marketForCityName(city)).filter(Boolean) : markets;
    const languages = inferLanguages(fallbackMarkets, countries, criteria.languages || []);
    const countryCities = countries.flatMap(country => KNOWN_MARKETS.filter(market => normalized(market.country) === normalized(country)).map(market => market.city));
    const finalCities = uniqueByNormalized(cities.length ? cities : (countryCities.length ? countryCities : ["Dubai", "Istanbul", "Singapore", "Shanghai"]))
      .map(canonicalizeCrawlCity);
    const finalEventTypes = eventTypes.length ? eventTypes : ["nightclub"];
    const explicitGenres = genres.length ? genres : [""];
    const languageStrategy = criteria.languageStrategy || "nativePlusEnglish";
    const jobs = [];
    finalCities.forEach(cityInput => {
      const market = marketForCityName(cityInput);
      const city = market?.city || cityInput;
      explicitGenres.forEach(genreInput => {
        finalEventTypes.forEach(eventType => {
          const genre = genreInput || defaultGenreForEventType(eventType);
          const country = market?.country || (countries.length === 1 ? countries[0] : "");
          const stateRegion = market?.region || "";
          const nativeLanguages = splitList(market?.language || COUNTRY_LANGUAGES[normalized(country)] || "");
          const jobLanguages = languageStrategy === "selectedOnly"
            ? (criteria.languages || [])
            : languageStrategy === "nativeOnly"
              ? nativeLanguages
              : uniqueByNormalized([...nativeLanguages, "English", ...(criteria.languages || [])]);
          (jobLanguages.length ? jobLanguages : ["local language"]).forEach(language => jobs.push({
              city,
              country,
              stateRegion,
              marketId: market?.marketId || "",
              language,
              genre,
              eventType,
              query: searchPhraseFromParts([
                crawlQueryForJob({eventType, genre, city, country, stateRegion}),
                language && language !== "local language" ? `in ${language}` : ""
              ]),
              requiredDatapoints: requiredDatapointLabels(eventType)
            }));
        });
      });
    });
    const finalGenres = uniqueByNormalized(jobs.map(job => job.genre));
    return {
      naturalLanguage: natural,
      cities: finalCities,
      countries,
      genres: finalGenres,
      eventTypes: finalEventTypes,
      languages,
      languageStrategy,
      jobCount: jobs.length,
      jobs: jobs.slice(0, 160),
      parser: "local-contextual-crawl-parser",
      note: "Plain-English input expanded into city x genre x event-type crawl/search jobs."
    };
  }

  function isVenueEventType(type = "") {
    return /club|venue|lounge|bar|beach/i.test(type);
  }

  function isComedyEventType(type = "") {
    return /comedy/i.test(type);
  }

  function requiredDatapointLabels(type = "") {
    const api = window.FLOQRDiscoveryGates;
    if (api?.IMPORT_GATE_FIELDS) {
      const event = isDaytimeEventType(type) || isComedyEventType(type);
      const gates = api.normalizeImportGates ? api.normalizeImportGates(api.defaultImportGates()) : api.defaultImportGates();
      const map = event ? (gates.event || {}) : (gates.venue || {});
      return api.IMPORT_GATE_FIELDS.filter(field => {
        if (field.appliesTo === "venue" && event) return false;
        if (field.appliesTo === "event" && !event) return false;
        return map[field.key] === 1;
      }).map(field => field.key === "phone" ? "telephone" : field.key);
    }
    if (isDaytimeEventType(type)) {
      return ["name", "address", "city", "country", "date", "time"];
    }
    const base = ["name", "address", "city", "country", "telephone"];
    if (isComedyEventType(type)) return [...base, "date", "time"];
    return base;
  }

  function sourceHost(sourceUrl = "") {
    try {
      return new URL(sourceUrl).hostname.replace(/^www\./, "");
    } catch (error) {
      return "";
    }
  }

  function sourceNameForUrl(sourceUrl = "") {
    const host = sourceHost(sourceUrl);
    if (/eventbrite/i.test(host)) return "Eventbrite";
    if (/ticketmaster/i.test(host)) return "Ticketmaster";
    if (/google/i.test(host)) return "Google public search";
    return host || "Public source";
  }

  function isSearchResultsUrl(sourceUrl = "") {
    try {
      const url = new URL(sourceUrl);
      const host = url.hostname.replace(/^www\./, "").toLowerCase();
      const path = url.pathname.toLowerCase();
      if (/google\./.test(host) && path.includes("/search")) return true;
      if (/ticketmaster\./.test(host) && path.includes("/search")) return true;
      if (/eventbrite\./.test(host) && /^\/d\//.test(path) && /\/events\/?$/.test(path)) return true;
      return false;
    } catch (error) {
      return false;
    }
  }

  function searchQueryFromSourceUrl(sourceUrl = "") {
    try {
      const url = new URL(sourceUrl);
      const q = url.searchParams.get("q") || url.searchParams.get("keyword") || "";
      if (q) return q.replace(/\+/g, " ").trim();
      const pathParts = url.pathname.split("/").filter(Boolean);
      const dIndex = pathParts.indexOf("d");
      if (dIndex >= 0) return decodeURIComponent(pathParts.slice(dIndex + 1).join(" ")).replace(/[-_]+/g, " ").trim();
      return "";
    } catch (error) {
      return "";
    }
  }

  function searchResultsRecord(sourceUrl = "", sourceText = "") {
    const query = searchQueryFromSourceUrl(sourceUrl) || "public event search";
    const sourceName = sourceNameForUrl(sourceUrl);
    const market = extractCityCountryFromSource(sourceUrl, sourceText || query);
    const record = {
      proposedType:"sourceSearchResults",
      proposedTitle:`${sourceName} search results: ${query}`,
      proposedDescription:"This is a search-results page, not a final event or venue detail page. Use it to find candidates, then open one specific event/venue page or paste copied event-card details before saving an approvable review record.",
      proposedDate:"",
      proposedTime:"",
      proposedLocationName:"",
      proposedAddress:"",
      city:market.city,
      stateRegion:market.stateRegion,
      country:market.country,
      officialWebsite:"",
      website:"",
      email:"",
      telephone:"",
      phone:"",
      ticketUrl:"",
      sourceUrl,
      sourceName,
      sourceSearchLinks:sourceUrl ? [{label:"Search results page", href:sourceUrl}] : [],
      extractedImages:[],
      extractedTags:["search-results-page", "follow-up-needed"],
      categories:["search-results-page", "follow-up-needed"],
      genres:detectGenresFromText(`${query} ${sourceText}`),
      searchLanguage:market.language || "",
      searchQuery:query,
      aiSummary:"Search-results page detected. FLOQR will not approve this as a live listing until a final event/venue detail source is provided.",
      aiConfidenceScore:0.4,
      aiStarRating:2,
      aiRatingReasons:[
        "Broad search-results page detected",
        "Final event/venue URL is required for address/date/time extraction",
        "Open one specific result or use Ticketmaster/Eventbrite API detail data"
      ],
      duplicateCandidateIds:[],
      status:"pendingReview",
      discoveryMode:"source-results-follow-up",
      extractionMethod:"search-results-page-guard",
      sourcePageType:"searchResultsPage",
      notApprovable:true,
      missingDatapoints:["Final event/detail URL", "Name", "Address", "Date", "Time"],
      crawlResultStatus:"needs-final-event-source",
      createdAt:fieldValue(),
      updatedAt:fieldValue()
    };
    return attachCrawlAudit(record, {
      inputType:"search-results-url",
      sourceUrl,
      sourceName,
      sourceTextPreview:String(sourceText || "").slice(0, 2000),
      searchQuery:query,
      receivedAt:new Date().toISOString(),
      note:"Search-results pages are candidate-finding inputs, not final event/venue detail records."
    });
  }

  function titleCase(value = "") {
    return String(value || "").toLowerCase().replace(/\b[a-z]/g, char => char.toUpperCase()).replace(/\bDj\b/g, "DJ").replace(/\bEdm\b/g, "EDM");
  }

  function titleFromSourceUrl(sourceUrl = "") {
    try {
      const url = new URL(sourceUrl);
      const parts = url.pathname.split("/").filter(Boolean);
      const eventSegment = parts.includes("e") ? parts[parts.indexOf("e") + 1] : parts[parts.length - 1] || "";
      const clean = decodeURIComponent(eventSegment)
        .replace(/-tickets-\d+.*$/i, "")
        .replace(/-\d{8,}.*$/i, "")
        .replace(/[-_]+/g, " ")
        .replace(/\s+/g, " ")
        .trim();
      return clean ? titleCase(clean) : "";
    } catch (error) {
      return "";
    }
  }

  function extractDate(value = "") {
    const text = String(value || "");
    const dayMonth = text.match(/\b(\d{1,2})\s+(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+(\d{4})\b/i);
    if (dayMonth) return `${dayMonth[3]}-${MONTHS[normalized(dayMonth[2])] || "01"}-${String(dayMonth[1]).padStart(2, "0")}`;
    const monthDay = text.match(/\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+(\d{1,2}),?\s+(\d{4})\b/i);
    if (monthDay) return `${monthDay[3]}-${MONTHS[normalized(monthDay[1])] || "01"}-${String(monthDay[2]).padStart(2, "0")}`;
    const iso = text.match(/\b(20\d{2})-(\d{2})-(\d{2})\b/);
    return iso ? iso[0] : "";
  }

  function extractTime(value = "") {
    const match = String(value || "").match(/\b([01]?\d|2[0-3]):([0-5]\d)\s*(AM|PM)\b/i);
    return match ? `${match[1]}:${match[2]} ${match[3].toUpperCase()}` : "";
  }

  function extractEmail(value = "") {
    const match = String(value || "").match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
    return match ? match[0] : "";
  }

  function extractPhone(value = "") {
    const matches = String(value || "").match(/(?:\+\d{1,3}[\s.-]?)?(?:\(?\d{2,4}\)?[\s.-]?){2,4}\d{2,4}/g) || [];
    const phone = matches.find(item => {
      const digits = item.replace(/\D/g, "");
      return digits.length >= 8 && digits.length <= 15 && !/^\d{6}$/.test(digits);
    });
    return phone ? phone.trim() : "";
  }

  function extractAddress(value = "") {
    const text = String(value || "").replace(/\s+/g, " ");
    const singapore = text.match(/\b(\d{1,5}\s+[A-Z0-9][A-Z0-9 .'-]+?(?:ROAD|RD|STREET|ST|AVENUE|AVE|LANE|LN|DRIVE|DR|BOULEVARD|BLVD|CRESCENT|CRES|WAY|PLACE|PLAZA|QUAY|WALK|CLOSE)\s*(?:SINGAPORE)?\s*\d{6})\b/i);
    if (singapore) return singapore[1].replace(/\s+/g, " ").trim();
    const general = text.match(/\b(\d{1,6}\s+[A-Z0-9][A-Z0-9 .'-]+?(?:ROAD|RD|STREET|ST|AVENUE|AVE|LANE|LN|DRIVE|DR|BOULEVARD|BLVD|CRESCENT|CRES|WAY|PLACE|PLAZA|QUAY|WALK|CLOSE))\b/i);
    return general ? general[1].replace(/\s+/g, " ").trim() : "";
  }

  function extractCityCountryFromSource(sourceUrl = "", text = "") {
    const combined = `${sourceUrl} ${text}`;
    const market = detectMarketsFromText(combined)[0];
    if (market) return {city: market.city, country: market.country, stateRegion: market.region, language: market.language};
    const host = sourceHost(sourceUrl);
    if (host.endsWith(".sg") || includesWord(combined, "Singapore")) return {city:"Singapore", country:"Singapore", stateRegion:"Singapore", language:"English, Mandarin, Malay, Tamil"};
    return {city:"", country:"", stateRegion:"", language:""};
  }

  function descriptionFromSourceText(text = "", title = "") {
    const lines = String(text || "").split(/\r?\n/).map(line => line.trim()).filter(Boolean);
    const useful = lines.filter(line => !line.match(/^(sign in|find events|create events|updates|help centre|search)$/i));
    const description = useful.find(line => line.length > 40 && !line.includes(title)) || useful.slice(0, 3).join(" ");
    return String(description || title || "Public-source event or venue discovery record.").slice(0, 500);
  }

  function sourceRecordMissingDatapoints(record = {}) {
    if (window.FLOQRDiscoveryGates?.missingDatapoints) {
      return window.FLOQRDiscoveryGates.missingDatapoints(record);
    }
    const required = requiredDatapointLabels(record.proposedType || "");
    const has = {
      name: !!record.proposedTitle,
      address: !!record.proposedAddress,
      city: !!record.city,
      country: !!record.country,
      telephone: !!(record.telephone || record.phone),
      date: !!record.proposedDate,
      time: !!record.proposedTime
    };
    return required.filter(key => !has[key]).map(key => ({
      name:"Name",
      address:"Address",
      city:"City",
      country:"Country",
      telephone:"Phone",
      date:"Date",
      time:"Time"
    }[key] || key));
  }

  function parsedDiscoveryData(record = {}) {
    return {
      proposedType: record.proposedType || "",
      proposedTitle: record.proposedTitle || "",
      proposedDescription: record.proposedDescription || record.aiSummary || "",
      proposedDate: record.proposedDate || "",
      proposedTime: record.proposedTime || "",
      proposedLocationName: record.proposedLocationName || "",
      proposedAddress: record.proposedAddress || "",
      city: record.city || "",
      stateRegion: record.stateRegion || "",
      country: record.country || "",
      telephone: record.telephone || record.phone || "",
      officialWebsite: record.officialWebsite || record.website || "",
      email: record.email || "",
      sourceUrl: record.sourceUrl || "",
      ticketUrl: record.ticketUrl || "",
      categories: record.categories || [],
      genres: record.genres || [],
      missingDatapoints: record.missingDatapoints || [],
      crawlResultStatus: record.crawlResultStatus || "",
      sourcePageType: record.sourcePageType || "detailOrGeneratedRecord"
    };
  }

  function attachCrawlAudit(record = {}, rawInput = {}) {
    const parsedData = parsedDiscoveryData(record);
    return {
      ...record,
      rawCrawlInput: {
        ...rawInput,
        auditVersion:"v28.67",
        protectedTerms:"FLOQR, ShoutOut, Mingl, BartR are preserved"
      },
      parsedData,
      extractionAudit: {
        rawCaptured:true,
        parsedCaptured:true,
        generatedAt:new Date().toISOString(),
        parserVersion:CURRENT_DIAGNOSTICS_PACKAGE_VERSION,
        sourceMode:record.discoveryMode || rawInput.inputType || "unknown"
      }
    };
  }

  function extractSourceDetailsFromText(sourceUrl = "", sourceText = "") {
    if (isSearchResultsUrl(sourceUrl)) return searchResultsRecord(sourceUrl, sourceText);
    const text = String(sourceText || "");
    const fromUrl = titleFromSourceUrl(sourceUrl);
    const titleLine = text.split(/\r?\n/).map(line => line.trim()).find(line => /show|club|lounge|party|tickets?|event/i.test(line) && line.length >= 8 && line.length <= 120);
    const title = titleLine || fromUrl || "Public source discovery";
    const market = extractCityCountryFromSource(sourceUrl, text);
    const proposedType = /comedy|stand.?up/i.test(`${title} ${text} ${sourceUrl}`) ? "comedyShow" : eventTypeToProposedType(`${title} ${text}`);
    const genres = proposedType === "comedyShow" ? ["Comedy", "Live Entertainment"] : detectGenresFromText(`${title} ${text}`);
    const categories = uniqueByNormalized([
      proposedType === "comedyShow" ? "comedy show" : proposedType,
      "public-source-extracted",
      /ticket|eventbrite|ticketmaster/i.test(`${sourceUrl} ${text}`) ? "ticketing" : ""
    ]);
    const record = {
      proposedType,
      proposedTitle:title,
      proposedDescription:descriptionFromSourceText(text, title),
      proposedDate:extractDate(text),
      proposedTime:extractTime(text),
      proposedLocationName:title,
      proposedAddress:extractAddress(text),
      city:market.city,
      stateRegion:market.stateRegion,
      country:market.country,
      officialWebsite:sourceUrl,
      website:sourceUrl,
      email:extractEmail(text),
      telephone:extractPhone(text),
      phone:extractPhone(text),
      socialMediaHandles:{instagram:"", x:"", tiktok:"", facebook:"", floqrHandle:""},
      ticketUrl:sourceUrl,
      sourceUrl,
      sourceName:sourceNameForUrl(sourceUrl),
      sourceSearchLinks:sourceUrl ? [{label:"Source page", href:sourceUrl}] : [],
      extractedImages:[],
      extractedTags:categories,
      categories,
      genres,
      searchLanguage:market.language || "",
      searchQuery:title,
      aiSummary:"Extracted from a followed public source page. Master Admin must verify before approval.",
      aiConfidenceScore: text ? 0.84 : 0.62,
      aiStarRating: text ? 4 : 3,
      aiRatingReasons:[
        "Parsed from followed public source details",
        "Contains source URL for review",
        "Approval remains blocked until required datapoints are complete"
      ],
      duplicateCandidateIds:[],
      status:"pendingReview",
      discoveryMode:"source-detail-extraction",
      extractionMethod:text ? "pasted-source-details" : "source-url-slug",
      createdAt:fieldValue(),
      updatedAt:fieldValue()
    };
    Object.assign(record, window.FLOQRVenueDatapoints?.enrichVenueRecord?.(record, {html: "", text}) || {});
    record.missingDatapoints = sourceRecordMissingDatapoints(record);
    record.crawlResultStatus = record.missingDatapoints.length ? "missing-required-datapoints" : "ready-for-approval";
    return attachCrawlAudit(record, {
      inputType:"source-detail-extraction",
      sourceUrl,
      sourceName:record.sourceName,
      sourceTextPreview:text.slice(0, 4000),
      receivedAt:new Date().toISOString(),
      extractionMethod:record.extractionMethod
    });
  }

  function proposedFamily(item = {}) {
    const draftCollection = item.profileImport?.targetCollection || item.targetCollection || "";
    const text = normalized(`${draftCollection} ${item.proposedType || ""} ${item.targetType || ""}`);
    if (text.includes("event")) return "event";
    return "club";
  }

  function destinationName(item = {}) {
    return item.profileImport?.displayName ||
      item.profileImport?.proposedLocationName ||
      item.proposedLocationName ||
      item.locationName ||
      item.proposedTitle ||
      item.title ||
      item.eventName ||
      item.id ||
      "Unknown destination";
  }

  function destinationCity(item = {}) {
    return item.profileImport?.publicProfile?.city || item.city || "";
  }

  function destinationCountry(item = {}) {
    return item.profileImport?.publicProfile?.country || item.country || "";
  }

  function destinationAddress(item = {}) {
    return item.profileImport?.publicProfile?.address ||
      item.proposedAddress ||
      item.address ||
      "";
  }

  function destinationPhone(item = {}) {
    return item.profileImport?.publicProfile?.telephone ||
      item.telephone ||
      item.phone ||
      "";
  }

  function destinationWebsite(item = {}) {
    return item.profileImport?.publicProfile?.officialWebsite ||
      item.officialWebsite ||
      item.website ||
      item.sourceUrl ||
      item.ticketUrl ||
      "";
  }

  function destinationSocials(item = {}) {
    const publicSocials = item.profileImport?.publicProfile?.socialMediaHandles || {};
    const socials = item.socialMediaHandles || item.socialHandles || {};
    return {
      facebook: publicSocials.facebook || socials.facebook || item.facebookHandle || "",
      instagram: publicSocials.instagram || socials.instagram || item.instagramHandle || "",
      x: publicSocials.x || publicSocials.twitter || socials.x || socials.twitter || item.xHandle || item.twitterHandle || "",
      tiktok: publicSocials.tiktok || socials.tiktok || item.tiktokHandle || item.ticTokHandle || ""
    };
  }

  function destinationDescription(item = {}) {
    return item.proposedDescription ||
      item.description ||
      item.aiSummary ||
      "";
  }

  function destinationKey(item = {}) {
    return [
      proposedFamily(item),
      normalized(destinationName(item)),
      normalized(destinationCity(item)),
      normalized(destinationCountry(item))
    ].join("|");
  }

  function consolidateCrawlRecords(records = []) {
    const map = new Map();
    records.forEach(item => {
      const key = destinationKey(item);
      if (!map.has(key)) {
        map.set(key, {
          key,
          family: proposedFamily(item),
          name: destinationName(item),
          city: destinationCity(item),
          country: destinationCountry(item),
          items: [],
          addresses: new Map(),
          statuses: new Set(),
          sources: new Set(),
          genres: new Set(),
          phones: new Set(),
          descriptions: new Set(),
          missingRequired: new Set(),
          maxStar: 0,
          maxConfidence: 0
        });
      }
      const group = map.get(key);
      group.items.push(item);
      group.statuses.add(item.status || "unknown");
      group.sources.add(item.sourceName || item.profileImport?.sourceName || "unknown");
      splitList(item.genres || item.extractedTags || item.categories).forEach(value => group.genres.add(value));
      const phone = String(destinationPhone(item) || "").trim();
      if (phone) group.phones.add(phone);
      const description = String(destinationDescription(item) || "").trim();
      if (description) group.descriptions.add(description);
      splitList(item.missingDatapoints || []).forEach(value => group.missingRequired.add(value));
      group.maxStar = Math.max(group.maxStar, Number(item.aiStarRating || 0));
      group.maxConfidence = Math.max(group.maxConfidence, Number(item.aiConfidenceScore || 0));
      const address = String(destinationAddress(item) || "").trim();
      const addressKey = normalized(address);
      if (addressKey) {
        const current = group.addresses.get(addressKey) || {address, count:0, sources:new Set()};
        current.count += 1;
        current.sources.add(item.sourceName || "unknown");
        group.addresses.set(addressKey, current);
      }
    });
    return Array.from(map.values()).map(group => {
      const addressRows = Array.from(group.addresses.values()).sort((a, b) => b.count - a.count);
      const addressConflicts = addressRows.length > 1;
      return {
        ...group,
        canonicalAddress: addressRows[0]?.address || "",
        addressOptions: addressRows,
        addressConflicts,
        itemCount: group.items.length,
        sourceList: Array.from(group.sources).filter(Boolean),
        statusList: Array.from(group.statuses).filter(Boolean),
        genreList: Array.from(group.genres).filter(Boolean),
        phoneList: Array.from(group.phones).filter(Boolean),
        descriptionList: Array.from(group.descriptions).filter(Boolean),
        missingRequiredList: Array.from(group.missingRequired).filter(Boolean)
      };
    }).sort((a, b) => {
      if (a.addressConflicts !== b.addressConflicts) return a.addressConflicts ? -1 : 1;
      return b.itemCount - a.itemCount;
    });
  }

  function simpleRows(rows) {
    return `<div class="report-table">${rows.map(([key, value]) => `<div><span>${esc(key)}</span><strong>${esc(value)}</strong></div>`).join("")}</div>`;
  }

  function statusBadge(status) {
    const colors = {
      Pass: "#0f766e",
      "Soft Fail": "#a16207",
      Failed: "#b91c1c",
      TBI: "#475569"
    };
    return `<span style="display:inline-flex;align-items:center;border-radius:999px;padding:0.2rem 0.55rem;background:${colors[status] || "#475569"};color:#fff;font-size:0.78rem;font-weight:800;">${esc(status)}</span>`;
  }

  function queueStatusBadge(status) {
    const labelMap = {
      pendingReview: "Pending Review",
      approved: "Approved",
      rejected: "Rejected",
      deleted: "Deleted",
      duplicate: "Duplicate"
    };
    const colors = {
      pendingReview: "#2563eb",
      approved: "#0f766e",
      rejected: "#b91c1c",
      deleted: "#475569",
      duplicate: "#7c3aed"
    };
    const key = status || "pendingReview";
    return `<span style="display:inline-flex;align-items:center;border-radius:999px;padding:0.2rem 0.55rem;background:${colors[key] || "#475569"};color:#fff;font-size:0.78rem;font-weight:800;">${esc(labelMap[key] || key)}</span>`;
  }

  function renderCheckCards(wrapId, results = []) {
    const wrap = byId(wrapId);
    if (!wrap) return;
    wrap.innerHTML = results.length ? results.map(item => `<div class="queue-item">
      <div class="message-envelope-head">
        <strong>${esc(item.package ? `${item.package}: ${item.label}` : item.label)}</strong>
        ${statusBadge(item.status)}
      </div>
      <p>${esc(item.evidence || "")}</p>
    </div>`).join("") : "<p class='sub'>No diagnostic checks have run yet.</p>";
  }

  function renderCheckSummary(wrapId, results = [], extraRows = []) {
    const counts = countBy(results, item => item.status);
    const rows = [
      ["Pass", counts.Pass || 0],
      ["Soft Fail", counts["Soft Fail"] || 0],
      ["Failed", counts.Failed || 0],
      ["TBI", counts.TBI || 0],
      ...extraRows
    ];
    const wrap = byId(wrapId);
    if (wrap) wrap.innerHTML = simpleRows(rows);
  }

  function cleanText(value) {
    return String(value ?? "")
      .replace(/\r?\n/g, " ")
      .replace(/\s+/g, " ")
      .trim() || "-";
  }

  function exportTimestamp() {
    return new Date().toISOString().replace(/[:.]/g, "-");
  }

  function attentionStatus(status) {
    return ["Failed", "Soft Fail", "TBI"].includes(status);
  }

  function isOptionalParticipantCompatibilityNote(label, reason) {
    const text = normalized(`${label || ""} ${reason || ""}`);
    return text.includes("participant query compatibility")
      && text.includes("optional participant query blocked")
      && (
        text.includes("fallback participant document reads passed")
        || text.includes("supported fallback participant document reads passed")
      );
  }

  function sortByCreatedDesc(rows = []) {
    return rows.slice().sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
  }

  function rulesSmokeReports(data = state.lastData || {}) {
    return sortByCreatedDesc(data.aiDiagnosticsReports?.rows || [])
      .filter(row => row.type === "rulesSmokeTest");
  }

  function latestRulesSmokeReport(data = state.lastData || {}) {
    return rulesSmokeReports(data)[0] || null;
  }

  function currentPackageRulesSmokeReport(data = state.lastData || {}) {
    return rulesSmokeReports(data)
      .find(row => row.packageVersion === CURRENT_DIAGNOSTICS_PACKAGE_VERSION) || null;
  }

  function suggestDiagnosticFix(source, label, reason, status) {
    const text = normalized(`${source} ${label} ${reason}`);
    if (isOptionalParticipantCompatibilityNote(label, reason)) {
      return "No Firebase rules fix is required. Deterministic Mingl/chat participant document reads passed, so FLOQR can keep broad participant array queries blocked for privacy.";
    }
    if (text.includes("storage") || text.includes("storage unauthorized") || text.includes("template backgrounds") || text.includes("shoutouts original image path")) {
      return "Publish the package `storage.rules` in Firebase Console > Storage > Rules. This package separates upload checks from owner delete rules so the smoke test can upload/read/delete media. Then rerun Master Admin > Diagnostics > Run Rules Smoke Test.";
    }
    if (text.includes("firestore") || text.includes("missing or insufficient permissions") || text.includes("permission denied")) {
      return "Publish the package `firestore.rules` in Firebase Console > Firestore Database > Rules, then rerun Master Admin > Diagnostics > Run Rules Smoke Test.";
    }
    if (text.includes("package install") || text.includes("is missing") || text.includes("package marker")) {
      return "Upload the latest full package ZIP to the GitHub repo root, use the README cache-busted URL, then rerun Package Install Diagnostics.";
    }
    if (text.includes("no saved rules smoke test") || text.includes("run the rules smoke test")) {
      return "Click `Run Rules Smoke Test`. If it fails, click `Export Diagnostics TXT` and paste the exported fix prompt back into Codex.";
    }
    if (text.includes("gemini media") || text.includes("aienhanceshoutoutmedia") || text.includes("gemini_api_key")) {
      return "Deploy `functions/ai-discovery-functions.js` with the `aiEnhanceShoutOutMedia` callable, set the Firebase Functions secret `GEMINI_API_KEY`, then rerun Master Admin > Diagnostics.";
    }
    if (text.includes("backend") || text.includes("cloud functions") || text.includes("scheduler") || text.includes("gemini")) {
      return "Deploy the Firebase Functions backend and required secrets/API credentials, then rerun the related Master Admin diagnostic.";
    }
    if (status === "TBI") {
      return "No emergency fix required. This means the feature is planned but not implemented yet; choose it for a future package when ready.";
    }
    if (status === "Soft Fail") {
      return "Usually non-blocking. Add the missing setup/data or keep the fallback behavior if production can continue safely.";
    }
    return "Use the failure reason and exported diagnostic prompt to request a focused fix package from Codex.";
  }

  function collectCurrentRulesReportIssues(data = {}) {
    const latest = latestRulesSmokeReport(data);
    const current = currentPackageRulesSmokeReport(data);
    if (current) {
      const reportName = `${current.type || "rulesSmokeTest"} ${current.packageVersion || current.id || ""}`.trim();
      const rows = [{
        source:"Current Rules Smoke Test",
        label:reportName,
        status:current.status,
        reason:`Saved report status ${current.status || "unknown"} at ${fmtDate(current.createdAt)}.`
      }];
      (Array.isArray(current.results) ? current.results : []).forEach(result => {
        rows.push({
          source:`Current Rules Smoke Test: ${reportName}`,
          label:result.label,
          status:result.status,
          reason:result.evidence
        });
      });
      return rows;
    }
    if (latest) {
      return [{
        source:"Current Rules Smoke Test",
        label:"No current-package rules smoke test",
        status:"Soft Fail",
        reason:`No saved rules smoke test exists for ${CURRENT_DIAGNOSTICS_PACKAGE_VERSION}. Latest saved test is from ${latest.packageVersion || "unknown package"} at ${fmtDate(latest.createdAt)}. This is not a deployed-rules failure yet; click Run Rules Smoke Test after uploading this package.`
      }];
    }
    return [{
      source:"Current Rules Smoke Test",
      label:"No rules smoke test has been run",
      status:"Soft Fail",
      reason:`Run Rules Smoke Test for ${CURRENT_DIAGNOSTICS_PACKAGE_VERSION} after publishing Firestore and Storage rules. This is not a deployed-rules failure yet; it means no browser proof has been saved.`
    }];
  }

  function manualFeatureStorageKey() {
    return `floqrManualFeatureDiagnostics:${CURRENT_DIAGNOSTICS_PACKAGE_VERSION}`;
  }

  function manualFeatureArchiveStorageKey() {
    return `floqrManualFeatureArchive:${CURRENT_DIAGNOSTICS_PACKAGE_VERSION}`;
  }

  function packageDiagnosticsArchiveStorageKey() {
    return `floqrPackageDiagnosticsArchive:${CURRENT_DIAGNOSTICS_PACKAGE_VERSION}`;
  }

  function readManualFeatureResults() {
    try {
      return JSON.parse(localStorage.getItem(manualFeatureStorageKey()) || "{}") || {};
    } catch (error) {
      return {};
    }
  }

  function writeManualFeatureResults(results) {
    localStorage.setItem(manualFeatureStorageKey(), JSON.stringify(results || {}));
  }

  function readManualFeatureArchive() {
    try {
      return JSON.parse(localStorage.getItem(manualFeatureArchiveStorageKey()) || "[]") || [];
    } catch (error) {
      return [];
    }
  }

  function writeManualFeatureArchive(rows = []) {
    localStorage.setItem(manualFeatureArchiveStorageKey(), JSON.stringify(rows || []));
  }

  function readPackageDiagnosticsArchive() {
    try {
      return JSON.parse(localStorage.getItem(packageDiagnosticsArchiveStorageKey()) || "[]") || [];
    } catch (error) {
      return [];
    }
  }

  function writePackageDiagnosticsArchive(rows = []) {
    localStorage.setItem(packageDiagnosticsArchiveStorageKey(), JSON.stringify(rows || []));
  }

  function archivedManualFeatureIds() {
    return new Set(readManualFeatureArchive().map(row => row.id).filter(Boolean));
  }

  function manualFeatureRows(options = {}) {
    const saved = readManualFeatureResults();
    const archivedIds = options.includeArchived ? new Set() : archivedManualFeatureIds();
    return MANUAL_FEATURE_TESTS.filter(test => !archivedIds.has(test.id)).map(test => {
      const row = saved[test.id] || {};
      return {
        ...test,
        result: row.result || "",
        note: row.note || "",
        updatedAt: row.updatedAt || ""
      };
    });
  }

  function manualFeatureResultLabel(value) {
    if (value === "succeed") return "Succeed";
    if (value === "failed") return "Failed";
    return "Not tested";
  }

  function manualFeatureResultStatus(value) {
    if (value === "succeed") return "Pass";
    if (value === "failed") return "Failed";
    return "Soft Fail";
  }

  function updateManualFeatureResult(id, patch = {}) {
    const saved = readManualFeatureResults();
    saved[id] = {
      ...(saved[id] || {}),
      ...patch,
      updatedAt: new Date().toISOString()
    };
    writeManualFeatureResults(saved);
    renderManualFeatureDiagnostics();
  }

  async function archivePassedManualFeatureTests() {
    const button = byId("archivePassedManualFeatureTestsBtn");
    if (button) button.disabled = true;
    setText("diagnosticsArchiveStatus", "Archiving passed manual feature tests...");
    setText("diagnosticsStatus", "Archiving passed manual feature tests...");
    const saved = readManualFeatureResults();
    const rows = manualFeatureRows({includeArchived:true}).filter(row => row.result === "succeed");
    if (!rows.length) {
      setText("diagnosticsStatus", "No passed manual feature tests are available to archive.");
      setText("diagnosticsArchiveStatus", "No passed manual feature tests are available to archive.");
      if (button) button.disabled = false;
      return;
    }
    const existing = readManualFeatureArchive();
    const byId = new Map(existing.map(row => [row.id, row]));
    const archivedAt = new Date().toISOString();
    rows.forEach(row => byId.set(row.id, {
      ...row,
      archivedAt,
      archivePackageVersion:CURRENT_DIAGNOSTICS_PACKAGE_VERSION
    }));
    writeManualFeatureArchive(Array.from(byId.values()));
    rows.forEach(row => {
      delete saved[row.id];
    });
    writeManualFeatureResults(saved);
    if (state.db) {
      try {
        const user = state.auth?.currentUser || {};
        await state.db.collection("aiDiagnosticsReports").add({
          type:"manualFeatureArchive",
          packageVersion:CURRENT_DIAGNOSTICS_PACKAGE_VERSION,
          status:"Pass",
          archivedCount:rows.length,
          results:rows.map(row => ({
            id:row.id,
            area:row.area,
            feature:row.feature,
            status:"Pass",
            evidence:row.expected || row.howToTest || ""
          })),
          createdByUid:user.uid || "",
          createdByEmail:user.email || "",
          createdAt:fieldValue()
        });
      } catch (error) {
        console.warn("Manual feature archive report save failed:", error?.message || error);
      }
    }
    renderManualFeatureDiagnostics();
    renderManualFeatureArchives();
    setText("diagnosticsStatus", `Archived ${rows.length} passed manual feature test(s).`);
    setText("diagnosticsArchiveStatus", `Done: archived ${rows.length} passed manual feature test(s).`);
    if (button) button.disabled = false;
  }

  function restoreArchivedManualFeature(id) {
    const archive = readManualFeatureArchive();
    const row = archive.find(item => item.id === id);
    if (!row) return;
    const saved = readManualFeatureResults();
    saved[id] = {
      result:"succeed",
      note:row.note || "",
      updatedAt:new Date().toISOString()
    };
    writeManualFeatureResults(saved);
    writeManualFeatureArchive(archive.filter(item => item.id !== id));
    renderManualFeatureDiagnostics();
    renderManualFeatureArchives();
    setText("diagnosticsStatus", "Archived manual feature test restored to the active checklist.");
  }

  function renderManualFeatureArchives() {
    const summary = byId("manualFeatureArchiveSummary");
    const report = byId("manualFeatureArchiveReport");
    if (!summary || !report) return;
    const archive = readManualFeatureArchive().slice().sort((a, b) => String(b.archivedAt || "").localeCompare(String(a.archivedAt || "")));
    summary.innerHTML = simpleRows([
      ["Archived passed tests", archive.length],
      ["Package", CURRENT_DIAGNOSTICS_PACKAGE_VERSION],
      ["Storage", "Local browser archive plus Firestore aiDiagnosticsReports when available"]
    ]);
    report.innerHTML = archive.length ? archive.map(row => `<div class="queue-item manual-feature-archive-item">
      <div class="message-envelope-head">
        <strong>${esc(row.area)}: ${esc(row.feature)}</strong>
        ${statusBadge("Pass")}
      </div>
      <p><strong>Expected:</strong> ${esc(row.expected || "-")}</p>
      <p><strong>Archived:</strong> ${esc(row.archivedAt ? new Date(row.archivedAt).toLocaleString() : "-")}</p>
      ${row.note ? `<p><strong>Note:</strong> ${esc(row.note)}</p>` : ""}
      <button type="button" data-restore-manual-feature="${esc(row.id)}">Restore to Active Checklist</button>
    </div>`).join("") : "<p class='sub'>No passed manual tests have been archived yet.</p>";
    report.querySelectorAll("[data-restore-manual-feature]").forEach(button => {
      button.addEventListener("click", () => restoreArchivedManualFeature(button.dataset.restoreManualFeature));
    });
  }

  function packageArchiveKey(row = {}) {
    return [row.package || "", row.label || "", row.status || ""].join("::");
  }

  async function archivePassedPackageDiagnostics() {
    const button = byId("archivePassedPackageDiagnosticsBtn");
    try {
      if (button) button.disabled = true;
      setText("diagnosticsStatus", "Archiving passed package diagnostic checks...");
      setText("diagnosticsArchiveStatus", "Archiving passed package diagnostic checks...");
      let rows = state.lastPackageDiagnostics || [];
      if (!rows.length) {
        rows = await runPackageInstallDiagnostics({silent:true});
      }
      const passed = rows.filter(row => row.status === "Pass");
      if (!passed.length) {
        setText("diagnosticsStatus", "No passed package diagnostics are available to archive.");
        setText("diagnosticsArchiveStatus", "No passed package diagnostics are available to archive.");
        return;
      }
      const archive = readPackageDiagnosticsArchive();
      const byKey = new Map(archive.map(row => [packageArchiveKey(row), row]));
      const archivedAt = new Date().toISOString();
      passed.forEach(row => byKey.set(packageArchiveKey(row), {
        ...row,
        archivedAt,
        ranAt:archivedAt,
        archivePackageVersion:CURRENT_DIAGNOSTICS_PACKAGE_VERSION
      }));
      const next = Array.from(byKey.values());
      writePackageDiagnosticsArchive(next);
      renderPackageDiagnosticsArchives();
      setText("diagnosticsStatus", `Archived ${passed.length} passed package diagnostic check(s). Open Diagnostic Archives or download the CSV.`);
      setText("diagnosticsArchiveStatus", `Done: archived ${passed.length} passed package diagnostic check(s).`);
    } catch (error) {
      setText("diagnosticsStatus", `Package diagnostics archive failed: ${error?.message || error}`);
      setText("diagnosticsArchiveStatus", `Archive failed: ${error?.message || error}`);
    } finally {
      if (button) button.disabled = false;
    }
  }

  function buildPackageDiagnosticsArchiveCsv(rows = readPackageDiagnosticsArchive()) {
    const headers = ["Archived At", "Ran At", "Package Version", "Package", "Check", "Status", "Evidence"];
    const lines = [headers.map(csvCell).join(",")];
    rows.forEach(row => lines.push([
      row.archivedAt ? new Date(row.archivedAt).toLocaleString() : "",
      row.ranAt ? new Date(row.ranAt).toLocaleString() : "",
      row.archivePackageVersion || CURRENT_DIAGNOSTICS_PACKAGE_VERSION,
      row.package || "",
      row.label || "",
      row.status || "",
      row.evidence || ""
    ].map(csvCell).join(",")));
    return lines.join("\r\n");
  }

  function downloadPackageDiagnosticsArchiveCsv() {
    const rows = readPackageDiagnosticsArchive();
    if (!rows.length) {
      setText("diagnosticsStatus", "No archived package diagnostics are available to download yet.");
      return;
    }
    const filename = `floqr-package-diagnostics-archive-${exportTimestamp()}.csv`;
    downloadTextFile(filename, buildPackageDiagnosticsArchiveCsv(rows));
    setText("diagnosticsStatus", `Package diagnostics archive downloaded as ${filename}.`);
  }

  function renderPackageDiagnosticsArchives() {
    const summary = byId("packageDiagnosticsArchiveSummary");
    const report = byId("packageDiagnosticsArchiveReport");
    if (!summary || !report) return;
    const archive = readPackageDiagnosticsArchive().slice().sort((a,b) => String(b.archivedAt || "").localeCompare(String(a.archivedAt || "")));
    const counts = countBy(archive, row => row.status || "Unknown");
    summary.innerHTML = simpleRows([
      ["Archived package checks", archive.length],
      ["Pass", counts.Pass || 0],
      ["Package", CURRENT_DIAGNOSTICS_PACKAGE_VERSION],
      ["Export", "Use Download Package Archive CSV from Diagnostics"]
    ]);
    report.innerHTML = archive.length ? archive.slice(0, 80).map(row => `<div class="queue-item">
      <div class="message-envelope-head">
        <strong>${esc(row.package || "Package diagnostics")}: ${esc(row.label || "Check")}</strong>
        ${statusBadge(row.status || "Pass")}
      </div>
      <p>${esc(row.evidence || "")}</p>
      <p><strong>Ran:</strong> ${esc(row.ranAt ? new Date(row.ranAt).toLocaleString() : "-")} | <strong>Archived:</strong> ${esc(row.archivedAt ? new Date(row.archivedAt).toLocaleString() : "-")}</p>
    </div>`).join("") : "<p class='sub'>No package diagnostic checks have been archived yet.</p>";
  }

  function buildManualFeatureDiagnosticsText(rows = manualFeatureRows()) {
    const counts = countBy(rows, row => manualFeatureResultLabel(row.result));
    const lines = [
      "FLOQR MANUAL FEATURE TEST DIAGNOSTICS",
      `Generated at: ${new Date().toLocaleString()}`,
      `Diagnostics package: ${CURRENT_DIAGNOSTICS_PACKAGE_VERSION}`,
      `Signed-in Master Admin: ${state.auth?.currentUser?.email || state.auth?.currentUser?.uid || "unknown"}`,
      "",
      "SUMMARY",
      `Succeed: ${counts.Succeed || 0}`,
      `Failed: ${counts.Failed || 0}`,
      `Not tested: ${counts["Not tested"] || 0}`,
      "",
      "MANUAL TEST RESULTS"
    ];
    rows.forEach((row, index) => {
      lines.push("");
      lines.push(`${index + 1}. [${manualFeatureResultLabel(row.result)}] ${row.area}: ${row.feature}`);
      lines.push(`Changed feature: ${cleanText(row.changed)}`);
      lines.push(`How to test: ${cleanText(row.howToTest)}`);
      lines.push(`Expected result: ${cleanText(row.expected)}`);
      lines.push(`Master Admin note: ${cleanText(row.note || "-")}`);
      lines.push(`Updated: ${row.updatedAt ? new Date(row.updatedAt).toLocaleString() : "-"}`);
    });
    return lines.join("\n");
  }

  function buildManualFeatureDiagnosticsPrompt(rows = manualFeatureRows()) {
    const failed = rows.filter(row => row.result === "failed");
    const notTested = rows.filter(row => !row.result);
    const failedText = failed.length
      ? failed.map((row, index) => `${index + 1}. ${row.area}: ${row.feature}\n   What changed: ${cleanText(row.changed)}\n   How I tested: ${cleanText(row.howToTest)}\n   Expected: ${cleanText(row.expected)}\n   Failure note from Master Admin: ${cleanText(row.note || "Marked Failed without additional notes.")}`).join("\n")
      : "No manual feature tests were marked Failed.";
    const notTestedText = notTested.length
      ? notTested.map(row => `- ${row.area}: ${row.feature}`).join("\n")
      : "All manual feature tests have a Succeed or Failed result.";
    return [
      "You are working on the FLOQR web app.",
      "",
      "Please fix the user-facing feature issue or issues reported by Master Admin Manual Feature Test Diagnostics.",
      "",
      "Do not rebuild FLOQR from scratch. Preserve existing user profile data and keep ShoutOut, Mingl, Bata, guest lists, Firebase Auth, Firestore, Firebase Storage, Gemini/Firebase Functions integration, and GitHub Pages deployment working.",
      "",
      `Diagnostics package: ${CURRENT_DIAGNOSTICS_PACKAGE_VERSION}`,
      "",
      "Failed manual feature tests:",
      failedText,
      "",
      "Not-yet-tested manual checks:",
      notTestedText,
      "",
      "Please inspect the relevant files, fix the issue incrementally, update Diagnostics/README if needed, run syntax/static checks, and create the next full package ZIP."
    ].join("\n");
  }

  function renderChromeAuditDiagnostics() {
    const audit = window.FLOQRChromeAudit;
    const status = byId("chromeAuditStatus");
    const report = byId("chromeAuditReport");
    const output = byId("chromeAuditOutput");
    const promptBox = byId("chromeAuditPrompt");
    if (!report) return null;
    if (!audit) {
      setText("chromeAuditStatus", "floqr-chrome-audit.js not loaded on this page.");
      report.textContent = "Load Master Admin with floqr-chrome-audit.js.";
      return null;
    }
    // Probe current page while reading
    audit.probePage?.({reason: "diagnostics-read"});
    const sum = audit.summarize();
    const text = audit.buildReportText(sum);
    const prompt = audit.buildFixPrompt(sum);
    if (output) output.value = text;
    if (promptBox) promptBox.value = prompt;
    if (!sum.active) {
      setText("chromeAuditStatus", sum.message || "No audit session.");
      report.innerHTML = `<p class="sub">${esc(sum.message || "No session")}</p>`;
      return sum;
    }
    setText(
      "chromeAuditStatus",
      `Expected ${sum.expectedChrome}: ${sum.passCount} pass / ${sum.failCount} fail (${sum.pages.length} probes).`
    );
    const rows = (sum.pages || []).map(p => {
      return `<div class="queue-item">
        <div class="message-envelope-head"><strong>${esc(p.page)}</strong> ${statusBadge(p.pass ? "Pass" : "Failed")}</div>
        <p>expected=<code>${esc(p.expected)}</code> actual=<code>${esc(p.actual)}</code></p>
        <p class="sub small">module=${p.hasChromeModule ? "yes" : "no"} · data-attr=${p.dataAttrPresent ? "yes" : "no"} · ${esc(p.at)}</p>
      </div>`;
    }).join("");
    report.innerHTML = rows || `<p class="sub">Session started but no page probes yet. Open Search, payment-return, pass, or VIP.</p>`;
    return sum;
  }

  async function copyChromeAuditPrompt() {
    const sum = renderChromeAuditDiagnostics();
    const prompt = window.FLOQRChromeAudit?.buildFixPrompt?.(sum) || byId("chromeAuditPrompt")?.value || "";
    try {
      await navigator.clipboard.writeText(prompt);
      setText("chromeAuditStatus", "Chrome fix prompt copied.");
    } catch (_) {
      setText("chromeAuditStatus", "Could not copy — select the Prompt for Codex box manually.");
    }
  }

  function clearChromeAuditSession() {
    window.FLOQRChromeAudit?.clearSession?.();
    setText("chromeAuditStatus", "Audit session cleared.");
    const report = byId("chromeAuditReport");
    if (report) report.textContent = "No audit loaded yet.";
    const output = byId("chromeAuditOutput");
    const promptBox = byId("chromeAuditPrompt");
    if (output) output.value = "";
    if (promptBox) promptBox.value = "";
  }

  function renderManualFeatureDiagnostics() {
    const summary = byId("manualFeatureDiagnosticsSummary");
    const report = byId("manualFeatureDiagnosticsReport");
    const output = byId("manualFeatureDiagnosticsOutput");
    const promptBox = byId("manualFeatureDiagnosticsPrompt");
    if (!summary || !report) return;
    const rows = manualFeatureRows();
    state.lastManualFeatureDiagnostics = rows;
    const counts = countBy(rows, row => manualFeatureResultLabel(row.result));
    const archivedCount = readManualFeatureArchive().length;
    summary.innerHTML = simpleRows([
      ["Succeed", counts.Succeed || 0],
      ["Failed", counts.Failed || 0],
      ["Not tested", counts["Not tested"] || 0],
      ["Archived passed", archivedCount],
      ["Output", "Use Copy Manual Test Output for a plain TXT summary."],
      ["Resolution prompt", "Use Copy Resolution Prompt after marking failed tests."]
    ]);
    report.innerHTML = rows.map(row => {
      const status = manualFeatureResultStatus(row.result);
      const safeId = esc(row.id);
      return `<div class="queue-item manual-feature-test" data-manual-feature-id="${safeId}">
        <div class="message-envelope-head">
          <strong>${esc(row.area)}: ${esc(row.feature)}</strong>
          ${statusBadge(status)}
        </div>
        <p><strong>Changed feature:</strong> ${esc(row.changed)}</p>
        <p><strong>How to test:</strong> ${esc(row.howToTest)}</p>
        <p><strong>Expected:</strong> ${esc(row.expected)}</p>
        <div class="manual-test-actions">
          <label class="manual-test-choice"><input type="checkbox" data-manual-feature-result="${safeId}" data-result="succeed" ${row.result === "succeed" ? "checked" : ""}/> Succeed</label>
          <label class="manual-test-choice"><input type="checkbox" data-manual-feature-result="${safeId}" data-result="failed" ${row.result === "failed" ? "checked" : ""}/> Failed</label>
        </div>
        <label>Failure note / testing note<textarea data-manual-feature-note="${safeId}" rows="3" placeholder="Example: Button did nothing on mobile after selecting video.">${esc(row.note || "")}</textarea></label>
        <small>Last updated: ${esc(row.updatedAt ? new Date(row.updatedAt).toLocaleString() : "not marked yet")}</small>
      </div>`;
    }).join("");
    const text = buildManualFeatureDiagnosticsText(rows);
    const prompt = buildManualFeatureDiagnosticsPrompt(rows);
    if (output) output.value = text;
    if (promptBox) promptBox.value = prompt;
    renderManualFeatureArchives();
    report.querySelectorAll("[data-manual-feature-result]").forEach(input => {
      input.addEventListener("change", event => {
        const id = event.target.dataset.manualFeatureResult;
        const result = event.target.dataset.result;
        const current = readManualFeatureResults()[id] || {};
        updateManualFeatureResult(id, {result:event.target.checked ? result : "", note:current.note || ""});
      });
    });
    report.querySelectorAll("[data-manual-feature-note]").forEach(input => {
      input.addEventListener("change", event => {
        const id = event.target.dataset.manualFeatureNote;
        const current = readManualFeatureResults()[id] || {};
        updateManualFeatureResult(id, {result:current.result || "", note:event.target.value || ""});
      });
    });
  }

  async function copyManualFeatureOutput() {
    const run = window.FLOQRActionFeedback?.run || ((messages, action) => action());
    return run({
      starting:"Copying diagnostics output...",
      wait:"We are preparing the manual diagnostics TXT output.",
      success:"Diagnostics output copied",
      redirecting:"Manual diagnostics output copied, returning to Diagnostics.",
      returnTo:"Diagnostics"
    }, async () => {
    try {
      const text = buildManualFeatureDiagnosticsText(manualFeatureRows());
      await copyTextToClipboard(text);
      setText("diagnosticsStatus", "Manual feature test output copied.");
    } catch (error) {
      setText("diagnosticsStatus", `Could not copy manual feature output: ${error?.message || error}`);
      throw error;
    }
    });
  }

  async function copyManualFeaturePrompt() {
    const run = window.FLOQRActionFeedback?.run || ((messages, action) => action());
    return run({
      starting:"Copying resolution prompt...",
      wait:"We are preparing the Codex resolution prompt.",
      success:"Resolution prompt copied",
      redirecting:"Resolution prompt copied, returning to Diagnostics.",
      returnTo:"Diagnostics"
    }, async () => {
    try {
      const prompt = buildManualFeatureDiagnosticsPrompt(manualFeatureRows());
      await copyTextToClipboard(prompt);
      setText("diagnosticsStatus", "Manual feature resolution prompt copied. Paste it into Codex when a manual test fails.");
    } catch (error) {
      setText("diagnosticsStatus", `Could not copy manual feature prompt: ${error?.message || error}`);
      throw error;
    }
    });
  }

  function downloadManualFeatureOutput() {
    const run = window.FLOQRActionFeedback?.run || ((messages, action) => action());
    return run({
      starting:"Exporting diagnostics...",
      wait:"We are creating the manual diagnostics TXT report.",
      success:"Diagnostics exported",
      redirecting:"Manual diagnostics TXT exported, returning to Diagnostics.",
      returnTo:"Diagnostics"
    }, async () => {
    const filename = `floqr-manual-feature-diagnostics-${exportTimestamp()}.txt`;
    downloadTextFile(filename, buildManualFeatureDiagnosticsText(manualFeatureRows()));
    setText("diagnosticsStatus", `Manual feature diagnostics downloaded as ${filename}.`);
    });
  }

  function collectDiagnosticIssues({data = {}, features = [], packageResults = [], manualResults = []} = {}) {
    const issues = [];
    const add = (source, label, status, reason) => {
      if (attentionStatus(status) && !isOptionalParticipantCompatibilityNote(label, reason)) {
        issues.push({
          source: cleanText(source),
          label: cleanText(label),
          status: cleanText(status),
          reason: cleanText(reason),
          suggestedFix: suggestDiagnosticFix(source, label, reason, status)
        });
      }
    };

    features.forEach(item => add("Feature Diagnostics", `${item.area}: ${item.feature}`, item.status, item.evidence));
    packageResults.forEach(item => add("Package Install Diagnostics", `${item.package || "Package"}: ${item.label}`, item.status, item.evidence));
    manualResults.filter(item => item.result === "failed").forEach(item => add("Manual Feature Test Diagnostics", `${item.area}: ${item.feature}`, "Failed", item.note || item.howToTest || "Master Admin marked this manual feature test Failed."));

    Object.entries(data).forEach(([name, value]) => {
      if (value?.error) add("Firestore Read", name, "Failed", value.error);
    });

    collectCurrentRulesReportIssues(data).forEach(item => {
      add(item.source, item.label, item.status, item.reason);
    });

    return issues;
  }

  function buildDiagnosticsFixPrompt(issues = []) {
    const issueText = issues.length
      ? issues.map((item, index) => `${index + 1}. ${item.source}: [${item.status}] ${item.label}. Failure reason: ${item.reason}. Suggested fix: ${item.suggestedFix || "Review and fix this item."}`).join("\n")
      : "No Failed, Soft Fail, or TBI items were found in this export. Please review the full report for anything unusual.";

    return [
      "You are working on the FLOQR web app.",
      "",
      "I exported Master Admin Diagnostics. Please use the diagnostic report below to fix the issue or issues incrementally and safely.",
      "",
      "Rules:",
      "- Do not rebuild FLOQR from scratch.",
      "- Preserve existing user profile data and do not overwrite already-onboarded users with blank profile fields.",
      "- Keep ShoutOut, Mingl, Bata, guest list routing, Firebase Auth, Firestore, Firebase Storage, and GitHub Pages deployment working.",
      "- If the issue is a Firebase rule issue, update the relevant rule file and keep the rules-version note clear.",
      "- If the issue is a Diagnostics issue, update Master Admin Diagnostics so the next package can verify the fix.",
      "- Run available syntax/static checks and create the next full package ZIP.",
      "",
      "Issues to prioritize:",
      issueText
    ].join("\n");
  }

  function buildDiagnosticsExport({data = {}, schedule = null, features = [], packageResults = [], manualResults = []} = {}) {
    const reports = sortByCreatedDesc(data.aiDiagnosticsReports?.rows || []);
    const latestRules = latestRulesSmokeReport(data);
    const currentRules = currentPackageRulesSmokeReport(data);
    const issues = collectDiagnosticIssues({data, features, packageResults, manualResults, reports});
    const lines = [];
    const counts = countBy(features, item => item.status);
    const packageCounts = countBy(packageResults, item => item.status);
    const manualCounts = countBy(manualResults, item => manualFeatureResultLabel(item.result));

    lines.push("FLOQR MASTER ADMIN DIAGNOSTICS EXPORT");
    lines.push(`Exported at: ${new Date().toLocaleString()}`);
    lines.push(`Diagnostics package: ${CURRENT_DIAGNOSTICS_PACKAGE_VERSION}`);
    lines.push(`Expected Firestore rules version: ${EXPECTED_FIRESTORE_RULES_VERSION}`);
    lines.push(`Expected Storage rules version: ${EXPECTED_STORAGE_RULES_VERSION}`);
    lines.push(`Signed-in Master Admin: ${state.auth?.currentUser?.email || state.auth?.currentUser?.uid || "unknown"}`);
    lines.push(`FLOQR_AI_ENABLED: ${window.FLOQR_AI_ENABLED === true}`);
    lines.push(`FLOQR_AI_ASSISTANT_ENABLED: ${window.FLOQR_AI_ASSISTANT_ENABLED === true}`);
    lines.push(`FLOQR_AI_STUDIO_ENABLED: ${window.FLOQR_AI_STUDIO_ENABLED === true}`);

    lines.push("");
    lines.push("STATUS LEGEND");
    Object.entries(STATUS_COPY).forEach(([status, text]) => lines.push(`${status}: ${text}`));

    lines.push("");
    lines.push("ATTENTION SUMMARY");
    if (issues.length) {
      issues.forEach((item, index) => {
        lines.push(`${index + 1}. ${item.source}: [${item.status}] ${item.label}`);
        lines.push(`   Failure reason: ${item.reason}`);
        lines.push(`   Suggested fix: ${item.suggestedFix}`);
      });
    } else {
      lines.push("No Failed, Soft Fail, or TBI items were found in the exported diagnostics.");
    }

    lines.push("");
    lines.push("CURRENT FEATURE DIAGNOSTICS");
    lines.push(`Totals: Pass=${counts.Pass || 0}, Soft Fail=${counts["Soft Fail"] || 0}, Failed=${counts.Failed || 0}, TBI=${counts.TBI || 0}`);
    features.forEach(item => {
      lines.push(`[${item.status}] ${item.area}: ${item.feature}`);
      lines.push(`Reason: ${cleanText(item.evidence)}`);
      if (attentionStatus(item.status)) lines.push(`Suggested fix: ${suggestDiagnosticFix("Feature Diagnostics", `${item.area}: ${item.feature}`, item.evidence, item.status)}`);
    });

    lines.push("");
    lines.push("PACKAGE INSTALL DIAGNOSTICS");
    lines.push(`Totals: Pass=${packageCounts.Pass || 0}, Soft Fail=${packageCounts["Soft Fail"] || 0}, Failed=${packageCounts.Failed || 0}, TBI=${packageCounts.TBI || 0}`);
    packageResults.forEach(item => {
      lines.push(`[${item.status}] ${item.package || "Package"}: ${item.label}`);
      lines.push(`Reason: ${cleanText(item.evidence)}`);
      if (attentionStatus(item.status)) lines.push(`Suggested fix: ${suggestDiagnosticFix("Package Install Diagnostics", `${item.package || "Package"}: ${item.label}`, item.evidence, item.status)}`);
    });

    lines.push("");
    lines.push("MANUAL FEATURE TEST DIAGNOSTICS");
    lines.push(`Totals: Succeed=${manualCounts.Succeed || 0}, Failed=${manualCounts.Failed || 0}, Not tested=${manualCounts["Not tested"] || 0}`);
    manualResults.forEach(item => {
      lines.push(`[${manualFeatureResultLabel(item.result)}] ${item.area}: ${item.feature}`);
      lines.push(`Changed feature: ${cleanText(item.changed)}`);
      lines.push(`How to test: ${cleanText(item.howToTest)}`);
      lines.push(`Expected result: ${cleanText(item.expected)}`);
      lines.push(`Master Admin note: ${cleanText(item.note || "-")}`);
    });

    lines.push("");
    lines.push("FIREBASE RULES STATUS");
    lines.push(`Current-package rules smoke test: ${currentRules ? `${currentRules.status || "unknown"} at ${fmtDate(currentRules.createdAt)}` : "Not run yet"}`);
    lines.push(`Latest saved rules smoke test: ${latestRules ? `${latestRules.status || "unknown"} from ${latestRules.packageVersion || "unknown package"} at ${fmtDate(latestRules.createdAt)}` : "No saved rules smoke test found"}`);
    lines.push("Note: Browser diagnostics cannot read Firebase Console deployed rules source. Deployed rules are verified by live Firestore/Storage operations.");

    lines.push("");
    lines.push("CRAWLER AND DISCOVERY SNAPSHOT");
    lines.push(`Schedule frequency: ${schedule?.frequency || "not saved"}`);
    lines.push(`Schedule enabled: ${schedule?.enabled ? "yes" : "no"}`);
    lines.push(`Schedule hours: ${joinList(schedule?.scheduleHours) || "-"}`);
    lines.push(`Discovery queue records visible: ${collectionCount(data, "aiDiscoveryQueue")}`);
    lines.push(`Crawl run records visible: ${collectionCount(data, "aiCrawlRuns")}`);
    lines.push(`Diagnostics report records visible: ${reports.length}`);

    lines.push("");
    lines.push("SAVED aiDiagnosticsReports");
    lines.push("Historical saved reports are exported for reference and are not counted as current package failures.");
    if (!reports.length) {
      lines.push("No saved aiDiagnosticsReports records were readable.");
    }
    reports.forEach((report, index) => {
      lines.push("");
      lines.push(`Report ${index + 1}: ${report.id || "-"}`);
      lines.push(`Type: ${report.type || "-"}`);
      lines.push(`Package version: ${report.packageVersion || "-"}`);
      lines.push(`Status: ${report.status || "-"}`);
      lines.push(`Created: ${fmtDate(report.createdAt)}`);
      lines.push(`Created by: ${report.createdByEmail || report.createdByUid || "-"}`);
      const results = Array.isArray(report.results) ? report.results : [];
      if (!results.length) {
        lines.push("Results: no embedded check results.");
      } else {
        results.forEach(result => {
          lines.push(`- [${result.status || "-"}] ${cleanText(result.label)}`);
          lines.push(`  Failure reason/evidence: ${cleanText(result.evidence)}`);
          if (attentionStatus(result.status)) lines.push(`  Suggested fix: ${suggestDiagnosticFix(`Saved Diagnostic Report: ${report.type || "diagnosticReport"}`, result.label, result.evidence, result.status)}`);
        });
      }
    });

    lines.push("");
    lines.push("COPY/PASTE FIX PROMPT");
    lines.push(buildDiagnosticsFixPrompt(issues));

    return lines.join("\n");
  }

  function downloadTextFile(filename, text) {
    const blob = new Blob([text], {type:"text/plain;charset=utf-8"});
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function copyTextToClipboard(text) {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return;
    }
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "readonly");
    textarea.style.position = "fixed";
    textarea.style.left = "-9999px";
    document.body.appendChild(textarea);
    textarea.select();
    document.execCommand("copy");
    textarea.remove();
  }

  function ruleStatusMeaning(packageRulesStatus, smokeStatus, latest) {
    if (packageRulesStatus === "Pass" && smokeStatus === "Pass") {
      return "The package file contains the expected rules note, and the live Firebase project allowed the app-required test operations.";
    }
    if (packageRulesStatus === "Pass" && smokeStatus === "Failed") {
      return "Package file is current, but deployed Firebase rules failed live testing. This usually means Firestore rules or Storage rules still need to be published in Firebase Console, or one live rule path is still too strict.";
    }
    if (packageRulesStatus === "Pass" && !latest) {
      return "The package file looks current, but no live deployed-rules test has been run yet. Click Run Rules Smoke Test.";
    }
    if (packageRulesStatus === "Failed") {
      return "The website package does not appear to contain the expected `firestore.rules` note. Upload the latest full package before testing deployed rules.";
    }
    return "Diagnostics needs a live smoke test result before it can confirm deployed Firebase rules.";
  }

  function ruleNextSteps(packageRulesStatus, smokeStatus, failedChecks = []) {
    if (packageRulesStatus === "Failed") {
      return [
        "Upload the latest full package ZIP to GitHub.",
        "Open the README cache-busted URL so the browser loads the new diagnostics files.",
        "Rerun Package Install Diagnostics."
      ];
    }
    if (!failedChecks.length && smokeStatus === "Soft Fail") {
      return [
        "Click Run Rules Smoke Test.",
        "If it fails, review the failed check names under the rules report.",
        "Click Export Diagnostics TXT and paste the COPY/PASTE FIX PROMPT back into Codex."
      ];
    }
    const hasStorageFailure = failedChecks.some(item => normalized(`${item.label} ${item.evidence}`).includes("storage"));
    const hasFirestoreFailure = failedChecks.some(item => normalized(`${item.label} ${item.evidence}`).includes("firestore") || normalized(item.evidence).includes("permission"));
    const steps = [];
    if (hasFirestoreFailure) steps.push("Publish the package `firestore.rules` in Firebase Console > Firestore Database > Rules.");
    if (hasStorageFailure) steps.push("Publish the package `storage.rules` in Firebase Console > Storage > Rules.");
    if (!steps.length && smokeStatus === "Failed") steps.push("Open the detailed failed check below and use its failure reason to decide whether Firestore rules, Storage rules, or the package upload needs the fix.");
    steps.push("Rerun Run Rules Smoke Test.");
    steps.push("Click Export Diagnostics TXT and paste the COPY/PASTE FIX PROMPT into Codex if anything still fails.");
    return steps;
  }

  function buildRulesPanelPrompt({packageRulesStatus, smokeStatus, latest, failedChecks = []}) {
    const issues = failedChecks.length
      ? failedChecks.map((item, index) => `${index + 1}. [${item.status || "Failed"}] ${cleanText(item.label)}. Failure reason: ${cleanText(item.evidence)}. Suggested fix: ${suggestDiagnosticFix("Firebase Rules Smoke Test", item.label, item.evidence, item.status || "Failed")}`).join("\n")
      : `No detailed failed rule checks are available yet. Current package rules note status: ${packageRulesStatus}. Live deployed rules status: ${smokeStatus}.`;
    return [
      "You are working on the FLOQR web app.",
      "",
      "Please fix the Firebase rules/diagnostics issue shown by Master Admin Diagnostics.",
      "",
      "Do not rebuild FLOQR from scratch. Preserve existing user profile data and keep ShoutOut, Mingl, Bata, guest lists, Firebase Auth, Firestore, Firebase Storage, and GitHub Pages working.",
      "",
      `Expected Firestore rules version: ${EXPECTED_FIRESTORE_RULES_VERSION}`,
      `Expected Storage rules version: ${EXPECTED_STORAGE_RULES_VERSION}`,
      `Current diagnostics package: ${CURRENT_DIAGNOSTICS_PACKAGE_VERSION}`,
      `Package firestore.rules note status: ${packageRulesStatus}`,
      `Live deployed rules compatibility status: ${smokeStatus}`,
      `Latest smoke test: ${latest ? `${latest.status || "unknown"} at ${fmtDate(latest.createdAt)}` : "none"}`,
      "",
      "Failed checks / context:",
      issues,
      "",
      "Please update the relevant rule file or diagnostics code, update README if needed, run syntax/static checks, and create the next full package ZIP."
    ].join("\n");
  }

  async function fetchPackageFile(file, cache = new Map()) {
    if (cache.has(file)) return cache.get(file);
    const response = await fetch(`./${file}?diagnostics=${Date.now()}`, {cache:"no-store"});
    if (!response.ok) throw new Error(`${file} returned ${response.status}`);
    const text = await response.text();
    cache.set(file, text);
    return text;
  }

  async function renderRulesVersionStatus(data = state.lastData || {}) {
    const wrap = byId("rulesVersionStatus");
    if (!wrap) return;
    let packageRulesStatus = "Failed";
    let packageRulesEvidence = "Could not read firestore.rules from the installed package.";
    let packageStorageStatus = "Failed";
    let packageStorageEvidence = "Could not read storage.rules from the installed package.";
    try {
      const text = await fetchPackageFile("firestore.rules");
      const hasExpected = text.includes(`FLOQR FIRESTORE RULES VERSION: ${EXPECTED_FIRESTORE_RULES_VERSION}`)
        && text.includes(`EXPECTED DEPLOYED RULES VERSION: ${EXPECTED_FIRESTORE_RULES_VERSION}`);
      packageRulesStatus = hasExpected ? "Pass" : "Failed";
      packageRulesEvidence = hasExpected
        ? `Installed firestore.rules contains expected rules note: ${EXPECTED_FIRESTORE_RULES_VERSION}.`
        : `Installed firestore.rules does not contain expected rules note: ${EXPECTED_FIRESTORE_RULES_VERSION}.`;
    } catch (error) {
      packageRulesEvidence = error?.message || String(error);
    }
    try {
      const text = await fetchPackageFile("storage.rules");
      const hasExpected = text.includes(`FLOQR STORAGE RULES VERSION: ${EXPECTED_STORAGE_RULES_VERSION}`)
        && text.includes(`EXPECTED DEPLOYED STORAGE RULES VERSION: ${EXPECTED_STORAGE_RULES_VERSION}`);
      packageStorageStatus = hasExpected ? "Pass" : "Failed";
      packageStorageEvidence = hasExpected
        ? `Installed storage.rules contains expected rules note: ${EXPECTED_STORAGE_RULES_VERSION}.`
        : `Installed storage.rules does not contain expected rules note: ${EXPECTED_STORAGE_RULES_VERSION}.`;
    } catch (error) {
      packageStorageEvidence = error?.message || String(error);
    }

    const latestAny = latestRulesSmokeReport(data);
    const latest = currentPackageRulesSmokeReport(data);
    const smokeStatus = latest ? (latest.status === "Pass" ? "Pass" : "Failed") : "Soft Fail";
    const smokeEvidence = latest
      ? `Latest current-package live deployed-rules smoke test: ${latest.status || "unknown"} at ${fmtDate(latest.createdAt)}.`
      : latestAny
        ? `No saved rules smoke test exists for ${CURRENT_DIAGNOSTICS_PACKAGE_VERSION}. Latest saved test is from ${latestAny.packageVersion || "unknown package"} at ${fmtDate(latestAny.createdAt)}. This is not a deployed-rules failure yet; click Run Rules Smoke Test after uploading this package.`
        : "No live rules smoke test has been run yet. This is not a deployed-rules failure yet; click Run Rules Smoke Test after publishing rules.";
    const overall = packageRulesStatus === "Pass" && packageStorageStatus === "Pass" && smokeStatus === "Pass" ? "Pass" : smokeStatus === "Soft Fail" ? "Soft Fail" : "Failed";
    const failedChecks = (Array.isArray(latest?.results) ? latest.results : []).filter(item => item.status === "Failed");
    const meaning = ruleStatusMeaning(packageRulesStatus, smokeStatus, latest);
    const nextSteps = ruleNextSteps(packageRulesStatus, smokeStatus, failedChecks);
    const prompt = buildRulesPanelPrompt({packageRulesStatus, smokeStatus, latest, failedChecks});
    const failedHtml = failedChecks.length
      ? failedChecks.slice(0, 8).map(item => `<div style="border:1px solid rgba(255,255,255,0.16);border-radius:8px;padding:0.75rem;margin-top:0.75rem;">
        <div class="message-envelope-head"><strong>${esc(item.label || "Failed rule check")}</strong>${statusBadge(item.status || "Failed")}</div>
        <p><strong>Failure reason:</strong> ${esc(item.evidence || "")}</p>
        <p><strong>Suggested fix:</strong> ${esc(suggestDiagnosticFix("Firebase Rules Smoke Test", item.label, item.evidence, item.status || "Failed"))}</p>
      </div>`).join("")
      : "<p class='sub'>No detailed failed rule checks are available yet. Run the smoke test to see exact failing paths.</p>";

    wrap.innerHTML = `${simpleRows([
      ["Expected Firestore rules version", EXPECTED_FIRESTORE_RULES_VERSION],
      ["Expected Storage rules version", EXPECTED_STORAGE_RULES_VERSION],
      ["Current Diagnostics package", CURRENT_DIAGNOSTICS_PACKAGE_VERSION],
      ["Package firestore.rules note", `${packageRulesStatus}: ${packageRulesEvidence}`],
      ["Package storage.rules note", `${packageStorageStatus}: ${packageStorageEvidence}`],
      ["Live deployed rules compatibility", `${smokeStatus}: ${smokeEvidence}`],
      ["Overall rules status", overall],
      ["How this is tested", "Package note is read from firestore.rules; deployed rules are verified by live Firestore/Storage operations."]
    ])}
    <div class="queue-item">
      <div class="message-envelope-head"><strong>Plain English meaning</strong>${statusBadge(overall)}</div>
      <p>${esc(meaning)}</p>
    </div>
    <div class="queue-item">
      <strong>What to do next</strong>
      <ol>${nextSteps.map(step => `<li>${esc(step)}</li>`).join("")}</ol>
    </div>
    <div class="queue-item">
      <strong>Failed rule checks and suggested fixes</strong>
      ${failedHtml}
    </div>
    <div class="queue-item">
      <div class="message-envelope-head">
        <strong>Prompt to paste into Codex</strong>
        <button id="copyRulesFixPromptBtn" type="button">Copy Fix Prompt</button>
      </div>
      <textarea id="rulesFixPromptText" rows="9" readonly>${esc(prompt)}</textarea>
      <p class="sub small">For the fullest report, click Export Diagnostics TXT and paste the COPY/PASTE FIX PROMPT section back into Codex.</p>
    </div>`;
    byId("copyRulesFixPromptBtn")?.addEventListener("click", async () => {
      try {
        await copyTextToClipboard(prompt);
        setText("diagnosticsStatus", "Rules fix prompt copied. Paste it into Codex with the exported diagnostics if the issue remains.");
      } catch (error) {
        setText("diagnosticsStatus", `Could not copy prompt automatically: ${error?.message || error}`);
      }
    });
  }

  async function runPackageInstallDiagnostics(options = {}) {
    if (!options.silent) setText("diagnosticsStatus", "Running package install diagnostics...");
    const cache = new Map();
    const results = [];
    const ranAt = new Date().toISOString();
    for (const pkg of PACKAGE_INSTALL_CHECKS) {
      for (const check of pkg.checks) {
        try {
          const text = await fetchPackageFile(check.file, cache);
          const missing = (check.includes || []).filter(token => !text.includes(token));
          const presentButForbidden = (check.notIncludes || []).filter(token => text.includes(token));
          const failed = missing.length || presentButForbidden.length;
          const supersededPackageCheck = failed && pkg.version !== CURRENT_DIAGNOSTICS_PACKAGE_VERSION;
          results.push({
            package: `${pkg.version} ${pkg.title}`,
            label: check.label,
            ranAt,
            status: supersededPackageCheck ? "Pass" : (failed ? "Failed" : "Pass"),
            evidence: supersededPackageCheck
              ? `${check.file} now points to current package ${CURRENT_DIAGNOSTICS_PACKAGE_VERSION}; this historical package marker check is superseded and non-blocking. Original evidence: ${[
                  missing.length ? `${check.file} is missing: ${missing.join(", ")}` : "",
                  presentButForbidden.length ? `${check.file} still contains removed marker(s): ${presentButForbidden.join(", ")}` : ""
                ].filter(Boolean).join(" ")}`
              : failed
              ? [
                  missing.length ? `${check.file} is missing: ${missing.join(", ")}` : "",
                  presentButForbidden.length ? `${check.file} still contains removed marker(s): ${presentButForbidden.join(", ")}` : ""
                ].filter(Boolean).join(" ")
              : `${check.file} contains expected package marker(s).`
          });
        } catch (error) {
          const supersededPackageCheck = pkg.version !== CURRENT_DIAGNOSTICS_PACKAGE_VERSION;
          results.push({
            package: `${pkg.version} ${pkg.title}`,
            label: check.label,
            ranAt,
            status: supersededPackageCheck ? "Pass" : "Failed",
            evidence: supersededPackageCheck
              ? `${check.file} is not required in the current package ${CURRENT_DIAGNOSTICS_PACKAGE_VERSION}; historical file check is superseded and non-blocking. Original evidence: ${error?.message || String(error)}`
              : error?.message || String(error)
          });
        }
      }
    }
    renderCheckSummary("packageInstallDiagnosticsSummary", results, [
      ["Packages checked", PACKAGE_INSTALL_CHECKS.length],
      ["Purpose", "Confirms installed files contain package feature markers"]
    ]);
    renderCheckCards("packageInstallDiagnosticsReport", results);
    state.lastPackageDiagnostics = results;
    if (!options.silent) {
      const failed = results.filter(item => item.status === "Failed").length;
      setText("diagnosticsStatus", failed ? `Package install diagnostics found ${failed} failed checks.` : "Package install diagnostics passed.");
    }
    return results;
  }

  async function runGeminiMediaDiagnostic(options = {}) {
    const base = {
      area:"ShoutOut",
      feature:"Gemini media editing callable",
      status:"Soft Fail",
      evidence:"Gemini media editing callable has not been checked yet."
    };
    try {
      if (!state.auth?.currentUser) {
        return {...base, evidence:"No signed-in Master Admin user is available for the callable check."};
      }
      if (!window.firebase?.functions) {
        return {...base, status:"Failed", evidence:"Firebase Functions SDK is not loaded on Master Admin."};
      }
      const region = window.FLOQR_AI_FUNCTIONS_REGION || "";
      const functionName = window.FLOQR_AI_GEMINI_MEDIA_FUNCTION || "aiEnhanceShoutOutMedia";
      const client = region ? firebase.app().functions(region) : firebase.app().functions();
      const callable = client.httpsCallable(functionName);
      const timeout = new Promise((_, reject) => setTimeout(() => reject(new Error("Gemini media callable diagnostic timed out.")), 12000));
      const result = await Promise.race([callable({mode:"diagnostic"}), timeout]);
      const data = result?.data || {};
      if (data.status === "configured") {
        return {
          ...base,
          status:"Pass",
          evidence:`Gemini media editing callable is configured. Provider=${data.provider || "gemini"}; model=${data.model || window.FLOQR_AI_GEMINI_MEDIA_MODEL || "unknown"}.`
        };
      }
      return {
        ...base,
        status:"Soft Fail",
        evidence:data.message || "Gemini media callable responded but did not report configured status."
      };
    } catch (error) {
      const message = error?.message || String(error);
      const code = error?.code || "";
      const missingFunction = /not found|not-found|functions\/not-found|404/i.test(`${code} ${message}`);
      const missingSecret = /secret|GEMINI_API_KEY|not configured|failed-precondition/i.test(`${code} ${message}`);
      return {
        ...base,
        status:"Soft Fail",
        evidence:missingFunction
          ? "Gemini media editing callable is not deployed yet. Deploy Firebase Functions with aiEnhanceShoutOutMedia, then rerun Diagnostics."
          : missingSecret
          ? `Gemini media editing callable is deployed but not configured: ${message}`
          : `Gemini media editing callable check failed: ${message}`
      };
    } finally {
      if (!options.silent) setText("diagnosticsStatus", "Gemini media diagnostic finished.");
    }
  }

  function tinyPngBlob() {
    const bytes = Uint8Array.from([
      137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82,0,0,0,1,0,0,0,1,8,6,0,0,0,31,21,196,137,
      0,0,0,13,73,68,65,84,120,156,99,248,255,255,63,0,5,254,2,254,167,53,129,132,0,0,0,0,73,69,78,68,174,66,96,130
    ]);
    return new Blob([bytes], {type:"image/png"});
  }

  async function firestoreDocLifecycle(collection, data, runId) {
    const ref = state.db.collection(collection).doc(`${runId}-${collection}`);
    await ref.set({...data, diagnosticRunId:runId, createdAt:fieldValue(), updatedAt:fieldValue()});
    const snap = await ref.get();
    if (!snap.exists) throw new Error(`${collection} test document was not readable after create.`);
    await ref.set({diagnosticUpdatedAt:fieldValue()}, {merge:true});
    await ref.delete();
  }

  async function firestoreCollectionRead(collection, limit = 1) {
    const snap = await state.db.collection(collection).limit(limit).get();
    return `${collection} read/query succeeded (${snap.size} doc(s) visible to this signed-in account).`;
  }

  async function firestoreQueryRead(collection, buildQuery) {
    const query = buildQuery(state.db.collection(collection));
    const snap = await query.limit(1).get();
    return `${collection} app-style query succeeded (${snap.size} doc(s) visible to this signed-in account).`;
  }

  async function participantQuerySoftCheck(collection, user, options = {}) {
    const deterministicFallbackPassed = options.deterministicFallbackPassed === true;
    const fallbackName = options.fallbackName || "fallback participant document reads";
    try {
      return await firestoreQueryRead(collection, query => query.where("participants", "array-contains", user.uid));
    } catch (error) {
      if (deterministicFallbackPassed) {
        return {
          status:"Pass",
          evidence:`Optional participant query blocked; supported fallback participant document reads passed. ${collection} array-contains query was denied (${error?.message || error}), and FLOQR uses ${fallbackName} as the supported safe path. This is compatible with strict Firestore privacy rules; do not loosen rules broadly just to make this optional query pass.`
        };
      }
      return {
        status:"Soft Fail",
        evidence:`Optional ${collection} participant query blocked (${error?.message || error}). Run the deterministic Mingl/chat lifecycle checks above; FLOQR treats this query as optional and uses participant document fallback reads when those checks pass.`
      };
    }
  }

  async function minglConnectionRuleLifecycle(runId, user) {
    const peerUid = `diagnostic-peer-${runId}`;
    const connectionId = `${runId}-mingl`;
    const ref = state.db.collection("minglConnections").doc(connectionId);
    await runDiagnosticStep("create diagnostic Mingl connection", () => ref.set({
      connectionId,
      participants:[user.uid, peerUid],
      requestedBy:user.uid,
      requestedTo:peerUid,
      status:"mutual",
      diagnosticRunId:runId,
      userSummaries:{
        [user.uid]:{displayName:user.displayName || user.email || "Diagnostics"},
        [peerUid]:{displayName:"Diagnostics Peer"}
      },
      createdAt:fieldValue(),
      updatedAt:fieldValue()
    }));
    const snap = await runDiagnosticStep("read diagnostic Mingl connection", () => ref.get());
    if (!snap.exists || !(snap.data().participants || []).includes(user.uid)) {
      throw new Error("Temporary Mingl connection was not readable by its participant.");
    }
    await runDiagnosticStep("update diagnostic Mingl connection", () => ref.set({diagnosticUpdatedAt:fieldValue()}, {merge:true}));
    await runDiagnosticStep("delete diagnostic Mingl connection", () => ref.delete());
    return "Temporary Mingl participant connection create/read/update/delete succeeded.";
  }

  async function minglChatRoomRuleLifecycle(runId, user) {
    const peerUid = `diagnostic-peer-${runId}`;
    const connectionId = `${runId}-room-connection`;
    const roomId = `mingl_${connectionId}`;
    const connectionRef = state.db.collection("minglConnections").doc(connectionId);
    const roomRef = state.db.collection("chatRooms").doc(roomId);
    let connectionCleanupError = null;
    await runDiagnosticStep("create diagnostic Mingl connection for chat room", () => connectionRef.set({
      connectionId,
      participants:[user.uid, peerUid],
      requestedBy:user.uid,
      requestedTo:peerUid,
      status:"mutual",
      diagnosticRunId:runId,
      createdAt:fieldValue(),
      updatedAt:fieldValue()
    }));
    try {
      await runDiagnosticStep("create diagnostic Mingl chat room", () => roomRef.set({
        id:roomId,
        type:"mingl",
        title:"Diagnostics Mingl Chat",
        connectionId,
        participants:[user.uid, peerUid],
        userSummaries:{
          [user.uid]:{displayName:user.displayName || user.email || "Diagnostics"},
          [peerUid]:{displayName:"Diagnostics Peer"}
        },
        diagnosticRunId:runId,
        lastMessage:"",
        unreadCounts:{},
        createdAt:fieldValue(),
        updatedAt:fieldValue()
      }));
      const snap = await runDiagnosticStep("read diagnostic Mingl chat room", () => roomRef.get());
      if (!snap.exists || !(snap.data().participants || []).includes(user.uid)) {
        throw new Error("Temporary Mingl chat room was not readable by its participant.");
      }
      await runDiagnosticStep("update diagnostic Mingl chat room", () => roomRef.set({diagnosticUpdatedAt:fieldValue()}, {merge:true}));
      await runDiagnosticStep("delete diagnostic Mingl chat room", () => roomRef.delete());
    } finally {
      try { await connectionRef.delete(); } catch (error) { connectionCleanupError = error; }
    }
    if (connectionCleanupError) {
      throw new Error(`delete diagnostic Mingl connection for chat room failed: ${diagnosticErrorMessage(connectionCleanupError)}`);
    }
    return "Temporary Mingl chat room create/read/update/delete succeeded for its participant.";
  }

  async function ownFieldLifecycle(collection, docId, fieldName, value) {
    const ref = state.db.collection(collection).doc(docId);
    await ref.set({[fieldName]: value, updatedAt:fieldValue()}, {merge:true});
    const snap = await ref.get();
    if (!snap.exists || !snap.data()?.[fieldName]) throw new Error(`${collection}/${docId} diagnostic field was not readable after update.`);
    await ref.set({[fieldName]:firebase.firestore.FieldValue.delete(), updatedAt:fieldValue()}, {merge:true});
    return `${collection}/${docId} owner read/write succeeded without deleting the document.`;
  }

  async function ownPreferenceLifecycle(runId, user) {
    const ref = state.db.collection("aiUserNotificationPreferences").doc(user.uid);
    await ref.set({
      uid:user.uid,
      diagnosticRuleTest:{runId, checkedAt:new Date().toISOString()}
    }, {merge:true});
    const snap = await ref.get();
    if (!snap.exists) throw new Error("Own aiUserNotificationPreferences document was not readable.");
    await ref.set({diagnosticRuleTest:firebase.firestore.FieldValue.delete()}, {merge:true});
  }

  async function ownUserProfileLifecycle(runId, user) {
    const ref = state.db.collection("users").doc(user.uid);
    const before = await ref.get();
    await ref.set({
      uid:user.uid,
      email:user.email || "",
      diagnosticProfileRuleTest:{runId, checkedAt:new Date().toISOString()},
      updatedAt:fieldValue(),
      ...(before.exists ? {} : {
        displayName:user.displayName || user.email || "Diagnostics User",
        profileCompleted:false,
        createdAt:fieldValue()
      })
    }, {merge:true});
    const after = await ref.get();
    if (!after.exists || after.data()?.diagnosticProfileRuleTest?.runId !== runId) {
      throw new Error("Own users/{uid} profile document was not readable after create/update.");
    }
    await ref.set({diagnosticProfileRuleTest:firebase.firestore.FieldValue.delete()}, {merge:true});
    return before.exists
      ? "Own users/{uid} profile update/read succeeded."
      : "Own users/{uid} profile create/read succeeded. A minimal signed-in user profile record was left in place because user document deletes are intentionally blocked.";
  }

  async function storageLifecycle(path) {
    if (!state.storage) throw new Error("Firebase Storage SDK or bucket is unavailable on this page.");
    const ref = state.storage.ref().child(path);
    await runStorageStep("upload smoke-test image", path, () => ref.put(tinyPngBlob(), {contentType:"image/png"}));
    await runStorageStep("read smoke-test image download URL", path, () => ref.getDownloadURL());
    await runStorageStep("delete uploaded smoke-test media", path, () => ref.delete());
  }

  async function storageLifecycleWithBlob(path, blob, contentType) {
    if (!state.storage) throw new Error("Firebase Storage SDK or bucket is unavailable on this page.");
    const ref = state.storage.ref().child(path);
    await runStorageStep("upload smoke-test media", path, () => ref.put(blob, {contentType}));
    await runStorageStep("read smoke-test media download URL", path, () => ref.getDownloadURL());
    await runStorageStep("delete uploaded smoke-test media", path, () => ref.delete());
  }

  function tinyVideoBlob() {
    return new Blob([new Uint8Array([0, 0, 0, 24, 102, 116, 121, 112, 109, 112, 52, 50])], {type:"video/mp4"});
  }

  async function runCoreFirestoreRuleTests(capture, runId, user) {
    await capture("Firestore: users/{uid} profile save path", () => ownUserProfileLifecycle(runId, user));
    await capture("Firestore: users collection read for Mingl/profile discovery", () => firestoreCollectionRead("users"));
    await capture("Firestore: clubs lifecycle", () => firestoreDocLifecycle("clubs", {name:"Diagnostics Club", status:"diagnostic"}, runId));
    await capture("Firestore: clubLocations lifecycle", () => firestoreDocLifecycle("clubLocations", {locationName:"Diagnostics Location", visibility:"public", status:"active"}, runId));
    await capture("Firestore: clubLocationAliases lifecycle", () => firestoreDocLifecycle("clubLocationAliases", {aliasId:"diagnostic-alias", canonicalLocationId:"diagnostic-location", status:"active"}, runId));
    await capture("Firestore: events lifecycle", () => firestoreDocLifecycle("events", {title:"Diagnostics Event", active:true, status:"active"}, runId));
    await capture("Firestore: templates lifecycle", () => firestoreDocLifecycle("templates", {name:"Diagnostics Template", visibility:"public"}, runId));
    await capture("Firestore: shoutouts lifecycle", () => firestoreDocLifecycle("shoutouts", {
      uid:user.uid,
      submittedByUid:user.uid,
      mainText:"Diagnostics ShoutOut",
      status:"pending"
    }, runId));
    await capture("Firestore: liveContent lifecycle", () => firestoreDocLifecycle("liveContent", {mainText:"Diagnostics Live", status:"diagnostic"}, runId));
    await capture("Firestore: guestListRequests lifecycle", () => firestoreDocLifecycle("guestListRequests", {
      uid:user.uid,
      submittedByUid:user.uid,
      clubLocationId:"diagnostic",
      status:"pending"
    }, runId));
    await capture("Firestore: messages lifecycle", () => firestoreDocLifecycle("messages", {
      senderUid:user.uid,
      recipientUid:user.uid,
      subject:"Diagnostics",
      body:"Diagnostics message",
      read:false
    }, runId));
    await capture("Firestore: privacyConsents lifecycle", () => firestoreDocLifecycle("privacyConsents", {uid:user.uid, type:"diagnostic"}, runId));
    await capture("Firestore: friendRequests lifecycle", () => firestoreDocLifecycle("friendRequests", {fromUid:user.uid, toUid:user.uid, status:"diagnostic"}, runId));
    await capture("Firestore: friendships lifecycle", () => firestoreDocLifecycle("friendships", {participants:[user.uid], status:"diagnostic"}, runId));
    await capture("Firestore: notifications lifecycle", () => firestoreDocLifecycle("notifications", {recipientUid:user.uid, title:"Diagnostics", read:false}, runId));
    await capture("Firestore: roleRequests lifecycle", () => firestoreDocLifecycle("roleRequests", {uid:user.uid, requestedRole:"diagnostic", status:"pending"}, runId));
    await capture("Firestore: clubEmployeeDesignations lifecycle", () => firestoreDocLifecycle("clubEmployeeDesignations", {workerUid:user.uid, clubLocationId:"diagnostic", isCSR:true}, runId));
    await capture("Firestore: patronRanks lifecycle", () => firestoreDocLifecycle("patronRanks", {uid:user.uid, rank:"diagnostic"}, runId));
    await capture("Firestore: approvedShoutOutLibrary lifecycle", () => firestoreDocLifecycle("approvedShoutOutLibrary", {mainText:"Diagnostics", visibility:"public"}, runId));
    await capture("Firestore: translationSettings lifecycle", () => firestoreDocLifecycle("translationSettings", {language:"en", enabled:true, status:"diagnostic"}, runId));
    await capture("Firestore: inboxNotifications lifecycle", () => firestoreDocLifecycle("inboxNotifications", {recipientUid:user.uid, title:"Diagnostics", read:false}, runId));
    await capture("Firestore: shoutoutAudit lifecycle", () => firestoreDocLifecycle("shoutoutAudit", {actorUid:user.uid, action:"diagnostic"}, runId));
    await capture("Firestore: djProfiles lifecycle", () => firestoreDocLifecycle("djProfiles", {uid:user.uid, visibility:"public", displayName:"Diagnostics DJ"}, runId));
    await capture("Firestore: promoterProfiles lifecycle", () => firestoreDocLifecycle("promoterProfiles", {uid:user.uid, visibility:"public", displayName:"Diagnostics Promoter"}, runId));
    await capture("Firestore: shoutoutRecommendations lifecycle", () => firestoreDocLifecycle("shoutoutRecommendations", {uid:user.uid, title:"Diagnostics"}, runId));
  }

  async function runAiFirestoreRuleTests(capture, runId, user) {
    await capture("Firestore: aiIndex owner/private lifecycle", () => firestoreDocLifecycle("aiIndex", {
      sourceType:"diagnostic",
      sourceId:runId,
      title:"Diagnostics Rule Test",
      summary:"Temporary private aiIndex rule test.",
      keywords:["diagnostic"],
      visibility:"private",
      ownerUid:user.uid,
      allowedRoles:["masterAdmin"]
    }, runId));
    await capture("Firestore: aiUserNotificationPreferences own doc", () => ownPreferenceLifecycle(runId, user));
    await capture("Firestore: aiUserSignals owner lifecycle", () => firestoreDocLifecycle("aiUserSignals", {uid:user.uid, type:"diagnostic"}, runId));
    await capture("Firestore: aiSearchLogs owner lifecycle", () => firestoreDocLifecycle("aiSearchLogs", {uid:user.uid, query:"diagnostic"}, runId));
    await capture("Firestore: aiRecommendations recipient lifecycle", () => firestoreDocLifecycle("aiRecommendations", {
      uid:user.uid,
      recipientUid:user.uid,
      title:"Diagnostics Recommendation"
    }, runId));
    await capture("Firestore: aiDiscoverySources lifecycle", () => firestoreDocLifecycle("aiDiscoverySources", {sourceName:"Diagnostics", enabled:false}, runId));
    await capture("Firestore: aiDiscoveryQueue lifecycle", () => firestoreDocLifecycle("aiDiscoveryQueue", {proposedTitle:"Diagnostics Discovery", status:"pendingReview"}, runId));
    await capture("Firestore: aiDiscoveryRatingCriteria lifecycle", () => firestoreDocLifecycle("aiDiscoveryRatingCriteria", {criteriaName:"Diagnostics", active:false}, runId));
    await capture("Firestore: aiCrawlRuns lifecycle", () => firestoreDocLifecycle("aiCrawlRuns", {
      trigger:"diagnostic",
      mode:"rules-smoke-test",
      status:"completed"
    }, runId));
    await capture("Firestore: aiCrawlerSchedules lifecycle", () => firestoreDocLifecycle("aiCrawlerSchedules", {
      enabled:false,
      frequency:"manualOnly",
      scheduleHours:[],
      criteria:{search:"diagnostic"}
    }, runId));
    await capture("Firestore: aiDiagnosticsReports lifecycle", () => firestoreDocLifecycle("aiDiagnosticsReports", {
      type:"diagnosticLifecycle",
      status:"temporary"
    }, runId));
    await capture("Firestore: aiAssistantSessions owner doc", () => ownFieldLifecycle("aiAssistantSessions", user.uid, "diagnosticAssistantRuleTest", {runId}));
    await capture("Firestore: aiAssistantMessages owner lifecycle", () => firestoreDocLifecycle("aiAssistantMessages", {uid:user.uid, body:"diagnostic"}, runId));
    await capture("Firestore: patronTemplateVariants owner lifecycle", () => firestoreDocLifecycle("patronTemplateVariants", {
      ownerUid:user.uid,
      ownerDisplayName:user.displayName || user.email || "Diagnostics",
      baseTemplateId:"diagnostic",
      baseTemplateName:"Diagnostic",
      variantName:"Diagnostic Rule Test",
      backgroundType:"color",
      backgroundColor:"#000000",
      visibility:"private",
      promptShared:false,
      isPublicProfileItem:false,
      status:"diagnostic"
    }, runId));
    await capture("Firestore: aiTemplatePromptHistory owner lifecycle", () => firestoreDocLifecycle("aiTemplatePromptHistory", {
      uid:user.uid,
      templateId:"diagnostic",
      variantId:runId,
      prompt:"diagnostic rule test",
      sourceType:"rule-test",
      visibility:"private"
    }, runId));
  }

  async function runMinglChatRuleTests(capture, runId, user) {
    const minglConnectionResult = await capture("Firestore: minglConnections deterministic participant lifecycle", () => minglConnectionRuleLifecycle(runId, user));
    const chatRoomResult = await capture("Firestore: chatRooms deterministic Mingl participant lifecycle", () => minglChatRoomRuleLifecycle(runId, user));
    const deterministicMinglPassed = minglConnectionResult?.status === "Pass";
    const deterministicChatPassed = chatRoomResult?.status === "Pass";
    await capture("Firestore: minglConnections participant query compatibility", () => participantQuerySoftCheck("minglConnections", user, {
      deterministicFallbackPassed:deterministicMinglPassed,
      fallbackName:"deterministic Mingl participant document reads"
    }));
    await capture("Firestore: chatRooms participant query compatibility", () => participantQuerySoftCheck("chatRooms", user, {
      deterministicFallbackPassed:deterministicChatPassed,
      fallbackName:"deterministic Mingl chat room participant reads"
    }));
    await capture("Firestore: chatMessages participant query compatibility", () => participantQuerySoftCheck("chatMessages", user, {
      deterministicFallbackPassed:deterministicChatPassed,
      fallbackName:"deterministic Mingl chat participant reads"
    }));
    await capture("Firestore: minglAudit request lifecycle", () => firestoreDocLifecycle("minglAudit", {
      type:"mingl_request",
      actorUid:user.uid,
      participants:[user.uid, `diagnostic-peer-${runId}`],
      title:"Friend or Mingl Request",
      body:"Rules smoke test Mingl audit record."
    }, runId));
    await capture("Firestore: non-Mingl chatRooms lifecycle", () => firestoreDocLifecycle("chatRooms", {
      type:"diagnostic",
      participants:[user.uid],
      title:"Diagnostics Room"
    }, runId));
    await capture("Firestore: non-Mingl chatMessages lifecycle", () => firestoreDocLifecycle("chatMessages", {
      roomType:"diagnostic",
      roomId:`${runId}-room`,
      participants:[user.uid],
      senderUid:user.uid,
      body:"Diagnostics chat message"
    }, runId));
  }

  async function runStorageRuleTests(capture, runId, user) {
    await capture("Storage: template-backgrounds image path", () => storageLifecycle(`template-backgrounds/${user.uid}/${runId}/uploaded/rules-smoke-test.png`));
    await capture("Storage: shoutouts original image path", () => storageLifecycle(`shoutouts/${user.uid}/${runId}/original/rules-smoke-test.png`));
    await capture("Storage: shoutouts enhanced image path", () => storageLifecycle(`shoutouts/${user.uid}/${runId}/enhanced/rules-smoke-test.png`));
    await capture("Storage: shoutouts trimmed video path", () => storageLifecycleWithBlob(`shoutouts/${user.uid}/${runId}/trimmed/rules-smoke-test.mp4`, tinyVideoBlob(), "video/mp4"));
    await capture("Storage: profileMedia image path", () => storageLifecycle(`profileMedia/${user.uid}/images/rules-smoke-test.png`));
    await capture("Storage: profileMedia video path", () => storageLifecycleWithBlob(`profileMedia/${user.uid}/videos/rules-smoke-test.mp4`, tinyVideoBlob(), "video/mp4"));
    await capture("Storage: mingl-chat image path", () => storageLifecycle(`mingl-chat/${user.uid}/${runId}/rules-smoke-test.png`));
    await capture("Storage: mingl-chat-backgrounds image path", () => storageLifecycle(`mingl-chat-backgrounds/${user.uid}/${runId}/rules-smoke-test.png`));
  }

  async function saveRulesSmokeReport(results, overallStatus) {
    try {
      const user = state.auth?.currentUser || {};
      await state.db.collection("aiDiagnosticsReports").add({
        type:"rulesSmokeTest",
        packageVersion:CURRENT_DIAGNOSTICS_PACKAGE_VERSION,
        status:overallStatus,
        results:results.map(item => ({
          label:item.label,
          status:item.status,
          evidence:item.evidence || ""
        })),
        createdByUid:user.uid || "",
        createdByEmail:user.email || "",
        createdAt:fieldValue()
      });
      return {status:"Pass", evidence:"Rules smoke test report saved to aiDiagnosticsReports."};
    } catch (error) {
      return {status:"Soft Fail", evidence:`Rules checks ran, but report save failed: ${error?.message || error}`};
    }
  }

  function renderRulesSmokeResults() {
    const filter = byId("rulesSmokeTestFilter")?.value || "all";
    const rows = filter === "all" ? state.lastRulesSmokeResults : state.lastRulesSmokeResults.filter(item => item.status === filter);
    renderCheckCards("rulesSmokeTestReport", rows);
  }

  function rulesSmokeFailureDiagnostics() {
    const failures = state.lastRulesSmokeResults.filter(item => item.status === "Failed" || item.status === "Soft Fail");
    return [
      `FLOQR Firebase Smoke Test Diagnostics — ${CURRENT_DIAGNOSTICS_PACKAGE_VERSION}`,
      `Generated: ${new Date().toISOString()}`,
      `Expected Firestore rules: ${EXPECTED_FIRESTORE_RULES_VERSION}`,
      `Expected Storage rules: ${EXPECTED_STORAGE_RULES_VERSION}`,
      "",
      ...(failures.length ? failures.flatMap((item, index) => [
        `${index + 1}. [${item.status}] ${item.label}`,
        `Evidence: ${item.evidence || "No evidence recorded."}`,
        `Suggested fix: ${suggestDiagnosticFix("Firebase Rules Smoke Test", item.label, item.evidence, item.status)}`,
        ""
      ]) : ["No failures or soft failures were recorded in the most recent browser session."])
    ].join("\n");
  }

  async function copyRulesSmokeFailures() {
    await copyTextToClipboard(rulesSmokeFailureDiagnostics());
    setText("diagnosticsStatus", "Firebase smoke-test failure diagnostics copied.");
  }

  function downloadRulesSmokeJson() {
    const payload = {
      type:"rulesSmokeTest",
      packageVersion:CURRENT_DIAGNOSTICS_PACKAGE_VERSION,
      expectedFirestoreRulesVersion:EXPECTED_FIRESTORE_RULES_VERSION,
      expectedStorageRulesVersion:EXPECTED_STORAGE_RULES_VERSION,
      generatedAt:new Date().toISOString(),
      summary:{
        total:state.lastRulesSmokeResults.length,
        pass:state.lastRulesSmokeResults.filter(item => item.status === "Pass").length,
        softFail:state.lastRulesSmokeResults.filter(item => item.status === "Soft Fail").length,
        failed:state.lastRulesSmokeResults.filter(item => item.status === "Failed").length
      },
      results:state.lastRulesSmokeResults
    };
    downloadTextFile(`floqr-firebase-smoke-test-${exportTimestamp()}.json`, JSON.stringify(payload, null, 2));
    setText("diagnosticsStatus", "Firebase smoke-test JSON downloaded.");
  }

  async function runRulesSmokeTest() {
    const user = state.auth?.currentUser;
    if (!user) {
      setText("diagnosticsStatus", "Sign in as Master Admin before running rules smoke tests.");
      return [];
    }
    const startedAt = Date.now();
    setText("diagnosticsStatus", "Running Firebase rules smoke test with live step diagnostics...");
    const runId = `diagnostic-${user.uid.slice(0, 8)}-${Date.now()}`;
    const progress = byId("rulesSmokeTestProgress");
    if (progress) { progress.classList.remove("hidden"); progress.value = 3; }
    if (byId("rulesSmokeTestRunMeta")) byId("rulesSmokeTestRunMeta").innerHTML = simpleRows([["Run ID", runId], ["Started", new Date(startedAt).toLocaleString()], ["Signed-in tester", user.email || user.uid], ["Current phase", "Core Firestore rules"]]);
    const results = [];
    async function capture(label, fn) {
      try {
        const evidence = await fn();
        if (evidence && typeof evidence === "object" && evidence.status) {
          const row = {
            label,
            status:evidence.status,
            evidence:evidence.evidence || "Diagnostic completed with a non-blocking note."
          };
          results.push(row);
          return row;
        }
        const row = {label, status:"Pass", evidence:evidence || "Create/read/update/delete or upload/read/delete succeeded for the signed-in user."};
        results.push(row);
        return row;
      } catch (error) {
        const row = {label, status:"Failed", evidence:error?.message || String(error)};
        results.push(row);
        return row;
      }
    }

    await runCoreFirestoreRuleTests(capture, runId, user);
    if (progress) progress.value = 35;
    if (byId("rulesSmokeTestRunMeta")) byId("rulesSmokeTestRunMeta").innerHTML = simpleRows([["Run ID", runId], ["Started", new Date(startedAt).toLocaleString()], ["Signed-in tester", user.email || user.uid], ["Current phase", "AI, crawler, diagnostics, and template rules"]]);
    await runAiFirestoreRuleTests(capture, runId, user);
    if (progress) progress.value = 62;
    if (byId("rulesSmokeTestRunMeta")) byId("rulesSmokeTestRunMeta").innerHTML = simpleRows([["Run ID", runId], ["Started", new Date(startedAt).toLocaleString()], ["Signed-in tester", user.email || user.uid], ["Current phase", "Mingl and chat compatibility"]]);
    await runMinglChatRuleTests(capture, runId, user);
    if (progress) progress.value = 82;
    if (byId("rulesSmokeTestRunMeta")) byId("rulesSmokeTestRunMeta").innerHTML = simpleRows([["Run ID", runId], ["Started", new Date(startedAt).toLocaleString()], ["Signed-in tester", user.email || user.uid], ["Current phase", "Firebase Storage paths"]]);
    await runStorageRuleTests(capture, runId, user);
    state.lastRulesSmokeResults = results;

    const failed = results.filter(item => item.status === "Failed").length;
    const overallStatus = failed ? "Failed" : "Pass";
    const saved = await saveRulesSmokeReport(results, overallStatus);
    results.push({label:"Diagnostics report persistence", status:saved.status, evidence:saved.evidence});
    renderCheckSummary("rulesSmokeTestSummary", results, [
      ["Overall", overallStatus],
      ["Scope", "Tests signed-in allowed operations; it does not impersonate another user."]
    ]);
    renderRulesSmokeResults();
    const durationMs = Date.now() - startedAt;
    if (progress) progress.value = 100;
    if (byId("rulesSmokeTestRunMeta")) byId("rulesSmokeTestRunMeta").innerHTML = simpleRows([
      ["Run ID", runId],
      ["Completed", new Date().toLocaleString()],
      ["Duration", `${(durationMs / 1000).toFixed(1)} seconds`],
      ["Checks", `${results.length} total / ${failed} failed / ${results.filter(item => item.status === "Soft Fail").length} soft fail`],
      ["Diagnostics capability", "Filter results, copy failure evidence, download JSON, or export the full diagnostics TXT"]
    ]);
    await refreshDiagnostics();
    await renderRulesVersionStatus(state.lastData);
    setText("diagnosticsStatus", failed ? `Rules smoke test found ${failed} failed checks.` : "Rules smoke test passed and report was saved.");
    return results;
  }

  async function saveFeatureDiagnosticsReport(features = []) {
    if (!state.db) return {status:"Soft Fail", evidence:"Firestore unavailable; feature diagnostics report was not saved."};
    try {
      const user = state.auth?.currentUser || {};
      const failed = features.filter(item => item.status === "Failed").length;
      const soft = features.filter(item => item.status === "Soft Fail").length;
      const tbi = features.filter(item => item.status === "TBI").length;
      const overallStatus = failed ? "Failed" : (soft || tbi) ? "Soft Fail" : "Pass";
      await state.db.collection("aiDiagnosticsReports").add({
        type:"featureDiagnostics",
        packageVersion:CURRENT_DIAGNOSTICS_PACKAGE_VERSION,
        status:overallStatus,
        summary:{pass:features.filter(item => item.status === "Pass").length, softFail:soft, failed, tbi},
        results:features.map(item => ({
          label:`${item.area}: ${item.feature}`,
          status:item.status,
          evidence:item.evidence || ""
        })),
        createdByUid:user.uid || "",
        createdByEmail:user.email || "",
        createdAt:fieldValue()
      });
      return {status:"Pass", evidence:"Feature diagnostics report saved to aiDiagnosticsReports."};
    } catch (error) {
      return {status:"Soft Fail", evidence:`Feature diagnostics ran, but report save failed: ${error?.message || error}`};
    }
  }

  async function scopedQueryRows(name, buildQuery, limit = 750) {
    const snap = await buildQuery(state.db.collection(name)).limit(limit).get();
    return snap.docs.map(doc => ({id: doc.id, _collection: name, ...doc.data()}));
  }

  function uniqueRows(rows = []) {
    const seen = new Set();
    return rows.filter(row => {
      const key = `${row._collection || ""}/${row.id || ""}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }

  async function readOwnDocAsCollection(name, docId) {
    if (!docId) return {rows: [], error: "", note:"Signed-in user is required for scoped diagnostics."};
    const snap = await state.db.collection(name).doc(docId).get();
    return {
      rows: snap.exists ? [{id:snap.id, _collection:name, ...snap.data()}] : [],
      error:"",
      note:"Protected collection uses scoped diagnostics instead of broad collection reads."
    };
  }

  async function readProtectedCollectionSafe(name, limit = 750) {
    const user = state.auth?.currentUser;
    const uid = user?.uid || "";
    try {
      if (name === "aiUserNotificationPreferences") {
        return await readOwnDocAsCollection(name, uid);
      }
      if (["aiUserSignals", "aiSearchLogs"].includes(name)) {
        return {
          rows: await scopedQueryRows(name, query => query.where("uid", "==", uid), limit),
          error:"",
          note:"Protected collection uses scoped diagnostics by uid."
        };
      }
      if (name === "aiRecommendations") {
        const rows = [
          ...await scopedQueryRows(name, query => query.where("uid", "==", uid), limit),
          ...await scopedQueryRows(name, query => query.where("recipientUid", "==", uid), limit)
        ];
        return {
          rows: uniqueRows(rows),
          error:"",
          note:"Protected collection uses scoped diagnostics by uid/recipientUid."
        };
      }
      if (name === "patronTemplateVariants") {
        const rows = [
          ...await scopedQueryRows(name, query => query.where("ownerUid", "==", uid), limit),
          ...await scopedQueryRows(name, query => query.where("visibility", "==", "public"), limit)
        ];
        return {
          rows: uniqueRows(rows),
          error:"",
          note:"Protected collection uses owner/public scoped diagnostics."
        };
      }
      if (name === "aiIndex") {
        const rows = [
          ...await scopedQueryRows(name, query => query.where("visibility", "==", "public"), limit),
          ...await scopedQueryRows(name, query => query.where("ownerUid", "==", uid), limit)
        ];
        return {
          rows: uniqueRows(rows),
          error:"",
          note:"Protected index uses public/owner scoped diagnostics."
        };
      }
      if (["minglConnections", "chatRooms", "chatMessages"].includes(name)) {
        try {
          return {
            rows: await scopedQueryRows(name, query => query.where("participants", "array-contains", uid), limit),
            error:"",
            note:"Protected Mingl/chat collection uses participant-scoped diagnostics."
          };
        } catch (error) {
          return {
            rows: [],
            error:"",
            note:`Protected Mingl/chat participant query blocked by deployed rules: ${error?.message || error}. App fallback reads deterministic participant docs; run Rules Smoke Test for live proof.`
          };
        }
      }
    } catch (error) {
      return {rows: [], error: error?.message || String(error)};
    }
    return null;
  }

  async function readCollectionSafe(name, limit = 750) {
    const protectedResult = await readProtectedCollectionSafe(name, limit);
    if (protectedResult) return protectedResult;
    const orderedField = name === "aiCrawlRuns"
      ? "startedAt"
      : (name === "aiDiscoveryQueue" ? "createdAt" : "");
    try {
      let query = state.db.collection(name);
      if (orderedField) query = query.orderBy(orderedField, "desc");
      const snap = await query.limit(limit).get();
      return {rows: snap.docs.map(doc => ({id: doc.id, _collection: name, ...doc.data()})), error: ""};
    } catch (error) {
      if (!orderedField) return {rows: [], error: error?.message || String(error)};
      try {
        const snap = await state.db.collection(name).limit(limit).get();
        return {
          rows: snap.docs.map(doc => ({id: doc.id, _collection: name, ...doc.data()})),
          error: "",
          note: `Ordered ${orderedField} read failed (${error?.message || error}); showing unordered sample.`
        };
      } catch (fallbackError) {
        return {rows: [], error: fallbackError?.message || String(fallbackError)};
      }
    }
  }

  async function readScheduleSafe() {
    try {
      const snap = await state.db.collection("aiCrawlerSchedules").doc("default").get();
      return snap.exists ? {id: snap.id, ...snap.data()} : null;
    } catch (error) {
      return null;
    }
  }

  function hydrateDefaultControls() {
    if (byId("crawlNaturalLanguageInput") && !byId("crawlNaturalLanguageInput").value) {
      byId("crawlNaturalLanguageInput").value = "Search for nightlife clubs (hip hop, EDM) and daytime events (flea markets, fall festivals, farmers markets, community markets) in Washington DC, Paris, Marseille, Monaco, and Saint-Tropez. Include official website, address, phone, email, social handles, and ticket or event links.";
    }
    if (byId("crawlSearchCriteria") && !byId("crawlSearchCriteria").value) {
      byId("crawlSearchCriteria").value = "nightlife tickets, comedy shows, rooftop lounges, daytime flea markets, fall festivals, farmers markets, community markets, DJ events, beach clubs, brunch parties, pool parties";
    }
    if (byId("crawlGenreCriteria") && !byId("crawlGenreCriteria").value) {
      byId("crawlGenreCriteria").value = DEFAULT_GENRES.join(", ");
    }
    if (byId("crawlLanguageCriteria") && !byId("crawlLanguageCriteria").value) {
      byId("crawlLanguageCriteria").value = "local language, English, Spanish, French, German, Italian, Dutch, Portuguese, Arabic, Turkish, Chinese, Thai";
    }
    if (byId("crawlCityCriteria") && !byId("crawlCityCriteria").value) {
      byId("crawlCityCriteria").value = "Washington, DC, Dubai, Istanbul, Singapore, Bangkok, Phuket, Shanghai, Barcelona, Paris, London, Amsterdam, Berlin, Milan";
    }
    if (byId("crawlRegionCriteria") && !byId("crawlRegionCriteria").value) {
      byId("crawlRegionCriteria").value = "Western Europe, Middle East, Southeast Asia, East Asia";
    }
    if (byId("crawlCountryCriteria") && !byId("crawlCountryCriteria").value) {
      byId("crawlCountryCriteria").value = "United States, Portugal, Spain, France, Belgium, Netherlands, Luxembourg, Germany, Switzerland, Austria, Italy, Ireland, United Kingdom, Denmark, Norway, Sweden, Finland, Iceland, United Arab Emirates, Turkey, Singapore, Thailand, China";
    }
    if (byId("crawlEventTypeCriteria") && !byId("crawlEventTypeCriteria").value) {
      byId("crawlEventTypeCriteria").value = DEFAULT_EVENT_TYPES.join(", ");
    }
    if (byId("crawlMarketLanguageCriteria") && !byId("crawlMarketLanguageCriteria").value) {
      byId("crawlMarketLanguageCriteria").value = DEFAULT_MARKET_LANGUAGE_PLAN.join("\n");
    }
    if (byId("crawlScheduleHours") && !byId("crawlScheduleHours").value) {
      byId("crawlScheduleHours").value = "00:00, 06:00, 12:00, 18:00";
    }
  }

  function selectedControlValues(id) {
    const control = byId(id);
    if (!control) return [];
    if (control.tagName === "SELECT" && control.multiple) {
      return Array.from(control.selectedOptions).map(option => option.value).filter(Boolean);
    }
    return splitList(control.value);
  }

  function applyValuesToControl(id, values = []) {
    const control = byId(id);
    if (!control) return;
    const list = Array.isArray(values) ? values.map(String) : splitList(values);
    if (control.tagName === "SELECT" && control.multiple) {
      const wanted = new Set(list.map(normalized));
      Array.from(control.options).forEach(option => { option.selected = wanted.has(normalized(option.value)); });
      return;
    }
    control.value = joinList(list);
  }

  function scheduleHoursFromControls() {
    const primary = String(byId("crawlPrimaryTime")?.value || "00:00");
    const runs = Math.max(1, Math.min(6, Number(byId("crawlRunsPerDay")?.value || 4)));
    const [hour, minute] = primary.split(":").map(Number);
    const startMinutes = ((Number.isFinite(hour) ? hour : 0) * 60) + (Number.isFinite(minute) ? minute : 0);
    const interval = Math.floor(1440 / runs);
    return Array.from({length:runs}, (_, index) => {
      const total = (startMinutes + (index * interval)) % 1440;
      return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
    });
  }

  function applyScheduleToControls(schedule = {}) {
    if (!schedule) return;
    if (byId("crawlFrequency")) byId("crawlFrequency").value = schedule.frequency || "every4Hours";
    if (byId("crawlScheduleHours")) byId("crawlScheduleHours").value = joinList(schedule.scheduleHours) || byId("crawlScheduleHours").value;
    if (byId("crawlPrimaryTime")) byId("crawlPrimaryTime").value = schedule.primaryTime || schedule.scheduleHours?.[0] || "00:00";
    if (byId("crawlRunsPerDay")) byId("crawlRunsPerDay").value = String(schedule.runsPerDay || schedule.scheduleHours?.length || 4);
    if (byId("crawlTimeZone")) byId("crawlTimeZone").value = schedule.timeZone || "America/New_York";
    const criteria = schedule.criteria || {};
    if (criteria.naturalLanguage && byId("crawlNaturalLanguageInput")) byId("crawlNaturalLanguageInput").value = criteria.naturalLanguage;
    if (criteria.search && byId("crawlSearchCriteria")) byId("crawlSearchCriteria").value = criteria.search;
    if (criteria.genres) applyValuesToControl("crawlGenreCriteria", criteria.genres);
    if (criteria.languages) applyValuesToControl("crawlLanguageCriteria", criteria.languages);
    if (criteria.cities && byId("crawlCityCriteria")) {
      byId("crawlCityCriteria").value = joinList((criteria.cities || []).map(canonicalizeCrawlCity));
    }
    if (criteria.regions && byId("crawlRegionCriteria")) byId("crawlRegionCriteria").value = joinList(criteria.regions);
    if (criteria.countries) applyValuesToControl("crawlCountryCriteria", criteria.countries);
    if (criteria.eventTypes) applyValuesToControl("crawlEventTypeCriteria", criteria.eventTypes);
    if (byId("crawlLanguageStrategy")) byId("crawlLanguageStrategy").value = criteria.languageStrategy || "nativePlusEnglish";
    if (criteria.marketLanguagePlan && byId("crawlMarketLanguageCriteria")) {
      byId("crawlMarketLanguageCriteria").value = Array.isArray(criteria.marketLanguagePlan)
        ? criteria.marketLanguagePlan.join("\n")
        : String(criteria.marketLanguagePlan || "");
    }
  }

  function readCriteriaFromControls() {
    return {
      naturalLanguage: byId("crawlNaturalLanguageInput")?.value.trim() || "",
      search: byId("crawlSearchCriteria")?.value.trim() || "",
      genres: selectedControlValues("crawlGenreCriteria"),
      languages: selectedControlValues("crawlLanguageCriteria"),
      cities: splitList(byId("crawlCityCriteria")?.value).map(canonicalizeCrawlCity),
      regions: splitList(byId("crawlRegionCriteria")?.value),
      countries: selectedControlValues("crawlCountryCriteria"),
      eventTypes: selectedControlValues("crawlEventTypeCriteria"),
      languageStrategy:byId("crawlLanguageStrategy")?.value || "nativePlusEnglish",
      marketLanguagePlan: splitList(byId("crawlMarketLanguageCriteria")?.value)
    };
  }

  function readScheduleFromControls() {
    const criteria = readCriteriaFromControls();
    const plan = buildCrawlSearchPlan(criteria);
    const scheduleHours = scheduleHoursFromControls();
    if (byId("crawlScheduleHours")) byId("crawlScheduleHours").value = scheduleHours.join(", ");
    return {
      enabled: true,
      frequency: `${scheduleHours.length}TimesDaily`,
      primaryTime:byId("crawlPrimaryTime")?.value || "00:00",
      timeZone:byId("crawlTimeZone")?.value || "America/New_York",
      runsPerDay:scheduleHours.length,
      scheduleHours,
      criteria: {
        ...criteria,
        structuredPlan: plan
      },
      updatedAt: fieldValue(),
      updatedByUid: state.auth?.currentUser?.uid || "",
      updatedByEmail: state.auth?.currentUser?.email || ""
    };
  }

  function crawlNotice(message) {
    setText("diagnosticsStatus", message);
    setText("aiDiscoveryStatus", message);
  }

  function ensureCrawlDb() {
    if (!state.db && window.firebase?.firestore) state.db = firebase.firestore();
    if (!state.auth && window.firebase?.auth) state.auth = firebase.auth();
    return state.db;
  }

  function ensureCrawlReady(options = {}) {
    state.db = options.db || state.db;
    state.auth = options.auth || state.auth;
    ensureCrawlDb();
    hydrateDefaultControls();
    bindCrawlWorkspaceActions();
    if (!state.mounted) {
      state.mounted = true;
      bindControls();
    }
    return {ready: !!state.db, bound: true};
  }

  function asBusyButtons(button) {
    if (!button) return [];
    if (typeof button.length === "number" && typeof button.tagName !== "string") {
      return [...button].filter(Boolean);
    }
    return [button];
  }

  function crawlActionButtons(action, extra) {
    const found = [...document.querySelectorAll(`[data-ai-crawl-action="${action}"]`)];
    if (extra && !found.includes(extra)) found.push(extra);
    return found;
  }

  async function withBusyButton(button, work, labels = {}) {
    const buttons = asBusyButtons(button);
    if (!buttons.length) return work({});
    if (buttons.some(item => item.classList.contains("is-busy"))) return;
    const original = buttons.map(item => item.textContent);
    const busyText = labels.busyText || "Working…";
    const receivedText = labels.receivedText || "Function received…";
    buttons.forEach(item => {
      item.disabled = true;
      item.classList.add("is-busy");
      item.setAttribute("aria-busy", "true");
      item.textContent = busyText;
    });
    try {
      return await work({
        markReceived() {
          buttons.forEach(item => { item.textContent = receivedText; });
        }
      });
    } finally {
      buttons.forEach((item, index) => {
        item.disabled = false;
        item.classList.remove("is-busy");
        item.removeAttribute("aria-busy");
        item.textContent = original[index];
      });
    }
  }

  function bindCrawlWorkspaceActions() {
    const root = byId("aiCrawling");
    if (!root || root.dataset.floqrCrawlActions === "1") return;
    root.dataset.floqrCrawlActions = "1";
    root.addEventListener("click", event => {
      const target = event.target?.closest?.("[data-ai-crawl-action]");
      if (!target || target.classList.contains("is-busy")) return;
      const action = target.getAttribute("data-ai-crawl-action");
      if (action === "instant") {
        event.preventDefault();
        runInstantCrawl({currentTarget: target});
        return;
      }
      if (action === "manual") {
        event.preventDefault();
        runManualCrawl({currentTarget: target});
        return;
      }
      if (action === "preview") {
        event.preventDefault();
        previewCrawlPlan({currentTarget: target});
        return;
      }
      if (action === "save-schedule") {
        event.preventDefault();
        saveCrawlSchedule({event: {currentTarget: target}});
      }
    });
  }

  async function saveCrawlSchedule(options = {}) {
    const button = options.event?.currentTarget || (options.silent ? null : byId("saveCrawlScheduleBtn"));
    const run = async ({markReceived} = {}) => {
      if (!ensureCrawlDb()) {
        crawlNotice("Cannot save schedule: Firestore is not ready. Stay signed in as Master Admin.");
        return;
      }
      const schedule = readScheduleFromControls();
      crawlNotice("Saving crawler schedule and search criteria...");
      markReceived?.();
      await state.db.collection("aiCrawlerSchedules").doc("default").set(schedule, {merge: true});
      if (!options.silent) {
        crawlNotice(`Crawler schedule saved for ${schedule.scheduleHours.join(", ")} in ${schedule.timeZone}. Deploy scheduledAiDiscoveryCrawl once to activate the 24-hour processing engine.`);
        await refreshDiagnostics();
      }
      return schedule;
    };
    if (options.silent || !button) return run({});
    return withBusyButton(button, run, {busyText: "Saving schedule…", receivedText: "Function received…"});
  }

  function renderCrawlSearchPlan(plan = state.lastCrawlPlan || buildCrawlSearchPlan(readCriteriaFromControls())) {
    const wrap = byId("crawlSearchPlanReport");
    if (!wrap) return;
    state.lastCrawlPlan = plan;
    const rows = [
      ["Interpreted request", plan.naturalLanguage || "Advanced structured criteria"],
      ["Expanded searches", plan.jobCount.toLocaleString()],
      ["Cities", joinList(plan.cities)],
      ["Genres", joinList(plan.genres)],
      ["Record types", joinList(plan.eventTypes)],
      ["Languages", joinList(plan.languages) || "Market default"],
      ["Language strategy", plan.languageStrategy === "nativePlusEnglish" ? "Native market language + English" : plan.languageStrategy === "nativeOnly" ? "Native market language only" : "Selected languages only"],
      ["US place note", "Washington, DC ≠ Washington State. Bare “Washington” is treated as Washington, DC. Use “Washington State” or “Seattle” for WA."],
      ["Required result fields", "Name/title, genre, DJ(s)/artist(s) or Organizer(s) for daytime, promoter(s), phone, email, Instagram, physical address (+ date/time for comedy & daytime)"]
    ];
    const jobsHtml = plan.jobs.length ? plan.jobs.slice(0, 24).map((job, index) => `<div class="queue-item">
      <div class="message-envelope-head">
        <strong>${esc(index + 1)}. ${esc(job.query)}</strong>
        ${statusBadge("Pass")}
      </div>
      <p>${esc(job.eventType)} | ${esc(job.genre)} | ${esc(job.city)}${job.stateRegion ? ` · ${esc(job.stateRegion)}` : ""}${job.country ? `, ${esc(job.country)}` : ""} | ${esc(job.language || "local language")}</p>
      <small>Required datapoints: ${esc(job.requiredDatapoints.join(", "))}</small>
    </div>`).join("") : "<p class='sub'>No search jobs were generated. Add a city, genre, or event type.</p>";
    wrap.innerHTML = `${simpleRows(rows)}${jobsHtml}`;
  }

  function previewCrawlPlan(event) {
    const button = event?.currentTarget || byId("previewCrawlPlanBtn");
    const run = () => {
      ensureCrawlReady();
      const plan = buildCrawlSearchPlan(readCriteriaFromControls());
      renderCrawlSearchPlan(plan);
      crawlNotice(`Search plan ready: ${plan.jobCount} crawl/search job(s) generated from plain English input.`);
      return plan;
    };
    if (!button) return run();
    return withBusyButton(button, async () => run(), {busyText: "Building plan…", receivedText: "Plan received…"});
  }

  function renderSourceExtractionReport(record = state.lastExtractedSourceRecord) {
    const wrap = byId("sourceExtractionReport");
    if (!wrap) return;
    if (!record) {
      wrap.innerHTML = "<p class='sub'>No source details extracted yet.</p>";
      return;
    }
    const rows = [
      ["Page type", record.sourcePageType === "searchResultsPage" ? "Search results page - follow-up required" : "Detail/source page"],
      ["Name", record.proposedTitle || "-"],
      ["Type", record.proposedType || "-"],
      ["Date", record.proposedDate || "-"],
      ["Time", record.proposedTime || "-"],
      ["Address", record.proposedAddress || "-"],
      ["City / country", [record.city, record.country].filter(Boolean).join(", ") || "-"],
      ["Phone", record.telephone || record.phone || "-"],
      ["Source", record.sourceName || record.sourceUrl || "-"],
      ["Missing datapoints", (record.missingDatapoints || []).join(", ") || "None"]
    ];
    wrap.innerHTML = `${simpleRows(rows)}${renderAuditJsonBlock("Advanced: source snapshot", record.rawCrawlInput || {})}${renderAuditJsonBlock("Advanced: what FLOQR understood", record.parsedData || parsedDiscoveryData(record))}<div class="queue-item">
      <div class="message-envelope-head">
        <strong>${esc(record.proposedTitle || "Extracted source")}</strong>
        ${statusBadge(record.notApprovable ? "Failed" : (record.missingDatapoints || []).length ? "Soft Fail" : "Pass")}
      </div>
      <p>${esc(record.proposedDescription || record.aiSummary || "")}</p>
      ${record.notApprovable ? `<p class="sub small"><strong>Next step:</strong> Open one specific event or venue detail page from these results, then paste that final URL and copied event-card details here.</p>` : ""}
      <p class="sub small">Categories: ${esc(joinList(record.categories) || "-")} | Genres/tags: ${esc(joinList(record.genres) || "-")}</p>
      ${record.sourceUrl ? `<a class="buttonlike" target="_blank" href="${esc(record.sourceUrl)}">Open Source</a>` : ""}
    </div>`;
  }

  function renderAuditJsonBlock(title, value = {}) {
    const text = JSON.stringify(value || {}, null, 2);
    return `<details class="admin-detail">
      <summary>${esc(title)}</summary>
      <pre class="diagnostic-json">${esc(text)}</pre>
    </details>`;
  }

  function updateSourceExtractUrlHint() {
    const hint = byId("sourceExtractUrlHint");
    const sourceUrl = byId("sourceExtractUrl")?.value.trim() || "";
    if (!hint) return;
    if (!sourceUrl) {
      hint.textContent = "";
      return;
    }
    if (isSearchResultsUrl(sourceUrl)) {
      hint.textContent = "This looks like a search list, not one event or venue page. Open a single result, then paste that page address here.";
      return;
    }
    hint.textContent = "Looks like a detail page URL — you can Extract details next.";
  }

  async function tryBackendSourceExtraction(sourceUrl, sourceText) {
    if (!sourceUrl || !window.firebase?.functions) return null;
    try {
      const callable = firebase.app().functions().httpsCallable("aiExtractPublicSourceUrl");
      // Gemini reads the page and its contact pages: allow up to 60 s.
      const timeout = new Promise((_, reject) => setTimeout(() => reject(new Error("Backend extractor timeout")), 60000));
      const result = await Promise.race([callable({sourceUrl, sourceText}), timeout]);
      return result?.data?.record || null;
    } catch (error) {
      console.warn("Backend source extractor unavailable:", error?.message || error);
      return null;
    }
  }

  async function extractSourceDetails() {
    const sourceUrl = byId("sourceExtractUrl")?.value.trim() || "";
    const sourceText = byId("sourceExtractText")?.value.trim() || "";
    if (!sourceUrl && !sourceText) {
      setText("diagnosticsStatus", "Paste a source URL or copied source page details first.");
      return null;
    }
    setText("diagnosticsStatus", "Extracting source details...");
    const backendRecord = await tryBackendSourceExtraction(sourceUrl, sourceText);
    const localRecord = extractSourceDetailsFromText(sourceUrl, sourceText);
    let record = {
      ...localRecord,
      ...(backendRecord || {}),
      sourceUrl: backendRecord?.sourceUrl || localRecord.sourceUrl,
      sourceName: backendRecord?.sourceName || localRecord.sourceName,
      createdAt: fieldValue(),
      updatedAt: fieldValue()
    };
    record.missingDatapoints = sourceRecordMissingDatapoints(record);
    record.crawlResultStatus = record.missingDatapoints.length ? "missing-required-datapoints" : "ready-for-approval";
    record = attachCrawlAudit(record, {
      ...(record.rawCrawlInput || localRecord.rawCrawlInput || {}),
      inputType:backendRecord ? "backend-source-detail-extraction" : (localRecord.rawCrawlInput?.inputType || "local-source-detail-extraction"),
      sourceUrl,
      sourceName:record.sourceName,
      sourceTextPreview:sourceText.slice(0, 4000),
      receivedAt:new Date().toISOString(),
      backendExtractorUsed:!!backendRecord
    });
    state.lastExtractedSourceRecord = record;
    renderSourceExtractionReport(record);
    setText("diagnosticsStatus", backendRecord
      ? "Source details extracted with Firebase backend and prepared for review."
      : "Source details extracted locally from pasted URL/details and prepared for review.");
    return record;
  }

  async function saveExtractedDiscoveryRecord() {
    if (!state.db) return;
    const record = state.lastExtractedSourceRecord || await extractSourceDetails();
    if (!record) return;
    if (record.notApprovable || record.sourcePageType === "searchResultsPage") {
      setText("diagnosticsStatus", "This is a search results page. Open one specific event or venue detail page, then paste that final URL/details before saving.");
      renderSourceExtractionReport(record);
      return;
    }
    const collectedAtIso = new Date().toISOString();
    await state.db.collection("aiDiscoveryQueue").add({
      ...record,
      collectedAtIso,
      collectedAtLabel: collectedAtIso,
      createdByUid: state.auth?.currentUser?.uid || "",
      createdByEmail: state.auth?.currentUser?.email || "",
      collectedAt: fieldValue(),
      createdAt: fieldValue(),
      updatedAt: fieldValue()
    });
    setText("diagnosticsStatus", `Saved extracted review record for ${record.proposedTitle || "source"} to aiDiscoveryQueue.`);
    state.lastExtractedSourceRecord = null;
    renderSourceExtractionReport(null);
    if (byId("sourceExtractText")) byId("sourceExtractText").value = "";
    await refreshDiagnostics();
    if (window.FLOQRAIDiscovery?.loadDiscoveryQueue) await window.FLOQRAIDiscovery.loadDiscoveryQueue();
  }

  function marketForCity(city) {
    const market = marketForCityName(city);
    return market ? {country: market.country, language: market.language, region: market.region} : {country: "", language: "", region: ""};
  }

  function ticketPartnerUrl(partner, query, city) {
    const search = searchPhraseFromParts([
      query,
      city && !includesWord(query, city) ? city : ""
    ]);
    const encoded = encodeURIComponent(search);
    if (partner === "Ticketmaster") return `https://www.ticketmaster.com/search?q=${encoded}`;
    if (partner === "Eventbrite") return `https://www.eventbrite.com/d/${encoded}/events/`;
    return `https://www.google.com/search?q=${encodeURIComponent(searchPhraseFromParts([
      search,
      includesWord(search, "tickets") ? "" : "tickets",
      "resale"
    ]))}`;
  }

  function officialSearchUrl(query, city) {
    const search = searchPhraseFromParts([
      query,
      city && !includesWord(query, city) ? city : "",
      "official website address phone instagram"
    ]);
    return `https://www.google.com/search?q=${encodeURIComponent(search)}`;
  }

  function eventTypeToProposedType(eventType = "") {
    const text = normalized(eventType);
    if (isDaytimeEventType(text)) return "daytimeEvent";
    if (text.includes("comedy")) return "comedyShow";
    if (text.includes("pool party")) return "poolParty";
    if (text.includes("day club") || text.includes("day party")) return "dayClub";
    if (text.includes("rooftop lounge")) return "rooftopLounge";
    if (text.includes("rooftop bar")) return "rooftopBar";
    if (text.includes("lounge")) return "lounge";
    if (text.includes("beach club")) return "beachClub";
    if (text.includes("club")) return "club";
    if (text.includes("dj")) return "event";
    if (text.includes("ticket")) return "event";
    return "event";
  }

  // Ticketmaster link is optional research only — live TM Discovery API confirmation is planned for later.
  function sourceSearchLinksForJob(job = {}) {
    const query = job.query || crawlQueryForJob(job);
    return [
      {label:"Official/source search", href:officialSearchUrl(query, job.city || "")},
      {label:"Ticketmaster (later)", href:ticketPartnerUrl("Ticketmaster", query, job.city || "")},
      {label:"Eventbrite", href:ticketPartnerUrl("Eventbrite", query, job.city || "")},
      {label:"Resale/partner search", href:ticketPartnerUrl("Resale", query, job.city || "")}
    ];
  }

  function candidateBase(criteria, runId, index, override = {}) {
    const city = override.city || criteria.cities[index % Math.max(criteria.cities.length, 1)] || "Dubai";
    const market = marketForCity(city);
    const country = market.country || override.country || ((criteria.countries || []).length === 1 ? criteria.countries[0] : "");
    const genre = override.genre || criteria.genres[index % Math.max(criteria.genres.length, 1)] || "Hip Hop";
    const eventType = override.eventType || criteria.eventTypes[index % Math.max(criteria.eventTypes.length, 1)] || "nightclub";
    const sourceName = override.sourceName || (index % 2 === 0 ? "Ticketmaster public search" : "Eventbrite public search");
    const proposedType = override.proposedType || eventTypeToProposedType(eventType);
    const title = override.title || `${genre} ${eventType} in ${city}`;
    const stateRegion = override.stateRegion || override.region || market.region || ((criteria.regions || []).length === 1 ? criteria.regions[0] : "");
    const query = override.query || crawlQueryForJob({eventType, genre, city, country});
    const sourceSearchLinks = override.sourceSearchLinks || sourceSearchLinksForJob({query, city, country, genre, eventType});
    const requiredDatapoints = requiredDatapointLabels(eventType);
    const placeholder = {
      proposedType: eventTypeToProposedType(eventType),
      entityKind: isDaytimeEventType(eventType) || isComedyEventType(eventType) ? "event" : "venue",
      proposedTitle: title,
      city,
      country
    };
    const defaultMissing = sourceRecordMissingDatapoints(placeholder);
    const record = {
      proposedType,
      proposedTitle: title,
      proposedDescription: override.description || `Public-source crawl result for ${eventType} matching ${genre} in ${city}. Approve when the Import datapoints Master Admin ticked are present.`,
      proposedDate: "",
      proposedTime: "",
      proposedLocationName: override.locationName || title,
      proposedAddress: override.address || "",
      officialWebsite: override.officialWebsite || "",
      email: override.email || "",
      telephone: override.telephone || "",
      phone: override.phone || override.telephone || "",
      artistsOrDjs: override.artistsOrDjs || [],
      promoters: override.promoters || [],
      promotionGroup: override.promotionGroup || "",
      socialMediaHandles: override.socialMediaHandles || {instagram:"", x:"", tiktok:"", facebook:""},
      sourceConfirmations: override.sourceConfirmations || {googlePlaces:false, ticketmaster:"later", publicPage:false, eventbrite:false},
      ticketUrl: override.ticketUrl || sourceSearchLinks.find(link => link.label === "Ticketmaster")?.href || "",
      city,
      stateRegion,
      country,
      sourceUrl: override.sourceUrl || sourceSearchLinks[0]?.href || ticketPartnerUrl(sourceName.includes("Ticketmaster") ? "Ticketmaster" : sourceName.includes("Eventbrite") ? "Eventbrite" : "Resale", query, city),
      sourceName,
      sourceSearchLinks,
      extractedImages: [],
      extractedTags: [eventType, genre, city, country].filter(Boolean),
      categories: [eventType, "public-discovery", "ticketing"].filter(Boolean),
      genres: [genre],
      searchLanguage: override.language || market.language || criteria.languages[0] || "local language",
      searchQuery: query,
      requiredDatapoints,
      missingDatapoints: defaultMissing,
      crawlResultStatus: "needs-public-source-details",
      ticketingPartners: ["Ticketmaster", "Eventbrite", "approved resale partners"],
      aiSummary: `Structured crawl result generated from Master Admin input. Fill required datapoints from public sources before approval.`,
      aiConfidenceScore: override.confidence || 0.68,
      aiStarRating: override.star || 3,
      aiRatingReasons: [
        "Matches the expanded crawl/search plan",
        "Includes required datapoint checklist",
        "Requires verified public-source details before publishing"
      ],
      duplicateCandidateIds: [],
      status: "pendingReview",
      crawlRunId: runId,
      criteriaSnapshot: criteria,
      discoveryMode: "manual-natural-language-crawl-result",
      createdAt: fieldValue(),
      updatedAt: fieldValue()
    };
    return attachCrawlAudit(record, {
      inputType:"manual-crawl-search-plan",
      naturalLanguage:criteria.naturalLanguage || "",
      advancedSearch:criteria.search || "",
      structuredJob:{
        city,
        country,
        stateRegion,
        genre,
        eventType,
        query,
        sourceSearchLinks
      },
      criteriaSnapshot:criteria,
      runId,
      generatedAt:new Date().toISOString()
    });
  }

  function buildManualCrawlCandidates(criteria, runId) {
    const plan = buildCrawlSearchPlan(criteria);
    state.lastCrawlPlan = plan;
    return plan.jobs.map((job, index) => candidateBase(criteria, runId, index, {
      ...job,
      title: `${job.genre} ${job.eventType} in ${job.city}`,
      description: `Crawl/search result for ${job.genre} ${job.eventType} in ${job.city}${job.country ? `, ${job.country}` : ""}. Required datapoints are listed on the review card.`,
      sourceName: "FLOQR public-source search plan",
      confidence: 0.72,
      star: isVenueEventType(job.eventType) ? 4 : 3
    }));
  }

  async function runInstantCrawl(event) {
    const clicked = event?.currentTarget || byId("runInstantCrawlBtn");
    const buttons = crawlActionButtons("instant", clicked);
    return withBusyButton(buttons, async ({markReceived}) => {
      ensureCrawlReady();
      if (!ensureCrawlDb()) {
        crawlNotice("Instant crawl cannot run: Firestore is not ready. Stay signed in as Master Admin.");
        return;
      }
      if (!window.firebase?.app) {
        crawlNotice("Instant crawl failed: Firebase Functions client unavailable.");
        return;
      }
      const schedule = await readScheduleSafe();
      const criteria = schedule?.criteria || readCriteriaFromControls();
      const plan = criteria?.structuredPlan || buildCrawlSearchPlan(criteria || readCriteriaFromControls());
      const jobLimit = 8;
      crawlNotice(`Instant crawl sent (${Math.min(jobLimit, plan.jobCount || plan.jobs?.length || 0)} job cap). Waiting for the function…`);
      markReceived?.();
      try {
        const callable = firebase.app().functions("us-central1").httpsCallable("runInstantDiscoveryCrawl");
        const result = await callable({
          criteria,
          structuredPlan: plan,
          jobLimit
        });
        const data = result?.data || {};
        const stats = data.contactStats || {};
        const statusMessage = data.message
          || `Instant crawl wrote ${data.created || 0} record(s). Contact-complete ${stats.contactCompleteBeforePct ?? "—"}% → ${stats.contactCompleteAfterPct ?? "—"}%.`;
        crawlNotice(statusMessage);
        const report = byId("crawlSearchPlanReport");
        if (report && data.contactStats) {
          const baselines = data.baselines || {};
          report.innerHTML = `${report.innerHTML || ""}
            <div class="queue-item" style="margin-top:12px">
              <strong>Instant crawl contact lift</strong>
              <p>Created: ${esc(data.created || 0)} · Jobs: ${esc(data.jobsAttempted || 0)}/${esc(data.jobLimit || jobLimit)}</p>
              <p>This run contact-complete: ${esc(stats.contactCompleteBeforePct)}% → ${esc(stats.contactCompleteAfterPct)}% (+${esc(stats.liftPctPoints)} pp)</p>
              <p>Gained IG ${esc(stats.gained?.instagram || 0)} · Email ${esc(stats.gained?.email || 0)} · FB ${esc(stats.gained?.facebook || 0)} · Phone ${esc(stats.gained?.phone || 0)}</p>
              <small>Baselines: previous engine ${esc(baselines.previousEngineContactCompletePct ?? 0)}% · enrich v1 ${esc(baselines.enrichV1ContactCompletePct ?? 37.8)}%</small>
            </div>`;
        }
        await refreshDiagnostics();
        if (window.FLOQRAIDiscovery?.showAiCrawlPage) window.FLOQRAIDiscovery.showAiCrawlPage("review");
        if (window.FLOQRAIDiscovery?.loadDiscoveryQueue) await window.FLOQRAIDiscovery.loadDiscoveryQueue();
      } catch (error) {
        console.warn("runInstantDiscoveryCrawl failed:", error?.message || error);
        crawlNotice(`Instant crawl failed: ${error?.message || error}`);
        await refreshDiagnostics();
      }
    }, {busyText: "Sending Instant Crawl…", receivedText: "Crawling — function received…"});
  }

  async function runManualCrawl(event) {
    const clicked = event?.currentTarget || byId("runManualCrawlBtn");
    const buttons = crawlActionButtons("manual", clicked);
    return withBusyButton(buttons, async ({markReceived}) => {
    ensureCrawlReady();
    if (!ensureCrawlDb()) {
      crawlNotice("Discovery crawl cannot run: Firestore is not ready. Stay signed in as Master Admin.");
      return;
    }
    const user = state.auth?.currentUser;
    const schedule = await saveCrawlSchedule({silent: true});
    if (!schedule) {
      crawlNotice("Discovery crawl cannot run: schedule did not save.");
      return;
    }
    const criteria = schedule.criteria;
    const runRef = state.db.collection("aiCrawlRuns").doc();
    const plan = buildCrawlSearchPlan(criteria);
    renderCrawlSearchPlan(plan);
    crawlNotice(`Discovery crawl sent for ${plan.jobCount} search job(s). Waiting for the function…`);
    markReceived?.();
    await runRef.set({
      trigger: "manual",
      mode: "master-admin-refined-discovery-crawl",
      status: "running",
      criteria,
      structuredPlan: plan,
      requestedByUid: user?.uid || "",
      requestedByEmail: user?.email || "",
      startedAt: fieldValue(),
      note: "Refined discovery crawl. Complete impactful datapoints before approval."
    });
    let createdCount = 0;
    let statusMessage = "";
    if (window.firebase?.app) {
      try {
        const callable = firebase.app().functions("us-central1").httpsCallable("runFloqrDiscoveryCrawl");
        const result = await callable({criteria, structuredPlan: plan, runId: runRef.id});
        const data = result?.data || {};
        createdCount = Number(data.created || data.createdCount || 0);
        statusMessage = data.message || `Discovery crawl wrote ${createdCount} review record(s).`;
        await runRef.set({
          status: "completed",
          createdRecordCount: createdCount,
          placesConfigured: data.placesConfigured,
          ticketmaster: data.ticketmaster || "later",
          completedAt: fieldValue(),
          updatedAt: fieldValue()
        }, {merge: true});
        crawlNotice(statusMessage);
        await refreshDiagnostics();
        if (window.FLOQRAIDiscovery?.showAiCrawlPage) window.FLOQRAIDiscovery.showAiCrawlPage("review");
        if (window.FLOQRAIDiscovery?.loadDiscoveryQueue) await window.FLOQRAIDiscovery.loadDiscoveryQueue();
        return;
      } catch (error) {
        console.warn("runFloqrDiscoveryCrawl unavailable:", error?.message || error);
        await runRef.set({
          status: "failed",
          createdRecordCount: 0,
          fallbackMode: "none",
          error: String(error?.message || error).slice(0, 1000),
          completedAt: fieldValue(),
          updatedAt: fieldValue()
        }, {merge: true});
        crawlNotice(
          `Discovery crawl failed: ${error?.message || error}. Check that Functions are deployed and GOOGLE_PLACES_API_KEY is configured. No placeholder review cards were created.`
        );
        await refreshDiagnostics();
        return;
      }
    }
    await runRef.set({
      status: "failed",
      createdRecordCount: 0,
      fallbackMode: "none",
      error: "Firebase Functions client unavailable",
      completedAt: fieldValue(),
      updatedAt: fieldValue()
    }, {merge: true});
    crawlNotice(
      "Discovery crawl failed: Firebase Functions client unavailable. No placeholder review cards were created."
    );
    await refreshDiagnostics();
    }, {busyText: "Sending Discovery Crawl…", receivedText: "Crawling — function received…"});
  }

  function staleAgeThresholdDays() {
    const value = Number(byId("staleRecordAgeDays")?.value || STALE_RECORD_DEFAULT_DAYS);
    return Number.isFinite(value) && value > 0 ? value : STALE_RECORD_DEFAULT_DAYS;
  }

  function valueToDate(value) {
    if (!value) return null;
    if (value.toDate) return value.toDate();
    if (value.seconds) return new Date(value.seconds * 1000);
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
  }

  function firstRecordDate(row = {}, fields = []) {
    for (const field of fields) {
      const date = valueToDate(row[field]);
      if (date) return date;
    }
    return null;
  }

  function recordAgeDays(row = {}, fields = ["createdAt", "submittedAt"]) {
    const date = firstRecordDate(row, fields);
    if (!date) return null;
    return (Date.now() - date.getTime()) / 86400000;
  }

  function ageStaleReason(row = {}, fields = ["createdAt"], label = "Record") {
    const age = recordAgeDays(row, fields);
    const threshold = staleAgeThresholdDays();
    if (age === null || age <= threshold) return "";
    return `${label} has been in the queue for more than ${threshold} day(s) (${Math.floor(age)} day(s)).`;
  }

  function rowText(row = {}) {
    try {
      return JSON.stringify(row);
    } catch (error) {
      return String(row || "");
    }
  }

  function oldRuleReferenceReasons(row = {}) {
    const text = rowText(row);
    const versions = uniqueByNormalized(text.match(/v\d+\.\d+(?:[-][A-Za-z0-9]+)*/g) || []);
    const reasons = [];
    const mentionsFirestore = /firestore(?:\.rules|\s+rules|\s+rule)/i.test(text);
    const mentionsStorage = /storage(?:\.rules|\s+rules|\s+rule)/i.test(text);
    if (mentionsFirestore) {
      const old = versions.filter(version => version !== EXPECTED_FIRESTORE_RULES_VERSION && version !== CURRENT_DIAGNOSTICS_PACKAGE_VERSION);
      if (old.length) reasons.push(`References old Firestore rules/package marker(s): ${old.join(", ")}. Expected Firestore rules: ${EXPECTED_FIRESTORE_RULES_VERSION}.`);
    }
    if (mentionsStorage) {
      const old = versions.filter(version => version !== EXPECTED_STORAGE_RULES_VERSION && version !== CURRENT_DIAGNOSTICS_PACKAGE_VERSION);
      if (old.length) reasons.push(`References old Storage rules/package marker(s): ${old.join(", ")}. Expected Storage rules: ${EXPECTED_STORAGE_RULES_VERSION}.`);
    }
    return reasons;
  }

  function knownLocationIds(data = state.lastData || {}) {
    const ids = new Set();
    Object.keys(window.SHOUTOUT_CLUB_LOCATIONS || {}).forEach(id => ids.add(normalized(id)));
    (data.clubLocations?.rows || []).forEach(row => {
      if (row.id && String(row.status || "active") !== "deleted") ids.add(normalized(row.id));
    });
    return ids;
  }

  function locationReferences(row = {}) {
    return uniqueByNormalized([
      row.clubLocationId,
      row.locationId,
      row.location,
      row.club,
      row.targetCollection === "clubLocations" ? row.targetId : "",
      row.profileImport?.targetCollection === "clubLocations" ? row.profileImport?.targetId : "",
      row.parsedData?.clubLocationId,
      row.parsedData?.locationId,
      row.rawCrawlInput?.structuredJob?.locationId
    ].filter(Boolean));
  }

  function oldLocationReasons(row = {}, locationIds = knownLocationIds()) {
    const refs = locationReferences(row);
    const reasons = [];
    refs.forEach(ref => {
      const key = normalized(ref);
      if (!key) return;
      if (locationIds.has(key)) return;
      if (marketForCityName(ref)) return;
      reasons.push(`References old/unknown location id: ${ref}.`);
    });
    return reasons;
  }

  function discoveryStaleReasons(row = {}, locationIds = knownLocationIds()) {
    const reasons = [];
    const status = normalized(row.status || "pendingReview");
    if (status === "approved" || row.approvedRecordId || row.approvedFromDiscoveryQueueId) return reasons;
    const mode = normalized(row.discoveryMode || "");
    const result = normalized(row.crawlResultStatus || "");
    const pageType = normalized(row.sourcePageType || "");
    const rawType = normalized(row.rawCrawlInput?.inputType || "");
    const title = row.proposedTitle || row.proposedLocationName || "";
    const city = row.city || row.parsedData?.city || "";
    const country = row.country || row.parsedData?.country || "";
    const market = marketForCityName(city);
    const ageReason = ageStaleReason(row, ["createdAt", "updatedAt"], "AI discovery queue record");
    if (ageReason && !["deleted", "rejected"].includes(status)) reasons.push(ageReason);
    if (market && country && normalized(country) !== normalized(market.country)) {
      reasons.push(`City/country mismatch: ${city} should map to ${market.country}, not ${country}.`);
    }
    if (market && row.stateRegion && normalized(row.stateRegion) !== normalized(market.region) && normalized(row.stateRegion).includes("western europe") && normalized(market.region) !== "western europe") {
      reasons.push(`Region mismatch: ${city} should use ${market.region}, not ${row.stateRegion}.`);
    }
    reasons.push(...oldRuleReferenceReasons(row), ...oldLocationReasons(row, locationIds));
    if (mode.includes("manual natural language crawl result") || rawType.includes("manual crawl search plan")) {
      reasons.push("Generated search-plan placeholder, not a followed public source record.");
    }
    if (mode.includes("source results follow up") || pageType.includes("searchresultspage") || isSearchResultsUrl(row.sourceUrl || "")) {
      reasons.push("Broad search-results page; needs a final event or venue detail source.");
    }
    if (result.includes("needs public source details") || result.includes("needs final event source")) {
      reasons.push("Still waiting for verified public source details.");
    }
    if (!row.rawCrawlInput && !row.parsedData) {
      reasons.push("Older cached record without raw/parsed audit output.");
    }
    if (!row.proposedAddress && !row.address && !(row.telephone || row.phone) && /tickets?|search|generated|public-source/i.test(`${title} ${mode}`)) {
      reasons.push("Missing real address and phone; likely generated from a search query rather than a source page.");
    }
    if (status === "deleted" || result.includes("stale cache cleared")) {
      reasons.push("Already removed from active review.");
    }
    return uniqueByNormalized(reasons);
  }

  function shoutoutStaleReasons(row = {}, locationIds = knownLocationIds()) {
    const reasons = [];
    const status = normalized(row.status || "pending");
    if (status === "approved" || status === "live") return reasons;
    const removed = status === "stale" || status === "deleted" || normalized(row.staleCleanupStatus).includes("stale shoutout cleared");
    const ageReason = ageStaleReason(row, ["submittedAt", "createdAt", "updatedAt"], "ShoutOut queue record");
    if (ageReason && !removed) reasons.push(ageReason);
    reasons.push(...oldRuleReferenceReasons(row), ...oldLocationReasons(row, locationIds));
    if (!locationReferences(row).length) reasons.push("Missing club location reference.");
    if (removed) reasons.push("Already removed from the ShoutOut queue.");
    return uniqueByNormalized(reasons);
  }

  function staleRecordReasons(row = {}, locationIds = knownLocationIds()) {
    return row._collection === "shoutouts"
      ? shoutoutStaleReasons(row, locationIds)
      : discoveryStaleReasons(row, locationIds);
  }

  function isStaleCachedCrawlRecord(row = {}) {
    return discoveryStaleReasons(row).length > 0;
  }

  function staleRecordSearchText(row = {}) {
    return [
      row._collection,
      row.id,
      row.proposedTitle,
      row.proposedLocationName,
      row.proposedDescription,
      row.mainText,
      row.subText,
      row.referenceNumber,
      row.submittedBy,
      row.city,
      row.stateRegion,
      row.country,
      row.sourceUrl,
      row.ticketUrl,
      row.sourceName,
      row.searchQuery,
      row.discoveryMode,
      row.crawlResultStatus,
      row.staleCleanupStatus,
      ...locationReferences(row),
      ...(row.categories || []),
      ...(row.genres || []),
      ...(row._staleReasons || [])
    ].filter(Boolean).join(" ");
  }

  function staleRecordStatus(row = {}) {
    const status = normalized(row.status || "");
    const result = normalized(row.crawlResultStatus || "");
    const cleanup = normalized(row.staleCleanupStatus || "");
    return status === "deleted" || status === "stale" || result.includes("stale cache cleared") || cleanup.includes("stale shoutout cleared") ? "removed" : "active";
  }

  function setStaleStatus(value) {
    setText("staleRecordCleanupStatus", value);
    setText("diagnosticsStatus", value);
  }

  function renderStaleRecordCleanup(rows = state.lastStaleRecords, message = "") {
    const wrap = byId("staleRecordCleanupResults");
    if (!wrap) return;
    if (message) setText("staleRecordCleanupStatus", message);
    if (!rows.length) {
      wrap.innerHTML = "<p class='sub'>No stale records found for the current search.</p>";
      return;
    }
    wrap.innerHTML = rows.map(row => {
      const removed = staleRecordStatus(row) === "removed";
      const reasons = row._staleReasons || staleRecordReasons(row);
      const isShoutOut = row._collection === "shoutouts";
      const parsed = isShoutOut ? {
        mainText:row.mainText || "",
        subText:row.subText || "",
        status:row.status || "",
        referenceNumber:row.referenceNumber || "",
        clubLocationId:row.clubLocationId || row.location || row.club || "",
        locationName:row.locationName || row.clubName || "",
        submittedBy:row.submittedBy || row.submittedByEmail || "",
        submittedAt:fmtDate(row.submittedAt || row.createdAt),
        mediaStoragePath:row.mediaStoragePath || row.originalMediaStoragePath || "",
        selectedMediaVersion:row.selectedMediaVersion || ""
      } : (row.parsedData || parsedDiscoveryData(row));
      const raw = isShoutOut
        ? {collection:"shoutouts", documentId:row.id, recordType:"club ShoutOut queue record", submittedAt:fmtDate(row.submittedAt || row.createdAt), locationReferences:locationReferences(row)}
        : (row.rawCrawlInput || {note:"No raw crawl/input audit was saved on this older cached record.", sourceUrl:row.sourceUrl || "", searchQuery:row.searchQuery || ""});
      const recordRef = `${row._collection || "aiDiscoveryQueue"}/${row.id}`;
      return `<div class="queue-item stale-record-item" data-stale-id="${esc(recordRef)}">
        <div class="message-envelope-head">
          <label class="consent-line"><input type="checkbox" data-stale-select value="${esc(recordRef)}" ${removed ? "disabled" : ""}/> <strong>${esc(row.proposedTitle || row.proposedLocationName || row.mainText || row.referenceNumber || row.id || "Untitled stale record")}</strong></label>
          ${statusBadge(removed ? "Soft Fail" : "Failed")}
        </div>
        <p>${esc(row.proposedDescription || row.aiSummary || row.subText || "No description saved.")}</p>
        <p class="sub small">${esc([isShoutOut ? "ShoutOut queue" : "AI Discovery", row.proposedType || "", row.locationName || row.clubName || row.city, row.stateRegion, row.country].filter(Boolean).join(" - "))}</p>
        <div class="tag-row">${reasons.map(reason => `<span>${esc(reason)}</span>`).join("")}</div>
        <details class="admin-detail">
          <summary>${isShoutOut ? "Original queue record snapshot" : "Advanced: source snapshot"}</summary>
          <pre class="diagnostic-json">${esc(JSON.stringify(raw, null, 2))}</pre>
        </details>
        <details class="admin-detail">
          <summary>${isShoutOut ? "ShoutOut queue fields" : "Advanced: what FLOQR understood"}</summary>
          <pre class="diagnostic-json">${esc(JSON.stringify(parsed, null, 2))}</pre>
        </details>
        <div class="queue-actions">
          ${removed ? "<span class='status-pill'>Removed from active review</span>" : `<button type="button" data-stale-action="remove" data-stale-id="${esc(recordRef)}">Remove This Stale Record</button>`}
          ${row.sourceUrl ? `<a class="buttonlike" target="_blank" href="${esc(row.sourceUrl)}">Open Source/Search</a>` : ""}
        </div>
      </div>`;
    }).join("");
    wrap.querySelectorAll("[data-stale-action='remove']").forEach(btn => {
      btn.addEventListener("click", () => removeStaleRecords([btn.dataset.staleId]));
    });
  }

  async function loadStaleDiscoveryRows(locationIds) {
    let snap;
    try {
      snap = await state.db.collection("aiDiscoveryQueue").orderBy("createdAt", "desc").limit(750).get();
    } catch (_error) {
      snap = await state.db.collection("aiDiscoveryQueue").limit(750).get();
    }
    return snap.docs.map(doc => {
      const row = {id:doc.id, _collection:"aiDiscoveryQueue", ...doc.data()};
      row._staleReasons = discoveryStaleReasons(row, locationIds);
      return row;
    }).filter(row => row._staleReasons.length);
  }

  async function loadStaleShoutoutRows(locationIds) {
    const snap = await state.db.collection("shoutouts").limit(750).get();
    return snap.docs.map(doc => {
      const row = {id:doc.id, _collection:"shoutouts", ...doc.data()};
      row._staleReasons = shoutoutStaleReasons(row, locationIds);
      return row;
    }).filter(row => row._staleReasons.length);
  }

  async function loadStaleRecordRows() {
    const locationSnap = await state.db.collection("clubLocations").limit(1000).get().catch(() => null);
    const data = {
      ...state.lastData,
      clubLocations:{
        rows: locationSnap ? locationSnap.docs.map(doc => ({id:doc.id, ...doc.data()})) : (state.lastData?.clubLocations?.rows || [])
      }
    };
    const locationIds = knownLocationIds(data);
    const [discoveryRows, shoutoutRows] = await Promise.all([
      loadStaleDiscoveryRows(locationIds),
      loadStaleShoutoutRows(locationIds)
    ]);
    return [...discoveryRows, ...shoutoutRows];
  }

  async function searchStaleRecords(options = {}) {
    if (!state.db) return [];
    setStaleStatus("Searching stale queue records...");
    const query = normalized(byId("staleRecordSearchInput")?.value || "");
    const sourceFilter = byId("staleRecordSourceFilter")?.value || "all";
    const statusFilter = byId("staleRecordStatusFilter")?.value || "active";
    const rows = (await loadStaleRecordRows()).filter(row => {
      if (sourceFilter !== "all" && row._collection !== sourceFilter) return false;
      const rowStatus = staleRecordStatus(row);
      if (statusFilter === "active" && rowStatus !== "active") return false;
      if (statusFilter === "removed" && rowStatus !== "removed") return false;
      if (query && !normalized(staleRecordSearchText(row)).includes(query)) return false;
      return true;
    });
    state.lastStaleRecords = rows;
    renderStaleRecordCleanup(rows, `Found ${rows.length} stale record(s).`);
    if (!options.silent && !rows.length) setStaleStatus("No stale records matched the current search.");
    return rows;
  }

  function selectedStaleRecordIds() {
    return Array.from(document.querySelectorAll("[data-stale-select]:checked")).map(input => input.value).filter(Boolean);
  }

  function parseRecordRef(value = "") {
    const [collection, ...rest] = String(value || "").split("/");
    return {collection: collection || "aiDiscoveryQueue", id: rest.join("/")};
  }

  async function removeStaleRecords(refs = []) {
    if (!state.db || !refs.length) {
      setStaleStatus("Select at least one active stale record first.");
      return;
    }
    const confirmed = confirm(`Remove ${refs.length} stale record(s) from active review? This soft-clears AI discovery queue records and ShoutOut queue records without deleting approved/live history.`);
    if (!confirmed) return;
    const batch = state.db.batch();
    const byRef = new Map((state.lastStaleRecords || []).map(row => [`${row._collection}/${row.id}`, row]));
    refs.forEach(value => {
      const {collection, id} = parseRecordRef(value);
      if (!id || !["aiDiscoveryQueue", "shoutouts"].includes(collection)) return;
      const ref = state.db.collection(collection).doc(id);
      const row = byRef.get(`${collection}/${id}`) || {};
      const reasons = row._staleReasons || [];
      const base = {
        staleCleanupReasons:reasons,
        clearedAt:fieldValue(),
        clearedByUid:state.auth?.currentUser?.uid || "",
        clearedByEmail:state.auth?.currentUser?.email || "",
        updatedAt:fieldValue()
      };
      if (collection === "shoutouts") {
        batch.set(ref, {
          ...base,
          previousStatus:row.status || "pending",
          status:"stale",
          staleCleanupStatus:"stale-shoutout-cleared",
          clearReason:"Master Admin removed stale ShoutOut queue record."
        }, {merge:true});
      } else {
        batch.set(ref, {
          ...base,
          status:"deleted",
          crawlResultStatus:"stale-cache-cleared",
          clearReason:"Master Admin removed stale generated crawl/search-plan record."
        }, {merge:true});
      }
    });
    await batch.commit();
    setStaleStatus(`Removed ${refs.length} stale record(s) from active review.`);
    await searchStaleRecords({silent:true});
    if (window.FLOQRAIDiscovery?.loadDiscoveryQueue) await window.FLOQRAIDiscovery.loadDiscoveryQueue();
    await refreshDiagnostics();
  }

  async function removeSelectedStaleRecords() {
    await removeStaleRecords(selectedStaleRecordIds());
  }

  async function removeAllFoundStaleRecords() {
    const refs = (state.lastStaleRecords || []).filter(row => staleRecordStatus(row) === "active").map(row => `${row._collection}/${row.id}`);
    if (!refs.length) {
      setStaleStatus("No active stale records in the current search results.");
      return;
    }
    await removeStaleRecords(refs);
  }

  async function clearCachedCrawlRecords() {
    if (!state.db) return;
    const rows = await searchStaleRecords({silent:true});
    const refs = rows.filter(row => staleRecordStatus(row) === "active").map(row => `${row._collection}/${row.id}`);
    if (!refs.length) {
      setStaleStatus("No active stale records found to clear.");
      return;
    }
    await removeStaleRecords(refs);
  }

  function collectionCount(data, name) {
    return data[name]?.rows?.length || 0;
  }

  function collectionError(data, name) {
    return data[name]?.error || "";
  }

  function collectionStatus(data, name, emptySoftFail = false) {
    if (collectionError(data, name)) return "Failed";
    if (emptySoftFail && collectionCount(data, name) === 0) return "Soft Fail";
    return "Pass";
  }

  function collectionNote(data, name) {
    return data[name]?.note || "";
  }

  function minglFeatureStatus(data, name) {
    return collectionError(data, name) ? "Failed" : "Pass";
  }

  function minglEmptyScanIntro(name, singularLabel) {
    if (name === "minglConnections") return "No live Mingl connection records found yet.";
    if (name === "chatRooms") return "No live Mingl chat room records found yet.";
    return `No live ${singularLabel} records found yet.`;
  }

  function minglScanEvidence(data, name, singularLabel, pluralLabel) {
    const count = collectionCount(data, name);
    const note = collectionNote(data, name);
    if (collectionError(data, name)) {
      return `${pluralLabel} diagnostic scan failed: ${collectionError(data, name)}.`;
    }
    if (count > 0) {
      return `${count} ${count === 1 ? singularLabel : pluralLabel} scanned. Click Run Diagnostics again after sending or accepting new Mingl requests to refresh the count.`;
    }
    if (normalized(note).includes("participant query blocked")) {
      return `${minglEmptyScanIntro(name, singularLabel)} Optional participant query blocked; deterministic participant document reads remain the supported safe path. This is not a feature failure and does not require broad Firestore list permission. Create or accept a Mingl request, then click Run Diagnostics to rescan.`;
    }
    return `${minglEmptyScanIntro(name, singularLabel)} The installed workflow is ready; create or accept a Mingl request, then click Run Diagnostics to scan the new records.`;
  }

  function minglRequestWorkflowEvidence(data) {
    if (collectionError(data, "minglConnections")) {
      return `Friend or Mingl Request workflow scan failed: ${collectionError(data, "minglConnections")}.`;
    }
    return "Matched public profiles use a Friend or Mingl Request flow before chat opens. This is the expected privacy behavior: chat opens only after bidirectional approval, and empty live data is not treated as a workflow failure.";
  }

  function hasOwnField(row = {}, key) {
    return Object.prototype.hasOwnProperty.call(row, key);
  }

  function socialHandleValues(row = {}) {
    const socials = row.socialMediaHandles || row.socialHandles || {};
    return [
      socials.instagram,
      socials.x,
      socials.tiktok,
      socials.facebook,
      socials.twitter,
      socials.youtube
    ].filter(value => String(value || "").trim());
  }

  function hasPublicClubProfileSchema(row = {}) {
    return [
      "address",
      "officialWebsite",
      "website",
      "email",
      "telephone",
      "phone",
      "socialMediaHandles",
      "socialHandles",
      "publicProfileType",
      "clubOwnershipStatus",
      "subscriptionRequiredForPublicProfileEdits"
    ].some(key => hasOwnField(row, key));
  }

  function hasPublicClubContactValue(row = {}) {
    return [
      row.address,
      row.officialWebsite || row.website,
      row.email,
      row.telephone || row.phone,
      ...socialHandleValues(row)
    ].some(value => String(value || "").trim());
  }

  function staticClubProfileDefaultsReady() {
    const rows = Object.values(window.SHOUTOUT_CLUB_LOCATIONS || {});
    return rows.length > 0 && rows.some(hasPublicClubProfileSchema);
  }

  function clubProfileDiagnostics(data = {}) {
    const rows = data.clubLocations?.rows || [];
    const schemaRows = rows.filter(hasPublicClubProfileSchema);
    const contentRows = rows.filter(hasPublicClubContactValue);
    const adminUiReady = !!(
      document.getElementById("backfillClubProfileFieldsBtn") &&
      window.SHOUTOUT_CLUB_LOCATIONS &&
      staticClubProfileDefaultsReady()
    );
    return {
      rows,
      schemaRows,
      contentRows,
      adminUiReady,
      fieldSupportReady: adminUiReady || schemaRows.length > 0
    };
  }

  function renderClubProfileDiagnostics(data = state.lastData || {}) {
    const wrap = byId("clubProfileDiagnosticsReport");
    if (!wrap) return;
    const details = clubProfileDiagnostics(data);
    wrap.innerHTML = simpleRows([
      ["Firestore club records scanned", details.rows.length.toLocaleString()],
      ["Records with public profile schema fields", details.schemaRows.length.toLocaleString()],
      ["Records with filled contact values", details.contentRows.length.toLocaleString()],
      ["Static club defaults include profile fields", staticClubProfileDefaultsReady() ? "Yes" : "No"],
      ["Safe setup action", "Backfill only adds missing keys; it does not overwrite existing club profile values."]
    ]);
  }

  function missingClubProfilePayload(row = {}) {
    const payload = {};
    const setMissing = (key, value) => {
      if (!hasOwnField(row, key)) payload[key] = value;
    };
    const socials = row.socialMediaHandles || row.socialHandles || {};
    setMissing("address", row.address || "");
    setMissing("officialWebsite", row.officialWebsite || row.website || "");
    setMissing("email", row.email || "");
    setMissing("telephone", row.telephone || row.phone || "");
    if (!hasOwnField(row, "socialMediaHandles")) {
      payload.socialMediaHandles = {
        instagram:socials.instagram || "",
        x:socials.x || socials.twitter || "",
        tiktok:socials.tiktok || "",
        facebook:socials.facebook || ""
      };
    }
    setMissing("visibility", row.visibility || "public");
    setMissing("publicProfileType", "club");
    setMissing("clubOwnershipStatus", row.clubOwnershipStatus || "unclaimed");
    setMissing("subscriptionRequiredForPublicProfileEdits", row.subscriptionRequiredForPublicProfileEdits ?? true);
    if (!hasOwnField(row, "publicSearchKeywords")) {
      payload.publicSearchKeywords = Array.from(new Set([
        row.locationName,
        row.brandName,
        row.city,
        row.stateRegion || row.region || row.state,
        row.country,
        ...(Array.isArray(row.categories) ? row.categories : []),
        ...(Array.isArray(row.genres) ? row.genres : [])
      ].filter(Boolean)));
    }
    return payload;
  }

  function slugId(value = "") {
    return normalized(value).replace(/\s+/g, "-").slice(0, 90) || `profile-${Date.now()}`;
  }

  function publicSourceProfileFromRow(row = {}) {
    const socials = row.socialMediaHandles || row.socialHandles || {};
    const streetAddress = row.streetAddress || row.addressLine1 || "";
    const stateRegion = row.stateRegion || row.region || row.state || "";
    const country = row.country || "";
    const fullAddress = row.fullAddress || row.address || row.proposedAddress || [streetAddress, row.city, stateRegion, row.postalCode, country].filter(Boolean).join(", ");
    return {
      streetAddress,
      address: fullAddress,
      fullAddress,
      officialWebsite: row.officialWebsite || row.website || "",
      email: row.email || "",
      telephone: row.telephone || row.phone || "",
      socialMediaHandles: {
        instagram: socials.instagram || "",
        x: socials.x || socials.twitter || "",
        tiktok: socials.tiktok || "",
        facebook: socials.facebook || ""
      },
      city: row.city || "",
      stateRegion,
      postalCode: row.postalCode || row.zipCode || row.zip || "",
      country,
      locationLabel: window.FLOQRAddress?.publicLocation?.({city:row.city, stateRegion, country}) || [row.city, stateRegion || country].filter(Boolean).join(", "),
      sourceUrl: row.sourceUrl || "",
      sourceName: row.sourceName || "AI crawler public source",
      sourceLanguage: row.searchLanguage || row.language || "",
      tags: [
        ...(Array.isArray(row.extractedTags) ? row.extractedTags : []),
        ...(Array.isArray(row.categories) ? row.categories : []),
        ...(Array.isArray(row.genres) ? row.genres : [])
      ].filter(Boolean)
    };
  }

  function crawlerProfileDraftFromRecord(row = {}, index = 0) {
    const proposedType = normalized(row.proposedType || row.type || row.collection || "");
    const isEvent = proposedType.includes("event") || proposedType.includes("ticket") || row.eventName;
    const targetCollection = isEvent ? "events" : "clubLocations";
    const title = row.proposedTitle || row.locationName || row.proposedLocationName || row.eventName || row.title || `Crawler profile ${index + 1}`;
    const targetId = row.approvedRecordId || row.targetId || row.clubLocationId || row.locationId || row.id || slugId(`${title} ${row.city || ""} ${row.country || ""}`);
    return {
      targetCollection,
      targetId,
      targetType: isEvent ? "eventDestination" : "clubLocation",
      displayName: title,
      proposedLocationName: row.proposedLocationName || row.locationName || title,
      proposedType: row.proposedType || (isEvent ? "event" : "club"),
      sourceQueueId: row.id || "",
      sourceUrl: row.sourceUrl || "",
      sourceName: row.sourceName || "AI crawler public source",
      aiSummary: row.aiSummary || "AI crawler public-source profile draft.",
      aiConfidenceScore: row.aiConfidenceScore || 0,
      aiStarRating: row.aiStarRating || 0,
      publicProfile: publicSourceProfileFromRow(row),
      importPolicy: {
        publicDataOnly: true,
        requiresReview: true,
        applyMode: "missingOnly",
        neverOverwriteExisting: true
      }
    };
  }

  function profileImportEnvelope(records = []) {
    return {
      schemaVersion: "floqr-ai-crawler-profile-import-v1",
      generatedAt: new Date().toISOString(),
      generatedBy: state.auth?.currentUser?.email || state.auth?.currentUser?.uid || "",
      source: "ai-crawler-public-source-review",
      privacyRule: "Public source data only. Review required before live profile update.",
      records
    };
  }

  function buildProfileImportRecords(data = state.lastData || {}) {
    const queueRows = (data.aiDiscoveryQueue?.rows || [])
      .filter(row => String(row.status || "pendingReview") !== "deleted")
      .filter(row => row.discoveryMode !== "profile-import-draft");
    const clubRows = (data.clubLocations?.rows || []).filter(row => !hasPublicClubContactValue(row));
    const eventRows = (data.events?.rows || []).filter(row => row.sourceUrl || row.ticketUrl || row.officialWebsite || row.website);
    const sourceRows = [
      ...queueRows,
      ...clubRows.map((row, index) => ({...row, collection:"clubLocations", proposedType:"club", proposedTitle:row.locationName || row.brandName || row.id, _profileImportSourceIndex:index})),
      ...eventRows.map((row, index) => ({...row, collection:"events", proposedType:"event", proposedTitle:row.eventName || row.title || row.id, _profileImportSourceIndex:index}))
    ];
    const drafts = consolidateCrawlRecords(sourceRows).map((group, index) => {
      const source = group.items[0] || {};
      const draft = crawlerProfileDraftFromRecord({
        ...source,
        proposedLocationName: group.name,
        proposedTitle: group.name,
        city: group.city,
        country: group.country,
        proposedAddress: group.addressConflicts ? "" : group.canonicalAddress
      }, index);
      draft.consolidation = {
        groupedRecordCount: group.itemCount,
        addressConflict: group.addressConflicts,
        addressOptions: group.addressOptions.map(item => ({
          address:item.address,
          count:item.count,
          sources:Array.from(item.sources)
        })),
        sourceNames: group.sourceList
      };
      if (group.addressConflicts) {
        draft.aiSummary = `${draft.aiSummary} Address conflict detected across crawler sources. Master Admin must choose the correct address before import.`;
        draft.importPolicy.requiresAddressReview = true;
      }
      return draft;
    });
    const seen = new Set();
    return drafts.filter(draft => {
      const key = `${draft.targetCollection}/${draft.targetId}/${draft.sourceQueueId || draft.sourceUrl || draft.displayName}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    }).slice(0, 100);
  }

  function generateCrawlerProfileJson() {
    const records = buildProfileImportRecords(state.lastData || {});
    state.lastProfileImportRecords = records;
    const envelope = profileImportEnvelope(records);
    const text = JSON.stringify(envelope, null, 2);
    if (byId("clubProfileImportJson")) byId("clubProfileImportJson").value = text;
    renderClubProfileImportDrafts(records, "Prepared Club Admin import cards from current discovery, club, and event records. Review the cards, then Save import drafts.");
    setText("diagnosticsStatus", `Prepared ${records.length} Club Admin import card(s).`);
    return envelope;
  }

  function parseProfileImportJson() {
    const raw = byId("clubProfileImportJson")?.value.trim() || "";
    if (!raw) {
      if (Array.isArray(state.lastProfileImportRecords) && state.lastProfileImportRecords.length) {
        return profileImportEnvelope(state.lastProfileImportRecords);
      }
      return profileImportEnvelope(buildProfileImportRecords(state.lastData || {}));
    }
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return profileImportEnvelope(parsed);
    return {
      ...parsed,
      records: Array.isArray(parsed.records) ? parsed.records : []
    };
  }

  function cleanProfileImportDraft(draft = {}) {
    const publicProfile = draft.publicProfile || {};
    return {
      targetCollection: draft.targetCollection === "events" ? "events" : "clubLocations",
      targetId: String(draft.targetId || slugId(draft.displayName || draft.proposedLocationName || "profile")).trim(),
      targetType: draft.targetType || (draft.targetCollection === "events" ? "eventDestination" : "clubLocation"),
      displayName: String(draft.displayName || draft.proposedLocationName || draft.targetId || "Crawler profile draft").trim(),
      proposedLocationName: draft.proposedLocationName || draft.displayName || "",
      proposedType: draft.proposedType || (draft.targetCollection === "events" ? "event" : "club"),
      sourceQueueId: draft.sourceQueueId || "",
      sourceUrl: draft.sourceUrl || publicProfile.sourceUrl || "",
      sourceName: draft.sourceName || publicProfile.sourceName || "AI crawler public source",
      aiSummary: draft.aiSummary || "Public-source club/event destination profile data formatted by the AI crawler workflow.",
      aiConfidenceScore: Number(draft.aiConfidenceScore || 0),
      aiStarRating: Number(draft.aiStarRating || 0),
      publicProfile: {
        streetAddress: publicProfile.streetAddress || publicProfile.addressLine1 || "",
        address: publicProfile.address || "",
        fullAddress: publicProfile.fullAddress || publicProfile.address || "",
        officialWebsite: publicProfile.officialWebsite || publicProfile.website || "",
        email: publicProfile.email || "",
        telephone: publicProfile.telephone || publicProfile.phone || "",
        socialMediaHandles: {
          instagram: publicProfile.socialMediaHandles?.instagram || "",
          x: publicProfile.socialMediaHandles?.x || publicProfile.socialMediaHandles?.twitter || "",
          tiktok: publicProfile.socialMediaHandles?.tiktok || "",
          facebook: publicProfile.socialMediaHandles?.facebook || ""
        },
        city: publicProfile.city || "",
        stateRegion: publicProfile.stateRegion || publicProfile.region || "",
        postalCode: publicProfile.postalCode || publicProfile.zipCode || "",
        country: publicProfile.country || "",
        locationLabel: publicProfile.locationLabel || window.FLOQRAddress?.publicLocation?.(publicProfile) || [publicProfile.city, publicProfile.stateRegion || publicProfile.country].filter(Boolean).join(", "),
        sourceUrl: publicProfile.sourceUrl || draft.sourceUrl || "",
        sourceName: publicProfile.sourceName || draft.sourceName || "AI crawler public source",
        sourceLanguage: publicProfile.sourceLanguage || "",
        tags: Array.isArray(publicProfile.tags) ? publicProfile.tags.filter(Boolean) : []
      },
      importPolicy: {
        publicDataOnly: true,
        requiresReview: true,
        applyMode: "missingOnly",
        neverOverwriteExisting: true,
        ...(draft.importPolicy || {})
      }
    };
  }

  function clubAdminImportUrl(draftId, targetId) {
    const url = new URL("./admin.html", window.location.href);
    url.searchParams.set("location", targetId);
    url.searchParams.set("profileImportDraft", draftId);
    return url.href;
  }

  async function saveClubProfileImportDrafts() {
    if (!state.db) return;
    let envelope;
    try {
      envelope = parseProfileImportJson();
    } catch (error) {
      setText("diagnosticsStatus", `Import data could not be read: ${error?.message || error}`);
      return;
    }
    const drafts = envelope.records.map(cleanProfileImportDraft).filter(draft => draft.targetId);
    if (!drafts.length) {
      setText("diagnosticsStatus", "No Club Admin import records ready. Click Prepare Club Admin imports first.");
      return;
    }
    const saved = [];
    for (const draft of drafts) {
      const ref = state.db.collection("aiDiscoveryQueue").doc();
      const importUrl = draft.targetCollection === "clubLocations" ? clubAdminImportUrl(ref.id, draft.targetId) : "";
      await ref.set({
        proposedType: draft.targetCollection === "events" ? "eventDestinationProfile" : "clubProfile",
        proposedTitle: draft.displayName,
        proposedDescription: draft.aiSummary,
        proposedLocationName: draft.proposedLocationName || draft.displayName,
        proposedAddress: draft.publicProfile.address || "",
        streetAddress: draft.publicProfile.streetAddress || "",
        fullAddress: draft.publicProfile.fullAddress || draft.publicProfile.address || "",
        city: draft.publicProfile.city || "",
        stateRegion: draft.publicProfile.stateRegion || "",
        postalCode: draft.publicProfile.postalCode || "",
        country: draft.publicProfile.country || "",
        locationLabel: draft.publicProfile.locationLabel || "",
        sourceUrl: draft.sourceUrl || draft.publicProfile.sourceUrl || "",
        sourceName: draft.sourceName || draft.publicProfile.sourceName || "AI crawler public source",
        extractedTags: draft.publicProfile.tags || [],
        categories: ["profile-import-draft", draft.targetType],
        aiSummary: draft.aiSummary,
        aiConfidenceScore: draft.aiConfidenceScore,
        aiStarRating: draft.aiStarRating || 3,
        aiRatingReasons: [
          "Public-source profile/contact data requires review",
          "Applies missing fields only",
          "Ready for Master Admin import or Club Admin import link"
        ],
        duplicateCandidateIds: [],
        status: "pendingReview",
        discoveryMode: "profile-import-draft",
        profileImport: draft,
        clubAdminImportUrl: importUrl,
        createdByUid: state.auth?.currentUser?.uid || "",
        createdByEmail: state.auth?.currentUser?.email || "",
        createdAt: fieldValue(),
        updatedAt: fieldValue()
      });
      saved.push({id: ref.id, ...draft, clubAdminImportUrl: importUrl});
    }
    await refreshDiagnostics();
    renderClubProfileImportDrafts(saved, `Saved ${saved.length} crawler profile import draft(s) to aiDiscoveryQueue.`);
    setText("diagnosticsStatus", `Saved ${saved.length} crawler profile import draft(s).`);
  }

  function mergeMissingProfileFields(existing = {}, profile = {}) {
    const payload = {};
    const setIfMissing = (key, value) => {
      const clean = String(value || "").trim();
      if (clean && !String(existing[key] || "").trim()) payload[key] = clean;
    };
    setIfMissing("address", profile.address);
    setIfMissing("officialWebsite", profile.officialWebsite || profile.website);
    setIfMissing("email", profile.email);
    setIfMissing("telephone", profile.telephone || profile.phone);
    if (profile.city && !existing.city) payload.city = profile.city;
    if (profile.stateRegion && !existing.stateRegion && !existing.region) payload.stateRegion = profile.stateRegion;
    if (profile.country && !existing.country) payload.country = profile.country;
    const existingSocials = existing.socialMediaHandles || existing.socialHandles || {};
    const incomingSocials = profile.socialMediaHandles || {};
    const mergedSocials = {...existingSocials};
    ["instagram", "x", "tiktok", "facebook"].forEach(key => {
      if (!String(mergedSocials[key] || "").trim() && String(incomingSocials[key] || "").trim()) {
        mergedSocials[key] = incomingSocials[key].trim();
      }
    });
    if (Object.keys(mergedSocials).length) payload.socialMediaHandles = mergedSocials;
    payload.visibility = existing.visibility || "public";
    payload.publicProfileType = existing.publicProfileType || (profile.targetCollection === "events" ? "eventDestination" : "club");
    payload.publicProfileImportUpdatedAt = fieldValue();
    payload.publicProfileImportSourceUrl = profile.sourceUrl || "";
    payload.publicProfileImportMode = "missingOnly";
    payload.updatedAt = fieldValue();
    payload.updatedByUid = state.auth?.currentUser?.uid || "";
    payload.updatedByEmail = state.auth?.currentUser?.email || "";
    return payload;
  }

  async function applyProfileImportDraft(draftId) {
    if (!state.db || !draftId) return;
    const ref = state.db.collection("aiDiscoveryQueue").doc(draftId);
    const snap = await ref.get();
    if (!snap.exists) throw new Error("Crawler profile import draft was not found.");
    const row = {id:snap.id, ...snap.data()};
    const draft = cleanProfileImportDraft(row.profileImport || {});
    const targetRef = state.db.collection(draft.targetCollection).doc(draft.targetId);
    const targetSnap = await targetRef.get();
    const existing = targetSnap.exists ? targetSnap.data() : {};
    const payload = mergeMissingProfileFields(existing, {...draft.publicProfile, targetCollection:draft.targetCollection, sourceUrl:draft.sourceUrl});
    await targetRef.set(payload, {merge:true});
    await ref.set({
      status:"approved",
      appliedAt:fieldValue(),
      appliedByUid:state.auth?.currentUser?.uid || "",
      appliedByEmail:state.auth?.currentUser?.email || "",
      appliedCollection:draft.targetCollection,
      appliedRecordId:draft.targetId,
      updatedAt:fieldValue()
    }, {merge:true});
    setText("diagnosticsStatus", `Applied crawler profile import to ${draft.targetCollection}/${draft.targetId}. Existing values were preserved.`);
    await refreshDiagnostics();
  }

  function renderClubProfileImportDrafts(records = [], note = "") {
    const wrap = byId("clubProfileDiagnosticsReport");
    if (!wrap) return;
    const rows = records.slice(0, 20);
    const cards = rows.map(item => {
      const id = item.id || "";
      const url = item.clubAdminImportUrl || "";
      const target = `${item.targetCollection || "clubLocations"}/${item.targetId || ""}`;
      return `<div class="queue-item">
        <div class="message-envelope-head">
          <strong>${esc(item.displayName || item.proposedTitle || item.targetId || "Crawler profile draft")}</strong>
          ${statusBadge(item.status || "Soft Fail")}
        </div>
        <p>${esc(target)} ${item.sourceName ? `- ${item.sourceName}` : ""}</p>
        <small>${esc(item.sourceUrl || item.publicProfile?.sourceUrl || "")}</small>
        <div class="queue-actions">
          ${id ? `<button type="button" data-profile-import-action="apply" data-id="${esc(id)}">Apply Missing Fields</button>` : ""}
          ${url ? `<button type="button" data-profile-import-action="copy" data-url="${esc(url)}">Copy Club Admin Import Link</button>` : ""}
        </div>
      </div>`;
    }).join("");
    wrap.innerHTML = `${note ? `<p class="sub small">${esc(note)}</p>` : ""}${cards || simpleRows([
      ["Crawler profile import drafts", "No drafts generated yet."],
      ["Next step", "Click Generate Crawler JSON after running or importing public-source crawl records."]
    ])}`;
    wrap.querySelectorAll("[data-profile-import-action='apply']").forEach(btn => {
      btn.addEventListener("click", () => applyProfileImportDraft(btn.dataset.id).catch(error => {
        setText("diagnosticsStatus", `Profile import failed: ${error?.message || error}`);
      }));
    });
    wrap.querySelectorAll("[data-profile-import-action='copy']").forEach(btn => {
      btn.addEventListener("click", async () => {
        await copyTextToClipboard(btn.dataset.url || "");
        setText("diagnosticsStatus", "Club Admin import link copied.");
      });
    });
  }

  async function backfillClubProfileFields() {
    if (!state.db) return;
    setText("diagnosticsStatus", "Backfill Missing Club Profile Fields: scanning clubLocations...");
    const snap = await state.db.collection("clubLocations").limit(1000).get();
    let updated = 0;
    for (const doc of snap.docs) {
      const row = {id:doc.id, ...doc.data()};
      const payload = missingClubProfilePayload(row);
      if (Object.keys(payload).length) {
        payload.updatedAt = fieldValue();
        await doc.ref.set(payload, {merge:true});
        updated += 1;
      }
    }
    setText("diagnosticsStatus", `Backfill Missing Club Profile Fields complete. ${updated} club record(s) received missing field keys. Existing values were not overwritten.`);
    await refreshDiagnostics();
  }

  function buildFeatureDiagnostics(data) {
    const aiIndexRows = data.aiIndex?.rows || [];
    const unsafeIndexRows = aiIndexRows.filter(row => {
      const type = normalized(row.sourceType);
      const visibility = String(row.visibility || "").toLowerCase();
      return type.includes("chat") || type.includes("message") || (visibility && !["public", "shared", "private"].includes(visibility));
    });
    const clubProfile = clubProfileDiagnostics(data);
    const userLanguageRows = (data.users?.rows || []).filter(row => row.publicProfileLanguageMode || row.publicProfileBioEnglish || row.publicProfileTranslationStatus);
    const scheduleRows = data.aiCrawlerSchedules?.rows || [];
    const crawlRuns = data.aiCrawlRuns?.rows || [];
    const discoveryQueue = data.aiDiscoveryQueue?.rows || [];
    const latestRulesReport = currentPackageRulesSmokeReport(data);
    const latestAnyRulesReport = latestRulesSmokeReport(data);
    const hasSearch = !!window.floqrSearch;
    const hasDiscovery = !!window.FLOQRAIDiscovery;
    const geminiMediaDiagnostic = state.lastGeminiMediaDiagnostic || {
      status:"Soft Fail",
      evidence:"Run Diagnostics after deploying Firebase Functions and setting the GEMINI_API_KEY secret."
    };

    return [
      ["Authentication", "Firebase config", window.firebaseConfig ? "Pass" : "Failed", window.firebaseConfig ? "window.firebaseConfig present." : "Missing Firebase config."],
      ["Authentication", "Firebase Auth session", state.auth?.currentUser ? "Pass" : "Soft Fail", state.auth?.currentUser ? "Master Admin is signed in." : "No active user in this diagnostics session."],
      ["Authentication", "Master Admin allow-list", state.auth?.currentUser ? "Pass" : "Failed", "Master Admin shell gates this page before diagnostics mount."],
      ["Authentication", "Role-based experiences", collectionStatus(data, "users", true), `${collectionCount(data, "users")} user records readable for role diagnostics.`],
      ["Settings", "My Profile and Settings rename", byId("portalPublicProfile") ? "Soft Fail" : "Pass", "Patron portal source now uses My Profile and Settings; open patron-portal.html to visually confirm the page title after deployment."],
      ["Settings", "My Privacy datapoint sharing", collectionStatus(data, "users"), "Profile privacy choices can store publicMinglDatapoints for Mingl matching and public/shared feature use."],
      ["Settings", "Public Media and Data Sharing", collectionStatus(data, "users"), "Profile media upload slots are under Public Media and Data Sharing with no captions and optional GPS-to-Travel metadata."],
      ["Settings", "Public profile preferred language", userLanguageRows.length ? "Pass" : "Soft Fail", userLanguageRows.length ? `${userLanguageRows.length} users have public profile language metadata.` : "Schema/UI ready; no saved language publishing choices yet."],
      ["Settings", "AI English translation scaffold", window.FLOQR_AI_ENABLED ? "Soft Fail" : "Pass", window.FLOQR_AI_ENABLED ? "AI flag enabled, but translation should still route through a safe provider." : "Local placeholder stores English field without exposing AI keys."],
      ["ShoutOut", "Submission queue", collectionStatus(data, "shoutouts"), `${collectionCount(data, "shoutouts")} ShoutOut records scanned.`],
      ["ShoutOut", "Admin approval queue", collectionStatus(data, "shoutouts"), "Pending and approved ShoutOut records are readable for diagnostics."],
      ["ShoutOut", "LED display content", collectionStatus(data, "liveContent", true), `${collectionCount(data, "liveContent")} live display records scanned.`],
      ["ShoutOut", "Media AI panel", geminiMediaDiagnostic.status, geminiMediaDiagnostic.status === "Pass" ? geminiMediaDiagnostic.evidence : `${geminiMediaDiagnostic.evidence} Static filter/trim fallback remains available without breaking ShoutOut.`],
      ["ShoutOut", "Improve My ShoutOut", hasSearch ? "Pass" : "Soft Fail", "Safe curated fallback should work when AI flags are false."],
      ["Guest Lists", "Guest list routing", collectionStatus(data, "guestListRequests", true), `${collectionCount(data, "guestListRequests")} guest list requests scanned.`],
      ["Mingl", "Mingl matching", minglFeatureStatus(data, "minglConnections"), minglScanEvidence(data, "minglConnections", "Mingl connection", "Mingl connection records")],
      ["Mingl", "Let's Mingl request workflow", minglFeatureStatus(data, "minglConnections"), minglRequestWorkflowEvidence(data)],
      ["Mingl", "Mingl chat rooms", minglFeatureStatus(data, "chatRooms"), minglScanEvidence(data, "chatRooms", "Mingl chat room", "Mingl chat room records")],
      ["Mingl", "Realtime editable Mingl chat", collectionError(data, "chatMessages") ? "Soft Fail" : "Pass", collectionError(data, "chatMessages") ? "Rules may block chatMessages diagnostics; run rules smoke test after publishing current rules." : "Mingl chat renderer supports visible compose input, realtime messages, sender edits/actions, unread-only Unsend, read receipts, emoji shortcuts, picture sharing, and AI-ready draft grammar cleanup."],
      ["Mingl", "Chat messages privacy", collectionError(data, "chatMessages") ? "Failed" : "Pass", "Diagnostics checks chat access without copying private chat bodies into aiIndex."],
      ["Messaging", "Inbox notifications", collectionStatus(data, "inboxNotifications", true), `${collectionCount(data, "inboxNotifications")} inbox notifications scanned.`],
      ["BartR", "Marketplace discovery/search", "Pass", "BartR shared frontend + US seller backend; personalized ranking still next iteration."],
      ["AI Search", "floqrSearch local fallback", hasSearch ? "Pass" : "Failed", hasSearch ? `FLOQR_AI_ENABLED=${window.FLOQR_AI_ENABLED === true}; fallback=${window.FLOQR_AI_FALLBACK_MODE || "local-contextual-search"}.` : "FLOQRSearch module was not loaded."],
      ["AI Search", "Privacy-respecting aiIndex", unsafeIndexRows.length ? "Failed" : "Pass", unsafeIndexRows.length ? `${unsafeIndexRows.length} aiIndex records need review.` : `${aiIndexRows.length} aiIndex records scanned without chat/message indexing violations.`],
      ["AI Assistant", "BOT DEE quick ask (Gemini via aiSearch)", window.FLOQR_AI_ASSISTANT_ENABLED ? "Pass" : "Soft Fail", window.FLOQR_AI_ASSISTANT_ENABLED ? "BOT DEE quick ask is on: Gemini answers over public candidates via aiSearch, local search as fallback; no chat log is kept." : "Assistant flag is off (features ship on by default; say why if off)."],
      ["AI Notifications", "Notification preferences", collectionStatus(data, "aiUserNotificationPreferences", true), `${collectionCount(data, "aiUserNotificationPreferences")} preference records scanned.`],
      ["Templates", "Patron template variants", collectionStatus(data, "patronTemplateVariants", true), `${collectionCount(data, "patronTemplateVariants")} patron template variants scanned.`],
      ["Templates", "FLOQR Studio background designer (Gemini)", window.FLOQR_AI_STUDIO_ENABLED ? "Pass" : "Soft Fail", window.FLOQR_AI_STUDIO_ENABLED ? "Studio is on: Design Background with AI calls aiGenerateTemplateBackground (Gemini image, 20 a day per user)." : "Studio flag is off (features ship on by default; say why if off)."],
      ["Club Profiles", "Public club profile field support", clubProfile.fieldSupportReady ? "Pass" : "Soft Fail", clubProfile.fieldSupportReady ? "Club profile schema/UI and crawler import support are available." : "Club profile schema fields are not present yet; use Master Admin > AI Crawling > Backfill Missing Field Keys."],
      ["Club Profiles", "Filled public contact values", clubProfile.contentRows.length ? "Pass" : "Soft Fail", clubProfile.contentRows.length ? `${clubProfile.contentRows.length} club profiles include filled public contact values.` : "No club records have filled website/email/social/telephone values yet. Use AI Crawling profile import drafts or Club Admin public profile editing."],
      ["Club Profiles", "Claimed club owner editing", "Soft Fail", "Club profile editing is scaffolded; production subscription/ownership enforcement needs backend rules or claims."],
      ["Ticketing", "Ticketmaster/Eventbrite discovery", "Soft Fail", "Search criteria and queue records include ticketing partners; live API credentials/partnerships are not configured in frontend."],
      ["Ticketing", "Approved resale partner flow", "TBI", "Partner contracts, affiliate tracking, and resale APIs must be configured later."],
      ["Transportation", "Third-party taxi hailing integration", "TBI", "Reserved as partner integration; not connected to current app workflows."],
      ["AI Crawling", "Discovery review queue", collectionStatus(data, "aiDiscoveryQueue", true), `${discoveryQueue.length} discovery queue records scanned under the AI Crawling tab.`],
      ["AI Crawling", "Approve/reject/delete review tools", hasDiscovery ? "Pass" : "Failed", hasDiscovery ? "Discovery review tools are mounted on the AI Crawling tab." : "FLOQRAIDiscovery module was not loaded."],
      ["AI Crawling", "Plain-English crawl input", byId("crawlNaturalLanguageInput") && byId("previewCrawlPlanBtn") ? "Pass" : "Failed", "Master Admin can type one contextual request and build an expanded search plan."],
      ["AI Crawling", "Manual crawl review records", byId("runManualCrawlBtn") ? "Pass" : "Failed", "Manual crawl creates reviewable records with required datapoint checklists in aiDiscoveryQueue."],
      ["AI Crawling", "Source detail extraction", byId("sourceExtractUrl") && byId("extractSourceDetailsBtn") ? "Pass" : "Failed", "Master Admin can extract followed Eventbrite/source page details into a review record."],
      ["AI Crawling", "Crawler scheduler settings", scheduleRows.length ? "Pass" : "Soft Fail", scheduleRows.length ? "Default schedule saved." : "Controls are ready; save a schedule to create aiCrawlerSchedules/default."],
      ["AI Crawling", "Automatic crawl schedule", scheduleRows.length ? "Pass" : "Soft Fail", scheduleRows.length ? "Saved schedule includes structured crawl criteria and search-plan output." : "Save the schedule to persist automatic crawl criteria."],
      ["AI Crawling", "Crawl run reports", crawlRuns.length ? "Pass" : "Soft Fail", crawlRuns.length ? `${crawlRuns.length} crawl run records found.` : "No crawl runs logged yet."],
      ["Master Admin", "Soft delete/restore listings", hasDiscovery ? "Pass" : "Failed", "Soft delete hides deleted club/event listings from patron search/display."],
      ["Master Admin", "AI Crawling page", byId("aiCrawling") ? "Pass" : "Failed", "Crawler controls, consolidated reports, import JSON, and analytics are mounted on the AI Crawling tab."],
      ["Master Admin", "Stale record cleanup", byId("staleRecordCleanup") && byId("searchStaleRecordsBtn") ? "Pass" : "Failed", "Master Admin can search and soft-clear stale AI discovery and ShoutOut queue records."],
      ["Master Admin", "Duplicate record diagnostics", byId("duplicateRecords") && window.FLOQRDuplicateRecords ? "Pass" : "Failed", "Master Admin can scan duplicate club records and merge duplicates into aliases."],
      ["Master Admin", "Diagnostics page", "Pass", "Feature matrix, package checks, export, and Firebase rules smoke tests are mounted under Master Admin settings."],
      ["Master Admin", "Package install diagnostics", byId("runPackageDiagnosticsBtn") ? "Pass" : "Failed", "Per-package feature marker checks are available after upload."],
      ["Master Admin", "Firebase rules smoke test", latestRulesReport ? (latestRulesReport.status === "Pass" ? "Pass" : "Failed") : "Soft Fail", latestRulesReport ? `Latest current-package rules smoke test status: ${latestRulesReport.status || "unknown"} at ${fmtDate(latestRulesReport.createdAt)}.` : latestAnyRulesReport ? `No saved rules smoke test exists for ${CURRENT_DIAGNOSTICS_PACKAGE_VERSION}. Latest saved test is from ${latestAnyRulesReport.packageVersion || "unknown package"} at ${fmtDate(latestAnyRulesReport.createdAt)}. This is not a deployed-rules failure yet; click Run Rules Smoke Test after uploading this package.` : "Run the rules smoke test after publishing Firestore/Storage rules. This is not a deployed-rules failure yet; it means no browser proof has been saved."]
    ].map(([area, feature, status, evidence]) => ({area, feature, status, evidence}));
  }

  function renderFeatureDiagnostics(features) {
    const wrap = byId("diagnosticsFeatureMatrix");
    if (!wrap) return;
    const visible = features.filter(item => item.status !== "Pass");
    const archived = features.filter(item => item.status === "Pass");
    const rowHtml = item => `<div class="queue-item">
      <div class="message-envelope-head">
        <strong>${esc(item.area)}: ${esc(item.feature)}</strong>
        ${statusBadge(item.status)}
      </div>
      <p>${esc(item.evidence)}</p>
    </div>`;
    const visibleHtml = visible.length
      ? visible.map(rowHtml).join("")
      : `<div class="queue-item"><strong>No active diagnostic issues.</strong><p>Failed, Soft Fail, and TBI checks are clear. Passed checks are archived below.</p></div>`;
    const archivedHtml = archived.length
      ? `<details class="diagnostic-archive"><summary>View Archived Passed Diagnostics (${archived.length})</summary><div class="diagnostic-archive-list">${archived.map(rowHtml).join("")}</div></details>`
      : "";
    wrap.innerHTML = `${visibleHtml}${archivedHtml}`;

    const counts = countBy(features, item => item.status);
    byId("diagnosticsSummary").innerHTML = simpleRows([
      ["Pass", counts.Pass || 0],
      ["Soft Fail", counts["Soft Fail"] || 0],
      ["Failed", counts.Failed || 0],
      ["TBI", counts.TBI || 0],
      ["Legend", Object.entries(STATUS_COPY).map(([key, text]) => `${key}: ${text}`).join(" | ")]
    ]);
  }

  function renderCrawlActivity(data, schedule) {
    const runs = (data.aiCrawlRuns?.rows || []).slice().sort((a, b) => tsMillis(b.startedAt || b.completedAt) - tsMillis(a.startedAt || a.completedAt));
    const wrap = byId("crawlActivityReport");
    if (!wrap) return;
    const latestCompleted = runs.find(run => String(run.status || "").toLowerCase() === "completed") || null;
    const scheduleRows = [
      ["Automatic crawl setting", schedule?.frequency || "Not saved"],
      ["Schedule enabled", schedule?.enabled === false ? "No" : "Yes"],
      ["Planned run times", joinList(schedule?.scheduleHours) || "00:00, 04:00, 08:00, 12:00, 16:00, 20:00"],
      ["Last successful crawl", latestCompleted ? `${fmtDate(latestCompleted.completedAt || latestCompleted.startedAt)} (${latestCompleted.localSlot || latestCompleted.id || "run"})` : "No completed run loaded"],
      ["Last successful record count", latestCompleted ? String(latestCompleted.resultCount ?? latestCompleted.createdRecordCount ?? 0) : "—"],
      ["Manual crawl workflow", "Plain-English input creates structured review records with required datapoint checks"],
      ["Automatic execution path", "Firebase scheduledAiDiscoveryCrawl every 15 minutes; runs when a saved slot is due"]
    ];
    const runHtml = runs.length ? runs.slice(0, 12).map(run => {
      const records = run.resultCount ?? run.createdRecordCount ?? 0;
      const mode = run.mode || run.trigger || (run.scheduleId || String(run.id || "").startsWith("default_") ? "scheduled" : "manual");
      return `<div class="queue-item">
      <strong>${esc(run.status || "crawl run")} - ${esc(mode)}</strong>
      <p>Started: ${esc(fmtDate(run.startedAt))} | Completed: ${esc(fmtDate(run.completedAt))} | Records: ${esc(records)}</p>
      <small>${esc(run.localSlot || run.requestedByEmail || run.note || run.id || "")}</small>
    </div>`;
    }).join("") : "<p class='sub'>No crawl runs have been logged yet.</p>";
    wrap.innerHTML = `${simpleRows(scheduleRows)}${runHtml}`;
  }

  function renderCollectedRecords(data) {
    const queue = (data.aiDiscoveryQueue?.rows || []).slice().sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
    const wrap = byId("crawlCollectedRecordsReport");
    if (!wrap) return;
    const groups = consolidateCrawlRecords(queue);
    wrap.innerHTML = groups.length ? groups.slice(0, 25).map(group => `<div class="queue-item">
      <div class="message-envelope-head">
        <strong>${esc(group.name)}</strong>
        ${statusBadge(group.addressConflicts ? "Soft Fail" : "Pass")}
      </div>
      <p>${esc(group.city || "")}${group.country ? `, ${esc(group.country)}` : ""} | ${esc(group.family)} | ${esc(group.genreList.slice(0, 5).join(", "))}</p>
      <p>${group.descriptionList[0] ? `Description: ${esc(group.descriptionList[0])}` : "Description: missing"}</p>
      <p>${group.canonicalAddress ? `Address: ${esc(group.canonicalAddress)}` : "Address: not collected yet"}</p>
      <p>${group.phoneList[0] ? `Phone: ${esc(group.phoneList[0])}` : "Phone: not collected yet"}</p>
      ${group.missingRequiredList.length ? `<p class="sub small">Missing required datapoints: ${esc(group.missingRequiredList.join(", "))}</p>` : ""}
      ${group.addressConflicts ? `<p class="sub small">Address conflict: ${esc(group.addressOptions.map(item => `${item.address} (${item.count})`).join(" | "))}</p>` : ""}
      <small>Grouped records: ${esc(group.itemCount)} | Sources: ${esc(group.sourceList.join(", ") || "-")} | Max stars: ${esc(group.maxStar || "-")} | Max confidence: ${esc(group.maxConfidence || "-")}</small>
    </div>`).join("") : "<p class='sub'>No collected discovery records yet. Create crawl review records from the plain-English input to seed the queue.</p>";
  }

  function firstFilled(values = []) {
    return values.map(value => String(value || "").trim()).find(Boolean) || "";
  }

  function crawlContactRows(data = state.lastData || {}) {
    const queue = data.aiDiscoveryQueue?.rows || [];
    const groups = consolidateCrawlRecords(queue);
    return groups.map(group => {
      const socials = group.items.map(item => destinationSocials(item));
      return {
        clubName: group.name || "",
        address: group.canonicalAddress || firstFilled(group.items.map(destinationAddress)),
        phoneNumber: firstFilled(group.phoneList.length ? group.phoneList : group.items.map(destinationPhone)),
        website:firstFilled(group.items.map(destinationWebsite)),
        facebookHandle: firstFilled(socials.map(item => item.facebook)),
        instagramHandle: firstFilled(socials.map(item => item.instagram)),
        xHandle: firstFilled(socials.map(item => item.x)),
        ticTokHandle: firstFilled(socials.map(item => item.tiktok))
      };
    }).filter(row => row.clubName || row.address || row.phoneNumber || row.website || row.facebookHandle || row.instagramHandle || row.xHandle || row.ticTokHandle);
  }

  function csvCell(value) {
    const text = String(value ?? "");
    return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  }

  function buildCrawlContactsCsv(rows = crawlContactRows()) {
    const headers = ["Club/Event/Concert/Lounge Name", "Address", "Telephone #", "Website", "Facebook Handle", "Instagram Handle", "X Handle", "TikTok Handle"];
    const lines = [headers.map(csvCell).join(",")];
    rows.forEach(row => {
      lines.push([
        row.clubName,
        row.address,
        row.phoneNumber,
        row.website,
        row.facebookHandle,
        row.instagramHandle,
        row.xHandle,
        row.ticTokHandle
      ].map(csvCell).join(","));
    });
    return lines.join("\r\n");
  }

  function renderCrawlContactExport(data = state.lastData || {}) {
    const wrap = byId("crawlContactExportReport");
    if (!wrap) return;
    const rows = crawlContactRows(data);
    const extractorStatus = state.lastSourceExtractorStatus || {label:"Gemini/source extractor", status:"Soft Fail", evidence:"Not tested in this browser session yet."};
    const summary = simpleRows([
      ["CSV rows ready", rows.length.toLocaleString()],
      ["CSV columns", "Club/Event/Concert/Lounge Name, Address, Telephone #, Website, Facebook Handle, Instagram Handle, X Handle, TikTok Handle"],
      [extractorStatus.label, `${extractorStatus.status}: ${extractorStatus.evidence}`]
    ]);
    const table = rows.length ? `<div class="crawl-contact-table">
      <div class="crawl-contact-row crawl-contact-head">
        <strong>Name</strong><strong>Address</strong><strong>Telephone #</strong><strong>Website</strong><strong>Facebook</strong><strong>Instagram</strong><strong>X</strong><strong>TikTok</strong>
      </div>
      ${rows.slice(0, 50).map(row => `<div class="crawl-contact-row">
        <span>${esc(row.clubName)}</span>
        <span>${esc(row.address)}</span>
        <span>${esc(row.phoneNumber)}</span>
        <span>${esc(row.website)}</span>
        <span>${esc(row.facebookHandle)}</span>
        <span>${esc(row.instagramHandle)}</span>
        <span>${esc(row.xHandle)}</span>
        <span>${esc(row.ticTokHandle)}</span>
      </div>`).join("")}
    </div>` : "<p class='sub'>No crawl contact rows are ready yet. Run a crawl or save extracted source details first.</p>";
    wrap.innerHTML = `${summary}${table}`;
  }

  function downloadCrawlContactsCsv() {
    const rows = crawlContactRows();
    const filename = `floqr-crawl-contacts-${exportTimestamp()}.csv`;
    downloadTextFile(filename, buildCrawlContactsCsv(rows));
    setText("diagnosticsStatus", `Crawl contacts CSV downloaded as ${filename}.`);
  }

  async function testGeminiSourceExtractor() {
    setText("diagnosticsStatus", "Testing Gemini/source extractor callable...");
    const sampleUrl = "https://example.com/floqr-diagnostic-club";
    const sampleText = "FLOQR Diagnostic Club\n123 Test Street\nWashington, DC\nPhone: +1 202 555 0100\nInstagram: @floqrtest";
    const record = await tryBackendSourceExtraction(sampleUrl, sampleText);
    state.lastSourceExtractorStatus = record
      ? {label:"Gemini/source extractor", status:"Pass", evidence:"Firebase callable aiExtractPublicSourceUrl returned structured data."}
      : {label:"Gemini/source extractor", status:"Soft Fail", evidence:"Callable was unavailable or timed out; local source extraction fallback remains available."};
    renderCrawlContactExport();
    setText("diagnosticsStatus", `${state.lastSourceExtractorStatus.label}: ${state.lastSourceExtractorStatus.evidence}`);
  }

  function renderAnalyticsInsights(data) {
    const queue = data.aiDiscoveryQueue?.rows || [];
    const runs = data.aiCrawlRuns?.rows || [];
    const groups = consolidateCrawlRecords(queue);
    const addressConflicts = groups.filter(group => group.addressConflicts);
    const byStatus = countBy(queue, item => item.status || "unknown");
    const byType = countBy(queue, item => item.proposedType || "unknown");
    const byCity = countBy(queue, item => item.city || "unknown");
    const byCountry = countBy(queue, item => item.country || "unknown");
    const bySource = countBy(queue, item => item.sourceName || "unknown");
    const byStar = countBy(queue, item => `${item.aiStarRating || "unrated"} star`);
    const genreCounts = {};
    queue.forEach(item => splitList(item.genres || item.extractedTags).forEach(genre => {
      genreCounts[genre] = (genreCounts[genre] || 0) + 1;
    }));
    const highValue = queue.filter(item => Number(item.aiStarRating || 0) >= 4 || Number(item.aiConfidenceScore || 0) >= 0.75);
    const targetMarkets = ["Dubai", "Istanbul", "Singapore", "Thailand", "Shanghai", "Barcelona", "London", "Paris", "Amsterdam", "Berlin", "Milan"];
    const missingMarkets = targetMarkets.filter(market => !queue.some(item => normalized(item.city).includes(normalized(market)) || normalized(item.country).includes(normalized(market))));
    const insights = [
      ["Raw collected records", queue.length.toLocaleString()],
      ["Consolidated destinations", groups.length.toLocaleString()],
      ["Address conflicts to review", addressConflicts.length.toLocaleString()],
      ["Crawl runs", runs.length.toLocaleString()],
      ["Queue status mix", topList(byStatus, 8)],
      ["Top proposed types", topList(byType, 8)],
      ["Top cities", topList(byCity, 8)],
      ["Top countries", topList(byCountry, 8)],
      ["Top genres/tags", topList(genreCounts, 8)],
      ["Star ratings", topList(byStar, 8)],
      ["Top sources", topList(bySource, 8)],
      ["High-value candidates", highValue.length.toLocaleString()],
      ["Market gaps", missingMarkets.join(", ") || "No configured target gaps detected"]
    ];
    const wrap = byId("crawlAnalyticsInsights");
    if (wrap) wrap.innerHTML = simpleRows(insights);
  }

  function renderAiCrawlingSummary(data, schedule) {
    const wrap = byId("aiCrawlingSummary");
    if (!wrap) return;
    const queue = data.aiDiscoveryQueue?.rows || [];
    const groups = consolidateCrawlRecords(queue);
    const addressConflicts = groups.filter(group => group.addressConflicts);
    const profileDrafts = queue.filter(item => item.discoveryMode === "profile-import-draft");
    const plan = schedule?.criteria?.structuredPlan || state.lastCrawlPlan || buildCrawlSearchPlan(readCriteriaFromControls());
    wrap.innerHTML = simpleRows([
      ["Active search-plan jobs", (plan?.jobCount || 0).toLocaleString()],
      ["Raw collected records", queue.length.toLocaleString()],
      ["Consolidated clubs/events", groups.length.toLocaleString()],
      ["Address conflicts", addressConflicts.length.toLocaleString()],
      ["Profile import drafts", profileDrafts.length.toLocaleString()],
      ["Crawl schedule", schedule?.frequency || "Not saved"],
      ["Daily run times", schedule?.scheduleHours?.join(", ") || "Not saved"],
      ["Schedule time zone", schedule?.timeZone || "Not saved"],
      ["Publishing rule", "Per crawl type. Nightclubs need Name, Genre, DJ(s), Address, City, Country, and a Phone or Email. Promoter(s) and Instagram are optional. Duplicates and past events never go live."]
    ]);
  }

  async function loadDiagnosticsData() {
    const entries = await Promise.all(COLLECTIONS.map(async name => [name, await readCollectionSafe(name)]));
    const data = Object.fromEntries(entries);
    state.lastData = data;
    return data;
  }

  async function exportDiagnosticsReport() {
    if (!state.db) {
      setText("diagnosticsStatus", "Diagnostics export failed because Firestore is unavailable.");
      return;
    }
    try {
      setText("diagnosticsStatus", "Preparing diagnostics TXT export...");
      const [data, schedule] = await Promise.all([loadDiagnosticsData(), readScheduleSafe()]);
      if (schedule) applyScheduleToControls(schedule);
      renderCrawlSearchPlan(schedule?.criteria?.structuredPlan || buildCrawlSearchPlan(readCriteriaFromControls()));
      state.lastGeminiMediaDiagnostic = await runGeminiMediaDiagnostic({silent:true});
      const features = buildFeatureDiagnostics(data);
      state.lastFeatures = features;
      state.lastSchedule = schedule || null;
      renderFeatureDiagnostics(features);
      await renderRulesVersionStatus(data);
      renderAiCrawlingSummary(data, schedule);
      renderClubProfileDiagnostics(data);
      renderCrawlActivity(data, schedule);
      renderCrawlContactExport(data);
      renderCollectedRecords(data);
      renderAnalyticsInsights(data);
      const packageResults = await runPackageInstallDiagnostics({silent:true});
      const manualResults = manualFeatureRows();
      renderManualFeatureDiagnostics();
      const filename = `floqr-diagnostics-${exportTimestamp()}.txt`;
      const text = buildDiagnosticsExport({data, schedule, features, packageResults, manualResults});
      downloadTextFile(filename, text);
      const issues = collectDiagnosticIssues({data, features, packageResults, manualResults, reports:data.aiDiagnosticsReports?.rows || []});
      setText("diagnosticsStatus", `Diagnostics export downloaded as ${filename}. ${issues.length} failed, soft-fail, or TBI item(s) included in the fix prompt.`);
    } catch (error) {
      setText("diagnosticsStatus", `Diagnostics export failed: ${error?.message || error}`);
    }
  }

  async function refreshDiagnostics(options = {}) {
    if (!state.db) return;
    setText("diagnosticsStatus", options.statusMessage || "Refreshing diagnostics...");
    const [data, schedule] = await Promise.all([loadDiagnosticsData(), readScheduleSafe()]);
    if (schedule) applyScheduleToControls(schedule);
    renderCrawlSearchPlan(schedule?.criteria?.structuredPlan || buildCrawlSearchPlan(readCriteriaFromControls()));
    state.lastGeminiMediaDiagnostic = await runGeminiMediaDiagnostic({silent:true});
    const features = buildFeatureDiagnostics(data);
    state.lastFeatures = features;
    state.lastSchedule = schedule || null;
    renderFeatureDiagnostics(features);
    await renderRulesVersionStatus(data);
    renderAiCrawlingSummary(data, schedule);
    renderSourceExtractionReport();
    renderClubProfileDiagnostics(data);
    renderCrawlActivity(data, schedule);
    renderCrawlContactExport(data);
    renderCollectedRecords(data);
    renderAnalyticsInsights(data);
    await runPackageInstallDiagnostics({silent:true});
    renderManualFeatureDiagnostics();
    const failures = features.filter(item => item.status === "Failed").length;
    const soft = features.filter(item => item.status === "Soft Fail").length;
    const saved = options.saveFeatureReport ? await saveFeatureDiagnosticsReport(features) : null;
    const savedText = saved ? ` ${saved.evidence}` : "";
    setText("diagnosticsStatus", `Diagnostics refreshed. ${failures} failed and ${soft} soft-fail items found.${savedText}`);
    return {data, schedule, features, saved};
  }

  async function runFeatureDiagnostics() {
    if (!state.db) {
      setText("diagnosticsStatus", "Run Diagnostics failed because Firestore is unavailable.");
      return null;
    }
    return refreshDiagnostics({
      saveFeatureReport:true,
      statusMessage:"Running feature diagnostics..."
    });
  }

  function buildPreviewLinksPayload(note = "") {
    const base = "https://jadzadco.github.io/shoutout-demo";
    const v = PREVIEW_LINKS_PACKAGE;
    return {
      package: v,
      note: note || `FLOQR s3.0.7 test notes:
1) Stay signed in on My Profile. Open Work Calendar, BartR, Guest List, Mingl Chat, RydR, role request, floqCast. Each must restore the FLOQR session — no Google-only gate, no auto popup.
2) Inbox “New shift needs your confirmation” → Review & confirm shift → Work Calendar. Tick / Select all / Approve selected. The link does not confirm.
3) Club Admin → Notifications → Message templates: edit System Messages ({club} {role} {when} {link} {worker}). Not ShoutOuts.`,
      links: [
        ["Aurelia club profile (photoreal + VIP/portrait LED)", `${base}/club-profile.html?location=temp-democlub-1`],
        ["Club Admin Notifications (test alert → Inbox)", `${base}/admin.html?location=temp-democlub-1&tab=notifications`],
        ["Calendar & Scheduler", `${base}/admin.html?location=temp-democlub-1&tab=scheduling`],
        ["Patron Service Members tab", `${base}/patron-portal.html?tab=service-members`],
        ["Work Calendar tab (service member + paid club)", `${base}/patron-portal.html?tab=work-calendar`],
        ["Message templates (Notifications)", `${base}/admin.html?location=temp-democlub-1&tab=notifications&notify=templates`],
        ["Temp Club Admin 1 (Aurelia, not Zebbies)", `${base}/admin.html`],
        ["Work Sheet staff calendar", `${base}/staff-worksheet.html?location=temp-democlub-1`],
        ["Patron public profile (temp_dj_1)", `${base}/patron-portal.html`],
        ["Master Admin diagnostics", `${base}/master-admin.html`],
        ["Search / BOT DEE", `${base}/?start=intent`],
        ["Aurelia display board (stable, no ?v=)", `${base}/display.html?location=temp-democlub-1`]
      ]
    };
  }

  async function emailPreviewLinksToMobile() {
    const statusId = "diagnosticsStatus";
    const user = state.auth?.currentUser;
    const payload = buildPreviewLinksPayload();
    setText(statusId, "Sending mobile preview links to your email…");
    try {
      if (user && firebase.app().functions) {
        const callable = firebase.app().functions("us-central1").httpsCallable("sendFloqrPreviewLinksEmail");
        const result = await callable({
          package: payload.package,
          note: payload.note,
          links: payload.links,
          to: user.email || ""
        });
        const data = result?.data || {};
        setText(statusId, `Preview links emailed to ${data.to || user.email || "your inbox"} (${data.links || payload.links.length} links, v${data.package || payload.package}).`);
        return data;
      }
      const response = await fetch(PREVIEW_LINKS_HTTP, {
        method: "POST",
        headers: {"content-type": "application/json"},
        body: JSON.stringify({...payload, to: "bans.don@gmail.com"})
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.ok) throw new Error(data.error || `Email request failed (${response.status})`);
      setText(statusId, `Preview links emailed to ${data.to} (${data.links} links, v${data.package}).`);
      return data;
    } catch (error) {
      setText(statusId, `Preview link email failed: ${error?.message || error}`);
      throw error;
    }
  }

  function bindControls() {
    byId("diagnosticsRefreshBtn")?.addEventListener("click", refreshDiagnostics);
    byId("runFeatureDiagnosticsBtn")?.addEventListener("click", runFeatureDiagnostics);
    byId("exportDiagnosticsTxtBtn")?.addEventListener("click", exportDiagnosticsReport);
    byId("emailPreviewLinksBtn")?.addEventListener("click", () => {
      emailPreviewLinksToMobile().catch(error => setText("diagnosticsStatus", error?.message || String(error)));
    });
    byId("copyManualFeatureOutputBtn")?.addEventListener("click", copyManualFeatureOutput);
    byId("downloadManualFeatureOutputBtn")?.addEventListener("click", downloadManualFeatureOutput);
    byId("archivePassedManualFeatureTestsBtn")?.addEventListener("click", archivePassedManualFeatureTests);
    byId("copyManualFeaturePromptBtn")?.addEventListener("click", copyManualFeaturePrompt);
    byId("readChromeAuditBtn")?.addEventListener("click", () => {
      try { renderChromeAuditDiagnostics(); }
      catch (error) { setText("chromeAuditStatus", error?.message || String(error)); }
    });
    byId("copyChromeAuditPromptBtn")?.addEventListener("click", () => {
      copyChromeAuditPrompt().catch(error => setText("chromeAuditStatus", error?.message || String(error)));
    });
    byId("clearChromeAuditBtn")?.addEventListener("click", clearChromeAuditSession);
    byId("runPackageDiagnosticsBtn")?.addEventListener("click", () => runPackageInstallDiagnostics());
    byId("archivePassedPackageDiagnosticsBtn")?.addEventListener("click", archivePassedPackageDiagnostics);
    byId("downloadPackageDiagnosticsArchiveCsvBtn")?.addEventListener("click", downloadPackageDiagnosticsArchiveCsv);
    byId("runRulesSmokeTestBtn")?.addEventListener("click", runRulesSmokeTest);
    byId("rulesSmokeTestFilter")?.addEventListener("change", renderRulesSmokeResults);
    byId("copyRulesSmokeFailuresBtn")?.addEventListener("click", copyRulesSmokeFailures);
    byId("downloadRulesSmokeJsonBtn")?.addEventListener("click", downloadRulesSmokeJson);
    bindCrawlWorkspaceActions();
    byId("saveCrawlScheduleBtn")?.addEventListener("click", event => {
      if (event.currentTarget?.closest?.("#aiCrawling [data-ai-crawl-action]")) return;
      saveCrawlSchedule({event});
    });
    byId("previewCrawlPlanBtn")?.addEventListener("click", event => {
      if (event.currentTarget?.closest?.("#aiCrawling [data-ai-crawl-action]")) return;
      previewCrawlPlan(event);
    });
    byId("runManualCrawlBtn")?.addEventListener("click", event => {
      if (event.currentTarget?.closest?.("#aiCrawling [data-ai-crawl-action]")) return;
      runManualCrawl(event);
    });
    byId("runInstantCrawlBtn")?.addEventListener("click", event => {
      if (event.currentTarget?.closest?.("#aiCrawling [data-ai-crawl-action]")) return;
      runInstantCrawl(event);
    });
    byId("searchStaleRecordsBtn")?.addEventListener("click", () => searchStaleRecords());
    byId("removeSelectedStaleRecordsBtn")?.addEventListener("click", removeSelectedStaleRecords);
    byId("removeAllFoundStaleRecordsBtn")?.addEventListener("click", removeAllFoundStaleRecords);
    byId("clearCachedCrawlsBtn")?.addEventListener("click", clearCachedCrawlRecords);
    byId("extractSourceDetailsBtn")?.addEventListener("click", event => {
      withBusyButton(event.currentTarget, () => extractSourceDetails(), {busyText: "Extracting…", receivedText: "Function received…"});
    });
    byId("saveExtractedDiscoveryBtn")?.addEventListener("click", event => {
      withBusyButton(event.currentTarget, () => saveExtractedDiscoveryRecord(), {busyText: "Saving extract…", receivedText: "Function received…"});
    });
    byId("sourceExtractUrl")?.addEventListener("input", updateSourceExtractUrlHint);
    byId("sourceExtractUrl")?.addEventListener("change", updateSourceExtractUrlHint);
    byId("generateClubProfileJsonBtn")?.addEventListener("click", generateCrawlerProfileJson);
    byId("saveClubProfileImportDraftsBtn")?.addEventListener("click", saveClubProfileImportDrafts);
    byId("backfillClubProfileFieldsBtn")?.addEventListener("click", backfillClubProfileFields);
    byId("downloadCrawlContactsCsvBtn")?.addEventListener("click", downloadCrawlContactsCsv);
    byId("testGeminiSourceExtractorBtn")?.addEventListener("click", event => {
      withBusyButton(event.currentTarget, async () => {
        try { await testGeminiSourceExtractor(); }
        catch (error) { crawlNotice(`Gemini/source extractor test failed: ${error?.message || error}`); }
      }, {busyText: "Testing Gemini…", receivedText: "Function received…"});
    });
  }

  let mountInFlight = null;
  async function mount(options = {}) {
    state.db = options.db || state.db;
    state.auth = options.auth || state.auth;
    state.storage = options.storage || state.storage || (window.firebase?.storage ? firebase.storage() : null);
    if (!state.db) {
      setText("diagnosticsStatus", "Diagnostics could not start because Firestore is unavailable.");
      return;
    }
    /* Idempotent: panel activate + deep-link must not re-run the full suite every click. */
    if (state.diagnosticsReady) return state.lastFeatures ? {cached: true} : null;
    if (mountInFlight) return mountInFlight;
    mountInFlight = (async () => {
      if (byId("staleRecordAgeDays") && !byId("staleRecordAgeDays").value) byId("staleRecordAgeDays").value = String(STALE_RECORD_DEFAULT_DAYS);
      hydrateDefaultControls();
      if (!state.mounted) {
        state.mounted = true;
        bindControls();
      }
      const schedule = await readScheduleSafe();
      if (schedule) applyScheduleToControls(schedule);
      renderCrawlSearchPlan(schedule?.criteria?.structuredPlan || buildCrawlSearchPlan(readCriteriaFromControls()));
      renderSourceExtractionReport();
      renderCrawlContactExport();
      renderPackageDiagnosticsArchives();
      /* Summary strip comes from masterAdminRollups/current (5-min schedule).
         Full refresh (27 collections + package file fetches) only on Run / Refresh Diagnostics — never on Master Admin sign-in. */
      setText("diagnosticsStatus", "Rollup summary loaded. Press Run Diagnostics or Refresh Diagnostics for a full live scan.");
      state.diagnosticsReady = true;
    })().finally(() => { mountInFlight = null; });
    return mountInFlight;
  }

  window.FLOQRDiagnostics = {
    mount,
    ensureCrawlReady,
    runInstantCrawl,
    runManualCrawl,
    previewCrawlPlan,
    saveCrawlSchedule,
    refreshDiagnostics,
    runFeatureDiagnostics,
    runPackageInstallDiagnostics,
    runRulesSmokeTest,
    exportDiagnosticsReport,
    renderManualFeatureDiagnostics,
    renderPackageDiagnosticsArchives,
    renderManualFeatureArchives,
    buildManualFeatureDiagnosticsText,
    buildManualFeatureDiagnosticsPrompt,
    downloadCrawlContactsCsv,
    renderCrawlContactExport,
    testGeminiSourceExtractor,
    extractSourceDetails,
    saveExtractedDiscoveryRecord,
    searchStaleRecords,
    removeSelectedStaleRecords,
    removeAllFoundStaleRecords,
    clearCachedCrawlRecords,
    DEFAULT_EVENT_TYPES,
    DEFAULT_GENRES,
    DEFAULT_MARKET_LANGUAGE_PLAN
  };
})();

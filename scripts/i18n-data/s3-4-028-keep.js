/* s3.4.028: text on the site-chrome pages that stays as written in every language, with the reason.
   functions/runtime-i18n.test.js fails on any other untagged English on these pages. */
"use strict";
const keep = (why, ...texts) => texts.map(text => ({text, why}));

exports.KEEP = [
  ...keep("example address format shown in a field, the same in every language", "friend@example.com"),
  ...keep("brand, product or service name",
    "Instagram", "TikTok", "Facebook", "SMS", "WhatsApp", "SMS + WhatsApp", "VIP reserV", "Room SMARTreservation", "Room SMARTview",
    "BOT DEE", "FloqR", "FLOQR", "Mingl", "ShoutOut", "BartR", "DJ", "REP", "VIP", "Firestore", "FLOQR Ads", "FLOQR Payments",
    "FLOQR · FloqR", "FLOQR · Social OS", "FLOQR home", "@FloqMedia", "Lima Twist Club", "Decades", "RX"),
  ...keep("file name, field name, id or code the admin types or reads as written",
    "master-admin.html", "display2.html", "isBooked", "staffSchedulingPaid=1", "acct_",
    "VenueSupports96x48 — P1.56 96 × 48 cm", "VenueSupports64x48 — P1.56 64 × 48 cm", "VenueSupports64x32 — P1.56 64 × 32 cm",
    "96 x 48 cm — 624 x 312", "64 x 48 cm — 416 x 312", "64 x 32 cm — 416 x 208", "FLOQR-RX27"),
  ...keep("IANA time zone id",
    "America/New_York", "America/Chicago", "America/Denver", "America/Los_Angeles", "America/Toronto", "Europe/London",
    "Europe/Paris", "Europe/Berlin", "Europe/Amsterdam", "Europe/Madrid", "Europe/Rome", "Europe/Lisbon", "Europe/Brussels"),
  ...keep("sample input: an address, handle, URL or value the user replaces with their own",
    "https://example.com", "ABC234", "info@example.com", "guest@example.com", "you@example.com", "@club", "facebook.com/club", "https://…",
    "https://...", "https://", "@your_handle", "@yourhandle", "your_handle", "1411 K Street NW", "Washington", "MARYLAND",
    "Latin, Reggaeton, Afrobeats, Hip Hop", "Hip Hop, Afro House, EDM", "Zebbies Garden Shop",
    "DJ Nova | Resident DJ | Afrobeats and Hip Hop | https://... | @djnovaa",
    "District Nights | Promotion Group | Thursday event partner | https://... | @districtnights",
    "https://www.mixcloud.com/you/your-show/", "watz -> what's weakend -> weekend", "e.g. 7, AB, *1, 🔥",
    "WE'RE OUTSIDE LLC", "BAD BOY INC.", "BADDB$CHES CORP", "TONIGHT, WE TAKE THE FIELD TOGETHER",
    "Tesla Model Y Robotaxi", "6 min", "14 min", "1.8 mi", "239 mi", "17th St & K St NW"),
  ...keep("FLOQR contact details",
    "www.floqmedia.com", "sales@floqmedia.com", "+1 (888) WE-FLOQQ", "https://floqr.app", "https://floqr.app/privacy.html", "the name “privacy” at floqr.app",
    "Jadz Marketing & Ad Co LLC (FloqMedia), 8 The Green, Ste B, Dover, DE 19901-3618, USA"),
  ...keep("search phrase BOT DEE understands in English (the translated hint around it says so)",
    "“I want to be able to…”", "Onboarding", "make me a superstar", "create a schedule", "publish schedule", "website ingest",
    "staff calendar", "Create a schedule · website ingest · Staff Calendar · Mingl / RydR / ShoutOut"),
  ...keep("example of a translated button, already in the language it shows",
    "Envoyer un ShoutOut", "Einen ShoutOut senden", "Invia un ShoutOut", "Enviar un ShoutOut", "Een ShoutOut sturen"),
  ...keep("botdee-name-consent.html fallback only: the page replaces it at once with the server's text in the language the friend or patron picks (11 languages, ADR 0010)",
    "FLOQR · BOT DEE", "May BOT DEE remember your name?", "Language", "I am 18 or older", "I agree", "No thanks",
    "Withdraw and delete my name", "Copy link", "Share", "Or record them saying yes", "Record", "Forget"),
];

/* Elements whose content stays English. s3.4.039: the beta agreement is now translated (the English text governs). */
exports.SKIP_INSIDE = {};

/* Elements whose text the page script writes in the chosen language (patron-portal-app.js labels the
   App language Save button with the picked language's word). */
exports.RUNTIME_IDS = {
  "patron-portal.html": ["saveUiAppLanguageBtn"],
  // s3.4.038: the pop-out scripts name their Close buttons (BOT DEE's own label wins over the pack).
  "botdee-photo-popout.html": ["botDeePhotoClose", "botDeePhotoX"],
  "botdee-vip-popout.html": ["botDeeVipClose", "botDeeVipX"],
  // s3.4.038: botdee-voice.js / botdee-clone-voice.js label the mic and camera by their on/off state.
  "botdee.html": ["botDeeVoiceBtn", "botDeeCameraBtn"]
};

/* Translations spelled the same as English in that language (cognates and loanwords in normal use). */
exports.SAME_AS_ENGLISH = {
  // s3.4.038
  "pg.translate.micModes": ["fr"], "pg.legal.version": ["fr", "de"],
  "pg.admin.email": ["it", "el"], "pg.admin.dressCode": ["it", "pl"], "pg.admin.label": ["nl"], "pg.admin.open": ["nl"],
  "pg.admin.filterWarm": ["de", "nl"], "pg.admin.filterMono": ["fr"], "pg.admin.name": ["de"], "pg.admin.optional": ["de"],
  "pg.admin.image": ["fr"], "pg.admin.vipManual": ["es", "pt"], "pg.admin.themeNeon": ["de", "nl", "it", "pt", "pl"],
  "pg.admin.themeVipGold": ["de"], "pg.admin.description": ["fr"], "pg.admin.status": ["de", "nl", "pt"],
  "pg.admin.manual": ["es", "pt"], "pg.admin.notes": ["fr"], "pg.admin.notifications": ["fr"],
  "pg.admin.promoter": ["de", "it", "pt", "el"], "pg.admin.bartender": ["pt"],
  "pg.club.club": ["fr", "de", "es", "nl", "it", "el"], "pg.index.clubFallback": ["fr", "de", "es", "nl", "it", "el"],
  "pg.commerce.eyebrow": ["it"], "pg.commerce.video": ["de", "nl", "it"], "pg.gist.story": ["fr", "de", "pt"],
  "pg.rydr.robotaxi": ["fr", "de", "es", "nl", "it"], "pg.worksheet.account": ["it"]
};

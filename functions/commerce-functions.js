/* FLOQR commerce, paid services, audience campaigns, and Pickup backend v29.08.4. */
const admin = require("firebase-admin");
const Stripe = require("stripe");
const {onCall, onRequest, HttpsError} = require("firebase-functions/v2/https");
const {onSchedule} = require("firebase-functions/v2/scheduler");
const {defineSecret} = require("firebase-functions/params");
const {
  buildAccountLinkParams,
  buildRecipientAccountParams,
  connectAccountIdFromWebhookEvent,
  connectBindingId,
  connectStatus,
  lockPayoutRecoveryStatus,
  normalizeConnectEntityType,
  payoutRecoveryAfterRefund
} = require("./stripe-connect-core");

if (!admin.apps.length) admin.initializeApp();
const db = admin.firestore();
const STRIPE_SECRET_KEY = defineSecret("STRIPE_SECRET_KEY");
const STRIPE_WEBHOOK_SECRET = defineSecret("STRIPE_WEBHOOK_SECRET");
const SENDGRID_API_KEY = defineSecret("SENDGRID_API_KEY");
const TWILIO_ACCOUNT_SID = defineSecret("TWILIO_ACCOUNT_SID");
const TWILIO_AUTH_TOKEN = defineSecret("TWILIO_AUTH_TOKEN");
const TWILIO_FROM_NUMBER = defineSecret("TWILIO_FROM_NUMBER");
const {
  buildTempShoutoutReceipt,
  buildVipReservationReceipt,
  promoteShoutoutReceipt,
  deliverFinalPaidShoutoutReceipt,
  deliverServiceReceipt,
  shoutoutReceiptTitle,
  formatPaidAt
} = require("./receipt-delivery");
const paymentIps = require("./payment-ip-functions");
const DEFAULT_ORIGIN = require("./public-origin").publicOrigin();
const {isServerAdminAuth} = require("./admin-trust");
const MASTER_ADMIN_EMAILS = String(process.env.FLOQR_MASTER_ADMIN_EMAILS || "bans.don@gmail.com,don.b@jadzholdings.com")
  .split(",")
  .map(value => value.trim().toLowerCase())
  .filter(Boolean);
const STRIPE_API_VERSION = "2026-06-24.dahlia";
// Stripe Checkout requires expires_at to be at least 30 minutes in the future.
const COMMERCE_RESERVATION_SECONDS = 31 * 60;
const FOOTBALL_TEAM_INTRO_TEMPLATE_ID = "zebbiesFootballTeamIntro";
const ZEBBIES_GARDEN_DC_LOCATION_ID = "zebbies-garden-washington-dc";
const HEIST_DC_LOCATION_ID = "heist-washington-dc";
const AURELIA_LOCATION_ID = "temp-democlub-1";
const FOOTBALL_TEAM_INTRO_LOCATION_IDS = new Set([ZEBBIES_GARDEN_DC_LOCATION_ID, HEIST_DC_LOCATION_ID, AURELIA_LOCATION_ID]);
const FOOTBALL_TEAM_INTRO_VENUE_MESSAGE = "The Football Intro template is available only at Zebbies Garden DC, Heist Washington DC, and Aurelia.";
const HEIST_ART_TEMPLATE_IDS = new Set(["heistVaultNight", "heistPoliceCar", "heistInterrogation", "heistVaultDollars", "heistRedLux"]);
const LED_96X48_ONLY_TEMPLATE_IDS = new Set(["heistVaultDollars", "heistRedLux", FOOTBALL_TEAM_INTRO_TEMPLATE_ID]);
const HEIST_ART_PRICE_CENTS = 3000;
const SOCCER_JERSEY_TEMPLATE_IDS = new Set([
  "soccerJersey", "soccerMorocco", "soccerSpain", "soccerChelsea", "soccerParisSaintGermain", "soccerMonaco"
]);
const SOCCER_JERSEY_PRICE_CENTS = 3000;
/* s3.2.71 CI deploy marker — re-trigger after Cloud Run CPU quota [firebase-deploy] */
const CLASSIC_HALLOWEEN_TEMPLATE_ID = "classicHalloween";
const CLASSIC_HALLOWEEN_PRICE_CENTS = 1500;
const BALLER_CARD_PRICE_CENTS = {
  // Legacy blackCard / blackCardAmex kept for in-flight / historical orders only — not in catalog.
  blackCard: 7500,
  ballersAlert: 10000,
  blackCardAmex: 7500,
  ballersAlertAmex: 10000
};
const BALLER_CARD_TEMPLATE_IDS = new Set(Object.keys(BALLER_CARD_PRICE_CENTS));
const BALLER_AMEX_TEMPLATE_IDS = new Set(["ballersAlertAmex", "blackCardAmex"]);
const BALLER_CARD_LABELS = {
  blackCard: "Black Card",
  ballersAlert: "Baller's Alert",
  blackCardAmex: "Black Card (Amex)",
  ballersAlertAmex: "Baller's Alert (Amex)"
};
function isSportsJerseyTemplateId(templateId = "") {
  const id = String(templateId || "");
  if (id === "soccerJersey" || SOCCER_JERSEY_TEMPLATE_IDS.has(id)) return true;
  return /^(soccer|nba|nfl)[A-Za-z0-9]+$/.test(id);
}
/** Photo NFL dual layout (jersey + shoutout copy). Not soccer/NBA name-only kits. */
function isNflDualJerseyTemplateId(templateId = "") {
  return /^nfl[A-Za-z0-9]+$/i.test(String(templateId || ""));
}
const LIVE_SHOUTOUT_DURATION_MS = 10 * 60 * 1000;
const SPLIT_MEDIA_TEMPLATE_IDS = new Set(["birthdayMedia", "anniversaryMedia", "engagementMedia", "fianceMedia"]);
const CLASSIC_BOARD_TEMPLATE_IDS = new Set(["blackwhite", "graduation", "corporate", CLASSIC_HALLOWEEN_TEMPLATE_ID, "heistVaultNight", "heistPoliceCar", "heistInterrogation", "heistVaultDollars", "heistRedLux"]);
const SHOUTOUT_TEXT_LIMITS = {
  full:{
    "led-96x48":[3,16,48,28],"led-64x48":[3,10,30,22],"led-64x32":[3,10,30,16]
  },
  classicBoard:{
    "led-96x48":[3,15,45,20],"led-64x48":[3,12,36,18],"led-64x32":[3,10,30,14]
  },
  splitMedia:{
    "led-96x48":[3,10,30,20],"led-64x48":[3,10,30,18],"led-64x32":[3,10,30,16]
  },
  car:{
    "led-96x48":[2,14,28,22],"led-64x48":[2,10,20,18],"led-64x32":[2,12,24,16]
  },
  footballIntro:{
    "led-96x48":[2,14,28,20,3,18,54,14,false],"led-64x48":[2,10,20,16,3,12,36,10,false],"led-64x32":[2,10,20,14,2,12,24,8,true]
  },
  soccerJersey:{
    "led-96x48":[1,12,12,2],"led-64x48":[1,12,12,2],"led-64x32":[1,10,10,2]
  },
  ballerCard:{
    "led-96x48":[2,22,28,25],"led-64x48":[2,18,22,25],"led-64x32":[2,18,22,25]
  },
  // Must match shared-data nflJersey — shoutout copy is NOT the jersey name.
  nflJersey:{
    "led-96x48":[4,16,64,2],"led-64x48":[4,16,64,2],"led-64x32":[3,16,48,2]
  }
};
function canonicalCheckoutFormatId(formatId = "") {
  const raw = String(formatId || "").trim().toLowerCase();
  if (!raw) return "";
  if (raw.startsWith("p125-")) return raw.replace(/^p125-/, "led-");
  return raw;
}
const SHOUTOUT_CHECKOUT_EXPIRY_SECONDS = 31 * 60;
const SHOUTOUT_CLUB_SHARE_PERCENT = 20;
const UNPAID_CLEARABLE_STATUSES = new Set(["checkout-created", "checkout-failed", "checkout-expired", "payment-failed"]);

/** Logs hold the account ID, never contact details (ADR 0069). */
const maskContacts = value => String(value || "").replace(/[^\s<>"'@=&?/]+(?:@|%40)[^\s<>"',;&/]+\.[a-z]{2,}/gi, "[email]").replace(/(?:\+|%2B)\d[\d\s().-]{7,}\d/gi, "[number]");

async function writeAppLog(entry = {}) {
  try {
    await db.collection("appLogs").add({
      level:text(entry.level || "info", 20) || "info",
      category:text(entry.category || "functions", 80) || "functions",
      action:text(entry.action || "", 120),
      message:text(maskContacts(entry.message), 2000) || "No message",
      details:entry.details && typeof entry.details === "object" ? Object.fromEntries(Object.entries(entry.details).map(([key, value]) => [key, typeof value === "string" ? maskContacts(value) : value])) : null,
      correlationId:text(entry.correlationId || "", 80),
      sessionId:text(entry.sessionId || "", 80),
      uid:text(entry.uid || "system", 120) || "system",
      href:text(maskContacts(entry.href), 500),
      userAgent:text(entry.userAgent || "firebase-functions", 300),
      appVersion:text(entry.appVersion || "29.09.4", 40),
      source:text(entry.source || "functions", 40) || "functions",
      createdAt:admin.firestore.FieldValue.serverTimestamp()
    });
  } catch (error) {
    console.error("appLogs write failed", error?.message || error);
  }
}

function callableErrorFields(error) {
  return {
    code:error?.code || "",
    message:error?.message || String(error || ""),
    httpErrorCode:error?.httpErrorCode?.status || null
  };
}


function stripeClient() {
  const key = STRIPE_SECRET_KEY.value();
  if (!key) throw new HttpsError("failed-precondition", "Stripe checkout is not configured. Set STRIPE_SECRET_KEY in Firebase Functions.");
  return new Stripe(key, {
    apiVersion:STRIPE_API_VERSION,
    maxNetworkRetries:2,
    timeout:20000,
    appInfo:{name:"FLOQR", version:"29.08.4", url:DEFAULT_ORIGIN}
  });
}

function isStripeTestMode() {
  const key = String(STRIPE_SECRET_KEY.value() || "");
  return /^sk_test_/i.test(key) || !/^sk_live_/i.test(key);
}

function testPaymentFields(session = null, existing = {}) {
  const livemode = typeof session?.livemode === "boolean"
    ? session.livemode
    : (typeof existing.stripeLivemode === "boolean" ? existing.stripeLivemode : !isStripeTestMode());
  const isTestPayment = livemode === false || existing.isTestPayment === true || isStripeTestMode();
  return {
    isTestPayment,
    stripeLivemode:livemode === true,
    testPaymentMarker:isTestPayment ? "stripe-test" : "",
    environment:isTestPayment ? "test" : "live"
  };
}

/** Last4 + brand from Checkout session / PaymentIntent when present. */
function cardFieldsFromSession(session = null, existing = {}) {
  const pi = typeof session?.payment_intent === "object" ? session.payment_intent : null;
  const charge = pi?.charges?.data?.[0]
    || session?.charges?.data?.[0]
    || null;
  const details = session?.payment_method_details?.card
    || charge?.payment_method_details?.card
    || (typeof pi?.payment_method === "object" ? pi.payment_method?.card : null)
    || null;
  const last4 = text(details?.last4 || existing.cardLast4, 4);
  const brand = text(details?.brand || existing.cardBrand, 40);
  return {
    ...(last4 ? {cardLast4: last4} : {}),
    ...(brand ? {cardBrand: brand} : {})
  };
}

/** Prefer expanded Checkout session so card last4 is available for receipts. */
async function retrieveCheckoutSessionForReceipt(stripe, sessionId) {
  const id = text(sessionId, 200);
  if (!id || !stripe) return null;
  try {
    return await stripe.checkout.sessions.retrieve(id, {
      expand: ["payment_intent", "payment_intent.payment_method", "payment_intent.latest_charge"]
    });
  } catch (_) {
    try {
      return await stripe.checkout.sessions.retrieve(id, {expand: ["payment_intent"]});
    } catch (err2) {
      return await stripe.checkout.sessions.retrieve(id);
    }
  }
}

function text(value = "", max = 500) {
  return String(value || "").trim().slice(0, max);
}

function checkoutGraphemes(value = "") {
  const raw = String(value || "");
  try {
    if (typeof Intl !== "undefined" && Intl.Segmenter) {
      return Array.from(new Intl.Segmenter(undefined, {granularity:"grapheme"}).segment(raw), part => part.segment);
    }
  } catch (_) {
    /* fall through */
  }
  return Array.from(raw);
}

function checkoutGlyphSlice(value = "", start = 0, end = Infinity) {
  return checkoutGraphemes(value).slice(start, end).join("");
}

function secretValueSafe(secret, envName = "") {
  try {
    const fromSecret = secret && typeof secret.value === "function" ? secret.value() : "";
    if (fromSecret) {
      const raw = String(fromSecret);
      return /^TWILIO_/.test(envName) ? require("./messaging-core").sanitizeTwilioSecret(raw) : raw;
    }
  } catch (_) {
    /* Secret not bound in this runtime. */
  }
  const fallback = envName ? String(process.env[envName] || "") : "";
  return /^TWILIO_/.test(envName) ? require("./messaging-core").sanitizeTwilioSecret(fallback) : fallback;
}

function checkoutTextCaps(templateId = "", formatId = "") {
  const profileId = templateId === FOOTBALL_TEAM_INTRO_TEMPLATE_ID
    ? "footballIntro"
    : isNflDualJerseyTemplateId(templateId)
      ? "nflJersey"
      : isSportsJerseyTemplateId(templateId)
        ? "soccerJersey"
        : BALLER_CARD_TEMPLATE_IDS.has(templateId)
          ? "ballerCard"
          : templateId === "car"
            ? "car"
            : SPLIT_MEDIA_TEMPLATE_IDS.has(templateId)
              ? "splitMedia"
              : CLASSIC_BOARD_TEMPLATE_IDS.has(templateId)
                ? "classicBoard"
                : "full";
  const canonicalFormatId = canonicalCheckoutFormatId(formatId);
  const values = SHOUTOUT_TEXT_LIMITS[profileId]?.[canonicalFormatId];
  if (!values) throw new HttpsError("failed-precondition", "The selected template is not supported on this display size.");
  return {
    profileId,
    formatId: canonicalFormatId,
    lineCount:values[0],
    perLine:values[1],
    main:values[2],
    sub:values[3],
    stadiumLineCount:values[4] || 0,
    stadiumPerLine:values[5] || 0,
    stadium:values[6] || 0,
    playerName:values[7] || 0,
    skipFinaleLineup:values[8] === true
  };
}

function fitCheckoutDisplayText(value = "", caps = {}, type = "main") {
  const limit = Math.max(0, Number(type === "sub" ? caps.sub : caps.main));
  const perLine = Math.max(1, Number(caps.perLine || limit || 1));
  const lineCount = Math.max(1, Number(caps.lineCount || 1));
  // Preserve emoji / grapheme clusters — never use UTF-16 .length / .slice for shout copy.
  const clean = String(value || "").replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim();
  if (type === "sub" || lineCount <= 1) return checkoutGlyphSlice(clean, 0, limit);
  const rows = [];
  let row = [];
  clean.split(/\s+/).filter(Boolean).forEach(word => {
    const wordGlyphs = checkoutGraphemes(word);
    for (let i = 0; i < wordGlyphs.length; i += perLine) {
      const chunk = wordGlyphs.slice(i, i + perLine);
      const nextLen = row.length ? row.length + 1 + chunk.length : chunk.length;
      if (nextLen <= perLine) {
        if (row.length) row.push(" ");
        row.push(...chunk);
      } else if (rows.length < lineCount) {
        if (row.length) rows.push(row.join(""));
        row = chunk.slice();
      }
    }
  });
  if (row.length && rows.length < lineCount) rows.push(row.join(""));
  const joined = rows.slice(0, lineCount).join("\n");
  // Soft total cap by grapheme count across lines (spaces/newlines count).
  return checkoutGlyphSlice(joined, 0, limit + Math.max(0, lineCount - 1));
}

function safeHttpsMediaUrl(value = "") {
  const candidate = text(value, 1800);
  if (!candidate) return "";
  try {
    const url = new URL(candidate);
    return url.protocol === "https:" ? url.href : "";
  } catch (error) {
    return "";
  }
}

function normalizeFootballTeamMembers(value, ownerUid, nameLimit = 14) {
  const members = Array.isArray(value) ? value.slice(0, 4) : [];
  if (members.length !== 4) throw new HttpsError("invalid-argument", "Football Intro requires exactly four player photos.");
  return members.map((member, index) => {
    const originalMediaStoragePath = text(member?.originalMediaStoragePath || member?.mediaStoragePath, 500);
    if (!originalMediaStoragePath.startsWith(`shoutouts/${ownerUid}/`) || !originalMediaStoragePath.includes("/original/")) {
      throw new HttpsError("permission-denied", `Player ${index + 1} must use an original image uploaded by the signed-in patron.`);
    }
    const mediaUrl = safeHttpsMediaUrl(member?.mediaUrl || member?.enhancedMediaUrl || member?.originalMediaUrl);
    const originalMediaUrl = safeHttpsMediaUrl(member?.originalMediaUrl || member?.mediaUrl);
    if (!mediaUrl || !originalMediaUrl) throw new HttpsError("invalid-argument", `Player ${index + 1} is missing a valid uploaded image.`);
    const selectedMediaVersion = text(member?.selectedMediaVersion, 20) === "enhanced" ? "enhanced" : "original";
    return {
      slot:index + 1,
      identityType:text(member?.identityType || "displayName", 40),
      name:text(member?.name || `PLAYER ${index + 1}`, nameLimit) || `PLAYER ${index + 1}`,
      position:text(member?.position || "Team Member", 24) || "Team Member",
      mediaUrl,
      originalMediaUrl,
      enhancedMediaUrl:safeHttpsMediaUrl(member?.enhancedMediaUrl),
      mediaStoragePath:text(member?.mediaStoragePath || originalMediaStoragePath, 500),
      originalMediaStoragePath,
      enhancedMediaStoragePath:text(member?.enhancedMediaStoragePath, 500),
      selectedMediaVersion,
      aiEnhancementApplied:selectedMediaVersion === "enhanced" && member?.aiEnhancementApplied === true,
      aiEnhancementProvider:selectedMediaVersion === "enhanced" ? text(member?.aiEnhancementProvider, 40) : "",
      aiEnhancementModel:selectedMediaVersion === "enhanced" ? text(member?.aiEnhancementModel, 100) : "",
      aiMediaSafetyStatus:text(member?.aiMediaSafetyStatus || "notChecked", 40),
      aiMediaSafetyNotes:text(member?.aiMediaSafetyNotes, 240),
      mediaFileName:text(member?.mediaFileName, 180)
    };
  });
}

function normalizeCheckoutPayload(type, rawPayload = {}, authContext = {}) {
  if (type !== "shoutout") return rawPayload;
  const rawShoutout = rawPayload.shoutout && typeof rawPayload.shoutout === "object" ? rawPayload.shoutout : {};
  const templateId = text(rawShoutout.template || rawShoutout.templateId, 80);
  const screenFormatId = LED_96X48_ONLY_TEMPLATE_IDS.has(templateId) ? "led-96x48" : text(rawShoutout.screenFormatId, 40);
  const caps = checkoutTextCaps(templateId, screenFormatId);
  const nflDual = isNflDualJerseyTemplateId(templateId);
  const rawMain = String(rawShoutout.mainText || "").trim();
  const shoutout = {
    ...rawShoutout,
    template:templateId,
    screenFormatId,
    textLayoutVersion:"29.08.4",
    textProfileId:caps.profileId,
    maxMainCharacters:caps.main,
    maxSubCharacters:caps.sub,
    lineCount:caps.lineCount,
    maxCharactersPerLine:caps.perLine,
    mainTextSizePercent:nflDual ? 9 : 20.8,
    subTextSizePercent:nflDual ? 48 : 7.8,
    // NFL dual: mainText is the rotating/side shoutout copy (not jersey name). Keep caps from nflJersey.
    mainText:fitCheckoutDisplayText(rawMain || "SHOUTOUT!", caps, "main"),
    // Soccer/NFL jersey mark: any characters, hard-capped at 2 glyphs (not digits-only).
    subText:isSportsJerseyTemplateId(templateId)
      ? Array.from(String(rawShoutout.subText || "")).slice(0, 2).join("")
      : fitCheckoutDisplayText(rawShoutout.subText || "", caps, "sub"),
    // FloqR card (reusable identity rail) — independent of jerseyPatronName.
    attribution:text(rawShoutout.attribution, 40),
    includeAttribution:rawShoutout.includeAttribution === true || !!String(rawShoutout.attribution || "").trim(),
    attributionChoice:text(rawShoutout.attributionChoice, 40),
    jerseyPatronName:text(rawShoutout.jerseyPatronName || rawShoutout.jerseyName, 16),
    nflDualLayout:nflDual || rawShoutout.nflDualLayout === true,
    sport:text(rawShoutout.sport, 20) || (nflDual ? "nfl" : ""),
    submittedByUid:authContext.uid || "",
    submittedBy:text(authContext.token?.email || rawShoutout.submittedBy, 200).toLowerCase()
  };
  if (isSportsJerseyTemplateId(templateId)) {
    return {
      ...rawPayload,
      shoutout:{
        ...shoutout,
        priceCents:SOCCER_JERSEY_PRICE_CENTS,
        priceLabel:"$30",
        maxSubCharacters:2,
        jerseyNumberMaxChars:2
      }
    };
  }
  if (templateId === CLASSIC_HALLOWEEN_TEMPLATE_ID) {
    return {
      ...rawPayload,
      shoutout:{
        ...shoutout,
        priceCents:CLASSIC_HALLOWEEN_PRICE_CENTS,
        priceLabel:"$15"
      }
    };
  }
  if (HEIST_ART_TEMPLATE_IDS.has(templateId)) {
    const heistClubId = text(rawShoutout.clubLocationId || rawShoutout.location || rawPayload.clubLocationId, 120);
    if (heistClubId !== HEIST_DC_LOCATION_ID) throw new HttpsError("failed-precondition", "Heist art templates are available only at Heist Washington DC.");
    return {
      ...rawPayload,
      clubLocationId:HEIST_DC_LOCATION_ID,
      shoutout:{
        ...shoutout,
        clubLocationId:HEIST_DC_LOCATION_ID,
        location:HEIST_DC_LOCATION_ID,
        screenFormatId:screenFormatId || "led-64x32",
        priceCents:HEIST_ART_PRICE_CENTS
      }
    };
  }
  if (BALLER_CARD_TEMPLATE_IDS.has(templateId)) {
    if (templateId === "blackCard" || templateId === "blackCardAmex") {
      throw new HttpsError(
        "failed-precondition",
        "Black Card was removed from the catalog. Use Baller's Alert (or Baller's Alert Amex at Aurelia)."
      );
    }
    const clubId = text(rawShoutout.clubLocationId || rawShoutout.location || rawPayload.clubLocationId, 120);
    if (BALLER_AMEX_TEMPLATE_IDS.has(templateId)) {
      if (!isServerAdminAuth(authContext)) {
        throw new HttpsError("permission-denied", "American Express baller cards are Master Admin only while Amex consent is pending.");
      }
      if (clubId !== AURELIA_LOCATION_ID) {
        throw new HttpsError("failed-precondition", "American Express baller cards are available only at Aurelia.");
      }
    }
    const priceCents = BALLER_CARD_PRICE_CENTS[templateId];
    const priceLabel = priceCents === 10000 ? "$100" : "$75";
    return {
      ...rawPayload,
      clubLocationId: clubId || rawPayload.clubLocationId,
      shoutout:{
        ...shoutout,
        clubLocationId: clubId || shoutout.clubLocationId,
        location: clubId || shoutout.location,
        ballerCard: true,
        ballerAlert: templateId === "ballersAlert" || templateId === "ballersAlertAmex",
        ballerBrand: BALLER_AMEX_TEMPLATE_IDS.has(templateId) ? "amex" : "ballers",
        ballerNameSource: text(rawShoutout.ballerNameSource, 40),
        ballerCompanyPreset: text(rawShoutout.ballerCompanyPreset, 80),
        priceCents,
        priceLabel,
        templateName: BALLER_CARD_LABELS[templateId] || shoutout.templateName
      }
    };
  }
  if (templateId !== FOOTBALL_TEAM_INTRO_TEMPLATE_ID) return {...rawPayload, shoutout};
  const requestedClubId = text(rawShoutout.clubLocationId || rawShoutout.location || rawPayload.clubLocationId, 120);
  if (!FOOTBALL_TEAM_INTRO_LOCATION_IDS.has(requestedClubId)) throw new HttpsError("failed-precondition", FOOTBALL_TEAM_INTRO_VENUE_MESSAGE);
  if (rawShoutout.photoPermissionConfirmed !== true) throw new HttpsError("failed-precondition", "Photo permission confirmation is required for all four people.");
  const teamMembers = normalizeFootballTeamMembers(rawShoutout.teamMembers, authContext.uid || "", caps.playerName || 14);
  return {
    ...rawPayload,
    clubLocationId:requestedClubId,
    videoEnabled:false,
    shoutout:{
      ...shoutout,
      clubLocationId:requestedClubId,
      location:requestedClubId,
      mediaType:"team-intro",
      mediaUrl:teamMembers[0].mediaUrl,
      teamMembers,
      animationDurationSeconds:20,
      collaborationMode:"four-person-roster",
      stadiumMessage:text(rawShoutout.stadiumMessage || "TONIGHT, WE TAKE THE FIELD TOGETHER", caps.stadium || 54),
      skipFinaleLineup:rawShoutout.skipFinaleLineup === true || caps.skipFinaleLineup === true,
      colorTheme:text(rawShoutout.colorTheme, 40),
      themeAccent:text(rawShoutout.themeAccent, 20),
      backgroundColor:text(rawShoutout.backgroundColor, 20),
      backgroundUrl:safeHttpsMediaUrl(rawShoutout.backgroundUrl),
      photoPermissionConfirmed:true,
      priceCents:3000
    }
  };
}

function safeReturnBase(request) {
  const candidate = text(request?.data?.returnBase || request?.rawRequest?.headers?.origin || "", 500);
  try {
    const url = new URL(candidate);
    // Any known site base (GitHub Pages, Azure, custom domain) — see functions/public-origin.js.
    const hosted = !!require("./public-origin").matchKnownBase(url.href);
    const local = process.env.FUNCTIONS_EMULATOR === "true" && url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname);
    if (hosted || local) {
      url.search = "";
      url.hash = "";
      if (!url.pathname.endsWith("/")) url.pathname = `${url.pathname}/`;
      return url.href;
    }
  } catch (error) {}
  return `${DEFAULT_ORIGIN}/`;
}

function moneyParts(amountCents, venuePercent = 0) {
  const gross = Math.max(0, Math.round(Number(amountCents || 0)));
  const venueShare = Math.round(gross * Math.max(0, Math.min(100, Number(venuePercent || 0))) / 100);
  return {gross, venueShare, floqrShare:gross - venueShare};
}

function normalizedServiceRole(value = "") {
  const role = String(value || "").toLowerCase();
  if (role.includes("promoter")) return "promoter";
  if (role.includes("dj")) return "dj";
  if (/hospitality|waitress|waiter|bottle|bartender/.test(role)) return "hospitality";
  if (/videographer|camera operator|cameraman|camera man|photographer|cinematographer|media ?creator/.test(role)) return "mediaCreator";
  return "";
}

async function isMasterAdminAuth(authContext = {}) {
  if (!authContext.uid) return false;
  return isServerAdminAuth(authContext);
}

async function canManageClubFinances(clubId, authContext = {}) {
  const uid = authContext.uid || "";
  const email = text(authContext.token?.email, 200).toLowerCase();
  if (!uid || !clubId) return false;
  if (await isMasterAdminAuth(authContext)) return true;
  const clubSnap = await db.collection("clubLocations").doc(clubId).get();
  if (!clubSnap.exists) return false;
  const club = clubSnap.data() || {};
  if ([...(club.adminUids || []), ...(club.masterAdminUids || [])].includes(uid)) return true;
  if ((club.adminEmails || []).map(value => String(value).toLowerCase()).includes(email)) return true;
  const assignmentId = `${clubId}_${uid}`.replace(/[^a-zA-Z0-9_-]/g, "_");
  const assignment = await db.collection("clubAdminAssignments").doc(assignmentId).get();
  return assignment.exists && text(assignment.data()?.status, 40).toLowerCase() === "active";
}

async function resolveConnectEntity(entityType, entityId, authContext) {
  const type = normalizeConnectEntityType(entityType);
  const id = text(entityId, 200);
  if (!type || !id) throw new HttpsError("invalid-argument", "Choose a valid FLOQR seller or club.");
  if (type === "member") {
    if (!authContext?.uid || id !== authContext.uid) throw new HttpsError("permission-denied", "Members can only configure their own payout account.");
    const snap = await db.collection("users").doc(id).get();
    if (!snap.exists) throw new HttpsError("failed-precondition", "Create your FLOQR profile before starting payout onboarding.");
    const row = snap.data() || {};
    return {
      entityType:type,
      entityId:id,
      displayName:text(row.commerceStoreName || row.displayName || row.fullName || "FLOQR member", 120),
      contactEmail:text(row.email || authContext.token?.email, 200)
    };
  }
  if (!await canManageClubFinances(id, authContext)) throw new HttpsError("permission-denied", "Club financial-admin access is required.");
  const snap = await db.collection("clubLocations").doc(id).get();
  if (!snap.exists) throw new HttpsError("not-found", "The FLOQR club record was not found.");
  const row = snap.data() || {};
  return {
    entityType:type,
    entityId:id,
    displayName:text(row.commerceStoreName || row.locationName || row.brandName || "FLOQR club", 120),
    contactEmail:text(row.email || authContext.token?.email, 200)
  };
}

function connectReturnUrls(request, entity) {
  const base = safeReturnBase(request);
  const page = entity.entityType === "club" ? "admin.html" : "patron-portal.html";
  const build = state => {
    const url = new URL(page, base);
    if (entity.entityType === "club") url.searchParams.set("location", entity.entityId);
    url.searchParams.set("connect", state);
    return url.href;
  };
  return {refreshUrl:build("refresh"), returnUrl:build("return")};
}

async function retrieveConnectAccount(accountId) {
  return stripeClient().v2.core.accounts.retrieve(accountId, {
    include:["configuration.recipient", "defaults", "identity", "requirements"]
  });
}

async function persistConnectStatus(bindingRef, entity, account, status) {
  const now = admin.firestore.FieldValue.serverTimestamp();
  await bindingRef.set({
    accountId:account.id,
    entityType:entity.entityType,
    entityId:entity.entityId,
    capabilityStatus:status.capabilityStatus,
    transfersReady:status.transfersReady,
    requirementsDue:status.requirementsDue,
    livemode:status.livemode,
    updatedAt:now
  }, {merge:true});
  if (entity.entityType === "club" && entity.entityId) {
    await db.collection("clubLocations").doc(text(entity.entityId, 200)).set({
      stripeTransfersActive: status.transfersReady ? 1 : 0,
      stripeCapabilityTransfers: text(status.capabilityStatus, 40),
      stripeConnectLivemode: status.livemode === true,
      stripeConnectUpdatedAt: now
    }, {merge:true});
  }
}

async function optionalReadyRecipient(entityType, entityId) {
  try {
    return await trustedConnectRecipient(entityType, entityId);
  } catch (error) {
    const code = text(error?.code || "", 80);
    if (code === "failed-precondition" || code === "invalid-argument" || code === "unauthenticated") return null;
    console.warn("optional Connect recipient skipped", {entityType, errorCode: code || error?.type || "stripe_error"});
    return null;
  }
}

function applyDestinationCharge(params, summary = {}) {
  const destination = text(summary.connectedAccountId, 160);
  if (!destination || !params?.payment_intent_data) return false;
  params.payment_intent_data.transfer_data = {destination};
  const fee = Math.max(0, Math.round(Number(summary.floqrShareCents || 0)));
  const amount = Math.max(0, Math.round(Number(summary.amountCents || 0)));
  if (fee > 0 && fee < amount) params.payment_intent_data.application_fee_amount = fee;
  return true;
}

async function refreshConnectBindingFromStripeAccount(accountHint = {}) {
  const accountId = text(accountHint.id || accountHint.account, 160);
  if (!accountId) return null;
  let bindingRef = null;
  let entity = null;
  const metaBinding = text(accountHint.metadata?.floqr_binding_id, 80);
  if (metaBinding) {
    bindingRef = db.collection("stripeConnectAccounts").doc(metaBinding);
    const snap = await bindingRef.get();
    if (snap.exists) {
      const row = snap.data() || {};
      entity = {entityType: row.entityType, entityId: row.entityId};
    }
  }
  if (!bindingRef || !entity) {
    const found = await db.collection("stripeConnectAccounts").where("accountId", "==", accountId).limit(1).get();
    if (found.empty) return null;
    bindingRef = found.docs[0].ref;
    const row = found.docs[0].data() || {};
    entity = {entityType: row.entityType, entityId: row.entityId};
  }
  const account = await retrieveConnectAccount(accountId);
  const status = connectStatus(account);
  await persistConnectStatus(bindingRef, entity, account, status);
  return {accountId, bindingId: bindingRef.id, ...status};
}

async function handleConnectAccountWebhook(event) {
  const object = event.data?.object || {};
  const accountId = connectAccountIdFromWebhookEvent(event);
  if (!accountId) return null;
  if (event.type === "account.application.deauthorized") {
    const found = await db.collection("stripeConnectAccounts").where("accountId", "==", accountId).limit(1).get();
    if (found.empty) return null;
    const row = found.docs[0].data() || {};
    await persistConnectStatus(found.docs[0].ref, {entityType: row.entityType, entityId: row.entityId}, {id: accountId}, {
      capabilityStatus: "inactive",
      transfersReady: false,
      requirementsDue: 1,
      livemode: false
    });
    return {accountId, deauthorized: true};
  }
  return refreshConnectBindingFromStripeAccount({id: accountId, account: accountId, metadata: object.metadata || {}});
}

async function trustedConnectRecipient(entityType, entityId) {
  const type = normalizeConnectEntityType(entityType);
  const id = text(entityId, 200);
  if (!type || !id) throw new HttpsError("invalid-argument", "A payout recipient is required for this purchase.");
  const bindingId = connectBindingId(type, id);
  const bindingRef = db.collection("stripeConnectAccounts").doc(bindingId);
  const bindingSnap = await bindingRef.get();
  const accountId = bindingSnap.exists ? text(bindingSnap.data()?.accountId, 160) : "";
  if (!accountId) throw new HttpsError("failed-precondition", "The recipient must finish Stripe payout onboarding before paid purchases can begin.");
  let account;
  try {
    account = await retrieveConnectAccount(accountId);
  } catch (error) {
    console.error("Stripe Connect account lookup failed", {bindingId, errorCode:error?.code || error?.type || "stripe_error"});
    throw new HttpsError("failed-precondition", "The recipient payout account could not be verified. Complete or refresh Stripe onboarding.");
  }
  if (account.metadata?.floqr_binding_id !== bindingId) {
    throw new HttpsError("failed-precondition", "The payout account binding could not be verified.");
  }
  const status = connectStatus(account);
  await persistConnectStatus(bindingRef, {entityType:type, entityId:id}, account, status);
  if (!status.transfersReady) {
    throw new HttpsError("failed-precondition", `The recipient Stripe transfer capability is ${status.capabilityStatus}. Complete payout onboarding before checkout.`);
  }
  return {accountId:account.id, bindingId, ...status};
}

async function canPublishForEntity(entityId, authContext = {}) {
  const uid = authContext.uid || "";
  const email = String(authContext.token?.email || "").toLowerCase();
  if (!uid || !entityId) return false;
  if (await isMasterAdminAuth(authContext)) return true;
  if (entityId.includes(":")) {
    const [memberUid, requestedRole] = entityId.split(":", 2);
    if (memberUid !== uid) return false;
    const wanted = normalizedServiceRole(requestedRole);
    if (!wanted) return false;
    const [userSnap, designations] = await Promise.all([
      db.collection("users").doc(uid).get(),
      db.collection("clubEmployeeDesignations").where("workerUid", "==", uid).limit(40).get()
    ]);
    const approvedRoles = userSnap.exists && Array.isArray(userSnap.data()?.approvedRoles) ? userSnap.data().approvedRoles.map(normalizedServiceRole) : [];
    if (approvedRoles.includes(wanted)) return true;
    return designations.docs.some(doc => {
      const row = doc.data() || {};
      if (!["active", "approved", "elected"].includes(text(row.status, 40).toLowerCase())) return false;
      return [row.roleElectionType, ...(Array.isArray(row.workerRoles) ? row.workerRoles : [])].map(normalizedServiceRole).includes(wanted);
    });
  }
  if (entityId === uid) return true;
  const clubSnap = await db.collection("clubLocations").doc(entityId).get();
  if (clubSnap.exists) {
    const club = clubSnap.data() || {};
    if ([...(club.adminUids || []), ...(club.masterAdminUids || [])].includes(uid)) return true;
    if ((club.adminEmails || []).map(value => String(value).toLowerCase()).includes(email)) return true;
  }
  const safeId = `${entityId}_${uid}`.replace(/[^a-zA-Z0-9_-]/g, "_");
  const [assignment, designation] = await Promise.all([
    db.collection("clubAdminAssignments").doc(safeId).get(),
    db.collection("clubEmployeeDesignations").doc(safeId).get()
  ]);
  if (assignment.exists && text(assignment.data()?.status, 40).toLowerCase() === "active") return true;
  if (!designation.exists || designation.data()?.status === "rejected") return false;
  const worker = designation.data() || {};
  return /club admin/i.test(worker.roleElectionType || "") || (worker.rolePermissions || []).some(permission => ["manageGuestLists", "postPublicContent"].includes(permission));
}

async function requirePublisher(entityId, authContext) {
  if (!await canPublishForEntity(entityId, authContext)) throw new HttpsError("permission-denied", "You are not approved to publish or purchase services for this entity.");
}

exports.getFloqrConnectStatus = onCall({
  region:"us-central1",
  secrets:[STRIPE_SECRET_KEY],
  timeoutSeconds:30,
  memory:"256MiB"
}, async request => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in required.");
  const entity = await resolveConnectEntity(request.data?.entityType, request.data?.entityId, request.auth);
  const bindingId = connectBindingId(entity.entityType, entity.entityId);
  const bindingRef = db.collection("stripeConnectAccounts").doc(bindingId);
  const bindingSnap = await bindingRef.get();
  const accountId = bindingSnap.exists ? text(bindingSnap.data()?.accountId, 160) : "";
  if (!accountId) return connectStatus(null);
  let account;
  try {
    account = await retrieveConnectAccount(accountId);
  } catch (error) {
    console.error("Stripe Connect status lookup failed", {bindingId, errorCode:error?.code || error?.type || "stripe_error"});
    throw new HttpsError("unavailable", "Stripe payout status is temporarily unavailable.");
  }
  if (account.metadata?.floqr_binding_id !== bindingId) throw new HttpsError("failed-precondition", "The payout account binding could not be verified.");
  const status = connectStatus(account);
  await persistConnectStatus(bindingRef, entity, account, status);
  return status;
});

exports.createFloqrConnectOnboardingLink = onCall({
  region:"us-central1",
  secrets:[STRIPE_SECRET_KEY],
  timeoutSeconds:30,
  memory:"256MiB"
}, async request => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in required.");
  const entity = await resolveConnectEntity(request.data?.entityType, request.data?.entityId, request.auth);
  const bindingId = connectBindingId(entity.entityType, entity.entityId);
  const bindingRef = db.collection("stripeConnectAccounts").doc(bindingId);
  const bindingSnap = await bindingRef.get();
  let accountId = bindingSnap.exists ? text(bindingSnap.data()?.accountId, 160) : "";
  let account;
  try {
    if (accountId) {
      account = await retrieveConnectAccount(accountId);
    } else {
      account = await stripeClient().v2.core.accounts.create(
        buildRecipientAccountParams({bindingId, ...entity}),
        {idempotencyKey:`floqr-connect-${bindingId}`}
      );
      accountId = account.id;
      await bindingRef.set({
        accountId,
        entityType:entity.entityType,
        entityId:entity.entityId,
        createdByUid:request.auth.uid,
        createdAt:admin.firestore.FieldValue.serverTimestamp()
      }, {merge:true});
    }
  } catch (error) {
    console.error("Stripe Connect onboarding setup failed", {bindingId, errorCode:error?.code || error?.type || "stripe_error"});
    throw new HttpsError("internal", "Stripe could not start payout onboarding. Please try again.");
  }
  if (account.metadata?.floqr_binding_id !== bindingId) throw new HttpsError("failed-precondition", "The payout account binding could not be verified.");
  const status = connectStatus(account);
  await persistConnectStatus(bindingRef, entity, account, status);
  const urls = connectReturnUrls(request, entity);
  let link;
  try {
    link = await stripeClient().v2.core.accountLinks.create(buildAccountLinkParams({
      accountId,
      capabilityStatus:status.capabilityStatus,
      refreshUrl:urls.refreshUrl,
      returnUrl:urls.returnUrl
    }));
  } catch (error) {
    console.error("Stripe Connect account-link creation failed", {bindingId, errorCode:error?.code || error?.type || "stripe_error"});
    throw new HttpsError("internal", "Stripe could not create a secure onboarding link. Please try again.");
  }
  if (!link?.url || !/^https:\/\//i.test(link.url)) throw new HttpsError("internal", "Stripe did not return a secure onboarding link.");
  return {...status, onboardingUrl:link.url};
});

  async function describeOrder(type, payload = {}) {
  if (type === "shoutout") {
    const shoutout = payload.shoutout || {};
    const templateId = text(shoutout.template || shoutout.templateId, 80);
    const footballTeamIntro = templateId === FOOTBALL_TEAM_INTRO_TEMPLATE_ID;
    const heistArt = HEIST_ART_TEMPLATE_IDS.has(templateId);
    const soccerJersey = isSportsJerseyTemplateId(templateId);
    const classicHalloween = templateId === CLASSIC_HALLOWEEN_TEMPLATE_ID;
    const ballerCard = BALLER_CARD_TEMPLATE_IDS.has(templateId);
    const pricedAmountCents = footballTeamIntro
      ? 3000
      : heistArt
        ? HEIST_ART_PRICE_CENTS
        : soccerJersey
          ? SOCCER_JERSEY_PRICE_CENTS
          : classicHalloween
            ? CLASSIC_HALLOWEEN_PRICE_CENTS
            : ballerCard
              ? BALLER_CARD_PRICE_CENTS[templateId]
              : Math.max(0, Math.round(Number(shoutout.priceCents || payload.priceCents || 0)));
    if (!pricedAmountCents) {
      throw new HttpsError("failed-precondition", "This ShoutOut template does not require checkout. Submit it as a free ShoutOut.");
    }
    // Patron pays FloqR only. Clubs accrue a tracked share for reconciliation (not an instant Connect transfer).
    const split = moneyParts(pricedAmountCents, SHOUTOUT_CLUB_SHARE_PERCENT);
    const clubId = text(shoutout.clubLocationId || shoutout.location || payload.clubLocationId, 120);
    if (!clubId) throw new HttpsError("invalid-argument", "A club is required for a paid ShoutOut.");
    if (footballTeamIntro && !FOOTBALL_TEAM_INTRO_LOCATION_IDS.has(clubId)) throw new HttpsError("failed-precondition", FOOTBALL_TEAM_INTRO_VENUE_MESSAGE);
    if (heistArt && clubId !== HEIST_DC_LOCATION_ID) throw new HttpsError("failed-precondition", "Heist art templates are available only at Heist Washington DC.");
    if (ballerCard && BALLER_AMEX_TEMPLATE_IDS.has(templateId)) {
      if (clubId !== AURELIA_LOCATION_ID) throw new HttpsError("failed-precondition", "American Express baller cards are available only at Aurelia.");
    }
    const venueName = text(shoutout.locationName || shoutout.clubName || shoutout.brandName || clubId, 80);
    const recipient = await optionalReadyRecipient("club", clubId);
    const templateName = footballTeamIntro
      ? "Football Intro"
      : heistArt
        ? "Heist Art"
        : classicHalloween
          ? "Classic Halloween"
          : ballerCard
            ? (BALLER_CARD_LABELS[templateId] || "Black Card")
            : text(shoutout.templateName || shoutout.template || "ShoutOut", 80);
    const itemName = shoutoutReceiptTitle({
      templateName,
      locationName: venueName,
      screenFormatLabel: text(shoutout.screenFormatLabel, 40),
      serviceDate: text(shoutout.serviceDate || shoutout.eventDate, 40)
    }) || `${templateName} @ ${venueName}`;
    return {
      amountCents:pricedAmountCents,
      itemName,
      description: recipient
        ? "Payment via Stripe Checkout. FloqR keeps 80%; the club share transfers to the venue Connect account."
        : "Payment is charged to FloqR. The host club accrues a 20% share for Account Reconciliation.",
      venueShareCents:split.venueShare,
      clubShareCents:split.venueShare,
      floqrShareCents:split.floqrShare,
      clubSharePercent:SHOUTOUT_CLUB_SHARE_PERCENT,
      paymentModel: recipient ? "destination-connect" : "floqr-platform",
      settlementStatus: recipient ? "connect-destination" : "accrued-pending-payout",
      connectedAccountId: recipient?.accountId || "",
      clubLocationId:clubId,
      venueName
    };
  }

  if (type === "commerce") {
    const productId = text(payload.productId, 160);
    if (!productId) throw new HttpsError("invalid-argument", "A product is required.");
    const snap = await db.collection("commerceProducts").doc(productId).get();
    if (!snap.exists || snap.data()?.active === false) throw new HttpsError("not-found", "This product is unavailable.");
    const product = snap.data() || {};
    const quantity = Math.max(1, Math.min(10, Math.floor(Number(payload.quantity || 1))));
    const unitAmountCents = Math.max(50, Math.round(Number(product.priceCents || 0)));
    const amountCents = unitAmountCents * quantity;
    const sellerEntityId = text(product.sellerEntityId || product.sellerUid, 160);
    const sellerEntityType = normalizeConnectEntityType(product.sellerEntityType || (sellerEntityId === text(product.sellerUid, 160) ? "member" : "club"));
    if (!sellerEntityId || !sellerEntityType) throw new HttpsError("failed-precondition", "This product is missing a valid BartR seller.");
    const sellerCountry = text(product.sellerCountry || product.marketplaceCountry || "US", 80);
    const usOk = ["us", "usa", "u.s.", "u.s.a.", "united states", "united states of america"].includes(sellerCountry.toLowerCase());
    if (product.marketplaceCountry && !usOk) throw new HttpsError("failed-precondition", "BartR marketplace selling is limited to U.S.-based vendors.");
    const {validateDjListing} = require("./dj-commerce-policy");
    const listingCheck = validateDjListing({
      productType: text(product.productType, 40),
      mixcloudUrl: text(product.mixcloudUrl, 500),
      externalPlaylistUrl: text(product.externalPlaylistUrl, 500),
      rightsCert: text(product.rightsCert, 80),
      downloadUrl: text(product.downloadUrl, 500)
    });
    if (!listingCheck.ok) {
      throw new HttpsError("failed-precondition", listingCheck.errors[0] || "This DJ/media listing is not eligible for checkout.");
    }
    // FloqR is MoR. When the seller Connect account is ready, sandbox Checkout destination-charges them.
    const recipient = await optionalReadyRecipient(sellerEntityType, sellerEntityId);
    return {
      amountCents,
      venueShareCents:0,
      sellerShareCents:amountCents,
      floqrShareCents:0,
      quantity,
      unitAmountCents,
      itemName:text(product.name || "BartR marketplace item", 120),
      description:text(product.description || "Sold on BartR. FloqR collects payment; the vendor fulfills.", 300),
      sellerEntityId,
      sellerEntityType,
      sellerUid:text(product.sellerUid, 160),
      sellerName:text(product.sellerName || "BartR vendor", 120),
      paymentModel: recipient ? "destination-connect" : "floqr-platform",
      settlementStatus: recipient ? "connect-destination" : "accrued-pending-payout",
      connectedAccountId: recipient?.accountId || "",
      marketplace:"bartr",
      productId,
      productType:text(product.productType || "physical", 40),
      mediaLicense:text(product.mediaLicense || "", 80),
      previewMediaType:text(product.previewMediaType || "image", 20),
      requiresShipping:product.requiresShipping !== false && text(product.productType, 40) === "physical",
      mixcloudUrl:text(product.mixcloudUrl, 500),
      externalPlaylistUrl:text(product.externalPlaylistUrl, 500),
      rightsCert:text(product.rightsCert, 80),
      productSnapshot:{
        name:text(product.name, 120),
        imageUrl:text(product.imageUrl, 500),
        productType:text(product.productType || "physical", 40),
        previewMediaType:text(product.previewMediaType || "image", 20),
        mediaLicense:text(product.mediaLicense || "", 80),
        mixcloudUrl:text(product.mixcloudUrl, 500),
        externalPlaylistUrl:text(product.externalPlaylistUrl, 500),
        sellerEntityId:text(product.sellerEntityId || product.sellerUid, 160),
        sellerName:text(product.sellerName, 120),
        priceCents:unitAmountCents,
        refundPolicy:text(product.refundPolicySnapshot || "", 500),
        contact:text(product.contactSnapshot || "", 200)
      }
    };
  }

  if (["targetedGuestList", "audienceCampaign"].includes(type)) {
    const targetUserCount = Math.max(1, Math.min(100000, Math.floor(Number(payload.targetUserCount || 0))));
    return {
      amountCents:targetUserCount * 10,
      itemName:type === "targetedGuestList" ? "Targeted FloqR guest-list distribution" : "Targeted FloqR campaign distribution",
      description:`Targeted delivery to ${targetUserCount.toLocaleString("en-US")} patrons at $0.10 per patron.`,
      targetUserCount,
      floqrShareCents:targetUserCount * 10,
      venueShareCents:0,
      clubLocationId:text(payload.clubLocationId, 120)
    };
  }

  if (type === "smsNotifications" || type === "smsMessageBundle") {
    const {packForOrderType} = require("./messaging-credits");
    const pack = packForOrderType(type);
    return {
      amountCents:pack.priceCents,
      itemName:type === "smsNotifications" ? "SMS Notification Services ($10)" : "SMS messaging bundle ($10)",
      description:pack.description,
      floqrShareCents:pack.floqrProfitCents,
      venueShareCents:0,
      messagingCredits:pack.messagesPerPack,
      messagingChannel:"sms",
      twilioBudgetCents:pack.twilioBudgetCents,
      clubLocationId:text(payload.clubLocationId, 120)
    };
  }

  if (type === "whatsappNotifications" || type === "whatsappMessageBundle") {
    const {packForOrderType} = require("./messaging-credits");
    const pack = packForOrderType(type);
    return {
      amountCents:pack.priceCents,
      itemName:type === "whatsappNotifications" ? "WhatsApp Notification Services ($10)" : "WhatsApp messaging bundle ($10)",
      description:pack.description,
      floqrShareCents:pack.floqrProfitCents,
      venueShareCents:0,
      messagingCredits:pack.messagesPerPack,
      messagingChannel:"whatsapp",
      twilioBudgetCents:pack.twilioBudgetCents,
      clubLocationId:text(payload.clubLocationId, 120)
    };
  }

  if (type === "rydrFare") {
    const fareCents = Math.max(50, Math.round(Number(payload.fareCents || 0)));
    if (!fareCents) throw new HttpsError("invalid-argument", "A RydR trip fare is required.");
    const clubId = text(payload.clubLocationId, 120);
    return {
      amountCents:fareCents,
      itemName:"RydR trip fare",
      description:"FLOQR RydR robotaxi trip fare. Payment is charged to FloqR via Stripe; vehicle dispatch remains simulated.",
      floqrShareCents:fareCents,
      venueShareCents:0,
      clubLocationId:clubId,
      paymentModel:"floqr-platform",
      pickupAddress:text(payload.pickupAddress, 300),
      destinationAddress:text(payload.destinationAddress, 300)
    };
  }

  if (type === "staffSchedulingSubscription") {
    const ownerType = text(payload.ownerType, 40);
    const ownerId = text(payload.ownerId || payload.clubLocationId, 160);
    if (!["club", "promoterCompany", "dj"].includes(ownerType) || !ownerId) {
      throw new HttpsError("invalid-argument", "Staff Scheduling requires ownerType (club|promoterCompany|dj) and ownerId.");
    }
    return {
      amountCents:2000,
      itemName:"FLOQR Staff Scheduling ($20/mo)",
      description:"Monthly subscription for staff and talent scheduling with Email/SMS/WhatsApp notify-and-approve. Clubs, promoting companies, and DJs only — not events.",
      floqrShareCents:2000,
      venueShareCents:0,
      paymentModel:"floqr-platform",
      billingInterval:"month",
      checkoutMode:"subscription",
      ownerType,
      ownerId,
      ownerName:text(payload.ownerName, 160),
      ownerKey:`${ownerType}:${ownerId}`,
      clubLocationId:ownerType === "club" ? ownerId : text(payload.clubLocationId, 120)
    };
  }

  if (type === "suprstrSlot") {
    // Legacy prepaid slot wallet (deprecated — use suprstarRequest per appearance).
    const slots = Math.max(1, Math.min(10, Math.floor(Number(payload.slots || 1))));
    const unitCents = 2000;
    return {
      amountCents:unitCents * slots,
      unitAmountCents:unitCents,
      quantity:slots,
      itemName:slots === 1 ? "floqCast live-stream slot ($20)" : `floqCast live-stream slots ×${slots} ($20 each)`,
      description:"One floqCast entitlement to live-stream device video to a FLOQR ShoutOut display. Consume one slot when Go Live succeeds. WebRTC go-live ships separately.",
      floqrShareCents:unitCents * slots,
      venueShareCents:0,
      paymentModel:"floqr-platform",
      product:"suprstrSlot",
      slotsGranted:slots,
      clubLocationId:text(payload.clubLocationId, 120)
    };
  }

  if (type === "suprstarRequest") {
    const requestId = text(payload.requestId, 120);
    if (!requestId) throw new HttpsError("invalid-argument", "A floqCast request id is required.");
    const reqSnap = await db.collection("suprstarRequests").doc(requestId).get();
    if (!reqSnap.exists) throw new HttpsError("not-found", "floqCast preview request not found.");
    const req = reqSnap.data() || {};
    if (!["preview", "awaiting_payment"].includes(text(req.status, 40))) {
      throw new HttpsError("failed-precondition", "This floqCast request is already paid or closed.");
    }
    const unitCents = 2000;
    const split = moneyParts(unitCents, SHOUTOUT_CLUB_SHARE_PERCENT);
    const clubLocationId = text(req.locationId, 120);
    const recipient = await optionalReadyRecipient("club", clubLocationId);
    return {
      amountCents:unitCents,
      unitAmountCents:unitCents,
      quantity:1,
      itemName:"floqCast live appearance ($20)",
      description: recipient
        ? "Payment via Stripe Checkout. After payment, the venue approves before Go live. Club share transfers to Connect."
        : "Payment is charged to FloqR. After payment, the venue approves before your camera goes to the floqCast board.",
      venueShareCents:split.venueShare,
      clubShareCents:split.venueShare,
      floqrShareCents:split.floqrShare,
      clubSharePercent:SHOUTOUT_CLUB_SHARE_PERCENT,
      paymentModel: recipient ? "destination-connect" : "floqr-platform",
      connectedAccountId: recipient?.accountId || "",
      product:"suprstarRequest",
      requestId,
      clubLocationId,
      referenceNumber:text(req.referenceNumber, 80)
    };
  }
  if (type === "vipReservation") {
    const holdId = text(payload.holdId, 120);
    const consentId = text(payload.consentId, 120);
    if (!holdId || !consentId) throw new HttpsError("invalid-argument", "VIP reserV needs holdId and consentId.");
    const holdSnap = await db.collection("vipHolds").doc(holdId).get();
    if (!holdSnap.exists) throw new HttpsError("not-found", "VIP hold not found.");
    const hold = holdSnap.data() || {};
    const clubLocationId = text(hold.clubLocationId, 120);
    const {loadClubPaymentSettings, loadClubStripeReady} = require("./vip-pos-functions").__vipPosHelpers;
    const paySettings = await loadClubPaymentSettings(clubLocationId);
    if (paySettings.paymentCollector === "clubPos") {
      throw new HttpsError(
        "failed-precondition",
        "This venue uses Club POS for VIP deposits. Confirm on Terms — payment opens on the POS tab at the door (Toast/SpotOn), not FloqR Stripe."
      );
    }
    if (paySettings.paymentCollector === "manualCsv" && Number(hold.amounts?.chargedCents || 0) <= 0) {
      throw new HttpsError(
        "failed-precondition",
        "No deposit to charge. Confirm the reservation in VIP reserV, then export CSV for your POS/accounting."
      );
    }
    const charged = Math.max(50, Math.round(Number(hold.amounts?.chargedCents || 0)));
    if (!charged) throw new HttpsError("failed-precondition", "VIP deposit amount is missing on this hold.");
    const label = text(hold.sectionLabel || hold.sectionId, 40);
    const club = text(hold.venueName || hold.clubLocationId, 80);
    const night = text(hold.night, 20);
    const included = Math.max(1, Math.floor(Number(hold.includedGuests || 1)));
    let paymentModel = "floqr-platform";
    let connectedAccountId = "";
    let floqrShareCents = charged;
    let venueShareCents = 0;
    let collectorLabel = "FloqMedia Stripe";
    if (paySettings.paymentCollector === "clubStripe") {
      const stripe = await loadClubStripeReady(clubLocationId);
      if (!stripe.transfersReady || !stripe.connectedAccountId) {
        throw new HttpsError("failed-precondition", "Club Stripe Connect is not ready for VIP deposits.");
      }
      paymentModel = "club-stripe-connect";
      connectedAccountId = stripe.connectedAccountId;
      floqrShareCents = 0;
      venueShareCents = charged;
      collectorLabel = "Club Stripe";
    }
    const currency = String(hold.amounts?.currency || "usd").trim().toLowerCase() || "usd";
    return {
      amountCents: charged,
      unitAmountCents: charged,
      currency,
      quantity: 1,
      itemName: `Table ${label} deposit — ${club}, ${night}`,
      description: `VIP reserV deposit (covers ${included} guests). Balance of minimum spend is due at the venue. Collector: ${collectorLabel}.`,
      floqrShareCents,
      venueShareCents,
      paymentModel,
      connectedAccountId,
      paymentCollector: paySettings.paymentCollector,
      product: "vipReservation",
      holdId,
      consentId,
      clubLocationId,
      venueName: club,
      night,
      sectionId: text(hold.sectionId, 80),
      sectionLabel: label
    };
  }
  if (type === "botDeeRoomTab") {
    const roomId = text(payload.roomId, 80);
    const closeId = text(payload.closeId, 80);
    if (!roomId || !closeId) throw new HttpsError("invalid-argument", "BOT DEE tab checkout needs roomId and closeId.");
    const tabSnap = await db.collection("botDeeRoomTabs").doc(roomId).get();
    if (!tabSnap.exists) throw new HttpsError("not-found", "Shared tab not found.");
    const tab = tabSnap.data() || {};
    if (text(tab.closeId, 80) !== closeId) throw new HttpsError("failed-precondition", "This tab checkout expired. Close the tab again.");
    const amount = Math.max(50, Math.round(Number(tab.closeAmountCents || payload.amountCents || 0)));
    const venue = text(tab.venueName || payload.venueName || "FLOQR", 80);
    return {
      amountCents: amount,
      unitAmountCents: amount,
      currency: "usd",
      quantity: 1,
      itemName: `BOT DEE shared tab — ${venue}`,
      description: "FloqR Stripe shared tab for a BOT DEE Mingl session. Receipt stays on the paying account.",
      floqrShareCents: amount,
      venueShareCents: 0,
      paymentModel: "floqr-platform",
      product: "botDeeRoomTab",
      roomId,
      closeId,
      clubLocationId: text(tab.venueId || payload.venueId, 80),
      venueName: venue
    };
  }
  if (type === "vipDoorPass") {
    // s3.5.090: the price is the venue's own setting, never the browser's. No price set means not on sale.
    const extra = require("./passes-extra");
    const door = extra.doorRequest(payload);
    if (!door.clubLocationId || !door.night) throw new HttpsError("invalid-argument", "Choose a venue and a night.");
    const price = await extra.doorPrice(db, door.clubLocationId);
    if (!price.priceCents) throw new HttpsError("failed-precondition", "This venue is not selling VIP Door Passes yet.");
    const {loadClubPaymentSettings, loadClubStripeReady} = require("./vip-pos-functions").__vipPosHelpers;
    const paySettings = await loadClubPaymentSettings(door.clubLocationId);
    if (paySettings.paymentCollector === "clubPos") {
      throw new HttpsError("failed-precondition", "This venue sells VIP Door Passes at the door.");
    }
    let connectedAccountId = "";
    if (paySettings.paymentCollector === "clubStripe") {
      const stripe = await loadClubStripeReady(door.clubLocationId);
      if (!stripe.transfersReady || !stripe.connectedAccountId) {
        throw new HttpsError("failed-precondition", "Club Stripe Connect is not ready for VIP Door Passes.");
      }
      connectedAccountId = stripe.connectedAccountId;
    }
    const club = (await db.collection("clubLocations").doc(door.clubLocationId).get()).data() || {};
    const venueName = text(club.locationName || club.name || door.clubLocationId, 80);
    const amount = price.priceCents * door.quantity;
    return {
      amountCents: amount,
      unitAmountCents: price.priceCents,
      currency: price.currency,
      quantity: door.quantity,
      itemName: `VIP Door Pass — ${venueName}, ${door.night}`,
      description: "Entry pass. It appears in your Passes Vault after payment.",
      floqrShareCents: connectedAccountId ? 0 : amount,
      venueShareCents: connectedAccountId ? amount : 0,
      paymentModel: connectedAccountId ? "club-stripe-connect" : "floqr-platform",
      connectedAccountId,
      product: "vipDoorPass",
      clubLocationId: door.clubLocationId,
      venueName,
      door
    };
  }
  if (type === "botDeeRoomShare") {
    // Amount was re-read from the Room doc by the validation step (never trusted from the client).
    const amount = Math.max(50, Math.round(Number(payload.amountCents || 0)));
    const title = text(payload.title, 120) || "BOT DEE Room";
    return {
      amountCents: amount,
      unitAmountCents: amount,
      currency: text(payload.currency, 3).toLowerCase() || "usd",
      quantity: 1,
      itemName: `${payload.isHost ? "Host share" : "Your share"} — ${title}`,
      description: `BOT DEE Room shared payment. Share ${(Number(payload.shareCents || 0) / 100).toFixed(2)} + FLOQR service fee ${(Number(payload.feeCents || 0) / 100).toFixed(2)}${Number(payload.coverCents || 0) ? ` + covered balance ${(Number(payload.coverCents) / 100).toFixed(2)}` : ""}. Refunds go back to this card.`,
      floqrShareCents: Math.max(0, Math.round(Number(payload.feeCents || 0))),
      venueShareCents: Math.max(0, amount - Math.round(Number(payload.feeCents || 0))),
      paymentModel: "floqr-platform",
      product: "botDeeRoomShare",
      roomId: text(payload.roomId, 80),
      venueName: title
    };
  }
  throw new HttpsError("invalid-argument", "Unsupported FLOQR checkout type.");
}

function stripeLineItem(order) {
  const productData = {
    name:order.itemName,
    description:order.description || "FLOQR order"
  };
  if (order.productSnapshot?.imageUrl && /^https:\/\//i.test(order.productSnapshot.imageUrl)) {
    productData.images = [order.productSnapshot.imageUrl];
  }
  return {
    price_data:{currency: String(order.currency || "usd").toLowerCase() || "usd", unit_amount:order.unitAmountCents || order.amountCents, product_data:productData},
    quantity:order.quantity || 1
  };
}

async function createOrderWithInventoryReservation(orderRef, order) {
  if (order.orderType !== "commerce") {
    await orderRef.set(order);
    return;
  }
  const productRef = db.collection("commerceProducts").doc(order.productId);
  const reservationExpiresAt = admin.firestore.Timestamp.fromMillis(Date.now() + COMMERCE_RESERVATION_SECONDS * 1000);
  await db.runTransaction(async transaction => {
    const productSnap = await transaction.get(productRef);
    if (!productSnap.exists || productSnap.data()?.active === false) throw new HttpsError("not-found", "This product is unavailable.");
    const available = Math.max(0, Math.floor(Number(productSnap.data()?.inventory || 0)));
    const quantity = Math.max(1, Math.floor(Number(order.quantity || 1)));
    if (available < quantity) throw new HttpsError("resource-exhausted", "This item no longer has enough inventory for the requested quantity.");
    transaction.set(productRef, {
      inventory:available - quantity,
      reservedInventory:admin.firestore.FieldValue.increment(quantity),
      updatedAt:admin.firestore.FieldValue.serverTimestamp()
    }, {merge:true});
    transaction.set(orderRef, {
      ...order,
      inventoryReserved:true,
      inventoryCommitted:false,
      inventoryReservationStatus:"held",
      inventoryReservationExpiresAt:reservationExpiresAt
    });
  });
}

async function releaseCommerceInventoryReservation(orderId, reason) {
  const orderRef = db.collection("serviceOrders").doc(orderId);
  await db.runTransaction(async transaction => {
    const orderSnap = await transaction.get(orderRef);
    if (!orderSnap.exists) return;
    const order = orderSnap.data() || {};
    if (order.orderType !== "commerce" || order.inventoryReserved !== true || order.inventoryCommitted === true || order.inventoryReservationStatus === "released") return;
    const quantity = Math.max(1, Math.floor(Number(order.quantity || 1)));
    const productRef = db.collection("commerceProducts").doc(order.productId);
    const productSnap = await transaction.get(productRef);
    if (productSnap.exists) {
      const available = Math.max(0, Math.floor(Number(productSnap.data()?.inventory || 0)));
      const reserved = Math.max(0, Math.floor(Number(productSnap.data()?.reservedInventory || 0)));
      transaction.set(productRef, {
        inventory:available + quantity,
        reservedInventory:Math.max(0, reserved - quantity),
        updatedAt:admin.firestore.FieldValue.serverTimestamp()
      }, {merge:true});
    }
    transaction.set(orderRef, {
      inventoryReserved:false,
      inventoryReservationStatus:"released",
      inventoryReleaseReason:text(reason, 80),
      inventoryReleasedAt:admin.firestore.FieldValue.serverTimestamp(),
      updatedAt:admin.firestore.FieldValue.serverTimestamp()
    }, {merge:true});
  });
}

const CHECKOUT_FEATURE_KEYS = Object.freeze({
  shoutout: "shoutOut",
  commerceProduct: "bartr",
  bartr: "bartr",
  marketplace: "bartr",
  rydrTrip: "rydr",
  robotaxi: "rydr",
  suprstarRequest: "floqCast",
  suprstrSlot: "floqCast",
  vipReservation: "vipReservations",
  vipDoorPass: "passes",
  botDeeRoomTab: "botDee",
  botDeeRoomShare: "botDee"
});

async function runCreateFloqrCheckoutSession(request) {
  const correlationId = text(request.data?.correlationId, 80) || `chk_${Date.now().toString(36)}`;
  const type = text(request.data?.orderType, 80);
  const logBase = {
    category:"checkout",
    correlationId,
    uid:request.auth?.uid || "",
    email:request.auth?.token?.email || "",
    details:{orderType:type}
  };
  try {
    if (!request.auth) throw new HttpsError("unauthenticated", "Sign in required.");
    const featureGateHelpers = require("./feature-gate-functions").__featureGateHelpers;
    if (type === "shoutout") await featureGateHelpers.assertPatronFeature(request.auth, "shoutOut");
    if (type === "commerceProduct" || type === "bartr" || type === "marketplace") await featureGateHelpers.assertPatronFeature(request.auth, "bartr");
    if (type === "rydrTrip" || type === "robotaxi") await featureGateHelpers.assertPatronFeature(request.auth, "rydr");
    const serviceFeatureKey = CHECKOUT_FEATURE_KEYS[type];
    if (serviceFeatureKey) await require("./feature-services-functions").__featureServiceHelpers.assertFeatureAccess(request.auth, serviceFeatureKey, request);
    const rawPayload = request.data?.payload && typeof request.data.payload === "object" ? request.data.payload : {};
    const payload = normalizeCheckoutPayload(type, rawPayload, request.auth);
    const clubGateId = text(payload.clubLocationId || payload.shoutout?.clubLocationId || payload.shoutout?.location, 120);
    if (clubGateId && type === "shoutout") await featureGateHelpers.assertClubFeature(clubGateId, "shoutOut");
    if (clubGateId && (type === "commerceProduct" || type === "bartr")) await featureGateHelpers.assertClubFeature(clubGateId, "bartrStores");
    if (type === "audienceCampaign") await requirePublisher(text(payload.entityId, 160), request.auth);
    if (["targetedGuestList", "smsNotifications", "smsMessageBundle", "whatsappNotifications", "whatsappMessageBundle"].includes(type)) {
      await requirePublisher(text(payload.clubLocationId, 160), request.auth);
    }
    if (type === "staffSchedulingSubscription") {
      const ownerType = text(payload.ownerType, 40);
      const ownerId = text(payload.ownerId || payload.clubLocationId, 160);
      if (ownerType === "club") await requirePublisher(ownerId, request.auth);
      else if (ownerType === "dj" && ownerId !== request.auth.uid) {
        throw new HttpsError("permission-denied", "DJs can only subscribe for their own scheduling calendar.");
      } else if (ownerType === "promoterCompany") {
        // Company managers subscribe under their company id; enforce ownership at entitlement write.
        if (!ownerId) throw new HttpsError("invalid-argument", "promoterCompany ownerId is required.");
      }
    }
    if (type === "suprstrSlot") {
      // Legacy prepaid slot wallet.
    }
    if (type === "suprstarRequest") {
      const requestId = text(payload.requestId, 120);
      if (!requestId) throw new HttpsError("invalid-argument", "requestId is required.");
      const reqSnap = await db.collection("suprstarRequests").doc(requestId).get();
      if (!reqSnap.exists) throw new HttpsError("not-found", "floqCast request not found.");
      const req = reqSnap.data() || {};
      if (req.broadcasterUid !== request.auth.uid) throw new HttpsError("permission-denied", "Not your floqCast request.");
      await featureGateHelpers.assertClubFeature(text(req.locationId, 120), "floqCast");
      await db.collection("suprstarRequests").doc(requestId).set({
        status:"awaiting_payment",
        updatedAt:admin.firestore.FieldValue.serverTimestamp()
      }, {merge:true});
    }
    if (type === "botDeeRoomTab") {
      await require("./feature-services-functions").__featureServiceHelpers.assertFeatureAccess(request.auth, "mingl", request);
      const roomId = text(payload.roomId, 80);
      const closeId = text(payload.closeId, 80);
      if (!roomId || !closeId) throw new HttpsError("invalid-argument", "BOT DEE tab checkout needs roomId and closeId.");
      const tabSnap = await db.collection("botDeeRoomTabs").doc(roomId).get();
      if (!tabSnap.exists) throw new HttpsError("not-found", "Shared tab not found.");
      const tab = tabSnap.data() || {};
      if (text(tab.closeId, 80) !== closeId) throw new HttpsError("failed-precondition", "This tab checkout expired. Close the tab again.");
      if (text(tab.closeUid, 80) !== request.auth.uid) throw new HttpsError("permission-denied", "Only the paying uid can check out this tab.");
      const opted = Array.isArray(tab.optedInUids) && tab.optedInUids.includes(request.auth.uid);
      if (!opted) throw new HttpsError("failed-precondition", "Opt in to the shared tab before paying. Nobody is charged without that OK.");
    }
    if (type === "botDeeRoomShare") {
      // s3.4.003: one Room SharedPayment line per Checkout. Only the line's own member, with their own pay token.
      const roomStore = require("./botdee-session-store");
      const ready = await roomStore.prepareShareCheckout({
        uid: request.auth.uid,
        roomId: text(payload.roomId, 80),
        payToken: text(payload.payToken, 40)
      });
      if (!ready.ok) {
        const roomCore = require("./botdee-session-core");
        throw new HttpsError("failed-precondition", roomCore.denialMessage(ready.error));
      }
      payload.roomId = ready.roomId;
      payload.payerUid = request.auth.uid;
      payload.amountCents = ready.amountCents;
      payload.currency = ready.currency;
      payload.title = ready.title;
      payload.isHost = ready.isHost === true;
      payload.shareCents = ready.shareCents;
      payload.feeCents = ready.feeCents;
      payload.coverCents = ready.coverCents;
    }
    if (type === "vipReservation") {
      const holdId = text(payload.holdId, 120);
      const consentId = text(payload.consentId, 120);
      if (!holdId || !consentId) throw new HttpsError("invalid-argument", "VIP reserV checkout needs holdId and consentId.");
      const holdSnap = await db.collection("vipHolds").doc(holdId).get();
      if (!holdSnap.exists) throw new HttpsError("not-found", "VIP hold not found.");
      const hold = holdSnap.data() || {};
      if (hold.uid !== request.auth.uid) throw new HttpsError("permission-denied", "Not your VIP hold.");
      if (hold.status !== "active") throw new HttpsError("failed-precondition", "This VIP hold is no longer active.");
      if (Number(hold.expiresAtMs || 0) <= Date.now()) throw new HttpsError("failed-precondition", "Your VIP hold expired. Pick the table again.");
      if (text(hold.consentId, 120) !== consentId) throw new HttpsError("failed-precondition", "Record Terms consent before paying the deposit.");
      const consentSnap = await db.collection("vipConsents").doc(consentId).get();
      if (!consentSnap.exists || consentSnap.data()?.uid !== request.auth.uid) {
        throw new HttpsError("failed-precondition", "VIP consent record missing.");
      }
      const {loadClubPaymentSettings} = require("./vip-pos-functions").__vipPosHelpers;
      const paySettings = await loadClubPaymentSettings(text(hold.clubLocationId, 120));
      if (paySettings.paymentCollector === "clubPos") {
        throw new HttpsError(
          "failed-precondition",
          "Club POS collector: use Confirm for POS — deposit and tab stay on Toast/SpotOn, not FloqR Checkout."
        );
      }
      await holdSnap.ref.set({
        status: "pendingPayment",
        checkoutStartedAtMs: Date.now(),
        updatedAtMs: Date.now(),
        paymentCollector: paySettings.paymentCollector
      }, {merge: true});
    }
    const summary = await describeOrder(type, payload);
    const orderRef = db.collection("serviceOrders").doc();
    const returnBase = safeReturnBase(request);
    const now = admin.firestore.FieldValue.serverTimestamp();
    const testFields = testPaymentFields(null, {});
    const invoiceNumber = `FLOQR-${new Date().toISOString().slice(0,10).replace(/-/g, "")}-${orderRef.id.slice(0,8).toUpperCase()}`;
    const order = {
      orderType:type,
      ownerUid:request.auth.uid,
      ownerEmail:text(request.auth.token?.email, 200),
      status:"checkout-created",
      paymentStatus:"unpaid",
      currency: String(summary.currency || "usd").toLowerCase() || "usd",
      ...summary,
      ...testFields,
      payload,
      correlationId,
      invoiceNumber,
      shippingStatus:type === "commerce" && summary.requiresShipping ? "awaiting-payment" : type === "commerce" && summary.productType !== "physical" ? "digital-delivery-pending" : "not-required",
      createdAt:now,
      updatedAt:now
    };
    if (type === "shoutout" && payload?.shoutout) {
      order.payload = {
        ...payload,
        shoutout:{
          ...payload.shoutout,
          actorEmail:text(payload.shoutout.submittedBy || request.auth.token?.email, 200).toLowerCase(),
          submittedByUid:text(payload.shoutout.submittedByUid || request.auth.uid, 120)
        }
      };
    }
    if (type === "shoutout" && payload?.shoutout) {
      order.receipt = buildTempShoutoutReceipt({
        shoutout:payload.shoutout,
        orderId:orderRef.id,
        invoiceNumber,
        amountCents:summary.amountCents
      });
      order.receiptStatus = "temp";
    }
    await createOrderWithInventoryReservation(orderRef, order);
    // The buyer's IP address goes only in the locked payment log, never on the order or receipt (ADR 0056).
    await paymentIps.tryRecordCheckout(request, orderRef.id, order);
    if (type === "shoutout" && payload?.shoutout) {
      await require("./shoutout-evidence-functions").recordSession(request, {
        shoutoutId:`stripe_${orderRef.id}`, action:"checkout_started", data:{...order.payload.shoutout, status:"checkout"}
      });
    }

    const rydrLoc = type === "rydrFare" ? text(payload.clubLocationId, 120) : "";
    const rydrLocQuery = rydrLoc ? `&location=${encodeURIComponent(rydrLoc)}` : "";
    const isSubscription = summary.checkoutMode === "subscription" || type === "staffSchedulingSubscription";
    const params = {
      mode:isSubscription ? "subscription" : "payment",
      success_url:type === "rydrFare"
        ? `${returnBase}pickup.html?rydrPaid=1&order=${encodeURIComponent(orderRef.id)}${rydrLocQuery}&session_id={CHECKOUT_SESSION_ID}`
        : (type === "suprstarRequest" || type === "botDeeRoomShare")
          ? `${returnBase}payment-return.html?order=${encodeURIComponent(orderRef.id)}&session_id={CHECKOUT_SESSION_ID}&popup=1`
          : type === "vipReservation"
            ? `${returnBase}${payload && payload.botDeePopout ? "botdee-vip-popout.html" : "vip.html"}?${payload && payload.botDeePopout ? "kind=paid&" : "vipPaid=1&"}order=${encodeURIComponent(orderRef.id)}&session_id={CHECKOUT_SESSION_ID}`
            : `${returnBase}payment-return.html?order=${encodeURIComponent(orderRef.id)}&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url:type === "rydrFare"
        ? `${returnBase}pickup.html?rydrCancelled=1&order=${encodeURIComponent(orderRef.id)}${rydrLocQuery}`
        : (type === "suprstarRequest" || type === "botDeeRoomShare")
          ? `${returnBase}payment-return.html?order=${encodeURIComponent(orderRef.id)}&cancelled=1&popup=1`
          : type === "vipReservation"
            ? `${returnBase}${payload && payload.botDeePopout ? "botdee-vip-popout.html?kind=payCancel" : "vip.html?vipCancelled=1"}&order=${encodeURIComponent(orderRef.id)}`
            : `${returnBase}payment-return.html?order=${encodeURIComponent(orderRef.id)}&cancelled=1`,
      client_reference_id:orderRef.id,
      metadata:{orderId:orderRef.id, orderType:type, ownerUid:request.auth.uid, correlationId, ownerKey:text(summary.ownerKey, 220)},
      billing_address_collection:"auto",
      line_items:isSubscription
        ? [{
          price_data:{
            currency:"usd",
            unit_amount:summary.amountCents,
            recurring:{interval:"month"},
            product_data:{
              name:summary.itemName,
              description:summary.description || "FLOQR Staff Scheduling"
            }
          },
          quantity:1
        }]
        : [stripeLineItem(order)]
    };
    if (!isSubscription) {
      params.payment_intent_data = {metadata:{orderId:orderRef.id, orderType:type, ownerUid:request.auth.uid, correlationId}};
    } else {
      params.subscription_data = {
        metadata:{orderId:orderRef.id, orderType:type, ownerUid:request.auth.uid, correlationId, ownerKey:text(summary.ownerKey, 220), ownerType:text(summary.ownerType, 40), ownerId:text(summary.ownerId, 160)}
      };
    }
    if (order.ownerEmail) params.customer_email = order.ownerEmail;
    if (type === "commerce" && summary.requiresShipping) {
      params.shipping_address_collection = {allowed_countries:["US"]};
    }
    if (type === "commerce" || type === "shoutout") {
      params.expires_at = Math.floor(Date.now() / 1000) + (type === "commerce" ? COMMERCE_RESERVATION_SECONDS : SHOUTOUT_CHECKOUT_EXPIRY_SECONDS);
    }
    if (!isSubscription) applyDestinationCharge(params, summary);
    let session;
    try {
      session = await stripeClient().checkout.sessions.create(params, {idempotencyKey:`floqr-checkout-${orderRef.id}`});
    } catch (error) {
      if (type === "commerce") await releaseCommerceInventoryReservation(orderRef.id, "checkout-session-create-failed");
      await orderRef.set({
        status:"checkout-failed",
        checkoutErrorCode:text(error?.code || error?.type || "stripe_error", 80),
        checkoutErrorMessage:text(error?.message || "stripe_error", 500),
        updatedAt:admin.firestore.FieldValue.serverTimestamp()
      }, {merge:true});
      await writeAppLog({
        ...logBase,
        level:"error",
        action:"stripe_session_create_failed",
        message:error?.message || "Stripe could not create checkout.",
        details:{...logBase.details, orderId:orderRef.id, ...callableErrorFields(error), stripeCode:error?.code || error?.type || ""}
      });
      throw new HttpsError("internal", "Stripe could not create checkout. Please try again.");
    }
    await orderRef.set({stripeCheckoutSessionId:session.id, checkoutUrl:session.url, updatedAt:admin.firestore.FieldValue.serverTimestamp()}, {merge:true});
    await writeAppLog({
      ...logBase,
      level:"info",
      action:"checkout_session_created",
      message:`Checkout session created for ${summary.itemName || type}`,
      details:{...logBase.details, orderId:orderRef.id, amountCents:summary.amountCents, clubLocationId:summary.clubLocationId || "", template:text(payload?.shoutout?.template, 80)}
    });
    return {orderId:orderRef.id, checkoutUrl:session.url, amountCents:summary.amountCents, currency:"usd", correlationId};
  } catch (error) {
    if (!(error instanceof HttpsError)) {
      await writeAppLog({
        ...logBase,
        level:"error",
        action:"checkout_unexpected_failure",
        message:error?.message || "Unexpected checkout failure",
        details:{...logBase.details, ...callableErrorFields(error)}
      });
      throw new HttpsError("internal", "Checkout failed unexpectedly. Please try again.");
    }
    await writeAppLog({
      ...logBase,
      level:"error",
      action:"checkout_rejected",
      message:error.message,
      details:{...logBase.details, ...callableErrorFields(error), template:text(request.data?.payload?.shoutout?.template, 80), clubLocationId:text(request.data?.payload?.clubLocationId || request.data?.payload?.shoutout?.clubLocationId, 120)}
    });
    throw error;
  }
}

exports.createFloqrCheckoutSession = onCall({
  region:"us-central1",
  secrets:[STRIPE_SECRET_KEY],
  timeoutSeconds:30,
  memory:"256MiB"
}, runCreateFloqrCheckoutSession);

/** FloqR + BOT DEE headless ShoutOut: compose from club + message, then Stripe or pending submit. */
exports.createHeadlessShoutOutCheckout = onCall({
  region:"us-central1",
  secrets:[STRIPE_SECRET_KEY],
  timeoutSeconds:30,
  memory:"256MiB"
}, async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in required.");
  const tools = require("./bot-dee-tools");
  return tools.startShoutOutCheckout(request.data || {}, request);
});


async function cancelUnpaidOrder(orderId, authContext, reason = "cancelled") {
  const id = text(orderId, 120);
  if (!id) throw new HttpsError("invalid-argument", "An order id is required.");
  const ref = db.collection("serviceOrders").doc(id);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError("not-found", "Checkout order was not found.");
  const order = snap.data() || {};
  const master = await isMasterAdminAuth(authContext);
  if (!master && order.ownerUid !== authContext.uid) throw new HttpsError("permission-denied", "You can only cancel your own unpaid checkout.");
  if (order.paymentStatus === "paid") throw new HttpsError("failed-precondition", "Paid orders cannot be cancelled from this tool.");
  if (!UNPAID_CLEARABLE_STATUSES.has(String(order.status || ""))) {
    throw new HttpsError("failed-precondition", `Order status ${order.status || "unknown"} cannot be cleared.`);
  }
  const sessionId = text(order.stripeCheckoutSessionId, 200);
  let stripeExpired = false;
  if (sessionId) {
    try {
      await stripeClient().checkout.sessions.expire(sessionId);
      stripeExpired = true;
    } catch (error) {
      // Already expired/completed sessions are fine to clear locally.
      console.warn("Stripe session expire skipped", {orderId:id, code:error?.code || error?.type || ""});
    }
  }
  if (order.orderType === "commerce" && order.inventoryReserved && !order.inventoryCommitted) {
    await releaseCommerceInventoryReservation(id, reason);
  }
  await ref.set({
    status:"checkout-cancelled",
    paymentStatus:"unpaid",
    cancelledAt:admin.firestore.FieldValue.serverTimestamp(),
    cancelledByUid:authContext.uid || "",
    cancelReason:text(reason, 120),
    stripeSessionExpired:stripeExpired,
    updatedAt:admin.firestore.FieldValue.serverTimestamp()
  }, {merge:true});
  await writeAppLog({
    level:"info",
    category:"checkout",
    action:"checkout_cancelled",
    message:`Cancelled unpaid checkout ${id}`,
    uid:authContext.uid || "",
    email:authContext.token?.email || "",
    details:{orderId:id, orderType:order.orderType || "", reason, stripeExpired, previousStatus:order.status || ""}
  });
  return {orderId:id, cancelled:true, stripeExpired};
}

exports.getFloqrClubCheckoutReadiness = onCall({
  region:"us-central1",
  secrets:[STRIPE_SECRET_KEY],
  timeoutSeconds:30,
  memory:"256MiB"
}, async request => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in required.");
  const clubLocationId = text(request.data?.clubLocationId, 120);
  if (!clubLocationId) throw new HttpsError("invalid-argument", "A club is required.");
  try {
    const recipient = await trustedConnectRecipient("club", clubLocationId);
    await writeAppLog({
      level:"info",
      category:"stripe",
      action:"club_checkout_readiness",
      message:`Club ${clubLocationId} is ready for paid checkout`,
      uid:request.auth.uid,
      email:request.auth.token?.email || "",
      details:{clubLocationId, capabilityStatus:recipient.capabilityStatus, transfersReady:true}
    });
    return {
      ready:true,
      transfersReady:true,
      capabilityStatus:recipient.capabilityStatus,
      livemode:!!recipient.livemode,
      clubLocationId
    };
  } catch (error) {
    const message = error?.message || "Club payouts are not ready.";
    await writeAppLog({
      level:"warn",
      category:"stripe",
      action:"club_checkout_not_ready",
      message,
      uid:request.auth.uid,
      email:request.auth.token?.email || "",
      details:{clubLocationId, ...callableErrorFields(error)}
    });
    return {
      ready:false,
      transfersReady:false,
      capabilityStatus:"unavailable",
      clubLocationId,
      message,
      code:error?.code || "failed-precondition"
    };
  }
});

exports.cancelFloqrCheckoutOrder = onCall({
  region:"us-central1",
  secrets:[STRIPE_SECRET_KEY],
  timeoutSeconds:30,
  memory:"256MiB"
}, async request => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in required.");
  return cancelUnpaidOrder(request.data?.orderId, request.auth, text(request.data?.reason, 120) || "user-cancelled");
});

async function canSandboxRefundOrder(authContext, order = {}) {
  if (await isMasterAdminAuth(authContext)) return true;
  const clubId = text(order.clubLocationId, 120);
  if (clubId && await canManageClubFinances(clubId, authContext)) return true;
  return false;
}

/** Test-mode only. Live Stripe refunds stay launch-gated. */
exports.refundFloqrCheckoutOrder = onCall({
  region:"us-central1",
  secrets:[STRIPE_SECRET_KEY],
  timeoutSeconds:60,
  memory:"256MiB"
}, async request => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in required.");
  if (!isStripeTestMode()) {
    throw new HttpsError("failed-precondition", "Sandbox refunds are only available while Stripe is in test mode.");
  }
  const orderId = text(request.data?.orderId, 160);
  if (!orderId) throw new HttpsError("invalid-argument", "orderId is required.");
  const reason = text(request.data?.reason, 200) || "sandbox-refund";
  const ref = db.collection("serviceOrders").doc(orderId);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError("not-found", "Order not found.");
  const order = snap.data() || {};
  if (!(await canSandboxRefundOrder(request.auth, order))) {
    throw new HttpsError("permission-denied", "Master Admin or Club Admin for this venue is required.");
  }
  if (text(order.paymentStatus, 40) !== "paid") {
    throw new HttpsError("failed-precondition", "Only paid sandbox orders can be refunded.");
  }
  if (order.stripeLivemode === true) {
    throw new HttpsError("failed-precondition", "Live Stripe charges cannot be refunded with this sandbox tool.");
  }
  const paymentIntentId = text(order.stripePaymentIntentId, 200);
  if (!paymentIntentId) throw new HttpsError("failed-precondition", "This order has no Stripe payment intent to refund.");
  const refundParams = {
    payment_intent: paymentIntentId,
    reason: "requested_by_customer",
    refund_application_fee: true,
    metadata: {orderId, refundedByUid: request.auth.uid, sandbox: "1", reason}
  };
  if (text(order.connectedAccountId, 160)) refundParams.reverse_transfer = true;
  let refund;
  try {
    refund = await stripeClient().refunds.create(refundParams, {idempotencyKey: `floqr-sandbox-refund-${orderId}`});
  } catch (error) {
    console.error("Sandbox Stripe refund failed", {orderId, errorCode: error?.code || error?.type || "stripe_error"});
    throw new HttpsError("internal", "Stripe could not refund this sandbox order.");
  }
  const now = admin.firestore.FieldValue.serverTimestamp();
  await db.runTransaction(async tx => {
    const latest = await tx.get(ref);
    if (!latest.exists) return;
    const current = latest.data() || {};
    const computed = payoutRecoveryAfterRefund(current, {reverseTransfer: !!refundParams.reverse_transfer});
    tx.set(ref, {
      paymentStatus: "refunded",
      status: "refunded",
      stripeRefundId: text(refund.id, 200),
      refundedAt: now,
      refundReason: reason,
      refundedByUid: request.auth.uid,
      payoutRecoveryStatus: lockPayoutRecoveryStatus(current.payoutRecoveryStatus, computed),
      updatedAt: now
    }, {merge: true});
  });
  if (order.orderType === "vipDoorPass") {
    await require("./passes-functions").__passesHelpers.voidPassesForReservation(`order:${orderId}`, {reason: "cancelledRefunded", byUid: request.auth.uid});
  }
  await writeAppLog({
    level: "info",
    category: "stripe",
    action: "sandbox_refund",
    message: `Sandbox refund ${refund.id} for order ${orderId}`,
    uid: request.auth.uid,
    email: request.auth.token?.email || "",
    details: {orderId, refundId: refund.id, amountCents: refund.amount, reverseTransfer: !!refundParams.reverse_transfer}
  });
  return {ok: true, orderId, refundId: refund.id, amountCents: refund.amount};
});

/** Client-side fallback when Stripe webhook fulfillment is delayed or missed. */
exports.confirmFloqrCheckoutSession = onCall({
  region:"us-central1",
  secrets:[STRIPE_SECRET_KEY],
  timeoutSeconds:30,
  memory:"256MiB"
}, async request => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in required.");
  const orderId = text(request.data?.orderId, 160);
  if (!orderId) throw new HttpsError("invalid-argument", "orderId is required.");
  const ref = db.collection("serviceOrders").doc(orderId);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError("not-found", "Order not found.");
  const order = snap.data() || {};
  if (order.ownerUid !== request.auth.uid && !await isMasterAdminAuth(request.auth)) {
    throw new HttpsError("permission-denied", "Not your order.");
  }

  async function ensureFloqCastQueue(orderRow = {}) {
    if (text(orderRow.orderType, 80) !== "suprstarRequest") return {requestId:"", status:""};
    const requestId = text(orderRow.payload?.requestId || orderRow.requestId, 120);
    if (!requestId) return {requestId:"", status:""};
    const reqRef = db.collection("suprstarRequests").doc(requestId);
    const reqSnap = await reqRef.get();
    if (!reqSnap.exists) return {requestId, status:""};
    const req = reqSnap.data() || {};
    const status = text(req.status, 40);
    if (req.paymentStatus === "paid" && ["pending_approval", "approved", "live", "ended", "rejected"].includes(status)) {
      return {requestId, status};
    }
    const now = admin.firestore.FieldValue.serverTimestamp();
    await reqRef.set({
      paymentStatus:"paid",
      status: ["approved", "live", "ended", "rejected"].includes(status) ? status : "pending_approval",
      serviceOrderId:orderId,
      paidAt:req.paidAt || now,
      amountCents:Math.max(0, Math.round(Number(orderRow.amountCents || 2000))),
      updatedAt:now
    }, {merge:true});
    return {requestId, status:"pending_approval"};
  }

  if (order.paymentStatus === "paid" && order.stripeFulfillmentComplete === true) {
    const repaired = await ensureFloqCastQueue(order);
    return {
      ok: true,
      paymentStatus: "paid",
      fulfillmentStatus: text(order.fulfillmentStatus, 80) || "suprstar-pending-approval",
      orderType: text(order.orderType, 80),
      requestId: repaired.requestId || text(order.payload?.requestId, 120),
      requestStatus: repaired.status,
      alreadyFulfilled: true
    };
  }
  const sessionId = text(request.data?.sessionId, 200) || text(order.stripeCheckoutSessionId, 200);
  if (!sessionId) throw new HttpsError("failed-precondition", "Stripe session id is missing.");
  const stripe = new Stripe(STRIPE_SECRET_KEY.value(), {apiVersion: STRIPE_API_VERSION});
  const session = await retrieveCheckoutSessionForReceipt(stripe, sessionId);
  const sessionOrderId = text(session.metadata?.orderId || session.client_reference_id, 160);
  if (sessionOrderId && sessionOrderId !== orderId) {
    throw new HttpsError("failed-precondition", "Stripe session does not match this order.");
  }
  const paid = session.payment_status === "paid"
    || (session.mode === "subscription" && ["paid", "no_payment_required"].includes(session.payment_status));
  if (!paid) {
    return {
      ok: false,
      paymentStatus: text(session.payment_status || order.paymentStatus, 40),
      orderType: text(order.orderType, 80),
      message: "Stripe has not marked this checkout as paid yet."
    };
  }
  await finalizePaidOrder(orderId, session);
  const fresh = await ref.get();
  const updated = fresh.exists ? fresh.data() || {} : {};
  const repaired = await ensureFloqCastQueue(updated);
  await writeAppLog({
    level: "info",
    category: "checkout",
    action: "checkout_confirmed_client",
    message: `Client confirmed paid checkout ${orderId}`,
    uid: request.auth.uid,
    email: request.auth.token?.email || "",
    details: {
      orderId,
      orderType: updated.orderType || "",
      requestId: repaired.requestId || updated.payload?.requestId || "",
      fulfillmentStatus: updated.fulfillmentStatus || "",
      requestStatus: repaired.status || ""
    }
  });
  return {
    ok: true,
    paymentStatus: text(updated.paymentStatus, 40) || "paid",
    fulfillmentStatus: text(updated.fulfillmentStatus, 80),
    orderType: text(updated.orderType, 80),
    requestId: repaired.requestId || text(updated.payload?.requestId, 120),
    requestStatus: repaired.status,
    alreadyFulfilled: false
  };
});

/** Master/club admin: push paid but stuck suprstar orders into the venue approval queue. */
exports.repairFloqCastPaidOrders = onCall({
  region:"us-central1",
  timeoutSeconds:60,
  memory:"256MiB"
}, async request => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in required.");
  const locationId = text(request.data?.locationId || request.data?.clubLocationId, 120);
  const isMaster = await isMasterAdminAuth(request.auth);
  if (!isMaster) {
    if (!locationId) throw new HttpsError("invalid-argument", "locationId is required.");
    // Reuse club manager check via clubLocations fields.
    const snap = await db.collection("clubLocations").doc(locationId).get();
    const row = snap.exists ? snap.data() || {} : {};
    const uid = request.auth.uid;
    const email = text(request.auth.token?.email, 200).toLowerCase();
    const ok = (Array.isArray(row.adminUids) && row.adminUids.includes(uid))
      || (Array.isArray(row.masterAdminUids) && row.masterAdminUids.includes(uid))
      || (email && Array.isArray(row.adminEmails) && row.adminEmails.map(e => String(e).toLowerCase()).includes(email));
    if (!ok) throw new HttpsError("permission-denied", "Club Admin access required.");
  }
  let query = db.collection("serviceOrders").where("orderType", "==", "suprstarRequest").limit(200);
  const orderSnap = await query.get();
  const now = admin.firestore.FieldValue.serverTimestamp();
  let repaired = 0;
  let scanned = 0;
  const refs = [];
  for (const doc of orderSnap.docs) {
    const order = doc.data() || {};
    if (text(order.paymentStatus, 40) !== "paid") continue;
    const requestId = text(order.payload?.requestId || order.requestId, 120);
    if (!requestId) continue;
    const reqRef = db.collection("suprstarRequests").doc(requestId);
    const reqSnap = await reqRef.get();
    if (!reqSnap.exists) continue;
    const req = reqSnap.data() || {};
    scanned += 1;
    if (locationId && text(req.locationId, 120) !== locationId) continue;
    const status = text(req.status, 40);
    // Already finished or already in the approval/live path — do not count as repaired.
    if (["ended", "rejected"].includes(status)) continue;
    if (req.paymentStatus === "paid" && ["pending_approval", "approved", "live"].includes(status)) continue;
    const nextStatus = ["approved", "live"].includes(status) ? status : "pending_approval";
    await reqRef.set({
      paymentStatus:"paid",
      status: nextStatus,
      serviceOrderId:doc.id,
      paidAt:req.paidAt || order.paidAt || now,
      amountCents:Math.max(0, Math.round(Number(order.amountCents || 2000))),
      updatedAt:now
    }, {merge:true});
    if (order.stripeFulfillmentComplete !== true || text(order.fulfillmentStatus, 80) !== "suprstar-pending-approval") {
      await doc.ref.set({
        stripeFulfillmentComplete:true,
        fulfillmentStatus:"suprstar-pending-approval",
        fulfilledRecordId:requestId,
        updatedAt:now
      }, {merge:true});
    }
    repaired += 1;
    refs.push({orderId:doc.id, requestId, locationId:text(req.locationId, 120), referenceNumber:text(req.referenceNumber, 80), status: nextStatus});
  }
  return {ok:true, scanned, repaired, refs};
});

exports.clearUnpaidFloqrCheckouts = onCall({
  region:"us-central1",
  secrets:[STRIPE_SECRET_KEY],
  timeoutSeconds:120,
  memory:"512MiB"
}, async request => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in required.");
  if (!await isMasterAdminAuth(request.auth)) throw new HttpsError("permission-denied", "Master admin access is required.");
  const snap = await db.collection("serviceOrders").where("paymentStatus", "==", "unpaid").limit(200).get();
  let cleared = 0;
  let skipped = 0;
  const errors = [];
  for (const doc of snap.docs) {
    const order = doc.data() || {};
    if (!UNPAID_CLEARABLE_STATUSES.has(String(order.status || ""))) {
      skipped += 1;
      continue;
    }
    try {
      await cancelUnpaidOrder(doc.id, request.auth, "master-admin-clear");
      cleared += 1;
    } catch (error) {
      skipped += 1;
      errors.push({orderId:doc.id, message:error?.message || String(error)});
    }
  }
  await writeAppLog({
    level:"info",
    category:"checkout",
    action:"bulk_clear_unpaid",
    message:`Master admin cleared ${cleared} unpaid checkout(s)`,
    uid:request.auth.uid,
    email:request.auth.token?.email || "",
    details:{cleared, skipped, errorCount:errors.length, errors:errors.slice(0, 20)}
  });
  return {cleared, skipped, errors:errors.slice(0, 20)};
});

exports.purgePendingShoutoutQueues = onCall({
  region:"us-central1",
  secrets:[STRIPE_SECRET_KEY],
  timeoutSeconds:300,
  memory:"512MiB"
}, async request => {
  const {assertSos2faSession, writeEntityManagementAudit} = require("./sos2fa-functions");
  const {email: actorEmail, sessionId} = await assertSos2faSession(request);
  const confirm = text(request.data?.confirm, 40).toLowerCase();
  if (confirm !== "purge") {
    throw new HttpsError("invalid-argument", 'Type confirm:"purge" to purge all pending ShoutOut queues.');
  }

  const stripe = stripeClient();
  const now = admin.firestore.FieldValue.serverTimestamp();
  const summary = {scanned:0, purged:0, refunded:0, skippedPaidNoIntent:0, errors:[]};
  const pendingSnap = await db.collection("shoutouts").where("status", "==", "pending").limit(400).get();
  summary.scanned = pendingSnap.size;

  for (const doc of pendingSnap.docs) {
    const shoutout = doc.data() || {};
    const shoutoutId = doc.id;
    try {
      const paymentStatus = text(shoutout.paymentStatus, 40).toLowerCase();
      const amountCents = Math.max(0, Math.round(Number(shoutout.amountCents || shoutout.priceCents || shoutout.receipt?.amountCents || 0)));
      let paymentIntentId = text(shoutout.stripePaymentIntentId || shoutout.receipt?.stripePaymentIntentId, 200);
      let orderId = text(shoutout.serviceOrderId, 160);
      let order = null;

      if (orderId) {
        const orderSnap = await db.collection("serviceOrders").doc(orderId).get();
        if (orderSnap.exists) {
          order = orderSnap.data() || {};
          paymentIntentId = paymentIntentId || text(order.stripePaymentIntentId, 200);
        }
      } else if (paymentIntentId) {
        const orderSnap = await db.collection("serviceOrders").where("stripePaymentIntentId", "==", paymentIntentId).limit(1).get();
        if (!orderSnap.empty) {
          orderId = orderSnap.docs[0].id;
          order = orderSnap.docs[0].data() || {};
        }
      }

      const looksPaid = paymentStatus === "paid" || amountCents > 0 || !!paymentIntentId || !!orderId;
      let refundId = "";
      let refundAmountCents = 0;

      if (looksPaid) {
        if (!paymentIntentId) {
          summary.skippedPaidNoIntent += 1;
          summary.errors.push({shoutoutId, message:"Paid pending ShoutOut has no Stripe payment intent; marked purged without refund."});
        } else if (["refunded", "partially-refunded"].includes(paymentStatus) || text(order?.paymentStatus, 40).toLowerCase() === "refunded") {
          refundId = text(order?.stripeRefundId || shoutout.stripeRefundId, 160);
          refundAmountCents = Math.max(0, Math.round(Number(order?.refundAmountCents || amountCents || 0)));
        } else {
          const refund = await stripe.refunds.create({
            payment_intent: paymentIntentId,
            reason: "requested_by_customer",
            metadata: {
              floqrAction: "purge_pending_shoutout_queues",
              shoutoutId,
              orderId: orderId || "",
              actorEmail
            }
          }, {idempotencyKey: `purge-pending-${shoutoutId}`.slice(0, 255)});
          refundId = text(refund.id, 160);
          refundAmountCents = Math.max(0, Math.round(Number(refund.amount || amountCents || 0)));
          summary.refunded += 1;
        }
      }

      await doc.ref.set({
        status: "purged",
        paymentStatus: looksPaid ? "refunded" : (paymentStatus || "unpaid"),
        purgedAt: now,
        purgedByUid: request.auth.uid,
        purgedByEmail: actorEmail,
        purgeReason: "super-admin-purge-all-pending-queues",
        stripeRefundId: refundId || shoutout.stripeRefundId || "",
        refundAmountCents: refundAmountCents || shoutout.refundAmountCents || 0,
        refundedAt: refundId ? now : (shoutout.refundedAt || null),
        updatedAt: now
      }, {merge: true});

      if (orderId) {
        await db.collection("serviceOrders").doc(orderId).set({
          status: looksPaid ? "refunded" : "cancelled",
          paymentStatus: looksPaid ? "refunded" : text(order?.paymentStatus || "unpaid", 40),
          stripeRefundId: refundId || order?.stripeRefundId || "",
          refundAmountCents: refundAmountCents || order?.refundAmountCents || 0,
          refundStatus: looksPaid ? "full" : text(order?.refundStatus || "", 40),
          purgedAt: now,
          purgedByEmail: actorEmail,
          updatedAt: now
        }, {merge: true});
        await db.collection("paymentLedger").doc(orderId).set({
          paymentStatus: looksPaid ? "refunded" : text(order?.paymentStatus || "unpaid", 40),
          settlementStatus: looksPaid ? "refunded" : "cancelled",
          stripeRefundId: refundId || "",
          refundAmountCents: refundAmountCents || 0,
          purgedAt: now,
          updatedAt: now
        }, {merge: true});
      }

      summary.purged += 1;
    } catch (error) {
      summary.errors.push({shoutoutId, message: error?.message || String(error)});
    }
  }

  await writeEntityManagementAudit({
    uid: request.auth.uid,
    email: actorEmail,
    action: "purge_pending_shoutout_queues",
    detail: {
      scanned: summary.scanned,
      purged: summary.purged,
      refunded: summary.refunded,
      skippedPaidNoIntent: summary.skippedPaidNoIntent,
      errorCount: summary.errors.length
    },
    sessionId
  });

  await writeAppLog({
    level: "info",
    category: "entity-management",
    action: "purge_pending_shoutout_queues",
    message: `Super Admin purged ${summary.purged} pending ShoutOut(s); refunded ${summary.refunded}`,
    uid: request.auth.uid,
    email: actorEmail,
    details: summary
  });

  return summary;
});

exports.purgeFloqrTestPayments = onCall({
  region:"us-central1",
  secrets:[STRIPE_SECRET_KEY],
  timeoutSeconds:120,
  memory:"512MiB"
}, async request => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in required.");
  if (!await isMasterAdminAuth(request.auth)) throw new HttpsError("permission-denied", "Master admin access is required.");

  const deleted = {paymentLedger:0, serviceOrders:0, shoutouts:0};
  const errors = [];
  const removedOrderIds = new Set();

  const ledgerSnap = await db.collection("paymentLedger").where("isTestPayment", "==", true).limit(300).get();
  for (const doc of ledgerSnap.docs) {
    try {
      const row = doc.data() || {};
      await doc.ref.delete();
      deleted.paymentLedger += 1;
      if (row.fulfilledRecordId) {
        try {
          await db.collection("shoutouts").doc(row.fulfilledRecordId).delete();
          deleted.shoutouts += 1;
        } catch (error) {
          errors.push({type:"shoutout", id:row.fulfilledRecordId, message:error?.message || String(error)});
        }
      }
      try {
        await db.collection("serviceOrders").doc(doc.id).delete();
        removedOrderIds.add(doc.id);
        deleted.serviceOrders += 1;
      } catch (error) {
        errors.push({type:"serviceOrder", id:doc.id, message:error?.message || String(error)});
      }
    } catch (error) {
      errors.push({type:"paymentLedger", id:doc.id, message:error?.message || String(error)});
    }
  }

  // Also clear unpaid/failed test checkouts that never reached the ledger.
  const unpaidSnap = await db.collection("serviceOrders").where("isTestPayment", "==", true).limit(300).get();
  for (const doc of unpaidSnap.docs) {
    if (removedOrderIds.has(doc.id)) continue;
    try {
      await doc.ref.delete();
      deleted.serviceOrders += 1;
    } catch (error) {
      errors.push({type:"serviceOrder", id:doc.id, message:error?.message || String(error)});
    }
  }

  await writeAppLog({
    level:"info",
    category:"checkout",
    action:"purge_test_payments",
    message:`Master admin purged Stripe test payments`,
    uid:request.auth.uid,
    email:request.auth.token?.email || "",
    details:{deleted, errorCount:errors.length, errors:errors.slice(0, 20)}
  });
  return {deleted, errors:errors.slice(0, 20)};
});

async function finalizePaidOrder(orderId, session) {
  const ref = db.collection("serviceOrders").doc(orderId);
  const snap = await ref.get();
  if (!snap.exists) return;
  const order = snap.data() || {};
  if (order.paymentStatus === "paid" && order.stripeFulfillmentComplete === true) return;
  const paidAt = order.paidAt || admin.firestore.FieldValue.serverTimestamp();
  const shipping = session?.shipping_details || session?.collected_information?.shipping_details || null;
  const testFields = testPaymentFields(session, order);
  const cardFields = cardFieldsFromSession(session, order);
  await ref.set({
    status:"paid",
    paymentStatus:"paid",
    paidAt,
    updatedAt:paidAt,
    stripeCheckoutSessionId:session?.id || order.stripeCheckoutSessionId || "",
    stripePaymentIntentId:session?.payment_intent || "",
    customerEmail:session?.customer_details?.email || order.ownerEmail || "",
    // Two-letter billing country from Stripe, for sales tax. No address.
    customerCountry:text(session?.customer_details?.address?.country || order.customerCountry, 2).toUpperCase(),
    shippingDetails:shipping || null,
    shippingStatus:order.orderType === "commerce" && order.requiresShipping ? "paid-awaiting-fulfillment" : order.shippingStatus,
    ...testFields,
    ...cardFields
  }, {merge:true});

  if (order.orderType === "shoutout" && order.payload?.shoutout) {
    // An order started before s3.6.055 may still carry an IP address; the daily clean-up moves it to the payment log.
    const {clientIp:_clientIp, ipSource:_ipSource, submitterIp:_submitterIp, ...shoutout} = order.payload.shoutout;
    const shoutoutRef = db.collection("shoutouts").doc(`stripe_${orderId}`);
    const clubShareCents = Number(order.clubShareCents ?? order.venueShareCents ?? 0);
    const floqrShareCents = Number(order.floqrShareCents || 0);
    const paidAtIso = formatPaidAt(new Date());
    const finalReceipt = promoteShoutoutReceipt(order.receipt || buildTempShoutoutReceipt({
      shoutout,
      orderId,
      invoiceNumber:order.invoiceNumber || "",
      amountCents:order.amountCents,
      cardLast4: cardFields.cardLast4 || order.cardLast4 || "",
      cardBrand: cardFields.cardBrand || order.cardBrand || ""
    }), {
      paidAt,
      paidAtIso,
      stripeCheckoutSessionId:session?.id || order.stripeCheckoutSessionId || "",
      stripePaymentIntentId:session?.payment_intent || order.stripePaymentIntentId || "",
      invoiceNumber:order.invoiceNumber || "",
      amountCents:order.amountCents,
      currency:order.currency || "usd",
      shoutoutId:shoutoutRef.id,
      itemName: text(order.itemName, 160),
      cardLast4: cardFields.cardLast4 || order.cardLast4 || "",
      cardBrand: cardFields.cardBrand || order.cardBrand || "",
      statusLabel: "Pending Location Approval"
    });
    await shoutoutRef.set({
      ...shoutout,
      status:"pending",
      paymentRequired:true,
      paymentStatus:"paid",
      paymentModel:order.paymentModel || "floqr-platform",
      serviceOrderId:orderId,
      invoiceNumber:order.invoiceNumber || "",
      venueShareCents:clubShareCents,
      clubShareCents,
      floqrShareCents,
      clubSharePercent:Number(order.clubSharePercent || SHOUTOUT_CLUB_SHARE_PERCENT),
      // Patron history wiring: always stamp owner identity (never rely on client-only fields).
      submittedByUid:text(shoutout.submittedByUid || order.ownerUid, 120) || text(order.ownerUid, 120),
      submittedBy:text(shoutout.submittedBy || order.ownerEmail || order.customerEmail, 200).toLowerCase(),
      actorEmail:text(shoutout.actorEmail || shoutout.submittedBy || order.ownerEmail || order.customerEmail, 200).toLowerCase(),
      submittedAt:paidAt,
      paidAt,
      paidAtIso,
      receipt:finalReceipt,
      ...testFields
    }, {merge:true});
    await ref.set({
      fulfilledRecordId:shoutoutRef.id,
      fulfillmentStatus:"submitted-for-club-approval",
      clubShareCents,
      settlementStatus:order.settlementStatus || "accrued-pending-payout",
      receipt:finalReceipt,
      receiptStatus:"final",
      paidAtIso
    }, {merge:true});
    await db.collection("paymentLedger").doc(orderId).set({
      orderId,
      orderType:"shoutout",
      paymentModel:order.paymentModel || "floqr-platform",
      clubLocationId:text(order.clubLocationId || shoutout.clubLocationId || shoutout.location, 120),
      ownerUid:text(order.ownerUid, 120),
      customerEmail:text(order.customerEmail || order.ownerEmail, 200),
      invoiceNumber:text(order.invoiceNumber, 80),
      itemName:text(order.itemName, 160),
      amountCents:Number(order.amountCents || 0),
      clubShareCents,
      floqrShareCents,
      clubSharePercent:Number(order.clubSharePercent || SHOUTOUT_CLUB_SHARE_PERCENT),
      currency:text(order.currency || "usd", 8) || "usd",
      paymentStatus:"paid",
      settlementStatus:order.settlementStatus || "accrued-pending-payout",
      fulfilledRecordId:shoutoutRef.id,
      stripeCheckoutSessionId:text(session?.id || order.stripeCheckoutSessionId, 200),
      stripePaymentIntentId:text(session?.payment_intent || order.stripePaymentIntentId, 200),
      paidAt,
      paidAtIso,
      createdAt:paidAt,
      updatedAt:paidAt,
      ...testFields
    }, {merge:true});
    try {
      const alreadyNotified = !!order.headlessClubInboxAt;
      if (!alreadyNotified && (shoutout.headless === true || shoutout.source === "headless")) {
        const tools = require("./bot-dee-tools");
        const locId = text(order.clubLocationId || shoutout.clubLocationId || shoutout.location, 120);
        const locSnap = locId ? await db.collection("clubLocations").doc(locId).get() : null;
        const venue = locSnap && locSnap.exists ? locSnap.data() || {} : {};
        await tools.notifyClubPendingHeadlessShoutOut({
          clubLocationId: locId,
          venue,
          shoutoutId: shoutoutRef.id,
          mainText: text(shoutout.mainText, 200),
          referenceNumber: text(shoutout.referenceNumber || order.invoiceNumber, 80),
          locationName: text(shoutout.locationName || venue.locationName || locId, 160)
        });
        await ref.set({headlessClubInboxAt: paidAt}, {merge: true});
      }
    } catch (notifyErr) {
      console.warn("headless paid club inbox skipped", notifyErr?.message || notifyErr);
    }
    try {
      let ownerPhone = "";
      if (order.ownerUid) {
        const userSnap = await db.collection("users").doc(order.ownerUid).get();
        ownerPhone = text(userSnap.data()?.phone || userSnap.data()?.smsPhone || "", 40);
      }
      // Pending paid ShoutOuts stay on Feature & Orders → Pending (no FloqR Inbox).
      // Completed (club-approved) receipts route to Inbox + email from Club Admin approve.
      const delivery = await deliverFinalPaidShoutoutReceipt({
        order:{...order, customerEmail:session?.customer_details?.email || order.customerEmail || order.ownerEmail || "", ...cardFields},
        receipt:finalReceipt,
        shoutoutId:shoutoutRef.id,
        sendgridApiKey:secretValueSafe(SENDGRID_API_KEY, "SENDGRID_API_KEY"),
        routeToInbox: false,
        sendEmail: false,
        twilio:{
          accountSid:secretValueSafe(TWILIO_ACCOUNT_SID, "TWILIO_ACCOUNT_SID"),
          authToken:secretValueSafe(TWILIO_AUTH_TOKEN, "TWILIO_AUTH_TOKEN"),
          fromNumber:secretValueSafe(TWILIO_FROM_NUMBER, "TWILIO_FROM_NUMBER"),
          toPhone:ownerPhone
        }
      });
      await ref.set({
        receiptDelivery:{
          inboxId:delivery.inboxId || "",
          emailStatus:delivery.emailStatus || null,
          emailError:delivery.emailError || "",
          smsStatus:delivery.smsStatus || null,
          deliveredAt:admin.firestore.FieldValue.serverTimestamp()
        }
      }, {merge:true});
    } catch (deliveryError) {
      await ref.set({
        receiptDelivery:{
          error:text(deliveryError?.message || deliveryError, 300),
          failedAt:admin.firestore.FieldValue.serverTimestamp()
        }
      }, {merge:true});
      console.error("paid shoutout receipt delivery failed", deliveryError?.message || deliveryError);
    }
  }

  if (order.orderType === "targetedGuestList" && order.payload?.campaign) {
    const campaignRef = db.collection("guestListCampaigns").doc(`stripe_${orderId}`);
    await campaignRef.set({
      ...order.payload.campaign,
      status:"enabled",
      active:true,
      audienceMode:"targetedFloqr",
      targetUserCount:order.targetUserCount || 0,
      distributionPriceCents:order.amountCents || 0,
      serviceOrderId:orderId,
      paidAt,
      createdAt:paidAt,
      updatedAt:paidAt
    }, {merge:true});
    await db.collection("audienceCampaigns").doc(`stripe_${orderId}`).set({
      campaignType:"guestList",
      sourceCampaignId:campaignRef.id,
      entityId:order.clubLocationId || "",
      ownerUid:order.ownerUid || "",
      audienceMode:"targetedFloqr",
      targetUserCount:order.targetUserCount || 0,
      amountCents:order.amountCents || 0,
      status:"paid-queued",
      createdAt:paidAt
    }, {merge:true});
    await ref.set({fulfilledRecordId:campaignRef.id, fulfillmentStatus:"targeting-queued"}, {merge:true});
  }

  if (order.orderType === "audienceCampaign") {
    const campaignRef = db.collection("audienceCampaigns").doc(`stripe_${orderId}`);
    await campaignRef.set({
      ...(order.payload?.campaign || {}),
      entityId:text(order.payload?.entityId, 160),
      ownerUid:order.ownerUid || "",
      audienceMode:"targetedFloqr",
      targetUserCount:order.targetUserCount || 0,
      amountCents:order.amountCents || 0,
      status:"paid-queued",
      serviceOrderId:orderId,
      createdAt:paidAt,
      updatedAt:paidAt
    }, {merge:true});
    await ref.set({fulfilledRecordId:campaignRef.id, fulfillmentStatus:"targeting-queued"}, {merge:true});
  }

  if (order.orderType === "commerce") {
    if (order.productId) {
      await db.runTransaction(async transaction => {
        const currentOrderSnap = await transaction.get(ref);
        const currentOrder = currentOrderSnap.data() || {};
        if (currentOrder.inventoryCommitted === true) return;
        const productRef = db.collection("commerceProducts").doc(order.productId);
        const productSnap = await transaction.get(productRef);
        if (!productSnap.exists) {
          transaction.set(ref, {fulfillmentStatus:"inventory-review-required", inventoryCommitted:false}, {merge:true});
          return;
        }
        const stock = Number(productSnap.data()?.inventory || 0);
        const reserved = Number(productSnap.data()?.reservedInventory || 0);
        const quantity = Number(order.quantity || 1);
        if (currentOrder.inventoryReserved === true && currentOrder.inventoryReservationStatus === "held") {
          transaction.set(productRef, {reservedInventory:Math.max(0, reserved - quantity), updatedAt:paidAt}, {merge:true});
          transaction.set(ref, {
            fulfillmentStatus:"seller-action-required",
            inventoryCommitted:true,
            inventoryReserved:false,
            inventoryReservationStatus:"committed",
            inventoryStatus:"committed"
          }, {merge:true});
        } else {
          transaction.set(productRef, {inventory:Math.max(0, stock - quantity), updatedAt:paidAt}, {merge:true});
          transaction.set(ref, {fulfillmentStatus:"seller-action-required", inventoryCommitted:true, inventoryStatus:stock >= quantity ? "committed" : "oversold-review-required"}, {merge:true});
        }
      });
    } else await ref.set({fulfillmentStatus:"seller-action-required", inventoryCommitted:false}, {merge:true});
  }

  if (order.orderType === "smsNotifications" && order.clubLocationId) {
    await db.collection("clubNotificationSettings").doc(order.clubLocationId).set({
      smsEnabled:true,
      smsRequested:true,
      smsSubscribed:true,
      smsServiceOrderId:orderId,
      smsPaidAt:paidAt,
      updatedAt:paidAt
    }, {merge:true});
    await ref.set({fulfillmentStatus:"sms-enabled"}, {merge:true});
  }

  if (["smsNotifications", "smsMessageBundle", "whatsappNotifications", "whatsappMessageBundle"].includes(order.orderType) && order.clubLocationId) {
    const {packForOrderType, creditField, purchasedField} = require("./messaging-credits");
    const pack = packForOrderType(order.orderType);
    if (pack) {
      const credits = Math.max(0, Math.floor(Number(order.messagingCredits || pack.messagesPerPack || 0)));
      const balanceKey = creditField(pack.channel);
      const purchasedKey = purchasedField(pack.channel);
      const creditRef = db.collection("clubMessagingCredits").doc(order.clubLocationId);
      await db.runTransaction(async transaction => {
        const snap = await transaction.get(creditRef);
        const data = snap.exists ? snap.data() || {} : {};
        if (data.lastCreditedOrderId === orderId) return;
        const nextBalance = Math.max(0, Math.floor(Number(data[balanceKey] || 0))) + credits;
        const nextPurchased = Math.max(0, Math.floor(Number(data[purchasedKey] || 0))) + credits;
        const patch = {
          clubLocationId:order.clubLocationId,
          [balanceKey]:nextBalance,
          [purchasedKey]:nextPurchased,
          lastCreditedOrderId:orderId,
          lastPackChannel:pack.channel,
          lastPackCredits:credits,
          updatedAt:paidAt
        };
        if (pack.channel === "sms") {
          patch.smsServiceEnabled = true;
          patch.smsLastPaidAt = paidAt;
        } else {
          patch.whatsappServiceEnabled = true;
          patch.whatsappLastPaidAt = paidAt;
        }
        transaction.set(creditRef, patch, {merge:true});
      });
      if (pack.channel === "whatsapp") {
        await db.collection("clubNotificationSettings").doc(order.clubLocationId).set({
          whatsappEnabled:true,
          whatsappRequested:true,
          whatsappSubscribed:true,
          whatsappServiceOrderId:orderId,
          whatsappPaidAt:paidAt,
          updatedAt:paidAt
        }, {merge:true});
      }
      await ref.set({
        fulfillmentStatus:pack.channel === "sms" ? "sms-credits-granted" : "whatsapp-credits-granted",
        messagingCreditsGranted:credits,
        messagingChannel:pack.channel
      }, {merge:true});
    }
  }

  if (order.orderType === "staffSchedulingSubscription") {
    const ownerType = text(order.ownerType || order.payload?.ownerType, 40);
    const ownerId = text(order.ownerId || order.payload?.ownerId || order.clubLocationId, 160);
    const key = text(order.ownerKey || `${ownerType}:${ownerId}`, 220);
    const subscriptionId = text(session?.subscription, 160);
    await db.collection("schedulingSubscriptions").doc(key).set({
      ownerKey:key,
      ownerType,
      ownerId,
      ownerName:text(order.ownerName || order.payload?.ownerName, 160),
      ownerUid:text(order.ownerUid, 160),
      ownerEmail:text(order.ownerEmail || order.customerEmail, 200),
      status:"paid this month",
      monthStatus:"paid this month",
      paid:1,
      staffSchedulingPaid:1,
      everSubscribed:true,
      priceCents:Number(order.amountCents || 2000),
      billingInterval:"month",
      serviceOrderId:orderId,
      stripeCheckoutSessionId:text(session?.id || order.stripeCheckoutSessionId, 200),
      stripeSubscriptionId:subscriptionId,
      stripeCustomerId:text(session?.customer, 160),
      clubLocationId:ownerType === "club" ? ownerId : text(order.clubLocationId, 120),
      source:"subscription",
      activatedAt:paidAt,
      lastPaidAt:paidAt,
      updatedAt:paidAt
    }, {merge:true});
    // Venue gate used by Club Admin / Scheduling portal UI (1 = calendar, 0 = Subscribe/Resubscribe)
    if (ownerType === "club" && ownerId) {
      await db.collection("clubLocations").doc(ownerId).set({
        staffSchedulingPaid:1,
        schedulingMonthStatus:"paid this month",
        schedulingEverSubscribed:true,
        schedulingEntitlementSource:"subscription",
        schedulingLastPaidAt:paidAt,
        schedulingPaidUpdatedAt:paidAt
      }, {merge:true});
    }
    await ref.set({
      fulfillmentStatus:"scheduling-subscription-active",
      stripeSubscriptionId:subscriptionId,
      fulfilledRecordId:key
    }, {merge:true});
  }

  if (order.orderType === "suprstrSlot") {
    const uid = text(order.ownerUid, 160);
    if (!uid) throw new Error("floqCast fulfillment missing ownerUid.");
    const slots = Math.max(1, Math.floor(Number(order.slotsGranted || order.quantity || 1)));
    const entitlementRef = db.collection("suprstrEntitlements").doc(uid);
    await db.runTransaction(async transaction => {
      const snap = await transaction.get(entitlementRef);
      const data = snap.exists ? snap.data() || {} : {};
      if (data.lastCreditedOrderId === orderId) return;
      const remaining = Math.max(0, Math.floor(Number(data.slotsRemaining || 0))) + slots;
      const purchased = Math.max(0, Math.floor(Number(data.slotsPurchased || 0))) + slots;
      transaction.set(entitlementRef, {
        ownerUid:uid,
        ownerEmail:text(order.ownerEmail || order.customerEmail, 200),
        product:"suprstrSlot",
        status:"active",
        slotsRemaining:remaining,
        slotsPurchased:purchased,
        priceCentsUnit:2000,
        lastServiceOrderId:orderId,
        lastCreditedOrderId:orderId,
        stripeCheckoutSessionId:text(session?.id || order.stripeCheckoutSessionId, 200),
        stripePaymentIntentId:text(session?.payment_intent || order.stripePaymentIntentId, 200),
        isTestPayment:order.isTestPayment === true,
        purchasedAt:paidAt,
        updatedAt:paidAt
      }, {merge:true});
    });
    await ref.set({
      fulfillmentStatus:"suprstr-slots-granted",
      slotsGranted:slots,
      fulfilledRecordId:uid
    }, {merge:true});
  }

  if (order.orderType === "suprstarRequest") {
    const requestId = text(order.payload?.requestId || order.requestId, 120);
    if (!requestId) throw new Error("floqCast fulfillment missing requestId.");
    const reqRef = db.collection("suprstarRequests").doc(requestId);
    const reqSnap = await reqRef.get();
    if (!reqSnap.exists) throw new Error(`floqCast request ${requestId} not found for fulfillment.`);
    const req = reqSnap.data() || {};
    if (!(req.paymentStatus === "paid" && req.serviceOrderId === orderId)) {
      await reqRef.set({
        paymentStatus:"paid",
        status:"pending_approval",
        serviceOrderId:orderId,
        paidAt,
        amountCents:Math.max(0, Math.round(Number(order.amountCents || 2000))),
        updatedAt:paidAt
      }, {merge:true});
      try {
        const locSnap = await db.collection("clubLocations").doc(text(req.locationId, 120)).get();
        const loc = locSnap.exists ? locSnap.data() || {} : {};
        const adminUids = new Set([
          ...(Array.isArray(loc.adminUids) ? loc.adminUids : []),
          ...(Array.isArray(loc.masterAdminUids) ? loc.masterAdminUids : [])
        ]);
        const note = {
          type:"suprstarPending",
          title:"floqCast awaiting approval",
          body:`${text(req.broadcasterEmail, 200) || "A patron"} paid for a floqCast live appearance at ${text(req.locationName, 160) || req.locationId}. Approve in Club Admin.`,
          clubLocationId:text(req.locationId, 120),
          locationName:text(req.locationName, 160) || text(req.locationId, 120),
          requestId,
          referenceNumber:text(req.referenceNumber, 80),
          read:false,
          createdAt:paidAt,
          link:`./admin.html?location=${encodeURIComponent(text(req.locationId, 120))}&panel=floqcast`
        };
        await Promise.all([...adminUids].filter(Boolean).map(uid => db.collection("inboxNotifications").add({...note, recipientUid:uid})));
      } catch (notifyErr) {
        console.warn("floqCast admin notify failed", notifyErr?.message || notifyErr);
      }
    }
    await ref.set({
      fulfillmentStatus:"suprstar-pending-approval",
      fulfilledRecordId:requestId
    }, {merge:true});
  }

  if (order.orderType === "adCampaign") {
    await require("./ad-functions").__adHelpers.fulfillAdOrder(orderId, order, session);
    await ref.set({fulfillmentStatus:"ad-pending-approval", fulfilledRecordId:text(order.campaignId, 160)}, {merge:true});
  }

  if (order.orderType === "clubAdSubscription") {
    const subscribed = await require("./ad-functions").__adHelpers.fulfillClubAdSubscription(orderId, order, session);
    await ref.set({
      fulfillmentStatus: subscribed.duplicate ? "club-ad-subscription-duplicate-refund-needed" : "club-ad-subscription-active",
      fulfilledRecordId: subscribed.clubId
    }, {merge:true});
  }

  if (order.orderType === "sinemaListing") {
    const sinemaResult = await require("./sinema-listing-functions").__sinemaListingHelpers.fulfillSinemaListingOrder(orderId, order, session);
    await ref.set({
      fulfillmentStatus: sinemaResult?.strayPayment ? `sinema-listing-stray-refund-${text(sinemaResult.refund?.status, 40) || "manual-review"}` : "sinema-listing-pending-review",
      fulfilledRecordId: text(order.listingId, 80)
    }, {merge:true});
  }

  if (order.orderType === "vipDoorPass") {
    const passIds = await require("./passes-functions").__passesHelpers.issueDoorPasses(orderId, order);
    await db.collection("serviceOrders").doc(orderId).set({fulfilledRecordId: passIds[0] || "", passIds}, {merge: true});
  }

  if (order.orderType === "vipReservation") {
    const {fulfillVipReservationOrder} = require("./vip-functions").__vipHelpers;
    const paidAtIso = formatPaidAt(new Date());
    const fulfilled = await fulfillVipReservationOrder(orderId, {
      ...order,
      ...cardFields,
      stripeCheckoutSessionId: text(session?.id || order.stripeCheckoutSessionId, 160),
      stripePaymentIntentId: text(session?.payment_intent || order.stripePaymentIntentId, 160)
    });
    const vipReceipt = buildVipReservationReceipt({
      order: {
        ...order,
        id: orderId,
        ...cardFields,
        venueName: order.venueName || order.itemName
      },
      reservationId: fulfilled.reservationId,
      payment: {
        paidAt,
        paidAtIso,
        stripeCheckoutSessionId: text(session?.id || order.stripeCheckoutSessionId, 160),
        stripePaymentIntentId: text(session?.payment_intent || order.stripePaymentIntentId, 160),
        ...cardFields
      }
    });
    await ref.set({
      fulfillmentStatus: "vip-reservation-confirmed",
      fulfilledRecordId: text(fulfilled.reservationId, 160),
      vipReservationId: text(fulfilled.reservationId, 160),
      receipt: vipReceipt,
      receiptStatus: "final",
      paidAtIso,
      itemName: text(vipReceipt.itemName || order.itemName, 160)
    }, {merge: true});
    try {
      let ownerPhone = "";
      if (order.ownerUid) {
        const userSnap = await db.collection("users").doc(order.ownerUid).get();
        ownerPhone = text(userSnap.data()?.phone || userSnap.data()?.smsPhone || "", 40);
      }
      await deliverServiceReceipt({
        order: {
          ...order,
          customerEmail: session?.customer_details?.email || order.customerEmail || order.ownerEmail || "",
          ...cardFields
        },
        receipt: vipReceipt,
        reservationId: fulfilled.reservationId,
        sendgridApiKey: secretValueSafe(SENDGRID_API_KEY, "SENDGRID_API_KEY"),
        routeToInbox: true,
        sendEmail: true,
        portalLink: `./patron-portal.html?tab=guest-list-reserv&id=${encodeURIComponent(fulfilled.reservationId || "")}`,
        twilio: {
          accountSid: secretValueSafe(TWILIO_ACCOUNT_SID, "TWILIO_ACCOUNT_SID"),
          authToken: secretValueSafe(TWILIO_AUTH_TOKEN, "TWILIO_AUTH_TOKEN"),
          fromNumber: secretValueSafe(TWILIO_FROM_NUMBER, "TWILIO_FROM_NUMBER"),
          toPhone: ownerPhone
        }
      });
    } catch (vipReceiptErr) {
      console.warn("VIP reserV receipt delivery failed", vipReceiptErr?.message || vipReceiptErr);
    }
  }

  if (order.orderType === "botDeeRoomShare") {
    // s3.4.003: mark this member's Room SharedPayment line paid; every Room listener updates live.
    const sessionStore = require("./botdee-session-store");
    // Checkout is retrieved with payment_intent expanded: it can be an object or an id string.
    const shareIntent = session?.payment_intent;
    const sharePaymentIntentId = text(
      (shareIntent && typeof shareIntent === "object" ? shareIntent.id : shareIntent) || order.stripePaymentIntentId,
      200
    );
    const shareAmountTotal = Number(session?.amount_total);
    const shareOutcome = await sessionStore.fulfillSharePayment({
      order: {
        ...order,
        id: orderId,
        stripeCheckoutSessionId: text(session?.id || order.stripeCheckoutSessionId, 200),
        stripePaymentIntentId: sharePaymentIntentId,
        stripeAmountTotalCents: Number.isFinite(shareAmountTotal) && shareAmountTotal > 0 ? shareAmountTotal : Number(order.amountCents || 0)
      }
    });
    await ref.set({
      fulfillmentStatus: !shareOutcome.ok
        ? "botdee-room-share-needs-review"
        : (shareOutcome.partial ? "botdee-room-share-partly-paid" : "botdee-room-share-paid"),
      roomShareOutcome: shareOutcome.ok ? (shareOutcome.status || "paid") : text(shareOutcome.reason, 40),
      roomShareDueCents: shareOutcome.ok ? Number(shareOutcome.dueCents || 0) : 0,
      stripePaymentIntentId: sharePaymentIntentId,
      paidAtIso: formatPaidAt(new Date())
    }, {merge: true});
  }

  if (order.orderType === "botDeeRoomTab") {
    const paidAtIso = formatPaidAt(new Date());
    const sessionStore = require("./botdee-session-store");
    await sessionStore.fulfillTabPayment({
      order: {...order, id: orderId},
      cardLast4: text(cardFields.cardLast4, 4)
    });
    const venue = text(order.venueName || order.itemName, 80);
    const receipt = {
      invoiceNumber: text(order.invoiceNumber, 80),
      orderId,
      orderType: "botDeeRoomTab",
      title: text(order.itemName, 160) || `BOT DEE shared tab — ${venue}`,
      venueName: venue,
      clubLocationId: text(order.clubLocationId, 80),
      amountCents: Number(order.amountCents || 0),
      currency: text(order.currency, 8) || "usd",
      paymentStatus: "paid",
      fulfillmentStatus: "botdee-tab-paid",
      paidAtIso,
      cardBrand: text(cardFields.cardBrand, 20),
      cardLast4: text(cardFields.cardLast4, 4),
      itemName: text(order.itemName, 160)
    };
    await ref.set({
      fulfillmentStatus: "botdee-tab-paid",
      receipt,
      receiptStatus: "final",
      paidAtIso,
      itemName: receipt.itemName
    }, {merge: true});
    try {
      await deliverServiceReceipt({
        order: {
          ...order,
          customerEmail: session?.customer_details?.email || order.customerEmail || order.ownerEmail || "",
          ...cardFields
        },
        receipt,
        sendgridApiKey: secretValueSafe(SENDGRID_API_KEY, "SENDGRID_API_KEY"),
        routeToInbox: true,
        sendEmail: true,
        portalLink: "./patron-portal.html?tab=feature-orders"
      });
    } catch (tabReceiptErr) {
      console.warn("BOT DEE tab receipt delivery failed", tabReceiptErr?.message || tabReceiptErr);
    }
  }
  await ref.set({stripeFulfillmentComplete:true, fulfilledAt:paidAt, updatedAt:paidAt}, {merge:true});
}

async function claimStripeWebhookEvent(event) {
  const eventId = text(event?.id, 160);
  if (!eventId) throw new Error("Stripe webhook event ID is missing.");
  const ref = db.collection("stripeWebhookEvents").doc(eventId);
  const now = admin.firestore.Timestamp.now();
  const claimed = await db.runTransaction(async transaction => {
    const snap = await transaction.get(ref);
    const existing = snap.exists ? snap.data() || {} : {};
    if (existing.status === "processed") return false;
    const startedAt = existing.processingStartedAt?.toMillis?.() || 0;
    if (existing.status === "processing" && Date.now() - startedAt < 5 * 60 * 1000) return false;
    transaction.set(ref, {
      eventType:text(event.type, 120),
      stripeCreated:Number(event.created || 0),
      status:"processing",
      processingStartedAt:now,
      attempts:admin.firestore.FieldValue.increment(1),
      updatedAt:now
    }, {merge:true});
    return true;
  });
  return {claimed, ref};
}

async function updateCheckoutOrderStatus(session, patch = {}) {
  const orderId = text(session?.metadata?.orderId || session?.client_reference_id, 160);
  if (!orderId) return;
  const ref = db.collection("serviceOrders").doc(orderId);
  const snap = await ref.get();
  if (!snap.exists || snap.data()?.paymentStatus === "paid") return;
  await ref.set({...patch, stripeCheckoutSessionId:session?.id || "", updatedAt:admin.firestore.FieldValue.serverTimestamp()}, {merge:true});
}

async function orderRefForStripeFinancialObject(object = {}) {
  const metadataOrderId = text(object.metadata?.orderId, 160);
  if (metadataOrderId) return db.collection("serviceOrders").doc(metadataOrderId);
  const paymentIntentId = text(object.payment_intent, 160);
  if (!paymentIntentId) return null;
  const snap = await db.collection("serviceOrders").where("stripePaymentIntentId", "==", paymentIntentId).limit(1).get();
  return snap.empty ? null : snap.docs[0].ref;
}

async function loadChargeRefunds(charge = {}) {
  const local = Array.isArray(charge?.refunds?.data) ? charge.refunds.data : null;
  if (local && local.length) return local;
  const chargeId = text(charge.id, 160);
  if (!chargeId) return local;
  try {
    const list = await stripeClient().refunds.list({charge: chargeId, limit: 20});
    return Array.isArray(list?.data) ? list.data : local;
  } catch (error) {
    console.error("Stripe refund list failed", {errorCode: error?.code || error?.type || "stripe_error"});
    return local;
  }
}

async function recordRefundEvent(charge = {}) {
  const ref = await orderRefForStripeFinancialObject(charge);
  if (!ref) return;
  const refunds = await loadChargeRefunds(charge);
  const amount = Math.max(0, Math.round(Number(charge.amount || 0)));
  const amountRefunded = Math.max(0, Math.round(Number(charge.amount_refunded || 0)));
  const fullyRefunded = charge.refunded === true || (amount > 0 && amountRefunded >= amount);
  const now = admin.firestore.FieldValue.serverTimestamp();
  await db.runTransaction(async tx => {
    const snap = await tx.get(ref);
    if (!snap.exists) return;
    const order = snap.data() || {};
    const computed = payoutRecoveryAfterRefund(order, {charge, refunds});
    const nextStatus = lockPayoutRecoveryStatus(order.payoutRecoveryStatus, computed);
    const patch = {
      status: fullyRefunded ? "refunded" : "partially-refunded",
      paymentStatus: fullyRefunded ? "refunded" : "partially-refunded",
      stripeChargeId: text(charge.id, 160),
      refundAmountCents: amountRefunded,
      refundStatus: fullyRefunded ? "full" : "partial",
      refundedAt: now,
      updatedAt: now
    };
    if (nextStatus) patch.payoutRecoveryStatus = nextStatus;
    tx.set(ref, patch, {merge: true});
  });
}

async function recordDisputeEvent(dispute = {}, eventType = "") {
  const ref = await orderRefForStripeFinancialObject(dispute);
  if (!ref) return;
  const snap = await ref.get();
  if (!snap.exists) return;
  const order = snap.data() || {};
  const stripeStatus = text(dispute.status || "needs_response", 80);
  const closed = eventType === "charge.dispute.closed";
  const won = closed && stripeStatus === "won";
  const now = admin.firestore.FieldValue.serverTimestamp();
  await ref.set({
    status:closed ? (won ? "paid" : "dispute-lost") : "disputed",
    paymentStatus:closed ? (won ? "paid" : "disputed") : "disputed",
    stripeDisputeId:text(dispute.id, 160),
    disputeAmountCents:Math.max(0, Math.round(Number(dispute.amount || 0))),
    disputeReason:text(dispute.reason, 120),
    disputeStatus:stripeStatus,
    payoutRecoveryStatus:order.connectedAccountId ? "manual-transfer-reversal-review" : "not-applicable",
    disputeUpdatedAt:now,
    updatedAt:now
  }, {merge:true});
  await paymentIps.tryFollowDispute(ref.id, dispute, eventType);
}

async function syncSchedulingSubscriptionFromStripe(subscription = {}) {
  const meta = subscription.metadata || {};
  let key = text(meta.ownerKey, 220);
  if (!key) {
    const ownerType = text(meta.ownerType, 40);
    const ownerId = text(meta.ownerId, 160);
    if (ownerType && ownerId) key = `${ownerType}:${ownerId}`;
  }
  if (!key) {
    const orderId = text(meta.orderId, 160);
    if (orderId) {
      const orderSnap = await db.collection("serviceOrders").doc(orderId).get();
      key = text(orderSnap.data()?.ownerKey, 220);
    }
  }
  if (!key) return;
  const statusRaw = text(subscription.status, 40).toLowerCase();
  const active = ["active", "trialing"].includes(statusRaw);
  const paid = active ? 1 : 0;
  const monthStatus = active ? "paid this month" : "not paid this month";
  const now = admin.firestore.FieldValue.serverTimestamp();
  await db.collection("schedulingSubscriptions").doc(key).set({
    status: monthStatus,
    monthStatus,
    stripeStatus: statusRaw || (active ? "active" : "canceled"),
    paid,
    staffSchedulingPaid: paid,
    everSubscribed: true,
    stripeSubscriptionId: text(subscription.id, 160),
    stripeCustomerId: text(subscription.customer, 160),
    cancelAtPeriodEnd: subscription.cancel_at_period_end === true,
    currentPeriodEnd: Number(subscription.current_period_end || 0) || null,
    updatedAt: now
  }, {merge: true});
  const parsed = key.includes(":") ? {ownerType: key.slice(0, key.indexOf(":")), ownerId: key.slice(key.indexOf(":") + 1)} : {};
  if (parsed.ownerType === "club" && parsed.ownerId) {
    await db.collection("clubLocations").doc(parsed.ownerId).set({
      staffSchedulingPaid: paid,
      schedulingMonthStatus: monthStatus,
      schedulingEverSubscribed: true,
      schedulingEntitlementSource: active ? "subscription" : "none",
      schedulingPaidUpdatedAt: now
    }, {merge: true});
  }
}

exports.stripeFloqrWebhook = onRequest({
  region:"us-central1",
  secrets:[STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, SENDGRID_API_KEY, TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM_NUMBER],
  timeoutSeconds:60,
  memory:"256MiB"
}, async (request, response) => {
  const raw = request.rawBody;
  const signature = request.headers["stripe-signature"];
  let event;
  try {
    if (!raw) throw new Error("Raw request body is unavailable.");
    event = Stripe.webhooks.constructEvent(raw, signature, STRIPE_WEBHOOK_SECRET.value(), 300);
  } catch (error) {
    response.status(400).send("Invalid Stripe signature");
    return;
  }
  const claim = await claimStripeWebhookEvent(event);
  if (!claim.claimed) {
    response.json({received:true, duplicate:true});
    return;
  }
  try {
    const session = event.data?.object || {};
    const orderId = text(session.metadata?.orderId || session.client_reference_id, 160);
    if (["checkout.session.completed", "checkout.session.async_payment_succeeded"].includes(event.type)) {
      const paid = session.payment_status === "paid" || (session.mode === "subscription" && ["paid", "no_payment_required"].includes(session.payment_status));
      if (paid && orderId) {
        let receiptSession = session;
        try {
          const stripe = new Stripe(STRIPE_SECRET_KEY.value(), {apiVersion: STRIPE_API_VERSION});
          const expanded = await retrieveCheckoutSessionForReceipt(stripe, session.id || "");
          if (expanded) receiptSession = expanded;
        } catch (_) { /* keep webhook session */ }
        await finalizePaidOrder(orderId, receiptSession);
      }
      else await updateCheckoutOrderStatus(session, {status:"payment-processing", paymentStatus:"processing"});
    } else if (event.type === "checkout.session.async_payment_failed") {
      await updateCheckoutOrderStatus(session, {status:"payment-failed", paymentStatus:"failed"});
      if (orderId) await releaseCommerceInventoryReservation(orderId, "async-payment-failed");
    } else if (event.type === "checkout.session.expired") {
      await updateCheckoutOrderStatus(session, {status:"checkout-expired", paymentStatus:"unpaid"});
      if (orderId) await releaseCommerceInventoryReservation(orderId, "checkout-session-expired");
    } else if (event.type === "charge.refunded") {
      await recordRefundEvent(session);
      await require("./ad-functions").__adHelpers.applyInvoiceRefund(session);
    } else if (event.type === "invoice.paid") {
      await require("./ad-functions").__adHelpers.onInvoicePaid(session);
    } else if (["charge.dispute.created", "charge.dispute.updated", "charge.dispute.closed"].includes(event.type)) {
      await recordDisputeEvent(session, event.type);
    } else if (["customer.subscription.updated", "customer.subscription.deleted"].includes(event.type)) {
      if (text(session.metadata?.orderType, 80) === "adCampaign") await require("./ad-functions").__adHelpers.syncAdSubscription(session);
      else if (text(session.metadata?.orderType, 80) === "sinemaListing") await require("./sinema-listing-functions").__sinemaListingHelpers.syncSinemaListingSubscription(session);
      else if (text(session.metadata?.orderType, 80) === "clubAdSubscription") await require("./ad-functions").__adHelpers.syncClubAdSubscription(session);
      else await syncSchedulingSubscriptionFromStripe(session);
    } else if (["account.updated", "capability.updated", "account.application.deauthorized"].includes(event.type)) {
      await handleConnectAccountWebhook(event);
    }
    await claim.ref.set({status:"processed", processedAt:admin.firestore.FieldValue.serverTimestamp(), updatedAt:admin.firestore.FieldValue.serverTimestamp()}, {merge:true});
    response.json({received:true});
  } catch (error) {
    await claim.ref.set({status:"failed", errorCode:text(error?.code || error?.name || "processing_error", 80), updatedAt:admin.firestore.FieldValue.serverTimestamp()}, {merge:true});
    console.error("Stripe webhook processing failed", {eventId:event.id, eventType:event.type, errorCode:error?.code || error?.name || "processing_error"});
    response.status(500).send("Webhook processing failed");
  }
});

function idleLiveContentAfterExpiry(docId, data = {}, expiredAt = null) {
  const clubLocationId = text(data.clubLocationId || data.location || docId, 160);
  const clubName = text(data.locationName || data.brandName || clubLocationId, 80);
  return {
    location: clubLocationId,
    clubLocationId,
    locationName: text(data.locationName, 120),
    brandName: text(data.brandName, 120),
    template: "blackwhite",
    templateName: "Traditional Black and White ShoutOut",
    mainText: `Use ShoutOut @ ${clubName}`,
    subText: "",
    screenFormatId: text(data.screenFormatId, 40),
    status: "default",
    idleCta: true,
    source: "automaticTenMinuteReset",
    previousReferenceNumber: text(data.referenceNumber, 120),
    previousTemplate: text(data.template, 80),
    previousShoutoutId: text(data.shoutoutId, 160),
    expiredAt,
    updatedAt: expiredAt
  };
}

exports.expireLiveShoutouts = onSchedule({
  region:"us-central1",
  schedule:"every 1 minutes",
  timeZone:"UTC",
  timeoutSeconds:60,
  memory:"256MiB"
}, async () => {
  const cutoff = admin.firestore.Timestamp.fromMillis(Date.now() - LIVE_SHOUTOUT_DURATION_MS);
  const expired = await db.collection("liveContent").where("approvedAt", "<=", cutoff).limit(200).get();
  if (expired.empty) return;
  const batch = db.batch();
  const expiredAt = admin.firestore.FieldValue.serverTimestamp();
  expired.docs.forEach(doc => {
    batch.set(doc.ref, idleLiveContentAfterExpiry(doc.id, doc.data() || {}, expiredAt));
  });
  await batch.commit();
});

exports.publishFloqrFollowerCampaign = onCall({region:"us-central1", timeoutSeconds:30, memory:"256MiB"}, async request => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in required.");
  const entityId = text(request.data?.entityId, 160);
  const campaign = request.data?.campaign && typeof request.data.campaign === "object" ? request.data.campaign : {};
  if (!entityId || !text(campaign.title, 160)) throw new HttpsError("invalid-argument", "Entity and campaign title are required.");
  await requirePublisher(entityId, request.auth);
  const follows = await db.collection("entityFollows").where("entityId", "==", entityId).where("active", "==", true).limit(450).get();
  const campaignRef = db.collection("audienceCampaigns").doc();
  const batch = db.batch();
  const createdAt = admin.firestore.FieldValue.serverTimestamp();
  batch.set(campaignRef, {
    ...campaign,
    entityId,
    ownerUid:request.auth.uid,
    audienceMode:"followers",
    deliveredCount:follows.size,
    amountCents:0,
    status:"published",
    createdAt,
    updatedAt:createdAt
  });
  follows.docs.forEach(follow => {
    const data = follow.data() || {};
    if (!data.followerUid) return;
    const noteRef = db.collection("inboxNotifications").doc();
    batch.set(noteRef, {
      recipientUid:data.followerUid,
      type:"entityCampaign",
      title:text(campaign.title, 160),
      body:text(campaign.body || campaign.description, 1500),
      entityId,
      campaignId:campaignRef.id,
      link:text(campaign.link, 500),
      read:false,
      createdAt
    });
  });
  await batch.commit();
  return {campaignId:campaignRef.id, deliveredCount:follows.size, amountCents:0};
});

exports.requestTeslaRobotaxiPickup = onCall({region:"us-central1", timeoutSeconds:15, memory:"256MiB"}, async request => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in required.");
  await require("./feature-gate-functions").__featureGateHelpers.assertPatronFeature(request.auth, "rydr");
  await require("./feature-services-functions").__featureServiceHelpers.assertFeatureAccess(request.auth, "rydr", request);
  const pickupAddress = text(request.data?.pickupAddress, 300);
  const destinationAddress = text(request.data?.destinationAddress, 300);
  if (!pickupAddress || !destinationAddress) throw new HttpsError("invalid-argument", "Pickup and destination addresses are required.");
  const ref = await db.collection("pickupRequests").add({
    provider:"teslaRobotaxi",
    requesterUid:request.auth.uid,
    requesterEmail:text(request.auth.token?.email, 200),
    pickupAddress,
    destinationAddress,
    clubLocationId:text(request.data?.clubLocationId, 120),
    status:"provider-handoff-required",
    providerApiStatus:"no-public-ride-hailing-api",
    providerUrl:"https://www.tesla.com/robotaxi",
    createdAt:admin.firestore.FieldValue.serverTimestamp()
  });
  return {
    requestId:ref.id,
    status:"provider-handoff-required",
    message:"Tesla does not currently publish a third-party Robotaxi ride-booking API. Complete the ride request in Tesla's official Robotaxi app.",
    providerUrl:"https://www.tesla.com/robotaxi"
  };
});

/** Master Admin system write: SOS2FA + reason, missing-only, chained audit.
 * Design notes: .cursor/rules/design-notes-data-classification.mdc → "Seed endpoints + clubMedia storage" */
exports.seedLucyCobraBartrCatalog = onCall({region:"us-central1", timeoutSeconds:60, memory:"512MiB"}, async request => {
  const audit = require("./feature-services-functions").__featureServiceHelpers;
  const seedCore = require("./bartr-seed-core");
  const {sessionId} = await audit.assertAdmin(request, "bartr.seed");
  let reason;
  try {
    reason = require("./feature-services-core").validateReason(request.data?.reason);
  } catch (error) {
    throw new HttpsError("invalid-argument", error.message);
  }

  let seller = null;
  if (request.data?.sellerUid) {
    const forced = text(request.data.sellerUid, 160);
    const snap = await db.collection("users").doc(forced).get();
    if (!snap.exists) throw new HttpsError("not-found", "Forced sellerUid not found.");
    seller = {uid: forced, ...snap.data()};
  } else {
    const needles = String(request.data?.query || "lucy|cobra").toLowerCase().split("|").map(x => x.trim()).filter(Boolean);
    const usersSnap = await db.collection("users").limit(500).get();
    const shoutoutsSnap = await db.collection("shoutouts").limit(500).get();
    for (const doc of shoutoutsSnap.docs) {
      const row = doc.data() || {};
      const blob = `${row.submittedBy || ""} ${row.displayName || ""} ${row.patronName || ""} ${row.mainText || ""} ${row.subText || ""}`.toLowerCase();
      if (!needles.some(n => blob.includes(n))) continue;
      const uid = row.submittedByUid;
      if (!uid) continue;
      const userSnap = await db.collection("users").doc(uid).get();
      if (userSnap.exists) { seller = {uid, ...userSnap.data()}; break; }
    }
    if (!seller) {
      for (const doc of usersSnap.docs) {
        const row = {uid: doc.id, ...doc.data()};
        const blob = `${row.displayName || ""} ${row.fullName || ""} ${row.username || ""} ${row.email || ""}`.toLowerCase();
        if (needles.some(n => blob.includes(n))) { seller = row; break; }
      }
    }
    if (!seller?.uid) throw new HttpsError("not-found", "No user matching Lucy/Cobra found. Pass { sellerUid }.");
  }

  const profilePatch = seedCore.missingProfilePatch(seller, seedCore.sellerProfileDefaults(seller));
  const storeName = text(seller.commerceStoreName || profilePatch.commerceStoreName, 120);
  const existing = await db.collection("commerceProducts").where("sellerUid", "==", seller.uid).limit(500).get();
  const toCreate = seedCore.productsToCreate(seedCore.LUCY_COBRA_CATALOG, existing.docs.map(doc => doc.data() || {}));
  const now = admin.firestore.FieldValue.serverTimestamp();
  const batch = db.batch();
  if (Object.keys(profilePatch).length) {
    batch.set(db.collection("users").doc(seller.uid), {...profilePatch, updatedAt: now}, {merge: true});
  }
  const created = toCreate.map(item => {
    const index = seedCore.LUCY_COBRA_CATALOG.indexOf(item);
    const ref = db.collection("commerceProducts").doc();
    batch.create(ref, {
      ...seedCore.productDoc(item, index, {sellerUid: seller.uid, storeName, contact: seller.email || profilePatch.commerceContact}),
      createdAt: now,
      updatedAt: now
    });
    return {id: ref.id, name: item.name, priceCents: item.priceCents};
  });
  await batch.commit();
  await audit.writeChainedAudit(audit.auditRecord(request, {
    eventType: "bartr.catalog_seeded",
    target: {type: "bartrSeller", id: seller.uid},
    after: {productsCreated: created.length, productIds: created.map(row => row.id), profileFieldsSet: Object.keys(profilePatch)},
    reason,
    sessionId,
    detail: {source: seedCore.SEED_SOURCE, productsSkippedExisting: seedCore.LUCY_COBRA_CATALOG.length - created.length}
  }));

  return {
    sellerUid: seller.uid,
    sellerName: storeName,
    commerceEnabled: seller.commerceEnabled === undefined ? true : seller.commerceEnabled === true,
    profileFieldsSet: Object.keys(profilePatch),
    productsCreated: created.length,
    productsSkippedExisting: seedCore.LUCY_COBRA_CATALOG.length - created.length,
    products: created
  };
});

exports.seedDcSpotAdPool = onCall({region:"us-central1", timeoutSeconds:60, memory:"256MiB"}, async request => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in required.");
  if (!await isMasterAdminAuth(request.auth)) throw new HttpsError("permission-denied", "Master Admin required.");
  const campaigns = Array.isArray(request.data?.campaigns) ? request.data.campaigns : [];
  if (!campaigns.length) throw new HttpsError("invalid-argument", "Pass campaigns[] from FLOQRDcSpotAds.");
  const batch = db.batch();
  let n = 0;
  for (const row of campaigns.slice(0, 40)) {
    const id = text(row.id, 120);
    if (!id) continue;
    batch.set(db.collection("spotAdCampaigns").doc(id), {
      ...row,
      status: "active",
      seededBy: "seedDcSpotAdPool",
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      createdAt: admin.firestore.FieldValue.serverTimestamp()
    }, {merge: true});
    n += 1;
  }
  await batch.commit();
  return {seeded: n};
});

/** Master Admin: deliver a sample final paid-shoutout receipt (Inbox + email PDF ± SMS) without Stripe. */
exports.sendTestPaidShoutoutReceipt = onCall({
  region:"us-central1",
  secrets:[SENDGRID_API_KEY, TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM_NUMBER],
  timeoutSeconds:30,
  memory:"256MiB"
}, async request => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in required.");
  if (!await isMasterAdminAuth(request.auth)) throw new HttpsError("permission-denied", "Master Admin required.");
  const toEmail = text(request.data?.toEmail || request.auth.token?.email, 200);
  const toUid = text(request.data?.uid || request.auth.uid, 160);
  const paidAtIso = formatPaidAt(new Date());
  const referenceNumber = text(request.data?.referenceNumber, 80) || `SO-TEST-${Date.now().toString().slice(-7)}`;
  const invoiceNumber = text(request.data?.invoiceNumber, 80) || `FLOQR-TEST-${Date.now().toString().slice(-6)}`;
  const temp = buildTempShoutoutReceipt({
    shoutout:{
      referenceNumber,
      locationName:text(request.data?.locationName, 160) || "Zebbies Garden",
      templateName:text(request.data?.templateName, 160) || "Soccer Jersey",
      mainText:text(request.data?.mainText, 80) || "TEST",
      subText:text(request.data?.subText, 8) || "99"
    },
    orderId:`test_${Date.now().toString(36)}`,
    invoiceNumber,
    amountCents:3000
  });
  const receipt = promoteShoutoutReceipt(temp, {
    paidAt:admin.firestore.FieldValue.serverTimestamp(),
    paidAtIso,
    stripeCheckoutSessionId:"cs_test_preview",
    stripePaymentIntentId:"pi_test_preview",
    invoiceNumber,
    amountCents:3000,
    shoutoutId:"stripe_test_preview"
  });
  let ownerPhone = text(request.data?.phone, 40);
  if (!ownerPhone && toUid) {
    const userSnap = await db.collection("users").doc(toUid).get();
    ownerPhone = text(userSnap.data()?.phone || userSnap.data()?.smsPhone || "", 40);
  }
  const delivery = await deliverFinalPaidShoutoutReceipt({
    order:{ownerUid:toUid, ownerEmail:toEmail, customerEmail:toEmail},
    receipt,
    shoutoutId:"stripe_test_preview",
    sendgridApiKey:secretValueSafe(SENDGRID_API_KEY, "SENDGRID_API_KEY"),
    twilio:{
      accountSid:secretValueSafe(TWILIO_ACCOUNT_SID, "TWILIO_ACCOUNT_SID"),
      authToken:secretValueSafe(TWILIO_AUTH_TOKEN, "TWILIO_AUTH_TOKEN"),
      fromNumber:secretValueSafe(TWILIO_FROM_NUMBER, "TWILIO_FROM_NUMBER"),
      toPhone:ownerPhone
    }
  });
  return {
    ok:true,
    receipt:{
      referenceNumber:receipt.referenceNumber,
      locationName:receipt.locationName,
      templateName:receipt.templateName,
      statusLabel:receipt.statusLabel,
      paidAtIso:receipt.paidAtIso,
      invoiceNumber:receipt.invoiceNumber,
      amountCents:receipt.amountCents
    },
    delivery
  };
});

exports.__checkoutHelpers = {
  runCreateFloqrCheckoutSession,
  normalizeCheckoutPayload,
  describeOrder,
  optionalReadyRecipient,
  applyDestinationCharge,
  persistConnectStatus,
  refreshConnectBindingFromStripeAccount,
  handleConnectAccountWebhook
};
exports.__receiptHelpers = {
  buildTempShoutoutReceipt,
  promoteShoutoutReceipt,
  formatPaidAt
};

/* Master Admin → Legal & Retention → Data Retention — pure logic. I/O: ./retention-settings-functions.js.
 * Owner decision (12 Dec 2026): retention values are set and deployed from Master Admin, not the Firebase console.
 * Decisions that need counsel are recorded as "review later" settings and never block a save or a TTL switch-on.
 * The receipt period itself is read by receipt-retention-core.resolvePolicy (privacySettings/retention). */
"use strict";

const {MIN_YEARS, MAX_YEARS, DEFAULT_RECEIPT_RETENTION_YEARS} = require("./receipt-retention-core");
const passRetention = require("./pass-retention-core");

/** Collection groups whose documents carry expireAt and are deleted by a Firestore TTL policy. */
const TTL_GROUPS = Object.freeze([
  {group: "translateRooms", what: "Translate rooms", period: "24 hours after the room opens"},
  {group: "turns", what: "Translate transcripts (BOT DEE turns have no expireAt and are untouched)", period: "24 hours"},
  {group: "translateBackgrounds", what: "Translate shared chat background pictures", period: "24 hours, with the room"},
  {group: "translateRoomCodes", what: "Translate join codes", period: "24 hours"},
  {group: "translateRoomPrivate", what: "Translate host-only join code (#242)", period: "24 hours"},
  {group: "translateThrottle", what: "Translate rate-limit counters", period: "2 hours"},
  {group: "inboxNotifications", what: "Translate invites; tokenized receipts of deleted accounts", period: "With the room; receipt retention period"},
  {group: "privacyTokens", what: "Token map for deleted accounts", period: "With the account's last receipt"},
  // s3.4.040: simulated DOOH exchange test records (ADR docs/adr/0005-dooh-simulated-feed.md).
  {group: "doohSimPlays", what: "DOOH test feed: ad requests and proof-of-play log", period: "90 days"},
  {group: "doohFeedPlays", what: "DOOH test feed: test ads shown in the app (no uid)", period: "90 days"},
  {group: "doohSimScreens", what: "DOOH test feed: test screen setups", period: "1 year after the last change"},
  {group: "adGamSettings", what: "Google Ad Manager test slot switch (staff only)", period: "1 year after the last change"},
  {group: "botDeeWhatsNewSeen", what: "When a patron last asked BOT DEE what's new", period: "12 months after their last ask"},
  {group: "botDeeFounderTold", what: "When BOT DEE last told a patron the founder story (so he does not repeat it)", period: "24 hours after the last telling"},
  {group: "translateAnchorHistory", what: "Translate Anchors change log (staff uid + reason, no patron data)", period: "7 years after the change"},
  {group: "botDeePatronFeedback", what: "Feedback patrons sent through BOT DEE, and their open draft", period: "12 months after sending; a draft 1 hour after the last change"},
  // s3.4.049: Si-nema ad network listings (ADR docs/adr/0004-sinema-ad-network-listings.md).
  {group: "sinemaAdListings", what: "Si-nema ad network listings", period: "Drafts 90 days; open listings 3 years after the last change; closed listings 2 years"},
  {group: "sinemaAdListingPrivate", what: "Si-nema listing contact email and Stripe references", period: "With its listing"},
  {group: "venueFloorMapDrafts", what: "Floor-map drafts published from Spatial Studio to a venue", period: "180 days, or until replaced or discarded"},
  {group: "venueFloorMaps", what: "VIP reserV maps a venue admin turned off", period: "180 days after Turn off; live maps stay"},
  {group: "botDeeNameConsents", what: "Friends' first names BOT DEE may remember (with their consent)", period: "24 hours if not agreed; 12 months after agreeing"},
  {group: "botDeeConsentProof", what: "Proof of each friend's consent (statement, and voice clip for spoken consent)", period: "Same as the consent: 12 months after agreeing"},
  {group: "botDeeSkillUsage", what: "BOT DEE skill answer counts per month (no patron data)", period: "25 months"},
  // s3.7.010 (ADR docs/adr/0065-sos2fa-passkeys.md).
  {group: "sos2faPasskeyChallenges", what: "SOS2FA passkey: one-time challenges (Master Admin only)", period: "5 minutes"},
  {group: "adEventDedupe", what: "FloqMedia Ads: hashed keys that stop a view or click being counted twice", period: "1 hour"},
  {group: "adHourly", what: "Ad server: views and clicks per campaign, slot and hour (no patron data)", period: "35 days; day totals stay"},
  {group: "adEventThrottle", what: "FloqMedia Ads: per-device rate limit for view and click counts", period: "10 minutes"},
  // s3.5.071 (ADR docs/adr/0031-guest-pass-sending.md).
  {group: "passes", what: "All passes and tickets (names, and contacts where used to send)", period: "Set above (30 days by default) after the pass expires"},
  {group: "smsRedirectAttempts", what: "Email-to-mobile sign-in redirect: wrong tries and lock (hashed email, no number)", period: "24 hours"},
  {group: "smsRedirectThrottle", what: "Email-to-mobile sign-in redirect: per-device ask counter (hashed IP)", period: "1 hour"},
  {group: "accountLinkRequests", what: "Owner-confirmed account link requests (who asked to link which login, tries used)", period: "15 minutes"},
  {group: "placeEvents", what: "Events shown on Place SMARTview cards (public place info, no patron data)", period: "1 day after the event ends"},
  // s3.5.090 (ADR docs/adr/0034-passes-vault.md).
  {group: "passGroups", what: "Saved send-to groups (names with a phone, email or account id)", period: "1 year after the last change"},
  // s3.5.095 (ADR docs/adr/0039-provider-page-updates.md).
  {group: "pageUpdateLinks", what: "Private links to the provider update form, with the saved draft", period: "30 days"},
  {group: "pageUpdates", what: "Page updates sent by clubs, organizers, promoters, DJs and photographers, with their private contact", period: "180 days while waiting; 90 days after a rejection; 2 years after an approval"},
  {group: "providerContacts", what: "Who FloqR contacted about working together, who agreed and who said no", period: "1 year after contact; 2 years after agreeing; 3 years after a no (name only)"},
  {group: "pageUpdateThrottle", what: "Count of update forms opened per hour (no personal data)", period: "2 hours"},
  // s3.6.011 (ADR docs/adr/0040-club-ads.md).
  {group: "clubAdSubscriptions", what: "Advertising accounts (accepted terms and price, plan, status, Stripe references; name and email of an outside company)", period: "2 years after the paid period ends or the last use; an unpaid checkout or an invitation nobody accepted 30 days"},
  // s3.6.014 (ADR docs/adr/0043-ad-invoices.md).
  {group: "adInvoices", what: "Advertising invoices (who was billed, what for, amount, payment reference)", period: "The receipt period set above, from the day of the invoice; without the person's name once the account is deleted"},
  {group: "adCampaignPrivate", what: "Private contact, terms acceptance and Stripe references of each ad", period: "2 years after the last payment"},
  // s3.6.038 (ADR docs/adr/0048-message-opt-outs.md).
  {group: "messageOptOuts", what: "Who said stop to texts, WhatsApp or marketing email (hashed number or address)", period: "5 years after the stop"},
  // s3.6.067 (ADR docs/adr/0054-event-tracking.md).
  {group: "trackingIds", what: "The random id used for event tracking instead of the account id", period: "13 months, then a new one"},
  {group: "adClicks", what: "Which ad brought a patron to FloqR, if they agreed", period: "90 days"},
  // s3.6.055 (ADR docs/adr/0055-shoutout-evidence-log.md).
  {group: "shoutoutEvidence", what: "ShoutOut evidence log: linked entries, no name, contact, text or IP address", period: "7 years"},
  {group: "shoutoutEvidenceDetails", what: "ShoutOut evidence log: who posted, changed or approved, and what the ShoutOut said", period: "7 years; 90 days after the account is deleted; longer on a legal hold"},
  {group: "shoutoutEvidenceSources", what: "ShoutOut evidence log: IP address and browser", period: "12 months; 90 days after the account is deleted; longer on a legal hold"},
  // s3.6.059 (ADR docs/adr/0056-payment-ip-and-text-approvals.md).
  {group: "paymentIpLog", what: "IP address and browser used at checkout, for card disputes", period: "12 months, or 120 days after a booked event if later; 120 days after the account is deleted; longer while a card dispute is open"},
  {group: "clubTextApprovals", what: "Short numbers in ShoutOut alerts to venues and count of wrong codes (no phone number)", period: "7 days; the count 30 days after the last text"},
  // s3.6.079 (ADR docs/adr/0059-free-shoutouts.md). In shoutouts only free ones carry expireAt.
  {group: "shoutouts", what: "Free ShoutOuts at bars: the words and name shown (paid ShoutOuts are not deleted by this)", period: "12 months"},
  {group: "freeShoutoutTurns", what: "Free ShoutOuts: one-way code that limits a person to one free an hour at a bar", period: "10 minutes after the wait ends"},
  {group: "freeShoutoutGuestCodes", what: "Free ShoutOuts: hashed one-time codes and count of tries", period: "2 hours"},
  {group: "freeShoutoutGuests", what: "Free ShoutOuts: a guest's confirmed phone number or email", period: "2 hours"},
  {group: "freeShoutoutSends", what: "Free ShoutOuts: hashed key for the sender's own status page", period: "30 days"},
  {group: "freeShoutoutApiCalls", what: "Free ShoutOuts: number of calls per app and minute (no personal data)", period: "1 hour"},
  // s3.7.012 (ADR docs/adr/0066-mingl-messaging.md).
  {group: "ringlRequests", what: "Direct Ringls waiting for an answer, with their short message", period: "30 days, or when answered"},
  {group: "minglReports", what: "Mingl messages a patron reported: that one message, who sent it and who reported it", period: "1 year while open; 180 days after a decision; 90 days after the sender's account is deleted"},
  {group: "minglThrottle", what: "Ringl and Mingl chat: how often a patron tried a code, translated or asked BOT DEE", period: "1 hour to 1 day"},
  // s3.7.013 (ADR docs/adr/0067-private-mingl-chats.md).
  {group: "minglPrivatePackages", what: "Private Mingl chats: one-time public keys a phone leaves so others can write to it", period: "90 days, or when used"},
  {group: "minglPrivateCommits", what: "Private Mingl chats: locked changes to who can read a chat", period: "120 days"},
  {group: "minglPrivateWelcomes", what: "Private Mingl chats: locked invitations for a phone to join a chat", period: "90 days"},
  {group: "minglPrivateResends", what: "Private Mingl chats: which message a new phone asked for again", period: "30 days, or when sent"},
  {group: "minglPrivateThrottle", what: "Private Mingl chats: how often a patron added phones, joined chats or changed the backup", period: "up to 1 day"},
  // s3.7.018 (ADR docs/adr/0070-mingl-calls.md).
  {group: "minglCalls", what: "Mingl calls: who called whom, when and for how long, never sound or picture", period: "1 day"},
  {group: "minglCallLines", what: "Mingl calls: the call that rings for a patron", period: "Until the call ends; 1 day at most"},
  // s3.7.014 (ADR docs/adr/0068-one-beta-program.md).
  {group: "betaSiteCodes", what: "Beta site sign-in: hash of a one-time code and the account id", period: "1 hour, or when used"},
  // s3.7.015 (ADR docs/adr/0069-access-flags-and-data-access-requests.md).
  {group: "dataAccessRequests", what: "Requests to see a patron's details: which details, why, the patron's answer and each opening, never the details", period: "1 year; 90 days after the account is deleted"},
  // ADR docs/adr/0071-botdee-guest-alerts.md. Test project only; stays empty on the live site.
  {group: "guestAlertBoards", what: "BOT DEE guest alerts test: a made-up restaurant and its screen keys (no personal data)", period: "24 hours"},
  {group: "guestAlerts", what: "BOT DEE guest alerts test: an order or party number and its state (no name or contact)", period: "24 hours"}
]);

const COUNSEL_REVIEW = Object.freeze(["later", "done"]);
const REASON_MIN = 8;
const REASON_MAX = 500;
const TEXT_MAX = 160;
const NOTE_MAX = 1000;

function text(value, max) {
  return String(value == null ? "" : value).trim().slice(0, max);
}

function isIsoDate(value) {
  const v = String(value || "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

/**
 * Validates a save from Master Admin and returns {doc, errors}.
 * confirmedBy / confirmedAt default to the signed-in admin and today, so the owner can confirm without counsel.
 * counselReview "later" is a flag for a future review; it does not stop the save.
 */
function validateSave(input = {}, actor = {}, now = new Date()) {
  const errors = [];
  const years = Number(input.receiptRetentionYears);
  if (!Number.isFinite(years) || years < MIN_YEARS || years > MAX_YEARS) {
    errors.push(`Receipt retention must be ${MIN_YEARS}–${MAX_YEARS} years.`);
  }
  const reason = text(input.reason, REASON_MAX);
  if (reason.length < REASON_MIN) errors.push(`Reason must be at least ${REASON_MIN} characters.`);
  const confirmedAt = String(input.confirmedAt == null ? "" : input.confirmedAt).trim() || now.toISOString().slice(0, 10);
  if (!isIsoDate(confirmedAt)) errors.push("Confirmed date must be YYYY-MM-DD.");
  const confirmedBy = text(input.confirmedBy, TEXT_MAX) || text(actor.name || actor.email, TEXT_MAX);
  if (!confirmedBy) errors.push("Confirmed by is required.");
  const counselReview = COUNSEL_REVIEW.includes(input.counselReview) ? input.counselReview : "later";
  const doc = {
    receiptRetentionYears: Math.round(years * 100) / 100,
    confirmedBy,
    confirmedAt,
    counselReview,
    note: text(input.note, NOTE_MAX),
    basis: "ISO/IEC 27001:2022 A.5.33 / SOC 2 CC6.5, C1.2 — documented, approved, enforced schedule",
    updatedByUid: text(actor.uid, 128)
  };
  // s3.5.096: absent means the page did not send it, so the stored value stays.
  if (input.passKeepDays !== undefined) {
    const days = Number(input.passKeepDays);
    const {MIN_PASS_KEEP_DAYS: low, MAX_PASS_KEEP_DAYS: high} = passRetention;
    if (!Number.isInteger(days) || days < low || days > high) errors.push(`Delete passes after must be ${low}–${high} days.`);
    else doc.passKeepDays = days;
  }
  return {doc, reason, errors};
}

/** Firestore Admin API path for a collection group's expireAt field. */
function ttlFieldName(projectId, group) {
  return `projects/${projectId}/databases/(default)/collectionGroups/${group}/fields/expireAt`;
}

/** Maps a Firestore Admin API Field resource (or null) to "ACTIVE" | "CREATING" | "NEEDS_REPAIR" | "OFF". */
function ttlState(field) {
  const state = field && field.ttlConfig && field.ttlConfig.state;
  return state ? String(state) : "OFF";
}

/** Summary shown on the panel. */
function summarize(policyDoc, resolved, ttl) {
  const states = ttl || [];
  const on = states.filter(row => row.state === "ACTIVE").length;
  const pick = test => states.filter(test).map(row => row.group);
  return {
    receiptRetentionYears: resolved.receiptRetentionYears,
    source: resolved.source,
    confirmed: resolved.confirmed,
    counselReview: policyDoc?.counselReview || "later",
    defaultYears: DEFAULT_RECEIPT_RETENTION_YEARS,
    passKeepDays: passRetention.keepDaysOf(policyDoc),
    ttlActive: on,
    ttlTotal: TTL_GROUPS.length,
    // s3.5.002: what the panel needs to say at a glance, and whether the button is needed at all.
    ttlTurningOn: pick(row => row.state === "CREATING"),
    ttlOff: pick(row => row.state === "OFF" || row.state === "NEEDS_REPAIR"),
    ttlUnknown: pick(row => row.state === "UNKNOWN"),
    warnings: resolved.warnings || []
  };
}

module.exports = {
  TTL_GROUPS, COUNSEL_REVIEW, REASON_MIN, REASON_MAX, MIN_YEARS, MAX_YEARS,
  validateSave, ttlFieldName, ttlState, summarize, isIsoDate
};

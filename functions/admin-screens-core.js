/* What Master Admin's older screens may show about people while "dataAccess" is on (ADR 0069, step 2).
 * Pure rules, no reads except isOn. Each list copies named fields only, so a new field stays hidden until someone adds it here. */
"use strict";
const {flag, maskEmail} = require("./feature-services-core");

const FEATURE_KEY = "dataAccess";
const MIN_GROUP = 5; // a count of fewer people could point at one of them
const str = (value, max = 200) => (value == null || typeof value === "object" ? "" : String(value).trim().slice(0, max));

/** The switch. The Firestore rules read the same record, so the screens and the database agree. */
async function isOn(db) {
  const snap = await db.collection("featureServices").doc(FEATURE_KEY).get();
  return flag((snap.exists ? snap.data() : {}).IsFeatureEnabled) === 1;
}

/** Only the public FLOQR handle. People sometimes put an email or a number in it: those don't count. */
function handleOf(data = {}) {
  const handle = str(data.floqrHandle || data.username, 60).replace(/^@+/, "");
  return handle && !/[@\s]/.test(handle) && !/\d{6,}/.test(handle.replace(/[-.()_+]/g, "")) ? `@${handle}` : "";
}
const labelOf = (uid, data) => handleOf(data) || `Account ${str(uid, 6)}`;

const scrub = value => str(value, 400).replace(/[^\s<>"'@]+@[^\s<>"',;]+/g, "[email]").replace(/\+?\d[\d\s().-]{6,}\d/g, "[number]");
const maskPhone = value => { const digits = str(value, 60).replace(/\D/g, ""); return digits ? `***${digits.slice(-2)}` : ""; };
const maskContact = value => (str(value).includes("@") ? maskEmail(value) : maskPhone(value));
const first = value => (Array.isArray(value) ? value : [value]).filter(Boolean);

function pick(data, keys) {
  const out = {};
  keys.forEach(key => {
    const value = data[key];
    if (typeof value === "boolean" || typeof value === "number") out[key] = value;
    else if (typeof value === "string" && value) out[key] = value.slice(0, 200);
  });
  return out;
}
const msOf = value => (typeof value === "number" ? value : value?.toMillis?.() || 0);
const seconds = value => ({seconds: Math.floor(msOf(value) / 1000)});

const ROLE_FIELDS = ["requestedRole", "electedRole", "serviceSubtype", "publicProfileType", "roleType", "role", "approvedRole", "memberLevel"];
const ROLE_LISTS = ["requestedRoles", "electedRoles", "approvedRoles", "roles"];

function person(uid, data = {}) {
  const row = {
    id: uid, uid, lean: true, displayName: labelOf(uid, data), floqrHandle: handleOf(data),
    ...pick(data, ["profileCompleted", "appEnabled", "active", "status", "offboarded", "accountStatus", "superAdmin", ...ROLE_FIELDS])
  };
  ROLE_LISTS.forEach(key => { if (Array.isArray(data[key])) row[key] = data[key].slice(0, 20).map(value => scrub(value).slice(0, 60)); });
  ROLE_FIELDS.forEach(key => { if (typeof row[key] === "string") row[key] = scrub(row[key]).slice(0, 60); });
  return row;
}

function mail(id, data = {}) {
  return {
    id, lean: true, ...pick(data, ["status", "sendOk", "httpStatus", "kind", "source", "trigger", "tlsProtocol", "tlsMinRequested", "tlsApiOk", "sendgridMessageId", "packageVersion", "createdAtMs"]),
    createdAtMs: Number(data.createdAtMs) || msOf(data.createdAt), to: first(data.to || data.toLower).map(maskContact),
    subject: str(data.kind || "System mail", 80), error: scrub(data.error),
    events: (Array.isArray(data.events) ? data.events : []).slice(0, 20).map(row => ({...pick(row || {}, ["event", "timestamp", "tls"]), reason: scrub(row?.reason)}))
  };
}

function text(id, data = {}) {
  return {
    id, lean: true, ...pick(data, ["status", "purpose", "source", "channel", "feature", "clubLocationId", "providerSid", "campaignId", "shoutoutId", "relatedLogId", "httpStatus", "tlsProtocol", "tlsMinRequested", "errorCode", "dryRun", "sendOk", "securityRelevant"]),
    createdAtMs: Number(data.createdAtMs) || msOf(data.createdAt), toMasked: maskPhone(data.toMasked || data.to), fromMasked: maskPhone(data.fromMasked || data.from), error: scrub(data.error)
  };
}

const MONEY = ["itemName", "orderType", "clubLocationId", "invoiceNumber", "orderId", "amountCents", "clubShareCents", "venueShareCents", "floqrShareCents", "settlementStatus", "paymentStatus", "paymentModel", "isTestPayment", "environment", "testPaymentMarker"];
const payment = (id, data = {}) => ({id, lean: true, ...pick(data, MONEY), paidAt: seconds(data.paidAt), createdAt: seconds(data.createdAt)});
/** An order keeps the account ID, so its status message still reaches the buyer. */
const order = (id, data = {}) => ({...payment(id, data), ...pick(data, ["ownerUid", "status", "mediaLicense", "shippingStatus", "fulfillmentStatus", "shippingCarrier", "trackingNumber", "trackingUrl"])});
const pickup = (id, data = {}) => ({id, lean: true, ...pick(data, ["simulation", "provider"]), booking: {mode: str(data.booking?.mode, 30)}});
const tester = (id, data = {}) => ({id, lean: true, features: data.features || {}, ...pick(data, ["status", "acceptedAtMs", "invitedByEmail"])});
const invite = (id, data = {}) => ({id, lean: true, inviteId: str(data.inviteId || id), targetUid: str(data.targetUid), ...pick(data, ["status", "createdAtMs", "expiresAtMs", "createdByEmail"])});

/** list name → collection, row, newest-first field, most rows, and the venue filter where a venue page uses it. */
const LISTS = Object.freeze({
  people: {collection: "users", row: person, max: 400},
  mail: {collection: "systemMailLogs", row: mail, order: "createdAtMs", max: 300},
  twilioSmsLogs: {collection: "twilioSmsLogs", row: text, order: "createdAtMs", max: 200},
  twilioWhatsAppLogs: {collection: "twilioWhatsAppLogs", row: text, order: "createdAtMs", max: 200},
  twilioFeatureLogs: {collection: "twilioFeatureLogs", row: text, order: "createdAtMs", max: 200},
  twilioComplianceLogs: {collection: "twilioComplianceLogs", row: text, order: "createdAtMs", max: 200},
  clubMessageDeliveries: {collection: "clubMessageDeliveries", row: text, order: "createdAt", max: 200},
  payments: {collection: "paymentLedger", row: payment, order: "paidAt", max: 250},
  orders: {collection: "serviceOrders", row: order, max: 750},
  unpaid: {collection: "serviceOrders", row: order, where: ["paymentStatus", "==", "unpaid"], max: 200},
  pickups: {collection: "pickupRequests", row: pickup, max: 750},
  testers: {collection: "betaTesters", row: tester, where: ["status", "==", "active"], max: 100},
  invites: {collection: "betaInvites", row: invite, where: ["status", "==", "pending"], max: 100}
});

const listOf = value => (Array.isArray(value) ? value : str(value, 400).split(/[,;|/]+/)).map(item => str(item, 40)).filter(Boolean);
const COUNTED = {
  City: d => [str(d.city, 40)], Country: d => [str(d.country, 40)], Music: d => listOf(d.musicInterests || d.favoriteGenres),
  Food: d => listOf(d.foodChoices || d.favoriteFoods), Hobbies: d => listOf(d.hobbies || d.generalHobbies), Events: d => listOf(d.nightlifeInterests || d.nightlifeStyle)
};
const SUMMARY_FIELDS = ["city", "country", "musicInterests", "favoriteGenres", "foodChoices", "favoriteFoods", "hobbies", "generalHobbies", "nightlifeInterests", "nightlifeStyle", "marketingConsent", "analyticsConsent", "publicProfileVisibility"];

/** Totals only. An answer fewer than five people share is left out, and so is a yes count that small. */
function summary(docs, total = docs.length) {
  const few = n => (n && n < MIN_GROUP ? null : n);
  const tops = {};
  Object.entries(COUNTED).forEach(([label, read]) => {
    const counts = new Map();
    docs.forEach(data => new Set(read(data).filter(value => value && scrub(value) === value)).forEach(value => counts.set(value, (counts.get(value) || 0) + 1)));
    tops[label] = [...counts].filter(([, n]) => n >= MIN_GROUP).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([value, n]) => ({value, n}));
  });
  return {
    total, scanned: docs.length, tops, minGroup: MIN_GROUP,
    marketing: few(docs.filter(d => d.marketingConsent).length), analytics: few(docs.filter(d => d.analyticsConsent).length),
    publicProfiles: few(docs.filter(d => str(d.publicProfileVisibility).toLowerCase() === "public").length)
  };
}

/** Finding someone needs what the patron told you: the full email, number, handle or account ID. No part of a name. */
function lookupKind(value) {
  const query = str(value, 200);
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(query)) return {kind: "email", value: query.toLowerCase()};
  const digits = query.replace(/[\s().-]/g, "");
  if (/^\+\d{8,15}$/.test(digits)) return {kind: "phone", value: digits};
  if (/^[A-Za-z0-9_-]{20,128}$/.test(query)) return {kind: "uid", value: query};
  const handle = query.replace(/^@+/, "");
  return handle.length >= 2 && !/[\s/@]/.test(handle) ? {kind: "handle", value: handle} : null;
}

/** The merge page's card. "same" says whether the two accounts share an email or a number, without showing either. */
function mergeCard(card) {
  return card && {...card, email: "", authEmail: "", phoneE164: "", authPhone: "", displayName: labelOf(card.uid, card), floqrHandle: handleOf(card), lean: true};
}
function sameContact(a, b) {
  const email = row => str(row.authEmail || row.email).toLowerCase();
  const phone = row => str(row.phoneE164 || row.authPhone).replace(/\D/g, "");
  return {email: !!email(a) && email(a) === email(b), phone: !!phone(a) && phone(a) === phone(b)};
}

module.exports = {FEATURE_KEY, MIN_GROUP, LISTS, SUMMARY_FIELDS, isOn, handleOf, labelOf, scrub, maskContact, person, summary, lookupKind, mergeCard, sameContact};

"use strict";

const crypto = require("crypto");

const PASS_KINDS = Object.freeze(["vipReservation", "vipGuest", "guestEntry", "promoterClient", "vipDoor", "eventTicket"]);
const PASS_STATUSES = Object.freeze(["active", "checkedIn", "void", "expired"]);

/* s3.4.015 pass lifecycle (owner, Dec 10): what the patron and the door see.
   active → Unused (Green) · checkedIn → Used (SkyBlue) · void → Revoked (Red) · expired, or the night is over → Expired (Purple). */
const PASS_STATES = Object.freeze({
  unused: {label: "Unused", color: "#1fbf5b", colorName: "Green"},
  used: {label: "Used", color: "#4fc3f7", colorName: "SkyBlue"},
  revoked: {label: "Revoked", color: "#e53935", colorName: "Red"},
  expired: {label: "Expired", color: "#8e44ad", colorName: "Purple"}
});

/* Why a pass was voided (owner, Dec 11). Both read in Red: "Revoked" when the host, the club or the
   table owner revokes it (or the table is a no-show), "Cancelled and Refunded" when the table was
   cancelled and its deposit refunded. The state stays "revoked" so every "is it dead?" check holds. */
const VOID_REASONS = Object.freeze({
  revoked: {label: "Revoked"},
  cancelledRefunded: {label: "Cancelled and Refunded"}
});

function voidReasonOf(row) {
  const r = row && typeof row === "object" ? row : {};
  const reason = text(r.voidReason, 40);
  return VOID_REASONS[reason] ? reason : "revoked";
}

/** A pass for night YYYY-MM-DD stays usable until 10:00 UTC the next morning (about 5–6 AM in US Eastern). */
const NIGHT_GRACE_HOURS_UTC = 34;

function passExpiresAtMs(night, explicitMs) {
  const fixed = Number(explicitMs || 0);
  if (fixed > 0) return fixed;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(night || "").trim());
  if (!m) return 0;
  const start = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isFinite(start) ? start + NIGHT_GRACE_HOURS_UTC * 3600 * 1000 : 0;
}

/** {state, label, color, colorName, expiresAtMs} for a stored pass row. */
function passLifecycle(row, nowMs = Date.now()) {
  const r = row && typeof row === "object" ? row : {};
  const status = text(r.status, 40);
  const expiresAtMs = passExpiresAtMs(r.night, r.expiresAtMs);
  let state = "unused";
  if (status === "void" || status === "revoked") state = "revoked";
  else if (status === "checkedIn") state = "used";
  else if (status === "expired") state = "expired";
  else if (expiresAtMs && Number(nowMs) > expiresAtMs) state = "expired";
  const out = {state, ...PASS_STATES[state], expiresAtMs};
  if (state === "revoked") {
    out.reason = voidReasonOf(r);
    out.label = VOID_REASONS[out.reason].label;
  }
  return out;
}

function passUsable(row, nowMs = Date.now()) {
  return passLifecycle(row, nowMs).state === "unused";
}
const SHARE_CHANNELS = Object.freeze(["inbox", "email", "sms", "whatsapp"]);

function text(v, max = 200) {
  return String(v == null ? "" : v).trim().slice(0, max);
}

function newPassId() {
  return "pass_" + crypto.randomBytes(10).toString("hex");
}

function newQrToken() {
  return crypto.randomBytes(24).toString("base64url");
}

/* s3.5.080 (ADR 0034): one code per pass, rebuilt from a server-only key, so it can be shown again. */
function passQrToken(key, passId, version = 0) {
  if (!key || !passId) throw new Error("passQrToken needs a key and a pass id.");
  return crypto.createHmac("sha256", String(key))
    .update(`floqr-pass-qr:v1:${passId}:${Number(version) || 0}`, "utf8")
    .digest("base64url").slice(0, 32);
}

function hashToken(token) {
  return crypto.createHash("sha256").update(String(token || ""), "utf8").digest("hex");
}

function passPublicUrl(token, origin = require("./public-origin").publicOrigin()) {
  const t = text(token, 200);
  if (!t) return "";
  const base = String(origin || "").replace(/\/$/, "");
  return `${base}/pass.html?t=${encodeURIComponent(t)}`;
}

function publicPass(id, row, extras = {}) {
  const out = {
    passId: id,
    kind: text(row.kind, 40),
    status: text(row.status, 40),
    clubLocationId: text(row.clubLocationId, 120),
    venueName: text(row.venueName, 160),
    night: text(row.night, 40),
    label: text(row.label, 160),
    guestName: text(row.guestName, 120),
    guestPhone: text(row.guestPhone, 40),
    guestEmail: text(row.guestEmail, 160),
    patronUid: text(row.patronUid, 120),
    issuedByUid: text(row.issuedByUid, 120),
    issuedByRole: text(row.issuedByRole, 40),
    promoterId: text(row.promoterId, 120),
    sourceReservationId: text(row.sourceReservationId, 120),
    createdAtMs: Number(row.createdAtMs || 0) || 0,
    checkedInAtMs: Number(row.checkedInAtMs || 0) || 0,
    ownerName: text(row.ownerName, 120),
    partySize: Math.max(0, Math.floor(Number(row.partySize) || 0)),
    parentPassId: text(row.parentPassId, 120),
    qrStable: row.qrStable === true,
    revokedAtMs: Number(row.revokedAtMs || 0) || 0,
    voidReason: ["void", "revoked"].includes(text(row.status, 40)) ? voidReasonOf(row) : "",
    lifecycle: passLifecycle(row, extras.nowMs),
    beta: true
  };
  if (extras.includePassToken && extras.passToken) {
    out.passToken = String(extras.passToken);
    out.passUrl = extras.passUrl || passPublicUrl(extras.passToken, extras.origin);
  }
  return out;
}

function normalizeChannel(ch) {
  const c = text(ch, 40).toLowerCase();
  return SHARE_CHANNELS.includes(c) ? c : "";
}

function normalizeKind(kind) {
  const k = text(kind, 40);
  return PASS_KINDS.includes(k) ? k : "";
}

/* s3.5.071 (ADR 0031): guest passes and pass Inbox notices are deleted 30 days after they expire. */
const GUEST_PASS_KEEP_DAYS = 30;
function guestPassDeleteAtMs(row = {}, nowMs = Date.now()) {
  const end = Number(row.expiresAtMs) || passExpiresAtMs(row.night) || Number(nowMs);
  return Math.max(end, Number(nowMs)) + GUEST_PASS_KEEP_DAYS * 86400000;
}

module.exports = {
  GUEST_PASS_KEEP_DAYS, guestPassDeleteAtMs,
  PASS_KINDS,
  PASS_STATUSES,
  PASS_STATES,
  VOID_REASONS,
  voidReasonOf,
  passExpiresAtMs,
  passLifecycle,
  passUsable,
  SHARE_CHANNELS,
  text,
  newPassId,
  newQrToken,
  passQrToken,
  hashToken,
  passPublicUrl,
  publicPass,
  normalizeChannel,
  normalizeKind
};

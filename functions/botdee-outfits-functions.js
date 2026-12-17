/* BOT DEE Outfits (ADR 0024). Master Admin → Features Mgmt → BOT DEE → Outfits.
   getBotDeeOutfitsAdmin   outfit → Anam avatar mapping, the Anam avatar list with pictures (any Master Admin)
   saveBotDeeOutfits       save the mapping and the night / Christmas windows (SOS2FA + reason)
   chooseBotDeeOutfit      patron callable: which outfit BOT DEE should wear for this moment (botDee access)
   Stored: botDeeOutfits/default (outfit → avatar id, windows, change lines). No patron data. The patron's recent
   words, local hour and date are read for one decision and never stored or logged. */
"use strict";

const {onCall, HttpsError} = require("firebase-functions/v2/https");
const {defineSecret} = require("firebase-functions/params");
const {getFirestore, FieldValue} = require("firebase-admin/firestore");
const core = require("./botdee-outfits-core");
const face = require("./botdee-face-core");
const {assertSos2faSession} = require("./sos2fa-functions");
const {isServerAdminAuth} = require("./admin-trust");

const ANAM_API_KEY = defineSecret("BOTDEE_ANAM_API_KEY");
const ADMIN_OPTS = {region: "us-central1", timeoutSeconds: 30, memory: "256MiB", secrets: [ANAM_API_KEY]};
const PATRON_OPTS = {region: "us-central1", timeoutSeconds: 15, memory: "256MiB"};
const REASON_MIN = 8;
const CACHE_MS = 60 * 1000;
const ANAM_AVATARS_URL = "https://api.anam.ai/v1/avatars";
const ANAM_TIMEOUT_MS = 8000;
const MAX_AVATAR_PAGES = 5;

let cache = {value: null, atMs: 0};

const ref = db => db.collection(core.COLLECTION).doc(core.DOC);

function anamKey() {
  const fromEnv = face.usableKey(process.env.BOTDEE_ANAM_API_KEY);
  if (fromEnv) return fromEnv;
  try {
    return face.usableKey(ANAM_API_KEY.value());
  } catch (_) {
    return "";
  }
}

function assertAdmin(request) {
  if (!request.auth?.uid) throw new HttpsError("unauthenticated", "Sign in as Master Admin.");
  if (!isServerAdminAuth(request.auth)) throw new HttpsError("permission-denied", "Master Admin only.");
}

async function assertChange(request) {
  assertAdmin(request);
  const {email} = await assertSos2faSession(request);
  const reason = String(request.data?.reason || "").trim();
  if (reason.length < REASON_MIN) {
    throw new HttpsError("invalid-argument", `Enter a reason of at least ${REASON_MIN} characters. It is saved in the audit trail.`);
  }
  return {email: email || request.auth.token?.email || "", reason: reason.slice(0, 500)};
}

/** The saved config (cached for a minute; saving clears it). A missing doc means defaults: no outfit mapped. */
async function loadConfig(db) {
  const now = Date.now();
  if (cache.value && now - cache.atMs < CACHE_MS) return cache.value;
  const snap = await ref(db).get();
  cache = {value: core.normalizeConfig(snap.exists ? snap.data() : {}), atMs: now};
  return cache.value;
}

function resetCache() {
  cache = {value: null, atMs: 0};
}

/** Anam avatars with pictures, so the owner can see which face goes with which outfit. Empty list on any failure. */
async function fetchAvatars(apiKey) {
  if (!apiKey) return {avatars: [], note: "The Anam key is not set, so the pictures cannot load."};
  const avatars = [];
  try {
    for (let page = 1; page <= MAX_AVATAR_PAGES; page += 1) {
      const res = await fetch(`${ANAM_AVATARS_URL}?page=${page}&perPage=50`, {
        headers: {Authorization: `Bearer ${apiKey}`},
        signal: AbortSignal.timeout(ANAM_TIMEOUT_MS)
      });
      if (!res.ok) throw new Error(`http_${res.status}`);
      const body = await res.json();
      (Array.isArray(body?.data) ? body.data : []).forEach(a => {
        const id = String(a?.id || "").trim();
        if (!id) return;
        const img = String(a?.imageUrl || "").trim();
        avatars.push({
          id,
          name: String(a?.displayName || "").slice(0, 80),
          variant: String(a?.variantName || "").slice(0, 80),
          imageUrl: /^https:\/\/[^\s"'<>]+$/i.test(img) && img.length <= 600 ? img : ""
        });
      });
      const last = Number(body?.meta?.lastPage) || 1;
      if (page >= last) break;
    }
    return {avatars, note: ""};
  } catch (error) {
    console.warn("BOT DEE outfits: Anam avatar list failed", error?.message || error);
    return {avatars, note: "Anam's avatar list did not load. Type the avatar id by hand, or try again."};
  }
}

function adminView(config, avatars, fallbackAvatarId) {
  return {
    enabled: config.enabled,
    nightStartHour: config.nightStartHour,
    nightEndHour: config.nightEndHour,
    christmasFrom: config.christmasFrom,
    christmasTo: config.christmasTo,
    fallbackAvatarId,
    outfits: core.OUTFITS.map(def => {
      const row = config.outfits[def.key];
      const found = avatars.find(a => a.id === (row.avatarId || (def.key === core.DEFAULT_KEY ? fallbackAvatarId : "")));
      return {
        key: def.key,
        label: def.label,
        avatarId: row.avatarId,
        enabled: row.enabled,
        line: row.line,
        usingFaceAvatar: def.key === core.DEFAULT_KEY && !row.avatarId && !!fallbackAvatarId,
        imageUrl: found ? found.imageUrl : "",
        avatarName: found ? [found.name, found.variant].filter(Boolean).join(" · ") : ""
      };
    })
  };
}

async function faceAvatarId(db) {
  const snap = await db.collection(face.SETTINGS_COLLECTION).doc(face.SETTINGS_DOC).get();
  return face.normalizeFaceSettings(snap.exists ? snap.data() : {}).avatarId;
}

exports.getBotDeeOutfitsAdmin = onCall(ADMIN_OPTS, async request => {
  try {
    assertAdmin(request);
    const db = getFirestore();
    const [config, fallback, listed] = await Promise.all([loadConfig(db), faceAvatarId(db), fetchAvatars(anamKey())]);
    return {
      ok: true,
      ...adminView(config, listed.avatars, fallback),
      avatars: listed.avatars,
      avatarNote: listed.note
    };
  } catch (error) {
    throw error instanceof HttpsError ? error : new HttpsError("internal", "Could not load the outfits.");
  }
});

exports.saveBotDeeOutfits = onCall(ADMIN_OPTS, async request => {
  try {
    const actor = await assertChange(request);
    const db = getFirestore();
    const sent = request.data?.config && typeof request.data.config === "object" ? request.data.config : {};
    const sentRows = sent.outfits && typeof sent.outfits === "object" ? sent.outfits : {};
    // A save that carries no outfit rows (the page had not loaded) must never blank the saved mapping.
    if (!core.KEYS.some(key => sentRows[key] && typeof sentRows[key] === "object")) {
      throw new HttpsError("failed-precondition", "The outfits have not loaded yet. Reload the tab and try again.");
    }
    const stored = await loadConfig(db);
    const merged = {...sent, outfits: Object.fromEntries(core.KEYS.map(key => [key, sentRows[key] && typeof sentRows[key] === "object" ? sentRows[key] : stored.outfits[key]]))};
    const {config, errors} = core.normalizeAdminInput(merged);
    if (errors.length) throw new HttpsError("invalid-argument", errors.join(" "));
    await ref(db).set({
      enabled: config.enabled,
      nightStartHour: config.nightStartHour,
      nightEndHour: config.nightEndHour,
      christmasFrom: config.christmasFrom,
      christmasTo: config.christmasTo,
      outfits: Object.fromEntries(Object.values(config.outfits).map(o => [o.key, {avatarId: o.avatarId, enabled: o.enabled, line: o.line}])),
      updatedByEmail: actor.email,
      updatedAt: FieldValue.serverTimestamp()
    });
    resetCache();
    console.info(JSON.stringify({event: "botdee.outfits.save", actorEmail: actor.email, reason: actor.reason,
      mapped: Object.values(config.outfits).filter(o => o.avatarId).map(o => o.key)}));
    const [fallback, listed] = await Promise.all([faceAvatarId(db), fetchAvatars(anamKey())]);
    return {ok: true, ...adminView(config, listed.avatars, fallback), avatars: listed.avatars, avatarNote: listed.note};
  } catch (error) {
    throw error instanceof HttpsError ? error : new HttpsError("internal", "Could not save the outfits.");
  }
});

/** For the session start: the avatar id for an outfit key (empty = not available). Exported for startBotDeeCloneVoice. */
async function avatarForOutfit(db, key) {
  const [config, fallback] = await Promise.all([loadConfig(db), faceAvatarId(db)]);
  return core.avatarFor(config, core.cleanKey(key) || core.DEFAULT_KEY, fallback);
}

/** For the session start: which outfit BOT DEE opens in (patron-local hour and date from the client). */
async function openingOutfit(db, clock) {
  const [config, fallback] = await Promise.all([loadConfig(db), faceAvatarId(db)]);
  const {hour, mmdd} = core.cleanClock(clock);
  const pick = core.pickOutfit({config, fallbackAvatarId: fallback, hour, mmdd, texts: [], current: "", turnsSinceChange: 0});
  return {outfit: pick.outfit, avatarId: core.avatarFor(config, pick.outfit, fallback)};
}

exports.chooseBotDeeOutfit = onCall(PATRON_OPTS, async request => {
  if (!request.auth?.uid) throw new HttpsError("unauthenticated", "Sign in to talk to BOT DEE.");
  const {__featureServiceHelpers: audit} = require("./feature-services-functions");
  await audit.assertFeatureAccess(request.auth, "botDee", request);
  const db = getFirestore();
  const [config, fallback] = await Promise.all([loadConfig(db), faceAvatarId(db)]);
  const lexiconRows = await require("./botdee-skills-functions").loadLiveLexicons(db).catch(() => []);
  const {hour, mmdd} = core.cleanClock(request.data);
  const pick = core.pickOutfit({
    config,
    fallbackAvatarId: fallback,
    hour,
    mmdd,
    texts: request.data?.texts,
    lexiconRows,
    current: core.cleanKey(request.data?.current),
    turnsSinceChange: request.data?.turnsSinceChange
  });
  return {ok: true, outfit: pick.outfit, changed: pick.changed, line: pick.line, reason: pick.reason};
});

exports.__botDeeOutfitHelpers = {loadConfig, avatarForOutfit, openingOutfit, resetCache, fetchAvatars, adminView};

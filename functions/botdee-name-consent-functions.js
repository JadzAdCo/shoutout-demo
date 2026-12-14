/* BOT DEE name consent callables (Release 2 C, Phase 1). Logic in botdee-name-consent-core.js; ADR 0010.
   Friend (no sign-in; the link's token is the key):
     getBotDeeNameConsent        what the friend is asked, in the language they pick
     respondBotDeeNameConsent    agree (18+ required) or decline
     withdrawBotDeeNameConsent   withdraw with the link they got: name + proof deleted at once
   Patron (signed in, BOT DEE access):
     getBotDeeNameConsentManage  the consent card: QR/link for the friend, sentence for verbal consent, status
     recordBotDeeVerbalConsent   the friend's spoken "yes", checked by Gemini, kept as proof
     forgetBotDeeName            delete a name and its proof
   Chat intents ("remember my friend Amara", "forget Amara", "who do you remember") live in bot-dee-functions.js
   and use createOrReuse / forgetByName / grantedNames below. */
"use strict";

const admin = require("firebase-admin");
const {onCall, HttpsError} = require("firebase-functions/v2/https");
const {defineSecret} = require("firebase-functions/params");
const core = require("./botdee-name-consent-core");

if (!admin.apps.length) admin.initializeApp();

const GEMINI_API_KEY = defineSecret("GEMINI_API_KEY");
const MODEL = process.env.FLOQR_GEMINI_TEXT_MODEL || "gemini-3.6-flash";
const PUBLIC_OPTS = {region: "us-central1", timeoutSeconds: 20, memory: "256MiB"};
const PATRON_OPTS = {region: "us-central1", timeoutSeconds: 20, memory: "256MiB"};
const VERBAL_OPTS = {region: "us-central1", timeoutSeconds: 60, memory: "512MiB", secrets: [GEMINI_API_KEY]};

const db = () => admin.firestore();
const ts = ms => admin.firestore.Timestamp.fromMillis(ms);

function asHttps(error) {
  if (error instanceof HttpsError) return error;
  console.error("BOT DEE name consent failed", error?.message || error);
  return new HttpsError("internal", "error");
}

async function assertPatron(request) {
  if (!request.auth?.uid) throw new HttpsError("unauthenticated", "signIn");
  const {__featureServiceHelpers: audit} = require("./feature-services-functions");
  await audit.assertFeatureAccess(request.auth, "botDee", request);
  return request.auth.uid;
}

/** The pending consent behind a friend link, or null (expired, used or unknown). */
async function byInviteToken(token) {
  if (!core.isToken(token)) return null;
  const snap = await db().collection(core.COLLECTION).where("inviteToken", "==", token).limit(1).get();
  if (snap.empty) return null;
  const doc = snap.docs[0];
  const row = doc.data();
  if (row.status !== "pending" || Number(row.expireAtMs) < Date.now()) return null;
  return {ref: doc.ref, row};
}

async function ownConsent(uid, consentId) {
  const id = String(consentId || "").trim();
  if (!/^[A-Za-z0-9]{10,40}$/.test(id)) return null;
  const snap = await db().collection(core.COLLECTION).doc(id).get();
  if (!snap.exists) return null;
  const row = snap.data();
  if (row.patronUid !== uid) return null;
  if (row.status === "pending" && Number(row.expireAtMs) < Date.now()) return null;
  return {ref: snap.ref, row};
}

/** Agree: consent row + proof in one batch; returns the withdrawal link (shown once, never stored in clear). */
async function grant({ref, row, lang, method, adultConfirmed, transcript, audio, mimeType, checkModel}) {
  const nowMs = Date.now();
  const withdrawToken = core.newToken();
  const {consent, proof} = core.grantRows({row, lang, method, nowMs, withdrawToken, adultConfirmed, transcript, audio, mimeType, checkModel});
  const batch = db().batch();
  batch.update(ref, {
    ...consent,
    inviteToken: admin.firestore.FieldValue.delete(),
    expireAt: ts(consent.expireAtMs),
    updatedAt: admin.firestore.FieldValue.serverTimestamp()
  });
  batch.set(db().collection(core.PROOF_COLLECTION).doc(ref.id), {...proof, consentId: ref.id, expireAt: ts(proof.expireAtMs)});
  await batch.commit();
  console.info(JSON.stringify({event: "botdee.name_consent_granted", consentId: ref.id, method: consent.method, lang: consent.lang}));
  return core.withdrawUrl(withdrawToken, consent.lang);
}

async function deleteConsent(ref) {
  const batch = db().batch();
  batch.delete(ref);
  batch.delete(db().collection(core.PROOF_COLLECTION).doc(ref.id));
  await batch.commit();
}

/* ---------------- friend ---------------- */

exports.getBotDeeNameConsent = onCall(PUBLIC_OPTS, async request => {
  try {
    const lang = core.langOf(request.data?.lang);
    const found = await byInviteToken(request.data?.token);
    if (!found) return {ok: false, status: "expired", text: core.page(lang), langs: core.LANG_NAMES};
    const {row} = found;
    return {
      ok: true,
      status: "pending",
      name: row.name,
      lang,
      statement: core.statementFor(lang, {name: row.name, patron: row.patronFirstName}),
      text: core.page(lang),
      langs: core.LANG_NAMES
    };
  } catch (error) {
    throw asHttps(error);
  }
});

exports.respondBotDeeNameConsent = onCall(PUBLIC_OPTS, async request => {
  try {
    const lang = core.langOf(request.data?.lang);
    const found = await byInviteToken(request.data?.token);
    if (!found) return {ok: false, status: "expired"};
    if (request.data?.decision !== "agree") {
      // No thanks: nothing is kept.
      await deleteConsent(found.ref);
      console.info(JSON.stringify({event: "botdee.name_consent_declined", consentId: found.ref.id}));
      return {ok: true, status: "declined"};
    }
    if (request.data?.adult !== true) throw new HttpsError("invalid-argument", "needAdult");
    const withdrawLink = await grant({...found, lang, method: "page", adultConfirmed: true});
    return {ok: true, status: "granted", withdrawUrl: withdrawLink};
  } catch (error) {
    throw asHttps(error);
  }
});

exports.withdrawBotDeeNameConsent = onCall(PUBLIC_OPTS, async request => {
  try {
    const token = String(request.data?.token || "");
    if (!core.isToken(token)) return {ok: false, status: "expired"};
    const snap = await db().collection(core.COLLECTION).where("withdrawTokenHash", "==", core.hashToken(token)).limit(1).get();
    if (snap.empty) return {ok: false, status: "expired"};
    await deleteConsent(snap.docs[0].ref);
    console.info(JSON.stringify({event: "botdee.name_consent_withdrawn", consentId: snap.docs[0].id}));
    return {ok: true, status: "withdrawn"};
  } catch (error) {
    throw asHttps(error);
  }
});

/* ---------------- patron ---------------- */

function manageView(ref, row, friendLang, uiLang) {
  const lang = core.langOf(friendLang || row.lang);
  return {
    ok: true,
    consentId: ref.id,
    name: row.name,
    status: row.status,
    grantedAtMs: row.grantedAtMs || null,
    method: row.method || "",
    friendLang: lang,
    friendUrl: row.status === "pending" && row.inviteToken ? core.friendUrl(row.inviteToken, lang) : "",
    verbal: row.status === "pending" ? core.verbalFor(lang, row.name) : "",
    text: core.manage(uiLang),
    langs: core.LANG_NAMES
  };
}

exports.getBotDeeNameConsentManage = onCall(PATRON_OPTS, async request => {
  try {
    const uid = await assertPatron(request);
    const found = await ownConsent(uid, request.data?.consentId);
    if (!found) return {ok: false, status: "notFound", text: core.manage(request.data?.uiLang)};
    return manageView(found.ref, found.row, request.data?.friendLang, request.data?.uiLang);
  } catch (error) {
    throw asHttps(error);
  }
});

async function geminiJson(parts) {
  const {GoogleGenAI} = require("@google/genai");
  const key = String(process.env.GEMINI_API_KEY || (() => {
    try {
      return GEMINI_API_KEY.value();
    } catch (_) {
      return "";
    }
  })() || "").trim();
  if (!key) throw new HttpsError("failed-precondition", "notConfigured");
  const ai = new GoogleGenAI({apiKey: key});
  const response = await ai.models.generateContent({
    model: MODEL,
    contents: [{role: "user", parts}],
    config: {temperature: 0, responseMimeType: "application/json"}
  });
  const body = (response?.candidates?.[0]?.content?.parts || []).map(p => p?.text || "").join("").trim()
    .replace(/^```(?:json)?/i, "").replace(/```$/, "");
  try {
    return JSON.parse(body.slice(body.indexOf("{"), body.lastIndexOf("}") + 1));
  } catch (_) {
    return null;
  }
}

exports.recordBotDeeVerbalConsent = onCall(VERBAL_OPTS, async request => {
  try {
    const uid = await assertPatron(request);
    const found = await ownConsent(uid, request.data?.consentId);
    if (!found || found.row.status !== "pending") return {ok: false, status: "notFound"};
    const lang = core.langOf(request.data?.lang);
    const clip = core.checkAudio(request.data?.audio, request.data?.mimeType);
    if (!clip.ok) throw new HttpsError("invalid-argument", clip.code);
    // Transcription and a yes/no check only — the model is told not to identify or describe the speaker.
    const verdict = core.readVerbalCheck(await geminiJson([
      {text: core.verbalCheckPrompt(lang, found.row.name)},
      {inlineData: {mimeType: clip.mimeType, data: clip.data}}
    ]));
    try {
      await require("./gemini-api-access-log").logGeminiApiAccess(db(), {
        ok: true, operation: "botDeeVerbalConsent", model: MODEL, uid, details: {consentId: found.ref.id, accepted: verdict.ok, lang}
      });
    } catch (_) {}
    if (!verdict.ok) return {ok: false, status: "notClear"};
    const withdrawLink = await grant({
      ...found, lang, method: "verbal", adultConfirmed: true, transcript: verdict.transcript, audio: clip.data,
      mimeType: clip.mimeType, checkModel: MODEL
    });
    return {ok: true, status: "granted", withdrawUrl: withdrawLink};
  } catch (error) {
    throw asHttps(error);
  }
});

exports.forgetBotDeeName = onCall(PATRON_OPTS, async request => {
  try {
    const uid = await assertPatron(request);
    const found = await ownConsent(uid, request.data?.consentId);
    if (!found) return {ok: false, status: "notFound"};
    await deleteConsent(found.ref);
    console.info(JSON.stringify({event: "botdee.name_forgotten", consentId: found.ref.id}));
    return {ok: true, status: "forgotten"};
  } catch (error) {
    throw asHttps(error);
  }
});

/* ---------------- used by executeBotSession ---------------- */

async function patronConsents(uid) {
  const snap = await db().collection(core.COLLECTION).where("patronUid", "==", uid).limit(core.MAX_ACTIVE + 10).get();
  const nowMs = Date.now();
  return snap.docs.map(doc => ({ref: doc.ref, row: doc.data()}))
    .filter(({row}) => Number(row.expireAtMs) > nowMs);
}

/** Granted first names for this patron (for the system instruction and "who do you remember"). */
async function grantedNames(uid) {
  return (await patronConsents(uid)).filter(({row}) => row.status === "granted").map(({row}) => row.name).sort();
}

/** "remember my friend Amara": reuse an open card, say it's known, or create a new pending consent. */
async function createOrReuse({uid, name, patronFirstName, nowMs = Date.now()}) {
  const all = await patronConsents(uid);
  const key = core.nameKey(name);
  const same = all.find(({row}) => row.nameKey === key);
  if (same && same.row.status === "granted") return {kind: "already", name: same.row.name};
  if (same) return {kind: "pending", name: same.row.name, url: core.manageUrl(same.ref.id)};
  if (all.length >= core.MAX_ACTIVE) return {kind: "limit", n: core.MAX_ACTIVE};
  const today = all.filter(({row}) => nowMs - Number(row.createdAtMs || 0) < 24 * 60 * 60 * 1000).length;
  if (today >= core.MAX_NEW_PER_DAY) return {kind: "limit", n: core.MAX_ACTIVE};
  const ref = db().collection(core.COLLECTION).doc();
  const row = core.pendingRow({patronUid: uid, patronFirstName, name, nowMs, inviteToken: core.newToken()});
  await ref.set({...row, expireAt: ts(row.expireAtMs), createdAt: admin.firestore.FieldValue.serverTimestamp()});
  console.info(JSON.stringify({event: "botdee.name_consent_requested", consentId: ref.id}));
  return {kind: "created", name: row.name, url: core.manageUrl(ref.id)};
}

async function forgetByName(uid, name) {
  const key = core.nameKey(name);
  const hits = (await patronConsents(uid)).filter(({row}) => row.nameKey === key);
  for (const {ref} of hits) await deleteConsent(ref);
  return hits.length;
}

exports.grantedNames = grantedNames;
exports.createOrReuse = createOrReuse;
exports.forgetByName = forgetByName;
exports.patronConsents = patronConsents;

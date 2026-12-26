/* Provider update forms (page-update.html) and first messages (Master Admin → AI Portal → Review & import).
 *   pageUpdate                   the form. No sign-in: the private link's token is the key.
 *   pageUpdateAdmin              Master Admin: review updates, write first messages. Nothing is sent to a new contact from here.
 *   scheduledPageUpdateCleanup   daily: photos of forms that were never sent
 * Logic: page-update-service.js. Records and retention: docs/RECORD-OF-PROCESSING.md. */
"use strict";

const crypto = require("crypto");
const admin = require("firebase-admin");
const {onCall, HttpsError} = require("firebase-functions/v2/https");
const {onSchedule} = require("firebase-functions/v2/scheduler");
const {defineSecret} = require("firebase-functions/params");
const {isServerAdminEmail} = require("./admin-trust");
const {sendSystemMail} = require("./mail-log");
const {publicOrigin} = require("./public-origin");
const {entityOrigin} = require("./entity-page-core");
const {PageUpdateError, createService} = require("./page-update-service");

if (!admin.apps.length) admin.initializeApp();

const GEMINI_API_KEY = defineSecret("GEMINI_API_KEY");
const SENDGRID_API_KEY = defineSecret("SENDGRID_API_KEY");
const MODEL = process.env.FLOQR_GEMINI_TEXT_MODEL || "gemini-3.6-flash";
const FROM_EMAIL = "login@floqr.app";

async function askGemini(prompt) {
  const {GoogleGenAI} = require("@google/genai");
  const ai = new GoogleGenAI({apiKey: String(GEMINI_API_KEY.value() || "").trim()});
  const response = await ai.models.generateContent({
    model: MODEL, contents: [{role: "user", parts: [{text: prompt}]}], config: {temperature: 0.2, responseMimeType: "application/json"}
  });
  const answer = (response?.candidates?.[0]?.content?.parts || []).map(part => part?.text || "").join("");
  try {
    await require("./gemini-api-access-log").logGeminiApiAccess(admin.firestore(), {ok: true, operation: "pageUpdateEnglish", model: MODEL, uid: "", details: {}});
  } catch (_) { /* the log is best effort */ }
  return JSON.parse(answer.slice(answer.indexOf("{"), answer.lastIndexOf("}") + 1));
}

/** The body is not logged: it holds a code or a private stop link. */
async function sendMail({to, kind, subject, text, fromName = "FloqR", replyTo}) {
  const result = await sendSystemMail({
    apiKey: SENDGRID_API_KEY.value(), kind, source: "pageUpdate", trigger: "function", to, from: FROM_EMAIL, fromName, replyTo, subject, textBody: text, redactBody: true
  });
  if (result?.ok === false) throw new Error("The email was not accepted.");
}

const bucket = () => admin.storage().bucket();
const fileUrl = (path, token) => `https://firebasestorage.googleapis.com/v0/b/${bucket().name}/o/${encodeURIComponent(path)}?alt=media&token=${token}`;

const files = {
  async save(path, buffer, contentType) {
    const token = crypto.randomUUID();
    await bucket().file(path).save(buffer, {resumable: false, contentType, metadata: {metadata: {firebaseStorageDownloadTokens: token}}});
    return fileUrl(path, token);
  },
  async copy(from, to) {
    const [buffer] = await bucket().file(from).download();
    const [meta] = await bucket().file(from).getMetadata();
    return files.save(to, buffer, meta.contentType);
  },
  remove: path => bucket().file(path).delete({ignoreNotFound: true}),
  removeAll: prefix => bucket().deleteFiles({prefix, force: true}),
  async foldersOlderThan(prefix, beforeMs) {
    const [found] = await bucket().getFiles({prefix});
    return [...new Set(found.filter(file => Date.parse(file.metadata.timeCreated) < beforeMs).map(file => file.name.slice(prefix.length).split("/")[0]))];
  }
};

/* Until entity.floqr.app is connected, the page answers at the function's own address. */
const pageOrigin = () => entityOrigin() || `https://us-central1-${process.env.GCLOUD_PROJECT || "shoutoutdemo-5b402"}.cloudfunctions.net/entityPage`;

const service = () => createService({db: admin.firestore(), ask: askGemini, mail: sendMail, files, siteOrigin: publicOrigin, pageOrigin});

async function run(actions, request, ...more) {
  const {action, ...input} = request.data || {};
  if (!Object.hasOwn(actions, action)) throw new HttpsError("invalid-argument", "Unknown action.");
  try {
    return await actions[action](input, ...more);
  } catch (error) {
    if (error instanceof PageUpdateError) throw new HttpsError(error.code, error.message, error.details);
    console.error("page update failed", {action, message: error?.message || String(error)});
    throw new HttpsError("internal", "Something went wrong. Nothing you typed is lost. Try again.");
  }
}

exports.pageUpdate = onCall({
  region: "us-central1", timeoutSeconds: 60, memory: "512MiB", maxInstances: 10, secrets: [GEMINI_API_KEY, SENDGRID_API_KEY]
}, request => run(service().form, request));

exports.pageUpdateAdmin = onCall({
  region: "us-central1", timeoutSeconds: 120, memory: "512MiB", secrets: [SENDGRID_API_KEY]
}, request => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in required.");
  const token = request.auth.token || {};
  if (token.masterAdmin !== true && !(token.email_verified === true && isServerAdminEmail(token.email))) throw new HttpsError("permission-denied", "Master Admin required.");
  return run(service().admin, request, request.auth.uid, token.email || "");
});

exports.scheduledPageUpdateCleanup = onSchedule({schedule: "every 24 hours", timeZone: "UTC", region: "us-central1", memory: "512MiB"}, async () => {
  console.info("page update cleanup", await service().cleanup());
});

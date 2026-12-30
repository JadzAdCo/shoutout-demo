/* Master Admin → Ads → Switches. Rules: ./service-switches-core.js. ADR: docs/adr/0062-service-switches.md.
 * A change and its entry in the tamper-evident log are saved together, so neither exists without the other. */
"use strict";

const admin = require("firebase-admin");
const {onCall, HttpsError} = require("firebase-functions/v2/https");
const {defineSecret} = require("firebase-functions/params");
const core = require("./service-switches-core");
const {NO_KEY} = require("./event-tracking");
const {assertAdmin, auditRecord, appendChainedAudit, headRef, checkChain} = require("./feature-services-functions").__featureServiceHelpers;

if (!admin.apps.length) admin.initializeApp();
const db = admin.firestore();
const SEGMENT_WRITE_KEY = defineSecret("SEGMENT_WRITE_KEY");
const OPTS = {region: "us-central1", timeoutSeconds: 30, memory: "256MiB", secrets: [SEGMENT_WRITE_KEY]};
const LOG_ROWS = 20;

const refs = () => [db.collection("adControls").doc("global"), db.collection("trackingSettings").doc("global")];
const stateOf = ([ads, tracking]) => core.normalize({ads: ads.data(), tracking: tracking.data()});
const keySaved = () => ![undefined, "", NO_KEY].includes(SEGMENT_WRITE_KEY.value());

exports.getServiceSwitches = onCall(OPTS, async request => {
  await assertAdmin(request, "switch.view");
  const [snaps, log] = await Promise.all([db.getAll(...refs()), checkChain(500)]);
  const changes = log.rows.filter(row => row.eventType === core.EVENT_TYPE).reverse().slice(0, LOG_ROWS)
    .map(row => ({id: row.targetId, on: row.after?.on === true, by: row.actorEmail, reason: row.reason, atMs: row.createdAtMs}));
  return {switches: core.rows(stateOf(snaps)), keySaved: keySaved(), changes, log: {ok: log.ok, checked: log.checked, issue: log.issue}};
});

exports.setServiceSwitch = onCall(OPTS, async request => {
  const {sessionId} = await assertAdmin(request, core.EVENT_TYPE);
  const {id, on, reason} = request.data || {};
  const switches = await db.runTransaction(async tx => {
    const [head, ...snaps] = await tx.getAll(headRef(), ...refs());
    const before = stateOf(snaps);
    const made = core.change(before, {id, on, reason}, {keySaved: keySaved()});
    if (made.error) throw new HttpsError("failed-precondition", made.error);
    const nowMs = Date.now();
    tx.set(db.collection(made.collection).doc("global"), {...made.patch, updatedAtMs: nowMs}, {merge: true});
    appendChainedAudit(tx, head, auditRecord(request, {
      eventType: core.EVENT_TYPE, target: {type: "switch", id}, before: {on: !on}, after: {on}, reason: String(reason).trim(), sessionId, nowMs
    }));
    const [ads, tracking] = snaps.map(snap => snap.data() || {});
    return core.rows(core.normalize(made.collection === "adControls" ? {ads: {...ads, ...made.patch}, tracking} : {ads, tracking: {...tracking, ...made.patch}}));
  });
  return {switches};
});

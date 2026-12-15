/* Cloud Usage meter: add one Gemini call to the day's per-feature counter.
 * Best effort and never throws: a metering problem must not break the feature that called Gemini.
 * Stores feature, UTC day, call count and token totals only. Nothing that identifies a person, no prompt, no reply. */
"use strict";

const admin = require("firebase-admin");
const core = require("./cloud-usage-core");

function recordGeminiUsage(feature, response, now) {
  try {
    if (!admin.apps.length) admin.initializeApp();
    const at = now instanceof Date ? now : new Date();
    const f = core.normalizeFeature(feature);
    const day = core.dayKey(at);
    const {inputTokens, outputTokens} = core.tokensFrom(response);
    const inc = admin.firestore.FieldValue.increment;
    return admin.firestore().collection(core.COLLECTION).doc(core.counterId(day, f)).set({
      day, feature: f, calls: inc(1), inputTokens: inc(inputTokens), outputTokens: inc(outputTokens),
      expireAt: core.expireAtFor(at), updatedAt: admin.firestore.FieldValue.serverTimestamp()
    }, {merge: true}).catch(err => console.warn("cloud usage meter failed", String(err?.message || err).slice(0, 200)));
  } catch (err) {
    console.warn("cloud usage meter failed", String(err?.message || err).slice(0, 200));
    return Promise.resolve();
  }
}

module.exports = {recordGeminiUsage};

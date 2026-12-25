/* s3.5.096 (ADR 0015): the lock on AI features that use EU, UK and EEA patrons' details.
 * The database switch privacySettings/aiRouting.euAiReady is not enough on its own: the server must also
 * confirm that those AI calls run on an EU endpoint. Set EU_AI_ENDPOINT_LIVE in the same change that
 * moves the calls to Vertex AI in the EU, never before. */
"use strict";

const EU_AI_ENDPOINT_LIVE = false;

function euAiState(doc, endpointLive = EU_AI_ENDPOINT_LIVE) {
  const switchSet = doc?.euAiReady === true;
  return {endpointLive, switchSet, ready: endpointLive && switchSet};
}

module.exports = {EU_AI_ENDPOINT_LIVE, euAiState};

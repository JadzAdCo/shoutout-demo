/* messageStop: the address behind every unsubscribe link (ADR docs/adr/0048-message-opt-outs.md). No sign-in: the signed token is the key.
 *   POST from a mail app's own Unsubscribe button (RFC 8058)   stops that channel
 *   POST {"all": true} from stop-messages.html                 stops every channel
 *   GET                                                        opens the page. It stops nothing, because mail scanners open links. */
"use strict";

const admin = require("firebase-admin");
const {onRequest} = require("firebase-functions/v2/https");
const {defineSecret} = require("firebase-functions/params");
const optOut = require("./message-optout");

if (!admin.apps.length) admin.initializeApp();
const STOP_LINK_KEY = defineSecret("CLUB_AUTH_CODE_PEPPER");

exports.messageStop = onRequest({region: "us-central1", timeoutSeconds: 30, memory: "256MiB", maxInstances: 10, cors: true, secrets: [STOP_LINK_KEY]}, async (req, res) => {
  try {
    await optOut.handleStop(req, res, {db: admin.firestore(), secret: STOP_LINK_KEY.value()});
  } catch (error) {
    console.error("messageStop failed", error?.message || error);
    res.status(500).json({stopped: false});
  }
});

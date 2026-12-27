/* The company that runs FLOQR, spelled as on its Delaware registration (owner, 27 Dec 2026).
   The legal texts repeat it in words; company-details.test.js keeps them equal. */
"use strict";

const LEGAL_NAME = "Jadz Marketing & Ad Co LLC";
const TRADE_NAME = "FloqMedia";
const ADDRESS = "8 The Green, Ste B, Dover, DE 19901-3618, USA";

const PRIVACY_EMAIL = "privacy@floqr.app";
const SUPPORT_EMAIL = "support@floqr.app";

module.exports = {LEGAL_NAME, TRADE_NAME, ADDRESS, PRIVACY_EMAIL, SUPPORT_EMAIL, ISSUER: `${LEGAL_NAME}, trading as ${TRADE_NAME}, ${ADDRESS}`};

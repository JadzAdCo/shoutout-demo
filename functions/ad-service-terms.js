/* FLOQR Advertising Service Terms (s3.6.013, ADR 0042). The page, the acceptance record and the server all use this text
   until Master Admin publishes a version at Legal & Retention → Legal Documents (link name below); then that one is used.
   The same text is the starter template in floqr-legal-docs.js; ad-service.test.js keeps the two equal. */
"use strict";

const crypto = require("crypto");
const {HttpsError} = require("firebase-functions/v2/https");

const SLUG = "advertising-service-terms";
const TITLE = "FLOQR Advertising Service Terms and Conditions";
const BODY = `These terms apply when a venue, business or person ("you") uses the FLOQR advertising service ("the service"). By ticking the box and pressing Accept, you agree to them and to the price shown on that page. If you accept for a business, you confirm that you may do so.

The service is provided by Jadz Marketing & Ad Co LLC, trading as FloqMedia, 8 The Green, Ste B, Dover, DE 19901-3618, USA ("FLOQR").

## 1. The service
You can make ads for your venue or business. FLOQR shows approved ads in the FLOQR app, for example in Translate, ShoutOut and VIP reserV. Ads made with Make an ad run for 14 days each. With the ad form you can also buy a single ad or a monthly ad, and you can list a business or an ad surface in Si-nema; the form shows how long it runs. FLOQR does not promise a number of views, clicks, visits or sales.

## 2. Free and paid use
The service may be offered free of charge. FLOQR may start charging for it. If that happens, FLOQR sends you a message with a link to these terms and the price. You are never charged unless you accept the price and pay by card. Until you do, you cannot make new ads. Ads that were already approved run to their end.

## 3. Price and renewal
The price is shown before you accept. A single ad is paid once. A subscription is monthly or yearly, as offered, and renews automatically for the same period at the same price until you cancel. Taxes may be added where the law requires it. Stripe processes the payment; FLOQR does not see your card number.

## 4. Changing the price
A new price applies only to new subscriptions. Your price stays the same while your subscription runs without a break.

## 5. Cancelling
You can cancel at any time on the page where you accepted these terms. Your subscription then stays active until the end of the period you paid for and does not renew.

## 6. No refunds
Payments for advertising are not refunded. This applies to every form: subscriptions, single ads, monthly ads and Si-nema listings. It includes unused time, a subscription cancelled during a paid period, and ads or listings that FLOQR does not approve. If FLOQR does not approve a monthly ad or a Si-nema listing, its subscription is stopped so that you are not charged again. A charge made by mistake, such as a double charge, is corrected. This section does not limit any right to a refund that the law gives you and that cannot be waived.

## 7. Your ads
FLOQR reviews every ad and may refuse or remove one. You confirm that you have the rights to the text, names and pictures you use, and that your ad is true and legal. Ads must not be misleading, discriminatory, hateful or sexual, must not promote illegal goods or services, and must follow the rules on alcohol and age limits in the places where they are shown.

## 8. Ending the service
FLOQR may suspend or end your use if you break these terms, do not pay, or put other people at risk. If FLOQR stops the whole service, your subscription does not renew.

## 9. Responsibility
The service is provided as it is available. As far as the law allows, FLOQR is not responsible for lost profit or indirect loss, and its total responsibility to you is limited to what you paid for the service in the 12 months before the event. Nothing here limits responsibility that the law does not allow to be limited.

## 10. Your information
FLOQR keeps your acceptance (the version of these terms, the price and the time), your subscription details and, for a business without a FLOQR account, its name and contact email. The FLOQR Privacy Policy explains how long, why, and how to have it deleted.

## 11. Changes to these terms
A new version applies when you accept it. FLOQR keeps a record of the version you accepted.`;

const hashOf = (version, body) => crypto.createHash("sha256").update(`${version}\n${body}`).digest("hex");

/** The published version, or the text above. */
async function current(db) {
  const snap = await db.collection("legalPublished").doc(SLUG).get();
  const live = snap.exists ? snap.data() || {} : {};
  const body = String(live.body || "").trim() || BODY;
  const version = live.body ? `v${Number(live.version) || 1}` : "2026-12-27.1";
  return {title: String(live.title || "") || TITLE, body, version, hash: hashOf(version, body)};
}

/** Every form that takes money for an ad (s3.6.014, ADR 0042): the buyer ticked the terms and the no-refund line. Returns the proof to store. */
async function requireAcceptance(db, data = {}) {
  if (data.acceptTerms !== true) throw new HttpsError("failed-precondition", "Accept the terms and conditions first. If you do not see them, reload the page.");
  const {version, hash} = await current(db);
  return {atMs: Date.now(), termsVersion: version, termsHash: hash};
}

module.exports = {SLUG, TITLE, BODY, current, requireAcceptance};

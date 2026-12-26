"use strict";
/* Club ads (s3.6.004, ADR 0040): the server side. Only createClubAd may write a free ad. */
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const core = require("./ad-core");

const fn = fs.readFileSync(path.join(__dirname, "ad-functions.js"), "utf8");

assert.ok(/value\.paymentMode === "free"\) throw new HttpsError\("invalid-argument"/.test(fn), "createAdCampaign refuses free");
const club = fn.slice(fn.indexOf("exports.createClubAd"), fn.indexOf("exports.startAdCampaignCheckout"));
assert.ok(club.length > 500, "createClubAd exists");
assert.ok(/clubAdQuoteFor\(settings, poster\.key\)/.test(club) && /if \(!ready\) throw/.test(club), "price comes from the server quote; no price refuses");
assert.ok(/status: paid \? "awaiting_payment" : "pending_approval"/.test(club) && /paymentStatus: paid \? "unpaid" : "waived"/.test(club));
assert.ok(/startCheckoutForExisting\(/.test(club) && /secrets: \[STRIPE_SECRET_KEY\]/.test(club), "paid ads use the card checkout");
assert.ok(!/request\.data\?\.(price|paid|priceCents)/.test(club), "the browser never sets the price");
assert.ok(/posterType === "club"/.test(club), "only a club poster identity");
assert.ok(/slots: \[\.\.\.core\.CLUB_AD_SLOTS\]/.test(club));
assert.ok(/waiting\.size >= 3/.test(club), "three waiting ads at most");
assert.ok(/media\.kind !== "image"/.test(club));
assert.ok(/notifyMasterAdmins/.test(club) && /writeAdAudit/.test(club));
assert.ok(/clubAdsPaid: bit\(input\.clubAdsPaid/.test(fn), "Master Admin can set the switch");
assert.ok(/clubAdsPaid: Number\(settings\.clubAdsPaid\) === 1/.test(fn), "identities call tells Club Admin");
assert.ok(/clubAdsPaid: 0/.test(fn), "free is the default");

// A waived, pending ad can be approved with no extra step.
assert.deepStrictEqual(core.canApprove({status: "pending_approval", paymentStatus: "waived"}), {ok: true});

// s3.6.004 shipped without this export, so Make an ad could never submit.
const index = fs.readFileSync(path.join(__dirname, "index.js"), "utf8");
assert.ok(/createClubAd: adFns\.createClubAd/.test(index), "createClubAd is exported, so it deploys");
["createClubAd", "getAdPostingIdentities", "setAdSettings"].forEach(name =>
  assert.ok(new RegExp(`add_fns recordAdEvent[^\\n]*\\b${name}\\b`).test(fs.readFileSync(path.join(__dirname, "../.github/workflows/functions-ci.yml"), "utf8")), name));

// The quote: free at launch, then the allowance, then the price.
const on = {clubAdsPaid: 1, clubAdPriceCents: 2500, clubAdFreePerClub: 2, clubAdPaidSinceMs: 1000};
const free = (createdAtMs, status = "active") => ({paymentMode: "free", createdAtMs, status});
assert.deepStrictEqual(core.clubAdQuote({clubAdPriceCents: 2500}), {paid: false, freeLeft: 0, priceCents: 0, ready: true});
assert.strictEqual(core.clubAdQuote(on, [free(1), free(2), free(3)]).freeLeft, 2, "launch ads do not use the allowance");
assert.strictEqual(core.clubAdQuote(on, [free(1500), free(1600, "rejected")]).freeLeft, 1, "a rejected ad gives the free one back");
assert.strictEqual(core.clubAdQuote(on, [free(1500), {paymentMode: "payg", createdAtMs: 1600}]).freeLeft, 1, "paid ads do not count");
assert.deepStrictEqual(core.clubAdQuote(on, [free(1500), free(1600)]), {paid: true, freeLeft: 0, priceCents: 2500, ready: true});
assert.strictEqual(core.clubAdQuote({clubAdsPaid: 1}).ready, false, "paid with no price is refused, not free");
assert.strictEqual(core.clubAdQuote({clubAdsPaid: 1, clubAdPriceCents: 25}).ready, false, "under Stripe's minimum");
assert.ok(/Set the club ad price before making club ads paid/.test(fn));

console.log("club-ad-server tests passed");

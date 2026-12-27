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
assert.ok(!/request\.data\?\.(price|paid|priceCents)/.test(club), "the browser never sets the price");
assert.ok(/posterType === "club"/.test(club), "only a club poster identity");
assert.ok(/slots: \[\.\.\.core\.CLUB_AD_SLOTS\]/.test(club));
assert.ok(/waiting\.size >= 3/.test(club), "three waiting ads at most");
assert.ok(/media\.kind !== "image"/.test(club));
assert.ok(/notifyMasterAdmins/.test(club) && /writeAdAudit/.test(club));

// A waived, pending ad can be approved with no extra step.
assert.deepStrictEqual(core.canApprove({status: "pending_approval", paymentStatus: "waived"}), {ok: true});

assert.ok(/if \(!service\.canPost\) throw/.test(club), "a priced service needs a subscription");
assert.ok(!/clubAdsPaid|clubAdFreePerClub/.test(fn), "no paid switch and no free allowance");

// s3.6.004 shipped without this export, so Make an ad could never submit.
const index = fs.readFileSync(path.join(__dirname, "index.js"), "utf8");
["createClubAd", "adServiceTerms", "adServiceAdmin", "clubAdSubscribe", "clubAdSubscriptionUpdate"].forEach(name => assert.ok(index.includes(`${name}: adFns.${name}`), `${name} is exported, so it deploys`));
["createClubAd", "getAdPostingIdentities", "setAdSettings", "adServiceTerms", "adServiceAdmin", "clubAdSubscribe", "clubAdSubscriptionUpdate", "stripeFloqrWebhook"].forEach(name =>
  assert.ok(new RegExp(`add_fns recordAdEvent[^\\n]*\\b${name}\\b`).test(fs.readFileSync(path.join(__dirname, "../.github/workflows/functions-ci.yml"), "utf8")), name));

console.log("club-ad-server tests passed");

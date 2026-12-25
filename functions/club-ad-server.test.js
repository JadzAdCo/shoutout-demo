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
assert.ok(/Number\(settings\.clubAdsPaid\) === 1/.test(club), "the paid switch decides free or paid");
assert.ok(/clubAdFreePerClub/.test(club) && /clubAdPriceCents/.test(club), "price and free allowance come from Master Admin settings");
assert.ok(/has not set the price yet/.test(club), "paid with no price refuses instead of making a free ad");
assert.ok(/status: paid \? "awaiting_payment" : "pending_approval"/.test(club) && /paymentStatus: paid \? "unpaid" : "waived"/.test(club));
assert.ok(/createAdCheckout\(/.test(club) && /secrets: \[STRIPE_SECRET_KEY\]/.test(fn.slice(fn.indexOf("exports.createClubAd"), fn.indexOf("exports.createClubAd") + 200)), "paid ads use the card checkout");
assert.ok(/clubAdPriceCents: Math\.min\(1000000/.test(fn) && /clubAdFreePerClub: Math\.min\(50/.test(fn), "setAdSettings bounds both");
assert.ok(/posterType === "club"/.test(club), "only a club poster identity");
assert.ok(/status: "pending_approval"/.test(club) && /paymentStatus: "waived"/.test(club) && /priceCents: 0/.test(club));
assert.ok(/slots: \[\.\.\.core\.CLUB_AD_SLOTS\]/.test(club));
assert.ok(/waiting\.size >= 3/.test(club), "three waiting ads at most");
assert.ok(/media\.kind !== "image"/.test(club));
assert.ok(/notifyMasterAdmins/.test(club) && /writeAdAudit/.test(club));
assert.ok(/clubAdsPaid: bit\(input\.clubAdsPaid/.test(fn), "Master Admin can set the switch");
assert.ok(/clubAdsPaid: Number\(settings\.clubAdsPaid\) === 1/.test(fn), "identities call tells Club Admin");
assert.ok(/clubAdsPaid: 0/.test(fn), "free is the default");

// A waived, pending ad can be approved with no extra step.
assert.deepStrictEqual(core.canApprove({status: "pending_approval", paymentStatus: "waived"}), {ok: true});

console.log("club-ad-server tests passed");

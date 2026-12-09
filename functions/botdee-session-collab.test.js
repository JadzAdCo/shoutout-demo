"use strict";

/* Room collab (s3.4.002): host = originator, no voting; request / accept host transfer;
   FloorPlan SMARTview sync; SharedPayment SMARTview (host pays last, 1-hour window, fee split equally). */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const core = require("./botdee-session-core");
const hp = require("./botdee-room-host-pay-core");

const root = path.resolve(__dirname, "..");
const read = file => fs.readFileSync(path.join(root, file), "utf8");

function room(overrides = {}) {
  return {
    hostUid: "host-1",
    memberUids: ["host-1", "g1", "g2"],
    status: "open",
    expiresAtMs: Date.now() + 60_000,
    ...overrides
  };
}

const SNAP = {clubLocationId: "aurelia", night: "2026-12-12", sectionId: "v1", sectionLabel: "V1", partySize: 4};

test("host decides the shared pick; no group vote", () => {
  const live = room();
  const proposed = core.proposeSharedTransaction({room: live, actorUid: "host-1", kind: "vip", snapshot: SNAP, nowMs: 1});
  assert.equal(proposed.ok, true);
  assert.equal("votes" in proposed.sharedTransaction, false);
  assert.equal(core.canCommitSharedChoice({...live, sharedTransaction: proposed.sharedTransaction}).ok, true);
  assert.equal(core.canCommitSharedChoice(live).ok, false, "a group needs the host's pick first");
  assert.equal(core.canCommitSharedChoice(room({memberUids: ["host-1"]})).ok, true);
  const guest = core.proposeSharedTransaction({room: live, actorUid: "g1", kind: "vip", snapshot: SNAP, nowMs: 1});
  assert.equal(guest.reason, "not_host");
  assert.equal(typeof core.voteSharedTransaction, "undefined");
  assert.equal(typeof core.nominateHost, "undefined");
  assert.equal(typeof core.voteHost, "undefined");
  assert.equal(core.HOST_ELECTION_RATIO, undefined);
});

test("clip drops checkout secrets", () => {
  const clipped = core.clipSharedTransaction({
    kind: "vip",
    snapshot: {clubLocationId: "aurelia", checkoutUrl: "https://checkout.stripe.com/c", sectionId: "v1", partySize: 2}
  });
  assert.equal(JSON.stringify(clipped.snapshot).includes("checkout"), false);
});

test("guest requests host; host accepts and transfers (not during payment)", () => {
  const live = room();
  const asked = hp.requestHost({room: live, actorUid: "g1", nowMs: 5});
  assert.equal(asked.ok, true);
  assert.equal(hp.requestHost({room: live, actorUid: "host-1"}).reason, "already_host");
  assert.equal(hp.requestHost({room: live, actorUid: "stranger"}).reason, "not_member");
  const withReq = {...live, hostRequest: asked.hostRequest};
  assert.equal(hp.respondHostRequest({room: withReq, actorUid: "g2", accept: true}).reason, "not_host");
  const declined = hp.respondHostRequest({room: withReq, actorUid: "host-1", accept: false});
  assert.equal(declined.transferred, false);
  const accepted = hp.respondHostRequest({room: withReq, actorUid: "host-1", accept: true});
  assert.equal(accepted.transferred, true);
  assert.equal(accepted.hostUid, "g1");
  const started = hp.startSharedPayment({room: live, actorUid: "host-1", subtotal: 90, nowMs: 0});
  const paying = {...withReq, sharedPayment: started.sharedPayment};
  assert.equal(hp.requestHost({room: paying, actorUid: "g2"}).reason, "payment_in_progress");
  assert.equal(hp.respondHostRequest({room: paying, actorUid: "host-1", accept: true}).reason, "payment_in_progress");
  const view = core.publicCollab({...paying}, "g1");
  assert.equal(view.paymentInProgress, true);
  assert.equal(view.viewerRequestedHost, true);
});

test("member exit: next joined member hosts; a departing host stays responsible while the group pays", () => {
  const exit = core.applyMemberExit(room(), "host-1");
  assert.equal(exit.end, false);
  assert.equal(exit.hostUid, "g1");
  assert.deepEqual(exit.memberUids, ["g1", "g2"]);
  const started = hp.startSharedPayment({room: room(), actorUid: "host-1", subtotal: 90, nowMs: 0});
  const paying = core.applyMemberExit({...room(), sharedPayment: started.sharedPayment}, "host-1");
  assert.equal(paying.hostUid, "host-1");
  assert.equal(core.applyMemberExit({...room(), hostUid: "g1", memberUids: ["g1"]}, "g1").end, true);
});

test("FloorPlan: host-only writes, everyone sees the same state; confirm becomes the shared pick", () => {
  const live = room();
  assert.equal(hp.setFloorPlan({room: live, actorUid: "g1", patch: {}}).reason, "not_host");
  const opened = hp.setFloorPlan({room: live, actorUid: "host-1", patch: {clubLocationId: "temp-democlub-1", night: "2026-12-12", time: "22:30", view: "3d"}, nowMs: 10});
  assert.equal(opened.floorPlan.open, true);
  assert.equal(opened.floorPlan.view, "3d");
  assert.equal(hp.setFloorPlan({room: {...live, floorPlan: opened.floorPlan}, actorUid: "host-1", patch: {confirm: true}}).reason, "pick_section");
  const picked = hp.setFloorPlan({room: {...live, floorPlan: opened.floorPlan}, actorUid: "host-1", patch: {sectionId: "aurelia-b1", sectionLabel: "B1", partySize: 4}, nowMs: 11});
  const confirmed = hp.setFloorPlan({room: {...live, floorPlan: picked.floorPlan}, actorUid: "host-1", patch: {confirm: true}, nowMs: 12});
  assert.equal(confirmed.floorPlan.confirmed, true);
  const snap = hp.floorPlanToSharedSnapshot(confirmed.floorPlan);
  assert.equal(snap.sectionId, "aurelia-b1");
  const moved = hp.setFloorPlan({room: {...live, floorPlan: confirmed.floorPlan}, actorUid: "host-1", patch: {sectionId: "aurelia-b2"}, nowMs: 13});
  assert.equal(moved.floorPlan.confirmed, false, "changing the section needs a new confirm");
  const closed = hp.setFloorPlan({room: {...live, floorPlan: moved.floorPlan}, actorUid: "host-1", patch: {close: true}, nowMs: 14});
  assert.equal(closed.floorPlan.open, false);
  assert.equal(core.publicCollab({...live, floorPlan: opened.floorPlan}, "g2").floorPlan.night, "2026-12-12");
});

test("SharedPayment: equal split, fee split equally, host last, own pay link only", () => {
  const live = room();
  assert.equal(hp.startSharedPayment({room: live, actorUid: "g1", subtotal: 300}).reason, "not_host");
  const started = hp.startSharedPayment({room: live, actorUid: "host-1", subtotal: 300, serviceFee: 10, nowMs: 0});
  const sp = started.sharedPayment;
  assert.deepEqual(sp.lines.map(l => l.uid), ["g1", "g2", "host-1"]);
  assert.deepEqual(sp.lines.map(l => l.shareCents), [10000, 10000, 10000]);
  assert.deepEqual(sp.lines.map(l => l.feeCents), [333, 333, 334]);
  assert.equal(sp.deadlineMs, hp.PAYMENT_WINDOW_MS);
  let r = {...live, sharedPayment: sp};
  assert.equal(hp.payShare({room: r, actorUid: "host-1", nowMs: 1}).reason, "host_pays_last");
  assert.equal(hp.payShare({room: r, actorUid: "g1", payToken: "wrong", nowMs: 1}).reason, "bad_link");
  r = {...r, sharedPayment: hp.payShare({room: r, actorUid: "g1", nowMs: 2}).sharedPayment};
  r = {...r, sharedPayment: hp.payShare({room: r, actorUid: "g2", nowMs: 3}).sharedPayment};
  assert.equal(hp.hostCanPay(r.sharedPayment, 4), true);
  const done = hp.payShare({room: r, actorUid: "host-1", nowMs: 5});
  assert.equal(done.sharedPayment.status, "complete");
  const pub = hp.publicSharedPayment(done.sharedPayment, "g1", 6);
  assert.equal(pub.lines.filter(l => l.payToken).length, 1, "each member sees only their own pay link");
  assert.equal(pub.receipt.yourPortion.total, 103.33);
  assert.match(pub.receipt.refundPolicy, /card that paid/);
  assert.equal(pub.mock, false);
  assert.equal(pub.provider, "stripe");
});

test("Stripe checkout: only your own line, your own link, host last; Stripe confirm is idempotent", () => {
  const live = room();
  const sp = hp.startSharedPayment({room: live, actorUid: "host-1", subtotal: 300, serviceFee: 10, nowMs: 0}).sharedPayment;
  const r = {...live, sharedPayment: sp};
  const g1 = sp.lines.find(l => l.uid === "g1");
  assert.equal(hp.prepareShareCheckout({room: r, actorUid: "g1", payToken: "", nowMs: 1}).reason, "bad_link");
  assert.equal(hp.prepareShareCheckout({room: r, actorUid: "g1", payToken: sp.lines[1].payToken, nowMs: 1}).reason, "bad_link", "another member's link");
  const ready = hp.prepareShareCheckout({room: r, actorUid: "g1", payToken: g1.payToken, nowMs: 1});
  assert.equal(ready.ok, true);
  assert.equal(ready.amountCents, 10333);
  assert.equal(ready.currency, "usd");
  const host = sp.lines.find(l => l.isHost);
  assert.equal(hp.prepareShareCheckout({room: r, actorUid: "host-1", payToken: host.payToken, nowMs: 1}).reason, "host_pays_last");
  const paid = hp.payShare({room: r, actorUid: "g1", payToken: g1.payToken, paymentRef: "pi_test_1", nowMs: 2});
  assert.equal(paid.ok, true);
  const again = hp.payShare({room: {...r, sharedPayment: paid.sharedPayment}, actorUid: "g1", payToken: g1.payToken, paymentRef: "pi_test_1", nowMs: 3});
  assert.equal(again.duplicate, true, "webhook + payment-return confirm both arrive");
  assert.equal(paid.sharedPayment.lines.find(l => l.uid === "g1").paymentRef, "pi_test_1");
});

test("SharedPayment: host unlocks at 50 min; unpaid shares move to the host at 60 min", () => {
  const live = room();
  const sp = hp.startSharedPayment({room: live, actorUid: "host-1", subtotal: 90, nowMs: 0}).sharedPayment;
  assert.equal(hp.hostCanPay(sp, hp.HOST_UNLOCK_MS - 1), false);
  assert.equal(hp.hostCanPay(sp, hp.HOST_UNLOCK_MS), true);
  let r = {...live, sharedPayment: sp};
  r = {...r, sharedPayment: hp.payShare({room: r, actorUid: "g1", nowMs: 10}).sharedPayment};
  const settled = hp.settleDeadline(r.sharedPayment, hp.PAYMENT_WINDOW_MS + 1).sharedPayment;
  const g2 = settled.lines.find(l => l.uid === "g2");
  const host = settled.lines.find(l => l.isHost);
  assert.equal(g2.status, "covered_by_host");
  assert.equal(host.coverCents, 3000);
  assert.equal(hp.payShare({room: {...r, sharedPayment: settled}, actorUid: "g2", nowMs: hp.PAYMENT_WINDOW_MS + 2}).reason, "covered_by_host");
  const hostPaid = hp.payShare({room: {...r, sharedPayment: settled}, actorUid: "host-1", nowMs: hp.PAYMENT_WINDOW_MS + 3});
  assert.equal(hostPaid.sharedPayment.status, "host_covered");
  assert.equal(hostPaid.paidCents, 6000);
  assert.equal(hp.startSharedPayment({room: live, actorUid: "host-1", subtotal: 90, shares: {g1: 10, g2: 10, "host-1": 10}}).reason, "shares_mismatch");
  assert.equal(hp.cancelSharedPayment({room: {...live, sharedPayment: hostPaid.sharedPayment}, actorUid: "host-1"}).reason, "not_collecting");
});

test("callables, deploy list and client use host transfer, FloorPlan and SharedPayment — no voting", () => {
  const fns = read("functions/botdee-session-functions.js");
  ["requestBotDeeRoomHost", "respondBotDeeRoomHostRequest", "setBotDeeRoomFloorPlan", "startBotDeeRoomSharedPayment",
    "cancelBotDeeRoomSharedPayment", "proposeBotDeeRoomTransaction"].forEach(name => {
    assert.match(fns, new RegExp(`exports\\.${name} =`));
    assert.match(read("functions/index.js"), new RegExp(name));
    assert.match(read(".github/workflows/functions-ci.yml"), new RegExp(name));
  });
  assert.match(fns, /assertFeatureAccess\(request\.auth, "roomFloorPay"/);
  assert.match(fns, /collab: core\.publicCollab\(live\.data, uid\)/, "live Room listener hydrates collab");
  ["voteBotDeeRoomTransaction", "nominateBotDeeRoomHost", "voteBotDeeRoomHost", "payBotDeeRoomShare"].forEach(name => {
    assert.doesNotMatch(fns, new RegExp(`exports\\.${name}`));
    assert.doesNotMatch(read("functions/index.js"), new RegExp(name));
  });
  assert.match(read(".github/workflows/functions-ci.yml"), /\[firebase-delete-room-votes\]/);
  assert.match(read(".github/workflows/functions-ci.yml"), /voteBotDeeRoomHost payBotDeeRoomShare; do/);
  const commerce = read("functions/commerce-functions.js");
  assert.match(commerce, /botDeeRoomShare: "botDee"/);
  assert.match(commerce, /if \(type === "botDeeRoomShare"\) \{\s*\/\/ s3\.4\.003/);
  assert.match(commerce, /roomStore\.prepareShareCheckout\(/);
  assert.match(commerce, /payload\.payerUid = request\.auth\.uid/);
  assert.match(commerce, /if \(order\.orderType === "botDeeRoomShare"\) \{/);
  assert.match(commerce, /sessionStore\.fulfillSharePayment\(/);
  assert.match(commerce, /type === "suprstarRequest" \|\| type === "botDeeRoomShare"/);
  const smart = read("botdee-smartview.js");
  assert.match(smart, /renderCollabStrip/);
  assert.match(smart, /data-rs-request-host/);
  assert.match(smart, /function openFloorPlanPopout/);
  assert.match(smart, /function openSharedPaymentPopout/);
  assert.match(smart, /orderType: "botDeeRoomShare"/);
  assert.match(smart, /data-guest-mode/);
  assert.doesNotMatch(smart, /nominateBotDeeRoomHost|voteBotDeeRoom|data-rs-vote|data-rs-nominate/);
  assert.doesNotMatch(smart, /vip\.html/);
  assert.match(read("functions/bot-dee-functions.js"), /applyRoomCollabToOutcome/);
  assert.match(read("functions/data-classification-core.js"), /"hostRequest"/);
  assert.match(read("functions/data-classification-core.js"), /"sharedPayment"/);
  assert.doesNotMatch(read("functions/data-classification-core.js"), /"hostBallot"/);
});

test("hold gate copy: host decides, no vote wording", () => {
  assert.match(core.holdGateMessage("failed"), /host/i);
  assert.doesNotMatch(core.holdGateMessage("failed"), /vote|60%|invite/i);
  assert.doesNotMatch(core.holdGateMessage("not_found"), /vote/i);
  assert.doesNotMatch(core.denialMessage("choice_not_ready"), /60%|vote/i);
  const session = read("functions/bot-dee-functions.js");
  assert.match(session, /holdGateMessage\(written\?\.error \|\| written\?\.reason\)/);
  assert.match(session, /canCommitSharedChoice\(latest.data\)/);
  assert.doesNotMatch(session, /voteSharedTransaction|nominateHost|voteHost/);
});

test("collab writes go through a room transaction; deny codes are defined", () => {
  const store = read("functions/botdee-session-store.js");
  assert.match(store, /async function mutateRoom/);
  assert.match(store, /runTransaction/);
  assert.match(store, /const COLLAB_DENY = new Set\(/);
  ["requestHost", "respondHostRequest", "setFloorPlan", "startSharedPayment", "prepareShareCheckout", "fulfillSharePayment", "cancelSharedPayment"].forEach(fn => {
    assert.match(store, new RegExp(`async function ${fn}\\(`));
  });
  const smart = read("botdee-smartview.js");
  assert.match(smart, /function applyCollabToVipCard/);
  assert.match(smart, /function watchVipRoom/);
});

test("Bugbot: host cover added after Checkout opened stays due; Stripe charge amount is what counts", () => {
  const live = room();
  const sp = hp.startSharedPayment({room: live, actorUid: "host-1", subtotal: 90, nowMs: 0}).sharedPayment;
  let r = {...live, sharedPayment: sp};
  const host = sp.lines.find(l => l.isHost);
  // Host opens Checkout at 50 min for their own 30.00; g1 and g2 never pay; Stripe confirms after the hour.
  const ready = hp.prepareShareCheckout({room: r, actorUid: "host-1", payToken: host.payToken, nowMs: hp.HOST_UNLOCK_MS});
  assert.equal(ready.amountCents, 3000);
  const late = hp.payShare({room: r, actorUid: "host-1", payToken: host.payToken, paymentRef: "pi_host_1", paidCents: 3000, nowMs: hp.PAYMENT_WINDOW_MS + 5});
  assert.equal(late.ok, true);
  assert.equal(late.partial, true);
  assert.equal(late.dueCents, 6000, "the two guest shares moved onto the host are still owed");
  const hostLine = late.sharedPayment.lines.find(l => l.isHost);
  assert.equal(hostLine.status, "pending");
  assert.equal(hostLine.paidCents, 3000);
  assert.equal(late.sharedPayment.status, "collecting");
  r = {...r, sharedPayment: late.sharedPayment};
  assert.equal(hp.prepareShareCheckout({room: r, actorUid: "host-1", payToken: host.payToken, nowMs: hp.PAYMENT_WINDOW_MS + 6}).amountCents, 6000);
  const dup = hp.payShare({room: r, actorUid: "host-1", payToken: host.payToken, paymentRef: "pi_host_1", paidCents: 3000, nowMs: hp.PAYMENT_WINDOW_MS + 7});
  assert.equal(dup.duplicate, true, "same PaymentIntent is not counted twice");
  const rest = hp.payShare({room: r, actorUid: "host-1", payToken: host.payToken, paymentRef: "pi_host_2", paidCents: 6000, nowMs: hp.PAYMENT_WINDOW_MS + 8});
  assert.equal(rest.sharedPayment.status, "host_covered");
  assert.deepEqual(rest.sharedPayment.lines.find(l => l.isHost).paymentRefs, ["pi_host_1", "pi_host_2"]);
  const pub = hp.publicSharedPayment(rest.sharedPayment, "host-1", hp.PAYMENT_WINDOW_MS + 9);
  assert.equal(pub.lines.find(l => l.isHost).paid, 90);
});

test("Bugbot: PaymentIntent id read from an expanded object; charged amount passed through", () => {
  const commerce = read("functions/commerce-functions.js");
  assert.match(commerce, /shareIntent && typeof shareIntent === "object" \? shareIntent\.id : shareIntent/);
  assert.match(commerce, /stripeAmountTotalCents:/);
  const store = read("functions/botdee-session-store.js");
  assert.match(store, /paymentRef, paidCents\}\)/);
});

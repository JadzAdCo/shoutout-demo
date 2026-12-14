/* Translate invites (s3.4.057): SMS + WhatsApp links, friend search, schedule rules, SMARTnotification payload, page wiring. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const share = require("../translate-share");
const tr = require("./translate-core");

const ROOT = path.join(__dirname, "..");
const read = rel => fs.readFileSync(path.join(ROOT, rel), "utf8");
const NOW = 1_800_000_000_000;
const HOUR = 60 * 60 * 1000;

test("text-message and WhatsApp links carry the invite text and link", () => {
  const sms = share.smsHref("Join me in FLOQR Translate. Code ABC234", "https://x.test/translate.html?join=ABC234");
  assert.ok(sms.startsWith("sms:?&body="));
  assert.equal(decodeURIComponent(sms.slice("sms:?&body=".length)), "Join me in FLOQR Translate. Code ABC234\nhttps://x.test/translate.html?join=ABC234");
  const wa = share.whatsAppHref("Hi & bye", "https://x.test/t?a=1&b=2");
  assert.ok(wa.startsWith("https://wa.me/?text="));
  assert.equal(decodeURIComponent(wa.slice("https://wa.me/?text=".length)), "Hi & bye\nhttps://x.test/t?a=1&b=2");
  assert.ok(!wa.includes("&b=2"), "the link's own & must be encoded");
});

test("text-message link is for the US and Canada only; WhatsApp is never limited", () => {
  assert.equal(share.smsAllowed({phone: "+1 (410) 555-0134"}), true);
  assert.equal(share.smsAllowed({phone: "+14105550134", locale: "de-DE"}), true);
  assert.equal(share.smsAllowed({phone: "+447911123456", locale: "en-US"}), false);
  assert.equal(share.smsAllowed({locale: "en-US"}), true);
  assert.equal(share.smsAllowed({locale: "fr-CA"}), true);
  assert.equal(share.smsAllowed({locale: "en-GB"}), false);
  assert.equal(share.smsAllowed({locale: "en"}), false);
  assert.equal(share.smsAllowed({}), false);
  assert.equal(share.smsAllowed(), false);
});

test("friend search lists nothing until you type, ignores accents and case, and caps the list", () => {
  const friends = [{uid: "1", name: "Berdan Özgül"}, {uid: "2", name: "Anna Feline"}, {uid: "3", name: "Omer"}, {uid: "4", name: "Ebou Taal"}];
  assert.deepEqual(share.filterFriends(friends, ""), []);
  assert.deepEqual(share.filterFriends(friends, "   "), []);
  assert.deepEqual(share.filterFriends(friends, "OZGUL").map(f => f.uid), ["1"]);
  assert.deepEqual(share.filterFriends(friends, "an").map(f => f.uid), ["1", "2"]);
  assert.equal(share.filterFriends(Array.from({length: 20}, (_, i) => ({uid: String(i), name: "Pat " + i})), "pat").length, 6);
  assert.deepEqual(share.filterFriends(null, "a"), []);
  assert.deepEqual(share.filterFriends([{uid: "9"}], "a"), []);
});

test("schedule input round-trips through the device clock", () => {
  const ms = new Date(2026, 11, 20, 18, 5).getTime();
  assert.equal(share.localInputValue(ms), "2026-12-20T18:05");
  assert.equal(share.parseLocalInput("2026-12-20T18:05"), ms);
  assert.ok(Number.isNaN(share.parseLocalInput("")));
  assert.ok(Number.isNaN(share.parseLocalInput("tomorrow")));
  assert.match(share.whenLabel(ms, "en-US"), /Dec/);
});

test("a schedule must be 5 minutes to 7 days ahead; 0 clears it", () => {
  assert.equal(tr.scheduleBlock(0, NOW), "");
  assert.equal(tr.scheduleBlock(NOW + 6 * 60 * 1000, NOW), "");
  assert.equal(tr.scheduleBlock(NOW + 7 * 24 * HOUR, NOW), "");
  assert.equal(tr.scheduleBlock(NOW + 60 * 1000, NOW), "schedule_too_soon");
  assert.equal(tr.scheduleBlock(NOW - HOUR, NOW), "schedule_too_soon");
  assert.equal(tr.scheduleBlock(NOW + 8 * 24 * HOUR, NOW), "schedule_too_far");
  assert.equal(tr.scheduleBlock(NaN, NOW), "bad_schedule");
  assert.equal(tr.scheduleBlock("soon", NOW), "bad_schedule");
});

test("a scheduled room is kept 24 hours after its start, never less than the normal 24 hours", () => {
  assert.equal(tr.scheduledExpiryMs(NOW + 48 * HOUR, NOW), NOW + 72 * HOUR);
  assert.equal(tr.scheduledExpiryMs(NOW - HOUR, NOW), NOW + 24 * HOUR);
  assert.ok(tr.scheduledExpiryMs(NOW + tr.SCHEDULE_MAX_LEAD_MS, NOW) <= NOW + 8 * 24 * HOUR, "at most 8 days");
});

function room(extra = {}) {
  return {
    mode: "p2p", status: "open", hostUid: "host", memberUids: ["host"], invitedUids: ["friend"],
    members: {host: {name: "Don", hearLanguage: "en"}}, scheduledStartMs: NOW + 2 * HOUR, expiresAtMs: NOW + 26 * HOUR, ...extra
  };
}

test("scheduled-room SMARTnotification goes to the host and invited friends, with the right link", () => {
  const host = tr.scheduledNotification("room123", room(), "host", NOW);
  assert.equal(host.viewerRole, "host");
  assert.equal(host.joinHref, "./translate.html?room=room123");
  assert.equal(host.smartNotification, 1);
  assert.equal(host.hostName, "Don");
  assert.equal(host.started, false);
  const friend = tr.scheduledNotification("room123", room(), "friend", NOW);
  assert.equal(friend.viewerRole, "invitee");
  assert.equal(friend.joinHref, "./translate.html?invite=room123");
  const joined = tr.scheduledNotification("room123", room({memberUids: ["host", "friend"]}), "friend", NOW);
  assert.equal(joined.joinHref, "./translate.html?room=room123");
  assert.equal(tr.scheduledNotification("room123", room(), "stranger", NOW), null);
});

test("no SMARTnotification for Chat now rooms, ended or expired rooms, or an old start", () => {
  assert.equal(tr.scheduledNotification("r", room({scheduledStartMs: 0}), "host", NOW), null);
  assert.equal(tr.scheduledNotification("r", room({status: "ended"}), "host", NOW), null);
  assert.equal(tr.scheduledNotification("r", room({expiresAtMs: NOW - 1}), "host", NOW), null);
  assert.equal(tr.scheduledNotification("r", null, "host", NOW), null);
  const started = room({scheduledStartMs: NOW - 10 * 60 * 1000});
  assert.equal(tr.scheduledNotification("r", started, "host", NOW).started, true);
  assert.equal(tr.scheduledNotification("r", room({scheduledStartMs: NOW - 2 * HOUR}), "host", NOW), null);
});

test("the notification carries no code, no invite list and no other member's id", () => {
  const note = tr.scheduledNotification("room123", room({code: "ABC234"}), "friend", NOW);
  const json = JSON.stringify(note);
  assert.ok(!json.includes("ABC234"));
  assert.ok(!json.includes("invitedUids"));
  assert.ok(!json.includes("friend"));
});

test("the scheduling callables are exported, gated and in the [firebase-deploy-translate] subset", () => {
  const index = read("functions/index.js");
  const ci = read(".github/workflows/functions-ci.yml");
  const src = read("functions/translate-functions.js");
  for (const name of ["scheduleTranslateRoom", "listTranslateNotifications"]) {
    assert.match(index, new RegExp(`${name}: require\\("./translate-functions"\\)\\.${name}`));
    assert.match(ci, new RegExp(`\\b${name}\\b`));
    const start = src.indexOf(`exports.${name}`);
    const body = src.slice(start, src.indexOf("\nexports.", start + 10));
    assert.match(body, /assertAccess\(request\)/, `${name} must check feature access`);
  }
  const sched = src.slice(src.indexOf("exports.scheduleTranslateRoom"), src.indexOf("exports.listTranslateNotifications"));
  assert.match(sched, /room\.hostUid !== uid/, "only the host schedules");
  assert.match(sched, /consumeThrottle\(uid, nowMs\)/);
  assert.match(sched, /tr\.scheduleBlock\(startMs, nowMs\)/);
  assert.match(sched, /Math\.max\(tr\.scheduledExpiryMs\(startMs, nowMs\), Number\(room\.expiresAtMs/, "a schedule never shortens retention");
});

test("a scheduled invite says so and keeps the room's expiry on the notification", () => {
  const src = read("functions/translate-functions.js");
  const invite = src.slice(src.indexOf("exports.inviteTranslateFriend"), src.indexOf("exports.scheduleTranslateRoom"));
  assert.match(invite, /const scheduled = Number\(room\.scheduledStartMs \|\| 0\) > nowMs/);
  assert.match(invite, /tr\.scheduledInviteBody\(me\.name\)/);
  assert.match(invite, /expireAt: admin\.firestore\.Timestamp\.fromMillis\(Number\(room\.expiresAtMs\)/);
  const body = tr.scheduledInviteBody("Ana <b>");
  assert.ok(!body.includes("<"), "names are cleaned");
  assert.match(body, /never recorded/);
});

test("the room page: status lobby first, active chat when the friend joins, one mic switch, patron search", () => {
  const html = read("translate.html");
  assert.match(html, /id="trRoom" class="tr-view hidden" data-phase="lobby"/);
  for (const id of ["trQrBtn", "trInviteBtn", "trInviteMoreBtn", "trStatusBtn", "trRoomSheet", "trFriendSearch", "trSmsSend", "trWaSend", "trMailSend", "trConnectNow", "trSchedPick", "trWhenAt", "trSchedGo", "trSettingsBtn", "trHoldSwitch"]) {
    assert.match(html, new RegExp(`id="${id}"`), `${id} is on the page`);
  }
  assert.ok(!/name="trMicMode"/.test(html), "the two radio buttons are gone");
  assert.match(html, /<script src="\.\/translate-share\.js/);
  const app = read("translate-app.js");
  assert.match(app, /function setPhase\(/);
  assert.match(app, /FLOQRTranslateShare/);
  assert.match(app, /scheduleTranslateRoom/);
});

test("the Search SMARTnotification handles a Translate room", () => {
  const sv = read("smartvisuals-view.js");
  assert.match(sv, /listTranslateNotifications/);
  assert.match(sv, /renderTranslateNotification/);
});

test("s3.4.060 US/Canada numbers: +1 added for you, area code first, ten digits", () => {
  assert.equal(share.usCaNumber("(555) 234-5678"), "+15552345678");
  assert.equal(share.usCaNumber("1 555 234 5678"), "+15552345678");
  assert.equal(share.usCaNumber("+1 555 234 5678"), "+15552345678");
  assert.equal(share.usCaNumber("123-456-7890"), "");
  assert.equal(share.usCaNumber("555234567"), "");
  assert.equal(share.usCaNumber(""), "");
});

test("s3.4.060 world numbers must start with + and a country code", () => {
  assert.equal(share.worldNumber("+44 20 7946 0958"), "+442079460958");
  assert.equal(share.worldNumber("+971 50 123 4567"), "+971501234567");
  assert.equal(share.worldNumber("020 7946 0958"), "");
  assert.equal(share.worldNumber("+0123456789"), "");
  assert.equal(share.worldNumber("+12345"), "");
});

test("s3.4.060 invite links open the patron's own app, with the number or address filled in", () => {
  const sms = share.smsHrefTo("+15552345678", "Join me", "https://x.test/?join=ABC");
  assert.match(sms, /^sms:\+15552345678\?&body=/);
  assert.match(decodeURIComponent(sms), /Join me\nhttps:\/\/x\.test/);
  assert.match(share.whatsAppHrefTo("+442079460958", "Hi", "https://x.test/"), /^https:\/\/wa\.me\/442079460958\?text=/);
  const mail = share.mailHref("friend@example.com", "Translate", "Hi", "https://x.test/");
  assert.match(mail, /^mailto:friend@example\.com\?subject=Translate&body=/);
  assert.equal(share.isEmail("friend@example.com"), true);
  assert.equal(share.isEmail("friend@"), false);
});

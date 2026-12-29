/* Schedule SMARTnotification (s3.6.039): an assigned shift shows on Search at once with Approve / Decline,
   and the venue's elected channels (Club Admin → Notifications) decide how the worker is told. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const {clubAllowsNotifyChannel} = require("./scheduling-core");

const ROOT = path.join(__dirname, "..");
const read = rel => fs.readFileSync(path.join(ROOT, rel), "utf8");

function loadView() {
  const win = {
    document: {readyState: "complete", getElementById: () => null, querySelector: () => null, addEventListener() {}},
    location: {search: ""},
    fetch: () => Promise.resolve({ok: false})
  };
  win.window = win;
  const sandbox = {window: win, document: win.document, fetch: win.fetch, console, URLSearchParams, Date, Promise, setTimeout, clearTimeout, sessionStorage: {getItem: () => null, setItem() {}}};
  vm.runInNewContext(read("smartvisuals-view.js"), sandbox);
  return win.FLOQRSmartVisuals;
}

test("the card says Shift: venue, day, start–end with Approve and Decline", () => {
  const sv = loadView();
  const start = new Date(2027, 0, 8, 20, 0).getTime();
  const end = new Date(2027, 0, 9, 2, 0).getTime();
  const html = sv.renderScheduleNotification({id: "s1", venueName: "Club <Aurelia>", startsAtMs: start, endsAtMs: end});
  assert.match(html, /data-sv="schedule-notification"/);
  assert.match(html, /Shift: Club &lt;Aurelia&gt;, /);
  assert.doesNotMatch(html, /<Aurelia>/);
  assert.match(html, /data-sv-approve[^>]*>Approve</);
  assert.match(html, /data-sv-decline[^>]*>Decline</);
  assert.match(html, /\u2013/);
});

test("the card uses only the signed-in worker's own shifts, pending and not yet over, via existing callables", () => {
  const src = read("smartvisuals-view.js");
  assert.match(src, /listScheduleShifts/);
  assert.match(src, /mineOnly: true/);
  assert.match(src, /respondToScheduleShift/);
  assert.match(src, /=== "pending" && Number\(row\.endsAtMs \|\| 0\) > now/);
  /* a refused BOT DEE call must not hide the shift */
  assert.match(src, /botCall\(\{\}\)\.then\(rows\)\.catch\(\(\) => \[\]\)/);
  /* nothing is stored in the browser except the existing dismiss flag */
  assert.doesNotMatch(src.slice(src.indexOf("renderScheduleNotification(payload)"), src.indexOf("function renderRoom")), /localStorage|indexedDB/);
});

test("the venue's elected channels decide: unticked In-app, Email and Push stop the message", () => {
  /* the exact shape Club Admin → Notifications saves */
  const saved = {inApp: false, push: false, email: false, smsEnabled: true, smsSubscribed: true, whatsappEnabled: true};
  assert.equal(clubAllowsNotifyChannel(saved, "inapp"), false);
  assert.equal(clubAllowsNotifyChannel(saved, "email"), false);
  assert.equal(clubAllowsNotifyChannel(saved, "push"), false);
  assert.equal(clubAllowsNotifyChannel(saved, "sms"), true);
  assert.equal(clubAllowsNotifyChannel(saved, "whatsapp"), true);
  const emailOnly = {inApp: true, push: true, email: true, smsEnabled: false, whatsappEnabled: false};
  assert.equal(clubAllowsNotifyChannel(emailOnly, "inapp"), true);
  assert.equal(clubAllowsNotifyChannel(emailOnly, "email"), true);
  assert.equal(clubAllowsNotifyChannel(emailOnly, "sms"), false);
  assert.equal(clubAllowsNotifyChannel(emailOnly, "whatsapp"), false);
  /* a venue that never saved settings still gets the in-app and email defaults */
  assert.equal(clubAllowsNotifyChannel({}, "inapp"), true);
  assert.equal(clubAllowsNotifyChannel({}, "email"), true);
});

test("assigning a shift queues sms, whatsapp and email only for the channels the venue elected", () => {
  const src = read("functions/scheduling-functions.js");
  assert.match(src, /clubAllowsNotifyChannel\(clubSettings, "sms"\)/);
  assert.match(src, /clubAllowsNotifyChannel\(clubSettings, "whatsapp"\)/);
  assert.match(src, /clubAllowsNotifyChannel\(clubSettings, "email"\)/);
  assert.match(src, /clubAllowsNotifyChannel\(clubSettings, "inapp"\)/);
  const consumer = read("functions/messaging-functions.js");
  assert.match(consumer, /requested\.includes\("sms"\)/);
  assert.match(consumer, /requested\.includes\("whatsapp"\)/);
  assert.match(consumer, /requested\.includes\("email"\)/);
});

test("the new strings exist in all 11 languages", () => {
  const i18n = read("floqr-i18n.js");
  for (const key of ["sv.scheduleTitle", "sv.scheduleLine", "sv.scheduleApprove", "sv.scheduleDecline", "sv.scheduleConfirmed", "sv.scheduleDeclined", "sv.scheduleError", "sv.scheduleMini"]) {
    assert.equal(i18n.split(`"${key}":`).length - 1, 11, key);
  }
});

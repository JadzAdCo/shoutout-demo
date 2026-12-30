"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const read = rel => fs.readFileSync(path.join(root, rel), "utf8");

/** The object literal that starts at the first "{" after `from`. */
function objectAfter(source, from) {
  const start = source.indexOf("{", from);
  let depth = 0;
  for (let i = start; i < source.length; i += 1) {
    if (source[i] === "{") depth += 1;
    if (source[i] === "}" && --depth === 0) return source.slice(start, i + 1);
  }
  throw new Error("Unbalanced object");
}

function writes(source, marker) {
  const out = [];
  for (let at = source.indexOf(marker); at > -1; at = source.indexOf(marker, at + 1)) out.push(objectAfter(source, at + marker.length - 1));
  return out;
}

const CONTACT = /\b(submittedBy|approvedBy|resetByEmail|resetByUid|updatedBy)\s*:/;

test("no writer copies contact details into the public liveContent record", () => {
  const page = read("admin-app.js");
  const bodies = [
    ...writes(page, 'collection("liveContent").doc(locationId).set({'),
    ...writes(page, "const payload={").concat(writes(page, "const payload = {")).filter(body => body.includes('"clubDefaultReset"')),
    ...writes(read("functions/text-approvals.js"), "function liveContent(shoutoutId, item, {source, seconds, now}) {\n  const clubLocationId = text(item.clubLocationId, 160);\n  return {")
  ];
  assert.equal(bodies.length, 3, "approve, reset to club default, approve by text");
  bodies.forEach(body => assert.doesNotMatch(body, CONTACT));
});

test("display bindings carry no admin email, and the public cannot list them", () => {
  const bodies = writes(read("functions/display-security-functions.js"), 'collection("displayDevices").doc(id), {');
  assert.equal(bodies.length, 1);
  assert.doesNotMatch(bodies[0], CONTACT);
  const rules = read("firestore.rules");
  const block = rules.slice(rules.indexOf("match /displayDevices/{deviceId}"), rules.indexOf("match /displayAccessLogs/"));
  assert.match(block, /allow get: if true;/);
  assert.match(block, /allow list: if isMasterAdmin\(\);/);
  assert.doesNotMatch(block, /allow read: if true;/);
});

test("venue display settings and ad settings keep the admin's address off the public record", () => {
  const fns = read("functions/display-security-functions.js");
  const save = fns.slice(fns.indexOf("exports.setVenueDisplayIps"), fns.indexOf("exports.revealVenueDisplayUrls"));
  const [club] = writes(save, "const payload = {");
  assert.match(club, /displayIpUpdatedBy: admin\.firestore\.FieldValue\.delete\(\)/);
  assert.doesNotMatch(club, /:\s*email\b/);
  const [priv] = writes(save, 'collection("displayBoardSecrets").doc(locationId).set({');
  assert.match(priv, /displayIpUpdatedBy: email/);
  assert.match(read("master-display-security.js"), /collection\("displayBoardSecrets"\)/);
  const ads = read("functions/ad-functions.js");
  const next = objectAfter(ads, ads.indexOf("const next = {", ads.indexOf("exports.setAdSettings")));
  assert.doesNotMatch(next, /\bemail\b/);
});

test("the board finds its venue by the record id the server saves", () => {
  const page = read("display-app.js");
  assert.match(page, /collection\("displayDevices"\)\.doc\(docId\)\.get\(\)/);
  assert.doesNotMatch(page, /collection\("displayDevices"\)\.where/);
});

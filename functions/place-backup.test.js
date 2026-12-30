"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const b = require("./place-backup-core");

test("backup name is dated and safe for a blob path", () => {
  assert.equal(b.backupName(Date.UTC(2026, 11, 30, 14, 5, 9)), "place-backup-2026-12-30T14-05-09-000Z.json");
});

test("only an https Azure Blob address is accepted as the backup target", () => {
  const ok = b.blobUrl("https://acct.blob.core.windows.net/place-backups?sv=1&sig=x", "a.json");
  assert.equal(ok, "https://acct.blob.core.windows.net/place-backups/a.json?sv=1&sig=x");
  assert.throws(() => b.blobUrl("http://acct.blob.core.windows.net/c?sig=x", "a.json"), /backup_target_invalid/);
  assert.throws(() => b.blobUrl("https://evil.example.com/c?sig=x", "a.json"), /backup_target_invalid/);
  assert.throws(() => b.blobUrl("not a url", "a.json"), /backup_target_invalid/);
});

test("the placeholder secret counts as not connected", () => {
  assert.equal(b.isConfigured("not-configured"), false);
  assert.equal(b.isConfigured(""), false);
  assert.equal(b.isConfigured("https://a.blob.core.windows.net/c?sig=x"), true);
});

test("snapshot counts, hash and upload (never overwrites an existing backup)", async () => {
  const snap = b.buildSnapshot({places: [{id: "paris", data: {revision: 3}}], looks: [], catalog: [{id: "x", data: {}}], nowMs: 0, by: "a@b.c"});
  assert.deepEqual(snap.counts, {places: 1, looks: 0, catalog: 1});
  const out = b.serialise(snap);
  assert.match(out.sha256, /^[0-9a-f]{64}$/);
  let seen;
  await b.upload("https://a.blob.core.windows.net/c?sig=x", "n.json", out.body, async (url, init) => { seen = {url, init}; return {ok: true, status: 201}; });
  assert.equal(seen.init.method, "PUT");
  assert.equal(seen.init.headers["if-none-match"], "*");
  await assert.rejects(b.upload("https://a.blob.core.windows.net/c?sig=x", "n.json", "{}", async () => ({ok: false, status: 409})), /backup_upload_failed_409/);
});

test("callable is Master Admin + second factor + reason, bound to the secret, deployed and listed", () => {
  const fn = fs.readFileSync(path.join(__dirname, "smartview-places-functions.js"), "utf8");
  const block = fn.slice(fn.indexOf("exports.backupSmartViewPlaces"));
  assert.match(block, /isServerAdminAuth/);
  assert.match(block, /assertSos2faSession/);
  assert.match(block, /secrets: \[PLACE_BACKUP_SAS_URL\]/);
  assert.match(fs.readFileSync(path.join(__dirname, "index.js"), "utf8"), /backupSmartViewPlaces/);
  const ci = fs.readFileSync(path.join(__dirname, "..", ".github", "workflows", "functions-ci.yml"), "utf8");
  assert.ok((ci.match(/backupSmartViewPlaces/g) || []).length >= 2);
  assert.match(ci, /Ensure PLACE_BACKUP_SAS_URL exists/);
  const tf = fs.readFileSync(path.join(__dirname, "..", "infra", "terraform", "place-backups", "main.tf"), "utf8");
  assert.match(tf, /container_access_type = "private"/);
  assert.match(tf, /default     = 90/);
});

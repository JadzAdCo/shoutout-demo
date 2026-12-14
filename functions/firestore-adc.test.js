/* scripts/firestore-adc.js finds a firebase-tools install whether lib/auth is a folder or a file (Bugbot finding on #199). */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const {firebaseToolsLibDir, hasModule} = require("../scripts/firestore-adc");

function makeLib(kind) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ft-lib-"));
  for (const name of ["auth", "scopes", "api"]) {
    if (kind === "files") fs.writeFileSync(path.join(dir, name + ".js"), "module.exports={};");
    else {
      fs.mkdirSync(path.join(dir, name));
      fs.writeFileSync(path.join(dir, name, "index.js"), "module.exports={};");
    }
  }
  return dir;
}

function withEnv(dir, fn) {
  const before = process.env.FIREBASE_TOOLS_LIB;
  process.env.FIREBASE_TOOLS_LIB = dir;
  try { return fn(); } finally {
    if (before === undefined) delete process.env.FIREBASE_TOOLS_LIB; else process.env.FIREBASE_TOOLS_LIB = before;
  }
}

test("a published firebase-tools (lib/auth.js files) is accepted", () => {
  const dir = makeLib("files");
  assert.equal(hasModule(dir, "auth"), true);
  assert.equal(withEnv(dir, firebaseToolsLibDir), dir);
});

test("a folder-style install (lib/auth/index.js) is still accepted", () => {
  const dir = makeLib("dirs");
  assert.equal(withEnv(dir, firebaseToolsLibDir), dir);
});

test("a lib missing one of auth, scopes or api is rejected", () => {
  const dir = makeLib("files");
  fs.rmSync(path.join(dir, "api.js"));
  assert.equal(hasModule(dir, "api"), false);
  assert.notEqual(withEnv(dir, () => { try { return firebaseToolsLibDir(); } catch (_) { return "not found"; } }), dir);
});

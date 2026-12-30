"use strict";
/* SOS2FA passkeys end to end on the server: the real callables, an in-memory database and a software security key. */
const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const {load, PERSON, SITE, OLD_SITE} = require("./test-support/sos2fa-passkey-harness");
const core = require("./sos2fa-passkey-core");

const b64 = value => Buffer.from(value).toString("base64url");
const sha = value => crypto.createHash("sha256").update(value).digest();

/** A minimal ES256 security key. */
function securityKey({verifiesPerson = true} = {}) {
  const {publicKey, privateKey} = crypto.generateKeyPairSync("ec", {namedCurve: "P-256"});
  const jwk = publicKey.export({format: "jwk"});
  const id = crypto.randomBytes(32);
  let counter = 0;
  const cose = Buffer.concat([Buffer.from("a5010203262001215820", "hex"), Buffer.from(jwk.x, "base64url"), Buffer.from("225820", "hex"), Buffer.from(jwk.y, "base64url")]);
  const authData = (rpID, attested) => {
    const count = Buffer.alloc(4);
    count.writeUInt32BE(++counter);
    const flags = 0x01 | (verifiesPerson ? 0x04 : 0) | (attested ? 0x40 : 0);
    const extra = attested ? Buffer.concat([Buffer.alloc(16), Buffer.from([0, id.length]), id, cose]) : Buffer.alloc(0);
    return Buffer.concat([sha(rpID), Buffer.from([flags]), count, extra]);
  };
  const client = (type, challenge, origin) => Buffer.from(JSON.stringify({type, challenge, origin, crossOrigin: false}));
  const wrap = response => ({id: b64(id), rawId: b64(id), type: "public-key", clientExtensionResults: {}, response});
  return {
    id: b64(id),
    create(options, origin = SITE) {
      const data = authData(options.rp.id, true);
      const attestation = Buffer.concat([
        Buffer.from("a363666d74646e6f6e656761747453746d74a068617574684461746159", "hex"),
        Buffer.from([data.length >> 8, data.length & 255]), data
      ]);
      return wrap({clientDataJSON: b64(client("webauthn.create", options.challenge, origin)), attestationObject: b64(attestation), transports: ["usb"]});
    },
    get(options, origin = SITE) {
      const data = authData(options.rpId, false);
      const json = client("webauthn.get", options.challenge, origin);
      const signature = crypto.sign("sha256", Buffer.concat([data, sha(json)]), privateKey);
      return wrap({clientDataJSON: b64(json), authenticatorData: b64(data), signature: b64(signature)});
    }
  };
}

async function setUp() {
  const app = load();
  const codeSession = () => app.openSession("code");
  const add = async (key, sos2faSessionId, {origin = SITE, name = "Key"} = {}) => {
    const {options} = await app.call("startSos2faPasskeyAdd", {sos2faSessionId}, {origin});
    return app.call("finishSos2faPasskeyAdd", {sos2faSessionId, name, response: key.create(options, origin)}, {origin});
  };
  const unlock = async (key, origin = SITE) => {
    const {options} = await app.call("startSos2faPasskeyUnlock", {}, {origin});
    return app.call("finishSos2faPasskeyUnlock", {response: key.get(options, origin)}, {origin});
  };
  return {app, add, unlock, codeSession};
}

test("two passkeys on floqr.app: each unlocks, codes turn off, and unlocks opened by a code end", async () => {
  const {app, add, unlock, codeSession} = await setUp();
  const [one, two] = [securityKey(), securityKey()];
  const opened = await codeSession();
  const first = await add(one, opened);
  assert.equal(first.codesOff, false);
  const second = await add(two, first.sessionId);
  assert.equal(second.codesOff, true);
  assert.equal(second.passkeys.length, 2);
  assert.ok(!JSON.stringify(second).includes("publicKey"), "the key stays on the server");
  for (const key of [one, two]) {
    const {sessionId} = await unlock(key);
    assert.equal((await app.call("logEntityManagementActivity", {sos2faSessionId: sessionId, action: "x"})).ok, true);
  }
  await assert.rejects(app.call("logEntityManagementActivity", {sos2faSessionId: opened, action: "x"}), /expired/);
  await assert.rejects(app.call("requestSos2faCode"), /codes are off/);
  await assert.rejects(app.call("verifySos2faCode", {code: "123456"}), /codes are off/);
});

test("a code can add only the first passkey", async () => {
  const {add, codeSession} = await setUp();
  await add(securityKey(), await codeSession());
  await assert.rejects(add(securityKey(), await codeSession()), /passkey you already have/);
});

test("the last two can't be removed, a third can, and a code session can't remove any", async () => {
  const {app, add, codeSession} = await setUp();
  const keys = [securityKey(), securityKey(), securityKey()];
  let {sessionId} = await add(keys[0], await codeSession());
  for (const key of keys.slice(1)) ({sessionId} = await add(key, sessionId));
  await assert.rejects(app.call("removeSos2faPasskey", {id: keys[0].id, sos2faSessionId: await codeSession()}), /passkey you already have/);
  assert.equal((await app.call("removeSos2faPasskey", {id: keys[0].id, sos2faSessionId: sessionId})).passkeys.length, 2);
  await assert.rejects(app.call("removeSos2faPasskey", {id: keys[1].id, sos2faSessionId: sessionId}), /at least two/);
});

test("an answer works once, from the right site, with the person checked, and from a key on this account", async () => {
  const {app, add, codeSession} = await setUp();
  const key = securityKey();
  await add(key, await codeSession());
  const start = async () => (await app.call("startSos2faPasskeyUnlock")).options;
  const finish = response => app.call("finishSos2faPasskeyUnlock", {response});
  const good = key.get(await start());
  assert.equal((await finish(good)).ok, true);
  await assert.rejects(finish(good), /too long/);
  await assert.rejects(finish(key.get(await start(), "https://floqr-app.example")), /could not be confirmed/);
  await assert.rejects(finish(securityKey().get(await start())), /could not be confirmed/);
  const stale = key.get(await start());
  await start();
  await assert.rejects(finish(stale), /could not be confirmed/);
  await assert.rejects(add(securityKey({verifiesPerson: false}), (await finish(key.get(await start()))).sessionId), /could not be confirmed/);
  assert.ok(app.audit().some(row => row.action === "sos2fa_passkey_failed"));
});

test("other addresses are refused; passkeys on the old address never turn codes off", async () => {
  const {app, add, codeSession} = await setUp();
  await assert.rejects(app.call("startSos2faPasskeyAdd", {sos2faSessionId: await codeSession()}, {origin: "https://evil.example"}), /don't work on this address/);
  const first = await add(securityKey(), await codeSession(), {origin: OLD_SITE});
  const second = await add(securityKey(), first.sessionId, {origin: OLD_SITE});
  assert.equal(second.codesOff, false);
  await assert.rejects(app.call("startSos2faPasskeyUnlock"), /No passkey is set up for this address/);
});

test("only a Master Admin, with an open unlock, can add one", async () => {
  const {app} = await setUp();
  await assert.rejects(app.call("getSos2faPasskeys", {}, {auth: {uid: "p", token: {email: "p@example.com", email_verified: true}}}), /Super Admin/);
  await assert.rejects(app.call("startSos2faPasskeyAdd"), /SOS2FA session/);
});

test("export leaves out the key; account deletion removes everything", async () => {
  const {app, add, codeSession} = await setUp();
  await add(securityKey(), await codeSession());
  const out = await core.exportPasskeys(app.db, PERSON.uid);
  assert.equal(out.passkeys.length, 1);
  assert.ok(!JSON.stringify(out).includes("publicKey"));
  await core.erasePasskeys(app.db, PERSON.uid);
  assert.equal(await core.exportPasskeys(app.db, PERSON.uid), null);
});

test("test projects accept only their own sites", () => {
  assert.equal(core.siteFor("https://floqr-test-54ec91-web.web.app", "floqr-test-54ec91").rpID, "floqr-test-54ec91-web.web.app");
  assert.equal(core.siteFor("https://floqr.app", "floqr-test-54ec91"), null);
  assert.equal(core.siteFor("https://admin.floqr.app", core.LIVE_PROJECT).rpID, "floqr.app");
  assert.equal(core.siteFor("constructor", core.LIVE_PROJECT), null);
});

test("browsers can't read or write the passkey collections, and both pages load the passkey script", () => {
  const read = file => require("node:fs").readFileSync(require("node:path").join(__dirname, "..", file), "utf8");
  for (const name of [core.ACCOUNTS, core.CHALLENGES]) {
    assert.match(read("firestore.rules"), new RegExp(`match /${name}/\\{\\w+\\} \\{\\s*allow read, write: if false;`));
  }
  for (const page of ["master-admin.html", "seed-v29-09-14.html"]) assert.match(read(page), /sos2fa\.js[^\n]*\n<script src="\.\/sos2fa-passkey\.js/);
});

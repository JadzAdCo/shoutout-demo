"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("crypto");

const oidc = require("./floqr-oidc-core");
const access = require("./floqr-studio-access");

const SECRET = "test-floqr-oidc-hmac-secret-please-rotate";
const NOW = Date.parse("2026-12-09T12:00:00.000Z");
const read = (file) => fs.readFileSync(path.join(__dirname, file), "utf8");

function pkce() {
  const verifier = crypto.randomBytes(32).toString("base64url");
  return { verifier, challenge: oidc.s256Challenge(verifier) };
}

function issued({ redirectUri = "https://studio.floqmedia.com/auth/callback", draft = "" } = {}) {
  const p = pkce();
  const { code, record } = oidc.issueAuthCode({
    redirectUri,
    codeChallenge: p.challenge,
    uid: "uid_patron_1",
    email: "patron@example.com",
    nonce: "nonce-abc",
    guestAttachDraft: draft
  }, { nowMs: NOW });
  const body = {
    grant_type: "authorization_code",
    code,
    redirect_uri: redirectUri,
    client_id: oidc.CLIENT_ID,
    code_verifier: p.verifier,
    nonce: "nonce-abc"
  };
  return { body, record };
}

test("exchange: production callbacks only, token verified with aud + nonce", () => {
  const { body, record } = issued();
  const out = oidc.exchangeAuthCode(body, record, SECRET, { nowMs: NOW + 1000, onlyRedirects: oidc.EXCHANGE_REDIRECTS });
  assert.equal(out.ok, true);
  const checked = oidc.verifyExchangedToken(out.token.id_token, SECRET, { nowMs: NOW + 2000, nonce: "nonce-abc" });
  assert.equal(checked.ok, true);
  assert.equal(checked.payload.sub, "uid_patron_1");
  assert.equal(checked.payload.aud, oidc.CLIENT_ID);
  assert.equal(oidc.verifyExchangedToken(out.token.id_token, SECRET, { nowMs: NOW + 2000, nonce: "other" }).reason, "nonce_mismatch");
  assert.equal(oidc.verifyExchangedToken(out.token.id_token, "wrong-secret", { nowMs: NOW + 2000 }).reason, "bad_signature");
});

test("exchange: rejects localhost and the unlisted studio legacy path", () => {
  for (const redirectUri of ["http://localhost:3000/auth/callback", "https://studio.floqmedia.com/spatial-studio/auth/callback"]) {
    const { body, record } = issued({ redirectUri });
    const out = oidc.exchangeAuthCode(body, record, SECRET, { nowMs: NOW + 1000, onlyRedirects: oidc.EXCHANGE_REDIRECTS });
    assert.equal(out.ok, false, redirectUri);
  }
  assert.deepEqual([...oidc.EXCHANGE_REDIRECTS].sort(), [
    "https://floqmedia.com/spatial-studio/auth/callback",
    "https://studio.floqmedia.com/auth/callback",
    "https://www.floqmedia.com/spatial-studio/auth/callback"
  ]);
});

test("exchange: CORS only for the exchange callback origins", () => {
  const opts = { redirects: oidc.EXCHANGE_REDIRECTS };
  assert.equal(oidc.corsOrigin("https://studio.floqmedia.com", opts), "https://studio.floqmedia.com");
  assert.equal(oidc.corsOrigin("http://localhost:3000", opts), "");
  assert.equal(oidc.corsOrigin("https://evil.example", opts), "");
});

test("guest draft: only the ticked draft is signed into the token", () => {
  assert.equal(oidc.attachDraftId({ attachGuestDraft: true, draft_id: "draft_42" }), "draft_42");
  assert.equal(oidc.attachDraftId({ attachGuestDraft: false, draft_id: "draft_42" }), "");
  assert.equal(oidc.attachDraftId({ attachGuestDraft: true, draft_id: "../etc" }), "");
  const { body, record } = issued({ draft: "draft_42" });
  const out = oidc.exchangeAuthCode(body, record, SECRET, { nowMs: NOW + 1000 });
  assert.equal(oidc.decodeJwtPayload(out.token.id_token).guest_attach_draft, "draft_42");
  const none = issued();
  const plain = oidc.exchangeAuthCode(none.body, none.record, SECRET, { nowMs: NOW + 1000 });
  assert.equal("guest_attach_draft" in oidc.decodeJwtPayload(plain.token.id_token), false);
  assert.match(read("../floqr-oidc-authorize.js"), /draft_id: q\.draft_id/);
});

test("bearer: X-Floqr-Authorization first, Authorization still read", () => {
  const headers = (h) => (name) => h[name];
  assert.equal(oidc.bearerFromHeaders(headers({ "x-floqr-authorization": "Bearer a.b.c" })), "a.b.c");
  assert.equal(oidc.bearerFromHeaders(headers({ authorization: "Bearer d.e.f" })), "d.e.f");
  assert.equal(oidc.bearerFromHeaders(headers({ "x-floqr-authorization": "Bearer x.y.z", authorization: "Bearer d.e.f" })), "x.y.z");
  assert.equal(oidc.bearerFromHeaders(headers({ authorization: "Basic abc" })), "");
  assert.match(oidc.STUDIO_ALLOWED_HEADERS, /X-Floqr-Authorization/);
  const grant = read("spatial-grant-functions.js");
  assert.match(grant, /bearerFromHeaders/);
  assert.match(grant, /STUDIO_ALLOWED_HEADERS/);
  assert.match(grant, /audience: oidc\.CLIENT_ID/);
});

test("verifyJwt: audience is checked when asked", () => {
  const jwt = oidc.signJwt({ sub: "u1", aud: "someone-else" }, SECRET, { nowMs: NOW });
  assert.equal(oidc.verifyJwt(jwt, SECRET, { nowMs: NOW, audience: oidc.CLIENT_ID }).reason, "aud_mismatch");
  assert.equal(oidc.verifyJwt(jwt, SECRET, { nowMs: NOW }).ok, true);
});

function studioReq(token) {
  const headers = token ? { "x-floqr-authorization": `Bearer ${token}` } : {};
  return { get: (name) => headers[name.toLowerCase()], headers };
}

test("studio caller: verified subject runs the same feature gate", async () => {
  const jwt = oidc.signJwt({ sub: "uid_beta", aud: oidc.CLIENT_ID, email: "b@example.com" }, SECRET, { nowMs: NOW });
  const seen = [];
  const allow = async (auth, key) => { seen.push([auth.uid, key]); return true; };
  const ok = await access.verifyStudioCaller(studioReq(jwt), "sinema", { secret: SECRET, nowMs: NOW, assertFeatureAccess: allow });
  assert.equal(ok.ok, true);
  assert.equal(ok.uid, "uid_beta");
  assert.deepEqual(seen, [["uid_beta", "sinema"]]);

  const deny = async () => { throw new Error("feature off"); };
  const denied = await access.verifyStudioCaller(studioReq(jwt), "sinema", { secret: SECRET, nowMs: NOW, assertFeatureAccess: deny });
  assert.deepEqual([denied.ok, denied.status, denied.error], [false, 403, "feature_unavailable"]);

  const missing = await access.verifyStudioCaller(studioReq(""), "sinema", { secret: SECRET, nowMs: NOW, assertFeatureAccess: allow });
  assert.equal(missing.status, 401);
  const forged = oidc.signJwt({ sub: "uid_beta", aud: oidc.CLIENT_ID }, "not-the-secret", { nowMs: NOW });
  assert.equal((await access.verifyStudioCaller(studioReq(forged), "sinema", { secret: SECRET, nowMs: NOW, assertFeatureAccess: allow })).status, 401);
  const expired = oidc.signJwt({ sub: "uid_beta", aud: oidc.CLIENT_ID }, SECRET, { nowMs: NOW - 2 * 3600 * 1000 });
  assert.equal((await access.verifyStudioCaller(studioReq(expired), "sinema", { secret: SECRET, nowMs: NOW, assertFeatureAccess: allow })).status, 401);
});

test("studio caller: admin claims from the FloqR token reach the gate like callables", () => {
  const p = pkce();
  const { code, record } = oidc.issueAuthCode({
    redirectUri: "https://studio.floqmedia.com/auth/callback",
    codeChallenge: p.challenge,
    uid: "uid_admin",
    email: "admin@example.com",
    emailVerified: true,
    masterAdmin: true
  }, { nowMs: NOW });
  const out = oidc.exchangeAuthCode({
    grant_type: "authorization_code", code, redirect_uri: "https://studio.floqmedia.com/auth/callback",
    client_id: oidc.CLIENT_ID, code_verifier: p.verifier
  }, record, SECRET, { nowMs: NOW + 1000 });
  const auth = access.authFromClaims(oidc.decodeJwtPayload(out.token.id_token));
  assert.equal(auth.token.masterAdmin, true);
  assert.equal(auth.token.email_verified, true);
  assert.equal(auth.token.superAdmin, false);
  const { isServerAdminAuth } = require("./admin-trust");
  assert.equal(isServerAdminAuth(auth), true);
  const patron = access.authFromClaims({ sub: "uid_p", email: "p@example.com" });
  assert.equal(isServerAdminAuth(patron), false);
  assert.match(read("floqr-oidc-functions.js"), /masterAdmin: request\.auth\?\.token\?\.masterAdmin === true/);
});

test("exchange function: wired, single-use in a transaction, deploy list", () => {
  const fn = read("floqr-oidc-functions.js");
  assert.match(fn, /exports\.floqmediaOidcExchange = onRequest\(HTTP_OPTS/);
  assert.match(fn, /runTransaction/);
  assert.match(fn, /onlyRedirects: core\.EXCHANGE_REDIRECTS/);
  assert.match(fn, /verifyExchangedToken/);
  assert.doesNotMatch(fn, /console\.(log|info|warn|error)\([^)]*(code_verifier|id_token|access_token)/);
  const workflow = read("../.github/workflows/functions-ci.yml");
  assert.match(workflow, /floqmediaOidcExchange/);
});

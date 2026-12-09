/* FloqMedia Studio callers reach FloqR with the FloqR OIDC bearer, not a Firebase
   ID token. This helper verifies that bearer and then runs the same feature gate
   (features/{key} + betaTesters) that FloqR callables use, so a beta feature such
   as Si-nema is gated the same way from Studio and from FloqR. */
"use strict";

const oidc = require("./floqr-oidc-core");

/** Turns verified OIDC claims into the auth shape assertFeatureAccess reads. */
function authFromClaims(payload = {}) {
  const uid = oidc.text(payload.sub, 128);
  if (!uid) return null;
  return {
    uid,
    token: {
      email: oidc.text(payload.email, 200),
      email_verified: payload.email_verified === true,
      masterAdmin: payload.floqr_master_admin === true,
      superAdmin: payload.floqr_super_admin === true,
      floqrStudio: true
    }
  };
}

/**
 * Verify the Studio bearer and the feature gate.
 * deps: { secret, assertFeatureAccess(auth, key, request) } — injected for tests.
 * Returns { ok, uid, auth } or { ok: false, status, error }.
 */
async function verifyStudioCaller(req, featureKey, deps) {
  const token = oidc.bearerFromHeaders((name) => (typeof req.get === "function" ? req.get(name) : req.headers?.[name]));
  if (!token) return { ok: false, status: 401, error: "invalid_token" };
  const verified = oidc.verifyJwt(token, deps.secret, { issuer: oidc.DEFAULT_ISSUER, audience: oidc.CLIENT_ID, nowMs: deps.nowMs });
  if (!verified.ok) return { ok: false, status: 401, error: "invalid_token" };
  const auth = authFromClaims(verified.payload);
  if (!auth) return { ok: false, status: 401, error: "invalid_token" };
  if (featureKey) {
    try {
      await deps.assertFeatureAccess(auth, featureKey, { auth, data: {}, rawRequest: req });
    } catch (_) {
      return { ok: false, status: 403, error: "feature_unavailable" };
    }
  }
  return { ok: true, uid: auth.uid, auth };
}

module.exports = { authFromClaims, verifyStudioCaller };

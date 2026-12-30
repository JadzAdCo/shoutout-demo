/* Which app is calling: checks the Microsoft Entra token of an app's managed identity.
 * An app is one entry in appApiClients/{id}: {tenantId, audience, objectId, enabled, callsPerMinute}. No shared key.
 * ADR: docs/adr/0059-free-shoutouts.md. */
"use strict";

const crypto = require("node:crypto");

const CLOCK_SKEW_S = 60;
const KEYS_MS = 6 * 60 * 60 * 1000;
const REFETCH_MS = 60 * 1000;
const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const cache = new Map(); // tenantId -> {atMs, keys}

async function fetchKeys(tenantId, fetchFn) {
  const res = await fetchFn(`https://login.microsoftonline.com/${tenantId}/discovery/v2.0/keys`, {signal: AbortSignal.timeout(8000)});
  if (!res.ok) throw new Error(`signing keys answered ${res.status}`);
  return (await res.json()).keys || [];
}

/** The signing key by id. An unknown id asks again, at most once a minute, because Microsoft rotates keys. */
async function signingKey(tenantId, kid, nowMs, fetchFn) {
  let row = cache.get(tenantId);
  const known = row && nowMs - row.atMs < KEYS_MS && row.keys.find(key => key.kid === kid);
  if (known) return known;
  if (!row || nowMs - row.atMs > REFETCH_MS) {
    row = {atMs: nowMs, keys: await fetchKeys(tenantId, fetchFn)};
    cache.set(tenantId, row);
  }
  return row.keys.find(key => key.kid === kid) || null;
}

const decode = part => JSON.parse(Buffer.from(part, "base64url").toString("utf8"));

/** The client this token belongs to, or null. `clients`: [{id, tenantId, audience, objectId, enabled}]. */
async function clientOf(token, clients, {nowMs = Date.now(), fetchFn = fetch} = {}) {
  const parts = String(token || "").split(".");
  if (parts.length !== 3) return null;
  let header;
  let claims;
  try {
    header = decode(parts[0]);
    claims = decode(parts[1]);
  } catch (_error) {
    return null;
  }
  if (header?.alg !== "RS256" || typeof header.kid !== "string") return null;
  // Picked by the claims, then proven by the signature. Only tenants we registered are ever asked for keys.
  const client = clients.find(row => row.enabled === true && GUID.test(row.tenantId || "") && GUID.test(row.objectId || "") && row.audience
    && row.tenantId === claims?.tid && row.objectId === claims.oid && row.audience === claims.aud);
  if (!client) return null;
  const issuers = [`https://login.microsoftonline.com/${client.tenantId}/v2.0`, `https://sts.windows.net/${client.tenantId}/`];
  const nowS = Math.floor(nowMs / 1000);
  if (!issuers.includes(claims.iss) || !(Number(claims.exp) > nowS - CLOCK_SKEW_S) || !(Number(claims.nbf) <= nowS + CLOCK_SKEW_S)) return null;
  const jwk = await signingKey(client.tenantId, header.kid, nowMs, fetchFn);
  if (!jwk || jwk.kty !== "RSA") return null;
  const good = crypto.verify("RSA-SHA256", Buffer.from(`${parts[0]}.${parts[1]}`), crypto.createPublicKey({key: jwk, format: "jwk"}), Buffer.from(parts[2], "base64url"));
  return good ? client : null;
}

/** Google API Gateway puts its own token in Authorization and the caller's in X-Forwarded-Authorization. */
function bearer(headers = {}) {
  const value = String(headers["x-forwarded-authorization"] || headers.authorization || "");
  return /^bearer /i.test(value) ? value.slice(7).trim() : "";
}

module.exports = {clientOf, bearer, resetKeys: () => cache.clear()};

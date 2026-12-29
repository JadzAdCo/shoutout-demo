/* The network address our own servers saw for a request. Google's front end adds it at the end of x-forwarded-for,
 * so this reads from the end and skips internal hops. */
"use strict";

const net = require("node:net");

function cleanIp(raw) {
  let ip = String(raw == null ? "" : raw).trim();
  if (ip.toLowerCase().startsWith("::ffff:")) ip = ip.slice(7);
  return net.isIP(ip) ? ip : "";
}

function isPrivateIp(ip) {
  if (net.isIP(ip) === 4) {
    const [a, b] = ip.split(".").map(Number);
    return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254)
      || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
  }
  const v = String(ip).toLowerCase();
  return v === "::" || v === "::1" || /^f[cd]/.test(v) || /^fe[89ab]/.test(v);
}

/** `request` is a callable request or anything with `rawRequest`. Returns "" when no public address was seen. */
function trustedClientIp(request) {
  const req = request?.rawRequest || {};
  const chain = [].concat(req.headers?.["x-forwarded-for"] || []).join(",").split(",").map(cleanIp).filter(Boolean);
  for (let i = chain.length - 1; i >= 0; i -= 1) {
    if (!isPrivateIp(chain[i])) return chain[i];
  }
  const socket = cleanIp(req.socket?.remoteAddress);
  return socket && !isPrivateIp(socket) ? socket : "";
}

module.exports = {trustedClientIp, cleanIp, isPrivateIp};

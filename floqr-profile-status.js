/* FLOQR profile status (s3.4.069). One rule for "has this patron finished the profile step?",
   shared by Search (patron-app.js), the protected-page guard (profile-access-guard.js) and Club Profile.
   Before s3.4.069 Search accepted a saved handle while the guard asked for profileCompleted === true, so a
   patron whose saved profile had no flag was sent from a protected page (Profile & Settings) to
   "Create your profile" again, and Back looped between the two. */
(function (global) {
  "use strict";

  const TRUE_FLAGS = [true, 1, "1", "true"];

  function handleOf(profile) {
    return String(profile?.floqrHandle || profile?.username || "").trim();
  }

  /** True when the patron finished the profile step: the flag is set, or a handle was saved (older profiles). */
  function isComplete(profile) {
    if (!profile || typeof profile !== "object") return false;
    if (profile.mergedInto || profile.accountStatus === "merged") return false;
    if (TRUE_FLAGS.includes(profile.profileCompleted)) return true;
    return !!handleOf(profile);
  }

  /** The required fields of the s3.4.069 profile page. Returns a list of missing field keys. */
  function missingRequired(fields) {
    const f = fields || {};
    const missing = [];
    if (!String(f.firstName || "").trim()) missing.push("firstName");
    if (!String(f.lastName || "").trim()) missing.push("lastName");
    if (!String(f.handle || "").replace(/^@+/, "").trim()) missing.push("handle");
    const email = String(f.email || "").trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) missing.push("email");
    if (!String(f.phone || "").trim()) missing.push("phone");
    if (!f.residence) missing.push("residence");
    return missing;
  }

  const api = {isComplete, missingRequired, handleOf};
  global.FLOQRProfileStatus = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);

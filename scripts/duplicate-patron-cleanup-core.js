"use strict";
/* Duplicate patron profile cleanup: pure rules, no Firebase. Used by delete-duplicate-patron-profiles.js.
 *
 * What may be deleted: only a duplicate users/{uid} document that holds nothing a patron would miss.
 * - Never the survivor. Never anything when no complete profile exists to keep.
 * - Never a profile that is completed, has a handle, or has Mingl, inbox, BOT DEE, beta or subcollection data.
 *   Those go to Master Admin -> account merge (SOS2FA + reason), which moves the data instead of dropping it.
 * - Never a Firebase Authentication account. Disable or delete those on purpose, in the Console.
 */

const MAX_DELETIONS_DEFAULT = 5;

function text(value, max = 200) {
  return String(value == null ? "" : value).trim().slice(0, max);
}

function normalizeHandle(value) {
  return text(value, 80).replace(/^@+/, "").toLowerCase();
}

function handleOf(profile) {
  return normalizeHandle(profile && (profile.floqrHandle || profile.username));
}

const TRUE_FLAGS = [true, 1, "1", "true"];

function isMergedShell(profile) {
  return !!profile && (profile.accountStatus === "merged" || !!profile.mergedInto);
}

/** Same rule as floqr-profile-status.js isComplete: flag set, or a saved handle; a merged account never. */
function isComplete(profile) {
  if (!profile || typeof profile !== "object" || isMergedShell(profile)) return false;
  if (TRUE_FLAGS.includes(profile.profileCompleted)) return true;
  return !!handleOf(profile);
}

function usageTotal(usage) {
  const u = usage || {};
  return (Number(u.mingl) || 0) + (Number(u.inbox) || 0) + (Number(u.subcollections) || 0)
    + (u.botDee ? 1 : 0) + (u.betaActive ? 1 : 0);
}

function maskEmail(email) {
  const raw = text(email, 200);
  const at = raw.indexOf("@");
  if (at < 1) return raw ? "***" : "";
  return `${raw[0]}***${raw.slice(at)}`;
}

/** Pick the profile to keep. An explicit uid wins and must be one of the candidates. */
function chooseSurvivor(candidates, survivorUid) {
  const list = Array.isArray(candidates) ? candidates : [];
  const wanted = text(survivorUid, 128);
  if (wanted) {
    const found = list.find(c => c.uid === wanted);
    if (!found) return {error: `--survivor ${wanted} is not one of the profiles found for this patron.`};
    if (isMergedShell(found.profile)) return {error: "The chosen survivor is a merged account. Pick the account it was merged into."};
    return {survivor: found};
  }
  const complete = list.filter(c => isComplete(c.profile));
  if (complete.length === 0) {
    return {error: "No complete profile was found, so there is nothing safe to keep. Nothing will be deleted."};
  }
  if (complete.length > 1) {
    const sorted = [...complete].sort((a, b) => usageTotal(b.usage) - usageTotal(a.usage));
    if (usageTotal(sorted[0].usage) === usageTotal(sorted[1].usage)) {
      return {error: `${complete.length} complete profiles look equal. Re-run with --survivor <uid> to say which one to keep.`};
    }
    return {survivor: sorted[0]};
  }
  return {survivor: complete[0]};
}

/** action: "delete" | "merge-instead" | "keep". Reasons are plain words for the report. */
function classify(candidates, options = {}) {
  const list = Array.isArray(candidates) ? candidates : [];
  const picked = chooseSurvivor(list, options.survivorUid);
  if (picked.error) return {error: picked.error, survivor: null, items: []};
  const survivor = picked.survivor;
  const items = list.map(c => {
    if (c.uid === survivor.uid) return {uid: c.uid, action: "keep", reasons: ["survivor"], candidate: c};
    const reasons = [];
    const usage = c.usage || {};
    if (!c.profile) reasons.push("no users document (nothing to delete)");
    if (isComplete(c.profile)) reasons.push("profile is completed or has a handle");
    if (Number(usage.mingl) > 0) reasons.push(`${usage.mingl} Mingl connection(s)`);
    if (Number(usage.inbox) > 0) reasons.push(`${usage.inbox} inbox notification(s)`);
    if (usage.botDee) reasons.push("has BOT DEE history");
    if (usage.betaActive) reasons.push("active beta tester grant");
    if (Number(usage.subcollections) > 0) reasons.push(`${usage.subcollections} subcollection(s)`);
    if (!c.profile) return {uid: c.uid, action: "keep", reasons, candidate: c};
    if (reasons.length) return {uid: c.uid, action: "merge-instead", reasons, candidate: c};
    return {
      uid: c.uid,
      action: "delete",
      reasons: [isMergedShell(c.profile) ? "merged shell with no data left" : "empty duplicate profile, no data"],
      candidate: c
    };
  });
  return {error: "", survivor, items};
}

function validateExecute(args, projectId, deletionCount, max = MAX_DELETIONS_DEFAULT) {
  const problems = [];
  if (!args.execute) return problems;
  if (args.confirmProject !== projectId) problems.push(`--confirm-project ${projectId} is required to delete.`);
  if (text(args.reason, 300).length < 10) problems.push("--reason \"why these are duplicates\" (10+ characters) is required to delete.");
  if (deletionCount > max) problems.push(`${deletionCount} profiles would be deleted; the limit is ${max}. Narrow the search or raise --max on purpose.`);
  return problems;
}

module.exports = {
  MAX_DELETIONS_DEFAULT,
  normalizeHandle,
  handleOf,
  isMergedShell,
  isComplete,
  usageTotal,
  maskEmail,
  chooseSurvivor,
  classify,
  validateExecute
};

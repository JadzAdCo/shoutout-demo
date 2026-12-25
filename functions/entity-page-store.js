/* Address book of entity pages. Every write goes through a transaction, so two entities never get one address. */
"use strict";

const core = require("./entity-page-core");

/**
 * Give an entity its address, or move it when its name changed (the old address then redirects).
 * Returns the current slug, or "" when the name has no usable letters.
 */
async function ensureEntitySlug(db, {type, id, name, city = "", country = ""}, now = new Date()) {
  if (!core.ENTITY_TYPES.has(type) || !id) throw new Error("Unknown entity type.");
  const targetRef = db.collection("entityPageTargets").doc(core.targetKey(type, id));
  const pages = db.collection("entityPages");
  return db.runTransaction(async tx => {
    const target = await tx.get(targetRef);
    const current = target.exists ? target.data().slug || "" : "";
    if (current && core.slugStillFits(current, name)) return current;
    for (const slug of core.slugCandidates({name, city, country})) {
      const snap = await tx.get(pages.doc(slug));
      const row = snap.exists ? snap.data() : null;
      // Free, or one of this entity's own earlier addresses (renamed back).
      if (row && (row.type !== type || row.targetId !== id)) continue;
      const older = current ? (await tx.get(pages.where("type", "==", type).where("targetId", "==", id).limit(50))).docs : [];
      tx.set(pages.doc(slug), {type, targetId: id, name, aliasOf: "", createdAt: row?.createdAt || now, updatedAt: now});
      older.filter(doc => doc.id !== slug).forEach(doc => tx.update(doc.ref, {aliasOf: slug, updatedAt: now}));
      tx.set(targetRef, {type, targetId: id, slug, updatedAt: now});
      return slug;
    }
    return current;
  });
}

/** {slug, type, targetId, redirect} or null. An existing club id also works as an address. */
async function resolveEntity(db, requested = "") {
  const slug = String(requested || "").toLowerCase();
  if (core.isValidSlug(slug)) {
    const snap = await db.collection("entityPages").doc(slug).get();
    if (snap.exists) {
      const row = snap.data();
      const current = row.aliasOf || slug;
      return {slug: current, type: row.type, targetId: row.targetId, redirect: current !== requested};
    }
  }
  if (!/^[A-Za-z0-9_-]{2,200}$/.test(requested)) return null;
  const target = await db.collection("entityPageTargets").doc(core.targetKey("venue", requested)).get();
  if (!target.exists || !target.data().slug) return null;
  return {slug: target.data().slug, type: "venue", targetId: requested, redirect: true};
}

module.exports = {ensureEntitySlug, resolveEntity};

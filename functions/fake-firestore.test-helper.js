/* In-memory Firestore for privacy tests (s3.4.033). Not a *.test.js file, so the runner skips it. */
"use strict";

const FV = {
  arrayRemove: v => ({__op: "arrayRemove", v}),
  delete: () => ({__op: "delete"})
};

/** `hooks.beforeUpdate(path)` may throw, to simulate a crash part-way through a run. */
function fakeDb(seed, hooks = {}) {
  const docs = new Map(Object.entries(JSON.parse(JSON.stringify(seed))));
  const parentOf = p => p.split("/").slice(0, -1).join("/");
  const ref = p => ({
    id: p.split("/").pop(),
    path: p,
    collection: name => coll(`${p}/${name}`),
    get: async () => snap(p),
    delete: async () => { docs.delete(p); },
    set: async data => { docs.set(p, JSON.parse(JSON.stringify(data))); },
    update: async patch => {
      if (!docs.has(p)) throw new Error(`no doc ${p}`);
      if (hooks.beforeUpdate) hooks.beforeUpdate(p);
      const row = docs.get(p);
      for (const [k, v] of Object.entries(patch)) {
        const keys = k.split(".");
        let o = row;
        for (const part of keys.slice(0, -1)) o = o[part] = o[part] || {};
        const last = keys[keys.length - 1];
        if (v && v.__op === "delete") delete o[last];
        else if (v && v.__op === "arrayRemove") o[last] = (o[last] || []).filter(x => x !== v.v);
        else o[last] = v;
      }
    }
  });
  const snap = p => ({id: p.split("/").pop(), ref: ref(p), exists: docs.has(p), data: () => docs.get(p)});
  const coll = name => {
    const filters = [];
    let max = Infinity;
    let after = "";
    const q = {
      doc: id => ref(`${name}/${id}`),
      where: (field, op, value) => { filters.push([field, op, value]); return q; },
      limit: n => { max = n; return q; },
      // Like Firestore with no orderBy: documents come in id order; startAfter takes a document snapshot.
      startAfter: s => { after = s.ref.path; return q; },
      get: async () => ({
        docs: [...docs.keys()]
          .filter(p => parentOf(p) === name)
          .sort()
          .filter(p => !after || p > after)
          .filter(p => filters.every(([f, op, v]) => {
            const val = docs.get(p)[f];
            return op === "array-contains" ? Array.isArray(val) && val.includes(v) : val === v;
          }))
          .slice(0, max)
          .map(snap)
      })
    };
    return q;
  };
  return {collection: coll, docs};
}

module.exports = {FV, fakeDb};

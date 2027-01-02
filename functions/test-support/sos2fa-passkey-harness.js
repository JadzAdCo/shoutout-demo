"use strict";
/* Runs the real SOS2FA callables against an in-memory database. Tests only. */
const path = require("node:path");

const SITE = "https://floqr.app";
const OLD_SITE = "https://jadzadco.github.io";
const PERSON = {uid: "master-1", token: {masterAdmin: true, email: "master@example.com", email_verified: true}};

function memoryDb() {
  const rows = new Map();
  let next = 0;
  const snap = key => {
    const row = rows.has(key) ? structuredClone(rows.get(key)) : undefined; // as it was when read
    return {exists: !!row, id: key.split("/").pop(), ref: ref(key), data: () => row};
  };
  const put = (key, data) => { rows.set(key, structuredClone(data)); };
  const update = (key, data) => {
    if (!rows.has(key)) throw new Error(`no document ${key}`);
    put(key, {...rows.get(key), ...data});
  };
  function ref(key) {
    return {key, get: async () => snap(key), set: async data => put(key, data), update: async data => update(key, data)};
  }
  const writer = () => ({
    set: (r, data) => put(r.key, data), update: (r, data) => update(r.key, data), delete: r => { rows.delete(r.key); },
    commit: async () => {}
  });
  return {
    rows,
    batch: writer,
    runTransaction: async work => work({...writer(), get: async r => snap(r.key)}),
    collection: name => ({
      doc: id => ref(`${name}/${id}`),
      add: async data => put(`${name}/auto${++next}`, data),
      where: (field, _op, value) => ({
        get: async () => ({docs: [...rows.keys()].filter(key => key.startsWith(`${name}/`) && rows.get(key)[field] === value).map(snap)})
      })
    })
  };
}

function load() {
  process.env.GCLOUD_PROJECT = "shoutoutdemo-5b402"; // chooses the live site list; nothing is contacted
  const db = memoryDb();
  const firestore = Object.assign(() => db, {
    FieldValue: {serverTimestamp: () => Date.now()},
    Timestamp: {fromMillis: ms => ms}
  });
  const adminPath = require.resolve("firebase-admin");
  const files = ["../sos2fa-functions", "../sos2fa-passkey-functions"].map(file => require.resolve(path.join(__dirname, file)));
  const before = require.cache[adminPath];
  files.forEach(file => delete require.cache[file]);
  require.cache[adminPath] = {id: adminPath, filename: adminPath, loaded: true, exports: {apps: [1], firestore}};
  let fns;
  try {
    fns = {...require("../sos2fa-functions"), ...require("../sos2fa-passkey-functions")};
  } finally {
    files.forEach(file => delete require.cache[file]);
    if (before) require.cache[adminPath] = before;
    else delete require.cache[adminPath];
  }
  return {
    db,
    call: (name, data = {}, {origin = SITE, auth = PERSON} = {}) => fns[name].run({data, auth, rawRequest: {headers: {origin}}}),
    openSession: async via => (await fns.openSos2faSession({uid: PERSON.uid, email: PERSON.token.email, via})).sessionId,
    audit: () => [...db.rows].filter(([key]) => key.startsWith("entityManagementAuditLogs/")).map(([, row]) => row)
  };
}

module.exports = {load, SITE, OLD_SITE, PERSON};

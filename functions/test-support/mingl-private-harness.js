"use strict";
/* The real private-chat callables on an in-memory database, and patrons' devices running the real browser engine. Tests only. */
const path = require("node:path");
const mls = require("../../mingl-private-mls.js");
const client = require("../../mingl-private-core.js");

function memoryDb() {
  const rows = new Map();
  let turn = Promise.resolve();
  const snap = key => {
    const row = rows.has(key) ? structuredClone(rows.get(key)) : undefined;
    return {exists: !!row, id: key.slice(key.indexOf("/") + 1), ref: ref(key), data: () => row};
  };
  const put = (key, data) => { rows.set(key, structuredClone(data)); };
  const update = (key, data) => { if (!rows.has(key)) throw new Error(`no document ${key}`); put(key, {...rows.get(key), ...data}); };
  const ref = key => ({key, get: async () => snap(key), set: async d => put(key, d), update: async d => update(key, d), delete: async () => { rows.delete(key); }});
  const writer = () => ({set: (r, d) => put(r.key, d), update: (r, d) => update(r.key, d), delete: r => { rows.delete(r.key); }, commit: async () => {}});
  const query = (name, tests, max = Infinity) => ({
    where: (field, op, value) => query(name, [...tests, row => (op === "array-contains" ? (row[field] || []).includes(value) : row[field] === value)], max),
    limit: n => query(name, tests, n),
    get: async () => ({docs: [...rows.keys()].filter(k => k.startsWith(`${name}/`) && tests.every(t => t(rows.get(k)))).slice(0, max).map(snap)})
  });
  return {
    rows, batch: writer,
    runTransaction: work => (turn = turn.catch(() => {}).then(() => work({...writer(), get: async r => snap(r.key)}))), // one at a time
    collection: name => ({doc: id => ref(`${name}/${id}`), ...query(name, [])})
  };
}

function loadServer() {
  const db = memoryDb();
  const blocked = new Set();
  const stubs = {
    "firebase-admin": {apps: [1], firestore: Object.assign(() => db, {Timestamp: {fromMillis: ms => ms}})},
    "../feature-services-functions": {__featureServiceHelpers: {assertFeatureAccess: async () => true}},
    "../age-gate-functions": {__ageGateHelpers: {assertAdult: async () => true}},
    "../botdee-session-store": {friendGate: async (a, b) => ({ok: !blocked.has([a, b].sort().join())})}
  };
  for (const [name, exports] of Object.entries(stubs)) {
    const file = require.resolve(name.startsWith(".") ? path.join(__dirname, name) : name);
    require.cache[file] = {id: file, filename: file, loaded: true, exports};
  }
  const file = require.resolve("../mingl-private-functions");
  delete require.cache[file];
  const fns = require(file);
  const call = (uid, name, data) => fns[name].run({data: structuredClone(data), auth: uid ? {uid, token: {}} : null});
  return {db, blocked, call, helpers: fns.__minglPrivateHelpers};
}

/** One phone or browser. `net.before(name, data)` and `net.after(name, answer)` can break the connection. */
function newDevice(server, uid, {clock = {ms: 0}} = {}) {
  const kept = new Map();
  const net = {};
  const store = {
    get: async key => (kept.has(key) ? structuredClone(kept.get(key)) : undefined),
    list: async prefix => [...kept].filter(([k]) => k.startsWith(prefix)).map(([k, v]) => [k, structuredClone(v)]),
    write: async rows => rows.forEach(([k, v]) => (v === null ? kept.delete(k) : kept.set(k, structuredClone(v))))
  };
  const api = client.apiFrom(async (name, data) => {
    if (net.before) await net.before(name, data);
    const answer = await server.call(uid, name, data);
    if (net.after) await net.after(name, answer);
    return answer;
  });
  let turn = Promise.resolve();
  const lock = (_name, fn) => { const run = turn.then(fn); turn = run.catch(() => {}); return run; };
  const engine = client.createEngine({mls, store, api, uid, lock, now: () => Date.now() + clock.ms});
  return {uid, engine, kept, net, api};
}

function newChat(server, roomId, participants) {
  server.db.rows.set(`chatRooms/${roomId}`, {type: "mingl", status: "open", participants});
  let n = 0;
  const messages = [];
  return {
    roomId, messages,
    async send(device, body, id = `m${++n}`) {
      const made = await device.engine.seal(roomId, {id, payload: {body}});
      const message = {id, senderUid: device.uid, sealed: made.sealed};
      messages.push(message);
      server.db.rows.set(`chatMessages/${id}`, {roomId, senderUid: device.uid, sealed: made.sealed});
      return {...message, notices: made.notices, alone: made.alone};
    },
    read: (device, list = messages) => device.engine.open(roomId, list),
    async bodies(device, list = messages) {
      const {results} = await device.engine.open(roomId, list);
      return list.map(m => results[m.id].payload?.body ?? results[m.id].status);
    }
  };
}

module.exports = {loadServer, newDevice, newChat, client, mls};

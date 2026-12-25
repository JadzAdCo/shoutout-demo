"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const {exportPageUpdates, erasePageUpdates} = require("./page-update-privacy");

function world(user) {
  const rows = {
    pageUpdates: [{contact: {name: "Ana", email: "ana@club.fr"}, name: "Le Phare", changes: [], proof: {email: "ana@club.fr"}}, {contact: {name: "Bo", email: "bo@x.fr"}, name: "Other"}],
    providerContacts: [{type: "venue", targetId: "phare", name: "Le Phare", email: "ana@club.fr", phone: "+33", status: "agreed", stopHash: "h"}]
  };
  const doc = row => ({data: () => row, ref: {
    update: async patch => Object.entries(patch).forEach(([path, value]) => { const [a, b] = path.split("."); if (b) row[a][b] = value; else row[a] = value; }),
    set: async next => { Object.keys(row).forEach(key => delete row[key]); Object.assign(row, next); }
  }});
  const db = {collection: name => ({where: (field, _op, value) => ({limit: () => ({get: async () => ({docs: rows[name].filter(row => field.split(".").reduce((at, key) => at?.[key], row) === value).map(doc)})})})})};
  return {rows, db, auth: {getUser: async () => user}};
}

test("export and erasure reach only the rows of the confirmed email", async () => {
  const {rows, db, auth} = world({email: "Ana@club.fr", emailVerified: true});
  const out = await exportPageUpdates(db, auth, "u1");
  assert.equal(out.updates.length, 1);
  assert.equal(out.contacts[0].status, "agreed");
  assert.doesNotMatch(JSON.stringify(out), /stopHash/);
  assert.deepEqual(await erasePageUpdates(db, auth, "u1"), {updatesCleared: 1, contactsCleared: 1});
  assert.doesNotMatch(JSON.stringify([rows.pageUpdates[0], rows.providerContacts]), /ana|\+33/i);
  assert.equal(rows.providerContacts[0].status, "declined");
  assert.equal(rows.pageUpdates[1].contact.name, "Bo");
});

test("an unconfirmed email matches nothing", async () => {
  const {db, auth} = world({email: "ana@club.fr", emailVerified: false});
  assert.deepEqual(await exportPageUpdates(db, auth, "u1"), {updates: [], contacts: []});
});

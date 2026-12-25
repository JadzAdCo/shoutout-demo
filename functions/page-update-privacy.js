/* Provider update forms and first messages: GDPR data-subject requests (ADR docs/adr/0037-provider-page-updates.md).
 * These people have no FloqR account; a patron who is also a provider is matched by their confirmed sign-in email.
 *   exportPageUpdates(db, auth, uid)  Art. 15/20: what they sent and what FloqR keeps to contact them
 *   erasePageUpdates(db, auth, uid)   Art. 17: their contact details go; the public page of the business stays
 * Everyone else uses the stop link in FloqR's email, or the privacy contact. */
"use strict";

const MAX_ROWS = 200;
const time = value => (value?.toMillis ? value.toMillis() : value instanceof Date ? value.getTime() : value ?? null);

async function confirmedEmail(auth, uid) {
  try {
    const user = await auth.getUser(uid);
    return user.emailVerified && user.email ? user.email.toLowerCase() : "";
  } catch (error) {
    if (error?.code === "auth/user-not-found") return "";
    throw error;
  }
}

async function rowsFor(db, email) {
  if (!email) return {updates: [], contacts: []};
  const [updates, contacts] = await Promise.all([
    db.collection("pageUpdates").where("contact.email", "==", email).limit(MAX_ROWS).get(),
    db.collection("providerContacts").where("email", "==", email).limit(MAX_ROWS).get()
  ]);
  return {updates: updates.docs, contacts: contacts.docs};
}

async function exportPageUpdates(db, auth, uid) {
  const {updates, contacts} = await rowsFor(db, await confirmedEmail(auth, uid));
  return {
    updates: updates.map(doc => {
      const row = doc.data();
      return {
        name: row.name, type: row.type, status: row.status, contact: row.contact, mayContact: row.mayContact, changes: row.changes, events: row.events, djs: row.djs,
        proof: {method: row.proof?.method || "", email: row.proof?.email || "", note: row.proof?.note || ""}, sentAt: time(row.createdAt), expireAt: time(row.expireAt)
      };
    }),
    contacts: contacts.map(doc => {
      const row = doc.data();
      return {
        name: row.name, person: row.person || "", email: row.email, phone: row.phone || "", instagram: row.instagram || "", foundOn: row.sourceUrl || "", status: row.status,
        consentText: row.consentText || "", consentAt: time(row.consentAt), expireAt: time(row.expireAt)
      };
    })
  };
}

async function erasePageUpdates(db, auth, uid) {
  const {updates, contacts} = await rowsFor(db, await confirmedEmail(auth, uid));
  for (const doc of updates) {
    // The business facts stay with the approved page; the person behind them does not.
    await doc.ref.update({contact: {name: "", role: "", email: "", phone: ""}, mayContact: false, consentText: "", "proof.email": "", "proof.note": ""});
  }
  for (const doc of contacts) {
    const {type, targetId = "", name = "", expireAt = null} = doc.data();
    await doc.ref.set({type, targetId, name, status: "declined", updatedAt: new Date(), expireAt});
  }
  return {updatesCleared: updates.length, contactsCleared: contacts.length};
}

module.exports = {exportPageUpdates, erasePageUpdates};

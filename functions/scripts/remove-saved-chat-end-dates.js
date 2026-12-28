/* One-time (s3.6.028, ADR 0046): s3.6.027 stamped cleared BOT DEE chats with a 90-day `expireAt` the owner never asked for.
   Removes that field from every savedChats entry and prints counts only; no chat text is read. Safe to run again. */
"use strict";

const PROJECT = "shoutoutdemo-5b402";
const ROOT = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents`;

/** `call(url, options)` does an authorised request and returns the parsed answer. */
async function removeEndDates(call) {
  const rows = await call(`${ROOT}:runQuery`, {method: "POST", body: {structuredQuery: {
    select: {fields: [{fieldPath: "expireAt"}]},
    from: [{collectionId: "savedChats", allDescendants: true}]
  }}});
  const docs = (Array.isArray(rows) ? rows : []).map(row => row.document)
    .filter(doc => doc && /\/botDeeThreads\/[^/]+\/savedChats\/[^/]+$/.test(doc.name));
  const stamped = docs.filter(doc => doc.fields && doc.fields.expireAt);
  for (const doc of stamped) {
    // The mask names the field and the body leaves it out: Firestore deletes that field and nothing else.
    await call(`https://firestore.googleapis.com/v1/${doc.name}?updateMask.fieldPaths=expireAt&currentDocument.exists=true&mask.fieldPaths=expireAt`,
      {method: "PATCH", body: {fields: {}}});
  }
  return {savedChats: docs.length, endDatesRemoved: stamped.length};
}

async function main() {
  const apiv2 = require("firebase-tools/lib/apiv2");
  apiv2.setRefreshToken(process.env.FIREBASE_TOKEN);
  const headers = {Authorization: `Bearer ${await apiv2.getAccessToken()}`, "Content-Type": "application/json", "x-goog-user-project": PROJECT};
  const result = await removeEndDates(async (url, {method, body}) => {
    const response = await fetch(url, {method, headers, body: JSON.stringify(body)});
    const answer = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(`Firestore ${response.status} ${answer.error?.status || answer[0]?.error?.status || ""}`);
    return answer;
  });
  console.log(`Saved chat end dates: ${JSON.stringify(result)}`);
}

module.exports = {removeEndDates};
if (require.main === module) {
  main().catch(error => {
    console.log(`::warning::Saved chat end dates: ${String(error?.message || error).replace(/ya29\.[\w-]+/g, "[token]")}`);
  });
}

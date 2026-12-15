#!/usr/bin/env node
"use strict";
/* Delete duplicate patron profiles (users/{uid} documents) for one patron.
 *
 *   node scripts/delete-duplicate-patron-profiles.js --email don@example.com        dry run (default)
 *   node scripts/delete-duplicate-patron-profiles.js --handle @DonPapi --phone +12025550123
 *   node scripts/delete-duplicate-patron-profiles.js --email … --survivor <uid>      keep this profile
 *   node scripts/delete-duplicate-patron-profiles.js --email … --execute \
 *        --confirm-project shoutoutdemo-5b402 --reason "second sign-in created an empty profile"
 *
 * Needs at least one of --email, --phone (E.164), --handle. Finds every users/{uid} that matches, keeps the
 * survivor, and deletes only duplicates that hold no data (see duplicate-patron-cleanup-core.js).
 * A duplicate that holds data is reported as "merge-instead": use Master Admin -> Patron accounts -> merge.
 * Firebase Authentication accounts are never deleted here. Credentials: GOOGLE_APPLICATION_CREDENTIALS or
 * FIREBASE_TOKEN (see scripts/firestore-adc.js). Run from the repo root with firebase-tools installed.
 */

const core = require("./duplicate-patron-cleanup-core");

const DEFAULT_PROJECT = "shoutoutdemo-5b402";

function parseArgs(argv) {
  const args = {project: DEFAULT_PROJECT, max: core.MAX_DELETIONS_DEFAULT, execute: false};
  for (let i = 0; i < argv.length; i += 1) {
    const flag = argv[i];
    const value = () => {
      i += 1;
      if (i >= argv.length || String(argv[i]).startsWith("--")) throw new Error(`${flag} needs a value.`);
      return String(argv[i]).trim();
    };
    if (flag === "--email") args.email = value();
    else if (flag === "--phone") args.phone = value();
    else if (flag === "--handle") args.handle = value();
    else if (flag === "--survivor") args.survivorUid = value();
    else if (flag === "--reason") args.reason = value();
    else if (flag === "--project") args.project = value();
    else if (flag === "--confirm-project") args.confirmProject = value();
    else if (flag === "--max") args.max = Math.max(1, Number.parseInt(value(), 10) || core.MAX_DELETIONS_DEFAULT);
    else if (flag === "--execute") args.execute = true;
    else throw new Error(`Unknown option ${flag}.`);
  }
  if (!args.email && !args.phone && !args.handle) {
    throw new Error("Give at least one of --email, --phone (+E.164) or --handle.");
  }
  if (args.phone && !/^\+[1-9]\d{7,14}$/.test(args.phone)) throw new Error("--phone must be E.164, e.g. +12025550123.");
  if (args.email && !/^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/.test(args.email)) throw new Error("--email is not a valid address.");
  return args;
}

async function findCandidateIds(db, args) {
  const ids = new Set();
  const users = db.collection("users");
  const queries = [];
  if (args.email) {
    queries.push(users.where("email", "==", args.email));
    if (args.email.toLowerCase() !== args.email) queries.push(users.where("email", "==", args.email.toLowerCase()));
  }
  if (args.phone) queries.push(users.where("phoneE164", "==", args.phone));
  if (args.handle) {
    const bare = core.normalizeHandle(args.handle);
    for (const value of new Set([`@${bare}`, bare, args.handle.trim()])) {
      queries.push(users.where("floqrHandle", "==", value));
      queries.push(users.where("username", "==", value));
    }
  }
  for (const query of queries) {
    const snap = await query.get();
    snap.forEach(doc => ids.add(doc.id));
  }
  return [...ids];
}

async function count(query) {
  const snap = await query.count().get();
  return snap.data().count;
}

async function loadCandidate(db, uid) {
  const userRef = db.collection("users").doc(uid);
  const [userSnap, betaSnap, threadSnap, mingl, inbox, subs] = await Promise.all([
    userRef.get(),
    db.collection("betaTesters").doc(uid).get(),
    db.collection("botDeeThreads").doc(uid).get(),
    count(db.collection("minglConnections").where("participants", "array-contains", uid)),
    count(db.collection("inboxNotifications").where("recipientUid", "==", uid)),
    userRef.listCollections()
  ]);
  const beta = betaSnap.exists ? betaSnap.data() : null;
  return {
    uid,
    profile: userSnap.exists ? userSnap.data() : null,
    usage: {
      mingl,
      inbox,
      subcollections: subs.length,
      botDee: threadSnap.exists && Number((threadSnap.data() || {}).hasUsedBotDee) === 1,
      betaActive: !!beta && beta.status !== "merged",
      betaMergedDoc: !!beta && beta.status === "merged"
    }
  };
}

function describe(item) {
  const p = item.candidate.profile || {};
  const handle = core.handleOf(p);
  return `${item.action.toUpperCase().padEnd(13)} ${item.uid}  ${core.maskEmail(p.email) || "(no email)"}  ${handle ? `@${handle}` : "(no handle)"}  status=${p.accountStatus || "active"}  — ${item.reasons.join("; ")}`;
}

async function deleteDuplicate(db, item) {
  const batch = db.batch();
  batch.delete(db.collection("users").doc(item.uid));
  if (item.candidate.usage.betaMergedDoc) batch.delete(db.collection("betaTesters").doc(item.uid));
  const phones = await db.collection("phoneIndex").where("uid", "==", item.uid).get();
  phones.forEach(doc => batch.delete(doc.ref));
  await batch.commit();
  return {phoneIndexDeleted: phones.size};
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const {firestoreFromCli} = require("./firestore-adc");
  const {db, cleanup} = await firestoreFromCli(args.project, {appName: `dup-patron-${process.pid}`});
  try {
    const ids = await findCandidateIds(db, args);
    if (!ids.length) {
      console.log("No users documents match. Nothing to do.");
      return;
    }
    const candidates = [];
    for (const uid of ids) candidates.push(await loadCandidate(db, uid));
    const plan = core.classify(candidates, {survivorUid: args.survivorUid});
    console.log(`Project ${args.project}: ${candidates.length} profile(s) found for this patron.`);
    if (plan.error) {
      console.log(`Stopped: ${plan.error}`);
      candidates.forEach(c => console.log(`  ${c.uid}  ${core.maskEmail((c.profile || {}).email)}  complete=${core.isComplete(c.profile)}`));
      process.exitCode = 2;
      return;
    }
    plan.items.forEach(item => console.log(`  ${describe(item)}`));
    const doomed = plan.items.filter(item => item.action === "delete");
    const needsMerge = plan.items.filter(item => item.action === "merge-instead");
    if (needsMerge.length) {
      console.log(`\n${needsMerge.length} duplicate(s) hold data. Merge them in Master Admin (SOS2FA + reason) so the data moves: ${needsMerge.map(i => i.uid).join(", ")}`);
    }
    console.log(`\nSurvivor kept: ${plan.survivor.uid}. ${doomed.length} profile(s) eligible to delete.`);
    const problems = core.validateExecute(args, args.project, doomed.length, args.max);
    if (!args.execute) {
      console.log("DRY RUN: nothing was changed. Add --execute --confirm-project <id> --reason \"…\" to delete.");
      return;
    }
    if (problems.length) {
      problems.forEach(p => console.log(`Refused: ${p}`));
      process.exitCode = 2;
      return;
    }
    for (const item of doomed) {
      const result = await deleteDuplicate(db, item);
      console.log(`Deleted users/${item.uid} (phoneIndex entries removed: ${result.phoneIndexDeleted}). Reason: ${args.reason}`);
    }
    console.log("Done. Firebase Authentication accounts were not touched; disable or delete those in the Console if they are no longer wanted.");
  } finally {
    await cleanup();
  }
}

if (require.main === module) {
  main().catch(error => {
    console.error(error.message || error);
    process.exitCode = 1;
  });
}

module.exports = {parseArgs};

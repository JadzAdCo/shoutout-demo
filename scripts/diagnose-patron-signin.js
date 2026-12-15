#!/usr/bin/env node
"use strict";
/* Read-only: why can a patron not sign in? Looks at one profile (by uid) and the account.* audit events that name it.
 *   node scripts/diagnose-patron-signin.js --uid <uid> [--days 5]
 * Changes nothing. Prints no email, phone or name: shortened uids, sign-in providers, flags and times only,
 * because this repo's Actions logs are public. Credentials: see scripts/firestore-adc.js. */

const path = require("path");
const PROJECT = "shoutoutdemo-5b402";
const AUDIT = "featureServiceAuditLogs";

const short = uid => { const v = String(uid || ""); return v.length > 10 ? `${v.slice(0, 4)}…${v.slice(-4)}` : v || "(none)"; };
const when = ms => (Number(ms) ? new Date(Number(ms)).toISOString().replace(".000Z", "Z") : "(unknown)");

function parseArgs(argv) {
  const args = {days: 5};
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === "--uid") args.uid = String(argv[++i] || "").trim();
    else if (argv[i] === "--days") args.days = Math.min(30, Math.max(1, Number(argv[++i]) || 5));
    else throw new Error(`Unknown option ${argv[i]}.`);
  }
  if (!args.uid) throw new Error("Give --uid.");
  return args;
}

async function describeUid(db, auth, uid, label) {
  console.log(`\n[${label}] ${short(uid)}`);
  const snap = await db.collection("users").doc(uid).get();
  let linked = [];
  if (!snap.exists) console.log("  profile: NO users document");
  else {
    const p = snap.data() || {};
    linked = (p.linkedAuthUids || []).filter(Boolean);
    console.log(`  profile: exists, status=${p.accountStatus || "active"}, mergedInto=${short(p.mergedInto)}, linkedByOwner=${p.linkedByOwnerAtMs ? when(p.linkedByOwnerAtMs) : "no"}, profileCompleted=${p.profileCompleted === true}, hasPhone=${!!(p.phoneE164 || p.phone)}, hasEmail=${!!p.email}, linkedEmails=${(p.linkedEmails || []).length}, linkedAuthUids=${(p.linkedAuthUids || []).map(short).join(",") || "none"}`);
  }
  try {
    const rec = await auth.getUser(uid);
    console.log(`  auth: providers=${(rec.providerData || []).map(x => x.providerId).join(",") || "(none; custom or anonymous)"}, hasEmail=${!!rec.email}, emailVerified=${rec.emailVerified}, hasPhone=${!!rec.phoneNumber}, disabled=${rec.disabled}, created=${rec.metadata.creationTime}, lastSignIn=${rec.metadata.lastSignInTime}`);
  } catch (error) {
    console.log(`  auth: ${error.code || error.message}`);
  }
  return linked;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const admin = require(path.resolve(__dirname, "../functions/node_modules/firebase-admin"));
  const {firestoreFromCli} = require("./firestore-adc");
  const {db, cleanup} = await firestoreFromCli(PROJECT, {appName: `diag-${process.pid}`});
  const authApp = admin.initializeApp({projectId: PROJECT, credential: admin.credential.applicationDefault()}, `diag-auth-${process.pid}`);
  try {
    const auth = authApp.auth();
    console.log(`Project ${PROJECT}. Read-only. Looking back ${args.days} day(s).`);
    const linked = await describeUid(db, auth, args.uid, "profile asked about");
    for (const uid of linked.filter(u => u !== args.uid).slice(0, 4)) await describeUid(db, auth, uid, "linked sign-in");
    const since = Date.now() - args.days * 86400000;
    const snap = await db.collection(AUDIT).where("createdAtMs", ">=", since).limit(1500).get().catch(async () => db.collection(AUDIT).limit(1500).get());
    const rows = snap.docs.map(d => d.data()).filter(r => String(r.eventType || "").startsWith("account."))
      .filter(r => Number(r.createdAtMs || (r.createdAt?.toMillis?.() || 0)) >= since || !r.createdAtMs)
      .sort((a, b) => Number(a.createdAtMs || 0) - Number(b.createdAtMs || 0));
    const related = rows.filter(r => JSON.stringify(r).includes(args.uid));
    console.log(`\naccount.* audit events in range: ${rows.length}; naming this uid: ${related.length}`);
    const others = new Set();
    related.slice(-40).forEach(r => {
      const d = r.detail || {};
      const t = r.target?.id;
      [t, d.existingUid, d.survivorUid, d.duplicateUid, d.fromUid, d.toUid].filter(Boolean).forEach(u => { if (u !== args.uid) others.add(u); });
      console.log(`  ${when(r.createdAtMs || r.createdAt?.toMillis?.())}  ${r.eventType}  outcome=${r.outcome || "-"}  target=${short(t)}  code=${d.code || d.message || "-"}  method=${d.method || "-"}  existing=${short(d.existingUid)}`);
    });
    for (const uid of [...others].slice(0, 6)) await describeUid(db, auth, uid, "related profile");
    console.log("\nDone. Nothing was changed.");
  } finally {
    await authApp.delete();
    await cleanup();
  }
}

if (require.main === module) main().catch(error => { console.error(error.message || error); process.exitCode = 1; });
module.exports = {parseArgs, short};

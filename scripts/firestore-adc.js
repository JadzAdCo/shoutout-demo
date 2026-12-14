#!/usr/bin/env node
"use strict";
/* Shared Admin SDK Firestore init via ADC or Firebase CLI refresh token (cross-platform). */

const childProcess = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");

function existsDir(p) {
  try {
    return fs.statSync(p).isDirectory();
  } catch (_) {
    return false;
  }
}

/** A firebase-tools module is either a folder (lib/auth/index.js) or a single file (lib/auth.js, as published). */
function hasModule(dir, name) {
  if (existsDir(path.join(dir, name))) return true;
  try {
    return fs.statSync(path.join(dir, name + ".js")).isFile();
  } catch (_) {
    return false;
  }
}

function firebaseToolsLibDir() {
  const fromEnv = process.env.FIREBASE_TOOLS_LIB;
  if (fromEnv && existsDir(fromEnv) && ["auth", "scopes", "api"].every(name => hasModule(fromEnv, name))) return fromEnv;

  const candidates = [];
  try {
    const pkg = require.resolve("firebase-tools/package.json", {paths: [ROOT, __dirname, process.cwd()]});
    candidates.push(path.join(path.dirname(pkg), "lib"));
  } catch (_) {
    /* not on module path */
  }

  if (process.platform === "win32") {
    const appData = process.env.APPDATA || "";
    if (appData) candidates.push(path.join(appData, "npm", "node_modules", "firebase-tools", "lib"));
  } else {
    candidates.push("/usr/lib/node_modules/firebase-tools/lib");
    candidates.push("/usr/local/lib/node_modules/firebase-tools/lib");
    const home = os.homedir();
    candidates.push(path.join(home, ".npm-global", "lib", "node_modules", "firebase-tools", "lib"));
    candidates.push(path.join(home, ".nvm", "versions", "node", process.version, "lib", "node_modules", "firebase-tools", "lib"));
    try {
      const npmGlobal = childProcess.execFileSync("npm", ["root", "-g"], {encoding: "utf8"}).trim();
      if (npmGlobal) candidates.push(path.join(npmGlobal, "firebase-tools", "lib"));
    } catch (_) {
      /* npm not on PATH */
    }
  }

  for (const dir of candidates) {
    if (dir && existsDir(dir) && ["auth", "scopes", "api"].every(name => hasModule(dir, name))) return dir;
  }

  throw new Error(
    "firebase-tools lib not found. Install globally (npm i -g firebase-tools), set FIREBASE_TOOLS_LIB, " +
      "or run with NODE_PATH including a firebase-tools install."
  );
}

function loadFirebaseToolsModules(libDir) {
  return {
    fauth: require(path.join(libDir, "auth")),
    scopes: require(path.join(libDir, "scopes")),
    api: require(path.join(libDir, "api"))
  };
}

/**
 * @param {string} projectId Firebase project id
 * @param {{ appName?: string }} [opts] unique Firebase Admin app name (default seed-adc-<pid>)
 * @returns {Promise<{ db: import('firebase-admin').firestore.Firestore, cleanup: () => Promise<void> }>}
 */
async function firestoreFromCli(projectId, opts = {}) {
  const admin = require(path.join(ROOT, "functions/node_modules/firebase-admin"));
  const appName = opts.appName || `seed-adc-${process.pid}`;
  let adcPath = "";

  if (!process.env.GOOGLE_APPLICATION_CREDENTIALS) {
    const libDir = firebaseToolsLibDir();
    const {fauth, scopes, api} = loadFirebaseToolsModules(libDir);
    const account = fauth.getGlobalDefaultAccount();
    let refreshToken = account && account.tokens && account.tokens.refresh_token;
    const ciToken = String(process.env.FIREBASE_TOKEN || "").trim();
    if (!refreshToken && ciToken) refreshToken = ciToken;
    if (!refreshToken) {
      throw new Error(
        "Firebase CLI has no refresh token. Run: firebase login, firebase login:ci (set FIREBASE_TOKEN on the agent), " +
          "or set GOOGLE_APPLICATION_CREDENTIALS to a service account JSON path."
      );
    }
    await fauth.getAccessToken(refreshToken, [scopes.CLOUD_PLATFORM, scopes.FIREBASE_PLATFORM]);
    adcPath = path.join(os.tmpdir(), `floqr-adc-${process.pid}-${Date.now()}.json`);
    fs.writeFileSync(
      adcPath,
      JSON.stringify({
        type: "authorized_user",
        client_id: api.clientId(),
        client_secret: api.clientSecret(),
        refresh_token: refreshToken
      }),
      {encoding: "utf8", mode: 0o600}
    );
    process.env.GOOGLE_APPLICATION_CREDENTIALS = adcPath;
  }

  const app = admin.initializeApp(
    {projectId, credential: admin.credential.applicationDefault()},
    appName
  );
  return {
    db: app.firestore(),
    cleanup: async () => {
      await app.delete();
      if (adcPath) fs.rmSync(adcPath, {force: true});
    }
  };
}

module.exports = {firestoreFromCli, firebaseToolsLibDir, hasModule};
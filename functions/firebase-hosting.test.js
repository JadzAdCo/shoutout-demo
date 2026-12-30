/* Firebase Hosting for floqr.app: what is published, its headers, and that only the asked-for action changes anything. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const read = rel => fs.readFileSync(path.join(ROOT, rel), "utf8");
const config = JSON.parse(read("firebase.hosting.json")).hosting;

test("the Hosting stage has the public pages and none of the private files", () => {
  const {stageHostingSite} = require("../scripts/stage-hosting-site.js");
  const dest = fs.mkdtempSync(path.join(os.tmpdir(), "floqr-hosting-"));
  try {
    stageHostingSite(ROOT, dest);
    for (const rel of ["index.html", "404.html", "admin.html", "master-admin.html", "images/chrome/translate-nightlife.png", "onboarding/lima-twist-washington-dc.json"]) {
      assert.ok(fs.existsSync(path.join(dest, rel)), rel);
    }
    for (const rel of ["functions", "scripts", ".github", ".cursor", "rules-tests", "docs", "infra", "hosting", "hosting-entity", "config", "CLAUDE.md", "firebase.json", "firebase.entity.json", "firebase.hosting.json", "staticwebapp.config.json", "firestore-rules-before-v28-29-nf.txt"]) {
      assert.ok(!fs.existsSync(path.join(dest, rel)), `${rel} must not be published`);
    }
  } finally {
    fs.rmSync(dest, {recursive: true, force: true});
  }
});

test("a test or staging copy never reaches the live Firebase project", () => {
  const {stageHostingSite, useProject, LIVE_PROJECT} = require("../scripts/stage-hosting-site.js");
  const dest = fs.mkdtempSync(path.join(os.tmpdir(), "floqr-hosting-"));
  const web = {apiKey: "k", appId: "a", authDomain: "floqr-test.firebaseapp.com", projectId: "floqr-test"};
  try {
    stageHostingSite(ROOT, dest);
    useProject(dest, web);
    const left = fs.readdirSync(dest, {recursive: true, withFileTypes: true})
      .filter(one => one.isFile() && !/\.(png|jpe?g|gif|webp|mp4|woff2)$/i.test(one.name))
      .map(one => path.join(one.parentPath, one.name))
      .filter(file => fs.readFileSync(file, "utf8").includes(LIVE_PROJECT));
    assert.deepEqual(left, []);
    const window = {};
    new Function("window", fs.readFileSync(path.join(dest, "firebase-config.js"), "utf8"))(window);
    assert.deepEqual(window.firebaseConfig, web);
    assert.equal(window.FLOQR_APP_CHECK.enabled, false);
    assert.match(fs.readFileSync(path.join(dest, "club-embed.js"), "utf8"), /us-central1-floqr-test\.cloudfunctions\.net/);
    assert.throws(() => useProject(dest, {...web, projectId: LIVE_PROJECT}), /not for the live project/);
    assert.throws(() => useProject(dest, {}), /lack apiKey/);
  } finally {
    fs.rmSync(dest, {recursive: true, force: true});
  }
});

test("Hosting sends the same security headers as the earlier Azure setup", () => {
  const azure = JSON.parse(read("staticwebapp.config.json")).globalHeaders;
  for (const site of config) {
    const all = Object.fromEntries(site.headers.find(rule => rule.source === "**").headers.map(one => [one.key, one.value]));
    for (const [key, value] of Object.entries(azure)) assert.equal(all[key], value, `${site.site}: ${key}`);
    assert.equal(all["X-Frame-Options"], undefined, "club-embed.html is framed on venue sites");
    assert.equal(site.rewrites, undefined, "multi-page site: no single-page fallback");
  }
});

test("the main site and the entity pages site are separate", () => {
  const entity = JSON.parse(read("firebase.entity.json")).hosting.site;
  assert.ok(config.every(one => one.site !== entity));
  assert.equal(JSON.parse(read("firebase.json")).hosting, undefined, "a plain deploy never publishes pages");
});

test("showing the state changes nothing; create and domain do only their own step", async () => {
  const {run, SITE, KEEP_RELEASES} = require("../scripts/hosting-site.js");
  const go = async (state, options = {}) => {
    const writes = [];
    const lines = [];
    await run({
      ...options,
      log: line => lines.push(line),
      call: async (method, suffix, body) => {
        if (method !== "GET") writes.push({method, suffix, body});
        if (method === "POST" && suffix.startsWith("?siteId=")) return state.site = {defaultUrl: `https://${SITE}.web.app`};
        if (method === "PATCH") return state.config = body;
        const name = suffix.split("customDomainId=")[1] || suffix.split("customDomains/")[1];
        if (method === "POST") return state[name] = {requiredDnsUpdates: {desired: [{records: [{type: "A", domainName: name, rdata: "192.0.2.1", requiredAction: "ADD"}]}]}};
        if (name) return state[name] || null;
        return suffix.endsWith("/config") ? state.config || {} : state.site || null;
      }
    });
    return {writes, text: lines.join("\n")};
  };
  assert.deepEqual((await go({})).writes, []);
  assert.deepEqual((await go({}, {domain: true})).writes, [], "no address is connected before the site exists");
  const state = {};
  const created = await go(state, {create: true});
  assert.deepEqual(created.writes.map(one => one.method), ["POST", "PATCH"]);
  assert.equal(state.config.maxVersions, KEEP_RELEASES);
  const connected = await go(state, {domain: true});
  assert.deepEqual(connected.writes.map(one => [one.suffix.split("=")[1], one.body]), [["floqr.app", {}], ["www.floqr.app", {redirectTarget: "floqr.app"}]]);
  assert.match(connected.text, /ADD A floqr\.app -> 192\.0\.2\.1/);
  assert.deepEqual((await go(state, {create: true, domain: true})).writes, [], "a second run changes nothing");
});

test("the workflow starts by hand, defaults to showing the state, and publishes only from main", () => {
  const workflow = read(".github/workflows/firebase-hosting.yml");
  assert.match(workflow, /\non:\n\s+workflow_dispatch:/);
  assert.doesNotMatch(workflow, /\n\s+(push|pull_request|schedule):/);
  assert.match(workflow, /default: state/);
  assert.match(workflow, /github\.ref != 'refs\/heads\/main'/);
  assert.doesNotMatch(workflow, /run:.*\$\{\{ *(inputs|github)\./, "inputs reach the shell through env only");
});

test("the published-site check reports a missing page, a missing header and a private file", async () => {
  const {check} = require("../scripts/check-hosting-site.js");
  const answer = (status, header) => ({status, headers: new Headers(header ? {"Cross-Origin-Opener-Policy": header} : {}), arrayBuffer: async () => {}});
  const isPrivate = url => /functions|scripts|docs|firestore|firebase|infra|CLAUDE|no-such/.test(url);
  assert.deepEqual(await check("https://x", {fetch: async url => isPrivate(url) ? answer(404) : answer(200, "same-origin-allow-popups")}), []);
  const bad = await check("https://x", {fetch: async url => url.endsWith("vip.html") ? answer(404) : answer(200)});
  assert.ok(bad.some(line => line.startsWith("/vip.html answered 404")));
  assert.ok(bad.some(line => line.startsWith("/index.html lacks")));
  assert.ok(bad.some(line => line.startsWith("/functions/index.js should not")));
});

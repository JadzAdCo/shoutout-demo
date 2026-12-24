/* Azure frontend move (s3.4.026): public-origin module, Azure stage, SWA config and workflow. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const site = require("./public-origin");

const ROOT = path.join(__dirname, "..");
const read = rel => fs.readFileSync(path.join(ROOT, rel), "utf8");

test("public origin defaults to GitHub Pages until FLOQR_PUBLIC_ORIGIN is set", () => {
  assert.equal(site.publicOrigin({}), "https://jadzadco.github.io/shoutout-demo");
  assert.equal(site.publicOrigin({FLOQR_PUBLIC_ORIGIN: "https://floqr.app/"}), "https://floqr.app");
});

test("known origins keep Pages during cutover and add the Azure hosts", () => {
  const env = {FLOQR_PUBLIC_ORIGIN: "https://floqr.app", FLOQR_EXTRA_ORIGINS: "https://red-sky-123.azurestaticapps.net, https://red-sky-123-test.eastus2.azurestaticapps.net, javascript:alert(1)"};
  const list = site.knownOrigins(env);
  assert.deepEqual(list, [
    "https://floqr.app",
    "https://red-sky-123.azurestaticapps.net",
    "https://red-sky-123-test.eastus2.azurestaticapps.net",
    "https://jadzadco.github.io/shoutout-demo",
    "https://www.floqr.app"
  ]);
});

test("return URLs must belong to a known base (path prefix respected)", () => {
  const env = {FLOQR_EXTRA_ORIGINS: "https://red-sky-123.azurestaticapps.net"};
  assert.equal(site.matchKnownBase("https://red-sky-123.azurestaticapps.net/vip.html", env), "https://red-sky-123.azurestaticapps.net");
  assert.equal(site.matchKnownBase("https://jadzadco.github.io/shoutout-demo/pickup.html", env), "https://jadzadco.github.io/shoutout-demo");
  assert.equal(site.matchKnownBase("https://jadzadco.github.io/other-repo/", env), "");
  assert.equal(site.matchKnownBase("https://evil.example/shoutout-demo/", env), "");
  assert.equal(site.matchKnownBase("http://red-sky-123.azurestaticapps.net/", env), "");
  assert.equal(site.matchKnownBase("not a url", env), "");
});

test("no server file hard-codes the Pages address for return links any more", () => {
  for (const file of ["commerce-functions.js", "scheduling-core.js", "venue-ingest-core.js", "messaging-functions.js", "passes-core.js", "botdee-session-core.js", "feature-services-functions.js", "stripe-connect-core.js"]) {
    assert.doesNotMatch(read(`functions/${file}`), /"https:\/\/jadzadco\.github\.io\/shoutout-demo/, file);
  }
});

test("Azure stage leaves out server source, scripts, CI, docs and notes", () => {
  const {stageAzureSite} = require("../scripts/stage-azure-site.js");
  const dest = fs.mkdtempSync(path.join(os.tmpdir(), "floqr-azure-"));
  try {
    stageAzureSite(ROOT, dest);
    for (const rel of ["index.html", "translate.html", "staticwebapp.config.json", "images/chrome/translate-nightlife.png"]) {
      assert.ok(fs.existsSync(path.join(dest, rel)), rel);
    }
    for (const rel of ["functions", "scripts", ".github", ".cursor", "rules-tests", "docs", "README.md", "firebase.json", ".firebaserc"]) {
      assert.ok(!fs.existsSync(path.join(dest, rel)), `${rel} must not be published`);
    }
  } finally {
    fs.rmSync(dest, {recursive: true, force: true});
  }
});

test("staticwebapp.config.json keeps mic/camera/location for BOT DEE and Translate and does not block embeds", () => {
  const cfg = JSON.parse(read("staticwebapp.config.json"));
  assert.match(cfg.globalHeaders["Permissions-Policy"], /microphone=\(self\)/);
  assert.match(cfg.globalHeaders["Permissions-Policy"], /camera=\(self\)/);
  assert.equal(cfg.globalHeaders["X-Frame-Options"], undefined, "club-embed.html is framed on venue sites");
  assert.equal(cfg.navigationFallback, undefined, "multi-page site: no SPA fallback");
});

test("Azure workflow: main → production, test → named environment, skips upload without the token", () => {
  const wf = read(".github/workflows/azure-static-web-apps.yml");
  // s3.5.038: started by hand until the cutover; the main/test mapping below stays for when the push trigger returns.
  assert.match(wf, /\non:\n\s+workflow_dispatch:/);
  assert.doesNotMatch(wf, /\n\s+push:/);
  assert.match(wf, /node scripts\/stage-azure-site\.js/);
  assert.match(wf, /secrets\.AZURE_STATIC_WEB_APPS_API_TOKEN/);
  assert.match(wf, /upload skipped/);
  assert.match(wf, /deployment_environment: test/);
  assert.match(wf, /skip_app_build: true/);
});

test("BOT DEE consent links follow FLOQR_PUBLIC_ORIGIN: live Pages address now, floqr.app after the move", () => {
  const consent = require("./botdee-name-consent-core");
  const before = process.env.FLOQR_PUBLIC_ORIGIN;
  try {
    delete process.env.FLOQR_PUBLIC_ORIGIN;
    assert.equal(consent.manageUrl("x1"), "https://jadzadco.github.io/shoutout-demo/botdee-name-consent.html?manage=x1");
    process.env.FLOQR_PUBLIC_ORIGIN = "https://floqr.app";
    assert.equal(consent.manageUrl("x1"), "https://floqr.app/botdee-name-consent.html?manage=x1");
  } finally {
    if (before === undefined) delete process.env.FLOQR_PUBLIC_ORIGIN; else process.env.FLOQR_PUBLIC_ORIGIN = before;
  }
});

test("no server file writes a page address on the site's own domain (use public-origin.js)", () => {
  // The OIDC issuer is an identifier, and demo-seed writes demo records; both are listed in docs/AZURE-MIGRATION.md.
  const exempt = new Set(["public-origin.js", "floqr-oidc-core.js", "demo-seed-functions.js"]);
  const hits = [];
  for (const file of fs.readdirSync(__dirname).filter(name => name.endsWith(".js") && !name.endsWith(".test.js") && !exempt.has(name))) {
    const src = fs.readFileSync(path.join(__dirname, file), "utf8");
    for (const m of src.matchAll(/https:\/\/(?:jadzadco\.github\.io\/shoutout-demo|(?:www\.)?floqr\.app\/[\w-]+\.html)/g)) hits.push(`${file}: ${m[0]}`);
  }
  assert.deepEqual(hits, []);
});

test("sign-in help names the address the patron is on, not a fixed one", () => {
  for (const file of ["patron-app.js", "patron-portal-app.js", "admin-app.js", "master-admin-app.js"]) {
    assert.doesNotMatch(read(file), /(?:popups for|Add) jadzadco\.github\.io/, file);
  }
  assert.doesNotMatch(read("floqr-i18n.js"), /jadzadco\.github\.io/);
});

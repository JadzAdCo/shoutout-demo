"use strict";
/* Master Admin → Legal & Retention: legal documents (ADR 0003) and Data Retention settings. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.resolve(__dirname, "..");
const read = file => fs.readFileSync(path.join(ROOT, file), "utf8");
const L = require("../floqr-legal-docs.js");
const rs = require("./retention-settings-core");
const dc = require("./data-classification-core");

function blockFor(rules, matchPath) {
  const start = rules.indexOf(`match ${matchPath}`);
  assert.notEqual(start, -1, `Missing Firestore block: ${matchPath}`);
  const brace = rules.indexOf("{", start + matchPath.length + 6);
  let depth = 0;
  for (let i = brace; i < rules.length; i += 1) {
    if (rules[i] === "{") depth += 1;
    if (rules[i] === "}") depth -= 1;
    if (depth === 0) return rules.slice(start, i + 1);
  }
  throw new Error("unclosed");
}

test("renderBody escapes HTML and supports the documented Markdown subset", () => {
  const html = L.renderBody("# Title\n\nHello <script>alert(1)</script> **bold** *it*\n\n- one\n- two\n\n1. first\n2. second\n\n## Sub");
  assert.match(html, /<h2>Title<\/h2>/);
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.doesNotMatch(html, /<script>/);
  assert.match(html, /<strong>bold<\/strong>/);
  assert.match(html, /<em>it<\/em>/);
  assert.match(html, /<ul><li>one<\/li><li>two<\/li><\/ul>/);
  assert.match(html, /<ol><li>first<\/li><li>second<\/li><\/ol>/);
  assert.match(html, /<h3>Sub<\/h3>/);
  assert.doesNotMatch(L.renderBody('**"><img src=x onerror=alert(1)>**'), /<img/);
});

test("slug and draft validation", () => {
  assert.equal(L.slugify("Data Retention & Deletion Policy!"), "data-retention-deletion-policy");
  assert.ok(L.isValidSlug("data-retention-policy"));
  assert.ok(!L.isValidSlug("Bad Slug"));
  assert.ok(!L.isValidSlug("ab"));
  assert.ok(!L.isValidSlug("../x"));
  const ok = {...L.template("data-retention-policy"), effectiveDate: "2026-12-12"};
  assert.deepEqual(L.validateDraft(ok), []);
  assert.deepEqual(L.validatePublish(ok), []);
  assert.ok(L.validatePublish({...ok, effectiveDate: ""}).length);
  assert.ok(L.validateDraft({...ok, kind: "memo"}).length);
  assert.ok(L.validatePublish({...ok, body: "  "}).length);
});

test("the seed is the data retention policy and every template is valid", () => {
  const seed = L.template(L.SEED_TEMPLATE_ID);
  assert.equal(seed.slug, "data-retention-policy");
  assert.match(seed.body, /ISO\/IEC 27001/);
  assert.match(seed.body, /SOC 2/);
  for (const t of L.TEMPLATES.filter(row => row.id !== "blank")) {
    assert.deepEqual(L.validateDraft(t.doc), [], t.id);
  }
});

test("publish snapshot carries only the live text (no uid, no reason)", () => {
  const snap = L.publicSnapshot({...L.template("data-retention-policy"), effectiveDate: "2026-12-12", reason: "x", updatedBy: "uid1"}, 2, "2026-12-12T00:00:00Z");
  assert.deepEqual(Object.keys(snap).sort(), ["body", "effectiveDate", "kind", "publishedAt", "slug", "summary", "title", "version"]);
  assert.ok(!L.hasUnpublishedChanges(snap, snap));
  assert.ok(L.hasUnpublishedChanges({...snap, body: "new"}, snap));
});

test("Firestore rules: drafts and versions Master-only, versions immutable, live text public", () => {
  const rules = read("firestore.rules");
  const docs = blockFor(rules, "/legalDocuments/{slug}");
  assert.match(docs, /allow read: if isMasterAdmin\(\);/);
  assert.match(docs, /allow delete: if false;/);
  const versions = blockFor(docs, "/versions/{versionId}");
  assert.match(versions, /allow update, delete: if false;/);
  assert.match(versions, /reason\.size\(\) >= 8/);
  assert.match(versions, /publishedBy == request\.auth\.uid/);
  assert.match(versions, /sha256\.matches\('\^\[0-9a-f\]\{64\}\$'\)/);
  const pub = blockFor(rules, "/legalPublished/{slug}");
  assert.match(pub, /allow read: if true;/);
  assert.match(pub, /hasOnly\(\['slug', 'title', 'kind', 'summary', 'body', 'effectiveDate', 'version', 'publishedAt'\]\)/);
  assert.ok(dc.COLLECTIONS.includes("legalDocuments"));
  assert.ok(dc.COLLECTIONS.includes("legalDocuments/versions"));
  assert.ok(dc.COLLECTIONS.includes("legalPublished"));
  // privacySettings stays server-only; the Data Retention page writes through callables.
  assert.match(rules, /match \/privacySettings\/\{docId\} \{\s*allow read, write: if false;/);
});

test("Master Admin wiring: Legal & Retention group, panels, scripts, mounts", () => {
  const html = read("master-admin.html");
  assert.match(html, /data-tab-group="legalRetention"/);
  assert.match(html, /data-panel="legalDocuments"/);
  assert.match(html, /data-panel="dataRetention"/);
  assert.match(html, /<section id="legalDocuments" class="admin-panel-section">/);
  assert.match(html, /<section id="dataRetention" class="admin-panel-section">/);
  for (const file of ["floqr-legal-docs.js", "master-legal-documents.js", "master-data-retention.js", "floqr-reason-prompt.js"]) {
    assert.match(html, new RegExp(`src="\\./${file.replace(".", "\\.")}\\?v=`), file);
  }
  const app = read("master-admin-app.js");
  assert.match(app, /panelId === "legalDocuments"[\s\S]{0,80}FLOQRMasterLegalDocuments\?\.mount/);
  assert.match(app, /panelId === "dataRetention"[\s\S]{0,80}FLOQRMasterDataRetention\?\.mount/);
  for (const file of ["master-legal-documents.js", "master-data-retention.js"]) {
    const src = read(file);
    assert.match(src, /FLOQRReasonPrompt\.ask/, `${file} asks for a reason after Save`);
    assert.doesNotMatch(src, /window\.prompt|root\.prompt\(/, `${file} never uses prompt()`);
  }
  const editor = read("master-legal-documents.js");
  assert.match(editor, /openSlug \|\| !formIsDirty\(\)/, "refresh never overwrites unsaved edits");
  assert.match(editor, /Someone else saved this document/, "publish aborts when the stored draft changed");
  const viewer = read("legal-app.js");
  assert.match(viewer, /collection\("legalPublished"\)/);
  assert.doesNotMatch(viewer, /collection\("legalDocuments"\)/);
});

test("retention save: counsel review is a flag, not a blocker; defaults to the signed-in admin and today", () => {
  const now = new Date("2026-12-12T10:00:00Z");
  const {doc, errors} = rs.validateSave({receiptRetentionYears: 7, reason: "Owner sets ISO/SOC 2 default"}, {uid: "u1", name: "Don"}, now);
  assert.deepEqual(errors, []);
  assert.equal(doc.counselReview, "later");
  assert.equal(doc.confirmedBy, "Don");
  assert.equal(doc.confirmedAt, "2026-12-12");
  assert.equal(doc.receiptRetentionYears, 7);
  assert.ok(rs.validateSave({receiptRetentionYears: 0, reason: "long enough"}, {name: "Don"}, now).errors.length);
  assert.ok(rs.validateSave({receiptRetentionYears: 16, reason: "long enough"}, {name: "Don"}, now).errors.length);
  assert.ok(rs.validateSave({receiptRetentionYears: 7, reason: "short"}, {name: "Don"}, now).errors.length);
  assert.ok(rs.validateSave({receiptRetentionYears: 7, reason: "long enough", confirmedAt: "12/12/2026"}, {name: "Don"}, now).errors.length);
  assert.ok(rs.validateSave({receiptRetentionYears: 7, reason: "long enough", confirmedAt: "2026-02-30"}, {name: "Don"}, now).errors.length);
  assert.ok(rs.validateSave({receiptRetentionYears: 7, reason: "long enough", confirmedAt: "2026-12-12junk"}, {name: "Don"}, now).errors.length);
  // A saved doc is read as confirmed by the receipt-retention resolver.
  const rr = require("./receipt-retention-core");
  assert.deepEqual(rr.resolvePolicy(doc, {}).confirmed, true);
});

test("TTL groups match the record of processing and the TTL state mapping", () => {
  assert.deepEqual(rs.TTL_GROUPS.map(r => r.group), ["translateRooms", "turns", "translateBackgrounds", "translateRoomCodes", "translateRoomPrivate", "translateThrottle", "inboxNotifications", "privacyTokens", "doohSimPlays", "doohFeedPlays", "doohSimScreens", "adGamSettings", "botDeeWhatsNewSeen", "botDeeFounderTold", "translateAnchorHistory", "botDeePatronFeedback", "sinemaAdListings", "sinemaAdListingPrivate", "venueFloorMapDrafts", "venueFloorMaps", "botDeeNameConsents", "botDeeConsentProof", "botDeeSkillUsage", "sos2faPasskeyChallenges", "adEventDedupe", "adHourly", "adEventThrottle", "passes", "smsRedirectAttempts", "smsRedirectThrottle", "accountLinkRequests", "placeEvents", "passGroups", "pageUpdateLinks", "pageUpdates", "providerContacts", "pageUpdateThrottle", "clubAdSubscriptions", "adInvoices", "adCampaignPrivate", "messageOptOuts", "trackingIds", "adClicks", "shoutoutEvidence", "shoutoutEvidenceDetails", "shoutoutEvidenceSources", "paymentIpLog", "clubTextApprovals", "shoutouts", "freeShoutoutTurns", "freeShoutoutGuestCodes", "freeShoutoutGuests", "freeShoutoutSends", "freeShoutoutApiCalls", "ringlRequests", "minglReports", "minglThrottle", "minglPrivatePackages", "minglPrivateCommits", "minglPrivateWelcomes", "minglPrivateResends", "minglPrivateThrottle", "minglCalls", "minglCallLines", "betaSiteCodes", "dataAccessRequests", "guestAlertBoards", "guestAlerts"]);
  assert.equal(rs.ttlFieldName("p1", "turns"), "projects/p1/databases/(default)/collectionGroups/turns/fields/expireAt");
  assert.equal(rs.ttlState(null), "OFF");
  assert.equal(rs.ttlState({ttlConfig: {state: "ACTIVE"}}), "ACTIVE");
});

test("retention callables are exported and in the [firebase-deploy-privacy] subset", () => {
  const index = read("functions/index.js");
  assert.match(index, /require\("\.\/retention-settings-functions"\)/);
  const ci = read(".github/workflows/functions-ci.yml");
  assert.match(ci, /fulfillPatronDelete getRetentionSettings saveRetentionSettings enableRetentionTtl/);
  const src = read("functions/retention-settings-functions.js");
  assert.match(src, /res\.status === 404 && method === "GET"/, "a 404 on PATCH is a failure, not success");
  assert.doesNotMatch(src, /isServerAdminAuth/, "same Master Admin test as firestore.rules isMasterAdmin()");
  assert.equal((src.match(/= requireMaster\(request\)|^  requireMaster\(request\);/gm) || []).length, 3, "every callable checks Master Admin");
});

test("launch starter documents exist and are drafts for counsel (s3.4.061)", () => {
  for (const slug of ["terms-of-service", "acceptable-use", "biometric-data-policy", "ai-disclosure", "cookie-policy",
    "refund-cancellation-policy", "accessibility-statement", "copyright-dmca-policy", "data-processing-addendum", "subprocessor-list"]) {
    const doc = L.template(slug);
    assert.ok(doc, `template ${slug}`);
    assert.equal(doc.slug, slug);
    assert.deepEqual(L.validateDraft({...doc, effectiveDate: ""}), [], `${slug} validates`);
    assert.match(doc.body, /Draft for counsel review/, `${slug} is marked as a draft`);
    assert.ok(L.REQUIRED_SLUGS.includes(slug));
  }
  assert.equal(L.missingTemplates(L.REQUIRED_SLUGS).length, 0);
  assert.equal(L.missingTemplates([]).length, L.REQUIRED_SLUGS.length);
  assert.deepEqual(L.missingTemplates(["terms-of-service"]).map(d => d.slug).includes("terms-of-service"), false);
});

test("download all / upload all round-trips text only and never publishes (s3.4.061)", () => {
  const docs = [
    {slug: "terms-of-service", title: "Terms", kind: "terms", summary: "s", effectiveDate: "2027-01-01", body: "# T", status: "published", publishedVersion: 2, updatedBy: "uid-secret"},
    {slug: "cookie-policy", title: "Cookies", kind: "policy", body: "x", status: "draft"}
  ];
  const bundle = L.exportBundle(docs, "2026-12-14T00:00:00Z");
  assert.equal(bundle.format, L.BUNDLE_FORMAT);
  assert.ok(!JSON.stringify(bundle).includes("uid-secret"), "no staff uids in the file");
  const back = L.parseBundle(JSON.stringify(bundle));
  assert.deepEqual(back.errors, []);
  assert.equal(back.documents.length, 2);
  assert.ok(back.documents.every(d => !("status" in d) && !("publishedVersion" in d)), "upload carries no status");
  assert.match(L.parseBundle("nope").errors[0], /not valid JSON/);
  assert.match(L.parseBundle(JSON.stringify({format: "other", documents: []})).errors[0], /Download all/);
  const bad = L.parseBundle(JSON.stringify({format: L.BUNDLE_FORMAT, documents: [{slug: "A B", title: "", kind: "x", body: ""}, docs[1], docs[1]]}));
  assert.equal(bad.documents.length, 1);
  assert.equal(bad.errors.length, 2);
  const md = L.bundleToMarkdown([{slug: "cookie-policy", title: "Cookies", version: 1, body: "# Cookie Policy\n\nText"}], "2026-12-14T00:00:00Z");
  assert.match(md, /# FLOQR legal documents/);
  assert.match(md, /# Cookie Policy/);
});

test("Master Admin and legal page wire the bulk actions (s3.4.061)", () => {
  const html = read("master-admin.html");
  for (const id of ["legalDocAddMissingBtn", "legalDocDownloadAllBtn", "legalDocUploadBtn", "legalDocUploadFile"]) assert.match(html, new RegExp(`id="${id}"`));
  const editor = read("master-legal-documents.js");
  assert.match(editor, /L\(\)\.missingTemplates\(/);
  assert.match(editor, /L\(\)\.parseBundle\(/);
  assert.doesNotMatch(editor.slice(editor.indexOf("async function uploadAll"), editor.indexOf("function bindOnce")), /collection\(PUBLIC_COL\)/, "upload never writes the public copy");
  const viewer = read("legal-app.js");
  assert.match(viewer, /L\.bundleToMarkdown\(rows/);
  assert.doesNotMatch(viewer, /collection\("legalDocuments"\)/);
});

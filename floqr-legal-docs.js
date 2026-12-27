/* FLOQR legal documents — shared core (Master Admin → Legal Documents, public legal.html viewer, tests).
   Pure functions only: slug rules, validation, safe Markdown-subset rendering, starter templates.
   Storage (ADR 0003):
     legalDocuments/{slug}                 Master Admin only. Working draft + status.
     legalDocuments/{slug}/versions/{vN}   Master Admin only. Immutable published snapshot (reason, publisher uid, sha256).
     legalPublished/{slug}                 Public read. The live text only (no uid, no reason).
   Design notes: docs/adr/0003-legal-documents.md */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.FLOQRLegalDocs = api;
})(typeof window !== "undefined" ? window : null, function () {
  "use strict";

  const KINDS = ["policy", "contract", "terms", "notice"];
  const STATUSES = ["draft", "published", "archived"];
  const SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{1,62}[a-z0-9])$/;
  const LIMITS = {title: 140, body: 200000, summary: 400, reasonMin: 8, reasonMax: 500};

  function slugify(value) {
    return String(value || "")
      .toLowerCase()
      .normalize("NFKD").replace(/[̀-ͯ]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 64)
      .replace(/-+$/g, "");
  }

  function isValidSlug(slug) {
    return SLUG_RE.test(String(slug || ""));
  }

  function versionId(n) {
    return `v${Number(n)}`;
  }

  /** Returns a list of problems; empty means the draft can be saved. */
  function validateDraft(doc) {
    const errors = [];
    const d = doc || {};
    if (!isValidSlug(d.slug)) errors.push("Link name must be 3–64 lowercase letters, numbers or dashes.");
    const title = String(d.title || "").trim();
    if (!title) errors.push("Title is required.");
    if (title.length > LIMITS.title) errors.push(`Title is longer than ${LIMITS.title} characters.`);
    if (!KINDS.includes(d.kind)) errors.push("Pick a document type.");
    if (String(d.body || "").length > LIMITS.body) errors.push(`Text is longer than ${LIMITS.body} characters.`);
    if (String(d.summary || "").length > LIMITS.summary) errors.push(`Summary is longer than ${LIMITS.summary} characters.`);
    if (d.effectiveDate && !/^\d{4}-\d{2}-\d{2}$/.test(String(d.effectiveDate))) errors.push("Effective date must be YYYY-MM-DD.");
    return errors;
  }

  function validatePublish(doc) {
    const errors = validateDraft(doc);
    if (!String(doc?.body || "").trim()) errors.push("Text is empty; nothing to publish.");
    if (!doc?.effectiveDate) errors.push("Set an effective date before publishing.");
    return errors;
  }

  /** True when the draft differs from what is live (title, body, summary, kind or effective date). */
  function hasUnpublishedChanges(draft, live) {
    if (!live) return true;
    return ["title", "body", "summary", "kind", "effectiveDate"]
      .some(key => String(draft?.[key] || "") !== String(live?.[key] || ""));
  }

  function esc(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  function inline(text) {
    // Escape first, then apply **bold** and *italic*. No links, no raw HTML.
    return esc(text)
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
      .replace(/(^|[^*])\*([^*\s][^*]*)\*(?!\*)/g, "$1<em>$2</em>");
  }

  /**
   * Renders a small Markdown subset to safe HTML:
   * "# " h2, "## " h3, "### " h4, "- " / "* " bullets, "1. " numbered items, blank-line paragraphs, **bold**, *italic*.
   * Everything is HTML-escaped; there is no way to inject tags, links or scripts.
   */
  function renderBody(markdown) {
    const lines = String(markdown || "").replace(/\r\n?/g, "\n").split("\n");
    const out = [];
    let para = [];
    let list = null; // {tag, items}
    const flushPara = () => {
      if (para.length) out.push(`<p>${para.map(inline).join("<br>")}</p>`);
      para = [];
    };
    const flushList = () => {
      if (list) out.push(`<${list.tag}>${list.items.map(item => `<li>${inline(item)}</li>`).join("")}</${list.tag}>`);
      list = null;
    };
    for (const raw of lines) {
      const line = raw.replace(/\s+$/, "");
      const heading = /^(#{1,3})\s+(.*)$/.exec(line);
      const bullet = /^\s*[-*]\s+(.*)$/.exec(line);
      const numbered = /^\s*\d+[.)]\s+(.*)$/.exec(line);
      if (!line.trim()) { flushPara(); flushList(); continue; }
      if (heading) {
        flushPara(); flushList();
        const level = heading[1].length + 1;
        out.push(`<h${level}>${inline(heading[2])}</h${level}>`);
        continue;
      }
      if (bullet || numbered) {
        flushPara();
        const tag = bullet ? "ul" : "ol";
        if (list && list.tag !== tag) flushList();
        if (!list) list = {tag, items: []};
        list.items.push((bullet || numbered)[1]);
        continue;
      }
      flushList();
      para.push(line.trim());
    }
    flushPara(); flushList();
    return out.join("\n");
  }

  /** Public snapshot written to legalPublished/{slug}: live text only. */
  function publicSnapshot(draft, version, publishedAtIso) {
    return {
      slug: draft.slug,
      title: String(draft.title || "").trim(),
      kind: draft.kind,
      summary: String(draft.summary || "").trim(),
      body: String(draft.body || ""),
      effectiveDate: draft.effectiveDate,
      version: Number(version),
      publishedAt: publishedAtIso
    };
  }

  const RETENTION_POLICY_BODY = [
    "# Data Retention and Deletion Policy",
    "",
    "**Status:** Draft for counsel review. This policy describes how long FLOQR keeps each kind of record and how it is deleted. It is aligned with ISO/IEC 27001:2022 (Annex A 5.33 Protection of records, 8.10 Information deletion) and the SOC 2 Trust Services Criteria (CC6.5, C1.2, P4.2, P4.3). It is not legal advice.",
    "",
    "## 1. Purpose",
    "We keep personal data only as long as we need it for the purpose it was collected for, or as long as the law requires. When that time ends, we delete it or make it anonymous.",
    "",
    "## 2. Scope",
    "This policy covers every FLOQR product (ShoutOut, BOT DEE, Translate, VIP reserV, Mingl, BartR, displays) and every system that stores FLOQR data, including our processors (Google Cloud / Firebase, Stripe, Twilio, SendGrid).",
    "",
    "## 3. Retention schedule",
    "- **Account profile:** kept while the account is open; deleted when the patron deletes the account.",
    "- **Receipts and payment records:** 7 years from the payment date (tax and accounting). After an account is deleted, receipts are kept under a random token with no name, email or card details.",
    "- **ShoutOut audit records:** 7 years, then made anonymous.",
    "- **ShoutOut photos and videos:** deleted 90 days after the ShoutOut is completed.",
    "- **Security and access logs:** 90 days, then deleted automatically.",
    "- **Translate rooms, transcripts and invites:** 24 hours, then deleted automatically. Voice audio is never stored.",
    "- **Operational and diagnostic logs:** kept only as long as needed to run and secure the service, and no longer than 90 days.",
    "- **Published legal documents and their versions:** kept while in force and for 7 years after they are replaced.",
    "",
    "## 4. How deletion works",
    "1. Each record that has an end date carries an expiry time (expireAt).",
    "2. The database deletes expired records automatically, usually within 24 hours of the expiry time.",
    "3. Records that must outlive an account (such as receipts) are separated from the person's identity first.",
    "",
    "## 5. Legal holds",
    "If a record is needed for a legal claim, investigation or regulator request, deletion of that record is paused until the hold is lifted. Holds are approved by FLOQR management and recorded.",
    "",
    "## 6. Your rights",
    "Patrons can export or delete their data at any time from My Privacy. Requests are completed within 30 days.",
    "",
    "## 7. Review",
    "This policy is reviewed at least once a year and whenever a new feature stores personal data. Each published version is kept with the date, the reason for the change and who approved it."
  ].join("\n");

  const SERVICES_AGREEMENT_BODY = [
    "# Simple Services Agreement",
    "",
    "This agreement is between **FLOQR** (\"we\") and the venue or business named below (\"you\").",
    "",
    "## 1. Services",
    "We provide the FLOQR platform services you sign up for (for example ShoutOut displays, VIP reserV, BOT DEE) as described on the order page.",
    "",
    "## 2. Fees",
    "You pay the fees shown on the order page. Fees are billed monthly in advance through Stripe and are not refundable except where the law requires.",
    "",
    "## 3. Term and ending the agreement",
    "This agreement runs month to month. Either party can end it with 30 days' written notice.",
    "",
    "## 4. Your content",
    "You keep ownership of the content you upload. You give us permission to display it on your screens and pages so we can provide the services.",
    "",
    "## 5. Data protection",
    "Each party follows the data protection laws that apply to it. Where we process personal data for you, our Data Processing Addendum applies. Our Data Retention and Deletion Policy explains how long data is kept.",
    "",
    "## 6. Limitation of liability",
    "Neither party is liable for indirect or consequential losses. Our total liability in any 12 months is limited to the fees you paid in that period.",
    "",
    "## 7. General",
    "This agreement is governed by the laws named on the order page. Changes must be in writing.",
    "",
    "**Venue / business:** ____________________",
    "",
    "**Signed for the venue:** ____________________ **Date:** __________",
    "",
    "**Signed for FLOQR:** ____________________ **Date:** __________"
  ].join("\n");


  // s3.4.061 (owner request, 13 Dec 2026): the documents the UK, EU, US/Canada and other-region launches need that the
  // site did not have yet. Each is a plain-language starter draft. It is "Draft for counsel review" until a Master
  // Admin publishes it; [square brackets] mark facts the owner must fill in (governing law, copyright agent).
  const DRAFT_LINE = "**Status:** Draft for counsel review. It is not legal advice. Text in [square brackets] must be filled in before publishing.";
  // One address for support, safety, accessibility and authorities (owner, 27 Dec 2026). Built here so address collectors find nothing to copy.
  const SUPPORT_EMAIL = ["support", "floqr.app"].join(String.fromCharCode(64));
  const doc = lines => lines.join("\n");

  const TERMS_BODY = doc([
    "# Terms of Service", "", DRAFT_LINE, "",
    "## 1. Who we are",
    "FLOQR is run by Jadz Marketing & Ad Co LLC, trading as FloqMedia, 8 The Green, Ste B, Dover, DE 19901-3618, USA (\"FLOQR\", \"we\"). These terms apply when you use the FLOQR website and apps, including ShoutOut, BOT DEE, Translate, Mingl, VIP reserV and BartR.", "",
    "## 2. Who can use FLOQR",
    "- You must be 18 or older. Bookings and passes for venues that serve alcohol need you to be 21 or older where the law says so.",
    "- You must give true information and keep your sign-in details safe.", "",
    "## 3. Your content",
    "You keep ownership of what you post. You let us show, store and process it so we can run the service. Don't post anything you don't have the right to share.", "",
    "## 4. Rules",
    "You agree to our Acceptable Use and Community Guidelines. We can remove content or suspend accounts that break them, and we tell you why.", "",
    "## 5. AI features",
    "BOT DEE and Translate use artificial intelligence. Answers and translations can be wrong; check anything important. See our AI and Synthetic Voice Disclosure.", "",
    "## 6. Bookings and payments",
    "Prices, fees and venue rules are shown before you pay. Payments are handled by Stripe. Refunds follow our Refund and Cancellation Policy and the venue's own rules.", "",
    "## 7. Ending your account",
    "You can delete your account at any time in My Privacy. We can end access if you seriously or repeatedly break these terms.", "",
    "## 8. Liability",
    "We provide FLOQR \"as is\" to the extent the law allows. Nothing in these terms limits rights you have under consumer law where you live.", "",
    "## 9. Changes and contact",
    "We tell you before material changes take effect. Questions: " + SUPPORT_EMAIL + ". These terms are governed by the laws of [governing law], unless the law where you live says otherwise."
  ]);

  const AUP_BODY = doc([
    "# Acceptable Use and Community Guidelines", "", DRAFT_LINE, "",
    "These rules apply everywhere people talk to each other on FLOQR, including Mingl chat, Translate rooms, ShoutOuts and BOT DEE.", "",
    "## Not allowed",
    "- Harassment, threats, hate speech or bullying.",
    "- Sexual content involving anyone under 18, or any sexual content without consent.",
    "- Illegal content, illegal sales, or helping someone break the law.",
    "- Pretending to be someone else, or cloning a voice or face that isn't yours.",
    "- Spam, scams, or collecting other people's data.",
    "- Recording or sharing a Translate conversation without the other people's permission.", "",
    "## Reporting",
    "Use Report in a chat or room, or write to " + SUPPORT_EMAIL + ". We review reports, act on illegal content quickly, and tell the person what we did and why.", "",
    "## What we can do",
    "Remove content, limit features, or suspend an account. You can ask us to review a decision by replying to our notice.", "",
    "## Contact point for authorities",
    "Authorities and regulators can reach us at " + SUPPORT_EMAIL + " (EU Digital Services Act and UK Online Safety Act contact point)."
  ]);

  const BIOMETRIC_BODY = doc([
    "# Biometric Data Policy", "", DRAFT_LINE, "",
    "This policy covers voice samples and face photos used by FLOQR features, including Translate Share earbuds (telling two speakers apart) and any voice or avatar likeness features. It is our public retention and destruction schedule for biometric data (for example under the Illinois Biometric Information Privacy Act, Texas and Washington law, and Quebec's Law 25).", "",
    "## What we collect and why",
    "- **Translate Share earbuds:** a short voice clip and, if the camera is on, a photo of each of the two people, plus small camera snapshots while you talk. Used only to tell the two speakers apart for that conversation.",
    "- **Voice and likeness features (if you turn them on):** the voice sample and selfie you record to create your own voice or avatar.", "",
    "## Consent",
    "We ask each person for written consent (a clear, recorded agreement on screen) before capturing any voice sample or face photo. You can say no and still use the rest of FLOQR.", "",
    "## Retention and destruction",
    "- Translate Share earbuds data stays on your phone for that conversation only, is sent to our AI processor to translate, and is deleted when the conversation ends. It is never saved on our servers.",
    "- Voice and likeness data is kept until you delete it, or within [N] days after you close your account, whichever comes first, and never longer than 3 years after your last use.", "",
    "## Sharing",
    "We never sell, lease or trade biometric data. We share it only with the processors that run the feature (Google for AI processing; [avatar provider] for likeness features), under contracts that require the same protection.", "",
    "## Your rights and contact",
    "Delete your data in My Privacy, or write to privacy" + String.fromCharCode(64) + "floqr.app."
  ]);

  const AI_BODY = doc([
    "# AI and Synthetic Voice Disclosure", "", DRAFT_LINE, "",
    "## You are talking to an AI",
    "BOT DEE is an AI assistant. It speaks with a voice cloned, with permission, from FLOQR's founder and appears as an AI avatar. It is not a person.", "",
    "## Translate",
    "Translate uses AI to transcribe and translate what people say. The voices you hear are AI-generated. Translations can be wrong; confirm anything important.", "",
    "## Labels",
    "Audio and video made by our AI are labelled as AI-generated, and marked in a machine-readable way where the technology allows (EU AI Act Article 50).", "",
    "## Who provides the AI",
    "Google Gemini (language and speech) and [avatar provider] (avatar). See our Subprocessor List.", "",
    "## Questions",
    "Write to " + SUPPORT_EMAIL + "."
  ]);

  const COOKIE_BODY = doc([
    "# Cookie Policy", "", DRAFT_LINE, "",
    "## What we use",
    "- **Strictly necessary:** sign-in, security (App Check), language and site look. Always on.",
    "- **Preferences:** remembered choices such as the language you hear in Translate. Stored in your browser.",
    "- **Analytics and advertising:** only with your consent in the EU, and with an opt-out in the UK and elsewhere.", "",
    "## Your choices",
    "Change your choices any time in My Privacy or the cookie banner. We treat a Global Privacy Control signal as an opt-out of sale or sharing.", "",
    "## More detail",
    "Our Privacy Policy lists each cookie and how long it lasts."
  ]);

  const REFUND_BODY = doc([
    "# Refund and Cancellation Policy", "", DRAFT_LINE, "",
    "## Venue bookings, passes and VIP reserV",
    "- The total price, including all mandatory fees, is shown before you pay.",
    "- Bookings for a specific date are leisure services, so the general 14-day right to withdraw in the EU and UK does not apply. The venue's cancellation rules shown before payment do.",
    "- If a venue cancels, you get a full refund to your original payment method.", "",
    "## Paid plans and features",
    "- You can cancel online at any time; access continues to the end of the paid period.",
    "- In the EU and UK you can withdraw within 14 days of buying, unless you asked us to start right away and agreed you would lose that right.", "",
    "## How refunds are paid",
    "Refunds go back through Stripe to the original payment method, usually within 5 to 10 business days.", "",
    "## Contact",
    SUPPORT_EMAIL + "."
  ]);

  const ACCESSIBILITY_BODY = doc([
    "# Accessibility Statement", "", DRAFT_LINE, "",
    "We want FLOQR to work for everyone. We aim to meet the Web Content Accessibility Guidelines (WCAG) 2.1 at level AA.", "",
    "## What we do",
    "- Keyboard and screen-reader support on booking, BOT DEE and Translate screens.",
    "- Captions for BOT DEE's spoken answers and text for every Translate turn.",
    "- Pages in 11 languages.", "",
    "## Known gaps",
    "[List any parts not yet accessible and when they will be fixed.] Last reviewed: [date].", "",
    "## Ask for help",
    "If something doesn't work for you, write to " + SUPPORT_EMAIL + " and we will help and fix it."
  ]);

  const DMCA_BODY = doc([
    "# Copyright and DMCA Policy", "", DRAFT_LINE, "",
    "We respect copyright and expect FLOQR users to do the same.", "",
    "## Reporting infringement",
    "Send a notice to our designated agent with: your contact details; the work you own; the link to the content; a statement that you believe in good faith the use is not authorised; a statement, under penalty of perjury, that your notice is accurate and you are the owner or authorised to act; and your signature.", "",
    "## Designated agent",
    "[Agent name], [address], [email]. Registered with the US Copyright Office: [registration number].", "",
    "## Counter-notice",
    "If your content was removed by mistake, you can send a counter-notice to the same agent.", "",
    "## Repeat infringers",
    "We close the accounts of people who infringe repeatedly."
  ]);

  const DPA_BODY = doc([
    "# Data Processing Addendum (venues)", "", DRAFT_LINE, "",
    "This addendum forms part of the Simple Services Agreement between FLOQR and the venue when FLOQR processes personal data for the venue (GDPR Article 28 and similar laws).", "",
    "## 1. Roles",
    "The venue is the controller and FLOQR is the processor for guest data the venue sends us (for example guest lists and table bookings).", "",
    "## 2. What FLOQR does",
    "- Processes the data only on the venue's documented instructions.",
    "- Keeps it confidential and protected with appropriate security.",
    "- Uses only the subprocessors on our Subprocessor List and gives notice before adding one.",
    "- Helps the venue answer data-subject requests and report breaches, and tells the venue of a breach without undue delay.",
    "- Deletes or returns the data when the services end, unless the law requires keeping it.", "",
    "## 3. Transfers",
    "Data leaves the EEA or UK only with Standard Contractual Clauses or another lawful transfer tool.", "",
    "## 4. Audits",
    "FLOQR provides the information needed to show it meets this addendum.", "",
    "**Venue:** ____________________ **Date:** __________"
  ]);

  const SUBPROCESSORS_BODY = doc([
    "# Subprocessor List", "", DRAFT_LINE, "",
    "These companies process personal data for FLOQR. We give notice before adding a new one.", "",
    "- **Google (Firebase, Google Cloud, Gemini):** accounts, database, functions, storage and AI. Location: United States (us-central1); EU processing for EU patrons is planned before public launch.",
    "- **Microsoft Azure (Static Web Apps):** website hosting once the move from GitHub Pages completes (pages only, no patron data). Location: global edge, East US 2.",
    "- **Stripe:** payments. Location: United States and EU.",
    "- **Twilio:** text-message sign-in codes. Location: United States.",
    "- **Meta (WhatsApp):** WhatsApp sign-in codes and messages you choose to send. Location: United States.",
    "- **SendGrid (Twilio):** email. Location: United States.",
    "- **[Avatar provider]:** BOT DEE avatar and voice. Location: [location].", "",
    "Last updated: [date]."
  ]);

  const LAUNCH_TEMPLATES = [
    {id: "terms-of-service", label: "Terms of Service (patrons)", doc: {slug: "terms-of-service", title: "Terms of Service", kind: "terms", summary: "The rules for using FLOQR: who can use it, your content, AI features, bookings, and ending your account.", body: TERMS_BODY}},
    {id: "acceptable-use", label: "Acceptable Use and Community Guidelines", doc: {slug: "acceptable-use", title: "Acceptable Use and Community Guidelines", kind: "policy", summary: "What isn't allowed in chats, rooms and ShoutOuts, how to report it, and the contact point for authorities.", body: AUP_BODY}},
    {id: "biometric-data-policy", label: "Biometric Data Policy", doc: {slug: "biometric-data-policy", title: "Biometric Data Policy", kind: "policy", summary: "How FLOQR collects, keeps and destroys voice samples and face photos, with consent first.", body: BIOMETRIC_BODY}},
    {id: "ai-disclosure", label: "AI and Synthetic Voice Disclosure", doc: {slug: "ai-disclosure", title: "AI and Synthetic Voice Disclosure", kind: "notice", summary: "BOT DEE is an AI with a cloned voice; Translate voices are AI-generated.", body: AI_BODY}},
    {id: "cookie-policy", label: "Cookie Policy", doc: {slug: "cookie-policy", title: "Cookie Policy", kind: "policy", summary: "The cookies and browser storage FLOQR uses and how to change your choices.", body: COOKIE_BODY}},
    {id: "refund-cancellation-policy", label: "Refund and Cancellation Policy", doc: {slug: "refund-cancellation-policy", title: "Refund and Cancellation Policy", kind: "policy", summary: "Refunds and cancellations for bookings, passes, VIP reserV and paid plans.", body: REFUND_BODY}},
    {id: "accessibility-statement", label: "Accessibility Statement", doc: {slug: "accessibility-statement", title: "Accessibility Statement", kind: "notice", summary: "FLOQR's accessibility goal (WCAG 2.1 AA), known gaps and how to get help.", body: ACCESSIBILITY_BODY}},
    {id: "copyright-dmca-policy", label: "Copyright and DMCA Policy", doc: {slug: "copyright-dmca-policy", title: "Copyright and DMCA Policy", kind: "policy", summary: "How to report copyright infringement and send a counter-notice.", body: DMCA_BODY}},
    {id: "data-processing-addendum", label: "Data Processing Addendum (venues)", doc: {slug: "data-processing-addendum", title: "Data Processing Addendum", kind: "contract", summary: "FLOQR's processor terms for guest data a venue sends us (GDPR Art. 28).", body: DPA_BODY}},
    {id: "subprocessor-list", label: "Subprocessor List", doc: {slug: "subprocessor-list", title: "Subprocessor List", kind: "notice", summary: "The companies that process personal data for FLOQR and where.", body: SUBPROCESSORS_BODY}}
  ];

  /** Every starter document the launch needs (the two original drafts plus the ten above). */
  const REQUIRED_SLUGS = ["data-retention-policy", "simple-services-agreement", ...LAUNCH_TEMPLATES.map(t => t.doc.slug)];

  /** Starter templates whose document doesn't exist in the register yet. */
  function missingTemplates(existingSlugs) {
    const have = new Set((existingSlugs || []).map(String));
    return TEMPLATES.filter(t => t.doc.slug && REQUIRED_SLUGS.includes(t.doc.slug) && !have.has(t.doc.slug)).map(t => ({...t.doc}));
  }

  // ---- Download all / upload all (owner request, 13 Dec 2026) ----
  const BUNDLE_FORMAT = "floqr-legal-bundle";
  const BUNDLE_MAX_DOCS = 200;
  const BUNDLE_FIELDS = ["slug", "title", "kind", "summary", "effectiveDate", "body"];

  /** One JSON file holding every document's working text (no uids, no reasons, no version history). */
  function exportBundle(docs, exportedAtIso) {
    return {
      format: BUNDLE_FORMAT,
      formatVersion: 1,
      exportedAt: String(exportedAtIso || ""),
      documents: (docs || []).map(d => {
        const row = {};
        BUNDLE_FIELDS.forEach(k => { row[k] = String(d?.[k] || ""); });
        row.status = STATUSES.includes(d?.status) ? d.status : "draft";
        row.publishedVersion = Number(d?.publishedVersion || 0);
        return row;
      }).sort((a, b) => a.slug.localeCompare(b.slug))
    };
  }

  /** Read an uploaded bundle. Returns {documents, errors}; only valid documents are returned. Upload never publishes. */
  function parseBundle(text) {
    let data;
    try { data = JSON.parse(String(text || "")); } catch (_) { return {documents: [], errors: ["The file is not valid JSON."]}; }
    if (!data || data.format !== BUNDLE_FORMAT || !Array.isArray(data.documents)) {
      return {documents: [], errors: ["This isn't a FLOQR legal documents file (Download all makes one)."]};
    }
    if (data.documents.length > BUNDLE_MAX_DOCS) return {documents: [], errors: [`The file has more than ${BUNDLE_MAX_DOCS} documents.`]};
    const errors = [];
    const seen = new Set();
    const documents = [];
    data.documents.forEach((raw, i) => {
      const d = {};
      BUNDLE_FIELDS.forEach(k => { d[k] = typeof raw?.[k] === "string" ? raw[k] : ""; });
      d.slug = d.slug.trim();
      d.title = d.title.trim();
      const problems = validateDraft(d);
      if (seen.has(d.slug)) problems.push("Duplicate link name in the file.");
      if (problems.length) { errors.push(`Document ${i + 1} (${d.slug || "no link name"}): ${problems.join(" ")}`); return; }
      seen.add(d.slug);
      documents.push(d);
    });
    return {documents, errors};
  }

  /** All published documents as one Markdown file, for the public "Download all" link. */
  function bundleToMarkdown(published, generatedAtIso) {
    const rows = (published || []).slice().sort((a, b) => String(a.title).localeCompare(String(b.title)));
    const parts = [`# FLOQR legal documents`, "", `Downloaded ${String(generatedAtIso || "").slice(0, 10)}. The English text governs.`, ""];
    rows.forEach(r => {
      parts.push("---", "", `<!-- ${String(r.slug || "")} · version ${Number(r.version || 0)}${r.effectiveDate ? " · effective " + r.effectiveDate : ""} -->`, "");
      const body = String(r.body || "").trim();
      parts.push(/^#\s/.test(body) ? body : `# ${String(r.title || "")}\n\n${body}`, "");
    });
    return parts.join("\n");
  }

  /* Same text as functions/ad-service-terms.js, which is used until this is published. */
  const AD_SERVICE_TERMS_BODY = `These terms apply when a venue, business or person ("you") uses the FLOQR advertising service ("the service"). By ticking the box and pressing Accept, you agree to them and to the price shown on that page. If you accept for a business, you confirm that you may do so.

The service is provided by Jadz Marketing & Ad Co LLC, trading as FloqMedia, 8 The Green, Ste B, Dover, DE 19901-3618, USA ("FLOQR").

## 1. The service
You can make ads for your venue or business. FLOQR shows approved ads in the FLOQR app, for example in Translate, ShoutOut and VIP reserV. Ads made with Make an ad run for 14 days each. With the ad form you can also buy a single ad or a monthly ad, and you can list a business or an ad surface in Si-nema; the form shows how long it runs. FLOQR does not promise a number of views, clicks, visits or sales.

## 2. Free and paid use
The service may be offered free of charge. FLOQR may start charging for it. If that happens, FLOQR sends you a message with a link to these terms and the price. You are never charged unless you accept the price and pay by card. Until you do, you cannot make new ads. Ads that were already approved run to their end.

## 3. Price and renewal
The price is shown before you accept. A single ad is paid once. A subscription is monthly or yearly, as offered, and renews automatically for the same period at the same price until you cancel. Taxes may be added where the law requires it. Stripe processes the payment; FLOQR does not see your card number.

## 4. Changing the price
A new price applies only to new subscriptions. Your price stays the same while your subscription runs without a break.

## 5. Cancelling
You can cancel at any time on the page where you accepted these terms. Your subscription then stays active until the end of the period you paid for and does not renew.

## 6. No refunds
Payments for advertising are not refunded. This applies to every form: subscriptions, single ads, monthly ads and Si-nema listings. It includes unused time, a subscription cancelled during a paid period, and ads or listings that FLOQR does not approve. If FLOQR does not approve a monthly ad or a Si-nema listing, its subscription is stopped so that you are not charged again. A charge made by mistake, such as a double charge, is corrected. This section does not limit any right to a refund that the law gives you and that cannot be waived.

## 7. Your ads
FLOQR reviews every ad and may refuse or remove one. You confirm that you have the rights to the text, names and pictures you use, and that your ad is true and legal. Ads must not be misleading, discriminatory, hateful or sexual, must not promote illegal goods or services, and must follow the rules on alcohol and age limits in the places where they are shown.

## 8. Ending the service
FLOQR may suspend or end your use if you break these terms, do not pay, or put other people at risk. If FLOQR stops the whole service, your subscription does not renew.

## 9. Responsibility
The service is provided as it is available. As far as the law allows, FLOQR is not responsible for lost profit or indirect loss, and its total responsibility to you is limited to what you paid for the service in the 12 months before the event. Nothing here limits responsibility that the law does not allow to be limited.

## 10. Your information
FLOQR keeps your acceptance (the version of these terms, the price and the time), your subscription details and, for a business without a FLOQR account, its name and contact email. The FLOQR Privacy Policy explains how long, why, and how to have it deleted.

## 11. Changes to these terms
A new version applies when you accept it. FLOQR keeps a record of the version you accepted.`;

  const TEMPLATES = [
    {
      id: "data-retention-policy",
      label: "Data Retention and Deletion Policy",
      doc: {
        slug: "data-retention-policy",
        title: "Data Retention and Deletion Policy",
        kind: "policy",
        summary: "How long FLOQR keeps each kind of record and how it is deleted (ISO 27001 / SOC 2 aligned).",
        body: RETENTION_POLICY_BODY
      }
    },
    {
      id: "simple-services-agreement",
      label: "Simple Services Agreement (venue)",
      doc: {
        slug: "simple-services-agreement",
        title: "Simple Services Agreement",
        kind: "contract",
        summary: "A short month-to-month services agreement between FLOQR and a venue.",
        body: SERVICES_AGREEMENT_BODY
      }
    },
    {
      id: "advertising-service-terms",
      label: "Advertising Service Terms and Conditions",
      doc: {
        slug: "advertising-service-terms",
        title: "FLOQR Advertising Service Terms and Conditions",
        kind: "terms",
        summary: "What a venue or business accepts, with the price, before it uses FLOQR advertising.",
        body: AD_SERVICE_TERMS_BODY
      }
    },
    ...LAUNCH_TEMPLATES,
    {
      id: "blank",
      label: "Blank document",
      doc: {slug: "", title: "", kind: "policy", summary: "", body: ""}
    }
  ];

  /** The document created automatically the first time the tab opens on an empty register. */
  const SEED_TEMPLATE_ID = "data-retention-policy";

  function template(id) {
    const row = TEMPLATES.find(item => item.id === id);
    return row ? {...row.doc} : null;
  }

  return {
    KINDS, STATUSES, LIMITS, TEMPLATES, SEED_TEMPLATE_ID, REQUIRED_SLUGS, BUNDLE_FORMAT, BUNDLE_MAX_DOCS,
    slugify, isValidSlug, versionId, validateDraft, validatePublish,
    hasUnpublishedChanges, renderBody, publicSnapshot, template, esc,
    missingTemplates, exportBundle, parseBundle, bundleToMarkdown
  };
});

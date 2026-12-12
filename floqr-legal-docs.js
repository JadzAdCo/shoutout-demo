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
    KINDS, STATUSES, LIMITS, TEMPLATES, SEED_TEMPLATE_ID,
    slugify, isValidSlug, versionId, validateDraft, validatePublish,
    hasUnpublishedChanges, renderBody, publicSnapshot, template, esc
  };
});

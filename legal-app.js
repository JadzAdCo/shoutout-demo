/* Public viewer for published FLOQR legal documents: legal.html?doc=<link name>, or the list when no doc is given.
   Reads legalPublished/{slug} only (live text; drafts and version history are Master Admin only).
   Rendering is escaped by FLOQRLegalDocs.renderBody (no HTML from the document is ever trusted). */
(function (root) {
  "use strict";
  const L = root.FLOQRLegalDocs;
  const byId = id => document.getElementById(id);

  function app() {
    if (!root.firebase.apps.length) root.firebase.initializeApp(root.firebaseConfig);
    return root.firebase.app();
  }

  function notAvailable() {
    byId("legalTitle").textContent = "Document not available";
    byId("legalBody").innerHTML = `<p>This document is not published right now. <a href="./legal.html">See all published documents</a>.</p>`;
  }

  async function showDoc(slug) {
    const snap = await app().firestore().collection("legalPublished").doc(slug).get();
    if (!snap.exists) { notAvailable(); return; }
    const doc = snap.data();
    document.title = `${doc.title} | FLOQR`;
    byId("legalTitle").textContent = doc.title;
    byId("legalMeta").textContent = `Version ${doc.version}${doc.effectiveDate ? ` · Effective ${doc.effectiveDate}` : ""}`;
    byId("legalSummary").textContent = doc.summary || "";
    // The body's own leading "# Title" would repeat the page title; drop it.
    const body = String(doc.body || "").replace(/^\s*#\s+[^\n]*\n/, "");
    byId("legalBody").innerHTML = L.renderBody(body);
  }

  async function showList() {
    const snap = await app().firestore().collection("legalPublished").get();
    byId("legalTitle").textContent = "Legal documents";
    if (snap.empty) { byId("legalBody").innerHTML = "<p>No documents are published yet.</p>"; return; }
    const rows = snap.docs.map(d => d.data()).sort((a, b) => String(a.title).localeCompare(String(b.title)));
    byId("legalBody").innerHTML = `<nav class="legal-list">${rows.map(r =>
      `<a href="./legal.html?doc=${encodeURIComponent(r.slug)}">${L.esc(r.title)}</a>`).join("")}</nav>`;
  }

  async function start() {
    const slug = new URLSearchParams(location.search).get("doc") || "";
    try {
      if (slug && L.isValidSlug(slug)) await showDoc(slug);
      else if (slug) notAvailable();
      else await showList();
    } catch (error) {
      console.warn("legal document load failed", error?.message || error);
      notAvailable();
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})(window);

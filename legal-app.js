/* Public viewer for published FLOQR legal documents: legal.html?doc=<link name>, or the list when no doc is given.
   Reads legalPublished/{slug} only (live text; drafts and version history are Master Admin only).
   Rendering is escaped by FLOQRLegalDocs.renderBody (no HTML from the document is ever trusted). */
(function (root) {
  "use strict";
  const L = root.FLOQRLegalDocs;
  const byId = id => document.getElementById(id);
  // s3.4.038: page lines follow the site language (the document text itself is the English version that governs).
  const T = (key, en, vars) => {
    const dict = vars || {};
    try {
      const out = root.FLOQRI18n?.t?.(key, dict);
      if (out && out !== key) return out;
    } catch (_) {}
    return String(en).replace(/\{(\w+)\}/g, (m, name) => (Object.prototype.hasOwnProperty.call(dict, name) ? String(dict[name]) : m));
  };
  const esc = s => String(s).replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"})[c]);
  // The h1 carries data-i18n="pg.legal.title" for first paint; drop it once the script names the page,
  // so a later language switch cannot put "Legal" back over the document title.
  const setTitle = text => { const h = byId("legalTitle"); h.removeAttribute("data-i18n"); h.textContent = text; };
  const lang = () => String(root.FLOQRI18n?.getLanguage?.() || document.documentElement.lang || "en").slice(0, 2).toLowerCase();

  function app() {
    if (!root.firebase.apps.length) root.firebase.initializeApp(root.firebaseConfig);
    return root.firebase.app();
  }

  function notAvailable() {
    setTitle(T("pg.legal.notAvailable", "Document not available"));
    byId("legalBody").innerHTML = `<p>${esc(T("pg.legal.notPublished", "This document is not published right now."))} <a href="./legal.html">${esc(T("pg.legal.seeAll", "See all published documents"))}</a>.</p>`;
  }

  async function showDoc(slug) {
    const snap = await app().firestore().collection("legalPublished").doc(slug).get();
    if (!snap.exists) { notAvailable(); return; }
    const doc = snap.data();
    document.title = `${doc.title} | FLOQR`;
    setTitle(doc.title);
    const meta = [T("pg.legal.version", "Version {version}", {version: doc.version})];
    if (doc.effectiveDate) meta.push(T("pg.legal.effective", "Effective {date}", {date: doc.effectiveDate}));
    if (lang() !== "en") meta.push(T("pg.legal.englishGoverns", "Legal documents are shown in English, the version that governs."));
    byId("legalMeta").textContent = meta.join(" · ");
    byId("legalSummary").textContent = doc.summary || "";
    // The body's own leading "# Title" would repeat the page title; drop it.
    const body = String(doc.body || "").replace(/^\s*#\s+[^\n]*\n/, "");
    byId("legalBody").innerHTML = L.renderBody(body);
  }

  async function showList() {
    const snap = await app().firestore().collection("legalPublished").get();
    setTitle(T("pg.legal.listTitle", "Legal documents"));
    if (snap.empty) { byId("legalBody").innerHTML = `<p>${esc(T("pg.legal.noneYet", "No documents are published yet."))}</p>`; return; }
    const rows = snap.docs.map(d => d.data()).sort((a, b) => String(a.title).localeCompare(String(b.title)));
    byId("legalBody").innerHTML = `<nav class="legal-list">${rows.map(r =>
      `<a href="./legal.html?doc=${encodeURIComponent(r.slug)}">${L.esc(r.title)}</a>`).join("")}</nav>`
      + `<p class="legal-download"><button type="button" id="legalDownloadAll" class="buttonlike">${esc(T("pg.legal.downloadAll", "Download all documents"))}</button></p>`;
    // One Markdown file with every published document (owner request, 13 Dec 2026). Built in the browser from the
    // public copies already loaded; nothing is sent anywhere.
    byId("legalDownloadAll").addEventListener("click", () => {
      const stamp = new Date().toISOString();
      const url = URL.createObjectURL(new Blob([L.bundleToMarkdown(rows, stamp)], {type: "text/markdown"}));
      const a = document.createElement("a");
      a.href = url;
      a.download = "floqr-legal-documents-" + stamp.slice(0, 10) + ".md";
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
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

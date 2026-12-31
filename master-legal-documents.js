/* Master Admin → Legal Documents: create, edit, publish and archive policies and contracts.
   Core rules (slug, validation, safe rendering, templates): floqr-legal-docs.js.
   Storage + compliance reasoning: docs/adr/0003-legal-documents.md.
   Publish and Archive ask for a reason in FLOQRReasonPrompt (reason-prompt-on-save.mdc). */
(function (root) {
  "use strict";

  const PANEL_ID = "legalDocuments";
  const COL = "legalDocuments";
  const PUBLIC_COL = "legalPublished";
  let bound = false;
  let docs = [];
  let current = null; // the doc loaded in the editor (as stored), or null for a new one
  let busy = false;

  const L = () => root.FLOQRLegalDocs;
  const byId = id => document.getElementById(id);
  const db = () => root.firebase.firestore();
  const uid = () => root.firebase.auth().currentUser?.uid || "";
  const ts = () => root.firebase.firestore.FieldValue.serverTimestamp();

  function setStatus(message, isError) {
    const el = byId("legalDocStatus");
    if (!el) return;
    el.textContent = message || "";
    el.classList.toggle("is-error", Boolean(isError));
  }

  function errorText(error) {
    const code = String(error?.code || "");
    if (code.includes("permission-denied")) return "Permission denied. Sign in as Master Admin.";
    return error?.message || String(error);
  }

  function fmt(value) {
    const d = value?.toDate ? value.toDate() : (value ? new Date(value) : null);
    return d && !Number.isNaN(d.getTime()) ? d.toLocaleString() : "—";
  }

  function liveUrl(slug) {
    return new URL(`./legal.html?doc=${encodeURIComponent(slug)}`, window.FLOQR_PUBLIC_BASE || location.href).toString();
  }

  function readForm() {
    return {
      slug: String(byId("legalDocSlug")?.value || "").trim(),
      title: String(byId("legalDocTitle")?.value || "").trim(),
      kind: String(byId("legalDocKind")?.value || "policy"),
      summary: String(byId("legalDocSummary")?.value || "").trim(),
      effectiveDate: String(byId("legalDocEffective")?.value || "").trim(),
      body: String(byId("legalDocBody")?.value || "")
    };
  }

  function formIsDirty() {
    if (byId("legalDocEditor")?.classList.contains("hidden")) return false;
    const form = readForm();
    if (!current) return Boolean(form.title || form.body.trim());
    return ["title", "kind", "summary", "effectiveDate", "body"].some(key => String(form[key] || "") !== String(current[key] || ""));
  }

  function fillForm(doc, isNew) {
    const d = doc || {};
    byId("legalDocSlug").value = d.slug || "";
    byId("legalDocSlug").disabled = !isNew;
    byId("legalDocTitle").value = d.title || "";
    byId("legalDocKind").value = L().KINDS.includes(d.kind) ? d.kind : "policy";
    byId("legalDocSummary").value = d.summary || "";
    byId("legalDocEffective").value = d.effectiveDate || "";
    byId("legalDocBody").value = d.body || "";
    byId("legalDocEditor").classList.remove("hidden");
    renderPreview();
    renderEditorMeta();
  }

  function renderPreview() {
    const host = byId("legalDocPreview");
    if (host) host.innerHTML = L().renderBody(byId("legalDocBody")?.value || "");
  }

  function stateLabel(doc) {
    if (!doc) return "New (not saved)";
    if (doc.status === "archived") return "Archived (not live)";
    if (doc.status !== "published") return "Draft (not live)";
    return L().hasUnpublishedChanges(doc, doc.live) ? `Live v${doc.publishedVersion} · edits not published yet` : `Live v${doc.publishedVersion}`;
  }

  function renderEditorMeta() {
    const meta = byId("legalDocMeta");
    if (!meta) return;
    const parts = [`<strong>${L().esc(stateLabel(current))}</strong>`];
    if (current?.status === "published") {
      const url = liveUrl(current.slug);
      parts.push(`Public link: <a href="${L().esc(url)}" target="_blank" rel="noopener">${L().esc(url)}</a>`);
    }
    if (current?.updatedAt) parts.push(`Draft saved ${L().esc(fmt(current.updatedAt))}`);
    meta.innerHTML = parts.join(" · ");
    byId("legalDocPublishBtn").disabled = busy;
    byId("legalDocArchiveBtn").disabled = busy || !current || current.status !== "published";
    byId("legalDocSaveBtn").disabled = busy;
  }

  function renderList() {
    const host = byId("legalDocList");
    if (!host) return;
    if (!docs.length) {
      host.innerHTML = `<p class="sub small">No documents yet.</p>`;
      return;
    }
    const rows = docs.map(doc => `
      <tr>
        <td><button type="button" class="linklike" data-legal-open="${L().esc(doc.slug)}">${L().esc(doc.title || doc.slug)}</button></td>
        <td>${L().esc(doc.kind || "")}</td>
        <td>${L().esc(stateLabel(doc))}</td>
        <td>${L().esc(doc.effectiveDate || "—")}</td>
        <td>${L().esc(fmt(doc.updatedAt))}</td>
      </tr>`).join("");
    host.innerHTML = `<table class="data-table legal-doc-table"><thead><tr><th>Title</th><th>Type</th><th>State</th><th>Effective</th><th>Last saved</th></tr></thead><tbody>${rows}</tbody></table>`;
  }

  async function loadLive(slug) {
    try {
      const snap = await db().collection(PUBLIC_COL).doc(slug).get();
      return snap.exists ? snap.data() : null;
    } catch (_) {
      return null;
    }
  }

  async function seedIfEmpty() {
    const seed = L().template(L().SEED_TEMPLATE_ID);
    const ref = db().collection(COL).doc(seed.slug);
    await db().runTransaction(async tx => {
      const snap = await tx.get(ref);
      if (snap.exists) return;
      tx.set(ref, {...seed, effectiveDate: "", status: "draft", publishedVersion: 0, createdAt: ts(), createdBy: uid(), updatedAt: ts(), updatedBy: uid()});
    });
  }

  async function refresh(openSlug) {
    setStatus("Loading…");
    try {
      let snap = await db().collection(COL).get();
      if (snap.empty) {
        await seedIfEmpty();
        snap = await db().collection(COL).get();
      }
      docs = await Promise.all(snap.docs.map(async d => {
        const row = {...d.data(), slug: d.id};
        if (row.status === "published") row.live = await loadLive(d.id);
        return row;
      }));
      docs.sort((a, b) => String(a.title || a.slug).localeCompare(String(b.title || b.slug)));
      renderList();
      const target = openSlug || current?.slug;
      if (target) {
        const found = docs.find(d => d.slug === target);
        // Never overwrite edits that weren't saved: re-fill only after a save/publish (openSlug) or when the form is clean.
        if (found && (openSlug || !formIsDirty())) { current = found; fillForm(found, false); }
        else if (found) { current = {...found}; renderEditorMeta(); }
      }
      setStatus(`${docs.length} document${docs.length === 1 ? "" : "s"}.`);
    } catch (error) {
      setStatus(errorText(error), true);
    }
  }

  function openDoc(slug) {
    const found = docs.find(d => d.slug === slug);
    if (!found) return;
    current = found;
    fillForm(found, false);
    loadHistory(slug);
    setStatus(`Editing “${found.title || slug}”.`);
  }

  function newFromTemplate() {
    const id = String(byId("legalDocTemplate")?.value || "blank");
    const doc = L().template(id) || L().template("blank");
    if (doc.slug && docs.some(d => d.slug === doc.slug)) {
      doc.slug = `${doc.slug}-${new Date().toISOString().slice(0, 10)}`;
    }
    current = null;
    delete byId("legalDocSlug").dataset.touched;
    fillForm(doc, true);
    byId("legalDocHistory").innerHTML = "";
    setStatus("New document. Edit it, then Save draft.");
  }

  async function saveDraft() {
    const form = readForm();
    if (!form.slug && form.title) {
      form.slug = L().slugify(form.title);
      byId("legalDocSlug").value = form.slug;
    }
    const errors = L().validateDraft(form);
    if (errors.length) { setStatus(errors.join(" "), true); return null; }
    const isNew = !current;
    if (isNew && docs.some(d => d.slug === form.slug)) {
      setStatus(`A document with the link name “${form.slug}” already exists. Pick another link name.`, true);
      return null;
    }
    busy = true; renderEditorMeta();
    try {
      const ref = db().collection(COL).doc(form.slug);
      const payload = {...form, updatedAt: ts(), updatedBy: uid()};
      if (isNew) {
        await db().runTransaction(async tx => {
          const snap = await tx.get(ref);
          if (snap.exists) throw new Error(`A document with the link name “${form.slug}” already exists.`);
          tx.set(ref, {...payload, status: "draft", publishedVersion: 0, createdAt: ts(), createdBy: uid()});
        });
      } else {
        await ref.set(payload, {merge: true});
      }
      setStatus("Draft saved. Nothing changed on the live page until you Publish.");
      await refresh(form.slug);
      return form;
    } catch (error) {
      setStatus(errorText(error), true);
      return null;
    } finally {
      busy = false; renderEditorMeta();
    }
  }

  async function sha256Hex(text) {
    try {
      const bytes = new TextEncoder().encode(text);
      const hash = await root.crypto.subtle.digest("SHA-256", bytes);
      return Array.from(new Uint8Array(hash)).map(b => b.toString(16).padStart(2, "0")).join("");
    } catch (_) {
      return "";
    }
  }

  async function publish() {
    const form = readForm();
    const errors = L().validatePublish(form);
    if (errors.length) { setStatus(errors.join(" "), true); return; }
    if (current?.status === "published" && !L().hasUnpublishedChanges(form, current.live)) {
      setStatus("Nothing changed since the live version.");
      return;
    }
    if (!root.FLOQRReasonPrompt) { setStatus("The reason prompt did not load. Reload the page and try again.", true); return; }
    const nextNo = Number(current?.publishedVersion || 0) + 1;
    const reason = await root.FLOQRReasonPrompt.ask({summary: `Publish “${form.title}” as version ${nextNo}`, minLength: L().LIMITS.reasonMin});
    if (reason === null) { setStatus("Cancelled — nothing was published."); return; }
    const saved = await saveDraft();
    if (!saved) return;
    busy = true; renderEditorMeta();
    try {
      const sha256 = await sha256Hex(saved.body);
      if (!/^[0-9a-f]{64}$/.test(sha256)) throw new Error("This browser can't compute the version fingerprint (SHA-256). Open Master Admin over https and try again.");
      const ref = db().collection(COL).doc(saved.slug);
      const publicRef = db().collection(PUBLIC_COL).doc(saved.slug);
      let version = 0;
      await db().runTransaction(async tx => {
        const snap = await tx.get(ref);
        const stored = snap.data() || {};
        if (String(stored.body || "") !== saved.body || String(stored.title || "") !== saved.title) {
          throw new Error("Someone else saved this document while you were publishing. Refresh, check the text, and publish again.");
        }
        version = Number(stored.publishedVersion || 0) + 1;
        const versionRef = ref.collection("versions").doc(L().versionId(version));
        tx.set(versionRef, {
          version, slug: saved.slug, title: saved.title, kind: saved.kind, summary: saved.summary,
          body: saved.body, effectiveDate: saved.effectiveDate, sha256,
          reason: reason.slice(0, L().LIMITS.reasonMax), publishedBy: uid(), publishedAt: ts()
        });
        tx.set(ref, {status: "published", publishedVersion: version, publishedAt: ts(), publishedBy: uid()}, {merge: true});
        tx.set(publicRef, {...L().publicSnapshot(saved, version, new Date().toISOString()), publishedAt: ts()});
      });
      setStatus(`Published version ${version}. It is live at ${liveUrl(saved.slug)}`);
      await refresh(saved.slug);
      loadHistory(saved.slug);
    } catch (error) {
      setStatus(errorText(error), true);
    } finally {
      busy = false; renderEditorMeta();
    }
  }

  async function archive() {
    if (!current || current.status !== "published") return;
    if (!root.FLOQRReasonPrompt) { setStatus("The reason prompt did not load. Reload the page and try again.", true); return; }
    const reason = await root.FLOQRReasonPrompt.ask({summary: `Take “${current.title}” offline (archive)`, minLength: L().LIMITS.reasonMin});
    if (reason === null) { setStatus("Cancelled — the document is still live."); return; }
    busy = true; renderEditorMeta();
    try {
      const batch = db().batch();
      batch.set(db().collection(COL).doc(current.slug), {status: "archived", archivedAt: ts(), archivedBy: uid(), archiveReason: reason.slice(0, L().LIMITS.reasonMax)}, {merge: true});
      batch.delete(db().collection(PUBLIC_COL).doc(current.slug));
      await batch.commit();
      setStatus("Archived. The public link now shows “not available”. Past versions are kept.");
      await refresh(current.slug);
    } catch (error) {
      setStatus(errorText(error), true);
    } finally {
      busy = false; renderEditorMeta();
    }
  }

  async function loadHistory(slug) {
    const host = byId("legalDocHistory");
    if (!host) return;
    host.innerHTML = `<p class="sub small">Loading versions…</p>`;
    try {
      const snap = await db().collection(COL).doc(slug).collection("versions").orderBy("version", "desc").limit(50).get();
      if (snap.empty) { host.innerHTML = `<p class="sub small">Not published yet.</p>`; return; }
      host.innerHTML = `<table class="data-table"><thead><tr><th>Version</th><th>Effective</th><th>Published</th><th>Reason</th><th>SHA-256</th></tr></thead><tbody>${
        snap.docs.map(d => {
          const v = d.data();
          return `<tr><td>v${L().esc(v.version)}</td><td>${L().esc(v.effectiveDate || "—")}</td><td>${L().esc(fmt(v.publishedAt))}</td><td>${L().esc(v.reason || "")}</td><td><code title="${L().esc(v.sha256 || "")}">${L().esc(String(v.sha256 || "").slice(0, 12))}</code></td></tr>`;
        }).join("")
      }</tbody></table>`;
    } catch (error) {
      host.innerHTML = `<p class="status is-error">${L().esc(errorText(error))}</p>`;
    }
  }

  /** Create a draft of every launch starter document that isn't in the register yet (owner request, 13 Dec 2026). */
  async function addMissingStarters() {
    const missing = L().missingTemplates(docs.map(d => d.slug));
    if (!missing.length) { setStatus("Every starter document is already in the register."); return; }
    busy = true; renderEditorMeta();
    let made = 0;
    try {
      for (const tpl of missing) {
        const ref = db().collection(COL).doc(tpl.slug);
        const created = await db().runTransaction(async tx => {
          const snap = await tx.get(ref);
          if (snap.exists) return false;
          tx.set(ref, {...tpl, effectiveDate: "", status: "draft", publishedVersion: 0, createdAt: ts(), createdBy: uid(), updatedAt: ts(), updatedBy: uid()});
          return true;
        });
        if (created) made += 1;
      }
      await refresh();
      setStatus(`Added ${made} starter draft${made === 1 ? "" : "s"}. Fill in the [bracketed] details and have counsel review before you publish.`);
    } catch (error) {
      setStatus(errorText(error), true);
    } finally {
      busy = false; renderEditorMeta();
    }
  }

  function saveFile(name, text, type) {
    const url = URL.createObjectURL(new Blob([text], {type}));
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  /** One JSON file with every document's working text (no uids, reasons or version history). */
  function downloadAll() {
    if (!docs.length) { setStatus("No documents to download yet."); return; }
    const stamp = new Date().toISOString();
    const bundle = L().exportBundle(docs, stamp);
    saveFile(`floqr-legal-documents-${stamp.slice(0, 10)}.json`, JSON.stringify(bundle, null, 2), "application/json");
    setStatus(`Downloaded ${bundle.documents.length} document${bundle.documents.length === 1 ? "" : "s"}.`);
  }

  /**
   * Read a Download-all file back. New link names become drafts; existing documents get the uploaded text as
   * unpublished edits. Publishing still needs Publish (reason + version record), so upload can't change the live site.
   */
  async function uploadAll(file) {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) { setStatus("That file is larger than 5 MB.", true); return; }
    const {documents, errors} = L().parseBundle(await file.text());
    if (!documents.length) { setStatus(errors.join(" ") || "No documents in that file.", true); return; }
    const existing = new Set(docs.map(d => d.slug));
    const fresh = documents.filter(d => !existing.has(d.slug)).length;
    const changed = documents.length - fresh;
    const ok = root.confirm(`Upload ${documents.length} document${documents.length === 1 ? "" : "s"}: ${fresh} new draft${fresh === 1 ? "" : "s"}, ${changed} existing document${changed === 1 ? "" : "s"} updated as unpublished edits.${errors.length ? ` ${errors.length} skipped.` : ""} Nothing is published.`);
    if (!ok) { setStatus("Upload cancelled. Nothing changed."); return; }
    busy = true; renderEditorMeta();
    try {
      for (const d of documents) {
        const ref = db().collection(COL).doc(d.slug);
        await db().runTransaction(async tx => {
          const snap = await tx.get(ref);
          if (snap.exists) {
            const status = snap.data()?.status || "draft";
            tx.set(ref, {...d, status, updatedAt: ts(), updatedBy: uid()}, {merge: true});
          } else {
            tx.set(ref, {...d, status: "draft", publishedVersion: 0, createdAt: ts(), createdBy: uid(), updatedAt: ts(), updatedBy: uid()});
          }
        });
      }
      await refresh();
      setStatus(`Uploaded ${documents.length} document${documents.length === 1 ? "" : "s"}.${errors.length ? " Skipped: " + errors.join(" ") : ""} Publish each one when it's ready.`, Boolean(errors.length));
    } catch (error) {
      setStatus(errorText(error), true);
    } finally {
      busy = false; renderEditorMeta();
    }
  }

  function bindOnce() {
    if (bound) return;
    bound = true;
    const select = byId("legalDocTemplate");
    if (select) select.innerHTML = L().TEMPLATES.map(t => `<option value="${L().esc(t.id)}">${L().esc(t.label)}</option>`).join("");
    const kind = byId("legalDocKind");
    if (kind) kind.innerHTML = L().KINDS.map(k => `<option value="${k}">${k[0].toUpperCase()}${k.slice(1)}</option>`).join("");
    byId("legalDocNewBtn")?.addEventListener("click", newFromTemplate);
    byId("legalDocRefreshBtn")?.addEventListener("click", () => refresh());
    byId("legalDocAddMissingBtn")?.addEventListener("click", () => addMissingStarters());
    byId("legalDocDownloadAllBtn")?.addEventListener("click", downloadAll);
    byId("legalDocUploadBtn")?.addEventListener("click", () => byId("legalDocUploadFile")?.click());
    byId("legalDocUploadFile")?.addEventListener("change", event => {
      const file = event.target.files?.[0];
      event.target.value = "";
      uploadAll(file);
    });
    byId("legalDocSaveBtn")?.addEventListener("click", () => saveDraft());
    byId("legalDocPublishBtn")?.addEventListener("click", () => publish());
    byId("legalDocArchiveBtn")?.addEventListener("click", () => archive());
    byId("legalDocBody")?.addEventListener("input", renderPreview);
    byId("legalDocTitle")?.addEventListener("input", () => {
      if (!current && !byId("legalDocSlug").dataset.touched) byId("legalDocSlug").value = L().slugify(byId("legalDocTitle").value);
    });
    byId("legalDocSlug")?.addEventListener("input", event => { event.target.dataset.touched = "1"; });
    byId("legalDocList")?.addEventListener("click", event => {
      const button = event.target.closest("button[data-legal-open]");
      if (button) openDoc(button.dataset.legalOpen);
    });
  }

  function mount() {
    if (!L() || !root.firebase?.firestore) return;
    bindOnce();
    refresh();
  }

  root.FLOQRMasterLegalDocuments = {mount, refresh, PANEL_ID};
})(window);

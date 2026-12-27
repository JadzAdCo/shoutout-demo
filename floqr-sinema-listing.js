/* Si-nema ad network listings — My Profile → Ad Campaigns.
 * Businesses and ad-surface owners list paid stencils for Si-nema movies.
 * Strict stepper: one step at a time, in order. The server (sinemaListingSave) refuses a skipped
 * step or a missing mandatory field; this screen only mirrors those rules and shows the errors.
 * ADR: docs/adr/0004-sinema-ad-network-listings.md · Guide: docs/SINEMA-AD-NETWORK.md
 */
(function (root) {
  "use strict";

  const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
  const MAX_VIDEO_BYTES = 60 * 1024 * 1024;
  const IMAGE_TYPES = /^image\/(jpeg|png|gif|webp)$/i;
  const VIDEO_TYPES = /^video\/(mp4|quicktime|3gpp)$/i;

  function T(key, fallback, vars = {}) {
    let text = root.FLOQRI18n?.t?.(key, vars);
    if (!text || text === key) {
      text = String(fallback || key);
      Object.keys(vars).forEach(name => { text = text.replace(new RegExp(`\\{${name}\\}`, "g"), String(vars[name])); });
    }
    return text;
  }

  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, ch => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;"}[ch]));
  }

  async function call(name, data = {}) {
    const result = await root.firebase.app().functions("us-central1").httpsCallable(name)(data);
    return result?.data || {};
  }

  function errorText(error) {
    return String(error?.message || error || "Request failed.").replace(/^.*?:\s(?=[A-Z])/, "");
  }

  function money(cents) {
    return `$${(Number(cents || 0) / 100).toFixed(2)}`;
  }

  function splitList(value) {
    return String(value || "").split(/[,;|]+/).map(x => x.trim()).filter(Boolean);
  }

  const STEP_LABELS = {
    identity: ["sinemalist.step.identity", "Business"],
    stencil: ["sinemalist.step.stencil", "Stencil"],
    creative: ["sinemalist.step.creative", "Creative"],
    rules: ["sinemalist.step.rules", "Scene rules"],
    licences: ["sinemalist.step.licences", "Licences"],
    pricing: ["sinemalist.step.pricing", "Pricing"],
    checkout: ["sinemalist.step.checkout", "Review and pay"]
  };
  const STATUS_LABELS = {
    draft: "Draft",
    awaiting_payment: "Awaiting payment",
    pending_approval: "In FloqMedia review",
    active: "Live",
    rejected: "Not approved",
    cancelled: "Cancelled",
    expired: "Ended"
  };
  const ERROR_LABELS = {
    required: "Required.",
    too_short: "Too short.",
    too_many: "Too many choices.",
    invalid: "Not valid.",
    invalid_url: "Use an https:// link.",
    invalid_option: "Choose from the list.",
    invalid_count: "Choose 5, 10 or 25.",
    not_owned: "You do not own this stencil.",
    not_allowed: "You cannot post as this identity.",
    upload_not_verified: "The upload could not be checked. Upload it again.",
    out_of_range: "Enter $100 to $50,000.",
    location_needs_capture: "A location placement needs a captured location stencil."
  };
  const PLACEMENT_LABELS = {background: "In the background", location: "As the scene location", prop: "As a prop in the scene"};
  const SURFACE_LABELS = {
    arena_led_wall: "Arena LED wall",
    led_truck: "LED ad truck",
    coffee_trailer: "Coffee or food trailer with LED screen",
    shoutout_display: "ShoutOut display",
    digital_billboard: "Digital billboard",
    window_ad: "WindowAds shopfront",
    delivery_car_led: "Delivery car with LED panel",
    led_poster: "LED digital poster"
  };
  const APPEARANCE_LABELS = {hero_pullup: "pulls up beside the hero", pass_by: "passes by"};
  const CATEGORY_LABELS = {
    automotive: "Automotive", beauty: "Beauty", coffee: "Coffee", dining: "Dining", entertainment: "Entertainment",
    fashion: "Fashion", fitness: "Fitness", health_wellness: "Health and wellness", home: "Home", music: "Music",
    nightlife: "Nightlife", office: "Office", retail: "Retail", sports: "Sports", street: "Street", travel: "Travel"
  };
  const EXCLUSION_LABELS = {
    violence: "Violence", drugs: "Drugs", alcohol: "Alcohol", strong_language: "Strong language", sexual_content: "Sexual content",
    gambling: "Gambling", horror: "Horror", crime: "Crime", politics: "Politics"
  };

  const stepLabel = step => T(...(STEP_LABELS[step] || [step, step]));
  const statusLabel = status => T(`sinemalist.status.${status}`, STATUS_LABELS[status] || status);
  const placementLabel = key => T(`sinemalist.place.${key}`, PLACEMENT_LABELS[key] || key);
  const surfaceLabel = key => T(`sinemalist.surface.${key}`, SURFACE_LABELS[key] || key);
  const categoryLabel = key => T(`sinemalist.cat.${key}`, CATEGORY_LABELS[key] || key);
  const exclusionLabel = key => T(`sinemalist.excl.${key}`, EXCLUSION_LABELS[key] || key);
  const errorLabel = code => T(`sinemalist.err.${code}`, ERROR_LABELS[code] || ERROR_LABELS.invalid);
  function priceKeyLabel(key) {
    const [kind, appearance] = String(key).split(".");
    if (PLACEMENT_LABELS[kind]) return placementLabel(kind);
    const base = surfaceLabel(kind);
    return appearance ? `${base} (${T(`sinemalist.appear.${appearance}`, APPEARANCE_LABELS[appearance] || appearance)})` : base;
  }

  async function checkUpload(file, {imageOnly = false} = {}) {
    if (!file) throw new Error(errorLabel("required"));
    const type = String(file.type || "").toLowerCase();
    if (IMAGE_TYPES.test(type)) {
      if (file.size > MAX_IMAGE_BYTES) throw new Error(T("ads.c.imageTooBig", "Images must be 8 MB or smaller."));
      return type;
    }
    if (!imageOnly && VIDEO_TYPES.test(type)) {
      if (file.size > MAX_VIDEO_BYTES) throw new Error(T("ads.c.videoTooBig", "Videos must be 60 MB or smaller."));
      return type;
    }
    throw new Error(T("ads.c.mediaType", "Use a JPEG, PNG, GIF or WebP image, or an MP4 / MOV video."));
  }

  async function upload(file, uid, type) {
    const safe = String(file.name || "creative").replace(/[^\w.-]+/g, "_").slice(-60);
    const path = `adMedia/${uid}/${Date.now()}-sinema-${safe}`;
    await root.firebase.storage().ref().child(path).put(file, {contentType: type});
    return path;
  }

  function checkboxes(name, keys, labeler, chosen = []) {
    return `<div class="sinema-list-checks" data-field="${esc(name)}">${keys.map(key => `
      <label class="check-row"><input type="checkbox" name="${esc(name)}" value="${esc(key)}"${chosen.includes(key) ? " checked" : ""}/> ${esc(labeler(key))}</label>`).join("")}</div>`;
  }

  function field(name, label, inner, hint = "") {
    return `<div class="sinema-list-field" data-field-wrap="${esc(name)}">
      <label>${esc(label)}${inner}</label>${hint ? `<small>${esc(hint)}</small>` : ""}
      <small class="sinema-list-error" data-error-for="${esc(name)}" role="alert"></small></div>`;
  }

  function createListingManager(host, options = {}) {
    if (!host) return null;
    const state = {catalog: null, identities: [], stencilTags: [], listings: [], current: null, view: "list", step: null, busy: false};

    function user() {
      return root.firebase?.auth?.().currentUser || null;
    }

    function setStatus(message, tone = "") {
      const el = host.querySelector("[data-sl-status]");
      if (el) { el.textContent = message || ""; el.dataset.tone = tone; }
    }

    function showErrors(errors = []) {
      host.querySelectorAll("[data-error-for]").forEach(el => { el.textContent = ""; });
      host.querySelectorAll("[data-field-wrap]").forEach(el => el.classList.remove("has-error"));
      let first = null;
      errors.forEach(e => {
        const slot = host.querySelector(`[data-error-for="${CSS.escape(e.field)}"]`);
        if (!slot) return;
        slot.textContent = errorLabel(e.code);
        slot.closest("[data-field-wrap]")?.classList.add("has-error");
        first = first || slot.closest("[data-field-wrap]");
      });
      first?.scrollIntoView?.({block: "center", behavior: "smooth"});
      if (errors.length) setStatus(T("sinemalist.fixMarked", "Fix the marked fields to continue."), "error");
    }

    function stepper(listing, active) {
      const steps = [...(listing.steps || []), "checkout"];
      const done = listing.completedSteps || [];
      const reachable = step => step === "checkout" ? !!listing.readyForCheckout : (done.includes(step) || step === listing.workflowStep);
      return `<ol class="sinema-list-steps" aria-label="${esc(T("sinemalist.stepsLabel", "Listing steps"))}">${steps.map((step, i) => {
        const cls = [step === active ? "is-active" : "", done.includes(step) ? "is-done" : "", reachable(step) ? "" : "is-locked"].join(" ").trim();
        return `<li class="${cls}"><button type="button" data-goto="${esc(step)}"${reachable(step) && listing.status === "draft" ? "" : " disabled"}${step === active ? " aria-current=\"step\"" : ""}>${i + 1}. ${esc(stepLabel(step))}</button></li>`;
      }).join("")}</ol>
      <p class="sub small">${esc(T("sinemalist.stepOf", "Step {n} of {total}", {n: steps.indexOf(active) + 1, total: steps.length}))}</p>`;
    }

    function identityHtml(d = {}) {
      const opts = state.identities.map(i => `<option value="${esc(i.key)}"${d.posterKey === i.key ? " selected" : ""}>${esc(i.label)}</option>`).join("");
      return [
        field("posterKey", T("sinemalist.f.posterKey", "Post as"), `<select name="posterKey"><option value="">—</option>${opts}</select>`),
        field("businessName", T("sinemalist.f.businessName", "Business name"), `<input name="businessName" maxlength="80" value="${esc(d.businessName || "")}"/>`),
        field("description", T("sinemalist.f.description", "Description (at least 20 characters)"), `<textarea name="description" rows="3" maxlength="600">${esc(d.description || "")}</textarea>`),
        field("website", T("sinemalist.f.website", "Website (https://, optional)"), `<input name="website" type="url" maxlength="300" placeholder="https://" value="${esc(d.website || "")}"/>`)
      ].join("");
    }

    function stencilHtml(d = {}) {
      const c = state.catalog;
      const tags = state.stencilTags.map(t => `<option value="${esc(t)}"${d.stencilTag === t ? " selected" : ""}>${esc(t)}</option>`).join("");
      return [
        field("source", T("sinemalist.f.source", "Stencil source"), `<select name="source">
          <option value="">—</option>
          <option value="capture"${d.source === "capture" ? " selected" : ""}${state.stencilTags.length ? "" : " disabled"}>${esc(T("sinemalist.f.sourceCapture", "A captured location stencil I own"))}</option>
          <option value="brand_kit"${d.source === "brand_kit" ? " selected" : ""}>${esc(T("sinemalist.f.sourceBrandKit", "Brand kit (logo and product images)"))}</option></select>`,
          state.stencilTags.length ? "" : T("sinemalist.noStencils", "You have no captured stencils yet. Use a brand kit, or capture your location in Si-nema first.")),
        `<div data-show-for="capture">${field("stencilTag", T("sinemalist.f.stencilTag", "Stencil"), `<select name="stencilTag"><option value="">—</option>${tags}</select>`)}</div>`,
        `<div data-show-for="brand_kit">
          ${field("logoPath", T("sinemalist.f.logo", "Logo image"), `<input name="logoFile" type="file" accept="image/jpeg,image/png,image/gif,image/webp"/>`, d.logoPath ? T("sinemalist.uploaded", "Uploaded. Choose a file only to replace it.") : "")}
          ${field("assetPaths", T("sinemalist.f.assets", "Product or brand images (1 to 12)"), `<input name="assetFiles" type="file" multiple accept="image/jpeg,image/png,image/gif,image/webp"/>`, (d.assetPaths || []).length ? T("sinemalist.uploadedCount", "{n} uploaded. Choose files only to replace them.", {n: d.assetPaths.length}) : "")}
        </div>`,
        field("placementTypes", T("sinemalist.f.placementTypes", "Where it may appear"), checkboxes("placementTypes", c.placementTypes, placementLabel, d.placementTypes || []))
      ].join("");
    }

    function creativeHtml(d = {}) {
      const c = state.catalog;
      return [
        field("title", T("sinemalist.f.title", "Creative title"), `<input name="title" maxlength="80" value="${esc(d.title || "")}"/>`),
        field("description", T("sinemalist.f.description", "Description (at least 20 characters)"), `<textarea name="description" rows="3" maxlength="600">${esc(d.description || "")}</textarea>`),
        field("mediaPath", T("sinemalist.f.media", "Ad creative (image, or video up to 30 seconds)"), `<input name="mediaFile" type="file" accept="image/jpeg,image/png,image/gif,image/webp,video/mp4,video/quicktime,video/3gpp"/>`, d.mediaPath ? T("sinemalist.uploaded", "Uploaded. Choose a file only to replace it.") : ""),
        field("surfaceKinds", T("sinemalist.f.surfaceKinds", "Surfaces it may run on"), checkboxes("surfaceKinds", c.surfaceKinds, surfaceLabel, d.surfaceKinds || []))
      ].join("");
    }

    function rulesHtml(d = {}) {
      const c = state.catalog;
      const comp = c.sceneCategories.map(k => `<option value="${esc(k)}"${d.competitorCategory === k ? " selected" : ""}>${esc(categoryLabel(k))}</option>`).join("");
      return [
        field("categories", T("sinemalist.f.categories", "Scene categories (1 to 5)"), checkboxes("categories", c.sceneCategories, categoryLabel, d.categories || [])),
        field("cities", T("sinemalist.f.cities", "Cities (comma separated)"), `<input name="cities" maxlength="600" value="${esc((d.cities || []).join(", "))}"/>`),
        field("exclusions", T("sinemalist.f.exclusions", "Never place my brand in scenes with"), checkboxes("exclusions", c.exclusionThemes, exclusionLabel, d.exclusions || [])),
        field("exclusionsConfirmed", "", `<span class="check-row"><input type="checkbox" name="exclusionsConfirmed"${d.exclusionsConfirmed ? " checked" : ""}/> ${esc(T("sinemalist.f.exclusionsConfirmed", "I have reviewed the list above (leaving it empty is a choice)."))}</span>`),
        field("competitorCategory", T("sinemalist.f.competitorCategory", "My competitor category (no rival brand in the same scene)"), `<select name="competitorCategory"><option value="">—</option>${comp}</select>`),
        field("tags", T("sinemalist.f.tags", "Tags (comma separated, lowercase, 1 to 10)"), `<input name="tags" maxlength="400" value="${esc((d.tags || []).join(", "))}"/>`),
        field("portrayalRules", T("sinemalist.f.portrayalRules", "How my brand must be shown (optional)"), `<textarea name="portrayalRules" rows="2" maxlength="400">${esc(d.portrayalRules || "")}</textarea>`),
        field("restrictedConfirmed", "", `<span class="check-row"><input type="checkbox" name="restrictedConfirmed"${d.restrictedConfirmed ? " checked" : ""}/> ${esc(T("sinemalist.f.restrictedConfirmed", "My ad follows FloqMedia's content rules: no tobacco, cannabis, weapons or adult products, no alcohol shown to people under 21, and no false claims."))}</span>`)
      ].join("");
    }

    function licencesHtml(d = {}, listing) {
      const needsLocation = listing.kind === "business" && listing.data?.stencil?.source === "capture";
      const box = (name, text) => field(name, "", `<span class="check-row"><input type="checkbox" name="${name}"${d[name] ? " checked" : ""}/> ${esc(text)}</span>`);
      return [
        `<p class="sub small">${esc(T("sinemalist.licenceIntro", "Si-nema ad licence, version {v}. Movies that show your brand carry a paid-placement disclosure.", {v: state.catalog.licenceVersion}))}</p>`,
        box("trademarkLicence", T("sinemalist.f.trademarkLicence", "I own these trademarks or may license them, and I license FloqMedia to show them in Si-nema movies under this licence.")),
        needsLocation ? box("locationLicence", T("sinemalist.f.locationLicence", "I own or control this location and allow it to be shown in Si-nema movies.")) : "",
        listing.kind === "surface" ? box("creativeRights", T("sinemalist.f.creativeRights", "I hold all rights to this creative, including any music, people and logos in it.")) : "",
        field("signerName", T("sinemalist.f.signerName", "Your full name"), `<input name="signerName" maxlength="80" value="${esc(d.signerName || "")}"/>`),
        field("signerRole", T("sinemalist.f.signerRole", "Your role"), `<input name="signerRole" maxlength="60" value="${esc(d.signerRole || "")}"/>`)
      ].join("");
    }

    function allowedKeys(listing) {
      const c = state.catalog;
      if (listing.kind === "business") return listing.data?.stencil?.placementTypes || [];
      const kinds = listing.data?.creative?.surfaceKinds || [];
      return Object.keys(c.surfacePrices).filter(key => kinds.includes(key.split(".")[0]));
    }

    function pricingHtml(d = {}, listing) {
      const c = state.catalog;
      const prices = listing.kind === "business" ? c.businessPrices : c.surfacePrices;
      const packs = Object.fromEntries((d.packs || []).map(p => [p.key, p.count]));
      const rows = allowedKeys(listing).map(key => `<tr><td>${esc(priceKeyLabel(key))}</td><td>${esc(money(prices[key]?.appearanceCents))}</td><td>${esc(money(prices[key]?.cpmCents))}</td>
        <td><select name="pack:${esc(key)}"><option value="0">—</option>${c.packSizes.map(n => `<option value="${n}"${packs[key] === n ? " selected" : ""}>${n}</option>`).join("")}</select></td></tr>`).join("");
      return [
        `<p class="sub small">${esc(T("sinemalist.feeNote", "Listing fee {fee} a month, credited against appearances used that month.", {fee: money(c.listingFeeCents)}))}</p>`,
        field("feeModel", T("sinemalist.f.feeModel", "How you pay for appearances"), `<select name="feeModel"><option value="">—</option>
          <option value="appearance_pack"${d.feeModel === "appearance_pack" ? " selected" : ""}>${esc(T("sinemalist.f.packs", "Appearance packs"))}</option>
          <option value="cpm"${d.feeModel === "cpm" ? " selected" : ""}>${esc(T("sinemalist.f.cpm", "CPM budget (per 1,000 views)"))}</option></select>`),
        `<table class="ad-mgmt-table"><thead><tr><th></th><th>${esc(T("sinemalist.perAppearance", "Per appearance"))}</th><th>CPM</th><th data-show-for-fee="appearance_pack">${esc(T("sinemalist.f.packs", "Appearance packs"))}</th></tr></thead><tbody>${rows}</tbody></table>`,
        `<div data-show-for-fee="appearance_pack">${field("packs", "", "")}</div>`,
        `<div data-show-for-fee="cpm">${field("cpmBudgetCents", T("sinemalist.f.cpmBudget", "CPM budget in US dollars ($100 to $50,000)"), `<input name="cpmBudget" type="number" min="100" max="50000" step="1" value="${d.cpmBudgetCents ? Math.round(d.cpmBudgetCents / 100) : ""}"/>`)}${field("cpmKeys", "", "")}</div>`
      ].join("");
    }

    function checkoutHtml(listing) {
      const q = listing.quote || {lines: []};
      return `<table class="ad-mgmt-table"><tbody>${q.lines.map(l => `<tr><td>${esc(l.code === "listing_fee" ? T("sinemalist.lineFee", "Si-nema listing (monthly)") : l.code === "cpm_budget" ? T("sinemalist.lineCpm", "CPM budget (prepaid)") : `${l.count} × ${priceKeyLabel(l.code.slice(5))}`)}</td><td>${esc(money(l.cents))}</td></tr>`).join("")}
        <tr><th>${esc(T("sinemalist.dueToday", "Due today"))}</th><th>${esc(money(q.firstChargeCents))}</th></tr>
        <tr><td>${esc(T("sinemalist.thenMonthly", "Then each month"))}</td><td>${esc(money(q.monthlyCents))}</td></tr></tbody></table>
        <p class="sub small">${esc(T("sinemalist.reviewNote", "FloqMedia reviews every paid listing before directors can use it."))}</p>
        <label class="consent-checkbox" style="grid-column:1/-1"><input type="checkbox" data-sl-agree/><span>${esc(T("ads.noRefund.agree", "I accept the terms and conditions. Payments for ads and listings are not refunded, except where the law requires it."))} <a href="./ad-service.html?terms=1" target="_blank" rel="noopener">${esc(T("ads.noRefund.read", "Read the terms"))}</a></span></label>`;
    }

    const STEP_HTML = {identity: identityHtml, stencil: stencilHtml, creative: creativeHtml, rules: rulesHtml, licences: licencesHtml, pricing: pricingHtml};

    function syncConditional() {
      const form = host.querySelector("[data-sl-form]");
      if (!form) return;
      const source = form.querySelector("[name=source]")?.value || "";
      form.querySelectorAll("[data-show-for]").forEach(el => el.classList.toggle("hidden", el.dataset.showFor !== source));
      const fee = form.querySelector("[name=feeModel]")?.value || "";
      form.querySelectorAll("[data-show-for-fee]").forEach(el => el.classList.toggle("hidden", el.dataset.showForFee !== fee));
    }

    async function readStep(step, listing) {
      const form = host.querySelector("[data-sl-form]");
      const val = name => form.querySelector(`[name="${name}"]`)?.value?.trim() || "";
      const checked = name => !!form.querySelector(`[name="${name}"]`)?.checked;
      const picked = name => [...form.querySelectorAll(`[name="${name}"]:checked`)].map(el => el.value);
      const d = listing.data?.[step] || {};
      const uid = user()?.uid;
      if (step === "identity") return {posterKey: val("posterKey"), businessName: val("businessName"), description: val("description"), website: val("website")};
      if (step === "stencil") {
        const source = val("source");
        const out = {source, placementTypes: picked("placementTypes")};
        if (source === "capture") out.stencilTag = val("stencilTag");
        if (source === "brand_kit") {
          const logo = form.querySelector("[name=logoFile]")?.files?.[0];
          const assets = [...(form.querySelector("[name=assetFiles]")?.files || [])].slice(0, 12);
          setStatus(logo || assets.length ? T("sinemalist.uploading", "Uploading…") : "");
          out.logoPath = logo ? await upload(logo, uid, await checkUpload(logo, {imageOnly: true})) : (d.logoPath || "");
          if (assets.length) {
            out.assetPaths = [];
            for (const file of assets) out.assetPaths.push(await upload(file, uid, await checkUpload(file, {imageOnly: true})));
          } else {
            out.assetPaths = d.assetPaths || [];
          }
        }
        return out;
      }
      if (step === "creative") {
        const file = form.querySelector("[name=mediaFile]")?.files?.[0];
        if (file) setStatus(T("sinemalist.uploading", "Uploading…"));
        const mediaPath = file ? await upload(file, uid, await checkUpload(file)) : (d.mediaPath || "");
        return {title: val("title"), description: val("description"), mediaPath, surfaceKinds: picked("surfaceKinds")};
      }
      if (step === "rules") {
        return {
          categories: picked("categories"),
          cities: splitList(val("cities")),
          exclusions: picked("exclusions"),
          exclusionsConfirmed: checked("exclusionsConfirmed"),
          competitorCategory: val("competitorCategory"),
          tags: splitList(val("tags")).map(t => t.toLowerCase().replace(/\s+/g, "_")),
          portrayalRules: val("portrayalRules"),
          restrictedConfirmed: checked("restrictedConfirmed")
        };
      }
      if (step === "licences") {
        return {
          trademarkLicence: checked("trademarkLicence"),
          locationLicence: checked("locationLicence"),
          creativeRights: checked("creativeRights"),
          signerName: val("signerName"),
          signerRole: val("signerRole")
        };
      }
      if (step === "pricing") {
        const feeModel = val("feeModel");
        const packs = allowedKeys(listing).map(key => ({key, count: Number(val(`pack:${key}`) || 0)})).filter(p => p.count > 0);
        const dollars = Number(val("cpmBudget") || 0);
        return {feeModel, packs, cpmBudgetCents: Math.round(dollars * 100)};
      }
      return {};
    }

    function renderList() {
      const rows = state.listings.map(l => {
        const name = l.data?.identity?.businessName || l.data?.creative?.title || T(`sinemalist.kind.${l.kind}`, l.kind === "surface" ? "Ad surface" : "Business");
        const canEdit = l.status === "draft";
        const canPay = (l.status === "draft" || l.status === "awaiting_payment") && l.readyForCheckout;
        const canCancel = ["draft", "awaiting_payment", "active"].includes(l.status);
        return `<article class="queue-item" data-id="${esc(l.id)}">
          <div class="message-envelope-head"><strong>${esc(name)}</strong><span>${esc(statusLabel(l.status))}</span></div>
          <p class="sub small">${esc(T(`sinemalist.kind.${l.kind}`, l.kind === "surface" ? "Ad surface" : "Business"))} · ${esc(l.status === "draft" ? stepLabel(l.workflowStep) : statusLabel(l.status))}${l.quote ? ` · ${esc(money(l.quote.firstChargeCents))}` : ""}</p>
          ${l.rejectReason ? `<p class="sub small">${esc(T("sinemalist.rejectedBecause", "Not approved: {reason}", {reason: l.rejectReason}))}</p>` : ""}
          <div class="row">
            ${canEdit ? `<button type="button" class="secondary" data-act="open">${esc(T("sinemalist.continue", "Continue"))}</button>` : ""}
            ${canPay ? `<button type="button" data-act="pay">${esc(T("sinemalist.pay", "Pay and submit"))}</button>` : ""}
            ${canCancel ? `<button type="button" class="secondary" data-act="cancel">${esc(T("sinemalist.cancel", "Cancel listing"))}</button>` : ""}
          </div></article>`;
      }).join("");
      host.innerHTML = `<p class="sub small">${esc(T("sinemalist.intro", "List your business or an ad surface so directors can place it in Si-nema movies. Every step is required, in order. FloqMedia reviews every paid listing before directors can use it."))}</p>
        <div class="row">
          <button type="button" data-new="business">${esc(T("sinemalist.newBusiness", "New business listing"))}</button>
          <button type="button" class="secondary" data-new="surface">${esc(T("sinemalist.newSurface", "New ad surface listing"))}</button>
        </div>
        <p class="sub small" data-sl-status role="status" aria-live="polite"></p>
        <div class="sinema-list-mine">${rows || `<p class="sub small">${esc(T("sinemalist.none", "You have no Si-nema listings yet."))}</p>`}</div>`;
      host.querySelectorAll("[data-new]").forEach(btn => btn.addEventListener("click", () => openNew(btn.dataset.new)));
      host.querySelectorAll("[data-id]").forEach(card => {
        const listing = state.listings.find(l => l.id === card.dataset.id);
        card.querySelector("[data-act=open]")?.addEventListener("click", () => openListing(listing));
        card.querySelector("[data-act=pay]")?.addEventListener("click", () => pay(listing));
        const cancelBtn = card.querySelector("[data-act=cancel]");
        cancelBtn?.addEventListener("click", () => {
          if (cancelBtn.dataset.armed !== "1") {
            cancelBtn.dataset.armed = "1";
            cancelBtn.textContent = T("sinemalist.confirmCancel", "Tap again to cancel");
            return;
          }
          cancel(listing);
        });
      });
    }

    function renderStep() {
      const listing = state.current;
      const step = state.step;
      const body = step === "checkout" ? checkoutHtml(listing) : STEP_HTML[step](listing.data?.[step] || {}, listing);
      host.innerHTML = `${stepper(listing, step)}
        <form data-sl-form class="profile-grid sinema-list-form" novalidate>${body}</form>
        <p class="sub small" data-sl-status role="status" aria-live="polite"></p>
        <div class="row">
          <button type="button" class="secondary" data-act="close">${esc(T("sinemalist.close", "Close"))}</button>
          ${listing.steps.indexOf(step) > 0 || step === "checkout" ? `<button type="button" class="secondary" data-act="back">${esc(T("sinemalist.back", "Back"))}</button>` : ""}
          ${step === "checkout"
            ? `<button type="button" data-act="pay">${esc(T("sinemalist.pay", "Pay and submit"))}</button>`
            : `<button type="button" data-act="next">${esc(T("sinemalist.saveNext", "Save and continue"))}</button>`}
        </div>`;
      syncConditional();
      host.querySelector("[data-sl-form]").addEventListener("change", syncConditional);
      host.querySelector("[data-sl-form]").addEventListener("submit", e => e.preventDefault());
      host.querySelectorAll("[data-goto]").forEach(btn => btn.addEventListener("click", () => { state.step = btn.dataset.goto; renderStep(); }));
      host.querySelector("[data-act=close]").addEventListener("click", () => refresh());
      host.querySelector("[data-act=back]")?.addEventListener("click", () => {
        const steps = listing.steps;
        state.step = step === "checkout" ? steps[steps.length - 1] : steps[steps.indexOf(step) - 1];
        renderStep();
      });
      host.querySelector("[data-act=next]")?.addEventListener("click", () => save());
      host.querySelector("[data-act=pay]")?.addEventListener("click", () => pay(listing));
    }

    function lock(on) {
      state.busy = on;
      host.querySelectorAll("button").forEach(b => { if (on) { b.dataset.wasDisabled = b.disabled ? "1" : ""; b.disabled = true; } else { b.disabled = b.dataset.wasDisabled === "1"; } });
    }

    async function save() {
      if (state.busy) return;
      const listing = state.current;
      const step = state.step;
      lock(true);
      showErrors([]);
      try {
        const input = await readStep(step, listing);
        setStatus(T("sinemalist.saving", "Saving…"));
        const res = await call("sinemaListingSave", listing.id ? {listingId: listing.id, step, input} : {kind: listing.kind, step, input});
        state.current = res.listing;
        state.step = res.listing.workflowStep;
        renderStep();
        setStatus(T("sinemalist.saved", "Saved."), "ok");
      } catch (error) {
        lock(false);
        const errors = error?.details?.errors || [];
        if (errors.length) showErrors(errors);
        else setStatus(errorText(error), "error");
        return;
      }
    }

    async function pay(listing) {
      if (state.busy) return;
      // The checkout step has the checkbox. "Pay" on the list has none, so it asks.
      const agree = host.querySelector("[data-sl-agree]");
      if (agree ? !agree.checked : !root.confirm(T("ads.noRefund.agree", "I accept the terms and conditions. Payments for ads and listings are not refunded, except where the law requires it."))) {
        setStatus(T("ads.noRefund.need", "Accept the terms and conditions first."), "error");
        return;
      }
      lock(true);
      setStatus(T("sinemalist.toCheckout", "Opening secure checkout…"));
      try {
        const res = await call("sinemaListingCheckout", {listingId: listing.id, acceptTerms: true, returnBase: root.location.origin + root.location.pathname.replace(/[^/]*$/, "")});
        if (res.checkoutUrl) root.location.assign(res.checkoutUrl);
      } catch (error) {
        lock(false);
        setStatus(errorText(error), "error");
      }
    }

    async function cancel(listing) {
      if (state.busy) return;
      lock(true);
      try {
        await call("sinemaListingCancel", {listingId: listing.id});
        await refresh();
        setStatus(T("sinemalist.cancelled", "Listing cancelled."), "ok");
      } catch (error) {
        lock(false);
        setStatus(errorText(error), "error");
      }
    }

    function openNew(kind) {
      state.current = {id: "", kind, status: "draft", data: {}, completedSteps: [], steps: state.catalog.steps[kind], workflowStep: state.catalog.steps[kind][0], readyForCheckout: false};
      state.step = state.current.workflowStep;
      renderStep();
    }

    function openListing(listing) {
      state.current = listing;
      state.step = listing.workflowStep;
      renderStep();
    }

    async function refresh() {
      const res = await call("sinemaListingMine");
      state.listings = res.listings || [];
      state.current = null;
      renderList();
    }

    /** Resolves true when the Si-nema feature is open to this account (the server checks the beta gate). */
    async function load() {
      try {
        const res = await call("sinemaListingCatalog");
        state.catalog = res.catalog;
        state.identities = res.identities || [];
        state.stencilTags = res.stencilTags || [];
      } catch (_) {
        return false;
      }
      await refresh();
      return true;
    }

    return {load, refresh, state: () => state};
  }

  root.FLOQRSinemaListing = {createListingManager, priceKeyLabel};
})(typeof window !== "undefined" ? window : globalThis);

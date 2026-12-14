/* BOT DEE web answers beta (feature key botDeeWebSearch) — inline placeholder + in-page pop-out.
 *
 * - The chat transcript never shows the Gemini web answer itself. A model turn that has a
 *   webAnswerId gets one fixed, translated placeholder link (botdee.web.placeholder).
 * - Clicking it opens a frameless layer above the BOT DEE chat with only an × control.
 *   Closing hides that layer; nothing is deleted.
 * - The answer comes from the executeBotSession response (first render) or from
 *   botDeeThreads/{uid}/webAnswers/{answerId} (reopen / restored history). Reopening never
 *   calls Gemini again, so text and images are always the saved ones.
 * Server side: functions/botdee-web-core.js + botdee-web-functions.js.
 * Wiring: docs/FEATURE-WIRING.md → "BOT DEE web answers (beta, botDeeWebSearch)". */
(function (global) {
  "use strict";
  if (global.FLOQRBotDeeWebAnswer) return;

  const ID_RE = /^wa_[0-9a-f]{24}$/;
  const IMAGE_SLOW_MS = 15000;
  const cache = new Map();
  const pending = new Map();
  let layer = null;
  let openToken = 0;
  let returnFocus = null;

  const t = (key, fallback) => {
    const value = global.FLOQRI18n?.t?.(key);
    return value && value !== key ? value : fallback;
  };

  function isAnswerId(value) {
    return ID_RE.test(String(value || ""));
  }

  function safeHttps(raw) {
    try {
      const url = new URL(String(raw || ""));
      return url.protocol === "https:" && !url.username && !url.password ? url.href : "";
    } catch (_) {
      return "";
    }
  }

  function safeImageSrc(raw) {
    const value = String(raw || "");
    if (/^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(value)) return value;
    return safeHttps(value);
  }

  /** Remember the record from the executeBotSession response so the first open needs no read. */
  function remember(record) {
    if (record && isAnswerId(record.answerId)) cache.set(record.answerId, record);
  }

  async function loadRecord(answerId) {
    if (cache.has(answerId)) return cache.get(answerId);
    if (pending.has(answerId)) return pending.get(answerId);
    const job = (async () => {
      const fb = global.firebase;
      if (!fb?.firestore || !fb.apps?.length) throw new Error("firestore_unavailable");
      const user = fb.auth?.().currentUser;
      if (!user?.uid) throw new Error("signed_out");
      const snap = await fb.app().firestore()
        .doc(`botDeeThreads/${user.uid}/webAnswers/${answerId}`)
        .get();
      if (!snap.exists) throw new Error("not_found");
      const data = snap.data() || {};
      const record = {
        answerId,
        status: String(data.status || "ok"),
        query: String(data.query || ""),
        lang: String(data.lang || "en"),
        blocks: Array.isArray(data.blocks) ? data.blocks : [],
        sources: Array.isArray(data.sources) ? data.sources : [],
        searchEntryPoint: String(data.searchEntryPoint || ""),
        createdAtMs: Number(data.createdAtMs) || 0
      };
      cache.set(answerId, record);
      return record;
    })();
    pending.set(answerId, job);
    try {
      return await job;
    } finally {
      pending.delete(answerId);
    }
  }

  /* ---------- inline placeholder ---------- */

  /** One placeholder per model turn, each tied to its own answerId. Label is static. */
  function appendPlaceholder(article, answerId, record) {
    if (!article || !isAnswerId(answerId)) return null;
    if (record) remember(record);
    const wrap = document.createElement("p");
    wrap.className = "botdee-web-placeholder-row";
    const link = document.createElement("button");
    link.type = "button";
    link.className = "botdee-web-placeholder";
    link.dataset.webAnswerId = answerId;
    link.setAttribute("aria-haspopup", "dialog");
    link.textContent = t("botdee.web.placeholder", "..truncated internet search return, click to read full verbiage!");
    link.addEventListener("click", event => {
      event.preventDefault();
      open(answerId, event.currentTarget);
    });
    wrap.appendChild(link);
    article.appendChild(wrap);
    return link;
  }

  /* ---------- pop-out layer ---------- */

  function ensureLayer() {
    if (layer && document.body.contains(layer)) return layer;
    layer = document.createElement("div");
    layer.className = "botdee-web-pop";
    layer.hidden = true;
    layer.innerHTML = `<div class="botdee-web-pop-sheet" role="dialog" aria-modal="true">
        <button type="button" class="botdee-web-pop-x" data-web-pop-close>×</button>
        <div class="botdee-web-pop-body" tabindex="-1"></div>
      </div>`;
    layer.addEventListener("click", event => {
      if (event.target === layer || event.target.closest("[data-web-pop-close]")) close();
    });
    layer.addEventListener("keydown", onKeydown);
    document.body.appendChild(layer);
    return layer;
  }

  function onKeydown(event) {
    if (event.key === "Escape") {
      event.preventDefault();
      close();
      return;
    }
    if (event.key !== "Tab" || !layer) return;
    const focusables = [...layer.querySelectorAll("button, a[href], iframe")]
      .filter(el => !el.hidden && el.offsetParent !== null);
    if (!focusables.length) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function setBody(nodes) {
    const body = layer.querySelector(".botdee-web-pop-body");
    body.replaceChildren(...nodes);
    body.scrollTop = 0;
  }

  function note(textValue, extraClass) {
    const p = document.createElement("p");
    p.className = `botdee-web-note${extraClass ? ` ${extraClass}` : ""}`;
    p.textContent = textValue;
    return p;
  }

  function stripMarks(line) {
    return String(line || "").replace(/\*\*(.+?)\*\*/g, "$1").replace(/(^|\s)[*_](\S.*?\S)[*_](?=\s|$)/g, "$1$2");
  }

  function renderText(value) {
    const frag = document.createDocumentFragment();
    let list = null;
    String(value || "").split("\n").forEach(raw => {
      const line = raw.trim();
      if (!line) {
        list = null;
        return;
      }
      const bullet = line.match(/^(?:[-*•]|\d+[.)])\s+(.*)$/);
      if (bullet) {
        if (!list) {
          list = document.createElement("ul");
          frag.appendChild(list);
        }
        const li = document.createElement("li");
        li.textContent = stripMarks(bullet[1]);
        list.appendChild(li);
        return;
      }
      list = null;
      const p = document.createElement("p");
      p.textContent = stripMarks(line.replace(/^#{1,6}\s+/, ""));
      frag.appendChild(p);
    });
    return frag;
  }

  function imageFallback(block) {
    const href = safeHttps(block.sourceUri);
    const p = document.createElement("p");
    p.className = "botdee-web-img-missing";
    if (href) {
      const a = document.createElement("a");
      a.href = href;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.textContent = t("botdee.web.imageUnavailable", "Image unavailable. Open the source page.");
      p.appendChild(a);
    } else {
      p.textContent = t("botdee.web.imageUnavailable", "Image unavailable. Open the source page.");
    }
    return p;
  }

  function renderImage(block, token) {
    const src = safeImageSrc(block.src);
    if (!src) return imageFallback(block);
    const figure = document.createElement("figure");
    figure.className = "botdee-web-figure is-loading";
    const img = document.createElement("img");
    img.alt = String(block.alt || block.title || "").slice(0, 200);
    img.decoding = "async";
    img.loading = "lazy";
    img.referrerPolicy = "no-referrer";
    const slow = setTimeout(() => {
      if (token === openToken && figure.classList.contains("is-loading")) figure.classList.add("is-slow");
    }, IMAGE_SLOW_MS);
    img.addEventListener("load", () => {
      clearTimeout(slow);
      figure.classList.remove("is-loading", "is-slow");
    });
    img.addEventListener("error", () => {
      clearTimeout(slow);
      if (figure.isConnected) figure.replaceWith(imageFallback(block));
    });
    img.src = src;
    figure.appendChild(img);
    const sourceHref = safeHttps(block.sourceUri);
    if (block.domain || sourceHref) {
      const cap = document.createElement("figcaption");
      if (sourceHref) {
        const a = document.createElement("a");
        a.href = sourceHref;
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        a.textContent = String(block.domain || block.title || sourceHref).slice(0, 120);
        cap.appendChild(a);
      } else {
        cap.textContent = String(block.domain).slice(0, 120);
      }
      figure.appendChild(cap);
    }
    return figure;
  }

  function renderRecord(record, token) {
    const nodes = [];
    const blocks = Array.isArray(record.blocks) ? record.blocks : [];
    if (!blocks.length) {
      nodes.push(note(t("botdee.web.loadFailed", "This web answer could not be shown. Try again."), "is-error"));
      return nodes;
    }
    const article = document.createElement("div");
    article.className = "botdee-web-content";
    article.lang = String(record.lang || "").slice(0, 5) || "";
    if (record.lang === "ar") article.dir = "rtl";
    blocks.forEach(block => {
      if (block?.type === "image") article.appendChild(renderImage(block, token));
      else if (block?.type === "text") article.appendChild(renderText(block.text));
    });
    nodes.push(article);

    const sources = (Array.isArray(record.sources) ? record.sources : [])
      .map(row => ({href: safeHttps(row?.uri), title: String(row?.title || "").slice(0, 200)}))
      .filter(row => row.href);
    if (sources.length) {
      const section = document.createElement("section");
      section.className = "botdee-web-sources";
      const h = document.createElement("h3");
      h.textContent = t("botdee.web.sources", "Sources");
      section.appendChild(h);
      const ol = document.createElement("ol");
      sources.forEach(row => {
        const li = document.createElement("li");
        const a = document.createElement("a");
        a.href = row.href;
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        a.textContent = row.title || row.href;
        li.appendChild(a);
        ol.appendChild(li);
      });
      section.appendChild(ol);
      nodes.push(section);
    }

    // Google Search Suggestions (required with Grounding with Google Search). Sandboxed: no scripts.
    if (record.searchEntryPoint) {
      const frame = document.createElement("iframe");
      frame.className = "botdee-web-suggest";
      frame.title = t("botdee.web.suggestions", "Google Search suggestions");
      frame.setAttribute("sandbox", "allow-popups allow-popups-to-escape-sandbox");
      frame.setAttribute("referrerpolicy", "no-referrer");
      frame.srcdoc = `<!DOCTYPE html><html><head><meta charset="utf-8"><base target="_blank"></head><body style="margin:0">${record.searchEntryPoint}</body></html>`;
      nodes.push(frame);
    }
    nodes.push(note(t("botdee.web.disclaimer", "From a Google web search by Gemini. FloqR did not check this answer."), "is-muted"));
    return nodes;
  }

  async function open(answerId, sourceEl) {
    if (!isAnswerId(answerId)) return;
    const el = ensureLayer();
    const token = ++openToken;
    returnFocus = sourceEl || document.activeElement;
    const sheet = el.querySelector(".botdee-web-pop-sheet");
    sheet.setAttribute("aria-label", t("botdee.web.dialogLabel", "Web answer"));
    const x = el.querySelector(".botdee-web-pop-x");
    x.setAttribute("aria-label", t("botdee.web.close", "Close"));
    el.hidden = false;
    document.documentElement.classList.add("botdee-web-pop-open");
    if (cache.has(answerId)) {
      setBody(renderRecord(cache.get(answerId), token));
    } else {
      setBody([note(t("botdee.web.loading", "Loading the saved web answer…"), "is-loading")]);
    }
    x.focus();
    if (cache.has(answerId)) return;
    try {
      const record = await loadRecord(answerId);
      // Closed or another answer opened while this one was loading: drop the late result.
      if (token !== openToken || el.hidden) return;
      setBody(renderRecord(record, token));
    } catch (error) {
      if (token !== openToken || el.hidden) return;
      console.warn("BOT DEE web answer load failed", error?.message || error);
      setBody([note(t("botdee.web.loadFailed", "This web answer could not be shown. Try again."), "is-error")]);
    }
  }

  /** Dismiss only. The saved answer and the cache stay, so reopening shows the same thing. */
  function close() {
    if (!layer || layer.hidden) return;
    openToken += 1;
    layer.hidden = true;
    const body = layer.querySelector(".botdee-web-pop-body");
    if (body) body.replaceChildren();
    document.documentElement.classList.remove("botdee-web-pop-open");
    const target = returnFocus;
    returnFocus = null;
    if (target && typeof target.focus === "function" && document.body.contains(target)) {
      try { target.focus({preventScroll: true}); } catch (_) { target.focus(); }
    }
  }

  function isOpen() {
    return !!(layer && !layer.hidden);
  }

  global.FLOQRBotDeeWebAnswer = Object.freeze({
    appendPlaceholder,
    remember,
    open,
    close,
    isOpen,
    isAnswerId,
    __cache: cache
  });
})(typeof window !== "undefined" ? window : globalThis);

/* BOT DEE pronunciation in the browser (s3.4.032). Mirrors functions/botdee-pronunciation-core.js:
   applyPronunciation and DEFAULT_ENTRIES must stay identical (functions/botdee-pronunciation.test.js checks).
   Everything BOT DEE speaks goes through FLOQRBotDeeVoice.toSpoken → here: the patron's own name first
   (My BOT DEE → "How should BOT DEE say your name?"), then the Master Admin list. Chat text is never changed. */
(function (global) {
  "use strict";

  const DEFAULT_ENTRIES = [
    {written: ["Donald Banyong"], spoken: "Donald Ban-nyong", langs: []},
    {written: ["Don Banyong"], spoken: "Don Ban-nyong", langs: []},
    {written: ["Banyong"], spoken: "Ban-nyong", langs: []},
    {written: ["FloqMedia", "Floq Media"], spoken: "Flock Media", langs: []},
    {written: ["FloqAI", "Floq AI"], spoken: "Bot-dee", langs: []},
    {written: ["BOT DEE", "BOTDEE", "BOT-DEE", "BotDee"], spoken: "Bot-dee", langs: []},
    {written: ["FloqR", "Floqr"], spoken: "Flocker", langs: []}
  ];
  const REFRESH_MS = 10 * 60 * 1000;

  const escapeRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

  function applyPronunciation(text, entries, lang) {
    let out = String(text || "");
    if (!out) return out;
    const code = String(lang || "").slice(0, 2).toLowerCase();
    const pairs = [];
    (Array.isArray(entries) ? entries : []).forEach(e => {
      if (!e || e.enabled === false) return;
      if (Array.isArray(e.langs) && e.langs.length && !e.langs.includes(code)) return;
      (e.written || []).forEach(w => { if (w) pairs.push([String(w), String(e.spoken || "")]); });
    });
    pairs.sort((a, b) => b[0].length - a[0].length);
    if (!pairs.length) return out;
    const index = new Map(pairs.map(([w, s]) => [w.toLowerCase(), s]));
    const re = new RegExp(`(?<![\\p{L}\\p{N}])(?:${pairs.map(([w]) => escapeRe(w).replace(/\s+/g, "\\s+")).join("|")})(?![\\p{L}\\p{N}])`, "giu");
    return out.replace(re, match => {
      const key = match.replace(/\s+/g, " ").toLowerCase();
      return index.has(key) ? index.get(key) : match;
    });
  }

  const state = {entries: DEFAULT_ENTRIES, loadedAt: 0, loading: null};

  /** The patron's own name, said their way (only when they set one). */
  function patronEntry() {
    try {
      const p = global.FLOQRBotDeePersonalization?.get?.() || {};
      const spoken = String(p.namePronunciation || "").trim();
      if (!spoken) return null;
      const written = [p.preferredAddressName, p.profileFirstName]
        .map(v => String(v || "").trim()).filter(v => v.length >= 2);
      return written.length ? {written, spoken, langs: []} : null;
    } catch (_) {
      return null;
    }
  }

  function uiLang() {
    try {
      return global.FLOQRI18n?.getLanguage?.() || document.documentElement.lang || "en";
    } catch (_) {
      return "en";
    }
  }

  /** Spoken form of text for the current patron and language. */
  function apply(text, lang) {
    const mine = patronEntry();
    return applyPronunciation(text, mine ? [mine, ...state.entries] : state.entries, lang || uiLang());
  }

  /** Load the Master Admin list (signed-in callers; falls back to the built-in list). */
  function load({force} = {}) {
    if (!force && state.loadedAt && Date.now() - state.loadedAt < REFRESH_MS) return Promise.resolve(state.entries);
    if (state.loading) return state.loading;
    let fn = null;
    try {
      fn = global.firebase?.app?.().functions("us-central1").httpsCallable("getBotDeePronunciation") || null;
    } catch (_) {}
    if (!fn) return Promise.resolve(state.entries);
    state.loading = fn({})
      .then(res => {
        const rows = res?.data?.entries;
        if (Array.isArray(rows) && rows.length) state.entries = rows;
        state.loadedAt = Date.now();
        return state.entries;
      })
      .catch(error => {
        console.warn("BOT DEE pronunciation list unavailable; built-in list kept", error?.code || error?.message || error);
        return state.entries;
      })
      .finally(() => { state.loading = null; });
    return state.loading;
  }

  global.FLOQRBotDeePronunciation = {apply, applyPronunciation, load, DEFAULT_ENTRIES, entries: () => state.entries};
})(typeof window !== "undefined" ? window : globalThis);

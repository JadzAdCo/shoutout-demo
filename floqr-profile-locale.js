/* FLOQR profile locale: height unit-first + structured taxi pickup (ZIP vs postal). */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.FLOQRProfileLocale = api;
})(typeof window !== "undefined" ? window : null, function (root) {
  "use strict";

  const US_NAMES = new Set([
    "us", "usa", "u.s", "u.s.", "u.s.a", "u.s.a.", "u s", "u s a",
    "united states", "united states of america", "the united states", "the usa", "america"
  ]);
  const CA_NAMES = new Set(["ca", "can", "canada"]);
  const ES_NAMES = new Set(["es", "esp", "spain", "espana", "españa", "mexico", "méxico"]);
  const DE_NAMES = new Set(["de", "deu", "germany", "deutschland"]);
  const TR_NAMES = new Set(["tr", "tur", "turkey", "turkiye", "türkiye"]);
  const AE_NAMES = new Set(["ae", "are", "uae", "dubai", "united arab emirates", "the united arab emirates"]);
  /** Unambiguous IP/profile country → site language. Gulf AE is a prompt (Arabic vs English), not auto-Arabic. */
  const LANG_BY_COUNTRY = {
    es: ["ES", "MX", "AR", "CO", "CL", "PE", "VE", "EC", "GT", "CU", "BO", "DO", "HN", "PY", "SV", "NI", "CR", "PA", "UY", "GQ", "PR"],
    fr: ["FR", "MC", "SN", "CI", "ML", "HT", "NE", "BF", "BJ", "TG", "GA", "CG", "CD", "GN", "CM"],
    de: ["DE", "AT", "LI"],
    it: ["IT", "SM", "VA"],
    pt: ["PT", "BR", "AO", "MZ", "CV", "GW", "ST", "TL"],
    nl: ["NL", "SR", "AW", "CW"],
    el: ["GR", "CY"],
    pl: ["PL"],
    ru: ["RU", "BY"],
    ar: ["SA", "EG", "MA", "DZ", "TN", "IQ", "JO", "LB", "OM", "YE", "LY", "SD", "SY", "PS"],
    en: ["US", "GB", "AU", "NZ", "IE", "NG", "GH", "KE", "JM", "TT", "BB", "BS", "BZ", "GY", "ZA"]
  };
  /** Ask the patron which language to use (do not auto-pick). Dubai / UAE → Arabic or English. */
  const LANGUAGE_PROMPT_COUNTRIES = {
    AE: {codes: ["ar", "en"], region: "uae"}
  };
  const COUNTRY_TO_LANG = Object.create(null);
  Object.keys(LANG_BY_COUNTRY).forEach(lang => {
    LANG_BY_COUNTRY[lang].forEach(cc => { COUNTRY_TO_LANG[cc] = lang; });
  });
  const ZIP_RE = /^\d{5}(?:-\d{4})?$/;
  const CA_POSTAL_RE = /^[ABCEGHJ-NPRSTVXY]\d[ABCEGHJ-NPRSTV-Z][ -]?\d[ABCEGHJ-NPRSTV-Z]\d$/i;
  const OTHER_POSTAL_RE = /^[A-Z0-9][A-Z0-9 \-]{1,11}$/i;
  const LEADING_HOUSE_NO_RE = /^([0-9]{1,8}[A-Za-z]?(?:-[0-9]{1,6}[A-Za-z]?)?)\s+(.+)$/;
  const ORDINAL_RE = /^\d+(?:st|nd|rd|th)\.?$/i;
  const QUADRANT_RE = /^(?:N|S|E|W|NE|NW|SE|SW|N\.?[EW]\.|S\.?[EW]\.)$/i;

  function t(key, fallback) {
    try {
      const i18n = root?.FLOQRI18n;
      if (i18n?.t) {
        const value = i18n.t(key);
        if (value && value !== key) return value;
      }
    } catch (_) { /* i18n not loaded */ }
    return fallback;
  }

  function byId(id) {
    return root?.document?.getElementById?.(id) || null;
  }

  function text(value) {
    return String(value == null ? "" : value).trim();
  }

  function keyCountry(value) {
    return text(value).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  }

  const NAME_TO_CC = {
    france: "FR", frankreich: "FR", francia: "FR",
    italy: "IT", italia: "IT", italien: "IT",
    portugal: "PT", brazil: "BR", brasil: "BR",
    netherlands: "NL", holland: "NL", nederland: "NL",
    greece: "GR", ellada: "GR",
    poland: "PL", polska: "PL",
    russia: "RU",
    egypt: "EG", morocco: "MA", "saudi arabia": "SA",
    "united kingdom": "GB", uk: "GB", england: "GB", britain: "GB"
  };

  function countryCodeOf(value) {
    const raw = text(value).toUpperCase();
    if (/^[A-Z]{2}$/.test(raw)) return raw;
    const fromCatalog = root?.FLOQRGeoCatalog?.countryCodeOf?.(value);
    if (fromCatalog) return fromCatalog;
    const name = keyCountry(value);
    const compact = name.replace(/[^a-z]/g, "");
    if (US_NAMES.has(name) || compact === "us" || compact === "usa" || compact === "unitedstates" || compact === "unitedstatesofamerica") return "US";
    if (CA_NAMES.has(name)) return "CA";
    if (ES_NAMES.has(name)) return name === "mexico" || name === "méxico" ? "MX" : "ES";
    if (DE_NAMES.has(name)) return "DE";
    if (TR_NAMES.has(name)) return "TR";
    if (AE_NAMES.has(name)) return "AE";
    if (NAME_TO_CC[name]) return NAME_TO_CC[name];
    return "";
  }

  function isUnitedStates(value) {
    return countryCodeOf(value) === "US";
  }

  function isCanada(value) {
    return countryCodeOf(value) === "CA";
  }

  function usesFeetInches(input = {}) {
    const profileRaw = text(input.country || input.profileCountry);
    const profile = countryCodeOf(profileRaw);
    if (profile) return profile === "US";
    if (profileRaw) return false;
    const ip = countryCodeOf(input.ipCountry || input.ipCountryCode);
    return ip === "US";
  }

  function usesZip(input = {}) {
    const profileRaw = text(input.country || input.profileCountry);
    const profile = countryCodeOf(profileRaw);
    if (profile) return profile === "US";
    if (profileRaw) return false;
    const ip = countryCodeOf(input.ipCountry || input.ipCountryCode);
    return ip === "US";
  }

  function preferredHeightUnit(input) {
    if (typeof input === "string") return usesFeetInches({country: input}) ? "ft" : "m";
    return usesFeetInches(input || {}) ? "ft" : "m";
  }

  function languageFromCountryCode(value) {
    const code = countryCodeOf(value) || text(value).toUpperCase();
    if (/^[A-Z]{2}$/.test(code) && COUNTRY_TO_LANG[code]) return COUNTRY_TO_LANG[code];
    return "";
  }

  function resolvedCountryCode(input = {}) {
    const profileRaw = text(input.country || input.profileCountry);
    const profile = countryCodeOf(profileRaw);
    if (profile) return profile;
    const ip = countryCodeOf(input.ipCountry || input.ipCountryCode) || text(input.ipCountryCode).toUpperCase();
    return /^[A-Z]{2}$/.test(ip) ? ip : "";
  }

  /**
   * How a new patron's site language is chosen.
   * Unambiguous countries auto-map (Germany → de, Spain → es). Turkey stays on the browser until a Turkish pack ships.
   * Dubai / UAE prompts Arabic vs English. Mixed CA/BE/CH fall through to the browser.
   * IP is never stored.
   */
  function languagePlan(input = {}) {
    const countryCode = resolvedCountryCode(input);
    const prompt = countryCode && LANGUAGE_PROMPT_COUNTRIES[countryCode];
    if (prompt) return {mode: "prompt", countryCode, codes: prompt.codes.slice(), region: prompt.region};
    const code = languageFromCountryCode(countryCode);
    if (code) return {mode: "auto", code, countryCode, codes: [code]};
    return {mode: "none", code: "", countryCode, codes: []};
  }

  /**
   * Site + Preferred Language default for a new patron (auto countries only).
   * Dubai/UAE returns "" so the UI can ask Arabic vs English.
   */
  function preferredUiLanguage(input = {}) {
    const plan = languagePlan(input);
    return plan.mode === "auto" ? plan.code : "";
  }

  function isNewLanguageUser(profile = {}, stored) {
    const saved = text(stored);
    if (saved) return false;
    if (text(profile.uiLanguage) || text(profile.preferredLanguage) || text(profile.languageSettings?.preferredLanguage)) return false;
    if (profile.profileCompleted || profile.createdAt) return false;
    return true;
  }

  function normalizeHeightUnit(unit) {
    const value = text(unit).toLowerCase();
    if (value === "ft" || value === "ftin" || value === "in" || value === "imperial") return "ft";
    if (value === "m" || value === "cm" || value === "metric") return "m";
    return "";
  }

  function looksLikeFeet(raw) {
    const value = text(raw);
    if (!value) return false;
    if (/['′’]|ft\b|in\b|["″]/.test(value.toLowerCase())) return true;
    if (/^\d{1,2}\s+[0-9]{1,2}$/.test(value)) return true;
    return false;
  }

  function looksLikeMeters(raw) {
    const value = text(raw).replace(",", ".");
    if (!value || looksLikeFeet(value)) return false;
    if (/^\d(?:\.\d{1,2})?\s*m$/i.test(value)) return true;
    const num = Number(value);
    return /^\d\.\d{1,2}$/.test(value) && num >= 1 && num < 3.2;
  }

  function parseFeetInches(raw) {
    const value = text(raw).replace(/[″"]/g, "").replace(/′/g, "'");
    let match = value.match(/^(\d{1,2})\s*'\s*(\d{1,2})$/);
    if (!match) match = value.match(/^(\d{1,2})\s*(?:ft|feet)\s*(\d{1,2})\s*(?:in|inch|inches)?$/i);
    if (!match) match = value.match(/^(\d{1,2})\s+(\d{1,2})$/);
    if (!match && /^\d{1,2}$/.test(value)) match = [null, value, "0"];
    if (!match) return null;
    const feet = Number(match[1]);
    const inches = Number(match[2]);
    if (!Number.isInteger(feet) || !Number.isInteger(inches)) return null;
    if (feet < 3 || feet > 8 || inches < 0 || inches > 11) return null;
    return {feet, inches, cm: Math.round((feet * 12 + inches) * 2.54)};
  }

  function parseMeters(raw) {
    const value = text(raw).toLowerCase().replace(",", ".").replace(/\s*m$/, "");
    if (!/^\d(?:\.\d{1,2})?$/.test(value)) return null;
    const meters = Number(value);
    if (!Number.isFinite(meters) || meters < 1.2 || meters > 2.51) return null;
    return {meters, cm: Math.round(meters * 100)};
  }

  function formatFeet(parsed) {
    if (!parsed) return "";
    return `${parsed.feet}'${parsed.inches}"`;
  }

  function formatMeters(parsed) {
    if (!parsed) return "";
    return (Math.round(parsed.meters * 100) / 100).toFixed(2).replace(/0$/, "").replace(/\.0$/, parsed.meters % 1 ? "" : ".0");
  }

  function metersFromCm(cm) {
    return {meters: cm / 100, cm};
  }

  function feetFromCm(cm) {
    const total = Math.round(cm / 2.54);
    let feet = Math.floor(total / 12);
    let inches = total % 12;
    if (inches === 12) { feet += 1; inches = 0; }
    return {feet, inches, cm};
  }

  function validateHeight(raw, unit) {
    const normalizedUnit = normalizeHeightUnit(unit);
    const value = text(raw);
    if (!normalizedUnit) {
      return {ok: false, error: t("portal.height.pickUnit", "Choose ft or m first, then enter your height."), unit: ""};
    }
    if (!value) return {ok: true, empty: true, unit: normalizedUnit, normalized: "", display: ""};
    if (normalizedUnit === "ft") {
      if (looksLikeMeters(value) && !looksLikeFeet(value)) {
        return {ok: false, error: t("portal.height.errorFt", "Enter height in feet and inches (for example 6'0\"). Metric values like 1.78 belong with m."), unit: "ft"};
      }
      const parsed = parseFeetInches(value);
      if (!parsed) {
        return {ok: false, error: t("portal.height.errorFt", "Enter height in feet and inches (for example 6'0\"). Metric values like 1.78 belong with m."), unit: "ft"};
      }
      const normalized = formatFeet(parsed);
      return {ok: true, unit: "ft", normalized, display: normalized, cm: parsed.cm};
    }
    if (looksLikeFeet(value)) {
      return {ok: false, error: t("portal.height.errorM", "Enter height in meters (for example 1.78). Feet and inches like 6'0\" belong with ft."), unit: "m"};
    }
    const parsed = parseMeters(value);
    if (!parsed) {
      return {ok: false, error: t("portal.height.errorM", "Enter height in meters (for example 1.78). Feet and inches like 6'0\" belong with ft."), unit: "m"};
    }
    const normalized = parsed.meters.toFixed(2);
    return {ok: true, unit: "m", normalized, display: `${normalized} m`, cm: parsed.cm};
  }

  function convertHeight(raw, fromUnit, toUnit) {
    const from = validateHeight(raw, fromUnit);
    const dest = normalizeHeightUnit(toUnit);
    if (!from.ok || from.empty || !from.cm || !dest || dest === from.unit) return null;
    if (dest === "m") {
      const parsed = metersFromCm(from.cm);
      return {unit: "m", normalized: parsed.meters.toFixed(2), display: `${parsed.meters.toFixed(2)} m`};
    }
    const parsed = feetFromCm(from.cm);
    const normalized = formatFeet(parsed);
    return {unit: "ft", normalized, display: normalized};
  }

  function heightDisplay(profile = {}) {
    const value = text(profile.height);
    if (!value) return "";
    const checked = validateHeight(value, profile.heightUnit || preferredHeightUnit(profile));
    if (checked.ok && checked.display) return checked.display;
    const unit = normalizeHeightUnit(profile.heightUnit);
    if (unit === "m" && !/\bm\b/i.test(value)) return `${value} m`;
    return value;
  }

  function validatePostal(raw, zipMode) {
    const value = text(raw).toUpperCase();
    if (!value) {
      return {
        ok: false,
        error: zipMode
          ? t("portal.pickup.zipInvalid", "Enter a valid U.S. ZIP code (12345 or 12345-6789).")
          : t("portal.pickup.postalInvalid", "Enter a valid postal code.")
      };
    }
    if (zipMode) {
      if (!ZIP_RE.test(value)) {
        return {ok: false, error: t("portal.pickup.zipInvalid", "Enter a valid U.S. ZIP code (12345 or 12345-6789).")};
      }
      return {ok: true, normalized: value, kind: "zip"};
    }
    const compact = value.replace(/\s+/g, " ");
    if (CA_POSTAL_RE.test(compact)) {
      const letters = compact.replace(/\s+/g, "");
      return {ok: true, normalized: `${letters.slice(0, 3)} ${letters.slice(3)}`, kind: "postal"};
    }
    if (!OTHER_POSTAL_RE.test(compact) || compact.length < 3) {
      return {ok: false, error: t("portal.pickup.postalInvalid", "Enter a valid postal code.")};
    }
    return {ok: true, normalized: compact, kind: "postal"};
  }

  function streetLine(parts = {}) {
    return [text(parts.streetNumber), text(parts.streetName)].filter(Boolean).join(" ").replace(/\s+/g, " ");
  }

  // One box on screen, two saved fields. Joining them always gives back the line as typed,
  // so a number written last ("Hauptstraße 5") stays in the name.
  function parseStreetLine(raw) {
    const line = text(raw).replace(/\s+/g, " ");
    const match = line.match(LEADING_HOUSE_NO_RE);
    return match ? {streetNumber: match[1], streetName: match[2]} : {streetNumber: "", streetName: line};
  }

  // Needs a name and a house number, first or last. "3rd Street" alone has no house number.
  function streetLineComplete(line) {
    const words = text(line).split(/[\s,]+/).filter(Boolean);
    return words.length > 1
      && words.some(word => /\p{L}/u.test(word))
      && words.some(word => /\p{Nd}/u.test(word) && !ORDINAL_RE.test(word));
  }

  function regionRequired(locale = {}) {
    const iso = countryCodeOf(locale.country || locale.profileCountry)
      || countryCodeOf(locale.ipCountryCode || locale.ipCountry);
    const list = root?.FLOQRGeoCatalog?.subdivisionsOf?.(iso) || [];
    return list.length > 0;
  }

  function validatePickupParts(parts = {}, locale = {}) {
    const zipMode = usesZip(locale);
    const line = streetLine(parts);
    const {streetNumber, streetName} = parseStreetLine(line);
    const city = text(parts.city);
    const region = text(parts.regionCode || parts.region);
    const postal = validatePostal(parts.postalCode, zipMode);
    const needRegion = regionRequired(locale);
    const missing = !streetLineComplete(line) || !city || !postal.ok || (needRegion && !region);
    if (missing) {
      return {
        ok: false,
        usesZip: zipMode,
        error: !postal.ok && text(parts.postalCode)
          ? postal.error
          : t("portal.pickup.addressIncomplete", "Enter street number, street name, city, state or province, and ZIP or postal code.")
      };
    }
    const composed = composePickupAddress({
      streetNumber,
      streetName,
      city,
      region,
      regionCode: text(parts.regionCode),
      postalCode: postal.normalized
    });
    return {
      ok: true,
      usesZip: zipMode,
      parts: {
        streetNumber,
        streetName,
        city,
        region,
        regionCode: text(parts.regionCode) || region,
        postalCode: postal.normalized,
        postalKind: postal.kind
      },
      composed
    };
  }

  function composePickupAddress(parts = {}) {
    const line = streetLine(parts);
    const region = text(parts.regionCode || parts.region);
    const postal = text(parts.postalCode);
    const city = text(parts.city);
    if (region && postal) {
      return [line, [city, [region, postal].filter(Boolean).join(" ")].filter(Boolean).join(", ")].filter(Boolean).join(", ");
    }
    return [line, [city, region].filter(Boolean).join(", "), postal].filter(Boolean).join(", ");
  }

  function splitPickupAddress(raw) {
    const value = text(raw);
    if (!value) return {streetNumber: "", streetName: "", city: "", region: "", postalCode: ""};
    const chunks = value.split(",").map(part => part.trim()).filter(Boolean);
    let first = chunks.shift() || "";
    // "750 3rd St., NW, Washington" and "Calle Mayor, 36, Madrid": the second piece is still the street.
    if (chunks.length > 1 && (QUADRANT_RE.test(chunks[0]) || (!/\d/.test(first) && /^\d{1,4}[A-Za-z]?$/.test(chunks[0])))) {
      first = `${first}, ${chunks.shift()}`;
    }
    const {streetNumber, streetName} = parseStreetLine(first);
    let postalCode = "";
    let city = chunks.join(", ");
    let region = "";
    if (chunks.length) {
      const last = chunks[chunks.length - 1];
      const zipMatch = last.match(/(\d{5}(?:-\d{4})?)\s*$/);
      const postalMatch = last.match(/([A-Z]\d[A-Z][ -]?\d[A-Z]\d)\s*$/i);
      const generic = last.match(/\b([A-Z0-9][A-Z0-9 \-]{2,11})\s*$/i);
      if (zipMatch) {
        postalCode = zipMatch[1];
        const leftover = last.slice(0, zipMatch.index).replace(/[,\s]+$/, "").trim();
        const prior = chunks.slice(0, -1);
        if (/^[A-Z]{2}$/.test(leftover) && prior.length) {
          region = leftover;
          city = prior.join(", ");
        } else {
          city = [prior.join(", "), leftover].filter(Boolean).join(", ");
        }
      } else if (postalMatch) {
        postalCode = postalMatch[1].toUpperCase();
        city = [chunks.slice(0, -1).join(", "), last.slice(0, postalMatch.index).replace(/[,\s]+$/, "")].filter(Boolean).join(", ");
      } else if (chunks.length > 1 && generic && !/^[A-Za-z][A-Za-z\s]+$/.test(last)) {
        postalCode = generic[1].trim();
        city = chunks.slice(0, -1).join(", ");
      }
    }
    return {streetNumber, streetName, city, region, postalCode};
  }

  function pickupFromProfile(profile = {}) {
    const structured = {
      streetNumber: text(profile.taxiStreetNumber),
      streetName: text(profile.taxiStreetName),
      city: text(profile.taxiCity || profile.city),
      region: text(profile.taxiRegion || profile.region),
      regionCode: text(profile.taxiRegionCode || profile.regionCode),
      postalCode: text(profile.taxiPostalCode)
    };
    if (structured.streetNumber || structured.streetName) return structured;
    return splitPickupAddress(profile.taxiPickupAddress || profile.pickupAddress || "");
  }

  function ipHintFromGeo(geo) {
    if (!geo || typeof geo !== "object") return {};
    return {
      ipCountry: geo.country || "",
      ipCountryCode: geo.countryCode || geo.country_code || ""
    };
  }

  async function resolveIpCountry(opts = {}) {
    const Geo = opts.geo || root?.FLOQRGeoSearch;
    if (typeof Geo?.ipLocation === "function") {
      try {
        const geo = await Geo.ipLocation({
          fetch: opts.fetch,
          storage: opts.storage,
          ipWaitMs: opts.ipWaitMs,
          ipProviderUrl: opts.ipProviderUrl
        });
        return ipHintFromGeo(geo);
      } catch (_) { /* ignore */ }
    }
    if (typeof Geo?.resolveUserLocation === "function") {
      try {
        const geo = await Geo.resolveUserLocation({
          geolocation: null,
          fetch: opts.fetch,
          storage: opts.storage,
          ipWaitMs: opts.ipWaitMs,
          ipProviderUrl: opts.ipProviderUrl
        });
        if (geo?.source === "ip") return ipHintFromGeo(geo);
      } catch (_) { /* ignore */ }
    }
    return {};
  }

    function copyCityIfEmpty(cityEl, sourceEl) {
    if (!cityEl || !sourceEl) return;
    if (text(cityEl.value)) return;
    const next = text(sourceEl.value);
    if (next) cityEl.value = next;
  }

  function setHint(el, message, isError) {
    if (!el) return;
    el.textContent = message || "";
    el.hidden = !message;
    el.classList.toggle("is-error", !!isError && !!message);
  }

  function applyPostalLabel(labelEl, inputEl, zipMode) {
    const copy = zipMode
      ? t("portal.field.zip", "ZIP")
      : t("portal.field.postalCode", "Postal code");
    if (labelEl) {
      labelEl.textContent = copy;
      labelEl.setAttribute("data-i18n", zipMode ? "portal.field.zip" : "portal.field.postalCode");
    }
    if (inputEl) {
      inputEl.placeholder = zipMode ? "20005" : "K1A 0B1";
      inputEl.autocomplete = zipMode ? "postal-code" : "postal-code";
      inputEl.inputMode = zipMode ? "numeric" : "text";
      inputEl.maxLength = zipMode ? 10 : 12;
      inputEl.setAttribute("aria-label", copy);
    }
  }

  function bindHeightFields(opts = {}) {
    const unitEl = typeof opts.unit === "string" ? byId(opts.unit) : opts.unit;
    const heightEl = typeof opts.height === "string" ? byId(opts.height) : opts.height;
    const hintEl = typeof opts.hint === "string" ? byId(opts.hint) : opts.hint;
    if (!unitEl || !heightEl) return {validate: () => ({ok: true, empty: true})};

    function locale() {
      return typeof opts.locale === "function" ? (opts.locale() || {}) : (opts.locale || {});
    }

    function syncPlaceholder() {
      const unit = normalizeHeightUnit(unitEl.value);
      heightEl.disabled = !unit;
      heightEl.placeholder = unit === "ft"
        ? t("portal.height.placeholderFt", "6'0\"")
        : t("portal.height.placeholderM", "1.78");
      if (!unit) setHint(hintEl, t("portal.height.pickUnit", "Choose ft or m first, then enter your height."), false);
    }

    function showLive() {
      const unit = normalizeHeightUnit(unitEl.value);
      if (!unit) {
        syncPlaceholder();
        return {ok: false, error: t("portal.height.pickUnit", "Choose ft or m first, then enter your height.")};
      }
      const result = validateHeight(heightEl.value, unit);
      if (result.empty) {
        setHint(hintEl, "", false);
        return result;
      }
      setHint(hintEl, result.ok ? "" : result.error, !result.ok);
      return result;
    }

    if (!unitEl.dataset.userSelected) {
      unitEl.value = preferredHeightUnit(locale());
    }
    syncPlaceholder();

    unitEl.addEventListener("change", () => {
      const nextUnit = normalizeHeightUnit(unitEl.value);
      const prevUnit = normalizeHeightUnit(unitEl.dataset.prevUnit || "");
      unitEl.dataset.userSelected = "true";
      if (prevUnit && nextUnit && prevUnit !== nextUnit && text(heightEl.value)) {
        const converted = convertHeight(heightEl.value, prevUnit, nextUnit);
        if (converted) heightEl.value = converted.normalized;
        else if (!validateHeight(heightEl.value, nextUnit).ok) heightEl.value = "";
      }
      unitEl.dataset.prevUnit = nextUnit;
      syncPlaceholder();
      showLive();
    });
    unitEl.dataset.prevUnit = normalizeHeightUnit(unitEl.value);
    heightEl.addEventListener("input", showLive);
    heightEl.addEventListener("blur", () => {
      const result = showLive();
      if (result.ok && result.normalized) heightEl.value = result.normalized;
    });

    return {
      validate(required) {
        const result = showLive();
        if (required && (result.empty || !normalizeHeightUnit(unitEl.value))) {
          const error = t("portal.height.pickUnit", "Choose ft or m first, then enter your height.");
          setHint(hintEl, error, true);
          return {ok: false, error};
        }
        return result;
      },
      syncPlaceholder,
      setLocale(next, opts = {}) {
        const loc = next || locale();
        const countryRaw = text(loc.country || loc.profileCountry);
        // Country typing always drives the default (US → ft, else m).
        // Skip only a late IP lookup after the patron already picked a unit with no country yet.
        if (!opts.fromCountry && unitEl.dataset.userSelected && !countryRaw) {
          syncPlaceholder();
          return;
        }
        const nextUnit = preferredHeightUnit(loc);
        const prevUnit = normalizeHeightUnit(unitEl.value);
        if (prevUnit && nextUnit && prevUnit !== nextUnit && text(heightEl.value)) {
          const converted = convertHeight(heightEl.value, prevUnit, nextUnit);
          if (converted) heightEl.value = converted.normalized;
          else if (!validateHeight(heightEl.value, nextUnit).ok) heightEl.value = "";
        }
        unitEl.value = nextUnit;
        unitEl.dataset.prevUnit = nextUnit;
        syncPlaceholder();
      },
      fill(data = {}) {
        const storedUnit = normalizeHeightUnit(data.unit);
        const nextUnit = storedUnit || preferredHeightUnit(data.locale || locale());
        if (storedUnit) unitEl.dataset.userSelected = "true";
        unitEl.value = nextUnit;
        unitEl.dataset.prevUnit = nextUnit;
        if (data.value != null) heightEl.value = text(data.value);
        syncPlaceholder();
        showLive();
      }
    };
  }

  function bindPickupFields(opts = {}) {
    const ids = opts.ids || {};
    const streetEl = byId(ids.street);
    const cityEl = byId(ids.city);
    const regionEl = ids.region ? byId(ids.region) : null;
    const regionTextEl = ids.regionText ? byId(ids.regionText) : null;
    const postalEl = byId(ids.postal);
    const composedEl = ids.composed ? byId(ids.composed) : null;
    const labelEl = ids.postalLabel ? byId(ids.postalLabel) : (postalEl?.previousElementSibling || null);
    const hintEl = ids.hint ? byId(ids.hint) : null;
    if (!streetEl || !cityEl || !postalEl) {
      return {validate: () => ({ok: false, error: "missing fields"}), read: () => ({}), fill() {}};
    }

    function locale() {
      return typeof opts.locale === "function" ? (opts.locale() || {}) : (opts.locale || {});
    }

    function paintPostal() {
      applyPostalLabel(labelEl, postalEl, usesZip(locale()));
    }

    function readRegion() {
      if (regionEl && !regionEl.hidden && regionEl.options && regionEl.options.length) {
        const code = text(regionEl.value);
        const iso = countryCodeOf(locale().country || locale().profileCountry);
        const hit = root?.FLOQRGeoCatalog?.regionOf?.(iso, code);
        return {regionCode: code, region: hit ? hit[1] : code};
      }
      const typed = text(regionTextEl?.value);
      return {regionCode: "", region: typed};
    }

    function read() {
      const region = readRegion();
      return {
        ...parseStreetLine(streetEl.value),
        city: cityEl.value,
        region: region.region,
        regionCode: region.regionCode,
        postalCode: postalEl.value
      };
    }

    function fill(parts = {}) {
      const next = {
        streetNumber: text(parts.streetNumber),
        streetName: text(parts.streetName),
        city: text(parts.city),
        region: text(parts.region || parts.regionCode),
        regionCode: text(parts.regionCode),
        postalCode: text(parts.postalCode)
      };
      if (!next.streetNumber && !next.streetName && parts.address) {
        Object.assign(next, splitPickupAddress(parts.address));
      }
      streetEl.value = streetLine(next);
      cityEl.value = next.city;
      postalEl.value = next.postalCode;
      const iso = countryCodeOf(locale().country || locale().profileCountry);
      if (regionEl && regionEl.options && regionEl.options.length) {
        const hit = root?.FLOQRGeoCatalog?.regionOf?.(iso, next.regionCode || next.region);
        regionEl.value = hit ? hit[0] : "";
      }
      if (regionTextEl && (regionTextEl.hidden === false || regionEl?.hidden)) {
        regionTextEl.value = next.region || next.regionCode;
      }
      if (composedEl) composedEl.value = composePickupAddress(next);
    }

    function validate(required) {
      paintPostal();
      const snapshot = read();
      const blank = !text(streetEl.value) && !text(postalEl.value) && !text(cityEl.value)
        && !text(snapshot.region) && !text(snapshot.regionCode);
      const result = validatePickupParts(snapshot, locale());
      if (!required && blank) {
        setHint(hintEl, "", false);
        if (composedEl) composedEl.value = "";
        return {ok: true, empty: true, composed: "", parts: snapshot};
      }
      setHint(hintEl, result.ok ? "" : result.error, !result.ok);
      if (composedEl) composedEl.value = result.ok ? result.composed : composePickupAddress(snapshot);
      return result;
    }

    [streetEl, cityEl, postalEl, regionEl, regionTextEl].filter(Boolean).forEach(el => {
      el.addEventListener("input", () => validate(false));
      el.addEventListener("change", () => validate(false));
      el.addEventListener("blur", () => validate(false));
    });
    paintPostal();

    return {validate, read, fill, paintPostal};
  }

  return {
    countryCodeOf,
    isUnitedStates,
    isCanada,
    usesFeetInches,
    usesZip,
    preferredHeightUnit,
    preferredUiLanguage,
    languagePlan,
    languageFromCountryCode,
    isNewLanguageUser,
    LANG_BY_COUNTRY,
    LANGUAGE_PROMPT_COUNTRIES,
    normalizeHeightUnit,
    validateHeight,
    convertHeight,
    heightDisplay,
    validatePickupParts,
    composePickupAddress,
    splitPickupAddress,
    pickupFromProfile,
    resolveIpCountry,
    bindHeightFields,
    bindPickupFields,
    applyPostalLabel
  };
});

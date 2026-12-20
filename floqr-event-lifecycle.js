/* floqr-event-lifecycle.js — one rule for "is this event current?" on every public surface.
 *
 * Used by patron search (index.html / patron-app.js), the AI assistant results and the club
 * public page (club-profile-app.js). Server twin: functions/discovery-normalize.js eventEndMs
 * and functions/club-public-feed-core.js. Keep the three in step.
 *
 * Rule: an event is current until its end. End = eventEndIso when set (date-only crawl events
 * carry the end of the local day), else eventStartIso + 12 h, else the eventDate day + 12 h
 * past UTC midnight (no zone known, so it stays visible until the day is over everywhere).
 * Retired / removed / deleted / cancelled / inactive events are never public.
 */
(function (root) {
  "use strict";

  var GRACE_MS = 12 * 60 * 60 * 1000;
  var HIDDEN_STATUS = {deleted: 1, cancelled: 1, canceled: 1, rejected: 1, draft: 1, removed: 1};
  var HIDDEN_LIFECYCLE = {retired: 1, removed: 1};

  function toMs(value) {
    if (!value) return NaN;
    if (typeof value.toMillis === "function") return value.toMillis();
    if (typeof value.toDate === "function") return value.toDate().getTime();
    if (typeof value === "object" && isFinite(value.seconds)) return value.seconds * 1000;
    if (typeof value === "object" && isFinite(value._seconds)) return value._seconds * 1000;
    var ms = Date.parse(String(value));
    return isFinite(ms) ? ms : NaN;
  }

  function dateOnly(event) {
    var raw = String((event && (event.eventDate || event.date || event.startDate)) || "").trim();
    return /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : "";
  }

  /** Start in ms for ordering; NaN when the event has no usable date. */
  function startMs(event) {
    event = event || {};
    var ms = toMs(event.eventStartIso || event.startsAt);
    if (isFinite(ms)) return ms;
    var day = dateOnly(event);
    if (day) {
      var time = String(event.eventTime || "").match(/^(\d{1,2}):(\d{2})/);
      return Date.parse(day + "T" + (time ? (time[1].length === 1 ? "0" : "") + time[1] + ":" + time[2] : "12:00") + ":00Z");
    }
    return toMs(event.eventDate || event.date || event.startDate);
  }

  /** Last moment the event counts as current; NaN when undated. */
  function endMs(event) {
    event = event || {};
    var end = toMs(event.eventEndIso || event.endsAt);
    if (isFinite(end)) return end;
    var start = toMs(event.eventStartIso || event.startsAt);
    if (isFinite(start)) return start + GRACE_MS;
    var day = dateOnly(event);
    if (day) return Date.parse(day + "T23:59:59Z") + GRACE_MS;
    var other = toMs(event.eventDate || event.date || event.startDate);
    return isFinite(other) ? other + GRACE_MS : NaN;
  }

  function isHidden(event) {
    event = event || {};
    var status = String(event.status || "").toLowerCase();
    var life = String(event.lifecycleStatus || "").toLowerCase();
    return !!HIDDEN_STATUS[status] || !!HIDDEN_LIFECYCLE[life] || event.active === false;
  }

  /** "upcoming" | "past" | "undated" | "hidden" */
  function lifecycle(event, now) {
    if (isHidden(event)) return "hidden";
    var end = endMs(event);
    if (!isFinite(end)) return String((event || {}).lifecycleStatus || "").toLowerCase() === "past" ? "past" : "undated";
    return end < (now == null ? Date.now() : now) ? "past" : "upcoming";
  }

  /** Search and listings: only current or future events, never undated crawl leftovers marked past. */
  function isCurrentOrUpcoming(event, now) {
    var life = lifecycle(event, now);
    return life === "upcoming" || life === "undated";
  }

  /* ---- Reviewer-typed dates (Master Admin publish). Server twin: discovery-normalize.js ---- */

  var COUNTRY_ZONES = {
    "france": "Europe/Paris", "monaco": "Europe/Monaco", "monte carlo": "Europe/Monaco",
    "united kingdom": "Europe/London", "uk": "Europe/London", "england": "Europe/London",
    "spain": "Europe/Madrid", "italy": "Europe/Rome", "germany": "Europe/Berlin", "netherlands": "Europe/Amsterdam",
    "belgium": "Europe/Brussels", "portugal": "Europe/Lisbon", "switzerland": "Europe/Zurich", "ireland": "Europe/Dublin",
    "greece": "Europe/Athens", "united arab emirates": "Asia/Dubai", "uae": "Asia/Dubai", "singapore": "Asia/Singapore",
    "peru": "America/Lima", "colombia": "America/Bogota", "nigeria": "Africa/Lagos", "ghana": "Africa/Accra",
    "south africa": "Africa/Johannesburg", "japan": "Asia/Tokyo", "thailand": "Asia/Bangkok"
  };

  function validZone(zone) {
    if (!zone) return false;
    try { new Intl.DateTimeFormat("en-US", {timeZone: zone}); return true; } catch (e) { return false; }
  }

  /** Venue zone: single-zone countries win over a stored zone (old rows defaulted to New York). */
  function zoneFor(record) {
    record = record || {};
    var key = String(record.country || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
    if (COUNTRY_ZONES[key]) return COUNTRY_ZONES[key];
    if (validZone(record.eventTimeZone)) return record.eventTimeZone;
    if (validZone(record.timeZone)) return record.timeZone;
    return "UTC";
  }

  function offsetMs(utcMs, zone) {
    var parts = {};
    new Intl.DateTimeFormat("en-US", {timeZone: zone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit"})
      .formatToParts(new Date(utcMs)).forEach(function (p) { parts[p.type] = p.value; });
    return Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour % 24, +parts.minute, +parts.second) - Math.floor(utcMs / 1000) * 1000;
  }

  function to24h(text) {
    var m = String(text || "").trim().replace(/\s*UTC$/i, "").match(/^(\d{1,2})(?:[:h.](\d{2}))?\s*(am|pm)?$/i);
    if (!m) return "";
    var h = Number(m[1]), min = Number(m[2] || 0), ap = (m[3] || "").toLowerCase();
    if (ap === "pm" && h < 12) h += 12;
    if (ap === "am" && h === 12) h = 0;
    if (h > 23 || min > 59) return "";
    return (h < 10 ? "0" : "") + h + ":" + (min < 10 ? "0" : "") + min;
  }

  /**
   * Local date + time at the venue → canonical event date fields.
   * @returns {{eventDate, eventTime, eventDay, eventTimeZone, eventStartIso, eventEndIso}|null}
   */
  function localDateFields(date, time, zone) {
    var day = String(date || "").trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
    zone = validZone(zone) ? zone : "UTC";
    var hhmm = to24h(time);
    var ymd = day.split("-").map(Number);
    var toUtc = function (hm, sec) {
      var hmParts = hm.split(":").map(Number);
      var guess = Date.UTC(ymd[0], ymd[1] - 1, ymd[2], hmParts[0], hmParts[1], sec || 0);
      var utc = guess - offsetMs(guess, zone);
      return guess - offsetMs(utc, zone);
    };
    var start = toUtc(hhmm || "00:00", 0);
    var weekdays = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
    return {
      eventDate: day,
      eventTime: hhmm,
      eventDay: weekdays[new Date(day + "T12:00:00Z").getUTCDay()],
      eventTimeZone: zone,
      eventStartIso: new Date(start).toISOString(),
      eventEndIso: hhmm ? "" : new Date(toUtc("23:59", 59)).toISOString()
    };
  }

  /** A known UTC instant → local date / time / weekday at the venue. */
  function instantDateFields(iso, zone, endIso) {
    var ms = Date.parse(String(iso || ""));
    if (!isFinite(ms)) return null;
    zone = validZone(zone) ? zone : "UTC";
    var parts = {};
    new Intl.DateTimeFormat("en-US", {timeZone: zone, hourCycle: "h23", weekday: "long", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit"})
      .formatToParts(new Date(ms)).forEach(function (p) { parts[p.type] = p.value; });
    return {
      eventDate: parts.year + "-" + parts.month + "-" + parts.day,
      eventTime: (parts.hour === "24" ? "00" : parts.hour) + ":" + parts.minute,
      eventDay: parts.weekday,
      eventTimeZone: zone,
      eventStartIso: new Date(ms).toISOString(),
      eventEndIso: endIso || ""
    };
  }

  /* ---- Display (patron cards, club page, Master Admin). Stored eventDate stays YYYY-MM-DD. ---- */

  /** Local event day YYYY-MM-DD: eventDate when set, else eventStartIso shown at the venue. */
  function localDay(event) {
    var day = dateOnly(event);
    if (day) return day;
    var iso = (event || {}).eventStartIso;
    var fields = iso ? instantDateFields(iso, zoneFor(event)) : null;
    return fields ? fields.eventDate : "";
  }

  /**
   * "Sat, Jul 25" in the reader's language, with the year when it is not this year.
   * opts.weekday === false drops the weekday (cards that already show it). Undated → raw text or "".
   */
  function displayDate(event, locale, opts, now) {
    opts = opts || {};
    var day = localDay(event);
    if (!day) return String((event && (event.eventDate || event.date)) || "");
    var date = new Date(day + "T12:00:00Z");
    var thisYear = new Date(now == null ? Date.now() : now).getUTCFullYear();
    var fmt = {timeZone: "UTC", month: "short", day: "numeric"};
    if (opts.weekday !== false) fmt.weekday = "short";
    if (date.getUTCFullYear() !== thisYear || opts.year) fmt.year = "numeric";
    try { return new Intl.DateTimeFormat(locale || "en-US", fmt).format(date); } catch (e) {
      return new Intl.DateTimeFormat("en-US", fmt).format(date);
    }
  }

  /** "9:30 PM" (en-US) / "21:30" (de) from eventTime ("21:30" or "9:30 PM"); other text is returned as is. */
  function displayTime(event, locale) {
    var raw = String((event && event.eventTime) || "").trim();
    var hhmm = to24h(raw);
    if (!hhmm) return raw;
    var p = hhmm.split(":");
    var d = new Date(Date.UTC(2000, 0, 1, Number(p[0]), Number(p[1])));
    try { return new Intl.DateTimeFormat(locale || "en-US", {timeZone: "UTC", hour: "numeric", minute: "2-digit"}).format(d); } catch (e) {
      return raw;
    }
  }

  var api = {
    zoneFor: zoneFor,
    instantDateFields: instantDateFields,
    localDateFields: localDateFields,
    GRACE_MS: GRACE_MS,
    startMs: startMs,
    endMs: endMs,
    isHidden: isHidden,
    lifecycle: lifecycle,
    isCurrentOrUpcoming: isCurrentOrUpcoming,
    localDay: localDay,
    displayDate: displayDate,
    displayTime: displayTime
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.FLOQREventLifecycle = api;
})(typeof window !== "undefined" ? window : null);

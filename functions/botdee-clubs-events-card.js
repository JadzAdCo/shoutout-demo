/* BOT DEE Clubs and Events SMARTview cards (Design canvas boards 5 and 6, Jan 2027).

   Pure payload builders: no network, no database. The caller passes records it already
   loaded. Clubs sit at one fixed venue; events can be at any venue and be any category
   (comedy, concert, club night), so they are two different card types.

   Rules kept here:
   - Never assume. An event request with a date the builder cannot resolve returns
     {needsDate: true} so BOT DEE asks, instead of guessing a day.
   - An empty result returns {empty: true} and no card.
   - Every mini card has the same shape, so the phone and desktop renderers share one look.
   - No patron data. Only venue and event records. */
"use strict";

const EDM_GENRES = Object.freeze(["edm", "electronic", "techno", "house", "electro", "trance", "drum and bass", "dnb", "dubstep", "deep house", "tech house", "afterhours"]);
const MAX_CARDS = 4;

function norm(value) {
  return String(value == null ? "" : value).normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^\p{L}\p{N} ]+/gu, " ").replace(/\s+/g, " ").trim();
}


/* Words patrons use in the 11 supported languages, mapped to the English names the records use.
   Both sides go through norm(), so accents and case never matter. Anything not listed falls
   back to a plain text match on the patron's own word, as before. */
const GENRE_ALIASES = Object.freeze({
  edm: ["elektronische musik", "musique electronique", "musica electronica", "musica elettronica", "elektronische muziek", "muzyka elektroniczna", "musica eletronica", "электронная музыка", "ηλεκτρονικη μουσικη", "الكترونية", "электроника", "elektro"],
  techno: ["техно", "τεχνο", "تكنو"],
  house: ["хаус", "χαουζ", "هاوس"],
  "hip hop": ["hiphop", "rap", "хип хоп", "хип-хоп", "χιπ χοπ", "هيب هوب"],
  jazz: ["джаз", "τζαζ", "جاز"],
  rock: ["рок", "ροκ", "روك"],
  latin: ["latino", "latina", "латино", "λατινο", "لاتيني"]
});
const CATEGORY_ALIASES = Object.freeze({
  music: ["musique", "musica", "musik", "muziek", "muzyka", "konzert", "concert", "concierto", "concerto", "koncert", "konsert", "музыка", "концерт", "μουσικη", "συναυλια", "موسيقى", "حفلة موسيقية", "حفل", "live"],
  comedy: ["comedie", "komodie", "humour", "spectacle d humour", "stand up", "standup", "comedia", "humor", "monologo", "kabarett", "commedia", "cabaret", "komedia", "komedie", "комедия", "стендап", "стенд ап", "юмор", "κωμωδια", "σταντ απ", "كوميديا", "ستاند اب", "ستاند آب"],
  "club night": ["soiree", "soiree club", "fiesta", "party", "festa", "clubnacht", "nuit club", "noche de club", "serata", "impreza", "feest", "вечеринка", "βραδια", "ليلة"]
});

/** Return the canonical English key for a word the patron typed, or the normalised word itself. */
function canon(table, word) {
  const w = norm(word);
  if (!w) return "";
  for (const key of Object.keys(table)) {
    if (norm(key) === w || table[key].some(a => norm(a) === w)) return key;
  }
  return w;
}

/** Does a venue or event genre match what the patron asked for? "EDM" covers its sub-genres. */
function genreMatches(recordGenres, wanted) {
  const want = canon(GENRE_ALIASES, wanted);
  if (!want) return true;
  const have = (Array.isArray(recordGenres) ? recordGenres : [recordGenres]).map(norm).filter(Boolean);
  if (!have.length) return false;
  if (want === "edm" || want === "electronic" || want === "electronic dance music") {
    return have.some(g => EDM_GENRES.includes(g));
  }
  return have.some(g => g === want || g.includes(want) || want.includes(g));
}

function hoursLabel(open, close) {
  return open && close ? `${open} to ${close}` : "";
}

/** Status dot for the right-hand box: open, closed, private event, unknown. */
function clubStatus(venue) {
  if (venue.closedReason === "private_event") return {dot: "amber", line1: "Closed: private event"};
  if (venue.closedToday || venue.status === "closed") return {dot: "red", line1: "Closed today"};
  const label = hoursLabel(venue.opensAt, venue.closesAt);
  if (label) return {dot: "green", line1: `Open ${label}`};
  return {dot: "grey", line1: "Hours not confirmed"};
}

function clubMini(venue) {
  const st = clubStatus(venue);
  const genre = (Array.isArray(venue.genres) ? venue.genres : [venue.genre]).filter(Boolean)[0] || "";
  return {
    id: String(venue.id || ""),
    name: String(venue.name || ""),
    subtitle: [venue.city, venue.country].filter(Boolean).join(", "),
    picture: {shape: "circle", url: venue.logoUrl || "", icon: "building"},
    statusDot: st.dot,
    line1: st.line1,
    line2: venue.djTonight ? `DJ ${venue.djTonight}` : (venue.specialEvent || "No DJ listed"),
    chip: genre || "No genre",
    actions: ["visit_page", "vip_reserv", "vip_pass", "shoutout", "contact", "website"],
    opens: {view: "venue", id: String(venue.id || "")}
  };
}

function buildClubsCard({city, genre, venues, limit} = {}) {
  const rows = (Array.isArray(venues) ? venues : []).filter(v => v && v.name && genreMatches(v.genres || v.genre, genre));
  if (!rows.length) return {empty: true, city: String(city || ""), genre: String(genre || "")};
  const count = rows.length;
  const max = Math.max(1, Number(limit) || MAX_CARDS);
  return {
    type: "clubs",
    title: `Clubs in ${city}`,
    city: String(city || ""),
    count,
    filters: [
      {id: "genre", label: genre ? String(genre) : "All music", active: !!genre},
      {id: "open_tonight", label: "Open tonight", active: false}
    ],
    cards: rows.slice(0, max).map(clubMini),
    more: count > max ? {label: genre ? `See all ${count} ${genre} clubs in ${city}` : `See all ${count} clubs in ${city}`, popout: true} : null
  };
}

/* ---------- events ---------- */

const DAY_MS = 86400000;

/** Resolve a language-neutral dateKind into [from, to). Returns null when it cannot be resolved. */
function dateWindow(dateKind, now) {
  const n = now instanceof Date ? now : new Date(now || Date.now());
  // "Tonight" runs from 06:00 today to 06:00 tomorrow, so a show that ends at 02:00 still counts.
  const start = new Date(n.getFullYear(), n.getMonth(), n.getDate(), 6, 0, 0, 0);
  const from = n.getHours() < 6 ? new Date(start.getTime() - DAY_MS) : start;
  if (dateKind === "tonight") return {from, to: new Date(from.getTime() + DAY_MS), label: "Tonight"};
  if (dateKind === "tomorrow") return {from: new Date(from.getTime() + DAY_MS), to: new Date(from.getTime() + 2 * DAY_MS), label: "Tomorrow"};
  return null;
}

function categoryMatches(ev, wanted) {
  const want = canon(CATEGORY_ALIASES, wanted);
  if (!want) return true;
  const have = [ev.category, ev.genre].map(norm).filter(Boolean);
  if (want === "music") return have.some(h => ["music", "concert", "club night", "dj"].includes(h)) || !!ev.genre && norm(ev.category) !== "comedy";
  return have.some(h => h === want || h.includes(want));
}

function timeLabel(ev) {
  const t = d => {
    const x = new Date(d);
    return Number.isNaN(x.getTime()) ? "" : `${String(x.getHours()).padStart(2, "0")}:${String(x.getMinutes()).padStart(2, "0")}`;
  };
  const a = t(ev.start);
  const b = ev.end ? t(ev.end) : "";
  return a && b ? `${a} to ${b}` : (a || "Time not confirmed");
}

function eventMini(ev) {
  const status = String(ev.ticketStatus || "");
  const dot = status === "few_left" ? "amber" : status === "sold_out" ? "red" : "green";
  const chipText = {tickets: "Tickets", few_left: "Few left", sold_out: "Sold out", free: "Free entry"}[status] || "";
  return {
    id: String(ev.id || ""),
    name: String(ev.name || ""),
    subtitle: [ev.venueName, ev.city].filter(Boolean).join(", "),
    picture: {shape: "square", url: ev.imageUrl || "", icon: norm(ev.category) === "comedy" ? "mic" : "note"},
    statusDot: dot,
    line1: timeLabel(ev),
    line2: chipText,
    chip: ev.category || ev.genre || "Event",
    actions: ["event_page", "event_ticket", "vip_table", "shoutout", "contact", "calendar"],
    opens: {view: "event", id: String(ev.id || "")}
  };
}

function buildEventsCard({city, category, dateKind, events, now, limit} = {}) {
  const kind = String(dateKind || "none");
  const win = dateWindow(kind, now);
  if (!win) return {needsDate: true, city: String(city || ""), dateKind: kind};
  const rows = (Array.isArray(events) ? events : [])
    .filter(e => e && e.name && e.venueName && categoryMatches(e, category))
    .filter(e => {
      const s = new Date(e.start).getTime();
      return Number.isFinite(s) && s >= win.from.getTime() && s < win.to.getTime();
    })
    .sort((a, b) => new Date(a.start) - new Date(b.start));
  if (!rows.length) return {empty: true, city: String(city || ""), category: String(category || ""), dateKind: kind};
  const max = Math.max(1, Number(limit) || MAX_CARDS);
  return {
    type: "events",
    title: `Events in ${city}`,
    city: String(city || ""),
    count: rows.length,
    countLabel: `${rows.length} ${win.label.toLowerCase()}`,
    filters: [
      {id: "date", label: win.label, active: true},
      {id: "category", label: category ? String(category) : "All music and shows", active: !!category},
      {id: "free", label: "Free", active: false}
    ],
    cards: rows.slice(0, max).map(eventMini),
    more: rows.length > max ? {label: `See all ${rows.length} events ${win.label.toLowerCase()}`, popout: true} : null
  };
}

module.exports = {canon, GENRE_ALIASES, CATEGORY_ALIASES, EDM_GENRES, MAX_CARDS, genreMatches, clubStatus, dateWindow, buildClubsCard, buildEventsCard};

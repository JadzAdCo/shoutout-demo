/**
 * Room SMARTreservation venue step (s3.4.011).
 *
 * BOT DEE already fills in a Room SMARTreservation from what the patron says. This step decides what happens
 * with the venue part of the request:
 *   - The named venue takes VIP reserV (it has a floorplan)  → the room carries on as before.
 *   - The named venue exists in FLOQR but has no floorplan    → "Sorry {name}, this feature is not available yet
 *                                                               at this venue." plus the closest venues that do.
 *   - The named venue is not found                            → ask the patron to spell it (voice) or type it
 *                                                               again (text). After three misses, show venues.
 *   - No venue named at all                                   → the 3 closest VIP reserV venues to the patron
 *                                                               (GPS, else IP estimate; sent by the chat page).
 * Pure helpers here; Firestore access is passed in, so the step is unit-tested without Firebase.
 */
"use strict";

const NEAREST_LIMIT = 3;
const MAX_SPELL_TRIES = 3;
const LANGS = ["en", "de", "fr", "es", "it", "pt", "ru", "el", "pl", "nl", "ar"];

const TEXT = Object.freeze({
  sorry: {
    en: "Sorry {name}, this feature is not available yet at this venue.",
    de: "Sorry {name}, diese Funktion ist an dieser Location noch nicht verfügbar.",
    fr: "Désolé {name}, cette fonctionnalité n'est pas encore disponible dans cet établissement.",
    es: "Lo siento, {name}, esta función aún no está disponible en este local.",
    it: "Mi dispiace {name}, questa funzione non è ancora disponibile in questo locale.",
    pt: "Desculpe, {name}, este recurso ainda não está disponível neste local.",
    ru: "Извини, {name}, эта функция пока недоступна в этом заведении.",
    el: "Συγγνώμη {name}, αυτή η λειτουργία δεν είναι ακόμα διαθέσιμη σε αυτό το μαγαζί.",
    pl: "Przepraszam, {name}, ta funkcja nie jest jeszcze dostępna w tym lokalu.",
    nl: "Sorry {name}, deze functie is nog niet beschikbaar op deze locatie.",
    ar: "عذرًا يا {name}، هذه الميزة غير متاحة بعد في هذا المكان."
  },
  notFound: {
    en: "I couldn't find a club called “{query}”.",
    de: "Ich konnte keinen Club namens „{query}“ finden.",
    fr: "Je n'ai trouvé aucun club nommé « {query} ».",
    es: "No encontré ningún club llamado «{query}».",
    it: "Non ho trovato nessun locale chiamato «{query}».",
    pt: "Não encontrei nenhum clube chamado “{query}”.",
    ru: "Я не нашёл клуб под названием «{query}».",
    el: "Δεν βρήκα κλαμπ με το όνομα «{query}».",
    pl: "Nie znalazłem klubu o nazwie „{query}”.",
    nl: "Ik kon geen club vinden met de naam ‘{query}’.",
    ar: "لم أجد ناديًا باسم «{query}»."
  },
  spellVoice: {
    en: "Can you spell it for me, letter by letter? You can also type it in the chat.",
    de: "Kannst du ihn mir Buchstabe für Buchstabe buchstabieren? Du kannst ihn auch in den Chat tippen.",
    fr: "Peux-tu me l'épeler, lettre par lettre ? Tu peux aussi le taper dans le chat.",
    es: "¿Me lo deletreas, letra por letra? También puedes escribirlo en el chat.",
    it: "Puoi farmi lo spelling, lettera per lettera? Puoi anche scriverlo nella chat.",
    pt: "Pode soletrar para mim, letra por letra? Você também pode digitar no chat.",
    ru: "Можешь продиктовать название по буквам? Или напиши его в чате.",
    el: "Μπορείς να μου το συλλαβίσεις, γράμμα γράμμα; Μπορείς επίσης να το γράψεις στη συνομιλία.",
    pl: "Możesz przeliterować nazwę, litera po literze? Możesz też wpisać ją na czacie.",
    nl: "Kun je het voor me spellen, letter voor letter? Je kunt het ook in de chat typen.",
    ar: "هل يمكنك تهجئته لي حرفًا حرفًا؟ يمكنك أيضًا كتابته في الدردشة."
  },
  spellText: {
    en: "Can you type the name again, exactly as it's spelled?",
    de: "Kannst du den Namen noch einmal genau so eintippen, wie er geschrieben wird?",
    fr: "Peux-tu retaper le nom, exactement comme il s'écrit ?",
    es: "¿Puedes escribir el nombre otra vez, tal como se escribe?",
    it: "Puoi riscrivere il nome, esattamente come si scrive?",
    pt: "Pode digitar o nome de novo, exatamente como se escreve?",
    ru: "Можешь ещё раз написать название точно так, как оно пишется?",
    el: "Μπορείς να γράψεις ξανά το όνομα, ακριβώς όπως γράφεται;",
    pl: "Możesz wpisać nazwę jeszcze raz, dokładnie tak, jak się pisze?",
    nl: "Kun je de naam nog eens typen, precies zoals hij gespeld wordt?",
    ar: "هل يمكنك كتابة الاسم مرة أخرى كما يُكتب تمامًا؟"
  },
  stillNotFound: {
    en: "I still couldn't find “{query}”.",
    de: "Ich konnte „{query}“ immer noch nicht finden.",
    fr: "Je ne trouve toujours pas « {query} ».",
    es: "Sigo sin encontrar «{query}».",
    it: "Non trovo ancora «{query}».",
    pt: "Ainda não encontrei “{query}”.",
    ru: "Я всё ещё не нашёл «{query}».",
    el: "Ακόμα δεν βρήκα το «{query}».",
    pl: "Nadal nie mogę znaleźć „{query}”.",
    nl: "Ik kan ‘{query}’ nog steeds niet vinden.",
    ar: "ما زلت لا أجد «{query}»."
  },
  whichVenue: {
    en: "Which venue would you like?",
    de: "Welche Location möchtest du?",
    fr: "Quel établissement veux-tu ?",
    es: "¿Qué local quieres?",
    it: "Quale locale preferisci?",
    pt: "Qual casa você quer?",
    ru: "Какое заведение тебе нужно?",
    el: "Ποιο μαγαζί θέλεις;",
    pl: "Który lokal wybierasz?",
    nl: "Welke locatie wil je?",
    ar: "أي مكان تريد؟"
  },
  listNear: {
    en: "Here are the closest venues that take VIP reserV.",
    de: "Hier sind die nächstgelegenen Locations mit VIP reserV.",
    fr: "Voici les établissements les plus proches qui acceptent VIP reserV.",
    es: "Estos son los locales más cercanos que aceptan VIP reserV.",
    it: "Ecco i locali più vicini che accettano VIP reserV.",
    pt: "Aqui estão as casas mais próximas que aceitam VIP reserV.",
    ru: "Вот ближайшие заведения с VIP reserV.",
    el: "Αυτά είναι τα πιο κοντινά μαγαζιά που δέχονται VIP reserV.",
    pl: "Oto najbliższe lokale, które obsługują VIP reserV.",
    nl: "Dit zijn de dichtstbijzijnde locaties die VIP reserV aanbieden.",
    ar: "هذه أقرب الأماكن التي تدعم VIP reserV."
  },
  listAny: {
    en: "Here are venues that take VIP reserV.",
    de: "Hier sind Locations mit VIP reserV.",
    fr: "Voici des établissements qui acceptent VIP reserV.",
    es: "Estos son locales que aceptan VIP reserV.",
    it: "Ecco i locali che accettano VIP reserV.",
    pt: "Aqui estão casas que aceitam VIP reserV.",
    ru: "Вот заведения с VIP reserV.",
    el: "Αυτά είναι μαγαζιά που δέχονται VIP reserV.",
    pl: "Oto lokale, które obsługują VIP reserV.",
    nl: "Dit zijn locaties die VIP reserV aanbieden.",
    ar: "هذه أماكن تدعم VIP reserV."
  },
  didYouMean: {
    en: "I think you meant “{name}”.",
    de: "Ich glaube, du meinst „{name}“.",
    fr: "Je pense que tu voulais dire « {name} ».",
    es: "Creo que te refieres a «{name}».",
    it: "Penso che intendessi «{name}».",
    pt: "Acho que você quis dizer “{name}”.",
    ru: "Кажется, ты имел в виду «{name}».",
    el: "Νομίζω ότι εννοείς «{name}».",
    pl: "Chyba chodziło ci o „{name}”.",
    nl: "Ik denk dat je ‘{name}’ bedoelt.",
    ar: "أظن أنك تقصد «{name}»."
  },
  tapOrName: {
    en: "Tap one to see it, or tell me the club's name.",
    de: "Tippe auf eine, um sie zu sehen, oder sag mir den Namen des Clubs.",
    fr: "Touche-en un pour le voir, ou dis-moi le nom du club.",
    es: "Toca uno para verlo o dime el nombre del club.",
    it: "Toccane uno per vederlo, oppure dimmi il nome del locale.",
    pt: "Toque em uma para ver ou me diga o nome do clube.",
    ru: "Нажми, чтобы посмотреть, или назови клуб.",
    el: "Πάτησε ένα για να το δεις ή πες μου το όνομα του κλαμπ.",
    pl: "Stuknij, aby zobaczyć, albo podaj nazwę klubu.",
    nl: "Tik op een locatie om die te bekijken, of noem de naam van de club.",
    ar: "اضغط على أحدها لعرضه، أو أخبرني باسم النادي."
  }
});

function text(value, max = 200) {
  return String(value == null ? "" : value).trim().slice(0, max);
}

function fold(value) {
  return String(value || "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function langOf(raw) {
  const lang = String(raw || "en").toLowerCase().slice(0, 2);
  return LANGS.includes(lang) ? lang : "en";
}

function cleanName(raw) {
  return String(raw || "")
    .normalize("NFKC")
    .replace(/[\u0000-\u001f\u007f-\u009f{}<>[\]\\`$*_#|]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 40)
    .trim();
}

function phrase(key, lang, vars = {}) {
  const table = TEXT[key] || {};
  const raw = table[langOf(lang)] || table.en || "";
  return raw.replace(/\{(\w+)\}/g, (_, k) => (vars[k] == null ? "" : String(vars[k])));
}

/** "Sorry {name}, …" — the name is the one the patron set for BOT DEE; without one, "Sorry, …". */
function sorryText(lang, name) {
  const who = cleanName(name);
  const raw = (TEXT.sorry[langOf(lang)] || TEXT.sorry.en);
  if (who) return raw.replace("{name}", who);
  return raw.replace(/,?\s*(?:يا\s+)?\{name\}(?=[,،])/, "");
}

/** Lead a sentence with the patron's name ("Ada, which venue…"). English "I" keeps its capital. */
function withName(sentence, name) {
  const who = cleanName(name);
  if (!who || !sentence) return sentence;
  const keepCap = /^I(?=[\s'’])/.test(sentence);
  const body = keepCap ? sentence : sentence.charAt(0).toLocaleLowerCase() + sentence.slice(1);
  return `${who}, ${body}`;
}

const GENERIC_VENUE = new Set([
  "club", "a club", "the club", "clubs", "venue", "a venue", "the venue", "nightclub", "a nightclub",
  "bar", "a bar", "the bar", "lounge", "a lounge", "vip", "a table", "table", "a booth", "booth",
  "my place", "home", "night", "a place", "place", "the place", "somewhere", "any club", "one"
]);
const VENUE_TAIL = /\s+(?:tonight|today|tomorrow|this|next|on|for|at|around|by|with|from|please|pls|thanks|thank|and|in|near|party|table|booth|vip|section|mezzanine|\d)\b.*$/i;

/**
 * The venue the patron named, as typed or spoken ("at Club Nova tonight" → "Club Nova"). "" when the
 * request names no venue ("book a table tonight", "at 10pm", "at a club").
 */
function namedVenueQuery(raw) {
  const source = String(raw || "").replace(/[“”"«»„]/g, " ");
  const re = /(?:^|\s)(?:at|@)\s+(?:the\s+)?([^,.!?;\n]{2,80})/gi;
  let match;
  while ((match = re.exec(source))) {
    const head = match[1].trim();
    if (/^\d/.test(head)) { // "at 10pm" — look again after it
      re.lastIndex = match.index + match[0].indexOf(head) + 1;
      continue;
    }
    const name = head.replace(VENUE_TAIL, "").trim();
    const folded = fold(name);
    if (!folded || folded.length < 2 || GENERIC_VENUE.has(folded)) continue;
    return name.slice(0, 60);
  }
  return "";
}

/**
 * A spelled-out name, spoken ("D E C A D E S", "l-i-m-a space t-w-i-s-t") or typed letter by letter.
 * Returns the joined word(s), or "" when the text is not spelled out.
 */
function spelledName(raw) {
  let source = String(raw || "").trim();
  if (!source) return "";
  source = source.replace(/^(?:it'?s|it is|that'?s|spelled|spelt|spelling)\s*:?\s*/i, "");
  const tokens = source.split(/[\s,.\-–—/]+/).filter(Boolean);
  if (tokens.length < 3) return "";
  const words = [];
  let current = "";
  let letters = 0;
  for (const token of tokens) {
    if (/^(?:space|blank|new word)$/i.test(token)) {
      if (current) words.push(current);
      current = "";
      continue;
    }
    if (/^\p{L}$|^\d$/u.test(token)) {
      current += token;
      letters += 1;
      continue;
    }
    return "";
  }
  if (current) words.push(current);
  if (letters < 3) return "";
  return words.map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(" ").slice(0, 60);
}

/** A short follow-up that can only be the venue name ("Club Nova", "it's Nova Lounge"). */
function bareVenueReply(raw) {
  const source = String(raw || "").replace(/^(?:it'?s|it is|that'?s|the club is|club is|called|named)\s+/i, "").trim();
  const folded = fold(source);
  if (!folded || folded.split(" ").length > 6 || source.length > 60) return "";
  if (/[?]/.test(source)) return "";
  if (/^(?:no|nope|cancel|stop|never ?mind|forget it|yes|yeah|ok|okay|sure)$/i.test(folded)) return "";
  if (GENERIC_VENUE.has(folded)) return "";
  return source.replace(/[.!]+$/, "").trim();
}

/** The venue text a turn carries: named in the request, or (while BOT DEE waits for it) spelled or bare. */
function venueTextFromTurn(raw, previousDraft) {
  const named = namedVenueQuery(raw);
  if (named) return {query: named, spelled: false};
  if (previousDraft && previousDraft.awaitingVenue) {
    const spelled = spelledName(raw);
    if (spelled) return {query: spelled, spelled: true};
    const bare = bareVenueReply(raw);
    if (bare) return {query: bare, spelled: false};
  }
  return {query: "", spelled: false};
}

function toRad(deg) {
  return deg * Math.PI / 180;
}

function distanceKm(a, b) {
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Client geo hint {lat, lng, source:"gps"|"ip"|"profile"} → a point, or null. */
function cleanGeo(raw) {
  if (!raw || typeof raw !== "object") return null;
  const lat = Number(raw.lat ?? raw.latitude);
  const lng = Number(raw.lng ?? raw.longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  if (lat === 0 && lng === 0) return null;
  const source = ["gps", "ip", "profile"].includes(raw.source) ? raw.source : "ip";
  return {lat: Math.round(lat * 1000) / 1000, lng: Math.round(lng * 1000) / 1000, source};
}

/** Nearest first (venues without coordinates last, then by name). Same order as FLOQRGeoSearch.sortNearest. */
function sortNearest(rows, geo) {
  const origin = cleanGeo(geo);
  return rows
    .map(row => {
      const data = row.data || {};
      const lat = Number(data.latitude);
      const lng = Number(data.longitude);
      const km = origin && Number.isFinite(lat) && Number.isFinite(lng) && !(lat === 0 && lng === 0)
        ? distanceKm(origin, {lat, lng})
        : null;
      return {...row, km};
    })
    .sort((a, b) => {
      if (a.km != null && b.km != null && a.km !== b.km) return a.km - b.km;
      if (a.km != null && b.km == null) return -1;
      if (a.km == null && b.km != null) return 1;
      return String(a.name || a.id).localeCompare(String(b.name || b.id));
    });
}

/** Edit distance with adjacent swaps (optimal string alignment). */
function editDistance(a, b) {
  const x = String(a || "");
  const y = String(b || "");
  if (x === y) return 0;
  if (!x.length) return y.length;
  if (!y.length) return x.length;
  const d = Array.from({length: x.length + 1}, (_, i) => [i].concat(new Array(y.length).fill(0)));
  for (let j = 1; j <= y.length; j += 1) d[0][j] = j;
  for (let i = 1; i <= x.length; i += 1) {
    for (let j = 1; j <= y.length; j += 1) {
      const cost = x[i - 1] === y[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && x[i - 1] === y[j - 2] && x[i - 2] === y[j - 1]) {
        d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      }
    }
  }
  return d[x.length][y.length];
}

/**
 * s3.4.012: the one VIP reserV venue a misspelled name is closest to ("Aurelius" → Aurelia), or null.
 * candidates: [{id, name}] (names and aliases). Only a clear, unique near-miss counts.
 */
function closestVenue(query, candidates) {
  const q = fold(query).replace(/^(?:the|club)\s+/, "");
  if (!q || q.length < 3) return null;
  const allowed = Math.max(1, Math.floor(q.length * 0.25));
  let best = null;
  let tie = false;
  (Array.isArray(candidates) ? candidates : []).forEach(row => {
    if (!row || !row.id) return;
    const name = fold(row.name).replace(/^(?:the|club)\s+/, "");
    if (!name) return;
    // The full name, or its first word ("Shoko" for Shôko Barcelona) — never a later word, which is
    // usually a city ("Barcelona") or a generic ("Club").
    const first = name.split(" ")[0];
    const options = first && first.length >= 3 && first !== name ? [name, first] : [name];
    const score = Math.min(...options.map(option => editDistance(q, option)));
    if (score > allowed) return;
    if (!best || score < best.score) {
      best = {id: row.id, name: row.label || row.name, score};
      tie = false;
    } else if (score === best.score && best.id !== row.id) {
      tie = true;
    }
  });
  return best && !tie ? {id: best.id, name: best.name} : null;
}

function listSentence(lang, geo, rows) {
  const near = !!cleanGeo(geo) && rows.some(row => row.km != null);
  return phrase(near ? "listNear" : "listAny", lang);
}

/**
 * Decide the venue step for a handled reservation turn.
 * deps: {bookableIds():string[], lookupClub(query):Promise<string>, loadClubs(ids):Promise<{id,data}[]>,
 *        venueView({id,data,km}):object}
 * Returns {kind:"proceed", clubLocationId?} or {kind:"reply", reply, smartViews, draftPatch, keepRoom}.
 */
async function decideReservationVenue({facts, raw, previousDraft, lang, name, voice, geo, deps}) {
  const f = facts && typeof facts === "object" ? facts : {};
  const bookable = new Set((deps.bookableIds() || []).filter(Boolean));
  const clearWait = {awaitingVenue: false, venueAttempts: 0, venueQuery: ""};
  if (f.clubLocationId && bookable.has(f.clubLocationId)) return {kind: "proceed", draftPatch: clearWait};

  const turn = venueTextFromTurn(raw, previousDraft);
  const nearest = async () => {
    const rows = await deps.loadClubs([...bookable]);
    const sorted = sortNearest(rows || [], geo).slice(0, NEAREST_LIMIT);
    return {rows: sorted, views: sorted.map(row => deps.venueView(row)).filter(Boolean)};
  };

  if (turn.query) {
    let id = "";
    try { id = text(await deps.lookupClub(turn.query), 120); } catch (_) { id = ""; }
    if (id && bookable.has(id)) {
      return {kind: "proceed", clubLocationId: id, draftPatch: clearWait};
    }
    if (!id) {
      // A near-miss of a VIP reserV venue ("Aurelius") goes straight on with that venue.
      let candidates = [];
      try {
        candidates = typeof deps.venueCandidates === "function"
          ? await deps.venueCandidates([...bookable])
          : ((await deps.loadClubs([...bookable])) || []).map(row => ({id: row.id, name: row.name || row.id}));
      } catch (_) { candidates = []; }
      const near = closestVenue(turn.query, candidates.filter(row => bookable.has(row.id)));
      if (near) {
        return {kind: "proceed", clubLocationId: near.id, didYouMean: near.name,
          reply: phrase("didYouMean", lang, {name: near.name}), draftPatch: clearWait};
      }
    }
    if (id) {
      const list = await nearest();
      const reply = [sorryText(lang, name), list.views.length ? listSentence(lang, geo, list.rows) : ""]
        .filter(Boolean).join(" ");
      return {kind: "reply", reply, replyKey: "botdee.rsv.venueUnsupported", smartViews: list.views,
        draftPatch: {...clearWait, unsupportedClubId: id}, keepRoom: false};
    }
    const tries = Math.max(0, Number(previousDraft && previousDraft.venueAttempts) || 0) + 1;
    if (tries >= MAX_SPELL_TRIES) {
      const list = await nearest();
      const reply = [phrase("stillNotFound", lang, {query: turn.query}), listSentence(lang, geo, list.rows),
        phrase("tapOrName", lang)].join(" ");
      return {kind: "reply", reply, replyKey: "botdee.rsv.venueStillNotFound", smartViews: list.views,
        draftPatch: {awaitingVenue: true, venueAttempts: 0, venueQuery: text(turn.query, 60)}, keepRoom: false};
    }
    const reply = withName([phrase("notFound", lang, {query: turn.query}),
      phrase(voice ? "spellVoice" : "spellText", lang)].join(" "), name);
    return {kind: "reply", reply, replyKey: voice ? "botdee.rsv.venueSpellVoice" : "botdee.rsv.venueSpellText",
      smartViews: [], draftPatch: {awaitingVenue: true, venueAttempts: tries, venueQuery: text(turn.query, 60)},
      keepRoom: false};
  }

  if (f.clubLocationId) {
    // A club id that is not bookable (an alias to a venue without a floorplan).
    const list = await nearest();
    const reply = [sorryText(lang, name), list.views.length ? listSentence(lang, geo, list.rows) : ""]
      .filter(Boolean).join(" ");
    return {kind: "reply", reply, replyKey: "botdee.rsv.venueUnsupported", smartViews: list.views,
      draftPatch: {...clearWait, unsupportedClubId: f.clubLocationId}, keepRoom: false};
  }

  // No venue named: the closest VIP reserV venues, and the room keeps the night / party facts.
  const list = await nearest();
  if (!list.views.length) return {kind: "proceed", draftPatch: {}};
  const reply = withName([phrase("whichVenue", lang), listSentence(lang, geo, list.rows), phrase("tapOrName", lang)]
    .join(" "), name);
  return {kind: "reply", reply, replyKey: "botdee.rsv.venuePick", smartViews: list.views,
    draftPatch: {awaitingVenue: true, venueAttempts: 0, venueQuery: ""}, keepRoom: true};
}

module.exports = {
  LANGS,
  TEXT,
  NEAREST_LIMIT,
  MAX_SPELL_TRIES,
  sorryText,
  withName,
  phrase,
  namedVenueQuery,
  spelledName,
  bareVenueReply,
  venueTextFromTurn,
  cleanGeo,
  distanceKm,
  sortNearest,
  editDistance,
  closestVenue,
  decideReservationVenue
};

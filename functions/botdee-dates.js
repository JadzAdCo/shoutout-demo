/* The one place BOT DEE reads a date from a patron's words, in all 11 languages (ADR 0047, s3.6.042).
   Table requests, the VIP reserV card and the VIP Door Pass all use it, so they behave the same.
   Owner rule (29 Dec 2026): no assumptions. When the words do not settle the date, `ask` is true and BOT DEE says
   "Do you mean January 7, 2027?" before he uses it. No Firebase, no AI. */
"use strict";

const TIME_ZONE = "America/New_York";
const DAY_MS = 24 * 60 * 60 * 1000;
const NO_TEXT = "No problem. Which date would you like?";
const WHICH_TEXT = "Which night would you like?";
/** Kept in a draft after "No", so the next date is taken as the answer. */
const OPEN = "open";

/** Lower case, no accents, Western digits. Applied to the lists below too, so they are written naturally. */
function fold(value) {
  return String(value || "")
    .replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 0x660))
    .replace(/[۰-۹]/g, d => String(d.charCodeAt(0) - 0x6f0))
    .toLowerCase().normalize("NFKD").replace(/\p{M}+/gu, "").replace(/[’`´]/g, "'").replace(/\s+/g, " ").trim();
}

const MONTHS = [
  "january jan januar jänner janvier janv enero ene gennaio janeiro januari январь января январе янв styczeń stycznia styczniu ιανουάριος ιανουαρίου ιανουάριο ιαν γενάρη γενάρης يناير كانون_الثاني جانفي",
  "february feb februar février févr febrero febbraio fevereiro fev februari февраль февраля феврале фев luty lutego lutym φεβρουάριος φεβρουαρίου φεβρουάριο φεβ φλεβάρη φλεβάρης فبراير شباط فيفري",
  "march mar märz maerz mars marzo março maart mrt март марта марте marzec marca marcu μάρτιος μαρτίου μάρτιο μαρ μάρτη مارس آذار",
  "april apr avril avr abril abr aprile апрель апреля апреле апр kwiecień kwietnia kwietniu απρίλιος απριλίου απρίλιο απρ απρίλη أبريل إبريل نيسان أفريل",
  "may mai mayo maggio maio mei май мая мае maj maja maju μάιος μαΐου μάιο μάη مايو أيار ماي",
  "june jun juni juin junio giugno giu junho июнь июня июне июн czerwiec czerwca czerwcu ιούνιος ιουνίου ιούνιο ιουν ιούνη يونيو حزيران جوان",
  "july jul juli juillet juil julio luglio lug julho июль июля июле июл lipiec lipca lipcu ιούλιος ιουλίου ιούλιο ιουλ ιούλη يوليو تموز جويلية",
  "august aug août agosto augustus август августа августе авг sierpień sierpnia sierpniu αύγουστος αυγούστου αύγουστο αυγ أغسطس آب أوت",
  "september sep sept septembre septiembre setiembre settembre sett setembro сентябрь сентября сентябре сен сент wrzesień września wrześniu σεπτέμβριος σεπτεμβρίου σεπτέμβριο σεπ σεπτέμβρη سبتمبر أيلول",
  "october oct oktober okt octobre octubre ottobre ott outubro октябрь октября октябре окт październik października październiku οκτώβριος οκτωβρίου οκτώβριο οκτ οκτώβρη أكتوبر تشرين_الأول",
  "november nov novembre noviembre novembro ноябрь ноября ноябре ноя listopad listopada listopadzie νοέμβριος νοεμβρίου νοέμβριο νοε νοέμβρη نوفمبر تشرين_الثاني",
  "december dec dezember dez décembre déc diciembre dic dicembre dezembro декабрь декабря декабре дек grudzień grudnia grudniu δεκέμβριος δεκεμβρίου δεκέμβριο δεκ δεκέμβρη ديسمبر كانون_الأول"
];
const MONTH_OF = new Map();
MONTHS.forEach((row, i) => row.split(" ").forEach(name => MONTH_OF.set(fold(name.replace(/_/g, " ")), i + 1)));
const ENGLISH_MONTH = /^(?:january|jan|february|feb|march|mar|april|apr|may|june|jun|july|jul|august|aug|september|sept?|october|oct|november|nov|december|dec)$/;

/* Sunday first. Portuguese weekdays are also ordinals ("segunda mesa"), so they need "-feira" or "na / nesta / próxima". */
const WEEKDAYS = [
  "sunday sonntag dimanche domingo domenica zondag воскресенье воскресенья niedziela niedzielę niedziele κυριακή الأحد",
  "monday montag lundi lunes lunedì segunda-feira maandag понедельник poniedziałek δευτέρα الاثنين الإثنين",
  "tuesday dienstag mardi martes martedì terça-feira dinsdag вторник wtorek τρίτη الثلاثاء",
  "wednesday mittwoch mercredi miércoles mercoledì quarta-feira woensdag среда среду środa środę τετάρτη الأربعاء",
  "thursday donnerstag jeudi jueves giovedì quinta-feira donderdag четверг czwartek πέμπτη الخميس",
  "friday freitag vendredi viernes venerdì sexta-feira vrijdag пятница пятницу piątek παρασκευή الجمعة",
  "saturday samstag sonnabend samedi sábado sabato zaterdag суббота субботу sobota sobotę σάββατο السبت"
];
const WEEKDAY_OF = new Map();
WEEKDAYS.forEach((row, i) => row.split(" ").forEach(name => WEEKDAY_OF.set(fold(name), i)));
const PT_WEEKDAY = ["", "segunda", "terca", "quarta", "quinta", "sexta"];

const TODAY = ["tonight", "today", "heute abend", "heute nacht", "heute", "ce soir", "cette nuit", "aujourd'hui", "esta noche", "hoy", "stasera",
  "questa sera", "stanotte", "oggi", "hoje", "esta noite", "vanavond", "vannacht", "vandaag", "сегодня", "απόψε", "σήμερα", "dziś", "dzisiaj",
  "الليلة", "اليوم", "هذا المساء"];
const TOMORROW = ["tomorrow", "morgen", "demain", "mañana", "domani", "amanhã", "завтра", "αύριο", "jutro", "غدا", "بكرة"];
const AFTER_TOMORROW = ["day after tomorrow", "übermorgen", "après-demain", "après demain", "pasado mañana", "dopodomani", "depois de amanhã",
  "overmorgen", "послезавтра", "μεθαύριο", "pojutrze", "بعد غد", "بعد الغد"];
/* "morgen" and "mañana" are also "morning". */
const MORNING = /\b(?:guten|goede|am|heute|jeden|elke) morgen\b|\b(?:la|esta|de|buena) manana\b/g;

const esc = value => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const oneOf = names => names.slice().sort((a, b) => b.length - a.length).map(esc).join("|");
const word = names => new RegExp(`(?<![\\p{L}\\p{N}])(?:${oneOf(names.map(fold))})(?![\\p{L}\\p{N}])`, "u");
const RE_TODAY = word(TODAY);
const RE_TOMORROW = word(TOMORROW);
const RE_AFTER = word(AFTER_TOMORROW);
const RE_WEEKDAY = new RegExp(`(?<![\\p{L}\\p{N}])(${oneOf([...WEEKDAY_OF.keys()])})(?![\\p{L}\\p{N}])`, "u");
const RE_PT_WEEKDAY = /\b(?:na|nesta|esta|proxima|para) (segunda|terca|quarta|quinta|sexta)(?![\p{L}\p{N}])(?! (?:mesa|sala|area|vez|noite))/u;

const M = `(${oneOf([...MONTH_OF.keys()])})(?![\\p{L}])`;
const SUFFIX = "(?:-?(?:st|nd|rd|th|er|eme|ste|de|go|го|е|η|o|a|e))?";
const YEAR = "(?:\\.?,?\\s*(?:de |del |do |του |عام |سنة )?(20\\d{2})(?![\\d:]))?";
const DAY_MONTH = new RegExp(`(?<![\\p{L}\\p{N}:/.])(\\d{1,2})${SUFFIX}\\.?\\s*(?:(?:de|of|di|do|من|the)\\s+)?${M}${YEAR}`, "u");
const MONTH_DAY = new RegExp(`(?<![\\p{L}\\p{N}])${M}\\.?\\s+(?:the )?(\\d{1,2})${SUFFIX}(?![\\p{L}\\p{N}:/])(?!\\s*(?:am|pm|uhr|h)\\b)${YEAR}`, "u");
const NUMERIC = /(?<![\d:/.-])(\d{1,2})([./-])(\d{1,2})(?:\2(20\d{2}|\d{2})(?!\d)|(\.)(?!\d))?(?![\d:/-])/;
const FIRST = new RegExp(`(?<![\\p{L}\\p{N}])(?:premier|primero|primo|primeiro|первого|pierwszego|πρωτη)\\s+(?=(?:de |di )?${M})`, "u");

const isoOf = ms => new Date(ms).toISOString().slice(0, 10);
function today(nowMs = Date.now()) {
  return new Intl.DateTimeFormat("en-CA", {timeZone: TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit"}).format(new Date(nowMs));
}
function realIso(year, month, day) {
  const iso = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  const ms = Date.parse(`${iso}T12:00:00Z`);
  return Number.isFinite(ms) && isoOf(ms) === iso ? iso : "";
}

/** A month and day with or without a year. */
function settle(year, month, day, now, unsure = false) {
  if (year) {
    const iso = realIso(year, month, day);
    return iso ? {iso, ask: unsure && iso >= now, invalid: false} : {iso: "", ask: false, invalid: true};
  }
  const thisYear = Number(now.slice(0, 4));
  const here = realIso(thisYear, month, day);
  if (here && here >= now) return {iso: here, ask: unsure, invalid: false};
  const next = realIso(thisYear + 1, month, day);
  return next ? {iso: next, ask: true, invalid: false} : {iso: "", ask: false, invalid: true};
}

/**
 * The date in the words, or null. {iso, ask, invalid, kind}:
 *   ask      BOT DEE must confirm it first: no year and the day has passed this year, a weekday, or 1/7 in English
 *            (January 7 in the US, 1 July in the UK).
 *   invalid  not a real day (February 30).
 * A past date said with its year comes back as it is; the caller rejects it.
 */
function readDate(raw, {nowMs = Date.now(), lang = ""} = {}) {
  const now = today(nowMs);
  const exact = String(raw || "").match(/(?<!\d)(20\d{2})-(\d{2})-(\d{2})(?!\d)/);
  if (exact) return {...settle(Number(exact[1]), Number(exact[2]), Number(exact[3]), now), kind: "iso"};
  // "tonight (Nov 19)" is a card label: tonight wins.
  let s = fold(raw).replace(/\btonight \([^)]*\)/, "tonight");
  if (!s) return null;
  s = s.replace(FIRST, "1 ");

  const dm = s.match(DAY_MONTH);
  const md = s.match(MONTH_DAY);
  const fromDm = dm && {day: Number(dm[1]), month: MONTH_OF.get(dm[2]), year: Number(dm[3] || 0)};
  const fromMd = md && {day: Number(md[2]), month: MONTH_OF.get(md[1]), year: Number(md[3] || 0)};
  // "for 4 January 7": both fit. English puts the day last, the other languages first.
  const named = fromDm && fromMd && ENGLISH_MONTH.test(md[1]) && (!lang || lang === "en") ? fromMd : fromDm || fromMd;
  if (named) return {...settle(named.year, named.month, named.day, now), kind: "named"};

  const n = s.match(NUMERIC);
  if (n && (n[4] || n[2] === "/" || n[5])) {
    const [a, b] = [Number(n[1]), Number(n[3])];
    const year = n[4] ? Number(n[4].length === 2 ? `20${n[4]}` : n[4]) : 0;
    const english = !lang || lang === "en";
    const monthFirst = b > 12 || (a <= 12 && english);
    const [month, day] = monthFirst ? [a, b] : [b, a];
    if (month >= 1 && month <= 12 && day >= 1) {
      return {...settle(year, month, day, now, english && a <= 12 && b <= 12 && a !== b), kind: "numeric"};
    }
    if (year) return {iso: "", ask: false, invalid: true, kind: "numeric"};
  }

  const base = Date.parse(`${now}T12:00:00Z`);
  const plain = s.replace(MORNING, " ");
  if (RE_AFTER.test(plain)) return {iso: isoOf(base + 2 * DAY_MS), ask: false, invalid: false, kind: "relative"};
  if (RE_TOMORROW.test(plain)) return {iso: isoOf(base + DAY_MS), ask: false, invalid: false, kind: "relative"};
  if (RE_TODAY.test(s)) return {iso: now, ask: false, invalid: false, kind: "relative"};

  const w = s.match(RE_WEEKDAY);
  const pt = w ? null : s.match(RE_PT_WEEKDAY);
  if (w || pt) {
    const weekday = w ? WEEKDAY_OF.get(w[1]) : PT_WEEKDAY.indexOf(pt[1]);
    return {iso: isoOf(base + ((weekday - new Date(base).getUTCDay() + 7) % 7) * DAY_MS), ask: true, invalid: false, kind: "weekday"};
  }
  return null;
}

/** The words without their dates, so "for 7 January" is not read as 7 guests. */
function withoutDates(raw) {
  let s = fold(raw).replace(/(?<!\d)20\d{2}-\d{2}-\d{2}(?!\d)/g, " ").replace(FIRST, "1 ");
  for (const re of [MONTH_DAY, DAY_MONTH]) {
    const m = s.match(re);
    const other = m && re === MONTH_DAY ? s.match(DAY_MONTH) : null;
    // "for 4 January 7": keep the 4. "7 janvier": the day goes with its month.
    if (m && !(other && !ENGLISH_MONTH.test(m[1]))) s = s.replace(m[0], " ");
  }
  return s.replace(NUMERIC, m => (/^\d{1,2}\.\d{1,2}$/.test(m) ? m : " ")).replace(/\s+/g, " ").trim();
}

const isIso = value => /^\d{4}-\d{2}-\d{2}$/.test(String(value || ""));
const longDate = iso => new Intl.DateTimeFormat("en-US", {timeZone: "UTC", month: "long", day: "numeric", year: "numeric"})
  .format(new Date(`${iso}T12:00:00Z`));
const askText = iso => (isIso(iso) ? `Do you mean ${longDate(iso)}?` : "");

function lastModelText(history) {
  const last = [...(Array.isArray(history) ? history : [])].reverse().find(turn => turn && (turn.role === "model" || turn.role === "assistant"));
  return String(last ? last.text || "" : "").trim();
}

/**
 * What this turn does with a question still open in a draft (`dateAsk` = the date asked about, or OPEN after "No"):
 * "yes", "no", "date" (another date), or "". Only while the question was the last thing BOT DEE said, so a later "yes"
 * to something else never books a night.
 */
function answer(raw, dateAsk, {history, nowMs, lang} = {}) {
  if (!dateAsk) return "";
  const said = lastModelText(history);
  const waiting = isIso(dateAsk) && said.endsWith(askText(dateAsk));
  if (!waiting && !(dateAsk === OPEN && said.endsWith(NO_TEXT))) return "";
  if (readDate(raw, {nowMs, lang})) return "date";
  return waiting ? require("./botdee-offer-first").classifyAnswer(raw) : "";
}

/** Reply fields for the question; the browser shows them in the patron's language with Yes / No buttons. */
const askReply = iso => ({reply: askText(iso), replyKey: "botdee.rsv.dateAsk", replyVars: {date: iso}, offer: {kind: "bookingDate", date: iso}});
const noReply = () => ({reply: NO_TEXT, replyKey: "botdee.rsv.dateNo", replyVars: {date: ""}});
const whichReply = () => ({reply: WHICH_TEXT, replyKey: "botdee.rsv.dateWhich", replyVars: {date: ""}});

module.exports = {fold, withoutDates, OPEN, NO_TEXT, WHICH_TEXT, today, readDate, isIso, longDate, askText, answer, askReply, noReply, whichReply};

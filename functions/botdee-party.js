/* The one place BOT DEE reads how many guests from a patron's words, in all 11 languages (ADR 0047, s3.6.051).
   Owner rule (29 Dec 2026): never assume, always ask. 0 means the words do not say, and BOT DEE asks. No Firebase, no AI. */
"use strict";

const {fold, withoutDates} = require("./botdee-dates");

const MAX = 40;
const ASK_TEXT = "How many guests?";

/* 1 is left out: "un", "ein" and "uma" are also "a". It counts only before a word for guests. */
const WORDS = [
  "", "one une un eine ein einen una uno een один одного uma um ενα ενας μια jedna jeden jednej واحد",
  "two deux zwei dos twee два двое двоих due dois duas δυο dwa dwie dwoje dwoch اثنين اثنان لاثنين لشخصين شخصين",
  "three trois drei tres drie три трое троих tre τρεις τρια trzy troje trzech ثلاثة لثلاثة",
  "four quatre vier cuatro четыре четверо четверых quattro quatro τεσσερις τεσσερα cztery czworo czterech اربعة لاربعة",
  "five cinq funf cinco vijf пять пятеро пятерых cinque πεντε piec piecioro pieciu خمسة لخمسة",
  "six sechs seis zes шесть шестеро шестерых sei εξι szesc szescioro szesciu ستة لستة",
  "seven sept sieben siete zeven семь семеро семерых sette sete επτα εφτα siedem siedmioro siedmiu سبعة لسبعة",
  "eight huit acht ocho восемь восьмеро восьмерых otto oito οκτω οχτω osiem osmioro osmiu ثمانية لثمانية",
  "nine neuf neun nueve negen девять nove εννεα εννια dziewiec dziewieciu تسعة لتسعة",
  "ten dix zehn diez tien десять dieci dez δεκα dziesiec dziesieciu عشرة لعشرة",
  "eleven onze elf once одиннадцать undici εντεκα jedenascie jedenastu",
  "twelve douze zwolf doce twaalf двенадцать dodici doze δωδεκα dwanascie dwunastu"
];
const NUMBER_OF = new Map();
WORDS.forEach((row, n) => row.split(" ").filter(Boolean).forEach(word => NUMBER_OF.set(fold(word), n)));
const names = [...NUMBER_OF.keys()].sort((a, b) => b.length - a.length).join("|");
const N = `(\\d{1,2}|${names})`;
const START = "(?<![\\p{L}\\p{N}:.,/$€£])";
const END = "(?![\\p{L}\\p{N}])(?!\\s*(?::|am\\b|pm\\b|h\\b|uhr|часов|часа|%|\\$|€|£|usd|eur|minutes?|hours?|days?|nights?))";
const BEFORE = "(?:party(?: size)?(?: of)?|(?:a )?group of|(?:table )?for|we(?:'re| are)?|there are|pour|nous sommes|on est|fur|wir sind|para|somos|voor|we zijn|wij zijn|на|для|нас|per|siamo|για|ειμαστε|dla|na|jest nas|bedzie nas|نحن|عددنا|ل)";
const GUESTS = "(?:of us|people|persons?|guests?|pax|personnes?|convives?|invites?|personen|gaste|leute|personas?|invitados?|mensen|gasten|человека?|гост(?:я|ей|ь)|людей|persone|ospiti|pessoas?|convidados?|ατομα|ατομο|osob[ay]?|osoby|gosci|اشخاص|شخص|ضيوف|افراد)";
const AFTER = new RegExp(`${START}${N}\\s+(?:\\p{L}+\\s+)?${GUESTS}(?![\\p{L}])`, "u");
const PREFIX = new RegExp(`(?<![\\p{L}\\p{N}])${BEFORE}\\s+${N}${END}`, "u");
const ATTACHED = /(?<![\p{L}\p{N}])ل(\d{1,2}|اربعة|خمسة|ستة|سبعة|ثمانية|تسعة|عشرة|ثلاثة|اثنين|شخصين)(?![\p{L}\p{N}:])/u;
const ALONE = new RegExp(`^(?:just |only |we are |nur |solo |only the )?${N}(?: please| bitte| por favor| s'il vous plait)?[.!]?$`, "u");

const toNumber = value => (/^\d+$/.test(value) ? Number(value) : NUMBER_OF.get(value) || NUMBER_OF.get(`ل${value}`) || 0);

/** How many guests the words say, 1 to 40; 0 when they do not. */
function readParty(raw) {
  const s = fold(withoutDates(raw)).replace(/ـ/g, "");
  if (!s) return 0;
  const after = s.match(AFTER);
  const before = s.match(PREFIX) || s.match(ATTACHED);
  const alone = s === "once" ? null : s.match(ALONE); // English "once", not Spanish 11
  const hit = after || (before && toNumber(before[1]) !== 0 && !(NUMBER_OF.get(before[1]) === 1) ? before : null) || alone;
  const n = hit ? toNumber(hit[1]) : 0;
  return n ? Math.max(1, Math.min(MAX, n)) : 0;
}

/** Reply fields; the browser shows them in the patron's language. */
const askReply = () => ({reply: ASK_TEXT, replyKey: "botdee.rsv.partyAsk", replyVars: {}});
/** More guests than the table seats: say so and ask, instead of quietly booking fewer. */
const tooManyReply = (table, max, party) => ({
  reply: `${table} seats up to ${max}, and you said ${party}. Would you like another table, or fewer guests?`,
  replyKey: "botdee.rsv.partyMax",
  replyVars: {table: String(table), max: String(max), party: String(party)}
});

module.exports = {ASK_TEXT, readParty, askReply, tooManyReply};

/* BOT DEE goodbyes (s3.4.032, owner rule Dec 11 2026).
   A patron saying goodbye — or asking BOT DEE to hang up — in any of the 11 languages gets a warm, natural goodbye.
   On a voice call it ends with "…bye now, unless you change your mind." and the call closes on its own after
   CLOSE_AFTER_MS of silence once BOT DEE has finished speaking (anything the patron says in that window keeps the
   call open). Typed chat gets the same warmth without the call line. Pure module, no I/O. */
"use strict";

const CLOSE_AFTER_MS = 4000;

const LANGS = ["en", "de", "fr", "es", "it", "pt", "ru", "el", "pl", "nl", "ar"];

/* Whole-utterance goodbyes. Words that also mean "hello" (ciao, salut, servus, γεια, cześć, dag, سلام) are left out
   so a greeting never closes a call; their doubled or clearly-leaving forms are in. Words that also answer a
   question ("later", "I'm done", "that's all", "fui", "pa", "ik ga", "dip") are left out too: "hold it now or
   later?" → "later" must never hang up. */
const FAREWELLS = [
  // en (+ common Gen Z forms)
  "bye", "bye bye", "byebye", "bye now", "goodbye", "good bye", "bye for now", "see ya", "see you", "see you later",
  "see you soon", "see ya later", "laters", "catch you later", "catch ya later", "talk later", "talk to you later",
  "talk soon", "ttyl", "peace", "peace out", "i m out", "im out", "i am out", "i m off", "gotta go", "got to go",
  "i have to go", "i gotta go", "gtg", "g2g", "good night", "goodnight", "night night", "nighty night", "gn", "take care",
  "cya", "adios", "that s it for now", "thats it for now",
  "i m dipping", "im dipping", "imma dip", "i m gonna dip", "signing off", "over and out", "bye bye bot dee",
  // de
  "tschuss", "tschüss", "tschüs", "tschau", "bis dann", "bis später", "bis spater", "bis bald", "auf wiedersehen",
  "gute nacht", "mach s gut", "machs gut", "ich bin raus", "ich muss los", "ich bin weg", "ciao ciao",
  // fr
  "au revoir", "à plus", "a plus", "à plus tard", "a plus tard", "à bientôt", "a bientot", "bonne nuit", "bonne soirée",
  "bonne soiree", "je dois y aller", "je file", "allez bye", "tchao", "salut salut",
  // es
  "adiós", "hasta luego", "hasta pronto", "hasta mañana", "hasta manana", "nos vemos", "buenas noches", "me voy",
  "me tengo que ir", "cuídate", "cuidate", "chao", "chau",
  // it
  "arrivederci", "a dopo", "a presto", "ci vediamo", "buonanotte", "buona notte", "devo andare", "me ne vado",
  "ci sentiamo",
  // pt
  "tchau", "adeus", "até logo", "ate logo", "até mais", "ate mais", "até breve", "ate breve", "até amanhã",
  "ate amanha", "boa noite", "falou", "tenho que ir", "a gente se fala", "se cuida",
  // ru
  "пока", "пока пока", "до свидания", "до встречи", "увидимся", "спокойной ночи", "всего хорошего", "бывай",
  "мне пора", "я пошёл", "я пошел", "я пошла",
  // el
  "αντίο", "αντίο σας", "τα λέμε", "καληνύχτα", "φεύγω", "πρέπει να φύγω", "να σαι καλά", "να είσαι καλά",
  // pl
  "do widzenia", "pa pa", "papa", "na razie", "do zobaczenia", "dobranoc", "muszę iść", "musze isc", "lecę",
  "lece", "trzymaj się", "trzymaj sie",
  // nl
  "doei", "doeg", "tot ziens", "tot later", "tot straks", "tot morgen", "welterusten", "goedenacht",
  "ik moet gaan", "ik ben weg",
  // ar
  "مع السلامة", "مع السلامه", "وداعا", "وداعًا", "إلى اللقاء", "الى اللقاء", "باي", "باي باي", "تصبح على خير",
  "يلا باي", "أراك لاحقا", "اراك لاحقا"
];

const HANGUPS = [
  "hang up", "hang up now", "you can hang up", "end the call", "end call", "close the call", "stop the call",
  "stop listening", "turn off voice", "end voice", "leg auf", "auflegen", "beende den anruf", "anruf beenden",
  "raccroche", "termine l appel", "fin de l appel", "arrête l appel", "arrete l appel", "cuelga", "cuelga ya",
  "termina la llamada", "finaliza la llamada", "riattacca", "chiudi la chiamata", "termina la chiamata", "desliga",
  "encerra a chamada", "encerrar a chamada", "заверши звонок", "положи трубку", "сбрось звонок", "закончи звонок",
  "κλείσε την κλήση", "τερμάτισε την κλήση", "rozłącz się", "rozlacz sie", "zakończ rozmowę", "zakoncz rozmowe",
  "hang op", "ophangen", "beëindig het gesprek", "gesprek beëindigen", "أغلق المكالمة", "اغلق المكالمة",
  "اقفل المكالمة", "أنهِ المكالمة", "انهي المكالمة"
];

// Optional words before the goodbye ("thanks, bye", "ok bye", "alright, see you").
const LEAD = [
  "thanks", "thank you", "thx", "ty", "ok", "okay", "alright", "all right", "cool", "great", "perfect", "awesome",
  "bet", "aight", "well", "anyway", "anyways", "and", "so", "merci", "danke", "gracias", "grazie", "obrigado",
  "obrigada", "спасибо", "ευχαριστώ", "dzięki", "dzieki", "dank je", "bedankt", "شكرا", "شكرًا", "okej", "d accord",
  "vale", "va bene", "tá", "ta", "хорошо", "εντάξει", "goed"
];

// Optional words after it ("bye BOT DEE", "later bro", "good night everyone", "please").
const TAIL = [
  "bot dee", "botdee", "bot d", "now", "for now", "then", "everyone", "everybody", "guys", "man", "bro", "fam",
  "buddy", "friend", "mate", "boss", "don", "sir", "please", "pls", "plz", "again", "for real", "fr", "and thanks",
  "thanks", "thank you", "bitte", "stp", "s il te plaît", "por favor", "per favore", "пожалуйста", "παρακαλώ",
  "proszę", "alsjeblieft", "من فضلك", "lol", "haha"
];

const escape = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// Entries go through the same normalize() as the utterance (Arabic marks, apostrophes), or they could never match.
const alt = list => [...new Set(list.map(w => normalize(w)).filter(Boolean))].sort((a, b) => b.length - a.length).map(escape).join("|");
const FAREWELL_RE = new RegExp(`^(?:(?:${alt(LEAD)})\\s+)*(?:${alt(FAREWELLS)})(?:\\s+(?:${alt(TAIL)}))*$`, "u");
const HANGUP_RE = new RegExp(`^(?:(?:${alt(LEAD)})\\s+)*(?:${alt(HANGUPS)})(?:\\s+(?:${alt(TAIL)}))*$`, "u");

/** Lower-case, apostrophes and punctuation to spaces, emoji gone, spaces collapsed. Accents kept. */
function normalize(raw) {
  return String(raw || "")
    .normalize("NFC")
    .toLowerCase()
    .replace(/[’'`´]/g, " ")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** "farewell" | "hangup" | "" for a whole utterance. Long messages are never goodbyes. */
function goodbyeKind(raw) {
  const q = normalize(raw);
  if (!q || q.length > 80) return "";
  if (HANGUP_RE.test(q)) return "hangup";
  if (FAREWELL_RE.test(q)) return "farewell";
  return "";
}

/* BOT DEE's own voice: smooth, warm, unhurried. {n} = ", Name" (or "" when there is no name). */
const CALL_LINES = {
  en: [
    "It was a pleasure{n}. Enjoy the rest of your night — bye now, unless you change your mind.",
    "Always good talking with you{n}. Take care — bye now, unless you change your mind.",
    "Anytime{n}. Have a great one — bye now, unless you change your mind."
  ],
  de: [
    "War mir ein Vergnügen{n}. Genieß den Rest des Abends — tschüss, außer du überlegst es dir noch anders.",
    "Schön, mit dir zu reden{n}. Pass auf dich auf — tschüss, außer du überlegst es dir noch anders.",
    "Jederzeit{n}. Mach's gut — tschüss, außer du überlegst es dir noch anders."
  ],
  fr: [
    "Ce fut un plaisir{n}. Profite bien de ta soirée — à bientôt, sauf si tu changes d'avis.",
    "Toujours un plaisir de parler avec toi{n}. Prends soin de toi — à bientôt, sauf si tu changes d'avis.",
    "Quand tu veux{n}. Passe une belle soirée — à bientôt, sauf si tu changes d'avis."
  ],
  es: [
    "Fue un placer{n}. Disfruta el resto de la noche — hasta pronto, a menos que cambies de idea.",
    "Siempre es un gusto hablar contigo{n}. Cuídate — hasta pronto, a menos que cambies de idea.",
    "Cuando quieras{n}. Que te vaya genial — hasta pronto, a menos que cambies de idea."
  ],
  it: [
    "È stato un piacere{n}. Goditi il resto della serata — ciao, a meno che tu non cambi idea.",
    "È sempre bello parlare con te{n}. Abbi cura di te — ciao, a meno che tu non cambi idea.",
    "Quando vuoi{n}. Buona serata — ciao, a meno che tu non cambi idea."
  ],
  pt: [
    "Foi um prazer{n}. Aproveite o resto da noite — tchau, a não ser que você mude de ideia.",
    "Sempre bom conversar com você{n}. Se cuida — tchau, a não ser que você mude de ideia.",
    "Quando quiser{n}. Tenha uma ótima noite — tchau, a não ser que você mude de ideia."
  ],
  ru: [
    "Было приятно поговорить{n}. Хорошего вечера — пока, если только не передумаешь.",
    "Всегда рад общению с тобой{n}. Береги себя — пока, если только не передумаешь.",
    "Обращайся в любое время{n}. Всего хорошего — пока, если только не передумаешь."
  ],
  el: [
    "Ήταν χαρά μου{n}. Απόλαυσε την υπόλοιπη βραδιά — γεια σου, εκτός αν αλλάξεις γνώμη.",
    "Πάντα ωραία να μιλάμε{n}. Να προσέχεις — γεια σου, εκτός αν αλλάξεις γνώμη.",
    "Όποτε θέλεις{n}. Καλή συνέχεια — γεια σου, εκτός αν αλλάξεις γνώμη."
  ],
  pl: [
    "Cała przyjemność po mojej stronie{n}. Miłego wieczoru — na razie, chyba że zmienisz zdanie.",
    "Zawsze miło się z tobą rozmawia{n}. Trzymaj się — na razie, chyba że zmienisz zdanie.",
    "Zawsze do usług{n}. Udanego wieczoru — na razie, chyba że zmienisz zdanie."
  ],
  nl: [
    "Het was me een genoegen{n}. Geniet van de rest van je avond — doei, tenzij je van gedachten verandert.",
    "Altijd fijn om met je te praten{n}. Pas goed op jezelf — doei, tenzij je van gedachten verandert.",
    "Graag gedaan{n}. Fijne avond nog — doei, tenzij je van gedachten verandert."
  ],
  ar: [
    "كان من دواعي سروري{n}. استمتع ببقية ليلتك — مع السلامة، إلا إذا غيّرت رأيك.",
    "دائمًا ممتع الحديث معك{n}. اعتنِ بنفسك — مع السلامة، إلا إذا غيّرت رأيك.",
    "في أي وقت{n}. ليلة سعيدة — مع السلامة، إلا إذا غيّرت رأيك."
  ]
};

const CHAT_LINES = {
  en: "It was a pleasure{n}. Enjoy the rest of your night — I'm here whenever you need me.",
  de: "War mir ein Vergnügen{n}. Genieß den Abend — ich bin da, wann immer du mich brauchst.",
  fr: "Ce fut un plaisir{n}. Profite bien de ta soirée — je suis là quand tu veux.",
  es: "Fue un placer{n}. Disfruta la noche — aquí estoy cuando me necesites.",
  it: "È stato un piacere{n}. Goditi la serata — sono qui quando vuoi.",
  pt: "Foi um prazer{n}. Aproveite a noite — estou aqui sempre que precisar.",
  ru: "Было приятно поговорить{n}. Хорошего вечера — я рядом, когда понадоблюсь.",
  el: "Ήταν χαρά μου{n}. Καλή βραδιά — είμαι εδώ όποτε με χρειαστείς.",
  pl: "Cała przyjemność po mojej stronie{n}. Miłego wieczoru — jestem tu, kiedy tylko zechcesz.",
  nl: "Het was me een genoegen{n}. Fijne avond — ik ben er wanneer je me nodig hebt.",
  ar: "كان من دواعي سروري{n}. استمتع بليلتك — أنا هنا متى احتجتني."
};

/** The goodbye's own language when its script gives it away (a Russian "пока" in an English UI), else the UI's. */
function replyLang(raw, uiLanguage) {
  const text = String(raw || "");
  if (/[\u0400-\u04FF]/.test(text)) return "ru";
  if (/[\u0370-\u03FF\u1F00-\u1FFF]/.test(text)) return "el";
  if (/[\u0600-\u06FF]/.test(text)) return "ar";
  return langOf(uiLanguage);
}

function langOf(lang) {
  const code = String(lang || "").slice(0, 2).toLowerCase();
  return LANGS.includes(code) ? code : "en";
}

function nameBit(name, lang) {
  const clean = String(name || "").replace(/[^\p{L}\p{M}\s'’-]/gu, "").replace(/\s+/g, " ").trim().slice(0, 40);
  if (!clean) return "";
  return `${lang === "ar" ? "، " : ", "}${clean}`;
}

/**
 * The goodbye line. voice = it ends the call ("…unless you change your mind"); pick = 0..2 for variety
 * (callers pass something that changes per turn, e.g. the clock).
 */
function goodbyeReply({lang, name, voice, pick} = {}) {
  const code = langOf(lang);
  const n = nameBit(name, code);
  if (!voice) return CHAT_LINES[code].replace("{n}", n);
  const lines = CALL_LINES[code];
  const i = Math.abs(Math.floor(Number(pick) || 0)) % lines.length;
  return lines[i].replace("{n}", n);
}

module.exports = {
  CLOSE_AFTER_MS,
  LANGS,
  FAREWELLS,
  HANGUPS,
  CALL_LINES,
  CHAT_LINES,
  normalize,
  goodbyeKind,
  goodbyeReply,
  replyLang
};

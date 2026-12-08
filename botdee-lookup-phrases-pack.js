/* BOT DEE lookup phrase stems — all 11 langs, packaged only (no Gemini).
   Shared by functions/botdee-lookup-phrases.js and browser bot-dee-chat.js via BOTDEELookupPhrases. */
"use strict";

const ALLOWED_LANGS = Object.freeze(["en", "de", "fr", "es", "it", "pt", "ru", "el", "pl", "nl", "ar"]);

/** Leading articles after about-phrases (destination + people). */
const LEADING_ARTICLE = /^(?:the|a|an|le|la|les|l|el|la|los|las|il|lo|gli|i|o|a|os|as|der|die|das|den|dem|des|ein|eine|το|την|τον|της|του|τη|al|del|della|di)\s+/iu;

const DESTINATION_ABOUT_BY_LANG = Object.freeze({
  en: [
    "what do you know about",
    "what do you know of",
    "what can you tell me about",
    "what's know about",
    "what is know about",
    "tell me about",
    "describe",
    "and what about",
    "and how about",
    "what about",
    "how about"
  ],
  de: [
    "was weisst du ueber",
    "was weißt du über",
    "was kannst du mir ueber erzaehlen",
    "was kannst du mir über erzählen",
    "erzaehl mir von",
    "erzähl mir von",
    "beschreibe",
    "und was ist mit",
    "was ist mit"
  ],
  fr: [
    "qu est ce que tu sais sur",
    "qu'est-ce que tu sais sur",
    "que sais tu sur",
    "que sais-tu sur",
    "raconte moi",
    "raconte-moi",
    "parle moi de",
    "parle-moi de",
    "dis moi sur",
    "dis-moi sur",
    "decris",
    "décris",
    "et qu en est il de",
    "et qu'en est-il de"
  ],
  es: [
    "que sabes de",
    "qué sabes de",
    "que puedes contarme sobre",
    "qué puedes contarme sobre",
    "cuentame sobre",
    "cuéntame sobre",
    "hablame de",
    "háblame de",
    "dime sobre",
    "describe",
    "y que tal",
    "y qué tal"
  ],
  it: [
    "cosa sai di",
    "cosa sai del",
    "cosa sai della",
    "cosa puoi dirmi di",
    "raccontami di",
    "parlami di",
    "dimmi di",
    "descrivi",
    "e riguardo a"
  ],
  pt: [
    "o que voce sabe sobre",
    "o que você sabe sobre",
    "o que podes contar me sobre",
    "conta me sobre",
    "conta-me sobre",
    "fala me sobre",
    "fala-me sobre",
    "fale me sobre",
    "fale-me sobre",
    "descreva",
    "e quanto a"
  ],
  ru: [
    "что ты знаешь о",
    "что ты знаешь про",
    "расскажи мне о",
    "расскажи про",
    "опиши",
    "а как насчет",
    "а как насчёт"
  ],
  el: [
    "τι ξερεις για",
    "τι ξέρεις για",
    "τι μπορεις να μου πεις για",
    "τι μπορείς να μου πεις για",
    "πες μου για το",
    "πες μου για",
    "περιγραψε",
    "περίγραψε",
    "και τι γινεται με",
    "και τι γίνεται με"
  ],
  pl: [
    "co wiesz o",
    "co mozesz mi powiedziec o",
    "co możesz mi powiedzieć o",
    "opowiedz mi o",
    "opisz",
    "a co z"
  ],
  nl: [
    "wat weet je over",
    "wat kun je me vertellen over",
    "vertel me over",
    "beschrijf",
    "en hoe zit het met"
  ],
  ar: [
    "ماذا تعرف عن",
    "ماذا تعلم عن",
    "أخبرني عن",
    "اخبرني عن",
    "حدثني عن",
    "صف",
    "وماذا عن"
  ]
});

const PEOPLE_WHO_IS_BY_LANG = Object.freeze({
  en: ["who is", "who s", "who's"],
  de: ["wer ist"],
  fr: ["qui est", "c est qui", "c'est qui"],
  es: ["quien es", "quién es"],
  it: ["chi e", "chi è"],
  pt: ["quem e", "quem é"],
  ru: ["кто такой", "кто это"],
  el: ["ποιος ειναι", "ποιος είναι", "τις ειναι", "τις είναι"],
  pl: ["kto to jest", "kim jest"],
  nl: ["wie is"],
  ar: ["من هو", "مَن هو", "من هي"]
});

const PEOPLE_DO_YOU_KNOW_BY_LANG = Object.freeze({
  en: ["do you know", "did you meet"],
  de: ["kennst du", "kennen sie"],
  fr: ["tu connais", "connais tu", "connais-tu"],
  es: ["conoces", "sabes quien es"],
  it: ["conosci"],
  pt: ["voce conhece", "você conhece", "conheces"],
  ru: ["ты знаешь", "вы знаете"],
  el: ["τον ξερεις", "τον ξέρεις", "την ξερεις", "την ξέρεις"],
  pl: ["czy znasz", "znasz"],
  nl: ["ken je", "ken jij"],
  ar: ["هل تعرف", "هل تعلم"]
});

const PEOPLE_KNOW_OF_BY_LANG = Object.freeze({
  en: [
    "what do you know about",
    "what do you know of",
    "what can you tell me about",
    "tell me about",
    "describe"
  ],
  de: [
    "was weisst du ueber",
    "was weißt du über",
    "was kannst du mir ueber erzaehlen",
    "erzaehl mir von",
    "erzähl mir von",
    "beschreibe"
  ],
  fr: [
    "qu est ce que tu sais sur",
    "qu'est-ce que tu sais sur",
    "parle moi de",
    "parle-moi de",
    "raconte moi",
    "raconte-moi",
    "decris",
    "décris"
  ],
  es: [
    "que sabes de",
    "qué sabes de",
    "hablame de",
    "háblame de",
    "cuentame sobre",
    "cuéntame sobre",
    "dime sobre",
    "describe"
  ],
  it: ["cosa sai di", "parlami di", "dimmi di", "descrivi"],
  pt: [
    "o que voce sabe sobre",
    "o que você sabe sobre",
    "fale me sobre",
    "fale-me sobre",
    "descreva"
  ],
  ru: ["что ты знаешь о", "расскажи про", "опиши"],
  el: ["τι ξερεις για", "τι ξέρεις για", "πες μου για", "περιγραψε", "περίγραψε"],
  pl: ["co wiesz o", "opowiedz mi o", "opisz"],
  nl: ["wat weet je over", "vertel me over", "beschrijf"],
  ar: ["ماذا تعرف عن", "حدثني عن", "أخبرني عن", "صف"]
});

const PEOPLE_WHAT_ABOUT_BY_LANG = Object.freeze({
  en: ["and what about", "and how about", "what about", "how about"],
  de: ["und was ist mit", "was ist mit"],
  fr: ["et qu en est il de", "et qu'en est-il de"],
  es: ["y que tal", "y qué tal"],
  it: ["e riguardo a"],
  pt: ["e quanto a"],
  ru: ["а как насчет", "а как насчёт"],
  el: ["και τι γινεται με", "και τι γίνεται με"],
  pl: ["a co z"],
  nl: ["en hoe zit het met"],
  ar: ["وماذا عن"]
});

const PEOPLE_PROFILE_OF_BY_LANG = Object.freeze({
  en: [
    "what is on the profile of",
    "what's on the profile of",
    "what is on the profile for",
    "look up",
    "lookup"
  ],
  de: ["was steht im profil von", "nachschlagen"],
  fr: ["quel est le profil de", "cherche"],
  es: ["que hay en el perfil de", "busca el perfil de"],
  it: ["cosa c e nel profilo di", "cerca il profilo di"],
  pt: ["o que ha no perfil de", "procura o perfil de"],
  ru: ["что в профиле", "найди профиль"],
  el: ["τι εχει το προφιλ του", "τι έχει το προφίλ του"],
  pl: ["co jest w profilu", "wyszukaj"],
  nl: ["wat staat op het profiel van", "zoek op"],
  ar: ["ما الذي في ملف", "ابحث عن ملف"]
});

const PEOPLE_FIND_BY_LANG = Object.freeze({
  en: ["search for", "find"],
  de: ["suche nach", "finde"],
  fr: ["cherche", "trouve", "recherche"],
  es: ["busca", "encuentra", "buscar"],
  it: ["cerca", "trova"],
  pt: ["procura", "encontra", "buscar"],
  ru: ["найди", "поиск"],
  el: ["βρες", "αναζητησε", "αναζήτησε"],
  pl: ["znajdz", "znajdź", "szukaj"],
  nl: ["zoek", "vind"],
  ar: ["ابحث عن", "جد"]
});

function foldLookupChars(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[\u2018\u2019\u201B\u2032`´]/g, "'")
    .replace(/[\u201C\u201D]/g, '"');
}

function normalizeLookupNeedle(value) {
  return foldLookupChars(value)
    .toLowerCase()
    .replace(/^@+/, "")
    .replace(/\bwho['']s\b/g, "who is")
    .replace(/\bwhat['']s\b/g, "what is")
    .replace(/['"]/g, "")
    .replace(/[^\p{L}\p{N}@\s._/-]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function flattenByLang(byLang) {
  const out = [];
  ALLOWED_LANGS.forEach(lang => {
    (byLang[lang] || []).forEach(phrase => out.push({lang, phrase}));
  });
  return out;
}

function sortedPhrases(byLang) {
  return flattenByLang(byLang)
    .map(row => ({...row, norm: normalizeLookupNeedle(row.phrase)}))
    .filter(row => row.norm.length > 0)
    .sort((a, b) => b.norm.length - a.norm.length);
}

function mergeLangMaps(...maps) {
  const out = {};
  ALLOWED_LANGS.forEach(lang => {
    out[lang] = [];
    maps.forEach(map => {
      out[lang] = out[lang].concat(map[lang] || []);
    });
  });
  return out;
}

const DESTINATION_ABOUT_SORTED = sortedPhrases(DESTINATION_ABOUT_BY_LANG);
const PEOPLE_PREFIX_SORTED = sortedPhrases(mergeLangMaps(
  PEOPLE_WHO_IS_BY_LANG,
  PEOPLE_DO_YOU_KNOW_BY_LANG,
  PEOPLE_KNOW_OF_BY_LANG,
  PEOPLE_WHAT_ABOUT_BY_LANG,
  PEOPLE_PROFILE_OF_BY_LANG,
  PEOPLE_FIND_BY_LANG
));

function stripLeadingPhraseList(raw, sortedList, stripArticles) {
  const original = String(raw || "").trim();
  let hay = normalizeLookupNeedle(original);
  if (!hay) return "";
  for (const row of sortedList) {
    const p = row.norm;
    if (!p) continue;
    if (hay === p) return "";
    if (hay.startsWith(`${p} `)) {
      hay = hay.slice(p.length).trim();
      if (stripArticles) hay = hay.replace(LEADING_ARTICLE, "").trim();
      return hay;
    }
  }
  return "";
}

function stripDestinationLookupPrefix(raw) {
  return stripLeadingPhraseList(raw, DESTINATION_ABOUT_SORTED, true);
}

function stripPeopleLookupPrefix(raw) {
  return stripLeadingPhraseList(raw, PEOPLE_PREFIX_SORTED, false);
}

function hayStartsWithPhrase(raw, sortedList) {
  const hay = normalizeLookupNeedle(raw);
  if (!hay) return false;
  return sortedList.some(row => {
    const p = row.norm;
    return hay === p || hay.startsWith(`${p} `);
  });
}

function testsWhoIs(raw) {
  return hayStartsWithPhrase(raw, sortedPhrases(PEOPLE_WHO_IS_BY_LANG));
}

function testsDoYouKnow(raw) {
  return hayStartsWithPhrase(raw, sortedPhrases(PEOPLE_DO_YOU_KNOW_BY_LANG));
}

function testsKnowOf(raw) {
  return hayStartsWithPhrase(raw, sortedPhrases(PEOPLE_KNOW_OF_BY_LANG));
}

function testsWhatAbout(raw) {
  return hayStartsWithPhrase(raw, sortedPhrases(PEOPLE_WHAT_ABOUT_BY_LANG));
}

function testsProfileOf(raw) {
  return hayStartsWithPhrase(raw, sortedPhrases(PEOPLE_PROFILE_OF_BY_LANG));
}

function matchFindSuffix(raw) {
  const hay = normalizeLookupNeedle(raw);
  if (!hay) return "";
  const list = sortedPhrases(PEOPLE_FIND_BY_LANG);
  for (const row of list) {
    const p = row.norm;
    if (!p) continue;
    if (hay.startsWith(`${p} `)) return hay.slice(p.length).trim();
  }
  return "";
}

function hasDestinationAboutPrefix(raw) {
  return hayStartsWithPhrase(raw, DESTINATION_ABOUT_SORTED);
}

function phraseCountPerLang() {
  const countMap = (byLang) => {
    const out = {};
    ALLOWED_LANGS.forEach(lang => {
      out[lang] = (byLang[lang] || []).length;
    });
    return out;
  };
  return {
    destinationAbout: countMap(DESTINATION_ABOUT_BY_LANG),
    peopleWhoIs: countMap(PEOPLE_WHO_IS_BY_LANG),
    peopleKnowOf: countMap(PEOPLE_KNOW_OF_BY_LANG)
  };
}

const api = {
  ALLOWED_LANGS,
  normalizeLookupNeedle,
  stripDestinationLookupPrefix,
  stripPeopleLookupPrefix,
  hasDestinationAboutPrefix,
  testsWhoIs,
  testsDoYouKnow,
  testsKnowOf,
  testsWhatAbout,
  testsProfileOf,
  matchFindSuffix,
  phraseCountPerLang,
  DESTINATION_ABOUT_BY_LANG,
  PEOPLE_WHO_IS_BY_LANG
};

if (typeof module !== "undefined" && module.exports) {
  module.exports = api;
}
if (typeof globalThis !== "undefined") {
  globalThis.BOTDEELookupPhrases = api;
}
/* Seasonal greetings (owner request Dec 25 2026): "Merry Christmas", "Happy holidays", "Happy New Year" and friends get a
   warm greeting back in the patron's own words. Before this, such a message fell through to the model and, when the model
   answered with no text, to the "Here is what I found" search card. Pure. No patron words are stored or logged. */
"use strict";

const TAIL = "(?:to you|to you too|you too|too|as well|back|bot ?dee|everyone|friend|my friend|there|and you|sir|boss|chief|and a happy new year|and happy new year)";
const WRAP = body => new RegExp(`^(?:(?:hey|hi|hello|yo) )?(?:bot ?dee )?${body}(?: ${TAIL})*$`);

// English (checked on the app's normalised text: lower case, no punctuation, apostrophes become spaces).
const ENGLISH = [
  ["christmas", WRAP("(?:(?:merry|happy|joyous|blessed) )+(?:christmas|xmas|x mas)")],
  ["holidays", WRAP("(?:happy (?:holidays|holiday|holiday season|festive season)|season s greetings|seasons greetings|happy holidays and merry christmas)")],
  ["hanukkah", WRAP("happy (?:hanukkah|chanukah|hanuka)")],
  ["kwanzaa", WRAP("happy kwanzaa")],
  ["newyear", WRAP("(?:happy new year|hny|happy 2027)")],
  ["eid", WRAP("(?:eid mubarak|happy eid)")],
  ["diwali", WRAP("(?:happy diwali|happy deepavali)")]
];

const REPLIES = Object.freeze({
  christmas: "Merry Christmas to you too! I hope it's a good one. What can I help you with?",
  holidays: "Happy holidays to you too! What can I help you with?",
  hanukkah: "Happy Hanukkah to you too! What can I help you with?",
  kwanzaa: "Happy Kwanzaa to you too! What can I help you with?",
  newyear: "Happy New Year to you too! Here's to a great one. What can I help you with?",
  eid: "Eid Mubarak to you too! What can I help you with?",
  diwali: "Happy Diwali to you too! What can I help you with?"
});

// Christmas in the app's other languages (checked on the lower-cased original, accents kept). Reply in the same language.
const CHRISTMAS = [
  ["fr", ["joyeux noël", "joyeux noel"], "Joyeux Noël à vous aussi ! Comment puis-je vous aider ?"],
  ["de", ["frohe weihnachten", "fröhliche weihnachten"], "Frohe Weihnachten auch Ihnen! Wie kann ich helfen?"],
  ["es", ["feliz navidad"], "¡Feliz Navidad para ti también! ¿En qué puedo ayudarte?"],
  ["nl", ["vrolijk kerstfeest", "fijne kerst", "zalig kerstfeest"], "Fijne kerst ook voor jou! Waarmee kan ik helpen?"],
  ["ru", ["с рождеством", "с рождеством христовым"], "С Рождеством и вас! Чем могу помочь?"],
  ["it", ["buon natale"], "Buon Natale anche a te! Come posso aiutarti?"],
  ["pt", ["feliz natal"], "Feliz Natal para você também! Como posso ajudar?"],
  ["el", ["καλά χριστούγεννα", "καλα χριστουγεννα"], "Καλά Χριστούγεννα και σε εσάς! Πώς μπορώ να βοηθήσω;"],
  ["pl", ["wesołych świąt", "wesolych swiat", "wesołych świąt bożego narodzenia"], "Wesołych Świąt również dla Ciebie! W czym mogę pomóc?"],
  ["ar", ["عيد ميلاد مجيد", "كريسماس سعيد"], "عيد ميلاد مجيد لك أيضاً! كيف يمكنني مساعدتك؟"]
];

function normalize(raw) {
  return String(raw || "").toLowerCase().replace(/[’']/g, " ").replace(/[^a-z0-9@ ]+/g, " ").replace(/\s+/g, " ").trim();
}

/** → null, or {key, reply}: the whole message is a seasonal greeting (a greeting plus a request goes to the model). */
function seasonalGreeting(raw) {
  const original = String(raw || "").trim();
  if (!original || original.length > 100) return null;
  const q = normalize(original);
  for (const [key, re] of ENGLISH) {
    if (q && re.test(q)) return {key, reply: REPLIES[key]};
  }
  const bare = original.toLowerCase().replace(/[!.,¡?]+/g, " ").replace(/\bbot ?dee\b/g, " ").replace(/\s+/g, " ").trim();
  for (const [lang, phrases, reply] of CHRISTMAS) {
    if (phrases.some(p => bare === p || bare === `${p} a ti` || bare === `${p} a todos`)) return {key: `christmas-${lang}`, reply};
  }
  return null;
}

/** One line for the model, for greetings that come with a request ("Merry Christmas! Where is a party tonight?"). */
function seasonalInstruction() {
  return "Seasonal greetings (Merry Christmas, Happy holidays, Happy Hanukkah, Happy Kwanzaa, Happy New Year, Eid Mubarak, Happy Diwali and so on): "
    + "return the greeting warmly in the same words the patron used, in one short sentence, then carry on with anything else they asked. "
    + "Never swap it for a different holiday phrase and never call a tool for the greeting itself.";
}

module.exports = {seasonalGreeting, seasonalInstruction, REPLIES};

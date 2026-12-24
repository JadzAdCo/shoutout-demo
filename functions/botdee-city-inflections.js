/* BOT DEE city inflections — case forms that patrons actually type after
   "tell me about / расскажи о / opowiedz mi o / πες μου για".
   Merged into the packaged catalog by botdee-city-tokens.mergeCatalog().
   Folding (botdee-lookup-phrases-pack.foldText) handles accents, ł, hamza and
   tonos, so list each form once in its natural spelling.
   Add a city here whenever you add one to PACKAGED with ru / pl / el aliases. */
"use strict";

const INFLECTED_ALIASES = Object.freeze({
  "washington-dc": {
    ru: ["вашингтона", "вашингтону", "вашингтоном", "вашингтоне"],
    pl: ["waszyngtonu", "waszyngtonowi", "waszyngtonem", "waszyngtonie"],
    el: ["ουάσινγκτον"]
  },
  "new-york": {
    ru: ["нью-йорка", "нью-йорку", "нью-йорком", "нью-йорке", "нью йорк", "нью йорке", "манхэттена", "манхэттене"],
    pl: ["nowego jorku", "nowym jorku", "nowemu jorkowi", "nowym jorkiem"],
    el: ["νέας υόρκης", "νεα υορκη"]
  },
  "paris": {
    ru: ["парижа", "парижу", "парижем", "париже"],
    pl: ["paryża", "paryżowi", "paryżem", "paryżu"],
    el: ["παρισιού", "παρισιου"]
  },
  "ibiza": {
    ru: ["ибицы", "ибице", "ибицу", "ибицей"],
    pl: ["ibizy", "ibizie", "ibizę", "ibizą"],
    el: ["ίμπιζας"]
  },
  "london": {
    ru: ["лондона", "лондону", "лондоном", "лондоне"],
    pl: ["londynu", "londynowi", "londynem", "londynie"],
    el: ["λονδίνου"]
  },
  "atlanta": {
    ru: ["атланты", "атланте", "атланту", "атлантой"],
    pl: ["atlanty", "atlancie", "atlantę", "atlantą"],
    el: ["ατλάντας"]
  },
  "vegas": {
    ru: ["лас-вегаса", "лас-вегасу", "лас-вегасом", "лас-вегасе", "лас вегас", "лас вегасе", "вегас", "вегасе"],
    pl: ["las vegas"],
    el: ["βέγκας"]
  },
  "cancun": {
    ru: ["канкуна", "канкуну", "канкуном", "канкуне"],
    pl: ["cancunu", "cancunie"],
    el: []
  },
  "mykonos": {
    ru: ["миконоса", "миконосу", "миконосом", "миконосе"],
    pl: ["mykonosu", "mykonosie"],
    el: ["μυκόνου", "μύκονο"]
  },
  "milan": {
    ru: ["милана", "милану", "миланом", "милане"],
    pl: ["mediolanu", "mediolanowi", "mediolanem", "mediolanie"],
    el: ["μιλάνου"]
  },
  "barcelona": {
    ru: ["барселоны", "барселоне", "барселону", "барселоной"],
    pl: ["barcelony", "barcelonie", "barcelonę", "barceloną"],
    el: ["βαρκελώνης"]
  },
  "madrid": {
    ru: ["мадрида", "мадриду", "мадридом", "мадриде"],
    pl: ["madrytu", "madrytowi", "madrytem", "madrycie"],
    el: ["μαδρίτης"]
  },
  "lisbon": {
    ru: ["лиссабона", "лиссабону", "лиссабоном", "лиссабоне"],
    pl: ["lizbony", "lizbonie", "lizbonę", "lizboną"],
    el: ["λισαβόνας"]
  },
  "seattle": {
    ru: [],
    pl: [],
    el: []
  },
  "bangkok": {
    ru: ["бангкока", "бангкоку", "бангкоком", "бангкоке"],
    pl: ["bangkoku", "bangkokiem"],
    el: []
  },
  "phuket": {
    ru: ["пхукета", "пхукету", "пхукетом", "пхукете"],
    pl: ["phuketu", "phuketem"],
    el: []
  },
  "monaco": {
    ru: ["монте-карло"],
    pl: [],
    el: []
  },
  "miami": {ru: [], pl: [], el: []},
  "bali": {ru: [], pl: [], el: []}
});

module.exports = {INFLECTED_ALIASES};

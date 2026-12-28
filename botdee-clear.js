/* BOT DEE "Clr" (ADR 0046): recognise the command and the yes / no answer, in all 11 languages.
   Whole message only, any capitals: "Clr" and "Clear" work in every language, plus each language's own word.
   Words that mean "delete" or "cancel" are left out: Clr saves the chat, and "cancella" may answer an order. */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.FLOQRBotDeeClear = api;
})(typeof window !== "undefined" ? window : null, function () {
  "use strict";
  const COMMANDS = {
    en: ["clr", "clear", "cls", "clear chat", "clear the chat", "clear this chat", "clear my chat", "clear screen", "clear the screen", "clr chat"],
    fr: ["effacer", "effacer le chat", "efface le chat", "effacer l écran", "effacer la conversation"],
    de: ["leeren", "chat leeren", "leere den chat", "den chat leeren", "bildschirm leeren"],
    es: ["limpiar", "limpiar chat", "limpiar el chat", "limpia el chat", "limpiar pantalla", "limpiar la pantalla"],
    nl: ["leegmaken", "chat leegmaken", "maak de chat leeg", "wis de chat", "chat wissen", "scherm wissen"],
    ru: ["очистить", "очисти", "очистить чат", "очисти чат", "очистить экран"],
    it: ["pulisci", "pulire", "pulisci chat", "pulisci la chat", "svuota la chat", "pulisci lo schermo"],
    pt: ["limpar", "limpar chat", "limpar o chat", "limpa o chat", "limpar a conversa", "limpar a tela", "limpar o ecrã"],
    el: ["καθαρισμός", "καθάρισε", "εκκαθάριση", "καθάρισε τη συνομιλία", "εκκαθάριση συνομιλίας", "καθαρισμός συνομιλίας"],
    pl: ["wyczyść", "wyczysc", "wyczyść czat", "wyczysc czat", "wyczyść ekran", "wyczysc ekran"],
    ar: ["مسح", "امسح", "مسح المحادثة", "امسح المحادثة", "مسح الشاشة", "امسح الشاشة"]
  };
  const YES = ["yes", "y", "yeah", "yep", "yup", "sure", "ok", "okay", "please", "do it", "go ahead", "of course", "yes please", "yes clear it",
    "oui", "ouais", "d accord", "bien sûr", "bien sur", "ja", "jawohl", "klar", "gerne", "bitte", "ja bitte",
    "sí", "si", "sì", "claro", "sí claro", "si claro", "vale", "dale", "por favor", "graag", "jazeker", "oke", "oké", "prima",
    "да", "ага", "конечно", "хорошо", "давай", "certo", "va bene", "sì grazie", "si grazie", "sim", "claro que sim", "com certeza",
    "ναι", "ναί", "εντάξει", "βεβαίως", "tak", "jasne", "oczywiście", "dobrze", "proszę", "نعم", "أجل", "اجل", "ايوه", "أيوه", "حسنا", "حسناً", "طبعا", "تمام"];
  const NO = ["no", "n", "nope", "nah", "no thanks", "no thank you", "not now", "never mind", "nevermind", "don t", "keep it", "cancel", "stop",
    "non", "non merci", "pas maintenant", "nein", "nein danke", "nicht jetzt", "no gracias", "ahora no", "nee", "nee bedankt", "nee dank je", "niet nu",
    "нет", "не надо", "нет спасибо", "не сейчас", "no grazie", "non ora", "não", "nao", "não obrigado", "não obrigada", "agora não",
    "όχι", "οχι", "όχι ευχαριστώ", "όχι τώρα", "nie", "nie dziękuję", "nie teraz", "لا", "لا شكرا", "لا شكراً", "ليس الآن"];

  function normalize(text) {
    return String(text || "")
      .toLowerCase()
      .replace(/[’'`´]/g, " ")
      .replace(/[.,!?¡¿;:"“”«»()\-–—…/\\،؟؛]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }
  const COMMAND_SET = new Set(Object.values(COMMANDS).flat().map(normalize));
  const YES_SET = new Set(YES.map(normalize));
  const NO_SET = new Set(NO.map(normalize));

  const isClearCommand = text => COMMAND_SET.has(normalize(text));
  /** "yes", "no", or "" when it is something else. `labels` are the texts of the Yes and No buttons on screen. */
  function classifyAnswer(text, labels) {
    const said = normalize(text);
    if (!said) return "";
    if (YES_SET.has(said) || said === normalize(labels && labels.yes)) return "yes";
    if (NO_SET.has(said) || said === normalize(labels && labels.no)) return "no";
    return "";
  }
  return {COMMANDS, isClearCommand, classifyAnswer};
});

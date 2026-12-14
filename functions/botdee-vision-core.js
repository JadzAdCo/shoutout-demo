/* BOT DEE Vision (beta, s3.4.022) — pure helpers for the patron's phone camera.
   When BOT DEE Voice runs on the owner's cloned Anam voice, the browser attaches ONE compressed camera snapshot
   (JPEG, max 640 px wide) to a voice turn. executeBotSession passes it to BOT DEE's own brain (runGeminiSession,
   same persona, tools and languages) with the short instruction below. The frame is never stored, logged or
   sent anywhere except that one Gemini request.
   Owner rule (Dec 10 2026): BOT DEE never identifies a real person from the camera.
   Wiring: docs/FEATURE-WIRING.md → "BOT DEE Face + Vision (beta)". */
"use strict";

const MIN_FRAME_CHARS = 1000; // a real 160 px JPEG is larger than this
const MAX_FRAME_CHARS = 700000; // ~512 KB decoded; the browser sends ~40–150 KB
const BASE64_RE = /^[A-Za-z0-9+/]+={0,2}$/;

/** Raw base64 JPEG (no data: prefix) or "" when it is not one. */
function cleanVisionFrame(raw) {
  if (typeof raw !== "string") return "";
  const value = raw.trim();
  if (value.length < MIN_FRAME_CHARS || value.length > MAX_FRAME_CHARS) return "";
  if (!BASE64_RE.test(value)) return "";
  // JPEG files start with FF D8 FF, which base64-encodes to "/9j/".
  if (!value.startsWith("/9j/")) return "";
  return value;
}

/* Visual cues in all 11 BOT DEE languages. A match routes the turn straight to BOT DEE's brain with the frame,
   skipping the local People / Place routing (so "who is this?" never becomes a People SMARTview lookup).
   Over-matching is cheap: the brain keeps every BOT DEE tool, so "what's this club like?" still works. */
const L = "\\p{L}";
const word = list => new RegExp(`(?<![${L}])(?:${list.join("|")})(?![${L}])`, "iu");
const part = list => new RegExp(`(?:${list.join("|")})`, "iu");
const VISUAL_CUES = [
  // en
  word(["(?:can|do) you see", "what do you see", "look at (?:this|that|it|my)", "take a look", "camera",
    "(?:i'm|i’m|i am) holding", "what am i (?:holding|wearing|looking at|showing you)", "hold(?:ing)? (?:this )?up", "in my hand", "in front of me",
    "what(?:'s|’s| is) (?:this|that|it)", "who(?:'s|’s| is) (?:this|that)", "read (?:this|that|it)",
    "what colou?r (?:is|are) (?:this|that|it|these|those)", "recogni[sz]e (?:this|that|it)", "showing you",
    "pointing (?:the camera )?at"]),
  // de
  word(["siehst du", "was siehst", "schau (?:mal|dir das)", "kamera", "ich halte", "in meiner hand",
    "was ist (?:das|dies)", "wer ist (?:das|dies)", "lies (?:das|vor)", "welche farbe hat", "erkennst du"]),
  // fr
  word(["tu vois", "vois-tu", "regarde (?:ça|ceci|cela)", "caméra", "je tiens", "dans ma main",
    "qu['’]est-ce que c['’]est", "c['’]est quoi (?:ça|ce truc)", "qui est-ce", "lis (?:ça|ceci)", "de quelle couleur",
    "tu reconnais"]),
  // es
  word(["(?:puedes|lo) ver", "qu[eé] ves", "mira (?:esto|eso)", "cámara", "camara", "(?:estoy )?sosteniendo", "en mi mano",
    "qu[eé] es (?:esto|eso)", "qui[eé]n es (?:este|esta|ese|esa)", "lee (?:esto|eso)", "de qu[eé] color", "reconoces"]),
  // it
  word(["(?:riesci a )?vedere", "cosa vedi", "guarda (?:questo|qui)", "fotocamera", "telecamera", "tengo in mano",
    "cos['’]è questo", "che cos['’]è", "chi è questo", "leggi (?:questo|qui)", "di che colore", "riconosci"]),
  // pt
  word(["(?:você|tu) (?:vê|ves)", "o que (?:você vê|vês)", "olha (?:isso|isto)", "câmera", "câmara", "estou segurando",
    "na minha mão", "o que é (?:isso|isto)", "quem é (?:esse|este|essa|esta)", "lê isto", "leia isso", "de que cor",
    "reconhece"]),
  // ru, el, pl, ar: stems match inside words
  part(["видишь", "посмотри на", "камер", "держу", "в руке", "что это", "кто это", "прочитай", "какого цвета", "узна[её]шь"]),
  part(["βλέπεις", "κοίτα (?:αυτό|εδώ)", "κάμερα", "κρατ[άώ]", "στο χέρι", "τι είναι αυτό", "ποιος είναι αυτός", "διάβασε", "τι χρώμα"]),
  part(["widzisz", "spójrz na", "popatrz na", "kamer", "trzymam", "w ręce", "co to jest", "kto to jest", "przeczytaj", "jaki kolor", "rozpoznajesz"]),
  // nl
  word(["zie je", "wat zie je", "kijk (?:hier|eens|naar dit)", "camera", "ik houd", "in mijn hand", "wat is (?:dit|dat)",
    "wie is (?:dit|dat)", "lees (?:dit|voor)", "welke kleur", "herken je"]),
  part(["هل ترى", "ماذا ترى", "شوف هذا", "انظر إلى", "الكاميرا", "كاميرا", "أمسك", "في يدي", "ما هذا", "ماهذا", "من هذا", "اقرأ", "ما لون", "هل تعرف هذا"])
];

function isVisualPrompt(prompt) {
  const text = String(prompt || "").normalize("NFC").trim();
  if (!text) return false;
  return VISUAL_CUES.some(re => re.test(text));
}

/** Added to BOT DEE's own system instruction for a camera turn. Not a new persona. */
function visionInstruction() {
  return [
    "[Camera] The patron is sharing their phone camera with you. The image attached to their latest message is what the camera saw when they finished speaking.",
    "Use it when they ask about what they are showing you. Describe only what is actually visible. If the picture is dark, blurry or does not show what they asked about, say so and ask them to point the camera again.",
    "Never identify a real person from their face, body or voice, never guess who someone is, and never guess anyone's age, ethnicity, health, religion or other sensitive traits from how they look. Do not look anyone up because of the picture. If asked who someone is, say kindly that you don't identify people from the camera, and offer to describe what you see instead.",
    "You may read text that is plainly visible, such as labels, menus, signs and bottles.",
    "This is a spoken reply: 1–3 short sentences, no lists, no markdown."
  ].join("\n");
}

/** Gemini contents with the frame in the same (last) user turn as the patron's words. */
function attachFrame(contents, frame) {
  const list = Array.isArray(contents) ? contents : [];
  const last = list[list.length - 1];
  if (!frame || !last || last.role !== "user") return list;
  last.parts = [{inlineData: {mimeType: "image/jpeg", data: frame}}, ...(Array.isArray(last.parts) ? last.parts : [])];
  return list;
}

const UNAVAILABLE = {
  en: "Sorry, I couldn't take a proper look just now. Point the camera again and ask me once more.",
  de: "Sorry, ich konnte gerade nicht richtig hinsehen. Richte die Kamera noch mal aus und frag mich erneut.",
  fr: "Désolé, je n’ai pas pu bien regarder. Pointe à nouveau la caméra et redemande-moi.",
  es: "Perdona, no pude verlo bien. Apunta otra vez la cámara y pregúntame de nuevo.",
  it: "Scusa, non sono riuscito a guardare bene. Punta di nuovo la fotocamera e chiedimelo ancora.",
  pt: "Desculpa, não consegui ver direito. Aponta a câmera de novo e pergunta outra vez.",
  ru: "Извини, сейчас не получилось как следует рассмотреть. Наведи камеру ещё раз и спроси снова.",
  el: "Συγγνώμη, δεν μπόρεσα να δω καλά. Στρέψε ξανά την κάμερα και ρώτα με πάλι.",
  pl: "Przepraszam, nie udało mi się dobrze przyjrzeć. Skieruj jeszcze raz kamerę i zapytaj ponownie.",
  nl: "Sorry, ik kon het net niet goed zien. Richt de camera nog eens en vraag het opnieuw.",
  ar: "عذرًا، لم أتمكن من الرؤية جيدًا الآن. وجّه الكاميرا مرة أخرى واسألني من جديد."
};

function unavailableReply(lang) {
  return UNAVAILABLE[String(lang || "").slice(0, 2)] || UNAVAILABLE.en;
}

module.exports = {
  MIN_FRAME_CHARS,
  MAX_FRAME_CHARS,
  cleanVisionFrame,
  isVisualPrompt,
  visionInstruction,
  attachFrame,
  unavailableReply,
  UNAVAILABLE
};

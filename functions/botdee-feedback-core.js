/* BOT DEE patron feedback (s3.4.045, owner request Dec 11 2026). Pure module, no I/O.
   Flow: the patron says they have feedback → BOT DEE asks for it (or takes it from the same message) →
   reads it back word for word and asks "Shall I send it?" → yes: email to feedback@floqmedia.com and a copy in
   botDeePatronFeedback; no: dropped. Anything else while waiting: the draft is dropped and the chat goes on.
   Store (ADR 0008, RoPA A10):
     botDeePatronFeedback/{autoId}       a sent copy: uid, text, language, channel, time; expireAt 12 months
     botDeePatronFeedback/state_{uid}    the open draft + today's send count; expireAt 1 hour after last change
   No AI call on feedback text. The email carries the patron's uid, not their name or email. */
"use strict";

const COLLECTION = "botDeePatronFeedback";
const TO = "feedback@floqmedia.com";
const FROM = "login@floqr.com"; // the existing mail sender, the allowed exception until floqr.app mail is verified
const SENT_RETENTION_MS = 365 * 24 * 60 * 60 * 1000; // 12 months after sending
const DRAFT_TTL_MS = 60 * 60 * 1000; // an unanswered draft lapses after an hour
const DAILY_LIMIT = 5;
const MIN_TEXT = 3;
const MAX_TEXT = 2000;
const LANGS = Object.freeze(["en", "de", "fr", "es", "it", "pt", "ru", "el", "pl", "nl", "ar"]);

const UB_START = "(?<![\\p{L}\\p{N}])";
const UB_END = "(?![\\p{L}\\p{N}])";

function normalize(raw) {
  return String(raw || "").normalize("NFC").replace(/\s+/g, " ").trim();
}

function lower(raw) {
  return normalize(raw).toLowerCase().replace(/[’`´]/g, "'");
}

function clean(raw, max = MAX_TEXT) {
  return normalize(raw).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").slice(0, max);
}

/* "I have feedback", "feedback: …", "tell the team that …" — in 11 languages. The words after the trigger
   (after ":", "—", "that", "dass", "que"…) become the feedback text when there are enough of them. */
const START_WORDS = [
  // en
  "i have (?:some |a bit of )?feedback", "i(?: would|'d) like to (?:give|leave|send|share) (?:some )?feedback",
  "i want to (?:give|leave|send|share) (?:some )?feedback", "can i (?:give|leave|send|share) (?:some )?feedback",
  "(?:send|pass on|give) (?:some |this |my )?feedback", "feedback for (?:the team|floqr|you|the founder|your creator)",
  "tell (?:the team|the founder|your creator|floqr|the floqr team)", "i have a suggestion", "suggestion for (?:the team|floqr)",
  "i (?:want to|would like to|'d like to) report a (?:bug|problem|issue)", "report a (?:bug|problem|issue)", "bug report",
  "i found a bug", "feedback",
  // de
  "ich habe (?:ein )?feedback", "ich möchte (?:ein )?feedback (?:geben|senden|hinterlassen)", "feedback geben",
  "sag (?:dem team|dem gründer|deinem schöpfer)", "ich habe einen vorschlag", "ich möchte einen fehler melden", "fehler melden",
  // fr
  "j'ai (?:un )?(?:retour|feedback|avis)", "je veux (?:donner|laisser|envoyer) (?:un )?(?:retour|feedback|avis)",
  "dis à l'équipe", "dis au fondateur", "j'ai une suggestion", "signaler un bug", "je veux signaler un (?:bug|problème)",
  // es
  "tengo (?:un )?(?:comentario|feedback|sugerencia)", "quiero (?:dar|dejar|enviar) (?:un |mi )?(?:comentario|feedback|opinión)",
  "dile al equipo", "dile al fundador", "reportar un (?:error|fallo|problema)", "quiero reportar un (?:error|fallo|problema)",
  // it
  "ho (?:un )?(?:feedback|suggerimento|commento)", "voglio (?:dare|lasciare|inviare) (?:un )?(?:feedback|commento|parere)",
  "di' al team", "dì al team", "di' al fondatore", "segnalare un (?:bug|errore|problema)", "voglio segnalare un (?:bug|errore|problema)",
  // pt
  "tenho (?:um )?(?:feedback|comentário|sugestão|uma sugestão)", "quero (?:dar|deixar|enviar) (?:um |meu )?(?:feedback|comentário|opinião)",
  "diz à equipe", "diga à equipe", "fala pra equipe", "diz à equipa", "reportar um (?:bug|erro|problema)", "quero reportar um (?:bug|erro|problema)",
  // ru
  "у меня (?:есть )?(?:отзыв|предложение|фидбек)", "хочу (?:оставить|отправить|дать) (?:отзыв|фидбек)",
  "передай команде", "передай основателю", "сообщить об ошибке", "хочу сообщить об ошибке", "отзыв",
  // el
  "έχω (?:ένα )?(?:σχόλιο|feedback|πρόταση)", "θέλω να (?:αφήσω|στείλω|δώσω) (?:ένα )?(?:σχόλιο|feedback)",
  "πες στην ομάδα", "πες στον ιδρυτή", "αναφορά σφάλματος", "θέλω να αναφέρω ένα (?:σφάλμα|πρόβλημα)",
  // pl
  "mam (?:opinię|uwagę|feedback|sugestię)", "chcę (?:zostawić|wysłać|przekazać) (?:opinię|feedback|uwagę)",
  "powiedz zespołowi", "powiedz założycielowi", "zgłosić błąd", "chcę zgłosić błąd",
  // nl
  "ik heb (?:wat )?feedback", "ik wil (?:graag )?feedback (?:geven|sturen|achterlaten)", "zeg tegen het team",
  "zeg tegen de oprichter", "ik heb een suggestie", "een bug melden", "ik wil een (?:bug|fout|probleem) melden",
  // ar
  "عندي (?:ملاحظة|ملاحظات|اقتراح|رأي)", "لدي (?:ملاحظة|ملاحظات|اقتراح|رأي)", "أريد (?:أن )?(?:أرسل|أترك|أقدم) (?:ملاحظة|ملاحظات|رأيي)",
  "قل للفريق", "أخبر الفريق", "أبلغ عن خطأ", "أريد الإبلاغ عن (?:خطأ|مشكلة)", "ملاحظات"
];
const START_RE = new RegExp(`^(?:hey |hi |ok |okay |so |yo |bot dee,? |please |bitte |s'il te plaît |por favor |per favore |пожалуйста |παρακαλώ |proszę |alsjeblieft |من فضلك )*(?:${START_WORDS.join("|")})${UB_END}`, "u");
const LEAD_IN_RE = /^(?:\s*(?:[:：\-–—,.!]|that|dass|que|de que|che|что|ότι|że|dat|أن)(?![\p{L}\p{N}])\s*)+/u;

/** {text} when the message starts a feedback (text may be "" — then BOT DEE asks for it), else null. */
function classifyStart(raw) {
  const original = normalize(raw);
  const low = lower(raw);
  if (!low || low.length > MAX_TEXT + 200) return null;
  const match = low.match(START_RE);
  if (!match) return null;
  // Questions about feedback ("how do I give feedback?") still start the flow; BOT DEE just asks for it.
  const rest = original.slice(match[0].length).replace(LEAD_IN_RE, "").replace(/^["“'‘«]|["”'’»]$/g, "").trim();
  const meaningful = rest.replace(/[?!.\s]/g, "");
  return {text: meaningful.length >= 8 ? clean(rest) : ""};
}

const YES = [
  "yes", "yeah", "yep", "yup", "sure", "send it", "send", "go ahead", "please do", "do it", "ok", "okay", "correct", "that's right", "bet", "say less", "fr send it",
  "ja", "jawohl", "schick es", "senden", "genau", "oui", "vas-y", "envoie", "envoie-le", "c'est ça", "sí", "si", "claro", "envíalo", "dale", "vale",
  "sì", "certo", "invialo", "manda", "sim", "isso", "pode mandar", "manda", "envia", "да", "давай", "отправь", "отправляй", "ναι", "στείλ' το", "στείλε το",
  "εντάξει", "tak", "wyślij", "jasne", "ja graag", "stuur maar", "stuur het", "klopt", "نعم", "أيوه", "ايوه", "أرسل", "ارسلها", "تمام"
];
const NO = [
  "no", "nope", "nah", "cancel", "don't", "do not", "don't send", "never mind", "nevermind", "forget it", "stop", "not now",
  "nein", "abbrechen", "vergiss es", "non", "annule", "laisse tomber", "no lo envíes", "cancela", "olvídalo", "annulla", "lascia perdere",
  "não", "nao", "cancela", "esquece", "нет", "отмена", "не надо", "забудь", "όχι", "ακύρωση", "άσ' το", "nie", "anuluj", "nieważne",
  "nee", "annuleer", "laat maar", "لا", "إلغاء", "الغاء", "انسى", "لا ترسل"
];
const strip = s => lower(s).replace(/[.!?,;:¡¿…]+/g, " ").replace(/\s+/g, " ").trim();
const YES_SET = new Set(YES.map(strip));
const NO_SET = new Set(NO.map(strip));

/** "yes" | "no" | "" for the answer to "Shall I send it?". Short answers only; anything longer is not a yes. */
function answerKind(raw) {
  const value = strip(raw);
  if (!value || value.split(" ").length > 5) return "";
  if (NO_SET.has(value)) return "no";
  if (YES_SET.has(value)) return "yes";
  const words = value.split(" ");
  if (NO_SET.has(words[0]) && words.length <= 3) return "no";
  if (YES_SET.has(words[0]) && words.length <= 3 && !NO.some(n => value.includes(strip(n)))) return "yes";
  return "";
}

const PHRASES = {
  en: {ask: "Sure — what would you like me to tell the FloqR team? I'll read it back before I send it.", confirm: "Here's your feedback: “{t}” Shall I send it to the FloqR team? Say yes to send it, or no to cancel.", sent: "Sent — thank you. The FloqR team reads every message.", cancelled: "No problem, I didn't send it.", limit: "You've sent {n} messages to the team today — that's the daily limit. Try again tomorrow.", failed: "Sorry, I couldn't send it just now. Please try again in a few minutes.", tooShort: "I didn't catch that. What would you like me to tell the FloqR team?"},
  de: {ask: "Gern — was soll ich dem FloqR-Team sagen? Ich lese es dir vor dem Senden noch einmal vor.", confirm: "Dein Feedback: „{t}“ Soll ich es an das FloqR-Team senden? Sag ja zum Senden oder nein zum Abbrechen.", sent: "Gesendet — danke. Das FloqR-Team liest jede Nachricht.", cancelled: "Kein Problem, ich habe es nicht gesendet.", limit: "Du hast dem Team heute schon {n} Nachrichten geschickt — das ist das Tageslimit. Versuch es morgen wieder.", failed: "Das konnte ich gerade nicht senden. Bitte versuch es in ein paar Minuten noch einmal.", tooShort: "Das habe ich nicht verstanden. Was soll ich dem FloqR-Team sagen?"},
  fr: {ask: "Bien sûr — que veux-tu que je transmette à l'équipe FloqR ? Je te le relirai avant de l'envoyer.", confirm: "Voici ton message : « {t} » Je l'envoie à l'équipe FloqR ? Dis oui pour l'envoyer ou non pour annuler.", sent: "Envoyé — merci. L'équipe FloqR lit chaque message.", cancelled: "Pas de souci, je ne l'ai pas envoyé.", limit: "Tu as déjà envoyé {n} messages à l'équipe aujourd'hui — c'est la limite quotidienne. Réessaie demain.", failed: "Désolé, je n'ai pas pu l'envoyer pour l'instant. Réessaie dans quelques minutes.", tooShort: "Je n'ai pas bien compris. Que veux-tu que je transmette à l'équipe FloqR ?"},
  es: {ask: "Claro — ¿qué quieres que le diga al equipo de FloqR? Te lo leeré antes de enviarlo.", confirm: "Este es tu mensaje: «{t}» ¿Lo envío al equipo de FloqR? Di sí para enviarlo o no para cancelar.", sent: "Enviado — gracias. El equipo de FloqR lee todos los mensajes.", cancelled: "Sin problema, no lo envié.", limit: "Hoy ya enviaste {n} mensajes al equipo — es el límite diario. Inténtalo mañana.", failed: "Lo siento, no pude enviarlo ahora. Inténtalo de nuevo en unos minutos.", tooShort: "No te entendí. ¿Qué quieres que le diga al equipo de FloqR?"},
  it: {ask: "Certo — cosa vuoi che dica al team di FloqR? Te lo rileggo prima di inviarlo.", confirm: "Ecco il tuo messaggio: «{t}» Lo invio al team di FloqR? Di' sì per inviarlo o no per annullare.", sent: "Inviato — grazie. Il team di FloqR legge ogni messaggio.", cancelled: "Nessun problema, non l'ho inviato.", limit: "Oggi hai già inviato {n} messaggi al team — è il limite giornaliero. Riprova domani.", failed: "Scusa, non sono riuscito a inviarlo adesso. Riprova tra qualche minuto.", tooShort: "Non ho capito. Cosa vuoi che dica al team di FloqR?"},
  pt: {ask: "Claro — o que você quer que eu diga à equipe do FloqR? Vou ler de volta antes de enviar.", confirm: "Esta é a sua mensagem: “{t}” Posso enviar para a equipe do FloqR? Diga sim para enviar ou não para cancelar.", sent: "Enviado — obrigado. A equipe do FloqR lê todas as mensagens.", cancelled: "Tudo bem, não enviei.", limit: "Você já enviou {n} mensagens à equipe hoje — é o limite diário. Tente de novo amanhã.", failed: "Desculpe, não consegui enviar agora. Tente de novo em alguns minutos.", tooShort: "Não entendi. O que você quer que eu diga à equipe do FloqR?"},
  ru: {ask: "Конечно — что передать команде FloqR? Я прочитаю это тебе перед отправкой.", confirm: "Твоё сообщение: «{t}» Отправить его команде FloqR? Скажи «да», чтобы отправить, или «нет», чтобы отменить.", sent: "Отправлено — спасибо. Команда FloqR читает каждое сообщение.", cancelled: "Хорошо, я не стал отправлять.", limit: "Сегодня ты уже отправил команде {n} сообщений — это дневной лимит. Попробуй завтра.", failed: "Не получилось отправить прямо сейчас. Попробуй через несколько минут.", tooShort: "Я не расслышал. Что передать команде FloqR?"},
  el: {ask: "Βεβαίως — τι θέλεις να πω στην ομάδα του FloqR; Θα σου το διαβάσω πριν το στείλω.", confirm: "Το μήνυμά σου: «{t}» Να το στείλω στην ομάδα του FloqR; Πες ναι για αποστολή ή όχι για ακύρωση.", sent: "Στάλθηκε — ευχαριστώ. Η ομάδα του FloqR διαβάζει κάθε μήνυμα.", cancelled: "Κανένα πρόβλημα, δεν το έστειλα.", limit: "Έχεις ήδη στείλει {n} μηνύματα στην ομάδα σήμερα — αυτό είναι το ημερήσιο όριο. Δοκίμασε αύριο.", failed: "Δεν μπόρεσα να το στείλω τώρα. Δοκίμασε ξανά σε λίγα λεπτά.", tooShort: "Δεν το έπιασα. Τι θέλεις να πω στην ομάδα του FloqR;"},
  pl: {ask: "Jasne — co mam przekazać zespołowi FloqR? Przeczytam ci to przed wysłaniem.", confirm: "Twoja wiadomość: „{t}” Wysłać ją do zespołu FloqR? Powiedz tak, aby wysłać, albo nie, aby anulować.", sent: "Wysłane — dziękuję. Zespół FloqR czyta każdą wiadomość.", cancelled: "Nie ma sprawy, nie wysłałem.", limit: "Wysłałeś dziś już {n} wiadomości do zespołu — to dzienny limit. Spróbuj jutro.", failed: "Przepraszam, nie udało się teraz wysłać. Spróbuj ponownie za kilka minut.", tooShort: "Nie zrozumiałem. Co mam przekazać zespołowi FloqR?"},
  nl: {ask: "Natuurlijk — wat wil je dat ik tegen het FloqR-team zeg? Ik lees het je voor voordat ik het verstuur.", confirm: "Dit is je bericht: ‘{t}’ Zal ik het naar het FloqR-team sturen? Zeg ja om het te versturen of nee om te annuleren.", sent: "Verstuurd — dank je. Het FloqR-team leest elk bericht.", cancelled: "Geen probleem, ik heb het niet verstuurd.", limit: "Je hebt het team vandaag al {n} berichten gestuurd — dat is de daglimiet. Probeer het morgen opnieuw.", failed: "Sorry, het versturen lukte nu niet. Probeer het over een paar minuten opnieuw.", tooShort: "Dat ving ik niet. Wat wil je dat ik tegen het FloqR-team zeg?"},
  ar: {ask: "بالتأكيد — ماذا تريد أن أقول لفريق FloqR؟ سأقرؤه لك قبل الإرسال.", confirm: "هذه ملاحظتك: «{t}» هل أرسلها إلى فريق FloqR؟ قل نعم للإرسال أو لا للإلغاء.", sent: "تم الإرسال — شكرًا لك. فريق FloqR يقرأ كل رسالة.", cancelled: "لا مشكلة، لم أرسلها.", limit: "لقد أرسلت {n} رسائل إلى الفريق اليوم — هذا هو الحد اليومي. حاول غدًا.", failed: "عذرًا، لم أتمكن من الإرسال الآن. حاول مرة أخرى بعد بضع دقائق.", tooShort: "لم أفهم ذلك. ماذا تريد أن أقول لفريق FloqR؟"}
};

function phrases(lang) {
  return PHRASES[LANGS.includes(lang) ? lang : "en"];
}

function reply(kind, lang, vars = {}) {
  let out = phrases(lang)[kind] || PHRASES.en[kind] || "";
  Object.keys(vars).forEach(k => { out = out.replace(`{${k}}`, String(vars[k])); });
  return out;
}

const dayKey = nowMs => new Date(nowMs).toISOString().slice(0, 10);

function sentToday(state, nowMs) {
  return state && state.day === dayKey(nowMs) ? Number(state.sentCount) || 0 : 0;
}

/**
 * Decide this turn. state = botDeePatronFeedback/state_{uid} (or null).
 * Returns null when feedback is not involved, else
 *   {reply, stateWrite, send?: {text}, dropDraft?: true}
 * stateWrite is the next state document (draft null = no open draft); the caller adds expireAt.
 */
function step({prompt, state, lang, nowMs = Date.now()}) {
  const draft = state && state.draft && typeof state.draft === "object" && nowMs - Number(state.draft.atMs || 0) < DRAFT_TTL_MS
    ? state.draft
    : null;
  const base = {day: dayKey(nowMs), sentCount: sentToday(state, nowMs), updatedAtMs: nowMs};
  const used = base.sentCount;
  const start = classifyStart(prompt);

  if (draft && draft.stage === "confirm") {
    const answer = answerKind(prompt);
    if (answer === "yes") {
      if (used >= DAILY_LIMIT) return {reply: reply("limit", lang, {n: used}), stateWrite: {...base, draft: null}};
      return {reply: reply("sent", lang), stateWrite: {...base, draft: null, sentCount: used + 1}, send: {text: draft.text, lang: draft.lang || lang}};
    }
    if (answer === "no") return {reply: reply("cancelled", lang), stateWrite: {...base, draft: null}};
    if (!start) return {reply: null, stateWrite: {...base, draft: null}, dropDraft: true}; // moved on
  }

  if (draft && draft.stage === "collect" && !start) {
    if (answerKind(prompt) === "no") return {reply: reply("cancelled", lang), stateWrite: {...base, draft: null}};
    const text = clean(prompt);
    if (text.replace(/[?!.\s]/g, "").length < MIN_TEXT) return {reply: reply("tooShort", lang), stateWrite: {...base, draft: {...draft, atMs: nowMs}}};
    return {reply: reply("confirm", lang, {t: text}), stateWrite: {...base, draft: {stage: "confirm", text, lang, atMs: nowMs}}};
  }

  if (!start) return null;
  if (used >= DAILY_LIMIT) return {reply: reply("limit", lang, {n: used}), stateWrite: {...base, draft: null}};
  if (!start.text) return {reply: reply("ask", lang), stateWrite: {...base, draft: {stage: "collect", lang, atMs: nowMs}}};
  return {reply: reply("confirm", lang, {t: start.text}), stateWrite: {...base, draft: {stage: "confirm", text: start.text, lang, atMs: nowMs}}};
}

/** The email to feedback@floqmedia.com: the words, language, channel, uid, version. No name, email or phone. */
function email({text, lang, channel, uid, appVersion, nowMs, feedbackId}) {
  const when = new Date(nowMs).toISOString();
  const subject = `BOT DEE feedback (${lang || "en"}) ${when.slice(0, 16).replace("T", " ")} UTC`;
  const textBody = [
    "A patron sent this feedback through BOT DEE:",
    "",
    clean(text),
    "",
    "—",
    `Language: ${lang || "en"}`,
    `Channel: ${channel === "voice" ? "voice call" : "chat"}`,
    `Patron uid: ${uid}`,
    `App version: ${appVersion || "unknown"}`,
    `Sent: ${when}`,
    `Copy: ${COLLECTION}/${feedbackId} (kept 12 months, deleted with the patron's data on request)`
  ].join("\n");
  return {to: TO, from: FROM, fromName: "BOT DEE", subject, textBody};
}

/** The stored copy. expireAtMs = 12 months after sending (Firestore TTL on expireAt). */
function sentRow({uid, text, lang, channel, appVersion, nowMs, mailLogId, delivered}) {
  return {
    uid,
    text: clean(text),
    lang: LANGS.includes(lang) ? lang : "en",
    channel: channel === "voice" ? "voice" : "chat",
    appVersion: String(appVersion || "").slice(0, 40),
    sentAtMs: nowMs,
    delivered: !!delivered,
    mailLogId: String(mailLogId || "").slice(0, 80),
    expireAtMs: nowMs + SENT_RETENTION_MS
  };
}

/**
 * When the state document may go: an hour after the last change, or — once something was sent today — not before
 * the end of that UTC day plus an hour, so the daily limit holds.
 */
function stateExpireAtMs(stateWrite, nowMs) {
  const draftEnd = nowMs + DRAFT_TTL_MS;
  if (!stateWrite || !(Number(stateWrite.sentCount) > 0)) return draftEnd;
  const dayEnd = Date.parse(`${dayKey(nowMs)}T00:00:00Z`) + 24 * 60 * 60 * 1000;
  return Math.max(draftEnd, dayEnd + DRAFT_TTL_MS);
}

module.exports = {
  COLLECTION,
  TO,
  FROM,
  SENT_RETENTION_MS,
  DRAFT_TTL_MS,
  DAILY_LIMIT,
  LANGS,
  PHRASES,
  classifyStart,
  answerKind,
  step,
  email,
  sentRow,
  stateExpireAtMs,
  stateDocId: uid => `state_${uid}`
};

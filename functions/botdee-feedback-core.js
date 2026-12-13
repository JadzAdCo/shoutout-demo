/* BOT DEE patron feedback (s3.4.046, owner request Dec 11 2026). Pure module, no I/O.
   Flow: the patron says they have feedback → BOT DEE asks for it (or takes it from the same message) →
   reads it back word for word and asks "Shall I send it?" → yes: asks whether the team may contact them by email,
   phone, both or not (owner Dec 12 2026) → email to feedback@floqmedia.com and a copy in botDeePatronFeedback;
   no: dropped. Anything else while waiting: the draft is dropped and the chat goes on.
   Store (ADR 0008, RoPA A10):
     botDeePatronFeedback/{autoId}       a sent copy: uid, text, language, channel, time; expireAt 12 months
     botDeePatronFeedback/state_{uid}    the open draft + today's send count; expireAt 1 hour after last change
   No AI call on feedback text. The email carries the patron's uid; their account email and/or phone only when they
   agreed to be contacted; never their name. */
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
  en: {ask: "Sure — what would you like me to tell the FloqR team? I'll read it back before I send it.", confirm: "Here's your feedback: “{t}” Shall I send it to the FloqR team? Say yes to send it, or no to cancel.", contact: "One more thing: may the FloqR team contact you about this? Say email, phone, both, or no.", contactAgain: "Just say email, phone, both, or no — may the team contact you about this?", sentNone: "Sent — thank you. The team won't contact you about it.", sentEmail: "Sent — thank you. The team may email you about it.", sentPhone: "Sent — thank you. The team may call or text you about it.", sentBoth: "Sent — thank you. The team may email or call you about it.", noPhone: "I don't have a phone number on your account, so the team will use your email.", noEmail: "I don't have an email on your account, so the team will use your phone number.", noContact: "There's no email or phone number on your account, so the team can't reach you — but your feedback is in.", cancelled: "No problem, I didn't send it.", limit: "You've sent {n} messages to the team today — that's the daily limit. Try again tomorrow.", failed: "Sorry, I couldn't send it just now. Say yes in a minute to try again, or no to drop it.", tooShort: "I didn't catch that. What would you like me to tell the FloqR team?"},
  de: {ask: "Gern — was soll ich dem FloqR-Team sagen? Ich lese es dir vor dem Senden noch einmal vor.", confirm: "Dein Feedback: „{t}“ Soll ich es an das FloqR-Team senden? Sag ja zum Senden oder nein zum Abbrechen.", contact: "Noch etwas: Darf dich das FloqR-Team dazu kontaktieren? Sag E-Mail, Telefon, beides oder nein.", contactAgain: "Sag einfach E-Mail, Telefon, beides oder nein — darf dich das Team dazu kontaktieren?", sentNone: "Gesendet — danke. Das Team wird dich dazu nicht kontaktieren.", sentEmail: "Gesendet — danke. Das Team meldet sich eventuell per E-Mail.", sentPhone: "Gesendet — danke. Das Team meldet sich eventuell per Anruf oder SMS.", sentBoth: "Gesendet — danke. Das Team meldet sich eventuell per E-Mail oder Telefon.", noPhone: "In deinem Konto ist keine Telefonnummer hinterlegt, also nutzt das Team deine E-Mail.", noEmail: "In deinem Konto ist keine E-Mail hinterlegt, also nutzt das Team deine Telefonnummer.", noContact: "In deinem Konto sind weder E-Mail noch Telefonnummer hinterlegt, das Team kann dich also nicht erreichen — dein Feedback ist aber angekommen.", cancelled: "Kein Problem, ich habe es nicht gesendet.", limit: "Du hast dem Team heute schon {n} Nachrichten geschickt — das ist das Tageslimit. Versuch es morgen wieder.", failed: "Das konnte ich gerade nicht senden. Sag in einer Minute ja, um es erneut zu versuchen, oder nein, um es zu verwerfen.", tooShort: "Das habe ich nicht verstanden. Was soll ich dem FloqR-Team sagen?"},
  fr: {ask: "Bien sûr — que veux-tu que je transmette à l'équipe FloqR ? Je te le relirai avant de l'envoyer.", confirm: "Voici ton message : « {t} » Je l'envoie à l'équipe FloqR ? Dis oui pour l'envoyer ou non pour annuler.", contact: "Encore une chose : l'équipe FloqR peut-elle te contacter à ce sujet ? Dis e-mail, téléphone, les deux ou non.", contactAgain: "Dis simplement e-mail, téléphone, les deux ou non — l'équipe peut-elle te contacter à ce sujet ?", sentNone: "Envoyé — merci. L'équipe ne te contactera pas à ce sujet.", sentEmail: "Envoyé — merci. L'équipe pourra t'écrire par e-mail.", sentPhone: "Envoyé — merci. L'équipe pourra t'appeler ou t'envoyer un SMS.", sentBoth: "Envoyé — merci. L'équipe pourra t'écrire ou t'appeler.", noPhone: "Je n'ai pas de numéro de téléphone sur ton compte, l'équipe utilisera donc ton e-mail.", noEmail: "Je n'ai pas d'e-mail sur ton compte, l'équipe utilisera donc ton numéro de téléphone.", noContact: "Ton compte n'a ni e-mail ni numéro de téléphone, l'équipe ne pourra donc pas te joindre — mais ton message est bien envoyé.", cancelled: "Pas de souci, je ne l'ai pas envoyé.", limit: "Tu as déjà envoyé {n} messages à l'équipe aujourd'hui — c'est la limite quotidienne. Réessaie demain.", failed: "Désolé, je n'ai pas pu l'envoyer pour l'instant. Dis oui dans une minute pour réessayer, ou non pour l'abandonner.", tooShort: "Je n'ai pas bien compris. Que veux-tu que je transmette à l'équipe FloqR ?"},
  es: {ask: "Claro — ¿qué quieres que le diga al equipo de FloqR? Te lo leeré antes de enviarlo.", confirm: "Este es tu mensaje: «{t}» ¿Lo envío al equipo de FloqR? Di sí para enviarlo o no para cancelar.", contact: "Una cosa más: ¿puede el equipo de FloqR contactarte sobre esto? Di correo, teléfono, ambos o no.", contactAgain: "Solo di correo, teléfono, ambos o no — ¿puede el equipo contactarte sobre esto?", sentNone: "Enviado — gracias. El equipo no te contactará sobre esto.", sentEmail: "Enviado — gracias. Puede que el equipo te escriba por correo.", sentPhone: "Enviado — gracias. Puede que el equipo te llame o te escriba por SMS.", sentBoth: "Enviado — gracias. Puede que el equipo te escriba o te llame.", noPhone: "No tengo un número de teléfono en tu cuenta, así que el equipo usará tu correo.", noEmail: "No tengo un correo en tu cuenta, así que el equipo usará tu número de teléfono.", noContact: "Tu cuenta no tiene correo ni teléfono, así que el equipo no podrá contactarte — pero tu mensaje está enviado.", cancelled: "Sin problema, no lo envié.", limit: "Hoy ya enviaste {n} mensajes al equipo — es el límite diario. Inténtalo mañana.", failed: "Lo siento, no pude enviarlo ahora. Di sí en un minuto para reintentarlo, o no para descartarlo.", tooShort: "No te entendí. ¿Qué quieres que le diga al equipo de FloqR?"},
  it: {ask: "Certo — cosa vuoi che dica al team di FloqR? Te lo rileggo prima di inviarlo.", confirm: "Ecco il tuo messaggio: «{t}» Lo invio al team di FloqR? Di' sì per inviarlo o no per annullare.", contact: "Un'ultima cosa: il team di FloqR può contattarti al riguardo? Di' e-mail, telefono, entrambi o no.", contactAgain: "Di' solo e-mail, telefono, entrambi o no — il team può contattarti al riguardo?", sentNone: "Inviato — grazie. Il team non ti contatterà al riguardo.", sentEmail: "Inviato — grazie. Il team potrebbe scriverti un'e-mail.", sentPhone: "Inviato — grazie. Il team potrebbe chiamarti o mandarti un SMS.", sentBoth: "Inviato — grazie. Il team potrebbe scriverti o chiamarti.", noPhone: "Non ho un numero di telefono sul tuo account, quindi il team userà la tua e-mail.", noEmail: "Non ho un'e-mail sul tuo account, quindi il team userà il tuo numero di telefono.", noContact: "Il tuo account non ha né e-mail né telefono, quindi il team non potrà contattarti — ma il tuo messaggio è stato inviato.", cancelled: "Nessun problema, non l'ho inviato.", limit: "Oggi hai già inviato {n} messaggi al team — è il limite giornaliero. Riprova domani.", failed: "Scusa, non sono riuscito a inviarlo adesso. Di' sì tra un minuto per riprovare, o no per lasciar perdere.", tooShort: "Non ho capito. Cosa vuoi che dica al team di FloqR?"},
  pt: {ask: "Claro — o que você quer que eu diga à equipe do FloqR? Vou ler de volta antes de enviar.", confirm: "Esta é a sua mensagem: “{t}” Posso enviar para a equipe do FloqR? Diga sim para enviar ou não para cancelar.", contact: "Só mais uma coisa: a equipe do FloqR pode entrar em contato com você sobre isso? Diga e-mail, telefone, os dois ou não.", contactAgain: "É só dizer e-mail, telefone, os dois ou não — a equipe pode entrar em contato sobre isso?", sentNone: "Enviado — obrigado. A equipe não vai entrar em contato sobre isso.", sentEmail: "Enviado — obrigado. A equipe pode te mandar um e-mail.", sentPhone: "Enviado — obrigado. A equipe pode te ligar ou mandar SMS.", sentBoth: "Enviado — obrigado. A equipe pode te mandar e-mail ou ligar.", noPhone: "Não tenho um número de telefone na sua conta, então a equipe vai usar seu e-mail.", noEmail: "Não tenho um e-mail na sua conta, então a equipe vai usar seu telefone.", noContact: "Sua conta não tem e-mail nem telefone, então a equipe não poderá te contatar — mas sua mensagem foi enviada.", cancelled: "Tudo bem, não enviei.", limit: "Você já enviou {n} mensagens à equipe hoje — é o limite diário. Tente de novo amanhã.", failed: "Desculpe, não consegui enviar agora. Diga sim daqui a um minuto para tentar de novo, ou não para desistir.", tooShort: "Não entendi. O que você quer que eu diga à equipe do FloqR?"},
  ru: {ask: "Конечно — что передать команде FloqR? Я прочитаю это тебе перед отправкой.", confirm: "Твоё сообщение: «{t}» Отправить его команде FloqR? Скажи «да», чтобы отправить, или «нет», чтобы отменить.", contact: "И ещё: можно команде FloqR связаться с тобой по этому поводу? Скажи «почта», «телефон», «оба» или «нет».", contactAgain: "Просто скажи «почта», «телефон», «оба» или «нет» — можно команде связаться с тобой?", sentNone: "Отправлено — спасибо. Команда не будет с тобой связываться.", sentEmail: "Отправлено — спасибо. Команда может написать тебе на почту.", sentPhone: "Отправлено — спасибо. Команда может позвонить или написать SMS.", sentBoth: "Отправлено — спасибо. Команда может написать или позвонить.", noPhone: "В твоём аккаунте нет номера телефона, поэтому команда напишет на почту.", noEmail: "В твоём аккаунте нет почты, поэтому команда свяжется по телефону.", noContact: "В твоём аккаунте нет ни почты, ни телефона, так что команда не сможет связаться с тобой — но сообщение отправлено.", cancelled: "Хорошо, я не стал отправлять.", limit: "Сегодня ты уже отправил команде {n} сообщений — это дневной лимит. Попробуй завтра.", failed: "Не получилось отправить прямо сейчас. Скажи «да» через минуту, чтобы попробовать снова, или «нет», чтобы отменить.", tooShort: "Я не расслышал. Что передать команде FloqR?"},
  el: {ask: "Βεβαίως — τι θέλεις να πω στην ομάδα του FloqR; Θα σου το διαβάσω πριν το στείλω.", confirm: "Το μήνυμά σου: «{t}» Να το στείλω στην ομάδα του FloqR; Πες ναι για αποστολή ή όχι για ακύρωση.", contact: "Κάτι ακόμα: μπορεί η ομάδα του FloqR να επικοινωνήσει μαζί σου γι' αυτό; Πες email, τηλέφωνο, και τα δύο ή όχι.", contactAgain: "Πες απλώς email, τηλέφωνο, και τα δύο ή όχι — μπορεί η ομάδα να επικοινωνήσει μαζί σου;", sentNone: "Στάλθηκε — ευχαριστώ. Η ομάδα δεν θα επικοινωνήσει μαζί σου γι' αυτό.", sentEmail: "Στάλθηκε — ευχαριστώ. Η ομάδα ίσως σου στείλει email.", sentPhone: "Στάλθηκε — ευχαριστώ. Η ομάδα ίσως σε καλέσει ή σου στείλει SMS.", sentBoth: "Στάλθηκε — ευχαριστώ. Η ομάδα ίσως σου στείλει email ή σε καλέσει.", noPhone: "Δεν έχω αριθμό τηλεφώνου στον λογαριασμό σου, οπότε η ομάδα θα χρησιμοποιήσει το email σου.", noEmail: "Δεν έχω email στον λογαριασμό σου, οπότε η ομάδα θα χρησιμοποιήσει το τηλέφωνό σου.", noContact: "Ο λογαριασμός σου δεν έχει ούτε email ούτε τηλέφωνο, οπότε η ομάδα δεν μπορεί να σε βρει — αλλά το μήνυμά σου στάλθηκε.", cancelled: "Κανένα πρόβλημα, δεν το έστειλα.", limit: "Έχεις ήδη στείλει {n} μηνύματα στην ομάδα σήμερα — αυτό είναι το ημερήσιο όριο. Δοκίμασε αύριο.", failed: "Δεν μπόρεσα να το στείλω τώρα. Πες ναι σε ένα λεπτό για να ξαναδοκιμάσω ή όχι για να το αφήσουμε.", tooShort: "Δεν το έπιασα. Τι θέλεις να πω στην ομάδα του FloqR;"},
  pl: {ask: "Jasne — co mam przekazać zespołowi FloqR? Przeczytam ci to przed wysłaniem.", confirm: "Twoja wiadomość: „{t}” Wysłać ją do zespołu FloqR? Powiedz tak, aby wysłać, albo nie, aby anulować.", contact: "Jeszcze jedno: czy zespół FloqR może się z tobą w tej sprawie skontaktować? Powiedz e-mail, telefon, oba albo nie.", contactAgain: "Powiedz tylko e-mail, telefon, oba albo nie — czy zespół może się z tobą skontaktować?", sentNone: "Wysłane — dziękuję. Zespół nie będzie się z tobą w tej sprawie kontaktować.", sentEmail: "Wysłane — dziękuję. Zespół może napisać do ciebie e-mail.", sentPhone: "Wysłane — dziękuję. Zespół może zadzwonić lub wysłać SMS.", sentBoth: "Wysłane — dziękuję. Zespół może napisać lub zadzwonić.", noPhone: "Na twoim koncie nie ma numeru telefonu, więc zespół użyje twojego e-maila.", noEmail: "Na twoim koncie nie ma e-maila, więc zespół użyje twojego numeru telefonu.", noContact: "Na twoim koncie nie ma e-maila ani telefonu, więc zespół nie będzie mógł się skontaktować — ale wiadomość została wysłana.", cancelled: "Nie ma sprawy, nie wysłałem.", limit: "Wysłałeś dziś już {n} wiadomości do zespołu — to dzienny limit. Spróbuj jutro.", failed: "Przepraszam, nie udało się teraz wysłać. Powiedz tak za minutę, aby spróbować ponownie, albo nie, aby zrezygnować.", tooShort: "Nie zrozumiałem. Co mam przekazać zespołowi FloqR?"},
  nl: {ask: "Natuurlijk — wat wil je dat ik tegen het FloqR-team zeg? Ik lees het je voor voordat ik het verstuur.", confirm: "Dit is je bericht: ‘{t}’ Zal ik het naar het FloqR-team sturen? Zeg ja om het te versturen of nee om te annuleren.", contact: "Nog één ding: mag het FloqR-team hierover contact met je opnemen? Zeg e-mail, telefoon, allebei of nee.", contactAgain: "Zeg gewoon e-mail, telefoon, allebei of nee — mag het team hierover contact met je opnemen?", sentNone: "Verstuurd — dank je. Het team neemt hierover geen contact met je op.", sentEmail: "Verstuurd — dank je. Het team mailt je misschien hierover.", sentPhone: "Verstuurd — dank je. Het team belt of sms't je misschien hierover.", sentBoth: "Verstuurd — dank je. Het team mailt of belt je misschien hierover.", noPhone: "Er staat geen telefoonnummer op je account, dus het team gebruikt je e-mail.", noEmail: "Er staat geen e-mailadres op je account, dus het team gebruikt je telefoonnummer.", noContact: "Je account heeft geen e-mail of telefoonnummer, dus het team kan je niet bereiken — maar je bericht is verstuurd.", cancelled: "Geen probleem, ik heb het niet verstuurd.", limit: "Je hebt het team vandaag al {n} berichten gestuurd — dat is de daglimiet. Probeer het morgen opnieuw.", failed: "Sorry, het versturen lukte nu niet. Zeg over een minuut ja om het opnieuw te proberen, of nee om het te laten.", tooShort: "Dat ving ik niet. Wat wil je dat ik tegen het FloqR-team zeg?"},
  ar: {ask: "بالتأكيد — ماذا تريد أن أقول لفريق FloqR؟ سأقرؤه لك قبل الإرسال.", confirm: "هذه ملاحظتك: «{t}» هل أرسلها إلى فريق FloqR؟ قل نعم للإرسال أو لا للإلغاء.", contact: "شيء أخير: هل يمكن لفريق FloqR التواصل معك بخصوص ذلك؟ قل البريد أو الهاتف أو كلاهما أو لا.", contactAgain: "قل فقط البريد أو الهاتف أو كلاهما أو لا — هل يمكن للفريق التواصل معك؟", sentNone: "تم الإرسال — شكرًا لك. لن يتواصل الفريق معك بخصوصها.", sentEmail: "تم الإرسال — شكرًا لك. قد يراسلك الفريق عبر البريد الإلكتروني.", sentPhone: "تم الإرسال — شكرًا لك. قد يتصل بك الفريق أو يرسل لك رسالة نصية.", sentBoth: "تم الإرسال — شكرًا لك. قد يراسلك الفريق أو يتصل بك.", noPhone: "لا يوجد رقم هاتف في حسابك، لذا سيستخدم الفريق بريدك الإلكتروني.", noEmail: "لا يوجد بريد إلكتروني في حسابك، لذا سيستخدم الفريق رقم هاتفك.", noContact: "لا يوجد بريد إلكتروني ولا رقم هاتف في حسابك، لذا لن يتمكن الفريق من التواصل معك — لكن ملاحظتك أُرسلت.", cancelled: "لا مشكلة، لم أرسلها.", limit: "لقد أرسلت {n} رسائل إلى الفريق اليوم — هذا هو الحد اليومي. حاول غدًا.", failed: "عذرًا، لم أتمكن من الإرسال الآن. قل نعم بعد دقيقة لإعادة المحاولة، أو لا للتخلي عنها.", tooShort: "لم أفهم ذلك. ماذا تريد أن أقول لفريق FloqR؟"}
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

/* Answer to "may the FloqR team contact you?" — owner Dec 12 2026: BOT DEE asks whether the patron may be contacted
   by phone or email about their feedback. "no" here means "send it, but don't contact me"; only "cancel" drops it. */
const CONTACT_WORDS = {
  email: ["email", "e-mail", "mail", "by email", "email me", "via email", "courriel", "par e-mail", "par mail", "correo", "por correo", "posta", "per e-mail", "почта", "по почте", "на почту", "имейл", "μέιλ", "με email", "mailem", "przez e-mail", "per mail", "بريد", "البريد", "البريد الإلكتروني", "ايميل", "إيميل", "بالايميل"],
  phone: ["phone", "call", "call me", "text", "text me", "sms", "by phone", "telefon", "anruf", "per telefon", "téléphone", "par téléphone", "appel", "teléfono", "por teléfono", "llamada", "telefono", "per telefono", "telefone", "por telefone", "ligação", "телефон", "по телефону", "звонок", "τηλέφωνο", "με τηλέφωνο", "telefonicznie", "telefoon", "bellen", "per telefoon", "هاتف", "الهاتف", "اتصال", "جوال", "بالهاتف"],
  both: ["both", "either", "either one", "any", "both are fine", "email and phone", "phone and email", "beides", "beide", "les deux", "ambos", "los dos", "entrambi", "tutti e due", "os dois", "ambos", "оба", "и то и другое", "και τα δύο", "oba", "obydwa", "allebei", "allebei graag", "كلاهما", "الاثنين", "الاثنان"],
  none: ["no", "nope", "nah", "no thanks", "no thank you", "don't", "don't contact me", "do not contact me", "none", "neither", "not needed", "nein", "nein danke", "non", "non merci", "no gracias", "no grazie", "não", "não obrigado", "нет", "нет спасибо", "όχι", "όχι ευχαριστώ", "nie", "nie dziękuję", "nee", "nee dank je", "لا", "لا شكرا", "لا شكرًا"],
  cancel: ["cancel", "don't send", "don't send it", "do not send it", "never mind", "forget it", "abbrechen", "nicht senden", "annule", "ne l'envoie pas", "cancela", "no lo envíes", "annulla", "non inviarlo", "cancelar", "não envie", "отмена", "не отправляй", "ακύρωση", "μην το στείλεις", "anuluj", "nie wysyłaj", "annuleer", "niet versturen", "إلغاء", "الغاء", "لا ترسلها"]
};
const CONTACT_SETS = Object.fromEntries(Object.entries(CONTACT_WORDS).map(([k, words]) => [k, new Set(words.map(strip))]));

/** "email" | "phone" | "both" | "none" | "cancel" | "" */
function contactKind(raw) {
  const value = strip(raw);
  if (!value || value.split(" ").length > 6) return "";
  for (const kind of ["cancel", "both", "email", "phone", "none"]) {
    if (CONTACT_SETS[kind].has(value)) return kind;
  }
  const words = value.split(" ");
  const has = kind => [...CONTACT_SETS[kind]].some(w => (" " + value + " ").includes(" " + w + " "));
  if (has("cancel")) return "cancel";
  const email = has("email");
  const phone = has("phone");
  if (email && phone) return "both";
  if (email) return "email";
  if (phone) return "phone";
  if (CONTACT_SETS.none.has(words[0])) return "none";
  return "";
}

/** True when BOT DEE's last message was one of his feedback questions — only then is the draft worth reading. */
function isFeedbackPrompt(text) {
  const value = normalize(text);
  if (!value) return false;
  return LANGS.some(lang => ["ask", "confirm", "contact", "contactAgain", "tooShort", "failed"].some(kind => {
    const head = PHRASES[lang][kind].split("{t}")[0].slice(0, 40);
    return head && value.startsWith(head);
  }));
}

/**
 * Decide this turn. state = botDeePatronFeedback/state_{uid} (or null).
 * Returns null when feedback is not involved, else
 *   {reply, stateWrite, send?: {text, lang, contact}, dropDraft?: true}
 * stateWrite is the next state document (draft null = no open draft); the caller adds expireAt.
 * Stages: collect → confirm (yes/no) → contact (email/phone/both/no) → send; retry (after a failed send).
 * A send does not count yet: the caller claims the draft in a transaction and counts it there.
 */
function step({prompt, state, lang, nowMs = Date.now()}) {
  const draft = state && state.draft && typeof state.draft === "object" && nowMs - Number(state.draft.atMs || 0) < DRAFT_TTL_MS
    ? state.draft
    : null;
  const base = {day: dayKey(nowMs), sentCount: sentToday(state, nowMs), updatedAtMs: nowMs};
  const used = base.sentCount;
  const start = classifyStart(prompt);
  const limitReply = () => ({reply: reply("limit", lang, {n: used}), stateWrite: {...base, draft: null}});
  const sendNow = (contact) => ({
    reply: null,
    stateWrite: {...base, draft: {...draft, stage: "sending", contact, atMs: nowMs}},
    send: {text: draft.text, lang: draft.lang || lang, contact, draftId: draft.id || ""}
  });

  if (draft && draft.stage === "confirm") {
    const answer = answerKind(prompt);
    if (answer === "yes") {
      if (used >= DAILY_LIMIT) return limitReply();
      return {reply: reply("contact", lang), stateWrite: {...base, draft: {...draft, stage: "contact", asked: 1, atMs: nowMs}}};
    }
    if (answer === "no") return {reply: reply("cancelled", lang), stateWrite: {...base, draft: null}};
    if (!start) return {reply: null, stateWrite: {...base, draft: null}, dropDraft: true}; // moved on
  }

  if (draft && draft.stage === "contact") {
    const kind = contactKind(prompt);
    if (kind === "cancel") return {reply: reply("cancelled", lang), stateWrite: {...base, draft: null}};
    if (used >= DAILY_LIMIT) return limitReply();
    if (kind) return sendNow(kind);
    if (start) return {reply: null, stateWrite: {...base, draft: null}, dropDraft: true};
    // Not understood: ask once more, then send without contact (they already said yes to sending).
    if ((Number(draft.asked) || 0) < 2) return {reply: reply("contactAgain", lang), stateWrite: {...base, draft: {...draft, asked: (Number(draft.asked) || 0) + 1, atMs: nowMs}}};
    return sendNow("none");
  }

  if (draft && draft.stage === "retry") {
    const answer = answerKind(prompt);
    if (answer === "yes") return used >= DAILY_LIMIT ? limitReply() : sendNow(draft.contact || "none");
    if (answer === "no") return {reply: reply("cancelled", lang), stateWrite: {...base, draft: null}};
    if (!start) return {reply: null, stateWrite: {...base, draft: null}, dropDraft: true};
  }

  if (draft && draft.stage === "collect" && !start) {
    if (answerKind(prompt) === "no") return {reply: reply("cancelled", lang), stateWrite: {...base, draft: null}};
    const text = clean(prompt);
    if (text.replace(/[?!.\s]/g, "").length < MIN_TEXT) return {reply: reply("tooShort", lang), stateWrite: {...base, draft: {...draft, atMs: nowMs}}};
    return {reply: reply("confirm", lang, {t: text}), stateWrite: {...base, draft: {stage: "confirm", id: draftId(nowMs), text, lang, atMs: nowMs}}};
  }

  if (!start) return null;
  if (used >= DAILY_LIMIT) return limitReply();
  if (!start.text) return {reply: reply("ask", lang), stateWrite: {...base, draft: {stage: "collect", lang, atMs: nowMs}}};
  return {reply: reply("confirm", lang, {t: start.text}), stateWrite: {...base, draft: {stage: "confirm", id: draftId(nowMs), text: start.text, lang, atMs: nowMs}}};
}

function draftId(nowMs) {
  return `${nowMs.toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Which contact details go in the email, given the patron's choice and what their account has.
 * {use: "none"|"email"|"phone"|"both", email, phone, note} — note = the extra sentence for the patron, or "".
 */
function contactPlan(choice, {email, phone} = {}) {
  const hasEmail = !!String(email || "").trim();
  const hasPhone = !!String(phone || "").trim();
  const want = ["email", "phone", "both"].includes(choice) ? choice : "none";
  if (want === "none") return {use: "none", email: "", phone: "", note: ""};
  const wantEmail = want !== "phone";
  const wantPhone = want !== "email";
  const giveEmail = (wantEmail && hasEmail) || (want === "phone" && !hasPhone && hasEmail);
  const givePhone = (wantPhone && hasPhone) || (want === "email" && !hasEmail && hasPhone);
  let note = "";
  if (!giveEmail && !givePhone) note = "noContact";
  else if (wantPhone && !hasPhone) note = "noPhone";
  else if (wantEmail && !hasEmail) note = "noEmail";
  const use = giveEmail && givePhone ? "both" : giveEmail ? "email" : givePhone ? "phone" : "none";
  return {use, email: giveEmail ? String(email).trim() : "", phone: givePhone ? String(phone).trim() : "", note};
}

/** What BOT DEE says once it is sent. */
function sentReply(lang, plan) {
  const kind = {none: "sentNone", email: "sentEmail", phone: "sentPhone", both: "sentBoth"}[plan.use] || "sentNone";
  if (plan.note === "noContact") return reply("noContact", lang); // already says the feedback was sent
  return [reply(kind, lang), plan.note ? reply(plan.note, lang) : ""].filter(Boolean).join(" ");
}

/**
 * The email to feedback@floqmedia.com: the words, language, channel, uid, version — and the patron's email and/or
 * phone only when they agreed to be contacted (contactPlan). Never their name.
 */
function email({text, lang, channel, uid, appVersion, nowMs, feedbackId, plan}) {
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
    ...contactLines(plan),
    `App version: ${appVersion || "unknown"}`,
    `Sent: ${when}`,
    `Copy: ${COLLECTION}/${feedbackId} (kept 12 months, deleted with the patron's data on request)`
  ].join("\n");
  return {to: TO, from: FROM, fromName: "BOT DEE", subject, textBody};
}

function contactLines(plan) {
  const p = plan || {use: "none"};
  if (p.use === "none") return ["Contact: the patron asked not to be contacted about this (or has no email or phone on file)."];
  const lines = [`Contact: the patron agreed to be contacted about this feedback by ${p.use === "both" ? "email or phone" : p.use}.`];
  if (p.email) lines.push(`Email: ${p.email}`);
  if (p.phone) lines.push(`Phone: ${p.phone}`);
  return lines;
}

/** The stored copy. expireAtMs = 12 months after sending (Firestore TTL on expireAt). */
function sentRow({uid, text, lang, channel, appVersion, nowMs, mailLogId, delivered, contactConsent}) {
  return {
    uid,
    text: clean(text),
    lang: LANGS.includes(lang) ? lang : "en",
    channel: channel === "voice" ? "voice" : "chat",
    appVersion: String(appVersion || "").slice(0, 40),
    sentAtMs: nowMs,
    delivered: !!delivered,
    mailLogId: String(mailLogId || "").slice(0, 80),
    // The patron's answer to "may the team contact you?" — the choice only; the address is not copied here.
    contactConsent: ["email", "phone", "both"].includes(contactConsent) ? contactConsent : "none",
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
  contactKind,
  isFeedbackPrompt,
  step,
  contactPlan,
  sentReply,
  email,
  sentRow,
  stateExpireAtMs,
  stateDocId: uid => `state_${uid}`
};

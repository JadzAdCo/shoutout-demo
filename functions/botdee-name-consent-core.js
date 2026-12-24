/* BOT DEE: remember a friend's first name — only with that friend's own consent (Release 2 C, Phase 1).
   Owner brief Dec 11 2026; plan agreed: names only, no faces or voiceprints (face/voice recognition waits for a
   lawyer). Pure module, no I/O. ADR 0010, RoPA A11.

   Flow: the patron says "remember my friend Amara" → BOT DEE creates a pending consent and gives the patron a
   consent card (botdee-name-consent.html?manage=…). The friend agrees in their own language, either
     • on the consent page (QR code on the patron's screen, or a link the patron sends): 18+ box + "I agree"; or
     • out loud: the patron records the friend reading one sentence; Gemini checks it is a clear yes in that
       language, and the clip is kept as proof.
   On agreement the friend gets a withdrawal link (shown on their screen, or as a QR code on the patron's screen).

   Stores
     botDeeNameConsents/{id}   patronUid, first name, friend's language, method, statement version + text,
                               status, times, invite token (pending only), withdrawal-token hash; expireAt
     botDeeConsentProof/{id}   what was agreed and how: statement text, language, 18+ confirmation, time; for
                               verbal consent the audio clip and its transcript; expireAt (same as the consent)
   Retention: pending 24 hours; granted 12 months, then BOT DEE forgets and must ask again; declined, withdrawn
   or forgotten = deleted at once (no tombstone). */
"use strict";

const crypto = require("crypto");

const COLLECTION = "botDeeNameConsents";
const PROOF_COLLECTION = "botDeeConsentProof";
const STATEMENT_VERSION = "2026-12-13.v1";
const LANGS = Object.freeze(["en", "de", "fr", "es", "it", "pt", "ru", "el", "pl", "nl", "ar"]);
const LANG_NAMES = Object.freeze({
  en: "English", de: "Deutsch", fr: "Français", es: "Español", it: "Italiano", pt: "Português", ru: "Русский",
  el: "Ελληνικά", pl: "Polski", nl: "Nederlands", ar: "العربية"
});
const PENDING_MS = 24 * 60 * 60 * 1000;
const GRANTED_MS = 365 * 24 * 60 * 60 * 1000;
const MAX_ACTIVE = 20; // pending + granted per patron
const MAX_NEW_PER_DAY = 10;
const MAX_AUDIO_BYTES = 700 * 1024;
const {publicOrigin} = require("./public-origin");
/** The consent page on the address patrons use today (FLOQR_PUBLIC_ORIGIN). */
const publicPage = () => `${publicOrigin()}/botdee-name-consent.html`;

/* ---------- what the friend agrees to (version STATEMENT_VERSION) ---------- */

const STATEMENT = {
  en: "{patron} would like BOT DEE, FloqR's AI concierge, to remember your first name, {name}, in their conversations with him. Only your first name is saved: no photo, face, voice print or contact details. This lasts 12 months. You can withdraw at any time with the link you get after agreeing, and your name is deleted at once. I am 18 or older and I agree that BOT DEE may remember my first name.",
  de: "{patron} möchte, dass BOT DEE, der KI-Concierge von FloqR, sich in Gesprächen mit {patron} deinen Vornamen {name} merkt. Gespeichert wird nur dein Vorname: kein Foto, kein Gesicht, kein Stimmabdruck, keine Kontaktdaten. Das gilt 12 Monate. Du kannst jederzeit über den Link widerrufen, den du nach deiner Zustimmung erhältst; dein Name wird dann sofort gelöscht. Ich bin 18 Jahre oder älter und stimme zu, dass BOT DEE sich meinen Vornamen merkt.",
  fr: "{patron} aimerait que BOT DEE, le concierge IA de FloqR, retienne ton prénom, {name}, dans ses conversations avec lui. Seul ton prénom est enregistré : aucune photo, aucun visage, aucune empreinte vocale, aucune coordonnée. Cela dure 12 mois. Tu peux retirer ton accord à tout moment grâce au lien reçu après avoir accepté ; ton prénom est alors supprimé immédiatement. J'ai 18 ans ou plus et j'accepte que BOT DEE retienne mon prénom.",
  es: "{patron} quiere que BOT DEE, el conserje de IA de FloqR, recuerde tu nombre, {name}, en sus conversaciones con él. Solo se guarda tu nombre: ninguna foto, rostro, huella de voz ni datos de contacto. Dura 12 meses. Puedes retirar tu permiso en cualquier momento con el enlace que recibes al aceptar, y tu nombre se borra al instante. Tengo 18 años o más y acepto que BOT DEE recuerde mi nombre.",
  it: "{patron} vorrebbe che BOT DEE, il concierge IA di FloqR, ricordasse il tuo nome, {name}, nelle sue conversazioni con lui. Viene salvato solo il tuo nome: nessuna foto, volto, impronta vocale o recapito. Vale 12 mesi. Puoi revocare in qualsiasi momento con il link che ricevi dopo aver accettato, e il tuo nome viene cancellato subito. Ho 18 anni o più e accetto che BOT DEE ricordi il mio nome.",
  pt: "{patron} gostaria que o BOT DEE, o concierge de IA do FloqR, lembrasse o seu primeiro nome, {name}, nas conversas com ele. Só o seu primeiro nome é guardado: nenhuma foto, rosto, impressão de voz ou contato. Vale por 12 meses. Você pode retirar a qualquer momento pelo link que recebe ao aceitar, e o seu nome é apagado na hora. Tenho 18 anos ou mais e aceito que o BOT DEE lembre o meu primeiro nome.",
  ru: "{patron} хочет, чтобы BOT DEE, ИИ-консьерж FloqR, запомнил ваше имя, {name}, в разговорах с ним. Сохраняется только имя: никаких фото, лица, отпечатка голоса или контактов. Это действует 12 месяцев. Вы можете отозвать согласие в любой момент по ссылке, которую получите после согласия, и ваше имя будет сразу удалено. Мне 18 лет или больше, и я согласен(на), чтобы BOT DEE запомнил моё имя.",
  el: "Ο/Η {patron} θα ήθελε ο BOT DEE, ο AI concierge του FloqR, να θυμάται το μικρό σας όνομα, {name}, στις συζητήσεις μαζί του. Αποθηκεύεται μόνο το μικρό σας όνομα: καμία φωτογραφία, πρόσωπο, φωνητικό αποτύπωμα ή στοιχεία επικοινωνίας. Ισχύει 12 μήνες. Μπορείτε να ανακαλέσετε οποιαδήποτε στιγμή με τον σύνδεσμο που λαμβάνετε μετά τη συγκατάθεση, και το όνομά σας διαγράφεται αμέσως. Είμαι 18 ετών ή άνω και συμφωνώ ο BOT DEE να θυμάται το μικρό μου όνομα.",
  pl: "{patron} chce, aby BOT DEE, konsjerż AI FloqR, zapamiętał twoje imię, {name}, w rozmowach z nim. Zapisywane jest tylko imię: żadnego zdjęcia, twarzy, odcisku głosu ani danych kontaktowych. Obowiązuje to 12 miesięcy. Możesz w każdej chwili wycofać zgodę przez link, który dostaniesz po jej wyrażeniu, a twoje imię zostanie od razu usunięte. Mam 18 lat lub więcej i zgadzam się, aby BOT DEE zapamiętał moje imię.",
  nl: "{patron} wil graag dat BOT DEE, de AI-conciërge van FloqR, je voornaam, {name}, onthoudt in gesprekken met hem. Alleen je voornaam wordt bewaard: geen foto, gezicht, stemafdruk of contactgegevens. Dit geldt 12 maanden. Je kunt altijd intrekken via de link die je na je toestemming krijgt, en je naam wordt meteen gewist. Ik ben 18 jaar of ouder en ga ermee akkoord dat BOT DEE mijn voornaam onthoudt.",
  ar: "يرغب {patron} في أن يتذكر BOT DEE، مساعد FloqR بالذكاء الاصطناعي، اسمك الأول {name} في محادثاته معه. لا يُحفظ إلا اسمك الأول: لا صورة ولا وجه ولا بصمة صوت ولا بيانات اتصال. يسري ذلك 12 شهرًا. يمكنك السحب في أي وقت عبر الرابط الذي تحصل عليه بعد الموافقة، ويُحذف اسمك فورًا. عمري 18 عامًا أو أكثر وأوافق على أن يتذكر BOT DEE اسمي الأول."
};

/* The one sentence the friend reads aloud for verbal consent. */
const VERBAL = {
  en: "Yes, BOT DEE may remember my first name, {name}. I am 18 or older.",
  de: "Ja, BOT DEE darf sich meinen Vornamen {name} merken. Ich bin 18 Jahre oder älter.",
  fr: "Oui, BOT DEE peut retenir mon prénom, {name}. J'ai 18 ans ou plus.",
  es: "Sí, BOT DEE puede recordar mi nombre, {name}. Tengo 18 años o más.",
  it: "Sì, BOT DEE può ricordare il mio nome, {name}. Ho 18 anni o più.",
  pt: "Sim, o BOT DEE pode lembrar o meu primeiro nome, {name}. Tenho 18 anos ou mais.",
  ru: "Да, BOT DEE может запомнить моё имя, {name}. Мне 18 лет или больше.",
  el: "Ναι, ο BOT DEE μπορεί να θυμάται το μικρό μου όνομα, {name}. Είμαι 18 ετών ή άνω.",
  pl: "Tak, BOT DEE może zapamiętać moje imię, {name}. Mam 18 lat lub więcej.",
  nl: "Ja, BOT DEE mag mijn voornaam, {name}, onthouden. Ik ben 18 jaar of ouder.",
  ar: "نعم، يمكن لـ BOT DEE أن يتذكر اسمي الأول {name}. عمري 18 عامًا أو أكثر."
};

/* Consent-page text, in the friend's language (the page shows whichever language they pick). */
const PAGE = {
  en: {title: "May BOT DEE remember your name?", adult: "I am 18 or older", agree: "I agree", decline: "No thanks", agreed: "Thank you. BOT DEE will remember your first name for 12 months.", withdrawKeep: "Keep this link to withdraw at any time:", declined: "No problem. Nothing was saved.", expired: "This link has expired or was already used.", withdrawTitle: "Withdraw your consent", withdrawBtn: "Withdraw and delete my name", withdrawn: "Done. Your name and the record of your consent are deleted.", language: "Language", needAdult: "Please confirm you are 18 or older.", error: "Something went wrong. Please try again."},
  de: {title: "Darf sich BOT DEE deinen Namen merken?", adult: "Ich bin 18 Jahre oder älter", agree: "Ich stimme zu", decline: "Nein, danke", agreed: "Danke. BOT DEE merkt sich deinen Vornamen 12 Monate lang.", withdrawKeep: "Bewahre diesen Link auf, um jederzeit zu widerrufen:", declined: "Kein Problem. Es wurde nichts gespeichert.", expired: "Dieser Link ist abgelaufen oder wurde bereits verwendet.", withdrawTitle: "Zustimmung widerrufen", withdrawBtn: "Widerrufen und meinen Namen löschen", withdrawn: "Erledigt. Dein Name und der Nachweis deiner Zustimmung sind gelöscht.", language: "Sprache", needAdult: "Bitte bestätige, dass du 18 Jahre oder älter bist.", error: "Etwas ist schiefgelaufen. Bitte versuch es noch einmal."},
  fr: {title: "BOT DEE peut-il retenir ton prénom ?", adult: "J'ai 18 ans ou plus", agree: "J'accepte", decline: "Non merci", agreed: "Merci. BOT DEE retiendra ton prénom pendant 12 mois.", withdrawKeep: "Garde ce lien pour retirer ton accord à tout moment :", declined: "Pas de souci. Rien n'a été enregistré.", expired: "Ce lien a expiré ou a déjà été utilisé.", withdrawTitle: "Retirer ton accord", withdrawBtn: "Retirer et supprimer mon prénom", withdrawn: "C'est fait. Ton prénom et la preuve de ton accord sont supprimés.", language: "Langue", needAdult: "Confirme que tu as 18 ans ou plus.", error: "Une erreur s'est produite. Réessaie."},
  es: {title: "¿Puede BOT DEE recordar tu nombre?", adult: "Tengo 18 años o más", agree: "Acepto", decline: "No, gracias", agreed: "Gracias. BOT DEE recordará tu nombre durante 12 meses.", withdrawKeep: "Guarda este enlace para retirar tu permiso cuando quieras:", declined: "Sin problema. No se guardó nada.", expired: "Este enlace ha caducado o ya se usó.", withdrawTitle: "Retirar tu permiso", withdrawBtn: "Retirar y borrar mi nombre", withdrawn: "Listo. Tu nombre y el registro de tu permiso se han borrado.", language: "Idioma", needAdult: "Confirma que tienes 18 años o más.", error: "Algo salió mal. Inténtalo de nuevo."},
  it: {title: "BOT DEE può ricordare il tuo nome?", adult: "Ho 18 anni o più", agree: "Accetto", decline: "No, grazie", agreed: "Grazie. BOT DEE ricorderà il tuo nome per 12 mesi.", withdrawKeep: "Conserva questo link per revocare in qualsiasi momento:", declined: "Nessun problema. Non è stato salvato nulla.", expired: "Questo link è scaduto o è già stato usato.", withdrawTitle: "Revoca il consenso", withdrawBtn: "Revoca e cancella il mio nome", withdrawn: "Fatto. Il tuo nome e la prova del tuo consenso sono stati cancellati.", language: "Lingua", needAdult: "Conferma di avere 18 anni o più.", error: "Qualcosa è andato storto. Riprova."},
  pt: {title: "O BOT DEE pode lembrar o seu nome?", adult: "Tenho 18 anos ou mais", agree: "Aceito", decline: "Não, obrigado", agreed: "Obrigado. O BOT DEE vai lembrar o seu nome por 12 meses.", withdrawKeep: "Guarde este link para retirar a qualquer momento:", declined: "Tudo bem. Nada foi salvo.", expired: "Este link expirou ou já foi usado.", withdrawTitle: "Retirar o seu consentimento", withdrawBtn: "Retirar e apagar o meu nome", withdrawn: "Pronto. O seu nome e o registro do seu consentimento foram apagados.", language: "Idioma", needAdult: "Confirme que tem 18 anos ou mais.", error: "Algo deu errado. Tente de novo."},
  ru: {title: "Может ли BOT DEE запомнить ваше имя?", adult: "Мне 18 лет или больше", agree: "Я согласен(на)", decline: "Нет, спасибо", agreed: "Спасибо. BOT DEE будет помнить ваше имя 12 месяцев.", withdrawKeep: "Сохраните эту ссылку, чтобы отозвать согласие в любой момент:", declined: "Хорошо. Ничего не сохранено.", expired: "Срок действия ссылки истёк, или она уже использована.", withdrawTitle: "Отозвать согласие", withdrawBtn: "Отозвать и удалить моё имя", withdrawn: "Готово. Ваше имя и запись о согласии удалены.", language: "Язык", needAdult: "Подтвердите, что вам 18 лет или больше.", error: "Что-то пошло не так. Попробуйте ещё раз."},
  el: {title: "Μπορεί ο BOT DEE να θυμάται το όνομά σας;", adult: "Είμαι 18 ετών ή άνω", agree: "Συμφωνώ", decline: "Όχι, ευχαριστώ", agreed: "Ευχαριστούμε. Ο BOT DEE θα θυμάται το μικρό σας όνομα για 12 μήνες.", withdrawKeep: "Κρατήστε αυτόν τον σύνδεσμο για να ανακαλέσετε οποτεδήποτε:", declined: "Κανένα πρόβλημα. Δεν αποθηκεύτηκε τίποτα.", expired: "Ο σύνδεσμος έληξε ή έχει ήδη χρησιμοποιηθεί.", withdrawTitle: "Ανάκληση συγκατάθεσης", withdrawBtn: "Ανάκληση και διαγραφή του ονόματός μου", withdrawn: "Έγινε. Το όνομά σας και η καταγραφή της συγκατάθεσής σας διαγράφηκαν.", language: "Γλώσσα", needAdult: "Επιβεβαιώστε ότι είστε 18 ετών ή άνω.", error: "Κάτι πήγε στραβά. Δοκιμάστε ξανά."},
  pl: {title: "Czy BOT DEE może zapamiętać twoje imię?", adult: "Mam 18 lat lub więcej", agree: "Zgadzam się", decline: "Nie, dziękuję", agreed: "Dziękujemy. BOT DEE zapamięta twoje imię na 12 miesięcy.", withdrawKeep: "Zachowaj ten link, aby w każdej chwili wycofać zgodę:", declined: "Nie ma sprawy. Nic nie zostało zapisane.", expired: "Ten link wygasł lub został już użyty.", withdrawTitle: "Wycofaj zgodę", withdrawBtn: "Wycofaj i usuń moje imię", withdrawn: "Gotowe. Twoje imię i zapis twojej zgody zostały usunięte.", language: "Język", needAdult: "Potwierdź, że masz 18 lat lub więcej.", error: "Coś poszło nie tak. Spróbuj ponownie."},
  nl: {title: "Mag BOT DEE je naam onthouden?", adult: "Ik ben 18 jaar of ouder", agree: "Ik ga akkoord", decline: "Nee, dank je", agreed: "Dank je. BOT DEE onthoudt je voornaam 12 maanden.", withdrawKeep: "Bewaar deze link om op elk moment in te trekken:", declined: "Geen probleem. Er is niets bewaard.", expired: "Deze link is verlopen of al gebruikt.", withdrawTitle: "Toestemming intrekken", withdrawBtn: "Intrekken en mijn naam wissen", withdrawn: "Klaar. Je naam en het bewijs van je toestemming zijn gewist.", language: "Taal", needAdult: "Bevestig dat je 18 jaar of ouder bent.", error: "Er ging iets mis. Probeer het opnieuw."},
  ar: {title: "هل يمكن لـ BOT DEE أن يتذكر اسمك؟", adult: "عمري 18 عامًا أو أكثر", agree: "أوافق", decline: "لا، شكرًا", agreed: "شكرًا لك. سيتذكر BOT DEE اسمك الأول لمدة 12 شهرًا.", withdrawKeep: "احتفظ بهذا الرابط لسحب موافقتك في أي وقت:", declined: "لا مشكلة. لم يُحفظ أي شيء.", expired: "انتهت صلاحية هذا الرابط أو استُخدم من قبل.", withdrawTitle: "سحب الموافقة", withdrawBtn: "اسحب الموافقة واحذف اسمي", withdrawn: "تم. حُذف اسمك وسجل موافقتك.", language: "اللغة", needAdult: "يرجى تأكيد أن عمرك 18 عامًا أو أكثر.", error: "حدث خطأ ما. حاول مرة أخرى."}
};

/* The patron's consent card (botdee-name-consent.html?manage=…), in the patron's language. */
const MANAGE = {
  en: {title: "Consent card for {name}", scan: "Let {name} scan this code, or send them the link. It works for 24 hours.", copy: "Copy link", share: "Share", copied: "Link copied.", friendLang: "{name}'s language", verbalH: "Or record {name} saying yes", verbalHint: "Hand your phone to {name} and have them read this sentence aloud, in their own voice:", record: "Record", stop: "Stop", checking: "Checking…", recorded: "{name} agreed. Show {name} this code so they can withdraw later:", notClear: "I didn't hear a clear yes with the name and 18 or older. Try again.", granted: "{name} agreed on {date}. I'll remember the name for 12 months.", pending: "Waiting for {name} to agree.", forget: "Forget {name}", forgotten: "Done. {name}'s name and consent record are deleted.", notFound: "This consent card isn't available any more.", signIn: "Sign in to see this consent card.", micBlocked: "The microphone isn't available. Use the QR code or the link instead."},
  de: {title: "Einwilligungskarte für {name}", scan: "Lass {name} diesen Code scannen oder schick den Link. Er gilt 24 Stunden.", copy: "Link kopieren", share: "Teilen", copied: "Link kopiert.", friendLang: "Sprache von {name}", verbalH: "Oder nimm auf, wie {name} Ja sagt", verbalHint: "Gib {name} dein Handy und lass diesen Satz laut vorlesen, mit der eigenen Stimme:", record: "Aufnehmen", stop: "Stopp", checking: "Wird geprüft…", recorded: "{name} hat zugestimmt. Zeig {name} diesen Code, um später widerrufen zu können:", notClear: "Ich habe kein klares Ja mit dem Namen und „18 oder älter“ gehört. Versuch es noch einmal.", granted: "{name} hat am {date} zugestimmt. Ich merke mir den Namen 12 Monate lang.", pending: "Warte auf die Zustimmung von {name}.", forget: "{name} vergessen", forgotten: "Erledigt. Der Name von {name} und der Einwilligungsnachweis sind gelöscht.", notFound: "Diese Einwilligungskarte ist nicht mehr verfügbar.", signIn: "Melde dich an, um diese Einwilligungskarte zu sehen.", micBlocked: "Das Mikrofon ist nicht verfügbar. Nutze stattdessen den QR-Code oder den Link."},
  fr: {title: "Carte de consentement pour {name}", scan: "Fais scanner ce code à {name}, ou envoie-lui le lien. Il est valable 24 heures.", copy: "Copier le lien", share: "Partager", copied: "Lien copié.", friendLang: "Langue de {name}", verbalH: "Ou enregistre {name} en train de dire oui", verbalHint: "Passe ton téléphone à {name} et fais-lui lire cette phrase à voix haute, avec sa propre voix :", record: "Enregistrer", stop: "Arrêter", checking: "Vérification…", recorded: "{name} a accepté. Montre ce code à {name} pour pouvoir retirer son accord plus tard :", notClear: "Je n'ai pas entendu un oui clair avec le prénom et « 18 ans ou plus ». Réessaie.", granted: "{name} a accepté le {date}. Je retiendrai le prénom pendant 12 mois.", pending: "En attente de l'accord de {name}.", forget: "Oublier {name}", forgotten: "C'est fait. Le prénom de {name} et la preuve de consentement sont supprimés.", notFound: "Cette carte de consentement n'est plus disponible.", signIn: "Connecte-toi pour voir cette carte de consentement.", micBlocked: "Le micro n'est pas disponible. Utilise plutôt le QR code ou le lien."},
  es: {title: "Tarjeta de consentimiento para {name}", scan: "Deja que {name} escanee este código o envíale el enlace. Sirve durante 24 horas.", copy: "Copiar enlace", share: "Compartir", copied: "Enlace copiado.", friendLang: "Idioma de {name}", verbalH: "O graba a {name} diciendo que sí", verbalHint: "Pásale tu teléfono a {name} y que lea esta frase en voz alta, con su propia voz:", record: "Grabar", stop: "Detener", checking: "Comprobando…", recorded: "{name} aceptó. Muéstrale este código a {name} para que pueda retirarlo más adelante:", notClear: "No oí un sí claro con el nombre y «18 años o más». Inténtalo de nuevo.", granted: "{name} aceptó el {date}. Recordaré el nombre durante 12 meses.", pending: "Esperando a que {name} acepte.", forget: "Olvidar a {name}", forgotten: "Listo. El nombre de {name} y su registro de consentimiento se han borrado.", notFound: "Esta tarjeta de consentimiento ya no está disponible.", signIn: "Inicia sesión para ver esta tarjeta de consentimiento.", micBlocked: "El micrófono no está disponible. Usa el código QR o el enlace."},
  it: {title: "Scheda di consenso per {name}", scan: "Fai scansionare questo codice a {name} o inviagli il link. Vale 24 ore.", copy: "Copia link", share: "Condividi", copied: "Link copiato.", friendLang: "Lingua di {name}", verbalH: "Oppure registra {name} mentre dice sì", verbalHint: "Passa il telefono a {name} e fagli leggere questa frase ad alta voce, con la sua voce:", record: "Registra", stop: "Stop", checking: "Verifica…", recorded: "{name} ha accettato. Mostra questo codice a {name} per poter revocare in seguito:", notClear: "Non ho sentito un sì chiaro con il nome e «18 anni o più». Riprova.", granted: "{name} ha accettato il {date}. Ricorderò il nome per 12 mesi.", pending: "In attesa che {name} accetti.", forget: "Dimentica {name}", forgotten: "Fatto. Il nome di {name} e la prova del consenso sono stati cancellati.", notFound: "Questa scheda di consenso non è più disponibile.", signIn: "Accedi per vedere questa scheda di consenso.", micBlocked: "Il microfono non è disponibile. Usa il QR code o il link."},
  pt: {title: "Cartão de consentimento para {name}", scan: "Deixe {name} escanear este código ou envie o link. Vale por 24 horas.", copy: "Copiar link", share: "Compartilhar", copied: "Link copiado.", friendLang: "Idioma de {name}", verbalH: "Ou grave {name} dizendo sim", verbalHint: "Passe o celular para {name} e peça para ler esta frase em voz alta, com a própria voz:", record: "Gravar", stop: "Parar", checking: "Verificando…", recorded: "{name} aceitou. Mostre este código para {name} poder retirar depois:", notClear: "Não ouvi um sim claro com o nome e “18 anos ou mais”. Tente de novo.", granted: "{name} aceitou em {date}. Vou lembrar o nome por 12 meses.", pending: "Aguardando {name} aceitar.", forget: "Esquecer {name}", forgotten: "Pronto. O nome de {name} e o registro de consentimento foram apagados.", notFound: "Este cartão de consentimento não está mais disponível.", signIn: "Entre para ver este cartão de consentimento.", micBlocked: "O microfone não está disponível. Use o QR code ou o link."},
  ru: {title: "Карточка согласия для {name}", scan: "Пусть {name} отсканирует этот код, или отправь ссылку. Она действует 24 часа.", copy: "Скопировать ссылку", share: "Поделиться", copied: "Ссылка скопирована.", friendLang: "Язык {name}", verbalH: "Или запиши, как {name} говорит «да»", verbalHint: "Передай телефон {name} и попроси прочитать эту фразу вслух своим голосом:", record: "Записать", stop: "Стоп", checking: "Проверка…", recorded: "{name} согласился(лась). Покажи {name} этот код, чтобы потом можно было отозвать согласие:", notClear: "Я не услышал чёткого «да» с именем и «18 лет или больше». Попробуй ещё раз.", granted: "{name} согласился(лась) {date}. Я буду помнить имя 12 месяцев.", pending: "Ждём согласия {name}.", forget: "Забыть {name}", forgotten: "Готово. Имя {name} и запись о согласии удалены.", notFound: "Эта карточка согласия больше недоступна.", signIn: "Войди, чтобы увидеть эту карточку согласия.", micBlocked: "Микрофон недоступен. Используй QR-код или ссылку."},
  el: {title: "Κάρτα συγκατάθεσης για {name}", scan: "Άφησε τον/την {name} να σκανάρει αυτόν τον κωδικό ή στείλε τον σύνδεσμο. Ισχύει 24 ώρες.", copy: "Αντιγραφή συνδέσμου", share: "Κοινοποίηση", copied: "Ο σύνδεσμος αντιγράφηκε.", friendLang: "Γλώσσα του/της {name}", verbalH: "Ή ηχογράφησε τον/την {name} να λέει ναι", verbalHint: "Δώσε το κινητό σου στον/στην {name} και ζήτα να διαβάσει φωναχτά αυτή τη φράση, με τη δική του/της φωνή:", record: "Ηχογράφηση", stop: "Διακοπή", checking: "Έλεγχος…", recorded: "Ο/Η {name} συμφώνησε. Δείξε αυτόν τον κωδικό στον/στην {name} για να μπορεί να ανακαλέσει αργότερα:", notClear: "Δεν άκουσα καθαρό ναι με το όνομα και «18 ετών ή άνω». Δοκίμασε ξανά.", granted: "Ο/Η {name} συμφώνησε στις {date}. Θα θυμάμαι το όνομα για 12 μήνες.", pending: "Αναμονή για τη συγκατάθεση του/της {name}.", forget: "Ξέχασε τον/την {name}", forgotten: "Έγινε. Το όνομα του/της {name} και η καταγραφή συγκατάθεσης διαγράφηκαν.", notFound: "Αυτή η κάρτα συγκατάθεσης δεν είναι πλέον διαθέσιμη.", signIn: "Συνδέσου για να δεις αυτή την κάρτα συγκατάθεσης.", micBlocked: "Το μικρόφωνο δεν είναι διαθέσιμο. Χρησιμοποίησε τον κωδικό QR ή τον σύνδεσμο."},
  pl: {title: "Karta zgody dla {name}", scan: "Niech {name} zeskanuje ten kod albo wyślij link. Działa przez 24 godziny.", copy: "Kopiuj link", share: "Udostępnij", copied: "Link skopiowany.", friendLang: "Język {name}", verbalH: "Albo nagraj, jak {name} mówi „tak”", verbalHint: "Podaj telefon {name} i poproś o przeczytanie na głos tego zdania, własnym głosem:", record: "Nagraj", stop: "Stop", checking: "Sprawdzanie…", recorded: "{name} się zgodził(a). Pokaż {name} ten kod, żeby można było później wycofać zgodę:", notClear: "Nie usłyszałem wyraźnego „tak” z imieniem i „18 lat lub więcej”. Spróbuj ponownie.", granted: "{name} zgodził(a) się {date}. Będę pamiętał imię przez 12 miesięcy.", pending: "Czekam na zgodę {name}.", forget: "Zapomnij {name}", forgotten: "Gotowe. Imię {name} i zapis zgody zostały usunięte.", notFound: "Ta karta zgody nie jest już dostępna.", signIn: "Zaloguj się, aby zobaczyć tę kartę zgody.", micBlocked: "Mikrofon jest niedostępny. Użyj kodu QR lub linku."},
  nl: {title: "Toestemmingskaart voor {name}", scan: "Laat {name} deze code scannen of stuur de link. Hij werkt 24 uur.", copy: "Link kopiëren", share: "Delen", copied: "Link gekopieerd.", friendLang: "Taal van {name}", verbalH: "Of neem op hoe {name} ja zegt", verbalHint: "Geef je telefoon aan {name} en laat deze zin hardop voorlezen, met de eigen stem:", record: "Opnemen", stop: "Stop", checking: "Controleren…", recorded: "{name} gaat akkoord. Laat {name} deze code zien om later te kunnen intrekken:", notClear: "Ik hoorde geen duidelijk ja met de naam en ‘18 jaar of ouder’. Probeer het opnieuw.", granted: "{name} ging akkoord op {date}. Ik onthoud de naam 12 maanden.", pending: "Wachten tot {name} akkoord gaat.", forget: "{name} vergeten", forgotten: "Klaar. De naam van {name} en het toestemmingsbewijs zijn gewist.", notFound: "Deze toestemmingskaart is niet meer beschikbaar.", signIn: "Log in om deze toestemmingskaart te zien.", micBlocked: "De microfoon is niet beschikbaar. Gebruik de QR-code of de link."},
  ar: {title: "بطاقة الموافقة لـ {name}", scan: "دع {name} يمسح هذا الرمز أو أرسل له الرابط. صالح لمدة 24 ساعة.", copy: "نسخ الرابط", share: "مشاركة", copied: "تم نسخ الرابط.", friendLang: "لغة {name}", verbalH: "أو سجّل {name} وهو يقول نعم", verbalHint: "أعطِ هاتفك لـ {name} واطلب منه قراءة هذه الجملة بصوت عالٍ بصوته:", record: "تسجيل", stop: "إيقاف", checking: "جارٍ التحقق…", recorded: "وافق {name}. أرِ {name} هذا الرمز ليتمكن من سحب الموافقة لاحقًا:", notClear: "لم أسمع نعم واضحة مع الاسم و«18 عامًا أو أكثر». حاول مرة أخرى.", granted: "وافق {name} في {date}. سأتذكر الاسم لمدة 12 شهرًا.", pending: "بانتظار موافقة {name}.", forget: "انسَ {name}", forgotten: "تم. حُذف اسم {name} وسجل الموافقة.", notFound: "بطاقة الموافقة هذه لم تعد متاحة.", signIn: "سجّل الدخول لرؤية بطاقة الموافقة هذه.", micBlocked: "الميكروفون غير متاح. استخدم رمز QR أو الرابط بدلًا من ذلك."}
};

/* What BOT DEE says in chat (the patron's language). */
const CHAT = {
  en: {created: "Happy to remember {name}, but {name} has to agree first, in their own language. Open the consent card, then let {name} scan the QR code, open the link you send, or say yes out loud: [Consent card for {name}]({url})", intro: "Nice to meet you, {name}. If you'd like me to remember {name}'s name for next time, say “remember {name}” and {name} can agree on your screen.", already: "I already remember {name}.", pending: "{name} hasn't agreed yet. Here's the consent card again: [Consent card for {name}]({url})", limit: "I can keep up to {n} names for you. Ask me to forget one first.", forgot: "Done. I've forgotten {name} and deleted their consent record.", unknown: "I don't have {name} on my list.", list: "Friends who agreed I may remember their name: {names}.", none: "I'm not remembering anyone's name for you yet."},
  de: {created: "Gern merke ich mir {name}, aber {name} muss zuerst selbst zustimmen, in der eigenen Sprache. Öffne die Einwilligungskarte; dann kann {name} den QR-Code scannen, den Link öffnen, den du schickst, oder laut Ja sagen: [Einwilligungskarte für {name}]({url})", intro: "Schön, dich kennenzulernen, {name}. Wenn ich mir {name}s Namen fürs nächste Mal merken soll, sag „merk dir {name}“, und {name} kann auf deinem Bildschirm zustimmen.", already: "Ich kenne {name} schon.", pending: "{name} hat noch nicht zugestimmt. Hier ist die Einwilligungskarte noch einmal: [Einwilligungskarte für {name}]({url})", limit: "Ich kann mir bis zu {n} Namen für dich merken. Lass mich zuerst einen vergessen.", forgot: "Erledigt. Ich habe {name} vergessen und den Einwilligungsnachweis gelöscht.", unknown: "{name} steht nicht auf meiner Liste.", list: "Freunde, die zugestimmt haben, dass ich mir ihren Namen merke: {names}.", none: "Ich merke mir noch keine Namen für dich."},
  fr: {created: "Avec plaisir pour retenir {name}, mais {name} doit d'abord accepter, dans sa propre langue. Ouvre la carte de consentement ; {name} peut scanner le QR code, ouvrir le lien que tu envoies ou dire oui à voix haute : [Carte de consentement pour {name}]({url})", intro: "Enchanté, {name}. Si tu veux que je retienne le prénom de {name} pour la prochaine fois, dis « retiens {name} » et {name} pourra accepter sur ton écran.", already: "Je connais déjà {name}.", pending: "{name} n'a pas encore accepté. Voici à nouveau la carte : [Carte de consentement pour {name}]({url})", limit: "Je peux retenir jusqu'à {n} prénoms pour toi. Demande-moi d'en oublier un d'abord.", forgot: "C'est fait. J'ai oublié {name} et supprimé la preuve de consentement.", unknown: "{name} n'est pas dans ma liste.", list: "Amis qui ont accepté que je retienne leur prénom : {names}.", none: "Je ne retiens encore aucun prénom pour toi."},
  es: {created: "Con gusto recuerdo a {name}, pero {name} tiene que aceptar primero, en su propio idioma. Abre la tarjeta de consentimiento; {name} puede escanear el código QR, abrir el enlace que le envíes o decir que sí en voz alta: [Tarjeta de consentimiento para {name}]({url})", intro: "Encantado, {name}. Si quieres que recuerde el nombre de {name} para la próxima, di «recuerda a {name}» y {name} podrá aceptar en tu pantalla.", already: "Ya recuerdo a {name}.", pending: "{name} aún no ha aceptado. Aquí está otra vez la tarjeta: [Tarjeta de consentimiento para {name}]({url})", limit: "Puedo recordar hasta {n} nombres para ti. Pídeme primero que olvide uno.", forgot: "Listo. He olvidado a {name} y borrado su registro de consentimiento.", unknown: "{name} no está en mi lista.", list: "Amigos que aceptaron que recuerde su nombre: {names}.", none: "Todavía no recuerdo ningún nombre para ti."},
  it: {created: "Ricordo volentieri {name}, ma prima {name} deve accettare, nella sua lingua. Apri la scheda di consenso; {name} può scansionare il QR code, aprire il link che invii o dire sì ad alta voce: [Scheda di consenso per {name}]({url})", intro: "Piacere, {name}. Se vuoi che ricordi il nome di {name} per la prossima volta, di' «ricorda {name}» e {name} potrà accettare sul tuo schermo.", already: "Ricordo già {name}.", pending: "{name} non ha ancora accettato. Ecco di nuovo la scheda: [Scheda di consenso per {name}]({url})", limit: "Posso ricordare fino a {n} nomi per te. Chiedimi prima di dimenticarne uno.", forgot: "Fatto. Ho dimenticato {name} e cancellato la prova del consenso.", unknown: "{name} non è nella mia lista.", list: "Amici che hanno accettato che ricordi il loro nome: {names}.", none: "Non ricordo ancora nessun nome per te."},
  pt: {created: "Com prazer lembro de {name}, mas {name} precisa aceitar primeiro, no próprio idioma. Abra o cartão de consentimento; {name} pode escanear o QR code, abrir o link que você enviar ou dizer sim em voz alta: [Cartão de consentimento para {name}]({url})", intro: "Prazer, {name}. Se quiser que eu lembre o nome de {name} da próxima vez, diga “lembre de {name}” e {name} pode aceitar na sua tela.", already: "Eu já lembro de {name}.", pending: "{name} ainda não aceitou. Aqui está o cartão de novo: [Cartão de consentimento para {name}]({url})", limit: "Posso lembrar até {n} nomes para você. Peça para eu esquecer um primeiro.", forgot: "Pronto. Esqueci {name} e apaguei o registro de consentimento.", unknown: "{name} não está na minha lista.", list: "Amigos que aceitaram que eu lembre o nome: {names}.", none: "Ainda não lembro o nome de ninguém para você."},
  ru: {created: "С радостью запомню {name}, но сначала {name} должен(на) согласиться сам(а), на своём языке. Открой карточку согласия: {name} может отсканировать QR-код, открыть ссылку, которую ты отправишь, или сказать «да» вслух: [Карточка согласия для {name}]({url})", intro: "Приятно познакомиться, {name}. Если хочешь, чтобы я запомнил имя {name} на следующий раз, скажи «запомни {name}», и {name} сможет согласиться на твоём экране.", already: "Я уже помню {name}.", pending: "{name} ещё не согласился(лась). Вот карточка ещё раз: [Карточка согласия для {name}]({url})", limit: "Я могу помнить до {n} имён для тебя. Сначала попроси меня забыть одно.", forgot: "Готово. Я забыл {name} и удалил запись о согласии.", unknown: "{name} нет в моём списке.", list: "Друзья, которые согласились, чтобы я помнил их имя: {names}.", none: "Пока я не помню ничьих имён для тебя."},
  el: {created: "Ευχαρίστως να θυμάμαι τον/την {name}, αλλά πρώτα πρέπει να συμφωνήσει ο/η ίδιος/α, στη γλώσσα του/της. Άνοιξε την κάρτα συγκατάθεσης· ο/η {name} μπορεί να σκανάρει τον κωδικό QR, να ανοίξει τον σύνδεσμο που θα στείλεις ή να πει ναι φωναχτά: [Κάρτα συγκατάθεσης για {name}]({url})", intro: "Χάρηκα, {name}. Αν θέλεις να θυμάμαι το όνομα του/της {name} για την επόμενη φορά, πες «θυμήσου τον/την {name}» και ο/η {name} μπορεί να συμφωνήσει στην οθόνη σου.", already: "Ήδη θυμάμαι τον/την {name}.", pending: "Ο/Η {name} δεν έχει συμφωνήσει ακόμα. Ορίστε ξανά η κάρτα: [Κάρτα συγκατάθεσης για {name}]({url})", limit: "Μπορώ να θυμάμαι έως {n} ονόματα για σένα. Ζήτα μου πρώτα να ξεχάσω ένα.", forgot: "Έγινε. Ξέχασα τον/την {name} και διέγραψα την καταγραφή συγκατάθεσης.", unknown: "Ο/Η {name} δεν είναι στη λίστα μου.", list: "Φίλοι που συμφώνησαν να θυμάμαι το όνομά τους: {names}.", none: "Δεν θυμάμαι ακόμα κανένα όνομα για σένα."},
  pl: {created: "Chętnie zapamiętam {name}, ale najpierw {name} musi się zgodzić, we własnym języku. Otwórz kartę zgody; {name} może zeskanować kod QR, otworzyć link, który wyślesz, albo powiedzieć „tak” na głos: [Karta zgody dla {name}]({url})", intro: "Miło cię poznać, {name}. Jeśli chcesz, żebym następnym razem pamiętał imię {name}, powiedz „zapamiętaj {name}”, a {name} będzie mógł/mogła zgodzić się na twoim ekranie.", already: "Już pamiętam {name}.", pending: "{name} jeszcze się nie zgodził(a). Oto karta jeszcze raz: [Karta zgody dla {name}]({url})", limit: "Mogę pamiętać do {n} imion dla ciebie. Najpierw poproś, żebym jedno zapomniał.", forgot: "Gotowe. Zapomniałem {name} i usunąłem zapis zgody.", unknown: "Nie mam {name} na liście.", list: "Znajomi, którzy zgodzili się, żebym pamiętał ich imię: {names}.", none: "Nie pamiętam jeszcze żadnych imion dla ciebie."},
  nl: {created: "Graag onthoud ik {name}, maar {name} moet eerst zelf akkoord gaan, in de eigen taal. Open de toestemmingskaart; {name} kan de QR-code scannen, de link openen die je stuurt of hardop ja zeggen: [Toestemmingskaart voor {name}]({url})", intro: "Leuk je te ontmoeten, {name}. Wil je dat ik de naam van {name} voor de volgende keer onthoud, zeg dan ‘onthoud {name}’ en {name} kan op jouw scherm akkoord gaan.", already: "Ik onthoud {name} al.", pending: "{name} is nog niet akkoord gegaan. Hier is de kaart nog eens: [Toestemmingskaart voor {name}]({url})", limit: "Ik kan tot {n} namen voor je onthouden. Vraag me eerst er één te vergeten.", forgot: "Klaar. Ik ben {name} vergeten en heb het toestemmingsbewijs gewist.", unknown: "{name} staat niet op mijn lijst.", list: "Vrienden die akkoord gingen dat ik hun naam onthoud: {names}.", none: "Ik onthoud nog geen namen voor je."},
  ar: {created: "يسعدني أن أتذكر {name}، لكن يجب أن يوافق {name} أولًا بلغته. افتح بطاقة الموافقة؛ يمكن لـ {name} مسح رمز QR أو فتح الرابط الذي ترسله أو قول نعم بصوت عالٍ: [بطاقة الموافقة لـ {name}]({url})", intro: "تشرفت بمعرفتك يا {name}. إذا أردت أن أتذكر اسم {name} في المرة القادمة، قل «تذكر {name}» ويمكن لـ {name} الموافقة على شاشتك.", already: "أنا أتذكر {name} بالفعل.", pending: "لم يوافق {name} بعد. إليك البطاقة مرة أخرى: [بطاقة الموافقة لـ {name}]({url})", limit: "يمكنني أن أتذكر حتى {n} أسماء لك. اطلب مني نسيان أحدها أولًا.", forgot: "تم. نسيت {name} وحذفت سجل الموافقة.", unknown: "{name} ليس في قائمتي.", list: "أصدقاء وافقوا على أن أتذكر أسماءهم: {names}.", none: "لا أتذكر اسم أي أحد لك بعد."}
};

function langOf(raw) {
  const code = String(raw || "").trim().toLowerCase().slice(0, 2);
  return LANGS.includes(code) ? code : "en";
}

function fill(template, vars) {
  return String(template || "").replace(/\{(\w+)\}/g, (all, key) => (vars[key] == null ? all : String(vars[key])));
}

/* ---------- names ---------- */

/** A first name as people write it: letters (any script), apostrophe, hyphen; 1–2 words, ≤ 40 characters. */
function cleanName(raw) {
  const value = String(raw || "").normalize("NFC").replace(/[^\p{L}\p{M}'’\- ]+/gu, " ").replace(/\s+/g, " ").trim();
  if (!value) return "";
  const words = value.split(" ").slice(0, 2).map(w => w.replace(/^['’-]+|['’-]+$/g, "")).filter(Boolean);
  const name = words.join(" ").slice(0, 40);
  return /\p{L}/u.test(name) ? name : "";
}

const nameKey = name => cleanName(name).toLocaleLowerCase();

/* ---------- what the patron asked (chat or voice) ---------- */

const NAME = "([\\p{L}\\p{M}][\\p{L}\\p{M}'’\\-]{0,30}(?: [\\p{Lu}][\\p{L}\\p{M}'’\\-]{0,30})?)";
const P = {
  remember: [
    `remember (?:my (?:friend|buddy|bestie|girlfriend|boyfriend|partner|wife|husband|cousin|brother|sister|colleague) )?(?:named |called )?${NAME}`,
    `(?:can|could|will) you remember (?:my (?:friend|buddy|bestie|colleague) )?${NAME}`,
    `merk dir (?:meinen freund |meine freundin )?${NAME}`, `retiens (?:mon ami |mon amie )?${NAME}`,
    `recuerda a (?:mi amigo |mi amiga )?${NAME}`, `ricorda (?:il mio amico |la mia amica )?${NAME}`,
    `lembre(?: de| da| do)? (?:meu amigo |minha amiga )?${NAME}`, `запомни (?:моего друга |мою подругу )?${NAME}`,
    `θυμήσου (?:τον |την )?(?:φίλο μου |φίλη μου )?${NAME}`, `zapamiętaj (?:mojego przyjaciela |moją przyjaciółkę )?${NAME}`,
    `onthoud (?:mijn vriend |mijn vriendin )?${NAME}`, `تذكر (?:صديقي |صديقتي )?${NAME}`
  ],
  forget: [
    `forget (?:my (?:friend|buddy|colleague) )?${NAME}`, `vergiss ${NAME}`, `oublie ${NAME}`, `olvida a ${NAME}`,
    `dimentica ${NAME}`, `esqueça(?: de)? ${NAME}`, `esquece(?: o| a)? ${NAME}`, `забудь ${NAME}`, `ξέχασε (?:τον |την )?${NAME}`,
    `zapomnij ${NAME}`, `vergeet ${NAME}`, `انس ${NAME}`, `انسى ${NAME}`
  ],
  intro: [
    `(?:this is|meet|say hi to|say hello to) (?:my (?:friend|buddy|bestie|girlfriend|boyfriend|partner|wife|husband|cousin|brother|sister|colleague) )?${NAME}`,
    `my (?:friend|buddy|bestie|colleague)(?:'s| s)? name is ${NAME}`,
    `(?:das ist|das hier ist) (?:mein freund |meine freundin )?${NAME}`, `(?:c'est|voici) (?:mon ami |mon amie )?${NAME}`,
    `(?:este es|esta es|te presento a) (?:mi amigo |mi amiga )?${NAME}`, `(?:questo è|questa è|ti presento) (?:il mio amico |la mia amica )?${NAME}`,
    `(?:este é|esta é|essa é|esse é) (?:meu amigo |minha amiga )?${NAME}`, `(?:это|познакомься,? это) (?:мой друг |моя подруга )?${NAME}`,
    `(?:αυτός είναι|αυτή είναι|από εδώ) (?:ο φίλος μου |η φίλη μου )?${NAME}`, `(?:to jest|poznaj) (?:mój przyjaciel |moja przyjaciółka )?${NAME}`,
    `(?:dit is|maak kennis met) (?:mijn vriend |mijn vriendin )?${NAME}`, `(?:هذا|هذه) (?:صديقي |صديقتي )?${NAME}`
  ],
  list: [
    "who do you remember", "whose names do you (?:remember|know)", "which (?:friends|names) do you remember",
    "wen kennst du", "an wen erinnerst du dich", "de qui te souviens-tu", "qui retiens-tu", "a quién recuerdas",
    "chi ricordi", "de quem você lembra", "кого ты помнишь", "ποιους θυμάσαι", "kogo pamiętasz", "wie onthoud je", "من تتذكر"
  ]
};
const RE = Object.fromEntries(Object.entries(P).map(([k, list]) => [k, list.map(s => new RegExp(`^(?:hey |hi |ok |okay |so |yo |please |bot dee,? )*${s}(?:[ ,.!?]|$)`, "iu"))]));
const NOT_NAMES = new Set(["me", "it", "that", "this", "him", "her", "them", "us", "everything", "everyone", "my", "the", "a",
  "mich", "es", "das", "moi", "ça", "eso", "esto", "lo", "la", "questo", "isso", "это", "меня", "αυτό", "mnie", "to", "het", "dat"]);

/**
 * {kind: "remember"|"forget"|"intro"|"list", name} for a message about remembering a friend, else null.
 * "intro" (e.g. "this is my friend Amara") only offers to remember; nothing is created.
 */
function classifyAsk(raw) {
  const text = String(raw || "").normalize("NFC").replace(/[“”«»"]/g, "").replace(/\s+/g, " ").trim();
  if (!text || text.length > 160) return null;
  if (RE.list.some(re => re.test(text))) return {kind: "list", name: ""};
  for (const kind of ["forget", "remember", "intro"]) {
    for (const re of RE[kind]) {
      const m = text.match(re);
      if (!m) continue;
      // The pattern is case-insensitive, so a second word only counts when written with a capital ("Mary Jane",
      // not "Amara please").
      let name = cleanName(m[1]);
      const parts = name.split(" ");
      if (parts.length === 2 && parts[1][0] === parts[1][0].toLocaleLowerCase() && parts[1][0] !== parts[1][0].toLocaleUpperCase()) name = parts[0];
      if (!name || NOT_NAMES.has(name.toLowerCase()) || NOT_NAMES.has(name.split(" ")[0].toLowerCase())) continue;
      // "remember that …" / "remember to …" are not about a person.
      if (kind === "remember" && /^(?:to|that|when|where|what|how|why|if|this|these|those)$/i.test(name.split(" ")[0])) continue;
      return {kind, name};
    }
  }
  return null;
}

/* ---------- tokens ---------- */

function newToken() {
  return crypto.randomBytes(24).toString("base64url");
}

function hashToken(token) {
  return crypto.createHash("sha256").update(String(token || "")).digest("hex");
}

const isToken = raw => /^[A-Za-z0-9_-]{30,40}$/.test(String(raw || ""));

function friendUrl(inviteToken, lang) {
  return `${publicPage()}?c=${encodeURIComponent(inviteToken)}&lang=${langOf(lang)}`;
}

function withdrawUrl(withdrawToken, lang) {
  return `${publicPage()}?w=${encodeURIComponent(withdrawToken)}&lang=${langOf(lang)}`;
}

function manageUrl(consentId) {
  return `${publicPage()}?manage=${encodeURIComponent(consentId)}`;
}

/* ---------- records ---------- */

function pendingRow({patronUid, patronFirstName, name, nowMs, inviteToken}) {
  return {
    patronUid,
    patronFirstName: cleanName(patronFirstName).split(" ")[0] || "",
    name: cleanName(name),
    nameKey: nameKey(name),
    status: "pending",
    inviteToken, // a capability for the pending consent only; removed once the friend decides
    createdAtMs: nowMs,
    expireAtMs: nowMs + PENDING_MS
  };
}

function statementFor(lang, {name, patron}) {
  return fill(STATEMENT[langOf(lang)], {name: cleanName(name), patron: cleanName(patron) || "A FloqR member"});
}

function verbalFor(lang, name) {
  return fill(VERBAL[langOf(lang)], {name: cleanName(name)});
}

/** The consent update + the proof document when the friend agrees. */
function grantRows({row, lang, method, nowMs, withdrawToken, adultConfirmed, transcript, audio, mimeType, checkModel}) {
  const code = langOf(lang);
  const statementText = method === "verbal" ? verbalFor(code, row.name) : statementFor(code, {name: row.name, patron: row.patronFirstName});
  const expireAtMs = nowMs + GRANTED_MS;
  const consent = {
    status: "granted",
    lang: code,
    method: method === "verbal" ? "verbal" : "page",
    statementVersion: STATEMENT_VERSION,
    statementText,
    grantedAtMs: nowMs,
    withdrawTokenHash: hashToken(withdrawToken),
    expireAtMs
  };
  const proof = {
    consentId: "",
    patronUid: row.patronUid,
    name: row.name,
    lang: code,
    method: consent.method,
    statementVersion: STATEMENT_VERSION,
    statementText,
    adultConfirmed: !!adultConfirmed,
    agreedAtMs: nowMs,
    expireAtMs
  };
  if (consent.method === "verbal") {
    proof.transcript = String(transcript || "").slice(0, 600);
    proof.audio = String(audio || "");
    proof.mimeType = String(mimeType || "").slice(0, 40);
    proof.checkedBy = String(checkModel || "").slice(0, 60);
  }
  return {consent, proof};
}

/** Base64 audio from the browser: size and type checks. */
function checkAudio(raw, mimeType) {
  const data = String(raw || "").replace(/^data:[^,]*,/, "");
  if (!/^[A-Za-z0-9+/=]+$/.test(data)) return {ok: false, code: "bad_audio"};
  const bytes = Math.floor(data.length * 3 / 4);
  if (bytes < 2000) return {ok: false, code: "audio_too_short"};
  if (bytes > MAX_AUDIO_BYTES) return {ok: false, code: "audio_too_long"};
  const type = String(mimeType || "").split(";")[0].trim().toLowerCase();
  if (!/^audio\/(?:webm|ogg|mp4|mpeg|wav|x-wav|aac)$/.test(type)) return {ok: false, code: "bad_audio_type"};
  return {ok: true, data, mimeType: type === "audio/x-wav" ? "audio/wav" : type, bytes};
}

/** Gemini prompt: is this clip a clear, adult "yes" to the sentence, in that language? (transcription only) */
function verbalCheckPrompt(lang, name) {
  return [
    `This audio clip should be a person reading this consent sentence in ${LANG_NAMES[langOf(lang)]}: "${verbalFor(lang, name)}"`,
    "Transcribe exactly what is said. Then decide: does the speaker clearly agree that BOT DEE may remember their first name,",
    "say that name, and state they are 18 or older? Do not identify or describe the speaker. Ignore background voices.",
    "Return JSON only: {\"transcript\": \"...\", \"agrees\": true|false, \"saysName\": true|false, \"saysAdult\": true|false}."
  ].join(" ");
}

/** The model's verdict → accepted only when all three are true. */
function readVerbalCheck(parsed) {
  if (!parsed || typeof parsed !== "object") return {ok: false, transcript: ""};
  const transcript = String(parsed.transcript || "").slice(0, 600);
  return {ok: parsed.agrees === true && parsed.saysName === true && parsed.saysAdult === true, transcript};
}

/* ---------- what BOT DEE knows / says ---------- */

function chat(kind, lang, vars = {}) {
  return fill((CHAT[langOf(lang)] || CHAT.en)[kind] || CHAT.en[kind], vars);
}

function page(lang) {
  return PAGE[langOf(lang)];
}

function manage(lang) {
  return MANAGE[langOf(lang)];
}

/** Granted names for the system instruction, with the guard against identifying people. */
function rememberedInstruction(names) {
  const list = (Array.isArray(names) ? names : []).map(cleanName).filter(Boolean).slice(0, MAX_ACTIVE);
  if (!list.length) return "";
  return [
    `Friends of this patron who personally agreed you may remember their first name: ${list.join(", ")}.`,
    "Use a name only when the patron talks about that person. Never say that someone in a photo, the camera or a call",
    "is one of them, and never guess who a person is from how they look or sound."
  ].join(" ");
}

module.exports = {
  COLLECTION,
  PROOF_COLLECTION,
  STATEMENT_VERSION,
  LANGS,
  LANG_NAMES,
  PENDING_MS,
  GRANTED_MS,
  MAX_ACTIVE,
  MAX_NEW_PER_DAY,
  MAX_AUDIO_BYTES,
  STATEMENT,
  VERBAL,
  PAGE,
  MANAGE,
  CHAT,
  langOf,
  cleanName,
  nameKey,
  classifyAsk,
  newToken,
  hashToken,
  isToken,
  friendUrl,
  withdrawUrl,
  manageUrl,
  pendingRow,
  statementFor,
  verbalFor,
  grantRows,
  checkAudio,
  verbalCheckPrompt,
  readVerbalCheck,
  chat,
  page,
  manage,
  rememberedInstruction
};

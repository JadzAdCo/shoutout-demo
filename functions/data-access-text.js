/* What the patron is told about a request to see their details (ADR 0069). It names no person, no detail and no reason, has no link,
 * and nothing in it can approve anything: the answer is given in FLOQR after signing in. */
"use strict";

const TEXT = Object.freeze({
  en: {
    title: "FLOQR asks to see some of your details",
    body: "To answer, open FLOQR yourself, sign in and go to My Profile, My Privacy. No answer within 24 hours means no. We never ask for a code or password.",
    openedTitle: "Your details were opened",
    openedBody: "FLOQR opened the details you allowed. You can see when, or stop it, in My Profile, My Privacy."
  },
  fr: {
    title: "FLOQR demande à voir certaines de vos informations",
    body: "Pour répondre, ouvrez vous-même FLOQR, connectez-vous et allez dans Mon profil, Ma confidentialité. Sans réponse sous 24 heures, c’est non. Nous ne demandons jamais de code ni de mot de passe.",
    openedTitle: "Vos informations ont été consultées",
    openedBody: "FLOQR a consulté les informations que vous avez autorisées. Vous pouvez voir quand, ou arrêter, dans Mon profil, Ma confidentialité."
  },
  de: {
    title: "FLOQR bittet darum, einige Ihrer Angaben zu sehen",
    body: "Zum Antworten öffnen Sie FLOQR selbst, melden sich an und gehen zu Mein Profil, Meine Privatsphäre. Keine Antwort innerhalb von 24 Stunden bedeutet Nein. Wir fragen nie nach einem Code oder Passwort.",
    openedTitle: "Ihre Angaben wurden geöffnet",
    openedBody: "FLOQR hat die Angaben geöffnet, die Sie erlaubt haben. Wann das war, sehen Sie unter Mein Profil, Meine Privatsphäre. Dort können Sie es auch beenden."
  },
  es: {
    title: "FLOQR pide ver algunos de sus datos",
    body: "Para responder, abra usted mismo FLOQR, inicie sesión y vaya a Mi perfil, Mi privacidad. Si no responde en 24 horas, se entiende que no. Nunca pedimos un código ni una contraseña.",
    openedTitle: "Se han abierto sus datos",
    openedBody: "FLOQR ha abierto los datos que usted permitió. Puede ver cuándo, o detenerlo, en Mi perfil, Mi privacidad."
  },
  nl: {
    title: "FLOQR vraagt om enkele van uw gegevens te zien",
    body: "Open zelf FLOQR om te antwoorden, log in en ga naar Mijn profiel, Mijn privacy. Geen antwoord binnen 24 uur betekent nee. Wij vragen nooit om een code of wachtwoord.",
    openedTitle: "Uw gegevens zijn geopend",
    openedBody: "FLOQR heeft de gegevens geopend die u hebt toegestaan. In Mijn profiel, Mijn privacy ziet u wanneer, en kunt u het stoppen."
  },
  ru: {
    title: "FLOQR просит показать некоторые ваши данные",
    body: "Чтобы ответить, сами откройте FLOQR, войдите и перейдите в «Мой профиль», «Моя конфиденциальность». Нет ответа в течение 24 часов означает «нет». Мы никогда не просим код или пароль.",
    openedTitle: "Ваши данные были открыты",
    openedBody: "FLOQR открыл данные, которые вы разрешили. Когда это было, видно в разделе «Мой профиль», «Моя конфиденциальность». Там же можно это прекратить."
  },
  it: {
    title: "FLOQR chiede di vedere alcuni tuoi dati",
    body: "Per rispondere, apri tu FLOQR, accedi e vai su Il mio profilo, La mia privacy. Nessuna risposta entro 24 ore vuol dire no. Non chiediamo mai un codice o una password.",
    openedTitle: "I tuoi dati sono stati aperti",
    openedBody: "FLOQR ha aperto i dati che hai autorizzato. Puoi vedere quando, o interrompere, in Il mio profilo, La mia privacy."
  },
  pt: {
    title: "O FLOQR pede para ver alguns dos seus dados",
    body: "Para responder, abra o FLOQR, inicie sessão e vá a O meu perfil, A minha privacidade. Sem resposta em 24 horas, conta como não. Nunca pedimos um código nem uma palavra-passe.",
    openedTitle: "Os seus dados foram abertos",
    openedBody: "O FLOQR abriu os dados que autorizou. Pode ver quando, ou parar, em O meu perfil, A minha privacidade."
  },
  el: {
    title: "Το FLOQR ζητά να δει ορισμένα στοιχεία σας",
    body: "Για να απαντήσετε, ανοίξτε εσείς το FLOQR, συνδεθείτε και πηγαίνετε στο Το προφίλ μου, Το απόρρητό μου. Αν δεν απαντήσετε σε 24 ώρες, σημαίνει όχι. Δεν ζητάμε ποτέ κωδικό.",
    openedTitle: "Τα στοιχεία σας ανοίχτηκαν",
    openedBody: "Το FLOQR άνοιξε τα στοιχεία που επιτρέψατε. Μπορείτε να δείτε πότε, ή να το σταματήσετε, στο Το προφίλ μου, Το απόρρητό μου."
  },
  pl: {
    title: "FLOQR prosi o wgląd w niektóre Twoje dane",
    body: "Aby odpowiedzieć, otwórz FLOQR, zaloguj się i przejdź do Mój profil, Moja prywatność. Brak odpowiedzi w ciągu 24 godzin oznacza nie. Nigdy nie prosimy o kod ani hasło.",
    openedTitle: "Twoje dane zostały otwarte",
    openedBody: "FLOQR otworzył dane, na które się zgadzasz. Kiedy to było, zobaczysz w Mój profil, Moja prywatność. Tam możesz to też zatrzymać."
  },
  ar: {
    title: "يطلب FLOQR الاطلاع على بعض بياناتك",
    body: "للرد، افتح FLOQR بنفسك وسجّل الدخول ثم انتقل إلى ملفي الشخصي، خصوصيتي. عدم الرد خلال 24 ساعة يعني الرفض. لا نطلب أبدًا رمزًا أو كلمة مرور.",
    openedTitle: "تم فتح بياناتك",
    openedBody: "فتح FLOQR البيانات التي سمحت بها. يمكنك معرفة الوقت أو إيقاف ذلك في ملفي الشخصي، خصوصيتي."
  }
});

/** The patron's own language, or English. */
function textFor(profile = {}) {
  const lang = String(profile.uiLanguage || profile.preferredLanguage || "en").slice(0, 2).toLowerCase();
  return Object.prototype.hasOwnProperty.call(TEXT, lang) ? TEXT[lang] : TEXT.en;
}

module.exports = {TEXT, textFor};

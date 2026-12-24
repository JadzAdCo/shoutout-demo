/* s3.5.078: My Profile · Your age (optional year of birth) and the age-check confirmation. Languages in ORDER: en fr de es nl ru it pt el pl ar. */
"use strict";
module.exports = {
  replace: {
    "pg.index.ageRange": [
      "Age range for ads (optional)",
      "Tranche d’âge pour les annonces (facultatif)",
      "Altersbereich für Anzeigen (optional)",
      "Rango de edad para anuncios (opcional)",
      "Leeftijdsbereik voor advertenties (optioneel)",
      "Возрастной диапазон для рекламы (необязательно)",
      "Fascia d’età per gli annunci (facoltativo)",
      "Faixa etária para anúncios (opcional)",
      "Ηλικιακό εύρος για διαφημίσεις (προαιρετικό)",
      "Przedział wiekowy dla reklam (opcjonalnie)",
      "الفئة العمرية للإعلانات (اختياري)"
    ]
  },
  add: {
    "profile.age.title": [
      "Your age",
      "Votre âge",
      "Ihr Alter",
      "Tu edad",
      "Je leeftijd",
      "Ваш возраст",
      "La tua età",
      "A sua idade",
      "Η ηλικία σας",
      "Twój wiek",
      "عمرك"
    ],
    "profile.age.save": [
      "Save year",
      "Enregistrer l’année",
      "Jahr speichern",
      "Guardar año",
      "Jaar opslaan",
      "Сохранить год",
      "Salva l’anno",
      "Guardar ano",
      "Αποθήκευση έτους",
      "Zapisz rok",
      "حفظ السنة"
    ],
    "profile.age.yearLabel": [
      "Year of birth (optional)",
      "Année de naissance (facultatif)",
      "Geburtsjahr (optional)",
      "Año de nacimiento (opcional)",
      "Geboortejaar (optioneel)",
      "Год рождения (необязательно)",
      "Anno di nascita (facoltativo)",
      "Ano de nascimento (opcional)",
      "Έτος γέννησης (προαιρετικό)",
      "Rok urodzenia (opcjonalnie)",
      "سنة الميلاد (اختياري)"
    ],
    "profile.age.yearHint": [
      "Optional. Only the year is asked, never a full date of birth. We use it to apply your country's age rules.",
      "Facultatif. Seule l’année est demandée, jamais la date de naissance complète. Elle sert à appliquer les règles d’âge de votre pays.",
      "Optional. Es wird nur das Jahr abgefragt, nie das vollständige Geburtsdatum. Es dient dazu, die Altersregeln Ihres Landes anzuwenden.",
      "Opcional. Solo se pide el año, nunca la fecha de nacimiento completa. Se usa para aplicar las normas de edad de tu país.",
      "Optioneel. Er wordt alleen naar het jaar gevraagd, nooit naar een volledige geboortedatum. We gebruiken het om de leeftijdsregels van je land toe te passen.",
      "Необязательно. Запрашивается только год, никогда полная дата рождения. Он нужен для применения возрастных правил вашей страны.",
      "Facoltativo. Si chiede solo l’anno, mai la data di nascita completa. Serve ad applicare le regole sull’età del tuo paese.",
      "Opcional. Pede-se apenas o ano, nunca a data de nascimento completa. Serve para aplicar as regras de idade do seu país.",
      "Προαιρετικό. Ζητείται μόνο το έτος, ποτέ πλήρης ημερομηνία γέννησης. Το χρησιμοποιούμε για να εφαρμόζουμε τους κανόνες ηλικίας της χώρας σας.",
      "Opcjonalne. Pytamy tylko o rok, nigdy o pełną datę urodzenia. Używamy go do stosowania zasad wiekowych Twojego kraju.",
      "اختياري. نطلب السنة فقط، وليس تاريخ الميلاد الكامل أبداً. نستخدمها لتطبيق قواعد العمر في بلدك."
    ],
    "profile.age.onRecord": [
      "Age on record: {age}",
      "Âge enregistré : {age}",
      "Hinterlegtes Alter: {age}",
      "Edad registrada: {age}",
      "Geregistreerde leeftijd: {age}",
      "Возраст в записи: {age}",
      "Età registrata: {age}",
      "Idade registada: {age}",
      "Καταχωρισμένη ηλικία: {age}",
      "Zapisany wiek: {age}",
      "العمر المسجل: {age}"
    ],
    "profile.age.orOlder": [
      "{age} or older",
      "{age} ans ou plus",
      "{age} oder älter",
      "{age} o más",
      "{age} of ouder",
      "{age} или старше",
      "{age} o più",
      "{age} ou mais",
      "{age} ή μεγαλύτερος",
      "{age} lub więcej",
      "{age} أو أكثر"
    ],
    "profile.age.undecided": [
      "The year alone can't settle your age, so Translate will ask you to confirm it.",
      "L’année seule ne permet pas de trancher : Translate vous demandera de confirmer votre âge.",
      "Das Jahr allein reicht nicht aus, daher bittet Translate Sie, Ihr Alter zu bestätigen.",
      "El año por sí solo no basta, así que Translate te pedirá que confirmes tu edad.",
      "Het jaar alleen is niet genoeg, dus Translate vraagt je je leeftijd te bevestigen.",
      "Одного года недостаточно, поэтому Translate попросит вас подтвердить возраст.",
      "L’anno da solo non basta, quindi Translate ti chiederà di confermare la tua età.",
      "O ano por si só não basta, por isso o Translate vai pedir-lhe que confirme a idade.",
      "Το έτος από μόνο του δεν αρκεί, γι’ αυτό το Translate θα σας ζητήσει να επιβεβαιώσετε την ηλικία σας.",
      "Sam rok nie wystarcza, więc Translate poprosi o potwierdzenie wieku.",
      "السنة وحدها لا تكفي، لذلك سيطلب منك Translate تأكيد عمرك."
    ],
    "profile.age.badYear": [
      "Enter a four-digit year.",
      "Saisissez une année à quatre chiffres.",
      "Geben Sie ein vierstelliges Jahr ein.",
      "Introduce un año de cuatro cifras.",
      "Voer een jaar van vier cijfers in.",
      "Введите год из четырёх цифр.",
      "Inserisci un anno di quattro cifre.",
      "Introduza um ano com quatro dígitos.",
      "Εισαγάγετε έτος με τέσσερα ψηφία.",
      "Wpisz rok składający się z czterech cyfr.",
      "أدخل سنة من أربعة أرقام."
    ],
    "ageGate.certSub": [
      "This feature is for people {age} and over. Please confirm your age to continue.",
      "Cette fonction est réservée aux personnes de {age} ans et plus. Confirmez votre âge pour continuer.",
      "Diese Funktion ist für Personen ab {age} Jahren. Bitte bestätigen Sie Ihr Alter, um fortzufahren.",
      "Esta función es para personas de {age} años o más. Confirma tu edad para continuar.",
      "Deze functie is voor mensen van {age} jaar en ouder. Bevestig je leeftijd om door te gaan.",
      "Эта функция для людей от {age} лет. Подтвердите свой возраст, чтобы продолжить.",
      "Questa funzione è per persone di {age} anni e oltre. Conferma la tua età per continuare.",
      "Esta funcionalidade é para pessoas com {age} anos ou mais. Confirme a sua idade para continuar.",
      "Αυτή η λειτουργία είναι για άτομα {age} ετών και άνω. Επιβεβαιώστε την ηλικία σας για να συνεχίσετε.",
      "Ta funkcja jest dla osób w wieku {age} lat i więcej. Potwierdź swój wiek, aby kontynuować.",
      "هذه الميزة للأشخاص بعمر {age} عاماً فأكثر. يرجى تأكيد عمرك للمتابعة."
    ],
    "ageGate.certCheck": [
      "I confirm that I am {age} or older.",
      "Je confirme avoir {age} ans ou plus.",
      "Ich bestätige, dass ich {age} Jahre oder älter bin.",
      "Confirmo que tengo {age} años o más.",
      "Ik bevestig dat ik {age} jaar of ouder ben.",
      "Подтверждаю, что мне {age} лет или больше.",
      "Confermo di avere {age} anni o più.",
      "Confirmo que tenho {age} anos ou mais.",
      "Επιβεβαιώνω ότι είμαι {age} ετών ή μεγαλύτερος/η.",
      "Potwierdzam, że mam {age} lat lub więcej.",
      "أؤكد أن عمري {age} عاماً أو أكثر."
    ],
    "ageGate.certUnder": [
      "I am under {age}",
      "J’ai moins de {age} ans",
      "Ich bin unter {age}",
      "Soy menor de {age}",
      "Ik ben jonger dan {age}",
      "Мне меньше {age}",
      "Ho meno di {age} anni",
      "Tenho menos de {age} anos",
      "Είμαι κάτω των {age}",
      "Mam mniej niż {age} lat",
      "عمري أقل من {age}"
    ],
    "ageGate.retry": [
      "Something went wrong. Try again.",
      "Un problème est survenu. Réessayez.",
      "Etwas ist schiefgelaufen. Versuchen Sie es erneut.",
      "Algo salió mal. Inténtalo de nuevo.",
      "Er ging iets mis. Probeer het opnieuw.",
      "Что-то пошло не так. Попробуйте ещё раз.",
      "Qualcosa è andato storto. Riprova.",
      "Algo correu mal. Tente novamente.",
      "Κάτι πήγε στραβά. Δοκιμάστε ξανά.",
      "Coś poszło nie tak. Spróbuj ponownie.",
      "حدث خطأ ما. حاول مرة أخرى."
    ]
  }
};

/* s3.4.072 (board L5): country age rules enforced. key -> [en, fr, de, es, nl, ru, it, pt, el, pl, ar].
   "replace" keys overwrite the existing value in every language; "add" keys go after "ageGate.under18". */
"use strict";
module.exports = {
  replace: {
    "ageGate.sub": [
      "Enter your date of birth once. We keep only your age in years (up to 25) to apply your country's age rules, never the date.",
      "Indiquez votre date de naissance une seule fois. Nous gardons seulement votre âge en années (jusqu’à 25) pour appliquer les règles d’âge de votre pays, jamais la date.",
      "Geben Sie Ihr Geburtsdatum einmal ein. Wir speichern nur Ihr Alter in Jahren (bis 25), um die Altersregeln Ihres Landes anzuwenden, nie das Datum.",
      "Escribe tu fecha de nacimiento una sola vez. Solo guardamos tu edad en años (hasta 25) para aplicar las reglas de edad de tu país, nunca la fecha.",
      "Vul je geboortedatum één keer in. We bewaren alleen je leeftijd in jaren (tot 25) om de leeftijdsregels van je land toe te passen, nooit de datum.",
      "Укажите дату рождения один раз. Мы храним только ваш возраст в годах (до 25), чтобы применять возрастные правила вашей страны, но не саму дату.",
      "Inserisci la tua data di nascita una sola volta. Conserviamo solo la tua età in anni (fino a 25) per applicare le regole sull’età del tuo paese, mai la data.",
      "Informe sua data de nascimento uma única vez. Guardamos só sua idade em anos (até 25) para aplicar as regras de idade do seu país, nunca a data.",
      "Συμπληρώστε την ημερομηνία γέννησής σας μία φορά. Κρατάμε μόνο την ηλικία σας σε έτη (έως 25) για να εφαρμόσουμε τους κανόνες ηλικίας της χώρας σας, ποτέ την ημερομηνία.",
      "Podaj datę urodzenia jeden raz. Zapisujemy tylko Twój wiek w latach (do 25), aby stosować zasady wiekowe Twojego kraju, nigdy samą datę.",
      "أدخل تاريخ ميلادك مرة واحدة. نحتفظ فقط بعمرك بالسنوات (حتى 25) لتطبيق قواعد العمر في بلدك، ولا نحتفظ بالتاريخ أبدًا."
    ],
    "pg.privacy.ageCheckBand": [
      "Age check: you enter your date of birth once; FLOQR keeps only your age in whole years on that day (counted up to 25) and when you entered it, never the date itself, so it can apply the minimum ages of your country or of the venue you book. BOT DEE and Translate are for people 18 and over, or older where your country requires it.",
      "Contrôle de l’âge : vous saisissez votre date de naissance une seule fois ; FLOQR ne conserve que votre âge en années pleines ce jour-là (compté jusqu’à 25) et la date de saisie, jamais votre date de naissance, afin d’appliquer les âges minimums de votre pays ou de l’établissement que vous réservez. BOT DEE et Translate sont réservés aux personnes de 18 ans et plus, ou plus âgées si votre pays l’exige.",
      "Altersprüfung: Sie geben Ihr Geburtsdatum einmal ein; FLOQR speichert nur Ihr Alter in vollen Jahren an diesem Tag (gezählt bis 25) und wann Sie es eingegeben haben, nie das Datum selbst, um die Mindestalter Ihres Landes oder des gebuchten Lokals anzuwenden. BOT DEE und Translate sind für Personen ab 18 Jahren oder älter, wenn Ihr Land das verlangt.",
      "Verificación de edad: introduces tu fecha de nacimiento una sola vez; FLOQR guarda solo tu edad en años cumplidos ese día (contada hasta 25) y cuándo la introdujiste, nunca la fecha, para aplicar las edades mínimas de tu país o del local que reservas. BOT DEE y Translate son para mayores de 18 años, o más si tu país lo exige.",
      "Leeftijdscontrole: je vult je geboortedatum één keer in; FLOQR bewaart alleen je leeftijd in hele jaren op die dag (geteld tot 25) en wanneer je die invulde, nooit de datum zelf, om de minimumleeftijden van je land of van de zaak die je boekt toe te passen. BOT DEE en Translate zijn voor mensen van 18 jaar en ouder, of ouder als je land dat vereist.",
      "Проверка возраста: вы один раз вводите дату рождения; FLOQR хранит только ваш возраст в полных годах на этот день (до 25) и время ввода, но никогда саму дату, чтобы применять минимальный возраст вашей страны или заведения, которое вы бронируете. BOT DEE и Translate доступны с 18 лет или старше, если этого требует ваша страна.",
      "Verifica dell’età: inserisci la data di nascita una sola volta; FLOQR conserva solo la tua età in anni compiuti quel giorno (contata fino a 25) e quando l’hai inserita, mai la data, per applicare le età minime del tuo paese o del locale che prenoti. BOT DEE e Translate sono per persone dai 18 anni in su, o più se il tuo paese lo richiede.",
      "Verificação de idade: você informa sua data de nascimento uma única vez; a FLOQR guarda apenas sua idade em anos completos naquele dia (contada até 25) e quando você a informou, nunca a data, para aplicar as idades mínimas do seu país ou do local que você reserva. BOT DEE e Translate são para maiores de 18 anos, ou mais se o seu país exigir.",
      "Έλεγχος ηλικίας: εισάγετε την ημερομηνία γέννησής σας μία φορά· το FLOQR κρατά μόνο την ηλικία σας σε συμπληρωμένα έτη εκείνη την ημέρα (έως 25) και πότε την εισαγάγατε, ποτέ την ίδια την ημερομηνία, για να εφαρμόζει τα ελάχιστα όρια ηλικίας της χώρας σας ή του χώρου που κλείνετε. Τα BOT DEE και Translate είναι για άτομα 18 ετών και άνω, ή μεγαλύτερα αν το απαιτεί η χώρα σας.",
      "Weryfikacja wieku: datę urodzenia podajesz tylko raz; FLOQR zapisuje wyłącznie Twój wiek w pełnych latach tego dnia (liczony do 25) i datę wpisu, nigdy samą datę urodzenia, aby stosować minimalny wiek w Twoim kraju lub w rezerwowanym lokalu. BOT DEE i Translate są dla osób od 18 roku życia lub starszych, jeśli wymaga tego Twój kraj.",
      "التحقق من العمر: تُدخل تاريخ ميلادك مرة واحدة؛ ولا يحتفظ FLOQR إلا بعمرك بالسنوات الكاملة في ذلك اليوم (حتى 25) ووقت إدخاله، ولا يحتفظ بالتاريخ نفسه أبدًا، وذلك لتطبيق الحد الأدنى للعمر في بلدك أو في المكان الذي تحجزه. BOT DEE وTranslate مخصصان لمن هم في سن 18 عامًا فأكثر، أو أكبر إذا كان بلدك يشترط ذلك."
    ]
  },
  add: {
    "ageGate.underMin": [
      "This feature is for people {age} and over in your country.",
      "Cette fonctionnalité est réservée aux personnes de {age} ans et plus dans votre pays.",
      "Diese Funktion ist in Ihrem Land für Personen ab {age} Jahren.",
      "En tu país, esta función es para mayores de {age} años.",
      "In jouw land is deze functie voor mensen van {age} jaar en ouder.",
      "В вашей стране эта функция доступна с {age} лет.",
      "Nel tuo paese questa funzione è per persone dai {age} anni in su.",
      "No seu país, este recurso é para pessoas com {age} anos ou mais.",
      "Στη χώρα σας αυτή η λειτουργία είναι για άτομα {age} ετών και άνω.",
      "W Twoim kraju ta funkcja jest dla osób, które mają co najmniej {age} lat.",
      "في بلدك، هذه الميزة لمن هم في سن {age} عامًا فأكثر."
    ]
  }
};

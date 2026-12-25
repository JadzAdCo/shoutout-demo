/* s3.5.096 (ADR 0034): the privacy page lines about how long passes are kept.
   Order: en, fr, de, es, nl, ru, it, pt, el, pl, ar (idempotent). */
"use strict";
const {run} = require("./add-s3-4-012-botdee-i18n.js");

run({
  "pg.privacy.guestPassSend": [
    "Guest passes: if a table owner sends you a pass, FLOQR keeps your name and the phone number or email used to send it. If you ask to pass your ticket on, FLOQR also keeps the new holder's name and contact for the table owner to approve.",
    "Pass invité : si le titulaire d’une table vous envoie un pass, FLOQR conserve votre nom et le numéro ou l’e-mail utilisé pour l’envoi. Si vous demandez à céder votre billet, FLOQR conserve aussi le nom et le contact du nouveau détenteur pour l’accord du titulaire de la table.",
    "Gästepässe: Wenn dir ein Tischinhaber einen Pass schickt, speichert FLOQR deinen Namen und die dafür genutzte Telefonnummer oder E-Mail. Möchtest du dein Ticket weitergeben, speichert FLOQR auch Namen und Kontakt der neuen Person, damit der Tischinhaber zustimmen kann.",
    "Pases de invitado: si el titular de una mesa te envía un pase, FLOQR guarda tu nombre y el teléfono o correo usado para enviarlo. Si pides ceder tu entrada, FLOQR guarda también el nombre y contacto del nuevo titular para que el titular de la mesa lo apruebe.",
    "Gastenpassen: als een tafelhouder je een pas stuurt, bewaart FLOQR je naam en het telefoonnummer of e-mailadres dat daarvoor is gebruikt. Vraag je om je ticket door te geven, dan bewaart FLOQR ook naam en contact van de nieuwe houder, ter goedkeuring door de tafelhouder.",
    "Гостевые пропуска: если владелец стола отправляет вам пропуск, FLOQR хранит ваше имя и телефон или почту, использованные для отправки. Если вы хотите передать билет, FLOQR также хранит имя и контакт нового владельца для одобрения владельцем стола.",
    "Pass ospite: se il titolare di un tavolo ti invia un pass, FLOQR conserva il tuo nome e il telefono o l’e-mail usati per l’invio. Se chiedi di cedere il biglietto, FLOQR conserva anche nome e contatto del nuovo titolare per l’approvazione del titolare del tavolo.",
    "Passes de convidado: se o titular de uma mesa lhe enviar um passe, o FLOQR guarda o seu nome e o telefone ou e-mail usado no envio. Se pedir para passar o seu bilhete, o FLOQR guarda também o nome e o contacto do novo titular para aprovação do titular da mesa.",
    "Πάσο καλεσμένων: αν ο κάτοχος τραπεζιού σας στείλει πάσο, το FLOQR κρατά το όνομά σας και το τηλέφωνο ή email της αποστολής. Αν ζητήσετε να δώσετε το εισιτήριό σας, κρατά και το όνομα και την επαφή του νέου κατόχου για έγκριση από τον κάτοχο του τραπεζιού.",
    "Przepustki dla gości: gdy właściciel stolika wyśle Ci przepustkę, FLOQR przechowuje Twoje imię oraz telefon lub e-mail użyty do wysyłki. Jeśli chcesz przekazać bilet, FLOQR przechowuje też imię i kontakt nowej osoby do zatwierdzenia przez właściciela stolika.",
    "تصاريح الضيوف: إذا أرسل إليك صاحب طاولة تصريحًا، يحتفظ FLOQR باسمك ورقم الهاتف أو البريد المستخدم للإرسال. وإذا طلبت تمرير تذكرتك، يحتفظ أيضًا باسم الحامل الجديد ووسيلة الاتصال به ليوافق عليها صاحب الطاولة."
  ],
  "pg.privacy.passPeriod": [
    "All passes and tickets are deleted a set number of days after they expire. For a VIP Door Pass you bought, the time you were checked in is kept with the payment record. Number of days:",
    "Tous les pass et billets sont supprimés un nombre défini de jours après leur expiration. Pour un pass entrée VIP acheté, l’heure de votre entrée est conservée avec le paiement. Nombre de jours :",
    "Alle Pässe und Tickets werden eine festgelegte Zahl von Tagen nach Ablauf gelöscht. Bei einem gekauften VIP-Einlasspass bleibt die Zeit deines Einlasses beim Zahlungsbeleg gespeichert. Anzahl der Tage:",
    "Todos los pases y entradas se eliminan un número fijo de días después de caducar. En un pase de entrada VIP comprado, la hora de tu acceso se conserva junto al pago. Número de días:",
    "Alle passen en tickets worden een vast aantal dagen na afloop verwijderd. Bij een gekochte VIP-toegangspas wordt het tijdstip van je binnenkomst bij de betaling bewaard. Aantal dagen:",
    "Все пропуска и билеты удаляются через заданное число дней после окончания срока действия. Для купленного VIP-пропуска на вход время вашего прохода хранится вместе с платежом. Число дней:",
    "Tutti i pass e i biglietti vengono eliminati un numero stabilito di giorni dopo la scadenza. Per un pass ingresso VIP acquistato, l’ora del tuo ingresso resta con il pagamento. Numero di giorni:",
    "Todos os passes e bilhetes são eliminados um número definido de dias após expirarem. Num passe de entrada VIP comprado, a hora da sua entrada fica guardada com o pagamento. Número de dias:",
    "Όλα τα πάσο και εισιτήρια διαγράφονται ορισμένες ημέρες μετά τη λήξη τους. Για πάσο VIP εισόδου που αγοράσατε, η ώρα εισόδου σας φυλάσσεται μαζί με την πληρωμή. Αριθμός ημερών:",
    "Wszystkie przepustki i bilety są usuwane określoną liczbę dni po wygaśnięciu. W przypadku kupionej przepustki wejściowej VIP godzina wejścia zostaje przy płatności. Liczba dni:",
    "تُحذف جميع التصاريح والتذاكر بعد عدد محدد من الأيام من انتهائها. وفي تصريح دخول VIP المشترى، يُحفظ وقت دخولك مع سجل الدفع. عدد الأيام:"
  ]
}, "s3.5.096 pass retention");

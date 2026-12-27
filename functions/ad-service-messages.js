/* Messages of the advertising service (ADR 0042), in the 11 site languages. No Firebase. {name} {price} {link} {stop} */
"use strict";

const COPY = {
  en: {
    paidSubject: "FLOQR advertising now has a price: please review", month: "{price} a month", year: "{price} a year", or: "or",
    paid: "FLOQR advertising for {name} now costs {price}. You have not been charged. To keep making ads, read the terms and accept the price: {link}",
    inviteSubject: "Advertise with FLOQR: {name}",
    invite: "You asked about advertising {name} on FLOQR. Read the terms and the price, then accept them to start. You do not need a FLOQR account: {link}",
    resend: "Here is your new link to FLOQR advertising for {name}. Older links no longer work: {link}", resendSubject: "Your FLOQR advertising link",
    free: "It is free now.", cost: "The price is {price}.", keep: "Keep this link private: anyone who has it can manage your ads.", stop: "Not interested? Stop messages and delete your details: {stop}"
  },
  fr: {
    paidSubject: "La publicité FLOQR devient payante : à vérifier", month: "{price} par mois", year: "{price} par an", or: "ou",
    paid: "La publicité FLOQR pour {name} coûte désormais {price}. Rien ne vous a été facturé. Pour continuer à créer des annonces, lisez les conditions et acceptez le prix : {link}",
    inviteSubject: "Faites de la publicité sur FLOQR : {name}",
    invite: "Vous avez demandé à faire la publicité de {name} sur FLOQR. Lisez les conditions et le prix, puis acceptez-les pour commencer. Aucun compte FLOQR n'est nécessaire : {link}",
    resend: "Voici votre nouveau lien vers la publicité FLOQR pour {name}. Les anciens liens ne fonctionnent plus : {link}", resendSubject: "Votre lien publicité FLOQR",
    free: "C'est gratuit pour l'instant.", cost: "Le prix est de {price}.", keep: "Gardez ce lien privé : toute personne qui l'a peut gérer vos annonces.", stop: "Pas intéressé ? Arrêter les messages et supprimer vos données : {stop}"
  },
  de: {
    paidSubject: "FLOQR-Werbung hat jetzt einen Preis: bitte prüfen", month: "{price} pro Monat", year: "{price} pro Jahr", or: "oder",
    paid: "FLOQR-Werbung für {name} kostet jetzt {price}. Ihnen wurde nichts berechnet. Um weiter Anzeigen zu erstellen, lesen Sie die Bedingungen und akzeptieren Sie den Preis: {link}",
    inviteSubject: "Werben auf FLOQR: {name}",
    invite: "Sie haben nach Werbung für {name} auf FLOQR gefragt. Lesen Sie die Bedingungen und den Preis und akzeptieren Sie beides, um zu starten. Ein FLOQR-Konto ist nicht nötig: {link}",
    resend: "Hier ist Ihr neuer Link zur FLOQR-Werbung für {name}. Ältere Links funktionieren nicht mehr: {link}", resendSubject: "Ihr FLOQR-Werbelink",
    free: "Derzeit kostenlos.", cost: "Der Preis ist {price}.", keep: "Halten Sie diesen Link privat: Wer ihn hat, kann Ihre Anzeigen verwalten.", stop: "Kein Interesse? Nachrichten stoppen und Daten löschen: {stop}"
  },
  es: {
    paidSubject: "La publicidad de FLOQR ahora tiene un precio: revísalo", month: "{price} al mes", year: "{price} al año", or: "o",
    paid: "La publicidad de FLOQR para {name} ahora cuesta {price}. No se te ha cobrado nada. Para seguir creando anuncios, lee las condiciones y acepta el precio: {link}",
    inviteSubject: "Anúnciate en FLOQR: {name}",
    invite: "Preguntaste por anunciar {name} en FLOQR. Lee las condiciones y el precio, y acéptalos para empezar. No necesitas una cuenta de FLOQR: {link}",
    resend: "Este es tu nuevo enlace a la publicidad de FLOQR para {name}. Los enlaces anteriores ya no funcionan: {link}", resendSubject: "Tu enlace de publicidad de FLOQR",
    free: "Ahora es gratis.", cost: "El precio es {price}.", keep: "Mantén este enlace en privado: quien lo tenga puede gestionar tus anuncios.", stop: "¿No te interesa? Detén los mensajes y borra tus datos: {stop}"
  },
  nl: {
    paidSubject: "FLOQR-advertenties kosten nu geld: bekijk het", month: "{price} per maand", year: "{price} per jaar", or: "of",
    paid: "FLOQR-advertenties voor {name} kosten nu {price}. Er is niets in rekening gebracht. Lees de voorwaarden en accepteer de prijs om advertenties te blijven maken: {link}",
    inviteSubject: "Adverteren op FLOQR: {name}",
    invite: "Je vroeg naar adverteren voor {name} op FLOQR. Lees de voorwaarden en de prijs en accepteer ze om te beginnen. Je hebt geen FLOQR-account nodig: {link}",
    resend: "Hier is je nieuwe link naar FLOQR-advertenties voor {name}. Oudere links werken niet meer: {link}", resendSubject: "Je FLOQR-advertentielink",
    free: "Het is nu gratis.", cost: "De prijs is {price}.", keep: "Houd deze link privé: wie hem heeft, kan je advertenties beheren.", stop: "Geen interesse? Stop berichten en wis je gegevens: {stop}"
  },
  ru: {
    paidSubject: "Реклама FLOQR теперь платная: проверьте условия", month: "{price} в месяц", year: "{price} в год", or: "или",
    paid: "Реклама FLOQR для {name} теперь стоит {price}. С вас ничего не списано. Чтобы и дальше создавать объявления, прочитайте условия и примите цену: {link}",
    inviteSubject: "Реклама на FLOQR: {name}",
    invite: "Вы спрашивали о рекламе {name} на FLOQR. Прочитайте условия и цену и примите их, чтобы начать. Аккаунт FLOQR не нужен: {link}",
    resend: "Ваша новая ссылка на рекламу FLOQR для {name}. Старые ссылки больше не работают: {link}", resendSubject: "Ваша ссылка на рекламу FLOQR",
    free: "Сейчас это бесплатно.", cost: "Цена: {price}.", keep: "Не передавайте ссылку: любой, у кого она есть, может управлять вашими объявлениями.", stop: "Не интересно? Остановить сообщения и удалить данные: {stop}"
  },
  it: {
    paidSubject: "La pubblicità FLOQR ora ha un prezzo: verifica", month: "{price} al mese", year: "{price} all'anno", or: "o",
    paid: "La pubblicità FLOQR per {name} ora costa {price}. Non ti è stato addebitato nulla. Per continuare a creare annunci, leggi le condizioni e accetta il prezzo: {link}",
    inviteSubject: "Fai pubblicità su FLOQR: {name}",
    invite: "Hai chiesto di fare pubblicità a {name} su FLOQR. Leggi le condizioni e il prezzo, poi accettali per iniziare. Non serve un account FLOQR: {link}",
    resend: "Ecco il tuo nuovo link alla pubblicità FLOQR per {name}. I link precedenti non funzionano più: {link}", resendSubject: "Il tuo link per la pubblicità FLOQR",
    free: "Ora è gratis.", cost: "Il prezzo è {price}.", keep: "Tieni privato questo link: chi lo ha può gestire i tuoi annunci.", stop: "Non ti interessa? Ferma i messaggi ed elimina i tuoi dati: {stop}"
  },
  pt: {
    paidSubject: "A publicidade FLOQR agora tem preço: confira", month: "{price} por mês", year: "{price} por ano", or: "ou",
    paid: "A publicidade FLOQR para {name} agora custa {price}. Nada foi cobrado. Para continuar criando anúncios, leia os termos e aceite o preço: {link}",
    inviteSubject: "Anuncie na FLOQR: {name}",
    invite: "Você perguntou sobre anunciar {name} na FLOQR. Leia os termos e o preço e aceite-os para começar. Não é preciso ter conta FLOQR: {link}",
    resend: "Este é o seu novo link para a publicidade FLOQR de {name}. Os links antigos não funcionam mais: {link}", resendSubject: "Seu link de publicidade FLOQR",
    free: "Agora é grátis.", cost: "O preço é {price}.", keep: "Mantenha este link privado: quem o tiver pode gerenciar seus anúncios.", stop: "Sem interesse? Pare as mensagens e apague seus dados: {stop}"
  },
  el: {
    paidSubject: "Η διαφήμιση FLOQR έχει πλέον τιμή: ελέγξτε την", month: "{price} τον μήνα", year: "{price} τον χρόνο", or: "ή",
    paid: "Η διαφήμιση FLOQR για το {name} κοστίζει πλέον {price}. Δεν έχετε χρεωθεί. Για να συνεχίσετε να δημιουργείτε διαφημίσεις, διαβάστε τους όρους και αποδεχτείτε την τιμή: {link}",
    inviteSubject: "Διαφημιστείτε στο FLOQR: {name}",
    invite: "Ρωτήσατε για διαφήμιση του {name} στο FLOQR. Διαβάστε τους όρους και την τιμή και αποδεχτείτε τα για να ξεκινήσετε. Δεν χρειάζεστε λογαριασμό FLOQR: {link}",
    resend: "Ο νέος σας σύνδεσμος για τη διαφήμιση FLOQR του {name}. Οι παλιοί σύνδεσμοι δεν λειτουργούν πια: {link}", resendSubject: "Ο σύνδεσμός σας για διαφήμιση FLOQR",
    free: "Τώρα είναι δωρεάν.", cost: "Η τιμή είναι {price}.", keep: "Κρατήστε τον σύνδεσμο ιδιωτικό: όποιος τον έχει μπορεί να διαχειριστεί τις διαφημίσεις σας.", stop: "Δεν ενδιαφέρεστε; Σταματήστε τα μηνύματα και διαγράψτε τα στοιχεία σας: {stop}"
  },
  pl: {
    paidSubject: "Reklama FLOQR jest teraz płatna: sprawdź warunki", month: "{price} miesięcznie", year: "{price} rocznie", or: "lub",
    paid: "Reklama FLOQR dla {name} kosztuje teraz {price}. Nic nie zostało pobrane. Aby dalej tworzyć reklamy, przeczytaj warunki i zaakceptuj cenę: {link}",
    inviteSubject: "Reklamuj się w FLOQR: {name}",
    invite: "Pytasz o reklamę {name} w FLOQR. Przeczytaj warunki i cenę, a potem je zaakceptuj, aby zacząć. Konto FLOQR nie jest potrzebne: {link}",
    resend: "Oto nowy link do reklamy FLOQR dla {name}. Starsze linki już nie działają: {link}", resendSubject: "Twój link do reklamy FLOQR",
    free: "Teraz jest bezpłatna.", cost: "Cena: {price}.", keep: "Nie udostępniaj tego linku: każdy, kto go ma, może zarządzać Twoimi reklamami.", stop: "Nie interesuje Cię to? Zatrzymaj wiadomości i usuń dane: {stop}"
  },
  ar: {
    paidSubject: "أصبح لإعلانات FLOQR سعر: يرجى المراجعة", month: "{price} شهرياً", year: "{price} سنوياً", or: "أو",
    paid: "أصبحت تكلفة إعلانات FLOQR لـ {name} هي {price}. لم يُخصم منك أي مبلغ. لمواصلة إنشاء الإعلانات، اقرأ الشروط واقبل السعر: {link}",
    inviteSubject: "أعلن على FLOQR: {name}",
    invite: "سألت عن الإعلان لـ {name} على FLOQR. اقرأ الشروط والسعر ثم اقبلهما للبدء. لا تحتاج إلى حساب FLOQR: {link}",
    resend: "هذا رابطك الجديد لإعلانات FLOQR لـ {name}. الروابط القديمة لم تعد تعمل: {link}", resendSubject: "رابط إعلانات FLOQR الخاص بك",
    free: "الخدمة مجانية الآن.", cost: "السعر {price}.", keep: "حافظ على خصوصية هذا الرابط: من يملكه يمكنه إدارة إعلاناتك.", stop: "غير مهتم؟ أوقف الرسائل واحذف بياناتك: {stop}"
  }
};

const langOf = value => { const code = String(value || "").slice(0, 2).toLowerCase(); return COPY[code] ? code : "en"; };
const fill = (line, vars) => line.replace(/\{(\w+)\}/g, (m, key) => (key in vars ? String(vars[key]) : m));
const money = cents => `$${(cents / 100).toFixed(2).replace(/\.00$/, "")}`;

function priceText(copy, {month, year}) {
  return [month && fill(copy.month, {price: money(month)}), year && fill(copy.year, {price: money(year)})].filter(Boolean).join(` ${copy.or} `);
}

/** kind: "paid" (the service now has a price), "invite" (a company), "resend". Returns {subject, short, body}. */
function build(kind, {lang, name, prices, link, stop = ""}) {
  const copy = COPY[langOf(lang)];
  const price = priceText(copy, prices);
  const vars = {name, price, link};
  const short = fill(copy[kind], vars);
  const lines = [short];
  if (kind === "invite") lines.push(price ? fill(copy.cost, {price}) : copy.free);
  if (stop) lines.push(copy.keep, fill(copy.stop, {stop}));
  return {subject: fill(copy[`${kind}Subject`], vars), short, body: `${lines.join("\n\n")}\n\nFLOQR`};
}

module.exports = {COPY, langOf, build};

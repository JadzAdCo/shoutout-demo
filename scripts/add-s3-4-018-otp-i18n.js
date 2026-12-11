/* s3.4.018 WhatsApp sign-in codes: honest delivery status in every FloqR language.
   Inserts each key after "otp.sent" in each language block (idempotent). */
"use strict";
const fs = require("fs");
const path = require("path");

// Order: en fr de es nl ru it pt el pl ar
const KEYS = {
  "otp.delivering": [
    "Waiting for WhatsApp to deliver your code… Expires in {time}.",
    "En attente de la livraison du code par WhatsApp… Expire dans {time}.",
    "Warte auf die Zustellung des Codes durch WhatsApp… Läuft ab in {time}.",
    "Esperando a que WhatsApp entregue tu código… Caduca en {time}.",
    "Wachten tot WhatsApp je code aflevert… Verloopt over {time}.",
    "Ждём, пока WhatsApp доставит код… Истекает через {time}.",
    "In attesa che WhatsApp consegni il codice… Scade tra {time}.",
    "Aguardando o WhatsApp entregar seu código… Expira em {time}.",
    "Αναμονή για παράδοση του κωδικού από το WhatsApp… Λήγει σε {time}.",
    "Czekamy, aż WhatsApp dostarczy kod… Wygasa za {time}.",
    "بانتظار أن يسلّم WhatsApp الرمز… تنتهي صلاحيته خلال {time}."
  ],
  "otp.delivered": [
    "Code delivered to WhatsApp. Expires in {time}.",
    "Code livré sur WhatsApp. Expire dans {time}.",
    "Code an WhatsApp zugestellt. Läuft ab in {time}.",
    "Código entregado en WhatsApp. Caduca en {time}.",
    "Code afgeleverd via WhatsApp. Verloopt over {time}.",
    "Код доставлен в WhatsApp. Истекает через {time}.",
    "Codice consegnato su WhatsApp. Scade tra {time}.",
    "Código entregue no WhatsApp. Expira em {time}.",
    "Ο κωδικός παραδόθηκε στο WhatsApp. Λήγει σε {time}.",
    "Kod dostarczony na WhatsApp. Wygasa za {time}.",
    "تم تسليم الرمز عبر WhatsApp. تنتهي صلاحيته خلال {time}."
  ],
  "otp.notConfirmed": [
    "WhatsApp has not confirmed delivery yet. If no code arrives, use Email sign-in. Expires in {time}.",
    "WhatsApp n’a pas encore confirmé la livraison. Si aucun code n’arrive, connectez-vous par e-mail. Expire dans {time}.",
    "WhatsApp hat die Zustellung noch nicht bestätigt. Kommt kein Code, melde dich per E-Mail an. Läuft ab in {time}.",
    "WhatsApp aún no ha confirmado la entrega. Si no llega el código, inicia sesión por correo. Caduca en {time}.",
    "WhatsApp heeft de aflevering nog niet bevestigd. Komt er geen code, log dan in via e-mail. Verloopt over {time}.",
    "WhatsApp ещё не подтвердил доставку. Если код не придёт, войди по e-mail. Истекает через {time}.",
    "WhatsApp non ha ancora confermato la consegna. Se il codice non arriva, accedi via email. Scade tra {time}.",
    "O WhatsApp ainda não confirmou a entrega. Se o código não chegar, entre por e-mail. Expira em {time}.",
    "Το WhatsApp δεν έχει επιβεβαιώσει ακόμη την παράδοση. Αν δεν έρθει κωδικός, συνδέσου με email. Λήγει σε {time}.",
    "WhatsApp jeszcze nie potwierdził dostarczenia. Jeśli kod nie dotrze, zaloguj się e-mailem. Wygasa za {time}.",
    "لم يؤكد WhatsApp التسليم بعد. إذا لم يصل الرمز، سجّل الدخول بالبريد الإلكتروني. تنتهي صلاحيته خلال {time}."
  ],
  "otp.notDelivered": [
    "WhatsApp could not deliver the code. Try again or use another sign-in option.",
    "WhatsApp n’a pas pu livrer le code. Réessayez ou choisissez une autre connexion.",
    "WhatsApp konnte den Code nicht zustellen. Versuche es erneut oder nutze eine andere Anmeldung.",
    "WhatsApp no pudo entregar el código. Inténtalo de nuevo o usa otra forma de acceso.",
    "WhatsApp kon de code niet afleveren. Probeer opnieuw of kies een andere manier om in te loggen.",
    "WhatsApp не смог доставить код. Попробуй ещё раз или выбери другой способ входа.",
    "WhatsApp non è riuscito a consegnare il codice. Riprova o usa un altro accesso.",
    "O WhatsApp não conseguiu entregar o código. Tente de novo ou use outra forma de entrar.",
    "Το WhatsApp δεν μπόρεσε να παραδώσει τον κωδικό. Δοκίμασε ξανά ή χρησιμοποίησε άλλη σύνδεση.",
    "WhatsApp nie mógł dostarczyć kodu. Spróbuj ponownie lub wybierz inne logowanie.",
    "تعذّر على WhatsApp تسليم الرمز. حاول مرة أخرى أو استخدم طريقة دخول أخرى."
  ]
};

function run(keys = KEYS) {
  const file = path.join(__dirname, "..", "floqr-i18n.js");
  const lines = fs.readFileSync(file, "utf8").split("\n");
  const fresh = Object.entries(keys).filter(([key]) => !lines.some(l => l.trim().startsWith(`"${key}":`)));
  if (!fresh.length) return 0;
  const anchors = [];
  lines.forEach((line, i) => { if (/^\s*"otp\.sent":/.test(line)) anchors.push(i); });
  if (anchors.length !== 11) throw new Error(`expected 11 anchors, found ${anchors.length}`);
  for (let a = anchors.length - 1; a >= 0; a -= 1) {
    const at = anchors[a];
    const indent = lines[at].match(/^\s*/)[0];
    lines.splice(at + 1, 0, ...fresh.map(([key, values]) => `${indent}${JSON.stringify(key)}: ${JSON.stringify(values[a])},`));
  }
  fs.writeFileSync(file, lines.join("\n"));
  return fresh.length;
}

if (require.main === module) console.log("added", run());
module.exports = {run, KEYS};

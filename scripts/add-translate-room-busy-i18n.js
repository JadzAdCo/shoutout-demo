/* #248 fix: room create/join has its own limit, with its own message, in every FloqR language.
   Inserts the key after "botdee.vip.openMap" in each language block (idempotent). */
"use strict";
const {run} = require("./add-s3-4-012-botdee-i18n.js");

const KEYS = {
  "translate.err.roomBusy": [
    "You've opened or joined a lot of rooms in a short time. Wait a few minutes and try again.",
    "Vous avez ouvert ou rejoint beaucoup de salons en peu de temps. Attendez quelques minutes et réessayez.",
    "Sie haben in kurzer Zeit viele Räume geöffnet oder betreten. Warten Sie ein paar Minuten und versuchen Sie es erneut.",
    "Has abierto o te has unido a muchas salas en poco tiempo. Espera unos minutos y vuelve a intentarlo.",
    "Je hebt in korte tijd veel ruimtes geopend of betreden. Wacht een paar minuten en probeer het opnieuw.",
    "Вы открыли или посетили много комнат за короткое время. Подождите несколько минут и попробуйте снова.",
    "Hai aperto o raggiunto molte stanze in poco tempo. Aspetta qualche minuto e riprova.",
    "Você abriu ou entrou em muitas salas em pouco tempo. Aguarde alguns minutos e tente de novo.",
    "Ανοίξατε ή μπήκατε σε πολλά δωμάτια σε λίγο χρόνο. Περιμένετε λίγα λεπτά και δοκιμάστε ξανά.",
    "Otworzyłeś lub dołączyłeś do wielu pokoi w krótkim czasie. Odczekaj kilka minut i spróbuj ponownie.",
    "فتحت غرفًا كثيرة أو انضممت إليها في وقت قصير. انتظر بضع دقائق وحاول مرة أخرى."
  ]
};

if (require.main === module) run(KEYS);
module.exports = {KEYS};

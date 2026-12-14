/* #230 (owner, Dec 11): a voided pass reads "Revoked" or "Cancelled and Refunded", both Red.
   Inserts each key after "botdee.vip.openMap" in each language block (idempotent). */
"use strict";
const {run} = require("./add-s3-4-012-botdee-i18n.js");

const KEYS = {
  "pass.state.cancelledRefunded": ["Cancelled and Refunded", "Annulé et remboursé", "Storniert und erstattet", "Cancelado y reembolsado", "Geannuleerd en terugbetaald", "Отменён, деньги возвращены", "Annullato e rimborsato", "Cancelado e reembolsado", "Ακυρώθηκε και επιστράφηκαν τα χρήματα", "Anulowano i zwrócono", "أُلغي واسترُدّ المبلغ"],
  "pass.page.cancelledRefunded": [
    "This table was cancelled and refunded, so this pass no longer works.",
    "Cette table a été annulée et remboursée : ce pass n'est plus valable.",
    "Dieser Tisch wurde storniert und erstattet. Der Pass gilt nicht mehr.",
    "Esta mesa se canceló y se reembolsó, así que este pase ya no es válido.",
    "Deze tafel is geannuleerd en terugbetaald, dus deze pass is niet meer geldig.",
    "Бронь стола отменена, деньги возвращены. Этот пропуск больше не действует.",
    "Questo tavolo è stato annullato e rimborsato: il pass non è più valido.",
    "Esta mesa foi cancelada e reembolsada, por isso este passe não é mais válido.",
    "Το τραπέζι ακυρώθηκε και τα χρήματα επιστράφηκαν, οπότε αυτό το πάσο δεν ισχύει πια.",
    "Ten stolik anulowano i zwrócono pieniądze, więc ta przepustka już nie działa.",
    "أُلغي حجز هذه الطاولة واسترُدّ المبلغ، لذا لم يعد هذا التصريح صالحًا."
  ],
  "botdee.vip.passCancelledRefunded": ["This table was cancelled and refunded.", "Cette table a été annulée et remboursée.", "Dieser Tisch wurde storniert und erstattet.", "Esta mesa se canceló y se reembolsó.", "Deze tafel is geannuleerd en terugbetaald.", "Бронь стола отменена, деньги возвращены.", "Questo tavolo è stato annullato e rimborsato.", "Esta mesa foi cancelada e reembolsada.", "Το τραπέζι ακυρώθηκε και τα χρήματα επιστράφηκαν.", "Ten stolik anulowano i zwrócono pieniądze.", "أُلغي حجز هذه الطاولة واسترُدّ المبلغ."]
};

if (require.main === module) run(KEYS);
module.exports = {KEYS};

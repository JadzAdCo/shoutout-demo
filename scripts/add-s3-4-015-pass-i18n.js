/* s3.4.015 pass lifecycle: status words and pass-layer lines in every FloqR language.
   Inserts each key after "botdee.vip.openMap" in each language block (idempotent). */
"use strict";
const {run} = require("./add-s3-4-012-botdee-i18n.js");

const KEYS = {
  "pass.state.unused": ["Unused", "Non utilisé", "Unbenutzt", "Sin usar", "Ongebruikt", "Не использован", "Non usato", "Não usado", "Αχρησιμοποίητο", "Niewykorzystany", "غير مستخدم"],
  "pass.state.used": ["Used", "Utilisé", "Benutzt", "Usado", "Gebruikt", "Использован", "Usato", "Usado", "Χρησιμοποιήθηκε", "Wykorzystany", "مستخدم"],
  "pass.state.revoked": ["Revoked", "Révoqué", "Widerrufen", "Revocado", "Ingetrokken", "Отозван", "Revocato", "Revogado", "Ανακλήθηκε", "Unieważniony", "ملغى"],
  "pass.state.expired": ["Expired", "Expiré", "Abgelaufen", "Caducado", "Verlopen", "Истёк", "Scaduto", "Expirado", "Έληξε", "Wygasł", "منتهي الصلاحية"],
  "botdee.vip.passOwner": ["Table owner", "Titulaire de la table", "Tischinhaber", "Titular de la mesa", "Eigenaar van de tafel", "Владелец стола", "Titolare del tavolo", "Titular da mesa", "Κάτοχος τραπεζιού", "Właściciel stolika", "صاحب الطاولة"],
  "botdee.vip.passRevoked": ["This pass was revoked.", "Ce pass a été révoqué.", "Dieser Pass wurde widerrufen.", "Este pase fue revocado.", "Deze pass is ingetrokken.", "Этот пропуск отозван.", "Questo pass è stato revocato.", "Este passe foi revogado.", "Αυτό το πάσο ανακλήθηκε.", "Ta przepustka została unieważniona.", "تم إلغاء هذا التصريح."],
  "botdee.vip.passExpired": ["This pass has expired.", "Ce pass a expiré.", "Dieser Pass ist abgelaufen.", "Este pase ha caducado.", "Deze pass is verlopen.", "Срок действия пропуска истёк.", "Questo pass è scaduto.", "Este passe expirou.", "Αυτό το πάσο έληξε.", "Ta przepustka wygasła.", "انتهت صلاحية هذا التصريح."]
};

if (require.main === module) run(KEYS);
module.exports = {KEYS};

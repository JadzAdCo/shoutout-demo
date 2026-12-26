/* s3.6.007 (ADR 0041): the privacy page line on exporting and deleting the BOT DEE chat.
   Order: en, fr, de, es, nl, ru, it, pt, el, pl, ar (idempotent). */
"use strict";
const {run} = require("./add-s3-4-012-botdee-i18n.js");

run({
  "pg.privacy.botDeeChatRights": [
    "Your BOT DEE chat: Export my BOT DEE data includes your messages, saved history, facts and action records. Delete saved history removes the messages and history and keeps approved facts and settings. Download My Data and Request Data Delete cover the whole chat.",
    "Votre chat BOT DEE : l’export des données BOT DEE contient vos messages, l’historique enregistré, les faits et les traces d’actions. Supprimer l’historique efface les messages et l’historique et conserve les faits approuvés et les réglages. Le téléchargement et la suppression de vos données couvrent tout le chat.",
    "Dein BOT-DEE-Chat: Der BOT-DEE-Export enthält deine Nachrichten, den gespeicherten Verlauf, Fakten und Aktionsprotokolle. „Verlauf löschen“ entfernt Nachrichten und Verlauf und behält bestätigte Fakten und Einstellungen. Datendownload und Löschantrag erfassen den ganzen Chat.",
    "Tu chat con BOT DEE: la exportación incluye tus mensajes, el historial guardado, los datos aprobados y los registros de acciones. Borrar el historial elimina mensajes e historial y conserva los datos aprobados y los ajustes. La descarga y la eliminación de tus datos abarcan todo el chat.",
    "Je BOT DEE-chat: de BOT DEE-export bevat je berichten, opgeslagen geschiedenis, feiten en actielogboeken. Geschiedenis verwijderen wist berichten en geschiedenis en bewaart goedgekeurde feiten en instellingen. Gegevens downloaden en verwijderen omvatten de hele chat.",
    "Ваш чат с BOT DEE: экспорт включает сообщения, сохранённую историю, факты и записи о действиях. Удаление истории стирает сообщения и историю, сохраняя одобренные факты и настройки. Загрузка и удаление ваших данных охватывают весь чат.",
    "La tua chat con BOT DEE: l’esportazione include messaggi, cronologia salvata, informazioni approvate e registri delle azioni. Elimina cronologia rimuove messaggi e cronologia e conserva informazioni approvate e impostazioni. Download e cancellazione dei dati coprono tutta la chat.",
    "A sua conversa com o BOT DEE: a exportação inclui mensagens, histórico guardado, factos e registos de ações. Eliminar o histórico remove mensagens e histórico e mantém os factos aprovados e as definições. A transferência e a eliminação dos seus dados abrangem toda a conversa.",
    "Η συνομιλία σας με το BOT DEE: η εξαγωγή περιλαμβάνει μηνύματα, αποθηκευμένο ιστορικό, στοιχεία και αρχεία ενεργειών. Η διαγραφή ιστορικού αφαιρεί μηνύματα και ιστορικό και κρατά τα εγκεκριμένα στοιχεία και τις ρυθμίσεις. Η λήψη και η διαγραφή των δεδομένων σας καλύπτουν όλη τη συνομιλία.",
    "Twój czat z BOT DEE: eksport obejmuje wiadomości, zapisaną historię, fakty i zapisy działań. Usunięcie historii kasuje wiadomości i historię, a zachowuje zatwierdzone fakty i ustawienia. Pobranie i usunięcie danych obejmują cały czat.",
    "محادثتك مع BOT DEE: يشمل التصدير رسائلك والسجل المحفوظ والمعلومات وسجلات الإجراءات. يزيل حذف السجل الرسائل والسجل ويبقي المعلومات المعتمدة والإعدادات. ويشمل تنزيل بياناتك وطلب حذفها المحادثة كلها."
  ]
}, "s3.6.007 BOT DEE chat rights");

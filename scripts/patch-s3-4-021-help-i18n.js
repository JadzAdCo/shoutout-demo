/* s3.4.021 help pop-up locales for My Profile:
   - makes sure "help-archived-shoutouts" (the Archive tab's ?) has locale rows in every pack;
   - translates the "help-service-members" title, which every pack still held in English.
   Edits floqr-i18n-help.js in place, then rebuild the audience packs:
     node scripts/patch-s3-4-021-help-i18n.js && node scripts/build-help-audience-packs.js
   Idempotent. */
"use strict";
const fs = require("fs");
const path = require("path");

const FILE = path.join(__dirname, "..", "floqr-i18n-help.js");
const LANGS = ["ru", "nl", "fr", "de", "es", "it", "pt", "el", "pl", "ar"];

const ARCHIVED = {
  ru: ["Архив ShoutOuts", "Архив хранит сжатую копию текста и медиа завершённого ShoutOut (если в оригинале были медиа) в недорогом хранилище Firebase и убирает его из «Завершённых». Открывайте Архив в любое время, чтобы посмотреть прошлые ShoutOuts."],
  nl: ["Gearchiveerde ShoutOuts", "Archief bewaart een gecomprimeerde kopie van de tekst en media van je voltooide ShoutOut (als het origineel media had) in goedkope Firebase-opslag en haalt hem weg uit Voltooid. Open Archief altijd om eerdere ShoutOuts terug te zien."],
  fr: ["ShoutOuts archivés", "L’archive conserve une copie compressée du texte et des médias de votre ShoutOut terminé (si l’original contenait des médias) dans un stockage Firebase à bas coût, et le retire de Terminés. Ouvrez l’Archive à tout moment pour revoir vos anciens ShoutOuts."],
  de: ["Archivierte ShoutOuts", "Das Archiv speichert eine komprimierte Kopie von Text und Medien deines abgeschlossenen ShoutOuts (wenn das Original Medien enthielt) in günstigem Firebase-Speicher und entfernt ihn aus Abgeschlossen. Öffne das Archiv jederzeit, um frühere ShoutOuts anzusehen."],
  es: ["ShoutOuts archivados", "Archivo guarda una copia comprimida del texto y los medios de tu ShoutOut completado (si el original tenía medios) en almacenamiento económico de Firebase y lo quita de Completados. Abre Archivo cuando quieras para revisar ShoutOuts anteriores."],
  it: ["ShoutOut archiviati", "L’archivio conserva una copia compressa del testo e dei media dello ShoutOut completato (se l’originale li conteneva) in uno spazio Firebase a basso costo e lo rimuove da Completati. Apri l’Archivio quando vuoi per rivedere gli ShoutOut passati."],
  pt: ["ShoutOuts arquivados", "O Arquivo guarda uma cópia comprimida do texto e da mídia do seu ShoutOut concluído (se o original tinha mídia) em armazenamento Firebase de baixo custo e o remove de Concluídos. Abra o Arquivo quando quiser para rever ShoutOuts anteriores."],
  el: ["Αρχειοθετημένα ShoutOuts", "Το Αρχείο κρατά συμπιεσμένο αντίγραφο του κειμένου και των πολυμέσων του ολοκληρωμένου ShoutOut (αν το πρωτότυπο είχε πολυμέσα) σε οικονομικό χώρο Firebase και το αφαιρεί από τα Ολοκληρωμένα. Ανοίξτε το Αρχείο οποτεδήποτε για να δείτε παλαιότερα ShoutOuts."],
  pl: ["Zarchiwizowane ShoutOuty", "Archiwum przechowuje skompresowaną kopię tekstu i multimediów ukończonego ShoutOut (jeśli oryginał je zawierał) w tanim magazynie Firebase i usuwa go z Ukończonych. Otwórz Archiwum w dowolnej chwili, aby przejrzeć dawne ShoutOuty."],
  ar: ["ShoutOuts المؤرشفة", "يحفظ الأرشيف نسخة مضغوطة من نص ShoutOut المكتمل ووسائطه (إن كان الأصل يتضمن وسائط) في مساحة تخزين Firebase منخفضة التكلفة ويزيله من المكتملة. افتح الأرشيف في أي وقت لمراجعة ShoutOuts السابقة."]
};

const SERVICE_TITLE = {
  ru: "Сервисы и сотрудники сервиса", nl: "Diensten & serviceleden", fr: "Services et membres de service",
  de: "Services & Servicemitglieder", es: "Servicios y miembros de servicio", it: "Servizi e membri di servizio",
  pt: "Serviços e membros de serviço", el: "Υπηρεσίες & μέλη υπηρεσίας", pl: "Usługi i członkowie obsługi",
  ar: "الخدمات وأعضاء الخدمة"
};

function run() {
  const raw = fs.readFileSync(FILE, "utf8");
  const eol = raw.includes("\r\n") ? "\r\n" : "\n";
  const lines = raw.split(/\r?\n/);
  const starts = LANGS.map(code => lines.findIndex(l => l === `    ${JSON.stringify(code)}: {`));
  if (starts.some(i => i < 0)) throw new Error("language block missing");
  let added = 0;
  let fixed = 0;
  for (let n = LANGS.length - 1; n >= 0; n -= 1) {
    const code = LANGS[n];
    const from = starts[n];
    const to = n + 1 < LANGS.length ? starts[n + 1] : lines.length;
    const block = lines.slice(from, to);
    const svc = block.findIndex(l => l.trim() === '"help-service-members": {');
    if (svc >= 0 && block[svc + 1].trim() === 'title: "Services & Service Members",') {
      lines[from + svc + 1] = block[svc + 1].replace('"Services & Service Members"', JSON.stringify(SERVICE_TITLE[code]));
      fixed += 1;
    }
    if (!block.some(l => l.trim() === '"help-archived-shoutouts": {')) {
      const [title, body] = ARCHIVED[code];
      lines.splice(from + 1, 0,
        `      "help-archived-shoutouts": {`,
        `        title: ${JSON.stringify(title)},`,
        `        body: ${JSON.stringify(body)}`,
        `      },`);
      added += 1;
    }
  }
  fs.writeFileSync(FILE, lines.join(eol));
  return {added, fixed};
}

if (require.main === module) console.log(run());
module.exports = {run, ARCHIVED, SERVICE_TITLE};

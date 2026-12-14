/* s3.4.012 BOT DEE reservation fixes: chrome strings in every FloqR language.
   Inserts each key after "botdee.vip.openMap" in each language block (idempotent). */
"use strict";
const fs = require("fs");
const path = require("path");

const ORDER = ["en", "fr", "de", "es", "nl", "ru", "it", "pt", "el", "pl", "ar"];
const KEYS = {
  "botdee.vip.passVenue": ["Venue", "Établissement", "Location", "Local", "Locatie", "Заведение", "Locale", "Casa", "Μαγαζί", "Lokal", "المكان"],
  "botdee.vip.passQr": ["Door QR code", "QR code d'entrée", "Einlass-QR-Code", "Código QR de entrada", "QR-code voor de deur", "QR-код для входа", "Codice QR d'ingresso", "QR code de entrada", "QR κωδικός εισόδου", "Kod QR do wejścia", "رمز QR للدخول"],
  "botdee.vip.passLoading": ["Loading your door QR…", "Chargement de ton QR d'entrée…", "Dein Einlass-QR wird geladen …", "Cargando tu QR de entrada…", "Je QR voor de deur wordt geladen…", "Загружаю QR для входа…", "Caricamento del QR d'ingresso…", "Carregando seu QR de entrada…", "Φόρτωση του QR εισόδου…", "Ładuję kod QR do wejścia…", "جارٍ تحميل رمز QR للدخول…"],
  "botdee.vip.passShow": ["Show this QR at the door with ID 21+.", "Montre ce QR à l'entrée avec une pièce d'identité 21+.", "Zeig diesen QR am Einlass mit Ausweis (21+).", "Muestra este QR en la puerta con identificación 21+.", "Laat deze QR bij de deur zien met ID (21+).", "Покажи этот QR на входе вместе с документом (21+).", "Mostra questo QR all'ingresso con un documento (21+).", "Mostre este QR na entrada com documento (21+).", "Δείξε αυτό το QR στην είσοδο με ταυτότητα (21+).", "Pokaż ten kod QR przy wejściu z dowodem (21+).", "اعرض رمز QR هذا عند الباب مع هوية (21+)."],
  "botdee.vip.passOpenFull": ["Open full pass", "Ouvrir le pass complet", "Ganzen Pass öffnen", "Abrir el pase completo", "Volledige pass openen", "Открыть полный пропуск", "Apri il pass completo", "Abrir o passe completo", "Άνοιγμα πλήρους πάσου", "Otwórz pełną przepustkę", "افتح التصريح الكامل"],
  "botdee.vip.passPending": [
    "Your QR appears here once the deposit confirms. You can also open it in My Profile → Guest List & reserV.",
    "Ton QR apparaît ici dès que l'acompte est confirmé. Tu peux aussi l'ouvrir dans Mon profil → Guest List & reserV.",
    "Dein QR erscheint hier, sobald die Anzahlung bestätigt ist. Du findest ihn auch unter Mein Profil → Guest List & reserV.",
    "Tu QR aparece aquí cuando se confirma el depósito. También puedes abrirlo en Mi perfil → Guest List & reserV.",
    "Je QR verschijnt hier zodra de aanbetaling bevestigd is. Je kunt hem ook openen via Mijn profiel → Guest List & reserV.",
    "QR появится здесь после подтверждения депозита. Его также можно открыть в «Мой профиль» → Guest List & reserV.",
    "Il QR compare qui appena il deposito è confermato. Puoi aprirlo anche in Il mio profilo → Guest List & reserV.",
    "Seu QR aparece aqui assim que o depósito for confirmado. Você também pode abri-lo em Meu perfil → Guest List & reserV.",
    "Το QR εμφανίζεται εδώ μόλις επιβεβαιωθεί η προκαταβολή. Μπορείς επίσης να το ανοίξεις στο Το προφίλ μου → Guest List & reserV.",
    "Kod QR pojawi się tutaj po potwierdzeniu zaliczki. Możesz go też otworzyć w Mój profil → Guest List & reserV.",
    "يظهر رمز QR هنا بعد تأكيد العربون. يمكنك أيضًا فتحه من ملفي الشخصي ← Guest List & reserV."
  ]
};

function run(keys = KEYS) {
  const file = path.join(__dirname, "..", "floqr-i18n.js");
  const lines = fs.readFileSync(file, "utf8").split("\n");
  const fresh = Object.entries(keys).filter(([key]) => !lines.some(l => l.trim().startsWith(`"${key}":`)));
  if (!fresh.length) return 0;
  const anchors = [];
  lines.forEach((line, i) => { if (/^\s*"botdee\.vip\.openMap":/.test(line)) anchors.push(i); });
  if (anchors.length !== ORDER.length) throw new Error(`expected ${ORDER.length} anchors, found ${anchors.length}`);
  for (let a = anchors.length - 1; a >= 0; a -= 1) {
    const at = anchors[a];
    const indent = lines[at].match(/^\s*/)[0];
    lines.splice(at + 1, 0, ...fresh.map(([key, values]) => `${indent}${JSON.stringify(key)}: ${JSON.stringify(values[a])},`));
  }
  fs.writeFileSync(file, lines.join("\n"));
  return fresh.length;
}

if (require.main === module) run();
module.exports = {run, KEYS, ORDER};

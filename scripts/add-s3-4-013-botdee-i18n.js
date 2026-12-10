/* s3.4.013 BOT DEE reservation UX: floor-map scope toggle and Hold it guidance in every FloqR language.
   Inserts each key after "botdee.vip.openMap" in each language block (idempotent). */
"use strict";
const {run} = require("./add-s3-4-012-botdee-i18n.js");

const KEYS = {
  "botdee.vip.holdNeeds": [
    "Pick a night, a table and your party size, then Hold it.",
    "Choisis une soirée, une table et le nombre de personnes, puis Hold it.",
    "Wähle einen Abend, einen Tisch und die Gruppengröße, dann Hold it.",
    "Elige una noche, una mesa y el tamaño del grupo, y luego Hold it.",
    "Kies een avond, een tafel en je groepsgrootte, dan Hold it.",
    "Выбери вечер, стол и размер компании, затем Hold it.",
    "Scegli una serata, un tavolo e il numero di persone, poi Hold it.",
    "Escolha uma noite, uma mesa e o tamanho do grupo, depois Hold it.",
    "Διάλεξε βραδιά, τραπέζι και αριθμό ατόμων, μετά Hold it.",
    "Wybierz wieczór, stolik i liczbę osób, potem Hold it.",
    "اختر ليلة وطاولة وعدد الأشخاص، ثم Hold it."
  ],
  "botdee.vip.mapScope": ["Floor map", "Plan de salle", "Raumplan", "Plano del local", "Plattegrond", "План зала", "Mappa del locale", "Mapa do salão", "Κάτοψη", "Plan sali", "مخطط القاعة"],
  "botdee.vip.scopeSection": ["Section", "Section", "Bereich", "Sección", "Sectie", "Секция", "Sezione", "Setor", "Τμήμα", "Strefa", "القسم"],
  "botdee.vip.scopeFull": ["Full floor plan", "Plan complet", "Gesamter Raumplan", "Plano completo", "Volledige plattegrond", "Весь план зала", "Pianta completa", "Planta completa", "Πλήρης κάτοψη", "Pełny plan sali", "المخطط الكامل"]
};

if (require.main === module) run(KEYS);
module.exports = {KEYS};

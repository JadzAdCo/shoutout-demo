#!/usr/bin/env node
"use strict";
// s3.6.021: friendly Translate error messages (see translate-app.js errorText).
const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const q = s => JSON.stringify(s);
const CHROME_ORDER = ["en", "fr", "de", "es", "nl", "ru", "it", "pt", "el", "pl", "ar"];
const KEYS = ["translate.err.unavailable", "translate.err.unreadable", "translate.err.languages", "translate.err.network", "translate.err.slow"];

const T = {
  en: ["Translation isn't available right now. Try again in a moment.", "I couldn't make that out. Please say it again.", "Pick a language for each person first.", "Couldn't reach Translate. Check your connection and try again.", "That took too long. Try again."],
  fr: ["La traduction n'est pas disponible pour le moment. Réessayez dans un instant.", "Je n'ai pas bien compris. Répétez, s'il vous plaît.", "Choisissez d'abord une langue pour chaque personne.", "Impossible de joindre Traduction. Vérifiez votre connexion et réessayez.", "C'était trop long. Réessayez."],
  de: ["Die Übersetzung ist gerade nicht verfügbar. Versuchen Sie es gleich noch einmal.", "Das habe ich nicht verstanden. Bitte sagen Sie es noch einmal.", "Wählen Sie zuerst für jede Person eine Sprache.", "Übersetzer nicht erreichbar. Prüfen Sie Ihre Verbindung und versuchen Sie es erneut.", "Das hat zu lange gedauert. Versuchen Sie es erneut."],
  es: ["La traducción no está disponible ahora. Inténtalo de nuevo en un momento.", "No lo entendí bien. Por favor, dilo otra vez.", "Elige primero un idioma para cada persona.", "No se pudo conectar con Traducir. Revisa tu conexión e inténtalo de nuevo.", "Tardó demasiado. Inténtalo de nuevo."],
  nl: ["Vertalen is nu niet beschikbaar. Probeer het zo meteen opnieuw.", "Dat kon ik niet verstaan. Zeg het alstublieft nog een keer.", "Kies eerst een taal voor elke persoon.", "Vertalen is niet bereikbaar. Controleer je verbinding en probeer het opnieuw.", "Dat duurde te lang. Probeer het opnieuw."],
  ru: ["Перевод сейчас недоступен. Попробуйте ещё раз через минуту.", "Я не разобрал сказанное. Повторите, пожалуйста.", "Сначала выберите язык для каждого человека.", "Не удалось связаться с переводчиком. Проверьте подключение и попробуйте снова.", "Это заняло слишком много времени. Попробуйте снова."],
  it: ["La traduzione non è disponibile al momento. Riprova tra un attimo.", "Non ho capito bene. Ripeti, per favore.", "Scegli prima una lingua per ogni persona.", "Impossibile raggiungere Traduci. Controlla la connessione e riprova.", "Ci ha messo troppo. Riprova."],
  pt: ["A tradução não está disponível agora. Tente de novo daqui a pouco.", "Não consegui entender. Fale de novo, por favor.", "Escolha primeiro um idioma para cada pessoa.", "Não foi possível acessar o Tradutor. Verifique sua conexão e tente de novo.", "Demorou demais. Tente de novo."],
  el: ["Η μετάφραση δεν είναι διαθέσιμη αυτή τη στιγμή. Δοκιμάστε ξανά σε λίγο.", "Δεν κατάλαβα καλά. Πείτε το ξανά, παρακαλώ.", "Επιλέξτε πρώτα μια γλώσσα για κάθε άτομο.", "Δεν ήταν δυνατή η σύνδεση με τη Μετάφραση. Ελέγξτε τη σύνδεσή σας και δοκιμάστε ξανά.", "Πήρε πολλή ώρα. Δοκιμάστε ξανά."],
  pl: ["Tłumaczenie jest teraz niedostępne. Spróbuj ponownie za chwilę.", "Nie zrozumiałem. Powiedz to jeszcze raz.", "Najpierw wybierz język dla każdej osoby.", "Nie można połączyć się z Tłumaczem. Sprawdź połączenie i spróbuj ponownie.", "To trwało zbyt długo. Spróbuj ponownie."],
  ar: ["الترجمة غير متاحة الآن. حاول مرة أخرى بعد قليل.", "لم أفهم ما قيل. من فضلك أعد الكلام.", "اختر أولاً لغة لكل شخص.", "تعذّر الوصول إلى الترجمة. تحقق من اتصالك وحاول مرة أخرى.", "استغرق الأمر وقتًا طويلًا. حاول مرة أخرى."]
};

function insertKeys(src) {
  if (src.includes('"translate.err.unavailable"')) return src;
  let out = src;
  let from = 0;
  CHROME_ORDER.forEach(lang => {
    const values = T[lang];
    if (values.length !== KEYS.length) throw new Error(`${lang} value count`);
    const idx = out.indexOf('"translate.err.generic":', from);
    if (idx < 0) throw new Error(`translate.err.generic missing for ${lang}`);
    const lineEnd = out.indexOf("\n", idx);
    const extra = KEYS.map((key, i) => `      ${q(key)}: ${q(values[i])}`).join(",\n");
    const injected = `\n${extra},`;
    out = `${out.slice(0, lineEnd)}${injected}${out.slice(lineEnd)}`;
    from = lineEnd + injected.length;
  });
  return out;
}

const file = path.join(ROOT, "floqr-i18n.js");
fs.writeFileSync(file, insertKeys(fs.readFileSync(file, "utf8")));
console.log("inserted translate error messages");

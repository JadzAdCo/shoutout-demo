#!/usr/bin/env node
"use strict";
const fs = require("fs");
const path = require("path");
const root = path.resolve(__dirname, "..");

const SENTENCE = {
  en: " Things to do, Security, and Commute on the Place card show only what FLOQR already published for that venue or city — nights, age and dress, and address — and stay empty when nothing is published.",
  fr: " Les onglets Choses à faire, Sécurité et Trajet n’affichent que ce que FLOQR a déjà publié pour ce lieu ou cette ville — soirées, âge et tenue, et adresse — et restent vides si rien n’est publié.",
  de: " Die Reiter Dinge zu tun, Sicherheit und Pendeln zeigen nur, was FLOQR für den Ort oder die Stadt bereits veröffentlicht hat — Nächte, Alter und Kleidung sowie Adresse — und bleiben leer, wenn nichts veröffentlicht ist.",
  es: " Las pestañas Cosas que hacer, Seguridad y Traslado muestran solo lo que FLOQR ya publicó para ese local o ciudad: noches, edad y vestimenta, y dirección. Quedan vacías si no hay nada publicado.",
  nl: " De tabbladen Dingen om te doen, Veiligheid en Woon-werk tonen alleen wat FLOQR al publiceerde voor die club of stad — avonden, leeftijd en kleding, en adres — en blijven leeg als er niets is gepubliceerd.",
  ru: " Вкладки «Чем заняться», «Безопасность» и «Поездки» показывают только то, что FLOQR уже опубликовал для площадки или города — вечера, возраст и дресс-код, адрес — и пусты, если ничего не опубликовано.",
  it: " Le schede Cose da fare, Sicurezza e Pendolarismo mostrano solo ciò che FLOQR ha già pubblicato per il locale o la città: serate, età e abbigliamento, indirizzo. Restano vuote se non c’è nulla.",
  pt: " As abas Coisas para fazer, Segurança e Deslocamento mostram só o que a FLOQR já publicou para o local ou a cidade — noites, idade e traje, e endereço — e ficam vazias se nada foi publicado.",
  el: " Οι καρτέλες Πράγματα να κάνεις, Ασφάλεια και Μετακίνηση δείχνουν μόνο όσα έχει ήδη δημοσιεύσει το FLOQR για τον χώρο ή την πόλη — βραδιές, ηλικία και εμφάνιση, και διεύθυνση — και μένουν άδειες αν δεν υπάρχει δημοσίευση.",
  pl: " Karty Rzeczy do zrobienia, Bezpieczeństwo i Dojazd pokazują tylko to, co FLOQR już opublikował dla klubu lub miasta — wieczory, wiek i strój oraz adres — i są puste, gdy nic nie opublikowano.",
  ar: " تبويبات أشياء للقيام بها والأمن والتنقل تعرض فقط ما نشرته FLOQR بالفعل لهذا المكان أو المدينة — الليالي والعمر واللباس والعنوان — وتبقى فارغة إن لم يُنشر شيء."
};

const TITLES = {
  ru: "Спросить BOT DEE про площадки FLOQR",
  nl: "Vraag BOT DEE naar FLOQR-venues",
  fr: "Demander à BOT DEE des lieux FLOQR",
  de: "BOT DEE nach FLOQR-Locations fragen",
  es: "Preguntar a BOT DEE por locales FLOQR",
  it: "Chiedere a BOT DEE i locali FLOQR",
  pt: "Perguntar ao BOT DEE por locais FLOQR",
  el: "Ρωτήστε τον BOT DEE για χώρους FLOQR",
  pl: "Zapytaj BOT DEE o lokale FLOQR",
  ar: "اسأل BOT DEE عن أماكن FLOQR"
};

function patchBodyByTitle(src, title, sentence) {
  const needle = `"help-botdee-place-search": {\n        title: ${JSON.stringify(title)},\n        body: `;
  const i = src.indexOf(needle);
  if (i < 0) throw new Error(`title not found: ${title}`);
  const start = i + needle.length;
  if (src[start] !== '"') throw new Error("body not a string");
  let j = start + 1;
  let raw = "";
  while (j < src.length) {
    const ch = src[j];
    if (ch === "\\") {
      raw += src.slice(j, j + 2);
      j += 2;
      continue;
    }
    if (ch === '"') break;
    raw += ch;
    j += 1;
  }
  const decoded = JSON.parse(`"${raw}"`);
  if (decoded.includes(sentence.trim())) return src;
  return src.slice(0, start) + JSON.stringify(decoded + sentence) + src.slice(j + 1);
}

const enPath = path.join(root, "scripts/_help-en.json");
const enPack = JSON.parse(fs.readFileSync(enPath, "utf8"));
if (!enPack["help-botdee-place-search"].body.includes(SENTENCE.en.trim())) {
  enPack["help-botdee-place-search"].body += SENTENCE.en;
  fs.writeFileSync(enPath, `${JSON.stringify(enPack, null, 2)}\n`);
}

const helpJs = path.join(root, "floqr-i18n-help.js");
let src = fs.readFileSync(helpJs, "utf8");
for (const [lang, title] of Object.entries(TITLES)) {
  src = patchBodyByTitle(src, title, SENTENCE[lang]);
}
fs.writeFileSync(helpJs, src);
console.log("patched floqr-i18n-help.js + _help-en.json");

#!/usr/bin/env node
"use strict";
const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const LANGS = ["en", "de", "fr", "es", "it", "pt", "ru", "el", "pl", "nl", "ar"];

const NEW_ENTRIES = {
  en: {
    "help-smartvisuals-studio": {
      title: "SMARTvisual Studio",
      body: "SMARTvisual Studio is the Master Admin library for SMARTstencils and SMARTbackgrounds. Search and preview packaged art as images. Saved Place SMARTview cards are listed on the right — click one to edit packaged assignment or open Place SMARTview content (aliases, things to do, security). Published SMARTbackgrounds appear in the library list. Drafts need a name, sanitizer, SOS2FA, and a reason before review. Review / Publish: select a queued draft so Asset detail shows that file, then Publish (SOS2FA + reason). SMARTbackgrounds accept SVG, JPEG, PNG, or WebP; SMARTstencils stay SVG. Patrons only see published registry assets until Pages ships the file. Ads stay a separate labeled slot."
    },
    "help-smartview-place-content": {
      title: "Place SMARTview content",
      body: "Edit Firestore smartViewPlaces for a canonical city (paris, milan, miami, monaco, washington-dc). Aliases: one per line — Monaco and Monte Carlo map to the same place; Washington DC accepts DC, D.C., and District of Columbia. Things to do: three to five lines shown on the BOT DEE Place Things tab. Security tab copy is patron-facing safety guidance. Save with SOS2FA + reason; Publish makes rows live for BOT DEE (city-only chat shows Things and Security when published). Seed script scripts/seed-smartview-places.js can merge defaults — run with --apply only when appropriate."
    }
  },
  de: {
    "help-smartvisuals-studio": {
      title: "SMARTvisual Studio",
      body: "SMARTvisual Studio ist die Master-Admin-Bibliothek für SMARTstencils und SMARTbackgrounds. Gespeicherte Place-SMARTview-Karten stehen rechts — Klick zum Bearbeiten der Zuweisung oder für Place-SMARTview-Inhalt (Aliase, Aktivitäten, Sicherheit). Entwürfe brauchen Namen, Sanitizer, SOS2FA und einen Grund vor der Prüfung. Veröffentlichen: Entwurf wählen, dann Publish (SOS2FA + Grund). SMARTbackgrounds: SVG, JPEG, PNG oder WebP; SMARTstencils nur SVG."
    },
    "help-smartview-place-content": {
      title: "Place-SMARTview-Inhalt",
      body: "Bearbeiten Sie smartViewPlaces für eine kanonische Stadt. Aliase je Zeile — Monaco und Monte Carlo sind ein Ort; Washington DC akzeptiert DC, D.C. und District of Columbia. Aktivitäten (3–5 Zeilen) für den BOT-DEE-Tab Things; Sicherheitstext für Security. Speichern und Veröffentlichen mit SOS2FA + Grund. Nach Publish sieht BOT DEE die Daten bei reinen Städteanfragen."
    }
  },
  fr: {
    "help-smartvisuals-studio": {
      title: "SMARTvisual Studio",
      body: "SMARTvisual Studio est la bibliothèque Master Admin pour SMARTstencils et SMARTbackgrounds. Les cartes Place SMARTview enregistrées sont à droite — cliquez pour l’assignation ou le contenu Place (alias, activités, sécurité). Brouillons : nom, assainisseur, SOS2FA et motif avant revue. Publier : sélectionner le brouillon en file, puis Publish (SOS2FA + motif). SMARTbackgrounds : SVG, JPEG, PNG ou WebP ; SMARTstencils en SVG."
    },
    "help-smartview-place-content": {
      title: "Contenu Place SMARTview",
      body: "Éditez smartViewPlaces pour une ville canonique. Alias, une ligne chacun — Monaco et Monte-Carlo partagent le même id ; Washington DC accepte DC, D.C. et District of Columbia. Activités (3–5 lignes) pour l’onglet Things BOT DEE ; texte Sécurité pour l’onglet Security. Enregistrer et publier avec SOS2FA + motif. Après publication, BOT DEE affiche Things et Security sur les requêtes ville seule."
    }
  },
  es: {
    "help-smartvisuals-studio": {
      title: "SMARTvisual Studio",
      body: "SMARTvisual Studio es la biblioteca Master Admin de SMARTstencils y SMARTbackgrounds. Las tarjetas Place SMARTview guardadas aparecen a la derecha — clic para asignación o contenido Place (alias, cosas que hacer, seguridad). Borradores: nombre, sanitizador, SOS2FA y motivo antes de revisión. Publicar: seleccionar borrador en cola y Publish (SOS2FA + motivo). SMARTbackgrounds: SVG, JPEG, PNG o WebP; SMARTstencils solo SVG."
    },
    "help-smartview-place-content": {
      title: "Contenido Place SMARTview",
      body: "Edite smartViewPlaces para una ciudad canónica. Alias, uno por línea — Mónaco y Monte Carlo comparten id; Washington DC acepta DC, D.C. y District of Columbia. Cosas que hacer (3–5 líneas) para la pestaña Things de BOT DEE; texto de Security para la pestaña Security. Guardar y publicar con SOS2FA + motivo. Tras publicar, BOT DEE muestra Things y Security en consultas solo de ciudad."
    }
  },
  it: {
    "help-smartvisuals-studio": {
      title: "SMARTvisual Studio",
      body: "SMARTvisual Studio è la libreria Master Admin per SMARTstencils e SMARTbackgrounds. Le carte Place SMARTview salvate sono a destra — clic per assegnazione o contenuto Place (alias, attività, sicurezza). Bozze: nome, sanitizer, SOS2FA e motivo prima della revisione. Pubblica: seleziona la bozza in coda e Publish (SOS2FA + motivo). SMARTbackgrounds: SVG, JPEG, PNG o WebP; SMARTstencils solo SVG."
    },
    "help-smartview-place-content": {
      title: "Contenuto Place SMARTview",
      body: "Modifica smartViewPlaces per una città canonica. Alias, uno per riga — Monaco e Monte Carlo condividono l’id; Washington DC accetta DC, D.C. e District of Columbia. Attività (3–5 righe) per il tab Things di BOT DEE; testo Security per il tab Security. Salva e pubblica con SOS2FA + motivo. Dopo la pubblicazione BOT DEE mostra Things e Security sulle richieste solo città."
    }
  },
  pt: {
    "help-smartvisuals-studio": {
      title: "SMARTvisual Studio",
      body: "SMARTvisual Studio é a biblioteca Master Admin de SMARTstencils e SMARTbackgrounds. Os cartões Place SMARTview guardados ficam à direita — clique para atribuição ou conteúdo Place (aliases, coisas a fazer, segurança). Rascunhos: nome, sanitizador, SOS2FA e motivo antes da revisão. Publicar: selecione o rascunho na fila e Publish (SOS2FA + motivo). SMARTbackgrounds: SVG, JPEG, PNG ou WebP; SMARTstencils só SVG."
    },
    "help-smartview-place-content": {
      title: "Conteúdo Place SMARTview",
      body: "Edite smartViewPlaces para uma cidade canónica. Aliases, um por linha — Mónaco e Monte Carlo partilham o id; Washington DC aceita DC, D.C. e District of Columbia. Coisas a fazer (3–5 linhas) para o separador Things do BOT DEE; texto Security para o separador Security. Guardar e publicar com SOS2FA + motivo. Após publicar, o BOT DEE mostra Things e Security em pedidos só de cidade."
    }
  },
  ru: {
    "help-smartvisuals-studio": {
      title: "SMARTvisual Studio",
      body: "SMARTvisual Studio — библиотека Master Admin для SMARTstencils и SMARTbackgrounds. Сохранённые карточки Place SMARTview справа — нажмите для назначения или контента Place (алиасы, дела, безопасность). Черновики: имя, санитайзер, SOS2FA и причина перед ревью. Публикация: выберите черновик в очереди и Publish (SOS2FA + причина). SMARTbackgrounds: SVG, JPEG, PNG или WebP; SMARTstencils только SVG."
    },
    "help-smartview-place-content": {
      title: "Контент Place SMARTview",
      body: "Редактируйте smartViewPlaces для канонического города. Алиасы — по одному в строке: Monaco и Monte Carlo — один id; Washington DC — DC, D.C., District of Columbia. Дела (3–5 строк) для вкладки Things BOT DEE; текст Security для вкладки Security. Сохранение и публикация с SOS2FA + причиной. После публикации BOT DEE показывает Things и Security при запросе только города."
    }
  },
  el: {
    "help-smartvisuals-studio": {
      title: "SMARTvisual Studio",
      body: "Το SMARTvisual Studio είναι η βιβλιοθήκη Master Admin για SMARTstencils και SMARTbackgrounds. Οι αποθηκευμένες κάρτες Place SMARTview είναι δεξιά — κλικ για ανάθεση ή περιεχόμενο Place (ψευδώνυμα, δραστηριότητες, ασφάλεια). Πρόχειρα: όνομα, sanitizer, SOS2FA και λόγος πριν την αναθεώρηση. Δημοσίευση: επιλέξτε πρόχειρο στην ουρά και Publish (SOS2FA + λόγος). SMARTbackgrounds: SVG, JPEG, PNG ή WebP· SMARTstencils μόνο SVG."
    },
    "help-smartview-place-content": {
      title: "Περιεχόμενο Place SMARTview",
      body: "Επεξεργαστείτε smartViewPlaces για κανονική πόλη. Ψευδώνυμα, ένα ανά γραμμή — Monaco και Monte Carlo μοιράζονται id· Washington DC δέχεται DC, D.C. και District of Columbia. Δραστηριότητες (3–5 γραμμές) για την καρτέλα Things του BOT DEE· κείμενο Security για την καρτέλα Security. Αποθήκευση και δημοσίευση με SOS2FA + λόγο. Μετά τη δημοσίευση το BOT DEE δείχνει Things και Security σε ερωτήματα μόνο πόλης."
    }
  },
  pl: {
    "help-smartvisuals-studio": {
      title: "SMARTvisual Studio",
      body: "SMARTvisual Studio to biblioteka Master Admin dla SMARTstencils i SMARTbackgrounds. Zapisane karty Place SMARTview są po prawej — kliknij, by edytować przypisanie lub treść Place (aliasy, atrakcje, bezpieczeństwo). Szkice: nazwa, sanitizer, SOS2FA i powód przed recenzją. Publikacja: wybierz szkic z kolejki i Publish (SOS2FA + powód). SMARTbackgrounds: SVG, JPEG, PNG lub WebP; SMARTstencils tylko SVG."
    },
    "help-smartview-place-content": {
      title: "Treść Place SMARTview",
      body: "Edytuj smartViewPlaces dla kanonicznego miasta. Aliasy, jeden w wierszu — Monaco i Monte Carlo dzielą id; Washington DC akceptuje DC, D.C. i District of Columbia. Atrakcje (3–5 linii) dla zakładki Things BOT DEE; tekst Security dla zakładki Security. Zapis i publikacja z SOS2FA + powodem. Po publikacji BOT DEE pokazuje Things i Security przy zapytaniach tylko o miasto."
    }
  },
  nl: {
    "help-smartvisuals-studio": {
      title: "SMARTvisual Studio",
      body: "SMARTvisual Studio is de Master Admin-bibliotheek voor SMARTstencils en SMARTbackgrounds. Opgeslagen Place SMARTview-kaarten staan rechts — klik voor toewijzing of Place-inhoud (aliassen, dingen om te doen, veiligheid). Concepten: naam, sanitizer, SOS2FA en reden vóór review. Publiceren: concept in de wachtrij kiezen en Publish (SOS2FA + reden). SMARTbackgrounds: SVG, JPEG, PNG of WebP; SMARTstencils alleen SVG."
    },
    "help-smartview-place-content": {
      title: "Place SMARTview-inhoud",
      body: "Bewerk smartViewPlaces voor een canonieke stad. Aliassen, één per regel — Monaco en Monte Carlo delen hetzelfde id; Washington DC accepteert DC, D.C. en District of Columbia. Dingen om te doen (3–5 regels) voor het BOT DEE-tabblad Things; Security-tekst voor het tabblad Security. Opslaan en publiceren met SOS2FA + reden. Na publicatie toont BOT DEE Things en Security bij alleen-stad-vragen."
    }
  },
  ar: {
    "help-smartvisuals-studio": {
      title: "SMARTvisual Studio",
      body: "SMARTvisual Studio هي مكتبة Master Admin لـ SMARTstencils وSMARTbackgrounds. بطاقات Place SMARTview المحفوظة على اليمين — انقر لتعديل التعيين أو محتوى Place (أسماء بديلة، أنشطة، أمان). المسودات تحتاج اسمًا ومنظّفًا وSOS2FA وسببًا قبل المراجعة. النشر: اختر المسودة في الطابور ثم Publish (SOS2FA + سبب). SMARTbackgrounds: SVG أو JPEG أو PNG أو WebP؛ SMARTstencils SVG فقط."
    },
    "help-smartview-place-content": {
      title: "محتوى Place SMARTview",
      body: "حرّر smartViewPlaces لمدينة قياسية. اسم بديل في كل سطر — موناكو ومونت كارلو يتشاركان المعرف؛ واشنطن العاصمة تقبل DC وD.C. وDistrict of Columbia. أنشطة (3–5 أسطر) لتبويب Things في BOT DEE؛ نص Security لتبويب Security. الحفظ والنشر بـ SOS2FA + سبب. بعد النشر يعرض BOT DEE Things وSecurity عند سؤال المدينة فقط."
    }
  }
};

const PLACE_SEARCH_BODY_EN = "Ask in plain words — sushi restaurants in Washington DC, clubs in DC, or a named club. BOT DEE searches onboarded FLOQR venues only, not Google or Yelp. Place SMARTview is three layers: workflow verbiage, a published SMARTbackground, and tags for the place and topic. City-only prompts (Miami or let's talk Miami) attach the Place SMARTview card without listing onboarded clubs until you ask for clubs or a venue name. Explicit club or dining queries list matching venues plus the destination Place card. VIP reserV follow-ups (for example at Aurelia after reservations in Miami) keep the earlier city Place SMARTview when you answer with a club or date. Matching clubs open the compact card (not a photo well). Things to do, Security, and Commute on the Place card show only what FLOQR already published for that city in smartViewPlaces or venue data — and stay empty when nothing is published. Reserve a table at a club in Milan during Milan Fashion Week starts headless VIP reserV and uses the Milan Fashion Week SMARTbackground. If you only like Fashion Week in Milan, BOT DEE shows the Place card first, then a natural line after it — it does not speak product-internal labels. Pasting BOT DEE's own Place copy is not a ShoutOut or VIP reserV request. If you just want to talk, BOT DEE jokes that Don Papi the founder said humans like talking to bots. Short greetings do not search venues. Intent is remembered for this BOT DEE session. Patron photos stay off unless you asked.";

function mergeHelpJson(lang) {
  const file = lang === "en" ? "_help-en.json" : `_help-${lang}.json`;
  const p = path.join(__dirname, file);
  const pack = JSON.parse(fs.readFileSync(p, "utf8"));
  const add = NEW_ENTRIES[lang] || NEW_ENTRIES.en;
  Object.assign(pack, add);
  if (lang === "en") {
    pack["help-botdee-place-search"] = {
      title: "Ask BOT DEE for FLOQR venues",
      body: PLACE_SEARCH_BODY_EN
    };
  } else if (pack["help-botdee-place-search"]) {
    pack["help-botdee-place-search"].body = (pack["help-botdee-place-search"].body || "")
      .replace(/Miami ou let's talk Miami[^.]*\./i, "")
      .replace(/Miami или let's talk Miami[^.]*\./i, "");
    if (!/city-only|ville seule|solo ciudad|nur Stadt|город/i.test(pack["help-botdee-place-search"].body)) {
      pack["help-botdee-place-search"].body += " City-only prompts attach Place SMARTview without club listings until you ask for clubs or a venue name.";
    }
  }
  fs.writeFileSync(p, `${JSON.stringify(pack, null, 2)}\n`);
}

for (const lang of LANGS) mergeHelpJson(lang);

const REPO = path.join(ROOT, "botdee-help-repository.js");
let repo = fs.readFileSync(REPO, "utf8");
const studioBody = NEW_ENTRIES.en["help-smartvisuals-studio"].body.replace(/"/g, '\\"');
const placeBody = NEW_ENTRIES.en["help-smartview-place-content"].body.replace(/"/g, '\\"');
if (!repo.includes('id: "help-smartvisuals-studio"')) {
  const needle = `id: "help-smartvisuals-room",`;
  const insert = `{
      id: "help-smartvisuals-studio",
      title: "SMARTvisual Studio",
      body: "${studioBody}",
      searchPhrases: ["smartvisual studio", "smartstencils", "smartbackgrounds", "place smartview content", "master admin smartvisuals"],
      links: [{label: "SMARTvisual Studio", href: pageUrl("./master-admin.html", {hash: "smartvisualStudio"})}],
      audiences: ["masterAdmin"],
      source: "help-repository-seed",
      page: "master-admin.html"
    },
    {
      id: "help-smartview-place-content",
      title: "Place SMARTview content",
      body: "${placeBody}",
      searchPhrases: ["place smartview content", "smartview places", "monaco monte carlo alias", "washington dc alias", "things to do place tab", "place security tab"],
      links: [{label: "SMARTvisual Studio", href: pageUrl("./master-admin.html", {hash: "smartvisualStudio"})}],
      audiences: ["masterAdmin"],
      source: "help-repository-seed",
      page: "master-admin.html"
    },
    `;
  repo = repo.replace(needle, insert + needle);
}
repo = repo.replace(
  /id: "help-botdee-place-search",[\s\S]*?body: "[^"]*"/,
  `id: "help-botdee-place-search",
      title: "Ask BOT DEE for FLOQR venues",
      body: "${PLACE_SEARCH_BODY_EN.replace(/"/g, '\\"')}"`
);
fs.writeFileSync(REPO, repo);

console.log("merged help JSON + repository");
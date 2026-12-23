/* Public addresses for commercial entities: https://entity.floqr.app/{entityname}. No Firebase.
 * An entity is a commercial provider (club, venue, promoter, organizer, DJ, photographer), never a patron.
 *   entityPages/{slug}            {type, targetId, name, aliasOf}   aliasOf: an older name that redirects
 *   entityPageTargets/{type_id}   {slug}                            the current name of one entity */
"use strict";

const clubFeed = require("./club-public-feed-core");

const ENTITY_TYPES = new Set(["venue", "organizer", "promoter", "dj", "photoVideo"]);
const MAX_SLUG = 60;
/* Names that belong to FloqR, to the site itself, or that would mislead visitors. */
const RESERVED = new Set([
  "about", "account", "accounts", "admin", "api", "app", "apps", "assets", "auth", "billing", "bot-dee", "botdee", "contact",
  "dashboard", "entity", "favicon", "floqr", "help", "home", "images", "index", "legal", "login", "logout", "master-admin",
  "patron", "patrons", "pay", "payment", "payments", "privacy", "robots", "search", "security", "settings", "shoutout",
  "signin", "signup", "sitemap", "static", "status", "support", "terms", "update", "user", "users", "www"
]);
const LETTERS = {"ß": "ss", "æ": "ae", "œ": "oe", "ø": "o", "ð": "d", "þ": "th", "ł": "l", "đ": "d", "ı": "i"};
/* Greek and Cyrillic names still get a readable address. */
const TRANSLIT = Object.fromEntries((
  "α:a β:v γ:g δ:d ε:e ζ:z η:i θ:th ι:i κ:k λ:l μ:m ν:n ξ:x ο:o π:p ρ:r σ:s ς:s τ:t υ:y φ:f χ:ch ψ:ps ω:o " +
  "а:a б:b в:v г:g д:d е:e ж:zh з:z и:i к:k л:l м:m н:n о:o п:p р:r с:s т:t у:u ф:f х:kh ц:ts ч:ch ш:sh щ:shch ъ: ы:y ь: э:e ю:yu я:ya"
).split(" ").map(pair => pair.split(":")));

function slugify(value = "") {
  return String(value || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/&/g, " and ").replace(/['’`]/g, "")
    .replace(/[^\x00-\x7f]/g, ch => LETTERS[ch] ?? TRANSLIT[ch] ?? " ")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, MAX_SLUG).replace(/-+$/, "");
}

function isValidSlug(slug = "") {
  return typeof slug === "string" && slug.length >= 2 && slug.length <= MAX_SLUG + 5 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug);
}

/** Addresses to try in order: name, name-city, name-city-country, then a number. */
function slugCandidates({name = "", city = "", country = ""} = {}) {
  const base = slugify(name);
  const out = [];
  const add = slug => {
    if (isValidSlug(slug) && !RESERVED.has(slug) && !out.includes(slug)) out.push(slug);
  };
  add(base);
  if (!base) return out;
  const cityPart = slugify(city);
  const withCity = cityPart && !base.endsWith(cityPart) ? slugify(`${name} ${city}`) : base;
  add(withCity);
  if (slugify(country)) add(slugify(`${name} ${city} ${country}`));
  for (let n = 2; n <= 50; n += 1) add(`${withCity}-${n}`);
  return out;
}

function targetKey(type, id) {
  return `${type}_${encodeURIComponent(String(id || ""))}`.slice(0, 1000);
}

/** The current address still fits while its name part is unchanged, so a city edit never moves a page. */
function slugStillFits(slug = "", name = "") {
  const base = slugify(name);
  return !!base && (slug === base || slug.startsWith(`${base}-`));
}

/** A deleted, unpublished or demo club has no public page. */
function venueIsPublic(club) {
  return !!club && clubFeed.isProfilePublished(club) && club.publicProfileEnabled !== false && club.active !== false &&
    !["deleted", "removed", "rejected", "draft"].includes(String(club.status || "").toLowerCase()) && !club.deletedAt &&
    !!venueName(club);
}

function venueName(club = {}) {
  return String(club.locationName || club.brandName || club.name || "").trim();
}

function entityOrigin(env = process.env) {
  const value = String(env.FLOQR_ENTITY_ORIGIN || "").trim().replace(/\/+$/, "");
  return /^https:\/\/[^\s/]+(\/[^\s]*)?$/.test(value) ? value : "";
}

const LANGS = ["en", "fr", "de", "es", "nl", "ru", "it", "pt", "el", "pl", "ar"];
const LABELS = {
  address: ["Address", "Adresse", "Adresse", "Dirección", "Adres", "Адрес", "Indirizzo", "Morada", "Διεύθυνση", "Adres", "العنوان"],
  hours: ["Opening hours", "Horaires", "Öffnungszeiten", "Horario", "Openingstijden", "Часы работы", "Orari", "Horário", "Ώρες λειτουργίας", "Godziny otwarcia", "ساعات العمل"],
  phone: ["Phone", "Téléphone", "Telefon", "Teléfono", "Telefoon", "Телефон", "Telefono", "Telefone", "Τηλέφωνο", "Telefon", "الهاتف"],
  website: ["Website", "Site web", "Website", "Sitio web", "Website", "Сайт", "Sito web", "Site", "Ιστότοπος", "Strona internetowa", "الموقع الإلكتروني"],
  events: ["Upcoming events", "Événements à venir", "Kommende Events", "Próximos eventos", "Aankomende evenementen", "Ближайшие события", "Prossimi eventi", "Próximos eventos", "Προσεχείς εκδηλώσεις", "Nadchodzące wydarzenia", "الفعاليات القادمة"],
  tickets: ["Tickets", "Billets", "Tickets", "Entradas", "Tickets", "Билеты", "Biglietti", "Bilhetes", "Εισιτήρια", "Bilety", "التذاكر"],
  open: ["Open on FloqR", "Ouvrir sur FloqR", "Auf FloqR öffnen", "Abrir en FloqR", "Openen op FloqR", "Открыть в FloqR", "Apri su FloqR", "Abrir no FloqR", "Άνοιγμα στο FloqR", "Otwórz w FloqR", "افتح في FloqR"],
  missing: ["This page does not exist", "Cette page n’existe pas", "Diese Seite gibt es nicht", "Esta página no existe", "Deze pagina bestaat niet", "Такой страницы нет", "Questa pagina non esiste", "Esta página não existe", "Αυτή η σελίδα δεν υπάρχει", "Ta strona nie istnieje", "هذه الصفحة غير موجودة"]
};

function pickLang(header = "") {
  const wanted = String(header || "").slice(0, 300).split(",").map((part, order) => {
    const [tag, ...params] = part.trim().split(";");
    const q = params.map(p => /^\s*q=([\d.]+)/.exec(p)).find(Boolean);
    return {lang: tag.toLowerCase().split("-")[0], q: q ? Number(q[1]) || 0 : 1, order};
  }).filter(row => row.q > 0 && LANGS.includes(row.lang)).sort((a, b) => b.q - a.q || a.order - b.order);
  return wanted[0]?.lang || "en";
}

function label(key, lang) {
  return LABELS[key][Math.max(0, LANGS.indexOf(lang))];
}

function esc(value = "") {
  return String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function httpsUrl(value = "") {
  try {
    const url = new URL(String(value || "").trim());
    return url.protocol === "https:" && !url.username ? url.href : "";
  } catch (_) {
    return "";
  }
}

const STYLE = `:root{color-scheme:dark}*{box-sizing:border-box}body{margin:0;background:#000;color:#fff;font:500 16px/1.5 "Plus Jakarta Sans",system-ui,sans-serif}
main{max-width:720px;margin:0 auto;padding:24px 20px 48px}a{color:#5fdcff}h1{font-size:34px;line-height:1.15;font-weight:800;margin:20px 0 8px;overflow-wrap:anywhere}h2{font-size:21px;font-weight:800;margin:36px 0 12px}
.logo{width:96px;height:96px;object-fit:contain;border-radius:16px;background:#11151d;margin-top:24px;display:block}.muted{color:#c3ccdc}dl{margin:24px 0 0}dt{font-weight:700;margin-top:14px}dd{margin:2px 0 0;overflow-wrap:anywhere}
ul{list-style:none;margin:0;padding:0}li{border-top:1px solid #2a3140;padding:14px 0}.cta{display:inline-block;margin-top:32px;padding:14px 22px;border-radius:12px;background:#00c8ff;color:#00131a;font-weight:800;text-decoration:none}`;

function shell({lang, title, description = "", canonical = "", image = "", body, noindex = false}) {
  return `<!doctype html>
<html lang="${lang}"${lang === "ar" ? ' dir="rtl"' : ""}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
${noindex ? '<meta name="robots" content="noindex">\n' : ""}${description ? `<meta name="description" content="${esc(description)}">\n` : ""}${canonical ? `<link rel="canonical" href="${esc(canonical)}">\n<meta property="og:url" content="${esc(canonical)}">\n` : ""}<meta property="og:title" content="${esc(title)}">
${description ? `<meta property="og:description" content="${esc(description)}">\n` : ""}${image ? `<meta property="og:image" content="${esc(image)}">\n` : ""}<style>${STYLE}</style>
</head>
<body><main><strong>FloqR</strong>
${body}
</main></body>
</html>`;
}

function renderVenuePage({club = {}, clubId = "", events = [], slug = "", origin = "", siteOrigin = "", lang = "en", nowMs = Date.now()} = {}) {
  const view = clubFeed.profileView(club, clubId, siteOrigin);
  const upcoming = clubFeed.eventsView(events, nowMs, club).slice(0, 10);
  const place = [view.city, view.country].filter(Boolean).join(", ");
  const logo = httpsUrl(view.logoUrl);
  const website = httpsUrl(view.website);
  const row = (key, html) => html ? `<dt>${esc(label(key, lang))}</dt><dd>${html}</dd>` : "";
  const tel = view.phone.replace(/[^\d+]/g, "");
  const facts = [
    row("address", esc(view.address)),
    row("hours", esc(view.hours)),
    row("phone", tel ? `<a href="tel:${esc(tel)}" dir="ltr">${esc(view.phone)}</a>` : ""),
    row("website", website ? `<a href="${esc(website)}" rel="noopener nofollow">${esc(new URL(website).hostname.replace(/^www\./, ""))}</a>` : "")
  ].join("");
  const eventRows = upcoming.map(event => {
    const tickets = httpsUrl(event.ticketUrl);
    const when = [event.date || event.startsAt.slice(0, 10), event.time].filter(Boolean).join(" · ");
    return `<li><strong>${esc(event.name)}</strong><br><span class="muted">${esc([when, event.artists.join(", ")].filter(Boolean).join(" · "))}</span>${tickets ? `<br><a href="${esc(tickets)}" rel="noopener nofollow">${esc(label("tickets", lang))}</a>` : ""}</li>`;
  }).join("");
  const body = `${logo ? `<img class="logo" src="${esc(logo)}" alt="">` : ""}
<h1>${esc(view.name)}</h1>
${place ? `<p class="muted">${esc(place)}</p>` : ""}
${view.description ? `<p>${esc(view.description)}</p>` : ""}
${view.genres.length ? `<p class="muted">${esc(view.genres.join(" · "))}</p>` : ""}
${facts ? `<dl>${facts}</dl>` : ""}
${eventRows ? `<h2>${esc(label("events", lang))}</h2><ul>${eventRows}</ul>` : ""}
${view.publicPageUrl ? `<a class="cta" href="${esc(view.publicPageUrl)}">${esc(label("open", lang))}</a>` : ""}`;
  return shell({
    lang,
    title: `${view.name}${place ? `, ${place}` : ""} | FloqR`,
    description: (view.tagline || view.description).slice(0, 200),
    canonical: origin ? `${origin}/${slug}` : "",
    image: logo,
    body
  });
}

function renderMissingPage(lang = "en", siteOrigin = "") {
  return shell({
    lang,
    title: `${label("missing", lang)} | FloqR`,
    noindex: true,
    body: `<h1>${esc(label("missing", lang))}</h1>${siteOrigin ? `<a class="cta" href="${esc(siteOrigin)}/">${esc(label("open", lang))}</a>` : ""}`
  });
}

/* No scripts at all: every value on the page comes from someone else's record. */
const PAGE_HEADERS = {
  "Content-Type": "text/html; charset=utf-8",
  "Content-Security-Policy": "default-src 'none'; img-src https:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Vary": "Accept-Language"
};

module.exports = {
  ENTITY_TYPES, LANGS, LABELS, PAGE_HEADERS, RESERVED,
  slugify, isValidSlug, slugCandidates, slugStillFits, targetKey, venueIsPublic, venueName, entityOrigin,
  pickLang, renderVenuePage, renderMissingPage
};

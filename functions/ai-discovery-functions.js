/* FLOQR AI backend functions.
   Deploy from Firebase Functions or Cloud Run Functions for scheduled crawling
   and public source extraction. The static GitHub Pages app can call HTTPS
   callable functions after Firebase Auth verifies the user. */

const functions = require("firebase-functions");
const admin = require("firebase-admin");
const crypto = require("crypto");
const {onCall, onRequest, HttpsError} = require("firebase-functions/v2/https");
const {onSchedule} = require("firebase-functions/v2/scheduler");
const {defineSecret} = require("firebase-functions/params");

admin.initializeApp();

const db = admin.firestore();
const MAX_SOURCE_BYTES = 750000;
const GEMINI_API_KEY = defineSecret("GEMINI_API_KEY");
const SENDGRID_API_KEY = defineSecret("SENDGRID_API_KEY");
const EMAIL_OTP_PEPPER = defineSecret("EMAIL_OTP_PEPPER");
const GOOGLE_PLACES_API_KEY = defineSecret("GOOGLE_PLACES_API_KEY");
const {assertSos2faSession, writeEntityManagementAudit} = require("./sos2fa-functions");
const {isServerAdminAuth} = require("./admin-trust");
const {evaluateOtpAttempt} = require("./otp-attempts");
const venueDatapoints = require("./venue-datapoint-extract");
const crawlCore = require("./discovery-crawl-core");
const eventPages = require("./discovery-event-pages");
const autoApprove = require("./discovery-auto-approve");
const pastEvents = require("./discovery-past-events");
const gatesCore = require("./discovery-gates-core");
const crawlLog = require("./discovery-log-core");
const normalizeGate = require("./discovery-normalize");
const htmlClean = require("./discovery-html-clean");
const geminiExtract = require("./discovery-gemini-extract");
const usageMeter = require("./cloud-usage-meter");
const {sendSystemMail} = require("./mail-log");
const {
  looksLikeBrokenDemoEmail,
  brokenDemoEmailMessage,
  demoEmailOtpDelivery
} = require("./floqr-demo-accounts");
const demoSignin = require("./demo-signin-core");
const featureAudit = require("./feature-services-core");
const MASTER_ADMIN_EMAILS = String(process.env.FLOQR_MASTER_ADMIN_EMAILS || "bans.don@gmail.com,don.b@jadzholdings.com")
  .split(",").map(value => value.trim().toLowerCase()).filter(Boolean);
const GEMINI_IMAGE_EDIT_MODEL = process.env.FLOQR_GEMINI_IMAGE_MODEL || "gemini-3.1-flash-image";
const GEMINI_TEXT_MODEL = process.env.FLOQR_GEMINI_TEXT_MODEL || "gemini-3.6-flash";
const MAX_GEMINI_IMAGE_BYTES = 8 * 1024 * 1024;
const portraitMask = require("./gemini-portrait-mask");
const geminiAccessLog = require("./gemini-api-access-log");

const MONTHS = {
  jan: "01", january: "01",
  feb: "02", february: "02",
  mar: "03", march: "03",
  apr: "04", april: "04",
  may: "05",
  jun: "06", june: "06",
  jul: "07", july: "07",
  aug: "08", august: "08",
  sep: "09", sept: "09", september: "09",
  oct: "10", october: "10",
  nov: "11", november: "11",
  dec: "12", december: "12"
};

const DEFAULT_ALLOWED_CATEGORIES = [
  "nightclub",
  "beachClub",
  "lounge",
  "rooftopLounge",
  "rooftopBar",
  "brunchParty",
  "poolParty",
  "summerParty",
  "event",
  "djEvent",
  "promoterEvent",
  "comedyShow",
  "ticketResaleEvent",
  "latinMusic",
  "arabicMusic",
  "daytimeEvent",
  "fleaMarket",
  "farmersMarket",
  "communityMarket",
  "daytimeFestival",
  "fallFestival"
];

function isDaytimeEventType(value = "") {
  return /daytime|flea|farmers?\s*market|community\s*market|fall\s*festival|day\s*festival|street\s*fair|outdoor\s*market|harvest/i.test(String(value || ""));
}

function proposedTypeFromJobEventType(eventType = "") {
  if (isDaytimeEventType(eventType)) {
    const typed = gatesCore.proposedTypeFromJobEventType(eventType);
    return /flea|farmers|community|festival|daytime/i.test(typed) ? typed : "daytimeEvent";
  }
  return gatesCore.proposedTypeFromJobEventType(eventType);
}

let crawlContext = {
  importGates: gatesCore.defaultImportGates(),
  publishingRules: gatesCore.defaultPublishingRules(),
  pastEventPolicy: gatesCore.DEFAULT_PAST_EVENT_POLICY,
  duplicateUniverse: [],
  autoPublished: [],
  ignoredPast: 0,
  correlationId: ""
};

async function writeCrawlLog(entry = {}) {
  try {
    const payload = crawlLog.buildCrawlLog({
      ...entry,
      correlationId: entry.correlationId || crawlContext.correlationId || ""
    });
    await db.collection("appLogs").add({
      ...payload,
      userAgent: "firebase-functions",
      appVersion: "s3.3.019",
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
      createdAtMs: Date.now(),
      expireAtMs: Date.now() + (30 * 24 * 60 * 60 * 1000)
    });
  } catch (error) {
    console.warn("AI crawl appLogs write failed:", error.message || error);
  }
}

function escapeHtmlLite(value = "") {
  return String(value ?? "").replace(/[&<>"']/g, ch => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;"
  }[ch]));
}

async function emailAutoPublishedDigest({runId = "", trigger = "crawl"} = {}) {
  const rows = crawlContext.autoPublished || [];
  if (!rows.length) return {sent: false, count: 0};
  const to = MASTER_ADMIN_EMAILS[0] || "bans.don@gmail.com";
  const from = EMAIL_OTP_FROM;
  const subject = `FloqR AI Crawling — ${rows.length} auto-published listing(s)`;
  const lines = rows.map(row => `- ${row.title} (${row.collection}/${row.id}) · ${row.city || ""} ${row.country || ""} · ${row.crawlType || ""}`);
  const textBody = [`Auto-published from ${trigger} run ${runId || "(none)"}:`, "", ...lines, "", "Review: Master Admin → AI Crawling → Approved."].join("\n");
  const htmlBody = `<p>${rows.length} listing(s) were auto-published from <strong>${escapeHtmlLite(trigger)}</strong>.</p>
    <ul>${rows.map(row => `<li>${escapeHtmlLite(row.title)} — ${escapeHtmlLite(row.collection)}/${escapeHtmlLite(row.id)} · ${escapeHtmlLite(row.city)} ${escapeHtmlLite(row.country)}</li>`).join("")}</ul>
    <p>Master Admin → AI Crawling → Approved. Duplicates were blocked; past events were ignored.</p>`;
  try {
    const sent = await sendgridMail({
      to,
      from,
      subject,
      textBody,
      htmlBody,
      kind: "system",
      source: "aiCrawl.autoPublish",
      trigger,
      extra: {runId, count: rows.length}
    });
    return {sent: true, count: rows.length, mailLogId: sent.mailLogId};
  } catch (error) {
    console.warn("Auto-publish email failed:", error.message || error);
    return {sent: false, count: rows.length, error: String(error.message || error)};
  }
}

async function beginCrawlContext() {
  try {
    const gatesSnap = await db.collection("aiDiscoveryRatingCriteria").doc("defaultNightlifeRating").get();
    const data = gatesSnap.exists ? (gatesSnap.data() || {}) : {};
    const importGates = gatesCore.normalizeImportGates(data.importGates);
    const publishingRules = gatesCore.normalizePublishingRules(data.publishingRules);
    const pastEventPolicy = gatesCore.normalizePastEventPolicy(data.pastEventPolicy);
    const [liveSnap, eventSnap, queueSnap, markedSnap] = await Promise.all([
      db.collection("clubLocations").limit(800).get(),
      db.collection("events").limit(400).get(),
      db.collection("aiDiscoveryQueue").limit(800).get(),
      // Every record marked duplicate, however large the queue gets: these must never come back.
      db.collection("aiDiscoveryQueue").where("duplicateMarked", "==", true).limit(5000).get()
    ]);
    const live = gatesCore.withMergedClubs(liveSnap.docs.map(doc => ({id: doc.id, collection: "clubLocations", ...doc.data()})))
      .filter(row => String(row.status || "active") !== "deleted");
    const events = eventSnap.docs.map(doc => {
      const dataRow = doc.data() || {};
      return {
        id: doc.id,
        collection: "events",
        entityKind: "event",
        proposedType: dataRow.proposedType || dataRow.eventType || "event",
        proposedTitle: dataRow.eventName || dataRow.title || dataRow.proposedTitle || "",
        proposedLocationName: dataRow.locationName || dataRow.venueName || "",
        proposedAddress: dataRow.fullAddress || dataRow.address || "",
        ...dataRow
      };
    }).filter(row => String(row.status || "active") !== "deleted");
    const queueDocs = new Map([...queueSnap.docs, ...markedSnap.docs].map(doc => [doc.id, doc]));
    const queue = [...queueDocs.values()].map(doc => ({id: doc.id, collection: "aiDiscoveryQueue", ...doc.data()}))
      .filter(row => !["deleted", "rejected"].includes(String(row.status || "")));
    crawlContext = {
      importGates,
      publishingRules,
      pastEventPolicy,
      geminiExtraction: {enabled: data.geminiExtraction?.enabled !== false},
      duplicateUniverse: [...live, ...events, ...queue],
      autoPublished: [],
      ignoredPast: 0,
      correlationId: crawlContext.correlationId || ""
    };
  } catch (error) {
    console.warn("Discovery crawl context load failed:", error.message);
    crawlContext = {
      importGates: gatesCore.defaultImportGates(),
      publishingRules: gatesCore.defaultPublishingRules(),
      pastEventPolicy: gatesCore.DEFAULT_PAST_EVENT_POLICY,
      // Rules could not be read, so a saved "off" is unknown: stay off here (Bugbot on #369).
      geminiExtraction: {enabled: false},
      duplicateUniverse: crawlContext.duplicateUniverse || [],
      autoPublished: [],
      ignoredPast: 0,
      correlationId: crawlContext.correlationId || ""
    };
  }
  return crawlContext;
}

function rememberDuplicateCandidate(record = {}) {
  if (!record) return;
  crawlContext.duplicateUniverse = crawlContext.duplicateUniverse || [];
  crawlContext.duplicateUniverse.push(record);
}

function stampDiscoveryClassification(record = {}) {
  const kind = gatesCore.classifyEntity(record);
  let next = {
    ...record,
    entityKind: kind.entityKind,
    venueCategory: kind.venueCategory,
    eventCategory: kind.eventCategory,
    kindLabel: kind.kindLabel,
    listingClass: kind.listingClass,
    // A venue never keeps the type of the search that found it ("event", "comedyShow").
    proposedType: kind.entityKind === "venue" && !gatesCore.isVenueType(record.proposedType)
      ? kind.proposedType
      : record.proposedType || kind.proposedType
  };
  const matches = gatesCore.findDuplicates(next, crawlContext.duplicateUniverse || []);
  next = gatesCore.applyDuplicateStamp(next, matches);
  if (next.duplicateFlag) {
    const who = next.duplicateMatch?.matchName || next.duplicateMatch?.matchId || "another listing";
    const why = (next.duplicateReasons || []).join(", ") || "same establishment";
    next.aiRatingReasons = uniqueListLocal([
      ...(next.aiRatingReasons || []),
      `Possible duplicate (${why}) of ${who}`
    ]);
  }
  next.missingDatapoints = missingDatapoints(next);
  next.importGatesSnapshot = crawlContext.importGates;
  next.publishingRulesSnapshot = crawlContext.publishingRules;
  if (next.duplicateFlag) {
    writeCrawlLog({
      action: "duplicate_flag",
      level: "warn",
      message: `Duplicate ${next.proposedTitle || next.queueDocId || "listing"} (${(next.duplicateReasons || []).join(", ")})`,
      details: {
        match: next.duplicateMatch || null,
        crawlType: next.proposedType || "",
        city: next.city || "",
        country: next.country || ""
      }
    });
  }
  if (next.duplicateFlag && next.crawlScope !== "updates-only") {
    next.crawlResultStatus = "possible-duplicate";
  } else {
    next.crawlResultStatus = next.missingDatapoints.length ? "missing-required-datapoints" : "ready-for-approval";
  }
  return next;
}

const DEFAULT_DISCOVERY_MARKETS = [
  {country:"Portugal", languages:["Portuguese"], cities:["Lisbon", "Porto"]},
  {country:"Spain", languages:["Spanish", "Catalan"], cities:["Barcelona", "Madrid", "Ibiza", "Marbella"]},
  {country:"France", languages:["French"], cities:["Paris", "Nice", "Cannes", "Saint-Tropez"]},
  {country:"Belgium", languages:["French", "Dutch"], cities:["Brussels", "Antwerp"]},
  {country:"Netherlands", languages:["Dutch", "English"], cities:["Amsterdam", "Rotterdam"]},
  {country:"Luxembourg", languages:["French", "German"], cities:["Luxembourg City"]},
  {country:"Germany", languages:["German"], cities:["Berlin", "Hamburg", "Munich", "Cologne"]},
  {country:"Switzerland", languages:["German", "French", "Italian"], cities:["Zurich", "Geneva", "Basel"]},
  {country:"Austria", languages:["German"], cities:["Vienna", "Salzburg"]},
  {country:"Italy", languages:["Italian"], cities:["Milan", "Rome", "Florence", "Venice"]},
  {country:"Ireland", languages:["English", "Irish"], cities:["Dublin", "Cork"]},
  {country:"United Kingdom", languages:["English"], cities:["London", "Manchester", "Birmingham"]},
  {country:"Denmark", languages:["Danish"], cities:["Copenhagen"]},
  {country:"Norway", languages:["Norwegian"], cities:["Oslo", "Bergen"]},
  {country:"Sweden", languages:["Swedish"], cities:["Stockholm", "Gothenburg"]},
  {country:"Finland", languages:["Finnish", "Swedish"], cities:["Helsinki"]},
  {country:"Iceland", languages:["Icelandic", "English"], cities:["Reykjavik"]},
  {country:"United Arab Emirates", languages:["Arabic", "English"], cities:["Dubai"]},
  {country:"Turkey", languages:["Turkish"], cities:["Istanbul"]},
  {country:"Singapore", languages:["English", "Mandarin", "Malay", "Tamil"], cities:["Singapore"]},
  {country:"Thailand", languages:["Thai", "English"], cities:["Bangkok", "Phuket"]},
  {country:"China", languages:["Chinese", "English"], cities:["Shanghai"]}
];

function normalized(value = "") {
  return String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function stripTags(html = "") {
  return String(html || "")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, " ")
    .trim();
}

function safeUrl(sourceUrl = "") {
  let url;
  try {
    url = new URL(sourceUrl);
  } catch (error) {
    throw new functions.https.HttpsError("invalid-argument", "A valid public source URL is required.");
  }
  if (!["http:", "https:"].includes(url.protocol)) {
    throw new functions.https.HttpsError("invalid-argument", "Only http/https public source URLs are allowed.");
  }
  const host = url.hostname.toLowerCase();
  if (
    host === "localhost" ||
    host === "metadata.google.internal" ||
    host.startsWith("127.") ||
    host.startsWith("10.") ||
    host.startsWith("192.168.") ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
    host === "::1"
  ) {
    throw new functions.https.HttpsError("invalid-argument", "Private or local URLs are not allowed.");
  }
  return url;
}

function sourceNameForUrl(sourceUrl = "") {
  const host = safeUrl(sourceUrl).hostname.replace(/^www\./, "");
  if (/eventbrite/i.test(host)) return "Eventbrite";
  if (/ticketmaster/i.test(host)) return "Ticketmaster";
  if (/google/i.test(host)) return "Google public search";
  return host || "Public source";
}

function isSearchResultsUrl(sourceUrl = "") {
  const url = safeUrl(sourceUrl);
  const host = url.hostname.replace(/^www\./, "").toLowerCase();
  const path = url.pathname.toLowerCase();
  if (/google\./.test(host) && path.includes("/search")) return true;
  if (/ticketmaster\./.test(host) && path.includes("/search")) return true;
  if (/eventbrite\./.test(host) && /^\/d\//.test(path) && /\/events\/?$/.test(path)) return true;
  return false;
}

function searchQueryFromSourceUrl(sourceUrl = "") {
  const url = safeUrl(sourceUrl);
  const q = url.searchParams.get("q") || url.searchParams.get("keyword") || "";
  if (q) return q.replace(/\+/g, " ").trim();
  const pathParts = url.pathname.split("/").filter(Boolean);
  const dIndex = pathParts.indexOf("d");
  if (dIndex >= 0) return decodeURIComponent(pathParts.slice(dIndex + 1).join(" ")).replace(/[-_]+/g, " ").trim();
  return "";
}

function searchResultsRecord(sourceUrl = "", sourceText = "") {
  const query = searchQueryFromSourceUrl(sourceUrl) || "public event search";
  const sourceName = sourceNameForUrl(sourceUrl);
  const cityCountry = cityCountryFromText(sourceUrl, `${query} ${sourceText || ""}`, {});
  return {
    proposedType:"sourceSearchResults",
    proposedTitle:`${sourceName} search results: ${query}`,
    proposedDescription:"This is a search-results page, not a final event or venue detail page. Open one specific result or use official API detail data before saving an approvable review record.",
    proposedDate:"",
    proposedTime:"",
    proposedLocationName:"",
    proposedAddress:"",
    city:cityCountry.city,
    stateRegion:cityCountry.stateRegion,
    country:cityCountry.country,
    officialWebsite:"",
    website:"",
    email:"",
    telephone:"",
    phone:"",
    ticketUrl:"",
    sourceUrl,
    sourceName,
    extractedImages:[],
    extractedTags:["search-results-page", "follow-up-needed"],
    categories:["search-results-page", "follow-up-needed"],
    genres:[],
    searchQuery:query,
    aiSummary:"Search-results page detected. FLOQR will not approve this as a live listing until a final event/venue detail source is provided.",
    aiConfidenceScore:0.4,
    aiStarRating:2,
    aiRatingReasons:[
      "Broad search-results page detected",
      "Final event/venue URL is required for address/date/time extraction",
      "Open one specific result or use Ticketmaster/Eventbrite API detail data"
    ],
    duplicateCandidateIds:[],
    status:"pendingReview",
    discoveryMode:"source-results-follow-up",
    extractionMethod:"search-results-page-guard",
    sourcePageType:"searchResultsPage",
    notApprovable:true,
    missingDatapoints:["Final event/detail URL", "Name", "Address", "Date", "Time"],
    crawlResultStatus:"needs-final-event-source"
  };
}

function titleCase(value = "") {
  return String(value || "").toLowerCase().replace(/\b[a-z]/g, char => char.toUpperCase()).replace(/\bDj\b/g, "DJ").replace(/\bEdm\b/g, "EDM");
}

function titleFromUrl(sourceUrl = "") {
  try {
    const url = new URL(sourceUrl);
    const parts = url.pathname.split("/").filter(Boolean);
    const segment = parts.includes("e") ? parts[parts.indexOf("e") + 1] : parts[parts.length - 1] || "";
    const clean = decodeURIComponent(segment)
      .replace(/-tickets-\d+.*$/i, "")
      .replace(/-\d{8,}.*$/i, "")
      .replace(/[-_]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    return clean ? titleCase(clean) : "";
  } catch (error) {
    return "";
  }
}

function extractJsonLd(html = "") {
  const blocks = [];
  const regex = /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let match;
  while ((match = regex.exec(html))) {
    try {
      const parsed = JSON.parse(match[1].trim());
      const list = Array.isArray(parsed) ? parsed : [parsed];
      list.forEach(item => {
        if (Array.isArray(item["@graph"])) blocks.push(...item["@graph"]);
        blocks.push(item);
      });
    } catch (error) {
      // Ignore malformed JSON-LD blocks from third-party pages.
    }
  }
  return blocks;
}

function jsonLdEvent(jsonLd = []) {
  return jsonLd.find(item => {
    const type = Array.isArray(item["@type"]) ? item["@type"].join(" ") : item["@type"] || "";
    return /event/i.test(type);
  }) || null;
}

function metaContent(html = "", property = "") {
  const escaped = property.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const regex = new RegExp(`<meta[^>]+(?:property|name)=["']${escaped}["'][^>]+content=["']([^"']+)["'][^>]*>`, "i");
  const reverse = new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${escaped}["'][^>]*>`, "i");
  return (html.match(regex) || html.match(reverse) || [])[1] || "";
}

function extractDate(text = "") {
  const dayMonth = String(text || "").match(/\b(\d{1,2})\s+(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+(\d{4})\b/i);
  if (dayMonth) return `${dayMonth[3]}-${MONTHS[normalized(dayMonth[2])] || "01"}-${String(dayMonth[1]).padStart(2, "0")}`;
  const iso = String(text || "").match(/\b(20\d{2})-(\d{2})-(\d{2})\b/);
  return iso ? iso[0] : "";
}

function extractTime(text = "") {
  const match = String(text || "").match(/\b([01]?\d|2[0-3]):([0-5]\d)\s*(AM|PM)\b/i);
  return match ? `${match[1]}:${match[2]} ${match[3].toUpperCase()}` : "";
}

function extractAddress(text = "") {
  const clean = String(text || "").replace(/\s+/g, " ");
  const singapore = clean.match(/\b(\d{1,5}\s+[A-Z0-9][A-Z0-9 .'-]+?(?:ROAD|RD|STREET|ST|AVENUE|AVE|LANE|LN|DRIVE|DR|BOULEVARD|BLVD|CRESCENT|CRES|WAY|PLACE|PLAZA|QUAY|WALK|CLOSE)\s*(?:SINGAPORE)?\s*\d{6})\b/i);
  if (singapore) return singapore[1].replace(/\s+/g, " ").trim();
  const general = clean.match(/\b(\d{1,6}\s+[A-Z0-9][A-Z0-9 .'-]+?(?:ROAD|RD|STREET|ST|AVENUE|AVE|LANE|LN|DRIVE|DR|BOULEVARD|BLVD|CRESCENT|CRES|WAY|PLACE|PLAZA|QUAY|WALK|CLOSE))\b/i);
  return general ? general[1].replace(/\s+/g, " ").trim() : "";
}

function extractPhone(text = "") {
  return venueDatapoints.extractPhone(text);
}

function extractEmail(text = "") {
  return venueDatapoints.extractEmail(text);
}

function addressFromJsonLd(location = {}) {
  const address = location.address || {};
  if (typeof address === "string") return address;
  return [
    address.streetAddress,
    address.addressLocality,
    address.addressRegion,
    address.postalCode,
    address.addressCountry
  ].filter(Boolean).join(", ");
}

function marketFromText(value = "") {
  const source = ` ${normalized(value)} `;
  for (const market of DEFAULT_DISCOVERY_MARKETS) {
    for (const city of market.cities || []) {
      const key = ` ${normalized(city)} `;
      if (key.trim() && source.includes(key)) {
        return {
          city,
          country:market.country,
          stateRegion: city === market.country ? market.country : city,
          language:(market.languages || []).join(", ")
        };
      }
    }
  }
  return null;
}

function cityCountryFromText(sourceUrl = "", text = "", location = {}) {
  const address = location.address || {};
  const locationCity = address.addressLocality || "";
  const locationCountry = address.addressCountry || "";
  if (locationCity || locationCountry) {
    const fallbackMarket = marketFromText(`${locationCity} ${locationCountry}`) || {};
    return {
      city: locationCity || fallbackMarket.city || "",
      country: locationCountry || fallbackMarket.country || "",
      stateRegion: address.addressRegion || fallbackMarket.stateRegion || ""
    };
  }
  const market = marketFromText(`${sourceUrl} ${text} ${JSON.stringify(location)}`);
  if (market) return market;
  return {
    city:"",
    country:"",
    stateRegion:""
  };
}

function missingDatapoints(record = {}) {
  return gatesCore.missingDatapoints(record, {
    publishingRules: crawlContext.publishingRules,
    ...crawlContext.importGates
  });
}

function contactFieldSnapshot(record = {}) {
  const socials = record.socialMediaHandles || {};
  return {
    phone: !!(record.telephone || record.phone),
    email: !!String(record.email || "").trim(),
    instagram: !!(socials.instagram || record.instagramHandle),
    facebook: !!String(socials.facebook || "").trim()
  };
}

function isContactComplete(snapshot = {}) {
  return !!(snapshot.phone && snapshot.email && snapshot.instagram);
}

function summarizeContactLift(rows = []) {
  const n = rows.length || 0;
  const beforeComplete = rows.filter(r => isContactComplete(r.before)).length;
  const afterComplete = rows.filter(r => isContactComplete(r.after)).length;
  const gained = {
    phone: rows.filter(r => !r.before.phone && r.after.phone).length,
    email: rows.filter(r => !r.before.email && r.after.email).length,
    instagram: rows.filter(r => !r.before.instagram && r.after.instagram).length,
    facebook: rows.filter(r => !r.before.facebook && r.after.facebook).length
  };
  return {
    sampled: n,
    beforeComplete,
    afterComplete,
    contactCompleteBeforePct: n ? Math.round((beforeComplete / n) * 1000) / 10 : 0,
    contactCompleteAfterPct: n ? Math.round((afterComplete / n) * 1000) / 10 : 0,
    liftPctPoints: n ? Math.round(((afterComplete - beforeComplete) / n) * 1000) / 10 : 0,
    gained,
    note: "Contact-complete = Phone + Email + Instagram"
  };
}

async function fetchPublicSource(sourceUrl) {
  const url = safeUrl(sourceUrl);
  await crawlCore.waitForHostBudget(url.href);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch(url.href, {
      method: "GET",
      redirect: "follow",
      headers: {
        "user-agent": crawlCore.CRAWL_USER_AGENT,
        "accept": "text/html,application/xhtml+xml"
      },
      signal: controller.signal
    });
    if (!response.ok) throw new Error(`Source returned HTTP ${response.status}`);
    const text = await response.text();
    return text.slice(0, MAX_SOURCE_BYTES);
  } finally {
    clearTimeout(timer);
  }
}

function extractDiscoveryRecordFromHtml(sourceUrl = "", html = "", fallbackText = "") {
  if (isSearchResultsUrl(sourceUrl)) return searchResultsRecord(sourceUrl, fallbackText);
  const jsonLd = extractJsonLd(html);
  const event = jsonLdEvent(jsonLd);
  const visibleText = `${stripTags(html)} ${fallbackText || ""}`;
  const location = event?.location || {};
  const cityCountry = cityCountryFromText(sourceUrl, visibleText, location);
  const title = event?.name || metaContent(html, "og:title") || titleFromUrl(sourceUrl) || "Public source discovery";
  const description = event?.description || metaContent(html, "og:description") || title;
  const address = addressFromJsonLd(location) || extractAddress(visibleText);
  const phone = location.telephone || event?.organizer?.telephone || extractPhone(visibleText);
  const dateText = event?.startDate || visibleText;
  const hay = `${title} ${description} ${visibleText}`;
  const proposedType = /comedy|stand.?up/i.test(hay)
    ? "comedyShow"
    : isDaytimeEventType(hay)
      ? "daytimeEvent"
      : "event";
  const daytime = proposedType === "daytimeEvent";
  const record = {
    proposedType,
    proposedTitle:title,
    proposedDescription:String(description || title).slice(0, 700),
    proposedDate:extractDate(dateText),
    proposedTime:extractTime(dateText) || extractTime(visibleText),
    // Every event needs its real venue: never repeat the event's title as its venue.
    proposedLocationName:location.name || (daytime ? title : ""),
    proposedAddress:address,
    city:cityCountry.city,
    stateRegion:cityCountry.stateRegion,
    country:cityCountry.country,
    officialWebsite:sourceUrl,
    website:sourceUrl,
    email:"",
    telephone:phone,
    phone,
    socialMediaHandles:{instagram:"", x:"", tiktok:"", facebook:"", floqrHandle:""},
    ticketUrl:event?.offers?.url || sourceUrl,
    sourceUrl,
    sourceName:sourceNameForUrl(sourceUrl),
    extractedImages:[...(Array.isArray(event?.image) ? event.image : event?.image ? [event.image] : [])],
    extractedTags:[proposedType, "public-source-extracted", daytime ? "daytime" : "ticketing"],
    categories:[
      proposedType === "comedyShow" ? "comedy show" : (daytime ? "daytime event" : "event"),
      "public-source-extracted",
      daytime ? "daytime" : "ticketing"
    ],
    genres: proposedType === "comedyShow"
      ? ["Comedy", "Live Entertainment"]
      : (daytime
        ? (/flea|market/i.test(hay) ? ["Market", "Community"] : ["Festival", "Community"])
        : ["Live Entertainment"]),
    searchQuery:title,
    aiSummary:"Extracted from public source page metadata/JSON-LD. Master Admin must verify before approval.",
    aiConfidenceScore:event ? 0.9 : 0.76,
    aiStarRating:event ? 4 : 3,
    aiRatingReasons:[
      event ? "JSON-LD event metadata found" : "Parsed public page metadata/text",
      "Source URL retained for review",
      "Approval remains gated by required datapoints"
    ],
    duplicateCandidateIds:[],
    status:"pendingReview",
    discoveryMode:"source-detail-extraction",
    extractionMethod:event ? "server-json-ld" : "server-html-text"
  };
  // A page that lists several shows at one place is that venue's page, not one event.
  Object.assign(record, crawlCore.venueFromProgrammePage(html) || {});
  Object.assign(record, venueDatapoints.enrichVenueRecord(record, {html, text: visibleText}));
  if (!record.email) record.email = extractEmail(visibleText) || extractEmail(html);
  Object.assign(record, stampDiscoveryClassification(record));
  record.venuePublicProfileDatapoints = venueDatapoints.VENUE_PUBLIC_PROFILE_DATAPOINTS.map(x => x.key);
  return record;
}

async function crawlPublicEventSources(criteria = {}) {
  await beginCrawlContext();
  const sources = await db.collection("aiDiscoverySources").where("enabled", "==", true).get();
  const discovered = [];
  for (const doc of sources.docs) {
    const source = {id:doc.id, ...doc.data()};
    const sourceUrl = String(source.sourceUrl || "");
    if (!/^https?:\/\//i.test(sourceUrl)) continue;
    if (/developer\.ticketmaster|eventbrite\.com\/platform|manual-source-list|partner-config-required/i.test(sourceUrl)) continue;
    if (isSearchResultsUrl(sourceUrl)) continue;
    try {
      const html = await fetchPublicSource(sourceUrl);
      let record = {
        ...extractDiscoveryRecordFromHtml(sourceUrl, html, ""),
        sourceName:source.sourceName || sourceNameForUrl(sourceUrl),
        sourceConfigId:source.id,
        allowedCategories:source.allowedCategories || DEFAULT_ALLOWED_CATEGORIES,
        markets:source.markets || DEFAULT_DISCOVERY_MARKETS,
        crawlCriteria:criteria
      };
      const enriched = await enrichRecordFromPublicWebsite(record);
      let venue = stampDiscoveryClassification(await applyOnboardedUpdatePolicy(enriched.venue || record));
      rememberDuplicateCandidate(venue);
      discovered.push(venue);
      for (const child of enriched.childEvents || []) {
        const childNext = stampDiscoveryClassification(await applyOnboardedUpdatePolicy(child));
        rememberDuplicateCandidate(childNext);
        discovered.push(childNext);
      }
    } catch (error) {
      console.warn(`Skipping source ${sourceUrl}:`, error.message);
    }
  }
  const places = await discoverPlacesForCriteria(criteria);
  const seen = new Set();
  return [...discovered, ...places].filter(record => {
    const key = record.queueDocId || record.placesId || normalized(`${record.proposedTitle}|${record.proposedAddress}|${record.telephone}|${record.eventStartIso || ""}`);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function optionalPlacesKey() {
  try { return GOOGLE_PLACES_API_KEY.value() || process.env.GOOGLE_PLACES_API_KEY || ""; }
  catch (error) { return process.env.GOOGLE_PLACES_API_KEY || ""; }
}

function languageCode(value = "") {
  const map = {english:"en", spanish:"es", german:"de", french:"fr", italian:"it", portuguese:"pt", dutch:"nl", arabic:"ar", turkish:"tr", chinese:"zh", thai:"th", catalan:"ca"};
  return map[normalized(value)] || "en";
}

function hasUsefulSocialHandles(record = {}) {
  const socials = record.socialMediaHandles || {};
  return !!(socials.instagram || socials.facebook || socials.tiktok || socials.x || record.instagramHandle);
}

function looksLikeAggregatorContact(record = {}) {
  const site = String(record.officialWebsite || record.website || record.sourceUrl || "");
  if (venueDatapoints.isAggregatorWebsite?.(site)) return true;
  const socials = record.socialMediaHandles || {};
  if (venueDatapoints.isAggregatorEmail?.(record.email)) return true;
  const fb = String(socials.facebook || "").replace(/^@/, "").toLowerCase();
  if (/privateaser|opentable|thefork|tripadvisor|yelp|timeout|shotgun|dicefm|eventbrite/i.test(fb)) return true;
  return false;
}

function needsSecondaryContactCrawl(record = {}) {
  const socials = record.socialMediaHandles || {};
  if (looksLikeAggregatorContact(record)) return true;
  return !(socials.instagram && (record.email || record.telephone || record.phone));
}

/**
 * Gemini reads the pages already fetched (Markdown, links kept) and fills contacts, socials and
 * line-up. Off unless Master Admin → AI Crawling → Rules turns it on, or an operator asks for it
 * on one URL. Values not found in the page are dropped (discovery-gemini-extract.js).
 */
const GEMINI_CALLS_PER_RUN = 40;
// When the running function must finish (ms since epoch). Each crawl entry point sets it from its own
// timeout, so Gemini reads stop in time and the rest of the run still saves (Bugbot on #359).
let geminiDeadlineMs = 0;
function startGeminiBudget(timeoutSeconds = 60) {
  geminiDeadlineMs = Date.now() + Number(timeoutSeconds || 60) * 1000;
}

async function applyGeminiExtraction(record = {}, pages = [], {force = false} = {}) {
  if (!force && !crawlContext.geminiExtraction?.enabled) return record;
  // Keep a run inside its timeout and budget: at most GEMINI_CALLS_PER_RUN venues per crawl run.
  if (!force && (crawlContext.geminiCalls || 0) >= GEMINI_CALLS_PER_RUN) {
    return {...record, geminiExtraction: {used: false, reason: "run-cap-reached"}};
  }
  if (!force && !geminiExtract.hasTimeForGeminiCall(Date.now(), geminiDeadlineMs)) {
    return {...record, geminiExtraction: {used: false, reason: "time-budget-reached"}};
  }
  const apiKey = optionalGeminiSecretValue();
  if (!apiKey) return {...record, geminiExtraction: {used: false, error: "GEMINI_API_KEY is not set on this function"}};
  const markdown = htmlClean.pagesToMarkdown(pages);
  const result = await geminiExtract.extractAndMerge(record, {
    markdown,
    apiKey,
    isAggregatorEmail: venueDatapoints.isAggregatorEmail || (() => false),
    onUsage: response => usageMeter.recordGeminiUsage("discoveryCrawl", response)
  });
  crawlContext.geminiCalls = (crawlContext.geminiCalls || 0) + 1;
  if (!result.ok && result.error !== "no-page-text" && !crawlContext.geminiFailureLogged) {
    crawlContext.geminiFailureLogged = true;
    try {
      await geminiAccessLog.logGeminiApiAccess(db, {
        ok: false,
        operation: "discovery-extract",
        provider: "gemini",
        model: geminiExtract.CRAWL_GEMINI_MODEL,
        failureReason: result.error,
        message: `AI Crawling Gemini extraction failed (regex result kept): ${result.error}`
      });
    } catch (_e) { /* logging must not stop the crawl */ }
  }
  return normalizeGate.normalizeDiscoveryRecord(result.record);
}

/** The venue's own site, with one more try after a time-out or a server error. A refusal (4xx) is not retried. */
async function fetchVenueSite(site = "") {
  try {
    return await fetchPublicSource(site);
  } catch (error) {
    if (/HTTP 4\d\d/.test(String(error.message || ""))) throw error;
    return fetchPublicSource(site);
  }
}

// Programme pages stop being read when this much of the run is left, so what was found still saves.
const EVENT_PAGES_RESERVE_MS = 150000;
const EVENT_PAGES_SINGLE_RESERVE_MS = 40000;

async function readVenueProgramme(venue = {}, pages = [], reserveMs = EVENT_PAGES_RESERVE_MS) {
  const own = String(venue.officialWebsite || venue.website || "");
  const base = pages.find(page => page.url === own) || pages[0];
  if (!base || venueDatapoints.isAggregatorWebsite?.(base.url)) return {pages: [], failed: []};
  return eventPages.readEventPages({
    html: base.html,
    url: base.url,
    known: pages,
    fetchPage: fetchPublicSource,
    eventsOf: crawlCore.extractJsonLdEventsFromHtml,
    shouldStop: () => geminiDeadlineMs > 0 && Date.now() > geminiDeadlineMs - reserveMs
  });
}

async function enrichRecordFromPublicWebsite(record = {}, {forceGemini = false} = {}) {
  const site = String(record.officialWebsite || record.website || record.sourceUrl || "").trim();
  if (!/^https?:\/\//i.test(site) || /google\.(com|maps)|maps\.app\.goo\.gl/i.test(site)) {
    return {venue: record, childEvents: [], combinedHtml: ""};
  }
  let next = {...record};
  const pagesFetched = [];
  const pages = [];
  let combinedHtml = "";
  const venueContext = {
    venueName: next.proposedTitle || next.proposedLocationName || "",
    website: site
  };
  try {
    const html = await fetchVenueSite(site);
    pagesFetched.push(site);
    pages.push({url: site, html});
    combinedHtml += `\n${html}`;
    next = venueDatapoints.enrichVenueRecord(next, {html, text: stripTags(html)});
    next.sourceConfirmations = {
      ...(next.sourceConfirmations || {}),
      publicPage: true,
      googlePlaces: !!(next.sourceConfirmations?.googlePlaces || record.sourceName === "Google Places API")
    };

    const brandUrls = venueDatapoints.listOfficialBrandUrls?.(html, site, venueContext) || [];
    const secondaries = (venueDatapoints.listSocialSecondaryUrls?.(html, site, venueContext) || [])
      .slice(0, crawlCore.SECONDARY_FOLLOW_LIMIT);
    // Always chase official brand domains when Places/website is an aggregator.
    // Otherwise follow contact/about pages when socials or contact are incomplete.
    const followList = [...brandUrls];
    if (needsSecondaryContactCrawl(next) || !hasUsefulSocialHandles(next) || brandUrls.length) {
      secondaries.forEach(url => {
        if (!followList.includes(url)) followList.push(url);
      });
    }

    for (const url of followList.slice(0, crawlCore.SECONDARY_FOLLOW_LIMIT)) {
      if (pagesFetched.includes(url)) continue;
      try {
        const html2 = await fetchPublicSource(url);
        pagesFetched.push(url);
        pages.push({url, html: html2});
        combinedHtml += `\n${html2}`;
        next = venueDatapoints.enrichVenueRecord(next, {html: html2, text: stripTags(html2)});
        if (!venueDatapoints.isAggregatorWebsite?.(url) && /^https?:\/\//i.test(url)) {
          // Promote the official brand site when we found one from an aggregator listing.
          if (venueDatapoints.isAggregatorWebsite?.(site)) {
            next.officialWebsite = url.split("#")[0];
            next.website = next.officialWebsite;
          }
        }
        const contactOk = hasUsefulSocialHandles(next) && (next.email || next.telephone || next.phone);
        if (contactOk && !looksLikeAggregatorContact(next) && !needsSecondaryContactCrawl(next)) break;
      } catch (error) {
        console.warn(`Secondary social page skipped (${url}):`, error.message);
      }
    }
  } catch (error) {
    console.warn(`Website enrich skipped (${site}):`, error.message);
    const reason = String(error.message || error).slice(0, 160);
    await writeCrawlLog({
      action: "website_read_failed",
      level: "warn",
      message: `Website not read: ${record.proposedTitle || site} (${reason})`,
      details: {site, reason}
    });
    return {
      venue: {
        ...record,
        websiteRead: {ok: false, error: reason, at: new Date().toISOString()},
        aiRatingReasons: uniqueListLocal([...(record.aiRatingReasons || []), /HTTP (?:401|403|429)/.test(reason)
          ? "The website blocks automated readers, so its events must come from another source such as Ticketmaster"
          : `The website could not be read (${reason}), so its events are missing`])
      },
      childEvents: [],
      combinedHtml: ""
    };
  }
  const programme = await readVenueProgramme(next, pages, forceGemini ? EVENT_PAGES_SINGLE_RESERVE_MS : EVENT_PAGES_RESERVE_MS);
  next.socialPagesFetched = [...pagesFetched, ...programme.pages.map(page => page.url)];
  next = await applyGeminiExtraction(next, pages, {force: forceGemini});
  next.extractionMethod = `${record.extractionMethod || "public-page"}+website-social-pass`;
  if (hasUsefulSocialHandles(next)) {
    next.aiRatingReasons = uniqueListLocal([...(next.aiRatingReasons || []), "Social handles from venue website / footer"]);
  }
  if (venueDatapoints.isAggregatorWebsite?.(site) && !venueDatapoints.isAggregatorWebsite?.(next.officialWebsite || "")) {
    next.aiRatingReasons = uniqueListLocal([...(next.aiRatingReasons || []), "Official brand domain preferred over aggregator listing"]);
  }
  // Venue stays identity-stable; its dated events become child queue docs.
  const attached = crawlCore.attachEventsFromHtml(next, [...pages, ...programme.pages]);
  attached.venue.websiteRead = {
    ok: true,
    at: new Date().toISOString(),
    pages: next.socialPagesFetched.length,
    events: attached.childEvents.length,
    failed: programme.failed.slice(0, 5)
  };
  return {venue: attached.venue, childEvents: attached.childEvents, combinedHtml};
}

function uniqueListLocal(values = []) {
  const out = [];
  const seen = new Set();
  (Array.isArray(values) ? values : []).forEach(item => {
    const key = String(item || "").trim().toLowerCase();
    if (!key || seen.has(key)) return;
    seen.add(key);
    out.push(item);
  });
  return out;
}

async function findMatchingLiveListing(record = {}) {
  const pool =(crawlContext.duplicateUniverse || []).filter(row => row.collection === "clubLocations");
  const scan = async () => {
    if (pool.length) return pool;
    try {
      const snap = await db.collection("clubLocations").limit(800).get();
      return snap.docs.map(doc => ({id: doc.id, collection: "clubLocations", ...doc.data()}));
    } catch (error) {
      console.warn("Onboarded listing lookup failed:", error.message);
      return [];
    }
  };
  const rows = await scan();
  // The best match wins, and only a sure one: this club's phone, address and email are copied onto the
  // crawled record. A shared building, phone or website alone is not enough (Zebbies Garden / The Mayflower DC).
  let best = null;
  let bestScore = 0;
  for (const row of rows) {
    if (String(row.status || "active") === "deleted" || row.aliasOf || row.mergedInto) continue;
    const same = gatesCore.sameEstablishment(record, {
      ...row,
      proposedLocationName: row.locationName || row.brandName,
      proposedAddress: row.fullAddress || row.address || row.streetAddress
    });
    if (same.match && same.score > bestScore) {
      best = row;
      bestScore = same.score;
    }
  }
  if (bestScore < gatesCore.SURE_DUPLICATE_SCORE) return null;
  // Matched through a merged copy: use the details of the club it was merged into.
  return best.mergedCopy ? rows.find(row => row.id === best.id && !row.mergedCopy) || null : best;
}

async function applyOnboardedUpdatePolicy(record = {}) {
  const existing = await findMatchingLiveListing(record);
  const collectedAtIso = new Date().toISOString();
  if (!existing) {
    return {
      ...record,
      crawlScope: "full-new-listing",
      collectedAtIso,
      collectedAtLabel: collectedAtIso
    };
  }
  const liveSocials = existing.socialMediaHandles || existing.socialHandles || {};
  const incomingSocials = record.socialMediaHandles || {};
  const mergedSocials = {
    instagram: liveSocials.instagram || incomingSocials.instagram || existing.instagramHandle || "",
    facebook: liveSocials.facebook || incomingSocials.facebook || "",
    x: liveSocials.x || liveSocials.twitter || incomingSocials.x || "",
    tiktok: liveSocials.tiktok || incomingSocials.tiktok || "",
    floqrHandle: liveSocials.floqrHandle || incomingSocials.floqrHandle || ""
  };
  return {
    ...record,
    crawlScope: "updates-only",
    discoveryMode: "onboarded-update-scan",
    onboardedListingId: existing.id,
    onboardedCollection: existing.collection || "clubLocations",
    staticFieldsPreserved: true,
    collectedAtIso,
    collectedAtLabel: collectedAtIso,
    proposedAddress: existing.fullAddress || existing.address || existing.streetAddress || record.proposedAddress || "",
    streetAddress: existing.streetAddress || existing.addressLine1 || record.streetAddress || "",
    city: existing.city || record.city || "",
    stateRegion: existing.stateRegion || existing.region || record.stateRegion || "",
    country: existing.country || record.country || "",
    postalCode: existing.postalCode || record.postalCode || "",
    telephone: existing.telephone || existing.phone || record.telephone || "",
    phone: existing.telephone || existing.phone || record.phone || "",
    email: existing.email || record.email || "",
    officialWebsite: existing.officialWebsite || existing.website || record.officialWebsite || "",
    website: existing.officialWebsite || existing.website || record.website || "",
    socialMediaHandles: mergedSocials,
    instagramHandle: mergedSocials.instagram || "",
    // Dynamic fields stay from crawl
    artistsOrDjs: record.artistsOrDjs || [],
    promoters: record.promoters || [],
    genres: uniqueListLocal([...(existing.genres || []), ...(record.genres || [])]),
    aiSummary: `Already onboarded as ${existing.locationName || existing.brandName || existing.id}. This pass looks for lineup / event updates — contact, address, and socials stay from the live listing unless crawl found a missing social handle.`,
    aiRatingReasons: uniqueListLocal([...(record.aiRatingReasons || []), "Onboarded venue — updates-only crawl"])
  };
}

function isWashingtonDcJob(job = {}) {
  const city = String(job.city || "");
  const region = String(job.stateRegion || "");
  const query = String(job.query || "");
  const marketId = String(job.marketId || "");
  if (marketId === "washington-dc") return true;
  if (/district of columbia/i.test(region)) return true;
  if (/washington\s*,?\s*d\.?c\.?|wash\.?\s*d\.?c\.?|district of columbia/i.test(city)) return true;
  if (/washington\s*,?\s*d\.?c\.?|district of columbia/i.test(query)) return true;
  // Bare city "Washington" on crawl jobs is the capital market (never WA state).
  // Region "Washington" alone means the U.S. state — that is NOT DC.
  if (/^washington$/i.test(city.trim())) {
    if (/^washington$/i.test(region.trim()) || /washington state/i.test(region)) return false;
    return true;
  }
  return false;
}

function isWashingtonStateJob(job = {}) {
  const city = String(job.city || "");
  const region = String(job.stateRegion || "");
  const query = String(job.query || "");
  const marketId = String(job.marketId || "");
  if (marketId === "washington-state" || marketId === "seattle-wa") return true;
  if (/^washington$/i.test(region.trim()) && !/district of columbia/i.test(region)) return true;
  if (/washington state|wa state|state of washington|seattle/i.test(city)) return true;
  if (/washington state|seattle washington|seattle\b/i.test(query) && !/washington\s*,?\s*d\.?c\.?/i.test(query)) return true;
  return false;
}

function placesLocationBiasForJob(job = {}) {
  if (isWashingtonDcJob(job) && !isWashingtonStateJob(job)) {
    return {
      circle: {
        center: { latitude: 38.9072, longitude: -77.0369 },
        radius: 45000.0
      }
    };
  }
  if (isWashingtonStateJob(job)) {
    return {
      circle: {
        center: { latitude: 47.6062, longitude: -122.3321 },
        radius: 120000.0
      }
    };
  }
  return null;
}

function normalizePlacesTextQuery(job = {}) {
  let text = String(job.query || "").slice(0, 500);
  if (isWashingtonStateJob(job)) {
    if (!/washington state|seattle/i.test(text)) {
      text = `${text} Washington State`.trim();
    }
    // Avoid leaving a bare "Washington" token that Places can read as DC or the state.
    text = text.replace(/\bWashington\b(?!\s*(?:State|,?\s*D\.?C\.?))/i, "Washington State");
    return text.slice(0, 500);
  }
  if (isWashingtonDcJob(job)) {
    if (!/washington\s*,?\s*d\.?c\.?|district of columbia/i.test(text)) {
      text = text.replace(/\bWashington\b(?!\s*(?:State|,?\s*D\.?C\.?))/i, "Washington, DC District of Columbia");
    }
    return text.slice(0, 500);
  }
  return text;
}

async function searchGooglePlaces(job, apiKey) {
  const body = {
    textQuery: normalizePlacesTextQuery(job),
    languageCode: languageCode(job.language),
    maxResultCount: 20
  };
  const bias = placesLocationBiasForJob(job);
  if (bias) body.locationBias = bias;
  const response = await fetch("https://places.googleapis.com/v1/places:searchText", {
    method:"POST",
    headers:{
      "content-type":"application/json",
      "x-goog-api-key":apiKey,
      "x-goog-fieldmask":"places.id,places.displayName,places.formattedAddress,places.addressComponents,places.location,places.nationalPhoneNumber,places.internationalPhoneNumber,places.websiteUri,places.googleMapsUri,places.primaryType,places.types,places.regularOpeningHours,places.editorialSummary,places.rating,places.userRatingCount,places.businessStatus"
    },
    body:JSON.stringify(body)
  });
  if (!response.ok) throw new Error(`Google Places search returned HTTP ${response.status}`);
  const payload = await response.json();
  const places = (payload.places || []).slice(0, 10);
  const out = [];
  for (const place of places) {
    const hoursStructured = venueDatapoints.hoursStructuredFromPlaces(place.regularOpeningHours || {});
    const editorial = place.editorialSummary?.text || "";
    const jobType = String(job.eventType || "");
    const daytimeJob = isDaytimeEventType(jobType);
    const proposedType = proposedTypeFromJobEventType(jobType);
    const placesId = String(place.id || "").replace(/^places\//i, "");
    const latitude = Number(place.location?.latitude);
    const longitude = Number(place.location?.longitude);
    let baseRecord = {
      proposedType,
      entityKind: daytimeJob ? "event" : "venue",
      placesId,
      queueDocId: crawlCore.placesDocId(placesId),
      proposedTitle:place.displayName?.text || (daytimeJob ? "Discovered daytime event" : "Discovered nightlife venue"),
      proposedDescription:editorial || `Discovered through a localized ${job.language || "native-language"} Google Places query for ${job.genre || (daytimeJob ? "daytime community event" : "nightlife")} in ${job.city || job.country || "the target market"}.`,
      proposedLocationName:place.displayName?.text || "",
      proposedAddress:place.formattedAddress || "",
      ...crawlCore.placeCity(place.addressComponents, job),
      country:job.country || "",
      latitude: Number.isFinite(latitude) ? latitude : null,
      longitude: Number.isFinite(longitude) ? longitude : null,
      telephone:place.internationalPhoneNumber || place.nationalPhoneNumber || "",
      phone:place.internationalPhoneNumber || place.nationalPhoneNumber || "",
      officialWebsite:place.websiteUri || place.googleMapsUri || "",
      website:place.websiteUri || place.googleMapsUri || "",
      sourceUrl:place.websiteUri || place.googleMapsUri || "",
      sourceName:"Google Places API",
      email:"",
      artistsOrDjs:[],
      promoters:[],
      promotionGroup:"",
      socialMediaHandles:{instagram:"", x:"", tiktok:"", facebook:"", floqrHandle:""},
      hoursStructured: hoursStructured || null,
      hours: hoursStructured ? venueDatapoints.hoursBlurbFromStructured(hoursStructured) : "",
      timeZone: venueDatapoints.guessTimeZone(job.country || ""),
      placesRating: place.rating || null,
      placesUserRatingCount: place.userRatingCount || null,
      businessStatus: place.businessStatus || "",
      sourceConfirmations:{googlePlaces:true, ticketmaster:"later", publicPage:false, eventbrite:false},
      categories:[job.eventType || place.primaryType || (daytimeJob ? "daytime event" : "nightclub"), ...(place.types || []).slice(0, 8)],
      genres:job.genre ? [job.genre] : (daytimeJob ? ["Community"] : []),
      searchQuery:job.query || "",
      searchLanguage:job.language || "",
      aiSummary: daytimeJob
        ? "Localized daytime event / market candidate from Places. Master Admin import datapoints decide what must be filled before onboard."
        : "Localized venue discovery candidate with Places hours/summary when available. Master Admin import datapoints decide what must be filled before onboard.",
      aiConfidenceScore:0.86,
      aiStarRating:4,
      aiRatingReasons:["Google Places structured record", "Localized market-language query", hoursStructured ? "Opening hours captured" : "Master Admin review required"],
      status:"pendingReview",
      discoveryMode:"master-admin-refined-discovery-crawl",
      extractionMethod:"google-places-text-search",
      legalCompliance: crawlCore.buildLegalCompliance({country: job.country || ""}, "google_places")
    };
    Object.assign(baseRecord, venueDatapoints.enrichVenueRecord(baseRecord, {html: "", text: `${editorial} ${place.formattedAddress || ""}`}));
    const contactBefore = contactFieldSnapshot(baseRecord);
    const enriched = await enrichRecordFromPublicWebsite(baseRecord);
    let venue = stampDiscoveryClassification(await applyOnboardedUpdatePolicy(enriched.venue || baseRecord));
    venue.venuePublicProfileDatapoints = venueDatapoints.VENUE_PUBLIC_PROFILE_DATAPOINTS.map(x => x.key);
    venue.contactLift = {
      before: contactBefore,
      after: contactFieldSnapshot(venue)
    };
    rememberDuplicateCandidate(venue);
    venue.queueDocId = crawlCore.resolveQueueDocId(venue);
    venue.legalCompliance = crawlCore.buildLegalCompliance(
      venue,
      (enriched.childEvents || []).length ? "google_places+html+jsonld_event" : (venue.sourceConfirmations?.publicPage ? "google_places+html" : "google_places")
    );
    out.push(venue);
    for (const child of enriched.childEvents || []) {
      const childNext = await applyOnboardedUpdatePolicy({
        ...child,
        latitude: child.latitude ?? venue.latitude,
        longitude: child.longitude ?? venue.longitude
      });
      childNext.lifecycleStatus = pastEvents.classifyLifecycle(childNext);
      const stampedChild = stampDiscoveryClassification(childNext);
      rememberDuplicateCandidate(stampedChild);
      out.push(stampedChild);
    }
  }
  return out;
}

async function discoverPlacesForCriteria(criteria = {}) {
  if (!(crawlContext.duplicateUniverse || []).length) await beginCrawlContext();
  const apiKey = optionalPlacesKey();
  const jobs = Array.isArray(criteria.structuredPlan?.jobs) ? criteria.structuredPlan.jobs.slice(0, 25) : [];
  if (!apiKey || !jobs.length) return [];
  // Bounded concurrency (3): Places jobs in parallel; HTML stays host-polite via waitForHostBudget.
  const batches = await crawlCore.mapPool(jobs, crawlCore.PLACES_JOB_CONCURRENCY, async job => {
    try {
      return await searchGooglePlaces(job, apiKey);
    } catch (error) {
      console.warn(`Places job skipped (${job.query || "query"}):`, error.message);
      return [];
    }
  });
  return batches.flat();
}

function emailOtpSecret() {
  const value = EMAIL_OTP_PEPPER.value() || process.env.EMAIL_OTP_PEPPER || "";
  if (!value) throw new HttpsError("failed-precondition", "Email OTP is not configured. Set EMAIL_OTP_PEPPER and SENDGRID_API_KEY.");
  return value;
}

function normalizeEmail(value = "") {
  const email = String(value || "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpsError("invalid-argument", "Enter a valid email address.");
  return email;
}

function otpHash(email, code) {
  return crypto.createHmac("sha256", emailOtpSecret()).update(`${email}:${String(code).toUpperCase()}`).digest("hex");
}

function createOtpCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return Array.from(crypto.randomBytes(8), byte => alphabet[byte % alphabet.length]).join("");
}

async function sendEmailOtp(email, code) {
  const key = SENDGRID_API_KEY.value() || process.env.SENDGRID_API_KEY || "";
  if (!key) throw new HttpsError("failed-precondition", "Email delivery is not configured. Set the SENDGRID_API_KEY secret.");
  const delivery = demoEmailOtpDelivery(email);
  const body = `${delivery.bodyPrefix}Your FLOQR sign-in code is ${code}. It expires in 6 minutes. If you did not request this code, ignore this email.`;
  try {
    await sendSystemMail({
      apiKey: key,
      kind: "email-otp",
      source: "requestEmailOtp",
      trigger: "callable",
      to: delivery.deliveredTo,
      subject: delivery.subject,
      textBody: body,
      htmlBody: `<p>${body.replace(/</g, "&lt;").replace(/\n/g, "<br/>")}</p>`,
      redactBody: true,
      extra: delivery.redirected ? {demoIntendedEmail: delivery.intendedEmail} : undefined
    });
  } catch (err) {
    throw new HttpsError("internal", `Email provider returned ${err?.status || "error"}${err?.message ? `: ${String(err.message).slice(0, 180)}` : ""}.`);
  }
  return delivery;
}

async function assertMasterAdmin(request) {
  if (!request.auth) throw new HttpsError("unauthenticated", "Master Admin sign-in is required.");
  if (isServerAdminAuth(request.auth)) return;
  throw new HttpsError("permission-denied", "Master Admin access is required.");
}

function scheduleLocalParts(date, timeZone) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone:timeZone || "UTC", year:"numeric", month:"2-digit", day:"2-digit", hour:"2-digit", minute:"2-digit", hourCycle:"h23"
  }).formatToParts(date).reduce((out, part) => ({...out, [part.type]:part.value}), {});
  return {date:`${parts.year}-${parts.month}-${parts.day}`, time:`${parts.hour}:${parts.minute}`};
}

function scheduleIsDue(schedule = {}, now = new Date()) {
  const local = scheduleLocalParts(now, schedule.timeZone || "UTC");
  const hours = Array.isArray(schedule.scheduleHours) && schedule.scheduleHours.length
    ? schedule.scheduleHours
    : [schedule.primaryTime || "02:00"];
  const due = hours.some(value => {
    const target = String(value || "").slice(0, 5);
    const [h, m] = target.split(":").map(Number);
    const [nh, nm] = local.time.split(":").map(Number);
    return Number.isFinite(h) && Number.isFinite(m) && Math.abs((nh * 60 + nm) - (h * 60 + m)) < 15;
  });
  return {due, local, slot:`${local.date}_${hours.find(value => {
    const [h, m] = String(value).split(":").map(Number);
    const [nh, nm] = local.time.split(":").map(Number);
    return Math.abs((nh * 60 + nm) - (h * 60 + m)) < 15;
  }) || local.time}`};
}

async function runScheduledCrawl(scheduleDoc, now = new Date()) {
  const schedule = {id:scheduleDoc.id, ...scheduleDoc.data()};
  if (schedule.enabled === false) return null;
  const timing = scheduleIsDue(schedule, now);
  if (!timing.due) return null;
  const claimId = `${schedule.id}_${timing.slot}`.replace(/[^a-zA-Z0-9_-]/g, "_");
  const claim = db.collection("aiCrawlRuns").doc(claimId);
  try {
    await claim.create({scheduleId:schedule.id, status:"running", localSlot:timing.slot, timeZone:schedule.timeZone || "UTC", startedAt:admin.firestore.FieldValue.serverTimestamp()});
  } catch (error) {
    return null;
  }
  try {
    crawlContext.correlationId = claimId;
    await writeCrawlLog({action: "run_start", message: `Scheduled crawl ${claimId}`, details: {slot: timing.slot}, runId: claimId});
    const records = await crawlPublicEventSources(schedule.criteria || schedule);
    for (const record of records) await writeDiscoveryQueueItem(await classifyDiscoveryRecord(record));
    const mail = await emailAutoPublishedDigest({runId: claimId, trigger: "scheduled-crawl"});
    await claim.set({
      status:"completed",
      resultCount:records.length,
      autoPublishedCount: (crawlContext.autoPublished || []).length,
      ignoredPastCount: crawlContext.ignoredPast || 0,
      completedAt:admin.firestore.FieldValue.serverTimestamp()
    }, {merge:true});
    await writeCrawlLog({
      action: "run_complete",
      message: `Scheduled crawl wrote ${records.length} candidate(s)`,
      details: {resultCount: records.length, autoPublished: (crawlContext.autoPublished || []).length, ignoredPast: crawlContext.ignoredPast || 0, mail},
      runId: claimId
    });
    return records.length;
  } catch (error) {
    await writeCrawlLog({action: "run_failed", level: "error", message: String(error.message || error), runId: claimId});
    await claim.set({status:"failed", error:String(error.message || error).slice(0, 1000), completedAt:admin.firestore.FieldValue.serverTimestamp()}, {merge:true});
    throw error;
  }
}

async function classifyDiscoveryRecord(record) {
  const classified = stampDiscoveryClassification({
    ...record,
    aiSummary:record.aiSummary || record.proposedDescription || "",
    aiConfidenceScore:record.aiConfidenceScore || 0.76,
    aiStarRating:record.aiStarRating || 3,
    aiRatingReasons:record.aiRatingReasons || ["Extracted from configured public source URL"],
    updatedAt:admin.firestore.FieldValue.serverTimestamp()
  });
  return classified;
}

/**
 * Where an auto-published record lands, so it never duplicates a live doc:
 * - venue: an existing clubLocations doc with the same placesId keeps its id.
 * - event: locationId = the live club (by placesId / onboarded listing). An event whose
 *   club is not live stays in review, because the club page and club website feed only
 *   show events by locationId. An existing live event (same club, title, start ±26 h)
 *   keeps its id.
 */
async function resolveLiveLink(item = {}) {
  const kind = item.entityKind || (crawlCore.isTimedEventRecord(item) ? "event" : "venue");
  const placesId = String(item.parentPlacesId || item.placesId || "").replace(/^places\//i, "");
  const liveClubs = (crawlContext.duplicateUniverse || []).filter(row => row.collection === "clubLocations");
  let venueId = "";
  if (item.onboardedListingId) venueId = String(item.onboardedListingId);
  if (!venueId && placesId) {
    const hit = liveClubs.find(row => String(row.placesId || "").replace(/^places\//i, "") === placesId);
    if (hit) venueId = hit.id;
    if (!venueId) {
      try {
        const snap = await db.collection("clubLocations").where("placesId", "==", placesId).limit(1).get();
        if (!snap.empty) venueId = snap.docs[0].id;
      } catch (error) {
        console.warn("Live club lookup skipped:", error.message);
      }
    }
  }
  if (kind !== "event") return {venueId};
  if (!venueId) return {blocked: "Club is not live yet: publish the club first so this event shows on its page"};
  let eventId = "";
  try {
    const snap = await db.collection("events").where("locationId", "==", venueId).limit(300).get();
    const same = snap.docs.find(doc => {
      const data = doc.data() || {};
      return String(data.status || "active") !== "deleted" && isSameEvent(
        {...item, parentPlacesId: venueId},
        {proposedTitle: data.eventName || data.title, eventStartIso: data.eventStartIso, eventDate: data.eventDate, ticketUrl: data.ticketUrl, locationId: venueId}
      );
    });
    if (same) eventId = same.id;
  } catch (error) {
    console.warn("Live event de-dup lookup skipped:", error.message);
  }
  return {locationId: venueId, eventId};
}

async function maybeAutoPublishRecord(record = {}, queueDocId = "") {
  const decision = autoApprove.processCrawledItem(record);
  const patch = {
    autoApproveDecision: {
      route: decision.route,
      confidence: decision.confidence,
      completenessSum: decision.completenessSum,
      sourceMultiplier: decision.sourceMultiplier,
      failures: decision.failures,
      reason: decision.reason,
      threshold: decision.threshold,
      decidedAtIso: new Date().toISOString()
    },
    publishConfidence: decision.confidence,
    aiConfidenceScore: decision.confidence
  };
  if (decision.route !== "AUTO_PUBLISH") {
    await db.collection("aiDiscoveryQueue").doc(queueDocId).set(patch, {merge: true});
    await writeCrawlLog({
      action: "auto_publish_denied",
      level: "info",
      message: `Queued for review: ${record.proposedTitle || queueDocId}`,
      details: {
        queueDocId,
        crawlType: record.proposedType || "",
        failures: decision.failures || [],
        reason: decision.reason
      }
    });
    return {autoPublished: false, decision};
  }
  // Past dated events never auto-publish to LIVE upcoming rails.
  if (pastEvents.classifyLifecycle(decision.sanitized) === "past") {
    await db.collection("aiDiscoveryQueue").doc(queueDocId).set({
      ...patch,
      status: "pendingReview",
      lifecycleStatus: "past",
      autoApproveDecision: {
        ...patch.autoApproveDecision,
        route: "ADMIN_QUEUE",
        reason: "Future-dated gate failed: event is already past"
      }
    }, {merge: true});
    return {autoPublished: false, decision: {...decision, route: "ADMIN_QUEUE"}};
  }
  const link = await resolveLiveLink(decision.sanitized || record);
  if (link.blocked) {
    await db.collection("aiDiscoveryQueue").doc(queueDocId).set({
      ...patch,
      status: "pendingReview",
      autoApproveDecision: {
        ...patch.autoApproveDecision,
        route: "ADMIN_QUEUE",
        reason: link.blocked
      }
    }, {merge: true});
    await writeCrawlLog({
      action: "auto_publish_denied",
      level: "info",
      message: `Queued for review: ${record.proposedTitle || queueDocId}`,
      details: {queueDocId, reason: link.blocked}
    });
    return {autoPublished: false, decision: {...decision, route: "ADMIN_QUEUE"}};
  }
  const live = autoApprove.livePayloadFromDecision(decision, link);
  const liveRef = db.collection(live.collection).doc(live.id);
  const liveSnap = await liveRef.get();
  // A club that is already live keeps its owner, status and every filled field.
  const livePayload = live.collection === "clubLocations" && liveSnap.exists
    ? autoApprove.protectLiveClub(live.payload, liveSnap.data() || {})
    : live.payload;
  await liveRef.set({
    ...livePayload,
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    ...(liveSnap.exists ? {} : {createdAt: admin.firestore.FieldValue.serverTimestamp()})
  }, {merge: true});
  await db.collection("aiDiscoveryQueue").doc(queueDocId).set({
    ...decision.sanitized,
    ...patch,
    status: "approved",
    crawlResultStatus: "auto-approved",
    approvedCollection: live.collection,
    approvedRecordId: live.id,
    autoApproved: true,
    reviewedByUid: "system:auto-approve",
    reviewedAt: admin.firestore.FieldValue.serverTimestamp(),
    updatedAt: admin.firestore.FieldValue.serverTimestamp()
  }, {merge: true});
  const published = {
    title: live.payload.locationName || live.payload.eventName || live.id,
    collection: live.collection,
    id: live.id,
    crawlType: record.proposedType || "",
    city: live.payload.city || "",
    country: live.payload.country || ""
  };
  crawlContext.autoPublished = crawlContext.autoPublished || [];
  crawlContext.autoPublished.push(published);
  await writeCrawlLog({
    action: "auto_publish",
    level: "info",
    message: `Auto-published ${published.title} to ${live.collection}/${live.id}`,
    details: published
  });
  return {autoPublished: true, decision, live};
}

/**
 * Same venue + same normalized title + starts within 26 h = the same event.
 * Catches re-crawls whose start moved (e.g. the s3.5.047 time-zone fix re-reads
 * "23:00" as venue-local instead of UTC) so they update the existing queue doc.
 */
function sameEventKey(row = {}) {
  return {
    venue: String(row.parentPlacesId || row.placesId || row.onboardedListingId || row.locationId || "").replace(/^places\//i, ""),
    title: crawlCore.normalizedKey(row.proposedTitle || row.eventName || ""),
    start: Date.parse(row.eventStartIso || "")
  };
}

function isSameEvent(a = {}, b = {}) {
  const left = sameEventKey(a);
  const right = sameEventKey(b);
  if (!left.venue || left.venue !== right.venue || !left.title || left.title !== right.title) return false;
  if (!Number.isFinite(left.start) || !Number.isFinite(right.start)) return false;
  // Two nights of one tour at the same venue are two events.
  if (crawlCore.differentShows(a, b)) return false;
  return Math.abs(left.start - right.start) <= 26 * 3600 * 1000;
}

async function findExistingQueueEvent(record = {}) {
  const {venue} = sameEventKey(record);
  if (!venue) return null;
  const pool = (crawlContext.duplicateUniverse || []).filter(row => row.collection === "aiDiscoveryQueue");
  const hit = pool.find(row => isSameEvent(record, row));
  if (hit) return hit.id;
  try {
    const snap = await db.collection("aiDiscoveryQueue").where("parentPlacesId", "==", venue).limit(200).get();
    const doc = snap.docs.find(d => isSameEvent(record, d.data() || {}));
    return doc ? doc.id : null;
  } catch (error) {
    console.warn("Queue event de-dup lookup skipped:", error.message);
    return null;
  }
}

async function writeDiscoveryQueueItem(record) {
  const collectedAtIso = record.collectedAtIso || new Date().toISOString();
  // Normalization gate: E.164 phones, lower-case emails / handles, venue-local event dates.
  record = normalizeGate.normalizeDiscoveryRecord(record);
  const stamped = pastEvents.stampCrawlerDateSource({
    ...record,
    collectedAtIso,
    collectedAtLabel: record.collectedAtLabel || collectedAtIso
  }, record.crawlerDateSource || (record.eventStartIso ? "schema.org/crawl" : "places-or-undated"));
  if (crawlContext.pastEventPolicy?.ignoreOnCrawl !== 0
    && pastEvents.classifyLifecycle(stamped) === "past") {
    crawlContext.ignoredPast = (crawlContext.ignoredPast || 0) + 1;
    await writeCrawlLog({
      action: "past_event_ignored",
      level: "info",
      message: `Ignored past event ${stamped.proposedTitle || stamped.eventStartIso || "untitled"}`,
      details: {
        eventStartIso: stamped.eventStartIso || stamped.proposedDate || "",
        city: stamped.city || "",
        crawlType: stamped.proposedType || ""
      }
    });
    return "";
  }
  let docId = crawlCore.resolveQueueDocId(stamped);
  let ref = db.collection("aiDiscoveryQueue").doc(docId);
  let existingSnap = await ref.get();
  if (!existingSnap.exists && stamped.entityKind === "event") {
    const sameId = await findExistingQueueEvent(stamped);
    if (sameId && sameId !== docId) {
      docId = sameId;
      ref = db.collection("aiDiscoveryQueue").doc(docId);
      existingSnap = await ref.get();
    }
  }
  const incoming = {
    ...stamped,
    queueDocId: docId,
    placesId: String(stamped.placesId || "").replace(/^places\//i, ""),
    status: stamped.status || "pendingReview",
    collectedAtIso,
    collectedAtLabel: stamped.collectedAtLabel || collectedAtIso,
    collectedAt: admin.firestore.FieldValue.serverTimestamp(),
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    lastCrawledAtIso: new Date().toISOString()
  };
  if (!existingSnap.exists) {
    incoming.createdAt = admin.firestore.FieldValue.serverTimestamp();
    await ref.set(incoming);
  } else {
    const merged = crawlCore.mergeQueuePolicy(existingSnap.data() || {}, incoming);
    // Never recreate createdAt; keep first-seen identity.
    delete merged.createdAt;
    await ref.set(merged, {merge: true});
    // A person already said no to this record: a better crawl score must not publish it.
    if (["rejected", "deleted", "duplicate"].includes(String(merged.status || ""))) return docId;
  }
  if (incoming.status === "duplicate") {
    await writeCrawlLog({
      action: "duplicate_kept_out",
      level: "info",
      message: `Kept out ${incoming.proposedTitle || docId}: it matches a record marked duplicate`,
      details: {queueDocId: docId, duplicateOf: incoming.duplicateOf || null}
    });
    return docId;
  }
  try {
    await maybeAutoPublishRecord(incoming, docId);
  } catch (error) {
    console.warn(`Auto-approve skipped for ${docId}:`, error.message || error);
  }
  return docId;
}

function optionalGeminiSecretValue() {
  try {
    return GEMINI_API_KEY.value() || process.env.GEMINI_API_KEY || "";
  } catch (error) {
    return process.env.GEMINI_API_KEY || "";
  }
}

function geminiSecretValue() {
  const value = optionalGeminiSecretValue();
  if (!value) {
    throw new HttpsError(
      "failed-precondition",
      "Gemini media editing is not configured. Set the GEMINI_API_KEY Firebase Functions secret and redeploy aiEnhanceShoutOutMedia."
    );
  }
  return value;
}

// s3.5.054: plain sentences (keeps punctuation, drops control characters and angle brackets).
// clampText below is for short LED ShoutOut copy and strips commas, quotes and slashes.
function plainText(value = "", max = 400) {
  return String(value == null ? "" : value)
    .replace(/[\u0000-\u001f\u007f<>]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

function clampText(value = "", max = 80) {
  return String(value || "")
    .replace(/[^\p{L}\p{N} @!?.'&:-]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

function preserveProtectedTerms(value = "") {
  let out = String(value || "");
  ["FLOQR", "ShoutOut", "Mingl", "BartR"].forEach(term => {
    out = out.replace(new RegExp(term, "ig"), term);
  });
  return out;
}

function shoutOutDisplayCaps(data = {}) {
  const raw = data.displayCaps && typeof data.displayCaps === "object" ? data.displayCaps : {};
  const mainLimit = Math.max(1, Math.min(Number(data.mainLimit || raw.main || raw.maxMainCharacters || 36), 90));
  const subLimit = Math.max(0, Math.min(Number(data.subLimit ?? raw.sub ?? raw.maxSubCharacters ?? 60), 90));
  const lineCount = Math.max(1, Math.min(Number(raw.lineCount || 1), 4));
  const perLine = Math.max(1, Math.min(Number(raw.perLine || raw.maxCharactersPerLine || mainLimit), 30));
  return {mainLimit, subLimit, lineCount, perLine};
}

function fitShoutOutDisplayText(value = "", data = {}, type = "main") {
  const caps = shoutOutDisplayCaps(data);
  const limit = type === "sub" ? caps.subLimit : caps.mainLimit;
  const cleaned = preserveProtectedTerms(clampText(value, limit + caps.lineCount - 1));
  if (type === "sub" || caps.lineCount <= 1) return cleaned.slice(0, limit);
  const rows = [];
  let row = "";
  cleaned.split(/\s+/).filter(Boolean).forEach(word => {
    const chunks = [];
    for (let i = 0; i < word.length; i += caps.perLine) chunks.push(word.slice(i, i + caps.perLine));
    chunks.forEach(chunk => {
      const next = row ? `${row} ${chunk}` : chunk;
      if (next.length <= caps.perLine) row = next;
      else if (rows.length < caps.lineCount) { rows.push(row); row = chunk; }
    });
  });
  if (row && rows.length < caps.lineCount) rows.push(row);
  return rows.slice(0, caps.lineCount).join("\n");
}

function fallbackShoutOutSuggestion(data = {}) {
  const tone = normalized(data.tone || "party");
  const profile = data.profileSignals && typeof data.profileSignals === "object" ? data.profileSignals : {};
  const interests = Array.isArray(profile.interests) ? profile.interests.slice(0, 3).join(", ") : "";
  const past = Array.isArray(data.pastShoutouts) ? data.pastShoutouts.find(item => item && (item.mainText || item.subText)) : null;
  const options = [
    {tone:"vip", mainText:"VIP ShoutOut IN THE BUILDING", subText:"Luxury energy all night."},
    {tone:"funny", mainText:"BIG ShoutOut TO THE TABLE", subText:"They came to celebrate."},
    {tone:"romantic", mainText:"LOVE IS IN THE ROOM", subText:"A perfect night for two."},
    {tone:"birthday", mainText:"HAPPY BIRTHDAY", subText:"Your ShoutOut moment is live."},
    {tone:"classy", mainText:"TONIGHT IS YOUR NIGHT", subText:"Elegant, bright, unforgettable."},
    {tone:"party", mainText:"THE PARTY STARTS HERE", subText:"Big ShoutOut energy."},
    {tone:"corporate", mainText:"WELCOME TO THE CELEBRATION", subText:"A polished ShoutOut moment."},
    {tone:"graduation", mainText:"CONGRATS GRAD", subText:"The future starts tonight."}
  ];
  const picked = options.find(item => tone.includes(item.tone)) || options[5];
  const contextSub = interests ? `${interests} energy.` : past?.subText || picked.subText;
  return {
    mainText:fitShoutOutDisplayText(data.mainText || past?.mainText || picked.mainText, data, "main"),
    subText:fitShoutOutDisplayText(data.subText || contextSub, data, "sub"),
    tone:picked.tone,
    provider:"curated-fallback",
    providerMode:"curated-fallback",
    safetyStatus:"passed"
  };
}

function fallbackGrammarSuggestion(data = {}) {
  const text = preserveProtectedTerms(String(data.text || "").slice(0, 1200));
  const fixes = [
    {from:/\bgut\b/gi, to:"good", type:"spelling"},
    {from:/\bteh\b/gi, to:"the", type:"spelling"},
    {from:/\byuo\b/gi, to:"you", type:"spelling"},
    {from:/\bi\b/g, to:"I", type:"grammar"}
  ];
  let corrected = text;
  const detectedIssues = [];
  fixes.forEach(rule => {
    const matches = corrected.match(rule.from) || [];
    matches.forEach(match => detectedIssues.push({
      original:match,
      suggestion:rule.to,
      type:rule.type,
      confidence:0.82
    }));
    corrected = corrected.replace(rule.from, rule.to);
  });
  if (/\s{2,}/.test(corrected)) {
    detectedIssues.push({original:"extra spaces", suggestion:"single spaces", type:"grammar", confidence:0.74});
    corrected = corrected.replace(/\s{2,}/g, " ");
  }
  corrected = preserveProtectedTerms(corrected.trim());
  return {
    correctedText:corrected || text,
    detectedIssues,
    explanation:detectedIssues.length ? "Local fallback corrected likely typo or spacing issues." : "No obvious correction found.",
    confidence:detectedIssues.length ? 0.78 : 0.5,
    provider:"local-fallback"
  };
}

function extractJsonObject(text = "") {
  const clean = String(text || "").trim().replace(/^```json\s*/i, "").replace(/^```\s*/i, "").replace(/```$/i, "").trim();
  try { return JSON.parse(clean); } catch (error) {}
  const match = clean.match(/\{[\s\S]*\}/);
  if (!match) return null;
  try { return JSON.parse(match[0]); } catch (error) { return null; }
}

async function callGeminiJson(prompt, schemaHint = "") {
  const apiKey = optionalGeminiSecretValue();
  if (!apiKey) return null;
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(GEMINI_TEXT_MODEL)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const response = await fetch(endpoint, {
    method:"POST",
    headers:{"Content-Type":"application/json"},
    body:JSON.stringify({
      // s3.5.055: Gemini does not know today's date on its own.
      systemInstruction:{parts:[{text:require("./botdee-current-facts-core").clockLine()}]},
      contents:[{role:"user", parts:[{text:prompt}]}],
      generationConfig:{
        responseMimeType:"application/json",
        temperature:0.35
      }
    })
  });
  const bodyText = await response.text();
  let payload = {};
  try { payload = bodyText ? JSON.parse(bodyText) : {}; } catch (error) {}
  if (!response.ok) {
    const message = payload?.error?.message || bodyText || `Gemini returned HTTP ${response.status}`;
    throw new HttpsError("failed-precondition", `${schemaHint || "Gemini JSON"} failed: ${message}`);
  }
  const text = payload?.candidates?.[0]?.content?.parts?.map(part => part.text || "").join("\n") || "";
  return extractJsonObject(text);
}

function locationRankFallback(locations = [], userContext = {}) {
  const hay = value => normalized(Array.isArray(value) ? value.join(" ") : value);
  const city = normalized(userContext.city);
  const country = normalized(userContext.country);
  const prefs = hay([userContext.preferredGenres, userContext.preferredVenueTypes, userContext.preferredCities, userContext.interests]);
  return [...locations].map((item, index) => {
    const data = item.data || item;
    const text = hay([data.locationName, data.brandName, data.city, data.country, data.genres, data.categories, data.type, data.description]);
    let score = Math.max(0, 1000 - index) / 1000;
    if (city && normalized(data.city) === city) score += 80;
    if (country && normalized(data.country) === country) score += 20;
    prefs.split(/\s+/).filter(Boolean).forEach(token => {
      if (token.length > 2 && text.includes(token)) score += 4;
    });
    return {id:String(item.id || data.id || ""), score};
  }).sort((a, b) => b.score - a.score).map(item => item.id).filter(Boolean);
}

function assertOwnedOriginalShoutOutMediaPath(path = "", uid = "") {
  const cleanPath = String(path || "").replace(/^\/+/, "");
  if (!uid || !cleanPath.startsWith(`shoutouts/${uid}/`) || !cleanPath.includes("/original/")) {
    throw new HttpsError("permission-denied", "Gemini media editing can only process the signed-in user's original ShoutOut media.");
  }
  if (cleanPath.includes("..") || cleanPath.includes("//")) {
    throw new HttpsError("invalid-argument", "Invalid media storage path.");
  }
  return cleanPath;
}

function safeEnhancementPrompt(prompt = "", enhancementType = "") {
  const type = String(enhancementType || "").trim();
  if (type === "football-portrait-motion") {
    return [
      "Prepare this portrait for subtle cinematic motion on a public LED stadium display.",
      "Preserve the person's recognizable face and natural identity exactly.",
      "Do not apply color filters, stylized looks, uniforms, logos, text, watermarks, or football branding.",
      "Prefer a clean, high-contrast framing suitable for gentle Ken Burns zoom/parallax playback.",
      "Return a single still image only.",
      `User requested enhancement: ${String(prompt || type).slice(0, 400)}`
    ].join("\n");
  }
  if (type === "baller-face-medallion" || type === "baller-portrait-mask") {
    // Image-edit path is legacy soft-fail only. Prefer baller-portrait-mask (segmentation) —
    // do not regenerate / beautify the patron's face.
    return [
      "Do not redraw or beautify this photo. If you must return an image, crop loosely around the primary person's head and shoulders only.",
      "Preserve identity exactly. No filters, helmets, chips, logos, or card chrome.",
      `User requested enhancement: ${String(prompt || type).slice(0, 400)}`
    ].join("\n");
  }
  const requested = String(prompt || enhancementType || "Improve this ShoutOut media for a nightlife LED display.").slice(0, 600);
  return [
    "Edit only the uploaded ShoutOut media image. Do not add text, logos, watermarks, QR codes, or HTML/CSS/JavaScript.",
    "Keep the result suitable for a public nightlife LED display. Avoid explicit, hateful, violent, illegal, or privacy-invasive content.",
    "Preserve the protected terms FLOQR, ShoutOut, Mingl, and BartR exactly if they appear. Do not translate or alter those terms.",
    "Return a polished image edit. Do not change any FLOQR template layout, text placement, media placeholder, animation, or approval format.",
    `User requested enhancement: ${requested}`
  ].join("\n");
}

function contentTypeToExtension(contentType = "") {
  const type = String(contentType || "").toLowerCase();
  if (type.includes("jpeg") || type.includes("jpg")) return "jpg";
  if (type.includes("webp")) return "webp";
  return "png";
}

async function downloadOwnedImage(path, uid) {
  const mediaStoragePath = assertOwnedOriginalShoutOutMediaPath(path, uid);
  const bucket = admin.storage().bucket();
  const file = bucket.file(mediaStoragePath);
  const [exists] = await file.exists();
  if (!exists) throw new HttpsError("not-found", "Original ShoutOut media was not found in Firebase Storage.");
  const [metadata] = await file.getMetadata();
  const contentType = metadata.contentType || "";
  const size = Number(metadata.size || 0);
  if (!contentType.startsWith("image/")) {
    throw new HttpsError("invalid-argument", "Gemini media editing currently supports image uploads. Video uploads still use FLOQR's first-7-second trim path.");
  }
  if (size > MAX_GEMINI_IMAGE_BYTES) {
    throw new HttpsError("invalid-argument", "Image is larger than FLOQR's 8 MB Gemini editing limit.");
  }
  const [buffer] = await file.download();
  return {bucket, buffer, contentType, mediaStoragePath};
}

async function callGeminiImageEdit({buffer, contentType, prompt}) {
  const apiKey = geminiSecretValue();
  const endpoint = "https://generativelanguage.googleapis.com/v1beta/interactions";
  const response = await fetch(endpoint, {
    method:"POST",
    headers:{
      "Content-Type":"application/json",
      "x-goog-api-key":apiKey
    },
    body:JSON.stringify({
      model:GEMINI_IMAGE_EDIT_MODEL,
      // s3.5.054: no buffer = generate from text only (FLOQR Studio backgrounds).
      input:buffer ? [
        {type:"text", text:prompt},
        {type:"image", mime_type:contentType, data:buffer.toString("base64")}
      ] : [{type:"text", text:prompt}]
    })
  });
  const bodyText = await response.text();
  let payload = {};
  try { payload = bodyText ? JSON.parse(bodyText) : {}; } catch (error) {}
  if (!response.ok) {
    const message = payload?.error?.message || bodyText || `Gemini returned HTTP ${response.status}`;
    throw new HttpsError("failed-precondition", `Gemini image edit failed: ${message}`);
  }
  const candidateParts = payload?.candidates?.flatMap(candidate => candidate?.content?.parts || []) || [];
  const outputParts = Array.isArray(payload?.output) ? payload.output : [];
  const parts = [...candidateParts, ...outputParts];
  const imagePart = parts.find(part => part.inlineData?.data || part.inline_data?.data || part.output_image?.data || part.outputImage?.data)
    || payload?.output_image
    || payload?.outputImage;
  if (!imagePart) {
    const text = parts.map(part => part.text || part.output_text || part.outputText).filter(Boolean).join(" ").slice(0, 500);
    throw new HttpsError("failed-precondition", text || "Gemini did not return an edited image.");
  }
  const inlineData = imagePart.inlineData || imagePart.inline_data || imagePart.output_image || imagePart.outputImage || imagePart;
  return {
    data:Buffer.from(inlineData.data, "base64"),
    contentType:inlineData.mimeType || inlineData.mime_type || "image/png",
    textNotes:parts.map(part => part.text || part.output_text || part.outputText).filter(Boolean).join(" ").slice(0, 800)
  };
}

function enhancedPathForOriginal(mediaStoragePath = "", referenceNumber = "", contentType = "image/png") {
  const parts = String(mediaStoragePath).split("/");
  const uid = parts[1] || "unknown";
  const reference = String(referenceNumber || parts[2] || Date.now()).replace(/[^a-zA-Z0-9._-]/g, "_");
  const originalName = (parts[parts.length - 1] || "shoutout-media").replace(/\.[a-z0-9]+$/i, "");
  const safeBase = originalName.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 80) || "shoutout-media";
  return `shoutouts/${uid}/${reference}/enhanced/gemini-${Date.now()}-${safeBase}.${contentTypeToExtension(contentType)}`;
}

async function uploadEnhancedGeminiImage({bucket, outputPath, buffer, contentType}) {
  const token = crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  await bucket.file(outputPath).save(buffer, {
    resumable:false,
    contentType,
    metadata:{
      metadata:{
        firebaseStorageDownloadTokens:token,
        floqrGeneratedBy:"gemini-media-editing"
      }
    }
  });
  return `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodeURIComponent(outputPath)}?alt=media&token=${encodeURIComponent(token)}`;
}

const SCHEDULED_CRAWL_TIMEOUT_SECONDS = 540;
// s3.7.007: a hand-started crawl was cut off at 240 s (23 Dec 2026) and a scheduled one at 512 MiB (28 Dec 2026).
const MANUAL_CRAWL_TIMEOUT_SECONDS = 900;
const CRAWL_MEMORY = "1GiB";
exports.scheduledAiDiscoveryCrawl = onSchedule({schedule:"every 15 minutes", timeZone:"UTC", region:"us-central1", secrets:[GOOGLE_PLACES_API_KEY, SENDGRID_API_KEY, GEMINI_API_KEY], timeoutSeconds: SCHEDULED_CRAWL_TIMEOUT_SECONDS, memory: CRAWL_MEMORY}, async () => {
  startGeminiBudget(SCHEDULED_CRAWL_TIMEOUT_SECONDS);
  const schedules = await db.collection("aiCrawlerSchedules").where("enabled", "==", true).get();
  for (const schedule of schedules.docs) await runScheduledCrawl(schedule);
  return null;
});

/** Daily: mark past dated events, retire, then remove from FLOQR after the publishing-rule window. */
exports.scheduledRetirePastCrawledEvents = onSchedule({
  schedule: "every 24 hours",
  timeZone: "UTC",
  region: "us-central1",
  timeoutSeconds: 540,
  memory: "512MiB"
}, async () => {
  await beginCrawlContext();
  const policy = crawlContext.pastEventPolicy || gatesCore.DEFAULT_PAST_EVENT_POLICY;
  // Walks every events / aiDiscoveryQueue doc (paged), not just the first 400 by id.
  const hideFromSearch = ids => pastEvents.hideRemovedFromSearchIndex(db, ids);
  await pastEvents.markPastInCollection(db, "events");
  await pastEvents.markPastInCollection(db, "aiDiscoveryQueue");
  const retired = await pastEvents.retirePastCrawledEvents(db, {
    mode: "retire",
    olderThanHours: Math.max(0, Number(policy.retireAfterDays || 0)) * 24,
    onRemoved: hideFromSearch
  });
  const removed = await pastEvents.retirePastCrawledEvents(db, {
    mode: "remove",
    olderThanHours: Math.max(0, Number(policy.removeAfterDays || 14)) * 24,
    onRemoved: hideFromSearch
  });
  await writeCrawlLog({
    action: "past_event_cleaned",
    message: `Past events retired ${retired.retired || 0}, removed ${removed.removed || 0}`,
    details: {retired, removed, policy}
  });
  return {retired, removed};
});

/**
 * Master Admin callable:
 *  data.mode = "retire" | "remove"
 *  data.olderThanHours = number (0 = anything already past)
 */
exports.retirePastCrawledEvents = onCall({region: "us-central1", timeoutSeconds: 300}, async request => {
  await assertMasterAdmin(request);
  const mode = String(request.data?.mode || "retire") === "remove" ? "remove" : "retire";
  const olderThanHours = Math.max(0, Number(request.data?.olderThanHours || 0));
  const summary = await pastEvents.retirePastCrawledEvents(db, {
    mode,
    olderThanHours,
    limit: Math.max(1, Math.min(5000, Number(request.data?.limit || 2000))),
    onRemoved: ids => pastEvents.hideRemovedFromSearchIndex(db, ids)
  });
  await writeCrawlLog({
    action: "past_event_cleaned",
    message: `Master Admin ${mode} past events`,
    uid: request.auth?.uid || "system",
    email: String(request.auth?.token?.email || ""),
    details: {mode, olderThanHours, ...summary}
  });
  return {ok: true, ...summary};
});

/** Preview auto-approve decision without writing (Master Admin debug). */
exports.previewDiscoveryAutoApprove = onCall({region: "us-central1"}, async request => {
  await assertMasterAdmin(request);
  const record = request.data?.record || {};
  return autoApprove.processCrawledItem(record);
});

exports.runFloqrDiscoveryCrawl = onCall({
  region:"us-central1",
  secrets:[GOOGLE_PLACES_API_KEY, SENDGRID_API_KEY, GEMINI_API_KEY],
  timeoutSeconds:MANUAL_CRAWL_TIMEOUT_SECONDS,
  memory:CRAWL_MEMORY
}, async request => {
  startGeminiBudget(MANUAL_CRAWL_TIMEOUT_SECONDS);
  await assertMasterAdmin(request);
  await beginCrawlContext();
  crawlContext.correlationId = String(request.data?.runId || `manual_${Date.now()}`);
  await writeCrawlLog({
    action: "run_start",
    message: "Manual discovery crawl started",
    uid: request.auth?.uid || "system",
    email: String(request.auth?.token?.email || ""),
    runId: crawlContext.correlationId
  });
  const criteria = request.data?.criteria || {};
  const structuredPlan = request.data?.structuredPlan || criteria.structuredPlan || {};
  const runId = String(request.data?.runId || "");
  const records = await discoverPlacesForCriteria({...criteria, structuredPlan});
  let created = 0;
  const liftRows = [];
  for (const record of records) {
    if (record.contactLift) liftRows.push(record.contactLift);
    const classified = await classifyDiscoveryRecord({
      ...record,
      crawlRunId: runId,
      criteriaSnapshot: criteria,
      discoveryMode: record.discoveryMode || "master-admin-refined-discovery-crawl"
    });
    // Strip ephemeral lift object before write (kept only in response stats).
    delete classified.contactLift;
    await writeDiscoveryQueueItem(classified);
    rememberDuplicateCandidate({...classified, collection: "aiDiscoveryQueue"});
    created += 1;
  }
  const contactStats = summarizeContactLift(liftRows);
  const mail = await emailAutoPublishedDigest({runId: crawlContext.correlationId, trigger: "manual-crawl"});
  await writeCrawlLog({
    action: "run_complete",
    message: `Manual crawl wrote ${created} candidate(s)`,
    details: {created, autoPublished: (crawlContext.autoPublished || []).length, ignoredPast: crawlContext.ignoredPast || 0, mail},
    uid: request.auth?.uid || "system",
    email: String(request.auth?.token?.email || ""),
    runId: crawlContext.correlationId
  });
  return {
    created,
    placesConfigured: !!optionalPlacesKey(),
    ticketmaster: "later",
    autoPublishedCount: (crawlContext.autoPublished || []).length,
    ignoredPastCount: crawlContext.ignoredPast || 0,
    contactStats,
    message: created
      ? `Discovery crawl wrote ${created} Google Places candidate(s). Contact-complete ${contactStats.contactCompleteBeforePct}% → ${contactStats.contactCompleteAfterPct}% after website enrich.`
      : (optionalPlacesKey()
        ? "No Places matches for this refined search. Broaden city/genre/type or add a public page extraction."
        : "GOOGLE_PLACES_API_KEY is not configured. Set the Firebase secret to run live discovery crawls.")
  };
});

/**
 * Instant crawl: use saved schedule (or request criteria), short job cap, run now.
 * Does not wait for the 15-minute schedule slot window.
 */
exports.runInstantDiscoveryCrawl = onCall({
  region: "us-central1",
  secrets: [GOOGLE_PLACES_API_KEY, SENDGRID_API_KEY, GEMINI_API_KEY],
  timeoutSeconds: MANUAL_CRAWL_TIMEOUT_SECONDS,
  memory: CRAWL_MEMORY
}, async request => {
  startGeminiBudget(MANUAL_CRAWL_TIMEOUT_SECONDS);
  await assertMasterAdmin(request);
  const jobLimit = Math.max(1, Math.min(12, Number(request.data?.jobLimit || 8)));
  const scheduleSnap = await db.collection("aiCrawlerSchedules").doc("default").get();
  const schedule = scheduleSnap.exists ? (scheduleSnap.data() || {}) : {};
  const criteria = {
    ...(schedule.criteria || {}),
    ...(request.data?.criteria || {})
  };
  let structuredPlan = request.data?.structuredPlan || criteria.structuredPlan || schedule.criteria?.structuredPlan || {};
  const jobs = Array.isArray(structuredPlan.jobs) ? structuredPlan.jobs.slice(0, jobLimit) : [];
  structuredPlan = {...structuredPlan, jobs, jobCount: jobs.length};
  criteria.structuredPlan = structuredPlan;

  await beginCrawlContext();
  const runRef = db.collection("aiCrawlRuns").doc();
  await runRef.set({
    trigger: "instant",
    mode: "instant-discovery-crawl",
    status: "running",
    criteria,
    structuredPlan,
    jobLimit,
    requestedByUid: request.auth?.uid || "",
    requestedByEmail: String(request.auth?.token?.email || ""),
    startedAt: admin.firestore.FieldValue.serverTimestamp()
  });
  crawlContext.correlationId = runRef.id;
  await writeCrawlLog({
    action: "run_start",
    message: "Instant crawl started",
    uid: request.auth?.uid || "system",
    email: String(request.auth?.token?.email || ""),
    runId: runRef.id
  });

  try {
    const records = await discoverPlacesForCriteria(criteria);
    let created = 0;
    const liftRows = [];
    const examples = [];
    for (const record of records) {
      if (record.contactLift) {
        liftRows.push(record.contactLift);
        if (examples.length < 8) {
          examples.push({
            title: record.proposedTitle || record.proposedLocationName || "",
            site: record.officialWebsite || record.website || "",
            before: record.contactLift.before,
            after: record.contactLift.after
          });
        }
      }
      const classified = await classifyDiscoveryRecord({
        ...record,
        crawlRunId: runRef.id,
        criteriaSnapshot: criteria,
        discoveryMode: "instant-discovery-crawl",
        extractionMethod: `${record.extractionMethod || "google-places-text-search"}+instant`
      });
      delete classified.contactLift;
      await writeDiscoveryQueueItem(classified);
      rememberDuplicateCandidate({...classified, collection: "aiDiscoveryQueue"});
      created += 1;
    }
    const contactStats = summarizeContactLift(liftRows);
    const message = created
      ? `Instant crawl wrote ${created} candidate(s) from ${jobs.length} job(s). Contact-complete ${contactStats.contactCompleteBeforePct}% → ${contactStats.contactCompleteAfterPct}% (+${contactStats.liftPctPoints} pp).`
      : (optionalPlacesKey()
        ? `Instant crawl found no Places matches for ${jobs.length} job(s). Broaden the saved schedule.`
        : "GOOGLE_PLACES_API_KEY is not configured.");
    const mail = await emailAutoPublishedDigest({runId: runRef.id, trigger: "instant-crawl"});
    await runRef.set({
      status: "completed",
      createdRecordCount: created,
      resultCount: created,
      jobLimit,
      jobsAttempted: jobs.length,
      contactStats,
      autoPublishedCount: (crawlContext.autoPublished || []).length,
      ignoredPastCount: crawlContext.ignoredPast || 0,
      placesConfigured: !!optionalPlacesKey(),
      completedAt: admin.firestore.FieldValue.serverTimestamp(),
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      note: message
    }, {merge: true});
    await writeCrawlLog({
      action: "run_complete",
      message,
      details: {created, autoPublished: (crawlContext.autoPublished || []).length, ignoredPast: crawlContext.ignoredPast || 0, mail},
      uid: request.auth?.uid || "system",
      email: String(request.auth?.token?.email || ""),
      runId: runRef.id
    });
    return {
      created,
      runId: runRef.id,
      jobsAttempted: jobs.length,
      jobLimit,
      placesConfigured: !!optionalPlacesKey(),
      contactStats,
      examples,
      baselines: {
        previousEngineContactCompletePct: 0,
        enrichV1ContactCompletePct: 37.8,
        note: "Baselines from incomplete-queue contact enrich benchmark (n=45) before aggregator/WhatsApp pass."
      },
      message
    };
  } catch (error) {
    await writeCrawlLog({
      action: "run_failed",
      level: "error",
      message: String(error?.message || error),
      uid: request.auth?.uid || "system",
      email: String(request.auth?.token?.email || ""),
      runId: runRef.id
    });
    await runRef.set({
      status: "failed",
      error: String(error?.message || error).slice(0, 1000),
      completedAt: admin.firestore.FieldValue.serverTimestamp(),
      updatedAt: admin.firestore.FieldValue.serverTimestamp()
    }, {merge: true});
    throw new HttpsError("internal", `Instant crawl failed: ${error?.message || error}`);
  }
});

exports.requestEmailOtp = onCall({region:"us-central1", secrets:[SENDGRID_API_KEY, EMAIL_OTP_PEPPER]}, async request => {
  const email = normalizeEmail(request.data?.email);
  if (looksLikeBrokenDemoEmail(email)) {
    throw new HttpsError("invalid-argument", brokenDemoEmailMessage(email));
  }
  const challengeId = demoSignin.emailOtpChallengeId(email);
  const ref = db.collection("emailOtpChallenges").doc(challengeId);
  const previous = await ref.get();
  const previousData = previous.exists ? previous.data() || {} : {};
  if (demoSignin.adminIssuedChallengeActive(previousData)) {
    throw new HttpsError("failed-precondition", "A Master Admin sign-in code is active for this demo account. Press \"I already have a code\" and enter it.");
  }
  const lastRequestedMs = previousData.requestedAt?.toMillis?.() || 0;
  if (Date.now() - lastRequestedMs < 60000) throw new HttpsError("resource-exhausted", "Wait one minute before requesting another code.");
  const code = createOtpCode();
  await ref.set(demoSignin.emailOtpChallengeRecord({
    email,
    codeHash:otpHash(email, code),
    requestedAt:admin.firestore.FieldValue.serverTimestamp(),
    expiresAt:admin.firestore.Timestamp.fromMillis(Date.now() + demoSignin.EMAIL_OTP_TTL_MS)
  }));
  const delivery = await sendEmailOtp(email, code);
  return {
    challengeId,
    expiresInSeconds:360,
    delivery:"email",
    intendedEmail: delivery.intendedEmail,
    deliveredTo: delivery.deliveredTo,
    redirected: delivery.redirected
  };
});

exports.verifyEmailOtp = onCall({region:"us-central1", secrets:[EMAIL_OTP_PEPPER]}, async request => {
  const email = normalizeEmail(request.data?.email);
  const challengeId = String(request.data?.challengeId || "");
  const code = String(request.data?.code || "").trim().toUpperCase();
  if (!challengeId || !/^[A-Z2-9]{8}$/.test(code)) throw new HttpsError("invalid-argument", "Enter the 8-character email code.");
  const ref = db.collection("emailOtpChallenges").doc(challengeId);
  const providedHash = otpHash(email, code);
  const verdict = await db.runTransaction(async transaction => {
    const snap = await transaction.get(ref);
    if (!snap.exists) return {outcome:"missing"};
    const data = snap.data() || {};
    if (data.email !== email) return {outcome:"consumed"};
    const result = evaluateOtpAttempt({
      storedHash:data.codeHash,
      providedHash,
      attempts:data.attempts,
      maxAttempts:5,
      expiresAtMs:data.expiresAt?.toMillis?.() || 0,
      nowMs:Date.now(),
      consumed:data.used === true,
      locked:data.locked === true
    });
    if (result.outcome === "wrong") {
      transaction.update(ref, result.lock ? {attempts:result.nextAttempts, locked:true} : {attempts:result.nextAttempts});
    } else if (result.outcome === "ok") {
      transaction.update(ref, {used:true, verifiedAt:admin.firestore.FieldValue.serverTimestamp()});
    }
    return result;
  });
  const outcome = verdict?.outcome || "missing";
  if (outcome === "missing") throw new HttpsError("not-found", "The sign-in code was not found. Request a new code.");
  if (outcome === "consumed") throw new HttpsError("permission-denied", "This code cannot be used.");
  if (outcome === "expired") throw new HttpsError("deadline-exceeded", "This code expired. Request a new code.");
  if (outcome === "locked" || verdict.lock) throw new HttpsError("resource-exhausted", "Too many attempts. Request a new code.");
  if (outcome !== "ok") throw new HttpsError("permission-denied", "The email code is incorrect.");
  let user;
  try { user = await admin.auth().getUserByEmail(email); }
  catch (error) {
    if (error.code !== "auth/user-not-found") throw error;
    user = await admin.auth().createUser({email, emailVerified:true});
  }
  if (!user.emailVerified) await admin.auth().updateUser(user.uid, {emailVerified:true});
  return {customToken:await admin.auth().createCustomToken(user.uid, {emailOtp:true}), expiresInSeconds:300};
});

/* Demo sign-in code: Master Admin + SOS2FA issue a one-time email OTP for a floqr-demo.com account
   without SendGrid. Design notes: .cursor/rules/design-notes-demo-signin.mdc */
function demoSigninAuditRecord(request, fields) {
  const headers = request.rawRequest?.headers || {};
  return {
    ...featureAudit.buildAuditRecord({
      ip:String(headers["x-forwarded-for"] || "").split(",")[0].trim() || String(request.rawRequest?.ip || ""),
      userAgent:String(headers["user-agent"] || ""),
      actor:{uid:request.auth?.uid || "", email:request.auth?.token?.email || "", role:fields.role || "masterAdmin"},
      ...fields
    }),
    source:"issueDemoSignInCode"
  };
}

function appendDemoSigninChainedAudit(tx, headRef, headSnap, record) {
  const ref = db.collection(featureAudit.COLLECTIONS.audit).doc();
  const head = headSnap.exists ? headSnap.data() || {} : {};
  const body = {...record, eventId:ref.id, seq:Number(head.seq || 0) + 1, prevHash:head.hash || featureAudit.GENESIS_HASH};
  const hash = featureAudit.chainHash(body.prevHash, body);
  tx.set(ref, {...body, hash, chained:true, createdAt:admin.firestore.FieldValue.serverTimestamp()});
  tx.set(headRef, {hash, seq:body.seq, eventId:ref.id, updatedAtMs:record.createdAtMs});
}

/** Denials stay outside the chain (no head-doc contention from abusive traffic). */
async function writeDemoSigninDenial(request, fields) {
  try {
    const ref = db.collection(featureAudit.COLLECTIONS.audit).doc();
    const record = demoSigninAuditRecord(request, {eventType:"demo.signin_code_denied", outcome:"denied", ...fields});
    await ref.set({...record, eventId:ref.id, chained:false, createdAt:admin.firestore.FieldValue.serverTimestamp()});
  } catch (error) {
    console.error("demo sign-in denial audit failed", error.message);
  }
}

exports.issueDemoSignInCode = onCall({region:"us-central1", secrets:[EMAIL_OTP_PEPPER], timeoutSeconds:30, memory:"256MiB"}, async request => {
  let session;
  try {
    session = await assertSos2faSession(request);
  } catch (error) {
    await writeDemoSigninDenial(request, {role:request.auth ? "unverified" : "anonymous", detail:{message:String(error.message || "").slice(0, 200)}});
    throw error;
  }
  const input = demoSignin.validateDemoSigninRequest(request.data || {});
  if (!input.ok) {
    if (input.code === "demo-only") {
      await writeDemoSigninDenial(request, {
        target:{type:"email", id:featureAudit.maskEmail(input.email)},
        reason:input.reason,
        sessionId:session.sessionId,
        detail:{message:"Not a FLOQR demo account."}
      });
    }
    throw new HttpsError("invalid-argument", input.message);
  }
  const {email, reason} = input;
  const nowMs = Date.now();
  const expiresAtMs = nowMs + demoSignin.DEMO_SIGNIN_TTL_MS;
  const code = createOtpCode();
  const codeHash = otpHash(email, code);
  let accountExists = false;
  try { await admin.auth().getUserByEmail(email); accountExists = true; }
  catch (error) { if (error.code !== "auth/user-not-found") throw error; }
  const challengeRef = db.collection("emailOtpChallenges").doc(demoSignin.emailOtpChallengeId(email));
  const headRef = db.collection(featureAudit.COLLECTIONS.auditHead).doc("current");
  const throttled = await db.runTransaction(async tx => {
    const [previous, headSnap] = await Promise.all([tx.get(challengeRef), tx.get(headRef)]);
    const lastRequestedMs = previous.exists ? previous.data()?.requestedAt?.toMillis?.() || 0 : 0;
    if (Date.now() - lastRequestedMs < demoSignin.DEMO_SIGNIN_REISSUE_MS) return true;
    tx.set(challengeRef, demoSignin.emailOtpChallengeRecord({
      email,
      codeHash,
      requestedAt:admin.firestore.FieldValue.serverTimestamp(),
      expiresAt:admin.firestore.Timestamp.fromMillis(expiresAtMs),
      extra:demoSignin.demoChallengeExtra({actorUid:request.auth.uid, nowMs})
    }));
    appendDemoSigninChainedAudit(tx, headRef, headSnap, demoSigninAuditRecord(request, {
      eventType:"demo.signin_code_issued",
      target:{type:"demoAccount", id:email},
      reason,
      sessionId:session.sessionId,
      after:{expiresAtMs, accountExists, purpose:demoSignin.DEMO_SIGNIN_PURPOSE},
      nowMs
    }));
    return false;
  });
  if (throttled) throw new HttpsError("resource-exhausted", "Wait a few seconds before issuing another code for this account.");
  const mailLogId = `mail_${nowMs.toString(36)}_${crypto.randomBytes(6).toString("hex")}`;
  await db.collection("systemMailLogs").doc(mailLogId).set({
    ...demoSignin.demoSigninMailLogRow({email, actorUid:request.auth.uid, actorEmail:session.email, nowMs, packageVersion:`s${require("./package.json").version}`}),
    createdAt:admin.firestore.FieldValue.serverTimestamp(),
    updatedAt:admin.firestore.FieldValue.serverTimestamp()
  }).catch(error => console.error("demo sign-in mail log failed", error.message));
  return {email, code, expiresAtMs, expiresInSeconds:Math.round(demoSignin.DEMO_SIGNIN_TTL_MS / 1000), accountExists};
});

exports.assignClubAdmin = onCall({region:"us-central1"}, async request => {
  const {email: actorEmail, sessionId} = await assertSos2faSession(request);
  const clubId = String(request.data?.clubId || request.data?.clubLocationId || "").trim();
  const patronUid = String(request.data?.patronUid || "").trim();
  if (!clubId || !patronUid) throw new HttpsError("invalid-argument", "clubId and patronUid are required.");
  const [clubSnap, userSnap] = await Promise.all([db.collection("clubLocations").doc(clubId).get(), db.collection("users").doc(patronUid).get()]);
  if (!clubSnap.exists) throw new HttpsError("not-found", "The selected club was not found.");
  if (!userSnap.exists) throw new HttpsError("failed-precondition", "The club admin must first register as a FLOQR patron.");
  const patron = userSnap.data() || {};
  if (patron.profileCompleted !== true) throw new HttpsError("failed-precondition", "The selected patron must complete patron registration first.");
  const electedServiceRoles = [
    ...(Array.isArray(patron.requestedRoles) ? patron.requestedRoles : []),
    ...(Array.isArray(patron.electedRoles) ? patron.electedRoles : []),
    ...(Array.isArray(patron.approvedRoles) ? patron.approvedRoles : []),
    patron.requestedRole,
    patron.electedRole,
    patron.serviceSubtype,
    patron.publicProfileType,
    patron.roleType,
    patron.role
  ].filter(Boolean).map(value => String(value).toLowerCase());
  // Master Admin may assign Club Admin without prior self-election.
  const email = String(patron.email || "").toLowerCase();
  const assignmentId = `${clubId}_${patronUid}`.replace(/[^a-zA-Z0-9_-]/g, "_");
  const batch = db.batch();
  batch.set(db.collection("clubAdminAssignments").doc(assignmentId), {clubId, patronUid, patronEmail:email, electedServiceRoles, status:"active", assignedByUid:request.auth.uid, assignedAt:admin.firestore.FieldValue.serverTimestamp(), assignedWithoutSelfElection:true}, {merge:true});
  batch.set(db.collection("clubLocations").doc(clubId), {adminUids:admin.firestore.FieldValue.arrayUnion(patronUid), adminEmails:admin.firestore.FieldValue.arrayUnion(email), updatedAt:admin.firestore.FieldValue.serverTimestamp()}, {merge:true});
  batch.set(db.collection("users").doc(patronUid), {roles:admin.firestore.FieldValue.arrayUnion("clubAdmin"), approvedRoles:admin.firestore.FieldValue.arrayUnion("Club Admin"), clubAdminLocationIds:admin.firestore.FieldValue.arrayUnion(clubId), approvedLocations:admin.firestore.FieldValue.arrayUnion(clubId), updatedAt:admin.firestore.FieldValue.serverTimestamp()}, {merge:true});
  batch.set(db.collection("clubEmployeeDesignations").doc(assignmentId), {
    clubLocationId: clubId,
    clubLocationName: clubSnap.data()?.locationName || clubId,
    workerUid: patronUid,
    workerEmail: email,
    workerName: patron.displayName || patron.fullName || email || "Club Admin",
    workerRoles: admin.firestore.FieldValue.arrayUnion("Club Admin"),
    roleElectionType: "Club Admin",
    status: "active",
    assignedByUid: request.auth.uid,
    assignedWithoutSelfElection: true,
    updatedAt: admin.firestore.FieldValue.serverTimestamp()
  }, {merge: true});
  await batch.commit();
  await writeEntityManagementAudit({
    uid: request.auth.uid,
    email: actorEmail,
    action: "assign_club_admin",
    detail: {clubId, patronUid, patronEmail: email, withoutSelfElection: true},
    sessionId
  });
  return {assignmentId, clubId, patronUid, patronEmail:email, status:"active"};
});

// s3.5.053: v2 signature. firebase-functions 6 passes (request, response) to the root
// https.onCall, so the old (data, context) form refused every call with "Sign in required".
// s3.5.054: Gemini answers over the public candidates the caller sends (Ask BOT DEE assistant).
// It may only pick ids from that list; an empty answer makes ai-service.js use local search.
function compactSearchCandidate(item = {}) {
  return {
    // ids are compared, never shown: keep them exactly (Bugbot on #370).
    id:String(item.id == null ? "" : item.id).slice(0, 160),
    type:plainText(item.type, 40),
    title:plainText(item.title, 120),
    city:plainText(item.city, 60),
    country:plainText(item.country, 60),
    date:plainText(item.date, 40),
    tags:Array.isArray(item.tags) ? item.tags.slice(0, 10).map(value => plainText(value, 40)) : [],
    summary:plainText(item.summary, 240)
  };
}

exports.aiSearch = onCall({
  region:"us-central1",
  secrets:[GEMINI_API_KEY],
  timeoutSeconds:45,
  memory:"512MiB"
}, async request => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in required.");
  const query = plainText(request.data?.query, 300);
  const candidates = (Array.isArray(request.data?.candidates) ? request.data.candidates : [])
    .slice(0, 60).map(compactSearchCandidate).filter(item => item.id);
  const empty = {answer:"", results:[], suggestedActions:[], provider:"local-fallback"};
  if (!query || !candidates.length || !optionalGeminiSecretValue()) return empty;
  const prompt = [
    "You are BOT DEE, the nightlife assistant in the FloqR app.",
    "Answer the user's question using ONLY the public FloqR candidates below. Never invent venues, events, dates or prices.",
    "Return only JSON: {\"answer\":\"one or two friendly sentences\",\"rankedIds\":[\"best match first\"]}.",
    "rankedIds: up to 5 ids copied exactly from the candidates that best answer the question; [] if none fit.",
    "If nothing fits, say so plainly in answer.",
    `Question: ${query}`,
    `Candidates JSON: ${JSON.stringify(candidates)}`
  ].join("\n");
  try {
    const json = await callGeminiJson(prompt, "Ask BOT DEE");
    const allowed = new Set(candidates.map(item => item.id));
    const results = (Array.isArray(json?.rankedIds) ? json.rankedIds.map(String) : []).filter(id => allowed.has(id)).slice(0, 5);
    return {answer:plainText(json?.answer, 400), results, suggestedActions:[], provider:"gemini", model:GEMINI_TEXT_MODEL};
  } catch (error) {
    console.warn("Ask BOT DEE Gemini fallback:", error.message);
    return empty;
  }
});

// firebase-functions 6: the root https.onCall is v2 and passes (request), so the old
// (data, context) signature always answered "Sign in required". Master Admin only, because a
// call can spend Gemini tokens.
exports.aiExtractPublicSourceUrl = onCall({
  region: "us-central1",
  secrets: [GEMINI_API_KEY],
  timeoutSeconds: 120,
  memory: "512MiB"
}, async request => {
  await assertMasterAdmin(request);
  const data = request.data || {};
  const sourceUrl = String(data.sourceUrl || "").trim();
  const sourceText = String(data.sourceText || "").slice(0, 50000);
  if (!sourceUrl) throw new HttpsError("invalid-argument", "sourceUrl is required.");
  if (isSearchResultsUrl(sourceUrl)) {
    const record = searchResultsRecord(sourceUrl, sourceText);
    return {
      status:"searchResultsPage",
      sourceUrl,
      record,
      missingDatapoints:record.missingDatapoints || []
    };
  }
  startGeminiBudget(120);
  await beginCrawlContext();
  const html = await fetchPublicSource(sourceUrl);
  let record = extractDiscoveryRecordFromHtml(sourceUrl, html, sourceText);
  const enriched = await enrichRecordFromPublicWebsite({
    ...record,
    officialWebsite: record.officialWebsite || sourceUrl,
    website: record.website || sourceUrl,
    sourceUrl
  }, {forceGemini: data.useGemini !== false});
  record = await applyOnboardedUpdatePolicy(enriched.venue || record);
  record.missingDatapoints = missingDatapoints(record);
  record.crawlResultStatus = record.missingDatapoints.length ? "missing-required-datapoints" : "ready-for-approval";
  record.relatedEvents = (enriched.childEvents || []).map(e => ({
    proposedTitle: e.proposedTitle,
    eventStartIso: e.eventStartIso,
    ticketUrl: e.ticketUrl || "",
    queueDocId: e.queueDocId
  }));
  return {
    status:"extracted",
    sourceUrl,
    record,
    childEvents: enriched.childEvents || [],
    missingDatapoints:record.missingDatapoints || []
  };
});

async function runBallerPortraitMask({uid, email, mediaStoragePath, referenceNumber}) {
  const original = await downloadOwnedImage(mediaStoragePath, uid);
  let segmented;
  try {
    segmented = await portraitMask.callGeminiPersonSegmentation({
      apiKey: geminiSecretValue(),
      buffer: original.buffer,
      contentType: original.contentType
    });
  } catch (error) {
    const message = String(error?.message || error).slice(0, 400);
    await geminiAccessLog.logGeminiApiAccess(db, {
      ok: false,
      uid,
      email,
      operation: "baller-portrait-mask",
      enhancementType: "baller-portrait-mask",
      model: portraitMask.SEGMENTATION_MODEL,
      mediaStoragePath: original.mediaStoragePath,
      referenceNumber,
      failureReason: message,
      errorCode: error?.code || "segmentation_failed",
      message: `Gemini portrait mask failed: ${message}`
    });
    throw new HttpsError(
      "failed-precondition",
      `Portrait background removal failed: ${message}. ${portraitMask.LIMITATION}`
    );
  }
  const maskPath = enhancedPathForOriginal(
    original.mediaStoragePath,
    referenceNumber,
    "image/png"
  ).replace("/enhanced/", "/masks/").replace(/gemini-/, "mask-");
  const maskUrl = await uploadEnhancedGeminiImage({
    bucket: original.bucket,
    outputPath: maskPath,
    buffer: segmented.maskPngBuffer,
    contentType: "image/png"
  });
  await db.collection("aiMediaEdits").add({
    uid,
    sourceType: "shoutoutMedia",
    originalMediaStoragePath: original.mediaStoragePath,
    maskMediaStoragePath: maskPath,
    enhancementType: "baller-portrait-mask",
    provider: "gemini",
    model: segmented.model,
    maskFormat: segmented.maskFormat,
    width: segmented.width,
    height: segmented.height,
    box2d: segmented.box2d || null,
    limitations: segmented.limitations,
    status: "completed",
    createdAt: admin.firestore.FieldValue.serverTimestamp()
  });
  await geminiAccessLog.logGeminiApiAccess(db, {
    ok: true,
    uid,
    email,
    operation: "baller-portrait-mask",
    enhancementType: "baller-portrait-mask",
    model: segmented.model,
    mediaStoragePath: original.mediaStoragePath,
    referenceNumber,
    message: "Gemini portrait mask succeeded",
    details: {
      width: segmented.width,
      height: segmented.height,
      maskFormat: segmented.maskFormat,
      softEdges: !!segmented.softEdges,
      limitations: segmented.limitations || null
    }
  });
  return {
    status: "masked",
    provider: "gemini",
    model: segmented.model,
    originalMediaUrl: original.mediaUrl || "",
    originalMediaStoragePath: original.mediaStoragePath,
    maskMediaUrl: maskUrl,
    maskMediaStoragePath: maskPath,
    width: segmented.width,
    height: segmented.height,
    box2d: segmented.box2d,
    boxPixels: segmented.boxPixels,
    label: segmented.label,
    maskFormat: segmented.maskFormat,
    softEdges: segmented.softEdges,
    limitations: segmented.limitations,
    aiMediaSafetyStatus: "passed",
    aiMediaSafetyNotes: segmented.limitations
  };
}

exports.aiEnhanceShoutOutMedia = onCall({
  region:"us-central1",
  secrets:[GEMINI_API_KEY],
  timeoutSeconds:120,
  memory:"1GiB"
}, async request => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in required.");
  const uid = request.auth.uid;
  const email = String(request.auth.token?.email || "").trim().toLowerCase();
  if (request.data?.mode === "diagnostic") {
    try {
      geminiSecretValue();
      await geminiAccessLog.logGeminiApiAccess(db, {
        ok: true,
        uid,
        email,
        operation: "diagnostic",
        enhancementType: "diagnostic",
        model: GEMINI_IMAGE_EDIT_MODEL,
        message: "Gemini secret configured (diagnostic)"
      });
    } catch (error) {
      await geminiAccessLog.logGeminiApiAccess(db, {
        ok: false,
        uid,
        email,
        operation: "diagnostic",
        enhancementType: "diagnostic",
        failureReason: String(error?.message || error).slice(0, 400),
        errorCode: error?.code || "not_configured",
        message: "Gemini diagnostic failed"
      });
      throw error;
    }
    return {
      status:"configured",
      provider:"gemini",
      model:GEMINI_IMAGE_EDIT_MODEL,
      segmentationModel: portraitMask.SEGMENTATION_MODEL,
      capabilities:[
        "authenticated ShoutOut image editing",
        `baller-portrait-mask segmentation (${portraitMask.SEGMENTATION_MODEL})`,
        "Storage owner path enforcement",
        "diagnostic secret check",
        "geminiApiAccessLogs 30-day audit"
      ],
      videoEditing:"Video uploads use FLOQR first-7-second trim; this callable edits images."
    };
  }
  const mediaStoragePath = String(request.data?.mediaStoragePath || "").trim();
  const enhancementType = String(request.data?.enhancementType || "image-edit").trim();
  if (!mediaStoragePath) throw new HttpsError("invalid-argument", "mediaStoragePath is required.");

  // Baller's Alert: segmentation mask only — never redraw the patron's face.
  if (enhancementType === "baller-portrait-mask" || enhancementType === "baller-face-medallion") {
    try {
      return await runBallerPortraitMask({
        uid,
        email,
        mediaStoragePath,
        referenceNumber: request.data?.referenceNumber
      });
    } catch (error) {
      if (!(error instanceof HttpsError)) {
        await geminiAccessLog.logGeminiApiAccess(db, {
          ok: false,
          uid,
          email,
          operation: "baller-portrait-mask",
          enhancementType: "baller-portrait-mask",
          mediaStoragePath,
          referenceNumber: request.data?.referenceNumber,
          failureReason: String(error?.message || error).slice(0, 400),
          errorCode: "unexpected"
        });
      }
      if (error instanceof HttpsError) throw error;
      throw new HttpsError("failed-precondition", String(error?.message || error).slice(0, 400));
    }
  }

  const prompt = safeEnhancementPrompt(request.data?.prompt, enhancementType);
  try {
    const original = await downloadOwnedImage(mediaStoragePath, uid);
    const edited = await callGeminiImageEdit({
      buffer:original.buffer,
      contentType:original.contentType,
      prompt
    });
    const outputPath = enhancedPathForOriginal(original.mediaStoragePath, request.data?.referenceNumber, edited.contentType);
    const enhancedMediaUrl = await uploadEnhancedGeminiImage({
      bucket:original.bucket,
      outputPath,
      buffer:edited.data,
      contentType:edited.contentType
    });
    await db.collection("aiMediaEdits").add({
      uid,
      sourceType:"shoutoutMedia",
      originalMediaStoragePath:original.mediaStoragePath,
      enhancedMediaStoragePath:outputPath,
      enhancementType:enhancementType.slice(0, 80),
      prompt:String(request.data?.prompt || "").slice(0, 600),
      provider:"gemini",
      model:GEMINI_IMAGE_EDIT_MODEL,
      status:"completed",
      createdAt:admin.firestore.FieldValue.serverTimestamp()
    });
    await geminiAccessLog.logGeminiApiAccess(db, {
      ok: true,
      uid,
      email,
      operation: enhancementType.slice(0, 80) || "image-edit",
      enhancementType: enhancementType.slice(0, 80),
      model: GEMINI_IMAGE_EDIT_MODEL,
      mediaStoragePath: original.mediaStoragePath,
      referenceNumber: request.data?.referenceNumber,
      message: `Gemini image edit succeeded (${enhancementType})`
    });
    return {
      status:"enhanced",
      provider:"gemini",
      model:GEMINI_IMAGE_EDIT_MODEL,
      enhancedMediaUrl,
      enhancedMediaStoragePath:outputPath,
      aiMediaSafetyStatus:"passed",
      aiMediaSafetyNotes:edited.textNotes || "Gemini returned an edited image suitable for ShoutOut review."
    };
  } catch (error) {
    await geminiAccessLog.logGeminiApiAccess(db, {
      ok: false,
      uid,
      email,
      operation: enhancementType.slice(0, 80) || "image-edit",
      enhancementType: enhancementType.slice(0, 80),
      model: GEMINI_IMAGE_EDIT_MODEL,
      mediaStoragePath,
      referenceNumber: request.data?.referenceNumber,
      failureReason: String(error?.message || error).slice(0, 1000),
      errorCode: error?.code || "image_edit_failed",
      message: `Gemini image edit failed (${enhancementType})`
    });
    throw error;
  }
});

/** Alias for Baller's Alert background removal (same callable, clearer name). */
exports.removeBallerPortraitBackground = exports.aiEnhanceShoutOutMedia;

exports.aiSuggestShoutOut = onCall({
  region:"us-central1",
  secrets:[GEMINI_API_KEY],
  timeoutSeconds:45,
  memory:"512MiB"
}, async request => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in required.");
  const data = request.data || {};
  const fallback = fallbackShoutOutSuggestion(data);
  if (!optionalGeminiSecretValue()) return fallback;
  const {mainLimit, subLimit, lineCount, perLine} = shoutOutDisplayCaps(data);
  const profileSignals = data.profileSignals && typeof data.profileSignals === "object" ? {
    displayName:clampText(data.profileSignals.displayName || "", 40),
    city:clampText(data.profileSignals.city || "", 60),
    country:clampText(data.profileSignals.country || "", 60),
    interests:Array.isArray(data.profileSignals.interests) ? data.profileSignals.interests.slice(0, 8).map(item => clampText(item, 40)) : []
  } : {};
  const pastShoutouts = Array.isArray(data.pastShoutouts)
    ? data.pastShoutouts.slice(0, 6).map(item => ({
      mainText:clampText(item?.mainText || "", 70),
      subText:clampText(item?.subText || "", 90),
      tone:clampText(item?.tone || "", 30),
      template:clampText(item?.template || "", 50),
      location:clampText(item?.location || "", 70)
    }))
    : [];
  const prompt = [
    "You are BOT DEE helping write public LED-safe ShoutOut copy.",
    "Return only JSON with keys: mainText, subText, tone, safetyStatus.",
    `mainText must be ${mainLimit} visible characters or fewer, arranged in no more than ${lineCount} lines with about ${perLine} characters per line. subText must be ${subLimit} characters or fewer.`,
    "Prefer short familiar words that wrap cleanly. Never depend on clipping, ellipsis, or automatic font shrinking.",
    "Preserve the protected terms FLOQR, ShoutOut, Mingl, and BartR exactly. Do not translate or alter those terms.",
    "Do not include offensive, explicit, hateful, illegal, private, payment, or sensitive personal data.",
    "Keep the copy suitable for a public nightlife display.",
    `Tone: ${clampText(data.tone || "party", 40)}`,
    `Current main text: ${clampText(data.mainText || "", 120)}`,
    `Current sub text: ${clampText(data.subText || "", 120)}`,
    `Template id: ${clampText(data.templateId || "", 80)}`,
    `Venue/event type: ${clampText(data.eventType || "", 80)}`,
    `User-owned profile signals JSON: ${JSON.stringify(profileSignals)}`,
    `User-owned past ShoutOut examples JSON: ${JSON.stringify(pastShoutouts)}`,
    "Use these profile and past ShoutOut signals only for tone and style. Do not reveal private details."
  ].join("\n");
  try {
    const json = await callGeminiJson(prompt, "ShoutOut suggestion");
    return {
      mainText:fitShoutOutDisplayText(json?.mainText || fallback.mainText, data, "main"),
      subText:fitShoutOutDisplayText(json?.subText || fallback.subText, data, "sub"),
      tone:clampText(json?.tone || data.tone || fallback.tone, 40),
      provider:"gemini",
      providerMode:"gemini",
      model:GEMINI_TEXT_MODEL,
      safetyStatus:json?.safetyStatus === "flagged" ? "flagged" : "passed"
    };
  } catch (error) {
    console.warn("Gemini ShoutOut suggestion fallback:", error.message);
    return fallback;
  }
});

exports.aiSuggestGrammarCorrection = onCall({
  region:"us-central1",
  secrets:[GEMINI_API_KEY],
  timeoutSeconds:30,
  memory:"256MiB"
}, async request => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in required.");
  const data = request.data || {};
  const fallback = fallbackGrammarSuggestion(data);
  if (!optionalGeminiSecretValue()) return fallback;
  const text = preserveProtectedTerms(String(data.text || "").slice(0, 1200));
  if (!text.trim()) return fallback;
  const context = {
    product:clampText(data.product || "mingl", 40),
    inputType:clampText(data.inputType || "chat", 60),
    preferredLanguage:clampText(data.preferredLanguage || "auto", 40),
    tonePreference:clampText(data.tonePreference || "keepTone", 40),
    correctionMode:clampText(data.correctionMode || "approvalRequired", 40)
  };
  const prompt = [
    "You are FLOQR AI helping a signed-in user correct their own private draft text.",
    "Return only JSON with keys: correctedText, detectedIssues, explanation, confidence.",
    "detectedIssues must be an array of objects with original, suggestion, type, and confidence.",
    "Preserve FLOQR, ShoutOut, Mingl, and BartR exactly. Do not translate or alter those protected terms.",
    "Do not add new private facts. Keep the user's meaning and tone unless a tone preference is provided.",
    "This draft is private and must not be treated as searchable or public content.",
    `Context JSON: ${JSON.stringify(context)}`,
    `Draft text: ${text}`
  ].join("\n");
  try {
    const json = await callGeminiJson(prompt, "Grammar correction");
    return {
      correctedText:preserveProtectedTerms(String(json?.correctedText || fallback.correctedText || text).slice(0, 1200)),
      detectedIssues:Array.isArray(json?.detectedIssues) ? json.detectedIssues.slice(0, 20) : fallback.detectedIssues,
      explanation:clampText(json?.explanation || fallback.explanation, 500),
      confidence:Math.max(0, Math.min(Number(json?.confidence || fallback.confidence || 0.5), 1)),
      provider:"gemini",
      model:GEMINI_TEXT_MODEL
    };
  } catch (error) {
    console.warn("Gemini grammar correction fallback:", error.message);
    return fallback;
  }
});

const PLACE_NAME_ALIASES = {
  barclona: "Barcelona",
  barcelone: "Barcelona",
  barcellona: "Barcelona",
  espana: "Spain",
  "españa": "Spain",
  lisboa: "Lisbon",
  milano: "Milan",
  roma: "Rome",
  "nueva york": "New York",
  "ciudad de mexico": "Mexico City",
  cdmx: "Mexico City",
  munchen: "Munich"
};

function fallbackPlaceNames(tokens = []) {
  return (Array.isArray(tokens) ? tokens : []).slice(0, 8).map(raw => {
    const input = clampText(raw, 80);
    const key = input.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
    const suggestion = PLACE_NAME_ALIASES[key] || "";
    return {
      input,
      suggestion: suggestion || input,
      kind: suggestion ? "place" : "unknown",
      confidence: suggestion ? 0.9 : 0.2,
      source: suggestion ? "local-alias" : "local-fallback"
    };
  }).filter(item => item.input);
}

exports.aiSuggestPlaceNames = onCall({
  region:"us-central1",
  secrets:[GEMINI_API_KEY],
  timeoutSeconds:20,
  memory:"256MiB"
}, async request => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in required.");
  const tokens = Array.isArray(request.data?.tokens) ? request.data.tokens : [];
  const fallback = {places: fallbackPlaceNames(tokens), provider:"local-fallback"};
  if (!optionalGeminiSecretValue()) return fallback;
  const names = tokens.map(value => clampText(value, 80)).filter(Boolean).slice(0, 8);
  if (!names.length) return fallback;
  const prompt = [
    "You are FLOQR helping a signed-in patron spell city or country names for travel profile fields.",
    "Return only JSON with key places: an array of {input, suggestion, kind, confidence}.",
    "kind must be city or country. suggestion is the canonical English place name (Barcelona, Spain, Mexico City).",
    "If the input is already a real city or country, suggestion equals the canonical spelling.",
    "Do not invent neighborhoods, venues, or people. Do not translate FLOQR, ShoutOut, Mingl, or VIP reserV.",
    "This draft is private and must not be indexed.",
    `Preferred language: ${clampText(request.data?.preferredLanguage || "auto", 8)}`,
    `Tokens: ${JSON.stringify(names)}`
  ].join("\n");
  try {
    const json = await callGeminiJson(prompt, "Place name spelling");
    const places = Array.isArray(json?.places) ? json.places.slice(0, 8).map(item => ({
      input: clampText(item?.input || "", 80),
      suggestion: clampText(item?.suggestion || item?.name || "", 80),
      kind: /country/i.test(item?.kind || "") ? "country" : "city",
      confidence: Math.max(0, Math.min(Number(item?.confidence || 0.7), 1)),
      source: "gemini"
    })).filter(item => item.input && item.suggestion) : fallback.places;
    return {
      places: places.length ? places : fallback.places,
      provider: places.length ? "gemini" : "local-fallback",
      model: GEMINI_TEXT_MODEL
    };
  } catch (error) {
    console.warn("Gemini place-name fallback:", error.message);
    return fallback;
  }
});

exports.aiRankLocations = onCall({
  region:"us-central1",
  secrets:[GEMINI_API_KEY],
  timeoutSeconds:45,
  memory:"512MiB"
}, async request => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in required.");
  const locations = Array.isArray(request.data?.locations) ? request.data.locations.slice(0, 80) : [];
  const userContext = request.data?.userContext || {};
  const fallbackIds = locationRankFallback(locations, userContext);
  if (!optionalGeminiSecretValue() || locations.length < 2) {
    return {rankedIds:fallbackIds, provider:"local-fallback"};
  }
  const compactLocations = locations.map(item => {
    const data = item.data || item;
    return {
      id:String(item.id || data.id || "").slice(0, 120),
      name:clampText(data.locationName || data.brandName || data.name || "", 90),
      city:clampText(data.city || "", 60),
      country:clampText(data.country || "", 60),
      type:clampText(data.type || "", 50),
      genres:Array.isArray(data.genres) ? data.genres.slice(0, 8).map(value => clampText(value, 40)) : []
    };
  });
  const safeContext = {
    city:clampText(userContext.city || "", 60),
    stateRegion:clampText(userContext.stateRegion || "", 60),
    country:clampText(userContext.country || "", 60),
    preferredGenres:Array.isArray(userContext.preferredGenres) ? userContext.preferredGenres.slice(0, 12).map(value => clampText(value, 40)) : [],
    preferredVenueTypes:Array.isArray(userContext.preferredVenueTypes) ? userContext.preferredVenueTypes.slice(0, 12).map(value => clampText(value, 40)) : [],
    preferredCities:Array.isArray(userContext.preferredCities) ? userContext.preferredCities.slice(0, 12).map(value => clampText(value, 40)) : [],
    interests:Array.isArray(userContext.interests) ? userContext.interests.slice(0, 12).map(value => clampText(value, 40)) : [],
    locationSource:clampText(userContext.locationSource || "unknown", 30)
  };
  const prompt = [
    "You are FLOQR AI ranking public venue/event results for the signed-in user.",
    "Use only this provided public venue data and this user's own non-sensitive preference context.",
    "Return only JSON: {\"rankedIds\":[\"id1\",\"id2\"]}. Include every id exactly once.",
    "Prioritize nearby city/country matches, preferred genres, preferred venue types, and interests.",
    `User context JSON: ${JSON.stringify(safeContext)}`,
    `Locations JSON: ${JSON.stringify(compactLocations)}`
  ].join("\n");
  try {
    const json = await callGeminiJson(prompt, "Location ranking");
    const ids = Array.isArray(json?.rankedIds) ? json.rankedIds.map(String) : [];
    const allowed = new Set(compactLocations.map(item => item.id));
    const clean = ids.filter(id => allowed.has(id));
    const missing = compactLocations.map(item => item.id).filter(id => !clean.includes(id));
    return {rankedIds:[...clean, ...missing], provider:"gemini", model:GEMINI_TEXT_MODEL};
  } catch (error) {
    console.warn("Gemini location ranking fallback:", error.message);
    return {rankedIds:fallbackIds, provider:"local-fallback"};
  }
});

// s3.5.054: FLOQR Studio "Design Background with AI" generates a background with Gemini
// (GEMINI_API_KEY, the AI Studio key in Firebase secrets). The template layout stays locked:
// only a text-free background image is made. The prompt is not stored server-side.
const TEMPLATE_BACKGROUND_DAILY_CAP = 20;
const TEMPLATE_BACKGROUND_OPERATION = "templateBackground";

function templateBackgroundPrompt(userPrompt = "", templateName = "") {
  return [
    "Create a background image for a nightlife ShoutOut display screen (16:9 landscape).",
    "It is only a background: text, names and photos are placed on top of it later.",
    "Rules: no words, letters, numbers, logos, watermarks or brand marks; no real or recognisable people;",
    "no nudity, weapons, drugs or gore; keep the centre calm and lower in contrast so overlaid text stays readable.",
    templateName ? `Template: ${plainText(templateName, 80)}.` : "",
    `The patron's idea: ${plainText(userPrompt, 500)}`
  ].filter(Boolean).join("\n");
}

async function templateBackgroundsToday(uid) {
  const startOfDay = new Date();
  startOfDay.setUTCHours(0, 0, 0, 0);
  const snap = await db.collection("geminiApiAccessLogs")
    .where("uid", "==", uid)
    .where("operation", "==", TEMPLATE_BACKGROUND_OPERATION)
    .get();
  return snap.docs.filter(doc => doc.get("ok") === true && Number(doc.get("createdAtMs") || 0) >= startOfDay.getTime()).length;
}

exports.aiGenerateTemplateBackground = onCall({
  region:"us-central1",
  secrets:[GEMINI_API_KEY],
  timeoutSeconds:120,
  memory:"1GiB"
}, async request => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in required.");
  const uid = request.auth.uid;
  const data = request.data || {};
  const prompt = String(data.prompt || "").trim();
  if (prompt.length < 3) throw new HttpsError("invalid-argument", "Describe the background you want.");
  const variantKey = String(data.variantId || "ai").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 60) || "ai";
  if (await templateBackgroundsToday(uid) >= TEMPLATE_BACKGROUND_DAILY_CAP) {
    throw new HttpsError("resource-exhausted", `You can design ${TEMPLATE_BACKGROUND_DAILY_CAP} AI backgrounds a day. Try again tomorrow.`);
  }
  try {
    const image = await callGeminiImageEdit({prompt:templateBackgroundPrompt(prompt, data.templateName)});
    const bucket = admin.storage().bucket();
    const outputPath = `template-backgrounds/${uid}/${variantKey}/ai/gemini-${Date.now()}.${contentTypeToExtension(image.contentType)}`;
    const backgroundUrl = await uploadEnhancedGeminiImage({bucket, outputPath, buffer:image.data, contentType:image.contentType});
    await geminiAccessLog.logGeminiApiAccess(db, {
      ok:true, uid, operation:TEMPLATE_BACKGROUND_OPERATION, model:GEMINI_IMAGE_EDIT_MODEL,
      mediaStoragePath:outputPath, message:"FLOQR Studio background generated"
    });
    return {status:"ok", provider:"gemini", model:GEMINI_IMAGE_EDIT_MODEL, backgroundUrl, backgroundStoragePath:outputPath};
  } catch (error) {
    await geminiAccessLog.logGeminiApiAccess(db, {
      ok:false, uid, operation:TEMPLATE_BACKGROUND_OPERATION, model:GEMINI_IMAGE_EDIT_MODEL,
      failureReason:String(error?.message || error).slice(0, 400), errorCode:error?.code || "gemini_error"
    }).catch(() => {});
    if (error instanceof HttpsError) throw error;
    throw new HttpsError("unavailable", "Gemini could not design a background right now. Try again in a moment.");
  }
});

exports.aiModifyTemplateBackground = exports.aiGenerateTemplateBackground;
exports.aiSummarizeAdminQueue = exports.aiSearch;
exports.aiGenerateRecommendation = exports.aiSearch;
exports.aiProcessNotificationPreferences = exports.aiSearch;

/** One-shot: email v29.09.14 test links to Master Admin testers via SendGrid. */
exports.emailV290914TestLinks = onRequest({
  region: "us-central1",
  secrets: [SENDGRID_API_KEY],
  timeoutSeconds: 30,
  memory: "256MiB",
  cors: true
}, async (req, res) => {
  try {
    if (req.method !== "POST" && req.method !== "GET") {
      res.status(405).send("Method not allowed");
      return;
    }
    const toEmail = "bans.don@gmail.com";
    const base = require("./public-origin").publicOrigin();
    const v = "29.09.14";
    const links = [
      ["Master seed (spot ads + Lucy/Cobra BartR)", `${base}/seed-v29-09-14.html?v=${v}`],
      ["Search / Mingl entry", `${base}/?v=${v}&start=search`],
      ["Mingl Gist (Stories)", `${base}/mingl-gist.html?v=${v}&from=mingl`],
      ["RydR landing", `${base}/rydr.html?v=${v}&from=search`],
      ["Pickup / RydR hail (Stripe fare + sim stages)", `${base}/pickup.html?v=${v}`],
      ["BartR commerce", `${base}/commerce.html?v=${v}`],
      ["Casamara Club Admin (spot ads)", `${base}/admin.html?location=casamara-rooftop-washington-dc&v=${v}`],
      ["Heist Club Admin", `${base}/admin.html?location=heist-washington-dc&v=${v}`],
      ["Onyx Club Admin", `${base}/admin.html?location=onyx-rooftop-washington-dc&v=${v}`],
      ["GAIA Club Admin", `${base}/admin.html?location=gaia-supperclub-washington-dc&v=${v}`],
      ["Vera Club Admin", `${base}/admin.html?location=vera-cocina-washington-dc&v=${v}`],
      ["SAX Club Admin", `${base}/admin.html?location=sax-washington-dc&v=${v}`],
      ["Decades Club Admin", `${base}/admin.html?location=decades-washington-dc&v=${v}`],
      ["Mayflower Club Admin", `${base}/admin.html?location=mayflower-washington-dc&v=${v}`],
      ["Rosebar Club Admin", `${base}/admin.html?location=rosebar-lounge-washington-dc&v=${v}`],
      ["KATA Club Admin", `${base}/admin.html?location=kata-washington-dc&v=${v}`],
      ["LIMA Twist Club Admin", `${base}/admin.html?location=lima-twist-washington-dc&v=${v}`],
      ["Zebbies Club Admin", `${base}/admin.html?location=zebbies-garden-washington-dc&v=${v}`],
      ["Casamara public profile", `${base}/club-profile.html?location=casamara-rooftop-washington-dc&v=${v}`],
      ["Onboard DC venues (Firestore)", `${base}/onboard-dc-venues.html?v=${v}`],
      ["Deployment notes", `${base}/DEPLOYMENT-V29-09.14.md`]
    ];
    const textBody = [
      "FLOQR v29.09.14 — test links",
      "",
      "Hard-refresh (Ctrl+F5). Use ?v=29.09.14 on every URL.",
      "",
      "1) First: open Master seed and run both buttons (spot ad pool + Lucy/Cobra BartR).",
      "2) Then walk Mingl → Mingl Gist, RydR/Pickup (real Stripe fare), Club Admin Advertising spot campaigns, and BartR checkout.",
      "",
      ...links.map(([label, url], i) => `${i + 1}. ${label}\n   ${url}`),
      "",
      "— FLOQR automated test-link mailer"
    ].join("\n");
    const htmlBody = `
      <div style="font-family:Arial,sans-serif;line-height:1.45;color:#111">
        <h2>FLOQR v29.09.14 — test links</h2>
        <p>Hard-refresh (<strong>Ctrl+F5</strong>). Keep <code>?v=29.09.14</code> on every URL.</p>
        <ol>
          <li>Open <strong>Master seed</strong> and run both buttons (DC spot ad pool + Lucy/Cobra BartR).</li>
          <li>Test Mingl → Mingl Gist, RydR/Pickup (real Stripe fare; simulated dispatch), Club Admin spot ads, BartR checkout.</li>
        </ol>
        <ul>
          ${links.map(([label, url]) => `<li><a href="${url}">${label}</a><br/><span style="color:#555;font-size:12px">${url}</span></li>`).join("")}
        </ul>
        <p style="color:#666;font-size:12px">Sent by FLOQR emailV290914TestLinks</p>
      </div>`;
    const fromEmail = "bans.don@gmail.com";
    const sent = await sendgridMail({
      to: toEmail,
      from: fromEmail,
      subject: "FLOQR v29.09.14 - your test links",
      textBody,
      htmlBody,
      kind: "test-links",
      source: "emailV290914TestLinks",
      trigger: req.method,
      packageVersion: v
    });
    res.status(200).json({ok: true, to: toEmail, from: fromEmail, reply_to: fromEmail, links: links.length, package: v, status: sent.status, mailLogId: sent.mailLogId});
  } catch (error) {
    res.status(500).json({ok: false, error: error?.message || String(error)});
  }
});

/** One-shot: email 3-day FLOQR feature test checklist to Master Admin. */
exports.emailFloqrThreeDayTestPlan = onRequest({
  region: "us-central1",
  secrets: [SENDGRID_API_KEY],
  timeoutSeconds: 30,
  memory: "256MiB",
  cors: true
}, async (req, res) => {
  try {
    if (req.method !== "POST" && req.method !== "GET") {
      res.status(405).send("Method not allowed");
      return;
    }
    const toEmail = "bans.don@gmail.com";
    const fromEmail = "bans.don@gmail.com";
    const base = require("./public-origin").publicOrigin();
    const vMingl = "29.09.16";
    const v = "29.09.14";
    const items = [
      {
        title: "1. DC venues onboarded",
        open: `${base}/onboard-dc-venues.html?v=${v}`,
        do: "Sign in as Master Admin; push venues (Heist, GAIA, Onyx, Vera, SAX, Decades, Rosebar, KATA, LIMA Twist, Casamara). Spot-check club admin + profile + display for one venue.",
        expect: "Venue docs exist; Club Admin / club-profile / display open without missing-location errors."
      },
      {
        title: "2. Casamara Rooftop events",
        open: `${base}/admin.html?location=casamara-rooftop-washington-dc&v=${v}`,
        do: "Open Casamara Club Admin / profile; confirm Sunset Sundays + private events from seed.",
        expect: "Events list shows seeded Casamara events (public + private)."
      },
      {
        title: "3. Spot ads pool + Club Admin Advertising",
        open: `${base}/admin.html?location=casamara-rooftop-washington-dc&v=${v}`,
        do: "Advertising tab → Publish to advertisement pool / seed from website events. Repeat on another DC club if needed.",
        expect: "Campaigns appear in the pool; patron surfaces can pick DC spot ads."
      },
      {
        title: "4. Master seed page",
        open: `${base}/seed-v29-09-14.html?v=${v}`,
        do: "Run both buttons: DC spot ad pool + Lucy/Cobra BartR seed.",
        expect: "Success toasts; ads + BartR sellers/products written to Firestore."
      },
      {
        title: "5. BartR — Cobra Callisto Arts",
        open: `${base}/commerce.html?v=${v}`,
        do: "Search “art”; open Cobra Callisto Arts (~20 art/jewelry/accessory items); start Stripe checkout on one SKU.",
        expect: "Catalog loads; checkout session opens (test mode OK)."
      },
      {
        title: "6. RydR / Pickup",
        open: `${base}/pickup.html?v=${v}`,
        do: "Use saved labels (Home / Preferred Home Pickup); confirm ride history; note spot ad between address + matching; pay real Stripe rydrFare; walk map stages through drop-off confirm.",
        expect: "Fare charges via Stripe; stages advance to drop-off confirm; dispatch remains simulated."
      },
      {
        title: "7. Mingl ads + Mingl Gist",
        open: `${base}/?v=${vMingl}&start=search`,
        do: `Open Mingl → see ad splash; people grid spot ads. Then open ${base}/mingl-gist.html?v=${v}&from=mingl`,
        expect: "Splash + in-grid ads show; Gist shows shoutouts + ads."
      },
      {
        title: "8. Mingl Accept (Anne) permission fix",
        open: `${base}/?v=${vMingl}&start=search`,
        do: "Hard-refresh; open Mingl Requests; Accept Anne (or pending Friend/Mingl request).",
        expect: "No permission-denied; status becomes mutual; Mingl Chat opens."
      },
      {
        title: "9. Marketing SMS/WhatsApp packs",
        open: `${base}/admin.html?location=casamara-rooftop-washington-dc&v=${v}`,
        do: "Club Admin → Advertising: check $10 SMS/WhatsApp packs / campaigns UI (if present).",
        expect: "Pack purchase / campaign controls visible and usable for the club."
      },
      {
        title: "10. SendGrid From verified",
        open: "(this email)",
        do: "Confirm this checklist arrived From bans.don@gmail.com.",
        expect: "Inbox delivery; no 403 sender-identity errors."
      }
    ];
    const textBody = [
      "FLOQR — 3-day feature test checklist",
      "",
      `Hard-refresh (Ctrl+F5). Mingl/search: ?v=${vMingl}. Other pages: ?v=${v}.`,
      "",
      ...items.flatMap((it, i) => [
        it.title,
        `  Open: ${it.open}`,
        `  Do: ${it.do}`,
        `  Expect: ${it.expect}`,
        ""
      ]),
      "— FLOQR emailFloqrThreeDayTestPlan"
    ].join("\n");
    const htmlBody = `
      <div style="font-family:Arial,sans-serif;line-height:1.45;color:#111;max-width:720px">
        <h2 style="margin:0 0 8px">FLOQR — 3-day feature test checklist</h2>
        <p style="margin:0 0 16px">Hard-refresh (<strong>Ctrl+F5</strong>). Mingl/search use <code>?v=${vMingl}</code>; other pages <code>?v=${v}</code>.</p>
        ${items.map(it => `
          <div style="margin:0 0 14px;padding:10px 12px;border-left:3px solid #111">
            <strong>${it.title}</strong>
            <div style="margin-top:6px"><a href="${it.open}">${it.open}</a></div>
            <div style="margin-top:4px"><strong>Do:</strong> ${it.do}</div>
            <div style="margin-top:4px"><strong>Expect:</strong> ${it.expect}</div>
          </div>`).join("")}
        <p style="color:#666;font-size:12px">Sent by FLOQR emailFloqrThreeDayTestPlan · From ${fromEmail}</p>
      </div>`;
    const sent = await sendgridMail({
      to: toEmail,
      from: fromEmail,
      subject: "FLOQR — 3-day feature test checklist",
      textBody,
      htmlBody,
      kind: "three-day-checklist",
      source: "emailFloqrThreeDayTestPlan",
      trigger: req.method
    });
    res.status(200).json({
      ok: true,
      to: toEmail,
      from: fromEmail,
      subject: "FLOQR — 3-day feature test checklist",
      items: items.length,
      status: sent.status,
      mailLogId: sent.mailLogId
    });
  } catch (error) {
    res.status(500).json({ok: false, error: error?.message || String(error)});
  }
});

async function sendgridMail({to, from, subject, textBody, htmlBody, kind = "system", source = "sendgridMail", trigger = "function", extra = {}, packageVersion = ""}) {
  const key = SENDGRID_API_KEY.value() || process.env.SENDGRID_API_KEY || "";
  const result = await sendSystemMail({
    apiKey: key,
    kind,
    source,
    trigger,
    to,
    from,
    subject,
    textBody,
    htmlBody,
    extra,
    packageVersion
  });
  return result;
}

/** Email iPhone mobile test checklist link (no RydR). */
exports.emailMobileTestChecklist = onRequest({
  region: "us-central1",
  secrets: [SENDGRID_API_KEY],
  timeoutSeconds: 30,
  memory: "256MiB",
  cors: true
}, async (req, res) => {
  try {
    if (req.method !== "POST" && req.method !== "GET") {
      res.status(405).send("Method not allowed");
      return;
    }
    const toEmail = "bans.don@gmail.com";
    const fromEmail = "bans.don@gmail.com";
    const base = require("./public-origin").publicOrigin();
    const checklistV = "29.09.20";
    const checklistUrl = `${base}/mobile-test-checklist.html?v=${checklistV}`;
    const bullets = [
      "DC venues / Casamara Club Admin + events (spot-check one venue)",
      "Spot ads + device media upload on Advertising template inputs",
      "$10 SMS/WhatsApp credits → Stripe Checkout",
      "BartR Cobra arts products catalog",
      "Mingl Accept + Mingl Gist + spot ads",
      "Profile tabs readable on iPhone (wrap)",
      "FloqR branding looks correct on the surfaces you open (not Flocker)"
    ];
    const subject = "FLOQR — mobile test checklist (iPhone)";
    const textBody = [
      subject,
      "",
      "Open this on your iPhone, run tests in comfort, tap Submit when done.",
      "Or reply to this email with Pass/Fail notes if easier.",
      "",
      checklistUrl,
      "",
      "Past ~3 days — what to verify:",
      ...bullets.map((b) => `• ${b}`),
      "",
      "Feedback: use Submit on the page (emails a summary here) OR reply to this email.",
      "",
      "— FLOQR emailMobileTestChecklist"
    ].join("\n");
    const htmlBody = `
      <div style="font-family:Arial,sans-serif;line-height:1.45;color:#111;max-width:640px">
        <h2 style="margin:0 0 8px">${subject}</h2>
        <p style="margin:0 0 14px">Open this on your iPhone, run tests in comfort, tap <strong>Submit</strong> when done.<br/>
        Or <strong>reply to this email</strong> with Pass/Fail notes if easier.</p>
        <p style="margin:0 0 16px"><a href="${checklistUrl}" style="font-size:18px;font-weight:700">${checklistUrl}</a></p>
        <p style="margin:0 0 6px"><strong>Past ~3 days — what to verify</strong></p>
        <ul style="margin:0;padding-left:20px">
          ${bullets.map((b) => `<li>${b}</li>`).join("")}
        </ul>
        <p style="margin:16px 0 0">Feedback: <strong>Submit</strong> on the page emails a summary here, or just reply to this message.</p>
        <p style="color:#666;font-size:12px;margin-top:18px">Sent by FLOQR emailMobileTestChecklist · From ${fromEmail}</p>
      </div>`;
    const sent = await sendgridMail({
      to: toEmail,
      from: fromEmail,
      subject,
      textBody,
      htmlBody,
      kind: "mobile-checklist",
      source: "emailMobileTestChecklist",
      trigger: req.method
    });
    res.status(200).json({ok: true, to: toEmail, from: fromEmail, subject, checklistUrl, status: sent.status, mailLogId: sent.mailLogId});
  } catch (error) {
    const code = error?.code === "missing-key" ? 500 : (error?.status ? 502 : 500);
    res.status(code).json({ok: false, error: error?.message || String(error)});
  }
});

/** Callable: phone submits Pass/Fail/Skip summary → email Master Admin. */
exports.submitMobileTestResults = onCall({
  region: "us-central1",
  secrets: [SENDGRID_API_KEY],
  timeoutSeconds: 30,
  memory: "256MiB"
}, async (request) => {
  const data = request.data || {};
  const results = Array.isArray(data.results) ? data.results.slice(0, 40) : [];
  if (!results.length) {
    throw new HttpsError("invalid-argument", "results required");
  }
  const auth = request.auth || null;
  const runRef = db.collection("mobileTestRuns").doc();
  const runId = runRef.id;
  const normalized = results.map((row) => ({
    id: String(row?.id || "").slice(0, 80),
    title: String(row?.title || row?.id || "test").slice(0, 160),
    result: ["pass", "fail", "skip", "unset"].includes(String(row?.result || "").toLowerCase())
      ? String(row.result).toLowerCase()
      : "unset",
    note: String(row?.note || "").slice(0, 500)
  }));
  const counts = {pass: 0, fail: 0, skip: 0, unset: 0};
  normalized.forEach((r) => { counts[r.result] = (counts[r.result] || 0) + 1; });
  const submitter = auth
    ? `${auth.token?.email || auth.uid}`
    : "anonymous";
  const toEmail = "bans.don@gmail.com";
  const fromEmail = "bans.don@gmail.com";
  const subject = `FLOQR — mobile test results (${counts.pass}P / ${counts.fail}F / ${counts.skip}S)`;
  const lines = normalized.map((r) => {
    const mark = r.result.toUpperCase();
    const note = r.note ? ` — ${r.note}` : "";
    return `• [${mark}] ${r.title}${note}`;
  });
  const textBody = [
    subject,
    "",
    `Submitter: ${submitter}`,
    `Run: ${runId}`,
    `UA: ${String(data.userAgent || "").slice(0, 240)}`,
    "",
    ...lines,
    "",
    "— FLOQR submitMobileTestResults"
  ].join("\n");
  const htmlBody = `
    <div style="font-family:Arial,sans-serif;line-height:1.45;color:#111;max-width:640px">
      <h2 style="margin:0 0 8px">${subject}</h2>
      <p style="margin:0 0 8px">Submitter: <strong>${submitter}</strong><br/>Run: <code>${runId}</code></p>
      <ul style="margin:0;padding-left:18px">
        ${normalized.map((r) => {
          const color = r.result === "pass" ? "#0a7a2f" : r.result === "fail" ? "#b00020" : "#555";
          const note = r.note ? `<br/><span style="color:#555">${r.note.replace(/</g, "&lt;")}</span>` : "";
          return `<li style="margin:0 0 8px"><strong style="color:${color}">${r.result.toUpperCase()}</strong> — ${r.title.replace(/</g, "&lt;")}${note}</li>`;
        }).join("")}
      </ul>
      <p style="color:#666;font-size:12px;margin-top:16px">FLOQR submitMobileTestResults</p>
    </div>`;

  let emailStatus = 0;
  try {
    const sent = await sendgridMail({
      to: toEmail,
      from: fromEmail,
      subject,
      textBody,
      htmlBody,
      kind: "mobile-test-results",
      source: "submitMobileTestResults",
      trigger: "callable"
    });
    emailStatus = sent.status;
  } catch (error) {
    throw new HttpsError("internal", error?.message || "email failed");
  }

  const doc = {
    results: normalized,
    counts,
    submitterUid: auth?.uid || null,
    submitterEmail: auth?.token?.email || null,
    userAgent: String(data.userAgent || "").slice(0, 400),
    pageUrl: String(data.pageUrl || "").slice(0, 400),
    submittedAtClient: String(data.submittedAtClient || "").slice(0, 64),
    emailed: true,
    emailStatus,
    createdAt: admin.firestore.FieldValue.serverTimestamp()
  };
  try {
    await runRef.set(doc);
  } catch (_) {
    /* email already delivered; doc write is best-effort for anonymous */
  }

  return {ok: true, runId, to: toEmail, counts, emailStatus};
});

const PREVIEW_LINKS_DEFAULT_TO = "bans.don@gmail.com";
const PREVIEW_LINKS_DEFAULT_FROM = "bans.don@gmail.com";
const PREVIEW_LINKS_DEFAULT_BASE = require("./public-origin").publicOrigin();

function defaultFloqrPreviewLinks(v = "s3.0.102") {
  const base = PREVIEW_LINKS_DEFAULT_BASE;
  return [
    ["Aurelia club profile (photoreal logo, staff, VIP/portrait LED)", `${base}/club-profile.html?location=temp-democlub-1&v=${v}`],
    ["Temp QA photo gallery", `${base}/temp-qa-images-preview.html?v=${v}`],
    ["Club Admin Notifications (test alert → selected channels / Inbox)", `${base}/admin.html?location=temp-democlub-1&v=${v}&tab=notifications`],
    ["Calendar & Scheduler", `${base}/admin.html?location=temp-democlub-1&v=${v}&tab=scheduling`],
    ["Patron Service Members tab", `${base}/patron-portal.html?v=${v}&tab=service-members`],
    ["Work Calendar tab (service member + paid club)", `${base}/patron-portal.html?v=${v}&tab=work-calendar`],
    ["Temp Club Admin 1 Command Center (Aurelia, not Zebbies)", `${base}/admin.html?v=${v}`],
    ["Work Sheet staff calendar", `${base}/staff-worksheet.html?v=${v}&location=temp-democlub-1`],
    ["Patron public profile (sign in as temp_dj_1)", `${base}/patron-portal.html?v=${v}`],
    ["Master Admin Diagnostics", `${base}/master-admin.html?v=${v}`],
    ["Search / BOT DEE", `${base}/?v=${v}&start=intent`],
    ["Aurelia display board", `${base}/display.html?location=temp-democlub-1`]
  ];
}

function normalizePreviewLinks(raw = [], fallbackVersion = "29.09.40") {
  if (!Array.isArray(raw) || !raw.length) return defaultFloqrPreviewLinks(fallbackVersion);
  return raw.slice(0, 40).map((row) => {
    if (Array.isArray(row)) return [String(row[0] || "Link").slice(0, 160), String(row[1] || "").slice(0, 500)];
    return [String(row?.label || row?.title || "Link").slice(0, 160), String(row?.url || row?.href || "").slice(0, 500)];
  }).filter((row) => row[0] && row[1]);
}

function formatPreviewPackageLabel(packageVersion = "") {
  const raw = String(packageVersion || "").replace(/^v/i, "").trim();
  if (/^s\d/i.test(raw)) return raw;
  return raw ? `v${raw}` : "s3.0.7";
}

function buildPreviewLinksEmail({packageVersion = "s3.0.7", links = [], note = ""} = {}) {
  const v = String(packageVersion || "s3.0.7").replace(/^v/i, "");
  const rows = normalizePreviewLinks(links, v);
  const subject = `FLOQR ${formatPreviewPackageLabel(v)} — mobile preview links`;
  const intro = String(note || "").trim();
  const textBody = [
    subject,
    "",
    intro ? `${intro}\n` : "",
    "Open these on your phone. Admin/portal URLs include ?v= for cache-bust. Display board URLs stay stable (no version query).",
    "",
    ...rows.map(([label, url], i) => `${i + 1}. ${label}\n   ${url}`),
    "",
    "— FLOQR emailFloqrPreviewLinks"
  ].join("\n");
  const htmlBody = `
    <div style="font-family:Arial,sans-serif;line-height:1.45;color:#111;max-width:680px">
      <h2 style="margin:0 0 8px">${subject}</h2>
      ${intro ? `<p style="margin:0 0 12px">${intro.replace(/</g, "&lt;")}</p>` : ""}
      <p style="margin:0 0 14px">Open on your phone. <strong>Admin/portal</strong> links use <code>?v=</code> for cache-bust. <strong>Display board</strong> links stay stable (no version query) for LED devices and external embeds.</p>
      <ul style="margin:0;padding-left:18px">
        ${rows.map(([label, url]) => `<li style="margin:0 0 10px"><a href="${url}">${label.replace(/</g, "&lt;")}</a><br/><span style="color:#555;font-size:12px;word-break:break-all">${url}</span></li>`).join("")}
      </ul>
      <p style="color:#666;font-size:12px;margin-top:16px">Sent by FLOQR emailFloqrPreviewLinks</p>
    </div>`;
  return {subject, textBody, htmlBody, links: rows, packageVersion: v};
}

/** Email current-iteration preview links for iPhone / mobile testing (SendGrid). */
exports.emailFloqrPreviewLinks = onRequest({
  region: "us-central1",
  secrets: [SENDGRID_API_KEY],
  timeoutSeconds: 30,
  memory: "256MiB",
  cors: true
}, async (req, res) => {
  try {
    if (req.method !== "POST" && req.method !== "GET") {
      res.status(405).send("Method not allowed");
      return;
    }
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const query = req.query || {};
    const toEmail = String(body.to || query.to || PREVIEW_LINKS_DEFAULT_TO).trim().toLowerCase();
    const packageVersion = String(body.package || body.v || query.package || query.v || "s3.0.7").trim();
    const note = String(body.note || query.note || "").trim();
    const links = Array.isArray(body.links) ? body.links : [];
    const mail = buildPreviewLinksEmail({packageVersion, links, note});
    const sent = await sendgridMail({
      to: toEmail,
      from: PREVIEW_LINKS_DEFAULT_FROM,
      subject: mail.subject,
      textBody: mail.textBody,
      htmlBody: mail.htmlBody,
      kind: "preview-links",
      source: "emailFloqrPreviewLinks",
      trigger: req.method,
      packageVersion,
      extra: {
        ip: String(req.ip || req.headers?.["x-forwarded-for"] || "").slice(0, 120),
        userAgent: String(req.get?.("user-agent") || req.headers?.["user-agent"] || "").slice(0, 300)
      }
    });
    res.status(200).json({
      ok: true,
      to: toEmail,
      from: PREVIEW_LINKS_DEFAULT_FROM,
      subject: mail.subject,
      links: mail.links.length,
      package: mail.packageVersion,
      status: sent.status,
      mailLogId: sent.mailLogId,
      tlsProtocol: sent.tlsProtocol,
      tlsApiOk: sent.tlsApiOk
    });
  } catch (error) {
    const code = error?.code === "missing-key" ? 500 : (error?.status ? 502 : 500);
    res.status(code).json({ok: false, error: error?.message || String(error)});
  }
});

/** Callable: Master Admin emails preview links (defaults to signed-in email). */
exports.sendFloqrPreviewLinksEmail = onCall({
  region: "us-central1",
  secrets: [SENDGRID_API_KEY],
  timeoutSeconds: 30,
  memory: "256MiB"
}, async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in required.");
  if (!isServerAdminAuth(request.auth)) {
    throw new HttpsError("permission-denied", "Master Admin access is required.");
  }
  const email = String(request.auth.token?.email || "").trim().toLowerCase();
  const data = request.data || {};
  const toEmail = String(data.to || email || PREVIEW_LINKS_DEFAULT_TO).trim().toLowerCase();
  const packageVersion = String(data.package || data.v || "s3.0.7").trim();
  const note = String(data.note || "").trim();
  const links = Array.isArray(data.links) ? data.links : [];
  const mail = buildPreviewLinksEmail({packageVersion, links, note});
  const sent = await sendgridMail({
    to: toEmail,
    from: PREVIEW_LINKS_DEFAULT_FROM,
    subject: mail.subject,
    textBody: mail.textBody,
    htmlBody: mail.htmlBody,
    kind: "preview-links",
    source: "sendFloqrPreviewLinksEmail",
    trigger: "callable",
    packageVersion
  });
  return {ok: true, to: toEmail, subject: mail.subject, links: mail.links.length, package: mail.packageVersion, status: sent.status, mailLogId: sent.mailLogId, tlsProtocol: sent.tlsProtocol};
});

/** Hourly Gemini API failure digest → Master Admin / FloqR Admin inbox. */
exports.checkGeminiApiAccessFailures = onSchedule({
  region: "us-central1",
  schedule: "every 60 minutes",
  timeZone: "UTC",
  timeoutSeconds: 120,
  memory: "256MiB"
}, async () => {
  const result = await geminiAccessLog.notifyGeminiFailuresLastHour(db, {
    masterAdminEmails: MASTER_ADMIN_EMAILS
  });
  console.log("checkGeminiApiAccessFailures", JSON.stringify(result));
  return result;
});

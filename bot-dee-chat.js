/* BOT DEE chat client — wires botdee.html transcript to executeBotSession.
   Intent search stays available as a collapsible fast path / fallback.
   Durable threads (getBotDeeThread): signed-in refresh / second device resume.
   Greetings / acks are local-only when durable is off so a stale Functions deploy cannot
   turn "hello"/"cool" into a contextual-search miss.
   Offer-help CTA only at conversation start and after an idle-ended resume.
   Conversation pause (default 300s / 5 min, Master Admin botDeeSettings/default) ends the chat. */
(function (global) {
  "use strict";

  const MAX_HISTORY = 12;
  const DEFAULT_IDLE_SECONDS = 300;
  const MIN_IDLE_SECONDS = 15;
  const MAX_IDLE_SECONDS = 600;
  const history = [];

  /** fresh = welcome only · active = talking · ended = idle/farewell closed */
  let phase = "fresh";
  let idleSeconds = DEFAULT_IDLE_SECONDS;
  let idleTimer = null;
  let settingsLoaded = false;
  let durableEnabled = false;
  let threadId = "";
  let restoreStarted = false;
  let restoreInFlight = false;
  let chatsOpen = false;
  let signedInForChats = false;
  let storedTurns = [];
  let storedArchiveTurns = [];
  let storedLastMessageAtMs = 0;
  let visitLiveTurns = [];
  let savedChats = [];
  let recentCutoffMs = 0; // chats saved before this were not loaded at session start
  let olderChats = false; // saved chats older than 5 days exist; their names load when asked
  let olderSeq = 0; // the current chat goes further back than what was loaded
  // s3.6.032: typing is an input method like speaking. While BOT DEE answers, the box stays open; what is typed is queued,
  // BOT DEE says one hold line, answers the first question, then recaps what it understood and asks if it is still wanted.
  let answerInFlight = false;
  let queuedTyped = [];
  let queuedHoldShown = false;
  let pendingQueued = [];
  let clearAsked = false; // "Clr" is waiting for a yes or no
  let chatsUiBound = false;
  let pendingJoinToken = "";
  let pendingJoinRoomId = "";
  let groupPollTimer = 0;
  let groupRoomId = "";
  let chatTitles = {};
  let liveConversationId = "";
  let storedConversationId = "";
  let archiveConversationId = "";
  let renameTarget = null;
  let renameDialogBound = false;
  let swallowRename = null;
  let swallowRenameTimer = 0;
  const LONG_PRESS_MS = 520;
  const SWALLOW_CLICK_MS = 800;
  const CHAT_TITLE_MAX = 80;

  const byId = id => document.getElementById(id);
  const t = (key, fallback) => {
    const value = global.FLOQRI18n?.t?.(key);
    return value && value !== key ? value : fallback;
  };

  /** s3.6.024: only the patron's time zone name (for example America/New_York) is sent with each turn. The server works
   *  out their local date and time from its own clock, so a wrong clock on the phone cannot shift "tonight". Used only to
   *  build the model's prompt; the server does not store or log it. */
  function localNowForTurn() {
    try {
      const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
      return zone ? {zone} : undefined;
    } catch (_) {
      return undefined;
    }
  }

  function currentUiLanguage() {
    try {
      if (typeof global.FLOQRI18n?.getLanguage === "function") {
        return String(global.FLOQRI18n.getLanguage() || "en").split(/[-_]/)[0] || "en";
      }
      return String(localStorage.getItem("floqr.uiLanguage") || "en").split(/[-_]/)[0] || "en";
    } catch (_) {
      return "en";
    }
  }

  function canUseFeature(key) {
    try {
      const FS = global.FLOQRFeatureServices;
      if (FS && typeof FS.canAccess === "function") return !!FS.canAccess(key);
    } catch (_) {}
    return key === "shoutOut" || key === "botDee" || key === "passes";
  }

  function featureKeyForResult(row) {
    const sid = String(row?.sourceId || "");
    const id = String(row?.id || "");
    const probe = `${sid} ${id}`;
    if (/mingl/i.test(probe)) return "mingl";
    if (/\brydr\b/i.test(probe)) return "rydr";
    if (/bartr|bart-?r/i.test(probe)) return "bartr";
    if (/floqcast|suprstr/i.test(probe)) return "floqCast";
    if (/\bvip\b|reserv/i.test(probe)) return "vipReservations";
    if (/shout/i.test(probe)) return "shoutOut";
    return null;
  }

  /** VIP product phrases across app languages.
   *  Unicode letter boundaries — ASCII `\b` misses Cyrillic/Greek/Arabic. */
  const VIP_BRAND_RE =
    /(?<![\p{L}\p{N}_])(?:VIP\s*reserV|VIP[- ]?(?:table|tables|entry|entries|Tisch|Tische|tafel|tafels|стол|стола)|(?:table|tables|mesa|mesas|tavolo|tavoli|stolik|stoliki)\s+VIP|VIP\s+τραπέζι|طاولة\s+VIP)(?![\p{L}\p{N}_])/giu;

  function scrubGatedBrands(text) {
    let out = String(text || "");
    if (!canUseFeature("mingl")) out = out.replace(/\bMingl\b/g, "");
    if (!canUseFeature("rydr")) out = out.replace(/\bRydR\b/g, "");
    if (!canUseFeature("bartr")) out = out.replace(/\bBartR\b/g, "");
    if (!canUseFeature("floqCast")) out = out.replace(/\bfloqCast\b|\bFloqCAST\b|\bFloqCast\b/g, "");
    if (!canUseFeature("vipReservations")) out = out.replace(VIP_BRAND_RE, "");
    out = out
      .replace(/\(\s*superstar\s*\)/gi, "")
      .replace(/\s+(?:or|oder|ou|o|или|ή|lub|أو)\s+,/gi, ",")
      .replace(/\(\s*\)/g, "")
      .replace(/:\s*,/g, ":");
    let prev = "";
    while (prev !== out) {
      prev = out;
      out = out
        .replace(/,\s*,+/g, ",")
        .replace(/\s{2,}/g, " ")
        .replace(/\s+,/g, ",")
        .replace(/,\s*$/g, "")
        .replace(/^,\s*/g, "")
        .trim();
    }
    return out;
  }

  /** Client safety net — locale remap + drop results for features the viewer cannot use. */
  function localizeResults(results) {
    const lang = currentUiLanguage();
    const helpPack = (lang && lang !== "en") ? (global.FLOQRI18nHelp?.packs?.[lang] || {}) : {};
    const intentLabel = {
      shoutout: "cat.shoutout",
      floqcast: "cat.floqcast",
      "vip-reserv": "cat.vipreserv",
      mingl: "cat.mingl",
      rydr: "cat.rydr",
      bartr: "cat.bartr",
      clubs: "cat.clubs",
      "venue-search": "botdee.intentLabel.venueSearch",
      "ad-campaigns": "botdee.intentLabel.adCampaigns",
      "ballers-alert": "botdee.intentLabel.ballersAlert",
      "classic-halloween": "botdee.intentLabel.classicHalloween",
      "football-intro": "botdee.intentLabel.footballIntro",
      shiloh: "botdee.intentLabel.shiloh",
      "tengo-muchos-dolares": "botdee.intentLabel.tengoMuchosDolares"
    };
    const actionByKind = {
      checkout: "botdee.link.paySecurely",
      floqcast: "botdee.link.floqcastPreview",
      shoutout: "botdee.link.shoutoutCompose",
      "shoutout-pending": "botdee.link.shoutoutPending",
      vip: "botdee.link.vipTerms"
    };
    return (results || []).filter(row => {
      const key = featureKeyForResult(row);
      return !key || canUseFeature(key);
    }).map(row => {
      if (!row || typeof row !== "object") return row;
      const next = Object.assign({}, row);
      const sourceId = String(row.sourceId || "");
      const kind = String(row.kind || "").toLowerCase();
      if (sourceId.startsWith("help:") || sourceId.startsWith("intent:help-") || String(row.id || "").startsWith("help-")) {
        const id = sourceId.startsWith("help:")
          ? sourceId.slice(5)
          : (sourceId.startsWith("intent:") ? sourceId.slice("intent:".length) : String(row.id || ""));
        const hit = helpPack[id];
        if (hit?.title) next.label = hit.title;
        if (hit?.body) next.blurb = String(hit.body).replace(/\s+/g, " ").trim().slice(0, 280);
      } else if (sourceId.startsWith("intent:") || kind === "product") {
        const id = sourceId.startsWith("intent:") ? sourceId.slice(7) : String(row.id || "");
        const labelKey = intentLabel[id];
        if (labelKey) {
          const label = t(labelKey, next.label);
          if (label) next.label = label;
        }
        const blurb = t(`botdee.intentBlurb.${id}`, "");
        if (blurb && blurb !== `botdee.intentBlurb.${id}`) next.blurb = blurb;
      } else if (actionByKind[kind]) {
        next.label = t(actionByKind[kind], next.label);
      }
      next.label = scrubGatedBrands(next.label);
      next.blurb = scrubGatedBrands(next.blurb);
      return next;
    });
  }

  /** Mirror of functions/bot-dee-core.js isChitchatPrompt / isAckPrompt / replies. */
  function normalizeChat(value) {
    return String(value || "")
      .toLowerCase()
      .replace(/[^a-z0-9@\s._/-]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  const CHITCHAT_TAIL =
    "(?:\\s+(?:bot\\s*dee|floqai|floq\\s*ai|there|again|friend|everyone|yall|y all|sir|ma'?am|madam|miss|mister|mr|ms|mrs|boss|chief|captain|don))*";

  function isAckPrompt(raw) {
    const q = normalizeChat(raw);
    if (!q || q.length > 80) return false;
    return new RegExp(`^(?:thanks|thank you|thx|ty|ok|okay|k|kk|cool|nice|great|awesome|perfect|sweet|lit|bet|fire|dope|solid|rad|alright|all right|got it|sounds good|sounds cool|that s cool|thats cool|that is cool|makes sense|copy|roger|yes|yeah|yep|yup|sure|absolutely|for sure|no problem|np|bye|goodbye|see ya|see you|peace)${CHITCHAT_TAIL}$`).test(q);
  }

  function isFarewellPrompt(raw) {
    const q = normalizeChat(raw);
    if (!q || q.length > 80) return false;
    return new RegExp(`^(?:bye|goodbye|see ya|see you|peace)${CHITCHAT_TAIL}$`).test(q);
  }

  function isMoodPrompt(raw) {
    const q = normalizeChat(raw);
    if (!q || q.length > 100) return false;
    const moodCore =
      "(?:how are you|how re you|how r you|hows it going|how s it going|how is it going|" +
      "how you doing|how are things|how have you been|hows your day|how s your day|how is your day|" +
      "how was your day|how are your day|how is your day going|how s your day going|how s your day been|what s new|whats new|how do you feel|you good|you okay|you ok|" +
      "how goes it|hows everything|how s everything|how is everything)";
    return new RegExp(`^(?:(?:hey|hi|hello|howdy|yo|oh(?: my)? (?:god|gosh|goodness)|oh|well|so|ok|okay)\\s+)?${moodCore}(?:\\s+today)?${CHITCHAT_TAIL}$`).test(q);
  }

  function isGreetingPrompt(raw) {
    const q = normalizeChat(raw);
    if (!q || q.length > 100) return false;
    if (isMoodPrompt(q)) return true;
    if (new RegExp(`^(?:hey|hi|hello|howdy|yo|sup|hiya|hola|bonjour|salut|ciao|hallo|hoi|ola|oi)${CHITCHAT_TAIL}$`).test(q)) return true;
    if (new RegExp(`^(?:good morning|good afternoon|good evening|good night|what s up|whats up|what up)${CHITCHAT_TAIL}$`).test(q)) return true;
    return false;
  }

  function isChitchatPrompt(raw) {
    const q = normalizeChat(raw);
    if (!q || q.length > 100) return false;
    if (isAckPrompt(q)) return true;
    if (isGreetingPrompt(q)) return true;
    return false;
  }

  function isIdentityPrompt(raw) {
    const q = normalizeChat(raw);
    if (!q || q.length > 120) return false;
    if (/^(?:who are you|what(?:'s| s| is) your name|what are you called)\b/.test(q)) return true;
    if (/how (?:is|do you|do i|to) (?:your |the )?name pronounc/.test(q)) return true;
    if (/how (?:do you|to) pronounce (?:your name|bot\s*dee|floqai|floq\s*ai|floqr)\b/.test(q)) return true;
    if (/^(?:pronounce|pronunciation) (?:bot\s*dee|your name|floqai|floqr)?\b/.test(q)) return true;
    if (/^what does (?:bot\s*dee|floqai|floq\s*ai) (?:mean|stand for)\b/.test(q)) return true;
    return false;
  }

  /** Keep in sync with functions/botdee-smartcard-core.js classifyPeopleSearchIntent. */
  const PEOPLE_SELF_QUERY = /^(me|myself|my profile|my account|my info|my information|about me|who am i|what(?:'s| is| do you) know (?:about|of) (?:me|myself)|tell me about (?:me|myself)|describe (?:me|myself)|what can you tell me about (?:me|myself))$/i;
  /** 11-lang phrase strip — keep in sync with botdee-lookup-phrases-pack.js + functions/botdee-lookup-phrases.js */
  const lookupPhrases = typeof globalThis !== "undefined" && globalThis.BOTDEELookupPhrases
    ? globalThis.BOTDEELookupPhrases
    : null;
  if (!lookupPhrases && typeof console !== "undefined") {
    // s3.3.098: botdee.html must load botdee-lookup-phrases-pack.js BEFORE this file.
    console.error("[BOT DEE] BOTDEELookupPhrases missing — client People/Place guards degraded");
  }
  const PEOPLE_SUFFIX = /\s+(?:on floqr|on mingl|on here|(?:['’]s)?\s*(?:public )?profile)\s*$/i;
  const PEOPLE_STOP_AFTER = /^(working|on (?:duty|tonight)|the (?:dj|club)|playing|singing|available)\b/i;
  const PEOPLE_GENERIC = /^(this person|that person|them|him|her|someone|anybody|anyone)$/i;
  const PEOPLE_VENUE = /^(a |an |the )?(djs?|clubs?|venues?|events?|shoutouts?|vips?|tables?)\b/i;
  const PEOPLE_PRODUCT = /^(?:a |an |the )?(?:bot\s*dee|botdee|floq\s*ai|floqai|floqr|shout\s*outs?|mingl|floq\s*casts?|bartr|bart\s*r|rydr|vip(?:\s*reserv)?)\s*$/i;
  const PEOPLE_OPS = /\b(tonight|today|near me|on duty|available|playing|working)\b/i;
  const PEOPLE_NAME_STOP = /^(my|mine|our|your|their|his|her|this|that|these|those|who|what|where|when|how|the|a|an|you|me|us|it|we|they)$/;
  const PEOPLE_NAME_ROLE = /^(djs?|clubs?|venues?|events?|shoutouts?|vips?|tables?|reservations?|bookings?|bottle|service|composer)$/;

  /** Packaged fallback only. s3.3.098: replaced at runtime by the server's live catalog
      (executeBotSession → outcome.cityCatalog), so Master Admin cities and disabled cities match the server. */
  let BOTDEE_PLACE_CATALOG_REVISION = -1;
  let BOTDEE_PLACE_CATALOG = [{"e":1,"c":["washington","dc"],"m":["washington","washington dc","washington d.c.","washington, dc","dc","district of columbia","d.c.","вашингтон","вашингтон окр","ουάσινγκτον","waszyngton","واشنطن"]},{"e":1,"c":["new york","nyc","manhattan"],"m":["new york","nyc","manhattan","new york city","nueva york","nova york","нью-йорк","манхэттен","νέα υόρκη","μανχάταν","nowy jork","نيويورك","مانهاتن"]},{"e":1,"c":["miami"],"m":["miami","майами","μαϊάμι","ميامي"]},{"e":1,"c":["miami","miami beach"],"m":["miami beach","south beach","sobe","майами-бич","μάιαμι μπιτς","ميامي بيتش"]},{"e":1,"c":["paris"],"m":["paris","parís","parigi","париж","παρίσι","paryż","parijs","باريس"]},{"e":1,"c":["ibiza"],"m":["ibiza","ибица","ίμπιζα","إيبيزا"]},{"e":1,"c":["london"],"m":["london","londres","londra","лондон","λονδίνο","londyn","londen","لندن"]},{"e":1,"c":["atlanta"],"m":["atlanta","атланта","ατλάντα","أتلانتا"]},{"e":1,"c":["vegas","las vegas"],"m":["las vegas","vegas","лас-вегас","λας βέγκας","لاس فيغاس"]},{"e":1,"c":["cancun"],"m":["cancun","cancún","канкун","κανκούν","كانكون"]},{"e":1,"c":["mykonos"],"m":["mykonos","miconos","micono","миконос","μύκονος","ميكونوس"]},{"e":1,"c":["bali"],"m":["bali","бали","μπαλί","بالي"]},{"e":1,"c":["monaco","monte carlo"],"m":["monaco","monte carlo","monte-carlo","monaco-ville","mónaco","montecarlo","mônaco","монако","монте-карло","μονακό","μοντε καρλο","monako","موناكو","مونت كارلو"]},{"e":1,"c":["milan"],"m":["milan","milano","mailand","milán","milão","милан","μιλάνο","mediolan","milaan","ميلانو"]},{"e":1,"c":["barcelona"],"m":["barcelona","barcelone","barcellona","барселона","βαρκελώνη","برشلونة"]},{"e":1,"c":["madrid"],"m":["madrid","мадрид","μαδρίτη","madryt","مدريد"]},{"e":1,"c":["lisbon"],"m":["lisbon","lisboa","lissabon","lisbonne","lisbona","лиссабон","λισαβόνα","lizbona","لشبونة"]},{"e":1,"c":["seattle"],"m":["seattle","сиэтл","σιάτλ","سياتل"]},{"e":1,"c":["bangkok"],"m":["bangkok","krung thep","бангкок","μπανγκόκ","بانكوك"]},{"e":1,"c":["phuket"],"m":["phuket","пхукет","πουκέτ","بوكيت","فوكيت"]}];

  function applyServerCityCatalog(payload) {
    if (!payload || !Array.isArray(payload.rows) || !payload.rows.length) return;
    BOTDEE_PLACE_CATALOG = payload.rows.map(row => ({e: row.e === 0 ? 0 : 1, c: row.c || [], m: row.m || []}));
    BOTDEE_PLACE_CATALOG_REVISION = Number(payload.revision || 0);
  }

  function foldShared(value) {
    if (lookupPhrases && lookupPhrases.foldText) return lookupPhrases.foldText(value);
    return String(value || "").normalize("NFD").replace(/\p{M}+/gu, "");
  }

  function normalizePlaceNeedleClient(value) {
    return foldShared(value)
      .toLowerCase()
      .replace(/^@+/, "")
      .replace(/['"]/g, "")
      .replace(/[^\p{L}\p{N}@\s._/-]+/gu, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  const ARABIC_RE_CLIENT = /[؀-ۿ]/;
  const ARABIC_PROCLITIC_CLIENT = "(?:[وف]?(?:[بلك])?(?:ال)?)";

  function escapeReClient(value) {
    return String(value || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  /** Mirrors functions/botdee-city-tokens.js placePhraseHit. */
  function placePhraseHitClient(hay, alias) {
    const a = normalizePlaceNeedleClient(alias);
    if (!a) return false;
    const pre = ARABIC_RE_CLIENT.test(a) ? ARABIC_PROCLITIC_CLIENT : "";
    const re = new RegExp(`(?:^|[^\\p{L}\\p{N}])${pre}${escapeReClient(a)}(?:$|[^\\p{L}\\p{N}])`, "iu");
    return re.test(` ${hay} `);
  }

  /** Mirrors functions/botdee-city-tokens.js placeWholeHit. */
  function placeWholeHitClient(needle, alias) {
    const a = normalizePlaceNeedleClient(alias);
    const n = normalizePlaceNeedleClient(needle);
    if (!a || !n) return false;
    if (n === a) return true;
    if (!ARABIC_RE_CLIENT.test(a)) return false;
    return new RegExp(`^${ARABIC_PROCLITIC_CLIENT}${escapeReClient(a)}$`, "u").test(n);
  }

  function catalogHits(hay) {
    const hits = [];
    BOTDEE_PLACE_CATALOG.forEach(row => {
      if (!row.e) return;
      (row.m || []).forEach(alias => {
        if (placePhraseHitClient(hay, alias)) hits.push(normalizePlaceNeedleClient(alias));
      });
    });
    return hits;
  }

  function needleIsWholeCatalogPlace(needle) {
    return BOTDEE_PLACE_CATALOG.some(row => row.e && (row.m || []).some(alias => placeWholeHitClient(needle, alias)));
  }

  function destinationVariants(raw) {
    if (lookupPhrases && lookupPhrases.stripDestinationLookupPrefixVariants) {
      return lookupPhrases.stripDestinationLookupPrefixVariants(raw);
    }
    return [];
  }

  /** Mirrors functions/botdee-place-needle.js hasClearDestinationPhrasing. */
  function hasClearDestinationPhrasing(raw) {
    return destinationVariants(raw).some(inner => needleResolvesToCatalogPlace(inner));
  }

  /** Mirrors functions/botdee-smartcard-core.js isAmbiguousCityOrPersonNeedle. */
  function isAmbiguousCityOrPersonNeedle(needle, raw) {
    if (!needleIsWholeCatalogPlace(needle)) return false;
    if (hasClearDestinationPhrasing(raw)) return false;
    return isPeopleNameNeedle(needle);
  }

  /** Mirrors functions/botdee-place-needle.js needleResolvesToCatalogPlace:
      whole alias, or alias + destination-context words only ("paris nightlife").
      "Paris Hilton" is NOT a place. */
  function needleResolvesToCatalogPlace(needle) {
    const hay = normalizePlaceNeedleClient(needle);
    if (!hay || hay.length < 2) return false;
    if (needleIsWholeCatalogPlace(hay)) return true;
    const hits = catalogHits(hay);
    if (!hits.length) return false;
    let rest = ` ${hay} `;
    hits.slice().sort((a, b) => b.length - a.length).forEach(alias => {
      rest = rest.replace(new RegExp(`(^|[^\\p{L}\\p{N}])${escapeReClient(alias)}(?=$|[^\\p{L}\\p{N}])`, "gu"), "$1 ");
    });
    const leftover = rest.split(/\s+/).filter(Boolean);
    return leftover.every(token => lookupPhrases && lookupPhrases.isDestinationContextWord
      && lookupPhrases.isDestinationContextWord(token));
  }

  function hasPlaceSmartView(views) {
    return (Array.isArray(views) ? views : []).some(row => (
      row && (row.category === "Places" || row.placeId || row.floqrPublicData?.place)
    ));
  }

  function foldPeopleNameChars(value) {
    return foldShared(value)
      .replace(/[\u2018\u2019\u201B\u2032`´]/g, "'")
      .replace(/[\u201C\u201D]/g, '"');
  }

  function peoplePromptText(raw) {
    return foldPeopleNameChars(String(raw || "")).replace(/\s+/g, " ").trim().slice(0, 200);
  }

  function normalizePeopleQuery(raw) {
    return peoplePromptText(raw).toLowerCase().replace(/[?!.,؟¿¡،]+/g, " ").replace(/\s+/g, " ").trim();
  }

  function extractPeopleNeedle(raw) {
    const original = peoplePromptText(raw);
    const n = normalizePeopleQuery(original);
    if (!n || PEOPLE_SELF_QUERY.test(n)) return "";
    if (lookupPhrases && lookupPhrases.isSelfQuery && lookupPhrases.isSelfQuery(original)) return "";
    let rest = lookupPhrases ? lookupPhrases.stripPeopleLookupPrefix(original) : "";
    if (!rest && lookupPhrases && lookupPhrases.matchFindSuffix) {
      rest = lookupPhrases.matchFindSuffix(original) || "";
    }
    if (!rest) rest = original;
    rest = String(rest).replace(PEOPLE_SUFFIX, "").trim();
    rest = rest.replace(/^(?:ο|η|οι|τον|την|τη|του|της)\s+/iu, "").trim();
    rest = rest.replace(/['’]s$/i, "").trim();
    rest = rest.replace(/^[@]+/, "").replace(/["']/g, "").replace(/[?!.,؟¿¡،]+$/g, "").trim();
    const needle = normalizePeopleQuery(rest);
    if (!needle || needle.length < 2) return "";
    if (PEOPLE_STOP_AFTER.test(needle) || PEOPLE_GENERIC.test(needle)) return "";
    if (PEOPLE_VENUE.test(needle) || PEOPLE_PRODUCT.test(needle) || PEOPLE_OPS.test(needle)) return "";
    return rest;
  }

  function isPeopleNameNeedle(rest) {
    const trimmed = foldPeopleNameChars(String(rest || "")).replace(/[?!؟¡]+$/g, "").trim();
    if (!trimmed) return false;
    if (/^@[\w.-]+$/.test(trimmed.replace(/^@+/, "@"))) return true;
    const needle = normalizePeopleQuery(trimmed);
    if (!needle || needle.length < 2) return false;
    if (PEOPLE_STOP_AFTER.test(needle) || PEOPLE_GENERIC.test(needle)) return false;
    if (PEOPLE_VENUE.test(needle) || PEOPLE_PRODUCT.test(needle) || PEOPLE_OPS.test(needle)) return false;
    const tokens = needle.split(" ").filter(Boolean);
    if (!tokens.length || tokens.length > 4) return false;
    // Unicode names (Arabic, Cyrillic, Greek …) — mirrors botdee-smartcard-core isPersonNameNeedle.
    const nameToken = lookupPhrases && lookupPhrases.isNameToken
      ? lookupPhrases.isNameToken
      : (token => /^@?[\p{L}\p{N}][\p{L}\p{N}.'_-]*$/u.test(token));
    return tokens.every(token => nameToken(token)
      && !PEOPLE_NAME_STOP.test(token)
      && !PEOPLE_NAME_ROLE.test(token));
  }

  function remainderAfterPeoplePrefix(raw) {
    const original = peoplePromptText(raw);
    let rest = lookupPhrases ? lookupPhrases.stripPeopleLookupPrefix(original) : "";
    if (!rest && lookupPhrases && lookupPhrases.matchFindSuffix) {
      rest = lookupPhrases.matchFindSuffix(original);
    }
    return String(rest || "").replace(PEOPLE_SUFFIX, "").trim();
  }

  function isNamedPeopleProfileSuffix(raw) {
    const match = peoplePromptText(raw).match(/^(.+?)(?:['’]s)?\s+(?:public )?profile\s*$/i);
    if (!match) return false;
    return isPeopleNameNeedle(match[1].replace(/['’]s$/i, "").trim());
  }

  function isNamedPeopleNetworkSuffix(raw) {
    const match = peoplePromptText(raw).match(/^(.+?)\s+(?:on floqr|on mingl|on here)\s*$/i);
    if (!match) return false;
    return isPeopleNameNeedle(match[1]);
  }

  function isPeopleLookupPrompt(raw) {
    const original = peoplePromptText(raw);
    if (lookupPhrases && (
      lookupPhrases.testsWhoIs(original)
      || lookupPhrases.testsDoYouKnow(original)
      || lookupPhrases.testsKnowOf(original)
      || lookupPhrases.testsWhatAbout(original)
      || lookupPhrases.testsProfileOf(original)
    )) {
      const rest = remainderAfterPeoplePrefix(original);
      return isPeopleNameNeedle(rest) || PEOPLE_GENERIC.test(normalizePeopleQuery(rest));
    }
    const findSuffix = lookupPhrases && lookupPhrases.matchFindSuffix
      ? lookupPhrases.matchFindSuffix(original)
      : "";
    return (findSuffix && isPeopleNameNeedle(findSuffix))
      || isNamedPeopleProfileSuffix(original)
      || isNamedPeopleNetworkSuffix(original);
  }

  function classifyPeopleSearchIntent(raw) {
    const original = peoplePromptText(raw);
    const n = normalizePeopleQuery(original);
    if (!n || n.length < 2) return {intent: "none", needle: "", self: false};
    if (PEOPLE_SELF_QUERY.test(n) || /^(what do you know (?:about|of) me|tell me about my (?:public )?profile|what can you tell me about me)$/.test(n)
      || (lookupPhrases && lookupPhrases.isSelfQuery && lookupPhrases.isSelfQuery(original))) {
      return {intent: "self", needle: "me", self: true};
    }
    if (!isPeopleLookupPrompt(original)) return {intent: "none", needle: "", self: false};
    const needle = extractPeopleNeedle(raw);
    if (needle && hasClearDestinationPhrasing(raw)) {
      return {intent: "none", needle: "", self: false};
    }
    if (needle && isAmbiguousCityOrPersonNeedle(needle, raw)) {
      return {intent: "place_ambiguous", needle, self: false};
    }
    if (needle && isPeopleNameNeedle(needle)) return {intent: "person", needle, self: false};
    const rest = normalizePeopleQuery(remainderAfterPeoplePrefix(original));
    if (PEOPLE_GENERIC.test(rest)) return {intent: "empty", needle: "", self: false};
    return {intent: "none", needle: "", self: false};
  }

  function canonicalPeopleLookupQuery(classified) {
    if (!classified || classified.intent === "none") return "";
    if (classified.intent === "self") return "Who am I?";
    if (classified.intent === "empty") return "Who is this person?";
    const needle = String(classified.needle || "").replace(/[?!.,؟¿¡،]+$/g, "").trim();
    if (!needle) return "Who is this person?";
    return `Who is ${needle}?`;
  }

  function hasPeopleSmartView(views) {
    return (Array.isArray(views) ? views : []).some(row => (
      row && (row.kind === "patron" || row.floqrPublicData?.peopleV2)
    ));
  }

  function looksLikeProfileFieldDump(raw) {
    const blob = String(raw || "");
    if (!blob.trim()) return false;
    const headings = ["Bio", "Location", "Details", "Looking to Meet", "Social Handles"];
    let hits = 0;
    for (const heading of headings) {
      const escaped = heading.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      if (new RegExp(`\\*\\*\\s*${escaped}\\s*\\*\\*`, "i").test(blob)
        || new RegExp(`(?:^|\\n)\\s*(?:\\*\\*)?${escaped}(?:\\*\\*)?\\s*:`, "im").test(blob)) {
        hits += 1;
      }
    }
    return hits >= 2;
  }

  function peopleSearchAlreadyHandled(data) {
    const provider = String(data?.provider || "");
    const search = data?.peopleSearch;
    if (provider === "people-smartcard") return true;
    if (search && search.intent && search.intent !== "none") return true;
    return false;
  }

  function stripPeopleFieldDump(session, classified) {
    const row = session && typeof session === "object" ? session : {};
    if (!classified || classified.intent === "none" || classified.intent === "place_ambiguous") return row;
    if (needleResolvesToCatalogPlace(classified.needle)) return row;
    const cardsOn = hasPeopleSmartView(row.smartViews);
    const dump = looksLikeProfileFieldDump(row.reply);
    const helpDump = Array.isArray(row.results) && row.results.length;
    if (!dump && !helpDump) return row;
    const key = row.peopleSearch?.replyKey
      || (cardsOn ? "botdee.sc.oneResult" : "botdee.sc.none");
    return {
      ...row,
      reply: t(key, cardsOn ? "Here is their SMARTview." : "No eligible public profile matched."),
      results: []
    };
  }

  async function ensurePeopleSmartViews(text, data) {
    /* People matches come from searchPeopleSmartCards (identity fields only). Never haystack bios. */
    const classified = classifyPeopleSearchIntent(text);
    const session = data && typeof data === "object" ? data : {};
    if (classified.intent === "none" || classified.intent === "place_ambiguous") return session;
    if (hasPlaceSmartView(session.smartViews) || session.provider === "floqr-venues"
      || session.model === "placeSearch" || session.model === "placeAmbiguous") {
      return session;
    }
    if (classified.intent !== "none" && needleResolvesToCatalogPlace(classified.needle)) {
      return session;
    }
    if (peopleSearchAlreadyHandled(session)) return stripPeopleFieldDump(session, classified);
    const searchFn = callable("searchPeopleSmartCards");
    if (searchFn) {
      try {
        const looked = (await searchFn({
          query: canonicalPeopleLookupQuery(classified) || text,
          uiLanguage: currentUiLanguage()
        }))?.data || {};
        return stripPeopleFieldDump({
          ...session,
          reply: looked.reply || "",
          results: [],
          media: [],
          smartViews: Array.isArray(looked.views) ? looked.views : [],
          peopleSearch: looked.peopleSearch || {
            mode: "none",
            intent: classified.intent,
            geminiOnView: false,
            replyKey: "botdee.sc.none"
          },
          provider: "people-smartcard"
        }, classified);
      } catch (_) {}
    }
    return stripPeopleFieldDump({
      ...session,
      reply: looksLikeProfileFieldDump(session.reply)
        ? t("botdee.sc.none", "No eligible public profile matched.")
        : session.reply,
      results: classified.intent !== "none" ? [] : session.results,
      peopleSearch: session.peopleSearch || {
        mode: "none",
        intent: classified.intent,
        geminiOnView: false,
        replyKey: "botdee.sc.none"
      }
    }, classified);
  }

  const PRIVILEGE_REFUSE_EN = "I don't have account-security details.";
  const VIEWER_PRIVILEGE_ROLE = "(?:master(?:\\s|-)*admin|super(?:\\s|-)*admin|beta(?:\\s|-)*tester|club(?:\\s|-)*admin|privileged(?:\\s|-)*employee)";
  /** Keep in sync with functions/botdee-privilege-guard.js (test asserts identical join source). */
  const PRIVILEGE_LEAK_RE = new RegExp([
    `\\bi\\s+(?:can\\s+)?see\\s+you\\s+as\\s+(?:a\\s+|an\\s+|the\\s+)?(?:master|${VIEWER_PRIVILEGE_ROLE})\\b`,
    `\\byour\\s+login\\s+is\\s+(?:a\\s+|an\\s+)?(?:master|${VIEWER_PRIVILEGE_ROLE})\\b`,
    `\\byour\\s+role\\s+is\\s+(?:a\\s+|an\\s+)?(?:master|${VIEWER_PRIVILEGE_ROLE})\\b`,
    `\\byou(?:'re|\\s+are|\\s+were|\\s+have\\s+been)\\s+(?:a\\s+|an\\s+)?${VIEWER_PRIVILEGE_ROLE}\\b`,
    `\\byou\\s+(?:have|use|enabled)\\s+(?:a\\s+|an\\s+)?(?:${VIEWER_PRIVILEGE_ROLE}|sos\\s*-?\\s*2fa|sos2fa)\\b`,
    `\\byou\\s+(?:can|cannot|can't|may|may\\s+not)\\s+(?:open|access)\\s+(?:the\\s+)?master(?:\\s|-)*admin\\b`,
    `\\bwhether\\s+you\\s+can\\s+open\\s+master(?:\\s|-)*admin\\b`,
    `\\byour\\s+(?:sos\\s*-?\\s*2fa|sos2fa)\\b`,
    `\\byour\\s+(?:token\\s+|id\\s+token\\s+|custom\\s+)?claims\\b`,
    `\\byour\\s+classification\\s+role\\b`,
    `\\byour\\s+club[- ]admin\\s+status\\b`,
    `\\bviewer\\s+classification\\b`,
    `\\b(?:this\\s+user|this\\s+account|the\\s+viewer|the\\s+signed[-\\s]?in\\s+user|the\\s+user|viewer)\\s+is\\s+(?:a\\s+|an\\s+)?(?:master|${VIEWER_PRIVILEGE_ROLE})\\b`,
    `\\buser\\s+is\\s+(?:a\\s+|an\\s+)?(?:master|${VIEWER_PRIVILEGE_ROLE})\\b`,
    "\\bisMasterAdmin\\b",
    "\\bisSuperAdmin\\b",
    "\\bisBetaTester\\b",
    "\\bisClubAdmin\\b",
    "\\btokenClaims\\b",
    "\\bcustomClaims\\b"
  ].join("|"), "i");

  function privilegeRefuseReply() {
    return t("botdee.privilegeRefuse", PRIVILEGE_REFUSE_EN);
  }

  function isPrivilegeAskPrompt(raw) {
    const q = normalizeChat(raw);
    if (!q || q.length > 200) return false;
    if (/^(?:who am i|about me|what do you know about me|tell me about me)\??$/.test(q)) return false;
    if (/(?:am i|are we|is my (?:account|login)|do i have|what(?: s| is) my|can i open|can i access).{0,48}club\s*-?\s*admin/.test(q)) {
      return true;
    }
    if (/(?:am i|are we|is my (?:account|login|user)|do i have|what(?: s| is) my|can i open|can i access|tell me if i(?: m| am))/.test(q)
      && /master\s*-?\s*admin|super\s*-?\s*admin|sos\s*-?\s*2fa|sos2fa|beta\s*-?\s*tester|token\s+claims?|custom\s+claims?/.test(q)) {
      return true;
    }
    if (/^(?:am i (?:a |the )?(?:master|super|admin|privileged)|what(?: s| is) my (?:privilege|access level|admin status)|what privileges? do i have)\??$/.test(q)) {
      return true;
    }
    return false;
  }

  function packageLabel() {
    try {
      const nav = global.FLOQRNav;
      const v = String(nav?.appVersion || (typeof nav?.currentVersion === "function" ? nav.currentVersion() : "") || "").trim();
      if (v) return v.startsWith("s") ? v : `s${v}`;
    } catch (_) {}
    try {
      const scripts = document.querySelectorAll("script[src*='bot-dee-chat.js']");
      for (const el of scripts) {
        const m = String(el.getAttribute("src") || "").match(/[?&]v=([^&#]+)/);
        if (m && m[1]) return m[1].startsWith("s") ? m[1] : `s${m[1]}`;
      }
    } catch (_) {}
    return "s3.7.012";
  }

  function isVersionSmartViewAlias(raw) {
    const q = String(raw || "")
      .trim()
      .toLowerCase()
      .replace(/[?؟]+$/g, "")
      .trim();
    return q === "ver" || q === "vers" || q === "version";
  }

  function isVersionPrompt(raw) {
    if (isVersionSmartViewAlias(raw)) return true;
    const q = normalizeChat(raw);
    if (!q || q.length > 140) return false;
    // Product commerce / feature wording — never hijack as FLOQR stamp.
    if (/\b(?:shout\s*out|vip|floq\s*cast|floqcast|baller|jersey|template|checkout|stripe|deposit|table)\b/.test(q)) {
      return false;
    }
    if (/\b(?:your|bot\s*dee|floqr|app|software)\s+(?:version|build|package|release)\b/.test(q)) return true;
    if (/\b(?:what|which|whats|what s|what is)\s+(?:your|the)\s+(?:version|build)(?:\s+info|\s+number)?\b/.test(q)) return true;
    if (/\b(?:what|which|whats|what s|what is)\s+(?:version|build)\s+of\s+(?:floqr|bot\s*dee|the\s+app|this\s+app|the\s+software)\b/.test(q)) return true;
    if (/\b(?:version|build)\s+of\s+(?:floqr|bot\s*dee|the\s+app|this\s+app)\b/.test(q)) return true;
    if (/^(?:what|which)\s+(?:version|build)\??$/.test(q)) return true;
    if (/\b(?:what|which|whats|what s|what is|tell me|name)\b.{0,24}\b(?:your|bot\s*dee|floqr)\b.{0,20}\b(?:version|build|package|release)\b/.test(q)) return true;
    if (/\b(?:what|which)\s+(?:package|release)\s+(?:are you|is this|is floqr|am i on)\b/.test(q)) return true;
    if (/^(?:version|build)(?:\s+info|\s+number)?\??$/.test(q)) return true;
    if (/^(?:package|release)\s+(?:info|version|number)\??$/.test(q)) return true;
    if (/\bversion\s+info\b/.test(q)) return true;
    if (/\bwhat\s+(?:is\s+)?deployed\b/.test(q)) return true;
    if (/\bwhat\s+changed\b/.test(q)) return true;
    if (/\bwhat\s+limitations?\b/.test(q)) return true;
    if (/\bwhich\s+integrations?\s+(?:are\s+)?approved\b/.test(q)) return true;
    if (/\bwhat\s+version\s+are\s+you\s+running\b/.test(q)) return true;
    return false;
  }

  /** Bare help / how-to-use-BOT-DEE — answer locally like version; do not dump search cards. */
  function isHelpPrompt(raw) {
    const q = normalizeChat(raw);
    if (!q || q.length > 120) return false;
    if (/\b(?:shout\s*out|vip|floq\s*cast|floqcast|mingl|rydr|bartr|schedule|jersey|baller|template|checkout)\b/.test(q)) {
      return false;
    }
    if (/^(?:help|aide|ayuda|hilfe|aiuto|ajuda|помощь|βοήθεια|pomoc|مساعدة)\??$/.test(q)) return true;
    if (/^(?:\?|help me|need help|i need help)\??$/.test(q)) return true;
    if (/^(?:how (?:do|can|to) (?:i|you) (?:use|get help(?: from)?|ask)(?: (?:you|bot\s*dee|floqr))?)\??$/.test(q)) return true;
    if (/^(?:what can (?:you|bot\s*dee) (?:do|help(?: me)? with))\??$/.test(q)) return true;
    if (/^(?:bot\s*dee help|help bot\s*dee|show help|get help)\??$/.test(q)) return true;
    if (/\b(?:how (?:do|can) i use (?:you|bot\s*dee)|what (?:are you|can you) (?:for|help with))\b/.test(q)) return true;
    return false;
  }

  function isPrivacyPrompt(raw) {
    const q = normalizeChat(raw);
    if (!q || q.length > 140) return false;
    if (/^(?:privacy|session|pause|keyboard)\??$/.test(q)) return true;
    if (/^(?:privacy (?:and|&)? session|session (?:pause|privacy)|five minute(?:s)?(?: pause)?|5 minute(?:s)?(?: pause)?)\??$/.test(q)) return true;
    if (/\b(?:enter sends|shift enter|shift\+enter|keyboard shortcuts?)\b/.test(q)) return true;
    if (/\b(?:five.?minute pause|session pause|live chat pause|privacy and session)\b/.test(q)) return true;
    return false;
  }

  function clampIdleSeconds(raw) {
    const n = Math.round(Number(raw));
    if (!Number.isFinite(n)) return DEFAULT_IDLE_SECONDS;
    return Math.min(MAX_IDLE_SECONDS, Math.max(MIN_IDLE_SECONDS, n));
  }

  /** Offer-help — start / idle-resume greetings only. */
  function accessibleProductPitch() {
    const FS = global.FLOQRFeatureServices;
    const parts = [];
    const can = key => {
      try {
        if (FS && typeof FS.canAccess === "function") return !!FS.canAccess(key);
      } catch (_) {}
      return key === "shoutOut";
    };
    if (can("shoutOut")) parts.push("ShoutOut");
    if (can("vipReservations")) parts.push("VIP table");
    if (can("floqCast")) parts.push("floqCast");
    parts.push("scheduling");
    if (parts.length <= 1) return parts[0] ? `${parts[0]} — just say it in plain words.` : "just say it in plain words.";
    const head = parts.slice(0, -1).join(", ");
    return `${head}, or ${parts[parts.length - 1]} — just say it in plain words.`;
  }

  function chitchatReply() {
    const fromPrefs = global.FLOQRBotDeePersonalization?.greetingFor?.();
    if (fromPrefs) return fromPrefs;
    const localized = t("botdee.chatHello", "");
    if (localized && localized !== "botdee.chatHello") {
      return scrubGatedBrands(localized);
    }
    return "Good afternoon. How can I help?";
  }

  /** Soft mid-chat ack — no product pitch. */
  function ackReply(raw) {
    const q = normalizeChat(raw);
    if (isFarewellPrompt(q)) {
      return t("botdee.chatBye", "Take care — say hi when you want to pick up again.");
    }
    if (/^(?:thanks|thank you|thx|ty)\b/.test(q)) {
      return t("botdee.chatThanks", "You're welcome.");
    }
    return t("botdee.chatAck", "Cool.");
  }

  /** Friendly mood reply — chatable, not a search dump. */
  function moodReply() {
    return t(
      "botdee.chatMood",
      "I'm doing great — thanks for asking! What can I help you with in FLOQR?"
    );
  }

  function identityReply() {
    return t(
      "botdee.chatIdentity",
      "I'm BOT DEE — say it like \"bot\" + \"dee\" (the letter D). I'm FLOQR's in-app helper."
    );
  }

  function versionReply(text) {
    if (isVersionSmartViewAlias(text)) return "";
    const label = packageLabel();
    const intro = t("botdee.vs.intro", "Here's the current version information for FLOQR and BOT DEE.");
    if (intro && intro !== "botdee.vs.intro") return intro;
    const template = t("botdee.chatVersion", "I'm BOT DEE on FLOQR package {version}.");
    return String(template).replace(/\{version\}/g, label);
  }

  function ensureVersionSmartViews(text, views) {
    const list = Array.isArray(views) ? views.slice() : [];
    if (!isVersionPrompt(text)) return list;
    const hasVersion = list.some(row => row && row.kind === "botDeeVersion");
    if (hasVersion) return list;
    const local = global.FLOQRBotDeeSmartView?.localVersionPayload?.();
    if (local) list.push(local);
    return list;
  }

  function isFeaturesSmartViewPrompt(raw) {
    try {
      return !!(global.FLOQRFeaturesSmartViewCore && global.FLOQRFeaturesSmartViewCore.isFeaturesSmartViewPrompt(raw));
    } catch (_) {
      return false;
    }
  }

  async function loadFeaturesCatalog() {
    if (global.__FLOQR_FEATURES_SMARTVIEW_CATALOG) return global.__FLOQR_FEATURES_SMARTVIEW_CATALOG;
    try {
      if (global.FLOQRFeaturesSmartView && typeof global.FLOQRFeaturesSmartView.loadCatalog === "function") {
        const fromUi = await global.FLOQRFeaturesSmartView.loadCatalog();
        if (fromUi) {
          global.__FLOQR_FEATURES_SMARTVIEW_CATALOG = fromUi;
          return fromUi;
        }
      }
      const response = await fetch("./features-smartview/catalog.json", {cache: "no-store"});
      if (!response.ok) return null;
      const catalog = await response.json();
      global.__FLOQR_FEATURES_SMARTVIEW_CATALOG = catalog;
      return catalog;
    } catch (_) {
      return null;
    }
  }

  function ensureFeaturesSmartViews(text, views) {
    const list = Array.isArray(views) ? views.slice() : [];
    if (list.some(row => row && row.kind === "featuresSmartView")) return list;
    if (!isFeaturesSmartViewPrompt(text)) return list;
    const api = global.FLOQRFeaturesSmartViewCore;
    const catalog = global.__FLOQR_FEATURES_SMARTVIEW_CATALOG;
    if (api && catalog) {
      const pack = api.buildSmartView(catalog, text, {role: "patron"});
      if (pack && pack.smartViews && pack.smartViews[0]) list.push(pack.smartViews[0]);
    }
    return list;
  }

  const ROOM_DECLINE_KEY = "floqr.roomSmartView.declined";

  function loadRoomDeclined() {
    try {
      const rows = JSON.parse(global.sessionStorage?.getItem(ROOM_DECLINE_KEY) || "[]");
      return Array.isArray(rows) ? rows.map(String).slice(0, 24) : [];
    } catch (_) {
      return [];
    }
  }

  function rememberRoomDecline(key) {
    const token = String(key || "").slice(0, 80);
    if (!token) return;
    const next = [...new Set(loadRoomDeclined().concat(token))].slice(-24);
    try {
      global.sessionStorage?.setItem(ROOM_DECLINE_KEY, JSON.stringify(next));
    } catch (_) {}
  }

  function roomApi() {
    return global.FLOQRBotDeeRoomSmartView || null;
  }

  function isRoomSmartViewPrompt(raw) {
    try {
      return !!(roomApi() && roomApi().isRoomSmartViewPrompt(raw, {
        hasActiveRoom: false,
        declinedKeys: loadRoomDeclined()
      }));
    } catch (_) {
      return false;
    }
  }

  function buildLocalRoomSession(text) {
    const api = roomApi();
    if (!api || typeof api.buildRoomSession !== "function") return null;
    const session = api.buildRoomSession(text, {
      hasActiveRoom: false,
      declinedKeys: loadRoomDeclined()
    });
    return session && session.handled ? session : null;
  }

  function ensureRoomSmartViews(text, views) {
    const list = Array.isArray(views) ? views.slice() : [];
    if (list.some(row => row && row.kind === "botDeeRoom")) return list;
    const session = buildLocalRoomSession(text);
    if (session && session.smartViews && session.smartViews[0]) list.push(session.smartViews[0]);
    return list;
  }

  function roomReplyText(session, fallback) {
    const key = session && session.replyKey;
    if (key) {
      const localized = t(key, fallback || session.reply || "");
      if (localized && localized !== key) return localized;
    }
    return fallback || (session && session.reply) || "";
  }

  function helpReply() {
    const localized = t("botdee.chatHelp", "");
    if (localized && localized !== "botdee.chatHelp") {
      return scrubGatedBrands(localized);
    }
    return "I'm BOT DEE — ask me anything about FLOQR in plain words. Press Enter to send; Shift+Enter starts a new line. Type privacy for pause and session details. What are you interested in getting help with?";
  }

  function privacyReply() {
    return t(
      "botdee.privacyReply",
      "The five-minute pause ends this live session. It does not delete this signed-in chat, memories, or workflows. Opt-in copies in My Profile → Feature & Orders → My BOT DEE stay too. Guests stay ephemeral. Mingl chats are never copied here. Press Enter to send; Shift+Enter starts a new line."
    );
  }

  function stillHereReply() {
    return t("botdee.chatStillHere", "Hey — still here.");
  }

  function idleEndedReply() {
    return t(
      "botdee.chatIdleEnded",
      "I'll pause here for now. Say hi when you want to pick up again."
    );
  }

  function resumeReply() {
    const fromPrefs = global.FLOQRBotDeePersonalization?.greetingFor?.();
    if (fromPrefs) return fromPrefs;
    const localized = t("botdee.chatResume", "");
    if (localized && localized !== "botdee.chatResume") {
      return scrubGatedBrands(localized);
    }
    return "Welcome back. How can I help?";
  }

  function callable(name) {
    try {
      if (!global.firebase?.functions || !global.firebase.apps?.length) return null;
      return global.firebase.app().functions("us-central1").httpsCallable(name || "executeBotSession");
    } catch (_) {
      return null;
    }
  }

  function waitForAuthUser(ms) {
    return new Promise(resolve => {
      let auth;
      try {
        auth = global.firebase.auth();
      } catch (_) {
        resolve(null);
        return;
      }
      if (auth.currentUser) {
        resolve(auth.currentUser);
        return;
      }
      let done = false;
      const finish = user => {
        if (done) return;
        done = true;
        try { unsub(); } catch (_) { /* ignore */ }
        resolve(user || null);
      };
      let unsub = () => {};
      try {
        unsub = auth.onAuthStateChanged(user => finish(user));
      } catch (_) {
        finish(null);
        return;
      }
      setTimeout(() => finish(auth.currentUser), ms || 8000);
    });
  }

  function esc(value) {
    return String(value || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  // Dedicated robot-head mark for bubble origin (not Site-chrome pack JPG).

  function hostEndsWith(host, suffix) {
    return host === suffix || host.endsWith(`.${suffix}`);
  }

  function isAllowedPhotoUrl(raw) {
    let parsed;
    try {
      parsed = new URL(String(raw || "").trim());
    } catch (_) {
      return false;
    }
    const sameOrigin = typeof location !== "undefined" && parsed.origin === location.origin;
    if (parsed.protocol !== "https:" && !sameOrigin) return false;
    if (parsed.username || parsed.password) return false;
    const host = parsed.hostname.toLowerCase();
    if (hostEndsWith(host, "stripe.com") || hostEndsWith(host, "stripe.network")) return false;
    if (host === "firebasestorage.googleapis.com" || hostEndsWith(host, "firebasestorage.app")) return true;
    if (hostEndsWith(host, "googleusercontent.com")) return true;
    const path = `${parsed.pathname || ""}${parsed.search || ""}`;
    if (/\.(?:jpe?g|png|gif|webp|avif|bmp|svg)(?:$|[?#])/i.test(path)) return true;
    if (/\/o\//.test(parsed.pathname || "") && /alt=media/i.test(parsed.search || "")) return true;
    return false;
  }

  function harvestMediaFromText(raw) {
    const seen = new Set();
    const out = [];
    String(raw || "").replace(/https?:\/\/[^\s)\]>'"]+/gi, url => {
      const clean = String(url || "").replace(/[.,;:]+$/, "").trim();
      if (!isAllowedPhotoUrl(clean) || seen.has(clean)) return "";
      seen.add(clean);
      out.push({url: clean, alt: "Public photo", kind: "photo"});
      return "";
    });
    return out.slice(0, 8);
  }

  function stripBackendLinks(raw) {
    let text = String(raw || "");
    text = text.replace(/\[[^\]]{0,120}\]\((https?:[^)\s]+)\)/gi, (full, url) => (
      isAllowedPhotoUrl(url) || /firebasestorage|googleusercontent/i.test(url) ? "" : full
    ));
    text = text.replace(/https?:\/\/[^\s)\]>'"]+/gi, url => {
      const clean = String(url || "").replace(/[.,;:]+$/, "");
      return (isAllowedPhotoUrl(clean) || /firebasestorage|googleusercontent/i.test(clean)) ? "" : url;
    });
    text = text.replace(/\b(?:view image|gallery photo\s*\d+|profile picture)\s*:?/gi, " ");
    text = text.replace(/\(\s*\)/g, "");
    text = text.replace(/[ \t]{2,}/g, " ");
    text = text.replace(/\n{3,}/g, "\n\n");
    return text.trim();
  }

  function mergeMedia(fromServer, fromText) {
    const seen = new Set();
    const out = [];
    [...(Array.isArray(fromServer) ? fromServer : []), ...(Array.isArray(fromText) ? fromText : [])].forEach(item => {
      const url = String(item?.url || "").trim();
      if (!isAllowedPhotoUrl(url) || seen.has(url)) return;
      seen.add(url);
      out.push({url, alt: String(item.alt || "Public photo").slice(0, 80), kind: "photo"});
    });
    return out.slice(0, 8);
  }

  const PHOTO_POPOUT_NAME = "botdeePhotoPopout";
  const PHOTO_FLY_MS = 420;
  const PHOTO_GROW_MS = 360;
  let photoPopoutWin = null;

  function prefersReducedMotion() {
    try {
      return !!(global.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
    } catch (_) {
      return false;
    }
  }

  function chromeOffset() {
    return {
      x: Math.max(0, (window.outerWidth || 0) - (window.innerWidth || 0)),
      y: Math.max(0, (window.outerHeight || 0) - (window.innerHeight || 0))
    };
  }

  function sourceBox(sourceEl) {
    const rect = sourceEl && typeof sourceEl.getBoundingClientRect === "function"
      ? sourceEl.getBoundingClientRect()
      : {left: window.innerWidth / 2 - 48, top: window.innerHeight / 2 - 48, width: 96, height: 96};
    const w = Math.max(48, rect.width || 96);
    const h = Math.max(48, rect.height || 96);
    const chrome = chromeOffset();
    return {
      left: rect.left,
      top: rect.top,
      w,
      h,
      x: Math.round((window.screenX || 0) + chrome.x + rect.left),
      y: Math.round((window.screenY || 0) + chrome.y + rect.top)
    };
  }

  function targetPopupBox() {
    const availW = window.screen?.availWidth || window.innerWidth || 980;
    const availH = window.screen?.availHeight || window.innerHeight || 860;
    const w = Math.min(980, Math.max(480, Math.round(availW * 0.72)));
    const h = Math.min(860, Math.max(480, Math.round(availH * 0.82)));
    const availLeft = window.screen?.availLeft || 0;
    const availTop = window.screen?.availTop || 0;
    return {
      w,
      h,
      x: Math.round(availLeft + (availW - w) / 2),
      y: Math.round(availTop + (availH - h) / 2)
    };
  }

  function targetViewBox(to) {
    const chrome = chromeOffset();
    return {
      left: to.x - (window.screenX || 0) - chrome.x,
      top: to.y - (window.screenY || 0) - chrome.y,
      w: to.w,
      h: to.h
    };
  }

  function photoPopoutFeatures(from) {
    const w = Math.max(160, Math.round(from.w));
    const h = Math.max(160, Math.round(from.h));
    return [
      "popup=yes",
      "toolbar=no",
      "menubar=no",
      "location=no",
      "personalbar=no",
      "status=no",
      "scrollbars=no",
      "resizable=yes",
      `width=${w}`,
      `height=${h}`,
      `left=${Math.max(0, from.x)}`,
      `top=${Math.max(0, from.y)}`
    ].join(",");
  }

  function storePhotoPopoutPayload(payload) {
    global.__floqrBotDeePhotoPopout = payload;
    try { sessionStorage.setItem("floqr.botdeePhotoPopout", JSON.stringify(payload)); } catch (_) {}
  }

  function playPhotoFlyout(from, toView, url) {
    if (prefersReducedMotion() || !from || !url) return;
    document.querySelectorAll(".botdee-photo-flyout").forEach(node => node.remove());
    const fly = document.createElement("div");
    fly.className = "botdee-photo-flyout";
    fly.setAttribute("aria-hidden", "true");
    Object.assign(fly.style, {
      left: `${Math.round(from.left)}px`,
      top: `${Math.round(from.top)}px`,
      width: `${Math.round(from.w)}px`,
      height: `${Math.round(from.h)}px`
    });
    const img = document.createElement("img");
    img.src = url;
    img.alt = "";
    img.referrerPolicy = "no-referrer";
    fly.appendChild(img);
    document.body.appendChild(fly);
    const finish = () => { try { fly.remove(); } catch (_) {} };
    if (typeof fly.animate === "function") {
      const anim = fly.animate([
        {left: `${Math.round(from.left)}px`, top: `${Math.round(from.top)}px`, width: `${Math.round(from.w)}px`, height: `${Math.round(from.h)}px`, opacity: 1, offset: 0},
        {left: `${Math.round(toView.left)}px`, top: `${Math.round(toView.top)}px`, width: `${Math.round(toView.w)}px`, height: `${Math.round(toView.h)}px`, opacity: 0.15, offset: 1}
      ], {duration: PHOTO_FLY_MS, easing: "cubic-bezier(0.2, 0.85, 0.2, 1)", fill: "forwards"});
      anim.addEventListener("finish", finish);
      anim.addEventListener("cancel", finish);
    } else {
      fly.classList.add("is-popping");
    }
    setTimeout(finish, PHOTO_FLY_MS + 80);
  }

  function animatePhotoPopout(win, from, to) {
    if (!win || win.closed) return;
    const reduced = prefersReducedMotion();
    const apply = (box) => {
      try {
        win.resizeTo(Math.max(160, Math.round(box.w)), Math.max(160, Math.round(box.h)));
        win.moveTo(Math.round(box.x), Math.round(box.y));
      } catch (_) {}
    };
    if (reduced) {
      apply(to);
      return;
    }
    const t0 = (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now();
    const ease = p => 1 - Math.pow(1 - p, 3);
    const frame = now => {
      if (!win || win.closed) return;
      const elapsed = Math.max(0, now - t0);
      const p = ease(Math.min(1, elapsed / PHOTO_GROW_MS));
      apply({
        w: from.w + (to.w - from.w) * p,
        h: from.h + (to.h - from.h) * p,
        x: from.x + (to.x - from.x) * p,
        y: from.y + (to.y - from.y) * p
      });
      if (p < 1) requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }

  function closePhotoViewer() {
    document.querySelectorAll(".botdee-photo-flyout").forEach(node => node.remove());
    const win = photoPopoutWin;
    photoPopoutWin = null;
    if (win && !win.closed) {
      try { win.close(); } catch (_) {}
    }
  }

  function openPhotoViewer(items, startIndex, sourceEl) {
    const list = (Array.isArray(items) ? items : []).filter(item => isAllowedPhotoUrl(item?.url));
    if (!list.length) return;
    const index = Math.max(0, Math.min(Number(startIndex) || 0, list.length - 1));
    const from = sourceBox(sourceEl);
    const to = targetPopupBox();
    const payload = {
      items: list.map(item => ({url: item.url, alt: String(item.alt || "").slice(0, 80)})),
      index,
      labels: {
        title: t("botdee.photoDialog", "Enlarged photo"),
        close: t("botdee.photoClose", "Close"),
        prev: t("botdee.photoPrev", "Previous photo"),
        next: t("botdee.photoNext", "Next photo")
      }
    };
    storePhotoPopoutPayload(payload);
    let href = "./botdee-photo-popout.html";
    try { href = new URL("botdee-photo-popout.html", location.href).href; } catch (_) {}
    closePhotoViewer();
    let win = null;
    try { win = window.open(href, PHOTO_POPOUT_NAME, photoPopoutFeatures(from)); } catch (_) { win = null; }
    playPhotoFlyout(from, targetViewBox(to), list[index].url);
    if (!win) {
      setStatus(t("botdee.photoPopoutBlocked", "Allow pop-up windows to enlarge the photo. The chat stays behind."));
      return;
    }
    photoPopoutWin = win;
    animatePhotoPopout(win, from, to);
    try { win.focus(); } catch (_) {}
  }

  function appendPhotoGallery(article, media) {
    if (!Array.isArray(media) || !media.length) return;
    const gallery = document.createElement("div");
    gallery.className = "botdee-photo-gallery";
    gallery.setAttribute("role", "list");
    media.forEach((item, index) => {
      const figure = document.createElement("figure");
      figure.className = "botdee-photo";
      figure.setAttribute("role", "listitem");
      const button = document.createElement("button");
      button.type = "button";
      button.className = "botdee-photo-open";
      button.setAttribute("aria-label", t("botdee.photoEnlarge", "Enlarge photo"));
      const img = document.createElement("img");
      img.src = item.url;
      img.alt = item.alt || "";
      img.loading = "lazy";
      img.decoding = "async";
      img.referrerPolicy = "no-referrer";
      button.appendChild(img);
      button.addEventListener("click", event => openPhotoViewer(media, index, event.currentTarget));
      figure.appendChild(button);
      gallery.appendChild(figure);
    });
    article.appendChild(gallery);
  }

  /* s3.4.011: rough patron location for "closest venues" (Room SMARTreservation with no venue named).
     Same order as venue search: GPS (only when the patron already allowed it, so the chat never prompts),
     then the IP estimate. Sent with each turn; the server rounds it and does not store it. */
  let chatGeo = null;
  let chatGeoPending = null;

  async function gpsAlreadyAllowed() {
    try {
      const status = await global.navigator?.permissions?.query?.({name: "geolocation"});
      return !!status && status.state === "granted";
    } catch (_) {
      return false;
    }
  }

  function warmChatGeo() {
    const Geo = global.FLOQRGeoSearch;
    if (chatGeo || chatGeoPending || !Geo?.resolveUserLocation) return chatGeoPending;
    chatGeoPending = (async () => {
      try {
        const allowed = await gpsAlreadyAllowed();
        const where = await Geo.resolveUserLocation({
          geolocation: allowed ? global.navigator?.geolocation : null,
          onLateGps: () => { chatGeo = null; chatGeoPending = null; warmChatGeo(); }
        });
        if (where && Number.isFinite(where.latitude) && Number.isFinite(where.longitude)) {
          chatGeo = {lat: where.latitude, lng: where.longitude, source: where.source};
        }
      } catch (_) { /* location is optional */ }
      chatGeoPending = null;
      return chatGeo;
    })();
    return chatGeoPending;
  }

  function chatGeoForTurn() {
    if (!chatGeo) warmChatGeo();
    return chatGeo || undefined;
  }

  function offerText(place, entity) {
    if (entity) return t("botdee.offer.entity", "Want to see the SMARTview card for {name}?").replace("{name}", String(place || ""));
    return t("botdee.offer.place", "Want to see a Place SMARTview for {place}?").replace("{place}", String(place || ""));
  }

  /* Offer-first: two compact answers under the offer bubble. Typing or saying yes / no works the same way. */
  function appendOfferChips(offer) {
    appendYesNoChips("", offerText(offer.place, offer.entity));
  }

  /** A booking date in the patron's own language, always with the year: "January 7, 2027". */
  function bookingDateText(key, iso, fallback) {
    const day = new Date(`${iso}T12:00:00Z`);
    if (Number.isNaN(day.getTime())) return t(key, fallback);
    let date = iso;
    try {
      date = new Intl.DateTimeFormat(currentUiLanguage() || "en", {timeZone: "UTC", month: "long", day: "numeric", year: "numeric"}).format(day)
        .replace(/\s*г\.$/, "");
    } catch (_) {}
    return t(key, fallback).replace("{date}", date);
  }

  /** Yes / No, thanks under BOT DEE's last bubble. */
  function appendYesNoChips(extraClass, label) {
    const log = byId("botDeeTranscript");
    const bubbles = log ? log.querySelectorAll(".botdee-msg-bot .botdee-bubble-bot") : [];
    const bubble = bubbles.length ? bubbles[bubbles.length - 1] : null;
    if (!bubble || bubble.querySelector(".botdee-offer-chips")) return;
    const row = document.createElement("div");
    row.className = `botdee-offer-chips ${extraClass || ""}`.trim();
    row.setAttribute("role", "group");
    row.setAttribute("aria-label", label);
    [["botdee.offer.yes", "Yes"], ["botdee.offer.no", "No, thanks"]].forEach(([key, fallback]) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "botdee-offer-chip";
      const text = t(key, fallback);
      button.textContent = text;
      button.addEventListener("click", () => {
        row.querySelectorAll("button").forEach(b => { b.disabled = true; });
        sendMessage(text);
      });
      row.appendChild(button);
    });
    bubble.appendChild(row);
  }

  function appendBubble(role, text, results, media, smartViews, peopleSearch, extra) {
    const log = byId("botDeeTranscript");
    if (!log) return;
    const isUser = role === "user";
    const opts = extra && typeof extra === "object" ? extra : {};
    const row = document.createElement("div");
    row.className = `botdee-msg botdee-msg-${isUser ? "user" : "bot"}`;

    /* s3.4.011: no repeated BOT DEE icon per reply. Bot bubbles sit on the left with a speech tail. */
    const article = document.createElement("article");
    article.className = `botdee-bubble botdee-bubble-${isUser ? "user" : "bot"}`;
    article.setAttribute("data-role", isUser ? "user" : "bot");
    if (!isUser) {
      article.setAttribute("aria-label", "BOT DEE");
      const tail = document.createElement("span");
      tail.className = "botdee-bubble-tail";
      tail.setAttribute("aria-hidden", "true");
      article.appendChild(tail);
    }
    const appendText = () => {
      if (!text) return;
      const body = document.createElement("div");
      body.className = "botdee-bubble-text";
      body.textContent = text;
      article.appendChild(body);
    };
    let inlineViews = Array.isArray(smartViews) ? smartViews : [];
    if (!isUser && global.FLOQRBotDeeSmartView?.applyShoutOutPreviewFromViews) {
      const split = global.FLOQRBotDeeSmartView.applyShoutOutPreviewFromViews(inlineViews);
      inlineViews = Array.isArray(split?.inline) ? split.inline : inlineViews;
    }
    if (!isUser && global.FLOQRBotDeeSmartView?.applyVipPreviewFromViews) {
      const split = global.FLOQRBotDeeSmartView.applyVipPreviewFromViews(inlineViews);
      inlineViews = Array.isArray(split?.inline) ? split.inline : inlineViews;
    }
    const placeOnly = !isUser && inlineViews.length
      && inlineViews.every(view => view && view.kind === "venue");
    const cardsFirst = opts.replyAfterCards === true || placeOnly;
    const mountCards = () => {
      if (isUser || !inlineViews.length || !global.FLOQRBotDeeSmartView?.mount) return;
      const host = document.createElement("div");
      host.className = "botdee-sv-host";
      article.appendChild(host);
      global.FLOQRBotDeeSmartView.mount(host, inlineViews, peopleSearch);
    };
    if (cardsFirst) mountCards();
    else appendText();
    if (!isUser) appendPhotoGallery(article, media);
    // Web answers beta: a fixed placeholder; the full Gemini answer opens in a pop-out layer.
    if (!isUser && opts.webAnswerId) {
      global.FLOQRBotDeeWebAnswer?.appendPlaceholder?.(article, opts.webAnswerId, opts.webAnswer || null);
    }
    if (Array.isArray(results) && results.length) {
      const list = document.createElement("ul");
      list.className = "botdee-result-links";
      results.slice(0, 6).forEach(rowResult => {
        const li = document.createElement("li");
        const a = document.createElement("a");
        a.href = rowResult.href || "./";
        a.textContent = rowResult.label || rowResult.sourceId || "Open";
        a.className = "botdee-result-link";
        li.appendChild(a);
        if (rowResult.blurb) {
          const span = document.createElement("span");
          span.className = "botdee-result-blurb";
          span.textContent = rowResult.blurb;
          li.appendChild(span);
        }
        list.appendChild(li);
      });
      article.appendChild(list);
    }
    if (cardsFirst) appendText();
    else mountCards();
    row.appendChild(article);
    log.appendChild(row);
    scrollTranscriptToLatest();
  }

  function scrollTranscriptToLatest() {
    const log = byId("botDeeTranscript");
    if (!log) return;
    const last = log.lastElementChild;
    const card = last?.querySelector(".botdee-sv-people, .botdee-sv-version, .botdee-sv-room, .botdee-sv-shoutout");
    if (last && card && card.scrollHeight > log.clientHeight * 0.85) {
      const logBox = log.getBoundingClientRect();
      const lastBox = last.getBoundingClientRect();
      log.scrollTop += lastBox.top - logBox.top;
      return;
    }
    log.scrollTop = log.scrollHeight;
  }

  function setBusy(busy, keepTyping) {
    const form = byId("botDeeChatForm");
    const input = byId("botDeeChatInput");
    const send = byId("botDeeChatSend");
    answerInFlight = !!(busy && keepTyping);
    if (form) form.setAttribute("aria-busy", busy ? "true" : "false");
    if (input) input.disabled = !!busy && !keepTyping;
    if (send) send.disabled = !!busy && !keepTyping;
  }

  const QUEUE_YES = /^(?:yes|yeah|yep|yup|sure|ok|okay|please|go ahead|yes please|oui|ouais|bien sûr|bien sur|ja|jawohl|gerne|klar|ja bitte|sí|si|claro|vale|por favor|dale|graag|zeker|ja graag|да|ага|конечно|давай|sì|certo|sim|pode|ναι|βεβαίως|βεβαια|εντάξει|tak|jasne|pewnie|proszę|prosze|نعم|أجل|اجل|طبعا|نعم من فضلك)$/;

  function isQueueYes(raw) {
    const q = String(raw || "").toLowerCase().replace(/[.,!?¿¡;:'"“”…]+/g, " ").replace(/\s+/g, " ").trim();
    return q.length > 0 && q.length <= 40 && QUEUE_YES.test(q);
  }

  /** Typed while BOT DEE is still answering: show it, queue it, say the hold line once. */
  function queueWhileAnswering(raw) {
    const text = String(raw || "").replace(/\s+/g, " ").trim().slice(0, 2000);
    if (!text) return {reply: ""};
    const input = byId("botDeeChatInput");
    if (input) input.value = "";
    appendBubble("user", text);
    visitLiveTurns.push({role: "user", text, conversationId: liveConversationId});
    queuedTyped.push(text);
    if (!queuedHoldShown) {
      queuedHoldShown = true;
      appendBubble("bot", t("botdee.queueHold", "One moment please, I'm working on answering your first question. Please ask again when I'm done, or I will respond once I am done."));
    }
    return {reply: "", queued: true};
  }

  /** After the first answer: BOT DEE restates, in its own words, what was typed meanwhile and asks if it is still wanted. */
  async function recapQueuedTyped(queued) {
    pendingQueued = queued.slice();
    setStatus(t("botdee.chatThinking", "BOT DEE is thinking…"));
    let reply = "";
    try {
      const fn = callable("recapBotDeeQueued");
      if (fn) reply = String(((await fn({queued, uiLanguage: currentUiLanguage()}))?.data || {}).reply || "").trim();
    } catch (error) {
      console.warn("BOT DEE queue recap failed", String(error?.code || "error"));
    }
    if (!reply) reply = t("botdee.queueRecapFallback", "While I was answering your first question, you sent another message. Do you still want an answer to it?");
    appendBubble("bot", reply);
    visitLiveTurns.push({role: "model", text: reply, conversationId: liveConversationId});
    setStatus("");
  }

  function setStatus(message) {
    const el = byId("botDeeChatStatus");
    if (el) el.textContent = message || "";
  }

  function pushHistory(role, text, quiet) {
    history.push(quiet ? {role, text, quiet: true} : {role, text});
    while (history.length > MAX_HISTORY) history.shift();
  }

  function clearIdleTimer() {
    if (idleTimer) {
      clearTimeout(idleTimer);
      idleTimer = null;
    }
  }

  function endConversation(reason) {
    clearIdleTimer();
    if (phase === "ended") return;
    const recapTurns = history.slice();
    phase = "ended";
    // SMARTview minis beta: used minis are recallable only for this BOT DEE session.
    try { global.dispatchEvent(new CustomEvent("floqr-botdee-session-ended", {detail: {reason}})); } catch (_) {}
    // Guests stay ephemeral. Signed-in durable retrieve is server-side; keep local
    // turns so in-tab recap can skip the post-pause hello.
    if (!durableEnabled) history.length = 0;
    if (reason !== "silent") {
      const reply = idleEndedReply();
      appendBubble("bot", reply);
      if (durableEnabled) maybeRecap(recapTurns);
    }
  }

  function hasOpenWorkflow() {
    const shout = byId("botDeeShoutOutPreviewDock");
    if (shout && !shout.hidden && (shout.querySelector(".botdee-sv-shoutout") || shout.querySelector("[data-dock-link]"))) return true;
    const vip = byId("botDeeVipPreviewDock");
    // s3.4.012: the dock is a one-line "VIP reserV · Tap to open" link while the card sits in its layer.
    // A live dock of either shape is an open reservation — do not pause the chat under the patron.
    if (vip && !vip.hidden && (vip.querySelector(".botdee-sv-vip") || vip.querySelector("[data-dock-link]"))) return true;
    if (global.FLOQRBotDeeSmartView?.sessionPopoutOpen?.()) return true;
    if (document.querySelector(".botdee-card-pop")) return true;
    try {
      if (document.querySelector(".botdee-sv-room[data-rs-active='1']")) return true;
    } catch (_) {}
    return false;
  }

  function armIdleTimer(overrideMs) {
    clearIdleTimer();
    // fresh (welcome painted) and active both idle-out; ended stays quiet.
    if (phase === "ended") return;
    const ms = overrideMs != null
      ? Math.max(0, Number(overrideMs) || 0)
      : clampIdleSeconds(idleSeconds) * 1000;
    idleTimer = setTimeout(() => {
      if (hasOpenWorkflow()) {
        armIdleTimer();
        return;
      }
      endConversation("idle");
    }, ms);
  }

  function markActive() {
    phase = "active";
    armIdleTimer();
  }

  async function loadIdleSettings() {
    if (settingsLoaded) return idleSeconds;
    settingsLoaded = true;
    try {
      if (!global.firebase?.firestore || !global.firebase.apps?.length) return idleSeconds;
      const snap = await global.firebase.app().firestore().doc("botDeeSettings/default").get();
      if (snap.exists) {
        idleSeconds = clampIdleSeconds(snap.data()?.conversationIdleSeconds);
      }
    } catch (error) {
      console.warn("BOT DEE idle settings load failed", error?.message || error);
    }
    return idleSeconds;
  }

  function localBotReply(text, {resuming}) {
    if (isPrivilegeAskPrompt(text)) return privilegeRefuseReply();
    if (isIdentityPrompt(text)) return identityReply();
    if (isVersionPrompt(text)) return versionReply(text);
    if (isPrivacyPrompt(text)) return privacyReply();
    if (isHelpPrompt(text)) return helpReply();
    if (isAckPrompt(text)) return ackReply(text);
    if (isMoodPrompt(text)) return moodReply();
    if (isChitchatPrompt(text)) {
      // Offer-help only after an idle/farewell resume — welcome already asked once.
      if (resuming) return resumeReply();
      return stillHereReply();
    }
    return null;
  }

  function clearSay(key, fallback) {
    const reply = t(key, fallback);
    appendBubble("bot", reply);
    return {reply};
  }

  /** "Clr" (ADR 0046): ask, then on a yes save this chat and start a new one. Never sent to the AI or stored.
      Returns {reply}, or null when the message is not about clearing. */
  async function handleClear(text) {
    const clr = global.FLOQRBotDeeClear;
    if (!clr) return null;
    const answer = clearAsked
      ? clr.classifyAnswer(text, {yes: t("botdee.offer.yes", "Yes"), no: t("botdee.offer.no", "No, thanks")})
      : "";
    if (clearAsked && !answer && !clr.isClearCommand(text)) {
      clearAsked = false; // they moved on: nothing is cleared
      disableClearChips();
      return null;
    }
    if (!clearAsked && !clr.isClearCommand(text)) return null;
    appendBubble("user", text);
    setChatsOpen(false);
    disableClearChips();
    if (!answer) {
      if (!history.length && !olderSeq) {
        wipeTranscript();
        return clearSay("botdee.clear.empty", "This chat is already clear. What's next?");
      }
      clearAsked = true;
      const asked = durableEnabled
        ? clearSay("botdee.clear.ask", "Clear this chat? I'll save it under Chats and start a new one. Anything unfinished, like an order, starts over. Yes or no?")
        : clearSay("botdee.clear.askUnsaved", "Clear this chat? It isn't saved, so it will be gone. Yes or no?");
      appendYesNoChips("botdee-clear-chips", asked.reply);
      return asked;
    }
    clearAsked = false;
    if (answer === "no") return clearSay("botdee.clear.kept", "Okay, nothing cleared. Where were we?");
    return saveAndStartFresh();
  }

  /** Shared by Clr (after a yes) and the New chat button. Nothing is cleared unless the chat was saved first. */
  async function saveAndStartFresh() {
    if (!durableEnabled) {
      freshChat(mintConversationId());
      return clearSay("botdee.clear.doneUnsaved", "All clear. What's next?");
    }
    setBusy(true);
    try {
      const data = (await callable("clearBotDeeChat")({conversationId: mintConversationId()}))?.data || {};
      if (data.reason === "room") {
        return clearSay("botdee.clear.room", "You're in a group chat. Leave the room first, then type Clr.");
      }
      if (data.ok !== true) throw new Error("not cleared");
      freshChat(data.conversationId);
      savedChats = Array.isArray(data.savedChats) ? data.savedChats : savedChats;
      olderChats = data.olderChats === true;
      if (data.chatTitles) applyChatTitles(data.chatTitles);
      renderChatsList();
      if (data.saved === false) return clearSay("botdee.clear.doneUnsaved", "All clear. What's next?");
      return clearSay("botdee.clear.done", "All clear. Your last chat is saved under Chats. What's next?");
    } catch (error) {
      console.warn("BOT DEE clear failed", error?.message || error);
      return clearSay("botdee.clear.failed", "I couldn't save this chat, so I didn't clear it. Try again in a moment.");
    } finally {
      setBusy(false);
    }
  }

  function disableClearChips() {
    document.querySelectorAll(".botdee-clear-chips button").forEach(b => { b.disabled = true; });
  }

  function wipeTranscript() {
    const log = byId("botDeeTranscript");
    if (log) log.innerHTML = "";
    global.FLOQRBotDeeSmartView?.clearShoutOutPreviewDock?.();
    global.FLOQRBotDeeSmartView?.clearVipPreviewDock?.();
  }

  /** Same session, new chat: nothing from the old one stays on screen or in this browser's context. */
  function freshChat(conversationId) {
    wipeTranscript();
    history.length = 0;
    visitLiveTurns = [];
    storedTurns = [];
    storedArchiveTurns = [];
    olderSeq = 0;
    lastVipSummaryKey = "";
    liveConversationId = clipConversationId(conversationId) || mintConversationId();
    storedConversationId = liveConversationId;
    phase = "fresh";
    setStatus("");
    armIdleTimer();
  }

  async function sendMessage(raw, opts) {
    // BOT DEE Voice beta: Gemini Live's ask_botdee tool sends the spoken request here so voice and typing
    // share one pipeline (gates, cards, rooms, durable thread). Returns {reply} for Live to speak.
    const voiceTurn = !!(opts && opts.source === "voice");
    // s3.4.013: VIP reserV card selections (night, area, table, party) run quietly: no value-only bubble,
    // no per-step reply. BOT DEE posts one key/value summary once night, table and party are all set.
    const quietTurn = !!(opts && opts.quiet === true && !voiceTurn);
    if (!voiceTurn && !quietTurn && answerInFlight && !restoreInFlight) return queueWhileAnswering(raw);
    if (restoreInFlight || byId("botDeeChatForm")?.getAttribute("aria-busy") === "true") return {reply: "", busy: true};
    // Keep intentional Shift+Enter newlines; collapse runs of spaces/tabs only.
    let text = String(raw || "")
      .replace(/[ \t]+\n/g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .replace(/[ \t]{2,}/g, " ")
      .trim()
      .slice(0, 2000);
    if (!text) return {reply: ""};
    // s3.6.032: BOT DEE asked "do you still want an answer?" about what was typed meanwhile. A yes sends those words as the question.
    let queuedAnswerText = "";
    if (!voiceTurn && !quietTurn && pendingQueued.length) {
      if (isQueueYes(text)) queuedAnswerText = pendingQueued.join(" ").slice(0, 2000);
      pendingQueued = [];
    }
    if (global.FLOQRBotDeePersonalization?.interceptSend?.(text)) {
      const inputEl = byId("botDeeChatInput");
      if (inputEl) inputEl.value = "";
      return {reply: ""};
    }
    const input = byId("botDeeChatInput");
    if (input && !voiceTurn) input.value = "";

    if (!quietTurn) {
      const cleared = await handleClear(text);
      if (cleared) {
        if (!voiceTurn) focusComposerUnlessPopout();
        return cleared;
      }
    }

    const resuming = phase === "ended";
    if (resuming) {
      // Lease ended (pause bubble). Durable retrieve is on the server; do not wipe it.
      phase = "fresh";
      liveConversationId = mintConversationId();
    } else if (!liveConversationId) {
      liveConversationId = storedConversationId || mintConversationId();
    }

    if (!quietTurn) appendBubble("user", text);
    pushHistory("user", text, quietTurn);
    if (!quietTurn) visitLiveTurns.push({role: "user", text, conversationId: liveConversationId});
    // The patron's "yes" is shown as typed; the queued words go to BOT DEE as the real question.
    if (queuedAnswerText) text = queuedAnswerText;
    setChatsOpen(false);
    renderChatsList();

    // Local chatbot first only when durable threads are off (old Functions / flag 0).
    // Durable path always hits executeBotSession so refresh / another phone can resume.
    // Version always uses executeBotSession — localVersionPayload is Degraded by design
    // (Functions/Gemini not in that request) and would lie next to a live ShoutOut draft.
    // A goodbye on a voice call goes to the server, which answers with the close action (s3.4.032 #250 fix).
    // "Good night" is a goodbye there too, though the local path reads it as a greeting.
    const voiceGoodbye = voiceTurn && (isFarewellPrompt(text) || /^(?:good ?night|night night|nighty night)\b/.test(normalizeChat(text)));
    if (!durableEnabled && !voiceGoodbye && classifyPeopleSearchIntent(text).intent === "none" && (isPrivilegeAskPrompt(text) || isAckPrompt(text) || isChitchatPrompt(text) || isIdentityPrompt(text) || isFeaturesSmartViewPrompt(text) || isHelpPrompt(text) || isPrivacyPrompt(text) || isRoomSmartViewPrompt(text))) {
      const roomSession = !isFeaturesSmartViewPrompt(text) && !isHelpPrompt(text) && !isPrivacyPrompt(text)
        ? buildLocalRoomSession(text)
        : null;
      const featureCatalog = isFeaturesSmartViewPrompt(text)
        ? (global.__FLOQR_FEATURES_SMARTVIEW_CATALOG || await loadFeaturesCatalog())
        : null;
      const featurePack = isFeaturesSmartViewPrompt(text) && global.FLOQRFeaturesSmartViewCore && featureCatalog
        ? global.FLOQRFeaturesSmartViewCore.buildSmartView(featureCatalog, text, {role: "patron"})
        : null;
      const reply = roomSession
        ? roomReplyText(roomSession)
        : (featurePack ? featurePack.reply : localBotReply(text, {resuming}));
      const featureViews = featurePack && featurePack.smartViews ? featurePack.smartViews : [];
      const roomViews = roomSession ? ensureRoomSmartViews(text, roomSession.smartViews || []) : [];
      if (roomViews.some(row => row && row.kind === "botDeeRoom")) {
        global.FLOQRBotDeeSmartView?.armRoomPopout?.();
      }
      appendBubble("bot", reply, [], [], featureViews.concat(roomViews));
      pushHistory("model", reply);
      visitLiveTurns.push({role: "model", text: reply, conversationId: liveConversationId});
      setStatus("");
      if (isFarewellPrompt(text)) {
        endConversation("silent");
      } else {
        markActive();
      }
      if (!voiceTurn) focusComposerUnlessPopout();
      return {reply};
    }

    // Substantive restart after idle (memory-only): one short welcome-back, then answer.
    if (!durableEnabled && resuming && !(isAckPrompt(text) || isChitchatPrompt(text) || isIdentityPrompt(text) || isVersionPrompt(text) || isHelpPrompt(text))) {
      const hello = resumeReply();
      appendBubble("bot", hello);
      pushHistory("model", hello);
    }

    markActive();
    setBusy(true, true);
    setStatus(t("botdee.chatThinking", "BOT DEE is thinking…"));

    const fn = callable("executeBotSession");
    if (!fn) {
      setBusy(false);
      setStatus("");
      const fallback = t("botdee.chatOffline", "Chat is unavailable right now. Try again in a moment.");
      appendBubble("bot", fallback);
      return {reply: fallback, error: true};
    }

    let result = {reply: ""};
    try {
      const payload = {
        message: text,
        history: history.slice(0, -1).map(row => ({role: row.role, text: row.text})),
        threadId: threadId || undefined,
        conversationId: liveConversationId || undefined,
        uiLanguage: currentUiLanguage(),
        localNow: localNowForTurn(),
        roomSmartViewDeclined: loadRoomDeclined(),
        joinToken: pendingJoinToken || undefined,
        roomId: pendingJoinRoomId || undefined,
        cityCatalogRevision: BOTDEE_PLACE_CATALOG_REVISION,
        geo: chatGeoForTurn(),
        inputChannel: voiceTurn ? "voice" : undefined,
        // s3.4.021 BOT DEE Vision: one camera snapshot (raw base64 JPEG) on a cloned-voice turn. Never stored.
        visionFrame: voiceTurn && typeof opts?.visionFrame === "string" && opts.visionFrame ? opts.visionFrame : undefined,
        quiet: quietTurn || undefined
      };
      const rawData = (await fn(payload))?.data || {};
      applyServerCityCatalog(rawData.cityCatalog);
      pendingJoinToken = "";
      pendingJoinRoomId = "";
      applyHasUsed(rawData, 1);
      const data = await ensurePeopleSmartViews(text, rawData);
      // Owner diagnostics (?diag=1 only): the last reply's counts-only lookup note, readable as window.__botDeeLastDiag.
      if (/[?&]diag=1(&|$)/.test(String(window.location && window.location.search || ""))) window.__botDeeLastDiag = {provider: rawData.provider, entityDiag: rawData.entityDiag || null};
      const media = mergeMedia(data.media, harvestMediaFromText(data.reply));
      const peopleSearch = data.peopleSearch || null;
      const roomView = Array.isArray(data.smartViews)
        ? data.smartViews.find(row => row && row.kind === "botDeeRoom")
        : null;
      if (isFeaturesSmartViewPrompt(text) && !global.__FLOQR_FEATURES_SMARTVIEW_CATALOG) {
        await loadFeaturesCatalog();
      }
      const views = ensureFeaturesSmartViews(text, ensureVersionSmartViews(text, ensureRoomSmartViews(text, data.smartViews)));
      if (views.some(row => row && row.kind === "botDeeRoom")) {
        global.FLOQRBotDeeSmartView?.armRoomPopout?.();
      }
      const versionCardOnly = isVersionSmartViewAlias(text)
        && views.some(row => row && row.kind === "botDeeVersion");
      const peopleCard = hasPeopleSmartView(views);
      const replyVarsOk = data.replyVars && typeof data.replyVars === "object" && !Array.isArray(data.replyVars)
        && Object.keys(data.replyVars).length > 0;
      const plainReply = displayReply(data.reply);
      const offer = data.offer && data.offer.kind === "place" && data.offer.place ? data.offer : null;
      // "Do you mean January 7, 2027?" and the answers to it. A venue line in front keeps BOT DEE's own text.
      const dateKey = /^botdee\.(?:rsv\.(?:date|party)|so\.templateAsk)/.test(String(data.replyKey || "")) ? String(data.replyKey) : "";
      const askDate = data.offer?.kind === "bookingDate";
      const reply = versionCardOnly
        ? ""
        : offer
          ? offerText(offer.place, offer.entity)
        : dateKey
          ? bookingDateText(dateKey, data.replyVars?.date || "", plainReply)
            .replace(/\{(table|max|party|names)\}/g, (_, name) => String(data.replyVars?.[name] || ""))
        : String(data.replyKey || "").startsWith("botdee.music.")
          ? t(data.replyKey, replyVarsOk ? data.replyVars : plainReply)
        : peopleSearch?.replyKey
          ? t(peopleSearch.replyKey, plainReply)
          : plainReply
            ? plainReply
            : (data.replyKey && replyVarsOk)
              ? t(data.replyKey, data.replyVars)
              : (data.replyKey || roomView?.replyKey)
                ? t(data.replyKey || roomView.replyKey, plainReply)
                : (peopleCard && looksLikeProfileFieldDump(data.reply)
                  ? t("botdee.sc.oneResult", "Here is their SMARTview.")
                  : plainReply);
      if (data.shoutOutPreview === "closed") {
        global.FLOQRBotDeeSmartView?.clearShoutOutPreviewDock?.();
      }
      if (global.FLOQRHelpLoader && typeof global.FLOQRHelpLoader.ensure === "function" && currentUiLanguage() !== "en") {
        try { await global.FLOQRHelpLoader.ensure(); } catch (error) {}
      }
      const webAnswer = data.webAnswer && typeof data.webAnswer === "object" ? data.webAnswer : null;
      const quietVip = quietTurn ? global.FLOQRBotDeeSmartView?.vipViewFromViews?.(views) : null;
      if (quietVip) {
        // The card itself shows the new state; the chat only gets the summary line once all choices are made.
        global.FLOQRBotDeeSmartView?.applyVipPreviewFromViews?.(views);
        postVipSummary(quietVip);
        result = {reply, quiet: true};
      } else {
        appendBubble("bot", reply, localizeResults(peopleCard ? [] : data.results), media, views, peopleSearch, {
          replyAfterCards: data.replyAfterCards === true,
          webAnswerId: webAnswer ? webAnswer.answerId : "",
          webAnswer
        });
        result = {
          reply,
          cards: views.length + (Array.isArray(data.results) ? data.results.length : 0),
          // s3.4.032: a voice goodbye asks the voice layer to end the call after a few seconds of silence.
          voiceAction: voiceTurn && data.voiceAction && data.voiceAction.type === "close" ? data.voiceAction : null
        };
      }
      if (roomView && roomView.roomId) startGroupSessionPoll(roomView.roomId);
      // The offer is recognised on the next turn from BOT DEE's own English reply, so keep that text in history.
      pushHistory("model", offer || dateKey ? String(data.reply || reply) : reply, !!quietVip);
      if (offer && !quietVip) appendOfferChips(offer);
      if (askDate && !quietVip) appendYesNoChips("", reply);
      if (reply && !quietVip) {
        const liveTurn = {role: "model", text: reply, conversationId: liveConversationId};
        if (webAnswer && webAnswer.answerId) liveTurn.webAnswerId = webAnswer.answerId;
        visitLiveTurns.push(liveTurn);
      }
      if (data.conversationId && /^cv_[0-9a-f]{32}$/.test(String(data.conversationId))) {
        liveConversationId = String(data.conversationId);
        visitLiveTurns.forEach(row => {
          if (row && !row.conversationId) row.conversationId = liveConversationId;
        });
      }
      if (data.threadId) threadId = String(data.threadId);
      if (data.durable === true) durableEnabled = true;
      if (data.durable === false) durableEnabled = false;
      if (data.conversationIdleSeconds) idleSeconds = clampIdleSeconds(data.conversationIdleSeconds);
      setStatus("");
      if (isFarewellPrompt(text)) {
        endConversation("silent");
      } else {
        armIdleTimer();
      }
    } catch (error) {
      const code = String(error?.code || "");
      let msg = t("botdee.chatError", "BOT DEE could not answer. Try again in a moment.");
      if (code.includes("unauthenticated")) {
        msg = t("botdee.chatSignIn", "Sign in to chat with BOT DEE.");
      } else if (code.includes("failed-precondition")) {
        msg = t("botdee.chatFeatureOff", "BOT DEE is not available on your account yet.");
      }
      appendBubble("bot", msg);
      setStatus("");
      console.warn("BOT DEE chat failed", code || error?.message || error);
      result = {reply: msg, error: true};
    } finally {
      setBusy(false);
      if (!voiceTurn) focusComposerUnlessPopout();
      if (queuedTyped.length) {
        const queued = queuedTyped.splice(0);
        queuedHoldShown = false;
        global.setTimeout(() => { recapQueuedTyped(queued); }, 0);
      }
    }
    return result;
  }

  let lastVipSummaryKey = "";

  /** One "Night: … · Table: … · Party: …" line for the patron's VIP reserV choices (not repeated). */
  function postVipSummary(vipView) {
    const summary = global.FLOQRBotDeeSmartView?.vipSelectionSummary?.(vipView);
    if (!summary || summary.key === lastVipSummaryKey) return false;
    lastVipSummaryKey = summary.key;
    appendBubble("user", summary.text);
    visitLiveTurns.push({role: "user", text: summary.text, conversationId: liveConversationId});
    return true;
  }

  function focusComposerUnlessPopout() {
    if (global.FLOQRBotDeeSmartView?.sessionPopoutOpen?.()) return;
    byId("botDeeChatInput")?.focus();
  }

  function bindForm() {
    const form = byId("botDeeChatForm");
    const input = byId("botDeeChatInput");
    form?.addEventListener("submit", event => {
      event.preventDefault();
      sendMessage(input?.value);
    });
    // Enter = Send · Shift+Enter = new line (chat UX, not a multiline notepad).
    input?.addEventListener("keydown", event => {
      if (event.key !== "Enter" && event.keyCode !== 13) return;
      if (event.shiftKey || event.isComposing || event.keyCode === 229) return;
      event.preventDefault();
      if (form?.getAttribute("aria-busy") === "true" && !answerInFlight) return;
      form?.requestSubmit ? form.requestSubmit() : form?.dispatchEvent(new Event("submit", {cancelable: true, bubbles: true}));
    });
    input?.addEventListener("focus", () => setChatsOpen(false));
  }

  function welcome() {
    const log = byId("botDeeTranscript");
    if (!log || log.childElementCount) return;
    appendBubble("bot", t(
      "botdee.chatWelcome",
      "Hi, I am BOT DEE. How can I help you?"
    ));
    phase = "fresh";
    // Arm idle so an abandoned welcome also ends cleanly.
    armIdleTimer();
    global.FLOQRBotDeePersonalization?.maybeStartSetup?.();
  }

  function isProductCatalogGreeting(raw) {
    const text = String(raw || "").trim();
    if (!text) return false;
    const shout = /shout\s*out/i.test(text);
    const vip = /\bvip\b/i.test(text);
    const floq = /floq\s*cast/i.test(text);
    if (!(shout || vip || floq)) return false;
    if (/i['’]?m bot dee(?:,|\s)/i.test(text) || /your floqr assistant/i.test(text)) return true;
    return shout && vip && floq
      && text.length <= 280
      && /(?:what can i help|how can i help|i can help|let me know)/i.test(text);
  }

  function displayReply(raw) {
    const text = String(raw || "").trim();
    // Server stores English botdee.chatEmpty; live + restore both localize it.
    if (
      !text
      || /could not find a clear match/i.test(text)
      || text === "I am unsure about what happened. Can you please try again or ask the question in another way?"
      || text === "No answer yet — try asking another way."
      || text === "No answer yet — try quick intent search."
    ) {
      return t("botdee.chatEmpty", "I am unsure about what happened. Can you please try again or ask the question in another way?");
    }
    if (text === "No problem. Just ask whenever you want it.") {
      return t("botdee.offer.declined", text);
    }
    if (text === PRIVILEGE_REFUSE_EN || PRIVILEGE_LEAK_RE.test(text)) {
      return privilegeRefuseReply();
    }
    if (isProductCatalogGreeting(text)) {
      const fromPrefs = global.FLOQRBotDeePersonalization?.greetingFor?.();
      if (fromPrefs) return fromPrefs;
      return t("botdee.chatHello", "Good afternoon. How can I help?");
    }
    return stripMarkdownEmphasis(scrubGatedBrands(stripBackendLinks(text)));
  }

  /** Chat bubbles are plain text: drop Gemini's **bold** / __bold__ markers instead of showing asterisks. */
  function stripMarkdownEmphasis(value) {
    return String(value || "")
      .replace(/\*\*([^*\n]+?)\*\*/g, "$1")
      .replace(/__([^_\n]+?)__/g, "$1")
      .replace(/^#{1,6}\s+/gm, "");
  }

  function modelBubbleText(role, raw, media) {
    const rawText = String(raw || "").trim();
    if (role === "model" && !rawText && !media.length) return "";
    if (role === "model" && !rawText) return "";
    return role === "model" ? displayReply(raw) : rawText;
  }

  function cloneTurns(turns) {
    return (Array.isArray(turns) ? turns : [])
      .map(row => {
        const item = {
          role: row?.role === "model" || row?.role === "assistant" ? "model" : "user",
          text: String(row?.text || "").trim(),
          media: Array.isArray(row?.media) ? row.media : undefined,
          seq: row?.seq,
          atMs: row?.atMs
        };
        if (/^wa_[0-9a-f]{24}$/.test(String(row?.webAnswerId || ""))) item.webAnswerId = String(row.webAnswerId);
        if (row?.quiet === true) item.quiet = true;
        const conversationId = clipConversationId(row?.conversationId);
        if (conversationId) item.conversationId = conversationId;
        return item;
      })
      .filter(row => row.text || (row.media && row.media.length));
  }

  function firstUserLine(turns) {
    const row = cloneTurns(turns).find(item => item.role === "user" && item.text);
    return row ? row.text.replace(/\s+/g, " ").slice(0, 72) : "";
  }

  function clipConversationId(raw) {
    const id = String(raw || "").trim();
    return /^cv_[0-9a-f]{32}$/.test(id) ? id : "";
  }

  function mintConversationId() {
    try {
      const bytes = new Uint8Array(16);
      (global.crypto || crypto).getRandomValues(bytes);
      return `cv_${Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("")}`;
    } catch (_) {
      const hex = `${Date.now().toString(16).padStart(12, "0")}${Math.random().toString(16).slice(2)}0000000000000000`;
      return `cv_${hex.slice(0, 32)}`;
    }
  }

  function fnv1a(str, seed) {
    let h = (Number(seed) >>> 0) || 2166136261;
    const s = String(str || "");
    for (let i = 0; i < s.length; i += 1) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h;
  }

  function conversationIdFromFirstUser(text) {
    const line = String(text || "").toLowerCase().replace(/\s+/g, " ").trim().slice(0, 80);
    if (!line) return "";
    const a = fnv1a(line, 2166136261).toString(16).padStart(8, "0");
    const b = fnv1a(line, 0x811c9dc5 ^ 0x01000193).toString(16).padStart(8, "0");
    return `c_${a}${b}`;
  }

  function firstUserText(turns) {
    const row = cloneTurns(turns).find(item => item.role === "user" && item.text);
    return row ? String(row.text).trim() : "";
  }

  function conversationIdFromTurns(turns) {
    const list = cloneTurns(turns);
    for (let i = 0; i < list.length; i += 1) {
      const id = clipConversationId(list[i].conversationId);
      if (id) return id;
    }
    return "";
  }

  function clipChatTitle(raw) {
    return String(raw || "")
      .replace(/[\u0000-\u001f\u007f]/g, "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, CHAT_TITLE_MAX);
  }

  function titleForChat(chatId, fallback) {
    const row = chatTitles && chatTitles[chatId];
    const stored = clipChatTitle(typeof row === "string" ? row : row?.title);
    return stored || fallback || "";
  }

  function applyChatTitles(raw) {
    const src = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
    chatTitles = {};
    Object.keys(src).forEach(id => {
      const title = clipChatTitle(typeof src[id] === "string" ? src[id] : src[id]?.title);
      if (!title) return;
      if (/^cv_[0-9a-f]{32}$/.test(id) || /^c_[0-9a-f]{16}$/.test(id)) {
        chatTitles[id] = {title, updatedAtMs: Number(src[id]?.updatedAtMs) || 0};
      }
    });
    const currentId = storedConversationId || conversationIdFromTurns(storedTurns);
    const archivedId = archiveConversationId || conversationIdFromTurns(storedArchiveTurns);
    const liveId = liveConversationId || conversationIdFromTurns(visitLiveTurns) || currentId;
    const slotIds = {live: liveId, current: currentId, archive: archivedId};
    ["live", "current", "archive"].forEach(slot => {
      const title = clipChatTitle(typeof src[slot] === "string" ? src[slot] : src[slot]?.title);
      const id = slotIds[slot];
      if (!title || !id || chatTitles[id]) return;
      chatTitles[id] = {title, updatedAtMs: Number(src[slot]?.updatedAtMs) || 0};
    });
    const hashTargets = [
      [currentId, storedTurns],
      [archivedId, storedArchiveTurns],
      [liveId, visitLiveTurns]
    ];
    hashTargets.forEach(([id, turns]) => {
      if (!id || chatTitles[id]) return;
      const hashed = conversationIdFromFirstUser(firstUserText(turns));
      const row = hashed && src[hashed];
      const title = clipChatTitle(typeof row === "string" ? row : row?.title);
      if (!title) return;
      chatTitles[id] = {title, updatedAtMs: Number(row?.updatedAtMs) || 0};
    });
  }

  function formatChatWhen(ms) {
    const at = Number(ms) || 0;
    if (!at) return "";
    try {
      return new Date(at).toLocaleString(undefined, {month: "short", day: "numeric"});
    } catch (_) {
      return "";
    }
  }

  function hydrateHistory(turns) {
    history.length = 0;
    cloneTurns(turns).forEach(row => {
      const text = row.role === "model" ? displayReply(row.text) : row.text;
      if (text) pushHistory(row.role, text);
    });
  }

  function restoreTurns(turns) {
    global.FLOQRBotDeeSmartView?.clearShoutOutPreviewDock?.();
    const log = byId("botDeeTranscript");
    if (log) log.innerHTML = "";
    history.length = 0;
    cloneTurns(turns).forEach(row => {
      const text = showTurn(row);
      if (text) pushHistory(row.role, text, row.quiet === true ? true : undefined);
    });
  }

  /** One stored message on screen. Returns its text. */
  function showTurn(row) {
    const media = row.role === "model" ? mergeMedia(row.media, harvestMediaFromText(row.text)) : [];
    const text = modelBubbleText(row.role, row.text, media);
    if (!text && !media.length) return "";
    // s3.4.013: quiet VIP reserV card selections stay in context, not on screen.
    if (row.quiet !== true) {
      appendBubble(row.role === "user" ? "user" : "bot", text, null, media, null, null, {
        webAnswerId: row.role === "model" ? row.webAnswerId || "" : ""
      });
    }
    return text;
  }

  /** "Load more" above the chat (ADR 0046): another 5 days or 2,000 words, only when the patron taps it. */
  function offerOlder(chatId, beforeSeq) {
    const log = byId("botDeeTranscript");
    log?.querySelector(".botdee-older")?.remove();
    if (!log || !beforeSeq) return;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "botdee-offer-chip botdee-older";
    button.textContent = t("botdee.older.more", "Load more");
    button.addEventListener("click", async () => {
      button.disabled = true;
      try {
        const data = (await callable("openBotDeeSavedChat")({chatId, beforeSeq}))?.data || {};
        const shown = [...log.children].filter(node => node !== button);
        const fromBottom = log.scrollHeight - log.scrollTop;
        cloneTurns(data.turns).forEach(showTurn);
        shown.forEach(node => log.appendChild(node));
        offerOlder(chatId, Number(data.olderSeq) || 0);
        log.scrollTop = log.scrollHeight - fromBottom;
      } catch (error) {
        console.warn("BOT DEE older messages failed", error?.message || error);
        button.disabled = false;
        setStatus(t("botdee.older.failed", "Older chat couldn't be loaded. Try again."));
      }
    });
    log.prepend(button);
  }

  function recapStatusLine(turns) {
    const prefs = global.FLOQRBotDeePersonalization;
    if (!prefs || prefs.get?.().remindWhereLeftOff === 0) return "";
    const shown = (Array.isArray(turns) ? turns : []).filter(row => !(row && row.quiet));
    return String(prefs.recapFromTurns?.(shown) || "").trim();
  }

  function landCollapsed(data) {
    global.FLOQRBotDeeSmartView?.clearShoutOutPreviewDock?.();
    const turns = cloneTurns(data.turns);
    const archive = cloneTurns(data.archiveTurns);
    storedTurns = turns.length ? turns : archive;
    storedArchiveTurns = archive;
    storedLastMessageAtMs = Number(data.lastMessageAtMs) || 0;
    storedConversationId = clipConversationId(data.currentConversationId) || conversationIdFromTurns(storedTurns);
    archiveConversationId = clipConversationId(data.archiveConversationId) || conversationIdFromTurns(storedArchiveTurns);
    if (storedConversationId) {
      storedTurns.forEach(row => {
        if (row && !row.conversationId) row.conversationId = storedConversationId;
      });
    }
    if (archiveConversationId) {
      storedArchiveTurns.forEach(row => {
        if (row && !row.conversationId) row.conversationId = archiveConversationId;
      });
    }
    applyChatTitles(data.chatTitles);
    const recall = storedTurns.length ? storedTurns : archive;
    // Visual collapse only — keep last turns in client history so Send still
    // ships BOT DEE context. Server retrieve is unchanged.
    if (recall.length) hydrateHistory(recall);
    welcome();
    if (data.status === "idle_ended" && recall.length) {
      phase = "ended";
      clearIdleTimer();
      const recap = recapStatusLine(recall);
      const paused = t("botdee.sessionPaused", "Session paused. Continue chatting.");
      setStatus(recap ? `${paused} ${recap}` : paused);
    } else {
      phase = "fresh";
      setStatus("");
      armIdleTimer(data.remainingMs);
    }
    renderChatsList();
  }

  function pinComposerToViewport() {
    const apply = () => {
      try {
        const vv = global.visualViewport;
        if (!vv) {
          document.documentElement.style.setProperty("--botdee-kb", "0px");
          return;
        }
        const layout = Math.max(document.documentElement.clientHeight || 0, global.innerHeight || 0);
        const occluded = Math.max(0, layout - vv.height - (vv.offsetTop || 0));
        document.documentElement.style.setProperty("--botdee-kb", `${Math.round(occluded)}px`);
      } catch (_) {}
    };
    apply();
    try {
      global.visualViewport?.addEventListener("resize", apply);
      global.visualViewport?.addEventListener("scroll", apply);
    } catch (_) {}
    global.addEventListener("resize", apply);
  }

  function storedChatCount() {
    let n = storedTurns.length ? 1 : 0;
    if (storedArchiveTurns.length && firstUserLine(storedArchiveTurns) !== firstUserLine(storedTurns)) n += 1;
    if (visitLiveTurns.length) n += 1;
    return n + savedChats.length;
  }

  function updateChatsBadge() {
    const badge = byId("botDeeChatsBadge");
    const count = storedChatCount();
    if (!badge) return;
    if (!count) {
      badge.hidden = true;
      badge.textContent = "";
      return;
    }
    badge.hidden = false;
    badge.textContent = count > 9 ? "9+" : String(count);
  }

  function setChatsOpen(open) {
    chatsOpen = !!open;
    const toggle = byId("botDeeChatsToggle");
    const panel = byId("botDeeChatsPanel");
    const backdrop = byId("botDeeChatsBackdrop");
    const mark = toggle?.querySelector(".botdee-chats-toggle-mark");
    if (toggle) {
      toggle.setAttribute("aria-expanded", chatsOpen ? "true" : "false");
      if (mark) mark.textContent = chatsOpen ? "−" : "+";
    }
    if (panel) panel.hidden = !chatsOpen;
    if (backdrop) backdrop.hidden = !chatsOpen;
    if (chatsOpen) renderChatsList();
  }

  /** The New chat button: same save-and-start-fresh as Clr, without the question (the tap is the answer). */
  async function startNewChat() {
    if (restoreInFlight || byId("botDeeChatForm")?.getAttribute("aria-busy") === "true") return;
    clearAsked = false;
    setChatsOpen(false);
    if (history.length || olderSeq) {
      await saveAndStartFresh();
    } else {
      freshChat(mintConversationId());
      welcome();
    }
    byId("botDeeChatInput")?.focus();
  }

  function resumeSlice(turns) {
    const rows = cloneTurns(turns);
    if (!rows.length) return;
    liveConversationId = conversationIdFromTurns(rows) || liveConversationId;
    restoreTurns(rows);
    setChatsOpen(false);
    phase = "active";
    setStatus("");
    armIdleTimer();
    const log = byId("botDeeTranscript");
    if (log) log.scrollTop = log.scrollHeight;
    byId("botDeeChatInput")?.focus();
  }

  /** A cleared chat, to read. The current chat stays the one BOT DEE continues. */
  async function openSavedChat(chatId) {
    setChatsOpen(false);
    clearAsked = false;
    setBusy(true);
    try {
      const data = (await callable("openBotDeeSavedChat")({chatId}))?.data || {};
      if (!Array.isArray(data.turns) || !data.turns.length) throw new Error("missing");
      const current = history.slice();
      restoreTurns(data.turns);
      history.length = 0;
      current.forEach(row => history.push(row));
      offerOlder(chatId, Number(data.olderSeq) || 0);
      setStatus(t("botdee.clear.savedView", "Saved chat. Your next message continues your current chat."));
    } catch (error) {
      console.warn("BOT DEE saved chat failed", error?.message || error);
      setStatus(t("botdee.clear.openFailed", "That saved chat couldn't be opened."));
    } finally {
      setBusy(false);
    }
  }

  /** The current chat, when nothing in it is recent enough to have loaded. */
  async function openCurrentOlder() {
    setChatsOpen(false);
    setBusy(true);
    try {
      const data = (await callable("openBotDeeSavedChat")({}))?.data || {};
      storedTurns = cloneTurns(data.turns);
      olderSeq = Number(data.olderSeq) || 0;
      resumeSlice(storedTurns);
      offerOlder("", olderSeq);
    } catch (error) {
      console.warn("BOT DEE older chat failed", error?.message || error);
      setStatus(t("botdee.older.failed", "Older chat couldn't be loaded. Try again."));
    } finally {
      setBusy(false);
    }
  }

  async function showOlderChats() {
    try {
      const data = (await callable("openBotDeeSavedChat")({list: "older", beforeMs: savedChats.length ? savedChats[savedChats.length - 1].savedAtMs : recentCutoffMs}))?.data || {};
      const have = new Set(savedChats.map(row => row.chatId));
      savedChats = [...savedChats, ...(data.savedChats || []).filter(row => !have.has(row.chatId))];
      olderChats = data.olderChats === true;
      renderChatsList();
    } catch (error) {
      console.warn("BOT DEE older chats failed", error?.message || error);
      setStatus(t("botdee.older.failed", "Older chat couldn't be loaded. Try again."));
    }
  }

  function renderChatsList() {
    const list = byId("botDeeChatsList");
    const hint = byId("botDeeChatsHint");
    if (!list) return;
    list.innerHTML = "";
    updateChatsBadge();
    if (!signedInForChats) {
      if (hint) hint.hidden = true;
      const empty = document.createElement("p");
      empty.className = "botdee-chats-empty";
      empty.textContent = t("botdee.chatsEmptyGuest", "Chats save when you are signed in.");
      list.appendChild(empty);
      return;
    }
    if (hint) hint.hidden = false;
    const addRow = (label, meta, onClick, primary, chatId) => {
      const row = document.createElement("div");
      row.className = "botdee-chats-item";
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = primary ? "botdee-chats-row botdee-chats-row-primary" : "botdee-chats-row";
      btn.textContent = label;
      if (meta) {
        const span = document.createElement("span");
        span.className = "botdee-chats-row-meta";
        span.textContent = meta;
        btn.appendChild(span);
      }
      btn.addEventListener("click", event => {
        if (renameClickShouldSwallow(event, btn)) return;
        onClick(event);
      });
      row.appendChild(btn);
      if (chatId) {
        const renameLabel = titleForChat(chatId, meta || label);
        bindChatLongPress(btn, chatId, renameLabel);
        const rename = document.createElement("button");
        rename.type = "button";
        rename.className = "botdee-chats-rename";
        rename.setAttribute("aria-label", t("botdee.chatsRenameAria", "Rename chat"));
        rename.title = t("botdee.chatsRename", "Rename");
        rename.textContent = "⋯";
        rename.addEventListener("click", event => {
          event.preventDefault();
          event.stopPropagation();
          openRenameDialog(chatId, renameLabel);
        });
        row.appendChild(rename);
      }
      list.appendChild(row);
    };
    addRow(t("botdee.chatsNew", "New chat"), "", startNewChat, true);
    if (visitLiveTurns.length) {
      const snippet = firstUserLine(visitLiveTurns);
      const liveId = conversationIdFromTurns(visitLiveTurns) || liveConversationId;
      addRow(
        t("botdee.chatsResume", "This session"),
        titleForChat(liveId, snippet),
        () => resumeSlice(visitLiveTurns),
        false,
        liveId
      );
    }
    const earlier = [];
    if (storedTurns.length) {
      earlier.push({
        slice: storedTurns,
        chatId: conversationIdFromTurns(storedTurns) || storedConversationId
      });
    }
    if (storedArchiveTurns.length && firstUserLine(storedArchiveTurns) !== firstUserLine(storedTurns)) {
      earlier.push({
        slice: storedArchiveTurns,
        chatId: conversationIdFromTurns(storedArchiveTurns) || archiveConversationId
      });
    }
    earlier.forEach((row, index) => {
      const when = formatChatWhen(storedLastMessageAtMs);
      const line = firstUserLine(row.slice);
      const fallback = [when, line].filter(Boolean).join(" · ") || t("botdee.chatsPanelTitle", "Chats");
      const title = titleForChat(row.chatId, fallback);
      addRow(title, index === 0 && storedTurns.length && title === fallback ? "" : (title !== fallback ? fallback : ""), () => {
        resumeSlice(row.slice);
        if (row.slice === storedTurns) offerOlder("", olderSeq);
      }, false, row.chatId);
    });
    if (!storedTurns.length && olderSeq) {
      const when = formatChatWhen(storedLastMessageAtMs) || t("botdee.chatsPanelTitle", "Chats");
      const title = titleForChat(storedConversationId, when);
      addRow(title, title === when ? "" : when, openCurrentOlder, false, storedConversationId);
    }
    savedChats.forEach(row => {
      const line = [formatChatWhen(row.savedAtMs), row.label].filter(Boolean).join(" · ");
      const title = titleForChat(row.chatId, line);
      addRow(title, title === line ? "" : line, () => openSavedChat(row.chatId), false, row.chatId);
    });
    if (olderChats) addRow(t("botdee.older.more", "Load more"), "", showOlderChats, false, "");
  }

  function armRenameClickSwallow(pointerId, btn) {
    disarmRenameClickSwallow();
    swallowRename = {pointerId, btn};
    swallowRenameTimer = global.setTimeout(() => {
      swallowRenameTimer = 0;
      swallowRename = null;
    }, SWALLOW_CLICK_MS);
  }

  function disarmRenameClickSwallow() {
    if (swallowRenameTimer) {
      global.clearTimeout(swallowRenameTimer);
      swallowRenameTimer = 0;
    }
    swallowRename = null;
  }

  function leftoverRenameClick(event, btn) {
    if (!swallowRename) return false;
    const armedBtn = swallowRename.btn;
    const target = event?.target;
    if (btn && armedBtn === btn) return true;
    if (armedBtn && target && (target === armedBtn || armedBtn.contains(target))) return true;
    const samePointer = swallowRename.pointerId != null && event?.pointerId === swallowRename.pointerId;
    const dialog = byId("botDeeRenameDialog");
    const chatsBackdrop = byId("botDeeChatsBackdrop");
    if (target !== dialog && target !== chatsBackdrop) return false;
    return samePointer || event?.pointerId == null;
  }

  function renameClickShouldSwallow(event, btn) {
    if (!leftoverRenameClick(event, btn)) return false;
    if (event) {
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
    }
    disarmRenameClickSwallow();
    return true;
  }

  function bindChatLongPress(btn, chatId, label) {
    let timer = 0;
    const start = event => {
      if (event.pointerType === "mouse" && event.button !== 0) return;
      clearTimeout(timer);
      const pointerId = event.pointerId;
      timer = global.setTimeout(() => {
        timer = 0;
        armRenameClickSwallow(pointerId, btn);
        openRenameDialog(chatId, label);
      }, LONG_PRESS_MS);
    };
    const cancelTimer = () => {
      if (timer) {
        clearTimeout(timer);
        timer = 0;
      }
    };
    btn.addEventListener("pointerdown", start);
    btn.addEventListener("pointerup", cancelTimer);
    btn.addEventListener("pointercancel", () => {
      cancelTimer();
      disarmRenameClickSwallow();
    });
    btn.addEventListener("pointerleave", cancelTimer);
    btn.addEventListener("contextmenu", event => {
      event.preventDefault();
      event.stopPropagation();
      cancelTimer();
      disarmRenameClickSwallow();
      openRenameDialog(chatId, label);
    });
  }

  function setRenameOpen(open) {
    const dialog = byId("botDeeRenameDialog");
    if (!dialog) return;
    dialog.hidden = !open;
    dialog.setAttribute("aria-hidden", open ? "false" : "true");
    if (!open) {
      renameTarget = null;
      disarmRenameClickSwallow();
    }
  }

  function openRenameDialog(chatId, currentLabel) {
    renameTarget = {chatId, currentLabel};
    const input = byId("botDeeRenameInput");
    const status = byId("botDeeRenameStatus");
    if (status) status.textContent = "";
    if (input) {
      input.value = titleForChat(chatId, clipChatTitle(currentLabel));
    }
    setRenameOpen(true);
    global.setTimeout(() => {
      input?.focus();
      input?.select();
    }, 30);
  }

  async function saveRename() {
    const status = byId("botDeeRenameStatus");
    const input = byId("botDeeRenameInput");
    const title = clipChatTitle(input?.value);
    if (!renameTarget?.chatId) {
      setRenameOpen(false);
      return;
    }
    if (!title) {
      if (status) status.textContent = t("botdee.chatsRenameError", "Could not save that title. Try again.");
      input?.focus();
      return;
    }
    const chatId = renameTarget.chatId;
    const fn = callable("renameBotDeeChat");
    if (!fn) {
      if (status) status.textContent = t("botdee.chatsRenameError", "Could not save that title. Try again.");
      return;
    }
    try {
      const data = (await fn({chatId, title, conversationId: chatId}))?.data || {};
      if (data.chatTitles) applyChatTitles(data.chatTitles);
      else {
        chatTitles[chatId] = {title: clipChatTitle(data.title) || title, updatedAtMs: Date.now()};
      }
      setRenameOpen(false);
      renderChatsList();
    } catch (error) {
      console.warn("BOT DEE rename failed", error?.message || error);
      if (status) status.textContent = t("botdee.chatsRenameError", "Could not save that title. Try again.");
    }
  }

  function bindRenameDialog() {
    if (renameDialogBound) return;
    renameDialogBound = true;
    byId("botDeeRenameSave")?.addEventListener("click", () => saveRename());
    byId("botDeeRenameCancel")?.addEventListener("click", () => setRenameOpen(false));
    byId("botDeeRenameDialog")?.addEventListener("click", event => {
      if (renameClickShouldSwallow(event)) return;
      if (event.target === byId("botDeeRenameDialog")) setRenameOpen(false);
    });
    byId("botDeeRenameInput")?.addEventListener("keydown", event => {
      if (event.key === "Enter") {
        event.preventDefault();
        saveRename();
      }
    });
  }

  function bindChatsUi() {
    if (chatsUiBound) return;
    chatsUiBound = true;
    const toggle = byId("botDeeChatsToggle");
    const backdrop = byId("botDeeChatsBackdrop");
    toggle?.addEventListener("click", () => setChatsOpen(!chatsOpen));
    backdrop?.addEventListener("click", event => {
      if (renameClickShouldSwallow(event)) return;
      setChatsOpen(false);
    });
    document.addEventListener("click", event => {
      renameClickShouldSwallow(event);
    }, true);
    document.addEventListener("keydown", event => {
      if (event.key === "Escape") {
        if (!byId("botDeeRenameDialog")?.hidden) {
          event.preventDefault();
          setRenameOpen(false);
          return;
        }
        if (chatsOpen) {
          event.preventDefault();
          setChatsOpen(false);
        }
      }
    });
    bindRenameDialog();
    renderChatsList();
  }

  async function restoreOrWelcome() {
    if (restoreStarted) return;
    restoreStarted = true;
    restoreInFlight = true;
    setBusy(true);
    setStatus(t("botdee.chatRestoring", "Restoring your conversation…"));
    try {
      await loadIdleSettings();
      const user = await waitForAuthUser(8000);
      signedInForChats = !!user;
      // s3.4.016: a VIP reserV card that is still live (hold clock, pass night, or a 30-minute draft) comes back as its dock link.
      if (user) {
        try { global.FLOQRBotDeeSmartView?.restoreVipCard?.(user.uid); } catch (_) { /* optional */ }
      }
      const getThread = callable("getBotDeeThread");
      if (user && getThread) {
        try {
          const data = (await getThread({}))?.data || {};
          durableEnabled = data.durable === true;
          if (data.idleSeconds) idleSeconds = clampIdleSeconds(data.idleSeconds);
          if (data.threadId) threadId = String(data.threadId);
          applyChatTitles(data.chatTitles);
          savedChats = Array.isArray(data.savedChats) ? data.savedChats : [];
          olderChats = data.olderChats === true;
          recentCutoffMs = Number(data.recentSinceMs) || 0;
          olderSeq = Number(data.olderSeq) || 0;
          applyHasUsed(data);
          global.FLOQRBotDeePersonalization?.applyFromThread?.(data, true);
          if (durableEnabled && (
            (Array.isArray(data.turns) && data.turns.length)
            || olderSeq
            || (data.status === "idle_ended" && Array.isArray(data.archiveTurns) && data.archiveTurns.length)
          )) {
            landCollapsed(data);
            return;
          }
        } catch (error) {
          console.warn("BOT DEE restore failed", error?.message || error);
          durableEnabled = false;
        }
      } else {
        global.FLOQRBotDeePersonalization?.applyFromThread?.({}, false);
      }
      setStatus("");
      welcome();
      renderChatsList();
      if (phase === "fresh" || phase === "active") armIdleTimer();
    } finally {
      restoreInFlight = false;
      setBusy(false);
      byId("botDeeChatInput")?.focus();
    }
  }

  function maybeRecap(turns) {
    const recap = recapStatusLine(turns);
    if (!recap) return;
    appendBubble("bot", `${t("botdee.recapLead", "Last time:")} ${recap}`);
  }

  function waitWhile(pred, tries = 50, ms = 120) {
    return new Promise(resolve => {
      const tick = () => {
        if (!pred() || tries-- <= 0) return resolve();
        setTimeout(tick, ms);
      };
      tick();
    });
  }

  function groupTurnHtml(turns) {
    return (Array.isArray(turns) ? turns : []).map(row => {
      const who = row && (row.role === "model" || row.system)
        ? "BOT DEE"
        : (row && (row.displayName || row.handle)) || "Member";
      return `<div class="botdee-sv-room-turn" data-role="${esc(row && row.role || "")}"><b>${esc(who)}</b><span>${esc(row && row.text || "")}</span></div>`;
    }).join("");
  }

  function paintGroupSession(data) {
    const roomId = String((data && data.room && data.room.roomId) || groupRoomId || "").trim();
    if (!roomId) return;
    const card = document.querySelector(`[data-rs-room="${CSS.escape(roomId)}"]`);
    if (!card) return;
    const members = Array.isArray(data.members) ? data.members : [];
    const turns = Array.isArray(data.turns) ? data.turns : [];
    const roster = card.querySelector("[data-rs-roster]");
    const log = card.querySelector("[data-rs-transcript]");
    if (roster) {
      roster.innerHTML = members.map(row => `<span class="botdee-sv-room-chip">${esc(row.displayName || row.handle || "Member")}</span>`).join("");
    }
    if (log) log.innerHTML = groupTurnHtml(turns);
    const countEl = card.querySelector(".botdee-sv-room-stat b");
    if (countEl && members.length) countEl.textContent = String(members.length);
  }

  async function refreshGroupSession() {
    if (!groupRoomId) return;
    const getFn = callable("getBotDeeRoom");
    if (!getFn) return;
    try {
      const data = (await getFn({roomId: groupRoomId}))?.data || {};
      if (data.room || Array.isArray(data.members)) paintGroupSession(data);
    } catch (_) {}
  }

  function startGroupSessionPoll(roomId) {
    const id = String(roomId || "").trim();
    if (!id) return;
    groupRoomId = id;
    refreshGroupSession();
    if (groupPollTimer) clearInterval(groupPollTimer);
    groupPollTimer = setInterval(refreshGroupSession, 4000);
  }

  function captureJoinToken() {
    try {
      const url = new URL(location.href);
      const token = String(url.searchParams.get("t") || url.searchParams.get("join") || "").trim();
      const roomId = String(url.searchParams.get("room") || "").trim();
      if (!token && !roomId) return;
      pendingJoinToken = token;
      if (roomId) pendingJoinRoomId = roomId;
      url.searchParams.delete("join");
      url.searchParams.delete("t");
      url.searchParams.delete("room");
      history.replaceState({}, "", `${url.pathname}${url.search}${url.hash}`);
    } catch (_) {}
  }

  async function completeSearchJoin() {
    await waitWhile(() => restoreInFlight || byId("botDeeChatForm")?.getAttribute("aria-busy") === "true");
    if (!pendingJoinToken && !pendingJoinRoomId) return;
    await sendMessage("I joined this Room SMARTview");
    if (pendingJoinToken || pendingJoinRoomId) {
      appendBubble("bot", t("botdee.room.joinFailed", "That BOT DEE invite isn't available. Ask your Mingl friend to send a new one."));
      pendingJoinToken = "";
      pendingJoinRoomId = "";
    }
  }

  function attachRoomSession(roomId, token) {
    const id = String(roomId || "").trim();
    const tok = String(token || "").trim();
    if (!id && !tok) return Promise.resolve();
    if (id) pendingJoinRoomId = id;
    if (tok) pendingJoinToken = tok;
    if (id) startGroupSessionPoll(id);
    return completeSearchJoin();
  }

  function getConversationId() {
    return String(liveConversationId || "").trim();
  }

  function bind(opts = {}) {
    bindForm();
    bindChatsUi();
    pinComposerToViewport();
    global.FLOQRBotDeePersonalization?.bind?.();
    captureJoinToken();
    try { global.setTimeout(warmChatGeo, 1200); } catch (_) { /* optional */ }
    const q = opts.q || new URL(location.href).searchParams.get("q");
    if (q) {
      const input = byId("botDeeChatInput");
      if (input) {
        input.value = String(q).slice(0, 200);
        global.FLOQRBotDeeComposer?.resize?.(input);
      }
    }
    loadFeaturesCatalog();
    restoreOrWelcome();
    if (pendingJoinToken || pendingJoinRoomId) {
      completeSearchJoin();
    }
    return {sendMessage, endConversation, getPhase: () => phase, getIdleSeconds: () => idleSeconds};
  }

  function applyHasUsed(data, fallback) {
    const row = data && typeof data === "object" ? data : {};
    let flag = 0;
    if (row.hasUsedBotDee === 1 || row.hasUsedBotDee === "1") flag = 1;
    else if (Array.isArray(row.turns) && row.turns.length) flag = 1;
    else if (Array.isArray(row.archiveTurns) && row.archiveTurns.length) flag = 1;
    else if (fallback === 1) flag = 1;
    global.FLOQRBotDeeAccess?.applyUsageFlag?.(flag);
    global.FLOQRBotDeeUpgradeUi?.applyUsageFlag?.(flag);
    return flag;
  }

  global.FLOQRBotDeeChat = {
    bind,
    sendMessage,
    /** BOT DEE Voice beta (Gemini Live ask_botdee) → same pipeline as typing; resolves {reply}. */
    askFromVoice: (text, extra) => sendMessage(text, {
      source: "voice",
      visionFrame: extra && typeof extra.visionFrame === "string" ? extra.visionFrame : undefined
    }),
    /** Joined Room SMARTview / Room SMARTreservation id, or "" in private chat. */
    getGroupRoomId: () => String(groupRoomId || global.__floqrActiveBotDeeRoomId || ""),
    attachRoomSession,
    startGroupSessionPoll,
    getConversationId,
    isQueueYes,
    openPhotoViewer,
    closePhotoViewer,
    scrollTranscriptToLatest,
    DEFAULT_IDLE_SECONDS,
    clampIdleSeconds
  };
})(typeof window !== "undefined" ? window : global);

/* FLOQR app-wide help repository — source of truth for BOT DEE contextual search.
 * Every "?" help popout verbiage must be registered here (static seed and/or runtime).
 */
(function (global) {
  "use strict";

  const byId = new Map();
  /** Canonical BOT DEE help partitions (one audience key each). */
  const HELP_PARTITIONS = {
    patron: "patronHelpverbiage",
    serviceMember: "serviceMemberHelpverbiage",
    venueAdmin: "venueAdminHelpverbiage",
    masterAdmin: "masterAdminHelpverbiage"
  };
  const AUDIENCES = Object.keys(HELP_PARTITIONS);
  const MASTER_ADMIN_EMAILS = new Set(
    String(global.FLOQR_MASTER_ADMIN_EMAILS || "bans.don@gmail.com,don.b@jadzholdings.com")
      .split(",")
      .map(value => String(value || "").trim().toLowerCase())
      .filter(Boolean)
  );
  let viewerAudience = "patron";
  let viewerAccessFlags = {
    IsPatron: 0,
    IsServiceMember: 0,
    IsVenueAdmin: 0,
    IsMasterAdmin: 0
  };

  function pageUrl(path, params = {}) {
    const qs = new URLSearchParams(params).toString();
    return qs ? `${path}?${qs}` : path;
  }

  function normalize(value) {
    return String(value || "")
      .replace(/&amp;/g, "&")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function slug(value) {
    return normalize(value).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 64) || "help";
  }

  function flagOn(value) {
    return /^(1|true|yes)$/i.test(String(value ?? "").trim());
  }

  function normalizeAudiences(raw) {
    const list = Array.isArray(raw) ? raw : (raw ? [raw] : []);
    const cleaned = list.map(value => {
      const key = String(value || "").trim();
      if (AUDIENCES.includes(key)) return key;
      const fromPartition = Object.entries(HELP_PARTITIONS).find(([, name]) => name === key);
      return fromPartition ? fromPartition[0] : "";
    }).filter(Boolean);
    return cleaned.length ? Array.from(new Set(cleaned)) : [];
  }

  /** Infer audience when a seed/popout omits audiences — one partition per entry. */
  function inferAudiences(entry = {}) {
    const explicit = normalizeAudiences(entry.audiences || entry.audience || entry.helpPartition || entry.partition);
    if (explicit.length) return explicit;
    const blob = `${entry.id || ""} ${entry.title || ""} ${entry.page || ""} ${entry.body || ""} ${entry.source || ""}`.toLowerCase();
    if (/sos2fa|social os|entity management|master-admin|master admin|purge queue|venue links|diagnostics|mail log|heist.*64\s*x\s*48|64x48.*heist|display setup|privilege admin|masteradminhelpverbiage/.test(blob)) {
      return ["masterAdmin"];
    }
    if (/admin\.html|club admin|venue admin|club public profile|display screens|venuesupports|scheduling|suprstar queue|template catalog|message template|venueadminhelpverbiage/.test(blob)) {
      return ["venueAdmin"];
    }
    if (/service member|work calendar|staff worksheet|role-request|become a dj|become a promoter|bartender|waitress|busboy|elect.*service|servicememberhelpverbiage/.test(blob)) {
      return ["serviceMember"];
    }
    return ["patron"];
  }

  /**
   * Partition access — design notes: .cursor/rules/design-notes-botdee-partitions.mdc
   * s3.7.011 (owner rule, Dec 30 2026): every service member is a patron first, so access adds up.
   * Service members read all patron help plus their own, whatever IsPatron says. Venue admins read both plus theirs.
   */
  function canAccessPartition(audienceKey, flags = viewerAccessFlags) {
    const f = flags || {};
    if (flagOn(f.IsMasterAdmin)) return true;
    const venueAdmin = flagOn(f.IsVenueAdmin);
    const serviceMember = venueAdmin || flagOn(f.IsServiceMember);
    switch (audienceKey) {
      case "patron": return serviceMember || flagOn(f.IsPatron);
      case "serviceMember": return serviceMember;
      case "venueAdmin": return venueAdmin;
      case "masterAdmin": return false;
      default: return false;
    }
  }

  function canAccessHelpEntry(entry, flags = viewerAccessFlags) {
    const audiences = normalizeAudiences(entry?.audiences || entry?.audience);
    const keys = audiences.length ? audiences : ["patron"];
    return keys.some(key => canAccessPartition(key, flags));
  }

  function register(entry = {}) {
    const title = normalize(entry.title || entry.label || "");
    if (!title && !normalize(entry.body)) return null;
    const id = String(entry.id || `help-${slug(title)}`).trim();
    const existing = byId.get(id) || {};
    const links = Array.isArray(entry.links) ? entry.links.filter(link => link && link.href) : (existing.links || []);
    const searchPhrases = Array.from(new Set([
      ...(existing.searchPhrases || []),
      ...(entry.searchPhrases || []),
      title,
      ...links.map(link => normalize(link.label))
    ].map(normalize).filter(Boolean)));
    const steps = Array.isArray(entry.steps)
      ? entry.steps.map(normalize).filter(Boolean)
      : (existing.steps || []);
    const audiences = normalizeAudiences(entry.audiences || entry.audience || entry.helpPartition || entry.partition).length
      ? normalizeAudiences(entry.audiences || entry.audience || entry.helpPartition || entry.partition)
      : (existing.audiences?.length ? existing.audiences : inferAudiences({...existing, ...entry, id, title}));
    const helpPartition = HELP_PARTITIONS[audiences[0]] || HELP_PARTITIONS.patron;
    const next = {
      id,
      title: title || existing.title || id,
      body: normalize(entry.body || existing.body || ""),
      steps,
      links: links.length ? links : (existing.links || []),
      searchPhrases,
      audiences,
      helpPartition,
      source: entry.source || existing.source || "help-repository",
      page: entry.page || existing.page || "",
      kind: entry.kind || existing.kind || "help",
      locales: entry.locales != null ? entry.locales : existing.locales
    };
    byId.set(id, next);
    return next;
  }

  function resolveUiLanguage() {
    try {
      if (global.FLOQRI18n?.getLanguage) return global.FLOQRI18n.getLanguage() || "en";
      if (global.FLOQRI18n?.current) return global.FLOQRI18n.current;
      return localStorage.getItem("floqr.uiLanguage") || "en";
    } catch (_) {
      return "en";
    }
  }

  /* Public lasttextenhun only. Master Admin copy is not in this script.
     help-verbiage-snapshot:start */
  const HELP_VERBIAGE_SNAPSHOT = {
  "help-botdee-version-smartview": {
    "id": "help-botdee-version-smartview",
    "audiences": [
      "patron",
      "serviceMember",
      "venueAdmin"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "Version SMARTview",
      "body": "Type Ver, Vers, or Version — capitals do not matter. BOT DEE shows the version card. A longer question like “what is your version?” still shows that card."
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "help-botdee-version-smartview-status": {
    "id": "help-botdee-version-smartview-status",
    "audiences": [
      "patron",
      "serviceMember",
      "venueAdmin"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "Version SMARTview status is a live probe",
      "body": "Service status is probed on this Version request: Functions and package reachable with Gemini configured → Operational; Functions and package up but Gemini not configured → Degraded; Functions not in this request → Unavailable. It is never a static Not checked label. AI model shows the configured Gemini model id for this deployment even when this turn did not generate. Frontend and backend package stamps can differ; both are labeled. Master Admin may see extra diagnostics after Technical Details — patrons do not."
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "help-botdee-version-smartview-tabs": {
    "id": "help-botdee-version-smartview-tabs",
    "audiences": [
      "patron",
      "serviceMember",
      "venueAdmin"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "Version SMARTview tabs",
      "body": "Overview describes BOT DEE and opens Technical Details without leaving chat. What's New lists verified BOT DEE and Gemini changes only — not Master Admin, beta tester tools, or other FLOQR product notes. Help repeats the Ver / Vers / Version command. Switching tabs or expanding details keeps your unsent draft and scroll. The card uses your Site Chrome — there is no second theme."
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.7.011": {
    "id": "whatsnew-s3.7.011",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.7.011",
      "body": "s3.7.011: Service members can find all patron help as well as their own service help in BOT DEE and on Search."
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.7.005": {
    "id": "whatsnew-s3.7.005",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.7.005",
      "body": "s3.7.005: BOT DEE name lookup works: the club scan was never exported to the chat server, so every name search failed before it ran (Issue 15)."
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.7.004": {
    "id": "whatsnew-s3.7.004",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.7.004",
      "body": "s3.7.004: Place SMARTview backup: a Master Admin action writes a dated JSON backup to a private Azure container, deleted after 90 days."
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.7.003": {
    "id": "whatsnew-s3.7.003",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.7.003",
      "body": "s3.7.003: BOT DEE name lookup reports counts only (owner diagnostics with ?diag=1) so a missed match can be traced."
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.7.002": {
    "id": "whatsnew-s3.7.002",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.7.002",
      "body": "s3.7.002: Place SMARTview records can hold typed lists (things, security, commute kinds, venues with type and address), and a place save is refused if someone saved it first."
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.6.099": {
    "id": "whatsnew-s3.6.099",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.6.099",
      "body": "s3.6.099: BOT DEE finds a club by the name patrons use (Decades) even when the club record holds only its id, and offers its SMARTview card."
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.6.090": {
    "id": "whatsnew-s3.6.090",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.6.090",
      "body": "s3.6.090: BOT DEE searches public venues and eligible people for a typed name first, and asks Want to see the SMARTview card for it, instead of guessing."
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.6.081": {
    "id": "whatsnew-s3.6.081",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.6.081",
      "body": "s3.6.081: BOT DEE names the city of the card it shows (Washington DC after Milan), and a new city card no longer takes an earlier city's background or tags."
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.6.074": {
    "id": "whatsnew-s3.6.074",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.6.074",
      "body": "s3.6.074: BOT DEE says the time with its time zone, for example 1:34 AM EST, in chat and by voice."
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.6.069": {
    "id": "whatsnew-s3.6.069",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.6.069",
      "body": "s3.6.069: The BOT DEE grounding check in Master Admin now runs, and BOT DEE restates what you typed while he was answering. Both server functions had been written but were never published."
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.6.068": {
    "id": "whatsnew-s3.6.068",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.6.068",
      "body": "s3.6.068: BOT DEE city cards opened from a place-card request now show the saved Things to do, Security, Commute and Venues, and the saved backgrounds."
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.6.056": {
    "id": "whatsnew-s3.6.056",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.6.056",
      "body": "s3.6.056: Mini venue cards in the Ask panel open the Place SMARTview instead of ShoutOut."
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.6.051": {
    "id": "whatsnew-s3.6.051",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.6.051",
      "body": "s3.6.051: BOT DEE never assumes, he asks: how many guests, what to do when a table is too small, and which ShoutOut template. ShoutOuts started in the chat can be sent again."
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.6.048": {
    "id": "whatsnew-s3.6.048",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.6.048",
      "body": "s3.6.048: No hold clock on a paid pass, and the BOT DEE pass layer now has a Send to friends link into the Passes Vault."
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.6.046": {
    "id": "whatsnew-s3.6.046",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.6.046",
      "body": "s3.6.046: BOT DEE answers about the founder only when the patron asks about our founder, so a passing \"the founder\" in their own sentence no longer triggers the bio."
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.6.042": {
    "id": "whatsnew-s3.6.042",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.6.042",
      "body": "s3.6.042: BOT DEE understands booking dates in all 11 languages and never assumes one: he asks which night, or: Do you mean January 7, 2027? VIP tables and VIP Door Passes work the same way."
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.6.041": {
    "id": "whatsnew-s3.6.041",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.6.041",
      "body": "s3.6.041: The paid Pass ready strip in BOT DEE now goes after 30 seconds and the pass appears on Search as a SMARTnotification with Open pass."
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.6.037": {
    "id": "whatsnew-s3.6.037",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.6.037",
      "body": "s3.6.037: Ask for a table on a date like January 7 without the year, and BOT DEE now checks first: Do you mean January 7, 2027?"
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.6.036": {
    "id": "whatsnew-s3.6.036",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.6.036",
      "body": "s3.6.036: BOT DEE voice and typed-chat queue functions are redeployed: the deploys for s3.6.031 and s3.6.032 were replaced in the queue by later merges."
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.6.035": {
    "id": "whatsnew-s3.6.035",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.6.035",
      "body": "s3.6.035: BOT DEE keeps a copyable diagnostics log of the avatar and voice (open botdee.html?diag=1) so a mid-conversation avatar reset or a slow voice can be traced."
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.6.032": {
    "id": "whatsnew-s3.6.032",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.6.032",
      "body": "s3.6.032: Typing while BOT DEE is still answering now works like speaking: it asks the patron to hold on, answers the first question, then recaps in its own words what was typed and asks if they still want an answer."
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.6.031": {
    "id": "whatsnew-s3.6.031",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.6.031",
      "body": "s3.6.031: BOT DEE voice: if the patron speaks while it is still answering, it asks them to hold on, then recaps in its own words what they said and asks whether they still want an answer."
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.6.030": {
    "id": "whatsnew-s3.6.030",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.6.030",
      "body": "s3.6.030: When BOT DEE cannot find an answer, it now says it is unsure what happened and asks the patron to try again or ask another way (11 languages)."
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.6.028": {
    "id": "whatsnew-s3.6.028",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.6.028",
      "body": "s3.6.028: BOT DEE now keeps your whole chat. Clr and New chat delete nothing: the full chat stays under Chats until you delete it."
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.6.027": {
    "id": "whatsnew-s3.6.027",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.6.027",
      "body": "s3.6.027: Type Clr or Clear to BOT DEE to save the current chat and start a new one. He asks yes or no first; saved chats are under Chats."
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.6.025": {
    "id": "whatsnew-s3.6.025",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.6.025",
      "body": "s3.6.025: Owners can set an expiration date on each BOT DEE current fact; after it BOT DEE still answers but says the fact may be out of date."
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.6.024": {
    "id": "whatsnew-s3.6.024",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.6.024",
      "body": "s3.6.024: BOT DEE works out the patron's local date on the server from the time zone only, dates each owner fact, reads the facts once at a time, and treats a web answer as real only if a search ran."
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.6.023": {
    "id": "whatsnew-s3.6.023",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.6.023",
      "body": "s3.6.023: BOT DEE knows the patron's own date and time, answers web questions from the same owner-checked facts, keeps the last good facts when a read fails, and no longer shows web answers that have no sources."
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.6.020": {
    "id": "whatsnew-s3.6.020",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.6.020",
      "body": "s3.6.020: BOT DEE answers small talk like Oh God, how are your day? and a plain No to the founder offer, instead of a search card."
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.6.010": {
    "id": "whatsnew-s3.6.010",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.6.010",
      "body": "s3.6.010: BOT DEE no longer treats chat like Happy holidays as ShoutOut text after an old draft, and asks Gemini once more before showing a search card."
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.6.009": {
    "id": "whatsnew-s3.6.009",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.6.009",
      "body": "s3.6.009: Say please or ask again and BOT DEE retells the founder story, and the told-once rule no longer blocks tell me more."
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.6.008": {
    "id": "whatsnew-s3.6.008",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.6.008",
      "body": "s3.6.008: BOT DEE answers Merry Christmas and other seasonal greetings warmly, in your own words, instead of showing a search card."
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.6.007": {
    "id": "whatsnew-s3.6.007",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.6.007",
      "body": "s3.6.007: BOT DEE chat is now fully covered by export and delete, and the VIP Door Pass date follows the night you choose."
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.6.006": {
    "id": "whatsnew-s3.6.006",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.6.006",
      "body": "s3.6.006: Fixed: My BOT DEE settings no longer appear blank and unresponsive under the Feature & Orders Status tab. They open from the My BOT DEE tab with your saved choices."
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.6.003": {
    "id": "whatsnew-s3.6.003",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.6.003",
      "body": "s3.6.003: BOT DEE books VIP Door Passes in a conversation, and VIP reserV shows the offer only after you choose a club that sells it, with a link to copy."
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.5.094": {
    "id": "whatsnew-s3.5.094",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.5.094",
      "body": "s3.5.094: Ask BOT DEE shows venue and people cards, asks better suggestions and opens ShoutOut; BOT DEE can find public profiles by music taste; main buttons have an outline instead of a solid fill."
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.5.093": {
    "id": "whatsnew-s3.5.093",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.5.093",
      "body": "s3.5.093: Translate face to face: the translated voice now comes back in the same call as the translation, and BOT DEE is speaking shows only when the sound starts, not seconds before it."
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.5.088": {
    "id": "whatsnew-s3.5.088",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.5.088",
      "body": "s3.5.088: Place SMARTview cards show Top events and Venues tabs; new Master Admin > SMART > Events and venues page."
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.5.085": {
    "id": "whatsnew-s3.5.085",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.5.085",
      "body": "s3.5.085: SMARTview Studio: the more-backgrounds picker is now a readable tick list."
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.5.084": {
    "id": "whatsnew-s3.5.084",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.5.084",
      "body": "s3.5.084: The floating BOT DEE button is the FloqR wordmark alone, with no box, outline or fill in any theme; the logo is brighter in the Purple & White and Black & Dark Green themes."
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.5.083": {
    "id": "whatsnew-s3.5.083",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.5.083",
      "body": "s3.5.083: The floating BOT DEE button shows the current FloqR script logo in the active theme instead of the old tiles symbol."
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.5.077": {
    "id": "whatsnew-s3.5.077",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.5.077",
      "body": "s3.5.077: BOT DEE now tells the story of its founder only once per chat or day, so asking again gets a short line instead of a repeat."
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.5.075": {
    "id": "whatsnew-s3.5.075",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.5.075",
      "body": "s3.5.075: Place SMARTview cards can rotate through several backgrounds, one picked at random each time (set in Master Admin > SMART > SMARTview Studio, Look)."
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.5.070": {
    "id": "whatsnew-s3.5.070",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.5.070",
      "body": "s3.5.070: Place SMARTview cards get a Getting there (Commute) field, edited in Master Admin > SMART > SMARTview Studio."
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.5.068": {
    "id": "whatsnew-s3.5.068",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.5.068",
      "body": "s3.5.068: BOT DEE places: Chinatown and Dupont removed, because they are neighbourhoods, not cities."
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.5.067": {
    "id": "whatsnew-s3.5.067",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.5.067",
      "body": "s3.5.067: BOT DEE places: Bangkok and Phuket replace Thailand."
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.5.066": {
    "id": "whatsnew-s3.5.066",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.5.066",
      "body": "s3.5.066: SMART portal polish: removed the beta mark from SMARTview Studio; Studio lists wrap long names cleanly, hide the new-place box on other types and use a dark scrollbar."
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.5.065": {
    "id": "whatsnew-s3.5.065",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.5.065",
      "body": "s3.5.065: BOT DEE offers a Place SMARTview instead of showing one when a patron only mentions a city; Yes / No, thanks buttons, typed or spoken answers in all 11 languages."
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.5.057": {
    "id": "whatsnew-s3.5.057",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.5.057",
      "body": "s3.5.057: Patrons can open FLOQR Studio again: an editable template card on Search now has Customize Background, which opens Design Background with AI (Gemini). Club rules and locked templates still apply."
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.5.056": {
    "id": "whatsnew-s3.5.056",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.5.056",
      "body": "s3.5.056: BOT DEE Current facts in Master Admin → Features Mgmt → BOT DEE → Knowledge can be loaded and saved again: the two server functions behind it are now included in every full deploy."
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.5.054": {
    "id": "whatsnew-s3.5.054",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.5.054",
      "body": "s3.5.054: FLOQR Studio Design Background with AI now makes a real background with Gemini (no text or logos, 20 a day per user) and Ask BOT DEE answers with Gemini over public venues, events and templates; both are on. Ask BOT DEE keeps no chat log."
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.5.052": {
    "id": "whatsnew-s3.5.052",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.5.052",
      "body": "s3.5.052: SMARTview refresh: mini cards are label-free link buttons with a flashing arrow, a picture placeholder, the full name and City / State (People and Venue); the People card shows direct data (gender and City / State when shared, music, social media) instead of the SMARTsu"
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.5.051": {
    "id": "whatsnew-s3.5.051",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.5.051",
      "body": "s3.5.051: BOT DEE Outfits stage 2: BOT DEE now opens in the right outfit (pajamas at night, Christmas in season) and changes outfit during a voice chat, saying a short line first."
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.5.049": {
    "id": "whatsnew-s3.5.049",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.5.049",
      "body": "s3.5.049: The BOT DEE full-search link line count now counts Chinese, Japanese and Korean glyphs at double width."
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.5.044": {
    "id": "whatsnew-s3.5.044",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.5.044",
      "body": "s3.5.044: BOT DEE Outfits fixes from the Bugbot review: Save can no longer blank the avatar mapping, only approved Pidgin terms pick the African outfit, and an outfit that is switched off or unmapped is left at once."
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.5.043": {
    "id": "whatsnew-s3.5.043",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.5.043",
      "body": "s3.5.043: BOT DEE Outfits: map eight outfits to Anam avatars (with pictures) in Master Admin; rules pick the outfit by hour, season and how the patron talks (stage 1, no change to live voice yet)."
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.5.036": {
    "id": "whatsnew-s3.5.036",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.5.036",
      "body": "s3.5.036: Translate speaks and understands West African Pidgin (Naija, Ghana, Cameroon); BOT DEE gets a Pidgin lexicon skill, edited as a table on the Skills page."
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.5.035": {
    "id": "whatsnew-s3.5.035",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.5.035",
      "body": "s3.5.035: Translate: no Beta pill, logo beside Back, language and join code at the top, empty Phone to phone rooms dropped after 5 minutes, long BOT DEE lines wrap."
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.5.032": {
    "id": "whatsnew-s3.5.032",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.5.032",
      "body": "s3.5.032: BOT DEE in the Translate chat now searches the internet and answers with a curated top-10 list or a natural answer."
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.5.028": {
    "id": "whatsnew-s3.5.028",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.5.028",
      "body": "s3.5.028: Translate chat: a queued @Bot Dee question is asked in the room it was typed in and is dropped if you have left that room."
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.5.026": {
    "id": "whatsnew-s3.5.026",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.5.026",
      "body": "s3.5.026: Translate chat: @Bot Dee questions are no longer steered toward food, and a second @Bot Dee while the first is thinking now waits its turn."
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.5.025": {
    "id": "whatsnew-s3.5.025",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.5.025",
      "body": "s3.5.025: Translate chat: BOT DEE’s answers now show to everyone in the room, and anyone can type @Bot Dee to ask it a question. The My Privacy wording says so and must be ticked again."
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.5.007": {
    "id": "whatsnew-s3.5.007",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.5.007",
      "body": "s3.5.007: The Mingl tile no longer shrinks to a sliver beside BOT DEE on the desktop main page."
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.4.099": {
    "id": "whatsnew-s3.4.099",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.4.099",
      "body": "s3.4.099: BOT DEE ideas in the Translate chat: the translateBotDeeIdea function is now exported from functions/index.js so it deploys (the s3.4.097 button could not find it)."
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.4.095": {
    "id": "whatsnew-s3.4.095",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.4.095",
      "body": "s3.4.095: BOT DEE voice errors now record why (credits or quota, bad key, provider down, timeout) so a failing voice is easy to diagnose."
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.4.093": {
    "id": "whatsnew-s3.4.093",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.4.093",
      "body": "s3.4.093: BOT DEE now knows Translate: what it is, how to start a Phone to phone chat, invite a friend and schedule, and how your data is handled."
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.4.088": {
    "id": "whatsnew-s3.4.088",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.4.088",
      "body": "s3.4.088: My Privacy: new switch (off by default) lets BOT DEE use your own public food choices and city in a Translate chat; off for EU/UK until the EU AI endpoint is live."
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.4.083": {
    "id": "whatsnew-s3.4.083",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.4.083",
      "body": "s3.4.083: Age Rules are now enforced: BOT DEE portraits and Translate use the patron's country, VIP reserV holds the venue's country (Master Admin → Legal & Retention → Age Rules)."
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.4.079": {
    "id": "whatsnew-s3.4.079",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.4.079",
      "body": "s3.4.079: BOT DEE face and patron camera share one tile size; the face and camera captions sit behind one ...more link"
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.4.069": {
    "id": "whatsnew-s3.4.069",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.4.069",
      "body": "s3.4.069: Translate rooms reopen from SMARTnotifications with a Resume list and room bubbles match BOT DEE; Back no longer bounces patrons to Create your profile; profile page split into Required and Optional; no flash of the old logo."
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.4.068": {
    "id": "whatsnew-s3.4.068",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.4.068",
      "body": "s3.4.068: BOT DEE: a general question no longer fills a docked ShoutOut draft or starts a VIP booking; Version Technical Details lists every grounding setting (PR #193 taken over)."
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.4.067": {
    "id": "whatsnew-s3.4.067",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.4.067",
      "body": "s3.4.067: Bug fixes from the /code-review pass on #228-#242: guest pass voiding, VIP and BOT DEE edge cases, pass page not-recognized text (PR #244 taken over)."
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.4.064": {
    "id": "whatsnew-s3.4.064",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.4.064",
      "body": "s3.4.064: BOT DEE Skills: BOT DEE answers about FloqMedia, Jadz Holdings and SPAAVS from approved text, re-read from their websites every Monday; new skills and new text wait for approval in Master Admin → Features Mgmt → BOT DEE → Skills."
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.4.062": {
    "id": "whatsnew-s3.4.062",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.4.062",
      "body": "s3.4.062: Translate drops turns that are only another phone's speaker replaying your words; BOT DEE and Translate now say they are AI, with links to the AI disclosure and the Biometric Data Policy."
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.4.054": {
    "id": "whatsnew-s3.4.054",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.4.054",
      "body": "s3.4.054: BOT DEE can remember your friends' first names, but only after each friend agrees in their own language: they scan a QR code or open a link on your phone and confirm they are 18 or older, or say yes out loud. Only first names are kept, never faces or voices, for 12 mont"
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.4.052": {
    "id": "whatsnew-s3.4.052",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.4.052",
      "body": "s3.4.052: VIP reserV: Decades, Lima Twist, Aurelia and Shôko can switch to a Spatial Studio map. Tables with the same name keep their bookings, event-night prices carry over, and a switch that would drop a booked table is refused. BOT DEE now finds and books tables on maps a venu"
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.4.046": {
    "id": "whatsnew-s3.4.046",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.4.046",
      "body": "s3.4.046: Tell BOT DEE your feedback and he passes it to the FloqR team: he reads it back, sends it only when you say yes, and asks whether the team may contact you by email, phone, both or not at all. He also understands Gen Z and Gen Alpha slang in 11 languages and matches how"
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.4.044": {
    "id": "whatsnew-s3.4.044",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.4.044",
      "body": "s3.4.044: BOT DEE knows himself and FloqR: ask him about himself, what he can do, what FloqR can do, what is new since you last asked, or what music he likes, in 11 languages by text or voice. The owner writes the words in Master Admin, Gemini corrects and translates them, and pa"
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.4.038": {
    "id": "whatsnew-s3.4.038",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.4.038",
      "body": "s3.4.038: Every patron, venue and admin page (including the new Legal and My AI portrait pages) now wears the shared site chrome and shows its labels, hints, help pop-ups and status lines in all 11 languages: Club Admin, SMS consent, translation policy, the BOT DEE and FloqCAST p"
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.4.036": {
    "id": "whatsnew-s3.4.036",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.4.036",
      "body": "s3.4.036: BOT DEE goodbyes are more careful: it no longer ends a call on words like later or I'm done mid-sentence, voice goodbyes close the call properly, saved pronunciations are used in voice chats, and Translate rooms have a join-rate limit."
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.4.032": {
    "id": "whatsnew-s3.4.032",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.4.032",
      "body": "s3.4.032: BOT DEE says goodbye like a host: say bye, bye bye, I'm out or hang up in any language and he wishes you well, ends with bye now, unless you change your mind, and closes the call 4 seconds after he finishes if you stay quiet. He now says FloqR as Flocker, BOT DEE as bot"
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.4.030": {
    "id": "whatsnew-s3.4.030",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.4.030",
      "body": "s3.4.030: My AI portrait beta: upload a photo of yourself and BOT DEE makes a clean, photoreal portrait (plain background, even light) for your talking avatar; 18+, consent each time, Master Admin can set it as the BOT DEE Face still"
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.4.025": {
    "id": "whatsnew-s3.4.025",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.4.025",
      "body": "s3.4.025: BOT DEE chat has a new look: each speaker has one square corner, a cyan side bar and a small cyan wedge, bubbles reach closer to the screen edges, Back sits in the title row, status messages pop up briefly instead of taking space, and the message box starts as one line"
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.4.024": {
    "id": "whatsnew-s3.4.024",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.4.024",
      "body": "s3.4.024: Fix: BOT DEE now uses the owner's cloned voice and the camera button even when older Face beta settings still name another voice"
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.4.022": {
    "id": "whatsnew-s3.4.022",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.4.022",
      "body": "s3.4.022: BOT DEE now speaks in the owner's cloned voice whenever voice is on, with or without his face, and can see what your phone camera points at: ask him what you are holding and he takes one snapshot when you finish speaking (nothing is saved, and he never identifies people"
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.4.016": {
    "id": "whatsnew-s3.4.016",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.4.016",
      "body": "s3.4.016: BOT DEE VIP reserV card stays with you while it is live: after a reload or a paused chat it comes back as the one-line Tap to open link until the 30-minute hold runs out (or, for a pass, the morning after the night; for an unfinished card, 30 minutes after your last cha"
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.4.014": {
    "id": "whatsnew-s3.4.014",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.4.014",
      "body": "s3.4.014: Room SMARTreservation card image: Venue Admins pick the card background in VIP reserV (main photo, logo, an image link, or none) and Master Admin sets the default for every venue in SMARTview Studio → Room; with nothing set, the card uses the venue main photo, then its"
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.4.013": {
    "id": "whatsnew-s3.4.013",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.4.013",
      "body": "s3.4.013: BOT DEE VIP reserV card: picking a night, area, table or party size no longer posts a chat bubble for each tap; BOT DEE posts one summary line (Venue · Night · Table · Party) once everything is set; Hold it stays inactive until night, table and party are chosen; switch"
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.4.012": {
    "id": "whatsnew-s3.4.012",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.4.012",
      "body": "s3.4.012: BOT DEE VIP reserV fixes: SMART card pop-outs are full-screen again (a lost CSS brace had dropped them under the message box); Room SMARTreservation cards keep the venue and night; no more pause message or extra mini cards while you reserve; the floor map and door pass"
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.4.011": {
    "id": "whatsnew-s3.4.011",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.4.011",
      "body": "s3.4.011: BOT DEE web answers beta (FloqR first, filtered Gemini web search in a pop-out, Master Admin Gemini tab); people and venue results as Mini cards or a multiPeople / multiVenue SMARTsearch pop-out; left speech bubbles; Room SMARTreservation asks to spell an unknown club,"
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.4.010": {
    "id": "whatsnew-s3.4.010",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.4.010",
      "body": "s3.4.010: BOT DEE Face beta: the face stays visible as a small tile when a SMART card opens full screen, and Rooms show no big face (off by default, member-size tile when on)"
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.4.009": {
    "id": "whatsnew-s3.4.009",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.4.009",
      "body": "s3.4.009: BOT DEE founder bio (asked about the founder: 3 to 5 highlights, more on request; editable in Master Admin > BOT DEE > Personalization) and a male Gemini Live voice"
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.4.004": {
    "id": "whatsnew-s3.4.004",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.4.004",
      "body": "s3.4.004: BOT DEE Face beta: Anam talking avatar over BOT DEE Voice, behind botDeeFace (off until enabled; AI badge and disclosure always on)"
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.4.003": {
    "id": "whatsnew-s3.4.003",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.4.003",
      "body": "s3.4.003: BOT DEE Room SharedPayment pays through FLOQR Stripe Checkout (each member pays their own line; Stripe test mode in the sandbox)"
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.3.100": {
    "id": "whatsnew-s3.3.100",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.3.100",
      "body": "s3.3.100: BOT DEE parser-first routing — language_help → Gemini chat"
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.3.099": {
    "id": "whatsnew-s3.3.099",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.3.099",
      "body": "s3.3.099: BOT DEE Gemini intent parser for Place vs People (off by default; shadow/on via BOTDEE_INTENT_PARSER)"
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.3.098": {
    "id": "whatsnew-s3.3.098",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.3.098",
      "body": "s3.3.098: BOT DEE Place vs People routing — live city catalog, ambiguous-first attach, Unicode fold, whole-needle rule, sync phrase pack in functions/"
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.3.097": {
    "id": "whatsnew-s3.3.097",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.3.097",
      "body": "s3.3.097: BOT DEE 11-lang place/people lookup phrases (botdee-lookup-phrases-pack)"
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.3.096": {
    "id": "whatsnew-s3.3.096",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.3.096",
      "body": "s3.3.096: BOT DEE ambiguous city-or-person probes People first"
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  },
  "whatsnew-s3.3.093": {
    "id": "whatsnew-s3.3.093",
    "audiences": [
      "patron"
    ],
    "audienceLabel": "patron",
    "lasttextenhun": {
      "title": "What's New s3.3.093",
      "body": "s3.3.093: BOT DEE Place SMARTview Phases A–C (router, smartViewPlaces, Studio place content)"
    },
    "locales": {},
    "beenModsincelasttextenhun": 1
  }
};
  /* help-verbiage-snapshot:end */

  function publishedHelpCopy(entry, lang) {
    if (!entry || !entry.id) return null;
    const row = HELP_VERBIAGE_SNAPSHOT[entry.id];
    if (!row || !row.lasttextenhun) return null;
    const audiences = Array.isArray(row.audiences) ? row.audiences : [];
    if (audiences.length === 1 && audiences[0] === "masterAdmin") return null;
    const code = String(lang || "en").toLowerCase().split(/[-_]/)[0] || "en";
    if (code !== "en") {
      const locale = row.locales && row.locales[code];
      if (!locale || !locale.title || !locale.body) return null;
      return {title: locale.title, body: locale.body};
    }
    if (!row.lasttextenhun.title || !row.lasttextenhun.body) return null;
    return {title: row.lasttextenhun.title, body: row.lasttextenhun.body};
  }

  function localizeEntry(entry) {
    if (!entry) return entry;
    const lang = resolveUiLanguage();
    const base = global.FLOQRI18nHelp?.localize
      ? (global.FLOQRI18nHelp.localize(entry, lang) || entry)
      : (() => {
        const code = String(lang || "en").toLowerCase().split(/[-_]/)[0];
        const row = entry.locales && entry.locales[code];
        if (!row) return entry;
        return Object.assign({}, entry, {
          title: row.title || entry.title,
          body: row.body || entry.body
        });
      })();
    const published = publishedHelpCopy(entry, lang);
    if (!published) return base;
    return Object.assign({}, base, published);
  }

  function registerMany(entries) {
    (entries || []).forEach(register);
  }

  function registerFromHelpNode(node, meta = {}) {
    if (!node || node.nodeType !== 1) return null;
    if (node.dataset?.botdeeHelpRegistered === "1" || node.dataset?.floqaiHelpRegistered === "1") {
      return byId.get(node.dataset.botdeeHelpId || node.dataset.floqaiHelpId || "") || null;
    }
    const title = normalize(meta.title || node.getAttribute("aria-label") || node.querySelector?.("summary")?.getAttribute("aria-label") || "Help");
    const bodyRoot = node.querySelector?.(".botdee-help-body, .help-popout-body, div:not(summary)") || node;
    const body = normalize(meta.body || bodyRoot?.innerText || node.innerText || "");
    const links = [...(node.querySelectorAll?.("a[href]") || [])].map(anchor => ({
      label: normalize(anchor.textContent),
      href: anchor.getAttribute("href") || "",
      searchPhrases: String(anchor.getAttribute("data-search") || "").split("|").map(normalize).filter(Boolean),
      blurb: normalize(anchor.getAttribute("data-blurb") || "")
    })).filter(link => link.href && link.label);
    const id = meta.id || `popout-${slug(title)}-${slug(body).slice(0, 24)}`;
    const entry = register({
      id,
      title,
      body,
      links: links.map(link => ({label: link.label, href: link.href})),
      searchPhrases: [
        title,
        body,
        ...(meta.searchPhrases || []),
        ...links.flatMap(link => [link.label, ...(link.searchPhrases || [])])
      ],
      source: meta.source || "help-popout",
      page: meta.page || (global.location && global.location.pathname) || ""
    });
    // Also register each link as its own searchable help row.
    links.forEach((link, index) => {
      register({
        id: `${id}-link-${index}`,
        title: link.label,
        body: link.blurb || body || `Open “${link.label}” from in-app help.`,
        links: [{label: link.label, href: link.href}],
        searchPhrases: [link.label, ...(link.searchPhrases || [])],
        source: "help-popout-link",
        page: entry.page
      });
    });
    node.dataset.botdeeHelpRegistered = "1";
    node.dataset.botdeeHelpId = id;
    return entry;
  }

  function registerDomHelpPopouts(root = global.document) {
    if (!root || typeof root.querySelectorAll !== "function") return [];
    const nodes = [
      ...root.querySelectorAll("#botDeeHelpPopout"),
      ...root.querySelectorAll("details.help-popout"),
      ...root.querySelectorAll(".botdee-help-popout"),
      ...root.querySelectorAll("[data-botdee-help-entry]")
    ];
    return nodes.map(node => registerFromHelpNode(node, {
      title: node.getAttribute("aria-label") || node.querySelector("summary")?.getAttribute("aria-label") || node.querySelector(".eyebrow")?.textContent || "Help",
      page: global.location?.pathname || ""
    })).filter(Boolean);
  }

  function entries(filterAudience) {
    const all = Array.from(byId.values());
    if (!filterAudience) return all;
    if (filterAudience === true || filterAudience === "accessible") {
      return all.filter(entry => canAccessHelpEntry(entry, viewerAccessFlags));
    }
    return all.filter(entry => (entry.audiences || []).includes(filterAudience));
  }

  function setViewerAudience(audience) {
    viewerAudience = AUDIENCES.includes(audience) ? audience : "patron";
    return viewerAudience;
  }

  function getViewerAudience() {
    return viewerAudience;
  }

  function getViewerAccessFlags() {
    return {...viewerAccessFlags};
  }

  function setViewerAccessFlags(flags = {}) {
    viewerAccessFlags = {
      IsPatron: flagOn(flags.IsPatron) ? 1 : 0,
      IsServiceMember: flagOn(flags.IsServiceMember) ? 1 : 0,
      IsVenueAdmin: flagOn(flags.IsVenueAdmin) ? 1 : 0,
      IsMasterAdmin: flagOn(flags.IsMasterAdmin) ? 1 : 0
    };
    if (viewerAccessFlags.IsMasterAdmin) viewerAudience = "masterAdmin";
    else if (viewerAccessFlags.IsVenueAdmin) viewerAudience = "venueAdmin";
    else if (viewerAccessFlags.IsServiceMember) viewerAudience = "serviceMember";
    else if (viewerAccessFlags.IsPatron) viewerAudience = "patron";
    else viewerAudience = "patron";
    return getViewerAccessFlags();
  }

  function resolveAccessFlagsFromProfile({authUser = null, userDoc = null, tokenClaims = null} = {}) {
    const user = authUser || global.firebase?.auth?.()?.currentUser || null;
    const profile = userDoc || {};
    const email = String(user?.email || profile.email || "").trim().toLowerCase();
    let claims = tokenClaims || {};
    const isMaster = !!(
      flagOn(profile.IsMasterAdmin)
      || flagOn(profile.isMasterAdmin)
      || claims.masterAdmin === true
      || claims.IsMasterAdmin === true
      || (email && MASTER_ADMIN_EMAILS.has(email))
    );
    const isVenue = !!(
      flagOn(profile.IsVenueAdmin)
      || flagOn(profile.isVenueAdmin)
      || flagOn(profile.IsClubAdmin)
      || flagOn(profile.isClubAdmin)
      || flagOn(profile.clubAdmin)
      || claims.clubAdmin === true
      || claims.IsVenueAdmin === true
      || (Array.isArray(profile.adminClubIds) && profile.adminClubIds.length > 0)
    );
    const isService = !!(
      flagOn(profile.IsServiceMember)
      || flagOn(profile.IsserviceMember)
      || flagOn(profile.serviceMember)
      || claims.serviceMember === true
    );
    // Patrons: explicit IsPatron=1, or signed-in user who has not elected service member.
    let isPatron = flagOn(profile.IsPatron);
    if (!isPatron && user && !isService && !isVenue && !isMaster && profile.IsPatron == null && profile.IsServiceMember == null) {
      isPatron = true;
    }
    return {
      IsPatron: isPatron ? 1 : 0,
      IsServiceMember: isService ? 1 : 0,
      IsVenueAdmin: isVenue ? 1 : 0,
      IsMasterAdmin: isMaster ? 1 : 0
    };
  }

  async function resolveViewerAudience({authUser = null, userDoc = null, tokenClaims = null} = {}) {
    const user = authUser || global.firebase?.auth?.()?.currentUser || null;
    let claims = tokenClaims;
    if (user && !claims && typeof user.getIdTokenResult === "function") {
      try { claims = (await user.getIdTokenResult()).claims || {}; } catch (_) { claims = {}; }
    }
    const flags = resolveAccessFlagsFromProfile({authUser: user, userDoc, tokenClaims: claims || {}});
    setViewerAccessFlags(flags);
    return viewerAudience;
  }

  function toSearchIntents(audienceOrFlags) {
    let list;
    if (audienceOrFlags && typeof audienceOrFlags === "object" && !Array.isArray(audienceOrFlags)) {
      list = Array.from(byId.values()).filter(entry => canAccessHelpEntry(entry, audienceOrFlags));
    } else if (typeof audienceOrFlags === "string" && AUDIENCES.includes(audienceOrFlags)) {
      // Legacy single-audience calls: still apply datapoint gate for the current viewer.
      list = entries(audienceOrFlags).filter(entry => canAccessHelpEntry(entry, viewerAccessFlags));
    } else {
      list = entries("accessible");
    }
    return list.map(entry => {
      const localized = localizeEntry(entry) || entry;
      const searchPhrases = Array.from(new Set([
        ...(entry.searchPhrases || []),
        ...(localized.searchPhrases || []),
        localized.title,
        localized.body
      ].map(normalize).filter(Boolean)));
      return {
        id: entry.id,
        kind: "help",
        source: entry.source,
        label: localized.title || entry.title,
        blurb: localized.body || entry.body || entry.title,
        steps: entry.steps || [],
        audiences: entry.audiences || ["patron"],
        helpPartition: entry.helpPartition || HELP_PARTITIONS[(entry.audiences || ["patron"])[0]] || HELP_PARTITIONS.patron,
        links: (entry.links || []).length
          ? entry.links
          : [{label: localized.title || entry.title, href: pageUrl("./botdee.html")}],
        searchPhrases,
        patterns: []
      };
    });
  }

  /* Seed: BOT DEE "?" popout + core onboarding / role help (must stay in sync with UI). */
  registerMany([
    {
      id: "botdee-ask-floqr",
      title: "Ask FloqR with BOT DEE",
      body: "Ask FloqR with BOT DEE — tap the animated mark or wait for the prompt, then type what you want in plain words. Products: Mingl, RydR, BartR, ShoutOut, FloqCAST (superstar), clubs. Goals: say “I want to be able to…” (e.g. become a Club Admin) or “make me a superstar” for steps and links.",
      searchPhrases: ["ask floqr", "bot dee", "botdee", "ask bot dee", "plain words", "i want to be able to", "help", "make me a superstar", "floqai"],
      links: [
        {label: "Open BOT DEE", href: pageUrl("./botdee.html")},
        {label: "Open FloqCAST", href: pageUrl("./floqcast-search.html", {from: "botdee"})}
      ],
      source: "help-repository-seed",
      page: "index.html#botDeeHelpPopout",
      audiences: ["patron", "serviceMember", "venueAdmin"]
    },
    {
      id: "help-sinema-virtual-set",
      title: "Si-nema virtual set",
      body: "Si-nema loads a granted FloqMedia Spatial Studio project as a virtual set. FloqR stores the project id and the pinned revision only — photos, poses, meshes, and semantic geometry stay on FloqMedia. The first FloqR scene save starts a 48-hour edit window from that original server timestamp; later saves do not reset it. After 48 hours, edits need a separate authorization. A video model cannot preserve this geometry exactly.",
      searchPhrases: [
        "si-nema", "sinema", "virtual set", "spatial studio", "pin revision",
        "48 hour", "48-hour", "floqmedia grant", "granted geometry"
      ],
      links: [
        {label: "Open Si-nema", href: pageUrl("./sinema.html", {from: "botdee"})}
      ],
      source: "help-repository-seed",
      audiences: ["patron", "serviceMember", "venueAdmin", "masterAdmin"]
    },
    {
      id: "help-sinema-stencils",
      title: "Si-nema stencils",
      body: "A Si-nema stencil is a place you measured in Spatial Studio, saved with named cameras such as apt_bedroom.cam_bedside. Publish a Si-nema grant for the project, then choose Save as Si-nema stencil on the FloqR tab. Si-nema keeps only the stencil tag, the camera names, and the pinned revision. Your plan, photos, and 3D stay in Spatial Studio. A room with an estimated size stays labeled estimated until you add measurements. Si-nema is in beta.",
      searchPhrases: ["si-nema stencil", "sinema stencil", "save as si-nema stencil", "camera preset", "apt_bedroom.cam_bedside", "stencil tag", "spatial studio cameras"],
      links: [
        {label: "Open Si-nema", href: pageUrl("./sinema.html", {from: "botdee"})}
      ],
      source: "help-repository-seed",
      audiences: ["patron", "serviceMember", "venueAdmin", "masterAdmin"]
    },
    {
      id: "help-sinema-cast-profile",
      title: "Your Si-nema cast profile",
      body: "A cast profile is your own likeness for your Si-nema films. Only you can create yours. Reference photos must show fitted clothing. Nude or underwear photos are refused. Add your height and any body measurements you want, accept the likeness consent, and confirm you are 18 or older. Your profile can be filmed only after an ID age check. You can withdraw consent at any time, and the profile stops being used.",
      searchPhrases: ["cast profile", "si-nema cast", "my likeness", "reference photos", "fitted clothing", "body measurements", "age check", "withdraw consent", "likeness consent"],
      links: [
        {label: "Open Si-nema", href: pageUrl("./sinema.html", {from: "botdee"})}
      ],
      source: "help-repository-seed",
      audiences: ["patron", "serviceMember", "venueAdmin", "masterAdmin"]
    },
    {
      id: "help-sinema-ads-placements",
      title: "Ad breaks and product placement in Si-nema",
      body: "Ad breaks go only where a scene ends. A shot can hold product-placement slots, such as a billboard you walk past. You choose, slot by slot, whether a paid brand may appear. A slot you refuse, or one that is not sold, shows a fictional brand. Episodes with paid placement show a disclosure at the start and after each break.",
      searchPhrases: ["ad break", "mid-roll", "product placement", "placement slot", "billboard", "paid brand", "fictional brand", "paid placement disclosure"],
      links: [
        {label: "Open Si-nema", href: pageUrl("./sinema.html", {from: "botdee"})}
      ],
      source: "help-repository-seed",
      audiences: ["patron", "serviceMember", "venueAdmin", "masterAdmin"]
    },
    {
      id: "help-sinema-ad-screens",
      title: "Screens in your Si-nema film",
      body: "Billboards, LED trucks, coffee trailers, WindowAds, ShoutOut displays, and LED posters in a Si-nema stencil are screen surfaces. When you allow a paid brand on a screen, the brand's approved video or image is added onto that screen after the shot is made, so it looks exactly as the brand approved it. A digital billboard can rotate up to three brands in a scene. Other screens show one brand per scene. A screen you refuse, or one that is not sold, shows a fictional brand.",
      searchPhrases: ["led screen", "billboard ad", "led truck", "coffee trailer", "windowads in film", "shoutout display", "led poster", "screen ad", "rotating billboard", "composited ad"],
      links: [
        {label: "Open Si-nema", href: pageUrl("./sinema.html", {from: "botdee"})}
      ],
      source: "help-repository-seed",
      audiences: ["patron", "serviceMember", "venueAdmin", "masterAdmin"]
    },
    {
      id: "help-sinema-render",
      title: "Rendering a Si-nema shot",
      body: "Si-nema films a shot in two steps. Spatial Studio first makes a guide from your stencil camera: a start frame, an optional end frame, or a short guide clip. Then a video model turns that guide into the finished shot. Luma keeps the room and camera move exactly as in the guide clip. Gemini Omni works from the start and end frames and is used for close-ups. Each try is counted on the shot with its estimated cost, and there is a daily spending limit. Screens stay on a plain pattern until the brand's approved creative is added. Shots with a cast member cannot be rendered until that person's age check is done.",
      searchPhrases: ["render shot", "guide clip", "guide frame", "luma", "gemini omni", "video model", "render cost", "daily render limit", "retake"],
      links: [
        {label: "Open Si-nema", href: pageUrl("./sinema.html", {from: "botdee"})}
      ],
      source: "help-repository-seed",
      audiences: ["patron", "serviceMember", "venueAdmin", "masterAdmin"]
    },
    {
      id: "help-floqr-oidc-floqmedia",
      title: "FloqR account for Spatial Studio",
      body: "Spatial Studio on FloqMedia uses your existing FloqR account. There is no FloqMedia signup. Guest drafts stay in the FloqMedia browser until you confirm attaching them to this FloqR account. FloqR issues a one-time authorization code (PKCE). Access tokens are not stored in the spatial project file.",
      searchPhrases: [
        "spatial studio login", "floqmedia sign in", "floqr oidc", "attach guest draft",
        "no floqmedia signup", "pkce", "authorization code"
      ],
      links: [
        {label: "Continue to FloqMedia Spatial Studio", href: pageUrl("./floqr-oidc-authorize.html", {from: "botdee"})}
      ],
      source: "help-repository-seed",
      audiences: ["patron"]
    },
    {
      id: "help-search-settings-appearance",
      title: "Settings on Search",
      body: "On the Home Search screen, tap Settings to open Profile & Settings on the Appearance tab — Site chrome (Nightlife, Traditional, Black Tiffany, White/Black, Purple & White, Black & Dark Green) lives there. The Settings tile uses the same chrome icon pack as the other Search marks.",
      searchPhrases: ["settings", "appearance", "site chrome", "search settings", "theme settings", "change chrome"],
      links: [{label: "Open Appearance", href: pageUrl("./patron-portal.html", {from: "search", tab: "appearance"})}],
      audiences: ["patron", "serviceMember", "venueAdmin", "masterAdmin"],
      source: "help-repository-seed",
      page: "index.html#settingsBtnCard"
    },
    {
      id: "help-botdee-memory",
      title: "BOT DEE saved chats",
      body: "Open Feature & Orders → My BOT DEE to export or delete your chat history. Chats are saved automatically while you are signed in, so you can come back later. The five-minute pause ends the live BOT DEE session. Guests are not saved. Mingl conversations stay in Mingl.",
      searchPhrases: ["saved chat", "bot dee memory", "chat history", "export bot dee", "delete bot dee history", "pause vs save", "five minute pause", "300 seconds", "my bot dee", "feature and orders", "memory settings"],
      links: [
        {label: "My BOT DEE", href: pageUrl("./patron-portal.html", {tab: "feature-orders", sub: "botdee"})},
        {label: "Open BOT DEE", href: pageUrl("./botdee.html")}
      ],
      audiences: ["patron", "serviceMember", "venueAdmin", "masterAdmin"],
      source: "help-repository-seed",
      page: "patron-portal.html#foBotDeePane"
    },
    {
      id: "help-botdee-knows-of-me",
      title: "What BOT DEE knows of me",
      body: "Facts BOT DEE stored with your approval live in Feature & Orders → My BOT DEE. The list is empty if memory is off or nothing is stored. Export or delete facts here. BOT DEE never stores your IP address. Mingl chats are not copied.",
      searchPhrases: ["what bot dee knows", "bot dee facts", "approved facts", "delete fact", "personalize", "dsar", "my bot dee"],
      links: [{label: "My BOT DEE", href: pageUrl("./patron-portal.html", {tab: "feature-orders", sub: "botdee"})}],
      audiences: ["patron", "serviceMember", "venueAdmin", "masterAdmin"],
      source: "help-repository-seed",
      page: "patron-portal.html#foBotDeePane"
    },
    {
      id: "help-botdee-clear",
      title: "Clear the chat with Clr",
      body: "Type Clr or Clear (capitals do not matter; your language's own word works too). BOT DEE asks yes or no. On yes, the chat is saved under Chats and a new one starts in the same session. Unfinished orders start over. Clearing deletes nothing: the whole chat stays under Chats until you delete your history or account.",
      searchPhrases: ["clr", "clear chat", "clear command", "clear screen", "new chat", "saved chats", "start over"],
      links: [{label: "Open BOT DEE", href: pageUrl("./botdee.html")}],
      audiences: ["patron", "serviceMember", "venueAdmin", "masterAdmin"],
      source: "help-repository-seed",
      page: "botdee.html"
    },
    {
      id: "help-botdee-version-smartview",
      title: "Version SMARTview",
      body: "Type Ver, Vers, or Version — capitals do not matter. BOT DEE shows the version card. A longer question like “what is your version?” still shows that card.",
      searchPhrases: [
        "version smartview", "ver command", "vers command", "version command",
        "bot dee version", "floqr version", "what version is bot dee"
      ],
      links: [{label: "Open BOT DEE", href: pageUrl("./botdee.html")}],
      audiences: ["patron", "serviceMember", "venueAdmin", "masterAdmin"],
      source: "help-repository-seed",
      page: "botdee.html#botDeeChatPage"
    },
    {
      id: "help-botdee-version-smartview-status",
      title: "Version SMARTview status is a live probe",
      body: "Service status is probed on this Version request: Functions and package reachable with Gemini configured → Operational; Functions and package up but Gemini not configured → Degraded; Functions not in this request → Unavailable. It is never a static Not checked label. AI model shows the configured Gemini model id for this deployment even when this turn did not generate. Frontend and backend package stamps can differ; both are labeled. Master Admin may see extra diagnostics after Technical Details — patrons do not.",
      searchPhrases: [
        "version operational", "not checked", "bot dee health", "service status smartview", "gemini version card"
      ],
      links: [{label: "Open BOT DEE", href: pageUrl("./botdee.html")}],
      audiences: ["patron", "serviceMember", "venueAdmin", "masterAdmin"],
      source: "help-repository-seed",
      page: "botdee.html#botDeeChatPage"
    },
    {
      id: "help-botdee-version-smartview-tabs",
      title: "Version SMARTview tabs",
      body: "Overview describes BOT DEE and opens Technical Details without leaving chat. What's New lists verified BOT DEE and Gemini changes only — not Master Admin, beta tester tools, or other FLOQR product notes. Help repeats the Ver / Vers / Version command. Switching tabs or expanding details keeps your unsent draft and scroll. The card uses your Site Chrome — there is no second theme.",
      searchPhrases: [
        "version what's new", "version overview", "technical details bot dee", "version smartview tabs",
        "bot dee what's new", "gemini what's new"
      ],
      links: [{label: "Open BOT DEE", href: pageUrl("./botdee.html")}],
      audiences: ["patron", "serviceMember", "venueAdmin", "masterAdmin"],
      source: "help-repository-seed",
      page: "botdee.html#botDeeChatPage"
    },
    {
      id: "help-botdee-session-popout",
      title: "Room and Place pop-out",
      body: "When BOT DEE opens a Room SMARTview, the card fills the screen and keeps its own controls, including Join Now, Invite, and the itinerary. Close only returns you to this BOT DEE chat. The composer stays at the bottom of the same session, with the same messages. Place SMARTview, People SMARTview, and Version SMARTview stay in the thread and scroll with it. Tap a Place SMARTview to fill the screen with that card and its controls, read it, then Close. Close puts those SMARTviews back in the thread.",
      searchPhrases: [
        "room pop-out", "place pop-out", "open this place", "close room smartview",
        "same bot dee session", "place smartview tap", "room smartview full screen"
      ],
      links: [{label: "Open BOT DEE", href: pageUrl("./botdee.html")}],
      audiences: ["patron", "serviceMember", "venueAdmin", "masterAdmin"],
      source: "help-repository-seed",
      page: "botdee.html#botDeeChatPage"
    },
    {
      id: "help-botdee-room-smartview",
      title: "Room SMARTview",
      body: "In BOT DEE chat, say Open Room SMARTview, Start a group chat, or plan a Cancun trip in plain words. Confirm shows Join Now or Set a schedule. Join Now opens a Mingl-friends session now and does not paint Search. Set a schedule is when the BOT DEE room starts — not Shared Itinerary — and turns on Search SMARTnotification for you and invited Mingl friends. Invite Mingl friends only — host plus 7 guests. Guests can invite too. Joining is not a payment and does not open a shared tab. BOT DEE never takes card numbers. Private BOT DEE messages stay private. Site Chrome follows your Appearance theme. A live room stays open until the host taps End Room, about four hours after it opens, or everyone has been gone about 15 minutes. Pausing private BOT DEE chat is separate.",
      searchPhrases: [
        "room smartview", "start a group chat", "open room smartview", "create a room",
        "group chat bot dee", "talk to bot dee together", "invite mingl friends",
        "let's plan our cancun trip", "let's plan a trip to cancun", "plan a cancun trip",
        "cancun trip with friends", "schedule a room", "join now or set a schedule",
        "when does the room expire", "last person logs out", "one-time live session"
      ],
      links: [{label: "Open BOT DEE", href: pageUrl("./botdee.html")}],
      audiences: ["patron", "serviceMember", "venueAdmin", "masterAdmin"],
      source: "help-repository-seed",
      page: "botdee.html#botDeeChatPage"
    },
    {
      id: "help-smartvisuals-notification",
      title: "Mingl Room SMARTnotification",
      body: "A compact Mingl Room Invitation can appear on Search when you Set a schedule for a BOT DEE room, or when a Mingl friend invited you to one. The host sees their own scheduled room on Search without the Cancun demo query. View Invitation opens Room SMARTview. Join Now goes to BOT DEE, not Mingl chat. Not Now hides the card this tab; Inbox still has Review BOT DEE invite. The Cancun demo query is Studio-only. Art is illustration, not a photo. Join Now rooms without a schedule do not paint Search.",
      searchPhrases: [
        "smartnotification", "smart notification", "mingl room invitation", "view invitation",
        "join at scheduled time", "scheduled room search", "cancun trip", "smartvisuals", "smartstencils", "smartbackgrounds",
        "travel partner", "fly to cancun", "labeled ad"
      ],
      links: [{label: "Open Search", href: pageUrl("./", {start: "search"})}],
      audiences: ["patron", "serviceMember", "venueAdmin"],
      source: "help-repository-seed",
      page: "index.html#categoryPage"
    },
    {
      id: "help-smartvisuals-studio",
      title: "SMARTvisual Studio",
      body: "SMARTvisual Studio is the Master Admin library for SMARTstencils and SMARTbackgrounds. Search and preview packaged art as images. Saved Place SMARTview cards are listed on the right — click one to edit packaged assignment or open Place SMARTview content (aliases, things to do, security). Published SMARTbackgrounds appear in the library list. Drafts need a name, sanitizer and SOS2FA to queue for review; the reason is asked once, at Publish. Review / Publish: select a queued draft so Asset detail shows that file, then Publish (SOS2FA + reason). SMARTbackgrounds accept SVG, JPEG, PNG, or WebP; SMARTstencils stay SVG. Patrons only see published registry assets until Pages ships the file. Ads stay a separate labeled slot.",
      searchPhrases: ["smartvisual studio", "smartstencils", "smartbackgrounds", "place smartview content", "master admin smartvisuals"],
      links: [{label: "SMARTvisual Studio", href: pageUrl("./master-admin.html", {hash: "smartvisualStudio"})}],
      audiences: ["venueAdmin", "masterAdmin"],
      source: "help-repository-seed",
      page: "master-admin.html"
    },
    {
      id: "help-smartview-place-content",
      title: "Place SMARTview content",
      body: "Edit Firestore smartViewPlaces for a canonical city (paris, milan, miami, monaco, washington-dc). Aliases: one per line — Monaco and Monte Carlo map to the same place; Washington DC accepts DC, D.C., and District of Columbia. Things to do: three to five lines shown on the BOT DEE Place Things tab. Security tab copy is patron-facing safety guidance. Save with SOS2FA + reason; Publish makes rows live for BOT DEE (city-only chat shows Things and Security when published). Seed script scripts/seed-smartview-places.js can merge defaults — run with --apply only when appropriate.",
      searchPhrases: ["place smartview content", "smartview places", "monaco monte carlo alias", "washington dc alias", "things to do place tab", "place security tab"],
      links: [{label: "SMARTvisual Studio", href: pageUrl("./master-admin.html", {hash: "smartvisualStudio"})}],
      audiences: ["venueAdmin", "masterAdmin"],
      source: "help-repository-seed",
      page: "master-admin.html"
    },
    {
      id: "help-smartvisuals-room",
      title: "Room SMARTview with SMARTvisuals",
      body: "Room SMARTview shows the invitation: schedule, RSVP or live status, and Join Now. Join Now on Search opens BOT DEE (not Mingl chat) with room= and t=. Type in that BOT DEE room — that is the group chat. SMARTstencils and SMARTbackgrounds follow the authorized room title — Cancun Trip uses travel art, not a real Cancun photo. Private BOT DEE chat is never used to pick art. A labeled Ad below is a sample from those tags. It stays empty for private chat or injection and is not a live advertiser.",
      searchPhrases: [
        "room smartview invitation", "join now mingl", "join at scheduled time", "smartstencils", "smartbackgrounds",
        "cancun trip room", "bot-dee itinerary", "travel partner", "exclusive mingl room deals"
      ],
      links: [{label: "Open BOT DEE", href: pageUrl("./botdee.html")}],
      audiences: ["patron", "serviceMember", "venueAdmin"],
      source: "help-repository-seed",
      page: "index.html#categoryPage"
    },
                {
      id: "help-botdee-room-smartview-schedule",
      title: "Join Now or set a schedule",
      body: "After Room SMARTview setup, choose Join Now or Set a schedule. Join Now opens the BOT DEE session now and does not put a card on Search. Set a schedule is when the BOT DEE room starts — not Shared Itinerary. Saving a future time turns on Search SMARTnotification for you and invited Mingl friends only. Guests RSVP until the room is live, then Join Now opens BOT DEE (not Mingl chat).",
      searchPhrases: [
        "join now or set a schedule", "set a schedule", "schedule a room",
        "join at scheduled time", "smartnotification search", "when does the room start"
      ],
      links: [{label: "Open BOT DEE", href: pageUrl("./botdee.html")}],
      audiences: ["patron", "serviceMember", "venueAdmin", "masterAdmin"],
      source: "help-repository-seed",
      page: "botdee.html#botDeeChatPage"
    },
    {
      id: "help-botdee-room-smartview-invite",
      title: "Invite Mingl friends",
      body: "After you confirm Room SMARTview (Join Now or Set a schedule), Invite shows your Mingl friends only. Tap a friend, or type Invite lorna, to send an Inbox invite (Review BOT DEE invite). After Invite sent, stay on this BOT DEE room and type there — that is the group chat. They tap Inbox Review BOT DEE invite or Search Join Now; both open botdee.html?room= (never Mingl chat). The chip stays greyed with Invite sent so you know it went — tapping again does not send a second invite. That is a Room SMARTview command — it does not open VIP reserV or a People SMARTview Invite. If a chip is you or someone already in the session, it stays marked That's you or Already in this session and does not send another invite. Not a public join link. Cap is host plus 7. Guests can invite more Mingl friends unless the host turns that off. Joining is not a payment.",
      searchPhrases: ["invite others to this chat", "invite friends bot dee", "bring my friends into this conversation", "invite mingl friends", "invite lorna", "review bot dee invite", "that's you", "already in this session", "cannot invite myself", "invite sent", "greyed chip", "mslorna"],
      links: [{label: "Open BOT DEE", href: pageUrl("./botdee.html")}],
      audiences: ["patron", "serviceMember", "venueAdmin", "masterAdmin"],
      source: "help-repository-seed",
      page: "botdee.html#botDeeChatPage"
    },
    {
      id: "help-botdee-room-smartview-join",
      title: "Join a BOT DEE session",
      body: "Open the Inbox invite (Review BOT DEE invite) or Search Join Now while signed in as the Mingl friend it was sent to. Join Now opens BOT DEE (botdee.html?room=, never Mingl chat). Type in that BOT DEE room — the Room SMARTview transcript is the group chat. You and invited Mingl friends share it; names show for members. Wrong account, expired, or revoked invites refuse. Joining the room is not joining a shared tab and does not approve a payment. BOT DEE never takes card numbers.",
      searchPhrases: ["join room smartview", "join this bot dee chat", "can my friends join us", "group chat with lorna", "join now search"],
      links: [{label: "Open BOT DEE", href: pageUrl("./botdee.html")}],
      audiences: ["patron", "serviceMember", "venueAdmin", "masterAdmin"],
      source: "help-repository-seed",
      page: "botdee.html#botDeeChatPage"
    },
    {
      id: "help-botdee-room-smartview-end",
      title: "End Room SMARTview",
      body: "Only the host can end a room. Ending does not charge anyone or erase other people’s private chats. An unpaid shared tab must be paid or voided first. A live room stays open until End Room, about four hours after it opens, or everyone has been gone about 15 minutes. Pausing private BOT DEE chat is not room logout. A guest leaving does not end the room while the host is still present.",
      searchPhrases: ["end this room", "close room smartview", "end group chat bot dee", "when does the room expire", "last person logs out"],
      links: [{label: "Open BOT DEE", href: pageUrl("./botdee.html")}],
      audiences: ["patron", "serviceMember", "venueAdmin", "masterAdmin"],
      source: "help-repository-seed",
      page: "botdee.html#botDeeChatPage"
    },
    {
      id: "help-botdee-room-smartview-tab",
      title: "Room SMARTview shared tab",
      body: "Opt in first. Then add a line. Close as one payer or split. Only confirming uids are charged, via FloqR Stripe. Joining the room does not join a tab. BOT DEE never takes card numbers. Club POS is later.",
      searchPhrases: ["shared tab", "split the bill", "who is paying room", "pay together bot dee"],
      links: [{label: "Open BOT DEE", href: pageUrl("./botdee.html")}],
      audiences: ["patron", "serviceMember", "venueAdmin", "masterAdmin"],
      source: "help-repository-seed",
      page: "botdee.html#botDeeChatPage"
    },
    {
      id: "help-botdee-room-smartview-who-pays",
      title: "Who is paying",
      body: "Ask Who’s paying in a Room SMARTview to see opt-in status. Nobody is charged because someone said buy. Card last four stay on the payer’s own receipt.",
      searchPhrases: ["who's paying", "who is paying", "who pays in the room"],
      links: [{label: "Open BOT DEE", href: pageUrl("./botdee.html")}],
      audiences: ["patron", "serviceMember", "venueAdmin", "masterAdmin"],
      source: "help-repository-seed",
      page: "botdee.html#botDeeChatPage"
    },
    {
      id: "help-botdee-room-smartview-kick",
      title: "Remove someone from Room SMARTview",
      body: "Only the host can remove a guest. A kicked friend cannot read further room messages. A model reply cannot kick anyone.",
      searchPhrases: ["remove from room", "kick from room smartview", "remove jalen"],
      links: [{label: "Open BOT DEE", href: pageUrl("./botdee.html")}],
      audiences: ["patron", "serviceMember", "venueAdmin", "masterAdmin"],
      source: "help-repository-seed",
      page: "botdee.html#botDeeChatPage"
    },
    {
      id: "help-botdee-room-smartview-share",
      title: "Share into Room SMARTview",
      body: "Share this conversation never copies your private BOT DEE thread. BOT DEE shows a preview of selected shareable facts from this message, marked tentative. You can edit or drop facts. Private profiles and SMARTsummary stay out.",
      searchPhrases: ["share this conversation", "share our plans", "share with my friends bot dee"],
      links: [{label: "Open BOT DEE", href: pageUrl("./botdee.html")}],
      audiences: ["patron", "serviceMember", "venueAdmin", "masterAdmin"],
      source: "help-repository-seed",
      page: "botdee.html#botDeeChatPage"
    },
    {
      id: "help-botdee-room-collab",
      title: "Share a headless booking in Room SMARTview",
      body: "When you are in a Room SMARTview, the host's VIP reserV or ShoutOut picks appear for everyone in the session. Members vote Yes or No. Hold it and pay stay with the host — joining and voting are not a payment. BOT DEE never takes card numbers. Stripe still opens in a pop-out.",
      searchPhrases: ["vote the table", "share vip reserv", "vote host pick", "headless booking vote", "shared picks room smartview"],
      links: [{label: "Open BOT DEE", href: pageUrl("./botdee.html")}],
      audiences: ["patron", "serviceMember", "venueAdmin", "masterAdmin"],
      source: "help-repository-seed",
      page: "botdee.html#botDeeChatPage"
    },
    {
      id: "help-botdee-room-elect-host",
      title: "Elect a Room SMARTview host",
      body: "Anyone in the session can be host. Nominate yourself or another joined member. A candidate becomes host at 60 percent of currently joined members (rounded up). If the host leaves, remaining members elect a new host — the room stays open. Kick and End stay with the elected host.",
      searchPhrases: ["make me host", "elect host", "vote for host", "60 percent host", "change room host"],
      links: [{label: "Open BOT DEE", href: pageUrl("./botdee.html")}],
      audiences: ["patron", "serviceMember", "venueAdmin", "masterAdmin"],
      source: "help-repository-seed",
      page: "botdee.html#botDeeChatPage"
    },
    {
      id: "help-botdee-smartview",
      title: "View my SMARTview",
      body: "View my SMARTview shows your People card from public-within-FLOQR fields, using the same Profile Media as your FLOQR public page — not venue or restaurant mocks. Edit my SMARTsummary changes the text in your default profile language. Save translates it to every other FLOQR language, including English. Master Admin → Features → BOT DEE → SMARTviews is where labeled mock venue and restaurant cards live. There is no live Places or Yelp.",
      searchPhrases: ["smartview", "smart view", "view my smartview", "venue card", "restaurant card", "public page", "mock smartview", "people smartview", "person card", "edit my smart summary", "smartsummary", "edit my smartsummary"],
      links: [
        {label: "Open BOT DEE", href: pageUrl("./botdee.html")},
        {label: "My BOT DEE", href: pageUrl("./patron-portal.html", {tab: "feature-orders", sub: "botdee"})},
        {label: "SMARTviews (Master Admin)", href: pageUrl("./master-admin.html") + "#featuresBotDee-smartviews"}
      ],
      audiences: ["patron", "serviceMember", "venueAdmin", "masterAdmin"],
      source: "help-repository-seed",
      page: "master-admin.html#featuresBotDee"
    },
    {
      id: "help-botdee-smartview-edit",
      title: "Edit your SMARTsummary",
      body: "Only you can edit your SMARTsummary, in your default profile language. That language is the source — English is the source only when your default is English. Save is immediate. FLOQR then translates SMARTsummary into every other supported language, including English. Gemini will not overwrite text you edited unless you ask it to regenerate. If your public profile changes, FLOQR asks you to review the summary instead of replacing it.",
      searchPhrases: ["edit smart summary", "edit my smartview", "owner authored summary", "regenerate summary", "smartsummary", "edit smartsummary"],
      links: [{label: "My BOT DEE", href: pageUrl("./patron-portal.html", {tab: "feature-orders", sub: "botdee"})}],
      audiences: ["patron", "serviceMember", "venueAdmin", "masterAdmin"],
      source: "help-repository-seed",
      page: "patron-portal.html#foBotDeePane"
    },
    {
      id: "help-botdee-smartview-translation",
      title: "How SMARTview translation works",
      body: "Your SMARTsummary is stored in your default profile language — that language is the source, even when it is not English. After you save, FLOQR queues a translation to every other supported language, including English. An English viewer sees the English SMARTsummary once that job finishes. While a translation is pending or failed, viewers see the source language with a clear label — never a stale translation presented as current.",
      searchPhrases: ["smartview translation", "translation pending", "source language summary", "stale translation", "english translation", "smartsummary translation"],
      links: [{label: "My BOT DEE", href: pageUrl("./patron-portal.html", {tab: "feature-orders", sub: "botdee"})}],
      audiences: ["patron", "serviceMember", "venueAdmin", "masterAdmin"],
      source: "help-repository-seed",
      page: "patron-portal.html#foBotDeePane"
    },
    {
      id: "help-botdee-smartview-privacy",
      title: "SMARTview privacy and visibility",
      body: "SMARTview shows only fields you already made public within FLOQR. It is not open-web search. Dating appears only with explicit opt-in. Hide a field in My Profile and it leaves SMARTview. Blocked people cannot see your card. Report an incorrect summary from the summary overlay.",
      searchPhrases: ["smartview privacy", "who can see smartview", "dating opt in", "hide smartview field"],
      links: [
        {label: "Profile visibility", href: pageUrl("./patron-portal.html", {tab: "profile"})},
        {label: "Open BOT DEE", href: pageUrl("./botdee.html")}
      ],
      audiences: ["patron", "serviceMember", "venueAdmin", "masterAdmin"],
      source: "help-repository-seed",
      page: "patron-portal.html"
    },
    {
      id: "help-botdee-smartview-media",
      title: "SMARTview photos and videos",
      body: "The compact card uses the same hero as your FLOQR public profile — the first Profile Media item (8 photos + 2 videos). Tap it for Photos and Videos from those public slots. Swipe or use arrows, then X (or Escape) to return to the same chat scroll and unsent draft.",
      searchPhrases: ["smartview photos", "smartview videos", "close overlay", "escape smartview"],
      links: [{label: "Open BOT DEE", href: pageUrl("./botdee.html")}],
      audiences: ["patron", "serviceMember", "venueAdmin", "masterAdmin"],
      source: "help-repository-seed",
      page: "botdee.html#botDeeChatPage"
    },
    {
      id: "help-botdee-smartview-categories",
      title: "SMARTview categories",
      body: "Four tabs: Social, Dating, Dining, and Future Travels. Social opens on Music, then Nightlife, Sports, and Events. Tags are only what you shared — no duplicate headings and no invented trips, ratings, or relationships. Future travel shows only destinations you marked public.",
      searchPhrases: ["smartview categories", "social music tab", "dating dining travels", "future travels smartview"],
      links: [{label: "Open BOT DEE", href: pageUrl("./botdee.html")}],
      audiences: ["patron", "serviceMember", "venueAdmin", "masterAdmin"],
      source: "help-repository-seed",
      page: "botdee.html#botDeeChatPage"
    },
    {
      id: "help-botdee-smartview-chrome",
      title: "SMARTview and Site Chrome",
      body: "People SMARTview uses the viewing patron’s existing FLOQR Site Chrome (Nightlife, Traditional, Black Tiffany, White/Black, Purple & White, Black & Dark Green). There is no second theme setting. Changing chrome updates the card in place without losing your chat draft.",
      searchPhrases: ["smartview chrome", "black tiffany smartview", "site chrome smartview", "theme smartview"],
      links: [{label: "Appearance", href: pageUrl("./patron-portal.html", {tab: "profile"})}],
      audiences: ["patron", "serviceMember", "venueAdmin", "masterAdmin"],
      source: "help-repository-seed",
      page: "botdee.html#botDeeChatPage"
    },
    {
      id: "help-botdee-smartview-review",
      title: "Review and correct a SMARTsummary",
      body: "Gemini drafts the SMARTsummary in your default profile language from public-within-FLOQR fields only — never on each view. If a fact is wrong, hide the source field in Profile visibility or edit the SMARTsummary yourself. Owner-authored text is not overwritten. Profile changes that conflict with your summary ask for a review. Report an incorrect card from the summary overlay.",
      searchPhrases: ["correct smart summary", "wrong smartview", "gemini overwrite", "review smart summary", "smartsummary"],
      links: [{label: "My BOT DEE", href: pageUrl("./patron-portal.html", {tab: "feature-orders", sub: "botdee"})}],
      audiences: ["patron", "serviceMember", "venueAdmin", "masterAdmin"],
      source: "help-repository-seed",
      page: "patron-portal.html#foBotDeePane"
    },
    {
      id: "help-botdee-smartcard",
      title: "People SMARTcards",
      body: "When more than one public FLOQR profile matches, BOT DEE shows compact People SMARTcards in the chat: full-width photo first, then name and handle, then a compact SMARTsummary with no padded box. Tap a card to open that person’s full SMARTview — same stacked layout. Cards use the same public profile and SMARTsummary as SMARTview — not a second stored summary. Opening a card does not call Gemini.",
      searchPhrases: ["smartcard", "smart card", "people smartcard", "who is", "who am i", "compact people card", "select person smartview"],
      links: [
        {label: "Open BOT DEE", href: pageUrl("./botdee.html")},
        {label: "My BOT DEE", href: pageUrl("./patron-portal.html", {tab: "feature-orders", sub: "botdee"})}
      ],
      audiences: ["patron", "serviceMember", "venueAdmin", "masterAdmin"],
      source: "help-repository-seed",
      page: "botdee.html#botDeeChatPage"
    },
    {
      id: "help-botdee-smartcard-search",
      title: "Ask BOT DEE who someone is",
      body: "Ask “Who am I?” to open your own SMARTview. Ask “Who is …”, “What do you know of …”, or “What about …” plus a first name, last name, display name, Mingl or FloqR handle, or a social handle (Instagram, TikTok, X). Matches use those identity fields only — not bios, likes, drinks, or genres. One match opens a People SMARTview card in the chat — not a markdown list or photo dump. Several matches show compact SMARTcards to pick from. Private, blocked, or unpublished profiles are not listed — BOT DEE will not confirm whether that account exists.",
      searchPhrases: ["who am i", "who is", "what do you know of", "what about", "tell me about", "display name", "find person on floqr", "do you know this person", "people search bot dee", "lookup public profile", "identity only", "not bio"],
      links: [{label: "Open BOT DEE", href: pageUrl("./botdee.html")}],
      audiences: ["patron", "serviceMember", "venueAdmin", "masterAdmin"],
      source: "help-repository-seed",
      page: "botdee.html#botDeeChatPage"
    },
    {
      id: "help-botdee-smartcard-sync",
      title: "SMARTsummary stays in sync",
      body: "Edit your SMARTsummary in your default profile language. Save is immediate. Cards and SMARTview already showing you update from the same record. Translations to other FLOQR languages run in the background and never overwrite a newer edit. If you hide your public profile, block someone, or delete the account, those cards disappear. Gemini does not overwrite text you wrote.",
      searchPhrases: ["smartsummary sync", "card update live", "edit summary translations", "hide profile smartcard", "gemini overwrite summary"],
      links: [{label: "My BOT DEE", href: pageUrl("./patron-portal.html", {tab: "feature-orders", sub: "botdee"})}],
      audiences: ["patron", "serviceMember", "venueAdmin", "masterAdmin"],
      source: "help-repository-seed",
      page: "patron-portal.html#foBotDeePane"
    },
    {
      id: "help-botdee-smartview-troubleshoot",
      title: "SMARTview troubleshooting",
      body: "Empty card: the patron hid those fields or you are blocked. Save failed: sign in and retry — translations queue on the server, not this browser. Pending or failed translation shows the source language with a label. Edit is owner-only. Master Admin SMARTviews is still the mock catalog; live Places and Yelp stay off until counsel. Theme follows Site Chrome — there is no second SMARTview theme.",
      searchPhrases: ["smartview not showing", "smartview save failed", "empty smartview", "places yelp smartview"],
      links: [
        {label: "Open BOT DEE", href: pageUrl("./botdee.html")},
        {label: "SMARTviews (Master Admin)", href: pageUrl("./master-admin.html") + "#featuresBotDee-smartviews"}
      ],
      audiences: ["patron", "serviceMember", "venueAdmin", "masterAdmin"],
      source: "help-repository-seed",
      page: "master-admin.html#featuresBotDee"
    },
    {
      id: "help-botdee-research-library",
      title: "BOT DEE Research Library",
      body: "Save places and cards you asked BOT DEE about. A Google Place ID is not a copy of Google’s photos or reviews. You can refresh or delete a saved item. Licensed caches stay off until the provider is approved.",
      searchPhrases: ["research library", "saved places", "google place id", "refresh research"],
      links: [{label: "Open BOT DEE", href: pageUrl("./botdee.html")}],
      audiences: ["patron", "serviceMember", "venueAdmin", "masterAdmin"],
      source: "help-repository-seed",
      page: "master-admin.html#featuresBotDee"
    },
    {
      id: "help-botdee-explain",
      title: "Explain My Recommendation",
      body: "Each recommendation can show evidence, the date it was checked, whether personalization was on, and if a placement is sponsored. You can ask BOT DEE not to personalize this search.",
      searchPhrases: ["explain my recommendation", "why this result", "sponsored", "don't personalize", "nonpersonalized"],
      links: [{label: "Open BOT DEE", href: pageUrl("./botdee.html")}],
      audiences: ["patron", "serviceMember", "venueAdmin", "masterAdmin"],
      source: "help-repository-seed",
      page: "master-admin.html#featuresBotDee"
    },
    {
      id: "help-botdee-privacy-assistant",
      title: "BOT DEE Privacy Assistant",
      body: "Change what other FLOQR users see in My Profile visibility — BOT DEE does not add a second public switch. If web research attached the wrong person, you can dispute it here without changing your profile. BOT DEE cannot promise that a third-party site will delete the original page.",
      searchPhrases: ["privacy assistant", "profile visibility", "wrong person", "dispute match", "not a second public toggle"],
      links: [
        {label: "Profile visibility", href: pageUrl("./patron-portal.html", {tab: "profile"})},
        {label: "Open BOT DEE", href: pageUrl("./botdee.html")}
      ],
      audiences: ["patron", "serviceMember", "venueAdmin", "masterAdmin"],
      source: "help-repository-seed",
      page: "patron-portal.html"
    },
    {
      id: "help-botdee-place-search",
      title: "Ask BOT DEE for FLOQR venues",
      body: "Ask in plain words — sushi restaurants in Washington DC, clubs in DC, or a named club. BOT DEE searches onboarded FLOQR venues only, not Google or Yelp. Place SMARTview is three layers: workflow verbiage, a published SMARTbackground, and tags for the place and topic. City-only prompts (Miami or let's talk Miami) attach the Place SMARTview card without listing onboarded clubs until you ask for clubs or a venue name. Explicit club or dining queries list matching venues plus the destination Place card. VIP reserV follow-ups (for example at Aurelia after reservations in Miami) keep the earlier city Place SMARTview when you answer with a club or date. Matching clubs open the compact card (not a photo well). Things to do, Security, and Commute on the Place card show only what FLOQR already published for that city in smartViewPlaces or venue data — and stay empty when nothing is published. Reserve a table at a club in Milan during Milan Fashion Week starts headless VIP reserV and uses the Milan Fashion Week SMARTbackground. If you only like Fashion Week in Milan, BOT DEE shows the Place card first, then a natural line after it — it does not speak product-internal labels. Pasting BOT DEE's own Place copy is not a ShoutOut or VIP reserV request. If you just want to talk, BOT DEE jokes that Don Papi the founder said humans like talking to bots. Short greetings do not search venues. Intent is remembered for this BOT DEE session. Patron photos stay off unless you asked.",
      searchPhrases: [
        "sushi restaurants", "sushi in washington dc", "restaurants in dc",
        "clubs in washington dc", "dining search", "find a club", "japanese restaurant",
        "bot dee venues", "bot dee restaurants", "reservations in miami",
        "place smartview miami", "vip reserv miami",
        "lets talk miami", "talk miami",
        "milan fashion week", "reserve a table milan", "don papi talking to bots",
        "place smartview intent", "things to do", "place security", "place commute"
      ],
      links: [{label: "Open BOT DEE", href: pageUrl("./botdee.html")}],
      audiences: ["patron", "serviceMember", "venueAdmin", "masterAdmin"],
      source: "help-repository-seed",
      page: "botdee.html#botDeeChatPage"
    },
    {
      id: "help-botdee-page",
      title: "BOT DEE",
      body: "Chat with BOT DEE on the BOT DEE page in plain words: events and clubs, ShoutOut, Mingl, RydR, BartR, FloqCAST, your profile, staff schedules, or Club Admin tools. Press Enter to send a message; Shift+Enter starts a new line. Type help (like version) and BOT DEE explains itself and asks what you want help with. BOT DEE chats like a person (try How are you?) and only looks things up when you ask how to do something in FLOQR. If you are signed in, BOT DEE keeps this chat when you refresh or open another phone. After the pause timer, BOT DEE can recap where you left off — pause does not delete the chat, memories, or workflows. BOT DEE asks how it can help at the start of a conversation (and again if you come back after a pause). Mid-chat replies stay short. Answers use classification for your account. Signed-in BOT DEE uses the same public volunteered profile datapoints you can see (music, food, travel, hobbies, and the rest of Privacy datapoint sharing) — never email, phone, card numbers, or GPS. The + at the top right opens saved chats. Collapse and New chat only hide the canvas — BOT DEE still keeps that history and uses it on Send. Export or delete stays in My BOT DEE. Saved chats, memories, and approved facts live in My Profile → Feature & Orders → My BOT DEE. Tap a photo in the chat to pop it out into a separate window. Close with X or Close to see the chat again.",
      searchPhrases: ["bot dee", "botdee", "ask bot dee", "bot dee page", "chat with bot dee", "help", "bot dee help", "what can you do", "resume chat", "refresh bot dee", "other phone", "general search", "search everything", "what can i search", "enter to send", "shift enter", "how are you bot dee", "floqai", "floqai page", "ask floqai", "public profile", "enlarge photo", "tap photo", "pop out photo", "photo window", "my bot dee", "saved chats", "plus button", "new chat", "collapse chats", "rename chat", "rename chats", "privacy", "session pause", "keyboard"],
      links: [
        {label: "Open BOT DEE", href: pageUrl("./botdee.html")},
        {label: "My BOT DEE", href: pageUrl("./patron-portal.html", {tab: "feature-orders", sub: "botdee"})}
      ],
      audiences: ["patron", "serviceMember", "venueAdmin", "masterAdmin"],
      source: "help-repository-seed",
      page: "botdee.html#botDeeChatPage"
    },
    {
      id: "help-botdee-privacy-session",
      title: "BOT DEE privacy and session",
      body: "The five-minute pause ends this live BOT DEE session. It does not delete this signed-in chat, memories, or workflows. Opt-in copies in My Profile → Feature & Orders → My BOT DEE stay too. Guests stay ephemeral. Mingl chats are never copied here. Press Enter to send a message; Shift+Enter starts a new line. Type help or privacy on the BOT DEE page. The + control lists saved chats without deleting them. Collapse is visual only — Send still uses stored history. Name, tone, and recap live in My Profile → Feature & Orders → My BOT DEE — not as a button on the chat.",
      searchPhrases: ["privacy", "session", "pause", "five minute pause", "5 minute pause", "keyboard", "enter sends", "shift enter", "bot dee settings", "call me", "demeanor", "socially cool", "remind me where we left off"],
      links: [
        {label: "Open BOT DEE", href: pageUrl("./botdee.html")},
        {label: "My BOT DEE", href: pageUrl("./patron-portal.html", {tab: "feature-orders", sub: "botdee"})}
      ],
      audiences: ["patron", "serviceMember", "venueAdmin", "masterAdmin"],
      source: "help-repository-seed",
      page: "patron-portal.html#foBotDeePane"
    },
        {
      id: "help-soccer-jersey",
      title: "Soccer jersey ShoutOut",
      body: "Search Soccer, Jersey, or a country/club (Tanzania, Chelsea). Each photo kit card is the LED back you will see on ShoutOut — Soccer · Jersey · Country or Club. Sizes 96×48, 64×48, 64×32. Name and 2-character mark overlay the kit; numbers stay center-justified.",
      searchPhrases: ["soccer jersey", "jersey", "tanzania jersey", "football kit", "country jersey", "club jersey", "chelsea jersey"],
      links: [
        {label: "Start ShoutOut", href: pageUrl("./", {start: "search"})}
      ],
      source: "help-repository-seed"
    },
    {
      id: "help-floqcast",
      title: "Make me a FloqCAST / superstar",
      body: "Pick a venue → private camera preview → pay $20 (Stripe pop-out) → Club Admin approves in the FloqCAST Queue → Go live on the FloqCAST board. Like a ShoutOut, but live video. Preview links use secret tokens so they cannot be guessed from a club URL.",
      searchPhrases: [
        "floqcast", "floq cast", "floqCast", "make me a floqcast", "make me a floq cast",
        "make me a superstar", "make me a suprstr", "make me a suprstar", "make me a super star", "make me a super-star",
        "superstar", "super star", "super-star", "suprstr", "suprstar", "supr str", "supr star", "go live",
        "live stream", "stream to display", "be a superstar", "become a superstar", "camera to display"
      ],
      links: [
        {label: "Open FloqCAST", href: pageUrl("./floqcast-search.html", {from: "botdee"})}
      ],
      source: "help-repository-seed",
      audiences: ["patron"]
    },
    {
      id: "help-floqcast-choose-venue",
      title: "Choose a FloqCAST venue",
      body: "Search or choose a venue. The first four clubs are the nearest FloqCAST venues (GPS / localization). Cards show screen size and whether sound is supported. Type a club or event name to find more. Only clubs with FloqCAST enabled appear here.",
      searchPhrases: [
        "choose a floqcast venue", "floqcast venue", "nearest floqcast", "floqcast near me",
        "search floqcast club", "floqcast event venue", "closest floqcast", "floqcast sound", "floqcast screen size"
      ],
      links: [
        {label: "Open FloqCAST", href: pageUrl("./floqcast-search.html", {from: "botdee"})}
      ],
      source: "help-repository-seed",
      audiences: ["patron"]
    },
    {
      id: "help-shoutout-choose-venue",
      title: "Choose a ShoutOut venue",
      body: "Search or choose a FLOQR club for your ShoutOut. The first four are nearest (GPS). Cards show LED display sizes supported and whether patrons can create custom ShoutOuts. Select a venue to continue to templates.",
      searchPhrases: [
        "choose a shoutout venue", "shoutout venue", "nearest shoutout", "throw a shoutout",
        "throw shoutout from chat", "headless shoutout",
        "search shoutout club", "display sizes", "patron custom shoutout", "choose location for shoutout"
      ],
      links: [
        {label: "Open ShoutOut", href: pageUrl("./shoutout-search.html", {from: "botdee"})}
      ],
      source: "help-repository-seed",
      audiences: ["patron"]
    },
    {
      id: "help-shoutout-headless-smartview",
      title: "ShoutOut SMARTpreview",
      body: "When you throw a ShoutOut in BOT DEE chat, BOT DEE uses that template's patron input list. Context already in the chat fills venue, shoutout text, names, and numbers. BOT DEE asks only for missing required fields, one at a time — there is no canned phrase you must say. Traditional needs a venue and shoutout text. When the list is complete, ShoutOut SMARTpreview is ready; reply throw it (or skip extras) to send. @handle is optional on Traditional. Photo, jersey, Football Intro, Heist name-only, and Baller's Alert use their own required fields; photo boards still open compose. A FloqR or third-party one-shot still sends venue, sign verbiage, and optional extras in one request.",
      searchPhrases: [
        "headless shoutout smartview", "shoutout smartview", "shoutout smartpreview",
        "choose shoutout template", "include my handle", "floqr card handle",
        "throw shoutout photo", "throw shoutout video", "bot dee shoutout preview",
        "headless shoutout extras", "smartpreview", "throw a shoutout",
        "happy birthday shoutout", "shoutout text", "patron input list"
      ],
      links: [
        {label: "Open BOT DEE", href: pageUrl("./botdee.html", {from: "botdee"})},
        {label: "Open ShoutOut", href: pageUrl("./shoutout-search.html", {from: "botdee"})},
        {label: "SMARTpreview (Master Admin)", href: pageUrl("./master-admin.html") + "#featuresBotDee-smartpreview"}
      ],
      source: "help-repository-seed",
      audiences: ["patron", "masterAdmin"]
    },
    {
      id: "help-botdee-headless-vip",
      title: "VIP reserV from BOT DEE chat",
      body: "Say book a table at Aurelia in BOT DEE and stay in this chat. The VIP reserV dock shows nights (closed nights stay listed), live table colors (green available, amber held, red booked), and party size clamped to that table. Tap a table to select it — only Hold it starts a 30-minute hold. I agree records Terms (legal text stays English) and Stripe opens in a pop-out; this chat stays. After pay, the pass returns to this chat. Map, Terms, pay, and pass are pop-outs, not vip.html. BOT DEE never takes card numbers. Joining a Room SMARTview is not a payment.",
      searchPhrases: [
        "headless vip", "vip from chat", "hold a table at aurelia", "book a table",
        "do a reservation", "mezzanine", "vip reserv bot dee", "book vip in bot dee",
        "v1 aurelia", "hold it vip", "floor plan bot dee", "vip popout", "cancel hold"
      ],
      links: [
        {label: "Open BOT DEE", href: pageUrl("./botdee.html", {from: "botdee"})}
      ],
      source: "help-repository-seed",
      audiences: ["patron", "masterAdmin"]
    },
    {
      id: "help-features-smartview",
      title: "Features SMARTview",
      body: "Features SMARTview is the product catalog for BOT-DEE, Mingl, ShoutOut, RydR, floqCast, VIP reserV, Si-nema, and Si-tube. Open Overview, What's New, Feature Journey, All Features, Coming Soon, or Past/Retired. The catalog page opens without Search sign-in. Close dismisses the product detail sheet. Status is Production when Enable Feature is on and Enable Beta Feature is off, Testing when both are on, Beta when only Enable Beta Feature is on, and In development when Enable Feature is off. Coming Soon lists In development only. Dates stay Not verified — do not invent a release date. What's New stays empty until a reviewer approves a verified release. This is not Room SMARTview, not Version SMARTview. Plans are never treated as shipped.",
      searchPhrases: [
        "features smartview", "feature catalog", "what can mingl do", "product features",
        "coming soon si-nema", "si-tube", "bot-dee features", "feature journey",
        "what can rydr do", "what can floqcast do", "rydr", "floqcast",
        "close product detail", "catalog without search sign-in"
      ],
      links: [
        {label: "Open Features SMARTview", href: pageUrl("./features-smartview.html", {from: "botdee"})},
        {label: "Open BOT DEE", href: pageUrl("./botdee.html", {from: "botdee"})}
      ],
      source: "help-repository-seed",
      audiences: ["patron", "masterAdmin"]
    },
    {
      id: "help-features-smartview-status",
      title: "Production, Testing, Beta, In development",
      body: "Features SMARTview shows Production (Prod) when Enable Feature is on and Enable Beta Feature is off — live for everyone, including ShoutOut's packaged default. Testing is both flags on. Beta is Enable Beta Feature only. In development is Enable Feature off. Coming Soon is In development only. Dates stay Not verified — do not invent a release date. Merged on is a pull-request merge time, not Available since. Released still needs deployment or availability evidence. SAMPLE catalog rows and conversation claims are not proof of a live release. Catalog products include RydR and floqCast (brand spelling floqCast).",
      searchPhrases: [
        "testing beta in development", "production prod", "date implemented", "merged on", "available since",
        "not verified feature", "released evidence", "status testing", "status production"
      ],
      links: [
        {label: "Open Features SMARTview", href: pageUrl("./features-smartview.html", {from: "botdee"})}
      ],
      source: "help-repository-seed",
      audiences: ["patron", "masterAdmin"]
    },
    {
      id: "help-features-smartview-botdee",
      title: "Ask BOT DEE about a product",
      body: "In BOT DEE say What can Mingl do, What can RydR do, What can floqCast do, What changed in ShoutOut, What is coming to Si-nema, or When was VIP reserV implemented. BOT DEE answers from the Features catalog with citations. It reports Production, Testing, Beta, or In development and will not treat a plan as shipped. Dates are not verified. Type Ver for Version SMARTview. Type Open Room SMARTview for a shared room. Those are different cards.",
      searchPhrases: [
        "what can mingl do", "what changed in shoutout", "what is coming to si-nema",
        "when was vip reserv implemented", "ask bot dee features", "features catalog citation"
      ],
      links: [
        {label: "Open BOT DEE", href: pageUrl("./botdee.html", {from: "botdee"})},
        {label: "Open Features SMARTview", href: pageUrl("./features-smartview.html", {from: "botdee"})}
      ],
      source: "help-repository-seed",
      audiences: ["patron", "masterAdmin"]
    },
    {
      id: "help-vip-book-table",
      title: "Book a VIP table (VIP reserV)",
      body: "Search a VIP reserV club, pick a night on the floor map, hold a table, accept Terms, and pay the deposit when the club requires one. Open VIP reserV from Search (when granted) or the profile menu. Choose a venue first, then the floor map and night, tap a green table (details open in a pop-out), hold it for 30 minutes, continue to the Terms page, and pay the deposit with FloqR Stripe (or confirm without checkout if the venue does not require a deposit). A table only shows booked/unavailable (isReserved=1) after that payment or no-deposit confirm — a hold alone stays amber. Bars and the DJ booth are never bookable. At Aurelia, use Explore 3D walk-through for the interactive room (2D map stays the booking UI). Brand name VIP reserV is never translated.",
      searchPhrases: [
        "vip reserv", "vipreserv", "vip table", "book a table", "book vip", "reserve a table",
        "table reservation", "vip booth", "floor map", "decades table", "lima twist table",
        "table deposit", "hold a table", "aurelia vip", "aurelia 3d", "explore 3d", "3d walk-through",
        "search a vip reserv club", "isReserved", "headless vip", "vip from chat", "mezzanine",
        "hold a vip table at aurelia"
      ],
      links: [
        {label: "Open VIP reserV", href: pageUrl("./vip.html", {from: "botdee"})},
        {label: "Aurelia 3D walk-through", href: pageUrl("./reports/vip-aurelia-demo/", {from: "botdee"})}
      ],
      source: "help-repository-seed",
      audiences: ["patron", "venueAdmin", "masterAdmin"]
    },
    {
      id: "help-vip-choose-venue",
      title: "Choose a VIP reserV venue",
      body: "Only clubs subscribed to VIP reserV appear here. The first four are nearest (GPS). Cards show open days, minimum deposit, dress code, and age. Search by name, city, or genre, then Select venue to open that club’s floor map and night picker.",
      searchPhrases: [
        "choose a venue", "vip venue", "subscribed clubs", "vip reserv clubs",
        "only clubs subscribed", "select venue vip", "vip deposit", "vip dress code", "nearest vip"
      ],
      links: [
        {label: "Open VIP reserV", href: pageUrl("./vip.html", {from: "botdee"})}
      ],
      source: "help-repository-seed",
      audiences: ["patron", "venueAdmin", "masterAdmin"]
    },
    {
      id: "help-vip-floor-map",
      title: "VIP reserV floor map",
      body: "Green = available, amber = held (30 min), red = booked (only after deposit paid when required — or after confirm when the club does not require a deposit), grey = not bookable / blocked, blue = DJ booth. On phones the map opens on one area with chips to jump; pinch and pan; targets are at least 44px. Area names are club-editable; printed table labels stay as drawn. Decades, Lima Twist Club, and Aurelia each have a published 2D plan; Aurelia also offers Explore 3D walk-through.",
      searchPhrases: ["vip floor map", "floor plan", "table map", "dj booth blue", "available green", "aurelia floor map"],
      links: [
        {label: "Open VIP reserV", href: pageUrl("./vip.html", {from: "botdee"})},
        {label: "Aurelia 3D walk-through", href: pageUrl("./reports/vip-aurelia-demo/", {from: "botdee"})}
      ],
      source: "help-repository-seed",
      audiences: ["patron", "venueAdmin", "masterAdmin"]
    },
    {
      id: "help-vip-terms-consent",
      title: "VIP reserV Terms & consent",
      body: "After you hold a table, VIP reserV opens a separate Terms page with the full venue Terms text. Accept once (covers refund, no-show, age 21+, and minimum spend). Optional marketing is separate. Consent is stored with the Terms version hash before FloqR Stripe Checkout — then receipt and door pass, like a paid ShoutOut.",
      searchPhrases: ["vip terms", "table terms", "vip consent", "accept terms vip", "minimum spend disclosure", "vip terms of use"],
      links: [
        {label: "Open VIP reserV", href: pageUrl("./vip.html", {from: "botdee"})},
        {label: "VIP Terms page", href: pageUrl("./vip-terms.html", {from: "botdee"})}
      ],
      source: "help-repository-seed",
      audiences: ["patron", "venueAdmin"]
    },
    {
      id: "help-vip-door-pass",
      title: "VIP reserV door pass",
      body: "After your deposit confirms, open My Profile → Guest List & reserV (or ?tab=passes) and tap Show pass for a one-time QR. Open full pass opens pass.html. Bring ID 21+. Door staff use VIP reserV Door to check you in.",
      searchPhrases: ["vip pass", "door pass", "qr table", "vip qr", "show pass", "table check in", "passes"],
      links: [
        {label: "My door passes", href: pageUrl("./patron-portal.html", {from: "botdee", tab: "passes"})},
        {label: "Open VIP reserV", href: pageUrl("./vip.html", {from: "botdee"})}
      ],
      source: "help-repository-seed",
      audiences: ["patron", "serviceMember", "venueAdmin"]
    },
    {
      id: "help-vip-door-ops",
      title: "VIP reserV door check-in",
      body: "VIP Managers open VIP reserV Door for tonight’s list. Scan or paste a pass token, confirm ID 21+, then check in. Mark no-show only after grace. Opening a notify link never changes reservation status. Club Admin → Feature Mgmt → Passes issues guest/promoter QR passes, lists tonight’s passes, reveals QR, and check-in (ID 21+). VIP table Show pass on My Profile still uses the same pass.html viewer.",
      searchPhrases: ["vip door", "door check in", "vip manager", "mark no show", "table door", "club admin passes", "issue pass", "qr door pass", "passes tab"],
      links: [
        {label: "VIP reserV Door", href: pageUrl("./vip-door.html", {from: "botdee"})}
      ],
      source: "help-repository-seed",
      audiences: ["serviceMember", "venueAdmin", "masterAdmin"]
    },
    {
      id: "help-vip-club-admin",
      title: "Club Admin VIP reserV management",
      body: "Club Admin → Feature Mgmt → VIP reserV manages tonight’s reservations: check in, no-show, cancel, block/unblock sections, and walk-in book. Feature Mgmt also holds ShoutOut (Queue / Display / Template Mgmt) and FloqCAST. Firestore isBooked controls map booked status — set to 1 only after deposit pay (FloqMedia/Club Stripe), Club POS confirm, or admin-recorded payment. Cancel always clears isBooked to 0. For FloqMedia / Club Stripe, Cancel can also refund the deposit per the club’s refund policy (full by default, or hours-based partial/none). Club POS voids stay on Toast/SpotOn. Holds never set isBooked. Door staff can also use VIP reserV Door.",
      searchPhrases: [
        "vip club admin", "manage vip reservations", "vip deposit required", "paid before booked",
        "block vip table", "walk-in vip", "vip admin book", "require deposit before booked",
        "cancel vip refund", "vip refund policy", "clear isBooked", "negate vip payment"
      ],
      links: [
        {label: "Club Admin", href: pageUrl("./admin.html", {from: "botdee", tab: "panelVipReserv"})},
        {label: "VIP reserV Door", href: pageUrl("./vip-door.html", {from: "botdee"})}
      ],
      source: "help-repository-seed",
      audiences: ["venueAdmin", "masterAdmin"]
    },
    {
      id: "help-vip-deposit-settings",
      title: "VIP reserV deposit before booked",
      body: "Clubs set Require deposit before table is marked booked in Club Admin → VIP reserV. When required, holding a table only shows amber; the floor map turns red (booked/unavailable) after FloqR Stripe deposit payment — or after Club Admin records payment on a walk-in. If deposit is not required, confirming Terms marks the table booked without checkout.",
      searchPhrases: [
        "vip deposit settings", "deposit before booked", "table booked after pay",
        "require deposit vip", "isReserved after payment"
      ],
      links: [
        {label: "Club Admin VIP reserV", href: pageUrl("./admin.html", {from: "botdee", tab: "panelVipReserv"})},
        {label: "Book VIP reserV", href: pageUrl("./vip.html", {from: "botdee"})}
      ],
      source: "help-repository-seed",
      audiences: ["venueAdmin", "patron", "masterAdmin"]
    },
    {
      id: "help-vip-payment-collector",
      title: "VIP reserV payment collector & Club POS",
      body: "Preferred for live clubs with Toast/SpotOn: Club POS — FLOQR books, holds, and maps the table; the POS owns deposit, open tab, and spend. Alternatives: Club Stripe (venue Connect from Club Admin → Stripe onboarding — FLOQR stores the account in stripeConnectAccounts, not a typed acct id), FloqMedia Stripe (FloqR platform), or VIP reserV engine + CSV. Aurelia (Demo Club) defaults to FloqMedia Stripe — ask BOT DEE how to set FloqMedia Stripe for Aurelia for the Master Admin and Club Admin steps.",
      searchPhrases: [
        "club pos vip", "toast vip", "spoton vip", "vip payment collector", "floqr stripe vip",
        "club stripe vip", "vip csv export", "vip sandbox", "pos owns payment"
      ],
      links: [
        {label: "Club Admin VIP reserV", href: pageUrl("./admin.html", {from: "botdee", location: "temp-democlub-1", tab: "panelVipReserv"})},
        {label: "Master Admin VIP Payments", href: pageUrl("./master-admin.html", {from: "botdee", tab: "featuresVipPayments"})},
        {label: "Set FloqMedia Stripe for Aurelia", href: pageUrl("./admin.html", {from: "botdee", location: "temp-democlub-1", tab: "panelVipReserv"})}
      ],
      source: "help-repository-seed",
      audiences: ["venueAdmin", "masterAdmin", "patron"]
    },
    {
      id: "help-vip-table-isbooked",
      title: "VIP table isBooked status in Firestore",
      body: "Every VIP-onboarded club keeps one Firestore doc per table number for each night: clubLocations/{locationId}/vipNights/{YYYY-MM-DD}/tables/{tableNumber}. Doc id is the printed table number (e.g. T1, B3). getVipAvailability treats isBooked as the booking-status control for the floor map (booked only when isBooked is \"1\"). After payment completes (FloqMedia Stripe / Club Stripe deposit, Club POS confirm, or admin-recorded payment), isBooked is set to \"1\" and isBookedYes to \"yes\". Free tables stay \"0\" / \"no\". Holds do not set isBooked. Cancel always clears isBooked to \"0\" and, for FloqMedia/Club Stripe, can refund the deposit per Club Admin refund policy. Club Admin can call ensureVipTables to seed upcoming nights; getVipAvailability also ensures docs.",
      searchPhrases: [
        "isBooked", "table is booked firestore", "vip table status", "table number key",
        "vipNights tables", "isBooked yes", "firestore vip tables", "cancel clears isBooked",
        "vip stripe refund", "refund policy vip"
      ],
      links: [
        {label: "Aurelia Club Admin VIP reserV", href: pageUrl("./admin.html", {from: "botdee", location: "temp-democlub-1", tab: "panelVipReserv"})},
        {label: "Book Aurelia VIP", href: pageUrl("./vip.html", {from: "botdee", location: "temp-democlub-1"})}
      ],
      source: "help-repository-seed",
      audiences: ["venueAdmin", "masterAdmin", "patron"]
    },
    {
      id: "help-vip-floqr-stripe-aurelia",
      title: "Set FloqMedia Stripe for Aurelia (Demo Club)",
      body: "Aurelia (temp-democlub-1) uses FloqMedia Stripe (FloqR Checkout) as the default VIP deposit collector — patrons pay on FloqR’s platform Stripe, then the table marks booked.\n\nMaster Admin steps:\n1) Open Master Admin → Features Mgmt → VIP reserV Payments.\n2) Confirm VIP Reservations is enabled for the network (Features & Services / Release Control if needed).\n3) Seed / refresh POS providers only if you also enable Club POS later — not required for FloqMedia Stripe.\n4) Leave Aurelia on FloqMedia Stripe unless a live club needs Club POS or Club Stripe.\n5) After deposits, open VIP reserV Payments → Network VIP billing to review FloqR settlements / invoices.\n\nClub Admin steps (Aurelia):\n1) Sign in as temp_clubadmin_1@floqr-demo.com (Email OTP on home) or your Club Admin account assigned to Aurelia.\n2) Open Club Admin → VIP reserV (location=temp-democlub-1).\n3) Under Payment collector, choose FloqMedia Stripe (FloqR).\n4) Keep Require deposit before table is marked booked checked for demos.\n5) Tap Save payment collector — status should confirm FloqMedia Stripe.\n6) Smoke test: vip.html?location=temp-democlub-1 → hold a table → Terms → Pay deposit (Stripe test card 4242…).\n7) Door / billing: Open Door for check-in; Refresh billing for statements.\n\nDo not choose Club POS for Aurelia demos unless you intentionally connect Toast/SpotOn sandbox. FloqMedia, Stripe, ShoutOut, and VIP reserV stay untranslated brand names.",
      searchPhrases: [
        "aurelia stripe", "floqmedia stripe", "floqr stripe aurelia", "set stripe for aurelia",
        "demo club vip payment", "temp-democlub-1 stripe", "how to configure vip stripe",
        "master admin vip stripe", "club admin vip stripe", "default vip payment aurelia"
      ],
      links: [
        {label: "Aurelia Club Admin VIP reserV", href: pageUrl("./admin.html", {from: "botdee", location: "temp-democlub-1", tab: "panelVipReserv"})},
        {label: "Master Admin VIP Payments", href: pageUrl("./master-admin.html", {from: "botdee", tab: "featuresVipPayments"})},
        {label: "Book Aurelia VIP", href: pageUrl("./vip.html", {from: "botdee", location: "temp-democlub-1"})}
      ],
      source: "help-repository-seed",
      audiences: ["venueAdmin", "masterAdmin", "patron"]
    },
        {
      id: "help-become-club-admin",
      title: "Become a Club Admin",
      body: "Request Club Admin access, then get venue approval.",
      searchPhrases: ["become a club admin", "club admin", "be an admin", "I want to be a club admin"],
      links: [{label: "Request Club Admin access", href: pageUrl("./role-request.html", {from: "botdee", type: "clubAdmin"})}],
      source: "help-repository-seed"
    },
    {
      id: "help-become-dj",
      title: "Become a DJ",
      body: "Elect DJ as your service role and associate with clubs.",
      searchPhrases: ["become a dj", "dj access", "I want to be a dj", "disc jockey"],
      links: [{label: "Request DJ access", href: pageUrl("./role-request.html", {from: "botdee", type: "dj"})}],
      source: "help-repository-seed"
    },
    {
      id: "help-become-promoter",
      title: "Become a Promoter",
      body: "Request Promoter access for guest lists and campaigns.",
      searchPhrases: ["become a promoter", "promoter access", "promotion company"],
      links: [{label: "Request Promoter access", href: pageUrl("./role-request.html", {from: "botdee", type: "promoter"})}],
      source: "help-repository-seed"
    },
    {
      id: "help-role-profiles",
      title: "Role profiles overview",
      body: "See how Club Admin, DJ, Promoter, and hospitality roles work.",
      searchPhrases: ["role profiles", "role profiles overview", "how roles work", "service roles"],
      links: [{label: "Role profiles overview", href: pageUrl("./role-profiles.html", {from: "botdee"})}],
      source: "help-repository-seed",
      audiences: ["patron", "serviceMember", "venueAdmin"]
    },
    {
      id: "help-staff-scheduling",
      title: "Calendar & Scheduler",
      body: "Club Admin Calendar shows Draft (purple), Pending (amber), Confirmed (green), and Open/unfilled cards — each with a written status, not color alone. Scheduler is the people × days draft/publish grid. Website ingest / publicVenueCalendar returns Confirmed assignments only. A green Paid this month pill is shown to Club Admins when staffSchedulingPaid=1.",
      searchPhrases: [
        "staff scheduling", "scheduling subscription", "subscribe $20", "resubscribe", "staffSchedulingPaid",
        "paid this month", "not paid this month", "staff calendar", "schedule shifts", "scheduling portal", "work schedule",
        "draft shift", "purple card", "pending shift", "confirmed shift", "open shift", "unfilled", "assignment card",
        "website ingest", "confirmed only", "public calendar"
      ],
      links: [
        {label: "Scheduling portal", href: pageUrl("./scheduling.html", {from: "botdee"}), search: "scheduling portal", blurb: "DJ / promoter / club shift calendar"},
        {label: "Club Admin Calendar & Scheduler", href: pageUrl("./admin.html", {from: "botdee", tab: "scheduling"}), search: "calendar scheduler", blurb: "Draft / Pending / Confirmed / Open cards plus Scheduler drafts"}
      ],
      source: "help-repository-seed",
      page: "admin.html#panelScheduling"
    },
    {
      id: "help-club-notification-subscriptions",
      title: "Club SMS and WhatsApp notification subscriptions",
      body: "Club Admin → Notifications: Send test alert uses the boxes currently checked. In-app (and Push) writes a System Message in FloqR Inbox. Email uses club admin addresses. SMS and WhatsApp still need a paid subscription plus an E.164 alert phone. Green pill = Firebase subscription 1 (prepaid $10 pack); red = 0. If Send test alert returns Authentication Error - invalid username, Firebase secret TWILIO_ACCOUNT_SID must be the Account SID starting with AC (34 characters) from console.twilio.com — not the Auth Token and not an API Key (SK).",
      searchPhrases: [
        "sms notification subscription", "whatsapp notification subscription", "save notification choices",
        "sms already paid", "notification stripe again", "sms credits", "whatsapp credits",
        "club notifications", "alert phone", "sms subscribed", "green sms", "red whatsapp",
        "invalid username", "twilio account sid", "send test alert", "authentication error",
        "in-app notification", "system message", "floqr inbox test"
      ],
      links: [
        {label: "Club Admin Notifications", href: pageUrl("./admin.html", {from: "botdee", tab: "notifications"})}
      ],
      source: "help-repository-seed",
      page: "admin.html#panelNotifications"
    },
    {
      id: "help-club-sms-notification",
      title: "SMS notification subscription",
      body: "The SMS pill is green when Firebase smsSubscribed is 1 (prepaid $10 pack, 466 credits, not monthly or yearly). Red/flashing means 0 — open ? and tap Subscribe $10. Credits remaining and last paid date are in this help. Uncheck SMS and Save to pause alerts without losing the paid pack.",
      searchPhrases: ["sms", "sms credits", "sms subscribe", "green sms", "466 credits"],
      links: [
        {label: "Club Admin Notifications", href: pageUrl("./admin.html", {from: "botdee", tab: "notifications"})}
      ],
      source: "help-repository-seed",
      page: "admin.html#panelNotifications"
    },
    {
      id: "help-club-whatsapp-notification",
      title: "WhatsApp notification subscription",
      body: "The WhatsApp pill is green when Firebase whatsappSubscribed is 1 (prepaid $10 pack, 233 credits, not monthly or yearly). Red/flashing means 0 — open ? and tap Subscribe $10. Credits remaining and last paid date are in this help. Uncheck WhatsApp and Save to pause alerts without losing the paid pack.",
      searchPhrases: ["whatsapp", "whatsapp credits", "whatsapp subscribe", "red whatsapp", "233 credits"],
      links: [
        {label: "Club Admin Notifications", href: pageUrl("./admin.html", {from: "botdee", tab: "notifications"})}
      ],
      source: "help-repository-seed",
      page: "admin.html#panelNotifications"
    },
    {
      id: "help-schedule-message-templates",
      title: "Schedule message templates",
      body: "Club Admin → Notifications → Message templates. These are System Messages (Inbox / Email / SMS / WhatsApp), not ShoutOuts. Edit title and body for New shift needs confirmation, Schedule update, Shift confirmed, and Shift declined. Placeholders: {club} {role} {when} {link} {worker}. Worker inbox uses Review & confirm shift — never Open Related ShoutOut.",
      searchPhrases: [
        "message template", "system message", "schedule invite", "shift confirmation message",
        "open related shoutout", "new shift needs your confirmation", "edit system message",
        "notification templates", "confirm or decline this shift"
      ],
      links: [
        {label: "Message templates", href: pageUrl("./admin.html", {from: "botdee", tab: "notifications", notify: "templates"})},
        {label: "Club Admin Notifications", href: pageUrl("./admin.html", {from: "botdee", tab: "notifications"})}
      ],
      source: "help-repository-seed",
      page: "admin.html#notifyTemplatesPane"
    },
    {
      id: "help-ad-invoices",
      title: "Advertising invoices",
      body: "Every advertising payment has an invoice: single ads, monthly ads, advertising subscriptions and Si-nema listings. Each renewal gets its own. It is emailed as a PDF and stays here. You see the invoices you paid and those of clubs you manage. Nobody else can open them.",
      searchPhrases: [
        "ad invoice", "advertising invoice", "invoice", "my invoices", "billing", "ad receipt", "invoice pdf", "subscription invoice"
      ],
      links: [
        {label: "Ad Campaigns", href: pageUrl("./patron-portal.html", {from: "botdee", tab: "ad-campaigns"})}
      ],
      source: "help-repository-seed",
      page: "patron-portal.html#portalAdCampaigns",
      audiences: ["patron", "venueAdmin"]
    },
    {
      id: "help-ad-campaigns",
      title: "Ad Campaigns",
      body: "Post a flyer image or a video of 30 seconds or less for your business, club, promotion group or service (DJ, photographer, promoter, FloqQ). Choose Inline ($45 / 7 days — Search loading splash and feature screens) or Mingl Gist ($25 / 7 days — story scroll), the run length and who should see it (age, gender, cities, interests). Pay by card or monthly subscription; approved accounts can use an invoice. FLOQR reviews every paid ad before it runs. Payments for ads are not refunded. My ads shows the status, views, clicks and your invoice.",
      searchPhrases: [
        "ad campaigns", "advertise", "business account", "inline ad", "mingl gist ad",
        "flyer ad", "html ad", "sponsored", "post an ad", "advertisement"
      ],
      links: [
        {label: "My Profile", href: pageUrl("./patron-portal.html", {from: "botdee", tab: "profile"})},
        {label: "Ad Campaigns", href: pageUrl("./patron-portal.html", {from: "botdee", tab: "ad-campaigns"})}
      ],
      source: "help-repository-seed",
      page: "patron-portal.html#portalAdCampaigns",
      audiences: ["patron"]
    },
                                {
      id: "help-completed-shoutouts",
      title: "Completed ShoutOuts",
      body: "Completed ShoutOuts are club-approved (and finished) ShoutOuts kept for your records. Archive moves a ShoutOut out of Completed into Archive with compressed text and media (when the original included media). Re-Use opens Search to throw the same wording again. Save as my template appears only when the template background is modifiable (IsModifiable). Paid receipts stay in FloqR Inbox.",
      searchPhrases: [
        "completed shoutouts", "completed shoutout", "archive shoutout", "archived shoutouts",
        "re-use shoutout", "reuse shoutout", "shoutout history", "paid shoutout history",
        "save as template", "modifiable template", "IsModifiable", "pending shoutouts",
        "my shoutout templates", "shoutout receipt", "compressed shoutout"
      ],
      links: [
        {label: "My ShoutOuts", href: pageUrl("./patron-portal.html", {from: "botdee", tab: "shoutouts"})},
        {label: "Archive", href: pageUrl("./patron-portal.html", {from: "botdee", tab: "shoutouts", sub: "archive"})},
        {label: "FloqR Inbox", href: pageUrl("./patron-portal.html", {from: "botdee", tab: "inbox"})}
      ],
      source: "help-repository-seed",
      page: "patron-portal.html#portalShoutouts"
    },
    {
      id: "help-archived-shoutouts",
      title: "Archived ShoutOuts",
      body: "Archive stores a compressed copy of your completed ShoutOut text and media (when the original included media) in low-cost Firebase storage, and removes it from Completed. Open Archive anytime to review past ShoutOuts. Re-Use still works from Archive.",
      searchPhrases: [
        "archive shoutout", "archived shoutouts", "compressed shoutout media", "shoutout archive tab"
      ],
      links: [
        {label: "Archive", href: pageUrl("./patron-portal.html", {from: "botdee", tab: "shoutouts", sub: "archive"})},
        {label: "Completed ShoutOuts", href: pageUrl("./patron-portal.html", {from: "botdee", tab: "shoutouts", sub: "completed"})}
      ],
      source: "help-repository-seed",
      page: "patron-portal.html#shoutoutArchivePane"
    },
    {
      id: "help-schedule-confirm",
      title: "Confirm assigned shifts",
      body: "Inbox / Email / SMS links open Work Calendar. Look at each pending assignment, tick it (or Select all), then Approve selected. Opening the link does not confirm. Only the assigned service member can approve — Club Admin cannot confirm on their behalf.",
      searchPhrases: [
        "confirm shift", "approve shift", "select all shifts", "pending assignment",
        "schedule notify", "review and confirm shift", "my assigned shifts", "decline shift"
      ],
      links: [
        {label: "Work Calendar", href: pageUrl("./patron-portal.html", {from: "botdee", tab: "work-calendar"})},
        {label: "Message templates", href: pageUrl("./admin.html", {from: "botdee", tab: "notifications", notify: "templates"})}
      ],
      source: "help-repository-seed",
      page: "patron-portal.html#portalWorkCalendar",
      audiences: ["serviceMember", "venueAdmin"]
    },
    {
      id: "help-template-catalog-report",
      title: "Template catalog report",
      body: "Lists every ShoutOut template type and which LED sizes it supports (Is96x48, Is64x48, Is64x32). A venue only offers a template when at least one of those flags is 1 and the matching VenueSupports* flag is 1. Birthday / split-media templates are 1 on 96×48, 64×48, and 64×32. 96×48 is 3-line side-by-side; 64×48 and 64×32 loop the photo then the 3-line shoutout with a FLOQR + handle card.",
      searchPhrases: [
        "template catalog", "template types", "Is96x48", "display sizes", "which templates",
        "split media", "birthday 64x32", "template report"
      ],
      links: [
        {label: "Club Admin Reports", href: pageUrl("./admin.html", {from: "botdee", tab: "reports"})},
        {label: "Master Admin Template Catalog", href: pageUrl("./master-admin.html", {from: "botdee", tab: "templateCatalogReport"})}
      ],
      source: "help-repository-seed",
      page: "admin.html#panelReports"
    },
    {
      id: "help-club-display-screens",
      title: "FLOQR display screens",
      body: "Firebase clubLocations stores VenueSupports96x48, VenueSupports64x48, and VenueSupports64x32 as 0 or 1. templates stores Is96x48, Is64x48, and Is64x32 the same way. A venue only lists a template when at least one pair is 1. Xibo URLs stay display.html?location=id and display2.html?location=id — screen size is not in the URL. Birthday is offered on all three sizes (3-line side-by-side on 96×48; photo/shoutout loop on 64×48 and 64×32). Primary is display.html. Secondary is display2.html.",
      searchPhrases: [
        "display screens", "64x48", "96x48", "64x32", "primary shoutout led",
        "birthday template screen", "VenueSupports96x48", "Is96x48", "xibo display url",
        "screen datapoint", "led size"
      ],
      links: [
        {label: "Club Public Profile display screens", href: pageUrl("./admin.html", {from: "botdee", tab: "public-profile"})},
        {label: "Display 1 (Xibo)", href: "./display.html"}
      ],
      audiences: ["venueAdmin"],
      source: "help-repository-seed",
      page: "admin.html#panelPublicProfile"
    },
                {
      id: "help-donpapi-led-wall",
      title: "DonPapi ShoutOut LED wall",
      body: "VIP ShoutOuts are carried by busboys on the handheld DonPapi LED wall — held in the air in front of patrons with the shoutout message on the center screen (club name at the top, glowing white scalloped border). Table LEDs (64×32) and portrait walls (960×1900) remain for other formats.",
      searchPhrases: [
        "donpapi", "don papi", "led wall", "vip sign", "handheld led", "busboy shoutout",
        "bus boys carry", "shoutout led", "checking in", "we're outside"
      ],
      links: [
        {label: "Club public profile gallery", href: pageUrl("./club-profile.html", {from: "botdee", location: "temp-democlub-1"})},
        {label: "Display (VIP LED)", href: pageUrl("./display.html", {from: "botdee", location: "temp-democlub-1"})}
      ],
      audiences: ["patron"],
      source: "help-repository-seed",
      page: "club-profile.html"
    },
    {
      id: "help-staff-week-calendar",
      title: "Scheduler",
      body: "Club Admin Scheduler is a people × days week grid. Save shift closes the editor with Schedule card successfully saved. Create drafts, Publish schedule so workers confirm pending until confirmed, Select shifts to multi-delete, and Website ingest to put published shifts on the club site. Default shift window = club open − 2 hours through close + 1 hour.",
      searchPhrases: [
        "scheduler", "schedule grid", "week calendar", "round robin", "publish schedule", "people days",
        "shift chips", "worker photo", "staff schedule", "7shifts", "assign shift",
        "open minus two hours", "copy previous week", "public holiday",
        "pending shift", "confirmed shift", "delete shift", "select shifts", "multi delete",
        "user guide", "create a schedule", "schedule card successfully saved", "save shift"
      ],
      links: [
        {label: "Club Admin Scheduler", href: pageUrl("./admin.html", {from: "botdee", tab: "scheduling"})}
      ],
      source: "help-repository-seed",
      page: "admin.html#schedGridHeading"
    },
    {
      id: "help-staff-schedule-user-guide",
      title: "Staff Scheduling User Guide",
      body: "Open the ? beside Scheduler on Club Admin Scheduling. Create draft shifts, Publish schedule so workers confirm pending→confirmed, then Select shifts to delete several at once. Example: all Wednesday drafts plus a Thursday confirmed chip.",
      steps: [
        "Open Club Admin → Scheduling (unlocked when staffSchedulingPaid=1 / paid this month).",
        "Tap + on a person/day cell, set role and times, leave Save as draft checked, then Save shift. Save closes the editor and shows Schedule card successfully saved. Optional: Round Robin fill or Copy previous week into drafts.",
        "Review dashed draft chips, then tap Publish schedule. Workers get Inbox / Email / SMS / WhatsApp with a confirm link.",
        "Published chips stay pending until the worker confirms. Confirmed has a green outline.",
        "To delete several: tap Select shifts. Filter Drafts, tap Wednesday’s column header, switch to All or Confirmed, tap a Thursday confirmed chip, then Delete selected."
      ],
      searchPhrases: [
        "user guide", "staff scheduling user guide", "create a schedule", "create schedule",
        "publish schedule", "how to schedule staff", "how to publish a schedule",
        "make a schedule", "staff schedule steps", "scheduling help", "scheduler"
      ],
      links: [
        {label: "Scheduler help", href: pageUrl("./admin.html", {from: "botdee", tab: "scheduling"})},
        {label: "Club Admin Scheduling", href: pageUrl("./admin.html", {from: "botdee", tab: "scheduling"})}
      ],
      source: "help-repository-seed",
      page: "admin.html#schedGridHeading"
    },
    {
      id: "help-create-publish-schedule",
      title: "Create and publish a staff schedule",
      body: "Add draft shifts on the people × days grid, review chips, then Publish schedule. Workers must confirm before a shift becomes confirmed. BOT DEE: create a schedule, publish schedule, how to schedule staff.",
      steps: [
        "Open Club Admin → Scheduling after the venue is paid this month.",
        "Manual: tap + on a cell, set worker/role/times, Save as draft. Repeat, or use Round Robin / Copy previous week.",
        "Tap Publish schedule. Shifts become pending and workers are notified to confirm.",
        "The worker uses the Inbox / Email / SMS / WhatsApp confirm link. The chip then shows confirmed."
      ],
      searchPhrases: [
        "create a schedule", "create schedule", "publish schedule", "how to publish a schedule",
        "how to schedule staff", "make a work schedule", "assign shifts", "save as draft",
        "pending until confirmed", "worker confirm shift"
      ],
      links: [
        {label: "Create and publish (Scheduler)", href: pageUrl("./admin.html", {from: "botdee", tab: "scheduling"})}
      ],
      source: "help-repository-seed",
      page: "admin.html#schedGridHeading"
    },
    {
      id: "help-multi-delete-shifts",
      title: "Delete multiple scheduled or draft shifts",
      body: "Select shifts, mix day headers and chips, then Delete selected. Example: all Wednesday drafts plus one Thursday confirmed shift.",
      steps: [
        "On the week grid, tap Select shifts.",
        "Choose Drafts, then tap the Wednesday column header to select every Wednesday draft.",
        "Switch the filter to All or Confirmed and tap the Thursday confirmed chip (or any other chips you want gone).",
        "Tap Delete selected and confirm. Drafts vanish quietly; pending and confirmed workers get a cancelled notice if they were already notified."
      ],
      searchPhrases: [
        "multi delete", "delete multiple shifts", "delete wednesday drafts", "delete confirmed shift",
        "select shifts", "bulk delete shifts", "delete drafts", "delete thursday shift",
        "remove several shifts", "multi-delete schedule"
      ],
      links: [
        {label: "Multi-delete (Scheduler)", href: pageUrl("./admin.html", {from: "botdee", tab: "scheduling"})}
      ],
      source: "help-repository-seed",
      page: "admin.html#schedGridHeading"
    },
    {
      id: "help-staff-worksheet",
      title: "Work Sheet - Weekly Staff Calendar",
      body: "Elected service members open Work Calendar in Settings. Inbox / Email / SMS confirmation links land here. Review pending assignments, tick each shift (or Select all), then Approve selected — opening the message does not confirm. The week grid shows published colleague shifts. Drafts stay in Club Admin.",
      searchPhrases: [
        "staff calendar", "work sheet", "worksheet", "weekly staff calendar",
        "colleague schedule", "who is working", "my shifts this week", "elected staff schedule",
        "confirm shift", "approve selected", "my assigned shifts"
      ],
      links: [
        {label: "Work Calendar tab", href: pageUrl("./patron-portal.html", {from: "botdee", tab: "work-calendar"})},
        {label: "Work Sheet", href: pageUrl("./staff-worksheet.html", {from: "botdee"})}
      ],
      source: "help-repository-seed",
      page: "staff-worksheet.html",
      audiences: ["serviceMember", "venueAdmin"]
    },
    {
      id: "help-service-members",
      title: "Services & Service Members",
      body: "Everyone starts as a FLOQR patron. On My Profile & Settings, tap Elect to become a service member to unlock this tab. Choose your service role (Waitress, DJ, Promoter, and more), search and select one or more clubs, then submit at the bottom of this page.\n\nProfile template guide — patron social profiles stay on Public Media. Service roles use dedicated profile templates on My Profile:\n• Patron — music, travel, hobbies, nightlife style, looking to meet; 8 photos and 2 short videos.\n• Promoter — active cities, events, guest lists, VIP tables, venue relationships, promo media.\n• DJ — genres, residencies, booking availability, mix links, crowd style, performance media.\n• Waitress / Waitress / Bottle Girl — venue experience, service style, languages, nights, bottle service, professional media.\n• Bus Boys or Security — floor support, door, security stations, venue experience, professional media.\n• Venue Manager — venues managed, ops specialties, staff coordination, professional media.\n\nClub Admin approval — each club's Club Admin approves your association after you submit. Club Admins: open Club Admin → Employee/Workers → Pending Worker Requests (Approve or Reject), or on this tab open Review & elect.",
      searchPhrases: [
        "service members", "services and service members", "request club admin", "request access", "elect service member",
        "worker association", "request dj access", "request promoter", "bus boys or security",
        "venue manager", "approve worker request", "become a waitress", "bottle girl", "affiliate club",
        "profile template guide", "approve waitress", "pending worker requests"
      ],
      links: [
        {label: "Services & Service Members", href: pageUrl("./patron-portal.html", {from: "botdee", tab: "service-members"})},
        {label: "My Profile & Settings", href: pageUrl("./patron-portal.html", {from: "botdee", tab: "profile"})},
        {label: "Club Admin Employee/Workers", href: pageUrl("./admin.html", {from: "botdee", tab: "employees"})}
      ],
      source: "help-repository-seed",
      page: "patron-portal.html#portalServiceMembers",
      audiences: ["patron", "serviceMember", "venueAdmin"]
    },
    {
      id: "help-venue-website-ingest",
      title: "Club website ingest (API, RSS, iframe)",
      body: "Club Admin → Scheduling → Website ingest. Generate a secret (shown once; only a hash is stored). Pull published staff shifts onto the official club website with JSON (?format=json&dataset=schedule|hours|profile|all), RSS, or an iframe snippet. Drafts, worker email, and phone are never included. Rotate the secret if it leaks.",
      searchPhrases: [
        "website ingest", "club website schedule", "rss feed", "iframe schedule",
        "schedule api", "ingest secret", "embed staff schedule", "official website",
        "json schedule feed", "pull schedule onto website"
      ],
      links: [
        {label: "Website ingest", href: pageUrl("./admin.html", {from: "botdee", tab: "scheduling"}) + "#schedWebsiteIngest"}
      ],
      source: "help-repository-seed",
      page: "admin.html#schedWebsiteIngest"
    },
    {
      id: "help-venue-hours-calendar",
      title: "Venue opening hours",
      body: "On Club Public Profile, set the default weekly open/closed hours, then add period overrides for special weeks without losing the default. The public club page shows a Sun–Sat week grid with the date range (e.g. Sun 9 – Sat 15, Aug 2026) and calendar coloring. Upcoming public holidays list open/close hours and call out when they differ from the usual weekday. Staff Scheduling uses open − 2h through close + 1h. Guest List can suggest open nights.",
      searchPhrases: [
        "club hours", "opening times", "venue schedule", "hours exception", "period override",
        "public holiday", "open closed days", "venue calendar"
      ],
      links: [
        {label: "Club Public Profile", href: pageUrl("./admin.html", {from: "botdee", tab: "publicProfile"})}
      ],
      source: "help-repository-seed",
      page: "admin.html#clubVenueHoursCard"
    },
                {
      id: "help-club-admin-affiliation",
      title: "Club Admin venue assignment",
      body: "Club Admins only open the Venue Command Center for a club they are assigned to. Opening admin.html without a venue no longer defaults to Zebbies. Demo accounts temp_clubadmin_N@floqr-demo.com map to temp-democlub-N. Unassigned admins request assignment from Master Admin.",
      searchPhrases: [
        "club admin assignment", "affiliated club", "request venue assignment", "temp_clubadmin",
        "temp-democlub", "not an elected club admin", "zebbies default"
      ],
      links: [
        {label: "Request Club Admin access", href: pageUrl("./role-request.html", {from: "botdee", type: "clubAdmin"})},
        {label: "Club Admin portal", href: pageUrl("./admin.html", {from: "botdee"})}
      ],
      audiences: ["venueAdmin", "masterAdmin"],
      source: "help-repository-seed",
      page: "admin.html#adminVenueGate"
    },
    {
      id: "help-venue-command-center",
      title: "Venue Command Center",
      body: "Approve ShoutOuts, review venue performance, and reconcile account activity for this location.",
      searchPhrases: [
        "venue command center", "club admin", "approve shoutouts", "venue performance",
        "account activity", "reconcile account", "floqr club admin"
      ],
      links: [
        {label: "Venue Command Center", href: pageUrl("./admin.html", {from: "botdee"})}
      ],
      audiences: ["venueAdmin", "masterAdmin"],
      source: "help-repository-seed",
      page: "admin.html"
    },
        {
      id: "help-general-notifications",
      title: "General Notifications",
      body: "SOS2FA and other FloqR system messages follow these flags as set in a patrons your user record. Venues or specific independent service members need to subscribe to paid SMS/WhatsApp Twilio services",
      searchPhrases: [
        "general notifications", "email notifications", "sms notifications", "notifyEmail", "notifySms",
        "sos2fa email sms", "notification settings", "twilio", "paid sms",
        "club admin notifications", "whatsapp twilio", "patron user record"
      ],
      links: [
        {label: "My Privacy", href: pageUrl("./patron-portal.html", {from: "botdee", tab: "privacy"})}
      ],
      audiences: ["patron"],
      source: "help-repository-seed",
      page: "patron-portal.html#portalPrivacy"
    },
    {
      id: "help-do-not-sell",
      title: "Do Not Sell or Share",
      body: "Turn this on to opt out of sale/share-style personalization. FLOQR will not score ads with your profile tags. House and all-audience creatives may still show. If your browser sends Global Privacy Control (GPC), we set this automatically. Open the Privacy Policy for CCPA / CPRA details.",
      searchPhrases: [
        "do not sell", "do not share", "ccpa", "cpra", "gpc", "global privacy control",
        "personalized ads", "privacy policy", "download my data", "delete my data", "dsar"
      ],
      links: [
        {label: "My Privacy", href: pageUrl("./patron-portal.html", {from: "botdee", tab: "privacy"})},
        {label: "Privacy Policy", href: pageUrl("./privacy.html", {from: "botdee"})}
      ],
      audiences: ["patron"],
      source: "help-repository-seed",
      page: "patron-portal.html#portalPrivacy"
    },
    {
      id: "help-welcome",
      title: "Welcome to FLOQR",
      body: "Sign in with Google, Microsoft, Facebook, or a One Time Password (OTP). An OTP is a short code FLOQR sends to your email, by SMS (US and Canadian numbers only), or to WhatsApp (worldwide). Type the code within a few minutes to sign in — no password to remember. Each code works only once. Never share your code with anyone.",
      searchPhrases: [
        "welcome", "what is floqr", "about floqr", "sign in", "sign up",
        "what is otp", "one time password", "how does otp work", "sign in code",
        "whatsapp otp", "whatsapp code", "sms otp", "sms code", "verification code"
      ],
      links: [
        {label: "Search", href: pageUrl("./", {start: "search", from: "botdee"})},
        {label: "Mingl", href: pageUrl("./", {start: "mingl", from: "botdee"})}
      ],
      audiences: ["patron"],
      source: "help-repository-seed",
      page: "index.html#landingPage"
    },
    {
      id: "help-shoutout-recommendations",
      title: "ShoutOut Recommendations",
      body: "Pick a style and an event type, then tap Improve My ShoutOut for ideas that fit your template and display size. Tap any idea to put it in your message, then edit it if you like. Use Past ShoutOut brings back one of your earlier messages.",
      searchPhrases: ["shoutout recommendations","shoutout ideas","improve my shoutout","use past shoutout","what should i write","help me write a shoutout","recommendation style"],
      links: [{label: "Search", href: pageUrl("./", {start: "search", from: "botdee"})}],
      audiences: ["patron"],
      source: "help-repository-seed",
      page: "index.html#shoutoutRecommendations"
    },
    {
      id: "help-ai-recommendations",
      title: "AI Recommendations",
      body: "Ideas written for you from the venue, the event type, your draft and your profile. Every idea already fits the lines and characters your chosen display allows. Tap one to use it.",
      searchPhrases: ["ai recommendations","ai shoutout","ai ideas","write my shoutout with ai","personalized shoutout"],
      links: [{label: "Search", href: pageUrl("./", {start: "search", from: "botdee"})}],
      audiences: ["patron"],
      source: "help-repository-seed",
      page: "index.html#shoutoutRecommendations"
    },
    {
      id: "help-trending-shoutouts",
      title: "Trending ShoutOuts",
      body: "Popular ShoutOuts approved by FLOQR, with picks that suit this venue's music first. Tap one to use it.",
      searchPhrases: ["trending shoutouts","popular shoutouts","top shoutouts","approved shoutouts"],
      links: [{label: "Search", href: pageUrl("./", {start: "search", from: "botdee"})}],
      audiences: ["patron"],
      source: "help-repository-seed",
      page: "index.html#shoutoutRecommendations"
    },
    {
      id: "help-generic-shoutouts",
      title: "Generic ShoutOuts",
      body: "Ready-made ideas for common moments such as birthdays and celebrations. Tap one to use it, then make it your own.",
      searchPhrases: ["generic shoutouts","birthday shoutout ideas","celebration shoutout","ready made shoutout"],
      links: [{label: "Search", href: pageUrl("./", {start: "search", from: "botdee"})}],
      audiences: ["patron"],
      source: "help-repository-seed",
      page: "index.html#shoutoutRecommendations"
    },
    {
      id: "help-location-search",
      title: "Location-aware search",
      body: "FLOQR lists events and clubs closest to you first, then by name. When you allow it, FLOQR uses your phone or browser location (GPS); otherwise it estimates your city from your internet connection (IP). Type a place, like Clubs in Monaco, to search somewhere else — results there still start with the closest to you. You can turn location access off in your browser or phone settings.",
      searchPhrases: [
        "location", "my location", "use my location", "gps", "ip location", "why these results",
        "closest first", "nearest first", "sorted by distance", "how are results sorted", "location access",
        "turn off location", "location permission"
      ],
      links: [
        {label: "Search", href: pageUrl("./", {start: "search", from: "botdee"})},
        {label: "Privacy Policy", href: pageUrl("./privacy.html", {from: "botdee"})}
      ],
      audiences: ["patron"],
      source: "help-repository-seed",
      page: "index.html#listingPage"
    },
    {
      id: "help-beta-tester",
      title: "Beta testing",
      body: "FLOQR sometimes invites patrons to try new features early. The invitation arrives in your Inbox (and may be emailed). Open the link — if email opened a private browser without your FLOQR login, tap Sign in to accept this invite; after OTP/Google you return with the invite token. Tap ? next to the title for what beta means. Read the FloqR Beta Test Agreement (QA / not yet UAT, AS IS), accept both required checkboxes (Beta Test Agreement and Booking Transaction Disclaimer — details under the Booking ?), then tap I Agree and join beta. You see a clear confirmation that you joined and that consent was recorded. Only the features FLOQR chose for you then appear on Search with a Beta label. They may change or be switched off during testing. Invitations expire after 7 days and only work for the account they were sent to.",
      searchPhrases: [
        "beta", "beta tester", "beta testing", "become a beta tester", "test new features", "early access",
        "beta invite", "beta invitation", "try new features", "beta label", "why can't i see mingl", "feature not available",
        "beta agreement", "booking disclaimer", "I Agree and join beta", "beta terms",
        "sign in to accept this invite", "restoring your floqr session", "beta invite email",
        "FLOQR invited you", "try new features before everyone else"
      ],
      links: [
        {label: "My Profile Inbox", href: pageUrl("./patron-portal.html", {tab: "inbox", from: "botdee"})},
        {label: "Search", href: pageUrl("./", {start: "search", from: "botdee"})}
      ],
      audiences: ["patron"],
      source: "help-repository-seed",
      page: "beta-invite.html"
    },
    {
      id: "help-beta-booking-disclaimer",
      title: "Booking Transaction Disclaimer",
      body: "As a FloqR beta tester, you accept that reversing payments is difficult during beta. Ticket sales, table reservations, VIP entry, and other payments on beta features are final and non-refundable by FloqMedia. You participate at your own risk. Disputes about venue entry or payment must be resolved with the venue or the payment processor (e.g., Stripe, Papi, or Social OS).",
      searchPhrases: [
        "booking disclaimer", "booking transaction disclaimer", "beta refund", "non-refundable",
        "reverse payments", "beta payments", "ticket sales beta", "VIP entry beta", "hard to reverse"
      ],
      links: [
        {label: "Beta invite", href: pageUrl("./beta-invite.html", {from: "botdee"})},
        {label: "Search", href: pageUrl("./", {start: "search", from: "botdee"})}
      ],
      audiences: ["patron"],
      source: "help-repository-seed",
      page: "beta-invite.html"
    },
    {
      id: "help-floqr-inbox-rules",
      title: "FloqR Inbox",
      body: "FloqR Inbox holds System Messages and internal support messages. The list loads first so your messages appear quickly. Tap the floating New Message button to compose — type a name or @username to find an allowed recipient (Club Admin, CSR, or approved staff). Patron-to-patron chat stays in Mingl after both patrons Mingl back. Opening a schedule invite does not confirm a shift — review and Approve selected on Work Calendar.",
      searchPhrases: [
        "floqr inbox", "inbox", "new message", "send message", "recipient", "@username", "compose message",
        "inbox empty", "floating new message", "system message", "club admin message"
      ],
      links: [
        {label: "FloqR Inbox", href: pageUrl("./patron-portal.html", {tab: "inbox", from: "botdee"})}
      ],
      audiences: ["patron", "serviceMember", "venueAdmin"],
      source: "help-repository-seed",
      page: "patron-portal.html#portalMessages"
    },
                                                {
      id: "help-public-media-sharing",
      title: "Public Media and Data Sharing",
      body: "Choose several images or short videos at once, then arrange their public-profile order. Profiles support up to 8 images and 2 short videos.",
      searchPhrases: [
        "public media", "profile media", "upload photos", "profile pictures", "data sharing",
        "public profile media", "8 photos", "profile videos"
      ],
      links: [
        {label: "Public Media and Data Sharing", href: pageUrl("./patron-portal.html", {from: "botdee", tab: "public-profile"}), search: "public media"}
      ],
      source: "help-repository-seed",
      page: "patron-portal.html#portalPublicProfile"
    },
        {
      id: "help-chrome-scheme",
      title: "Site chrome",
      body: "Beta: pick one Site chrome for the whole FloqR site. Nightlife (white script mark with neon cyan–magenta border halo), Traditional (charcoal / white + script FloqR mark), Black Tiffany (true black + Tiffany blue script mark), White/Black (white background, charcoal text, black script mark), Purple & White (true black + violet/coral), and Black & Dark Green (true black + forest green). Colors, cards, icons, FloqR wordmark, receipts, and chrome update together. Tap a card to apply instantly — saved as isSiteChrome (0 Nightlife, 1 Traditional, 2 Black Tiffany, 3 White/Black, 4 Purple & White, 5 Black & Dark Green). Available when FLOQR enables Site chrome and invites or assigns you. Find it under My Profile → Appearance → Site chrome (not Language Settings).",
      searchPhrases: [
        "site chrome", "appearance", "site theme", "traditional theme", "nightlife theme", "traditional chrome", "nightlife chrome",
        "black tiffany", "purple white", "purple & white", "black dark green", "black & dark green", "white black", "white / black", "light theme", "tiffany theme", "forest green theme", "lyft font",
        "beta theme", "isSiteChrome", "chrome", "icon theme", "dark theme", "charcoal theme", "site look"
      ],
      links: [
        {label: "Appearance (My Profile)", href: pageUrl("./patron-portal.html", {from: "botdee", tab: "appearance"}), search: "site chrome appearance", blurb: "Site chrome card picker — Nightlife / Traditional / Black Tiffany / White-Black / Purple & White / Black & Dark Green (beta)"}
      ],
      source: "help-repository-seed",
      page: "patron-portal.html#portalAppearance"
    },
        {
      id: "help-my-profile",
      title: "Profile & Settings",
      body: "Manage your profile, My Privacy, AI notifications, ShoutOut templates, public media, ShoutOuts, guest lists, FloqR Inbox, and Mingl. Open Profile & Settings for roles, seller tools, and account options.",
      searchPhrases: [
        "my profile", "profile and settings", "profile & settings", "settings", "account",
        "my profile & settings", "manage profile", "floqr inbox", "guest lists", "public media"
      ],
      links: [{label: "Profile & Settings", href: pageUrl("./patron-portal.html", {from: "botdee"})}],
      source: "help-repository-seed",
      page: "patron-portal.html"
    },
    {
      id: "help-profile-account-type",
      title: "Account type",
      body: "Personal is the default FloqR patron account. Choose Business only if you need Ad Campaigns (Inline or Mingl Gist ads that Master Admin must approve). You stay a patron either way. Business shows a business-name field and the Ad Campaigns tab.",
      searchPhrases: [
        "account type", "business account", "personal account", "ad campaigns", "advertise", "IsBusinessAccount"
      ],
      links: [{label: "Profile & Settings", href: pageUrl("./patron-portal.html", {from: "botdee", tab: "profile"})}],
      audiences: ["patron"],
      source: "help-repository-seed",
      page: "patron-portal.html"
    },
    {
      id: "help-profile-height",
      title: "Height",
      body: "Choose ft or m first, then type your height in that unit. Feet uses 6'0\". Meters uses 1.78. Mixing them is blocked — 1.78 cannot be saved as ft, and 6'0\" cannot be saved as m. United States defaults to ft. Every other country, and a non-U.S. internet location, defaults to m. You can still switch the unit.",
      searchPhrases: [
        "height", "how tall", "feet", "meters", "ft", "height unit", "6'0", "1.78"
      ],
      links: [{label: "Profile & Settings", href: pageUrl("./patron-portal.html", {from: "botdee", tab: "profile"})}],
      audiences: ["patron"],
      source: "help-repository-seed",
      page: "patron-portal.html"
    },
    {
      id: "help-floqr-handle",
      title: "FloqR / Mingl handle",
      body: "FloqR / Mingl handle: letters, numbers, underscores (_), and dashes (-) only. No spaces, emoji, or other symbols. Shown as @your_handle on public profiles.",
      searchPhrases: [
        "floqr handle", "mingl handle", "username", "@handle", "your_handle", "display handle"
      ],
      links: [{label: "Profile & Settings", href: pageUrl("./patron-portal.html", {from: "botdee", tab: "profile"})}],
      audiences: ["patron"],
      source: "help-repository-seed",
      page: "patron-portal.html"
    },
    {
      id: "help-profile-country",
      title: "Country",
      body: "Choose your country from the list. United States is first, then Canada, then featured nightlife markets, then every other country. The list is stored on this page so Profile loads quickly — it is not fetched from a database. Country sets your mobile calling code (+1 for the United States), the height unit default, and ZIP vs postal on taxi pickup.",
      searchPhrases: [
        "country", "country dropdown", "united states", "canada", "select country", "state list"
      ],
      links: [{label: "Profile & Settings", href: pageUrl("./patron-portal.html", {from: "botdee", tab: "profile"})}],
      audiences: ["patron"],
      source: "help-repository-seed",
      page: "patron-portal.html"
    },
    {
      id: "help-profile-mobile",
      title: "Mobile",
      body: "Mobile is required. FLOQR uses this number to recognize you — one mobile means one FLOQR account. Country fills the calling code, for example (+1) for the United States. Enter only the rest of your mobile number. We store it in international format (E.164) so SMS and WhatsApp can reach you. If this number is already on another FLOQR sign-in, you will be asked to use that account instead of creating a second one.",
      searchPhrases: [
        "mobile", "phone number", "sms", "whatsapp", "country code", "+1", "calling code",
        "required phone", "same phone", "duplicate account", "E.164"
      ],
      links: [{label: "Profile & Settings", href: pageUrl("./patron-portal.html", {from: "botdee", tab: "profile"})}],
      audiences: ["patron"],
      source: "help-repository-seed",
      page: "patron-portal.html"
    },
        {
      id: "help-prior-travels",
      title: "Prior Travels (City or Country)",
      body: "List cities or countries you have already visited, comma-separated (Barcelona, Miami, Spain). Use real place names — FLOQR suggests spelling from a city/country catalog, then Google AI Studio (Gemini) when you are signed in. This is the public Mingl travel datapoint when you opt in under Privacy.",
      searchPhrases: [
        "prior travels", "travel interest", "travel interests", "cities I visited", "countries I visited",
        "travel datapoint", "spell city", "spell country"
      ],
      links: [{label: "Profile & Settings", href: pageUrl("./patron-portal.html", {from: "botdee", tab: "profile"})}],
      audiences: ["patron"],
      source: "help-repository-seed",
      page: "patron-portal.html"
    },
    {
      id: "help-future-travel",
      title: "Future Travel Destination (City or Country)",
      body: "List cities or countries you want to visit next, comma-separated (Lisbon, Japan). Enter a city or a country, not a venue or neighborhood. FLOQR suggests standard spelling. When you opt travel in under Privacy, BOT DEE can use these destinations the same way as prior travels.",
      searchPhrases: [
        "future travel", "future destination", "where I want to go", "travel plans", "next trip"
      ],
      links: [{label: "Profile & Settings", href: pageUrl("./patron-portal.html", {from: "botdee", tab: "profile"})}],
      audiences: ["patron"],
      source: "help-repository-seed",
      page: "patron-portal.html"
    },
    {
      id: "help-taxi-pickup-address",
      title: "Taxi pickup address",
      body: "RydR pickup needs a street number, street name, city, state or province (for the listed countries), and ZIP or postal code. U.S. residents enter a ZIP (12345 or 12345-6789). Canada and other countries, or a non-U.S. internet location, use a postal code. FLOQR fills the label automatically from your profile country and IP. This address stays private on your account — it is not a public Mingl datapoint.",
      searchPhrases: [
        "taxi pickup", "pickup address", "rydr address", "zip code", "postal code",
        "street number", "hail a ride address", "state", "province"
      ],
      links: [
        {label: "Profile & Settings", href: pageUrl("./patron-portal.html", {from: "botdee", tab: "profile"})},
        {label: "RydR", href: pageUrl("./pickup.html", {from: "botdee"})}
      ],
      audiences: ["patron"],
      source: "help-repository-seed",
      page: "pickup.html"
    },
                                {
      id: "help-club-messaging-credit",
      title: "SMS & WhatsApp Credit",
      body: "Each $10 pack funds $7.00 of Twilio delivery capacity; FloqR keeps $3.00 as platform profit on the pack. SMS pack → 466 messages (≈ $0.015 all-in US SMS). WhatsApp pack → 233 messages (≈ $0.030 Twilio + Meta marketing). When balance reaches 0, buy another $10 messaging bundle before sending more campaign messages. Ops SMS unlock ($10) also grants one SMS pack. WhatsApp service ($10) grants one WhatsApp pack. Pack math: $10 → 466 SMS or 233 WhatsApp ($7.00 Twilio / $3.00 FloqR).",
      searchPhrases: [
        "messaging credit", "sms pack", "whatsapp pack", "buy sms bundle", "twilio credits", "466 sms"
      ],
      links: [
        {label: "Messaging Credit", href: pageUrl("./admin.html", {from: "botdee"}) + "#panelMessagingCredit"}
      ],
      source: "help-repository-seed",
      page: "admin.html#panelMessagingCredit"
    },
    {
      id: "help-club-marketing-campaigns",
      title: "Marketing campaigns",
      body: "Pick an industry template, load background and extra images, edit copy, then save or send. Sending debits SMS or WhatsApp credits from Messaging Credit.",
      searchPhrases: [
        "marketing campaign", "sms blast", "whatsapp campaign", "industry template", "send test marketing"
      ],
      links: [
        {label: "Marketing Campaigns", href: pageUrl("./admin.html", {from: "botdee"}) + "#panelMarketingCampaigns"}
      ],
      source: "help-repository-seed",
      page: "admin.html#panelMarketingCampaigns"
    },
    {
      id: "help-club-in-app-marketing",
      title: "In-app marketing",
      body: "Post a flyer or a video of 30 seconds or less as your club. Once it is paid and approved by FLOQR it shows on the Search loading splash, Mingl, RydR and other FLOQR screens. Club ad posters lets a team member post ads for the club (Club Ad Poster role). No SMS credits required. Make an ad drafts one from your club's record. A club admin accepts the terms first. Payments are not refunded.",
      searchPhrases: [
        "spot ad", "in-app marketing", "advertisement pool", "mingl ad", "rydr ad", "interstitial"
      ],
      links: [
        {label: "In-App Marketing", href: pageUrl("./admin.html", {from: "botdee"}) + "#panelInAppMarketing"}
      ],
      source: "help-repository-seed",
      page: "admin.html#panelInAppMarketing"
    },
        {
      id: "help-mingl-search",
      title: "About Mingl search",
      body: "Search public profiles by shared interests, lifestyle, music, travel, food, events, cars, city, username, or who you want to meet.",
      searchPhrases: ["mingl search", "search people", "mingl social playground", "find people"],
      links: [{label: "Open Mingl", href: pageUrl("./", {start: "mingl"})}],
      source: "help-repository-seed",
      page: "index.html#mingl"
    },
    {
      id: "help-default-template",
      title: "Default Template",
      body: "Free Traditional Black and White Classic. The card shows a true LED preview at this venue’s primary display size, then labeled Description:, How it works: (for that LED size), and Tag: chips. Tap Use to open the editor. Search above for public, club-approved, and personal templates by name, description, howitWorks, tags, or popularity.",
      searchPhrases: ["default template", "black and white", "classic shoutout", "exclusive templates", "venue exclusive", "template search", "led preview", "use template"],
      links: [{label: "Throw a ShoutOut", href: pageUrl("./", {start: "search"})}],
      source: "help-repository-seed",
      page: "index.html#templates"
    },
    {
      id: "help-botdee-template-search",
      title: "Template search",
      body: "Use the Search lens field (same design as Search) to find templates by name, description, tags, sports, VIP, media, or popularity. Results include official FLOQR templates, club-approved backgrounds, and your personal saved backgrounds. Each card is a true LED preview at the venue primary size with labeled Description:, How it works:, and Tag: lines — Use is the only action.",
      searchPhrases: ["bot dee template", "template search", "floqai template", "sports jersey", "nba nfl cars humor", "search templates", "led preview"],
      links: [{label: "Throw a ShoutOut", href: pageUrl("./", {start: "search"})}],
      source: "help-repository-seed",
      page: "index.html#templates"
    },
    {
      id: "help-football-intro",
      title: "Football Intro",
      body: "A $30, 20-second stadium intro for four players, offered at Zebbies Garden DC, Heist Washington DC and Aurelia. Type “Football Intro” in Search, pick one of those venues, then upload four photos you have permission to use. Plays on 96×48 displays only.",
      searchPhrases: ["football intro", "zebbies all stars", "zebbies all star", "all-stars template", "team intro", "four player intro"],
      links: [{label: "Throw a ShoutOut", href: pageUrl("./", {start: "search"})}],
      audiences: ["patron"],
      source: "help-repository-seed",
      page: "index.html#templates"
    },
    {
      id: "help-tengo-muchos-dolares",
      title: "Tengo muchos dólares",
      body: "$30 Heist Washington DC exclusive. Your message plays in front of the vault for 5 seconds; then the vault door blows open and $100 bills splash behind your words for 10 seconds. The board closes with the HEIST logo over Washington DC, then loops. Type “Tengo muchos dólares” in Search, then enter only a name or pick an @Instagram / @Mingl handle (max 14). The board shows the name and types “Tengo muchos dólares... I just did a heist!” letter by letter. Plays on 96×48 displays only.",
      searchPhrases: ["tengo muchos dolares", "tengo mucho dolares", "tendo mucho dolares", "tendo mucho", "just did a heist", "heist name shoutout", "money rain", "dollar bills", "vault template", "heist vault", "vault explosion", "money splash"],
      links: [{label: "Throw a ShoutOut", href: pageUrl("./", {start: "search"})}],
      audiences: ["patron"],
      source: "help-repository-seed",
      page: "index.html#templates"
    },
    {
      id: "help-shiloh",
      title: "Shiloh",
      body: "$30 Aurelia exclusive. Shiloh the cat sits on the left of the board and your ShoutOut glows in white on the dark side beside her. Emoji are welcome. Type “Shiloh” in Search, write up to three short lines, and add your @handle if you like. Plays on the board sizes Aurelia has.",
      searchPhrases: ["shiloh", "shiloh cat", "cat shoutout", "cat template", "kitty template", "aurelia cat", "aurelia exclusive"],
      links: [{label: "Throw a ShoutOut", href: pageUrl("./", {start: "search"})}],
      audiences: ["patron"],
      source: "help-repository-seed",
      page: "index.html#templates"
    },
    {
      id: "help-black-card",
      title: "Black Card (retired)",
      body: "Black Card was removed from the ShoutOut catalog. Use Baller's Alert instead — $100 with your face under the warrior helmet, optional company (max 18, UPPERCASE).",
      searchPhrases: ["black card", "ballers express", "baller's express", "metal card", "business card shoutout", "black metal card", "$75 shoutout"],
      links: [
        {label: "Baller's Alert", href: pageUrl("./", {start: "search"}), search: "baller's alert"},
        {label: "Throw a ShoutOut", href: pageUrl("./", {start: "search"})}
      ],
      audiences: ["patron"],
      source: "help-repository-seed",
      page: "index.html#templates"
    },
    {
      id: "help-ballers-alert",
      title: "Baller's Alert",
      body: "$100 Baller's Alert — the Baller's Express BUSINESS metal card with your face under the warrior helmet. Use Upload photo → Photo library / files or Camera with face guide (one Upload control — no duplicate Take photo button). Gemini isolates you from the background (coarse edges — not salon hair matting); then zoom and position so only the face sits in the medallion. Helmet, rim, and chip stay. If background removal fails, retry or keep the original. Company is optional (max 18 characters, always UPPERCASE on the card; preset WE'RE OUTSIDE LLC). Valid Thru 12/50.",
      searchPhrases: ["ballers alert", "baller's alert", "baller alert", "face card", "black card photo", "face medallion", "upload photo", "take photo", "background removal", "company max 18", "$100 shoutout"],
      links: [{label: "Throw a ShoutOut", href: pageUrl("./", {start: "search"})}],
      audiences: ["patron"],
      source: "help-repository-seed",
      page: "index.html#templates"
    },
    {
      id: "help-classic-halloween",
      title: "Classic Halloween",
      body: "$15 Classic Halloween, at every club. The classic three-line ShoutOut board on a moonlit graveyard with jack-o'-lanterns, and emoji are welcome. At the end of each cycle, white ghosts burst out of a grave and rush toward the crowd while the Reaper rises and bats swarm. Type “Halloween” in Search, write up to three short lines, and add your @handle if you like. Plays on 96×48, 64×48 and 64×32 boards.",
      searchPhrases: ["classic halloween", "halloween", "halloween shoutout", "halloween template", "spooky shoutout", "ghost shoutout", "ghosts", "graveyard", "jack o lantern", "pumpkin shoutout", "reaper", "bats"],
      links: [{label: "Throw a ShoutOut", href: pageUrl("./", {start: "search"})}],
      audiences: ["patron"],
      source: "help-repository-seed",
      page: "index.html#templates"
    },
    {
      id: "help-club-template-repository",
      title: "Your club's templates",
      body: "Templates made only for your club are listed first and marked Exclusive. Each card shows Description, How it works (for your primary LED), and Tag chips — Description and How it works are Master Admin–owned (read-only). You edit Tag chips only on club-owned templates via Manage template tags; shared FloqR Tag chips stay read-only. Assigned templates are what patrons can pick; use Assign or Remove to change that. Search finds a template even with a missing accent or a small typo.",
      searchPhrases: ["club templates", "exclusive templates", "assign template", "remove template", "tengo muchos dolares", "heist templates", "template description", "template tags club admin"],
      links: [{label: "Club Admin", href: pageUrl("./admin.html", {from: "botdee"})}],
      audiences: ["venueAdmin"],
      source: "help-repository-seed",
      page: "admin.html"
    },
    {
      id: "help-employee-network",
      title: "Employee / Worker Network",
      body: "Only people linked to this club are listed: staff elected or approved here, club admins, and staff affiliated with this club. To give someone a role, type their name, username, or email under Elect Patron for Role, tap Select next to the right person, choose the role, then tap Elect Selected Patron Role and confirm. The person needs a FLOQR patron account first. Waiters, waitresses, and bottle girls on the list can be made customer service representatives (CSR).",
      searchPhrases: ["employee network", "worker network", "elect patron", "elect role", "give staff a role", "add a waitress", "add staff", "club staff list", "designate csr", "customer service representative"],
      links: [{label: "Club Admin", href: pageUrl("./admin.html", {from: "botdee"})}],
      audiences: ["venueAdmin"],
      source: "help-repository-seed",
      page: "admin.html"
    },
    {
      id: "help-staff-marketing-consent",
      title: "Staff marketing consent",
      body: "When you join a venue or event team, you must tick the marketing consent box. It lets that venue or event organizer, and its admins and managers, use your FLOQR name, role, and published photos and videos on their websites, flyers, and social media (Instagram, Facebook, TikTok, YouTube and similar) without asking you again for each use. They may not publish your phone number or email. You can withdraw at any time in My Profile on the Services & Service Members tab. This stops new marketing; materials already printed or posted do not have to be recalled. Club Admins see each staff member's consent status in Employee / Worker Network and Featured service staff.",
      searchPhrases: ["marketing consent", "staff marketing consent", "use my photos", "club can use my photos", "withdraw marketing consent", "photo consent staff", "instagram consent", "flyer photo consent"],
      links: [
        {label: "Services & Service Members", href: pageUrl("./patron-portal.html", {from: "botdee", tab: "service-members"})},
        {label: "Club Admin Employee/Workers", href: pageUrl("./admin.html", {from: "botdee", tab: "employees"})}
      ],
      audiences: ["patron", "serviceMember", "venueAdmin"],
      source: "help-repository-seed",
      page: "patron-portal.html"
    },
    {
      id: "help-featured-staff",
      title: "Featured service staff",
      body: "Tick the staff you want on your public club page. For each person, tap one of their FLOQR photos or choose Upload from computer. You can change the role shown under their name. Press Save Public Profile to publish your changes. Before publishing photos, get each person's agreement and tick the photo consent box.",
      searchPhrases: ["featured staff","featured service staff","staff on club page","show staff on club page","staff photo","waiters on club page","bottle service on club page"],
      links: [{label: "Club Admin", href: pageUrl("./admin.html", {from: "botdee"})}],
      audiences: ["venueAdmin"],
      source: "help-repository-seed",
      page: "admin.html"
    },
    {
      id: "help-club-website-feed",
      title: "Club website feed",
      body: "Show your published FLOQR club page on your own website. Press Generate feed key and links, then paste the iframe code into your website, or give your web admin the JSON or RSS link. The feed shows upcoming events, featured DJs, featured staff, gallery, and contact details, following your Public page controls. Staff photos appear only when photo consent is confirmed. Generating a new key turns off the old links, including the staff schedule links.",
      searchPhrases: ["club website feed","website feed","embed on my website","put events on my website","iframe","rss feed","club api","website widget","staff list on website"],
      links: [{label: "Club Admin", href: pageUrl("./admin.html", {from: "botdee"})}],
      audiences: ["venueAdmin"],
      source: "help-repository-seed",
      page: "admin.html"
    },
    {
      id: "help-template-tags",
      title: "Template tags",
      body: "Under each template patrons see Description, How it works (for the venue LED size), and Tag chips. Club Admin and Template Administrators/Managers edit Tag chips only on club-owned templates (your tags replace catalog tags). Shared FloqR templates stay read-only — FLOQR / Master Admin owns those tags. Description and How it works are always Master Admin–owned. Add words patrons might type, such as game night or birthday. Template Managers can add tags; Administrators and Club Admins can also remove them. Assign roles under Role Activity & Permission.",
      searchPhrases: ["template tags", "add tags", "tag templates", "administer templates", "manage templates", "template administrator", "template manager", "club owned template tags", "shared floqr tags"],
      links: [{label: "Club Admin", href: pageUrl("./admin.html", {from: "botdee"})}],
      audiences: ["venueAdmin", "serviceMember"],
      source: "help-repository-seed",
      page: "template-tags.html"
    },
    {
      id: "help-scheduling-schedule-for",
      title: "Staff Scheduling",
      body: "Plan shifts and bookings, then notify each person by Inbox, Email, SMS or WhatsApp. Under Schedule for, choose whose calendar you are working on: My DJ schedule is your own calendar, Club lists the clubs you manage, and Promoting company lists the companies you promote for. Each calendar has its own $20/month subscription. Shifts sent to you appear under My assignments, where you confirm or decline them.",
      searchPhrases: ["staff scheduling", "schedule for", "owner id", "whose schedule", "scheduling page", "create shift", "dj schedule", "club schedule", "promoting company schedule", "plan shifts"],
      links: [{label: "Open Staff Scheduling", href: pageUrl("./scheduling.html", {from: "botdee"})}],
      audiences: ["venueAdmin", "serviceMember"],
      source: "help-repository-seed",
      page: "scheduling.html"
    },
    {
      id: "help-template-preview",
      title: "Preview a template",
      body: "Tap Preview on any template card to watch it play on a sample board with made-up text and pictures. Switch between the display sizes this venue has. Your own ShoutOut shows your words and photos.",
      searchPhrases: ["preview template", "template preview", "see template", "try template", "what does the template look like"],
      links: [{label: "Throw a ShoutOut", href: pageUrl("./", {start: "search"})}],
      audiences: ["patron"],
      source: "help-repository-seed",
      page: "index.html#templates"
    },
    {
      id: "help-display-idle-default",
      title: "Idle board: Use ShoutOut @ venue",
      body: "When no ShoutOut is playing, Display 1 shows “Use ShoutOut @” followed by your venue name. Each approved ShoutOut plays for 10 minutes, then the board returns to that message on its own. Reset display to default in Club Admin does the same right away.",
      searchPhrases: ["use shoutout @", "idle board", "default display message", "board stuck on shoutout", "reset display"],
      links: [{label: "Club Admin", href: pageUrl("./admin.html", {from: "botdee"})}],
      audiences: ["venueAdmin"],
      source: "help-repository-seed",
      page: "admin.html"
    },
    {
      id: "help-mingl-requests",
      title: "About Mingl Requests",
      body: "Sent and received Friend or Mingl Requests appear here. Requests stay on the main Mingl page; accepted conversations open in Mingl Chat.",
      searchPhrases: ["mingl requests", "friend request", "mingl chat"],
      links: [{label: "Open Mingl", href: pageUrl("./", {start: "mingl"})}],
      source: "help-repository-seed",
      page: "index.html#mingl"
    },
    {
      id: "help-translate-overview",
      title: "About Translate (beta)",
      body: "Translate lets people who do not share a language talk to each other. Each person picks the language they want to hear (it starts as your FloqR language) and speaks in their own. Use it phone to phone, in a meeting room where many people join, or by sharing one pair of earbuds. Translate is for people 18 and over. Your speech is translated by Google Gemini and never kept as audio; a room's typed transcript is deleted after 24 hours.",
      searchPhrases: [
        "translate", "translation", "what is translate", "tell me about translate", "how does translate work",
        "interpreter", "talk in another language", "speak another language", "phone to phone", "meeting room translate",
        "share earbuds", "shared earbuds", "airpods translate", "live translation", "translate beta"
      ],
      links: [{label: "Open Translate", href: pageUrl("./translate.html", {from: "botdee"})}],
      source: "help-repository-seed",
      audiences: ["patron", "masterAdmin"],
      page: "translate.html"
    },
    {
      id: "help-translate-phone-to-phone",
      title: "Start a Phone to phone chat in Translate",
      body: "Open Translate, choose Phone to phone and pick the language you want to hear. Tap Invite a friend to send the join link by text message (US and Canada), WhatsApp (rest of the world), email, or to a friend on Mingl; a small QR button shows a code your friend can scan. The main button tells you the next step: wait for your friend, Click to Schedule if you want to chat later, then Connect Now. Both of you watch a 20-second FloqR ad before the chat opens. In Chat settings choose text, voice or both and whether to show your own transcript. Tap X to close the room.",
      searchPhrases: [
        "phone to phone", "invite a friend translate", "translate invite", "translate join link", "translate qr",
        "schedule a translate chat", "schedule translate", "translate chat room", "chat settings translate",
        "translate transcript", "translate whatsapp invite", "connect now"
      ],
      links: [{label: "Open Translate", href: pageUrl("./translate.html", {from: "botdee"})}],
      source: "help-repository-seed",
      audiences: ["patron", "masterAdmin"],
      page: "translate.html"
    }
  ]);

  function boot() {
    try { registerDomHelpPopouts(global.document); } catch (error) {}
  }

  if (global.document?.readyState === "loading") {
    global.document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }

  global.FLOQRHelpRepository = {
    AUDIENCES,
    HELP_PARTITIONS,
    register,
    registerMany,
    registerFromHelpNode,
    registerDomHelpPopouts,
    entries,
    toSearchIntents,
    localizeEntry,
    setViewerAudience,
    getViewerAudience,
    getViewerAccessFlags,
    setViewerAccessFlags,
    resolveAccessFlagsFromProfile,
    resolveViewerAudience,
    canAccessPartition,
    canAccessHelpEntry,
    inferAudiences,
    pageUrl
  };
})(window);

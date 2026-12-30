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
  registerMany([]);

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

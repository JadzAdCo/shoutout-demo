/* FloqR plain-language intent router — products + “I want to…” contextual help */
(function (global) {
  "use strict";


  function pageUrl(path, params = {}) {
    const qs = new URLSearchParams(params).toString();
    return qs ? `${path}?${qs}` : path;
  }

  const PRODUCT_INTENTS = [
    {
      id: "ad-campaigns",
      kind: "product",
      label: "Advertise on FloqR",
      blurb: "Clubs, promoters, DJs, photographers and businesses post a flyer or a 30-second video; FLOQR approves it after payment.",
      href: pageUrl("./patron-portal.html", {from: "search", tab: "ad-campaigns"}),
      patterns: [/advertise/, /advertis/, /\bads?\b/, /ad\s*campaign/, /sponsor/, /inline\s*ad/, /mingl\s*gist\s*ad/, /business\s*account/, /post\s*(an?\s*)?ad/, /promote\s*(my\s*)?(event|party|club|night)/, /flyer/, /video\s*ad/, /boost\s*(my\s*)?event/]
    },
    {
      id: "translate",
      kind: "product",
      label: "Translate (beta)",
      blurb: "Talk with someone in another language: phone to phone, in a meeting room, or by sharing earbuds. Each person hears their own language.",
      href: pageUrl("./translate.html", {from: "search"}),
      patterns: [/translat/, /interpret/, /another\s+language/, /speak\s+(a\s+)?different\s+language/, /phone\s*to\s*phone/, /share\s*(d\s*)?ear\s*buds?/, /air\s*pods?\s+translat/]
    },
    {
      id: "mingl",
      kind: "product",
      featureKey: "mingl",
      label: "Mingl",
      blurb: "Meet people, chat, and social discovery.",
      href: pageUrl("./", {start: "mingl"}),
      patterns: [/meet/, /mingl/, /date/, /social/, /someone/, /people/, /friend/, /chat/, /connect/, /match/]
    },
    {
      id: "rydr",
      kind: "product",
      featureKey: "rydr",
      label: "RydR",
      blurb: "Robotaxi or ultra-luxury ride to the venue.",
      href: pageUrl("./rydr.html", {from: "search"}),
      patterns: [/ride/, /rydr/, /taxi/, /uber/, /lyft/, /pickup/, /\bcar\b/, /driver/, /robotaxi/, /chauffeur/, /luxury\s*ride/, /get\s*(me\s*)?(there|home)/]
    },
    {
      id: "bartr",
      kind: "product",
      featureKey: "bartr",
      label: "Trade by BartR",
      blurb: "Marketplace — barter and swag.",
      href: pageUrl("./commerce.html", {from: "search"}),
      patterns: [/trade/, /bartr/, /buy/, /shop/, /swag/, /marketplace/, /sell/, /merch/, /product/]
    },
    {
      id: "shoutout",
      kind: "product",
      label: "Throw a ShoutOut",
      blurb: "Send a live message to a FloqR display.",
      href: pageUrl("./", {start: "search"}),
      action: "shoutout",
      searchPhrases: ["headless shoutout", "shoutout smartview", "shoutout smartpreview", "include my handle", "throw shoutout from chat"],
      patterns: [/shout/, /display/, /led/, /message\s*board/, /birthday/, /congrats/, /announce/, /christine/, /zebbies\s*garden/, /headless\s*shout/]
    },
    {
      id: "football-intro",
      kind: "product",
      label: "Football Intro",
      blurb: "Four-player, 20-second stadium intro ShoutOut on 96×48 boards at Zebbies Garden DC, Heist Washington DC and Aurelia.",
      href: pageUrl("./", {start: "search"}),
      action: "template",
      templateId: "zebbiesFootballTeamIntro",
      searchPhrases: ["football intro", "zebbies all stars", "zebbies all star", "all-stars", "team intro"],
      patterns: [/football\s*intro/, /all\s*-?\s*stars?\b/, /zebbies\s*all/, /team\s*intro/]
    },
    {
      id: "tengo-muchos-dolares",
      kind: "product",
      label: "Tengo muchos dólares",
      blurb: "Heist Washington DC vault ShoutOut — enter a name or @handle; the board types “Tengo muchos dólares... I just did a heist!” and $100 bills flood the LED.",
      href: pageUrl("./", {start: "search"}),
      action: "template",
      templateId: "heistVaultDollars",
      searchPhrases: ["tengo muchos dolares", "tengo mucho dolares", "tendo mucho", "just did a heist", "money rain", "vault night"],
      patterns: [/te\w{2,3}\s*muchos?\s*d[oó]l+ar/, /\bte[nd][gd]o\s+muchos?\b/, /muchos?\s*d[oó]l+ares/, /money\s*rain/, /make\s*it\s*rain/, /vault\s*night/]
    },
    {
      id: "shiloh",
      kind: "product",
      label: "Shiloh",
      blurb: "Aurelia exclusive ShoutOut — Shiloh the cat on the left of the board, your words glowing in white beside her. Emoji welcome.",
      href: pageUrl("./", {start: "search"}),
      action: "template",
      templateId: "shiloh",
      searchPhrases: ["shiloh", "shiloh cat", "cat shoutout", "cat template", "kitty template", "aurelia cat"],
      patterns: [/shiloh/, /\bcat\s*(shout|template|background)/, /\bkitty\s*(shout|template)/, /aurelia\s*cat/]
    },
    {
      id: "ballers-alert",
      kind: "product",
      label: "Baller's Alert",
      blurb: "$100 Baller's Express card with your face under the warrior helmet. Face photo required; company max 18 UPPERCASE; Valid Thru year 50.",
      href: pageUrl("./", {start: "search"}),
      action: "template",
      templateId: "ballersAlert",
      searchPhrases: [
        "ballers alert", "baller's alert", "baller alert", "face card", "black card photo",
        "black card", "ballers express", "baller's express", "metal card"
      ],
      patterns: [/baller'?s?\s*alert/, /face\s*card/, /black\s*card/, /baller'?s?\s*express/, /metal\s*card/]
    },
    {
      id: "classic-halloween",
      kind: "product",
      label: "Classic Halloween",
      blurb: "$15 at every club — the classic three-line board on a moonlit graveyard, emoji welcome; ghosts burst from a grave and rush the crowd at the end of each cycle.",
      href: pageUrl("./", {start: "search"}),
      action: "template",
      templateId: "classicHalloween",
      searchPhrases: ["classic halloween", "halloween", "halloween shoutout", "spooky shoutout", "ghost shoutout", "graveyard", "jack o lantern"],
      patterns: [/hall?owe+n/, /\bspooky\b/, /\bghosts?\s*(shout|template)/, /grave\s*yard/, /jack.?o.?lantern/]
    },
    {
      id: "floqcast",
      kind: "product",
      featureKey: "floqCast",
      label: "FloqCAST — go live / be a superstar",
      blurb: "Pick a venue, privately preview your camera, pay $20, get Club Admin approval, then go live on the FloqCAST board.",
      href: pageUrl("./floqcast-search.html", {from: "botdee"}),
      patterns: [
        /floq\s*cast/, /floqcast/,
        /supr\s*str/, /suprstr/, /supr\s*star/, /suprstar/, /super\s*-?\s*star/, /superstar/,
        /make\s+me\s+(a\s+)?(floq\s*cast|floqcast|super\s*-?\s*star|superstar|suprstr|suprstar|supr\s*str|supr\s*star)/,
        /be(come)?\s+(a\s+)?(floq\s*cast|floqcast|super\s*-?\s*star|superstar|suprstar)/,
        /go\s+live/, /live\s*stream/, /stream\s+(to\s+)?(the\s+)?display/,
        /camera\s+to\s+(the\s+)?(club|venue|display)/, /broadcast\s+(live|myself|to)/
      ]
    },
    {
      id: "vip-reserv",
      kind: "product",
      featureKey: "vipReservations",
      label: "VIP reserV — book a VIP table",
      blurb: "Explore a club floor map and reserve a VIP table. Beta: Decades, Lima Twist Club, Aurelia.",
      href: pageUrl("./botdee.html", {from: "botdee"}),
      searchPhrases: [
        "vip reserv", "vipreserv", "vip table", "book a table", "book vip", "reserve a table",
        "do a reservation", "hold a table", "hold a table at aurelia",
        "table reservation", "vip booth", "bottle service reservation", "floor map booking",
        "headless vip", "mezzanine"
      ],
      patterns: [
        /vip\s*reserv/, /vipreserv/, /vip\s*table/, /book\s+(a\s+)?(vip\s+)?table/,
        /hold\s+(a\s+)?(vip\s+)?table/, /do\s+(a\s+)?reservation/,
        /reserve\s+(a\s+)?(vip\s+)?table/, /table\s+reservation/, /vip\s*booth/,
        /bottle\s+service\s+(book|reserv)/, /floor\s*map\s+(book|reserv)/
      ]
    },
    {
      id: "sinema",
      kind: "product",
      featureKey: "sinema",
      label: "Si-nema — virtual set from Spatial Studio",
      blurb: "Load a granted FloqMedia Spatial Studio project as a Si-nema virtual set. Geometry stays on FloqMedia; FloqR stores a pin, not a copy.",
      href: pageUrl("./sinema.html", {from: "botdee"}),
      searchPhrases: [
        "si-nema", "sinema", "spatial studio", "virtual set", "floqmedia project",
        "pin revision", "granted geometry"
      ],
      patterns: [
        /si-?nema/, /spatial\s*studio/, /virtual\s*set/, /floqmedia\s*(spatial|project)/
      ]
    },
    {
      id: "clubs",
      kind: "product",
      label: "Clubs & venues",
      blurb: "Search events, clubs, beach clubs, lounges, and lounge-clubs — try “Hip Hop Clubs in DC” or “EDM Events in New York”.",
      href: pageUrl("./", {start: "search"}),
      searchPhrases: [
        "hip hop clubs in dc", "edm events in new york", "beach clubs", "beachclub", "beach-club",
        "lounge clubs", "lounge-club", "nightclubs", "night club", "lounges near me", "events tonight",
        "find a club", "find events", "nightlife search"
      ],
      patterns: [/club/, /lounge/, /beach/, /event/, /nightlife/, /venue/, /party/, /tonight/, /concert/, /festival/]
    }
  ];

  /* “I want to be able to…” / how-to help for patrons & service members */
  const HELP_INTENTS = [
    {
      id: "help-botdee-place-search",
      kind: "help",
      label: "Ask BOT DEE for FLOQR venues",
      blurb: "Ask sushi restaurants in Washington DC or clubs in DC. BOT DEE searches onboarded FLOQR venues only — not Google or Yelp — and opens the club public page.",
      links: [{label: "Open BOT DEE", href: pageUrl("./botdee.html", {from: "botdee"})}],
      searchPhrases: [
        "sushi restaurants", "sushi in washington dc", "restaurants in dc",
        "clubs in washington dc", "japanese restaurant", "dining search", "find a club"
      ],
      patterns: [
        /sushi\s+restaurants?/,
        /restaurants?\s+in\s+(washington|dc)/,
        /clubs?\s+in\s+(washington|dc)/,
        /japanese\s+restaurant/
      ]
    },
    {
      id: "help-botdee-version-smartview",
      kind: "help",
      label: "Version SMARTview",
      blurb: "Type Ver, Vers, or Version. BOT DEE shows the version card. A longer question like “what is your version?” still shows that card.",
      links: [{label: "Open BOT DEE", href: pageUrl("./botdee.html", {from: "botdee"})}],
      searchPhrases: [
        "version smartview", "ver command", "vers command", "version command",
        "bot dee version", "floqr version card"
      ],
      patterns: [
        /version\s*smart\s*view/,
        /\bver\s+command\b/,
        /\bvers\s+command\b/,
        /bot\s*dee\s+version/,
        /show\s+(me\s+)?(the\s+)?version\s+card/
      ]
    },
    {
      id: "help-features-smartview",
      kind: "help",
      label: "Features SMARTview",
      blurb: "Product catalog for BOT-DEE, Mingl, ShoutOut, RydR, floqCast, VIP reserV, Si-nema, and Si-tube. Status is Production, Testing, Beta, or In development from Features & Services flags. Dates stay Not verified. Not Room SMARTview and not Version SMARTview.",
      links: [{label: "Open Features SMARTview", href: pageUrl("./features-smartview.html", {from: "botdee"})}],
      searchPhrases: [
        "features smartview", "feature catalog", "what can mingl do", "coming soon si-nema",
        "si-tube", "feature journey", "bot-dee features", "what can rydr do", "what can floqcast do"
      ],
      patterns: [
        /features?\s*smart\s*view/,
        /feature\s+catalog/,
        /what\s+can\s+mingl\s+do/,
        /coming\s+soon\s+si-?nema/
      ]
    },
    {
      id: "help-features-smartview-status",
      kind: "help",
      label: "Production, Testing, Beta, In development",
      blurb: "Production = Enable Feature on, Enable Beta Feature off. Testing = both on. Beta = Enable Beta Feature only. In development = Enable Feature off. Dates stay Not verified.",
      links: [{label: "Open Features SMARTview", href: pageUrl("./features-smartview.html", {from: "botdee"})}],
      searchPhrases: ["testing beta in development", "production prod", "date implemented", "merged on", "available since"],
      patterns: [/status\s+not\s+verified/, /in\s+development/, /date\s+implemented/, /merged\s+on/, /enable\s+beta\s+feature/, /production\s+\(prod\)/]
    },
    {
      id: "help-features-smartview-botdee",
      kind: "help",
      label: "Ask BOT DEE about a product",
      blurb: "Ask What can Mingl do or What changed in ShoutOut. BOT DEE cites the Features catalog and will not treat a plan as shipped.",
      links: [{label: "Open BOT DEE", href: pageUrl("./botdee.html", {from: "botdee"})}],
      searchPhrases: ["what changed in shoutout", "what is coming to si-nema", "ask bot dee features"],
      patterns: [/what\s+changed\s+in\s+shout/, /what\s+is\s+coming\s+to\s+si-?nema/]
    },
    {
      id: "help-botdee-room-smartview",
      kind: "help",
      label: "Room SMARTview",
      blurb: "Type Open Room SMARTview, Start a group chat, or plan a Cancun trip in BOT DEE. Then Join Now or Set a schedule. Joining is not a payment and does not open a shared tab.",
      links: [{label: "Open BOT DEE", href: pageUrl("./botdee.html", {from: "botdee"})}],
      searchPhrases: [
        "room smartview", "start a group chat", "open room smartview", "create a room",
        "invite others to this chat", "invite mingl friends", "share this conversation",
        "join room smartview", "joined bot dee session", "confirm room smartview",
        "review bot dee invite", "let's plan our cancun trip", "let's plan a trip to cancun",
        "plan a cancun trip", "cancun trip with friends", "schedule a room",
        "join now or set a schedule", "when does the room expire",
        "vote the table", "make me host"
      ],
      patterns: [
        /room\s*smart\s*view/,
        /start\s+a\s+group\s+chat/,
        /open\s+room\s+smartview/,
        /share\s+this\s+conversation/,
        /plan\s+(?:our\s+|a\s+)?(?:trip\s+to\s+)?cancun/,
        /cancun\s+trip/,
        /schedule\s+a\s+room/,
        /set\s+a\s+schedule/,
        /join\s+at\s+scheduled\s+time/
      ]
    },
    {
      id: "help-botdee-room-smartview-schedule",
      kind: "help",
      label: "Join Now or set a schedule",
      blurb: "Join Now opens the BOT DEE room now and does not paint Search. Set a schedule turns on Search SMARTnotification for host and invited Mingl friends. Shared Itinerary is night-out notes, not the room clock.",
      links: [{label: "Open BOT DEE", href: pageUrl("./botdee.html", {from: "botdee"})}],
      searchPhrases: [
        "schedule a room", "set a schedule", "join now or set a schedule",
        "join at scheduled time", "when does the room expire", "mingl room invitation"
      ],
      patterns: [
        /schedule\s+a\s+room/,
        /set\s+a\s+schedule/,
        /join\s+at\s+scheduled\s+time/,
        /when\s+does\s+the\s+room\s+expire/
      ]
    },
    {
      id: "help-botdee-room-collab",
      kind: "help",
      label: "Vote shared VIP reserV picks",
      blurb: "In a Room SMARTview, members vote Yes or No on the host's VIP reserV or ShoutOut pick. Hold it and pay stay with the host. Joining and voting are not a payment.",
      links: [{label: "Open BOT DEE", href: pageUrl("./botdee.html", {from: "botdee"})}],
      searchPhrases: ["vote the table", "share vip reserv", "vote host pick", "headless booking vote", "shared picks"],
      patterns: [/vote\s+(the\s+)?(table|pick|host)/, /shared\s+picks/, /headless\s+booking/]
    },
    {
      id: "help-botdee-room-elect-host",
      kind: "help",
      label: "Elect a Room SMARTview host",
      blurb: "Anyone in the session can be host. A candidate wins at 60 percent of currently joined members. If the host leaves, remaining members elect a new one — the room stays open.",
      links: [{label: "Open BOT DEE", href: pageUrl("./botdee.html", {from: "botdee"})}],
      searchPhrases: ["make me host", "elect host", "vote for host", "60 percent host", "change room host"],
      patterns: [/make\s+me\s+host/, /elect\s+(a\s+)?host/, /60\s*percent\s+host/]
    },
    {
      id: "help-smartvisuals-notification",
      kind: "help",
      label: "Mingl Room SMARTnotification",
      blurb: "Search shows a compact Mingl Room Invitation when a Mingl friend scheduled a room you were invited to. Join Now opens BOT DEE. Art is illustration, not a photo.",
      links: [{label: "Open Search", href: pageUrl("./", {start: "search"})}],
      searchPhrases: [
        "smartnotification", "mingl room invitation", "view invitation", "join at scheduled time",
        "cancun trip", "smartvisuals", "smartstencils", "smartbackgrounds"
      ],
      patterns: [
        /smart\s*notification/,
        /mingl\s+room\s+invitation/,
        /smart\s*visual/,
        /smart\s*stencil/,
        /smart\s*background/
      ]
    },
    {
      id: "help-smartvisuals-room",
      kind: "help",
      label: "Room SMARTview with SMARTvisuals",
      blurb: "Room SMARTview uses SMARTstencils and SMARTbackgrounds from the authorized room title. Join Now on Search opens BOT DEE, not Mingl chat.",
      links: [{label: "Open BOT DEE", href: pageUrl("./botdee.html", {from: "botdee"})}],
      searchPhrases: ["room smartview invitation", "join now mingl", "join at scheduled time", "cancun trip room"],
      patterns: [/join\s+now/, /room\s+smartview\s+invitation/]
    },
    {
      id: "help-smartvisuals-create",
      kind: "help",
      label: "Create / Edit SMARTvisuals",
      blurb: "Master Admin Create / Edit drafts. Name is required. SMARTbackgrounds accept SVG, JPEG, PNG, or WebP.",
      links: [{label: "SMARTvisual Studio", href: pageUrl("./master-admin.html")}],
      searchPhrases: ["create smartbackground", "edit smartvisual", "art upload", "svg jpeg png webp"],
      patterns: [/create\s*\/\s*edit/, /smart\s*background\s+upload/, /art\s+upload/]
    },
    {
      id: "help-smartvisuals-place-assign",
      kind: "help",
      label: "Place SMARTview stencil, background, and tags",
      blurb: "Master Admin edits saved Place SMARTview cards. Published photos appear in the SMARTbackground list.",
      links: [{label: "SMARTvisual Studio", href: pageUrl("./master-admin.html")}],
      searchPhrases: ["place smartview stencil", "smartview tags", "change card background", "edit place smartview", "published photo"],
      patterns: [/place\s*smartview\s*(stencil|tag)/, /smart\s*stencil\s+assign/]
    },
    {
      id: "help-smartvisuals-studio",
      kind: "help",
      label: "SMARTvisual Studio",
      blurb: "Master Admin library for SMARTstencils, SMARTbackgrounds, and saved Place SMARTview cards.",
      links: [{label: "SMARTvisual Studio", href: pageUrl("./master-admin.html", {hash: "smartvisualStudio"})}],
      searchPhrases: ["smartvisual studio", "smartstencils", "smartbackgrounds", "place smartview library"],
      patterns: [/smartvisual\s+studio/, /smart\s*stencils?\s+library/]
    },
    {
      id: "help-smartview-place-content",
      kind: "help",
      label: "Place SMARTview content",
      blurb: "Aliases, things to do, and security copy for smartViewPlaces in Master Admin Studio.",
      links: [{label: "SMARTvisual Studio", href: pageUrl("./master-admin.html", {hash: "smartvisualStudio"})}],
      searchPhrases: ["place smartview content", "monaco monte carlo alias", "washington dc alias", "things to do tab", "place security tab"],
      patterns: [/place\s*smartview\s*content/, /things\s+to\s+do\s+place/]
    },
    {
      id: "help-post-ad",
      kind: "help",
      label: "Post an ad on FLOQR",
      blurb: "Flyer image or a video up to 30 seconds. Inline $45 / 7 days or Mingl Gist $25 / 7 days. Pay, FLOQR approves, then it rotates on the Search loading splash, Mingl, Mingl Gist and RydR.",
      steps: [
        "Open My Profile → Ad Campaigns (Club Admins: Club Admin → In-app marketing).",
        "Pick who you post as: your club, promotion group, or your DJ / photographer / promoter profile.",
        "Upload the flyer or video (30 seconds max) and choose placement, run length and audience.",
        "Pay by card or monthly subscription; approved accounts can choose invoice.",
        "FLOQR reviews the ad. You get an Inbox message when it is live, and My ads shows views and clicks.",
        "No account? Text or WhatsApp the flyer or video to the FLOQR advertising number to get a payment link."
      ],
      links: [
        {label: "Ad Campaigns", href: pageUrl("./patron-portal.html", {from: "botdee", tab: "ad-campaigns"})}
      ],
      searchPhrases: [
        "post an ad", "post ad", "advertise", "advertise my event", "promote my event", "promote my party",
        "promote my club", "flyer ad", "video ad", "30 second video ad", "text an ad", "whatsapp an ad",
        "ad invoice", "sponsored ad", "boost my event", "how much is an ad"
      ]
    },
    {
      id: "help-floqcast",
      kind: "help",
      label: "Make me a FloqCAST / superstar",
      blurb: "Like a ShoutOut for video: pick a venue → private camera preview → pay $20 in a Stripe pop-out → Club Admin approves in the FloqCAST Queue → Go live on the FloqCAST board (display2). Preview URLs are secret tokens so video cannot leak from a guessed club URL.",
      steps: [
        "Open FloqCAST from Search or BOT DEE.",
        "Choose a venue that has FloqCAST enabled.",
        "Tap Go live, be a FloqCAST — a private preview page opens (camera only, not on the board yet).",
        "Pay $20 in the Stripe pop-out while the preview stays open.",
        "Wait for Club Admin to Approve in Club Admin → FloqCAST Queue.",
        "When approved, tap Go live on your preview page."
      ],
      links: [
        {label: "Open FloqCAST", href: pageUrl("./floqcast-search.html", {from: "botdee"})}
      ],
      searchPhrases: [
        "floqcast", "floq cast", "floqCast", "make me a floqcast", "make me a floq cast",
        "make me a superstar", "make me a suprstr", "make me a suprstar", "make me a super star", "make me a super-star",
        "superstar", "super star", "super-star", "suprstr", "suprstar", "supr str", "supr star",
        "go live", "live stream", "stream to display", "be a superstar", "become a superstar"
      ],
      patterns: [
        /floq\s*cast/, /floqcast/,
        /make\s+me\s+(a\s+)?(floq\s*cast|floqcast|super\s*-?\s*star|superstar|suprstr|suprstar)/,
        /be(come)?\s+(a\s+)?(floq\s*cast|floqcast|super\s*-?\s*star|superstar|suprstar)/,
        /supr\s*str/, /supr\s*star/, /super\s*-?\s*star/, /go\s+live/, /live\s*stream/
      ]
    },
    {
      id: "help-club-admin",
      kind: "help",
      label: "Become a Club Admin",
      blurb: "Club Admins only open the Venue Command Center for a venue they are assigned to. admin.html no longer defaults to Zebbies. Demo accounts temp_clubadmin_N@floqr-demo.com go to temp-democlub-N. Unassigned admins request Master Admin assignment.",
      steps: [
        "Sign in as a FLOQR patron (everyone starts here).",
        "Open Role Request and choose Club Admin, or wait for Master Admin assignment.",
        "After assignment, open Club Admin — you are redirected to your venue.",
        "Demo: temp_clubadmin_1 maps to temp-democlub-1 (same pattern for 2, 3, …)."
      ],
      links: [
        {label: "Request Club Admin access", href: pageUrl("./patron-portal.html", {from: "botdee", tab: "service-members"})},
        {label: "My Profile & Settings", href: pageUrl("./patron-portal.html", {from: "botdee"})},
        {label: "Role profiles overview", href: pageUrl("./role-profiles.html", {from: "botdee"})},
        {label: "Open Club Admin (after approval)", href: pageUrl("./admin.html", {from: "botdee"})}
      ],
      searchPhrases: ["become a club admin", "club admin", "be an admin", "I want to be a club admin"],
      patterns: [
        /club\s*admin/, /be(come)?\s*(an?\s*)?admin/, /want\s+to\s+be\s+(an?\s*)?admin/,
        /admin\s*(access|role|portal)/, /manage\s*(the\s*)?(club|venue)/,
        /i\s+want\s+to\s+be\s+able\s+to\s+.*(admin|manage)/
      ]
    },
    {
      id: "help-club-notification-subscriptions",
      kind: "help",
      label: "Club SMS and WhatsApp notification subscriptions",
      blurb: "SMS and WhatsApp pills turn green when Firebase subscription is 1 (prepaid $10 pack) and red when 0. Payment, credits remaining, and Subscribe live in the channel ?. Saving again does not reopen Stripe for a subscribed channel. Uncheck a channel to pause alerts without losing the paid subscription. If Send test alert returns Authentication Error - invalid username, TWILIO_ACCOUNT_SID must be the Account SID starting with AC, not an Auth Token or API Key (SK).",
      steps: [
        "Open Club Admin → Notifications.",
        "Check SMS and/or WhatsApp. The first save for an unsubscribed channel opens the $10 Stripe checkout.",
        "After payment, Firebase marks that channel subscribed. Later saves keep settings and skip checkout.",
        "Uncheck a subscribed channel to pause alerts; you will not be charged again when you re-check it.",
        "If a test alert says invalid username, set Firebase secret TWILIO_ACCOUNT_SID to the AC… Account SID from Twilio Console."
      ],
      links: [
        {label: "Club Admin Notifications", href: pageUrl("./admin.html", {from: "botdee", tab: "notifications"})}
      ],
      searchPhrases: [
        "sms notification subscription", "whatsapp notification subscription", "save notification choices",
        "sms already paid", "notification stripe again", "sms credits", "club notifications",
        "invalid username", "twilio account sid", "send test alert", "authentication error"
      ],
      patterns: [
        /sms\s*(notification|subscription|already\s*paid)/,
        /whatsapp\s*(notification|subscription)/,
        /save\s*notification/,
        /notification\s*(stripe|checkout|payment)/,
        /invalid\s*username/,
        /twilio\s*(account\s*sid|auth)/
      ]
    },
    {
      id: "help-schedule-message-templates",
      kind: "help",
      label: "Schedule message templates",
      blurb: "Club Admin → Notifications → Message templates. Edit System Messages for shift invite, update, confirmed, and declined. They are not ShoutOuts. Placeholders: {club} {role} {when} {link} {worker}.",
      steps: [
        "Open Club Admin → Notifications → Message templates.",
        "Edit title and body for each System Message type.",
        "Use {club}, {role}, {when}, {link}, and {worker} placeholders.",
        "Save. New Inbox / Email / SMS / WhatsApp notices use this copy. Worker inbox shows Review & confirm shift, not Open Related ShoutOut."
      ],
      links: [
        {label: "Message templates", href: pageUrl("./admin.html", {from: "botdee", tab: "notifications", notify: "templates"})}
      ],
      searchPhrases: [
        "message template", "system message", "schedule invite", "shift confirmation message",
        "open related shoutout", "edit system message", "notification templates"
      ],
      patterns: [
        /message\s*templates?/, /system\s*message/, /open\s*related\s*shout/,
        /schedule\s*(invite|message\s*template)/, /edit\s*(the\s*)?(system|shift)\s*message/
      ]
    },
    {
      id: "help-schedule-confirm",
      kind: "help",
      label: "Confirm assigned shifts",
      blurb: "Inbox links open Work Calendar. Tick pending shifts (or Select all), then Approve selected. Opening the link does not confirm. Only the assigned service member can approve.",
      steps: [
        "Stay signed in and open Review & confirm shift from Inbox (not Open Related ShoutOut).",
        "Look at the assigned shift on Work Calendar.",
        "Tick that shift or Select all.",
        "Tap Approve selected or Decline selected."
      ],
      links: [
        {label: "Work Calendar", href: pageUrl("./patron-portal.html", {from: "botdee", tab: "work-calendar"})}
      ],
      searchPhrases: [
        "confirm shift", "approve shift", "select all shifts", "pending assignment",
        "review and confirm shift", "my assigned shifts"
      ],
      patterns: [
        /confirm\s*(my\s*)?(assigned\s*)?shift/, /approve\s*(selected|shift)/,
        /select\s*all\s*shifts/, /pending\s*assignment/
      ]
    },
    {
      id: "help-donpapi-led-wall",
      kind: "help",
      label: "DonPapi ShoutOut LED wall",
      blurb: "VIP ShoutOuts are carried by busboys on the handheld DonPapi LED wall — held in the air in front of patrons with the shoutout message on the center screen.",
      steps: [
        "Open a club public profile gallery to see busboys holding the DonPapi wall.",
        "VIP ShoutOut text appears on the center LED; club name sits at the top of the scalloped frame.",
        "Table LEDs and portrait walls are separate formats."
      ],
      links: [
        {label: "Club public profile gallery", href: pageUrl("./club-profile.html", {from: "botdee", location: "temp-democlub-1"})}
      ],
      searchPhrases: [
        "donpapi", "don papi", "led wall", "vip sign", "handheld led", "busboy shoutout",
        "bus boys carry", "shoutout led"
      ],
      patterns: [
        /don\s*papi/, /led\s*wall/, /bus\s*boys?/, /handheld\s*led/, /vip\s*sign/
      ]
    },
    {
      id: "help-role-profiles",
      kind: "help",
      label: "Role profiles overview",
      blurb: "How Club Admin, DJ, Promoter, hospitality, CSR, and scheduling roles fit together.",
      links: [
        {label: "Role profiles overview", href: pageUrl("./role-profiles.html", {from: "botdee"})},
        {label: "Request a role", href: pageUrl("./role-request.html", {from: "botdee"})}
      ],
      searchPhrases: ["role profiles", "role profiles overview", "how roles work", "service roles"],
      patterns: [/role\s*profiles?/, /how\s+roles\s+work/, /service\s*roles/]
    },
    {
      id: "help-app-language",
      kind: "help",
      label: "App language / FloqR webapp language",
      blurb: "First visit can follow the browser language when FloqR supports it. Otherwise English. Change it under My Profile → Language Settings. Not based on IP or country.",
      steps: [
        "On first use, FloqR may adopt the browser language when it is supported.",
        "If that language is not in the app list, chrome stays English.",
        "Open My Profile & Settings → Language Settings → FloqR webapp language to switch later (saved on this device and on your profile).",
        "FLOQR does not pick language from IP address or country."
      ],
      links: [
        {label: "Language Settings (My Profile)", href: pageUrl("./patron-portal.html", {from: "botdee", tab: "language"})},
        {label: "Translation Overrides (Master Admin)", href: pageUrl("./master-admin.html", {from: "botdee"}) + "#translationOverrides"}
      ],
      searchPhrases: [
        "app language", "webapp language", "dutch", "nederlands", "browser language", "first use language",
        "change language", "switch language", "ui language", "detect language", "language settings",
        "ip language", "country language"
      ],
      patterns: [
        /app\s*language/, /webapp\s*language/, /dutch/, /nederlands/, /browser\s*language/,
        /change\s*(the\s*)?(app\s*)?language/, /switch\s*(to\s*)?(dutch|nederlands|english|german|arabic)/,
        /detect\s*(my\s*)?language/, /first\s*use\s*language/, /language\s*settings/,
        /ip\s*(address\s*)?language/, /country\s*language/
      ]
    },
    {
      id: "help-translation-overrides",
      kind: "help",
      label: "Edit German / Arabic translations (Translation Overrides)",
      blurb: "Master Admin → Translation Overrides. Fix AI-sounding German or Arabic UI wording; Save language so patrons see it on the next load.",
      steps: [
        "Open Master Admin → Translation Overrides.",
        "Choose German or Arabic.",
        "Search a UI string key, edit the override text, then Save language.",
        "Patrons see the new wording after they reload. Overrides win over packaged translations."
      ],
      links: [
        {label: "Translation Overrides", href: pageUrl("./master-admin.html", {from: "botdee"}) + "#translationOverrides"}
      ],
      searchPhrases: [
        "translation overrides", "edit translation", "fix german translation", "fix arabic translation",
        "ai sounding translation", "native speaker", "how to edit language", "override german", "override arabic"
      ],
      patterns: [
        /translation\s*overrides?/, /edit\s*(the\s*)?translation/, /fix\s*(german|arabic)\s*translation/,
        /ai[- ]?sounding/, /native\s*speaker/, /how\s+to\s+edit\s+language/, /override\s*(german|arabic|language)/
      ]
    },
    {
      id: "help-template-catalog-report",
      kind: "help",
      label: "Template catalog / which templates fit which LED",
      blurb: "Reports → Template catalog lists template types and Is96x48 / Is64x48 / Is64x32. Split-media birthday templates are offered on 64×32 as a photo/shoutout loop. A club only shows templates that overlap its VenueSupports* flags.",
      steps: [
        "Open Club Admin → Reports for this venue’s offered vs hidden templates.",
        "Open Master Admin → Reports → Template Catalog for the full network catalog.",
        "Is* flags live on templates; VenueSupports* live on clubLocations."
      ],
      links: [
        {label: "Club Admin Reports", href: pageUrl("./admin.html", {from: "botdee", tab: "reports"})},
        {label: "Master Admin Template Catalog", href: pageUrl("./master-admin.html", {from: "botdee", tab: "templateCatalogReport"})}
      ],
      searchPhrases: [
        "template catalog", "template types", "which templates", "Is96x48", "display sizes",
        "template report", "split media templates"
      ],
      patterns: [
        /template\s*catalog/, /which\s+templates/, /template\s*types/, /is96x48/, /display\s*sizes/
      ]
    },
    {
      id: "help-club-display-screens",
      kind: "help",
      label: "FLOQR display screens / LED sizes",
      blurb: "Club Public Profile stores VenueSupports96x48 / 64x48 / 64x32 on clubLocations. Templates store Is96x48 / Is64x48 / Is64x32. A club only offers templates that share a 1. Xibo stays display.html?location=id — never ?screen=.",
      steps: [
        "Open Club Admin → Club Public Profile → FLOQR display screens.",
        "Check only the LED sizes installed at the venue. Save writes VenueSupports* 0|1 to Firebase.",
        "Master Admin template save writes matching Is* flags on templates.",
        "Paste display.html?location=<id> (and display2.html for Display 2) into Xibo. Do not add ?screen=."
      ],
      links: [
        {label: "Club Public Profile display screens", href: pageUrl("./admin.html", {from: "botdee", tab: "public-profile"})}
      ],
      searchPhrases: [
        "display screens", "64x48", "96x48", "64x32", "xibo url", "led size",
        "VenueSupports96x48", "Is96x48", "birthday template screen", "screen datapoint"
      ],
      patterns: [
        /display\s*screens?/, /venue\s*supports/, /is96x48/, /64\s*[x×]\s*48/, /96\s*[x×]\s*48/,
        /xibo\s*(url|display)/, /screen\s*datapoint/
      ]
    },
    {
      id: "help-staff-schedule-grid",
      kind: "help",
      label: "Scheduler / Round Robin",
      blurb: "Club Admin → Scheduling → Scheduler. Published shifts stay pending until the worker confirms via Inbox / Email / SMS / WhatsApp. Select shifts to multi-delete. Website ingest publishes JSON / RSS / iframe. Round Robin fills days fairly.",
      steps: [
        "Open Club Admin → Scheduling (after paid this month).",
        "Manual: click + on a person/day cell, set times, Save as draft.",
        "Round Robin: pick days + role, Fill → drafts, review chips.",
        "Publish schedule to notify workers. Shifts stay pending until they confirm.",
        "Select shifts to delete several at once (day header + chips), or open a chip for single Delete.",
        "Website ingest: rotate a secret and paste JSON, RSS, or iframe onto the club site."
      ],
      links: [
        {label: "Club Admin Scheduler", href: pageUrl("./admin.html", {from: "botdee", tab: "scheduling"})}
      ],
      searchPhrases: [
        "schedule grid", "round robin", "publish schedule", "week calendar", "shift chips",
        "staff schedule", "assign shift", "worker photo", "7shifts",
        "pending shift", "confirmed shift", "delete shift", "require approval",
        "select shifts", "multi delete", "user guide"
      ],
      patterns: [
        /round\s*robin/, /publish\s*schedule/, /schedule\s*grid/, /week\s*calendar/,
        /shift\s*chips?/, /staff\s*schedule/, /assign\s*shift/, /open\s*minus/, /copy\s*previous\s*week/,
        /venue\s*hours/, /opening\s*hours/, /public\s*holiday/, /select\s*shifts/, /multi[\s-]?delete/,
        /website\s*ingest/, /iframe\s*schedule/, /rss\s*(feed|schedule)/
      ]
    },
    {
      id: "help-staff-schedule-user-guide",
      kind: "help",
      label: "Staff Scheduling User Guide",
      blurb: "Open the ? beside Scheduler: create drafts, publish so workers confirm, then select and delete several shifts (for example all Wednesday drafts plus a Thursday confirmed chip).",
      steps: [
        "Open Club Admin → Scheduling (unlocked when staffSchedulingPaid=1 / paid this month).",
        "Tap + on a person/day cell, set role and times, leave Save as draft checked, then Save shift. Optional: Round Robin or Copy previous week.",
        "Review dashed draft chips, then tap Publish schedule. Workers get Inbox / Email / SMS / WhatsApp with a confirm link.",
        "Published chips stay pending until the worker confirms.",
        "Tap Select shifts. Filter Drafts + Wednesday header, then tap a Thursday confirmed chip, then Delete selected."
      ],
      links: [
        {label: "Scheduler help", href: pageUrl("./admin.html", {from: "botdee", tab: "scheduling"})}
      ],
      searchPhrases: [
        "user guide", "staff scheduling user guide", "create a schedule", "publish schedule",
        "how to schedule staff", "scheduling help"
      ],
      patterns: [
        /user\s*guide/, /staff\s*scheduling\s*user\s*guide/, /how\s+to\s+(create|publish)\s+(a\s+)?schedule/,
        /create\s+(a\s+)?(staff\s+)?schedule/, /publish\s+(the\s+)?schedule/
      ]
    },
    {
      id: "help-create-publish-schedule",
      kind: "help",
      label: "Create and publish a staff schedule",
      blurb: "Add draft shifts on the week grid, then Publish schedule. Workers confirm pending shifts before they become confirmed.",
      steps: [
        "Open Club Admin → Scheduling after the venue is paid this month.",
        "Tap + on a cell, set worker/role/times, Save as draft. Repeat, or Round Robin / Copy previous week.",
        "Tap Publish schedule. Shifts become pending and workers are notified to confirm.",
        "The worker uses the confirm link. The chip then shows confirmed."
      ],
      links: [
        {label: "Create and publish (Scheduler)", href: pageUrl("./admin.html", {from: "botdee", tab: "scheduling"})}
      ],
      searchPhrases: [
        "create a schedule", "create schedule", "publish schedule", "how to publish a schedule",
        "how to schedule staff", "make a work schedule", "save as draft"
      ],
      patterns: [
        /create\s+(a\s+)?(work\s+|staff\s+)?schedule/, /publish\s+(a\s+|the\s+)?schedule/,
        /how\s+to\s+schedule\s+staff/, /save\s+as\s+draft/, /make\s+(me\s+)?(a\s+)?schedule/
      ]
    },
    {
      id: "help-multi-delete-shifts",
      kind: "help",
      label: "Delete multiple scheduled or draft shifts",
      blurb: "Select shifts, mix day headers and chips, then Delete selected. Example: all Wednesday drafts plus one Thursday confirmed shift.",
      steps: [
        "On the week grid, tap Select shifts.",
        "Choose Drafts, then tap the Wednesday column header to select every Wednesday draft.",
        "Switch the filter to All or Confirmed and tap the Thursday confirmed chip.",
        "Tap Delete selected and confirm."
      ],
      links: [
        {label: "Multi-delete (Scheduler)", href: pageUrl("./admin.html", {from: "botdee", tab: "scheduling"})}
      ],
      searchPhrases: [
        "multi delete", "delete multiple shifts", "delete wednesday drafts", "delete confirmed shift",
        "select shifts", "bulk delete shifts", "delete drafts"
      ],
      patterns: [
        /multi[\s-]?delete/, /delete\s+multiple/, /delete\s+(all\s+)?(wednesday|thursday|friday)?\s*drafts/,
        /delete\s+(a\s+)?confirmed\s+shift/, /select\s+shifts/, /bulk\s+delete\s+shifts/
      ]
    },
    {
      id: "help-staff-worksheet",
      kind: "help",
      label: "Work Sheet - Weekly Staff Calendar",
      blurb: "Elected staff open Work Calendar for pending assignments (tick / Select all / Approve selected) plus a people × days grid of published colleague shifts.",
      steps: [
        "Sign in as the assigned service member.",
        "Open the Inbox link or My Profile → Work Calendar.",
        "Review pending shifts, tick them or Select all, then Approve selected. The link itself does not confirm.",
        "Pick the club if you work at more than one venue. Your row is highlighted. Drafts are not shown."
      ],
      links: [
        {label: "Work Calendar", href: pageUrl("./patron-portal.html", {from: "botdee", tab: "work-calendar"})},
        {label: "Work Sheet", href: pageUrl("./staff-worksheet.html", {from: "botdee"})},
        {label: "My Profile", href: pageUrl("./patron-portal.html", {from: "botdee"})}
      ],
      searchPhrases: [
        "staff calendar", "work sheet", "worksheet", "weekly staff calendar",
        "colleague schedule", "who is working", "confirm shift", "approve selected"
      ],
      patterns: [
        /staff\s*calendar/, /work\s*sheet/, /weekly\s*staff\s*calendar/,
        /who\s+is\s+working/, /colleague\s+schedule/, /confirm\s*(my\s*)?shift/, /approve\s*selected/
      ]
    },
    {
      id: "help-venue-website-ingest",
      kind: "help",
      label: "Club website ingest (API, RSS, iframe)",
      blurb: "Generate a venue secret in Club Admin Scheduling, then pull Confirmed assignments onto the official website with JSON, RSS, or an iframe. Draft, Pending, Open, cancelled, and staffing requirements never appear.",
      steps: [
        "Open Club Admin → Scheduling → Website ingest.",
        "Tap Generate / rotate secret and copy the yellow URLs immediately.",
        "Paste the JSON URL, RSS feed, or iframe snippet onto the club website.",
        "The feed ignores any status= query and returns Confirmed only. Optional datasets: schedule, hours, profile, or all."
      ],
      links: [
        {label: "Website ingest", href: pageUrl("./admin.html", {from: "botdee", tab: "scheduling"}) + "#schedWebsiteIngest"}
      ],
      searchPhrases: [
        "website ingest", "club website schedule", "rss feed", "iframe schedule",
        "schedule api", "ingest secret", "embed staff schedule", "official website"
      ],
      patterns: [
        /website\s*ingest/, /schedule\s*api/, /rss\s*(feed|schedule)/,
        /iframe\s*(schedule|embed)/, /ingest\s*secret/, /official\s*website/
      ]
    },
    {
      id: "help-venue-hours-calendar",
      kind: "help",
      label: "Venue opening hours / public holidays",
      blurb: "Club Public Profile shows a Sun–Sat week grid with the covered dates. Upcoming holidays list open/close hours, especially when they differ from the usual weekday.",
      links: [
        {label: "Club Public Profile hours", href: pageUrl("./admin.html", {from: "botdee", tab: "publicProfile"})}
      ],
      searchPhrases: ["venue hours", "opening hours", "club schedule", "public holiday", "period override"],
      patterns: [/venue\s*hours/, /opening\s*hours/, /public\s*holiday/, /period\s*override/, /open\/closed/]
    },
    {
      id: "help-venue-crawl-datapoints",
      kind: "help",
      label: "AI crawl venue datapoints",
      blurb: "Discovery crawl parses Club Public Profile fields: contact, socials, genres/DJs/promoters, amenities, dress/age, hoursStructured + timeZone, media, and display formats before approval.",
      links: [
        {label: "Master Admin Discovery", href: pageUrl("./master-admin.html", {from: "botdee"})}
      ],
      searchPhrases: [
        "ai crawl", "discovery crawl", "venue datapoints", "impactful datapoints",
        "crawl ingest", "parse venue", "hoursStructured"
      ],
      patterns: [/ai\s*crawl/, /discovery\s*crawl/, /venue\s*datapoints?/, /impactful\s*datapoints?/, /crawl\s*ingest/]
    },
    {
      id: "help-my-profile",
      kind: "help",
      label: "My Profile & Settings",
      blurb: "Account, identity, seller tools, and links into role / service onboarding.",
      links: [
        {label: "My Profile & Settings", href: pageUrl("./patron-portal.html", {from: "botdee"})},
        {label: "Onboarding / role request", href: pageUrl("./role-request.html", {from: "botdee"})}
      ],
      searchPhrases: ["my profile", "profile and settings", "settings", "account", "my profile & settings"],
      patterns: [/my\s+profile/, /profile\s*(and\s*)?settings/, /\bsettings\b/, /\baccount\b/]
    },
    {
      id: "help-profile-account-type",
      kind: "help",
      label: "Account type",
      blurb: "Personal is the default FloqR patron account. Choose Business only if you need Ad Campaigns. You stay a patron either way.",
      links: [
        {label: "Profile & Settings", href: pageUrl("./patron-portal.html", {from: "botdee", tab: "profile"})}
      ],
      searchPhrases: ["account type", "business account", "personal account", "ad campaigns", "advertise", "IsBusinessAccount"],
      patterns: [/account\s*type/, /business\s*account/, /personal\s*account/, /ad\s*campaigns?/]
    },
    {
      id: "help-profile-height",
      kind: "help",
      label: "Height",
      blurb: "Choose ft or m first, then type your height in that unit. Mixing 6'0\" with m or 1.78 with ft is blocked.",
      links: [
        {label: "Profile & Settings", href: pageUrl("./patron-portal.html", {from: "botdee", tab: "profile"})}
      ],
      searchPhrases: ["height", "how tall", "feet", "meters", "ft", "height unit", "6'0", "1.78"],
      patterns: [/\bheight\b/, /\bhow\s+tall\b/, /\bfeet\s*(and\s*)?(inches)?\b/, /\bmeters?\b/, /6'\s*0/]
    },
    {
      id: "help-floqr-handle",
      kind: "help",
      label: "FloqR / Mingl handle",
      blurb: "Letters, numbers, underscores, and dashes only. Shown as @your_handle on public profiles.",
      links: [
        {label: "Profile & Settings", href: pageUrl("./patron-portal.html", {from: "botdee", tab: "profile"})}
      ],
      searchPhrases: ["floqr handle", "mingl handle", "username", "@handle", "your_handle"],
      patterns: [/floqr\s*handle/, /mingl\s*handle/, /@handle/, /your_handle/]
    },
    {
      id: "help-profile-country",
      kind: "help",
      label: "Country",
      blurb: "United States is first, then Canada, then featured markets, then every other country. Country sets the mobile calling code and ZIP vs postal.",
      links: [
        {label: "Profile & Settings", href: pageUrl("./patron-portal.html", {from: "botdee", tab: "profile"})}
      ],
      searchPhrases: ["country", "country dropdown", "united states", "canada", "select country", "state list"],
      patterns: [/\bcountry\b/, /united\s+states/, /\bcanada\b/, /select\s+country/]
    },
    {
      id: "help-profile-mobile",
      kind: "help",
      label: "Mobile",
      blurb: "Mobile is required. One mobile means one FLOQR account. Country fills the calling code, for example (+1) for the United States.",
      links: [
        {label: "Profile & Settings", href: pageUrl("./patron-portal.html", {from: "botdee", tab: "profile"})}
      ],
      searchPhrases: ["mobile", "phone number", "sms", "whatsapp", "country code", "+1", "calling code", "required phone", "same phone", "duplicate account"],
      patterns: [/\bmobile\b/, /\bphone\s+number\b/, /\bcountry\s+code\b/, /\(\+1\)/, /same\s+phone/, /duplicate\s+account/]
    },
    {
      id: "help-prior-travels",
      kind: "help",
      label: "Prior Travels (City or Country)",
      blurb: "List cities or countries you have visited. FLOQR suggests spelling from a catalog, then Gemini when you are signed in.",
      links: [
        {label: "Profile & Settings", href: pageUrl("./patron-portal.html", {from: "botdee", tab: "profile"})}
      ],
      searchPhrases: ["prior travels", "travel interest", "travel interests", "cities I visited", "spell city"],
      patterns: [/prior\s*travels?/, /travel\s*interests?/, /cities?\s+i\s+visited/]
    },
    {
      id: "help-future-travel",
      kind: "help",
      label: "Future Travel Destination (City or Country)",
      blurb: "List cities or countries you want to visit next. Enter a city or country name; FLOQR suggests spelling.",
      links: [
        {label: "Profile & Settings", href: pageUrl("./patron-portal.html", {from: "botdee", tab: "profile"})}
      ],
      searchPhrases: ["future travel", "future destination", "where I want to go", "next trip"],
      patterns: [/future\s*travel/, /future\s*destination/, /next\s*trip/]
    },
    {
      id: "help-taxi-pickup-address",
      kind: "help",
      label: "Taxi pickup address",
      blurb: "RydR pickup needs street number, street name, city, and a U.S. ZIP or a postal code. The label is chosen from your profile country and IP.",
      links: [
        {label: "Profile & Settings", href: pageUrl("./patron-portal.html", {from: "botdee", tab: "profile"})},
        {label: "RydR", href: pageUrl("./pickup.html", {from: "botdee"})}
      ],
      searchPhrases: ["taxi pickup", "pickup address", "rydr address", "zip code", "postal code", "street number"],
      patterns: [/taxi\s*pickup/, /pickup\s*address/, /zip\s*code/, /postal\s*code/, /street\s*number/]
    },
    {
      id: "help-dj",
      kind: "help",
      label: "Become a DJ on FLOQR",
      blurb: "Elect DJ as your service role, associate with clubs, and optionally subscribe to Staff Scheduling ($20/mo) for bookings.",
      steps: [
        "Request DJ access and pick your clubs.",
        "Wait for club approval of your association.",
        "Use Scheduling for notify-and-approve bookings."
      ],
      links: [
        {label: "Request DJ access", href: pageUrl("./role-request.html", {from: "botdee", type: "dj"})},
        {label: "DJ / Staff Scheduling", href: pageUrl("./scheduling.html", {from: "botdee"})},
        {label: "Role profiles", href: pageUrl("./role-profiles.html", {from: "botdee"})}
      ],
      patterns: [
        /\bdj\b/, /disc\s*jockey/, /resident\s*dj/, /want\s+to\s+be\s+(a\s*)?dj/,
        /i\s+want\s+to\s+be\s+able\s+to\s+.*(dj|spin|play\s*music)/
      ]
    },
    {
      id: "help-promoter",
      kind: "help",
      label: "Become a Promoter",
      blurb: "Independent or company-affiliated promoters request association, then drive guest lists and campaigns.",
      steps: [
        "Request Promoter access and name your public / company identity.",
        "Select clubs you promote for and submit.",
        "After approval, use guest-list and marketing tools."
      ],
      links: [
        {label: "Request Promoter access", href: pageUrl("./role-request.html", {from: "botdee", type: "promoter"})},
        {label: "Guest list", href: pageUrl("./guest-list.html", {from: "botdee"})},
        {label: "Scheduling for promoting companies", href: pageUrl("./scheduling.html", {from: "botdee"})},
        {label: "Role profiles", href: pageUrl("./role-profiles.html", {from: "botdee"})}
      ],
      patterns: [
        /promot(er|ion)/, /street\s*team/, /want\s+to\s+be\s+(a\s*)?promot/,
        /i\s+want\s+to\s+be\s+able\s+to\s+.*(promot|guest\s*list|campaign)/
      ]
    },
    {
      id: "help-hospitality",
      kind: "help",
      label: "Join hospitality / bottle service staff",
      blurb: "Waiters, waitresses, bottle girls, and related roles request worker association; club admins approve and can designate CSR.",
      steps: [
        "Choose hospitality (or bartender) on Role Request.",
        "Pick a service specialty and your clubs.",
        "Club Admin approves — then you can be scheduled / messaged."
      ],
      links: [
        {label: "Request hospitality access", href: pageUrl("./role-request.html", {from: "botdee", type: "hospitality"})},
        {label: "Request bartender access", href: pageUrl("./role-request.html", {from: "botdee", type: "bartender"})},
        {label: "Role profiles", href: pageUrl("./role-profiles.html", {from: "botdee"})}
      ],
      patterns: [
        /hospitality/, /waitress/, /waiter/, /bottle\s*girl/, /bottle\s*service\s*staff/,
        /bartender/, /barman/, /want\s+to\s+(work|serve)\s+(at|in)\s*(a\s*)?club/,
        /i\s+want\s+to\s+be\s+able\s+to\s+.*(serve|bottle|bar)/
      ]
    },
    {
      id: "help-media-creator",
      kind: "help",
      label: "Join as videographer / media creator",
      blurb: "Camera and media roles associate with clubs the same way other service members do.",
      links: [
        {label: "Request media creator access", href: pageUrl("./role-request.html", {from: "botdee", type: "mediaCreator"})},
        {label: "Role profiles", href: pageUrl("./role-profiles.html", {from: "botdee"})}
      ],
      patterns: [
        /videograph/, /camera\s*operat/, /photographer/, /media\s*creator/, /cinematograph/
      ]
    },
    {
      id: "help-service-member",
      kind: "help",
      label: "Become a service member",
      blurb: "Everyone starts as a FLOQR patron. Elect from My Profile to unlock Services & Service Members, then pick your service role, select clubs, and submit for Club Admin approval.",
      steps: [
        "Open My Profile & Settings → My Profile and elect to become a service member if the tab is hidden.",
        "Open Services & Service Members and pick the role that matches how you work nightlife.",
        "Select clubs and submit — each club must approve.",
        "Club Admins use Review & elect on the same tab to approve or elect patrons."
      ],
      links: [
        {label: "Services & Service Members", href: pageUrl("./patron-portal.html", {from: "botdee", tab: "service-members"})},
        {label: "My Profile & Settings", href: pageUrl("./patron-portal.html", {from: "botdee"})},
        {label: "How roles work", href: pageUrl("./role-profiles.html", {from: "botdee"})}
      ],
      patterns: [
        /service\s*member/, /work\s*(for|with|at)\s*(a\s*)?(club|venue)/,
        /additional\s*access/, /elect\s*(myself|a\s*role)/,
        /i\s+want\s+to\s+be\s+able\s+to\s+.*(work|help|staff)/,
        /how\s+do\s+i\s+(get|become|request)\s+(access|a\s*role)/
      ]
    },
    {
      id: "help-general-notifications",
      kind: "help",
      label: "General Notifications (Email / SMS)",
      blurb: "SOS2FA and other FloqR system messages follow these flags as set in a patrons your user record. Venues or specific independent service members need to subscribe to paid SMS/WhatsApp Twilio services",
      steps: [
        "Open My Profile & Settings → My Privacy.",
        "Use the ? beside General Notifications (Email / SMS) for the full note.",
        "Tick Email notifications and/or SMS notifications, then Save Privacy Preferences."
      ],
      links: [
        {label: "My Privacy", href: pageUrl("./patron-portal.html", {from: "botdee", tab: "privacy"})}
      ],
      searchPhrases: [
        "general notifications", "email notifications", "sms notifications", "notifyEmail", "notifySms",
        "sos2fa", "twilio", "paid sms", "whatsapp"
      ],
      patterns: [
        /general\s+notifications/, /email\s+notifications?/, /sms\s+notifications?/,
        /notify\s*(email|sms)/, /sos2fa/, /twilio/, /paid\s+sms/
      ]
    },
    {
      id: "help-do-not-sell",
      kind: "help",
      label: "Do Not Sell or Share",
      blurb: "Opt out of personalized profile-tag ads. GPC browsers are opted out automatically. Download or delete your data from My Privacy.",
      steps: [
        "Open My Profile & Settings → My Privacy.",
        "Turn on Do Not Sell or Share (CCPA / CPRA), then Save Privacy Preferences.",
        "Use Download My Data JSON or Request Data Delete when you need a DSAR.",
        "Read the Privacy Policy for processors and rights."
      ],
      links: [
        {label: "My Privacy", href: pageUrl("./patron-portal.html", {from: "botdee", tab: "privacy"})},
        {label: "Privacy Policy", href: pageUrl("./privacy.html", {from: "botdee"})}
      ],
      searchPhrases: [
        "do not sell", "do not share", "ccpa", "cpra", "gpc", "global privacy control",
        "privacy policy", "download my data", "delete my account", "personalized ads"
      ],
      patterns: [
        /do\s+not\s+sell/, /do\s+not\s+share/, /ccpa/, /cpra/, /global\s+privacy\s+control|\bgpc\b/,
        /privacy\s+policy/, /download\s+my\s+data/, /delete\s+(my\s+)?(data|account)/
      ]
    },
    {
      id: "help-guest-list",
      kind: "help",
      label: "Get on a guest list",
      blurb: "Join a venue guest list from Search or the dedicated guest-list page for that club.",
      links: [
        {label: "Guest list", href: pageUrl("./guest-list.html", {from: "botdee"})},
        {label: "Find a club first", href: pageUrl("./", {start: "search"})}
      ],
      patterns: [/guest\s*list/, /guestlist/, /rsvp/, /get\s*on\s*(the\s*)?list/]
    },
    {
      id: "help-scheduling",
      kind: "help",
      label: "Staff Scheduling help",
      blurb: "Clubs, promoting companies, and DJs unlock Staff Scheduling when staffSchedulingPaid=1 (demo venues or $20/mo Stripe). Unpaid (0) shows Subscribe; paid shows the calendar workspace. Create drafts, Publish schedule (workers confirm pending→confirmed on Work Calendar), Select shifts to multi-delete. Edit System Message copy under Notifications → Message templates.",
      links: [
        {label: "Scheduling portal", href: pageUrl("./scheduling.html", {from: "botdee"})},
        {label: "Club Admin Scheduling tab", href: pageUrl("./admin.html", {from: "botdee", tab: "scheduling"})},
        {label: "Message templates", href: pageUrl("./admin.html", {from: "botdee", tab: "notifications", notify: "templates"})},
        {label: "Role profiles (who can subscribe)", href: pageUrl("./role-profiles.html", {from: "botdee"})}
      ],
      patterns: [/schedul/, /shift/, /staff\s*calendar/, /notify\s*(and\s*)?approve/]
    },
    {
      id: "help-shoutout",
      kind: "help",
      label: "How to throw a ShoutOut",
      blurb: "Pick a club, choose a template (free Black & White Classic, or BOT DEE for paid themes), pay if needed, and send to the live display.",
      links: [
        {label: "Start ShoutOut", href: pageUrl("./", {start: "search"})},
        {label: "Ask BOT DEE for templates", href: pageUrl("./botdee.html")}
      ],
      patterns: [/how\s+(do\s+i|to)\s+(throw|send|make)\s*(a\s*)?shout/, /want\s+to\s+(throw|send)\s*(a\s*)?shout/]
    },
    {
      id: "help-nfl-jersey",
      kind: "help",
      label: "NFL jersey ShoutOut",
      blurb: "Search NFL, 49ers, or ScammerVille. Photo LED backs use the bulky NFL yoke cut with a side helmet — no hanger. Enter patron name (up to 8 characters) and a 2-character mark.",
      links: [
        {label: "Start ShoutOut", href: pageUrl("./", {start: "search"})},
        {label: "Jersey preview gallery", href: pageUrl("./jersey-preview-all.html", {from: "botdee"})}
      ],
      patterns: [/nfl\s*jersey/, /49ers/, /49\s*ers/, /scammerville/, /football\s*jersey/, /san\s*francisco\s*49/]
    },
    {
      id: "help-soccer-jersey",
      kind: "help",
      label: "Soccer jersey ShoutOut",
      blurb: "Search Soccer, Jersey, or a country/club name (Tanzania, Chelsea). Cards show the real LED kit. Pick name + 2-character mark. Boards: 96×48, 64×48, 64×32.",
      links: [
        {label: "Start ShoutOut", href: pageUrl("./", {start: "search"})},
        {label: "Ask BOT DEE for jersey templates", href: pageUrl("./botdee.html")}
      ],
      patterns: [/soccer\s*jersey/, /\bjersey\b/, /tanzania\s*jersey/, /football\s*kit/, /country\s*jersey/, /club\s*jersey/]
    },
    {
      id: "help-sell-bartr",
      kind: "help",
      label: "Sell on BartR",
      blurb: "U.S. patrons and service members can manage a seller store from My Profile; shoppers buy on BartR / commerce.",
      links: [
        {label: "My Profile — seller tools", href: pageUrl("./patron-portal.html", {from: "botdee"})},
        {label: "Browse BartR marketplace", href: pageUrl("./commerce.html", {from: "botdee"})}
      ],
      patterns: [/sell\s*(on\s*)?(bartr|marketplace)/, /become\s*(a\s*)?seller/, /list\s*(a\s*)?product/]
    },
    {
      id: "help-vip",
      kind: "help",
      label: "VIP / bottle / table help",
      blurb: "VIP and bottle flows are venue-scoped. Find the club, then use VIP / guest-list / venue links from the club profile.",
      links: [
        {label: "Find a club", href: pageUrl("./", {start: "search"})},
        {label: "Guest list", href: pageUrl("./guest-list.html", {from: "botdee"})}
      ],
      patterns: [/\bvip\b/, /bottle\s*service/, /table\s*service/, /reserve\s*(a\s*)?table/]
    },
    {
      id: "help-onboarding",
      kind: "help",
      label: "Onboarding",
      blurb: "Patrons start here, then request service roles. Master Admins can also onboard crawled venues into Firestore.",
      steps: [
        "Create / sign in as a FLOQR patron.",
        "Open role onboarding to request Club Admin, DJ, Promoter, or hospitality.",
        "Select clubs and submit — each club must approve.",
        "Master Admins: use Venue onboarding to push club profiles, events, and media."
      ],
      links: [
        {label: "Role / service onboarding", href: pageUrl("./role-request.html", {from: "botdee"})},
        {label: "My Profile & Settings", href: pageUrl("./patron-portal.html", {from: "botdee"})},
        {label: "Role profiles overview", href: pageUrl("./role-profiles.html", {from: "botdee"})},
        {label: "Venue onboarding (Master Admin)", href: pageUrl("./onboard-dc-venues.html", {from: "botdee"})}
      ],
      searchPhrases: [
        "onboarding", "link to onboarding", "onboard", "patron onboarding",
        "role onboarding", "service member onboarding", "venue onboarding",
        "onboard clubs", "onboard venues", "get started", "sign up help"
      ],
      patterns: [
        /\bonboard(ing)?\b/, /link\s+to\s+onboard/, /get\s+started/,
        /sign\s*up\s*(help|guide)?/, /new\s+(patron|user|member)/
      ]
    },
    {
      id: "help-mail-logging",
      kind: "help",
      label: "Mail Logging",
      blurb: "Master Admin Diagnostics → Mail Logging lists every system-generated SendGrid email (accepted, failed, delivered). Search status, kind, address, subject. Open a row for headers, body, TLS 1.3, and delivery events.",
      steps: [
        "Sign in as Master Admin.",
        "Open Diagnostics → Mail Logging.",
        "Filter by status or kind, or search to / subject / message id.",
        "Select a row to view headers, stored content, TLS, and SendGrid delivery events."
      ],
      links: [
        {label: "Mail Logging", href: pageUrl("./master-admin.html", {from: "botdee"})}
      ],
      searchPhrases: [
        "mail logging", "email log", "sendgrid", "system mail", "preview links email",
        "tls 1.3", "mail delivery", "who sent that email"
      ],
      patterns: [
        /mail\s*log/, /email\s*log/, /system\s*(generated\s*)?(mail|email)/,
        /sendgrid/, /tls\s*1\.?3/, /preview\s*links\s*email/
      ]
    },
    {
      id: "help-general",
      kind: "help",
      label: "What can BOT DEE help with?",
      blurb: "Say what you want in plain words — products (Mingl, RydR, BartR, ShoutOut), goals like “I want to be a Club Admin,” or help-popout phrases like “Onboarding.”",
      links: [
        {label: "Onboarding", href: pageUrl("./role-request.html", {from: "botdee"})},
        {label: "Request a role / service access", href: pageUrl("./role-request.html", {from: "botdee"})},
        {label: "My Profile", href: pageUrl("./patron-portal.html", {from: "botdee"})},
        {label: "Role profiles", href: pageUrl("./role-profiles.html", {from: "botdee"})},
        {label: "Classic Search", href: pageUrl("./", {start: "search"})}
      ],
      searchPhrases: [
        "ask floqr", "bot dee help", "help popout", "what can bot dee", "floqai help", "what can floqai",
        "saved chat", "bot dee memory", "smartview", "people smartview", "smart summary", "smartcard", "people smartcard", "who am i", "who is", "research library", "explain my recommendation", "privacy assistant", "settings bubble", "memory settings"
      ],
      patterns: [
        /help\s*me/, /how\s+do\s+i/, /i\s+want\s+to\s+be\s+able/,
        /what\s+can\s+(you|bot\s*dee|floqai|i)\s+(do|help)/, /show\s*me\s*how/,
        /need\s+help/, /guide\s*me/, /ask\s+floqr/
      ]
    }
  ];

  const INTENTS = [...HELP_INTENTS, ...PRODUCT_INTENTS];

  // Classification of every curated intent (data classification register). An intent missing here is never shown.
  // Design notes: .cursor/rules/design-notes-data-classification.mdc
  const INTENT_AUDIENCES = Object.freeze({
    "venue-search": ["public"],
    "ad-campaigns": ["patron"], translate: ["patron"], mingl: ["patron"], rydr: ["patron"], bartr: ["patron"], shoutout: ["patron"],
    "football-intro": ["patron"], "tengo-muchos-dolares": ["patron"], shiloh: ["patron"], "classic-halloween": ["patron"], "black-card": ["patron"], "ballers-alert": ["patron"], floqcast: ["patron"], clubs: ["patron"],
    "help-post-ad": ["patron"], "help-floqcast": ["patron"], "help-club-admin": ["patron"],
    "help-botdee-place-search": ["patron"],
    "help-botdee-version-smartview": ["patron"], "help-botdee-version-smartview-status": ["patron"], "help-botdee-version-smartview-tabs": ["patron"],
    "help-botdee-room-smartview": ["patron"], "help-botdee-room-smartview-schedule": ["patron"], "help-botdee-room-smartview-invite": ["patron"], "help-botdee-room-smartview-join": ["patron"],
    "help-botdee-room-smartview-end": ["patron"], "help-botdee-room-smartview-tab": ["patron"], "help-botdee-room-smartview-who-pays": ["patron"],
    "help-botdee-room-smartview-kick": ["patron"], "help-botdee-room-smartview-share": ["patron"],
    "help-botdee-room-collab": ["patron"], "help-botdee-room-elect-host": ["patron"],
    "help-botdee-headless-vip": ["patron"],
    "help-features-smartview": ["patron"], "help-features-smartview-status": ["patron"], "help-features-smartview-botdee": ["patron"],
    "help-smartvisuals-notification": ["patron"], "help-smartvisuals-room": ["patron"],
    "help-smartvisuals-create": ["masterAdmin"],
    "help-smartvisuals-place-assign": ["masterAdmin"],
    "help-smartvisuals-studio": ["masterAdmin", "venueAdmin"],
    "help-smartview-place-content": ["masterAdmin", "venueAdmin"],
    "help-donpapi-led-wall": ["patron"], "help-role-profiles": ["patron"], "help-app-language": ["patron"],
    "help-my-profile": ["patron"], "help-profile-account-type": ["patron"], "help-profile-height": ["patron"], "help-floqr-handle": ["patron"], "help-profile-country": ["patron"], "help-profile-mobile": ["patron"], "help-prior-travels": ["patron"], "help-future-travel": ["patron"], "help-taxi-pickup-address": ["patron"],
    "help-dj": ["patron"], "help-promoter": ["patron"], "help-hospitality": ["patron"],
    "help-media-creator": ["patron"], "help-service-member": ["patron"], "help-general-notifications": ["patron"],
    "help-do-not-sell": ["patron"], "help-guest-list": ["patron"], "help-shoutout": ["patron"],
    "help-nfl-jersey": ["patron"], "help-soccer-jersey": ["patron"], "help-sell-bartr": ["patron"],
    "help-vip": ["patron"], "vip-reserv": ["patron"], sinema: ["patron"], "help-onboarding": ["patron"], "help-general": ["patron"],
    "help-schedule-confirm": ["serviceMember"], "help-staff-worksheet": ["serviceMember"],
    "help-scheduling": ["serviceMember"], "help-staff-schedule-user-guide": ["serviceMember"],
    "help-create-publish-schedule": ["privilegedEmployee"], "help-multi-delete-shifts": ["privilegedEmployee"],
    "help-staff-schedule-grid": ["privilegedEmployee"],
    "help-club-notification-subscriptions": ["venueAdmin"], "help-schedule-message-templates": ["venueAdmin"],
    "help-club-display-screens": ["venueAdmin"], "help-venue-website-ingest": ["venueAdmin"],
    "help-venue-hours-calendar": ["venueAdmin"],
    "help-translation-overrides": ["masterAdmin"], "help-template-catalog-report": ["masterAdmin"],
    "help-venue-crawl-datapoints": ["masterAdmin"], "help-master-aicrawl-diagnostics": ["masterAdmin"], "help-mail-logging": ["masterAdmin"]
  });

  const NO_FLAGS = Object.freeze({IsPatron: 0, IsServiceMember: 0, IsVenueAdmin: 0, IsMasterAdmin: 0});
  let profileFlags = {...NO_FLAGS};
  const VIEWER_RANK = Object.freeze({anonymous: 0, patron: 1, regular: 2, privileged: 3, clubAdmin: 4, master: 5});
  const AUDIENCE_RANK = Object.freeze({public: 0, patron: 1, serviceMember: 2, privilegedEmployee: 3, venueAdmin: 4, masterAdmin: 5});

  /** Local tier from the help repository's viewer flags (UX only; the server callable is the control). */
  function localViewerRole(flags) {
    const on = value => /^(1|true|yes)$/i.test(String(value ?? ""));
    if (on(flags.IsMasterAdmin)) return "master";
    if (on(flags.IsVenueAdmin)) return "clubAdmin";
    if (on(flags.IsServiceMember)) return "regular";
    if (on(flags.IsPatron)) return "patron";
    return global.firebase?.auth?.().currentUser ? "patron" : "anonymous";
  }

  function locallyAllowed(audiences, sourceId, flags) {
    const DC = global.FLOQRDataClassification;
    if (DC?.classifyAudiences) {
      const row = DC.classifyAudiences(audiences, sourceId);
      return !!row && DC.access(row, {role: localViewerRole(flags)}) === "yes";
    }
    // Search doesn't load the classification, and the help repository only arrives with the first ?. The tiers add up.
    const rank = VIEWER_RANK[localViewerRole(flags)] || 0;
    return audiences.some(key => key in AUDIENCE_RANK && rank >= AUDIENCE_RANK[key]);
  }

  /** Server verdict hook (botdee-access.js). Without it, the local classification decides. */
  function serverAllows(sourceId) {
    const gate = global.FLOQRBotDeeAccess;
    if (!gate?.isActive?.()) return true;
    return gate.verdict(sourceId) === "allow";
  }

  function normalizePhrase(value) {
    return String(value || "")
      .toLowerCase()
      .replace(/&amp;/g, "&")
      .replace(/[“”"]/g, "")
      .replace(/\s+/g, " ")
      .trim();
  }

  function phraseScore(query, phrases = []) {
    const q = normalizePhrase(query);
    if (!q) return 0;
    let score = 0;
    phrases.forEach(raw => {
      const phrase = normalizePhrase(raw);
      if (!phrase) return;
      if (q === phrase) score += 5;
      else if (q.includes(phrase)) score += 3;
      else if (phrase.includes(q) && q.length >= 4) score += 2;
      else {
        const qWords = q.split(/[^a-z0-9+]+/).filter(w => w.length > 2);
        const pWords = phrase.split(/[^a-z0-9+]+/).filter(w => w.length > 2);
        const hits = pWords.filter(w => qWords.includes(w)).length;
        if (hits >= 2) score += hits;
        else if (hits === 1 && pWords.length === 1) score += 1.5;
      }
    });
    return score;
  }

  function collectPopoutIntents() {
    const fromRepo = typeof global.FLOQRHelpRepository?.toSearchIntents === "function"
      ? global.FLOQRHelpRepository.toSearchIntents()
      : [];
    const doc = global.document;
    if (doc && typeof global.FLOQRHelpRepository?.registerDomHelpPopouts === "function") {
      try { global.FLOQRHelpRepository.registerDomHelpPopouts(doc); } catch (error) {}
    }
    const refreshed = typeof global.FLOQRHelpRepository?.toSearchIntents === "function"
      ? global.FLOQRHelpRepository.toSearchIntents()
      : fromRepo;
    return refreshed;
  }

  /** Product results for a Features & Services feature follow the same link rule as menus and tabs. */
  function featureLinkShown(intent) {
    const fs = global.FLOQRFeatureServices;
    if (!intent.featureKey || !fs?.linkState) return true;
    return fs.linkState(intent.featureKey).show;
  }

  function allIntents() {
    const seen = new Set();
    const merged = [];
    const flags = viewerFlags();
    // Help repository first (includes every "?" popout verbiage), then curated product/help intents.
    // Translated copies keep the source entry id, so they inherit its classification.
    const fromRepo = collectPopoutIntents().map(intent => ({...intent, sourceId: `help:${intent.id}`}));
    const curated = INTENTS.map(intent => ({...intent, sourceId: `intent:${intent.id}`, audiences: INTENT_AUDIENCES[intent.id] || []}));
    [...fromRepo, ...curated].forEach(intent => {
      const audiences = Array.isArray(intent.audiences) ? intent.audiences : [];
      if (!audiences.length) return;
      if (!featureLinkShown(intent)) return;
      if (!locallyAllowed(audiences, intent.sourceId, flags)) return;
      const key = intent.id || intent.label;
      if (seen.has(key)) {
        const existing = merged.find(row => (row.id || row.label) === key);
        if (existing) {
          existing.patterns = [...(existing.patterns || []), ...(intent.patterns || [])];
          if (!(existing.steps || []).length && (intent.steps || []).length) {
            existing.steps = intent.steps;
            existing.stepsFrom = intent.sourceId;
          }
          existing.searchPhrases = Array.from(new Set([...(existing.searchPhrases || []), ...(intent.searchPhrases || [])]));
        }
        return;
      }
      seen.add(key);
      merged.push({...intent, patterns: [...(intent.patterns || [])], audiences});
    });
    return merged;
  }

  function looksLikeHelpQuery(q) {
    return /help|how\s+do\s+i|i\s+want\s+to\s+be|become|request\s+access|service\s*member|role|admin|promot|dj|waitress|bartender|schedul|onboard|link\s+to|profile|settings|user\s*guide|multi[\s-]?delete|publish\s*schedule/.test(q);
  }

  function venueSearchIntent(raw, q) {
    const VQ = global.FLOQRVenueQuery;
    if (!VQ || looksLikeHelpQuery(q)) return null;
    const parsed = VQ.parse(raw, {entry: "category"});
    if (!VQ.isVenueQuery(parsed)) return null;
    const t = (key, vars, fallback) => {
      try {
        const out = global.FLOQRI18n?.t?.(key, vars || {});
        if (out && out !== key) return out;
      } catch (_) {}
      return fallback;
    };
    const typeLabel = VQ.typeLabel(parsed.type, key => t(key, {}, key));
    const details = [...parsed.genres];
    if (parsed.place) details.push(t("cat.botdeeIn", {place: parsed.place.label}, `in ${parsed.place.label}`));
    return {
      id: "venue-search",
      sourceId: "intent:venue-search",
      audiences: INTENT_AUDIENCES["venue-search"],
      kind: "product",
      label: t("cat.botdeeSearching", {type: typeLabel}, `Searching ${typeLabel}`),
      blurb: details.length ? details.join(" · ") : String(raw).trim(),
      href: pageUrl("./", {start: "search", q: String(raw).trim()}),
      patterns: []
    };
  }

  function matchIntents(raw) {
    const q = normalizePhrase(raw);
    if (!q) return [];
    const venue = venueSearchIntent(raw, q);
    if (venue) {
      const rest = matchIntentsByScore(q).filter(intent => intent.id !== "clubs" && intent.kind !== "help");
      const flags = viewerFlags();
      const head = locallyAllowed(venue.audiences, venue.sourceId, flags) ? [venue] : [];
      return enforceServerVerdicts([...head, ...rest.slice(0, 2)]);
    }
    return enforceServerVerdicts(matchIntentsByScore(q));
  }

  /** Shows only results the server cleared; asks it about the rest (the page re-runs the search when verdicts land). */
  function enforceServerVerdicts(list) {
    const gate = global.FLOQRBotDeeAccess;
    if (!gate?.isActive?.()) return list;
    const unknown = list.map(intent => intent.sourceId).filter(id => id && gate.verdict(id) === undefined);
    if (unknown.length) gate.request(unknown);
    return list.filter(intent => intent.sourceId && serverAllows(intent.sourceId));
  }

  function matchIntentsByScore(q) {
    const helpBias = looksLikeHelpQuery(q) ? 1.5 : 1;
    const scored = allIntents().map(intent => {
      let score = 0;
      (intent.patterns || []).forEach(re => { if (re.test(q)) score += intent.kind === "help" ? helpBias : 1; });
      const labelKey = normalizePhrase(intent.label).replace(/^trade by /, "");
      if (labelKey && q.includes(labelKey)) score += 2.5;
      score += phraseScore(q, intent.searchPhrases || []);
      if (intent.source === "help-popout" && score > 0) score += 0.75;
      if (intent.kind === "help" && /i\s+want\s+to\s+be\s+able/.test(q) && score > 0) score += 1;
      return {intent, score};
    }).filter(row => row.score > 0);
    scored.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (a.intent.kind === "help" && b.intent.kind !== "help") return -1;
      if (b.intent.kind === "help" && a.intent.kind !== "help") return 1;
      return 0;
    });
    return scored.map(row => row.intent);
  }

  /** Flags for this viewer. The help repository loads on the first ?, so the signed-in profile stands in until then. */
  function viewerFlags() {
    const flags = global.FLOQRHelpRepository?.getViewerAccessFlags?.();
    if (flags && Object.values(flags).some(Boolean)) return flags;
    return profileFlags;
  }

  async function syncHelpAudienceFromAuth() {
    const repo = global.FLOQRHelpRepository;
    if (!repo?.resolveViewerAudience || !global.firebase?.auth) return "patron";
    const auth = firebase.auth();
    const user = auth.currentUser;
    let userDoc = null;
    if (user && firebase.firestore) {
      try {
        const snap = await firebase.firestore().collection("users").doc(user.uid).get();
        userDoc = snap.exists ? (snap.data() || {}) : null;
      } catch (_) {}
    }
    return repo.resolveViewerAudience({authUser: user, userDoc});
  }

  function bindHelpAudienceAuth() {
    if (!global.firebase?.auth) return;
    const auth = firebase.auth();
    auth.onAuthStateChanged(() => { syncHelpAudienceFromAuth().catch(() => {}); });
    syncHelpAudienceFromAuth().catch(() => {});
  }

  function esc(value) {
    return String(value || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function tr(key, fallback) {
    try {
      const out = global.FLOQRI18n?.t?.(key);
      if (out && out !== key) return out;
    } catch (_) {}
    return fallback;
  }

  /* s3.4.023: card text in the UI language. Matching still runs on the English source text and
     each entry's search phrases; only what the card shows is translated. Curated intents use
     intent.<id>.label / .blurb / .stepN, help-repository steps use help.<id>.stepN, and link
     labels share helpLink.<slug> keys. English stays as the fallback before the packs load. */
  function linkKey(label) {
    const words = String(label || "").replace(/[^A-Za-z0-9]+/g, " ").trim().split(/\s+/).filter(Boolean);
    return `helpLink.${words.map((w, i) => (i ? w[0].toUpperCase() + w.slice(1).toLowerCase() : w.toLowerCase())).join("") || "link"}`;
  }

  function localizedCard(intent) {
    const id = String(intent.id || "");
    const curated = String(intent.sourceId || "").startsWith("intent:");
    const stepsFrom = String(intent.stepsFrom || intent.sourceId || "");
    const stepBase = stepsFrom.startsWith("intent:") ? `intent.${id}` : `help.${id}`;
    return {
      ...intent,
      label: curated ? tr(`intent.${id}.label`, intent.label) : intent.label,
      blurb: curated ? tr(`intent.${id}.blurb`, intent.blurb) : intent.blurb,
      steps: (intent.steps || []).map((step, i) => tr(`${stepBase}.step${i + 1}`, step)),
      links: (intent.links || []).map(link => ({...link, label: tr(linkKey(link.label), link.label)}))
    };
  }

  function renderHelpCard(raw) {
    const intent = localizedCard(raw);
    const steps = (intent.steps || []).map(step => `<li>${esc(step)}</li>`).join("");
    const links = (intent.links || []).map(link =>
      `<a class="intent-help-link" href="${esc(link.href)}">${esc(link.label)}</a>`
    ).join("");
    return `
      <article class="card intent-result-card intent-help-card" data-intent="${esc(intent.id)}" data-kind="help">
        <p class="eyebrow">${esc(tr("botdee.wantTo", "I want to be able to…"))}</p>
        <strong>${esc(intent.label)}</strong>
        <span>${esc(intent.blurb)}</span>
        ${steps ? `<ol class="intent-help-steps">${steps}</ol>` : ""}
        <div class="botdee-help-links intent-help-link-row">${links}</div>
      </article>`;
  }

  function renderProductCard(raw) {
    const intent = localizedCard(raw);
    const fs = global.FLOQRFeatureServices;
    const beta = !!(intent.featureKey && fs?.linkState?.(intent.featureKey).beta);
    const pill = beta ? ` <span class="feature-beta-pill">${esc(tr("cat.betaPill", "Beta"))}</span>` : "";
    return `
      <a class="card intent-result-card" href="${esc(intent.href)}" data-intent="${esc(intent.id)}" data-kind="product">
        <strong>${esc(intent.label)}${pill}</strong>
        <span>${esc(intent.blurb)}</span>
      </a>`;
  }

  function renderResults(container, intents, query) {
    if (!container) return;
    if (!String(query || "").trim()) {
      container.innerHTML = "";
      return;
    }
    if (!intents.length && global.FLOQRBotDeeAccess?.hasPending?.()) {
      container.innerHTML = `<div class="card intent-result-empty" role="status"><p class="sub small">${esc(tr("botdee.checkingAccess", "Checking what your account can see…"))}</p></div>`;
      return;
    }
    if (!intents.length) {
      container.innerHTML = `<div class="card intent-result-empty"><strong>${esc(tr("botdee.noMatch", "No clear match yet"))}</strong><p class="sub small">${esc(tr("botdee.noMatchHint", "Try a product (Mingl, RydR, BartR, ShoutOut), a goal like “I want to be a Club Admin,” or a phrase like “Onboarding”."))}</p><div class="botdee-help-links"><a href="${pageUrl("./role-request.html", {from: "botdee"})}">${esc(tr("botdee.onboardingLink", "Onboarding / role access"))}</a><a href="${esc(pageUrl("./", {start: "search"}))}">${esc(tr("botdee.classicSearch", "Open classic Search"))}</a></div></div>`;
      return;
    }
    container.innerHTML = intents.map(intent =>
      intent.kind === "help" ? renderHelpCard(intent) : renderProductCard(intent)
    ).join("");
  }

  function goPrimary(intents) {
    const top = intents[0];
    if (!top) return;
    if (top.kind === "help") {
      const first = (top.links || [])[0];
      if (first?.href) {
        global.location.href = first.href;
        return;
      }
    }
    if (top.action === "template" && typeof global.startTemplateShoutout === "function") {
      global.startTemplateShoutout(top.templateId);
      return;
    }
    if (top.action === "shoutout" && typeof global.showShoutoutLanding === "function") {
      global.showShoutoutLanding();
      return;
    }
    if (top.href) global.location.href = top.href;
  }

  function syncPatronCard(user, profile = {}) {
    const on = value => (/^(1|true|yes)$/i.test(String(value ?? "")) ? 1 : 0);
    profileFlags = user
      ? {IsPatron: 1, IsServiceMember: on(profile.IsServiceMember), IsVenueAdmin: 0, IsMasterAdmin: 0}
      : {...NO_FLAGS};
    const nameEl = document.getElementById("intentPatronName");
    const emailEl = document.getElementById("intentPatronEmail");
    if (!nameEl || !emailEl) return;
    if (!user) {
      nameEl.textContent = "Guest";
      emailEl.textContent = "Sign in from Welcome to unlock full status links";
      return;
    }
    nameEl.textContent = profile.displayName || user.displayName || user.email || "Patron";
    emailEl.textContent = user.email || "Signed in";
  }

  function bindIntentSearch(opts = {}) {
    bindHelpAudienceAuth();
    const input = document.getElementById("intentSearchInput");
    const results = document.getElementById("intentSearchResults");
    if (!input) return;

    const run = () => {
      const matches = matchIntents(input.value);
      renderResults(results, matches, input.value);
      return matches;
    };

    input.addEventListener("input", run);
    input.addEventListener("keydown", event => {
      if (event.key === "Enter") {
        event.preventDefault();
        const matches = run();
        if (matches.length === 1 || (matches.length && !event.shiftKey)) goPrimary(matches);
      }
    });

    results?.addEventListener("click", event => {
      const card = event.target.closest("[data-intent]");
      if (!card) return;
      if (card.dataset.kind === "help") return;
      const templateIntent = PRODUCT_INTENTS.find(intent => intent.id === card.dataset.intent && intent.action === "template");
      if (templateIntent && typeof global.startTemplateShoutout === "function") {
        event.preventDefault();
        global.startTemplateShoutout(templateIntent.templateId);
        return;
      }
      if (card.dataset.intent === "shoutout" && typeof opts.onShoutout === "function") {
        event.preventDefault();
        opts.onShoutout();
      }
      if (card.dataset.intent === "mingl" && typeof opts.onMingl === "function") {
        event.preventDefault();
        opts.onMingl();
      }
    });
  }

  global.FLOQRIntentSearch = {
    matchIntents,
    bindIntentSearch,
    syncPatronCard,
    collectPopoutIntents,
    syncHelpAudienceFromAuth,
    bindHelpAudienceAuth,
    INTENTS,
    HELP_INTENTS,
    PRODUCT_INTENTS,
    INTENT_AUDIENCES,
    linkKey,
    localizedCard,
    helpRepository: () => global.FLOQRHelpRepository || null
  };
})(window);

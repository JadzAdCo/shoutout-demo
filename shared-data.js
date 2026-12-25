/*
  shared-data.js v29.09.0
  Truth source for demo categories, templates, club locations, and demo events.
  New model: club/location records are unique. A brand can have many locations.
*/
window.SHOUTOUT_MASTER_ADMIN_EMAILS = [
  "bans.don@gmail.com",
  "don.b@jadzholdings.com"
];

/* Super Admin = primary Master Admin; exempt from global patron feature disables and offboard/disable via entity tools. */
window.SHOUTOUT_SUPER_ADMIN_EMAILS = [
  "bans.don@gmail.com"
];

/*
  v25 Master Admin Security Policy
  Master admin must be explicitly listed, use an approved FLOQR email domain,
  use a verified email identity, and sign in through Google or Microsoft.
  MFA must be enforced at Microsoft Entra ID / Google Workspace.
*/
window.SHOUTOUT_MASTER_ADMIN_ALLOWED_DOMAINS = [
  "jadzadco.com",
  "jadzholdings.com"
];

window.SHOUTOUT_MASTER_ADMIN_ALLOWED_PROVIDERS = [
  "google.com",
  "microsoft.com"
];

window.SHOUTOUT_MASTER_ADMIN_REQUIRE_VERIFIED_EMAIL = true;
window.SHOUTOUT_MASTER_ADMIN_REQUIRE_MFA_NOTICE = true;

window.FLOQR_AI_ENABLED = true;
window.FLOQR_AI_PROVIDER = "firebase-ai-logic";
window.FLOQR_AI_FALLBACK_MODE = "local-contextual-search";
window.FLOQR_AI_STUDIO_ENABLED = true;
window.FLOQR_AI_ASSISTANT_ENABLED = true;
window.FLOQR_AI_TEMPLATE_HELP_ENABLED = true;
window.FLOQR_AI_FUNCTIONS_REGION = "us-central1";
window.FLOQR_AI_GEMINI_MEDIA_FUNCTION = "aiEnhanceShoutOutMedia";
window.FLOQR_AI_GEMINI_MEDIA_MODEL = "gemini-3.1-flash-image";
window.FLOQR_AI_LOCATION_RANK_FUNCTION = "aiRankLocations";
window.FLOQR_AI_SHOUTOUT_SUGGEST_FUNCTION = "aiSuggestShoutOut";
window.FLOQR_AI_GRAMMAR_FUNCTION = "aiSuggestGrammarCorrection";
window.FLOQR_AI_PLACE_SUGGEST_FUNCTION = "aiSuggestPlaceNames";
window.FLOQR_OBSOLETE_LOCATION_IDS = ["heist-houston-tx", "heist-houston", "heist-houston-texas", "temp-democlub-2"];

window.SHOUTOUT_ADMIN_EMAILS = [
  "bans.don@gmail.com",
  "don.b@jadzholdings.com"
];

window.SHOUTOUT_TEMPLATES = {
  neon: { id: "neon", name: "Neon ShoutOut", scope: "Shared", className: "neon", category: "Nightclub", mediaMode: "No image/video", supportsMedia: false, Is96x48: 1, Is64x48: 1, Is64x32: 1, description:'Bright neon nightclub ShoutOut. Bold three-line text with a FloqR card that stays on every frame.', howitWorks:{'led-96x48':'On 96×48, Neon ShoutOut plays as a text ShoutOut on a three-line board (about 16 characters per line). A FloqR card below always shows PRESENTED BY FloqMedia and, when the patron opts in, alternates every 6 seconds with FROM @handle (display name, Instagram, or Mingl handle).','led-64x48':'On 64×48, Neon ShoutOut plays as a text ShoutOut on a three-line board (about 16 characters per line). A FloqR card below always shows PRESENTED BY FloqMedia and, when the patron opts in, alternates every 6 seconds with FROM @handle.','led-64x32':'On 64×32, Neon ShoutOut plays as a text ShoutOut on a tighter three-line board (about 10 characters per line). A FloqR card below always shows PRESENTED BY FloqMedia and, when the patron opts in, alternates every 6 seconds with FROM @handle.'}, tags:["neon","nightclub","general","live display","party","glow"] },
  birthday: { id: "birthday", name: "Birthday Glow", scope: "Shared", className: "neon", category: "Milestone", mediaMode: "No image/video", supportsMedia: false, Is96x48: 1, Is64x48: 1, Is64x32: 1, description:'Birthday celebration ShoutOut with a glowing neon feel. Centered message plus always-on FloqR card.', howitWorks:{'led-96x48':'On 96×48, Birthday Glow plays as a text ShoutOut on a three-line board (about 16 characters per line). A FloqR card below always shows PRESENTED BY FloqMedia and, when the patron opts in, alternates every 6 seconds with FROM @handle (display name, Instagram, or Mingl handle).','led-64x48':'On 64×48, Birthday Glow plays as a text ShoutOut on a three-line board (about 16 characters per line). A FloqR card below always shows PRESENTED BY FloqMedia and, when the patron opts in, alternates every 6 seconds with FROM @handle.','led-64x32':'On 64×32, Birthday Glow plays as a text ShoutOut on a tighter three-line board (about 10 characters per line). A FloqR card below always shows PRESENTED BY FloqMedia and, when the patron opts in, alternates every 6 seconds with FROM @handle.'}, tags:["birthday","happy birthday","flowers","celebration","cake","party"] },
  vip: { id: "vip", name: "VIP Table", scope: "Shared", className: "gold", category: "VIP", mediaMode: "No image/video", supportsMedia: false, Is96x48: 1, Is64x48: 1, Is64x32: 1, description:'VIP table shout for bottle service and reserved nights. Locked text geometry with FloqR branding below.', howitWorks:{'led-96x48':'On 96×48, VIP Table plays as a text ShoutOut on a three-line board (about 16 characters per line). A FloqR card below always shows PRESENTED BY FloqMedia and, when the patron opts in, alternates every 6 seconds with FROM @handle (display name, Instagram, or Mingl handle).','led-64x48':'On 64×48, VIP Table plays as a text ShoutOut on a three-line board (about 16 characters per line). A FloqR card below always shows PRESENTED BY FloqMedia and, when the patron opts in, alternates every 6 seconds with FROM @handle.','led-64x32':'On 64×32, VIP Table plays as a text ShoutOut on a tighter three-line board (about 10 characters per line). A FloqR card below always shows PRESENTED BY FloqMedia and, when the patron opts in, alternates every 6 seconds with FROM @handle.'}, tags:["vip","table","bottle service","luxury","reservation","premium"] },
  bottle: { id: "bottle", name: "Bottle Service", scope: "Club", className: "fire", category: "VIP", mediaMode: "No image/video", supportsMedia: false, Is96x48: 1, Is64x48: 1, Is64x32: 1, description:'Bottle-service celebration ShoutOut. High-energy text board with a persistent FloqR card.', howitWorks:{'led-96x48':'On 96×48, Bottle Service plays as a text ShoutOut on a three-line board (about 16 characters per line). A FloqR card below always shows PRESENTED BY FloqMedia and, when the patron opts in, alternates every 6 seconds with FROM @handle (display name, Instagram, or Mingl handle).','led-64x48':'On 64×48, Bottle Service plays as a text ShoutOut on a three-line board (about 16 characters per line). A FloqR card below always shows PRESENTED BY FloqMedia and, when the patron opts in, alternates every 6 seconds with FROM @handle.','led-64x32':'On 64×32, Bottle Service plays as a text ShoutOut on a tighter three-line board (about 10 characters per line). A FloqR card below always shows PRESENTED BY FloqMedia and, when the patron opts in, alternates every 6 seconds with FROM @handle.'}, tags:["bottle","champagne","vip","table","celebration"] },
  gold: { id: "gold", name: "Gold Celebration", scope: "Shared", className: "gold", category: "VIP", mediaMode: "No image/video", supportsMedia: false, Is96x48: 1, Is64x48: 1, Is64x32: 1, description:'Premium gold celebration ShoutOut for anniversaries and luxury nights. FloqR card never leaves the board.', howitWorks:{'led-96x48':'On 96×48, Gold Celebration plays as a text ShoutOut on a three-line board (about 16 characters per line). A FloqR card below always shows PRESENTED BY FloqMedia and, when the patron opts in, alternates every 6 seconds with FROM @handle (display name, Instagram, or Mingl handle).','led-64x48':'On 64×48, Gold Celebration plays as a text ShoutOut on a three-line board (about 16 characters per line). A FloqR card below always shows PRESENTED BY FloqMedia and, when the patron opts in, alternates every 6 seconds with FROM @handle.','led-64x32':'On 64×32, Gold Celebration plays as a text ShoutOut on a tighter three-line board (about 10 characters per line). A FloqR card below always shows PRESENTED BY FloqMedia and, when the patron opts in, alternates every 6 seconds with FROM @handle.'}, tags:["gold","luxury","anniversary","celebration","premium"] },
  ice: { id: "ice", name: "Ice Blue", scope: "Club", className: "ice", category: "Seasonal", mediaMode: "No image/video", supportsMedia: false, Is96x48: 1, Is64x48: 1, Is64x32: 1, description:'Cool ice-blue seasonal ShoutOut. Clean three-line message with FloqR card branding underneath.', howitWorks:{'led-96x48':'On 96×48, Ice Blue plays as a text ShoutOut on a three-line board (about 16 characters per line). A FloqR card below always shows PRESENTED BY FloqMedia and, when the patron opts in, alternates every 6 seconds with FROM @handle (display name, Instagram, or Mingl handle).','led-64x48':'On 64×48, Ice Blue plays as a text ShoutOut on a three-line board (about 16 characters per line). A FloqR card below always shows PRESENTED BY FloqMedia and, when the patron opts in, alternates every 6 seconds with FROM @handle.','led-64x32':'On 64×32, Ice Blue plays as a text ShoutOut on a tighter three-line board (about 10 characters per line). A FloqR card below always shows PRESENTED BY FloqMedia and, when the patron opts in, alternates every 6 seconds with FROM @handle.'}, tags:["ice","blue","cool","pool","summer","beach"] },
  fire: { id: "fire", name: "Fire Night", scope: "Club", className: "fire", category: "Nightclub", mediaMode: "No image/video", supportsMedia: false, Is96x48: 1, Is64x48: 1, Is64x32: 1, description:'High-energy fire-night ShoutOut for hot club energy. Bold text plus always-on FloqR card.', howitWorks:{'led-96x48':'On 96×48, Fire Night plays as a text ShoutOut on a three-line board (about 16 characters per line). A FloqR card below always shows PRESENTED BY FloqMedia and, when the patron opts in, alternates every 6 seconds with FROM @handle (display name, Instagram, or Mingl handle).','led-64x48':'On 64×48, Fire Night plays as a text ShoutOut on a three-line board (about 16 characters per line). A FloqR card below always shows PRESENTED BY FloqMedia and, when the patron opts in, alternates every 6 seconds with FROM @handle.','led-64x32':'On 64×32, Fire Night plays as a text ShoutOut on a tighter three-line board (about 10 characters per line). A FloqR card below always shows PRESENTED BY FloqMedia and, when the patron opts in, alternates every 6 seconds with FROM @handle.'}, tags:["fire","hot","tattoo","ink","urban","night"] },
  latin: { id: "latin", name: "Latin Night", scope: "Club", className: "gold", category: "Nightclub", mediaMode: "No image/video", supportsMedia: false, Is96x48: 1, Is64x48: 1, Is64x32: 1, description:'Latin / reggaeton night ShoutOut. Dance-floor energy with a FloqR card that loops PRESENTED BY ↔ FROM @handle.', howitWorks:{'led-96x48':'On 96×48, Latin Night plays as a text ShoutOut on a three-line board (about 16 characters per line). A FloqR card below always shows PRESENTED BY FloqMedia and, when the patron opts in, alternates every 6 seconds with FROM @handle (display name, Instagram, or Mingl handle).','led-64x48':'On 64×48, Latin Night plays as a text ShoutOut on a three-line board (about 16 characters per line). A FloqR card below always shows PRESENTED BY FloqMedia and, when the patron opts in, alternates every 6 seconds with FROM @handle.','led-64x32':'On 64×32, Latin Night plays as a text ShoutOut on a tighter three-line board (about 10 characters per line). A FloqR card below always shows PRESENTED BY FloqMedia and, when the patron opts in, alternates every 6 seconds with FROM @handle.'}, tags:["latin","reggaeton","salsa","bachata","dance"] },
  hiphop: { id: "hiphop", name: "Hip Hop Night", scope: "Club", className: "fire", category: "Nightclub", mediaMode: "No image/video", supportsMedia: false, Is96x48: 1, Is64x48: 1, Is64x32: 1, description:'Hip hop and urban night ShoutOut. Bold three-line board with persistent FloqR branding.', howitWorks:{'led-96x48':'On 96×48, Hip Hop Night plays as a text ShoutOut on a three-line board (about 16 characters per line). A FloqR card below always shows PRESENTED BY FloqMedia and, when the patron opts in, alternates every 6 seconds with FROM @handle (display name, Instagram, or Mingl handle).','led-64x48':'On 64×48, Hip Hop Night plays as a text ShoutOut on a three-line board (about 16 characters per line). A FloqR card below always shows PRESENTED BY FloqMedia and, when the patron opts in, alternates every 6 seconds with FROM @handle.','led-64x32':'On 64×32, Hip Hop Night plays as a text ShoutOut on a tighter three-line board (about 10 characters per line). A FloqR card below always shows PRESENTED BY FloqMedia and, when the patron opts in, alternates every 6 seconds with FROM @handle.'}, tags:["hip hop","hiphop","rap","trap","urban","tattoo"] },
  afrohouse: { id: "afrohouse", name: "Afro House / Amapiano", scope: "Shared", className: "gold", category: "Nightclub", mediaMode: "No image/video", supportsMedia: false, Is96x48: 1, Is64x48: 1, Is64x32: 1, description:'Afro House and Amapiano night ShoutOut. Rhythmic text layout with FloqR card on every frame.', howitWorks:{'led-96x48':'On 96×48, Afro House / Amapiano plays as a text ShoutOut on a three-line board (about 16 characters per line). A FloqR card below always shows PRESENTED BY FloqMedia and, when the patron opts in, alternates every 6 seconds with FROM @handle (display name, Instagram, or Mingl handle).','led-64x48':'On 64×48, Afro House / Amapiano plays as a text ShoutOut on a three-line board (about 16 characters per line). A FloqR card below always shows PRESENTED BY FloqMedia and, when the patron opts in, alternates every 6 seconds with FROM @handle.','led-64x32':'On 64×32, Afro House / Amapiano plays as a text ShoutOut on a tighter three-line board (about 10 characters per line). A FloqR card below always shows PRESENTED BY FloqMedia and, when the patron opts in, alternates every 6 seconds with FROM @handle.'}, tags:["afro house","afrohouse","amapiano","afrobeats","dance"] },
  edm: { id: "edm", name: "EDM / House", scope: "Shared", className: "ice", category: "Nightclub", mediaMode: "No image/video", supportsMedia: false, Is96x48: 1, Is64x48: 1, Is64x32: 1, description:'EDM and house-night ShoutOut. Ice-cool text board with FloqR card branding below.', howitWorks:{'led-96x48':'On 96×48, EDM / House plays as a text ShoutOut on a three-line board (about 16 characters per line). A FloqR card below always shows PRESENTED BY FloqMedia and, when the patron opts in, alternates every 6 seconds with FROM @handle (display name, Instagram, or Mingl handle).','led-64x48':'On 64×48, EDM / House plays as a text ShoutOut on a three-line board (about 16 characters per line). A FloqR card below always shows PRESENTED BY FloqMedia and, when the patron opts in, alternates every 6 seconds with FROM @handle.','led-64x32':'On 64×32, EDM / House plays as a text ShoutOut on a tighter three-line board (about 10 characters per line). A FloqR card below always shows PRESENTED BY FloqMedia and, when the patron opts in, alternates every 6 seconds with FROM @handle.'}, tags:["edm","house","deep house","tech house","dance"] }
};

window.SHOUTOUT_CLUB_LOCATIONS = {
  "zebbies-garden-washington-dc": {
    brandName:"Zebbies Garden", locationName:"Zebbies Garden DC", type:"club",
    country:"United States", regionType:"District", region:"District of Columbia", city:"Washington",
    streetAddress:"1223 Connecticut Avenue NW", postalCode:"20036",
    locationLabel:"Washington, District of Columbia",
    brand:"ZEBBIES GARDEN DC x FLOQR",
    defaultMain:"USE ShoutOut @ ZEBBIES DC", defaultSub:"",
    genres:["Hip Hop","Afro Beats","EDM","International"], artists:["DJ Nova"],
    activityStatus:"Active demo location",
    activityDates:["Monday Hip Hop","Wednesday EDM","Friday Afro Beats","Saturday International"],
    templates:["birthday","vip","bottle","neon","zebbiesFootballTeamIntro","soccerJersey","christine"],
    soccerJerseyTeamIds:["soccerCameroon","soccerRussia","soccerUkraine"],
    displayScreenFormatIds:["led-96x48","led-64x48","led-64x32"],
    VenueSupports96x48:1, VenueSupports64x48:1, VenueSupports64x32:1,
    primaryDisplayScreenFormatId:"led-96x48",
    active:true
  },
  "heist-washington-dc": {
    brandName:"Heist", locationName:"Heist Washington DC", type:"club", brandSlideLabel:"Washington DC",
    categories:["Clubs","Lounge","Nightlife","Events","ShoutOut"],
    country:"United States", regionType:"District", region:"District of Columbia", city:"Washington",
    streetAddress:"1802 Jefferson Pl. NW", postalCode:"20036",
    locationLabel:"Washington, District of Columbia, United States",
    telephone:"+12025190477",
    officialWebsite:"https://www.heistdc.com/",
    logoUrl:"https://images.getbento.com/accounts/c91f13a9c8b9b7e67e9a92798b49e3c3/media/images/81154Logo_Heist.png",
    socialMediaHandles:{instagram:"@heistdc"},
    brand:"HEIST DC x FLOQR",
    defaultMain:"", defaultSub:"",
    tagline:"#1 Lounge in America — Dupont Circle nightlife",
    description:"Subterranean nightclub and lounge in DuPont Circle with hand-selected DJs and VIP-level service.",
    genres:["Hip Hop","Afro Beats","House","R&B"], artists:["Hand-selected DJs"],
    amenities:["VIP service","Bottle service","Private events"],
    hours:"Thu 10 PM–2 AM; Fri–Sat 10 PM–3 AM; Sun–Wed closed",
    reservationsUrl:"https://www.sevenrooms.com/events/heistdc",
    activityStatus:"Active Dupont Circle nightclub / lounge",
    activityDates:["Thursday late night","Friday HEIST","Saturday HEIST"],
    templates:["heistVaultNight","heistPoliceCar","heistInterrogation","heistVaultDollars","soccerJersey","zebbiesFootballTeamIntro"],
    soccerJerseyTeamIds:["soccerCameroon","soccerRussia","soccerUkraine"],
    restrictTemplatesToLocationSet:true,
    displayScreenFormatIds:["led-96x48","led-64x32"],
    primaryDisplayScreenFormatId:"led-96x48",
    secondaryDisplayScreenFormatId:"led-64x32",
    displayType:"led-96x48",
    screenFormatId:"led-96x48",
    VenueSupports96x48:1, VenueSupports64x48:0, VenueSupports64x32:1,
    ledPanel:{width:96,height:48,widthCm:96,heightCm:48,pixelWidth:624,pixelHeight:312,formatId:"led-96x48",label:"96 x 48 cm"},
    displayFooterBrand:"FLOQR ShoutOut",
    active:true
  },
  "gaia-supperclub-washington-dc": {
    brandName:"GAIA Supperclub", locationName:"GAIA Supperclub", type:"club",
    categories:["Restaurant","Supperclub","Lounge","Nightlife","Events","ShoutOut"],
    aliasNames:["Gaiai DC","Gaia DC"],
    country:"United States", regionType:"District", region:"District of Columbia", city:"Washington",
    streetAddress:"1025 Vermont Ave NW", postalCode:"20005",
    locationLabel:"Washington, District of Columbia, United States",
    officialWebsite:"https://www.gaiasupperclub.com/",
    brand:"GAIA SUPPERCLUB DC x FLOQR",
    defaultMain:"USE ShoutOut @ GAIA", defaultSub:"Downtown DC",
    tagline:"Dine in elegance, dance in allure",
    description:"Latin-Mediterranean immersive supperclub — fine dining, craft cocktails, Ambrosia brunch, and nightlife.",
    genres:["Latin","House","International"], artists:["Curated DJs / performers"],
    amenities:["Private events","Brunch party","Dinner","Cocktails"],
    hours:"Mon private events; Tue–Thu 5 PM–1 AM; Fri–Sat 5 PM–2 AM; Sun 12 PM–1 AM",
    activityStatus:"Active downtown supperclub",
    activityDates:["Ambrosia Sunday brunch","Weeknight dinner/lounge","Weekend late night"],
    templates:["latin","vip","gold","neon","birthday"], active:true
  },
  "onyx-rooftop-washington-dc": {
    brandName:"Onyx Rooftop Lounge", locationName:"Onyx Rooftop Lounge", type:"club",
    categories:["Rooftop","Lounge","Nightlife","Clubs","Events","ShoutOut"],
    country:"United States", regionType:"District", region:"District of Columbia", city:"Washington",
    streetAddress:"1815 M Street NW", postalCode:"20036",
    locationLabel:"Washington, District of Columbia, United States",
    officialWebsite:"https://onyxrooftopdc.com/",
    brand:"ONYX ROOFTOP DC x FLOQR",
    defaultMain:"USE ShoutOut @ ONYX", defaultSub:"Dupont After Dark",
    tagline:"DC's premier rooftop nightlife experience",
    description:"Luxury Dupont rooftop lounge with retractable glass roof, VIP bottle service, and Hip-Hop / Afrobeats / Latin / Top 40 programming.",
    genres:["Hip Hop","Afrobeats","Latin","Top 40","Bollywood","Khaleeji"], artists:["Resident DJs"],
    amenities:["Retractable glass roof","VIP tables","Bottle service","Hookah","21+"],
    hours:"Fri–Sat 10 PM–3 AM; Sun 5 PM–11 PM",
    agePolicy:"21+",
    dressCode:"Upscale",
    activityStatus:"Active Dupont rooftop lounge",
    activityDates:["Feel Good Fridays","Dupont After Dark Saturdays","Love Sunday Day Party"],
    templates:["hiphop","afrohouse","latin","vip","bottle","neon"], active:true
  },
  "vera-cocina-washington-dc": {
    brandName:"Vera Cocina & Bar", locationName:"Vera Cocina & Bar", type:"club",
    categories:["Restaurant","Bar","Nightlife","Clubs","Events","ShoutOut"],
    aliasNames:["Vera DC","Sala Sonidos"],
    country:"United States", regionType:"District", region:"District of Columbia", city:"Washington",
    streetAddress:"2002 Fenwick St NE", postalCode:"20002",
    locationLabel:"Washington, District of Columbia, United States",
    officialWebsite:"https://veradc.com/",
    email:"info@veradc.com",
    socialMediaHandles:{instagram:"@veraivycity", facebook:"https://www.facebook.com/veraivycity"},
    brand:"VERA DC x FLOQR",
    defaultMain:"USE ShoutOut @ VERA", defaultSub:"Ivy City",
    tagline:"Lebanese-Mexican fusion by day, Sala Sonidos by night",
    description:"Halal Lebanese-Mexican restaurant in Ivy City; Fri/Sat late night becomes Sala Sonidos. Brunch Hafla weekends.",
    genres:["Afro House","Techno","Arabic","Latin"], artists:["Resident and guest DJs"],
    amenities:["Valet Fri–Sat","Bottle service","Private events","Brunch Hafla"],
    hours:"Thu 6–10 PM; Fri–Sat 6 PM–2 AM (Sala Sonidos 11:30 PM); Sat–Sun brunch 12–3 PM; Mon–Wed closed",
    activityStatus:"Active Ivy City restaurant / late-night club",
    activityDates:["Brunch Hafla Sat–Sun","Sala Sonidos Fri–Sat"],
    templates:["afrohouse","latin","edm","vip","bottle","gold"], active:true
  },
  "sax-washington-dc": {
    brandName:"SAX", locationName:"SAX Dinner Theater and Lounge", type:"club",
    categories:["Dinner Theater","Lounge","Nightlife","Events","ShoutOut"],
    country:"United States", regionType:"District", region:"District of Columbia", city:"Washington",
    streetAddress:"734 11th St NW", postalCode:"20001",
    locationLabel:"Washington, District of Columbia, United States",
    telephone:"+12027370101",
    email:"SaxEvents@thelostgroupdc.com",
    officialWebsite:"https://www.saxwdc.com/",
    socialMediaHandles:{instagram:"@saxdc", facebook:"https://www.facebook.com/SAXWDC/", x:"@SAXwdc"},
    brand:"SAX DC x FLOQR",
    defaultMain:"USE ShoutOut @ SAX", defaultSub:"Downtown DC",
    tagline:"Opulence, service, and great entertainment",
    description:"Dinner theater and lounge with live entertainment; late-night DJ lounge and bottle service.",
    genres:["Lounge","Hip Hop","R&B","Live entertainment"], artists:["Live performers","DJs"],
    amenities:["Dinner theater","Live performers","Bottle service","Private buyouts"],
    hours:"Wed & Fri 11 PM–3 AM; Sat 9 PM–3 AM; Sun SIR matinee (check schedule)",
    activityStatus:"Active dinner theater / late-night lounge",
    activityDates:["Wednesday late night","Friday late night","Saturday late night"],
    templates:["vip","gold","bottle","neon","birthday"], active:true
  },
  "decades-washington-dc": {
    brandName:"Decades", locationName:"Decades Nightclub", type:"club",
    categories:["Clubs","Retro","Nightlife","Events","ShoutOut"],
    country:"United States", regionType:"District", region:"District of Columbia", city:"Washington",
    streetAddress:"1219 Connecticut Avenue NW", postalCode:"20036",
    locationLabel:"Washington, District of Columbia, United States",
    telephone:"+12026507326",
    phoneDisplay:"(202) 650-7326",
    officialWebsite:"https://decadesdc.com/",
    eventsUrl:"https://decadesdc.com/weekly-events/",
    logoUrl:"https://decadesdc.com/wp-content/uploads/2024/02/Logo-p-500x97-1-1.png",
    mainMediaUrl:"https://i0.wp.com/decadesdc.com/wp-content/uploads/2024/02/722A8852.jpg?ssl=1",
    mainMediaType:"image",
    coverImageUrl:"https://i0.wp.com/decadesdc.com/wp-content/uploads/2024/02/722A8852.jpg?ssl=1",
    brand:"DECADES DC x FLOQR",
    defaultMain:"USE ShoutOut @ DECADES", defaultSub:"Connecticut Ave",
    tagline:"DC's only multi-level retro nightclub",
    description:"Located in the heart of Dupont Circle / Connecticut Ave, Decades is a 15,000 sq ft retro-themed nightclub with 6 floors, 8 bars, and 5 DJs — plus a retractable rooftop, VIP passes, bottle service, and weekly themed nights (Summer Beach Club, Fridays, Saturdays, Sueño Sundays).",
    genres:["Hip Hop","Top 40","Throwbacks","EDM","House","Reggaeton","Techno","International"], artists:["5 DJs","Guest DJs"],
    amenities:["6 floors","8 bars","5 DJs","Retractable rooftop","VIP passes","Bottle service","Private events","Birthday experiences"],
    hours:"Event-driven (typically Thu–Sun late night; confirm each event)",
    activityStatus:"Active multi-level retro nightclub — weekly Beach Club / Fridays / Saturdays / Sueño Sundays",
    activityDates:["Thu Summer Beach Club (18+)","Fri Fridays at Decades (21+)","Sat Saturdays at Decades (21+)","Sun Sueño Sundays rooftop"],
    templates:["hiphop","edm","vip","bottle","neon","birthday"],
    onboardingSource:"website-extract-decadesdc.com",
    featureGates:{shoutOut:true, floqCast:true, vipReservations:true},
    active:true
  },
  "mayflower-washington-dc": {
    brandName:"The Mayflower", locationName:"The Mayflower DC", type:"club",
    categories:["Clubs","Lounge","Restaurant","Nightlife","Events","Private Events","ShoutOut"],
    aliasNames:["Mayflower Club DC","The Mayflower Club","Zebbie's Garden"],
    country:"United States", regionType:"District", region:"District of Columbia", city:"Washington",
    streetAddress:"1223 Connecticut Avenue NW", postalCode:"20036",
    locationLabel:"Washington, District of Columbia, United States",
    telephone:"+12022711171",
    phoneDisplay:"(202) 271-1171",
    email:"info@mayflowerclubdc.com",
    eventsEmail:"events@mayflowerclubdc.com",
    officialWebsite:"https://www.themayflowerdc.com/",
    eventsUrl:"https://www.themayflowerdc.com/weekly-events",
    reservationsUrl:"https://www.themayflowerdc.com/reservations",
    logoUrl:"https://cdn.prod.website-files.com/6099dfe7b24896a8568af325/6099e2367e59b6b7dd31c8f4_Mayflower_Icon.png",
    mainMediaUrl:"https://cdn.prod.website-files.com/6099dfe7b24896a8568af325/6776ceb045575851c01b68b2_websitecover.jpg",
    mainMediaType:"image",
    coverImageUrl:"https://cdn.prod.website-files.com/6099dfe7b24896a8568af325/6776ceb045575851c01b68b2_websitecover.jpg",
    brand:"MAYFLOWER DC x FLOQR",
    defaultMain:"USE ShoutOut @ MAYFLOWER", defaultSub:"Connecticut Ave",
    tagline:"DC's newest multi-level lounge, garden & event space",
    description:"Historic Connecticut Ave speakeasy legacy (est. 1933) reborn as The Mayflower Club — multi-level lounge, dinner service, bottle service, and Zebbie's Garden nightlife. Private events for groups from 10 to 800; catering available on request.",
    genres:["Lounge","Hip Hop","Open Format","House","Top 40"], artists:["Curated DJs"],
    amenities:["Multi-level lounge","Dinner service","Bottle service","Private events (10–800)","Zebbie's Garden","VIP / reservations"],
    hours:"Mayflower: Fri–Sat 6:00 PM–11:45 PM dinner / bar to 3:00 AM. Zebbie's Garden: Thu 10:00 PM–2:00 AM; Fri–Sat 10:00 PM–3:00 AM; Mon–Wed closed",
    activityStatus:"Active multi-level lounge / garden / event space on Connecticut Ave",
    activityDates:["Friday dinner + late bar","Saturday dinner + late bar","Thursday Zebbie's Garden","Friday–Saturday Zebbie's Garden","Private events"],
    templates:["vip","bottle","gold","neon","hiphop","birthday"],
    onboardingSource:"website-extract-themayflowerdc.com",
    active:true
  },
  "rosebar-lounge-washington-dc": {
    brandName:"Rosebar Lounge", locationName:"Rosebar Lounge", type:"club",
    categories:["Clubs","Lounge","Nightlife","Events","ShoutOut"],
    aliasNames:["Rose Bar DC","Rosebar DC"],
    country:"United States", regionType:"District", region:"District of Columbia", city:"Washington",
    streetAddress:"1215 Connecticut Ave NW", postalCode:"20036",
    locationLabel:"Washington, District of Columbia, United States",
    telephone:"+12029555525",
    email:"info@rosebarlounge.com",
    officialWebsite:"https://www.rosebarlounge.com/",
    socialMediaHandles:{instagram:"@rosebardc"},
    brand:"ROSEBAR DC x FLOQR",
    defaultMain:"USE ShoutOut @ ROSEBAR", defaultSub:"Connecticut Ave",
    tagline:"Premier nightclub lounge on Connecticut Ave",
    description:"VIP tables, day parties, bottle service, and celebrity guest appearances.",
    genres:["Hip Hop","Afrobeats","R&B","Top 40"], artists:["Guest DJs / appearances"],
    amenities:["VIP tables","Bottle service","Day party","Private events"],
    hours:"Tue/Thu–Sun nightlife (see rosebarlounge.com/contact); Wed closed",
    activityStatus:"Active Connecticut Ave lounge / nightclub",
    activityDates:["Tuesday VIP","Thursday VIP","Friday VIP","Saturday VIP","Sunday night"],
    templates:["hiphop","afrohouse","vip","bottle","neon","birthday"], active:true
  },
  "kata-washington-dc": {
    brandName:"KATA", locationName:"KATA DC", type:"club",
    categories:["Restaurant","Bar","Lounge","Nightlife","Events","ShoutOut"],
    country:"United States", regionType:"District", region:"District of Columbia", city:"Washington",
    streetAddress:"600 F Street NW", postalCode:"20004",
    locationLabel:"Washington, District of Columbia, United States",
    telephone:"+12028346620",
    officialWebsite:"https://www.kata-dc.com/",
    socialMediaHandles:{instagram:"@kata.experience"},
    brand:"KATA DC x FLOQR",
    defaultMain:"USE ShoutOut @ KATA", defaultSub:"Chinatown",
    tagline:"DC's first Asian Tapas Cocktail experience",
    description:"Asian fusion tapas, sushi, and experiential cocktails in Chinatown / Gallery Place.",
    genres:["Lounge","Hip Hop","International","House"], artists:["Curated entertainment"],
    amenities:["Cocktails","Private events","Sushi / Asian fusion"],
    hours:"Mon–Thu dinner hours; Fri–Sat later close; Sun closed (confirm with venue)",
    activityStatus:"Active Chinatown Asian fusion restaurant / cocktail lounge",
    activityDates:["Weeknight dinner","Weekend late dining/lounge"],
    templates:["vip","gold","neon","birthday","ice"], active:true
  },
  "shoko-barcelona-spain": {
    brandName:"Shôko", locationName:"Shôko Barcelona", type:"club",
    categories:["Restaurant","Bar","Lounge","Nightlife","Clubs","Beach Clubs","Events","ShoutOut"],
    aliasLocationIds:["shoko-barcelona-beach-club-spain"],
    aliasNames:["Shôko Barcelona Beach Club"],
    country:"Spain", regionType:"Region", region:"Catalonia", city:"Barcelona",
    streetAddress:"Passeig Marítim de la Barceloneta, 36",
    postalCode:"08005",
    locationLabel:"Barcelona, Catalonia, Spain",
    telephone:"+34932259200",
    reservationPhone:"+34695875082",
    officialWebsite:"https://shoko.biz/",
    contactEmail:"shoko@shoko.biz",
    brand:"SHÔKO BARCELONA x FLOQR",
    defaultMain:"USE ShoutOut @ SHÔKO", defaultSub:"",
    tagline:"Barcelona seafront dining and award-winning nightlife since 2004.",
    description:"Seafront Barcelona venue blending Mediterranean-Asian dining, terrace/chill-out spaces, and late-night club programming with ticketed headline events.",
    genres:["Hip Hop","House","Reggaeton","R&B","Afrobeats","Latin Urban"], artists:["Resident DJs","J Alvarez","Franglish","GIMS","La Fouine","YOMO"],
    amenities:["VIP tables","Ticketed events","Seafront terrace","Mediterranean-Asian cuisine","Lounge/chill-out areas"],
    hours:"Daily dining and nightlife service; club programming is event-driven and runs late (confirm each event on official calendar).",
    activityStatus:"Active official venue with recurring weekly club nights and headline artist dates.",
    activityDates:[
      "Mon 2026-07-27: FUCKING MONDAY BY SHÔKO MONDAZE",
      "Tue 2026-07-28: PLK",
      "Wed 2026-07-29: POP THAT PARTY",
      "Thu 2026-07-30: J ALVAREZ",
      "Fri 2026-07-31: DEMON TIME",
      "Sat 2026-08-01: PURE SHÔKO",
      "Sun 2026-08-02: LEVEL UP",
      "Tue 2026-08-04: FRANGLISH",
      "Thu 2026-08-06: ALMIGHTY",
      "Tue 2026-08-11: GIMS",
      "Tue 2026-08-18: LA FOUINE",
      "Tue 2026-08-25: KISS KISS BANG BANG",
      "Thu 2026-09-10: YOMO",
      "Wed 2026-12-31: NYE'27 — New Year's Eve 2027"
    ],
    featureGates:{shoutOut:true, guestList:true, vipReservations:true, ticketing:true},
    vipReservationsEnabled:1,
    templates:["latin","hiphop","vip","neon","soccerJersey"],
    soccerJerseyTeamIds:["soccerCameroon","soccerRussia","soccerUkraine"],
    displayScreenFormatIds:["led-96x48","led-64x48","led-64x32"],
    VenueSupports96x48:1, VenueSupports64x48:1, VenueSupports64x32:1,
    primaryDisplayScreenFormatId:"led-96x48",
    secondaryDisplayScreenFormatId:"led-64x48",
    active:true
  },
  "chrystie-cannes-france": {
    brandName:"Chrystie", locationName:"Chrystie Cannes", type:"club",
    country:"France", regionType:"Region", region:"Provence-Alpes-Côte d’Azur", city:"Cannes",
    locationLabel:"Cannes, Provence-Alpes-Côte d’Azur, France",
    brand:"CHRYSTIE CANNES x FLOQR",
    defaultMain:"USE ShoutOut @ CHRYSTIE", defaultSub:"",
    genres:["House","Deep House","EDM","Cabaret"], artists:["Curated performances"],
    activityStatus:"Active seasonal/private club atmosphere",
    activityDates:["Friday 23:30-05:00","Saturday 23:30-05:00","Seasonal summer activity"],
    templates:["gold","vip","neon","birthday"], active:true
  },
  "cococure-london-uk": {
    brandName:"Cococure", locationName:"Cococure London", type:"lounge",
    country:"United Kingdom", regionType:"Region", region:"England", city:"London",
    locationLabel:"London, England, United Kingdom",
    brand:"COCOCURE LONDON x FLOQR",
    defaultMain:"USE ShoutOut @ COCOCURE", defaultSub:"",
    genres:["Afrobeats","Amapiano","R&B","Hip Hop"], artists:["Curated DJs"],
    activityStatus:"Active London nightlife/food concept",
    activityDates:["Afrobeats / Bashment / Amapiano programming","R&B / Hip Hop programming"],
    templates:["afrohouse","hiphop","vip","gold"], active:true
  },
  "hi-ibiza-spain": {
    brandName:"Hï Ibiza", locationName:"Hï Ibiza", type:"club",
    country:"Spain", regionType:"Island", region:"Ibiza", city:"Ibiza",
    locationLabel:"Ibiza, Balearic Islands, Spain",
    brand:"HÏ IBIZA x FLOQR",
    defaultMain:"USE ShoutOut @ HÏ IBIZA", defaultSub:"",
    genres:["Afro House","House","EDM"], artists:["Black Coffee","Francis Mercier"],
    activityStatus:"Active major Ibiza venue",
    activityDates:["Seasonal Ibiza programming","Afro House / House residencies"],
    templates:["afrohouse","edm","vip","gold"], active:true
  },
  "pacha-ibiza-spain": {
    brandName:"Pacha", locationName:"Pacha Ibiza", type:"club",
    country:"Spain", regionType:"Island", region:"Ibiza", city:"Ibiza",
    locationLabel:"Ibiza, Balearic Islands, Spain",
    brand:"PACHA IBIZA x FLOQR",
    defaultMain:"USE ShoutOut @ PACHA IBIZA", defaultSub:"",
    genres:["House","Deep House","EDM"], artists:["International DJs"],
    activityStatus:"Active Ibiza club candidate",
    activityDates:["Seasonal Ibiza programming"],
    templates:["edm","gold","vip","neon"], active:true
  },
  "cavo-paradiso-mykonos-greece": {
    brandName:"Cavo Paradiso", locationName:"Cavo Paradiso Mykonos", type:"club",
    country:"Greece", regionType:"Island", region:"Mykonos", city:"Mykonos",
    locationLabel:"Mykonos, South Aegean, Greece",
    brand:"CAVO PARADISO x FLOQR",
    defaultMain:"USE ShoutOut @ CAVO PARADISO", defaultSub:"",
    genres:["EDM","House","Tech House"], artists:["International DJs"],
    activityStatus:"Active open-air club",
    activityDates:["Seasonal DJ events"],
    templates:["edm","ice","vip","neon"], active:true
  },
  "the-club-milan-italy": {
    brandName:"The Club", locationName:"The Club Milano", type:"club",
    country:"Italy", regionType:"Region", region:"Lombardy", city:"Milan",
    locationLabel:"Milan, Lombardy, Italy",
    brand:"THE CLUB MILANO x FLOQR",
    defaultMain:"USE ShoutOut @ THE CLUB MILANO", defaultSub:"",
    genres:["Hip Hop","House","Commercial"], artists:["Resident DJs"],
    activityStatus:"Seed candidate",
    activityDates:["Weekly club programming"],
    templates:["hiphop","edm","vip","neon"], active:true
  },
  "lima-twist-washington-dc": {
    brandName:"LIMA Twist", locationName:"LIMA Twist", type:"club",
    categories:["Restaurant","Bar","Lounge","Nightlife","Clubs","Events","ShoutOut"],
    country:"United States", regionType:"District", region:"District of Columbia", city:"Washington",
    streetAddress:"1411 K Street NW", postalCode:"20005",
    locationLabel:"Washington, District of Columbia, United States",
    telephone:"+12025067151",
    phoneDisplay:"(202) 506-7151",
    officialWebsite:"https://www.limatwist.com/",
    logoUrl:"https://images.squarespace-cdn.com/content/v1/66031ca5fde1186b2367bc7f/5d815a65-4fc9-4128-a947-f8058a482da0/LIMA+Logo+web.png?format=1500w",
    mainMediaUrl:"https://images.squarespace-cdn.com/content/v1/66031ca5fde1186b2367bc7f/fb22d58b-4396-4697-8eea-da403bc01db8/LIMA-115.png?format=1500w",
    mainMediaType:"image",
    coverImageUrl:"https://images.squarespace-cdn.com/content/v1/66031ca5fde1186b2367bc7f/fb22d58b-4396-4697-8eea-da403bc01db8/LIMA-115.png?format=1500w",
    socialMediaHandles:{instagram:"@limatwistdc", facebook:"https://www.facebook.com/limatwistdc/"},
    brand:"LIMA TWIST DC x FLOQR",
    defaultMain:"USE ShoutOut @ LIMA TWIST", defaultSub:"Downtown DC",
    tagline:"Join us for a meal to remember!",
    description:"Downtown DC South American Fusion restaurant, bar, and lounge. Restaurant by day; by night the twist reveals itself through light, state-of-the-art sound, and house-rooted musical programming — festive nightlife with bottle service and private events.",
    cuisine:"South American Fusion",
    genres:["House","Deep House","EDM","Latin","International"], artists:["Curated DJs"],
    amenities:["Valet Parking","Restaurant","Bar","Lounge","Bottle Service","Private events","OpenTable reservations"],
    dressCode:"Smart upscale — collared shirts, fashion-forward denim OK; no sportswear, hats, or flip-flops",
    hours:"Fri–Sat 7:00 PM–3:00 AM; Sun 7:00 PM–1:00 AM; Mon–Thu closed",
    activityStatus:"Active downtown DC restaurant / bar / lounge with late-night house nightlife",
    activityDates:["Friday late-night lounge / house","Saturday late-night lounge / house","Sunday evening lounge","Private events"],
    templates:["edm","latin","vip","bottle","birthday","neon","gold","soccerJersey"],
    soccerJerseyTeamIds:["soccerCameroon","soccerRussia","soccerUkraine"],
    displayScreenFormatIds:["led-96x48","led-64x48","led-64x32"],
    VenueSupports96x48:1, VenueSupports64x48:1, VenueSupports64x32:1,
    primaryDisplayScreenFormatId:"led-96x48",
    menuUrl:"https://www.limatwist.com/menu",
    reservationsUrl:"https://www.opentable.com/r/lima-twist-washington",
    eventsUrl:"https://www.limatwist.com/private-events",
    onboardingSource:"website-extract-limatwist.com",
    featureGates:{shoutOut:true, floqCast:true, vipReservations:true},
    active:true
  },
  "casamara-rooftop-washington-dc": {
    brandName:"Casamara Rooftop", locationName:"Casamara Rooftop", type:"club",
    categories:["Rooftop","Restaurant","Bar","Lounge","Nightlife","Events","Private Events","ShoutOut"],
    aliasNames:["Casamara DC","Casa Mara DC","Casamara Rooftop DC"],
    country:"United States", regionType:"District", region:"District of Columbia", city:"Washington",
    streetAddress:"1320 18th St. NW", postalCode:"20036",
    locationLabel:"Washington, District of Columbia, United States",
    telephone:"+12024101313",
    email:"rooftop@casamaradc.com",
    officialWebsite:"https://casamaradc.com/rooftop/",
    socialMediaHandles:{instagram:"@casamararooftop", brandInstagram:"@casamaradc"},
    brand:"CASAMARA ROOFTOP DC x FLOQR",
    defaultMain:"USE ShoutOut @ CASAMARA", defaultSub:"18th Street rooftop",
    tagline:"Sun-soaked days, starry Mediterranean nights",
    description:"Mediterranean rooftop escape above downtown DC — relaxed by day, sultry beach-party energy after sunset. Coastal cuisine, cocktails, and rooftop events above 18th Street. Private events up to ~80 seated / ~200 cocktail with retractable awning.",
    cuisine:"Coastal Mediterranean (Spain, France, Italy, Greece)",
    genres:["Lounge","House","Mediterranean","International","Sunset"], artists:["Curated rooftop programming","Sunset Sundays series"],
    amenities:["Rooftop","Resy reservations","Private events","Retractable awning","Mediterranean menu","Sunset Sundays","Guest list / SMS marketing via Sixty DC"],
    hours:"Sun–Mon closed; Tue–Thu 4 PM–11 PM; Fri 4 PM–12 AM; Sat 3 PM–12 AM",
    menuUrl:"https://casamaradc.com/rooftop/menu/",
    reservationsUrl:"https://resy.com/cities/washington-dc/venues/92169",
    eventsUrl:"https://casamaradc.com/rooftop/",
    privateEventsNote:"Rooftop private events — capacity ~80 seated / ~200 cocktail; retractable awning; inquire rooftop@casamaradc.com / (202) 410-1313",
    parentBrand:"Casamara / Sixty DC",
    activityStatus:"Onboarded — Mediterranean rooftop + Sunset Sundays + private events",
    activityDates:["Sunset Sundays (from June 7)","Tue–Thu evenings","Fri late rooftop","Sat afternoon–late","Private events"],
    templates:["vip","gold","neon","latin","birthday","sunset"],
    onboardingSource:"website-extract-casamaradc-rooftop",
    onboardingNotes:"Source https://casamaradc.com/rooftop/ — Resy 92169; SMS opt-in via Sixty DC on venue page; FLOQR guest-list + marketing packs for rooftop events.",
    active:true
  },
  "miami-demo-fl": {
    brandName:"Miami Club Demo", locationName:"Miami Club Demo", type:"club",
    country:"United States", regionType:"State", region:"Florida", city:"Miami",
    locationLabel:"Miami, Florida, United States",
    brand:"MIAMI x FLOQR",
    defaultMain:"USE ShoutOut @ MIAMI", defaultSub:"",
    genres:["Hip Hop","Afro House","EDM"], artists:["Resident DJs"],
    activityStatus:"Demo market", activityDates:["Friday Hip Hop","Saturday Afro House"],
    templates:["afrohouse","hiphop","vip","neon"], active:false
  },
  "atlanta-demo-ga": {
    brandName:"Atlanta Club Demo", locationName:"Atlanta Club Demo", type:"club",
    country:"United States", regionType:"State", region:"Georgia", city:"Atlanta",
    locationLabel:"Atlanta, Georgia, United States",
    brand:"ATLANTA x FLOQR",
    defaultMain:"USE ShoutOut @ ATLANTA", defaultSub:"",
    genres:["Hip Hop","Afro Beats","Amapiano"], artists:["Resident DJs"],
    activityStatus:"Demo market", activityDates:["Friday Hip Hop","Saturday Afro Beats"],
    templates:["hiphop","afrohouse","vip","fire"], active:false
  },
  "nyc-demo-ny": {
    brandName:"NYC Club Demo", locationName:"NYC Club Demo", type:"club",
    country:"United States", regionType:"State", region:"New York", city:"New York",
    locationLabel:"New York, New York, United States",
    brand:"NYC x FLOQR",
    defaultMain:"USE ShoutOut @ NYC", defaultSub:"",
    genres:["Hip Hop","House","Afro House"], artists:["Resident DJs"],
    activityStatus:"Demo market", activityDates:["Wednesday House","Friday Hip Hop"],
    templates:["hiphop","edm","vip","ice"], active:false
  },
  "la-demo-ca": {
    brandName:"LA Club Demo", locationName:"LA Club Demo", type:"club",
    country:"United States", regionType:"State", region:"California", city:"Los Angeles",
    locationLabel:"Los Angeles, California, United States",
    brand:"LA x FLOQR",
    defaultMain:"USE ShoutOut @ LA", defaultSub:"",
    genres:["Hip Hop","EDM","House"], artists:["Resident DJs"],
    activityStatus:"Demo market", activityDates:["Friday Hip Hop","Saturday EDM"],
    templates:["edm","hiphop","vip","gold"], active:false
  },
  "signature-club-washington-dc": {
    brandName:"Signature Club", locationName:"Signature Club DC", type:"lounge",
    categories:["Lounges","Lounge-Club","ShoutOut"],
    country:"United States", regionType:"District", region:"District of Columbia", city:"Washington",
    locationLabel:"Washington, District of Columbia, United States",
    brand:"SIGNATURE CLUB DC x FLOQR",
    defaultMain:"USE ShoutOut @ SIGNATURE CLUB", defaultSub:"",
    genres:["Hip Hop","Afro Beats","R&B","Lounge"], artists:["Resident DJs"],
    activityStatus:"Lounge seed location",
    activityDates:["Friday Lounge Night","Saturday VIP Lounge"],
    templates:["vip","gold","birthday","neon"], active:true
  },
  "josephine-atlanta-ga": {
    brandName:"Josephine", locationName:"Josephine Lounge Club Atlanta", type:"lounge-club",
    categories:["Lounge-Club","Lounges","Clubs","ShoutOut"],
    country:"United States", regionType:"State", region:"Georgia", city:"Atlanta",
    locationLabel:"Atlanta, Georgia, United States",
    brand:"JOSEPHINE ATLANTA x FLOQR",
    defaultMain:"USE ShoutOut @ JOSEPHINE", defaultSub:"",
    genres:["Hip Hop","R&B","Afro Beats","Open Format"], artists:["Resident DJs"],
    activityStatus:"Lounge-club seed location",
    activityDates:["Friday Hip Hop / Open Format","Saturday VIP Lounge Club"],
    templates:["hiphop","vip","gold","birthday"], active:true
  },
  "marquee-new-york-ny": {
    brandName:"Marquee", locationName:"Marquee New York", type:"club",
    categories:["Clubs","Events","ShoutOut"],
    country:"United States", regionType:"State", region:"New York", city:"New York",
    locationLabel:"New York, New York, United States",
    brand:"MARQUEE NEW YORK x FLOQR",
    defaultMain:"USE ShoutOut @ MARQUEE", defaultSub:"",
    genres:["EDM","House","Open Format"], artists:["International DJs"],
    activityStatus:"Active nightlife seed location",
    activityDates:["Friday DJ Night","Saturday EDM / House"],
    templates:["edm","vip","ice","neon"], active:true
  },
  "lavo-new-york-ny": {
    brandName:"LAVO", locationName:"LAVO New York", type:"lounge-club",
    categories:["Lounge-Club","Clubs","Lounges","ShoutOut"],
    country:"United States", regionType:"State", region:"New York", city:"New York",
    locationLabel:"New York, New York, United States",
    brand:"LAVO NEW YORK x FLOQR",
    defaultMain:"USE ShoutOut @ LAVO", defaultSub:"",
    genres:["Hip Hop","Open Format","House"], artists:["Resident DJs"],
    activityStatus:"Active nightlife seed location",
    activityDates:["Friday Open Format","Saturday VIP Night"],
    templates:["vip","hiphop","gold","neon"], active:true
  },
  "nebula-new-york-ny": {
    brandName:"Nebula", locationName:"Nebula New York", type:"club",
    categories:["Clubs","Events","ShoutOut"],
    country:"United States", regionType:"State", region:"New York", city:"New York",
    locationLabel:"New York, New York, United States",
    brand:"NEBULA NEW YORK x FLOQR",
    defaultMain:"USE ShoutOut @ NEBULA", defaultSub:"",
    genres:["EDM","House","Dance"], artists:["International DJs"],
    activityStatus:"Active nightlife seed location",
    activityDates:["Thursday Dance Night","Friday EDM","Saturday House"],
    templates:["edm","ice","vip","neon"], active:true
  },
  "academy-los-angeles-ca": {
    brandName:"Academy LA", locationName:"Academy LA", type:"club",
    categories:["Clubs","Events","ShoutOut"],
    country:"United States", regionType:"State", region:"California", city:"Los Angeles",
    locationLabel:"Los Angeles, California, United States",
    brand:"ACADEMY LA x FLOQR",
    defaultMain:"USE ShoutOut @ ACADEMY LA", defaultSub:"",
    genres:["EDM","House","Tech House"], artists:["International DJs"],
    activityStatus:"Active nightlife seed location",
    activityDates:["Friday EDM","Saturday House"],
    templates:["edm","ice","vip","neon"], active:true
  },
  "exchange-la-ca": {
    brandName:"Exchange LA", locationName:"Exchange LA", type:"club",
    categories:["Clubs","Events","ShoutOut"],
    country:"United States", regionType:"State", region:"California", city:"Los Angeles",
    locationLabel:"Los Angeles, California, United States",
    brand:"EXCHANGE LA x FLOQR",
    defaultMain:"USE ShoutOut @ EXCHANGE LA", defaultSub:"",
    genres:["EDM","House","Dance"], artists:["International DJs"],
    activityStatus:"Active nightlife seed location",
    activityDates:["Friday EDM","Saturday Dance"],
    templates:["edm","ice","vip","neon"], active:true
  },
  "sound-nightclub-los-angeles-ca": {
    brandName:"Sound Nightclub", locationName:"Sound Nightclub Los Angeles", type:"club",
    categories:["Clubs","Events","ShoutOut"],
    country:"United States", regionType:"State", region:"California", city:"Los Angeles",
    locationLabel:"Los Angeles, California, United States",
    brand:"SOUND NIGHTCLUB LA x FLOQR",
    defaultMain:"USE ShoutOut @ SOUND", defaultSub:"",
    genres:["House","Deep House","Tech House"], artists:["House DJs"],
    activityStatus:"Active nightlife seed location",
    activityDates:["Friday House","Saturday Deep House"],
    templates:["edm","gold","vip","neon"], active:true
  },
  "liv-miami-fl": {
    brandName:"LIV", locationName:"LIV Miami", type:"club",
    categories:["Clubs","Events","ShoutOut"],
    country:"United States", regionType:"State", region:"Florida", city:"Miami",
    locationLabel:"Miami, Florida, United States",
    brand:"LIV MIAMI x FLOQR",
    defaultMain:"USE ShoutOut @ LIV", defaultSub:"",
    genres:["Hip Hop","EDM","Open Format"], artists:["Celebrity DJs"],
    activityStatus:"Active nightlife seed location",
    activityDates:["Friday Hip Hop / Open Format","Saturday Celebrity Night"],
    templates:["hiphop","edm","vip","gold"], active:true
  },
  "club-space-miami-fl": {
    brandName:"Club Space", locationName:"Club Space Miami", type:"club",
    categories:["Clubs","Events","ShoutOut"],
    country:"United States", regionType:"State", region:"Florida", city:"Miami",
    locationLabel:"Miami, Florida, United States",
    brand:"CLUB SPACE MIAMI x FLOQR",
    defaultMain:"USE ShoutOut @ CLUB SPACE", defaultSub:"",
    genres:["House","Deep House","Afro House","Techno"], artists:["International DJs"],
    activityStatus:"Active nightlife seed location",
    activityDates:["Friday House","Saturday Afterhours","Sunday Morning Sessions"],
    templates:["afrohouse","edm","vip","neon"], active:true
  },
  "e11even-miami-fl": {
    brandName:"E11EVEN", locationName:"E11EVEN Miami", type:"lounge-club",
    categories:["Lounge-Club","Clubs","Lounges","Events","ShoutOut"],
    country:"United States", regionType:"State", region:"Florida", city:"Miami",
    locationLabel:"Miami, Florida, United States",
    brand:"E11EVEN MIAMI x FLOQR",
    defaultMain:"USE ShoutOut @ E11EVEN", defaultSub:"",
    genres:["Hip Hop","EDM","Open Format"], artists:["Celebrity DJs"],
    activityStatus:"Active nightlife seed location",
    activityDates:["Late-night / 24-hour programming","Friday Open Format","Saturday VIP"],
    templates:["vip","hiphop","edm","gold"], active:true
  },
  "district-atlanta-ga": {
    brandName:"District", locationName:"District Atlanta", type:"club",
    categories:["Clubs","Events","ShoutOut"],
    country:"United States", regionType:"State", region:"Georgia", city:"Atlanta",
    locationLabel:"Atlanta, Georgia, United States",
    brand:"DISTRICT ATLANTA x FLOQR",
    defaultMain:"USE ShoutOut @ DISTRICT", defaultSub:"",
    genres:["EDM","House","Dance"], artists:["DJs"],
    activityStatus:"Active nightlife seed location",
    activityDates:["Friday EDM","Saturday House"],
    templates:["edm","ice","vip","neon"], active:true
  },
  "tongue-groove-atlanta-ga": {
    brandName:"Tongue & Groove", locationName:"Tongue & Groove Atlanta", type:"lounge-club",
    categories:["Lounge-Club","Clubs","Lounges","ShoutOut"],
    country:"United States", regionType:"State", region:"Georgia", city:"Atlanta",
    locationLabel:"Atlanta, Georgia, United States",
    brand:"TONGUE & GROOVE ATLANTA x FLOQR",
    defaultMain:"USE ShoutOut @ TONGUE & GROOVE", defaultSub:"",
    genres:["Hip Hop","Open Format","House"], artists:["Resident DJs"],
    activityStatus:"Active nightlife seed location",
    activityDates:["Friday Open Format","Saturday VIP Night"],
    templates:["hiphop","vip","gold","neon"], active:true
  },
  "reve-atlanta-ga": {
    brandName:"REVE", locationName:"REVE Atlanta", type:"lounge-club",
    categories:["Lounge-Club","Clubs","Lounges","ShoutOut"],
    country:"United States", regionType:"State", region:"Georgia", city:"Atlanta",
    locationLabel:"Atlanta, Georgia, United States",
    brand:"REVE ATLANTA x FLOQR",
    defaultMain:"USE ShoutOut @ REVE", defaultSub:"",
    genres:["Hip Hop","Afro Beats","Open Format"], artists:["Resident DJs"],
    activityStatus:"Active nightlife seed location",
    activityDates:["Friday Hip Hop","Saturday Afro Beats / Open Format"],
    templates:["hiphop","afrohouse","vip","gold"], active:true
  },
  "shoko-barcelona-beach-club-spain": {
    brandName:"Shôko", locationName:"Shôko Barcelona Beach Club", type:"beach-club",
    categories:["Beach Clubs","Clubs","Events","ShoutOut"],
    status:"merged", active:false, canonicalLocationId:"shoko-barcelona-spain", aliasOf:"shoko-barcelona-spain",
    country:"Spain", regionType:"Region", region:"Catalonia", city:"Barcelona",
    locationLabel:"Barcelona Beachfront, Catalonia, Spain",
    brand:"SHÔKO BEACH CLUB x FLOQR",
    defaultMain:"USE ShoutOut @ SHÔKO BEACH", defaultSub:"",
    genres:["Hip Hop","House","Reggaeton","R&B","Afro Beats"], artists:["Noriel","Resident DJs"],
    activityStatus:"Beachfront club / nightlife venue",
    activityDates:["Beachfront dining + late-night club programming","Thursday Noriel event seed"],
    templates:["latin","hiphop","vip","neon"]
  },
  "nammos-mykonos-greece": {
    brandName:"Nammos", locationName:"Nammos Mykonos", type:"beach-club",
    categories:["Beach Clubs","Lounges","Events","ShoutOut"],
    country:"Greece", regionType:"Island", region:"Mykonos", city:"Mykonos",
    locationLabel:"Mykonos, South Aegean, Greece",
    brand:"NAMMOS MYKONOS x FLOQR",
    defaultMain:"USE ShoutOut @ NAMMOS", defaultSub:"",
    genres:["House","Deep House","Luxury Lounge"], artists:["Curated DJs"],
    activityStatus:"Beach club seed location",
    activityDates:["Seasonal beach club programming"],
    templates:["gold","vip","edm","neon"], active:true
  }

};

(function seedTempDemoClubs(locations) {
  const showcase = window.FLOQRTempQaShowcase;
  for (let n = 1; n <= 10; n += 1) {
    const id = `temp-democlub-${n}`;
    if (window.FLOQR_OBSOLETE_LOCATION_IDS.includes(id)) continue;
    if (showcase?.clubRecord) {
      locations[id] = Object.assign({}, locations[id] || {}, showcase.clubRecord(n, false));
      continue;
    }
    locations[id] = locations[id] || {};
  }
  /* Aurelia demo club is on the VIP reserV beta list (2D map pending). */
  const aurelia = locations["temp-democlub-1"];
  if (aurelia) {
    aurelia.featureGates = Object.assign({}, aurelia.featureGates || {}, {
      vipReservations: true,
      passes: true
    });
    // Keep searchable even when showcase script is missing (feature landings used to miss this).
    if (!aurelia.locationName) aurelia.locationName = "Aurelia (Demo Club)";
    if (!aurelia.brandName) aurelia.brandName = "Aurelia";
    aurelia.searchAliases = Array.from(new Set([
      ...(Array.isArray(aurelia.searchAliases) ? aurelia.searchAliases : []),
      "aurelia", "demo club", "temp-democlub-1"
    ]));
  }
  ["decades-washington-dc", "lima-twist-washington-dc"].forEach(id => {
    const row = locations[id];
    if (row) {
      row.featureGates = Object.assign({}, row.featureGates || {}, {
        vipReservations: true,
        passes: true
      });
    }
  });
})(window.SHOUTOUT_CLUB_LOCATIONS);

window.SHOUTOUT_EVENTS = {
  "shoko-fucking-monday-2026-07-27": {
    eventName:"FUCKING MONDAY BY SHÔKO MONDAZE", locationId:"shoko-barcelona-spain",
    country:"Spain", region:"Catalonia", city:"Barcelona",
    genres:["Reggaeton","Hip Hop","Latin"], artists:["Resident DJs"],
    eventDate:"2026-07-27", eventDay:"Monday", eventTime:"Late", active:true,
    ticketUrl:"https://shoko.biz/"
  },
  "shoko-plk-2026-07-28": {
    eventName:"PLK", locationId:"shoko-barcelona-spain",
    country:"Spain", region:"Catalonia", city:"Barcelona",
    genres:["Hip Hop","Urban"], artists:["PLK"],
    eventDate:"2026-07-28", eventDay:"Tuesday", eventTime:"Late", active:true,
    ticketUrl:"https://shoko.biz/"
  },
  "shoko-pop-that-party-2026-07-29": {
    eventName:"POP THAT PARTY", locationId:"shoko-barcelona-spain",
    country:"Spain", region:"Catalonia", city:"Barcelona",
    genres:["Open Format","Pop","Urban"], artists:["Resident DJs"],
    eventDate:"2026-07-29", eventDay:"Wednesday", eventTime:"Late", active:true,
    ticketUrl:"https://shoko.biz/"
  },
  "shoko-j-alvarez-2026-07-30": {
    eventName:"J ALVAREZ", locationId:"shoko-barcelona-spain",
    country:"Spain", region:"Catalonia", city:"Barcelona",
    genres:["Reggaeton","Latin Urban"], artists:["J Alvarez"],
    eventDate:"2026-07-30", eventDay:"Thursday", eventTime:"Late", active:true,
    ticketUrl:"https://shoko.biz/"
  },
  "shoko-demon-time-2026-07-31": {
    eventName:"DEMON TIME", locationId:"shoko-barcelona-spain",
    country:"Spain", region:"Catalonia", city:"Barcelona",
    genres:["Hip Hop","Open Format"], artists:["Resident DJs"],
    eventDate:"2026-07-31", eventDay:"Friday", eventTime:"Late", active:true,
    ticketUrl:"https://shoko.biz/"
  },
  "shoko-pure-shoko-2026-08-01": {
    eventName:"PURE SHÔKO", locationId:"shoko-barcelona-spain",
    country:"Spain", region:"Catalonia", city:"Barcelona",
    genres:["House","Open Format"], artists:["Resident DJs"],
    eventDate:"2026-08-01", eventDay:"Saturday", eventTime:"Late", active:true,
    ticketUrl:"https://shoko.biz/"
  },
  "shoko-level-up-2026-08-02": {
    eventName:"LEVEL UP", locationId:"shoko-barcelona-spain",
    country:"Spain", region:"Catalonia", city:"Barcelona",
    genres:["Urban","Open Format"], artists:["Resident DJs"],
    eventDate:"2026-08-02", eventDay:"Sunday", eventTime:"Late", active:true,
    ticketUrl:"https://shoko.biz/"
  },
  "shoko-franglish-2026-08-04": {
    eventName:"FRANGLISH", locationId:"shoko-barcelona-spain",
    country:"Spain", region:"Catalonia", city:"Barcelona",
    genres:["Hip Hop","Urban"], artists:["Franglish"],
    eventDate:"2026-08-04", eventDay:"Tuesday", eventTime:"Late", active:true,
    ticketUrl:"https://shoko.biz/"
  },
  "shoko-almighty-2026-08-06": {
    eventName:"ALMIGHTY", locationId:"shoko-barcelona-spain",
    country:"Spain", region:"Catalonia", city:"Barcelona",
    genres:["Reggaeton","Latin Urban"], artists:["Almighty"],
    eventDate:"2026-08-06", eventDay:"Thursday", eventTime:"Late", active:true,
    ticketUrl:"https://shoko.biz/"
  },
  "shoko-gims-2026-08-11": {
    eventName:"GIMS", locationId:"shoko-barcelona-spain",
    country:"Spain", region:"Catalonia", city:"Barcelona",
    genres:["Hip Hop","Urban"], artists:["GIMS"],
    eventDate:"2026-08-11", eventDay:"Tuesday", eventTime:"Late", active:true,
    ticketUrl:"https://shoko.biz/"
  },
  "shoko-la-fouine-2026-08-18": {
    eventName:"LA FOUINE", locationId:"shoko-barcelona-spain",
    country:"Spain", region:"Catalonia", city:"Barcelona",
    genres:["Hip Hop","Urban"], artists:["La Fouine"],
    eventDate:"2026-08-18", eventDay:"Tuesday", eventTime:"Late", active:true,
    ticketUrl:"https://shoko.biz/"
  },
  "shoko-kiss-kiss-bang-bang-2026-08-25": {
    eventName:"KISS KISS BANG BANG", locationId:"shoko-barcelona-spain",
    country:"Spain", region:"Catalonia", city:"Barcelona",
    genres:["Urban","Open Format"], artists:["Resident DJs"],
    eventDate:"2026-08-25", eventDay:"Tuesday", eventTime:"Late", active:true,
    ticketUrl:"https://shoko.biz/"
  },
  "shoko-yomo-2026-09-10": {
    eventName:"YOMO", locationId:"shoko-barcelona-spain",
    country:"Spain", region:"Catalonia", city:"Barcelona",
    genres:["Reggaeton","Latin Urban"], artists:["YOMO"],
    eventDate:"2026-09-10", eventDay:"Thursday", eventTime:"Late", active:true,
    ticketUrl:"https://shoko.biz/"
  },
  "shoko-nye-2027": {
    eventName:"NYE'27 — New Year's Eve 2027",
    locationId:"shoko-barcelona-spain",
    clubLocationId:"shoko-barcelona-spain",
    country:"Spain", region:"Catalonia", city:"Barcelona",
    genres:["Open Format","House","Reggaeton","Hip Hop","R&B"],
    artists:["Guest DJs"],
    presentedBy:["Shôko Barcelona"],
    promoters:["Shôko"],
    description:"Una noche sin filtros, sin pausas, sin excusas. From Barcelona — New Year's Eve into 2027 with VIP table packages across Terraza, Lounge, SUPER VIP, KAI ZEN, and LA SUÏTE.",
    eventDate:"2026-12-31",
    eventDay:"Thursday",
    eventTime:"Late — into 2027",
    agePolicy:"18+",
    venueSpace:"Full club · Terraza · Lounge · SUPER VIP · KAI ZEN · LA SUÏTE",
    flyerUrl:"./images/events/shoko-barcelona-nye-2027.png",
    eventsPageUrl:"https://shoko.biz/",
    ticketUrl:"https://shoko.biz/",
    vipPassUrl:"./vip.html?location=shoko-barcelona-spain",
    sourceUrls:["https://shoko.biz/"],
    onboardingSource:"owner-nye-flyer-oct-2026",
    vipNight:"2026-12-31",
    vipNightPricing:true,
    active:true
  },
  "chrystie-friday-night": {
    eventName:"Chrystie Cannes Friday Night", locationId:"chrystie-cannes-france",
    country:"France", region:"Provence-Alpes-Côte d’Azur", city:"Cannes",
    genres:["House","Deep House","Cabaret"], artists:["Curated performances"],
    eventDate:"Recurring Friday", eventDay:"Friday", eventTime:"23:30-05:00", active:true
  },
  "josephine-saturday-vip": {
    eventName:"Josephine Atlanta Saturday VIP", locationId:"josephine-atlanta-ga",
    country:"United States", region:"Georgia", city:"Atlanta",
    genres:["Hip Hop","R&B","Open Format"], artists:["Resident DJs"],
    eventDate:"Recurring Saturday", eventDay:"Saturday", eventTime:"22:00-03:00", active:true,
    ticketUrl:"#"
  },
  "shoko-beach-night": {
    eventName:"Shôko Barcelona Beach Night", locationId:"shoko-barcelona-spain",
    country:"Spain", region:"Catalonia", city:"Barcelona",
    genres:["Hip Hop","House","Reggaeton"], artists:["Resident DJs"],
    eventDate:"Recurring Weekly", eventDay:"Thursday", eventTime:"23:55-06:00", active:false,
    ticketUrl:"#"
  },
  "club-space-saturday-afterhours": {
    eventName:"Club Space Miami Saturday Afterhours", locationId:"club-space-miami-fl",
    country:"United States", region:"Florida", city:"Miami",
    genres:["House","Deep House","Afro House"], artists:["International DJs"],
    eventDate:"Recurring Saturday", eventDay:"Saturday", eventTime:"23:00-Late", active:true,
    ticketUrl:"#"
  },
  "decades-summer-beach-club-2026-07-23": {
    eventName:"Summer Beach Club", locationId:"decades-washington-dc", clubLocationId:"decades-washington-dc",
    country:"United States", region:"District of Columbia", city:"Washington",
    genres:["Throwbacks","Hip Hop","Top 40"], artists:["DCClubbing DJs"],
    eventDate:"2026-07-23", eventDay:"Thursday", eventTime:"10:00 PM",
    agePolicy:"18+", flyerUrl:"https://i0.wp.com/decadesdc.com/wp-content/uploads/2026/07/beachclub-ig-1.jpg?ssl=1",
    ticketUrl:"https://decadesdc.com/vip-passes-exclusive-decades-nightclubdc-freeentry/", active:true
  },
  "decades-jello-shot-night-2026-07-24": {
    eventName:"Jell-O Shot Night", locationId:"decades-washington-dc", clubLocationId:"decades-washington-dc",
    country:"United States", region:"District of Columbia", city:"Washington",
    genres:["Hip Hop","Throwbacks","Top 40"], artists:["Decades DJs"],
    eventDate:"2026-07-24", eventDay:"Friday", eventTime:"10:00 PM",
    agePolicy:"21+", flyerUrl:"https://i0.wp.com/decadesdc.com/wp-content/uploads/2026/07/JELLOSHOT-IG.png?ssl=1",
    ticketUrl:"https://decadesdc.com/vip-passes-exclusive-decades-nightclubdc-freeentry/", active:true
  },
  "decades-ladies-night-2026-07-25": {
    eventName:"Pretty Girls Like to Party — Ladies Night", locationId:"decades-washington-dc", clubLocationId:"decades-washington-dc",
    country:"United States", region:"District of Columbia", city:"Washington",
    genres:["Hip Hop","Open Format","Top 40"], artists:["Decades DJs"],
    eventDate:"2026-07-25", eventDay:"Saturday", eventTime:"9:30 PM",
    agePolicy:"21+", flyerUrl:"https://i0.wp.com/decadesdc.com/wp-content/uploads/2026/07/LADIESNIGHT-IG.png?ssl=1",
    ticketUrl:"https://decadesdc.com/vip-passes-exclusive-decades-nightclubdc-freeentry/", active:true
  },
  "decades-summer-beach-club-weekly": {
    eventName:"Summer Beach Club", locationId:"decades-washington-dc", clubLocationId:"decades-washington-dc",
    country:"United States", region:"District of Columbia", city:"Washington",
    genres:["Throwbacks","Hip Hop","Top 40"], artists:["DCClubbing DJs"],
    eventDate:"Recurring Thursday", eventDay:"Thursday", eventTime:"Late",
    agePolicy:"18+", flyerUrl:"https://i0.wp.com/decadesdc.com/wp-content/uploads/2026/07/beachclub-ig-1.jpg?ssl=1",
    ticketUrl:"https://decadesdc.com/weekly-events/", active:true
  },
  "decades-fridays": {
    eventName:"Fridays at Decades", locationId:"decades-washington-dc", clubLocationId:"decades-washington-dc",
    country:"United States", region:"District of Columbia", city:"Washington",
    genres:["Hip Hop","Throwbacks","90s","2000s","2010s"], artists:["Decades DJs"],
    eventDate:"Recurring Friday", eventDay:"Friday", eventTime:"Late",
    agePolicy:"21+", flyerUrl:"https://i0.wp.com/decadesdc.com/wp-content/uploads/2026/07/JELLOSHOT-IG.png?ssl=1",
    ticketUrl:"https://decadesdc.com/weekly-events/", active:true
  },
  "decades-saturdays": {
    eventName:"Saturdays at Decades", locationId:"decades-washington-dc", clubLocationId:"decades-washington-dc",
    country:"United States", region:"District of Columbia", city:"Washington",
    genres:["Hip Hop","EDM","Open Format","Guest DJs"], artists:["Guest DJs","Decades DJs"],
    eventDate:"Recurring Saturday", eventDay:"Saturday", eventTime:"Late",
    agePolicy:"21+", flyerUrl:"https://i0.wp.com/decadesdc.com/wp-content/uploads/2026/07/LADIESNIGHT-IG.png?ssl=1",
    ticketUrl:"https://decadesdc.com/weekly-events/", active:true
  },
  "decades-sueno-sundays": {
    eventName:"Sueño Sundays", locationId:"decades-washington-dc", clubLocationId:"decades-washington-dc",
    country:"United States", region:"District of Columbia", city:"Washington",
    genres:["International","Techno","Reggaeton","Top 40"], artists:["EG Productions","City Socials"],
    eventDate:"Recurring Sunday", eventDay:"Sunday", eventTime:"Rooftop late",
    flyerUrl:"https://i0.wp.com/decadesdc.com/wp-content/uploads/2024/08/SUENO-FEATURED.jpg?ssl=1",
    ticketUrl:"https://posh.vip/e/sueo-decades-58", active:true
  },
  "mayflower-friday-late": {
    eventName:"Mayflower Friday Dinner & Late Night", locationId:"mayflower-washington-dc", clubLocationId:"mayflower-washington-dc",
    country:"United States", region:"District of Columbia", city:"Washington",
    genres:["Lounge","Open Format","Hip Hop"], artists:["Curated DJs"],
    eventDate:"Recurring Friday", eventDay:"Friday", eventTime:"6:00 PM–3:00 AM",
    flyerUrl:"https://cdn.prod.website-files.com/6099dfe7b24896a8568af325/6776ceb045575851c01b68b2_websitecover.jpg",
    ticketUrl:"https://www.themayflowerdc.com/reservations", active:true
  },
  "mayflower-saturday-late": {
    eventName:"Mayflower Saturday Dinner & Late Night", locationId:"mayflower-washington-dc", clubLocationId:"mayflower-washington-dc",
    country:"United States", region:"District of Columbia", city:"Washington",
    genres:["Lounge","Open Format","Hip Hop"], artists:["Curated DJs"],
    eventDate:"Recurring Saturday", eventDay:"Saturday", eventTime:"6:00 PM–3:00 AM",
    flyerUrl:"https://cdn.prod.website-files.com/6099dfe7b24896a8568af325/61778e898a0e587ab4c2b269_10.15.21%20mayflower-19.jpeg",
    ticketUrl:"https://www.themayflowerdc.com/bottle-service", active:true
  },
  "mayflower-zebbies-thu": {
    eventName:"Zebbie's Garden Thursday", locationId:"mayflower-washington-dc", clubLocationId:"mayflower-washington-dc",
    country:"United States", region:"District of Columbia", city:"Washington",
    genres:["Lounge","Open Format"], artists:["Curated DJs"],
    eventDate:"Recurring Thursday", eventDay:"Thursday", eventTime:"10:00 PM–2:00 AM",
    flyerUrl:"https://cdn.prod.website-files.com/6099dfe7b24896a8568af325/60a582518e7662d6a9cdb012_Zebbies_Interior-2.jpg",
    ticketUrl:"https://www.themayflowerdc.com/weekly-events", active:true
  },
  "mayflower-private-events": {
    eventName:"Private Events at The Mayflower", locationId:"mayflower-washington-dc", clubLocationId:"mayflower-washington-dc",
    country:"United States", region:"District of Columbia", city:"Washington",
    genres:["Private Events","Lounge"], artists:["Venue programming"],
    eventDate:"By inquiry", eventDay:"Flexible", eventTime:"Custom",
    flyerUrl:"https://cdn.prod.website-files.com/6099dfe7b24896a8568af325/611584bb8d0a823285ab8bf2_Zebbies_interior-section.jpg",
    ticketUrl:"https://www.themayflowerdc.com/private-events/private-events", active:true
  },
  "lima-twist-friday-nightlife": {
    eventName:"LIMA Twist Friday Nightlife", locationId:"lima-twist-washington-dc", clubLocationId:"lima-twist-washington-dc",
    country:"United States", region:"District of Columbia", city:"Washington",
    genres:["House","Deep House","Latin"], artists:["Curated DJs"],
    eventDate:"Recurring Friday", eventDay:"Friday", eventTime:"7:00 PM–3:00 AM",
    flyerUrl:"https://images.squarespace-cdn.com/content/v1/66031ca5fde1186b2367bc7f/fb22d58b-4396-4697-8eea-da403bc01db8/LIMA-115.png?format=1500w",
    ticketUrl:"https://www.opentable.com/r/lima-twist-washington", active:true
  },
  "lima-twist-saturday-nightlife": {
    eventName:"LIMA Twist Saturday Nightlife", locationId:"lima-twist-washington-dc", clubLocationId:"lima-twist-washington-dc",
    country:"United States", region:"District of Columbia", city:"Washington",
    genres:["House","Deep House","EDM","Latin"], artists:["Curated DJs"],
    eventDate:"Recurring Saturday", eventDay:"Saturday", eventTime:"7:00 PM–3:00 AM",
    flyerUrl:"https://images.squarespace-cdn.com/content/v1/66031ca5fde1186b2367bc7f/b54f519c-f8c8-480a-a3a4-64a44ede9550/LIMA-015.png?format=1500w",
    ticketUrl:"https://www.opentable.com/r/lima-twist-washington", active:true
  },
  "lima-twist-sunday-lounge": {
    eventName:"LIMA Twist Sunday Lounge", locationId:"lima-twist-washington-dc", clubLocationId:"lima-twist-washington-dc",
    country:"United States", region:"District of Columbia", city:"Washington",
    genres:["House","Lounge","International"], artists:["Curated DJs"],
    eventDate:"Recurring Sunday", eventDay:"Sunday", eventTime:"7:00 PM–1:00 AM",
    flyerUrl:"https://images.squarespace-cdn.com/content/v1/66031ca5fde1186b2367bc7f/c7acf1b9-6c5e-418e-8375-027cf3302178/LIMA-109.png?format=1500w",
    ticketUrl:"https://www.limatwist.com/contact", active:true
  },
  "lima-twist-private-events": {
    eventName:"Private Events at LIMA Twist", locationId:"lima-twist-washington-dc", clubLocationId:"lima-twist-washington-dc",
    country:"United States", region:"District of Columbia", city:"Washington",
    genres:["Private Events","House","Latin"], artists:["Venue programming"],
    eventDate:"By inquiry", eventDay:"Flexible", eventTime:"Custom",
    flyerUrl:"https://images.squarespace-cdn.com/content/v1/66031ca5fde1186b2367bc7f/530df192-622e-48cc-a61f-d080a72f3dc6/LIMA-028.png?format=1500w",
    ticketUrl:"https://www.limatwist.com/private-events", active:true
  }

};

/*
  v25.1 Temporary Master Admin Exception.
  Keeps bans.don@gmail.com working while corporate master admin accounts are finalized.
  Remove this exception in production.
*/
window.SHOUTOUT_MASTER_ADMIN_TEMPORARY_EXCEPTION_EMAILS = [
  "bans.don@gmail.com"
];


/*
  v25.5 Master Admin Domain Policy

  During development, domain enforcement is disabled.
  Master Admin access is controlled by explicit email allow-list plus approved provider.
  Re-enable this in production after corporate-domain authentication is stable.
*/
window.SHOUTOUT_MASTER_ADMIN_ENFORCE_DOMAINS = false;


/* v26 promoter registry */
window.SHOUTOUT_PROMOTERS = {
  "jadz-demo-promotions": {
    id: "jadz-demo-promotions",
    name: "FLOQR Demo Promotions",
    promoterGroup: "FLOQR Demo Promotions",
    contactEmail: "promoters@jadzadco.com",
    active: true,
    locations: ["*"]
  },
  "zebbies-street-team": {
    id: "zebbies-street-team",
    name: "Zebbies Street Team",
    promoterGroup: "Zebbies Street Team",
    contactEmail: "promoters@zebbies.example",
    active: true,
    locations: ["zebbies-garden-washington-dc"]
  },
  "shoko-global-promotions": {
    id: "shoko-global-promotions",
    name: "Shôko Global Promotions",
    promoterGroup: "Shôko Global Promotions",
    contactEmail: "promoters@shoko.example",
    active: true,
    locations: ["shoko-barcelona-spain"]
  },
  "cannes-nightlife-group": {
    id: "cannes-nightlife-group",
    name: "Cannes Nightlife Group",
    promoterGroup: "Cannes Nightlife Group",
    contactEmail: "promoters@cannes.example",
    active: true,
    locations: ["christie-cannes-france"]
  }
};

window.SHOUTOUT_PROMOTER_ADMINS = {
  "bans.don@gmail.com": ["*"],
  "don.b@jadzholdings.com": ["*"]
};


/*
  v28 Localization / Translation Policy
  These product and brand terms must never be translated.
  Example: French should say "Envoyer un ShoutOut", not translate ShoutOut.
*/
window.SHOUTOUT_PROTECTED_TERMS = [
  "ShoutOut",
  "FLOQR",
  "FLOQR Holdings",
  "Superstar",
  "Big Baller",
  "Baller",
  "Diva",
  "Money Spender",
  "Bruv"
];

window.SHOUTOUT_TRANSLATION_EXAMPLES = {
  en: "Send a ShoutOut",
  fr: "Envoyer un ShoutOut",
  es: "Enviar un ShoutOut",
  it: "Invia un ShoutOut",
  de: "Einen ShoutOut senden",
  el: "Αποστολή ενός ShoutOut"
};

/* v28 Patron rank thresholds are displayed/configurable by Master Admin later. */
window.SHOUTOUT_PATRON_RANKS = [
  { id:"superstar", label:"Superstar", monthlySpend:30000, annualSpend:120000 },
  { id:"big-baller", label:"Big Baller", monthlySpend:20000, annualSpend:70000 },
  { id:"baller-diva", label:"Baller / Diva", monthlySpend:10000, annualSpend:50000 },
  { id:"money-spender", label:"Money Spender", monthlySpend:7500, annualSpend:30000 },
  { id:"bruv-diva", label:"Bruv / Diva", monthlySpend:5000, annualSpend:20000 }
];

/* v28.4 club/location service catalog */
window.SHOUTOUT_DEFAULT_LOCATION_SERVICES = ["shoutout","guestList"];
window.SHOUTOUT_LOCATION_SERVICES = {
  "zebbies-garden-washington-dc": ["shoutout","guestList","vipReservation","stdEntry"],
  "shoko-barcelona-spain": ["shoutout","guestList","vipReservation","ticketing"],
  "christie-cannes-france": ["shoutout","guestList","vipReservation","ticketing"],
  "abigail-washington-dc": ["shoutout","guestList","vipReservation"],
  "signature-lounge-washington-dc": ["shoutout","guestList","vipReservation"],
  "josephine-atlanta-ga": ["shoutout","guestList","vipReservation"]
};
window.SHOUTOUT_SERVICE_LABELS = {
  shoutout: "Throw a ShoutOut",
  guestList: "Join Guest List",
  vipReservation: "Reserve VIP / Table",
  stdEntry: "Pay Standard Entry",
  vipEntry: "Pay VIP Entry",
  ticketing: "Buy Ticket",
  bottleService: "Bottle Service",
  cabanaBooking: "Cabana Booking"
};
window.SHOUTOUT_STATUS_FLOW = ["draft","pending","approved","rejected","scheduled","displayed","archived"];


/* FloqR card phases for every Heist template, 6s each (FLOQRIdentityCard). "handle" shows only when the patron opts in. */
window.FLOQR_HEIST_IDENTITY_PHASES = window.FLOQR_HEIST_IDENTITY_PHASES || Object.freeze([
  Object.freeze({kicker:'CAUGHT IN A', value:'HEIST'}),
  'brand',
  Object.freeze({kicker:'POWERED BY', value:'FloqR Social OS'}),
  'handle'
]);

/* v28.4 enhanced templates, AI suggestions, and role request config */
Object.assign(window.SHOUTOUT_TEMPLATES, {
  blackwhite: { id:'blackwhite', name:'Traditional Black and White ShoutOut', scope:'Shared', className:'classic-bw', category:'Classic', mediaMode:'No image/video', supportsMedia:false, backgroundEditable:true, Is96x48:1, Is64x48:1, Is64x32:1, defaultMain:'HAPPY BIRTHDAY', defaultSub:'', lineCount:3, maxCharactersPerLine:16, maxMainCharacters:48, maxSubCharacters:20, identityRail:true, identityAnimation:'identity-loop', identityAnimationSeconds:6, howitWorks:{'led-96x48':'On 96×48, the main ShoutOut message is centered in a raised three-line board (about 15 characters per line). A FloqR card below always shows PRESENTED BY FloqMedia and, when the patron opts in, alternates every 6 seconds with FROM @handle (display name, Instagram, or Mingl handle).','led-64x48':'On 64×48, the main ShoutOut message is centered in a raised three-line board (about 16 characters per line). A FloqR card below always shows PRESENTED BY FloqMedia and, when the patron opts in, alternates every 6 seconds with FROM @handle (display name, Instagram, or Mingl handle).','led-64x32':'On 64×32, the main ShoutOut message is centered in a raised three-line board with tighter LED safe area (about 10 characters per line). A FloqR card below always shows PRESENTED BY FloqMedia and, when the patron opts in, alternates every 6 seconds with FROM @handle (display name, Instagram, or Mingl handle).'}, description:'Default shared template which mimics antiquated club signs. The main message is centered in a raised three-line board with black, red, and white background and there is a FloqR card below always shows PRESENTED BY FloqMedia and, when the patron opts in, alternates every 6 seconds with FROM @handle (their display name or Instagram or Mingl handle). This card never disappears.', tags:["traditional","classic","black and white","physical sign","letter board","birthday","no media","3 lines","15 characters per line","45 characters total","optional name","social handle","identity rail","burst animation","background editable","locked layout"] },
  birthdayMedia: { id:'birthdayMedia', name:'Happy Birthday with image/video placeholder', scope:'Shared', className:'celebration-media', category:'Milestone', mediaMode:'Image/video placeholder', supportsMedia:true, layout:'split-media', Is96x48:1, Is64x48:1, Is64x32:1, defaultMain:'HAPPY BIRTHDAY', defaultSub:'CELEBRATE BIG', description:'96×48: 3-line side-by-side photo + shoutout. 64×48 and 64×32: GIF loop of the photo then 3-line shoutout, with a FLOQR + handle card on every frame.', howitWorks:{'led-96x48':'On 96×48 this plays as a 3-line side-by-side composition: photo beside the ShoutOut. A FloqR card below always shows PRESENTED BY FloqMedia and, when the patron opts in, alternates every 6 seconds with FROM @handle (display name, Instagram, or Mingl handle).','led-64x48':'On 64×48 this plays as a 3-line GIF loop — photo frame, then ShoutOut frame — with a FloqR card on every frame that shows PRESENTED BY FloqMedia and, when the patron opts in, alternates every 6 seconds with FROM @handle.','led-64x32':'On 64×32 this plays as a 3-line GIF loop — photo frame, then ShoutOut frame — with a FloqR card on every frame that shows PRESENTED BY FloqMedia and, when the patron opts in, alternates every 6 seconds with FROM @handle.'}, tags:["birthday","happy birthday","image","video","photo","flowers","placeholder","celebration"] },
  anniversaryMedia: { id:'anniversaryMedia', name:'Happy Anniversary with image/video placeholder', scope:'Shared', className:'anniversary-media', category:'Milestone', mediaMode:'Image/video placeholder', supportsMedia:true, layout:'split-media', Is96x48:1, Is64x48:1, Is64x32:1, defaultMain:'HAPPY ANNIVERSARY', defaultSub:'LOVE ALL NIGHT', description:'96×48 side-by-side; 64×48 and 64×32 loop photo then 3-line copy with FLOQR + handle card.', howitWorks:{'led-96x48':'On 96×48 this plays as a 3-line side-by-side composition: photo beside the ShoutOut. A FloqR card below always shows PRESENTED BY FloqMedia and, when the patron opts in, alternates every 6 seconds with FROM @handle (display name, Instagram, or Mingl handle).','led-64x48':'On 64×48 this plays as a 3-line GIF loop — photo frame, then ShoutOut frame — with a FloqR card on every frame that shows PRESENTED BY FloqMedia and, when the patron opts in, alternates every 6 seconds with FROM @handle.','led-64x32':'On 64×32 this plays as a 3-line GIF loop — photo frame, then ShoutOut frame — with a FloqR card on every frame that shows PRESENTED BY FloqMedia and, when the patron opts in, alternates every 6 seconds with FROM @handle.'}, tags:["anniversary","love","image","video","photo","placeholder","romance"] },
  engagementMedia: { id:'engagementMedia', name:'Happy Engagement with image/video placeholder', scope:'Shared', className:'engagement-media', category:'Milestone', mediaMode:'Image/video placeholder', supportsMedia:true, layout:'split-media', Is96x48:1, Is64x48:1, Is64x32:1, defaultMain:'HAPPY ENGAGEMENT', defaultSub:'FOREVER STARTS TONIGHT', description:'96×48 side-by-side; 64×48 and 64×32 loop photo then 3-line copy with FLOQR + handle card.', howitWorks:{'led-96x48':'On 96×48 this plays as a 3-line side-by-side composition: photo beside the ShoutOut. A FloqR card below always shows PRESENTED BY FloqMedia and, when the patron opts in, alternates every 6 seconds with FROM @handle (display name, Instagram, or Mingl handle).','led-64x48':'On 64×48 this plays as a 3-line GIF loop — photo frame, then ShoutOut frame — with a FloqR card on every frame that shows PRESENTED BY FloqMedia and, when the patron opts in, alternates every 6 seconds with FROM @handle.','led-64x32':'On 64×32 this plays as a 3-line GIF loop — photo frame, then ShoutOut frame — with a FloqR card on every frame that shows PRESENTED BY FloqMedia and, when the patron opts in, alternates every 6 seconds with FROM @handle.'}, tags:["engagement","proposal","fiance","image","video","photo","placeholder","love"] },
  fianceMedia: { id:'fianceMedia', name:'Fiance Celebration with image/video placeholder', scope:'Shared', className:'engagement-media', category:'Milestone', mediaMode:'Image/video placeholder', supportsMedia:true, layout:'split-media', Is96x48:1, Is64x48:1, Is64x32:1, defaultMain:'FIANCE CELEBRATION', defaultSub:'SHE SAID YES', description:'96×48 side-by-side; 64×48 and 64×32 loop photo then 3-line copy with FLOQR + handle card.', howitWorks:{'led-96x48':'On 96×48 this plays as a 3-line side-by-side composition: photo beside the ShoutOut. A FloqR card below always shows PRESENTED BY FloqMedia and, when the patron opts in, alternates every 6 seconds with FROM @handle (display name, Instagram, or Mingl handle).','led-64x48':'On 64×48 this plays as a 3-line GIF loop — photo frame, then ShoutOut frame — with a FloqR card on every frame that shows PRESENTED BY FloqMedia and, when the patron opts in, alternates every 6 seconds with FROM @handle.','led-64x32':'On 64×32 this plays as a 3-line GIF loop — photo frame, then ShoutOut frame — with a FloqR card on every frame that shows PRESENTED BY FloqMedia and, when the patron opts in, alternates every 6 seconds with FROM @handle.'}, tags:["fiance","proposal","engagement","image","video","photo","placeholder","love"] },
  summer: { id:'summer', name:'Summer Vibes', scope:'Shared', className:'summer', category:'Seasonal', mediaMode:'No image/video', supportsMedia:false, Is96x48:1, Is64x48:1, Is64x32:1, description:'Seasonal day-party ShoutOut for pool, beach, and summer nights. Text-forward layout with a FloqR card that keeps PRESENTED BY FloqMedia on screen.', howitWorks:{'led-96x48':'On 96×48, Summer Vibes plays as a text ShoutOut on a three-line board (about 16 characters per line). A FloqR card below always shows PRESENTED BY FloqMedia and, when the patron opts in, alternates every 6 seconds with FROM @handle (display name, Instagram, or Mingl handle).','led-64x48':'On 64×48, Summer Vibes plays as a text ShoutOut on a three-line board (about 16 characters per line). A FloqR card below always shows PRESENTED BY FloqMedia and, when the patron opts in, alternates every 6 seconds with FROM @handle.','led-64x32':'On 64×32, Summer Vibes plays as a text ShoutOut on a tighter three-line board (about 10 characters per line). A FloqR card below always shows PRESENTED BY FloqMedia and, when the patron opts in, alternates every 6 seconds with FROM @handle.'}, tags:["summer","pool party","beach","cabana","day party","vacation"] },
  car: { id:'car', name:'Luxury Car Celebration', scope:'Shared', className:'car', category:'Lifestyle', mediaMode:'No image/video', supportsMedia:false, backgroundEditable:true, Is96x48:1, Is64x48:1, Is64x32:1, defaultMain:'LUXURY RIDE CREW', defaultSub:'PULL UP CLEAN', description:'Car-inspired layout for luxury ride or car meet ShoutOuts. Patrons may replace its background while the car silhouette, text geometry, and readability limits remain locked.', howitWorks:{'led-96x48':'On 96×48, Luxury Car Celebration keeps the car silhouette and locked text geometry (about 14 characters per line on two lines). A FloqR card below always shows PRESENTED BY FloqMedia and, when the patron opts in, alternates every 6 seconds with FROM @handle.','led-64x48':'On 64×48, the car silhouette and locked text stay readable (about 10 characters per line). A FloqR card below always shows PRESENTED BY FloqMedia and, when opted in, alternates every 6 seconds with FROM @handle.','led-64x32':'On 64×32, the car layout uses a tighter two-line safe area (about 12 characters per line). A FloqR card below always shows PRESENTED BY FloqMedia and, when opted in, alternates every 6 seconds with FROM @handle.'}, tags:["car","coupe","fast cars","ferrari","lamborghini","luxury ride","automotive","ride","background editable","locked layout"] },
  champagne: { id:'champagne', name:'Champagne Celebration', scope:'Shared', className:'gold', category:'VIP', mediaMode:'No image/video', supportsMedia:false, Is96x48:1, Is64x48:1, Is64x32:1, description:'VIP bottle and toast ShoutOut with a celebratory gold feel. Text stays centered; the FloqR card below never leaves the board.', howitWorks:{'led-96x48':'On 96×48, Champagne Celebration plays as a text ShoutOut on a three-line board (about 16 characters per line). A FloqR card below always shows PRESENTED BY FloqMedia and, when the patron opts in, alternates every 6 seconds with FROM @handle (display name, Instagram, or Mingl handle).','led-64x48':'On 64×48, Champagne Celebration plays as a text ShoutOut on a three-line board (about 16 characters per line). A FloqR card below always shows PRESENTED BY FloqMedia and, when the patron opts in, alternates every 6 seconds with FROM @handle.','led-64x32':'On 64×32, Champagne Celebration plays as a text ShoutOut on a tighter three-line board (about 10 characters per line). A FloqR card below always shows PRESENTED BY FloqMedia and, when the patron opts in, alternates every 6 seconds with FROM @handle.'}, tags:["champagne","bottle","vip","toast","celebration","luxury"] },
  beach: { id:'beach', name:'Beach Party', scope:'Shared', className:'summer', category:'Beach', mediaMode:'No image/video', supportsMedia:false, Is96x48:1, Is64x48:1, Is64x32:1, description:'Beach and cabana party ShoutOut. Bright seasonal look with a persistent FloqR card under the message.', howitWorks:{'led-96x48':'On 96×48, Beach Party plays as a text ShoutOut on a three-line board (about 16 characters per line). A FloqR card below always shows PRESENTED BY FloqMedia and, when the patron opts in, alternates every 6 seconds with FROM @handle (display name, Instagram, or Mingl handle).','led-64x48':'On 64×48, Beach Party plays as a text ShoutOut on a three-line board (about 16 characters per line). A FloqR card below always shows PRESENTED BY FloqMedia and, when the patron opts in, alternates every 6 seconds with FROM @handle.','led-64x32':'On 64×32, Beach Party plays as a text ShoutOut on a tighter three-line board (about 10 characters per line). A FloqR card below always shows PRESENTED BY FloqMedia and, when the patron opts in, alternates every 6 seconds with FROM @handle.'}, tags:["beach","pool","summer","cabana","day party","vacation"] },
  graduation: { id:'graduation', name:'Graduation Night', scope:'Shared', className:'classic-bw', category:'Milestone', mediaMode:'No image/video', supportsMedia:false, Is96x48:1, Is64x48:1, Is64x32:1, description:'Milestone ShoutOut for grads and school nights on a classic three-line board with a FloqR card below.', howitWorks:{'led-96x48':'On 96×48, Graduation Night plays as a text ShoutOut on a three-line board (about 15 characters per line). A FloqR card below always shows PRESENTED BY FloqMedia and, when the patron opts in, alternates every 6 seconds with FROM @handle (display name, Instagram, or Mingl handle).','led-64x48':'On 64×48, Graduation Night plays as a text ShoutOut on a three-line board (about 16 characters per line). A FloqR card below always shows PRESENTED BY FloqMedia and, when the patron opts in, alternates every 6 seconds with FROM @handle.','led-64x32':'On 64×32, Graduation Night plays as a text ShoutOut on a tighter three-line board (about 10 characters per line). A FloqR card below always shows PRESENTED BY FloqMedia and, when the patron opts in, alternates every 6 seconds with FROM @handle.'}, tags:["graduation","grad","school","college","achievement"] },
  wedding: { id:'wedding', name:'Wedding Celebration', scope:'Shared', className:'gold', category:'Milestone', mediaMode:'No image/video', supportsMedia:false, Is96x48:1, Is64x48:1, Is64x32:1, description:'Wedding and love-celebration ShoutOut. Elegant text on board with PRESENTED BY FloqMedia looping to FROM @handle when opted in.', howitWorks:{'led-96x48':'On 96×48, Wedding Celebration plays as a text ShoutOut on a three-line board (about 16 characters per line). A FloqR card below always shows PRESENTED BY FloqMedia and, when the patron opts in, alternates every 6 seconds with FROM @handle (display name, Instagram, or Mingl handle).','led-64x48':'On 64×48, Wedding Celebration plays as a text ShoutOut on a three-line board (about 16 characters per line). A FloqR card below always shows PRESENTED BY FloqMedia and, when the patron opts in, alternates every 6 seconds with FROM @handle.','led-64x32':'On 64×32, Wedding Celebration plays as a text ShoutOut on a tighter three-line board (about 10 characters per line). A FloqR card below always shows PRESENTED BY FloqMedia and, when the patron opts in, alternates every 6 seconds with FROM @handle.'}, tags:["wedding","marriage","love","bride","groom","celebration"] },
  sports: { id:'sports', name:'Sports Night', scope:'Shared', className:'fire', category:'Lifestyle', mediaMode:'No image/video', supportsMedia:false, Is96x48:1, Is64x48:1, Is64x32:1, description:'Game-night and watch-party ShoutOut. Bold text layout with a FloqR card that stays on every frame.', howitWorks:{'led-96x48':'On 96×48, Sports Night plays as a text ShoutOut on a three-line board (about 16 characters per line). A FloqR card below always shows PRESENTED BY FloqMedia and, when the patron opts in, alternates every 6 seconds with FROM @handle (display name, Instagram, or Mingl handle).','led-64x48':'On 64×48, Sports Night plays as a text ShoutOut on a three-line board (about 16 characters per line). A FloqR card below always shows PRESENTED BY FloqMedia and, when the patron opts in, alternates every 6 seconds with FROM @handle.','led-64x32':'On 64×32, Sports Night plays as a text ShoutOut on a tighter three-line board (about 10 characters per line). A FloqR card below always shows PRESENTED BY FloqMedia and, when the patron opts in, alternates every 6 seconds with FROM @handle.'}, tags:["sports","game night","team","championship","watch party"] },
  zebbiesFootballTeamIntro: {
    id:'zebbiesFootballTeamIntro',
    name:'Football Intro',
    searchAliases:['football intro','zebbies all star','zebbies all stars','zebbies allstar','zebbies allstars','all stars football','all star football'],
    scope:'Club',
    venueIds:['zebbies-garden-washington-dc','heist-washington-dc','temp-democlub-1'],
    className:'football-team-intro',
    category:'Sports',
    mediaMode:'4 patron photos + 20-second animation',
    supportsMedia:false,
    supportsTeamMedia:true,
    backgroundEditable:true,
    layout:'football-team-intro',
    teamMemberSlots:4,
    durationSeconds:20,
    priceCents:3000,
    priceLabel:'$30',
    Is96x48:1, Is64x48:0, Is64x32:0,
    screenFormatIds:['led-96x48'],
    preferredFormatIds:['led-96x48'],
    defaultMain:'ZEBBIES FOOTBALL INTRO',
    defaultSub:'GAME NIGHT LINEUP',
    maxMainCharacters:36,
    maxSubCharacters:36,
    description:'Football Intro: a 20-second American football stadium sequence at Zebbies Garden, Heist Washington DC, and Aurelia with four authorized patron photos. Each player gets a cinematic reveal and the board finishes with the full lineup. Plays on 96×48 displays only. Choose per-player identity (display name, Instagram, or FloqR / Mingl handle), color themes, and optional portrait motion (≤5 seconds, originals as fallback).', howitWorks:{'led-96x48':'On 96×48 only, Football Intro runs a ~20-second American football stadium sequence with four authorized patron photos. Each player gets a cinematic reveal; the board finishes with the full lineup. Patrons pick per-player identity (display name, Instagram, or FloqR / Mingl handle), color themes, and optional portrait motion (≤5 seconds).','led-64x48':'Football Intro is authored for 96×48 boards. This venue size is not offered for this template (Is64x48=0).','led-64x32':'Football Intro is authored for 96×48 boards. This venue size is not offered for this template (Is64x32=0).'},
    tags:["football intro","zebbies all stars","zebbies all star","all-stars","all stars","all star","zebbies","heist","aurelia","american football","football","team intro","4 photos","four players","20 seconds","stadium","96x48","color themes","portrait motion","per-player identity","game night","collaboration","$30","background editable"]
  },
  christine: {
    id:"christine",
    name:"Christine",
    scope:"Club",
    venueIds:["zebbies-garden-washington-dc"],
    className:"celebration-media christine-template",
    category:"Zebbies",
    mediaMode:"Picture or 7-second trimmed video",
    supportsMedia:true,
    supportsImage:true,
    supportsVideo:true,
    maxVideoSeconds:7,
    defaultMediaFit:"contain",
    layout:"split-media",
    loopMediaWithText:true,
    floqrCardHandleLoop:true,
    identityRail:false,
    backgroundEditable:false,
    priceCents:3000,
    priceLabel:"$30",
    Is96x48:0,
    Is64x48:1,
    Is64x32:0,
    screenFormatIds:["led-64x48"],
    preferredFormatIds:["led-64x48"],
    primaryDisplayScreenFormatId:"led-64x48",
    defaultMain:"",
    defaultSub:"",
    lineCount:3,
    maxCharactersPerLine:16,
    maxMainCharacters:48,
    maxSubCharacters:22,
    description:"Zebbies Garden DC, 64×48 only. Loop a picture or a 7-second trimmed video with the shoutout text. The FloqR card shows FROM @handle on both frames.",
    howitWorks:{
      'led-96x48':'Christine is authored for 64×48 at Zebbies Garden only (Is96x48=0).',
      'led-64x48':'On 64×48, Christine loops a picture or a 7-second trimmed video with the ShoutOut text. A FloqR card shows FROM @handle on both frames.',
      'led-64x32':'Christine is authored for 64×48 at Zebbies Garden only (Is64x32=0).'
    },
    tags:["christine","zebbies","zebbies garden","64x48","video","photo","trimmed video","7 seconds","loop","handle","floqr card"]
  },
  shiloh: {
    id:'shiloh',
    name:'Shiloh',
    searchAliases:['shiloh','shiloh cat','aurelia cat','cat shoutout'],
    scope:'Club',
    venueIds:['temp-democlub-1'],
    className:'shiloh-cat',
    category:'Aurelia',
    mediaMode:'No image/video',
    supportsMedia:false,
    backgroundEditable:false,
    defaultBackgroundUrl:'./images/aurelia/shiloh-cat-background.jpg',
    fitTextToColumn:true,
    priceCents:3000,
    priceLabel:'$30',
    Is96x48:1, Is64x48:1, Is64x32:1,
    screenFormatIds:['led-96x48','led-64x48','led-64x32'],
    defaultMain:'',
    defaultSub:'',
    description:'Aurelia exclusive: Shiloh the cat sits on the left of the board while your ShoutOut glows in white on the dark side beside her. Emoji welcome. Sizes: 96×48, 64×48, 64×32 (the venue shows the sizes its boards support).',
    howitWorks:{
      'led-96x48':'On 96×48, Shiloh the cat sits on the left while your ShoutOut glows in white on the dark side. Emoji welcome. A FloqR card below always shows PRESENTED BY FloqMedia and, when opted in, alternates every 6 seconds with FROM @handle.',
      'led-64x48':'On 64×48, the same Shiloh composition scales to the 4:3 board — cat left, white ShoutOut text right, emoji welcome, FloqR card loop PRESENTED BY FloqMedia ↔ FROM @handle.',
      'led-64x32':'On 64×32, Shiloh uses the compact 2:1 LED with the cat on the left and ShoutOut text on the dark side; FloqR card stays with the 6-second PRESENTED BY / FROM @handle loop.'
    },
    tags:["shiloh","cat","kitty","aurelia","pet","cute","club exclusive","photo background","emoji","$30","96x48","64x48","64x32"]
  },
  // Design notes: .cursor/rules/design-notes-classic-halloween.mdc
  classicHalloween: {
    id:'classicHalloween',
    name:'Classic Halloween',
    searchAliases:['classic halloween','halloween','halloween shoutout','spooky','ghost shoutout'],
    scope:'Shared',
    seasonal:true,
    className:'classic-bw classic-halloween',
    category:'Seasonal',
    mediaMode:'No image/video',
    supportsMedia:false,
    backgroundEditable:false,
    allowEmoji:true,
    halloweenFinale:true,
    defaultBackgroundUrl:'./images/halloween/classic-halloween-2x1.svg',
    priceCents:1500,
    priceLabel:'$15',
    Is96x48:1, Is64x48:1, Is64x32:1,
    screenFormatIds:['led-96x48','led-64x48','led-64x32'],
    defaultMain:'HAPPY HALLOWEEN 🎃',
    defaultSub:'',
    lineCount:3,
    maxCharactersPerLine:16,
    maxMainCharacters:48,
    maxSubCharacters:20,
    identityRail:true,
    identityAnimation:'identity-loop',
    identityAnimationSeconds:6,
    description:'The classic three-line ShoutOut board on a moonlit graveyard with jack-o\'-lanterns. Emoji welcome. At the end of every message cycle, white ghosts burst out of a grave and rush toward the crowd while the Reaper rises and bats swarm. $15. Sizes: 96×48, 64×48, 64×32.',
    tags:["halloween","classic halloween","spooky","ghost","ghosts","graveyard","pumpkin","jack-o-lantern","reaper","bats","seasonal","classic","3 lines","emoji","$15","96x48","64x48","64x32"]
  },

  // Design notes: .cursor/rules/design-notes-baller-cards.mdc
  // Public: Baller's Alert only (Black Card / Black Card Amex removed from catalog).
  // Private Amex twin for Alert remains Master Admin + Aurelia only.
  ballersAlert: {
    id:'ballersAlert',
    name:"Baller's Alert",
    searchAliases:['ballers alert',"baller's alert",'baller alert','face card','black card photo','black card'],
    scope:'Shared',
    className:'baller-card baller-alert',
    category:'VIP',
    mediaMode:'Face photo required',
    supportsMedia:true,
    supportsImage:true,
    backgroundEditable:false,
    ballerCard:true,
    ballerAlert:true,
    ballerBrand:'ballers',
    requiresFacePhoto:true,
    defaultBackgroundUrl:'./images/baller/ballers-alert-2x1.png',
    backgroundUrlByFormat:{
      'led-96x48':'./images/baller/ballers-alert-2x1.png',
      'led-64x32':'./images/baller/ballers-alert-2x1.png',
      'led-64x48':'./images/baller/ballers-alert-4x3.png'
    },
    priceCents:10000,
    priceLabel:'$100',
    Is96x48:1, Is64x48:1, Is64x32:1,
    screenFormatIds:['led-96x48','led-64x48','led-64x32'],
    defaultMain:'',
    defaultSub:'',
    lineCount:2,
    maxCharactersPerLine:22,
    maxMainCharacters:28,
    maxSubCharacters:18,
    textProfileId:'ballerCard',
    description:"Baller's Express BUSINESS card with your face under the warrior helmet (helmet, rim, and chip stay). Valid Thru 12/50. Name/@handle + optional company (max 18, UPPERCASE). $100. All LED sizes.",
    howItWorks:"Upload photo → Photo library / files or Camera with face guide. Gemini isolates the person; place the face under the helmet with zoom/position. Add name or @handle and optional company (max 18, UPPERCASE), then pay $100.",
    tags:["baller's alert","face","photo","gemini","ai","vip","$100","96x48","64x48","64x32"]
  },
  ballersAlertAmex: {
    id:'ballersAlertAmex',
    name:"Baller's Alert (Amex)",
    searchAliases:['amex ballers alert','american express face card'],
    scope:'Club',
    venueIds:['temp-democlub-1'],
    masterAdminOnly:true,
    className:'baller-card baller-alert',
    category:'Aurelia Private',
    mediaMode:'Face photo required',
    supportsMedia:true,
    supportsImage:true,
    backgroundEditable:false,
    ballerCard:true,
    ballerAlert:true,
    ballerBrand:'amex',
    requiresFacePhoto:true,
    defaultBackgroundUrl:'./images/baller/ballers-alert-amex-2x1.png',
    backgroundUrlByFormat:{
      'led-96x48':'./images/baller/ballers-alert-amex-2x1.png',
      'led-64x32':'./images/baller/ballers-alert-amex-2x1.png',
      'led-64x48':'./images/baller/ballers-alert-amex-4x3.png'
    },
    priceCents:10000,
    priceLabel:'$100',
    Is96x48:1, Is64x48:1, Is64x32:1,
    screenFormatIds:['led-96x48','led-64x48','led-64x32'],
    defaultMain:'',
    defaultSub:'',
    lineCount:2,
    maxCharactersPerLine:22,
    maxMainCharacters:28,
    maxSubCharacters:18,
    textProfileId:'ballerCard',
    description:"PRIVATE — Master Admin + Aurelia only. Baller's Express BUSINESS package art with face under the warrior helmet; Valid Thru 12/50. $100.",
    tags:["amex","american express","baller's alert","private","master admin","aurelia","face","$100"]
  },
  luxury: { id:'luxury', name:'Luxury Gold', scope:'Shared', className:'gold', category:'VIP', mediaMode:'No image/video', supportsMedia:false, Is96x48:1, Is64x48:1, Is64x32:1, description:'Upscale nightlife ShoutOut for VIP tables and luxury nights. Locked text geometry with an always-on FloqR card.', howitWorks:{'led-96x48':'On 96×48, Luxury Night plays as a text ShoutOut on a three-line board (about 16 characters per line). A FloqR card below always shows PRESENTED BY FloqMedia and, when the patron opts in, alternates every 6 seconds with FROM @handle (display name, Instagram, or Mingl handle).','led-64x48':'On 64×48, Luxury Night plays as a text ShoutOut on a three-line board (about 16 characters per line). A FloqR card below always shows PRESENTED BY FloqMedia and, when the patron opts in, alternates every 6 seconds with FROM @handle.','led-64x32':'On 64×32, Luxury Night plays as a text ShoutOut on a tighter three-line board (about 10 characters per line). A FloqR card below always shows PRESENTED BY FloqMedia and, when the patron opts in, alternates every 6 seconds with FROM @handle.'}, tags:["luxury","gold","vip","premium","bottle service"] },
  corporate: { id:'corporate', name:'Corporate Event', scope:'Shared', className:'classic-bw', category:'Business', mediaMode:'No image/video', supportsMedia:false, Is96x48:1, Is64x48:1, Is64x32:1, description:'Corporate and brand-event ShoutOut on a classic board. Clean three-line message plus FloqR card branding.', howitWorks:{'led-96x48':'On 96×48, Corporate Event plays as a text ShoutOut on a three-line board (about 15 characters per line). A FloqR card below always shows PRESENTED BY FloqMedia and, when the patron opts in, alternates every 6 seconds with FROM @handle (display name, Instagram, or Mingl handle).','led-64x48':'On 64×48, Corporate Event plays as a text ShoutOut on a three-line board (about 16 characters per line). A FloqR card below always shows PRESENTED BY FloqMedia and, when the patron opts in, alternates every 6 seconds with FROM @handle.','led-64x32':'On 64×32, Corporate Event plays as a text ShoutOut on a tighter three-line board (about 10 characters per line). A FloqR card below always shows PRESENTED BY FloqMedia and, when the patron opts in, alternates every 6 seconds with FROM @handle.'}, tags:["corporate","business","company","brand","event"] },
  heistVaultNight: {
    id:'heistVaultNight',
    name:'Locked Up',
    scope:'Club',
    venueIds:['heist-washington-dc'],
    className:'classic-bw',
    category:'Heist Art',
    mediaMode:'No image/video',
    supportsMedia:false,
    backgroundEditable:false,
    textOverlay:true,
    frameOverlay:true,
    frameOverlayStyle:'css-heist',
    defaultFrameOverlayUrl:'',
    defaultBackgroundUrl:'./images/heist/heist-jail-bars.png',
    identityRail:true,
    identityAnimation:'identity-loop',
    identityAnimationSeconds:6,
    identityPhases:window.FLOQR_HEIST_IDENTITY_PHASES,
    messageDurationSeconds:20,
    brandSlideSeconds:8,
    priceCents:3000,
    priceLabel:'$30',
    Is96x48:1, Is64x48:1, Is64x32:1,
    screenFormatIds:['led-64x32','led-64x48','led-96x48'],
    defaultMain:'',
    defaultSub:'',
    lineCount:3,
    maxCharactersPerLine:14,
    maxMainCharacters:42,
    maxSubCharacters:28,
    description:'Heist DC exclusive: Jail Bars background with floating transparent framed text (3×14). The FloqR card cycles “Caught in a HEIST”, “Presented by FloqMedia”, “Powered by FloqR Social OS”, then “From @handle” when the patron shares one (6s each), and never disappears. After 20 seconds (24 with a handle) the board cuts to the HEIST logo over WASHINGTON DC (centered), then loops.', howitWorks:{'led-96x48':'On 96×48, Jail Bars background with floating transparent framed text (3×14). FloqR card cycles Caught in a HEIST → Presented by FloqMedia → Powered by FloqR Social OS → From @handle (6s each). After ~20–24s the board cuts to the HEIST logo over WASHINGTON DC, then loops.','led-64x48':'On 64×48, same Jail Bars + framed text (3×14) sequence and FloqR HEIST card cycle, scaled to the 4:3 board, then HEIST logo over WASHINGTON DC and loop.','led-64x32':'On 64×32, Jail Bars + framed text (3×14) on the compact LED with the same FloqR HEIST card cycle, logo sting, and loop.'},
    tags:["heist","locked up","jail","bars","heist art","noir","framed overlay","$30","64x32","nightlife","text overlay","club exclusive"]
  },
  heistPoliceCar: {
    id:'heistPoliceCar',
    name:'Police Car Arrest',
    scope:'Club',
    venueIds:['heist-washington-dc'],
    className:'classic-bw',
    category:'Heist Art',
    mediaMode:'No image/video',
    supportsMedia:false,
    backgroundEditable:false,
    textOverlay:true,
    frameOverlay:true,
    frameOverlayStyle:'css-heist',
    defaultFrameOverlayUrl:'',
    defaultBackgroundUrl:'./images/heist/heist-police-car.png',
    identityRail:true,
    identityAnimation:'identity-loop',
    identityAnimationSeconds:6,
    identityPhases:window.FLOQR_HEIST_IDENTITY_PHASES,
    messageDurationSeconds:20,
    brandSlideSeconds:8,
    priceCents:3000,
    priceLabel:'$30',
    Is96x48:1, Is64x48:1, Is64x32:1,
    screenFormatIds:['led-64x32','led-64x48','led-96x48'],
    defaultMain:'',
    defaultSub:'',
    lineCount:3,
    maxCharactersPerLine:14,
    maxMainCharacters:42,
    maxSubCharacters:28,
    description:'Heist DC exclusive: Police Car background with floating transparent framed text (3×14). The FloqR card cycles “Caught in a HEIST”, “Presented by FloqMedia”, “Powered by FloqR Social OS”, then “From @handle” when the patron shares one (6s each), and never disappears. After 20 seconds (24 with a handle) the board cuts to the HEIST logo over WASHINGTON DC (centered), then loops.', howitWorks:{'led-96x48':'On 96×48, Police Car background with floating transparent framed text (3×14). FloqR card cycles Caught in a HEIST → Presented by FloqMedia → Powered by FloqR Social OS → From @handle (6s each). After ~20–24s: HEIST logo over WASHINGTON DC, then loop.','led-64x48':'On 64×48, same Police Car + framed text sequence and FloqR HEIST card cycle on the 4:3 board, then logo sting and loop.','led-64x32':'On 64×32, Police Car + framed text on the compact LED with the same FloqR HEIST card cycle, logo sting, and loop.'},
    tags:["heist","police car arrest","police","cruiser","heist art","noir","framed overlay","$30","64x32","nightlife","text overlay","club exclusive"]
  },
  heistInterrogation: {
    id:'heistInterrogation',
    name:"I Aint No Snitch",
    scope:'Club',
    venueIds:['heist-washington-dc'],
    className:'classic-bw',
    category:'Heist Art',
    mediaMode:'No image/video',
    supportsMedia:false,
    backgroundEditable:false,
    textOverlay:true,
    frameOverlay:true,
    frameOverlayStyle:'css-heist',
    defaultFrameOverlayUrl:'',
    defaultBackgroundUrl:'./images/heist/heist-interrogation.png',
    identityRail:true,
    identityAnimation:'identity-loop',
    identityAnimationSeconds:6,
    identityPhases:window.FLOQR_HEIST_IDENTITY_PHASES,
    messageDurationSeconds:20,
    brandSlideSeconds:8,
    priceCents:3000,
    priceLabel:'$30',
    Is96x48:1, Is64x48:1, Is64x32:1,
    screenFormatIds:['led-64x32','led-64x48','led-96x48'],
    defaultMain:'',
    defaultSub:'',
    lineCount:3,
    maxCharactersPerLine:14,
    maxMainCharacters:42,
    maxSubCharacters:28,
    description:'Heist DC exclusive: Interrogation background with floating transparent framed text (3×14). The FloqR card cycles “Caught in a HEIST”, “Presented by FloqMedia”, “Powered by FloqR Social OS”, then “From @handle” when the patron shares one (6s each), and never disappears. After 20 seconds (24 with a handle) the board cuts to the HEIST logo over WASHINGTON DC (centered), then loops.', howitWorks:{'led-96x48':'On 96×48, Interrogation background with floating transparent framed text (3×14). FloqR card cycles Caught in a HEIST → Presented by FloqMedia → Powered by FloqR Social OS → From @handle (6s each). After ~20–24s: HEIST logo over WASHINGTON DC, then loop.','led-64x48':'On 64×48, same Interrogation + framed text sequence and FloqR HEIST card cycle on the 4:3 board, then logo sting and loop.','led-64x32':'On 64×32, Interrogation + framed text on the compact LED with the same FloqR HEIST card cycle, logo sting, and loop.'},
    tags:["heist","i aint no snitch","interrogation","handcuffs","heist art","noir","framed overlay","$30","64x32","nightlife","text overlay","club exclusive"]
  },
  heistVaultDollars: {
    id:'heistVaultDollars',
    name:'Tengo muchos dólares',
    searchAliases:['tengo mucho dolares','tengo muchos dolares','tengo mucho dollars','tengo muchos dollars'],
    moneyRain:true,
    moneyRainDelaySeconds:5,
    moneySplashSeconds:10,
    nameOnly:true,
    maxNameCharacters:14,
    typedLine:'Tengo muchos dólares... I just did a heist!',
    scope:'Club',
    venueIds:['heist-washington-dc'],
    className:'classic-bw',
    category:'Heist Art',
    mediaMode:'No image/video',
    supportsMedia:false,
    backgroundEditable:false,
    textOverlay:true,
    frameOverlay:true,
    frameOverlayStyle:'css-heist',
    defaultFrameOverlayUrl:'',
    defaultBackgroundUrl:'./images/heist/vault-night.jpg',
    identityRail:true,
    identityAnimation:'identity-loop',
    identityAnimationSeconds:6,
    identityPhases:window.FLOQR_HEIST_IDENTITY_PHASES,
    messageDurationSeconds:15,
    brandSlideSeconds:8,
    priceCents:3000,
    priceLabel:'$30',
    Is96x48:1, Is64x48:0, Is64x32:0,
    screenFormatIds:['led-96x48'],
    defaultMain:'',
    defaultSub:'',
    lineCount:3,
    maxCharactersPerLine:14,
    maxMainCharacters:42,
    maxSubCharacters:28,
    description:'Heist DC exclusive: the patron enters only a name or @handle (max 14). The board shows the name, then types “Tengo muchos dólares... I just did a heist!” one letter at a time over the vault. After 5 seconds the vault door blows open and novelty $100 bills splash behind the text for 10 seconds. The FloqR card cycles “Caught in a HEIST”, “Presented by FloqMedia”, “Powered by FloqR Social OS”, then “From @handle” when the patron shares one (6s each), and never disappears. Then the board shows the HEIST logo over WASHINGTON DC, centered, and the whole sequence loops (the splash replays every loop).', howitWorks:{'led-96x48':'On 96×48 only: patron enters a name/@handle (max 14). Board shows the name, types “Tengo muchos dólares... I just did a heist!”, vault door blows open with novelty $100 bills (~10s). FloqR card cycles HEIST branding ↔ From @handle (6s). Then HEIST logo over WASHINGTON DC and the sequence loops.','led-64x48':'Tengo muchos dólares is authored for 96×48 boards (Is64x48=0).','led-64x32':'Tengo muchos dólares is authored for 96×48 boards (Is64x32=0).'},
    tags:["heist","tengo muchos dolares","vault night","vault","heist art","noir","framed overlay","$30","96x48","nightlife","text overlay","club exclusive"]
  },
  /* Legacy alias — redirects old Courthouse / Red Lux links to Vault Night dollars template */
  heistRedLux: {
    id:'heistVaultDollars',
    name:'Tengo muchos dólares',
    moneyRain:true,
    moneyRainDelaySeconds:5,
    moneySplashSeconds:10,
    nameOnly:true,
    maxNameCharacters:14,
    typedLine:'Tengo muchos dólares... I just did a heist!',
    scope:'Club',
    venueIds:['heist-washington-dc'],
    className:'classic-bw',
    category:'Heist Art',
    mediaMode:'No image/video',
    supportsMedia:false,
    backgroundEditable:false,
    textOverlay:true,
    frameOverlay:true,
    frameOverlayStyle:'css-heist',
    defaultFrameOverlayUrl:'',
    defaultBackgroundUrl:'./images/heist/vault-night.jpg',
    identityRail:true,
    identityAnimation:'identity-loop',
    identityAnimationSeconds:6,
    identityPhases:window.FLOQR_HEIST_IDENTITY_PHASES,
    messageDurationSeconds:15,
    brandSlideSeconds:8,
    priceCents:3000,
    priceLabel:'$30',
    Is96x48:1, Is64x48:0, Is64x32:0,
    screenFormatIds:['led-96x48'],
    defaultMain:'',
    defaultSub:'',
    lineCount:3,
    maxCharactersPerLine:14,
    maxMainCharacters:42,
    maxSubCharacters:28,
    description:'Legacy alias for Tengo muchos dólares (Vault Night).',
    howitWorks:{
      'led-96x48':'Legacy alias for Tengo muchos dólares — same 96×48 vault typewriter + bill splash sequence and FloqR HEIST card cycle as heistVaultDollars.',
      'led-64x48':'Legacy alias — authored for 96×48 only (Is64x48=0).',
      'led-64x32':'Legacy alias — authored for 96×48 only (Is64x32=0).'
    },
    tags:["heist","alias","vault night"]
  },
  soccerJersey: {
    id:'soccerJersey',
    name:'Soccer Jersey',
    scope:'Shared',
    className:'soccer-jersey sports-jersey jersey-photo-back',
    category:'Sports',
    mediaMode:'No image/video',
    supportsMedia:false,
    backgroundEditable:false,
    textOverlay:true,
    layout:'soccer-jersey',
    identityRail:true,
    jerseyCssBack:false,
    jerseyOnHanger:false,
    jerseySilhouette:'short-sleeve',
    jerseyNameField:true,
    jerseyNumberField:true,
    jerseyNumberMaxChars:2,
    requiresTeamSelect:true,
    sport:'soccer',
    priceCents:3000,
    priceLabel:'$30',
    Is96x48:1, Is64x48:1, Is64x32:1,
    screenFormatIds:['led-64x32','led-64x48','led-96x48'],
    defaultMain:'NYX',
    defaultSub:'99',
    lineCount:1,
    maxCharactersPerLine:8,
    maxMainCharacters:8,
    maxSubCharacters:2,
    description:'$30 Soccer Jersey. Search a country or club (Tanzania, Chelsea…) to see that kit as it will look on the LED. Name max 8 characters on one line. Sizes: 96×48, 64×48, 64×32.',
    howitWorks:{
      'led-96x48':'On 96×48, the soccer jersey back fills the LED with name (max 8 characters) and number. A FloqR card below always shows PRESENTED BY FloqMedia and, when the patron opts in, alternates every 6 seconds with FROM @handle.',
      'led-64x48':'On 64×48, the same jersey back composition scales to the 4:3 board. Name stays one line (max 8 characters); FloqR card loops PRESENTED BY FloqMedia ↔ FROM @handle when opted in.',
      'led-64x32':'On 64×32, the jersey back uses the compact 2:1 LED. Name max 8 characters on one line; FloqR card stays on screen with the 6-second PRESENTED BY / FROM @handle loop when opted in.'
    },
    tags:["soccer","football","jersey","Sports","Jersey","Soccer","Country","Club","name","number","$30","shared","2026/27","team"]
  }
});


window.FLOQRTemplateCopy = window.FLOQRTemplateCopy || {
  description(template) {
    return String(template && template.description || "").trim();
  },
  /** Resolve howitWorks for a screen format (led-96x48 | led-64x48 | led-64x32). */
  howitWorks(template, formatId) {
    const hw = template && template.howitWorks;
    if (hw == null || hw === "") return "";
    if (typeof hw === "string") return String(hw).trim();
    const fid = String(formatId || "led-96x48");
    const canon = fid.startsWith("led-") ? fid : ({"96x48":"led-96x48","64x48":"led-64x48","64x32":"led-64x32"}[fid] || fid);
    return String(hw[canon] || hw["led-96x48"] || hw["led-64x48"] || hw["led-64x32"] || "").trim();
  }
};

window.SHOUTOUT_STANDARD_TEMPLATE_IDS = ['blackwhite','birthdayMedia','anniversaryMedia','engagementMedia','fianceMedia','car','summer','champagne','beach','graduation','wedding','sports','luxury','corporate','soccerJersey','classicHalloween','ballersAlert'];

window.FLOQR_DISPLAY_FORMATS = {
  "led-96x48": {id:"led-96x48", label:"P1.56 — 96 × 48 cm", widthCm:96, heightCm:48, pixelPitchMm:1.56, pixelWidth:624, pixelHeight:312, aspectRatio:"2 / 1", tags:["P1.56","96x48cm","624x312","2:1"]},
  "led-64x48": {id:"led-64x48", label:"P1.56 — 64 × 48 cm", widthCm:64, heightCm:48, pixelPitchMm:1.56, pixelWidth:416, pixelHeight:312, aspectRatio:"4 / 3", tags:["P1.56","64x48cm","416x312","4:3"]},
  "led-64x32": {id:"led-64x32", label:"P1.56 — 64 × 32 cm", widthCm:64, heightCm:32, pixelPitchMm:1.56, pixelWidth:416, pixelHeight:208, aspectRatio:"2 / 1", tags:["P1.56","64x32cm","416x208","2:1"]}
};
window.FLOQR_DEFAULT_DISPLAY_FORMAT_IDS = ["led-96x48", "led-64x48", "led-64x32"];

/* v29.08.4: display-aware text contracts. Limits are readability ceilings, not targets. */
window.FLOQR_TEMPLATE_TEXT_PROFILES = {
  /* Caps sized for Papi HD P1.56 boards readable at ~1–3 m (letter height ≥ ~15 mm @ 3 m). */
  full: {
    label:"Full-screen message",
    formats:{
      "led-96x48": {supported:true,lineCount:3,maxCharactersPerLine:16,maxMainCharacters:48,maxSubCharacters:28,minimumFontPixels:58},
      "led-64x48": {supported:true,lineCount:3,maxCharactersPerLine:10,maxMainCharacters:30,maxSubCharacters:22,minimumFontPixels:58,advice:"64×48 full-screen: max 10 characters per line (30 total) for 1–3 m readability."},
      "led-64x32": {supported:true,lineCount:3,maxCharactersPerLine:10,maxMainCharacters:30,maxSubCharacters:16,minimumFontPixels:28,advice:"64×32 LED safe area: keep lines ≤10 characters so text does not clip."}
    }
  },
  classicBoard: {
    label:"Three-line classic board",
    formats:{
      "led-96x48": {supported:true,lineCount:3,maxCharactersPerLine:15,maxMainCharacters:45,maxSubCharacters:20,minimumFontPixels:52},
      "led-64x48": {supported:true,lineCount:3,maxCharactersPerLine:12,maxMainCharacters:36,maxSubCharacters:18,minimumFontPixels:46,advice:"64×48 classic board: max 12 characters per line (36 total) for 1–3 m readability."},
      "led-64x32": {supported:true,lineCount:3,maxCharactersPerLine:10,maxMainCharacters:30,maxSubCharacters:14,minimumFontPixels:28,advice:"64×32 LED safe area: keep lines ≤10 characters; FloqR card stays PRESENTED BY FloqMedia when no handle is shared."}
    }
  },
  christine: {
    label:"Christine media then message",
    formats:{
      "led-96x48": {supported:false,lineCount:0,maxCharactersPerLine:0,maxMainCharacters:0,maxSubCharacters:0,minimumFontPixels:0,advice:"Christine is a 64×48 template."},
      "led-64x48": {supported:true,lineCount:3,maxCharactersPerLine:16,maxMainCharacters:48,maxSubCharacters:22,minimumFontPixels:40},
      "led-64x32": {supported:false,lineCount:0,maxCharactersPerLine:0,maxMainCharacters:0,maxSubCharacters:0,minimumFontPixels:0,advice:"Christine is a 64×48 template."}
    }
  },
  splitMedia: {
    label:"Media and message split",
    formats:{
      "led-96x48": {supported:true,lineCount:3,maxCharactersPerLine:10,maxMainCharacters:30,maxSubCharacters:20,minimumFontPixels:44},
      "led-64x48": {supported:true,lineCount:3,maxCharactersPerLine:10,maxMainCharacters:30,maxSubCharacters:18,minimumFontPixels:40},
      "led-64x32": {supported:true,lineCount:3,maxCharactersPerLine:10,maxMainCharacters:30,maxSubCharacters:16,minimumFontPixels:32}
    }
  },
  car: {
    label:"Illustrated car message",
    formats:{
      "led-96x48": {supported:true,lineCount:2,maxCharactersPerLine:14,maxMainCharacters:28,maxSubCharacters:22,minimumFontPixels:58},
      "led-64x48": {supported:true,lineCount:2,maxCharactersPerLine:10,maxMainCharacters:20,maxSubCharacters:18,minimumFontPixels:58},
      "led-64x32": {supported:true,lineCount:2,maxCharactersPerLine:12,maxMainCharacters:24,maxSubCharacters:16,minimumFontPixels:38}
    }
  },
  footballIntro: {
    label:"Football Intro four-player sequence",
    formats:{
      "led-96x48": {supported:true,lineCount:2,maxCharactersPerLine:14,maxMainCharacters:28,maxSubCharacters:20,stadiumLineCount:3,stadiumCharactersPerLine:18,maxStadiumCharacters:54,maxPlayerNameCharacters:14,minimumFontPixels:58,skipFinaleLineup:false},
      "led-64x48": {supported:true,lineCount:2,maxCharactersPerLine:10,maxMainCharacters:20,maxSubCharacters:16,stadiumLineCount:3,stadiumCharactersPerLine:12,maxStadiumCharacters:36,maxPlayerNameCharacters:10,minimumFontPixels:54,skipFinaleLineup:false},
      "led-64x32": {supported:true,lineCount:2,maxCharactersPerLine:10,maxMainCharacters:20,maxSubCharacters:14,stadiumLineCount:2,stadiumCharactersPerLine:12,maxStadiumCharacters:24,maxPlayerNameCharacters:8,minimumFontPixels:38,skipFinaleLineup:true,advice:"Reduced Football Intro layout: no finale lineup; stadium message stays visible longer."}
    }
  },
  textOverlayFrame: {
    label:"Framed transparent text overlay",
    formats:{
      "led-96x48": {supported:true,lineCount:3,maxCharactersPerLine:16,maxMainCharacters:48,maxSubCharacters:20,minimumFontPixels:44},
      "led-64x48": {supported:true,lineCount:3,maxCharactersPerLine:14,maxMainCharacters:42,maxSubCharacters:18,minimumFontPixels:40},
      "led-64x32": {supported:true,lineCount:3,maxCharactersPerLine:14,maxMainCharacters:42,maxSubCharacters:14,minimumFontPixels:28,advice:"64×32 LED framed overlay: up to 3 lines, 14 characters per line (42 total)."}
    }
  },
  soccerJersey: {
    label:"Sports jersey country/club + name + mark",
    formats:{
      "led-96x48": {supported:true,lineCount:1,maxCharactersPerLine:8,maxMainCharacters:8,maxSubCharacters:2,minimumFontPixels:40,mainTextSizePercent:16.2,subTextSizePercent:64,teamTextSizePercent:7.2},
      "led-64x48": {supported:true,lineCount:1,maxCharactersPerLine:8,maxMainCharacters:8,maxSubCharacters:2,minimumFontPixels:38,mainTextSizePercent:16.2,subTextSizePercent:64,teamTextSizePercent:7.2},
      "led-64x32": {supported:true,lineCount:1,maxCharactersPerLine:8,maxMainCharacters:8,maxSubCharacters:2,minimumFontPixels:32,mainTextSizePercent:15.3,subTextSizePercent:56,teamTextSizePercent:6.8}
    }
  },
  nflJersey: {
    label:"NFL jersey dual layout — shoutout copy + jersey name/mark",
    formats:{
      "led-96x48": {supported:true,lineCount:4,maxCharactersPerLine:16,maxMainCharacters:64,maxSubCharacters:2,minimumFontPixels:32,mainTextSizePercent:8.5,subTextSizePercent:48,jerseyNameMax:8,jerseyNumberMax:2},
      "led-64x48": {supported:true,lineCount:4,maxCharactersPerLine:16,maxMainCharacters:64,maxSubCharacters:2,minimumFontPixels:30,mainTextSizePercent:8.5,subTextSizePercent:48,jerseyNameMax:8,jerseyNumberMax:2},
      "led-64x32": {supported:true,lineCount:3,maxCharactersPerLine:16,maxMainCharacters:48,maxSubCharacters:2,minimumFontPixels:26,mainTextSizePercent:9,subTextSizePercent:48,jerseyNameMax:8,jerseyNumberMax:2}
    }
  },
  ballerCard: {
    label:"Baller's Express metal card — name + company",
    formats:{
      "led-96x48": {supported:true,lineCount:2,maxCharactersPerLine:22,maxMainCharacters:28,maxSubCharacters:18,minimumFontPixels:36,mainTextSizePercent:5.2,subTextSizePercent:3.6},
      "led-64x48": {supported:true,lineCount:2,maxCharactersPerLine:18,maxMainCharacters:22,maxSubCharacters:18,minimumFontPixels:32,mainTextSizePercent:4.8,subTextSizePercent:3.4},
      "led-64x32": {supported:true,lineCount:2,maxCharactersPerLine:18,maxMainCharacters:22,maxSubCharacters:18,minimumFontPixels:28,mainTextSizePercent:5.0,subTextSizePercent:3.5}
    }
  }
};

window.FLOQRScreenDatapoints = {
  version: "29.09.120",
  legacyP125Ids: {
    "p125-96x48": "led-96x48",
    "p125-64x48": "led-64x48",
    "p125-64x32": "led-64x32"
  },
  sizes: [
    {family: "96x48", led: "led-96x48", isKey: "Is96x48", venueKey: "VenueSupports96x48"},
    {family: "64x48", led: "led-64x48", isKey: "Is64x48", venueKey: "VenueSupports64x48"},
    {family: "64x32", led: "led-64x32", isKey: "Is64x32", venueKey: "VenueSupports64x32"}
  ],
  canonicalFormatId(formatId = "") {
    const raw = String(formatId || "").trim().toLowerCase();
    if (!raw) return "";
    if (this.legacyP125Ids[raw]) return this.legacyP125Ids[raw];
    if (raw.startsWith("p125-")) return raw.replace(/^p125-/, "led-");
    const row = this.sizes.find(size => raw === size.led || raw.endsWith(size.family));
    if (row) return row.led;
    if ((window.FLOQR_DISPLAY_FORMATS || {})[raw]) return raw;
    return "";
  },
  matchesFamily(formatId = "", size = {}) {
    const raw = String(formatId || "").trim().toLowerCase();
    if (!raw || !size?.family) return false;
    if (raw === size.led || raw.endsWith(size.family)) return true;
    const legacy = this.legacyP125Ids[raw] || (raw.startsWith("p125-") ? raw.replace(/^p125-/, "led-") : "");
    return legacy === size.led;
  },
  hasExplicit(record = {}, keyName = "venueKey") {
    return this.sizes.some(size => {
      const value = record[size[keyName]];
      return value === 0 || value === 1 || value === "0" || value === "1";
    });
  },
  flagsFromLedIds(ids = [], keyName = "venueKey") {
    const listed = (Array.isArray(ids) ? ids : []).map(String);
    const next = {};
    this.sizes.forEach(size => {
      next[size[keyName]] = listed.some(id => this.matchesFamily(id, size)) ? 1 : 0;
    });
    return next;
  },
  as01(value, fallback = 0) {
    if (value === 1 || value === "1" || value === true) return 1;
    if (value === 0 || value === "0" || value === false) return 0;
    return fallback;
  },
  familyOf(formatId = "") {
    const raw = String(formatId || "").toLowerCase();
    const row = this.sizes.find(size => this.matchesFamily(raw, size));
    return row ? row.family : "";
  },
  sizeByFamily(family = "") {
    return this.sizes.find(size => size.family === family) || null;
  },
  templateFormatIds(template = {}) {
    return this.sizes.flatMap(size => this.as01(template[size.isKey]) === 1 ? [size.led] : []);
  },
  venueLedIds(venue = {}) {
    return this.sizes.flatMap(size => this.as01(venue[size.venueKey]) === 1 ? [size.led] : []);
  },
  overlappingFormatIds(template = {}, venue = {}) {
    return this.sizes.flatMap(size => (
      this.as01(template[size.isKey]) === 1 && this.as01(venue[size.venueKey]) === 1 ? [size.led] : []
    ));
  },
  templateFitsVenue(template = {}, venue = {}) {
    return this.sizes.some(size => this.as01(template[size.isKey]) === 1 && this.as01(venue[size.venueKey]) === 1);
  },
  applyTemplate(template = {}) {
    const listed = Array.isArray(template.screenFormatIds) ? template.screenFormatIds.map(String) : [];
    const explicit = this.hasExplicit(template, "isKey");
    this.sizes.forEach(size => {
      if (explicit) {
        template[size.isKey] = this.as01(template[size.isKey], 0);
        return;
      }
      const listedHit = !listed.length || listed.some(id => this.matchesFamily(id, size));
      const layoutOk = window.FLOQRTextLayout?.resolve?.(template, size.led)?.supported !== false;
      template[size.isKey] = listedHit && layoutOk ? 1 : 0;
    });
    template.screenFormatIds = this.templateFormatIds(template);
    return template;
  },
  applyVenue(venue = {}) {
    const listed = Array.isArray(venue.displayScreenFormatIds) ? venue.displayScreenFormatIds.map(String) : [];
    const explicit = this.hasExplicit(venue, "venueKey");
    this.sizes.forEach(size => {
      if (explicit) {
        venue[size.venueKey] = this.as01(venue[size.venueKey], 0);
        return;
      }
      venue[size.venueKey] = listed.some(id => this.matchesFamily(id, size)) ? 1 : 0;
    });
    if (!explicit && !listed.length) {
      this.sizes.forEach(size => { venue[size.venueKey] = 1; });
    }
    venue.displayScreenFormatIds = this.sizes.filter(size => venue[size.venueKey] === 1).map(size => size.led);
    venue.primaryDisplayScreenFormatId = this.canonicalFormatId(venue.primaryDisplayScreenFormatId);
    venue.secondaryDisplayScreenFormatId = this.canonicalFormatId(venue.secondaryDisplayScreenFormatId);
    if (venue.primaryDisplayScreenFormatId && !venue.displayScreenFormatIds.includes(venue.primaryDisplayScreenFormatId)) {
      venue.primaryDisplayScreenFormatId = venue.displayScreenFormatIds[0] || "led-96x48";
    }
    if (venue.secondaryDisplayScreenFormatId && venue.displayScreenFormatIds.length && !venue.displayScreenFormatIds.includes(venue.secondaryDisplayScreenFormatId)) {
      venue.secondaryDisplayScreenFormatId = venue.primaryDisplayScreenFormatId || venue.displayScreenFormatIds[0] || "";
    }
    if (!venue.primaryDisplayScreenFormatId) {
      venue.primaryDisplayScreenFormatId = venue.displayScreenFormatIds[0] || "led-96x48";
    }
    if (!venue.secondaryDisplayScreenFormatId) {
      venue.secondaryDisplayScreenFormatId = venue.primaryDisplayScreenFormatId;
    }
    return venue;
  },
  venueFirestoreFields(venue = {}) {
    this.applyVenue(venue);
    return {
      VenueSupports96x48: venue.VenueSupports96x48,
      VenueSupports64x48: venue.VenueSupports64x48,
      VenueSupports64x32: venue.VenueSupports64x32,
      displayScreenFormatIds: venue.displayScreenFormatIds,
      primaryDisplayScreenFormatId: venue.primaryDisplayScreenFormatId,
      secondaryDisplayScreenFormatId: venue.secondaryDisplayScreenFormatId
    };
  },
  templateFirestoreFields(template = {}) {
    this.applyTemplate(template);
    return {
      Is96x48: template.Is96x48,
      Is64x48: template.Is64x48,
      Is64x32: template.Is64x32,
      screenFormatIds: template.screenFormatIds
    };
  },
  resolvePlaybackFormat({venue = {}, template = {}, shoutout = {}, board = "primary"} = {}) {
    this.applyVenue(venue);
    this.applyTemplate(template);
    const assigned = this.canonicalFormatId(board === "secondary"
      ? (venue.secondaryDisplayScreenFormatId || venue.primaryDisplayScreenFormatId)
      : (venue.primaryDisplayScreenFormatId || venue.displayScreenFormatIds?.[0]));
    const overlap = this.overlappingFormatIds(template, venue);
    const item = this.canonicalFormatId(shoutout.screenFormatId || "");
    const itemFamily = this.familyOf(item);
    const boardFamily = this.familyOf(assigned);
    const pickFamily = family => overlap.find(id => id === item && this.familyOf(id) === family)
      || overlap.find(id => id === assigned && this.familyOf(id) === family)
      || overlap.find(id => this.familyOf(id) === family);
    if (itemFamily && itemFamily === boardFamily && this.as01(template[`Is${itemFamily}`]) === 1 && this.as01(venue[`VenueSupports${itemFamily}`]) === 1) {
      return pickFamily(itemFamily) || assigned || overlap[0] || "led-96x48";
    }
    if (boardFamily && this.as01(template[`Is${boardFamily}`]) === 1 && this.as01(venue[`VenueSupports${boardFamily}`]) === 1) {
      return pickFamily(boardFamily) || assigned || overlap[0] || "led-96x48";
    }
    return overlap[0] || assigned || "led-96x48";
  },
  classify(template = {}) {
    this.applyTemplate(template);
    const kind = window.FLOQRTextLayout?.profileId?.(template) || "full";
    const profile = window.FLOQR_TEMPLATE_TEXT_PROFILES?.[kind] || {};
    template.templateKind = kind;
    template.templateKindLabel = profile.label || kind;
    template.category = template.category || "Nightclub";
    template.mediaMode = template.mediaMode || (template.supportsMedia ? "Image/video placeholder" : "No image/video");
    return template;
  },
  catalogRows(templates = {}, venue = null) {
    if (venue) this.applyVenue(venue);
    return Object.entries(templates || {})
      .filter(([key, row]) => row && String(row.id || key) === key && String(row.status || "active") !== "deleted")
      .map(([key, raw]) => {
        const template = this.classify({...raw, id: raw.id || key});
        return {
          ...template,
          catalogKey: key,
          fitsVenue: venue ? this.templateFitsVenue(template, venue) : true
        };
      })
      .sort((a, b) => String(a.name || a.id).localeCompare(String(b.name || b.id)));
  },
  mergeCatalog(packaged = {}, storedRows = []) {
    const map = {};
    Object.entries(packaged || {}).forEach(([id, row]) => {
      if (row && String(row.id || id) === id) map[id] = this.classify({...row, id});
    });
    (storedRows || []).forEach(row => {
      const id = row.id;
      if (!id) return;
      map[id] = this.classify({...(map[id] || {}), ...row, id});
    });
    return map;
  },
  catalogReportHtml({templates = {}, venue = null, showVenueColumn = false} = {}) {
    const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[c]));
    const flag = value => this.as01(value) === 1
      ? `<span class="flag-1">1</span>`
      : `<span class="flag-0">0</span>`;
    const rows = this.catalogRows(templates, venue);
    const kindCounts = {};
    const sizeCounts = {Is96x48: 0, Is64x48: 0, Is64x32: 0};
    rows.forEach(row => {
      kindCounts[row.templateKindLabel] = (kindCounts[row.templateKindLabel] || 0) + 1;
      if (row.Is96x48 === 1) sizeCounts.Is96x48 += 1;
      if (row.Is64x48 === 1) sizeCounts.Is64x48 += 1;
      if (row.Is64x32 === 1) sizeCounts.Is64x32 += 1;
    });
    const available = venue ? rows.filter(row => row.fitsVenue) : rows;
    const blocked = venue ? rows.filter(row => !row.fitsVenue) : [];
    const kindRows = Object.entries(kindCounts).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    const summary = `<div class="report-table">
      <div><span>Catalog templates</span><strong>${rows.length}</strong></div>
      <div><span>Is96x48 = 1</span><strong>${sizeCounts.Is96x48}</strong></div>
      <div><span>Is64x48 = 1</span><strong>${sizeCounts.Is64x48}</strong></div>
      <div><span>Is64x32 = 1</span><strong>${sizeCounts.Is64x32}</strong></div>
      ${venue ? `<div><span>Available at this venue</span><strong>${available.length}</strong></div>
      <div><span>Hidden (no overlapping screen)</span><strong>${blocked.length}</strong></div>` : ""}
      ${kindRows.map(([label, count]) => `<div><span>${esc(label)}</span><strong>${count}</strong></div>`).join("")}
    </div>`;
    const sizeLists = this.sizes.map(size => {
      const list = rows.filter(row => row[size.isKey] === 1).map(row => row.name || row.id);
      return `<div><span>${esc(size.isKey)} templates</span><strong>${esc(list.join(", ") || "none")}</strong></div>`;
    }).join("");
    const venueCol = showVenueColumn ? "<th>At this venue</th>" : "";
    const body = rows.map(row => `<tr>
      <td>${esc(row.name || row.id)}</td>
      <td><code>${esc(row.id)}</code></td>
      <td>${esc(row.templateKindLabel)}</td>
      <td>${esc(row.category || "—")}</td>
      <td>${esc(row.scope || "Shared")}</td>
      <td>${esc(row.mediaMode || "—")}</td>
      <td>${flag(row.Is96x48)}</td>
      <td>${flag(row.Is64x48)}</td>
      <td>${flag(row.Is64x32)}</td>
      ${showVenueColumn ? `<td>${row.fitsVenue ? "Offered" : "Hidden"}</td>` : ""}
    </tr>`).join("");
    return `${summary}
      <div class="report-table" style="margin-top:12px">${sizeLists}</div>
      <div class="template-catalog-scroll">
        <table class="template-catalog-table">
          <thead><tr>
            <th>Template</th><th>ID</th><th>Type</th><th>Category</th><th>Scope</th><th>Media</th>
            <th>Is96x48</th><th>Is64x48</th><th>Is64x32</th>${venueCol}
          </tr></thead>
          <tbody>${body}</tbody>
        </table>
      </div>`;
  },
  canvasFlags(formatId = "") {
    const family = this.familyOf(formatId);
    return {
      is96x48: family === "96x48" ? "1" : "0",
      is64x48: family === "64x48" ? "1" : "0",
      is64x32: family === "64x32" ? "1" : "0"
    };
  }
};

window.FLOQRTextLayout = {
  version:"29.09.31",
  profileId(template = {}) {
    const id = String(template.id || "");
    if (template.layout === "nfl-jersey" || (template.sport === "nfl" && template.nflDualLayout) || /^nfl/i.test(id) && template.nflDualLayout) return "nflJersey";
    if (template.layout === "soccer-jersey" || /^(soccer|nba|nfl)/i.test(id) || template.jerseyNumberField) return "soccerJersey";
    if (template.textOverlay === true) return "textOverlayFrame";
    if (id === "blackwhite" || template.className === "classic-bw" || template.identityRail === true) return "classicBoard";
    if (id === "christine" || template.loopMediaWithText === true) return "christine";
    if (id === "zebbiesFootballTeamIntro" || template.layout === "football-team-intro") return "footballIntro";
    if (id === "car" || template.className === "car") return "car";
    if (template.layout === "split-media") return "splitMedia";
    return String(template.textProfileId || "full");
  },
  resolve(templateOrId = {}, formatId = "") {
    const template = typeof templateOrId === "string" ? (window.SHOUTOUT_TEMPLATES?.[templateOrId] || {id:templateOrId}) : (templateOrId || {});
    const rawFormatId = String(formatId || template.screenFormatIds?.[0] || window.FLOQR_DEFAULT_DISPLAY_FORMAT_IDS?.[0] || "led-96x48");
    const resolvedFormatId = window.FLOQRScreenDatapoints?.canonicalFormatId?.(rawFormatId) || rawFormatId.replace(/^p125-/, "led-");
    const profileId = this.profileId(template);
    const profile = window.FLOQR_TEMPLATE_TEXT_PROFILES[profileId] || window.FLOQR_TEMPLATE_TEXT_PROFILES.full;
    const rule = profile.formats[resolvedFormatId] || {supported:false,lineCount:0,maxCharactersPerLine:0,maxMainCharacters:0,maxSubCharacters:0,minimumFontPixels:0,advice:"This template has no reviewed text layout for the selected display."};
    return {
      ...rule,
      templateId:String(template.id || ""),
      templateName:String(template.name || template.id || "Template"),
      formatId:resolvedFormatId,
      formatLabel:String(window.FLOQR_DISPLAY_FORMATS?.[resolvedFormatId]?.label || resolvedFormatId),
      profileId,
      profileLabel:profile.label,
      mainTextSizePercent:Number(rule.mainTextSizePercent || 20.8),
      subTextSizePercent:Number(rule.subTextSizePercent || 7.8),
      teamTextSizePercent:Number(rule.teamTextSizePercent || 7.2),
      main:Number(rule.maxMainCharacters || 0),
      sub:Number(rule.maxSubCharacters || 0),
      total:Number(rule.maxMainCharacters || 0),
      perLine:Number(rule.maxCharactersPerLine || 0),
      jerseyNameMax:Number(rule.jerseyNameMax || 8),
      jerseyNumberMax:Number(rule.jerseyNumberMax || 2),
      textScale:1.3
    };
  },
  supportedFormatIds(templateOrId = {}, candidates = window.FLOQR_DEFAULT_DISPLAY_FORMAT_IDS || []) {
    return candidates.filter(formatId => this.resolve(templateOrId, formatId).supported);
  }
};

window.FLOQRTemplatePatronInputs = {
  // Firestore keys collectableInput1 … collectableInputN (N = collectableInputCount).
  MAX_SLOTS: 16,
  FIELD_ASK: {
    club: "Which venue should this ShoutOut play on?",
    message: "What should the shoutout text say on the sign?",
    handle: "Include your @handle on the FloqR card?",
    media: "Add a photo or video, or keep this a text sign?",
    jerseyTeamId: "Which country or club kit should the jersey use?",
    jerseyName: "What name goes on the jersey back?",
    jerseyNumber: "What number goes on the jersey?",
    playerName: "What name should the sign show?",
    facePhoto: "Baller's Alert needs a face photo. Open compose to add it, or send an https photo URL.",
    teamPhotos: "Football Intro needs four player photos. Open compose to add them.",
    company: "Optional company line on the card?",
    compose: "That board needs a photo on compose. Open ShoutOut compose to finish it, or reply with an https photo URL."
  },
  familyOf(template = {}) {
    const t = template || {};
    const id = String(t.id || t.templateId || "");
    if (t.nameOnly === true || id === "heistVaultDollars" || id === "heistRedLux") return "nameOnly";
    if (t.layout === "football-team-intro" || id === "zebbiesFootballTeamIntro") return "footballIntro";
    if (t.requiresFacePhoto === true || t.ballerAlert === true || /^ballersAlert/i.test(id)) return "ballersAlert";
    if (t.jerseyNameField === true || t.layout === "soccer-jersey" || t.layout === "nfl-jersey" || /^(soccer|nba|nfl)/i.test(id)) {
      return "soccerJersey";
    }
    if (t.supportsMedia === true || t.supportsImage === true || t.supportsVideo === true || t.layout === "split-media") {
      return "splitMedia";
    }
    return "classicBoard";
  },
  lists: {
    classicBoard: {required: ["club", "message"], optional: ["handle"]},
    splitMedia: {required: ["club", "message", "media"], optional: ["handle"]},
    soccerJersey: {required: ["club", "jerseyTeamId", "jerseyName", "jerseyNumber"], optional: ["handle", "message"]},
    nameOnly: {required: ["club", "playerName"], optional: ["handle"]},
    ballersAlert: {required: ["club", "facePhoto", "playerName"], optional: ["company", "handle"]},
    footballIntro: {required: ["club", "teamPhotos"], optional: ["message", "handle"]}
  },
  parseSlot(raw, index) {
    if (raw == null || raw === "") return null;
    if (typeof raw === "string") {
      const parts = raw.split("|");
      const fieldId = String(parts[0] || "").trim();
      if (!fieldId) return null;
      const required = parts[1] === "0" || parts[1] === "optional" ? 0 : 1;
      return {index, fieldId, required, prompt: parts.slice(2).join("|") || this.FIELD_ASK[fieldId] || ""};
    }
    if (typeof raw !== "object") return null;
    const fieldId = String(raw.fieldId || raw.field || raw.id || raw.key || "").trim();
    if (!fieldId) return null;
    const required = raw.optional === true || raw.required === 0 || raw.required === "0" ? 0 : 1;
    return {index, fieldId, required, prompt: String(raw.prompt || raw.label || this.FIELD_ASK[fieldId] || "").trim()};
  },
  slotsFrom(template = {}) {
    const t = template || {};
    const declared = Number(t.collectableInputCount);
    const max = declared > 0 ? Math.min(this.MAX_SLOTS, declared) : this.MAX_SLOTS;
    const slots = [];
    for (let i = 1; i <= max; i++) {
      const parsed = this.parseSlot(t["collectableInput" + i], i);
      if (!parsed) {
        if (declared > 0) continue;
        break;
      }
      slots.push(parsed);
    }
    if (slots.length) return slots;
    const lists = (t.patronInputs && Array.isArray(t.patronInputs.required))
      ? t.patronInputs
      : (this.lists[this.familyOf(t)] || this.lists.classicBoard);
    const seeded = [];
    const seen = new Set();
    (lists.required || []).forEach(id => {
      if (!id || seen.has(id)) return;
      seen.add(id);
      seeded.push({fieldId: id, required: 1, prompt: this.FIELD_ASK[id] || ""});
    });
    (lists.optional || []).forEach(id => {
      if (!id || seen.has(id)) return;
      seen.add(id);
      seeded.push({fieldId: id, required: 0, prompt: this.FIELD_ASK[id] || ""});
    });
    return seeded;
  },
  stampTemplate(template = {}) {
    const t = template || {};
    const slots = this.slotsFrom(t);
    const clearUntil = Math.max(Number(t.collectableInputCount) || 0, slots.length, this.MAX_SLOTS);
    for (let i = 1; i <= clearUntil; i++) delete t["collectableInput" + i];
    t.collectableInputCount = slots.length;
    slots.forEach((slot, idx) => {
      t["collectableInput" + (idx + 1)] = {
        fieldId: slot.fieldId,
        required: slot.required ? 1 : 0,
        prompt: slot.prompt || this.FIELD_ASK[slot.fieldId] || ""
      };
    });
    t.patronInputs = {
      required: slots.filter(slot => slot.required === 1).map(slot => slot.fieldId),
      optional: slots.filter(slot => slot.required !== 1).map(slot => slot.fieldId)
    };
    t.patronInputFamily = this.familyOf(t);
    return t;
  },
  forTemplate(template = {}) {
    const stamped = this.stampTemplate(Object.assign({}, template));
    return stamped.patronInputs;
  }
};

Object.entries(window.SHOUTOUT_TEMPLATES || {}).forEach(([key, template]) => {
  const normalizeModifiable = (row) => {
    if (row.IsModifiable === 0 || row.IsModifiable === false) {
      row.IsModifiable = 0;
      row.backgroundEditable = false;
    } else if (row.IsModifiable === 1 || row.IsModifiable === true) {
      row.IsModifiable = 1;
      row.backgroundEditable = row.backgroundEditable !== false;
    } else {
      row.backgroundEditable = row.backgroundEditable !== false;
      row.IsModifiable = row.backgroundEditable ? 1 : 0;
    }
  };
  if (String(template.id || key) !== key) {
    template.catalogKey = key;
    template.aliasOf = template.aliasOf || template.id;
    normalizeModifiable(template);
    return;
  }
  window.FLOQRScreenDatapoints.classify(template);
  window.FLOQRTemplatePatronInputs.stampTemplate(template);
  template.textProfileId = template.templateKind;
  template.textLayoutVersion = window.FLOQRTextLayout.version;
  template.textCompatibleScreenFormatIds = window.FLOQRScreenDatapoints.templateFormatIds(template);
  const primaryTextRule = window.FLOQRTextLayout.resolve(template, template.textCompatibleScreenFormatIds[0] || template.screenFormatIds[0]);
  template.maxMainCharacters = primaryTextRule.main;
  template.maxSubCharacters = primaryTextRule.sub;
  template.lineCount = primaryTextRule.lineCount;
  template.maxCharactersPerLine = primaryTextRule.perLine;
  template.tags = Array.from(new Set([...(template.tags || []), ...template.screenFormatIds.flatMap(id => window.FLOQR_DISPLAY_FORMATS[id]?.tags || [])]));
  template.status = template.status || "active";
  // Background / variant reuse: IsModifiable is the public datapoint (0|1). Mirror backgroundEditable.
  normalizeModifiable(template);
  template.mainTextSizePercent = primaryTextRule.mainTextSizePercent;
  template.subTextSizePercent = primaryTextRule.subTextSizePercent;
});

window.FLOQRTemplateFlags = {
  isModifiable(templateOrId) {
    const row = typeof templateOrId === "string"
      ? (window.SHOUTOUT_TEMPLATES?.[templateOrId] || {})
      : (templateOrId || {});
    if (row.IsModifiable === 0 || row.IsModifiable === false) return false;
    if (row.IsModifiable === 1 || row.IsModifiable === true) return true;
    return row.backgroundEditable !== false;
  }
};

window.FLOQRAddress = {
  isUnitedStates(record = {}) {
    return /^(us|usa|u\.s\.|u\.s\.a\.|united states|united states of america)$/i.test(String(record.country || "").trim());
  },
  publicLocation(record = {}) {
    const city = record.city || "";
    const region = record.stateRegion || record.region || record.state || "";
    const country = record.country || "";
    return this.isUnitedStates(record)
      ? [city, region].filter(Boolean).join(", ")
      : [city, country].filter(Boolean).join(", ");
  },
  fullAddress(record = {}) {
    if (record.fullAddress) return String(record.fullAddress);
    const street = record.streetAddress || record.addressLine1 || record.address || "";
    const region = record.stateRegion || record.region || record.state || "";
    return [street, record.city, region, record.postalCode, record.country].filter(Boolean).join(", ");
  }
};

Object.keys(window.SHOUTOUT_CLUB_LOCATIONS || {}).forEach(id => {
  const loc = window.SHOUTOUT_CLUB_LOCATIONS[id];
  loc.templates = Array.from(new Set(loc.templates || []));
  loc.visibility = loc.visibility || "public";
  loc.publicProfileType = "club";
  loc.publicProfilePublished = loc.publicProfilePublished !== false;
  loc.tagline = loc.tagline || `${loc.locationName || loc.brandName || "FLOQR venue"} on FLOQR`;
  loc.description = loc.description || `Explore ${loc.locationName || loc.brandName || "this venue"}, upcoming nightlife experiences, featured talent, guest-list options, and live ShoutOut services on FLOQR.`;
  loc.logoUrl = loc.logoUrl || "";
  loc.hours = loc.hours || "";
  loc.agePolicy = loc.agePolicy || "";
  loc.dressCode = loc.dressCode || "";
  loc.amenities = loc.amenities || [];
  loc.publicServices = loc.publicServices || ["ShoutOut", "Guest List / RSVP"];
  loc.featuredDjs = loc.featuredDjs || (loc.artists || []).map(name => ({name, role:"Featured DJ", bio:`Featured at ${loc.locationName || loc.brandName || "this FLOQR venue"}.`}));
  loc.featuredStaff = loc.featuredStaff || [];
  loc.promotionGroups = loc.promotionGroups || [];
  loc.publicProfileSections = loc.publicProfileSections || {
    about:true,
    contact:true,
    upcomingEvents:true,
    pastEvents:true,
    featuredDjs:true,
    featuredStaff:true,
    promotionGroups:true,
    gallery:true
  };
  loc.clubOwnershipStatus = loc.clubOwnershipStatus || "unclaimed";
  loc.subscriptionRequiredForPublicProfileEdits = true;
  loc.displayScreenFormatIds = Array.from(new Set(loc.displayScreenFormatIds || window.FLOQR_DEFAULT_DISPLAY_FORMAT_IDS));
  loc.primaryDisplayScreenFormatId = loc.primaryDisplayScreenFormatId || loc.displayScreenFormatIds[0] || "led-96x48";
  loc.secondaryDisplayScreenFormatId = loc.secondaryDisplayScreenFormatId || loc.primaryDisplayScreenFormatId;
  window.FLOQRScreenDatapoints.applyVenue(loc);
  loc.templates = Array.from(new Set([...(loc.templates || []), ...window.SHOUTOUT_STANDARD_TEMPLATE_IDS]))
    .filter(templateId => {
      const template = window.SHOUTOUT_TEMPLATES?.[templateId];
      if (!template) return false;
      if (Array.isArray(template.venueIds) && template.venueIds.length && !template.venueIds.includes(id)) return false;
      return window.FLOQRScreenDatapoints.templateFitsVenue(template, loc);
    });
  // Data classification: which templates this Club Admin may tag (not shared FloqR catalog).
  loc.clubOwnedTemplateIds = Array.from(new Set(
    Object.values(window.SHOUTOUT_TEMPLATES || {})
      .filter(template => Array.isArray(template.venueIds) && template.venueIds.map(String).includes(id))
      .map(template => template.id)
      .concat(Array.isArray(loc.clubOwnedTemplateIds) ? loc.clubOwnedTemplateIds : [])
  ));
  loc.displayUrl = loc.displayUrl || `./display.html?location=${encodeURIComponent(id)}`;
  loc.secondaryDisplayUrl = loc.secondaryDisplayUrl || `./display2.html?location=${encodeURIComponent(id)}`;
  loc.patronTemplateBackgroundEditingEnabled = loc.patronTemplateBackgroundEditingEnabled !== false;
  loc.streetAddress = loc.streetAddress || loc.addressLine1 || "";
  loc.fullAddress = loc.fullAddress || window.FLOQRAddress.fullAddress(loc);
  loc.address = loc.fullAddress || loc.address || "";
  loc.locationLabel = window.FLOQRAddress.publicLocation(loc) || loc.locationLabel || "";
  loc.officialWebsite = loc.officialWebsite || loc.website || "";
  loc.email = loc.email || "";
  loc.telephone = loc.telephone || loc.phone || "";
  loc.socialMediaHandles = loc.socialMediaHandles || {
    instagram: "",
    x: "",
    tiktok: "",
    facebook: ""
  };
  loc.publicSearchKeywords = Array.from(new Set([
    ...(loc.publicSearchKeywords || []),
    loc.locationName,
    loc.brandName,
    loc.city,
    loc.country,
    ...(loc.categories || []),
    ...(loc.genres || [])
  ].filter(Boolean)));
});

window.FLOQR_AI_DISCOVERY_PARTNERS = {
  eventDiscoveryApis: ["Ticketmaster Discovery API", "Eventbrite API"],
  ticketResalePartnerTypes: ["official resale partner", "affiliate ticketing partner", "distribution partner"],
  categories: ["nightclub", "lounge", "beachClub", "brunchParty", "poolParty", "summerParty", "djEvent", "promoterEvent", "comedyShow"],
  taxiHailingPartnerMode: "tesla-robotaxi-simulation-and-official-app-handoff"
};

/* v29.09.0: original, non-lyrical music-inspired recommendations awaiting Master Admin review. */
window.FLOQR_RECOMMENDATION_SEED_QUEUE = [
  {id:"music-ruger-bae-bae-01",mainText:"MY BAE OWNS TONIGHT",subText:"AFRO LOVE",genre:"afrobeats",tone:"romantic",sourceArtist:"Ruger & BNXN",sourceTrack:"Bae Bae"},
  {id:"music-ruger-bae-bae-02",mainText:"LOVE SET THE VIBE",subText:"BAE BAE ENERGY",genre:"afrobeats",tone:"romantic",sourceArtist:"Ruger & BNXN",sourceTrack:"Bae Bae"},
  {id:"music-ruger-bae-bae-03",mainText:"BAE CAME TO SHINE",subText:"SWEET NIGHT",genre:"afrobeats",tone:"celebration",sourceArtist:"Ruger & BNXN",sourceTrack:"Bae Bae"},
  {id:"music-ruger-bae-bae-04",mainText:"OUR LOVE RUNS DEEP",subText:"TWO HEARTS",genre:"afrobeats",tone:"romantic",sourceArtist:"Ruger & BNXN",sourceTrack:"Bae Bae"},
  {id:"music-ruger-bae-bae-05",mainText:"TWO HEARTS ONE VIBE",subText:"LOVE IN MOTION",genre:"afrobeats",tone:"romantic",sourceArtist:"Ruger & BNXN",sourceTrack:"Bae Bae"},
  {id:"music-ruger-bae-bae-06",mainText:"MY PERSON MY PEACE",subText:"ONLY US",genre:"afrobeats",tone:"romantic",sourceArtist:"Ruger & BNXN",sourceTrack:"Bae Bae"},
  {id:"music-ruger-bae-bae-07",mainText:"LOVE LOOKS GOOD HERE",subText:"DATE NIGHT",genre:"afrobeats",tone:"romantic",sourceArtist:"Ruger & BNXN",sourceTrack:"Bae Bae"},
  {id:"music-ruger-bae-bae-08",mainText:"BAE LIGHTS THE ROOM",subText:"GLOW TOGETHER",genre:"afrobeats",tone:"celebration",sourceArtist:"Ruger & BNXN",sourceTrack:"Bae Bae"},

  {id:"music-usher-club-01",mainText:"YEAH WE OWN TONIGHT",subText:"CLUB CLASSIC",genre:"rnb-hiphop",tone:"party",sourceArtist:"Usher",sourceTrack:"Yeah!"},
  {id:"music-usher-club-02",mainText:"CLUB LOVE ALL NIGHT",subText:"RNB ENERGY",genre:"rnb-hiphop",tone:"romantic",sourceArtist:"Usher",sourceTrack:"Love in This Club"},
  {id:"music-usher-club-03",mainText:"DJ RUN IT BACK",subText:"DANCE AGAIN",genre:"rnb-hiphop",tone:"party",sourceArtist:"Usher",sourceTrack:"DJ Got Us Fallin' in Love"},
  {id:"music-usher-club-04",mainText:"THIS DANCE IS OURS",subText:"LIGHTS UP",genre:"rnb-hiphop",tone:"party",sourceArtist:"Usher",sourceTrack:"DJ Got Us Fallin' in Love"},
  {id:"music-usher-club-05",mainText:"CAUGHT IN THE VIBE",subText:"SMOOTH NIGHT",genre:"rnb-hiphop",tone:"party",sourceArtist:"Usher",sourceTrack:"Caught Up"},
  {id:"music-usher-club-06",mainText:"LOOK AT US TONIGHT",subText:"BIG MOMENT",genre:"rnb-hiphop",tone:"celebration",sourceArtist:"Usher",sourceTrack:"OMG"},
  {id:"music-usher-club-07",mainText:"WE MOVE OUR WAY",subText:"MAIN STAGE",genre:"rnb-hiphop",tone:"confident",sourceArtist:"Usher",sourceTrack:"My Way"},
  {id:"music-usher-club-08",mainText:"ONE MORE DANCE",subText:"ALL TOGETHER",genre:"rnb-hiphop",tone:"party",sourceArtist:"Usher",sourceTrack:"DJ Got Us Fallin' in Love"},

  {id:"music-wizkid-ikebe-01",mainText:"HER VIBE OWNS HERE",subText:"STAR ENERGY",genre:"afrobeats",tone:"confident",sourceArtist:"Wizkid",sourceTrack:"Psycho (Kcee feat. Wizkid)"},
  {id:"music-wizkid-ikebe-02",mainText:"RHYTHM ALL NIGHT",subText:"AFRO SWAY",genre:"afrobeats",tone:"party",sourceArtist:"Wizkid",sourceTrack:"Psycho (Kcee feat. Wizkid)"},
  {id:"music-wizkid-ikebe-03",mainText:"STAR ENERGY ONLY",subText:"BIG WIZ VIBE",genre:"afrobeats",tone:"confident",sourceArtist:"Wizkid",sourceTrack:"Psycho (Kcee feat. Wizkid)"},
  {id:"music-wizkid-ikebe-04",mainText:"SHE MOVES WE CHEER",subText:"DANCE FLOOR",genre:"afrobeats",tone:"celebration",sourceArtist:"Wizkid",sourceTrack:"Psycho (Kcee feat. Wizkid)"},
  {id:"music-wizkid-ikebe-05",mainText:"BIG VIBE NO APOLOGY",subText:"OWN THE ROOM",genre:"afrobeats",tone:"confident",sourceArtist:"Wizkid",sourceTrack:"Psycho (Kcee feat. Wizkid)"},
  {id:"music-wizkid-ikebe-06",mainText:"RHYTHM MADE FOR US",subText:"SWEET MOTION",genre:"afrobeats",tone:"romantic",sourceArtist:"Wizkid",sourceTrack:"Psycho (Kcee feat. Wizkid)"},
  {id:"music-wizkid-ikebe-07",mainText:"FINE VIBE FRONT ROW",subText:"AFRO STAR",genre:"afrobeats",tone:"confident",sourceArtist:"Wizkid",sourceTrack:"Psycho (Kcee feat. Wizkid)"},
  {id:"music-wizkid-ikebe-08",mainText:"WE SWAY TILL LATE",subText:"NIGHT RHYTHM",genre:"afrobeats",tone:"party",sourceArtist:"Wizkid",sourceTrack:"Psycho (Kcee feat. Wizkid)"},

  {id:"music-davido-unavailable-01",mainText:"PEACE OVER PRESSURE",subText:"UNBOTHERED",genre:"afrobeats",tone:"confident",sourceArtist:"Davido",sourceTrack:"Unavailable"},
  {id:"music-davido-unavailable-02",mainText:"NO DRAMA JUST VIBES",subText:"DANCE MODE",genre:"afrobeats",tone:"party",sourceArtist:"Davido",sourceTrack:"Unavailable"},
  {id:"music-davido-unavailable-03",mainText:"BLESSED NOT STRESSED",subText:"GOOD ENERGY",genre:"afrobeats",tone:"confident",sourceArtist:"Davido",sourceTrack:"Unavailable"},
  {id:"music-davido-unavailable-04",mainText:"OFFLINE ON THE FLOOR",subText:"PHONE DOWN",genre:"afrobeats",tone:"party",sourceArtist:"Davido",sourceTrack:"Unavailable"},
  {id:"music-davido-unavailable-05",mainText:"BUSY MAKING MEMORIES",subText:"LIVE TONIGHT",genre:"afrobeats",tone:"celebration",sourceArtist:"Davido",sourceTrack:"Unavailable"},
  {id:"music-davido-unavailable-06",mainText:"NO CALLS JUST DANCE",subText:"WE OUTSIDE",genre:"afrobeats",tone:"party",sourceArtist:"Davido",sourceTrack:"Unavailable"},
  {id:"music-davido-unavailable-07",mainText:"MY PEACE COMES FIRST",subText:"GOOD LIFE",genre:"afrobeats",tone:"confident",sourceArtist:"Davido",sourceTrack:"Unavailable"},
  {id:"music-davido-unavailable-08",mainText:"UNBOTHERED ALL NIGHT",subText:"NO DISTRACTIONS",genre:"afrobeats",tone:"confident",sourceArtist:"Davido",sourceTrack:"Unavailable"}
].map(item => ({
  ...item,
  status:"pending",
  source:"editorial-music-inspiration",
  sourceType:"music-inspired-original",
  rightsStatus:"original-non-lyrical",
  rightsNote:"Original FLOQR wording; no song lyrics are stored.",
  sourceNote:item.sourceArtist === "Wizkid" ? "User referenced this theme as Ikebe; exact track attribution requires Master Admin confirmation." : "Song themes used only as creative direction.",
  seedVersion:"29.09.0"
}));

window.SHOUTOUT_AI_SUGGESTIONS = [
  {category:'birthday', main:'HAPPY BIRTHDAY!', sub:'VIP vibes all night long.'},
  {category:'vip', main:'VIP TABLE IN THE BUILDING', sub:'Champagne ready. Lights up.'},
  {category:'summer', main:'SUMMER NIGHTS', sub:'Good people. Great music. Better memories.'},
  {category:'car', main:'LUXURY RIDE CREW', sub:'Pull up clean. Celebrate louder.'},
  {category:'classic', main:'TONIGHT IS YOUR NIGHT', sub:'Classic style. Big energy.'},
  {category:'love', main:'LOVE IS IN THE ROOM', sub:'Cheers to the perfect night.'},
  {category:'graduation', main:'CONGRATS GRAD!', sub:'The future starts tonight.'},
  {category:'afrobeats', main:'AFROBEATS ENERGY', sub:'From the table to the dance floor.'}
];

window.SHOUTOUT_ROLE_TYPES = {
  clubAdmin: 'Club Admin',
  clubMasterAdmin: 'Club Master Admin',
  dj: 'DJ',
  promoter: 'Promoter'
};

/* v28.5 media/video template library */
window.SHOUTOUT_MEDIA_TEMPLATE_LIBRARY = {
  "classic-black-white": {id:"classic-black-white", name:"Classic Black & White", category:"Classic", supportsImage:true, supportsVideo:false, previewStyle:"classic-board", mainText:"HAPPY BIRTHDAY", subText:"STACY", description:"Black words on a clean white classic board."},
  "ferrari-f8-vip": {id:"ferrari-f8-vip", name:"Ferrari F8 VIP", category:"Cars", supportsImage:true, supportsVideo:true, previewStyle:"ferrari", mainText:"VIP ARRIVAL", subText:"FERRARI NIGHT", description:"Red exotic-car inspired VIP theme."},
  "rolls-cullinan-vip": {id:"rolls-cullinan-vip", name:"Rolls-Royce Cullinan VIP", category:"Cars", supportsImage:true, supportsVideo:true, previewStyle:"rolls", mainText:"VIP EXPERIENCE", subText:"TABLE RESERVED", description:"Black-and-gold luxury SUV VIP theme."},
  "summer-vibes": {id:"summer-vibes", name:"Summer Vibes", category:"Seasonal", supportsImage:true, supportsVideo:true, previewStyle:"summer", mainText:"SUMMER VIBES", subText:"ALL NIGHT", description:"Beach and summer party theme."},
  "champagne-gold": {id:"champagne-gold", name:"Champagne Gold", category:"VIP", supportsImage:true, supportsVideo:true, previewStyle:"gold", mainText:"CHAMPAGNE", subText:"CELEBRATION", description:"Gold VIP celebration theme."},
  "neon-party": {id:"neon-party", name:"Neon Party", category:"Nightclub", supportsImage:true, supportsVideo:true, previewStyle:"neon", mainText:"SHOUTOUT", subText:"LIVE TONIGHT", description:"Neon nightclub theme."}
};
window.SHOUTOUT_UPLOAD_LIMITS = {imageBytes: 8*1024*1024, videoBytes: 30*1024*1024};


/* v28.7 force ShoutOut service for every club/location */
(function(){
  window.SHOUTOUT_SERVICE_LABELS = window.SHOUTOUT_SERVICE_LABELS || {};
  window.SHOUTOUT_SERVICE_LABELS.shoutout = "Throw a ShoutOut";

  window.SHOUTOUT_DEFAULT_LOCATION_SERVICES =
    Array.from(new Set(["shoutout", ...(window.SHOUTOUT_DEFAULT_LOCATION_SERVICES || ["guestList"])]));

  const services = window.SHOUTOUT_LOCATION_SERVICES || {};
  Object.keys(services).forEach(id => {
    if (!services[id].includes("shoutout")) services[id].unshift("shoutout");
  });
  window.SHOUTOUT_LOCATION_SERVICES = services;
})();

/* v28.8 service catalog shoutout force */
(function(){
  window.SHOUTOUT_SERVICE_LABELS = window.SHOUTOUT_SERVICE_LABELS || {};
  window.SHOUTOUT_SERVICE_LABELS.shoutout = "Throw a ShoutOut";
  window.SHOUTOUT_DEFAULT_LOCATION_SERVICES = Array.from(new Set(["shoutout", ...(window.SHOUTOUT_DEFAULT_LOCATION_SERVICES || [])]));
  if (window.SHOUTOUT_LOCATION_SERVICES) {
    Object.keys(window.SHOUTOUT_LOCATION_SERVICES).forEach(function(id){
      if (!window.SHOUTOUT_LOCATION_SERVICES[id].includes("shoutout")) {
        window.SHOUTOUT_LOCATION_SERVICES[id].unshift("shoutout");
      }
    });
  }
})();

/* Template name matching: accents, plural "s" and one-letter typos ("tendo mucho dolares"). Design notes: .cursor/rules/design-notes-template-discovery-idle.mdc */
(function(){
  function normalize(value) {
    return String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  }
  function tokens(value) {
    return normalize(value).split(" ").filter(Boolean);
  }
  function withinDistance(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return false;
    let prev = Array.from({length: b.length + 1}, (_, i) => i);
    for (let i = 1; i <= a.length; i += 1) {
      const row = [i];
      let best = i;
      for (let j = 1; j <= b.length; j += 1) {
        row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        best = Math.min(best, row[j]);
      }
      if (best > max) return false;
      prev = row;
    }
    return prev[b.length] <= max;
  }
  function stem(token) {
    return token.length > 4 && token.endsWith("s") ? token.slice(0, -1) : token;
  }
  function tokenMatches(want, have) {
    if (stem(want) === stem(have)) return true;
    if (want.length <= 3 || have.length <= 3) return false;
    return withinDistance(want, have, want.length >= 7 ? 2 : 1);
  }
  function allWordsMatch(have, want) {
    const exact = token => have.some(candidate => stem(token) === stem(candidate));
    const allowTypo = want.filter(token => token.length >= 4).length >= 2;
    let typos = 0;
    return want.every(token => {
      if (exact(token)) return true;
      if (!allowTypo || typos >= 1 || token.length < 4) return false;
      typos += 1;
      return have.some(candidate => tokenMatches(token, candidate));
    });
  }
  // Names of 3+ words also match on their first two words ("tendo mucho" -> "tengo muchos dolares").
  function phraseMatches(query, phrase) {
    const have = tokens(query);
    const want = tokens(phrase).filter(token => token.length >= 2);
    if (!want.length) return false;
    if (allWordsMatch(have, want)) return true;
    const lead = want.slice(0, 2);
    return want.length >= 3 && lead.every(token => token.length >= 4) && allWordsMatch(have, lead);
  }
  function textMatches(query, text) {
    const want = tokens(query).filter(token => token.length >= 2);
    if (!want.length) return true;
    const haystack = normalize(text);
    const have = haystack.split(" ").filter(Boolean);
    return want.every(token => haystack.includes(token) || have.some(candidate => tokenMatches(token, candidate)));
  }
  function templateText(template) {
    template = template || {};
    const how = template.howitWorks && typeof template.howitWorks === "object"
      ? Object.values(template.howitWorks)
      : (template.howitWorks ? [template.howitWorks] : []);
    return [template.id, template.name, template.category, template.description].concat(how, template.tags || [], template.searchAliases || [], template.searchKeywords || []).join(" ");
  }
  window.FLOQRTemplateMatch = {normalize: normalize, phraseMatches: phraseMatches, textMatches: textMatches, templateText: templateText};
})();
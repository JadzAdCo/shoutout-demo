/* The update form of each commercial provider type, as agreed on the design canvas (owner, Dec 23-25 2026). No Firebase.
 * page-update.html draws whatever is listed here, so a field is added, moved or removed in this file only.
 * Labels and options are the English words; page-update-text.js holds the other ten languages.
 * `prose` fields are written in the provider's language and get an English version (owner decision, Dec 24 2026).
 * Fields without `live` are stored under pageDetails.{key} on the provider's public record. */
"use strict";

const GENRES = ["House", "Tech house", "Techno", "Afrobeats", "Amapiano", "Hip-hop", "R&B", "Latin", "Disco", "Open format"];
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const LINK_HINT = "https://";

const f = (key, kind, label, more = {}) => ({key, kind, label, max: kind === "area" ? 1200 : 200, ...more});
const text = (key, label, more) => f(key, "text", label, more);
const prose = (key, label, hint = "") => f(key, "text", label, {prose: true, hint});
const url = (key, label, more) => f(key, "url", label, {hint: LINK_HINT, max: 500, ...more});
const many = (key, label, options, more) => f(key, "many", label, {options, ...more});
const one = (key, label, options, more) => f(key, "one", label, {options, ...more});
const list = (key, label, hint = "Names, separated by commas", more) => f(key, "list", label, {hint, max: 600, ...more});
const section = (title, fields, note = "") => ({title, note, fields});

const email = f("email", "email", "Public email");
const phone = (label = "Phone") => f("phone", "phone", label);
const website = url("website", "Website");
const instagram = f("instagram", "handle", "Instagram", {hint: "@"});
const photos = (label = "Logo and photos") => f("photos", "photos", label);
const about = (label, hint) => f("about", "area", label, {prose: true, hint});
const basedIn = [text("city", "City"), f("country", "country", "Country")];

const venueBasics = nameLabel => section("The basics", [
  text("name", nameLabel, {required: true}), text("street", "Street address"), text("city", "City"), text("postalCode", "Postal code"),
  f("country", "country", "Country"), phone(), email, website, instagram, photos(),
  about("About the place", "What should guests know before they come?")
]);
const english = {title: "Your words in English", kind: "english", fields: []};
const djSchedule = {title: "DJ schedule", kind: "djs", note: "Add your residents and your upcoming guest DJs.", fields: []};
const opening = (more, title = "Opening times") => section(title, [
  f("hours", "hours", "Opens and closes"), ...more
], "Tick each day you open and set its own times.");
const ageAndRoom = capacity => [
  f("minimumAge", "number", "Minimum age", {min: 0, maxValue: 99}), f("capacity", "number", capacity, {min: 1, maxValue: 200000}), prose("dressCode", "Dress code")
];

const FORMS = {
  nightclub: {
    type: "venue", label: "Nightclub", summary: "Tables, guest list, music and door", heading: "Update your club's page",
    sections: [
      venueBasics("Club name"), english,
      section("What you offer", [
        many("services", "Services", ["VIP tables", "Bottle service", "Guest list", "Ticketed nights", "Private hire", "Hookah", "Food", "Coat check"]),
        url("tableLink", "Table booking link"), url("guestListLink", "Guest list link"), url("ticketLink", "Ticket link"),
        text("tablesFrom", "Tables from", {hint: "Price"}), text("entryFrom", "Entry from", {hint: "Price"})
      ]),
      section("Music", [many("genres", "Genres", GENRES)]), djSchedule, opening(ageAndRoom("Capacity"), "Nights and door")
    ]
  },
  lounge: {
    type: "venue", label: "Lounge or bar", summary: "Drinks, menu and reservations", heading: "Update your lounge or bar page",
    sections: [
      venueBasics("Lounge or bar name"), english,
      section("What you offer", [
        many("services", "Services", ["Cocktails", "Wine list", "Food", "Hookah", "Happy hour", "Live music", "DJ nights", "Sports on screen", "Private events"]),
        url("menuLink", "Menu link"), url("reservationLink", "Reservation link"), prose("food", "Kind of food")
      ]),
      section("Happy hour", [f("happyHour", "hours", "From and until")], "Tick each day you have one."),
      section("Mood", [
        many("mood", "The feel", ["Laid-back", "Upscale", "Lively", "Intimate"]),
        many("musicKind", "Music", ["Background", "Live band", "DJ", "Karaoke"])
      ]),
      djSchedule, opening(ageAndRoom("Seats"))
    ]
  },
  rooftop: {
    type: "venue", label: "Rooftop", summary: "View, weather and reservations", heading: "Update your rooftop's page",
    sections: [
      venueBasics("Rooftop name"), english,
      section("What you offer", [
        many("services", "Services", ["Table booking", "Cocktails", "Food", "Brunch", "Sunset sessions", "DJ nights", "Hookah", "Private hire"]),
        url("reservationLink", "Reservation link"), url("menuLink", "Menu link"),
        text("minimumSpend", "Minimum spend", {hint: "Price"}), text("entryFrom", "Entry from", {hint: "Price"})
      ]),
      section("The rooftop", [
        prose("view", "What you can see", "Skyline, sea, landmark"),
        many("cover", "Cover", ["Open air", "Partly covered", "Fully covered", "Heated"]),
        one("season", "Season", ["All year", "Summer only"]),
        prose("rain", "If it rains", "Do you move inside or close?"), prose("access", "Floor and entrance", "How do guests get up?")
      ]),
      djSchedule, opening(ageAndRoom("Capacity"))
    ]
  },
  beach: {
    type: "venue", label: "Beach or day club", summary: "Sunbeds, pool and season", heading: "Update your beach or day club page",
    sections: [
      venueBasics("Beach or day club name"), english,
      section("What you offer", [
        many("services", "Services", ["Sunbeds", "Daybeds", "Cabanas", "Pool", "Beach access", "Restaurant", "Towels", "Showers", "Lockers", "DJ sets", "Private hire"]),
        url("bookingLink", "Booking link"), url("menuLink", "Menu link"),
        text("sunbedFrom", "Sunbed from", {hint: "Price"}), text("cabanaFrom", "Cabana from", {hint: "Price"}),
        prose("dayPass", "Day pass price", "Price, and what it includes")
      ]),
      section("Season and guests", [
        f("seasonStart", "month", "Season starts"), f("seasonEnd", "month", "Season ends"),
        one("guests", "Who can come", ["Adults only", "Families welcome", "Families until evening"]),
        prose("dressCode", "Swimwear and dress rules")
      ]),
      djSchedule, opening([one("afterSunset", "After sunset", ["We close", "Evening party"])])
    ]
  },
  organizer: {
    type: "organizer", label: "Event organizer", summary: "Event series, production and tickets", heading: "Update your event company's page",
    sections: [
      section("The basics", [
        text("name", "Company or brand name", {required: true}), ...basedIn, phone(), email, website, instagram, photos(),
        about("About your events", "What makes your events different?")
      ]), english,
      section("What you organize", [
        many("eventKinds", "Kinds of events", ["Club nights", "Concerts", "Festivals", "Day parties", "Boat parties", "Brand events", "Private events"]),
        many("services", "What you do for clients", ["Full production", "Artist booking", "Ticketing", "Venue search", "Sound and light", "Marketing"]),
        one("size", "Usual size", ["Under 200", "200 to 1,000", "Over 1,000"])
      ]),
      section("Your event series", [
        list("series", "Series names"), list("cities", "Cities you work in"), list("venues", "Venues you work with"),
        url("ticketLink", "Ticket page"), url("bookingLink", "Booking inquiries link")
      ])
    ]
  },
  promoter: {
    type: "promoter", label: "Promoter", summary: "Guest lists, tables and venues", heading: "Update your promoter page",
    sections: [
      section("The basics", [
        text("name", "Promoter or company name", {required: true}), one("kind", "You are", ["Independent", "A promotion company"]), ...basedIn,
        phone("Public phone or WhatsApp"), instagram, photos(), about("About you", "Who do you bring to the party?")
      ]), english,
      section("What you offer guests", [
        many("services", "Services", ["Guest list", "VIP tables", "Group bookings", "Birthdays", "Bachelor and hen parties", "Hotel pickup", "Discount entry"]),
        url("guestListLink", "Guest list link"), url("tableLink", "Table booking link"), list("languages", "Languages you speak", "")
      ]),
      section("Where you promote", [
        list("venues", "Clubs and venues"), list("cities", "Cities"), many("nights", "Your nights", DAYS), many("genres", "Music", GENRES)
      ])
    ]
  },
  dj: {
    type: "dj", label: "DJ", summary: "Sound, sets and bookings", heading: "Update your DJ page", eventsButton: "Next: your dates",
    sections: [
      section("The basics", [
        text("name", "DJ name", {required: true}), ...basedIn, instagram, website, photos("Press photos"),
        about("Bio", "Your sound and story in a few lines")
      ]), english,
      section("Your sound", [
        many("genres", "Genres", GENRES), url("soundcloud", "SoundCloud or Mixcloud"), url("streaming", "Spotify or Apple Music"), url("bestSet", "Best set to listen to")
      ]),
      section("Bookings", [
        many("availableFor", "Available for", ["Club nights", "Festivals", "Private parties", "Weddings", "Brand events", "Radio and streams"]),
        one("travel", "You travel", ["My city", "My country", "Worldwide"]), text("bookingContact", "Booking email or agency"),
        url("pressKit", "Press kit link"), text("setLength", "Usual set", {hint: "2 hours"}), text("feeFrom", "Fee from", {hint: "Optional"}),
        prose("equipment", "Equipment you need")
      ]),
      section("Where you play", [
        list("residencies", "Residencies", "Club names, separated by commas"), list("pastVenues", "Notable past venues"),
        many("shareDates", "Share your upcoming dates", ["On my FloqR page", "On the club's page"])
      ])
    ]
  },
  photoVideo: {
    type: "photoVideo", label: "Photographer or videographer", summary: "Portfolio, delivery and bookings", heading: "Update your photo and video page",
    noEvents: true,
    sections: [
      section("The basics", [
        text("name", "Your name or studio", {required: true}), ...basedIn, email, website, instagram, about("About your work", "What do you like to shoot?")
      ]), english,
      section("What you offer", [
        many("roles", "You are a", ["Photographer", "Videographer", "Drone pilot"]),
        many("shoots", "You shoot", ["Club nights", "DJ sets", "Festivals", "Brand events", "Private parties", "Promo videos"]),
        many("delivers", "You deliver", ["Edited photos", "Recap video", "Reels", "Same-night photos", "Raw files"]),
        text("deliveryTime", "Delivery time", {hint: "2 days"}), text("priceFrom", "Price from", {hint: "Per night"})
      ]),
      section("Your work", [photos("Sample photos"), url("reel", "Video reel link"), list("clubs", "Clubs you have worked with")]),
      section("Bookings", [one("travel", "You travel", ["My city", "My country", "Worldwide"]), url("bookingLink", "Booking link")])
    ]
  }
};

const VENUE_FORMS = Object.keys(FORMS).filter(key => FORMS[key].type === "venue");
const fieldsOf = form => (FORMS[form]?.sections || []).flatMap(row => row.fields);
const proseFields = form => fieldsOf(form).filter(field => field.prose);

/** Which of the four venue forms fits a live venue. */
function formForVenue(club = {}) {
  const words = [club.venueType, club.publicProfileType, club.clubType, club.type, club.category, ...(Array.isArray(club.categories) ? club.categories : [])]
    .map(value => String(value || "")).join(" ").toLowerCase().replace(/[_-]+/g, " ");
  if (/beach|day ?club|pool/.test(words)) return "beach";
  if (/roof ?top/.test(words)) return "rooftop";
  if (/night ?club/.test(words)) return "nightclub";
  if (/lounge|\bbar\b|pub\b/.test(words)) return "lounge";
  return "nightclub";
}

/** Every English word the form pieces above use; the translation test walks this list. */
function wordsOf(form) {
  const def = FORMS[form];
  const out = [def.label, def.summary, def.heading, def.eventsButton];
  def.sections.forEach(row => {
    out.push(row.title, row.note);
    row.fields.forEach(field => out.push(field.label, field.hint, ...(field.options || []).filter(word => !GENRES.includes(word))));
  });
  return [...new Set(out)].filter(word => word && !["https://", "@"].includes(word));
}

module.exports = {FORMS, GENRES, DAYS, VENUE_FORMS, fieldsOf, proseFields, formForVenue, wordsOf};

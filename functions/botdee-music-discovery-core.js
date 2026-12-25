/* "Show me people who like Afro Beats": public profiles whose Music interests datapoint is ticked
   (users/{uid}.publicMinglDatapoints; ticked until the patron unticks it). ADR 0036. */
"use strict";

/* [shown name, ...other spellings]. Compared without spaces, hyphens or accents. */
const GENRES = [
  ["Afro Beats", "afrobeats", "afrobeat"], ["Amapiano"], ["Hip Hop", "hiphop", "rap"], ["R&B", "rnb", "r and b", "rhythm and blues"],
  ["EDM", "electronic", "electronic dance music"], ["House", "house music"], ["Techno"], ["Trance"], ["Drum and Bass", "dnb", "drum & bass"],
  ["Reggaeton", "regueton"], ["Latin", "latin music"], ["Salsa"], ["Bachata"], ["Dancehall"], ["Reggae"], ["Soca"], ["Afro House"],
  ["Trap"], ["Drill"], ["Pop", "pop music"], ["Rock", "rock music"], ["Jazz"], ["Soul"], ["Funk"], ["Disco"], ["Country", "country music"],
  ["K-Pop", "kpop"], ["Open Format"]
];

const fold = value => String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9&]+/g, "");
const KEYS = new Map();
GENRES.forEach(([name, ...others]) => [name, ...others].forEach(spelling => KEYS.set(fold(spelling), name)));

/* One pattern per app language; group 1 is the taste asked about. Only known music genres count. */
const ASKS = [
  /\b(?:people|patrons|members|users|someone|anyone|others)\s+(?:who|that)\s+(?:like|likes|love|loves|enjoy|enjoys|are into|is into|listen to|listens to|dig)\s+(.+)$/i,
  /\b(?:people|patrons|members|users|someone|anyone)\s+(?:into|for)\s+(.+)$/i,
  /\bwho\s+(?:else\s+)?(?:likes|loves|enjoys|listens to|is into)\s+(.+)$/i,
  /\b(?:fans of)\s+(.+)$/i,
  /\b(?:gens|personnes)\s+(?:qui\s+)?(?:aiment|adorent|écoutent)\s+(?:l['’]|la |le |les )?(.+)$/i,
  /\b(?:leute|personen|menschen)\b.*?\bdie\s+(.+?)\s+(?:mögen|lieben|hören)\b/i,
  /\b(?:gente|personas)\s+(?:a\s+la\s+que\s+le\s+(?:gusta|encanta)|que\s+(?:ama|escucha|le\s+gusta))\s+(?:el |la )?(.+)$/i,
  /\bmensen\b.*?\bdie\s+(?:van\s+)?(.+?)\s+(?:houden|leuk vinden|luisteren)\b/i,
  /(?:люди|людей)[,\s]+(?:которые|которым)\s+(?:любят|нравится|слушают)\s+(.+)$/i,
  /\bpersone\s+(?:che\s+(?:amano|ascoltano)|a\s+cui\s+piace)\s+(?:il |la |l['’])?(.+)$/i,
  /\bpessoas\s+que\s+(?:gostam\s+de|adoram|ouvem)\s+(.+)$/i,
  /άτομα\s+που\s+(?:αγαπούν|ακούν|τους αρέσει)\s+(?:το |τη |τα )?(.+)$/i,
  /(?:ludzi|osoby|ludzie),?\s+(?:którzy|które)\s+(?:lubią|kochają|słuchają)\s+(.+)$/i,
  /(?:أشخاص|اشخاص|ناس)\s+(?:يحبون|يستمعون إلى)\s+(.+)$/i
];

function genreName(raw) {
  const words = String(raw || "").replace(/[?!.,;:؟]+$/g, "").trim().split(/\s+/);
  /* Longest leading run that names a genre, so "afro beats in Madrid" and "hip hop music" both work. */
  for (let size = Math.min(words.length, 4); size > 0; size -= 1) {
    const hit = KEYS.get(fold(words.slice(0, size).join(" ")));
    if (hit) return hit;
  }
  return "";
}

function classifyMusicPeopleAsk(prompt) {
  const text = String(prompt || "").replace(/\s+/g, " ").trim().slice(0, 200);
  for (const pattern of ASKS) {
    const match = text.match(pattern);
    const genre = match && genreName(match[1]);
    if (genre) return {genre};
  }
  return null;
}

function likesGenre(profile = {}, genre) {
  const listed = [].concat(profile.musicInterests || [], profile.favoriteGenres || [])
    .flatMap(value => String(value || "").split(","));
  return listed.some(value => genreName(value.trim()) === genre);
}

/** Music interests ticked (the default), public profile, adult (never a recorded under-18), account in use. */
function mayBeFoundByMusic(profile = {}) {
  const ticked = profile.publicMinglDatapoints;
  return (!Array.isArray(ticked) || ticked.includes("music"))
    && String(profile.publicProfileVisibility || "").toLowerCase() === "public"
    && profile.ageBand !== "under18"
    && profile.offboarded !== true
    && profile.appEnabled !== false
    && !profile.deletedAt;
}

module.exports = {GENRES, genreName, classifyMusicPeopleAsk, likesGenre, mayBeFoundByMusic};

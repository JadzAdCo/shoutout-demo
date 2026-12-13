/* BOT DEE conversation style: Gen Z / Gen Alpha phrase packs (s3.4.046, owner request Dec 11 2026).
   Owner: "just monitor how the individual speaks" — BOT DEE understands these words when asked, and mirrors a
   patron who talks this way, lightly and still in his own suave voice. He decides from the current conversation
   only (the patron's recent messages); nothing about a patron's style is stored.
   Pack lines: "flags|term|meaning". Flags:
     ~  also an everyday word ("fire", "bet"): counts half when detecting slang
     ?  echo only: BOT DEE may use it only after the patron did, and only in its harmless sense
        (owner Dec 11 2026: "It is OK for BOT DEE to speak or understand these things when ask… he needs to
        understand how to use them" — e.g. "tweaking" = acting wild, never about drugs)
     !  understand only: crude, hostile or used as a slur — BOT DEE explains it if asked, never says it */
"use strict";

const PACK_SOURCE = {
  en: `
|no cap|no lie, for real
~|cap|a lie ("that's cap")
|fr|for real
|frfr|for real, for real
|ong|on God, I swear
|on god|I swear
|on bro|I swear
|deadass|seriously
~|bet|okay, deal
|say less|got it, no need to say more
|bussin|really good (usually food)
~|slaps|is excellent (music, food)
~|fire|amazing
~|lit|exciting, great (a party, a night)
~|mid|average, mediocre
~|valid|fair, acceptable, good
~|based|confidently yourself
~|slay|do something impressively
|slayed|did it impressively
~|ate|did it perfectly ("she ate")
|ate and left no crumbs|did it flawlessly
|periodt|end of discussion
~|sheesh|wow, impressive
~|sus|suspicious
|lowkey|quietly, a little, secretly
|highkey|openly, very much
|vibe check|checking someone's mood or energy
~|vibing|enjoying the moment
|immaculate vibes|a perfect atmosphere
|rizz|charm, flirting skill
|rizzler|someone with lots of charm
|unspoken rizz|charm without saying a word
|w rizz|great charm
~|w|a win, great
~|l|a loss, bad
|ratio|a reply that gets more likes than the post
|ratioed|outdone in replies
|delulu|delusional, playfully
|delulu is the solulu|staying hopeful is the answer
~|salty|bitter, annoyed
~|shook|shocked
~|snatched|looking great
~|drip|a stylish outfit
|drippy|stylish
|fit check|showing off an outfit
|glow up|a big improvement in looks or life
|goat|greatest of all time
|goated|the best at something
~|stan|to be a huge fan
~|simp|someone too eager for another person's attention
~|extra|over the top
~|basic|mainstream, unoriginal
|spill the tea|share the gossip
~|tea|gossip
~|receipts|proof
|the ick|a sudden turn-off
|main character|acting like the star of the story
|main character energy|confident star energy
|npc|someone acting on autopilot
|npc behavior|predictable, robotic behaviour
|touch grass|go outside, log off
|it's giving|it looks like, it has the vibe of
|iykyk|if you know, you know
|ngl|not gonna lie
|tbh|to be honest
|imo|in my opinion
|smh|shaking my head
|fomo|fear of missing out
|jomo|joy of missing out
|irl|in real life
|pov|point of view (setting up a scene)
|hits different|feels uniquely good
|living rent free|can't stop thinking about it
|rent free|stuck in someone's head
|understood the assignment|did exactly what was needed
|caught in 4k|caught clearly in the act
|sending me|making me laugh hard
|i'm dead|that's hilarious
|i'm weak|that's hilarious
~|bruh|disbelief
~|bro|friend
|bestie|best friend, friend
|fam|friends, family
~|squad|friend group
|opps|opponents, haters
~|pressed|upset, bothered
|hella|very, a lot
|finna|going to
|boutta|about to
|tryna|trying to
|no shot|no way
|big yikes|very embarrassing
~|yikes|embarrassing
~|cringe|embarrassing
|cheugy|outdated, trying too hard
|sksksk|excited laughter
|and i oop|a surprised reaction
|yeet|throw hard; an excited shout
|skibidi|nonsense word; can mean cool or bad (Gen Alpha)
|sigma|a lone, self-reliant person (meme)
|what the sigma|what the heck (Gen Alpha)
|fanum tax|taking a bite of a friend's food
|only in ohio|that's weird (meme)
~|ohio|weird, cringe (meme)
|mewing|a jawline pose (meme)
|looksmaxxing|working on your looks
|aura|coolness, presence
|aura points|coolness score
|minus aura|losing cool points
|mogging|outshining someone's looks
|glazing|over-praising someone
|gatekeep|keep a good thing to yourself
|girlboss|an ambitious woman (meme)
|situationship|a relationship with no label
|red flag|a warning sign
|green flag|a good sign
|beige flag|a quirky but harmless trait
|roman empire|something you think about all the time
|very demure|modest, classy (meme)
|very mindful|considerate, classy (meme)
|brat summer|a confident, carefree party mood
|let him cook|let him do his thing
~|cooked|doomed, finished
|we're cooked|we're doomed
|lock in|focus up
|locked in|fully focused
|crash out|lose control, freak out
|crashing out|losing control
?|tweaking|acting wild, overreacting
?|tweakin|acting wild, overreacting
|trippin|overreacting
|tripping|overreacting
|buggin|acting weird, overreacting
|bugging|acting weird
|wilding|acting wild
|left on read|a message seen but not answered
|ghosted|someone vanished without a word
|breadcrumbing|giving small hints of interest
|soft launch|hinting at a new partner online
|hard launch|officially showing a new partner
|yap|talk a lot
|yapping|talking a lot
|yapper|someone who talks a lot
|pick me|someone seeking approval
|nepo baby|child of famous parents
~|banger|a great song
~|bop|a catchy song
|no thoughts just vibes|just enjoying the moment
|go off|go for it, speak your mind
|purr|approval, yes
~|mother|an iconic woman
|mother is mothering|she is iconic
~|serving|looking great
|serving looks|looking great
|so real|totally agree
|real ones|true friends
|bffr|be for real
|ijbol|I just burst out laughing
|wyd|what are you doing
|wya|where are you
|hbu|how about you
|wbu|what about you
|omw|on my way
|hmu|hit me up, contact me
|lmk|let me know
|ttyl|talk to you later
|tysm|thank you so much
|ikr|I know, right
|pookie|an affectionate nickname
|bae|partner, sweetheart
|my g|my friend
|dawg|friend
~|twin|close friend
|gng|friends, the gang
|icl|I can't lie
|gurt|yo (meme)
|six seven|meme, no real meaning (Gen Alpha)
|blud|bro (UK)
|innit|isn't it (UK)
|peng|attractive, great (UK)
~|bare|very, lots of (UK)
~|peak|unfortunate, bad (UK)
|mandem|group of guys (UK)
|wagwan|what's up (UK)
|bossman|boss, friend (UK)
|era|a phase ("my healing era")
|it's the|"it's the … for me": what stands out
|core|an aesthetic ("cottagecore")
|chat is this real|is this true? (talking to your audience)
|slay queen|praise for someone who did great
|sybau|very rude way to say be quiet
!|gyat|crude comment about someone's body
!|gyatt|crude comment about someone's body
!|zesty|flamboyant; often used to mock gay men
!|karen|an entitled person, used as an insult
!|pmo|pisses me off
!|unalive|to die or kill (euphemism)
!|cope and seethe|deal with it and stay angry (hostile)
!|ok boomer|dismissing an older person
!|ratio plus l|mocking pile-on
`,
  de: `
|digga|Bro, Kumpel
~|krass|heftig, wow
|lost|ahnungslos, verloren
~|safe|sicher, auf jeden Fall
|bre|Bro
|wallah|ich schwöre
|ehrenmann|anständiger Typ
|ehrenfrau|anständige Frau
|läuft bei dir|bei dir läuft's super
|gönn dir|gönn es dir
|bodenlos|unterirdisch schlecht
|sheesh|wow
|cringe|peinlich
|sus|verdächtig
|lowkey|ein bisschen, heimlich
|slay|etwas großartig machen
|goofy|albern
|smash|ja, auf jeden Fall
|aura|Ausstrahlung, Coolness
|same|geht mir genauso
|wyld|wild, verrückt
|abgehen|richtig Party machen
|chillen|entspannen
~|geil|super, toll
|ich küss dein auge|Danke, du bist der Beste
|wild|krass
!|talahon|abwertendes Klischee über junge Männer
`,
  fr: `
|wesh|salut, hé
|frérot|frère, pote
|ouf|fou
|chanmé|génial
|chelou|bizarre
~|grave|carrément, trop
|askip|à ce qu'il paraît
|tkt|t'inquiète
|jsp|je sais pas
|mdr|mort de rire
|ptdr|pété de rire
|le seum|la frustration
|avoir le seum|être dégoûté
|kiffer|adorer
|en mode|genre, comme
|wallah|je te jure
|gênant|cringe, embarrassant
|c'est carré|c'est réglé, parfait
|bg|beau gosse
|la base|évidemment
|jpp|j'en peux plus (de rire)
|stylé|classe, cool
|la flemme|pas envie
|la hess|la galère, fauché
|zarma|soi-disant, genre
|t'es ouf|t'es fou
|c'est validé|c'est approuvé
`,
  es: `
|bro|amigo
|tío|amigo (España)
|tía|amiga (España)
|guay|genial
|mola|está genial
|flipar|alucinar
|flipante|increíble
|en plan|tipo, como
|literal|literalmente
|qué fuerte|qué impresión
|está chido|está genial (México)
|qué onda|qué tal (México)
|neta|en serio (México)
|wey|amigo (México)
|güey|amigo (México)
|chamba|trabajo
|bacán|genial (Chile, Perú)
|parce|amigo (Colombia)
|parcero|amigo (Colombia)
|chévere|genial
|posta|en serio (Argentina)
|está god|está genial (España)
|salseo|chisme
|funar|cancelar a alguien
~|crack|un genio
|cringe|vergüenza ajena
|random|aleatorio, raro
?|boludo|amigo (Argentina); también insulto
`,
  it: `
|bro|amico
|raga|ragazzi
|figo|bello, forte
|troppo forte|fantastico
|boh|non so
~|tipo|cioè, come
|cringe|imbarazzante
|flexare|vantarsi
|triggerato|irritato
|shippare|tifare per una coppia
|blastato|distrutto
|sbatti|fatica, seccatura
|che palle|che noia
|spaccare|essere fantastico
|ci sta|ci può stare
|zio|amico
|fra|fratello, amico
|amo|tesoro, amico
|sclerare|dare di matto
|scialla|tranquillo
|gasato|esaltato
|top|il massimo
`,
  pt: `
|mano|amigo
|mana|amiga
|véi|cara, amigo
|top|ótimo
|massa|legal
|da hora|legal
|mó|muito
|sextou|chegou a sexta
|tá ligado|você entende
~|suave|tranquilo
|partiu|vamos
|crush|paixão
|cringe|vergonha alheia
|shippar|torcer por um casal
|mitou|arrasou
|lacrou|arrasou
|tankar|aguentar
|flopou|fracassou
|biscoito|buscar elogio
|ranço|antipatia
|gado|alguém bajulador demais
|rolê|passeio, saída
|bora|vamos
|fixe|fixe, legal (Portugal)
|bué|muito (Portugal)
?|chapado|muito animado; também bêbado
`,
  ru: `
|кринж|стыдно, неловко
|краш|объект симпатии
|рофл|шутка, смех
|кек|смешно
|изи|легко
|вайб|атмосфера
|чилить|отдыхать
|хайп|ажиотаж
|агриться|злиться
|душнила|зануда
|имба|очень круто
|база|по делу, правда
|жиза|жизненно
|рил|реально
|флексить|хвастаться
|зашквар|позор
|го|давай
|пруф|доказательство
|бро|друг
|ауф|вау (мем)
|сигма|одиночка (мем)
!|скуф|насмешка над мужчинами среднего возраста
`,
  el: `
|μπρο|φίλε
|κρίντζ|ντροπή
|άκυρο|άσχετο, περίεργο
|σπάει|είναι τέλειο
|κάψα|ενθουσιασμός, έρωτας
|φάση|κατάσταση, ατμόσφαιρα
|ψήνεται|γίνεται κάτι
|χαλαρά|άνετα
|μάγκα|φίλε
|πώρωση|ενθουσιασμός
|παίζει|ίσως
|ντάξει|εντάξει
|τέλειο|υπέροχο
|τρελό|απίστευτο
|άσε|άσ' το, μην ρωτάς
`,
  pl: `
|essa|super, udało się
|sztos|świetne
|masny|świetny
|rel|to prawda, znam to
|spoko|w porządku
|ziom|kumpel
|ziomek|kumpel
|mordo|stary, przyjacielu
|beka|śmiech
|elo|cześć
|git|super
|gitara|wszystko dobrze
|jest gites|jest dobrze
|odklejka|oderwanie od rzeczywistości
|czaisz|rozumiesz
|bambik|nowicjusz
|cringe|żenujące
|sigma|samotnik (mem)
!|dzban|głupek (obraźliwe)
`,
  nl: `
|vet|cool
~|sick|geweldig
|lekker|fijn, goed
|kapot|heel erg
|gozer|gast
|mattie|maat, vriend
|skeer|blut
|wollah|ik zweer het
|doekoe|geld
|fissa|feest
|bangelijk|geweldig (België)
|toppie|top
|osso|thuis
|patta|sneakers
|ff|even
|lauw|saai, slap
|flexen|opscheppen
|cringe|gênant
`,
  ar: `
|يا برو|يا صديقي
|كرنج|محرج
|فايب|جو، أجواء
|ڤايب|جو، أجواء
|يلا|هيا
|والله|أقسم
|فلة|رائع
|عادي|لا مشكلة
|مش طبيعي|مذهل
|وش السالفة|ما الأمر (خليجي)
|زين|جيد (خليجي)
|يا عمي|يا صديقي
|اسطورة|أسطورة، رائع
|توب|ممتاز
|هههه|ضحك
`
};

function parsePack(text) {
  return String(text || "").split("\n").map(line => line.trim()).filter(Boolean).map(line => {
    const [flags, term, meaning] = line.split("|");
    return {
      term: term.trim().toLowerCase(),
      meaning: (meaning || "").trim(),
      common: flags.includes("~"),
      echoOnly: flags.includes("?"),
      neverSay: flags.includes("!")
    };
  }).filter(row => row.term && row.meaning);
}

const PACKS = Object.freeze(Object.fromEntries(Object.entries(PACK_SOURCE).map(([lang, src]) => [lang, Object.freeze(parsePack(src))])));
const LANGS = Object.freeze(Object.keys(PACKS));

const escapeRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const MATCHERS = {};
function matchersFor(lang) {
  if (!MATCHERS[lang]) {
    MATCHERS[lang] = (PACKS[lang] || []).map(row => ({
      row,
      re: new RegExp(`(?<![\\p{L}\\p{N}])${escapeRe(row.term).replace(/'/g, "['’]").replace(/ /g, "\\s+")}(?![\\p{L}\\p{N}])`, "iu")
    }));
  }
  return MATCHERS[lang];
}

/** Slang terms in one text, for the patron's language plus English (English slang is used everywhere). */
function termsIn(text, lang) {
  const value = String(text || "").normalize("NFC");
  if (!value) return [];
  const langs = [...new Set(["en", LANGS.includes(lang) ? lang : "en"])];
  const found = [];
  langs.forEach(code => matchersFor(code).forEach(({row, re}) => {
    if (re.test(value)) found.push({...row, lang: code});
  }));
  // Drop shorter terms inside longer ones ("cap" inside "no cap").
  return found.filter(a => !found.some(b => b !== a && b.term.length > a.term.length && b.term.includes(a.term)));
}

const RECENT_USER_TURNS = 6;

/**
 * How this patron talks right now, from the current message and their last few messages.
 * {level: 0 | 1 | 2, used: [term rows], score}. 0 = plain, 1 = some slang (mirror lightly), 2 = heavy slang.
 * Everyday words count half, so "that was fire" alone is not enough.
 */
function detect({history, prompt, lang}) {
  const texts = [prompt, ...(Array.isArray(history) ? history : []).filter(h => h && h.role === "user").slice(-RECENT_USER_TURNS).map(h => h.text)];
  const byTerm = new Map();
  texts.forEach(text => termsIn(text, lang).forEach(row => byTerm.set(row.term, row)));
  const used = [...byTerm.values()];
  // Crude or hostile words never push BOT DEE into slang mode.
  const score = used.reduce((sum, row) => sum + (row.neverSay ? 0 : row.common ? 0.5 : 1), 0);
  const level = score >= 3 ? 2 : score >= 1.5 ? 1 : 0;
  return {level, used, score};
}

/**
 * The style line for Gemini. Always explains slang the patron used (so BOT DEE understands it);
 * asks him to mirror only when the patron really talks that way.
 */
function styleInstruction({history, prompt, lang}) {
  const {level, used} = detect({history, prompt, lang});
  if (!used.length) return "";
  const glossary = used.slice(0, 12).map(row => `"${row.term}" = ${row.meaning}`).join("; ");
  const lines = [`Slang the patron used (understand it this way): ${glossary}.`];
  const never = used.filter(row => row.neverSay).map(row => `"${row.term}"`);
  if (never.length) lines.push(`Never say these yourself: ${never.join(", ")}. If asked, explain them plainly and kindly.`);
  if (level > 0) {
    const echo = used.filter(row => row.echoOnly).map(row => `"${row.term}"`);
    lines.push(
      level === 2
        ? "This patron talks in Gen Z / Gen Alpha slang. Mirror their style: use a few of the same kind of words naturally, the way they do, while staying suave, eloquent and respectful."
        : "This patron mixes in some Gen Z / Gen Alpha slang. Mirror it lightly: one such word in a reply is plenty, still in your suave, eloquent voice.",
      "Never mock their style, never force it, and drop the slang for safety, money, legal or privacy answers."
    );
    if (echo.length) lines.push(`${echo.join(", ")}: use only in the harmless sense above, never about drugs.`);
  }
  return lines.join(" ");
}

/** One line for the live voice model, which can't see the glossary per turn. */
const VOICE_STYLE_LINE = "Listen to how the patron talks. If they use Gen Z or Gen Alpha slang, mirror it lightly (a word or two, in your own suave voice); if they talk plainly, stay plain. If they ask what a slang word means, explain it plainly. Never mock how anyone talks, and never use crude or hurtful slang.";

module.exports = {PACKS, LANGS, parsePack, termsIn, detect, styleInstruction, VOICE_STYLE_LINE, RECENT_USER_TURNS};

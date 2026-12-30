/* First message to a venue, organizer, promoter, DJ or photographer. A person sends it from their own mailbox or Instagram,
 * or calls (owner decision, Dec 29 2026: SendGrid's policy needs consent first). Nothing here sends anything. No Firebase. */
"use strict";

const TYPES = ["venue", "organizer", "promoter", "dj", "photoVideo"];

/* Countries whose rules on a first business message were checked (sources in the relationship campaigns design).
 * US: no prior consent, but a postal address, a clear ad notice and a way to say no.
 * France: business contacts, if the message fits their job, they learn where the address came from and can object.
 * Every other country, Spain included, gets a phone call first. Add a country only after checking its rules. */
const WRITE_FIRST = {US: {needsPostalAddress: true}, FR: {needsPostalAddress: false}};
const COUNTRY_NAMES = {
  us: "US", usa: "US", "united states": "US", "united states of america": "US",
  fr: "FR", france: "FR"
};

function countryCode(country = "") {
  return COUNTRY_NAMES[String(country || "").trim().toLowerCase().replace(/\./g, "")] || "";
}

const COPY = {
  en: {
    hello: "Hello {name} team,",
    helloPerson: "Hello {name},",
    intro: "I'm {sender} from FloqR, an app people use to find a night out.",
    why: {
      venue: "{name} has a page on FloqR. I'd like it to show the right hours, photos, music and booking links.",
      organizer: "Your events can be found on FloqR. I'd like your page to show the right dates, line-ups and ticket links.",
      promoter: "Your name appears on FloqR. I'd like your page to show your venues, nights and guest list links.",
      dj: "Your name appears on FloqR. I'd like your page to show your music, upcoming dates and booking contact.",
      photoVideo: "I'd like FloqR to show your work, so venues and event organizers can find and book you."
    },
    ask: "You can check and complete it here, without an account:",
    review: "We review each change before it goes live.",
    source: "I found this address on {source}.",
    ad: "This is a business message from FloqR.",
    stop: "If you'd rather not hear from us, reply \"no\" and we won't write again.",
    stopLink: "You can also stop messages here:",
    privacy: "How we handle your data:",
    subject: "Your page on FloqR: {name}"
  },
  fr: {
    hello: "Bonjour à l’équipe {name},",
    helloPerson: "Bonjour {name},",
    intro: "Je suis {sender}, de FloqR, une application pour trouver où sortir.",
    why: {
      venue: "{name} a une page sur FloqR. J’aimerais qu’elle affiche les bons horaires, photos, styles de musique et liens de réservation.",
      organizer: "Vos événements sont visibles sur FloqR. J’aimerais que votre page affiche les bonnes dates, les bons line-ups et les liens de billetterie.",
      promoter: "Votre nom apparaît sur FloqR. J’aimerais que votre page affiche vos lieux, vos soirées et vos liens de guest list.",
      dj: "Votre nom apparaît sur FloqR. J’aimerais que votre page affiche votre musique, vos prochaines dates et votre contact de booking.",
      photoVideo: "J’aimerais que FloqR présente votre travail, pour que les lieux et les organisateurs puissent vous trouver et vous réserver."
    },
    ask: "Vous pouvez la vérifier et la compléter ici, sans créer de compte :",
    review: "Nous vérifions chaque modification avant sa mise en ligne.",
    source: "J’ai trouvé cette adresse sur {source}.",
    ad: "Ceci est un message professionnel de FloqR.",
    stop: "Si vous ne souhaitez plus de messages, répondez « non » et nous ne vous écrirons plus.",
    stopLink: "Vous pouvez aussi arrêter les messages ici :",
    privacy: "Comment nous traitons vos données :",
    subject: "Votre page sur FloqR : {name}"
  }
};

const line = value => String(value ?? "").replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, " ").replace(/\s+/g, " ").trim();
const fill = (text, values) => text.replace(/\{(\w+)\}/g, (_, key) => values[key] ?? "");

function isEmail(value = "") {
  return /^[a-z0-9.!#$%&'*+/=^_`{|}~-]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(value);
}

function sourceName(url = "") {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch (_) {
    return "";
  }
}

/**
 * The ways this contact may be approached, each with what is missing or why it is not offered.
 * `optedOut` wins over everything: someone who said no is never offered again.
 * `agreed` means they said on the phone that FloqR may write, which opens the countries that need a call first.
 */
function channelsFor({contact = {}, postalAddress = "", optedOut = false, agreed = false} = {}) {
  const code = countryCode(contact.country);
  const rule = WRITE_FIRST[code];
  const phone = String(contact.phone || "").replace(/[^\d+]/g, "");
  const handle = String(contact.instagram || "").trim().replace(/^@/, "");
  const state = (available, reason) => optedOut ? {ok: false, reason: "optedOut"} : available ? {ok: true, reason: ""} : {ok: false, reason};
  const written = has => !has ? "noContact" : !rule && !agreed ? "callFirst" : "";
  const emailReason = written(isEmail(contact.email)) ||
    (!sourceName(contact.sourceUrl) && !agreed ? "noSource" : rule?.needsPostalAddress && !line(postalAddress) ? "noPostalAddress" : "");
  const instagramReason = written(/^[a-z0-9._]{1,30}$/i.test(handle));
  return {
    email: state(!emailReason, emailReason),
    instagram: state(!instagramReason, instagramReason),
    call: state(phone.length >= 7, "noContact")
  };
}

/** {subject, body, openUrl} to check and send. An email needs `stopUrl` and `privacyUrl`, and also has an `outlookUrl`.
 * Throws when the channel is not allowed for this contact. */
function firstMessage({channel, contact = {}, sender = "", formUrl = "", stopUrl = "", privacyUrl = "", postalAddress = "", optedOut = false, agreed = false} = {}) {
  const allowed = channelsFor({contact, postalAddress, optedOut, agreed})[channel];
  if (!allowed?.ok) throw new Error(`Not offered: ${allowed?.reason || "unknown channel"}`);
  if (!TYPES.includes(contact.type)) throw new Error("Unknown provider type.");
  if (!line(contact.name) || !line(sender)) throw new Error("A name and a sender are needed.");
  if (!/^https:\/\/\S+$/.test(formUrl)) throw new Error("A form link is needed.");
  const lang = countryCode(contact.country) === "FR" ? "fr" : "en";
  const copy = COPY[lang];
  const values = {name: line(contact.name), sender: line(sender), source: sourceName(contact.sourceUrl)};
  const say = text => fill(text, values);
  const hello = say(["dj", "photoVideo", "promoter"].includes(contact.type) ? copy.helloPerson : copy.hello);
  const main = [hello, `${say(copy.intro)} ${say(copy.why[contact.type])}`, `${copy.ask}\n${formUrl}`, copy.review];

  if (channel === "call") {
    // Talking points for the caller: no link to read out, and the agreement to write comes from the call.
    return {subject: "", body: [say(copy.intro), say(copy.why[contact.type])].join("\n"), openUrl: `tel:${contact.phone.replace(/[^\d+]/g, "")}`};
  }
  if (channel === "instagram") {
    const handle = contact.instagram.trim().replace(/^@/, "");
    return {subject: "", body: [...main, `${copy.ad} ${copy.stop}`].join("\n\n"), openUrl: `https://ig.me/m/${handle}`};
  }
  if (!/^https:\/\/\S+$/.test(stopUrl)) throw new Error("A stop link is needed.");
  if (!/^https:\/\/\S+$/.test(privacyUrl)) throw new Error("A privacy policy link is needed.");
  const footer = [values.source && say(copy.source), copy.ad, copy.stop].filter(Boolean).join(" ");
  const body = [...main, line(sender), `${footer}\n${copy.stopLink}\n${stopUrl}\n${copy.privacy}\n${privacyUrl}`, line(postalAddress)].filter(Boolean).join("\n\n");
  const subject = say(copy.subject);
  const [to, su, text] = [contact.email, subject, body.replace(/\n/g, "\r\n")].map(encodeURIComponent);
  return {
    subject, body, openUrl: `mailto:${to}?subject=${su}&body=${text}`,
    outlookUrl: `https://outlook.office.com/mail/deeplink/compose?to=${to}&subject=${su}&body=${text}`
  };
}

module.exports = {TYPES, COPY, countryCode, channelsFor, firstMessage};

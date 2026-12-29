/* Provider update forms and first messages: everything between the form, Master Admin and the public record.
 * Firebase, Gemini, email and Storage come in through createService(), so the tests run without them.
 *   pageUpdateLinks/{hash}      one private form link: draft, photos, email code. 30 days.
 *   pageUpdates/{id}            what a provider sent, their private contact and the proof. 180 / 90 / 730 days.
 *   providerContacts/{key}      who was contacted, who agreed, who said no
 *   outreachSettings/default    sender name and postal address for first messages
 *   pageUpdateThrottle/{hour}   how many forms were opened this hour; no personal data
 *   entityProfiles/{id}         public details of organizers, promoters, DJs and photographers; venues stay in clubLocations
 * djProfiles and promoterProfiles are not used: they also hold role requests that nobody approved yet. */
"use strict";

const crypto = require("crypto");
const core = require("./page-update-core");
const record = require("./page-update-record");
const english = require("./page-update-english");
const {FORMS, fieldsOf, formForVenue} = require("./page-update-forms");
const words = require("./page-update-text");
const entity = require("./entity-page-core");
const {isStopped} = require("./message-optout");
const {ensureEntitySlug, resolveEntity} = require("./entity-page-store");
const firstContact = require("./first-contact-core");
const {eventDateFields, countryCode, normalizeHandle} = require("./discovery-normalize");
const {artistNames, promoterNames} = require("./discovery-gates-core");

const DAY = 86400000;
const LIMITS = {startsPerHour: 40, codes: 5, photos: 10, flyers: record.MAX_EVENTS, photoBytes: 4 * 1024 * 1024, draftBytes: 120000};
const ENGLISH_CALLS = {sent: 40, open: 15};
const KEEP_CONTACT = {contacted: 365, agreed: 730, declined: 1095};
const CONSENT = "FloqR may contact me about working together. I can stop this at any time.";
const TOKEN = /^[A-Za-z0-9_-]{43}$/;
const ID = /^[A-Za-z0-9_-]{1,200}$/;

class PageUpdateError extends Error {
  constructor(code, message, details) {
    super(message);
    this.code = code;
    this.details = details;
  }
}
const fail = (code, message, details) => { throw new PageUpdateError(code, message, details); };
const EXPIRED = "This link is not valid or has expired. Ask FloqR for a new one, or start again here.";

const millis = value => (value?.toMillis ? value.toMillis() : value ? new Date(value).getTime() : 0);
const short = (value, max = 160) => record.oneLine(value).slice(0, max);
const pick = (list, wanted) => (Array.isArray(wanted) ? [...new Set(wanted)].filter(i => Number.isInteger(i) && i >= 0 && i < list.length) : []);

/** Real picture types only, read from the first bytes and not from what the browser claims. */
function imageType(buffer) {
  if (buffer.length > 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return {mime: "image/jpeg", ext: "jpg"};
  if (buffer.length > 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return {mime: "image/png", ext: "png"};
  return null;
}

function createService({db, ask, mail, files, siteOrigin, pageOrigin, now = Date.now}) {
  const links = db.collection("pageUpdateLinks");
  const updates = db.collection("pageUpdates");
  const contacts = db.collection("providerContacts");
  const liveRef = (type, id) => db.collection(type === "venue" ? "clubLocations" : "entityProfiles").doc(id);
  const contactKey = ({type, targetId, name}) => entity.targetKey(type, targetId || `name-${entity.slugify(name)}`);
  const pageUrl = slug => (slug ? `${pageOrigin()}/${slug}` : "");
  const formUrl = token => `${siteOrigin()}/page-update.html#t=${token}`;
  const stopUrl = token => `${siteOrigin()}/page-update.html#stop=${token}`;
  /** Kept when a contact is saved again: one first email only, and the stop link in it keeps working. */
  const emailTrace = old => (old?.emailedAt ? {emailedAt: old.emailedAt, emailStopHash: old.emailStopHash} : {});
  const newStopToken = () => crypto.randomBytes(32).toString("base64url");

  /** The public record, or null. A deleted venue counts as missing. */
  async function loadLive(type, id) {
    if (!id || !ID.test(id)) return null;
    const snap = await liveRef(type, id).get();
    if (!snap.exists) return null;
    const live = snap.data();
    return (type === "venue" ? entity.venueIsPublic(live) : live.type === type) ? live : null;
  }

  async function currentSlug(type, id) {
    if (!id) return "";
    const snap = await db.collection("entityPageTargets").doc(entity.targetKey(type, id)).get();
    return snap.exists ? snap.data().slug || "" : "";
  }

  async function openLink(token) {
    if (!TOKEN.test(String(token || ""))) fail("not-found", EXPIRED);
    const ref = links.doc(core.sha(token));
    const snap = await ref.get();
    if (!snap.exists || millis(snap.data().expireAt) <= now()) fail("not-found", EXPIRED);
    return {ref, link: snap.data()};
  }

  const unsent = link => { if (link.sentAt) fail("failed-precondition", "Thank you, we have it"); };

  /** Reads and changes the link in one step, so limits hold when requests arrive together. */
  const onLink = (ref, change) => db.runTransaction(async tx => {
    const snap = await tx.get(ref);
    if (!snap.exists) fail("not-found", EXPIRED);
    const {patch, result} = change(snap.data());
    if (patch) tx.update(ref, patch);
    return result;
  });

  async function createLink({type, form, targetId = "", name, city = "", country = "", sentToOfficialContact = false}) {
    const link = core.newLink({type, targetId, sentToOfficialContact}, now());
    await links.doc(link.id).set({
      ...link.record, form, name, city, country, photos: [], englishCalls: 0, codesSent: 0,
      instagramCode: String(crypto.randomInt(100000, 1000000)), createdAt: new Date(now())
    });
    return link;
  }

  /* ---- the form ---- */

  async function start({form, name, city, page}) {
    const hour = new Date(now()).toISOString().slice(0, 13);
    const counter = db.collection("pageUpdateThrottle").doc(hour);
    const allowed = await db.runTransaction(async tx => {
      const snap = await tx.get(counter);
      const count = snap.exists ? snap.data().starts : 0;
      if (count >= LIMITS.startsPerHour) return false;
      tx.set(counter, {starts: count + 1, expireAt: new Date(now() + 2 * 3600000)});
      return true;
    });
    if (!allowed) fail("resource-exhausted", "Too many tries. Please come back in an hour.");

    if (page) {
      const found = await resolveEntity(db, short(page, 100));
      const live = found && await loadLive(found.type, found.targetId);
      if (!live) fail("not-found", EXPIRED);
      const link = await createLink({
        type: found.type, form: found.type === "venue" ? formForVenue(live) : live.form, targetId: found.targetId,
        name: short(live.locationName || live.name || live.brandName), city: short(live.city, 80), country: short(live.country, 80)
      });
      return {token: link.token};
    }
    if (!Object.hasOwn(FORMS, form)) fail("invalid-argument", "Pick one");
    const typed = {name: short(name), city: short(city, 80)};
    if (typed.name.length < 2) fail("invalid-argument", "Fill this in.");
    const {type} = FORMS[form];
    // Only an exact name opens an existing page. Anything else is matched by Master Admin.
    let targetId = "";
    for (const slug of [...new Set([entity.slugify(`${typed.name} ${typed.city}`), entity.slugify(typed.name)])]) {
      const found = slug ? await resolveEntity(db, slug) : null;
      const live = found?.type === type ? await loadLive(type, found.targetId) : null;
      if (live && (!typed.city || !live.city || entity.slugify(live.city) === entity.slugify(typed.city))) {
        targetId = found.targetId;
        break;
      }
    }
    const link = await createLink({type, form, targetId, ...typed});
    return {token: link.token};
  }

  function proofChoices(link, live) {
    if (link.sentToOfficialContact) return {official: true};
    return {
      domain: core.ownDomain(live?.officialWebsite || live?.website), instagram: normalizeHandle(live?.instagramHandle || live?.socialMediaHandles?.instagram || ""),
      code: link.instagramCode, emailConfirmed: !!link.codeConfirmed
    };
  }

  /** The start screen, before there is a link. */
  async function welcome({lang}) {
    const language = words.langOf(lang);
    return {lang: language, words: words.dictionary(language), forms: Object.entries(FORMS).map(([key, {label, summary}]) => ({key, label, summary}))};
  }

  async function get({token, lang}) {
    const {link} = await openLink(token);
    const language = words.langOf(lang);
    const live = await loadLive(link.type, link.targetId);
    const base = {lang: language, words: words.dictionary(language), page: pageUrl(await currentSlug(link.type, link.targetId)), sent: !!link.sentAt};
    if (link.sentAt) return base;
    const forms = link.type === "venue" ? Object.keys(FORMS).filter(key => FORMS[key].type === "venue") : [link.form];
    const answers = live ? record.prefill(link.form, live) : {name: link.name, city: link.city, country: countryCode(link.country) || undefined};
    return {
      ...base, form: link.form, forms: Object.fromEntries(forms.map(key => [key, FORMS[key]])), found: !!live, answers,
      callingCodes: record.callingCodes(), draft: link.draft ? JSON.parse(link.draft) : null, maxEvents: record.MAX_EVENTS, share: record.SHARE, languages: Object.keys(english.LANGUAGE_NAMES),
      photos: (link.photos || []).map(({id, kind, url}) => ({id, kind, url})), proof: proofChoices(link, live)
    };
  }

  /** The private contact is not part of the draft: the browser sends it only with the finished form. */
  async function save({token, draft}) {
    const {ref, link} = await openLink(token);
    unsent(link);
    const {form, values, english: texts, lang, show, events, djs} = draft || {};
    const kept = JSON.stringify({form, values, english: texts, lang, show, events, djs});
    if (kept.length > LIMITS.draftBytes) fail("invalid-argument", "This is too long.");
    await ref.update({draft: kept});
    return {saved: true};
  }

  async function checkEnglish({token, lang, items}) {
    const {ref} = await openLink(token);
    const clean = english.cleanItems(items);
    if (!clean.length) return {items: []};
    const allowed = await onLink(ref, link => {
      unsent(link);
      const limit = link.sentToOfficialContact ? ENGLISH_CALLS.sent : ENGLISH_CALLS.open;
      return (link.englishCalls || 0) >= limit ? {result: false} : {patch: {englishCalls: (link.englishCalls || 0) + 1}, result: true};
    });
    return {items: allowed ? await english.makeEnglish(clean, lang, ask) : clean.map(({id}) => ({id, english: "", ok: false}))};
  }

  async function uploadPhoto({token, kind, data}) {
    const {ref, link} = await openLink(token);
    unsent(link);
    if (!["logo", "photo", "flyer"].includes(kind)) fail("invalid-argument", "Pick one");
    const wrong = "This picture could not be added. Use a JPG or PNG photo.";
    if (typeof data !== "string" || data.length > LIMITS.photoBytes * 1.4) fail("invalid-argument", wrong);
    const buffer = Buffer.from(data, "base64");
    const image = imageType(buffer);
    if (!image || buffer.length > LIMITS.photoBytes) fail("invalid-argument", wrong);
    const id = crypto.randomBytes(8).toString("hex");
    const path = `page-update-uploads/${ref.id}/${id}.${image.ext}`;
    const url = await files.save(path, buffer, image.mime);
    const limit = kind === "flyer" ? LIMITS.flyers : LIMITS.photos;
    const result = await onLink(ref, row => {
      // A new logo takes the place of the old one.
      const photos = (row.photos || []).filter(photo => kind !== "logo" || photo.kind !== "logo");
      if (row.sentAt || photos.filter(photo => photo.kind === kind).length >= limit) return {result: null};
      return {patch: {photos: [...photos, {id, kind, path, url, mime: image.mime, ext: image.ext}]}, result: {id, kind, url}};
    });
    if (!result) {
      await files.remove(path);
      fail("resource-exhausted", wrong);
    }
    return result;
  }

  async function removePhoto({token, id}) {
    const {ref} = await openLink(token);
    const gone = await onLink(ref, link => {
      unsent(link);
      const photo = (link.photos || []).find(row => row.id === id);
      return photo ? {patch: {photos: link.photos.filter(row => row.id !== id)}, result: photo} : {result: null};
    });
    if (gone) await files.remove(gone.path);
    return {removed: !!gone};
  }

  async function sendCode({token, email, lang}) {
    const {ref, link} = await openLink(token);
    unsent(link);
    const address = short(email, 200).toLowerCase();
    const live = await loadLive(link.type, link.targetId);
    const website = live?.officialWebsite || live?.website;
    const domain = core.ownDomain(website);
    if (!domain || !record.isEmail(address) || !core.emailProvesEntity(address, website)) fail("invalid-argument", "Use an address at {domain}.", {domain});
    const {code, record: row} = core.newCode({email: address, type: link.type, targetId: link.targetId}, now());
    const allowed = await onLink(ref, current => ((current.codesSent || 0) >= LIMITS.codes ? {result: false} :
      {patch: {codesSent: (current.codesSent || 0) + 1, code: {...row, email: address}, codeConfirmed: ""}, result: true}));
    if (!allowed) fail("resource-exhausted", "Too many tries. Please come back in an hour.");
    const say = (text, values) => words.say(text, lang, values);
    await mail({
      to: address, kind: "pageUpdateCode",
      // Subjects are kept in the mail log, so the code is only in the body.
      subject: say("Your FloqR code: {code}", {code: ""}).replace(/[\s:]+$/, ""),
      text: `${say("Your FloqR code: {code}", {code})}\n\n${say("Enter this code on the FloqR form. It works for 15 minutes. If you did not ask for it, ignore this email.")}`
    });
    return {sent: true};
  }

  async function verifyCode({token, code}) {
    const {ref} = await openLink(token);
    const state = await onLink(ref, link => {
      unsent(link);
      const answer = core.checkCode(link.code, {code, email: link.code?.email, type: link.type, targetId: link.targetId}, now());
      if (answer === "ok") return {patch: {code: null, codeConfirmed: link.code.email}, result: answer};
      return answer === "wrong" ? {patch: {code: {...link.code, tries: (link.code.tries || 0) + 1}}, result: answer} : {result: answer};
    });
    if (state !== "ok") fail("invalid-argument", state === "wrong" ? "That code is not right." : "That code no longer works. Ask for a new one.");
    return {confirmed: true};
  }

  function checkForm(link, input) {
    const form = Object.hasOwn(FORMS, input.form) && FORMS[input.form].type === link.type ? input.form : link.form;
    const {values, errors} = record.cleanValues(form, input.values);
    const events = FORMS[form].noEvents ? {events: [], errors: {}} : record.cleanEvents(input.events, now());
    const hasDjs = FORMS[form].sections.some(section => section.kind === "djs");
    const djs = hasDjs ? record.cleanDjs(input.djs, now()) : {djs: {rows: [], share: []}, errors: {}};
    return {form, values, events: events.events, djs: djs.djs, errors: {...errors, ...events.errors, ...djs.errors}};
  }

  /** Checks one step without saving, so the browser and the server never disagree about a mistake. */
  async function check({token, ...input}) {
    const {link} = await openLink(token);
    unsent(link);
    const {errors, values} = checkForm(link, input);
    const shown = Object.fromEntries(Object.entries(values).filter(([, value]) => value?.shown).map(([key, value]) => [key, value.shown]));
    const phone = record.cleanPhone(input.contact?.phone);
    if (phone.error) errors["contact.phone"] = phone.error;
    else if (phone.value) shown["contact.phone"] = phone.value.shown;
    return {errors, shown};
  }

  function cleanContact(input = {}) {
    const errors = {};
    const contact = {name: short(input.name, 100), role: short(input.role, 80), email: short(input.email, 200).toLowerCase(), phone: ""};
    if (!contact.name) errors["contact.name"] = ["Fill this in."];
    if (!record.isEmail(contact.email)) errors["contact.email"] = ["Enter an email such as info@yourname.com"];
    const phone = record.cleanPhone(input.phone);
    if (phone.error) errors["contact.phone"] = phone.error;
    else contact.phone = phone.value?.e164 || "";
    return {contact, errors};
  }

  async function submit({token, ...input}) {
    const {ref, link} = await openLink(token);
    unsent(link);
    const answers = checkForm(link, input);
    const {contact, errors} = cleanContact(input.contact);
    Object.assign(errors, answers.errors);
    if (input.allowed !== true) errors.allowed = ["Fill this in."];
    if (Object.keys(errors).length) fail("invalid-argument", "Fields that need fixing: {n}", {errors, n: Object.keys(errors).length});

    const lang = Object.hasOwn(english.LANGUAGE_NAMES, input.lang) ? input.lang : "en";
    const live = await loadLive(link.type, link.targetId);
    const texts = input.english || {};
    const made = record.recordOf(answers.form, answers.values, texts, lang, live || {});
    const changes = core.changesOf(record.liveView(answers.form, live || {}), made.sent, Object.keys(made.sent));
    const photos = link.photos || [];
    const events = answers.events.map(event => {
      const at = (Array.isArray(input.events) ? input.events : []).findIndex(row => short(row?.name) === event.name && row?.date === event.date);
      return {
        ...event, flyer: photos.some(photo => photo.id === event.flyer && photo.kind === "flyer") ? event.flyer : "",
        text: event.about ? record.englishOf(event.about, texts[`event:${at}`], lang) : null
      };
    });
    const proof = core.proofOf({link, codeEmail: link.codeConfirmed, liveWebsite: live?.officialWebsite || live?.website});
    const id = ref.id.slice(0, 24);
    await db.runTransaction(async tx => {
      const snap = await tx.get(ref);
      if (!snap.exists) fail("not-found", EXPIRED);
      unsent(snap.data());
      tx.set(updates.doc(id), {
        type: link.type, form: answers.form, targetId: live ? link.targetId : "", name: answers.values.name || link.name, city: answers.values.city || link.city || "",
        country: answers.values.country || "", lang, status: "pending", changes, texts: made.texts, events, djs: answers.djs,
        photos: photos.filter(photo => photo.kind !== "flyer" || events.some(event => event.flyer === photo.id)),
        contact, mayContact: input.mayContact === true, consentText: input.mayContact === true ? CONSENT : "",
        proof: {...proof, email: link.codeConfirmed || "", choice: ["email", "instagram", "manual"].includes(input.proof?.choice) ? input.proof.choice : "",
          note: record.block(input.proof?.note).slice(0, 600), instagramCode: link.instagramCode || ""},
        uploads: ref.id, createdAt: new Date(now()), updatedAt: new Date(now()), expireAt: core.keepUntil("pending", now())
      });
      tx.update(ref, {sentAt: new Date(now()), draft: "", code: null});
    });
    return {sent: true};
  }

  async function stop({token}) {
    if (!TOKEN.test(String(token || ""))) fail("not-found", EXPIRED);
    for (const field of ["stopHash", "emailStopHash"]) {
      const found = await contacts.where(field, "==", core.sha(token)).limit(1).get();
      if (found.docs.length) await decline(found.docs[0].id, found.docs[0].data());
    }
    return {stopped: true};
  }

  /** Keeps only what is needed to never write again. */
  const decline = (key, {type, targetId = "", name = ""}) => contacts.doc(key).set({
    type, targetId, name, status: "declined", updatedAt: new Date(now()), expireAt: new Date(now() + KEEP_CONTACT.declined * DAY)
  });

  /* ---- Master Admin: page updates ---- */

  const adminRow = (id, row) => ({
    id, type: row.type, form: row.form, formLabel: FORMS[row.form]?.label || row.type, targetId: row.targetId, name: row.name, city: row.city, lang: row.lang,
    status: row.status, sentAtMs: millis(row.createdAt), proof: row.proof, contact: row.contact, mayContact: row.mayContact,
    changes: row.changes.map(change => ({...change, label: fieldsOf(row.form).find(field => field.key === change.field)?.label || change.field, text: row.texts?.[change.field] || null})),
    events: row.events, djs: row.djs, photos: row.photos.map(({id: photo, kind, url}) => ({id: photo, kind, url})), decision: row.decision || null
  });

  async function list({status = "pending"} = {}) {
    if (!["pending", "approved", "rejected"].includes(status)) fail("invalid-argument", "Unknown status.");
    const snap = await updates.where("status", "==", status).limit(200).get();
    const rows = snap.docs.map(doc => adminRow(doc.id, doc.data()));
    return {rows: rows.sort((a, b) => Number(!!b.proof?.verified) - Number(!!a.proof?.verified) || a.sentAtMs - b.sentAtMs)};
  }

  /** Pages an update could belong to, for one that arrived without a match. */
  async function findPages({type, query}) {
    const wanted = entity.slugify(query);
    if (wanted.length < 2) return {rows: []};
    const snap = type === "venue" ? await db.collection("clubLocations").limit(1000).get() : await db.collection("entityProfiles").where("type", "==", type).limit(1000).get();
    const rows = snap.docs.map(doc => ({id: doc.id, live: doc.data()}))
      .filter(({live}) => (type === "venue" ? entity.venueIsPublic(live) : true))
      .map(({id, live}) => ({id, name: short(entity.venueName(live)), city: short(live.city, 80)}));
    return {rows: rows.filter(row => entity.slugify(`${row.name} ${row.city}`).includes(wanted)).slice(0, 20)};
  }

  async function venueIdOf(event) {
    for (const name of [`${event.venue} ${event.city}`, event.venue]) {
      const slug = entity.slugify(name);
      const found = slug ? await resolveEntity(db, slug) : null;
      if (found?.type !== "venue") continue;
      const live = await loadLive("venue", found.targetId);
      if (live && (!event.city || entity.slugify(live.city) === entity.slugify(event.city))) return {id: found.targetId, live};
    }
    return null;
  }

  async function eventRecord(row, event, target, flyerUrl) {
    const venue = row.type === "venue" ? {id: target.id, live: target.live} : event.venue ? await venueIdOf(event) : null;
    const share = target.live?.pageDetails?.shareDates;
    const onVenue = row.type !== "dj" || (Array.isArray(share) && share.includes("On the club's page"));
    const place = venue?.live || {};
    const city = short(place.city || event.city || row.city, 80);
    const country = short(place.country || target.live?.country || record.countryName(row.country), 80);
    const dated = eventDateFields({eventDate: event.date, eventTime: event.time, city, country, timeZone: place.timeZone || ""});
    const artists = event.lineup.length ? event.lineup : row.type === "dj" ? [target.name] : [];
    const locationId = venue && onVenue ? venue.id : "";
    return {
      id: entity.slugify(`${event.name} ${city} ${event.date}`) || `event-${core.sha(`${event.name}|${city}|${event.date}`).slice(0, 16)}`,
      data: {
        eventName: event.name, locationId, clubLocationId: locationId, eventDate: event.date, eventTime: event.time, eventDay: dated.eventDay || "",
        eventTimeZone: dated.eventTimeZone || "", eventStartIso: dated.eventStartIso || "", description: event.text?.english || "",
        locationName: short(place.locationName || event.venue), city, country, artists, artistsOrDjs: artists, ticketUrl: event.link, ...(flyerUrl ? {imageUrl: flyerUrl} : {}),
        pageText: event.text && event.text.lang !== "en" ? {about: {lang: event.text.lang, text: event.text.original}} : {},
        active: true, status: "active", visibility: "public", lifecycleStatus: "upcoming", ownerConfirmed: true
      },
      entityKey: entity.targetKey(row.type, target.id)
    };
  }

  /** What a DJ asked for: a date they shared nowhere stays off the site. */
  const datesHidden = (row, live) => row.type === "dj" && !(Array.isArray(live?.pageDetails?.shareDates) && live.pageDetails.shareDates.length);

  /** The confirmed rows of a club's DJ schedule, or null when the club shares it nowhere. */
  function scheduleOf(djs, confirmed) {
    const rows = djs.rows.filter((_, index) => confirmed.includes(index));
    if (!rows.length || !djs.share.length) return null;
    return {rows, share: djs.share, keys: djs.share.includes("On the DJ's page") ? [...new Set(rows.map(row => entity.slugify(row.name)).filter(Boolean))] : []};
  }

  async function decide({id, approve, fields = [], events = [], photos = [], djs = [], targetId = "", createNew = false, reason = ""}, by = "") {
    if (!ID.test(String(id || ""))) fail("invalid-argument", "Unknown update.");
    const ref = updates.doc(id);
    const snap = await ref.get();
    if (!snap.exists) fail("not-found", "This update no longer exists.");
    const row = snap.data();
    if (row.status !== "pending") fail("failed-precondition", "This update was already decided.");
    if (approve !== true) {
      const why = short(reason, 300);
      if (why.length < 8) fail("invalid-argument", "Write why you reject it, in at least 8 characters.");
      await db.runTransaction(async tx => {
        if ((await tx.get(ref)).data()?.status !== "pending") fail("failed-precondition", "This update was already decided.");
        tx.update(ref, {status: "rejected", decision: {by, reason: why, at: new Date(now())}, updatedAt: new Date(now()), expireAt: core.keepUntil("rejected", now())});
      });
      await files.removeAll(`page-update-uploads/${row.uploads}/`);
      const mailed = await tell(row, "We could not use your changes on FloqR", []);
      return {status: "rejected", mailed};
    }

    const allowed = row.changes.map(change => change.field).filter(field => Array.isArray(fields) && fields.includes(field));
    const eventRows = pick(row.events, events);
    const djRows = pick(row.djs.rows, djs);
    const chosen = row.photos.filter(photo => photo.kind !== "flyer" && Array.isArray(photos) && photos.includes(photo.id));
    if (!allowed.length && !eventRows.length && !djRows.length && !chosen.length) fail("invalid-argument", "Tick at least one change, or reject the update.");

    const known = row.targetId || String(targetId || "");
    const isNew = !known;
    if (isNew && row.type === "venue") fail("failed-precondition", "Choose the venue this update belongs to. A venue that is not on FloqR yet is added in Import to FloqR first.");
    if (isNew && createNew !== true) fail("failed-precondition", "Choose an existing page, or create a new one.");
    if (isNew && !allowed.includes("name")) fail("invalid-argument", "A new page needs its name. Tick the name too.");
    const target = {id: known || `${row.type}-${id}`};
    if (!isNew && !await loadLive(row.type, target.id)) fail("not-found", "The page this update belongs to is not live.");

    const copies = {};
    for (const photo of [...chosen, ...eventRows.map(index => row.photos.find(item => item.id === row.events[index].flyer)).filter(Boolean)]) {
      copies[photo.id] = await files.copy(photo.path, `entity-media/${row.type}/${target.id}/${photo.id}.${photo.ext}`);
    }

    // First pass outside the transaction: event records look up venues by name.
    const before = isNew ? {type: row.type, form: row.form} : (await liveRef(row.type, target.id).get()).data();
    // A page picked by hand has no "before" to compare with.
    const changes = row.targetId ? row.changes : row.changes.map(change => ({...change, before: record.liveView(row.form, before)[change.field]}));
    const planned = core.applyApproval({live: record.liveView(row.form, before), changes, approved: allowed}).patch;
    target.live = {...before, pageDetails: {...before.pageDetails, ...(Object.hasOwn(planned, "shareDates") ? {shareDates: planned.shareDates} : {})}};
    target.name = short(planned.name || entity.venueName(before) || row.name);
    const eventDocs = [];
    if (!datesHidden(row, target.live)) {
      for (const index of eventRows) eventDocs.push(await eventRecord(row, row.events[index], target, copies[row.events[index].flyer] || ""));
    }

    const stale = await db.runTransaction(async tx => {
      const current = await tx.get(ref);
      if (current.data()?.status !== "pending") fail("failed-precondition", "This update was already decided.");
      const targetRef = liveRef(row.type, target.id);
      const liveSnap = await tx.get(targetRef);
      const live = liveSnap.exists ? liveSnap.data() : before;
      const eventSnaps = [];
      for (const event of eventDocs) eventSnaps.push(await tx.get(db.collection("events").doc(event.id)));

      const accepted = core.applyApproval({live: record.liveView(row.form, live), changes, approved: allowed});
      const {patch, confirmed} = record.livePatch(row.form, accepted.patch, row.texts, live);
      const logo = chosen.find(photo => photo.kind === "logo");
      if (logo) patch.logoUrl = copies[logo.id];
      const gallery = chosen.filter(photo => photo.kind === "photo").map(photo => ({mediaUrl: copies[photo.id], url: copies[photo.id], mediaType: "image", title: ""}));
      if (gallery.length) patch.publicGallery = [...(Array.isArray(live.publicGallery) ? live.publicGallery : []), ...gallery].slice(-24);
      if (djRows.length) {
        const schedule = scheduleOf(row.djs, djRows);
        patch.djSchedule = schedule;
        patch.djScheduleKeys = schedule?.keys || [];
      }
      const common = {ownerConfirmedFields: [...new Set([...confirmed, ...Object.keys(patch).map(path => path.split(".")[0])])].sort(), ownerConfirmedAt: new Date(now())};
      if (!liveSnap.exists) tx.set(targetRef, {type: row.type, form: row.form, createdAt: new Date(now())});
      tx.update(targetRef, {...patch, ...common, ...(row.type === "venue" ? {pageForm: row.form} : {form: row.form})});
      eventDocs.forEach((event, index) => {
        const old = eventSnaps[index].exists ? eventSnaps[index].data() : null;
        const keys = [...new Set([...(old?.entityKeys || []), event.entityKey])];
        const eventRef = db.collection("events").doc(event.id);
        if (!old) tx.set(eventRef, {...event.data, entityKeys: keys, createdAt: new Date(now()), updatedAt: new Date(now())});
        else {
          // An event FloqR already knew keeps every detail this provider left empty.
          const filled = Object.fromEntries(Object.entries(event.data).filter(([, value]) => value !== "" && !(Array.isArray(value) && !value.length)));
          tx.update(eventRef, {...filled, entityKeys: keys, updatedAt: new Date(now())});
        }
      });
      tx.update(ref, {
        status: "approved", targetId: target.id, decision: {by, at: new Date(now()), fields: Object.keys(accepted.patch), stale: accepted.stale, events: eventDocs.map(event => event.id), djs: djRows},
        updatedAt: new Date(now()), expireAt: core.keepUntil("approved", now())
      });
      return accepted.stale;
    });

    const live = (await liveRef(row.type, target.id).get()).data();
    const slug = await ensureEntitySlug(db, {type: row.type, id: target.id, name: entity.venueName(live), city: live.city || "", country: live.country || ""}, new Date(now()));
    await files.removeAll(`page-update-uploads/${row.uploads}/`);
    const footer = row.mayContact ? await agreeByForm(row, target.id, live) : [];
    const mailed = await tell(row, "Your FloqR page is updated", ["We checked your changes and updated your page:", pageUrl(slug)], footer);
    return {status: "approved", stale, page: pageUrl(slug), mailed, datesHidden: eventRows.length > 0 && datesHidden(row, live)};
  }

  /** The consent counts from the moment FloqR checked who gave it. Returns the lines with the way to stop. */
  async function agreeByForm(row, targetId, live) {
    const stopToken = newStopToken();
    const ref = contacts.doc(contactKey({type: row.type, targetId}));
    await ref.set({
      ...emailTrace((await ref.get()).data()), type: row.type, targetId, name: short(entity.venueName(live)), city: short(live.city, 80), country: short(live.country, 80), person: row.contact.name,
      email: row.contact.email, phone: row.contact.phone, lang: row.lang, status: "agreed", agreedVia: "form", consentText: row.consentText, consentAt: row.createdAt,
      stopHash: core.sha(stopToken), updatedAt: new Date(now()), expireAt: new Date(now() + KEEP_CONTACT.agreed * DAY)
    });
    return ["To stop messages about working together:", stopUrl(stopToken)];
  }

  /** The decision stands even when the email fails; Master Admin sees that it did. */
  async function tell(row, subject, lines, footer = []) {
    const say = text => words.say(text, row.lang);
    try {
      await mail({to: row.contact.email, kind: "pageUpdateResult", subject: say(subject), text: [say(subject), ...lines.map(say), ...footer.map(say)].filter(Boolean).join("\n\n")});
      return true;
    } catch (error) {
      console.error("page update email", error?.message || error);
      return false;
    }
  }

  /** The Instagram account shown on the page answered with the code. */
  async function confirmInstagram({id}) {
    const ref = updates.doc(String(id || "-"));
    const snap = await ref.get();
    if (!snap.exists) fail("not-found", "This update no longer exists.");
    await ref.update({proof: {...snap.data().proof, ...core.proofOf({instagramConfirmed: true})}, updatedAt: new Date(now())});
    return {confirmed: true};
  }

  /** A DJ said yes after the update was approved. */
  async function confirmDjs({id, djs}) {
    const ref = updates.doc(String(id || "-"));
    return db.runTransaction(async tx => {
      const snap = await tx.get(ref);
      const row = snap.exists ? snap.data() : null;
      if (row?.status !== "approved" || row.type !== "venue") fail("failed-precondition", "Approve the update first.");
      const targetRef = liveRef("venue", row.targetId);
      if (!(await tx.get(targetRef)).exists) fail("not-found", "The page this update belongs to is not live.");
      const confirmed = pick(row.djs.rows, djs);
      const schedule = scheduleOf(row.djs, confirmed);
      tx.update(targetRef, {djSchedule: schedule, djScheduleKeys: schedule?.keys || []});
      tx.update(ref, {decision: {...row.decision, djs: confirmed}, updatedAt: new Date(now())});
      return {confirmed: confirmed.length};
    });
  }

  /** Takes an organizer's, promoter's, DJ's or photographer's page away. Venues are deleted where venues are managed. */
  async function removePage({id, reason}, by = "") {
    const why = short(reason, 300);
    if (why.length < 8) fail("invalid-argument", "Write why you remove it, in at least 8 characters.");
    const ref = updates.doc(String(id || "-"));
    const snap = await ref.get();
    const row = snap.exists ? snap.data() : null;
    if (row?.status !== "approved" || row.type === "venue") fail("failed-precondition", "This page can't be removed here.");
    await liveRef(row.type, row.targetId).delete();
    const pages = await db.collection("entityPages").where("targetId", "==", row.targetId).limit(50).get();
    for (const page of pages.docs.filter(doc => doc.data().type === row.type)) await page.ref.delete();
    await db.collection("entityPageTargets").doc(entity.targetKey(row.type, row.targetId)).delete();
    await files.removeAll(`entity-media/${row.type}/${row.targetId}/`);
    await ref.update({decision: {...row.decision, removed: {by, reason: why, at: new Date(now())}}, updatedAt: new Date(now())});
    return {removed: true};
  }

  /* ---- Master Admin: first messages ---- */

  /** What is known about a contact. A "no" given before the name had a page still counts. */
  async function savedContact(row) {
    const byName = (await contacts.doc(contactKey({...row, targetId: ""})).get()).data();
    if (byName?.status === "declined") return byName;
    return row.targetId ? (await contacts.doc(contactKey(row)).get()).data() : byName;
  }

  /** Replies go to the signed-in Master Admin until another address is saved. */
  async function settings(_input, _by, adminEmail = "") {
    const snap = await db.collection("outreachSettings").doc("default").get();
    const row = snap.exists ? snap.data() : {};
    return {sender: row.sender || "", postalAddress: row.postalAddress || "", replyTo: row.replyTo || adminEmail};
  }

  async function saveSettings({sender, postalAddress, replyTo}) {
    const row = {sender: short(sender, 80), postalAddress: short(postalAddress, 200), replyTo: short(replyTo, 200).toLowerCase()};
    if (row.replyTo && !record.isEmail(row.replyTo)) fail("invalid-argument", "Check the email address.");
    await db.collection("outreachSettings").doc("default").set({...row, updatedAt: new Date(now())});
    return row;
  }

  const publicContact = live => ({
    email: short(live.email).toLowerCase(), phone: short(live.telephone || live.phone, 40), instagram: normalizeHandle(live.instagramHandle || live.socialMediaHandles?.instagram || ""),
    sourceUrl: short(live.officialWebsite || live.website || live.sourceUrl, 500)
  });

  /** Everyone of one type FloqR knows about, with what happened so far. */
  async function targets({type}) {
    if (!entity.ENTITY_TYPES.has(type)) fail("invalid-argument", "Unknown provider type.");
    const rows = new Map();
    const add = row => { if (row.name && !rows.has(contactKey(row))) rows.set(contactKey(row), row); };
    if (type === "venue") {
      (await db.collection("clubLocations").limit(1000).get()).docs.filter(doc => entity.venueIsPublic(doc.data())).forEach(doc => {
        const live = doc.data();
        add({type, targetId: doc.id, name: short(entity.venueName(live)), city: short(live.city, 80), country: short(live.country, 80), ...publicContact(live)});
      });
    } else {
      (await db.collection("entityProfiles").where("type", "==", type).limit(1000).get()).docs.forEach(doc => {
        const live = doc.data();
        add({type, targetId: doc.id, name: short(live.name), city: short(live.city, 80), country: short(live.country, 80), ...publicContact(live)});
      });
      if (["dj", "promoter", "organizer"].includes(type)) {
        // The crawler does not tell promoters and organizers apart, so its names show under both.
        const today = new Date(now() - DAY).toISOString().slice(0, 10);
        const named = new Set([...rows.values()].map(row => entity.slugify(row.name)));
        (await db.collection("events").where("eventDate", ">=", today).limit(1000).get()).docs.forEach(doc => {
          const event = doc.data();
          const names = type === "dj" ? artistNames(event.artistsOrDjs || event.artists || []) : promoterNames(event.promoters || []);
          names.filter(name => !named.has(entity.slugify(name))).forEach(name => add({
            type, targetId: "", name: short(name), city: short(event.city, 80), country: short(event.country, 80), email: "", phone: "", instagram: "", sourceUrl: "",
            seenAt: short(event.eventName)
          }));
        });
      }
    }
    (await contacts.where("type", "==", type).limit(1000).get()).docs.map(doc => doc.data()).filter(row => millis(row.expireAt) > now()).forEach(saved => {
      const key = contactKey(saved);
      const base = rows.get(key) || {type, targetId: saved.targetId || "", name: saved.name, city: "", country: "", email: "", phone: "", instagram: "", sourceUrl: ""};
      const typed = Object.fromEntries(["city", "country", "email", "phone", "instagram", "sourceUrl"].filter(field => saved[field]).map(field => [field, saved[field]]));
      rows.set(key, {...base, ...(saved.status === "declined" ? {} : typed), status: saved.status, channel: saved.channel || "", statusAtMs: millis(saved.updatedAt)});
    });
    const {postalAddress} = await settings();
    return {
      rows: [...rows].map(([key, row]) => ({
        key, status: "", ...row,
        channels: firstContact.channelsFor({contact: row, postalAddress, optedOut: row.status === "declined", agreed: row.status === "agreed"})
      })).sort((a, b) => a.name.localeCompare(b.name))
    };
  }

  function cleanTarget(input = {}) {
    const type = entity.ENTITY_TYPES.has(input.type) ? input.type : fail("invalid-argument", "Unknown provider type.");
    const targetId = ID.test(String(input.targetId || "")) ? input.targetId : "";
    const row = {
      type, targetId, name: short(input.name), city: short(input.city, 80), country: short(input.country, 80), email: short(input.email, 200).toLowerCase(),
      phone: short(input.phone, 40), instagram: normalizeHandle(short(input.instagram, 200)), sourceUrl: record.cleanUrl(short(input.sourceUrl, 500))
    };
    if (!row.name || (!targetId && !entity.slugify(row.name))) fail("invalid-argument", "Fill in the name.");
    if (row.email && !record.isEmail(row.email)) fail("invalid-argument", "Check the email address.");
    return row;
  }

  /** What firstMessage needs, after checking that this contact may be written to on this channel. */
  async function messageOptions(row, channel) {
    const saved = await savedContact(row);
    const {sender, postalAddress} = await settings();
    if (!sender) fail("failed-precondition", "Fill in who the messages come from first.");
    const options = {channel, contact: row, sender, postalAddress, optedOut: saved?.status === "declined", agreed: saved?.status === "agreed"};
    const reason = firstContact.channelsFor(options)[channel]?.reason ?? "unknown";
    if (reason) fail("failed-precondition", reason);
    if (channel === "email" && saved?.emailedAt) fail("failed-precondition", "alreadyEmailed");
    return options;
  }

  async function privateLink(row, channel) {
    const live = await loadLive(row.type, row.targetId);
    const official = live ? publicContact(live) : {};
    const form = row.type === "venue" ? formForVenue(live || {}) : row.type;
    return createLink({
      type: row.type, form, targetId: live ? row.targetId : "", name: row.name, city: row.city, country: row.country,
      // The link itself is proof only when it goes to the contact already shown on the page.
      sentToOfficialContact: !!live && !!row[channel] && (row[channel] === official[channel] || (channel === "email" && core.emailProvesEntity(row.email, official.sourceUrl)))
    });
  }

  /** The text to check. An email shows "…" for its two private links, which are made when it is sent. */
  async function message({channel, ...input}) {
    const row = cleanTarget(input);
    const options = await messageOptions(row, channel);
    const url = channel === "call" ? `${siteOrigin()}/page-update.html` : formUrl(channel === "email" ? "…" : (await privateLink(row, channel)).token);
    return {...firstContact.firstMessage({...options, formUrl: url, stopUrl: stopUrl("…")}), key: contactKey(row)};
  }

  /** Sends one first email, once per contact. The contact is marked before sending, so two clicks can't send two emails. */
  async function sendEmail(input, by, adminEmail) {
    const row = cleanTarget(input);
    const key = contactKey(row);
    const options = await messageOptions(row, "email");
    const {replyTo} = await settings(null, by, adminEmail);
    if (!replyTo) fail("failed-precondition", "Fill in where replies go first.");
    if (await isStopped(db, {email: row.email}, "email")) fail("failed-precondition", "optedOut");
    const stopToken = newStopToken();
    const ref = contacts.doc(key);
    const old = await db.runTransaction(async tx => {
      const snap = await tx.get(ref);
      const saved = snap.exists ? snap.data() : null;
      if (saved?.status === "declined") fail("failed-precondition", "optedOut");
      if (saved?.emailedAt) fail("failed-precondition", "alreadyEmailed");
      const status = saved?.status === "agreed" ? "agreed" : "contacted";
      tx.set(ref, {
        ...(saved || {}), ...row, status, channel: "email", emailStopHash: core.sha(stopToken), emailedAt: new Date(now()),
        updatedAt: new Date(now()), expireAt: new Date(now() + KEEP_CONTACT[status] * DAY)
      });
      return saved;
    });
    try {
      const link = await privateLink(row, "email");
      const {subject, body} = firstContact.firstMessage({...options, formUrl: formUrl(link.token), stopUrl: stopUrl(stopToken)});
      await mail({to: row.email, kind: "providerFirstMessage", subject, text: body, fromName: `${options.sender}, FloqR`, replyTo});
    } catch (error) {
      console.error("first message email", error?.message || error);
      await (old ? ref.set(old) : ref.delete());
      fail("aborted", "SendGrid did not accept the email. Nothing was sent.");
    }
    return {key, status: "contacted"};
  }

  /** What happened: "contacted", "agreed" (they said yes on the phone) or "declined". */
  async function mark({status, channel, ...input}) {
    const row = cleanTarget(input);
    const key = contactKey(row);
    if (status === "declined") await decline(key, row);
    else if (["contacted", "agreed"].includes(status)) {
      const old = await savedContact(row);
      if (old?.status === "declined") fail("failed-precondition", "optedOut");
      if (old?.status === "agreed" && status === "contacted") return {key, status: "agreed"};
      await contacts.doc(key).set({
        ...emailTrace(old), ...row, status, channel: ["email", "instagram", "call"].includes(channel) ? channel : "", ...(status === "agreed" ? {agreedVia: "call"} : {}),
        updatedAt: new Date(now()), expireAt: new Date(now() + KEEP_CONTACT[status] * DAY)
      });
    } else fail("invalid-argument", "Unknown status.");
    return {key, status};
  }

  /** Photos of forms that were never sent, or whose update is gone. Firestore's TTL removes the records themselves. */
  async function cleanup() {
    const folders = await files.foldersOlderThan("page-update-uploads/", now() - 31 * DAY);
    let removed = 0;
    for (const folder of folders) {
      const update = await updates.doc(folder.slice(0, 24)).get();
      if (update.exists && update.data().status === "pending") continue;
      await files.removeAll(`page-update-uploads/${folder}/`);
      removed += 1;
    }
    return {removed};
  }

  return {
    form: {welcome, start, get, save, check, checkEnglish, uploadPhoto, removePhoto, sendCode, verifyCode, submit, stop},
    admin: {list, findPages, decide, confirmInstagram, confirmDjs, removePage, settings, saveSettings, targets, message, sendEmail, mark},
    cleanup
  };
}

module.exports = {PageUpdateError, createService, imageType, LIMITS, CONSENT};

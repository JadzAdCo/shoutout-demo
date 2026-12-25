/* Master Admin → AI Portal → Review & import → "Page updates" and "First messages".
   Page updates: what clubs, organizers, promoters, DJs and photographers sent through page-update.html. Nothing reaches a
   public page until it is ticked and approved here.
   First messages: FloqR writes the message. An email goes out through SendGrid when the Master Admin presses Send, once per
   contact. Instagram messages and calls are made by the Master Admin.
   Callable: pageUpdateAdmin (functions/page-update-functions.js). */
(function (root) {
  "use strict";

  const TYPES = {venue: "Clubs and venues", organizer: "Event organizers", promoter: "Promoters", dj: "DJs", photoVideo: "Photographers and videographers"};
  const DAYS = {mon: "Mon", tue: "Tue", wed: "Wed", thu: "Thu", fri: "Fri", sat: "Sat", sun: "Sun"};
  const PROOF = {officialLink: "Came through a link sent to the contact on their page", domainEmail: "Confirmed an email at their own website", instagram: "Confirmed from their Instagram account", manual: "Not proven yet"};
  const REASONS = {
    optedOut: "They asked not to be contacted.", noContact: "No contact details yet.", callFirst: "Call first in this country. After they agree, choose \"They agreed\".",
    noSource: "Add the web page where you found this address.", noPostalAddress: "Add your postal address above. Emails to the US need one.",
    alreadyEmailed: "FloqR already sent this contact an email. A first message goes out only once."
  };
  const STATUS = {contacted: "Contacted", agreed: "Agreed to hear from us", declined: "Do not contact"};
  const SHOW = 50;

  const byId = id => document.getElementById(id);
  let updates = [];
  let people = [];
  let bound = false;

  const call = (action, data) => root.firebase.app().functions("us-central1").httpsCallable("pageUpdateAdmin")({action, ...data}).then(result => result.data);

  function h(tag, attrs = {}, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs)) {
      if (value == null || value === false) continue;
      if (key.startsWith("on")) node.addEventListener(key.slice(2), value);
      else if (key === "value" || key === "checked") node[key] = value;
      else node.setAttribute(key, value === true ? "" : value);
    }
    node.append(...children.flat(3).filter(child => child != null && child !== false && child !== ""));
    return node;
  }

  function status(id, message, isError) {
    const node = byId(id);
    if (!node) return;
    node.textContent = message || "";
    node.classList.toggle("is-error", Boolean(isError));
  }

  function errorText(error) {
    const code = String(error?.code || "");
    if (code.includes("permission-denied")) return "Permission denied. Sign in as Master Admin.";
    if (REASONS[error?.message]) return REASONS[error.message];
    if (/internal|unavailable/.test(code)) return "The page update service did not answer. Try again in a minute.";
    return error?.message || String(error);
  }

  /** Runs one action with the button held, and shows the result where the person is looking. */
  async function act(event, statusId, work) {
    const button = event.currentTarget;
    button.disabled = true;
    try {
      await work();
    } catch (error) {
      status(statusId, errorText(error), true);
    } finally {
      button.disabled = false;
    }
  }

  function readable(value) {
    if (value == null || value === "") return "(empty)";
    if (Array.isArray(value)) return value.join(", ") || "(empty)";
    if (typeof value === "object") return Object.keys(DAYS).filter(day => value[day]).map(day => `${DAYS[day]} ${value[day].open}–${value[day].close}`).join(", ") || "(empty)";
    return String(value);
  }

  const tick = (checked, name, ...label) => h("label", {class: "page-update-tick"}, h("input", {type: "checkbox", checked, "data-pick": name}), h("span", {}, label));
  const picked = (card, name) => [...card.querySelectorAll(`[data-pick^="${name}:"]`)].filter(box => box.checked).map(box => box.dataset.pick.slice(name.length + 1));

  /* ---- Page updates ---- */

  function proofBlock(row) {
    const {proof} = row;
    return h("div", {class: "page-update-proof"},
      h("p", {}, h("strong", {}, proof.verified ? "Proof: " : "Check who sent this: "), PROOF[proof.method] || proof.method, proof.email ? ` (${proof.email})` : ""),
      proof.note && h("p", {class: "sub small"}, `They wrote: ${proof.note}`),
      !proof.verified && proof.choice === "instagram" && [h("p", {class: "sub small"}, `Message the Instagram account shown on their page. The answer must be the code ${proof.instagramCode}.`),
        h("button", {type: "button", onclick: event => act(event, "pageUpdatesStatus", async () => {
          await call("confirmInstagram", {id: row.id});
          await loadUpdates();
        })}, "The code was right")]);
  }

  /** For an update that arrived without a matching page. */
  function matchBlock(row, choice) {
    if (row.targetId) return null;
    const results = h("div", {});
    const query = h("input", {type: "search", value: row.name, "aria-label": "Find the page"});
    return h("div", {class: "page-update-match"}, h("p", {}, h("strong", {}, "No page matched this name.")), h("div", {class: "queue-actions"}, query,
      h("button", {type: "button", onclick: event => act(event, "pageUpdatesStatus", async () => {
        const {rows} = await call("findPages", {type: row.type, query: query.value});
        results.replaceChildren(...rows.map(page => h("label", {class: "page-update-tick"}, h("input", {type: "radio", name: `match-${row.id}`, onchange: () => { choice.targetId = page.id; choice.createNew = false; }}), h("span", {}, [page.name, page.city].filter(Boolean).join(", ")))),
          rows.length ? "" : h("p", {class: "sub small"}, "No page found."));
      })}, "Find")), results,
    row.type === "venue" ? h("p", {class: "sub small"}, "A venue that is not on FloqR yet is added in Import to FloqR first.") :
      h("label", {class: "page-update-tick"}, h("input", {type: "radio", name: `match-${row.id}`, onchange: () => { choice.targetId = ""; choice.createNew = true; }}), h("span", {}, "Create a new page")));
  }

  function updateCard(row) {
    const choice = {targetId: "", createNew: false};
    const card = h("article", {class: "page-update-card"});
    const pending = row.status === "pending";
    const djLine = dj => `${dj.name} (${dj.kind.toLowerCase()}), ${dj.day ? `every ${DAYS[dj.day]}` : dj.date} ${[dj.from, dj.until].filter(Boolean).join("–")}`;
    card.append(
      h("h3", {}, row.name), h("p", {class: "sub small"}, [row.formLabel, row.city, row.sentAtMs && new Date(row.sentAtMs).toLocaleString()].filter(Boolean).join(" · ")),
      proofBlock(row),
      h("p", {}, "Contact: ", [row.contact.name, row.contact.role, row.contact.email, row.contact.phone].filter(Boolean).join(" · "), row.mayContact ? " · May be contacted about working together" : ""),
      ...(pending ? [matchBlock(row, choice)].filter(Boolean) : []),
      h("h4", {}, "Changes"),
      row.changes.length ? h("div", {}, row.changes.map(change => {
        const lines = [h("strong", {}, change.label), h("br"), h("span", {class: "sub small"}, `Now: ${readable(change.before)}`), h("br"), `New: ${readable(change.after)}`,
          change.text && change.text.lang !== "en" && [h("br"), h("span", {class: "sub small"}, `Their words (${change.text.lang}): ${change.text.original}`)]];
        return pending ? tick(row.proof.verified, `field:${change.field}`, lines) : h("p", {}, lines);
      })) : h("p", {class: "sub small"}, "No changes to the page itself."));
    if (row.photos.some(photo => photo.kind !== "flyer") && pending) {
      card.append(h("h4", {}, "Pictures"), h("div", {class: "page-update-photos"}, row.photos.filter(photo => photo.kind !== "flyer").map(photo =>
        tick(row.proof.verified, `photo:${photo.id}`, h("img", {src: photo.url, alt: photo.kind === "logo" ? "New logo" : "New photo", loading: "lazy"}), photo.kind === "logo" ? "Logo" : "Photo"))));
    }
    if (row.events.length) {
      card.append(h("h4", {}, "Events"), h("div", {}, row.events.map((event, index) => {
        const lines = [h("strong", {}, event.name), ` ${[event.date, event.time, event.venue, event.city].filter(Boolean).join(" · ")}`, event.lineup.length ? [h("br"), `Line-up: ${event.lineup.join(", ")}`] : "",
          event.link && [h("br"), h("a", {href: event.link, target: "_blank", rel: "noopener noreferrer"}, "Ticket link")], event.text && [h("br"), event.text.english]];
        return pending ? tick(row.proof.verified, `event:${index}`, lines) : h("p", {}, lines);
      })));
    }
    if (row.djs.rows.length) {
      const done = row.decision?.djs || [];
      card.append(h("h4", {}, "DJ schedule"), h("p", {class: "sub small"}, `Tick a date only after the DJ told you it is right. ${row.djs.share.length ? `The club shares it: ${row.djs.share.join(", ")}.` : "The club keeps this schedule private, so nothing is shown."}`),
        h("div", {}, row.djs.rows.map((dj, index) => tick(done.includes(index), `dj:${index}`, djLine(dj)))));
    }
    const send = (event, data) => act(event, "pageUpdatesStatus", async () => {
      const result = await call("decide", {id: row.id, ...data});
      await loadUpdates();
      const notes = [result.status === "approved" ? `${row.name} is updated.` : `The update for ${row.name} was rejected.`,
        result.stale?.length && `Not changed, because the page changed after the form was sent: ${result.stale.join(", ")}.`,
        result.datesHidden && "The events were not published, because the DJ chose not to share their dates.",
        !result.mailed && "The email to the sender could not be sent."];
      status("pageUpdatesStatus", notes.filter(Boolean).join(" "));
    });
    if (pending) {
      card.append(h("div", {class: "queue-actions"},
        h("button", {type: "button", class: "primary", onclick: event => {
          if (!row.proof.verified && !root.confirm("FloqR has no proof that this person runs the business. Did you check it yourself?")) return;
          send(event, {approve: true, ...choice, fields: picked(card, "field"), photos: picked(card, "photo"), events: picked(card, "event").map(Number), djs: picked(card, "dj").map(Number)});
        }}, "Publish what is ticked"),
        h("button", {type: "button", onclick: async event => {
          const button = {currentTarget: event.currentTarget};
          if (!root.FLOQRReasonPrompt) { status("pageUpdatesStatus", "The reason prompt did not load. Reload the page and try again.", true); return; }
          const reason = await root.FLOQRReasonPrompt.ask({summary: `Reject the update for ${row.name}`, minLength: 8});
          if (reason !== null) send(button, {approve: false, reason});
        }}, "Reject")));
    } else if (row.status === "approved" && row.djs.rows.length) {
      card.append(h("div", {class: "queue-actions"}, h("button", {type: "button", onclick: event => act(event, "pageUpdatesStatus", async () => {
        await call("confirmDjs", {id: row.id, djs: picked(card, "dj").map(Number)});
        status("pageUpdatesStatus", "The DJ schedule is saved.");
      })}, "Save confirmed DJs")));
    }
    if (row.status === "approved" && row.type !== "venue") {
      card.append(row.decision?.removed ? h("p", {class: "sub small"}, "This page was removed.") : h("div", {class: "queue-actions"}, h("button", {type: "button", onclick: async event => {
        const button = {currentTarget: event.currentTarget};
        const reason = await root.FLOQRReasonPrompt?.ask({summary: `Remove the public page of ${row.name}. This can't be undone.`, minLength: 8});
        if (reason) act(button, "pageUpdatesStatus", async () => {
          await call("removePage", {id: row.id, reason});
          await loadUpdates();
        });
      }}, "Remove this page")));
    }
    return card;
  }

  async function loadUpdates() {
    status("pageUpdatesStatus", "Loading…");
    try {
      updates = (await call("list", {status: byId("pageUpdatesFilter").value})).rows;
      byId("pageUpdatesList").replaceChildren(...updates.map(updateCard));
      status("pageUpdatesStatus", updates.length ? `${updates.length} update${updates.length === 1 ? "" : "s"}` : "Nothing here.");
    } catch (error) {
      status("pageUpdatesStatus", errorText(error), true);
    }
  }

  /* ---- First messages ---- */

  async function copy(text) {
    await navigator.clipboard.writeText(text);
    status("firstMessagesStatus", "Copied.");
  }

  function emailBox(message, send) {
    return h("div", {class: "page-update-message"}, h("p", {}, h("strong", {}, "Subject: "), message.subject), h("pre", {}, message.body),
      h("p", {class: "sub small"}, "FloqR fills in the two private links (…) when it sends the email."),
      h("div", {class: "queue-actions"}, h("button", {type: "button", class: "primary", onclick: event => act(event, "firstMessagesStatus", send)}, "Send this email")));
  }

  function messageBox(row, channel, message, mark) {
    const sent = {instagram: "I sent it", call: "I called"}[channel];
    return h("div", {class: "page-update-message"}, h("pre", {}, message.body), h("div", {class: "queue-actions"},
      channel !== "call" && h("button", {type: "button", onclick: event => act(event, "firstMessagesStatus", () => copy(message.body))}, "Copy text"),
      h("a", {class: "buttonlike", href: message.openUrl, target: channel === "instagram" ? "_blank" : null, rel: "noopener noreferrer"}, {instagram: "Open Instagram", call: "Call"}[channel]),
      h("button", {type: "button", class: "primary", onclick: event => act(event, "firstMessagesStatus", () => mark("contacted", channel))}, sent)));
  }

  function personCard(row) {
    const card = h("details", {class: "page-update-card"});
    const values = {...row};
    const box = h("div", {});
    const field = (label, key, attrs = {}) => h("label", {}, label, h("input", {type: "text", value: row[key] || "", oninput: event => { values[key] = event.target.value; }, ...attrs}));
    const target = () => Object.fromEntries(["type", "targetId", "name", "city", "country", "email", "phone", "instagram", "sourceUrl"].map(key => [key, values[key] || ""]));
    const mark = async (next, channel) => {
      await call("mark", {...target(), status: next, channel});
      await loadPeople();
      status("firstMessagesStatus", `${row.name}: ${STATUS[next].toLowerCase()}.`);
    };
    const write = (channel, label) => h("button", {type: "button", onclick: event => act(event, "firstMessagesStatus", async () => {
      box.replaceChildren();
      const wanted = target();
      const message = await call("message", {...wanted, channel});
      if (channel === "email") {
        box.append(emailBox(message, async () => {
          await call("sendEmail", wanted);
          await loadPeople();
          status("firstMessagesStatus", `Email sent to ${wanted.email}.`);
        }));
        status("firstMessagesStatus", `Check the text, then send it to ${wanted.email}. Nothing is sent yet.`);
        return;
      }
      box.append(messageBox(row, channel, message, mark));
      status("firstMessagesStatus", "Check the text, then send it yourself. FloqR has not sent anything.");
    })}, label);
    const blocked = row.channels.email.ok ? "" : row.channels.email.reason;
    card.append(h("summary", {}, h("strong", {}, row.name), h("span", {class: "sub small"}, ` ${[row.city, row.country, row.seenAt && `plays or works at ${row.seenAt}`, STATUS[row.status], row.statusAtMs && new Date(row.statusAtMs).toLocaleDateString()].filter(Boolean).join(" · ")}`)));
    if (row.status === "declined") {
      card.append(h("p", {class: "sub small"}, REASONS.optedOut));
      return card;
    }
    card.append(h("div", {class: "page-update-fields"}, field("Email", "email", {type: "email"}), field("Phone", "phone", {type: "tel"}), field("Instagram", "instagram"), field("Country", "country"), field("Where you found this contact (web page)", "sourceUrl", {type: "url"})),
      blocked && h("p", {class: "sub small"}, REASONS[blocked]),
      h("div", {class: "queue-actions"}, write("email", "Write an email"), write("instagram", "Write an Instagram message"), write("call", "Prepare a call")), box,
      h("div", {class: "queue-actions"}, h("button", {type: "button", onclick: event => act(event, "firstMessagesStatus", () => mark("agreed", "call"))}, "They agreed"),
        h("button", {type: "button", onclick: event => {
          if (root.confirm(`Never contact ${row.name} again? FloqR deletes their contact details and keeps only the name.`)) act(event, "firstMessagesStatus", () => mark("declined", ""));
        }}, "They said no")));
    return card;
  }

  function renderPeople() {
    const query = byId("firstMessagesSearch").value.trim().toLowerCase();
    const wanted = byId("firstMessagesFilter").value;
    const found = people.filter(row => (!query || `${row.name} ${row.city} ${row.country}`.toLowerCase().includes(query)) && (wanted === "all" || (wanted === "new" ? !row.status : row.status === wanted)));
    byId("firstMessagesList").replaceChildren(...found.slice(0, SHOW).map(personCard));
    status("firstMessagesCount", found.length > SHOW ? `Showing ${SHOW} of ${found.length}. Search to find the rest.` : `${found.length} found`);
  }

  async function loadPeople() {
    status("firstMessagesStatus", "Loading…");
    try {
      people = (await call("targets", {type: byId("firstMessagesType").value})).rows;
      renderPeople();
      status("firstMessagesStatus", "");
    } catch (error) {
      status("firstMessagesStatus", errorText(error), true);
    }
  }

  async function loadSettings() {
    try {
      const saved = await call("settings");
      byId("firstMessagesSender").value = saved.sender;
      byId("firstMessagesPostal").value = saved.postalAddress;
      byId("firstMessagesReplyTo").value = saved.replyTo;
    } catch (error) {
      status("firstMessagesSettingsStatus", errorText(error), true);
    }
  }

  function bindOnce() {
    if (bound) return;
    bound = true;
    byId("pageUpdatesFilter").addEventListener("change", loadUpdates);
    byId("pageUpdatesReload").addEventListener("click", loadUpdates);
    byId("firstMessagesType").addEventListener("change", loadPeople);
    byId("firstMessagesFilter").addEventListener("change", renderPeople);
    byId("firstMessagesSearch").addEventListener("input", renderPeople);
    byId("firstMessagesAdd").addEventListener("click", () => {
      const name = byId("firstMessagesSearch").value.trim();
      if (name.length < 2) { status("firstMessagesStatus", "Type the name in the search box first.", true); return; }
      const none = {ok: false, reason: "noContact"};
      people = [{type: byId("firstMessagesType").value, targetId: "", name, city: "", country: "", status: "", channels: {email: none, instagram: none, call: none}}, ...people];
      renderPeople();
      byId("firstMessagesList").querySelector("details").open = true;
    });
    byId("firstMessagesSave").addEventListener("click", event => act(event, "firstMessagesSettingsStatus", async () => {
      await call("saveSettings", {sender: byId("firstMessagesSender").value, postalAddress: byId("firstMessagesPostal").value, replyTo: byId("firstMessagesReplyTo").value});
      status("firstMessagesSettingsStatus", "Saved.");
      await loadPeople();
    }));
  }

  /** page: "updates" or "messages" */
  function mount(page) {
    if (!root.firebase?.functions || !byId("pageUpdatesList")) return;
    bindOnce();
    if (page === "updates") loadUpdates();
    else {
      loadSettings();
      loadPeople();
    }
  }

  root.FLOQRMasterPageUpdates = {mount, TYPES};
})(window);

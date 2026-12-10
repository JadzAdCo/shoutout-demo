"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const root = path.join(__dirname, "..");

function read(name) {
  return fs.readFileSync(path.join(root, name), "utf8");
}

function createDocument() {
  const byId = new Map();
  const doc = {
    nodeType: 9,
    children: [],
    parentNode: null,
    listeners: {},
    activeElement: null,
    body: null
  };
  doc.ownerDocument = doc;

  function classesOf(el) {
    return new Set(String(el.attrs.class || "").split(/\s+/).filter(Boolean));
  }

  function syncClass(el) {
    el.attrs.class = [...el._classes].join(" ");
  }

  function matches(el, sel) {
    const part = String(sel || "").trim();
    if (!part || part === "*") return true;
    if (part.startsWith("#")) return el.attrs.id === part.slice(1);
    if (part.startsWith(".")) return el._classes.has(part.slice(1));
    if (part.startsWith("[") && part.endsWith("]")) {
      const body = part.slice(1, -1);
      const eq = body.indexOf("=");
      if (eq < 0) return Object.prototype.hasOwnProperty.call(el.attrs, body);
      const key = body.slice(0, eq);
      const raw = body.slice(eq + 1).replace(/^["']|["']$/g, "");
      return el.attrs[key] === raw;
    }
    return String(el.tagName || "").toLowerCase() === part.toLowerCase();
  }

  function matchSel(el, sel) {
    return String(sel || "").split(",").some(part => matches(el, part));
  }

  function walk(node, visit) {
    (node.children || []).forEach(child => {
      visit(child);
      walk(child, visit);
    });
  }

  function connected(node) {
    let n = node;
    while (n) {
      if (n === doc) return true;
      n = n.parentNode;
    }
    return false;
  }

  function make(tag) {
    const el = {
      tagName: String(tag || "div").toUpperCase(),
      children: [],
      parentNode: null,
      attrs: {},
      hidden: false,
      textContent: "",
      dataset: {},
      listeners: {},
      ownerDocument: doc,
      _classes: new Set()
    };
    el.classList = {
      add: (...names) => { names.forEach(name => el._classes.add(name)); syncClass(el); },
      remove: (...names) => { names.forEach(name => el._classes.delete(name)); syncClass(el); },
      contains: name => el._classes.has(name),
      toggle: (name, force) => {
        const on = force === undefined ? !el._classes.has(name) : !!force;
        if (on) el._classes.add(name); else el._classes.delete(name);
        syncClass(el);
        return on;
      }
    };
    el.setAttribute = (key, value) => {
      el.attrs[key] = String(value);
      if (key === "id") byId.set(el.attrs.id, el);
      if (key === "class") {
        el._classes = classesOf(el);
      }
      if (key.startsWith("data-")) {
        const prop = key.slice(5).replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());
        el.dataset[prop] = String(value);
      }
    };
    el.getAttribute = key => (Object.prototype.hasOwnProperty.call(el.attrs, key) ? el.attrs[key] : null);
    el.hasAttribute = key => Object.prototype.hasOwnProperty.call(el.attrs, key);
    el.removeAttribute = key => {
      delete el.attrs[key];
      if (key.startsWith("data-")) {
        const prop = key.slice(5).replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());
        delete el.dataset[prop];
      }
    };
    el.appendChild = child => {
      if (child.parentNode) child.parentNode.removeChild(child);
      child.parentNode = el;
      el.children.push(child);
      return child;
    };
    el.insertBefore = (child, ref) => {
      if (child.parentNode) child.parentNode.removeChild(child);
      child.parentNode = el;
      const index = el.children.indexOf(ref);
      if (index < 0) el.children.push(child);
      else el.children.splice(index, 0, child);
      return child;
    };
    el.removeChild = child => {
      const index = el.children.indexOf(child);
      if (index >= 0) el.children.splice(index, 1);
      if (child.parentNode === el) child.parentNode = null;
      return child;
    };
    el.remove = () => { if (el.parentNode) el.parentNode.removeChild(el); };
    el.addEventListener = (type, fn) => {
      (el.listeners[type] || (el.listeners[type] = [])).push(fn);
    };
    el.focus = () => { doc.activeElement = el; };
    el.closest = sel => {
      let node = el;
      while (node && node !== doc) {
        if (node._classes && matchSel(node, sel)) return node;
        node = node.parentNode;
      }
      return null;
    };
    el.querySelector = sel => {
      let found = null;
      walk(el, node => {
        if (!found && matchSel(node, sel)) found = node;
      });
      return found;
    };
    el.querySelectorAll = sel => {
      const found = [];
      walk(el, node => { if (matchSel(node, sel)) found.push(node); });
      return found;
    };
    el.cloneNode = deep => {
      const copy = make(el.tagName);
      Object.entries(el.attrs).forEach(([key, value]) => copy.setAttribute(key, value));
      copy.hidden = el.hidden;
      copy.textContent = el.textContent;
      if (deep) el.children.forEach(child => copy.appendChild(child.cloneNode(true)));
      return copy;
    };
    Object.defineProperty(el, "isConnected", { get() { return connected(el); } });
    return el;
  }

  doc.createElement = make;
  doc.createComment = () => make("#comment");
  doc.addEventListener = (type, fn) => {
    (doc.listeners[type] || (doc.listeners[type] = [])).push(fn);
  };
  doc.getElementById = id => {
    let found = null;
    walk(doc, node => {
      if (!found && node.attrs && node.attrs.id === id) found = node;
    });
    return found || byId.get(id) || null;
  };
  doc.querySelector = sel => {
    let found = null;
    walk(doc, node => {
      if (!found && node._classes && matchSel(node, sel)) found = node;
    });
    return found;
  };
  doc.querySelectorAll = sel => {
    const found = [];
    walk(doc, node => { if (node._classes && matchSel(node, sel)) found.push(node); });
    return found;
  };
  doc.appendChild = child => {
    child.parentNode = doc;
    doc.children.push(child);
    return child;
  };

  const body = make("body");
  doc.body = body;
  doc.appendChild(body);
  const shell = make("div");
  shell.setAttribute("class", "botdee-shell");
  const page = make("section");
  page.setAttribute("id", "botDeeChatPage");
  const host = make("div");
  host.setAttribute("class", "botdee-sv-host");
  const transcript = make("div");
  transcript.setAttribute("id", "botDeeTranscript");
  transcript.appendChild(host);
  const status = make("p");
  status.setAttribute("id", "botDeeChatStatus");
  const form = make("form");
  form.setAttribute("id", "botDeeChatForm");
  const input = make("textarea");
  input.setAttribute("id", "botDeeChatInput");
  form.appendChild(input);
  const vip = make("div");
  vip.setAttribute("id", "botDeeVipPreviewDock");
  const shout = make("div");
  shout.setAttribute("id", "botDeeShoutOutPreviewDock");
  const face = make("section");
  face.setAttribute("id", "botDeeFace");
  page.appendChild(face);
  page.appendChild(transcript);
  page.appendChild(status);
  page.appendChild(shout);
  page.appendChild(vip);
  page.appendChild(form);
  shell.appendChild(page);
  body.appendChild(shell);

  const pop = make("div");
  pop.setAttribute("id", "botDeeSessionPopout");
  pop.hidden = true;
  const stage = make("div");
  const title = make("h2");
  title.setAttribute("data-session-popout-title", "1");
  const close = make("button");
  close.setAttribute("data-session-popout-close", "1");
  close.textContent = "Close";
  const canvas = make("div");
  canvas.setAttribute("data-session-popout-canvas", "1");
  const chatWrap = make("section");
  const chat = make("div");
  chat.setAttribute("data-session-popout-chat", "1");
  stage.appendChild(title);
  stage.appendChild(close);
  stage.appendChild(canvas);
  chatWrap.appendChild(chat);
  pop.appendChild(stage);
  pop.appendChild(chatWrap);
  body.appendChild(pop);

  doc._host = host;
  doc._page = page;
  return doc;
}

test("session pop-out keeps card controls and the same transcript", () => {
  const js = read("botdee-smartview.js");
  const openAt = js.indexOf("function openSessionPopout");
  const armAt = js.indexOf("function armRoomPopout");
  assert.ok(openAt > 0 && armAt > openAt);
  const openFn = js.slice(openAt, armAt);
  assert.doesNotMatch(openFn, /window\.open/);
  assert.match(js, /data-rs-join-now/);
  assert.match(js, /data-rs-panel="invite"/);
  assert.match(js, /data-session-open="place"/);
  assert.match(js, /data-session-open="room"/);
  assert.match(read("botdee.html"), /id="botDeeSessionPopout"/);
  assert.match(read("botdee.html"), /data-session-popout-close/);
  assert.doesNotMatch(read("botdee.html"), /botdee\.html\?[^"']*v=/);
  assert.match(read("bot-dee-chat.js"), /armRoomPopout/);
  assert.match(read("botdee-help-repository.js"), /help-botdee-session-popout/);
  const css = read("botdee-smartview.css");
  assert.match(css, /\.botdee-sv-overlay \{[\s\S]*?z-index:\s*100/);
  assert.match(css, /\.botdee-sv-schedule-overlay \{[\s\S]*?z-index:\s*100/);
  assert.match(css, /\.botdee-session-popout \{[\s\S]*?z-index:\s*90/);
  const ask = js.slice(js.indexOf("function askScheduleTime"), js.indexOf("function renderRoomFacts"));
  assert.match(ask, /addEventListener\("keydown", onKey, true\)/);
  assert.match(ask, /event\.key === "Escape"/);
  assert.match(ask, /event\.stopPropagation\(\)/);
  assert.match(ask, /event\.key !== "Tab"/);
  assert.match(ask, /removeEventListener\("keydown", onKey, true\)/);
  assert.doesNotMatch(js.slice(js.indexOf("function bindSessionOpen"), js.indexOf("function bindPlacePopout")), /#botDeeSessionPopout/);
  assert.doesNotMatch(js.slice(js.indexOf("function bindPlacePopout"), js.indexOf("function popoutFocusable")), /#botDeeSessionPopout/);
  assert.match(js.slice(js.indexOf("function bindRoomCard"), js.indexOf("function bindRoomCard") + 500), /isPopoutCanvasCard/);

  const document = createDocument();
  const context = vm.createContext({
    document,
    console,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    URL,
    location: {href: "https://example.test/botdee.html", origin: "https://example.test", pathname: "/botdee.html"},
    FLOQRI18n: {t: key => key},
    addEventListener() {},
    removeEventListener() {}
  });
  context.window = context;
  context.global = context;
  vm.runInContext(js, context, {filename: "botdee-smartview.js"});
  const api = context.FLOQRBotDeeSmartView;

  const room = document.createElement("article");
  room.setAttribute("class", "botdee-sv-room");
  room.setAttribute("data-rs-room", "room-1");
  const join = document.createElement("button");
  join.setAttribute("data-rs-join-now", "1");
  join.textContent = "Join Now";
  const invite = document.createElement("button");
  invite.setAttribute("data-rs-panel", "invite");
  invite.textContent = "Invite";
  room.appendChild(join);
  room.appendChild(invite);
  document._host.appendChild(room);

  assert.equal(api.openSessionPopout({kind: "room", card: room}), true);
  assert.equal(api.sessionPopoutOpen(), true);
  const canvas = document.querySelector("[data-session-popout-canvas]");
  const chat = document.querySelector("[data-session-popout-chat]");
  assert.equal(room.parentNode, canvas);
  assert.equal(document.getElementById("botDeeTranscript").parentNode, chat);
  assert.equal(document.getElementById("botDeeFace").parentNode, canvas.parentNode, "face tile floats over the card");
  assert.equal(document.getElementById("botDeeChatForm").parentNode, chat);
  assert.equal(room.querySelector("[data-rs-join-now]").textContent, "Join Now");
  assert.equal(room.querySelector("[data-rs-panel]").textContent, "Invite");
  assert.equal(document.getElementById("botDeeSessionPopout").hidden, false);

  api.closeSessionPopout();
  assert.equal(api.sessionPopoutOpen(), false);
  assert.equal(room.parentNode, document._host);
  assert.equal(document.getElementById("botDeeTranscript").parentNode, document._page);
  assert.equal(document.getElementById("botDeeFace").parentNode, document._page, "face returns to the chat page");
  assert.equal(document.getElementById("botDeeChatForm").parentNode, document._page);
  assert.equal(document.getElementById("botDeeSessionPopout").hidden, true);
  assert.equal(room.querySelector("[data-rs-join-now]").textContent, "Join Now");

  const place = document.createElement("article");
  place.setAttribute("class", "botdee-sv-place");
  const tabs = document.createElement("div");
  tabs.setAttribute("data-place-tabs", "1");
  const things = document.createElement("button");
  things.setAttribute("data-place-tab", "things");
  things.textContent = "Things to do";
  const security = document.createElement("button");
  security.setAttribute("data-place-tab", "security");
  const panel = document.createElement("div");
  panel.setAttribute("data-place-panel", "things");
  panel.textContent = "Published nights";
  tabs.appendChild(things);
  tabs.appendChild(security);
  tabs.appendChild(panel);
  place.appendChild(tabs);
  document._host.appendChild(place);

  assert.equal(api.openSessionPopout({kind: "place", card: place, tabId: "security"}), true);
  assert.equal(place.parentNode, document._host, "inline Place stays in the thread");
  const popped = canvas.querySelector(".botdee-sv-place");
  assert.ok(popped);
  assert.notEqual(popped, place);
  assert.equal(popped.querySelector("[data-place-tab='security']").getAttribute("aria-selected"), "true");
  assert.equal(popped.querySelector("[data-place-panel='things']").textContent, "Published nights");
  api.closeSessionPopout();
  assert.equal(canvas.querySelector(".botdee-sv-place"), null);
  assert.equal(place.parentNode, document._host);
  assert.equal(place.querySelector("[data-place-tab='things']").textContent, "Things to do");

  function fireClick(el) {
    const event = {target: el, preventDefault() {}, stopPropagation() {}};
    let node = el;
    while (node) {
      (node.listeners?.click || []).forEach(fn => fn(event));
      node = node.parentNode;
    }
  }

  assert.equal(api.openSessionPopout({kind: "room", card: room}), true);
  fireClick(place);
  assert.equal(api.sessionPopoutOpen(), true);
  assert.equal(place.parentNode, document._host, "tapping a Place in the bottom thread pops that card");
  assert.ok(canvas.querySelector(".botdee-sv-place"));
  assert.equal(room.parentNode, document._host);
  api.closeSessionPopout();

  const late = document.createElement("article");
  late.setAttribute("class", "botdee-sv-place");
  late.textContent = "Late place";
  assert.equal(api.openSessionPopout({kind: "room", card: room}), true);
  document.getElementById("botDeeTranscript").appendChild(late);
  api.closeSessionPopout();
  fireClick(late);
  assert.equal(api.sessionPopoutOpen(), true);
  assert.ok(canvas.querySelector(".botdee-sv-place"));
  assert.equal(late.parentNode, document.getElementById("botDeeTranscript"));
  api.closeSessionPopout();
});

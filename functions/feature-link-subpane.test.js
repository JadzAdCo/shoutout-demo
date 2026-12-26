"use strict";
// s3.6 regression: the My BOT DEE feature link un-hid #foBotDeePane under the Status tab,
// so its panels showed without ever being wired (boxes unticked, buttons dead).
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const read = file => fs.readFileSync(path.join(__dirname, "..", file), "utf8");

function element(classes = []) {
  const set = new Set(classes);
  return {
    hidden: false,
    dataset: {},
    setAttribute() {},
    classList: {
      contains: name => set.has(name),
      add: name => set.add(name),
      remove: name => set.delete(name),
      toggle: (name, on) => (on ? set.add(name) : set.delete(name))
    }
  };
}

function load(panel, {withTabGates}) {
  const root = {document: {querySelector: () => panel}};
  root.window = root;
  const context = vm.createContext({window: root, globalThis: root, root, document: root.document});
  if (withTabGates) vm.runInContext(read("floqr-tab-gates.js"), context);
  const source = read("floqr-feature-services.js");
  const fn = source.slice(source.indexOf("function setLinkVisible("), source.indexOf("const linkScopes"))
    .replace(/\/\*\*[\s\S]*$/, "");
  return vm.runInContext(`(${fn.trim()})`, context);
}

for (const withTabGates of [true, false]) {
  const label = withTabGates ? "with tab gates" : "without tab gates";

  test(`an allowed feature link never opens a sub-tab pane (${label})`, () => {
    const pane = element(["fo-pane", "hidden"]);
    load(pane, {withTabGates})(element(["hidden"]), true, "#foBotDeePane", "botDee");
    assert.equal(pane.classList.contains("hidden"), true);
  });

  test(`a blocked feature link still hides its sub-tab pane (${label})`, () => {
    const pane = element(["fo-pane"]);
    load(pane, {withTabGates})(element(), false, "#foBotDeePane", "botDee");
    assert.equal(pane.classList.contains("hidden"), true);
  });

  test(`other gated panels are still shown again (${label})`, () => {
    const section = element(["admin-panel-section", "hidden"]);
    load(section, {withTabGates})(element(), true, "#portalBartrStore", "bartr");
    assert.equal(section.classList.contains("hidden"), false);
  });
}

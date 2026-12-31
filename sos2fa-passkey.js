/* SOS2FA with a passkey: unlock button in the gate, and the passkey list in Entity Management.
   Decision record: docs/adr/0065-sos2fa-passkeys.md */
(function (root) {
  "use strict";

  const SCOPE = "entityManagement";
  const byId = id => document.getElementById(id);
  const supported = () => !!(root.PublicKeyCredential && root.navigator?.credentials?.create);
  let state = null;

  const toBytes = value => Uint8Array.from(atob(value.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
  const toText = buffer => btoa(String.fromCharCode(...new Uint8Array(buffer))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const withIds = list => (list || []).map(item => ({...item, id: toBytes(item.id)}));

  async function call(name, data = {}) {
    const result = await root.firebase.app().functions("us-central1").httpsCallable(name)(data);
    return result?.data || {};
  }

  function message(error) {
    if (error?.name === "NotAllowedError") return "Cancelled, or the time ran out. Try again when you're ready.";
    if (error?.name === "InvalidStateError") return "This device already holds one of your passkeys. Choose Add a phone or security key instead.";
    return error?.message || String(error);
  }

  function pack(credential, response) {
    return {
      id: credential.id, rawId: toText(credential.rawId), type: credential.type,
      authenticatorAttachment: credential.authenticatorAttachment || undefined,
      clientExtensionResults: credential.getClientExtensionResults(), response
    };
  }

  async function create(options) {
    const credential = await root.navigator.credentials.create({publicKey: {
      ...options, challenge: toBytes(options.challenge), user: {...options.user, id: toBytes(options.user.id)},
      excludeCredentials: withIds(options.excludeCredentials)
    }});
    return pack(credential, {
      clientDataJSON: toText(credential.response.clientDataJSON),
      attestationObject: toText(credential.response.attestationObject),
      transports: credential.response.getTransports?.() || []
    });
  }

  async function get(options) {
    const credential = await root.navigator.credentials.get({publicKey: {
      ...options, challenge: toBytes(options.challenge), allowCredentials: withIds(options.allowCredentials)
    }});
    return pack(credential, {
      clientDataJSON: toText(credential.response.clientDataJSON),
      authenticatorData: toText(credential.response.authenticatorData),
      signature: toText(credential.response.signature),
      userHandle: credential.response.userHandle ? toText(credential.response.userHandle) : undefined
    });
  }

  const show = (id, on) => byId(id)?.classList.toggle("hidden", !on);
  const say = (id, value) => { const el = byId(id); if (el) el.textContent = value || ""; };

  function render() {
    const usable = supported() && state?.usableHere > 0;
    const codes = state?.codesOff !== true;
    show("sos2faPasskeyRow", usable);
    ["sos2faRequestRow", "sos2faCodeRow", "sos2faSendBtn", "sos2faCode", "sos2faVerifyBtn"].forEach(id => show(id, codes));
    if (!codes && !usable) {
      say("sos2faStatus", supported()
        ? `Text and email codes are off for this account. Your passkeys work on ${state.permanentDomain}.`
        : "This browser can't use passkeys. Open Master Admin in a current browser.");
    }
    if (!codes) {
      document.querySelectorAll(".sos2fa-recovery").forEach(el => el.classList.remove("hidden"));
      say("sos2faRecoveryTitle", "Lost your passkeys? Use your recovery key");
      say("sos2faRecoveryLabel", "Recovery key:");
      say("sos2faRecoveryBtn", "Unlock with recovery key");
      byId("sos2faRecoveryCode")?.setAttribute("placeholder", "Recovery key");
    }
    renderList();
  }

  function renderList() {
    const list = byId("sos2faPasskeyList");
    if (!list || !state) return;
    list.textContent = "";
    state.passkeys.forEach(row => {
      const line = document.createElement("div");
      line.className = "sos2fa-passkey-row";
      const label = document.createElement("span");
      const kind = {true: " · can sync through your account", false: " · stays on that device"};
      const day = ms => new Date(ms).toLocaleDateString();
      label.textContent = `${row.name} · ${row.site} · added ${day(row.createdAtMs)}${row.lastUsedAtMs ? ` · last used ${day(row.lastUsedAtMs)}` : ""}${kind[String(row.synced)] || ""}`;
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = "Remove";
      button.setAttribute("aria-label", `Remove ${row.name}`);
      button.addEventListener("click", () => remove(row));
      line.append(label, button);
      list.append(line);
    });
    if (!state.passkeys.length) list.textContent = "No passkeys yet.";
    const onSite = state.passkeys.filter(row => row.site === state.permanentDomain).length;
    say("sos2faPasskeyCodes", state.codesOff
      ? "Text and email codes are off. SOS2FA opens only with a passkey or your recovery key."
      : `Text and email codes still work. They turn off for good once two passkeys are added on ${state.permanentDomain} (${onSite} of 2).`);
    show("sos2faKeyRow", state.codesOff);
    const on = ms => new Date(ms).toLocaleDateString();
    say("sos2faKeyInfo", state.recoveryKeyCreatedAtMs
      ? `Recovery key made ${on(state.recoveryKeyCreatedAtMs)}.${state.recoveryKeyUsedAtMs ? ` A key was last used ${on(state.recoveryKeyUsedAtMs)}.` : ""}`
      : "No recovery key yet.");
    show("sos2faPasskeyAdd", supported() && state.supportedHere);
  }

  async function refresh() {
    try {
      state = await call("getSos2faPasskeys");
    } catch (_) {
      return; // the code form stays as it is
    }
    render();
  }

  async function unlockWithPasskey() {
    say("sos2faStatus", "Waiting for your passkey…");
    const {options} = await call("startSos2faPasskeyUnlock");
    const data = await call("finishSos2faPasskeyUnlock", {response: await get(options)});
    await root.FLOQRSOS2FA.openSession(data, "passkey");
    refresh();
  }

  async function add(where) {
    const field = byId("sos2faPasskeyName");
    const name = String(field?.value || "").trim();
    if (!name) {
      say("sos2faPasskeyStatus", "Give the passkey a name first, such as Office laptop or Spare key.");
      field?.focus();
      return;
    }
    const session = () => ({sos2faSessionId: root.FLOQRSOS2FA.getSessionId(SCOPE)});
    say("sos2faPasskeyStatus", where === "other"
      ? "Follow your browser's window. For a phone, turn on Bluetooth on both devices, then scan the code with the phone's camera."
      : "Waiting for this device…");
    const {options} = await call("startSos2faPasskeyAdd", {...session(), where});
    const data = await call("finishSos2faPasskeyAdd", {...session(), name, response: await create(options)});
    root.FLOQRSOS2FA.unlock(SCOPE, data);
    if (field) field.value = "";
    say("sos2faPasskeyStatus", `${name} was added.`);
    showRecoveryKey(data.recoveryKey);
    await refresh();
  }

  async function unlockWithRecoveryKey() {
    const field = byId("sos2faRecoveryCode");
    const recoveryKey = String(field?.value || "").trim();
    if (!recoveryKey) throw new Error("Enter your recovery key.");
    say("sos2faStatus", "Checking your recovery key…");
    const data = await call("useSos2faRecoveryKey", {recoveryKey});
    if (field) field.value = "";
    showRecoveryKey(data.recoveryKey, "Your old key has been used up. Add new passkeys under Entity Management now, then remove the lost ones.");
    await root.FLOQRSOS2FA.openSession(data, "recovery-key");
    return true;
  }

  async function replaceKey() {
    if (!root.confirm("Make a new recovery key? The old one stops working right away.")) return;
    const data = await call("replaceSos2faRecoveryKey", {sos2faSessionId: root.FLOQRSOS2FA.getSessionId(SCOPE)});
    showRecoveryKey(data.recoveryKey, "The old key no longer works.");
    await refresh();
  }

  /** The only time the key is ever shown, so Escape doesn't close it. */
  function showRecoveryKey(key, note = "") {
    if (!key) return;
    const box = document.createElement("dialog");
    box.id = "sos2faKeyDialog";
    box.setAttribute("aria-labelledby", "sos2faKeyTitle");
    const part = (tag, value, set = {}) => { const el = Object.assign(document.createElement(tag), set); el.textContent = value; box.append(el); return el; };
    part("h2", "Your FloqR recovery key", {id: "sos2faKeyTitle"});
    if (note) part("p", note);
    part("p", "Print this or write it down now. FloqR shows it once and can't show it again.");
    part("p", key, {className: "sos2fa-key"});
    part("p", "Keep one copy in a safe and another somewhere else, not on your phone. If you lose your passkeys, sign in to Master Admin and enter this key. It works once.");
    const print = part("button", "Print", {type: "button", className: "primary"});
    const done = part("button", "I've saved it", {type: "button"});
    print.addEventListener("click", () => {
      document.body.classList.add("sos2fa-print");
      root.print();
      document.body.classList.remove("sos2fa-print");
    });
    done.addEventListener("click", () => { box.close(); box.remove(); });
    box.addEventListener("cancel", event => event.preventDefault());
    box.addEventListener("keydown", event => { if (event.key === "Escape") event.preventDefault(); }); // Chrome closes on a second Escape
    document.body.append(box);
    box.showModal();
  }

  async function remove(row) {
    if (!root.confirm(`Remove the passkey ${row.name}? It will no longer unlock SOS2FA.`)) return;
    try {
      await call("removeSos2faPasskey", {id: row.id, sos2faSessionId: root.FLOQRSOS2FA.getSessionId(SCOPE)});
      say("sos2faPasskeyStatus", `${row.name} was removed.`);
    } catch (error) {
      say("sos2faPasskeyStatus", message(error));
    }
    refresh();
  }

  function bind(id, statusId, work) {
    const button = byId(id);
    button?.addEventListener("click", async () => {
      button.disabled = true;
      try {
        await work();
      } catch (error) {
        say(statusId, message(error));
      } finally {
        button.disabled = false;
      }
    });
  }

  function start() {
    bind("sos2faPasskeyBtn", "sos2faStatus", unlockWithPasskey);
    bind("sos2faPasskeyAddBtn", "sos2faPasskeyStatus", () => add("this"));
    bind("sos2faPasskeyAddOtherBtn", "sos2faPasskeyStatus", () => add("other"));
    bind("sos2faKeyReplaceBtn", "sos2faPasskeyStatus", replaceKey);
    document.addEventListener("floqr:sos2fa-gate", refresh);
    document.addEventListener("floqr:sos2fa-unlocked", refresh);
  }

  root.FLOQRSos2faPasskey = {refresh, supported, toBytes, toText, unlockWithRecoveryKey, usesRecoveryKey: () => state?.codesOff === true};
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})(window);

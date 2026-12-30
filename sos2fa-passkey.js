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
    if (error?.name === "InvalidStateError") return "This device already holds one of your passkeys. Use another device or a security key.";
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
      const day = ms => new Date(ms).toLocaleDateString();
      label.textContent = `${row.name} · ${row.site} · added ${day(row.createdAtMs)}${row.lastUsedAtMs ? ` · last used ${day(row.lastUsedAtMs)}` : ""}`;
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
      ? "Text and email codes are off. Only a passkey unlocks SOS2FA."
      : `Text and email codes still work. They turn off for good once two passkeys are added on ${state.permanentDomain} (${onSite} of 2).`);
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

  async function add() {
    const field = byId("sos2faPasskeyName");
    const name = String(field?.value || "").trim();
    if (!name) {
      say("sos2faPasskeyStatus", "Give the passkey a name first, such as Office laptop or Spare key.");
      field?.focus();
      return;
    }
    const session = () => ({sos2faSessionId: root.FLOQRSOS2FA.getSessionId(SCOPE)});
    say("sos2faPasskeyStatus", "Waiting for your device or security key…");
    const {options} = await call("startSos2faPasskeyAdd", session());
    const data = await call("finishSos2faPasskeyAdd", {...session(), name, response: await create(options)});
    root.FLOQRSOS2FA.unlock(SCOPE, data);
    if (field) field.value = "";
    say("sos2faPasskeyStatus", `${name} was added.`);
    await refresh();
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
    bind("sos2faPasskeyAddBtn", "sos2faPasskeyStatus", add);
    document.addEventListener("floqr:sos2fa-gate", refresh);
    document.addEventListener("floqr:sos2fa-unlocked", refresh);
  }

  root.FLOQRSos2faPasskey = {refresh, supported, toBytes, toText};
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})(window);

/* Private Mingl chats: the part that locks and opens messages, on the patron's own device.
 *
 * Every device is a member of a Messaging Layer Security group (RFC 9420), one group per chat. FloqR's server only
 * stores locked messages and puts group changes in order; it never gets a key. No crypto is written here: the group
 * protocol is ts-mls (mingl-private-mls.js) and everything else is WebCrypto.
 *
 * createEngine({mls, store, api, uid, lock, now})
 *   store  get(key), list(prefix), write([[key, value or null], ...]) as one step. The browser one locks what it saves.
 *   api    the callables of functions/mingl-private-functions.js
 * No page elements and no Firebase here, so it can be tested in Node. ADR: docs/adr/0067-private-mingl-chats.md */
(function (root, factory) {
  const made = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = made;
  else root.FLOQRMinglPrivateCore = made;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const SUITE = "MLS_128_DHKEMX25519_AES128GCM_SHA256_Ed25519";
  const LABEL = "floqr-mingl-1";
  const DAY_MS = 86400000;
  const RESEND_DAYS = 30;
  const REFRESH_MS = 7 * DAY_MS;   // a device renews its keys in a chat it uses at least this often
  const SPARE_PACKAGES = 10;       // one-time packages that let others add this device while it is offline
  const PACKAGE_LIFE_S = 90 * 86400;
  const TRIES = 6;
  const HISTORY_BATCH = 40;

  const utf8 = value => new TextEncoder().encode(value);
  const text = bytes => new TextDecoder().decode(bytes);
  const random = n => crypto.getRandomValues(new Uint8Array(n));
  const sha256 = async bytes => new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  function b64(bytes) {
    let out = "";
    for (let i = 0; i < bytes.length; i += 8192) out += String.fromCharCode(...bytes.subarray(i, i + 8192));
    return btoa(out);
  }
  const bytes = value => Uint8Array.from(atob(String(value || "")), c => c.charCodeAt(0));
  const b64url = value => b64(value).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const fail = code => Object.assign(new Error(code), {code});

  // ---------------------------------------------------------------- recovery key, history key, files

  const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"; // Crockford base32: no I, L, O or U

  /** 160 random bits as eight groups of four. */
  function newRecoveryKey() {
    let bits = 0, size = 0, out = "";
    for (const byte of random(20)) {
      bits = (bits << 8) | byte;
      size += 8;
      while (size >= 5) { size -= 5; out += ALPHABET[(bits >> size) & 31]; }
      bits &= (1 << size) - 1;
    }
    return out.match(/.{4}/g).join("-");
  }

  /** What the patron typed, as key bytes; null when it can't be a recovery key. */
  function readRecoveryKey(typed) {
    const clean = String(typed || "").toUpperCase().replace(/[^0-9A-Z]/g, "").replace(/O/g, "0").replace(/[IL]/g, "1");
    if (clean.length !== 32 || [...clean].some(c => !ALPHABET.includes(c))) return null;
    return utf8(clean);
  }

  async function wrapKey(secret, salt, uid, usage) {
    const base = await crypto.subtle.importKey("raw", secret, "HKDF", false, ["deriveKey"]);
    return crypto.subtle.deriveKey({name: "HKDF", hash: "SHA-256", salt, info: utf8(`${LABEL} history ${uid}`)}, base, {name: "AES-GCM", length: 256}, false, [usage]);
  }
  const aes = (raw, usage) => crypto.subtle.importKey("raw", raw, "AES-GCM", false, [usage]);
  async function lockBytes(key, plain, aad) {
    const iv = random(12);
    const data = new Uint8Array(await crypto.subtle.encrypt({name: "AES-GCM", iv, additionalData: utf8(aad)}, key, plain));
    return {iv: b64(iv), data: b64(data)};
  }
  const openBytes = async (key, box, aad) => new Uint8Array(await crypto.subtle.decrypt({name: "AES-GCM", iv: bytes(box.iv), additionalData: utf8(aad)}, key, bytes(box.data)));

  /** Lock a picture or video. The key goes inside the locked message, never beside the file. */
  async function sealFile(plain) {
    const raw = random(32), iv = random(12);
    const data = new Uint8Array(await crypto.subtle.encrypt({name: "AES-GCM", iv}, await aes(raw, "encrypt"), plain));
    return {data, open: {key: b64(raw), iv: b64(iv)}};
  }
  const openFile = async (data, open) => new Uint8Array(await crypto.subtle.decrypt({name: "AES-GCM", iv: bytes(open.iv)}, await aes(bytes(open.key), "decrypt"), data));

  // ---------------------------------------------------------------- engine

  function createEngine({mls, store, api, uid, lock = (_name, fn) => fn(), now = () => Date.now()}) {
    let suite = null;
    let device = null;
    const exclusive = fn => lock("floqr-mingl-private", fn); // two tabs must never use the same key twice
    const nameOf = (owner, id) => `${owner}|${id}`;
    const ownName = () => nameOf(uid, device.deviceId);

    const clientConfig = {
      // A phone that was away can still open what was sent before the last group changes.
      keyRetentionConfig: {retainKeysForGenerations: 500, retainKeysForEpochs: 32, maximumForwardRatchetSteps: 5000},
      lifetimeConfig: mls.defaultLifetimeConfig, keyPackageEqualityConfig: mls.defaultKeyPackageEqualityConfig, paddingConfig: mls.defaultPaddingConfig
    };

    /** Only a participant's own registered device may be in the group. */
    function contextFor(info) {
      const keys = new Map(info.devices.map(d => [nameOf(d.uid, d.deviceId), d.key]));
      const ok = item => {
        if (item.credential.credentialType !== mls.defaultCredentialTypes.basic) return false;
        const name = text(item.credential.identity);
        return info.participants.includes(name.split("|")[0]) && keys.get(name) === b64(item.signaturePublicKey);
      };
      return {
        cipherSuite: suite, clientConfig,
        authService: {batchSize: 256, validateCredentialBatch: async batches => (batches.flat().every(ok) ? {kind: "ok"} : {kind: "error", error: "unknown_device"})}
      };
    }

    const packState = state => b64(mls.encode(mls.clientStateEncoder, state));
    const readState = value => mls.decode(mls.clientStateDecoder, bytes(value));
    const pack = message => b64(mls.encode(mls.mlsMessageEncoder, message));
    function unpack(value, wireformat) {
      const message = mls.decode(mls.mlsMessageDecoder, bytes(value));
      if (!message || (wireformat && message.wireformat !== wireformat)) throw fail("bad_message");
      return message;
    }
    const epochOf = state => Number(state.groupContext.epoch);
    const wipe = list => (list || []).forEach(mls.zeroOutUint8Array);

    function leaves(tree) {
      const out = [];
      tree.forEach((node, i) => {
        if (i % 2 || !node || node.nodeType !== mls.nodeTypes.leaf) return;
        const [owner, id] = text(node.leaf.credential.identity).split("|");
        out.push({index: i / 2, uid: owner, deviceId: id, name: nameOf(owner, id), key: b64(node.leaf.signaturePublicKey)});
      });
      return out;
    }

    async function groupInfoOf(state) {
      const groupInfo = await mls.createGroupInfoWithExternalPubAndRatchetTree(state, [], suite);
      return pack({version: mls.protocolVersions.mls10, wireformat: mls.wireformats.mls_group_info, groupInfo});
    }

    async function newPackage() {
      const seconds = Math.floor(now() / 1000);
      return mls.generateKeyPackageWithKey({
        credential: {credentialType: mls.defaultCredentialTypes.basic, identity: utf8(ownName())}, cipherSuite: suite,
        signatureKeyPair: {signKey: bytes(device.signKey), publicKey: bytes(device.publicKey)},
        lifetime: {notBefore: BigInt(seconds - 86400), notAfter: BigInt(seconds + PACKAGE_LIFE_S)}
      });
    }

    // ------------------------------------------------------------ this device

    async function refill(have) {
      const rows = [], publicOnes = [];
      for (let i = have; i < SPARE_PACKAGES; i += 1) {
        const made = await newPackage();
        const id = b64url(await mls.makeKeyPackageRef(made.publicPackage, suite.hash));
        const data = b64(mls.encode(mls.keyPackageEncoder, made.publicPackage));
        rows.push([`kp:${id}`, {data, secret: b64(mls.encode(mls.privateKeyPackageEncoder, made.privatePackage)), atMs: now()}]);
        publicOnes.push({id, data});
      }
      if (!rows.length) return;
      await store.write(rows); // the private halves are safe here before anyone can use the public ones
      await api.addPackages({deviceId: device.deviceId, packages: publicOnes});
      const old = (await store.list("kp:")).filter(([, row]) => row.atMs < now() - (PACKAGE_LIFE_S + 7 * 86400) * 1000);
      if (old.length) await store.write(old.map(([key]) => [key, null]));
    }

    async function register() {
      const pair = await mls.generateSignatureKeyPair(suite);
      device = {uid, deviceId: b64url(random(16)), signKey: b64(pair.signKey), publicKey: b64(pair.publicKey)};
      await store.write([["device", device]]);
    }

    /** Call once per page. A device FloqR no longer lists (removed by the patron) starts over as a new one. */
    const start = () => exclusive(async () => {
      suite = await mls.getCiphersuiteImpl(SUITE);
      device = await store.get("device");
      if (device && device.uid !== uid) throw fail("other_account");
      if (!device) await register();
      let seen = await api.device({deviceId: device.deviceId, key: device.publicKey});
      if (seen.removed) {
        await store.write([...(await store.list("room:")), ...(await store.list("kp:"))].map(([key]) => [key, null]));
        await register();
        seen = await api.device({deviceId: device.deviceId, key: device.publicKey});
      }
      await refill(Number(seen.packages) || 0);
      return {deviceId: device.deviceId, devices: seen.devices || []};
    });

    // ------------------------------------------------------------ the group behind a chat

    async function save(roomId, rec, state, extra = []) {
      Object.assign(rec, {state: packState(state), epoch: epochOf(state)});
      await store.write([[`room:${roomId}`, rec], ...extra]);
    }

    /** Send a group change. Only the first one for an epoch wins, so everyone applies the same changes in the same order. */
    async function publish(roomId, rec, epoch, state, commit, welcome) {
      const groupInfo = await groupInfoOf(state);
      const hash = commit ? b64(await sha256(bytes(commit))) : "";
      rec.pending = {epoch, hash, state: packState(state)};
      await store.write([[`room:${roomId}`, rec]]); // if the answer gets lost, the next sync still knows this change is ours
      const answer = await api.commit({roomId, deviceId: device.deviceId, epoch, commit, groupInfo, ...(welcome || {})});
      delete rec.pending;
      if (!answer.ok) {
        await store.write([[`room:${roomId}`, rec.state ? rec : null]]);
        return false;
      }
      rec.refreshedAtMs = now();
      await save(roomId, rec, state);
      return true;
    }

    async function joinByWelcome(roomId, rec, info) {
      const welcome = unpack(info.welcome.data, mls.wireformats.mls_welcome).welcome;
      for (const entry of welcome.secrets) {
        const id = b64url(entry.newMember);
        const row = await store.get(`kp:${id}`);
        if (!row) continue;
        const state = await mls.joinGroup({
          context: contextFor(info), welcome, keyPackage: mls.decode(mls.keyPackageDecoder, bytes(row.data)),
          privateKeys: mls.decode(mls.privateKeyPackageDecoder, bytes(row.secret))
        });
        if (text(state.groupContext.groupId) !== roomId) throw fail("wrong_chat");
        rec.refreshedAtMs = now();
        await save(roomId, rec, state, [[`kp:${id}`, null]]);
        return true;
      }
      return false;
    }

    async function joinByItself(roomId, rec, info) {
      const {groupInfo} = unpack(info.groupInfo, mls.wireformats.mls_group_info);
      if (text(groupInfo.groupContext.groupId) !== roomId) throw fail("wrong_chat");
      const made = await newPackage();
      const join = resync => mls.joinGroupExternal({
        context: contextFor(info), groupInfo, keyPackage: made.publicPackage, privateKeys: made.privatePackage, resync
      });
      let joined;
      try { joined = await join(true); } catch (_) { joined = await join(false); } // true replaces this device's old place, if it has one
      const {commit, newState} = joined;
      return publish(roomId, rec, info.epoch, newState, pack(commit));
    }

    async function create(roomId, rec) {
      const made = await newPackage();
      const state = await mls.createGroup({context: contextFor({participants: [uid], devices: [{uid, deviceId: device.deviceId, key: device.publicKey}]}),
        groupId: utf8(roomId), keyPackage: made.publicPackage, privateKeyPackage: made.privatePackage});
      return publish(roomId, rec, -1, state, "");
    }

    /** Apply the changes this device hasn't seen. False when it has to join again. */
    async function catchUp(roomId, rec, info) {
      let state = readState(rec.state);
      const context = contextFor(info);
      const byEpoch = new Map(info.commits.map(c => [c.epoch, c]));
      while (epochOf(state) < info.epoch) {
        const epoch = epochOf(state);
        const row = byEpoch.get(epoch);
        if (!row) return false;
        if (row.by === ownName()) {
          if (rec.pending?.epoch !== epoch || rec.pending.hash !== b64(await sha256(bytes(row.data)))) return false;
          state = readState(rec.pending.state);
        } else {
          try {
            const done = await mls.processMessage({context, state, message: unpack(row.data)});
            if (done.kind !== "newState" || epochOf(done.newState) !== epoch + 1) return false;
            state = done.newState;
            wipe(done.consumed);
          } catch (_) { return false; }
        }
      }
      delete rec.pending;
      // Removed from the chat's group, for example from another phone.
      if (!leaves(state.ratchetTree).some(l => l.name === ownName())) return false;
      await save(roomId, rec, state);
      return true;
    }

    /** Which devices came or went since the last look, so the chat can show it. */
    function noteDevices(rec, state) {
      const now_ = leaves(state.ratchetTree).filter(l => l.name !== ownName());
      const before = rec.seen || {};
      const known = new Set(Object.keys(before).map(name => name.split("|")[0]));
      const notices = now_.filter(l => known.has(l.uid) && before[l.name] !== l.key).map(l => ({kind: "newDevice", uid: l.uid, deviceId: l.deviceId}));
      rec.seen = {...before, ...Object.fromEntries(now_.map(l => [l.name, l.key]))};
      return notices;
    }

    async function sync(roomId) {
      for (let i = 0; i < TRIES; i += 1) {
        const rec = await store.get(`room:${roomId}`) || {};
        const info = await api.room({roomId, deviceId: device.deviceId, since: rec.state ? rec.epoch : -1});
        if (info.epoch < 0) {
          if (rec.state && !rec.pending) { await store.write([[`room:${roomId}`, null]]); continue; } // the server started this chat over
          await create(roomId, {seen: rec.seen});
          continue;
        }
        if (!rec.state && rec.pending && rec.pending.epoch < info.epoch) {
          // Our own create or join whose answer got lost.
          const own = rec.pending.epoch === -1 ? info.createdBy === ownName() : info.commits.some(c => c.epoch === rec.pending.epoch && c.by === ownName());
          if (own) {
            const state = rec.pending.state;
            await store.write([[`room:${roomId}`, {seen: rec.seen, state, epoch: rec.pending.epoch + 1, refreshedAtMs: now()}]]);
            continue;
          }
        }
        if (rec.state && await catchUp(roomId, rec, info)) {
          const state = readState(rec.state);
          const notices = noteDevices(rec, state);
          await store.write([[`room:${roomId}`, rec]]);
          return {rec, state, info, notices};
        }
        const fresh = {seen: rec.seen};
        if (!rec.state && info.welcome) {
          let joined = false;
          try { joined = await joinByWelcome(roomId, fresh, info); } catch (_) { joined = false; }
          if (joined) continue;
        }
        await joinByItself(roomId, fresh, info);
      }
      throw fail("busy");
    }

    /** Sync, then bring the group in line with the devices both people have now. */
    async function ready(roomId) {
      const notices = [];
      for (let i = 0; i < TRIES; i += 1) {
        const at = await sync(roomId);
        notices.push(...at.notices);
        const inGroup = leaves(at.state.ratchetTree);
        const active = at.info.devices.filter(d => !d.removed);
        const missing = active.filter(d => !inGroup.some(l => l.name === nameOf(d.uid, d.deviceId)));
        const gone = inGroup.filter(l => l.name !== ownName() && !active.some(d => nameOf(d.uid, d.deviceId) === l.name));
        const proposals = gone.map(l => ({proposalType: mls.defaultProposalTypes.remove, remove: {removed: l.index}}));
        const added = [];
        if (missing.length) {
          const {packages} = await api.claimPackages({roomId, devices: missing.map(d => ({uid: d.uid, deviceId: d.deviceId}))});
          for (const p of packages) {
            try {
              const keyPackage = mls.decode(mls.keyPackageDecoder, bytes(p.data));
              if (text(keyPackage.leafNode.credential.identity) !== nameOf(p.uid, p.deviceId)) continue;
              proposals.push(await mls.processKeyPackage({context: contextFor(at.info), state: at.state, keyPackage}));
              added.push(nameOf(p.uid, p.deviceId));
            } catch (_) { /* a broken package: that device joins by itself when it opens the chat */ }
          }
        }
        const due = now() - (at.rec.refreshedAtMs || 0) > REFRESH_MS;
        if (!proposals.length && !due) return {...at, notices};
        const made = await mls.createCommit({context: contextFor(at.info), state: at.state, extraProposals: proposals, ratchetTreeExtension: true});
        const welcome = made.welcome ? {welcome: pack(made.welcome), welcomeFor: added} : null;
        if (await publish(roomId, at.rec, epochOf(at.state), made.newState, pack(made.commit), welcome)) {
          const state = readState(at.rec.state);
          notices.push(...noteDevices(at.rec, state));
          await store.write([[`room:${roomId}`, at.rec]]);
          return {...at, state, notices};
        }
      }
      throw fail("busy");
    }

    // ------------------------------------------------------------ messages

    const aadFor = (roomId, id, rev) => JSON.stringify([LABEL, roomId, id, rev]);

    async function lockMessage(roomId, at, {id, rev, payload}) {
      const made = await mls.createApplicationMessage({
        context: contextFor(at.info), state: at.state, message: utf8(JSON.stringify(payload)), authenticatedData: utf8(aadFor(roomId, id, rev))
      });
      const sealed = {v: 1, epoch: epochOf(at.state), rev, data: pack(made.message)};
      at.state = made.newState;
      wipe(made.consumed);
      return sealed;
    }

    /** Lock a message, or an edit of one (a higher rev). The caller stores what comes back; the words stay on this device. */
    const seal = (roomId, {id, rev = 0, payload}) => exclusive(async () => {
      const at = await ready(roomId);
      const sealed = await lockMessage(roomId, at, {id, rev, payload});
      const old = await store.get(`msg:${id}`);
      const row = {roomId, senderUid: uid, rev, payload, atMs: old?.atMs || now()};
      await save(roomId, at.rec, at.state, [[`msg:${id}`, row], [`up:${id}`, 1]]);
      return {sealed, notices: at.notices, alone: !leaves(at.state.ratchetTree).some(l => l.uid !== uid)};
    });

    const have = async (id, rev) => {
      const row = await store.get(`msg:${id}`);
      return row && row.rev >= rev ? row : null;
    };

    async function openOne(roomId, at, message) {
      const {id, sealed, senderUid} = message;
      const kept = await have(id, sealed.rev);
      if (kept) return kept.roomId === roomId && kept.senderUid === senderUid ? {status: "open", payload: kept.payload} : {status: "failed"};
      let done, tree;
      try {
        const wire = unpack(sealed.data, mls.wireformats.mls_private_message);
        const epoch = wire.privateMessage.epoch;
        if (text(wire.privateMessage.groupId) !== roomId) return {status: "failed"};
        tree = epoch === at.state.groupContext.epoch ? at.state.ratchetTree : at.state.historicalReceiverData.get(epoch)?.ratchetTree;
        done = await mls.processMessage({context: contextFor(at.info), state: at.state, message: wire});
      } catch (_) { return {status: "missing"}; }
      if (done.kind !== "applicationMessage") return {status: "failed"};
      at.state = done.newState;
      const sender = leaves(tree || []).find(l => l.index === done.senderLeafIndex);
      const right = sender?.uid === senderUid && text(done.aad) === aadFor(roomId, id, sealed.rev);
      let payload = null;
      try { payload = JSON.parse(text(done.message)); } catch (_) { payload = null; }
      wipe(done.consumed);
      if (!right || !payload) {
        await save(roomId, at.rec, at.state);
        return {status: "failed"}; // moved, copied or sent in someone else's name
      }
      const old = await store.get(`msg:${id}`);
      const row = {roomId, senderUid, rev: sealed.rev, payload, atMs: old?.atMs || now()};
      await save(roomId, at.rec, at.state, [[`msg:${id}`, row], [`up:${id}`, 1]]);
      return {status: "open", payload};
    }

    /** Open messages, oldest first. Each is "open", "waiting" (the sender's phone will send it again) or "failed" (not genuine). */
    const open = (roomId, messages) => exclusive(async () => {
      const results = {};
      const todo = [];
      for (const m of messages) {
        const kept = await have(m.id, m.sealed.rev);
        if (kept && kept.roomId === roomId && kept.senderUid === m.senderUid) results[m.id] = {status: "open", payload: kept.payload};
        else todo.push(m);
      }
      if (!todo.length) return {results, notices: []};
      const at = await sync(roomId);
      let missing = [];
      for (const m of todo) {
        results[m.id] = await openOne(roomId, at, m);
        if (results[m.id].status === "missing") missing.push(m);
      }
      if (missing.length) {
        await fetchHistory(missing.map(m => m.id));
        const still = [];
        for (const m of missing) {
          const kept = await have(m.id, m.sealed.rev);
          const good = kept && kept.roomId === roomId && kept.senderUid === m.senderUid;
          results[m.id] = good ? {status: "open", payload: kept.payload} : {status: "waiting"};
          if (!good && m.senderUid !== uid) still.push(m.id);
        }
        if (still.length) await api.askResend({roomId, ids: still});
      }
      return {results, notices: at.notices};
    });

    /** The other person has opened this message, so this device never sends it again. */
    const markOpened = ids => exclusive(async () => {
      const rows = [];
      for (const id of ids) {
        const row = await store.get(`msg:${id}`);
        if (row && row.senderUid === uid && !row.opened) rows.push([`msg:${id}`, {...row, opened: true}]);
      }
      if (rows.length) await store.write(rows);
    });

    /** Lock again what the other person's new phone could not open. Only our own, unopened, recent messages. */
    const answerResends = (roomId, write) => exclusive(async () => {
      const at = await ready(roomId);
      let sent = 0;
      const done = [];
      for (const id of at.info.resend || []) {
        const row = await store.get(`msg:${id}`);
        if (!row) continue; // another device of ours may have it
        done.push(id);
        if (row.senderUid !== uid || row.roomId !== roomId || row.opened || row.atMs < now() - RESEND_DAYS * DAY_MS) continue;
        const sealed = await lockMessage(roomId, at, {id, rev: row.rev, payload: row.payload});
        await save(roomId, at.rec, at.state);
        await write(id, sealed);
        sent += 1;
      }
      if (done.length) await api.resendDone({roomId, ids: done});
      return {sent, notices: at.notices};
    });

    /** 60 digits both people can compare. They match only when both see the same devices. */
    const safetyCode = roomId => exclusive(async () => {
      const at = await sync(roomId);
      const list = leaves(at.state.ratchetTree).map(l => `${l.name}|${l.key}`).sort();
      const hash = await crypto.subtle.digest("SHA-512", utf8(JSON.stringify([LABEL, roomId, list])));
      const view = new DataView(hash);
      return Array.from({length: 12}, (_, i) => String(Number(view.getBigUint64(i * 5, false) >> 24n) % 100000).padStart(5, "0")).join(" ");
    });

    // ------------------------------------------------------------ backup of old chats, locked with a key only the patron has

    async function historyKey() {
      let row = await store.get("history");
      if (!row) {
        row = {key: b64(random(32)), keyId: b64url(random(9)), backedUp: false};
        await store.write([["history", row]]);
      }
      return row;
    }

    /** Add a way to open the backup: a passkey's secret or a recovery key. The first one turns the backup on. */
    const addWay = ({kind, secret, credentialId = "", salt = random(32)}) => exclusive(async () => {
      const row = await historyKey();
      const wrapId = b64url(random(9));
      const box = await lockBytes(await wrapKey(secret, salt, uid, "encrypt"), bytes(row.key), `${uid}|${row.keyId}`);
      const answer = await api.addWay({keyId: row.keyId, way: {id: wrapId, kind, credentialId, salt: b64(salt), ...box}});
      if (!answer.ok) throw fail("backup_locked"); // a backup from another phone exists: open that one first
      if (!row.backedUp) await store.write([["history", {...row, backedUp: true}]]);
      return {id: wrapId};
    });

    /** Open an existing backup on this device. False when the passkey or recovery key is not the right one. */
    const unlockWith = (way, keyId, secret) => exclusive(async () => {
      let raw;
      try { raw = await openBytes(await wrapKey(secret, bytes(way.salt), uid, "decrypt"), way, `${uid}|${keyId}`); } catch (_) { return false; }
      const mine = await store.list("msg:"); // what this device already has joins the same backup
      await store.write([["history", {key: b64(raw), keyId, backedUp: true}], ...mine.map(([key]) => [`up:${key.slice(4)}`, 1])]);
      return true;
    });

    const historyAad = (row, id, rev) => JSON.stringify([LABEL, "history", uid, row.keyId, id, rev]);

    /** Send locked copies of new messages to the backup. Does nothing until the patron turned it on. */
    const backUp = () => exclusive(async () => {
      const row = await store.get("history");
      if (!row?.backedUp) return 0;
      const key = await aes(bytes(row.key), "encrypt");
      const waiting = await store.list("up:");
      for (let i = 0; i < waiting.length; i += HISTORY_BATCH) {
        const items = [], clear = [];
        for (const [name] of waiting.slice(i, i + HISTORY_BATCH)) {
          const id = name.slice(3);
          const msg = await store.get(`msg:${id}`);
          clear.push([name, null]);
          if (msg) items.push({id, rev: msg.rev, ...await lockBytes(key, utf8(JSON.stringify(msg)), historyAad(row, id, msg.rev))});
        }
        if (items.length) {
          const answer = await api.putHistory({keyId: row.keyId, items});
          if (!answer.ok) { // the backup was started over from another phone
            await store.write([["history", {...row, backedUp: false}]]);
            return 0;
          }
        }
        await store.write(clear);
      }
      return waiting.length;
    });

    async function fetchHistory(ids) {
      const row = await store.get("history");
      if (!row?.backedUp) return;
      const key = await aes(bytes(row.key), "decrypt");
      for (let i = 0; i < ids.length; i += HISTORY_BATCH) {
        const {items} = await api.getHistory({keyId: row.keyId, ids: ids.slice(i, i + HISTORY_BATCH)});
        const rows = [];
        for (const item of items) {
          try {
            const msg = JSON.parse(text(await openBytes(key, item, historyAad(row, item.id, item.rev))));
            const kept = await store.get(`msg:${item.id}`);
            if (msg.rev === item.rev && (!kept || kept.rev < msg.rev)) rows.push([`msg:${item.id}`, msg]);
          } catch (_) { /* damaged or from an older key */ }
        }
        if (rows.length) await store.write(rows);
      }
    }

    /** Unsent: forget it here too. */
    const forget = ids => exclusive(() => store.write(ids.flatMap(id => [[`msg:${id}`, null], [`up:${id}`, null]])));

    /** Everything this device can read, for the patron's own data export. */
    const exportAll = () => exclusive(async () => (await store.list("msg:")).map(([key, m]) => ({id: key.slice(4), ...m})));

    const backupState = () => exclusive(async () => ({on: !!(await store.get("history"))?.backedUp}));
    /** The key of one call. Every device in the chat's group makes the same one at the same epoch; it is never sent to anyone. */
    const callKey = (roomId, callId) => exclusive(async () => {
      const at = await ready(roomId);
      if (!leaves(at.state.ratchetTree).some(l => l.uid !== uid)) throw fail("alone");
      const key = await mls.mlsExporter(at.state.keySchedule.exporterSecret, "floqr mingl call", utf8(JSON.stringify([LABEL, roomId, callId])), 32, suite);
      return {key, epoch: epochOf(at.state), notices: at.notices};
    });

    const prepare = roomId => exclusive(async () => {
      const at = await ready(roomId);
      return {notices: at.notices, resend: (at.info.resend || []).length, alone: !leaves(at.state.ratchetTree).some(l => l.uid !== uid)};
    });

    return {start, prepare, callKey, seal, open, markOpened, answerResends, safetyCode, addWay, unlockWith, backUp, backupState, forget, exportAll};
  }

  /** `call(name, data)` runs a FloqR callable and gives back its data. */
  function apiFrom(call) {
    const names = {
      device: "Device", addPackages: "AddPackages", claimPackages: "ClaimPackages", room: "Room", commit: "Commit", askResend: "AskResend",
      resendDone: "ResendDone", backup: "Backup", addWay: "AddWay", resetBackup: "ResetBackup", removeDevice: "RemoveDevice", putHistory: "PutHistory", getHistory: "GetHistory"
    };
    return Object.fromEntries(Object.entries(names).map(([key, name]) => [key, (data = {}) => call(`minglPrivate${name}`, data)]));
  }

  /** Whether this browser has what private chats need. */
  async function supported() {
    try {
      if (!globalThis.crypto?.subtle || !globalThis.isSecureContext && typeof window !== "undefined") return false;
      await crypto.subtle.generateKey({name: "Ed25519"}, false, ["sign", "verify"]);
      await crypto.subtle.generateKey({name: "X25519"}, false, ["deriveBits"]);
      return true;
    } catch (_) { return false; }
  }

  return {createEngine, apiFrom, supported, newRecoveryKey, readRecoveryKey, sealFile, openFile, bytes, b64, b64url, SPARE_PACKAGES};
});

/* Private Mingl chats, the server's rules. The server never gets a key: it stores locked bytes, lists public device
 * keys and decides which group change comes first. Pure functions only. ADR: docs/adr/0067-private-mingl-chats.md */
"use strict";

const FEATURE_KEY = "minglPrivate";
const DEVICES = "minglPrivateDevices";       // {uid}|{deviceId}: public key, last use
const PACKAGES = "minglPrivatePackages";     // one-time public packages that let a device be added while offline
const ROOMS = "minglPrivateRooms";           // the group's public state and epoch
const COMMITS = "minglPrivateCommits";       // {roomId}|{epoch}: group changes in order
const WELCOMES = "minglPrivateWelcomes";     // {roomId}|{uid}|{deviceId}
const RESENDS = "minglPrivateResends";       // messages a new phone could not open
const BACKUPS = "minglPrivateBackups";       // {uid}: the history key, locked with a passkey or recovery key
const HISTORY = "minglPrivateHistory";       // {uid}|{messageId}: a locked copy only its owner can open
const THROTTLE = "minglPrivateThrottle";

const DAY_MS = 86400000;
const HOUR_MS = 3600000;
const MAX_DEVICES = 6;
const MAX_PACKAGES = 30;
const MAX_WAYS = 10;
const DEVICE_IDLE_MS = 90 * DAY_MS;
const PACKAGE_TTL_MS = 90 * DAY_MS;
const COMMIT_TTL_MS = 120 * DAY_MS;
const WELCOME_TTL_MS = 90 * DAY_MS;
const RESEND_TTL_MS = 30 * DAY_MS;
const LIMITS = {
  newDevice: {max: 20, windowMs: DAY_MS}, claim: {max: 200, windowMs: HOUR_MS}, commit: {max: 300, windowMs: HOUR_MS},
  resend: {max: 200, windowMs: HOUR_MS}, way: {max: 20, windowMs: DAY_MS}
};
const SIZE = {commit: 96 * 1024, groupInfo: 160 * 1024, welcome: 200 * 1024, package: 8 * 1024, history: 64 * 1024, small: 400};

const isId = value => typeof value === "string" && /^[A-Za-z0-9_-]{8,128}$/.test(value);
const isDocId = value => typeof value === "string" && value.length <= 320 && value.length > 0 && !/[/|]/.test(value) && !/^\.\.?$|^__.*__$/.test(value);
const isRoomId = value => isDocId(value) && /^mingl_.+/.test(value);
const isBox = (value, max) => typeof value === "string" && value.length > 0 && value.length <= max && value.length % 4 === 0 && /^[A-Za-z0-9+/]+={0,2}$/.test(value);
const isKey = value => isBox(value, 64) && Buffer.from(value, "base64").length === 32;
const deviceName = (uid, deviceId) => `${uid}|${deviceId}`;
const whole = (value, min) => Number.isSafeInteger(value) && value >= min;

function rateVerdict(row, limit, nowMs) {
  const open = row && row.startMs > nowMs - limit.windowMs;
  const next = open ? {startMs: row.startMs, count: row.count + 1} : {startMs: nowMs, count: 1};
  return {ok: next.count <= limit.max, row: next};
}

/** Devices to retire when one is used: idle for 90 days, or the least recently used beyond the limit. Never the one in use. */
function toRetire(devices, currentId, nowMs) {
  const active = devices.filter(d => !d.removed && d.deviceId !== currentId).sort((a, b) => b.lastSeenAtMs - a.lastSeenAtMs);
  return active.filter((d, i) => i >= MAX_DEVICES - 1 || d.lastSeenAtMs < nowMs - DEVICE_IDLE_MS).map(d => d.deviceId);
}

function readCommit(data = {}) {
  const {roomId, deviceId, epoch, commit = "", groupInfo, welcome = "", welcomeFor = []} = data;
  if (!isRoomId(roomId) || !isId(deviceId) || !whole(epoch, -1) || !isBox(groupInfo, SIZE.groupInfo)) return null;
  if (epoch === -1 ? commit !== "" : !isBox(commit, SIZE.commit)) return null;
  if (welcome !== "" && !isBox(welcome, SIZE.welcome)) return null;
  if (!Array.isArray(welcomeFor) || welcomeFor.length > 100 || welcomeFor.some(n => typeof n !== "string" || n.split("|").length !== 2)) return null;
  return {roomId, deviceId, epoch, commit, groupInfo, welcome, welcomeFor: welcome ? welcomeFor : []};
}

function readWay(way = {}) {
  const {id, kind, credentialId = "", salt, iv, data} = way || {};
  if (!isId(id) || !["passkey", "recovery"].includes(kind) || !isKey(salt) || !isBox(iv, 24) || !isBox(data, 128)) return null;
  if (kind === "passkey" ? !/^[A-Za-z0-9_-]{16,1400}$/.test(credentialId) : credentialId !== "") return null;
  return {id, kind, credentialId, salt, iv, data};
}

function readHistory(items) {
  if (!Array.isArray(items) || !items.length || items.length > 50) return null;
  const out = items.map(i => (i && isDocId(i.id) && whole(i.rev, 0) && isBox(i.iv, 24) && isBox(i.data, SIZE.history) ? {id: i.id, rev: i.rev, iv: i.iv, data: i.data} : null));
  return out.every(Boolean) ? out : null;
}

const readIds = (ids, max = 50) => (Array.isArray(ids) && ids.length > 0 && ids.length <= max && ids.every(isDocId) ? [...new Set(ids)] : null);

module.exports = {
  FEATURE_KEY, DEVICES, PACKAGES, ROOMS, COMMITS, WELCOMES, RESENDS, BACKUPS, HISTORY, THROTTLE,
  MAX_DEVICES, MAX_PACKAGES, MAX_WAYS, DEVICE_IDLE_MS, PACKAGE_TTL_MS, COMMIT_TTL_MS, WELCOME_TTL_MS, RESEND_TTL_MS, LIMITS, SIZE,
  isId, isDocId, isRoomId, isBox, isKey, deviceName, rateVerdict, toRetire, readCommit, readWay, readHistory, readIds
};

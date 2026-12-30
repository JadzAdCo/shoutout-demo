/* Bar TVs that play ads through Xibo (ADR 0059): when a ShoutOut goes up at such a bar, one Xibo schedule event brings the
 * bar's board page in front of the ads for as long as it shows, and then the ads return. Xibo gets times and its own
 * numbers, never the words or who sent them. */
"use strict";

const PRIORITY = 10; // ads run at 0
const TIMEOUT_MS = 8000;

/** "clientId:clientSecret" from the secret, or null while there is none (the deploy makes a "not-configured" placeholder). */
function credentials(secret) {
  const at = String(secret || "").indexOf(":");
  return at > 0 ? {clientId: secret.slice(0, at), clientSecret: secret.slice(at + 1)} : null;
}

/** The CMS address if it is a plain https one, else "". */
function cleanUrl(value) {
  try {
    const url = new URL(String(value || "").trim());
    return url.protocol === "https:" && !url.username && !url.port && /[a-z]/i.test(url.hostname) && url.hostname.includes(".") ? `${url.origin}${url.pathname}`.replace(/\/+$/, "") : "";
  } catch (_) { return ""; }
}

function cleanTimeZone(value) {
  try { return new Intl.DateTimeFormat("en-US", {timeZone: String(value || "")}).resolvedOptions().timeZone; } catch (_) { return "America/New_York"; }
}

/** Xibo reads a time without a zone in the CMS's own time zone. */
function localTime(ms, timeZone) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", {timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit"})
    .formatToParts(ms).map(part => [part.type, part.value]));
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}:${p.second}`;
}

/** Schedules the bar's board above its ads. Throws when Xibo doesn't accept it. */
async function showBoard({url, timeZone, secret, displayGroupId, campaignId, fromMs, toMs, fetchFn = fetch}) {
  const keys = credentials(secret);
  if (!keys || !url) throw new Error("Xibo isn't connected");
  const post = async (path, form, headers = {}) => {
    const res = await fetchFn(`${url}/api/${path}`, {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(TIMEOUT_MS), body: new URLSearchParams(form).toString(),
      headers: {"Content-Type": "application/x-www-form-urlencoded", ...headers}
    });
    if (!res.ok) throw new Error(`Xibo ${path.split("/")[0]} ${res.status}`);
    return res.json();
  };
  const {access_token: token} = await post("authorize/access_token", {grant_type: "client_credentials", client_id: keys.clientId, client_secret: keys.clientSecret});
  const event = await post("schedule", {
    eventTypeId: "1", name: "ShoutOut", campaignId: String(campaignId), "displayGroupIds[]": String(displayGroupId),
    displayOrder: "1", isPriority: String(PRIORITY), syncTimezone: "0", fromDt: localTime(fromMs, timeZone), toDt: localTime(toMs, timeZone)
  }, {Authorization: `Bearer ${token}`});
  if (!event?.eventId) throw new Error("Xibo gave no event");
  return event.eventId;
}

module.exports = {credentials, cleanUrl, cleanTimeZone, localTime, showBoard};

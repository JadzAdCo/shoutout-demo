"use strict";
/* Place SMARTview backup (ADR 0060 Phase 0): one dated JSON file per backup, written to a private Azure Blob container.
   The file holds place content only (no patron data). Deletion after 90 days is an Azure lifecycle rule, see infra/terraform/place-backups. */

const crypto = require("crypto");

const PLACEHOLDER = "not-configured";
const BLOB_HOST_SUFFIX = ".blob.core.windows.net";
const KEEP_DAYS = 90;

function backupName(nowMs) {
  const stamp = new Date(nowMs).toISOString().replace(/[:.]/g, "-");
  return `place-backup-${stamp}.json`;
}

function isConfigured(sasUrl) {
  return typeof sasUrl === "string" && sasUrl.trim() !== "" && sasUrl.trim() !== PLACEHOLDER;
}

/** Container SAS (shared access signature) URL + blob name -> blob URL. Refuses anything but an Azure Blob https URL. */
function blobUrl(sasUrl, name) {
  let url;
  try { url = new URL(String(sasUrl).trim()); } catch (_) { throw new Error("backup_target_invalid"); }
  if (url.protocol !== "https:" || !url.hostname.endsWith(BLOB_HOST_SUFFIX)) throw new Error("backup_target_invalid");
  url.pathname = `${url.pathname.replace(/\/+$/, "")}/${encodeURIComponent(name)}`;
  return url.toString();
}

function buildSnapshot({places, looks, catalog, nowMs, by}) {
  return {
    kind: "place-smartview-backup",
    schema: 1,
    createdAt: new Date(nowMs).toISOString(),
    createdBy: by || "",
    keepDays: KEEP_DAYS,
    counts: {places: places.length, looks: looks.length, catalog: catalog.length},
    smartViewPlaces: places,
    smartVisualOverrides: looks,
    botDeeCityTokens: catalog
  };
}

function serialise(snapshot) {
  const body = JSON.stringify(snapshot, (key, value) => (value && typeof value.toDate === "function" ? value.toDate().toISOString() : value), 2);
  return {body, sha256: crypto.createHash("sha256").update(body).digest("hex"), bytes: Buffer.byteLength(body)};
}

async function upload(sasUrl, name, body, fetchImpl) {
  const res = await (fetchImpl || fetch)(blobUrl(sasUrl, name), {
    method: "PUT",
    headers: {"x-ms-blob-type": "BlockBlob", "x-ms-version": "2023-11-03", "content-type": "application/json", "if-none-match": "*"},
    body
  });
  if (!res.ok) throw new Error(`backup_upload_failed_${res.status}`);
}

module.exports = {PLACEHOLDER, KEEP_DAYS, backupName, isConfigured, blobUrl, buildSnapshot, serialise, upload};

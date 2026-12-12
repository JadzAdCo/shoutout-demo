/* Si-nema render: guide upload, render start/status (actions on sinemaStudioApi) and the
   render worker. Keys stay on FloqR Functions (Secret Manager), never in the browser.
   Files: sinemaGuides/{uid}/{shotId}/{part}.{ext} and sinemaRenders/{uid}/{shotId}/{attemptId}.mp4
   (server-only paths; storage.rules has no client rule for them). */
"use strict";

const admin = require("firebase-admin");
const crypto = require("crypto");
const { onDocumentCreated } = require("firebase-functions/v2/firestore");
const { defineSecret } = require("firebase-functions/params");
const render = require("./sinema-render-core");
const stencilCore = require("./sinema-stencil-core");

if (!admin.apps.length) admin.initializeApp();
const db = admin.firestore();

const LUMA_AGENTS_API_KEY = defineSecret("LUMA_AGENTS_API_KEY");
const GEMINI_API_KEY = defineSecret("GEMINI_API_KEY");
const C = Object.freeze({ shots: "sinemaShots", stencils: "sinemaStencils", cast: "sinemaCastProfiles", jobs: "sinemaRenderJobs", spend: "sinemaRenderSpend" });
// Worker budget: 540 s function timeout. Luma: 30 s wait + 6 min polling + download.
// Omni: 6 min call + 60 s download. render.status recovers anything that outlives these.
const LUMA_POLL_BUDGET_MS = 6 * 60 * 1000;
const OMNI_CALL_MS = 360000;
const DOWNLOAD_MS = 60000;
const STALE_JOB_MS = 10 * 60 * 1000;

function secretValue(param, envName) {
  try {
    return String(param.value() || process.env[envName] || "").trim();
  } catch (_) {
    return String(process.env[envName] || "").trim();
  }
}

function keys() {
  return { luma: secretValue(LUMA_AGENTS_API_KEY, "LUMA_AGENTS_API_KEY"), omni: secretValue(GEMINI_API_KEY, "GEMINI_API_KEY") };
}

function dayKey(ms = Date.now()) {
  return new Date(ms).toISOString().slice(0, 10);
}

function cleanId(value) {
  const id = String(value ?? "").trim().slice(0, 80);
  return /^[A-Za-z0-9_-]{4,80}$/.test(id) ? id : "";
}

async function saveWithToken(path, buffer, contentType) {
  const token = crypto.randomUUID();
  const bucket = admin.storage().bucket();
  await bucket.file(path).save(buffer, {
    resumable: false,
    contentType,
    metadata: { metadata: { firebaseStorageDownloadTokens: token, floqrSource: "sinema" } }
  });
  return `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodeURIComponent(path)}?alt=media&token=${encodeURIComponent(token)}`;
}

async function loadShot(uid, shotId) {
  const id = cleanId(shotId);
  if (!id) return null;
  const snap = await db.collection(C.shots).doc(id).get();
  const row = snap.exists ? snap.data() : null;
  return row && row.ownerFloqrSubject === uid ? row : null;
}

function spendRef(uid, day) {
  return db.collection(C.spend).doc(`${uid}_${day}`);
}

async function fetchJson(url, init, timeoutMs = 120000) {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
  const body = await res.json().catch(() => ({}));
  return { status: res.status, body };
}

async function fetchBuffer(url, headers = {}, timeoutMs = DOWNLOAD_MS) {
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(timeoutMs) });
  if (!res.ok) throw new Error(`download ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

/**
 * Write a job state to the job and the shot's attempt row. opts.refund returns the estimate to
 * the owner's daily spend when the provider never accepted the request (nothing was billed).
 */
async function finishJob(job, patch, opts = {}) {
  const now = Date.now();
  await db.collection(C.jobs).doc(job.jobId).set({ ...patch, updatedAtMs: now, ...(opts.refund ? { refunded: true } : {}) }, { merge: true });
  if (opts.refund && Number(job.estUsd) > 0) {
    await spendRef(job.ownerFloqrSubject, job.dayKey).set({ usd: admin.firestore.FieldValue.increment(-Number(job.estUsd)), updatedAtMs: now }, { merge: true });
  }
  const shotRef = db.collection(C.shots).doc(job.shotId);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(shotRef);
    if (!snap.exists) return;
    const attempts = render.updateAttempt(snap.data().attempts, job.attemptId, {
      state: patch.status,
      providerJobId: patch.providerJobId ?? job.providerJobId ?? "",
      outputPath: patch.outputPath ?? "",
      failure: patch.failure ?? "",
      finishedAtMs: patch.status === "completed" || patch.status === "failed" ? now : null
    });
    tx.set(shotRef, { attempts, updatedAtMs: now }, { merge: true });
  });
}

async function storeOutput(job, buffer) {
  const path = `sinemaRenders/${job.ownerFloqrSubject}/${job.shotId}/${job.attemptId}.mp4`;
  const url = await saveWithToken(path, buffer, "video/mp4");
  return { outputPath: path, outputUrl: url };
}

/** One Luma status check. Saves the video when it is done (Luma URLs expire after 1 hour). */
async function pollLumaOnce(job, key) {
  const url = render.lumaStatusUrl(job.providerJobId);
  if (!url) return { status: "failed", failure: "luma_job_id_invalid" };
  const { status, body } = await fetchJson(url, { headers: { Authorization: `Bearer ${key}` } }, 30000);
  if (status >= 400) return { status: "failed", failure: `luma_http_${status}` };
  const parsed = render.parseLuma(body);
  if (parsed.state === "running") return { status: "running" };
  if (!parsed.ok) return { status: "failed", failure: parsed.reason };
  const saved = await storeOutput(job, await fetchBuffer(parsed.videoUrl));
  return { status: "completed", ...saved };
}

async function inlineGuide(guide) {
  const bucket = admin.storage().bucket();
  const out = {};
  for (const part of render.GUIDE_PARTS) {
    if (!guide?.[part]?.path) continue;
    const [buffer] = await bucket.file(guide[part].path).download();
    out[part] = { data: buffer.toString("base64"), mediaType: guide[part].mediaType, durationSec: guide[part].durationSec ?? null };
  }
  return out;
}

/** progress.accepted is set once a provider has taken the request (it may bill from then on). */
async function runJob(job, progress) {
  const k = keys();
  if (job.provider === "luma") {
    if (!render.keyConfigured(k.luma)) return finishJob(job, { status: "failed", failure: "provider_not_configured" }, { refund: true });
    const { status, body } = await fetchJson(job.request.url, {
      method: "POST",
      headers: { Authorization: `Bearer ${k.luma}`, "Content-Type": "application/json" },
      body: JSON.stringify(job.request.body)
    }, 60000);
    if (status >= 400) return finishJob(job, { status: "failed", failure: `luma_http_${status}:${String(body?.error?.code || body?.failure_code || "").slice(0, 60)}` }, { refund: true });
    const providerJobId = String(body?.id || "").slice(0, 80);
    progress.accepted = true;
    progress.providerJobId = providerJobId;
    await finishJob(job, { status: "running", providerJobId });
    const running = { ...job, providerJobId };
    const deadline = Date.now() + LUMA_POLL_BUDGET_MS;
    await new Promise((r) => setTimeout(r, 30000));
    while (Date.now() < deadline) {
      const step = await pollLumaOnce(running, k.luma);
      if (step.status !== "running") return finishJob(running, step);
      await new Promise((r) => setTimeout(r, 5000));
    }
    return; // still running at Luma; render.status keeps polling
  }
  if (!render.keyConfigured(k.omni)) return finishJob(job, { status: "failed", failure: "provider_not_configured" }, { refund: true });
  const inline = await inlineGuide(job.guide);
  const built = render.omniRequest({ shot: job.shotSnapshot, inline, prompt: job.prompt, resolution: job.resolution, aspectRatio: job.aspectRatio, model: process.env.SINEMA_OMNI_MODEL || render.OMNI_MODEL_DEFAULT });
  if (!built.ok) return finishJob(job, { status: "failed", failure: built.reason }, { refund: true });
  await finishJob(job, { status: "running" });
  progress.accepted = true; // Omni is one synchronous call; treat a sent request as billable.
  const { status, body } = await fetchJson(built.url, {
    method: "POST",
    headers: { "x-goog-api-key": k.omni, "Content-Type": "application/json" },
    body: JSON.stringify(built.body)
  }, OMNI_CALL_MS);
  if (status >= 400) return finishJob(job, { status: "failed", failure: `omni_http_${status}:${String(body?.error?.status || "").slice(0, 60)}` }, { refund: true });
  const parsed = render.parseOmni(body);
  if (!parsed.ok) return finishJob(job, { status: "failed", failure: parsed.reason });
  let buffer;
  if (parsed.inlineData) buffer = Buffer.from(parsed.inlineData, "base64");
  else {
    const url = render.omniDownloadUrl(parsed.fileId);
    if (!url) return finishJob(job, { status: "failed", failure: "omni_file_invalid" });
    buffer = await fetchBuffer(url, { "x-goog-api-key": k.omni });
  }
  return finishJob(job, { status: "completed", ...(await storeOutput(job, buffer)) });
}

/* ---------- actions merged into sinemaStudioApi ---------- */

const RENDER_ACTIONS = {
  /** data: { shotId, part: "clip"|"start"|"end", mediaType, dataBase64, durationSec? } */
  async "guide.upload"(uid, data) {
    const shot = await loadShot(uid, data.shotId);
    if (!shot) return [404, { error: "missing" }];
    const part = String(data.part || "");
    const raw = String(data.dataBase64 || "");
    if (raw.length > render.GUIDE_MAX_BYTES.clip * 1.4) return [413, { error: "guide_too_large" }];
    const buffer = Buffer.from(raw, "base64");
    const check = render.checkGuidePart(part, String(data.mediaType || ""), buffer);
    if (!check.ok) return [400, { error: check.reason }];
    // Measure the clip on the server before anything is written to Storage; billing uses this.
    let durationSec = null;
    if (part === "clip") {
      durationSec = render.mp4DurationSec(buffer);
      if (!(durationSec > 0)) return [400, { error: "guide_duration_unreadable" }];
      if (durationSec > render.LUMA_MAX_SOURCE_SEC) return [400, { error: "guide_clip_too_long" }];
      durationSec = Math.round(durationSec * 100) / 100;
    }
    const ext = check.mediaType === "video/mp4" ? "mp4" : check.mediaType === "image/png" ? "png" : "jpg";
    const path = `sinemaGuides/${uid}/${shot.shotId}/${part}.${ext}`;
    const url = await saveWithToken(path, buffer, check.mediaType);
    const entry = { path, url, mediaType: check.mediaType, bytes: check.bytes, uploadedAtMs: Date.now(), ...(part === "clip" ? { durationSec } : {}) };
    await db.collection(C.shots).doc(shot.shotId).set({ guide: { [part]: entry }, updatedAtMs: Date.now() }, { merge: true });
    return [200, { shotId: shot.shotId, part, bytes: check.bytes, ...(part === "clip" ? { durationSec } : {}) }];
  },

  /** data: { shotId, provider?: "luma"|"omni"|"auto", resolution?, aspectRatio?, note? } */
  async "render.start"(uid, data) {
    const shot = await loadShot(uid, data.shotId);
    if (!shot) return [404, { error: "missing" }];
    const castSnap = shot.castTags?.length
      ? await db.collection(C.cast).where("ownerFloqrSubject", "==", uid).limit(20).get()
      : { docs: [] };
    const ok = render.checkRenderable(shot, {
      castUsable: stencilCore.castUsable,
      castByTag: new Map(castSnap.docs.map((d) => [d.data().tag, d.data()]))
    });
    if (!ok.ok) {
      // Consent and the ID check are asked here, at the time of use: say which cast member needs what.
      const profiles = castSnap.docs.map((d) => d.data());
      const castNeeds = (shot.castTags || []).map((tag) => {
        const profile = profiles.find((p) => p.tag === tag) || null;
        return { castTag: tag, castId: profile?.castId || "", needs: stencilCore.castNeeds(profile) };
      }).filter((row) => row.needs.length);
      return [409, { error: ok.reason, ...(castNeeds.length ? { castNeeds } : {}) }];
    }
    const guide = shot.guide || {};
    const provider = render.chooseProvider(shot, guide, data.provider);
    const resolution = data.resolution === undefined || data.resolution === "" ? "720p" : String(data.resolution);
    if (!render.resolutionSupported(provider, resolution)) return [400, { error: "resolution_unsupported", provider }];
    const aspectRatio = data.aspectRatio === "9:16" ? "9:16" : "16:9";
    const k = keys();
    if (!render.keyConfigured(provider === "luma" ? k.luma : k.omni)) return [503, { error: "provider_not_configured", provider }];
    const estUsd = render.estimateUsd(provider, shot, guide, resolution);
    if (estUsd === null) return [400, { error: "price_unknown" }];
    const stencilSnap = await db.collection(C.stencils).where("ownerFloqrSubject", "==", uid).where("tag", "==", shot.stencilTag).limit(1).get();
    const prompt = render.renderPrompt(shot, stencilSnap.empty ? null : stencilSnap.docs[0].data(), String(data.note || ""));
    let request = null;
    if (provider === "omni" && !render.omniGuideUsable(guide)) return [400, { error: "guide_missing" }];
    if (provider === "luma") {
      const built = render.lumaRequest({ shot, guide, prompt, resolution, aspectRatio });
      if (!built.ok) return [400, { error: built.reason }];
      request = { url: built.url, body: built.body };
    }
    const mode = provider === "luma" ? render.lumaMode(guide) : guide.clip ? "edit" : "image_to_video";
    const attempt = render.newAttempt({ provider, mode, resolution, seconds: render.billedSeconds(provider, shot, guide), estUsd });
    const jobId = `rj_${crypto.randomBytes(10).toString("hex")}`;
    const shotRef = db.collection(C.shots).doc(shot.shotId);
    const day = dayKey();
    // Attempt limit and daily spend are checked and charged in the same transaction, so
    // parallel starts cannot both pass.
    const gate = await db.runTransaction(async (tx) => {
      const [snap, spendSnap] = await Promise.all([tx.get(shotRef), tx.get(spendRef(uid, day))]);
      const attempts = Array.isArray(snap.data()?.attempts) ? snap.data().attempts : [];
      if (attempts.length >= render.LIMITS.maxAttemptsPerShot) return { status: 409, error: "too_many_attempts" };
      const spend = render.checkSpend(spendSnap.exists ? spendSnap.data().usd : 0, estUsd);
      if (!spend.ok) return { status: 429, error: spend.reason };
      tx.set(spendRef(uid, day), { ownerFloqrSubject: uid, dayKey: day, usd: admin.firestore.FieldValue.increment(estUsd), updatedAtMs: Date.now() }, { merge: true });
      tx.set(shotRef, { attempts: [...attempts, attempt], updatedAtMs: Date.now() }, { merge: true });
      tx.set(db.collection(C.jobs).doc(jobId), {
        jobId,
        ownerFloqrSubject: uid,
        shotId: shot.shotId,
        attemptId: attempt.attemptId,
        provider,
        mode,
        resolution,
        aspectRatio,
        prompt,
        request,
        guide: Object.fromEntries(Object.entries(guide).map(([part, g]) => [part, { path: g.path, mediaType: g.mediaType, durationSec: g.durationSec ?? null }])),
        shotSnapshot: { durationSec: shot.durationSec, castTags: shot.castTags || [] },
        estUsd,
        dayKey: day,
        status: "queued",
        providerJobId: "",
        createdAtMs: Date.now()
      });
      return null;
    });
    if (gate) return [gate.status, { error: gate.error }];
    return [200, { jobId, provider, mode, estUsd, attemptId: attempt.attemptId }];
  },

  /** data: { jobId }. Polls Luma once when the worker ran out of time. */
  async "render.status"(uid, data) {
    const id = cleanId(data.jobId);
    if (!id) return [400, { error: "invalid_request" }];
    const snap = await db.collection(C.jobs).doc(id).get();
    let job = snap.exists ? snap.data() : null;
    if (!job || job.ownerFloqrSubject !== uid) return [404, { error: "missing" }];
    // The worker stops within its 540 s timeout. After that this call finishes the job:
    // a Luma job is polled once; any other unfinished job is marked failed (timeout).
    const stale = Date.now() - job.createdAtMs > STALE_JOB_MS;
    if (stale && (job.status === "running" || job.status === "queued")) {
      const k = keys();
      if (job.provider === "luma" && job.providerJobId && render.keyConfigured(k.luma)) {
        const step = await pollLumaOnce(job, k.luma);
        if (step.status !== "running") await finishJob(job, step);
        job = { ...job, ...step };
      } else {
        const step = { status: "failed", failure: "timeout" };
        await finishJob(job, step, { refund: job.status === "queued" });
        job = { ...job, ...step };
      }
    }
    return [200, {
      jobId: job.jobId,
      shotId: job.shotId,
      provider: job.provider,
      mode: job.mode,
      status: job.status,
      failure: job.failure || "",
      estUsd: job.estUsd,
      outputUrl: job.status === "completed" ? job.outputUrl || "" : ""
    }];
  }
};

exports.RENDER_ACTIONS = RENDER_ACTIONS;
exports.RENDER_SECRETS = [LUMA_AGENTS_API_KEY, GEMINI_API_KEY];

exports.sinemaRenderWorker = onDocumentCreated({
  document: `${C.jobs}/{jobId}`,
  region: "us-central1",
  timeoutSeconds: 540,
  memory: "1GiB",
  retry: false,
  secrets: [LUMA_AGENTS_API_KEY, GEMINI_API_KEY]
}, async (event) => {
  const job = event.data?.data();
  if (!job || job.status !== "queued") return;
  const progress = { accepted: false, providerJobId: "" };
  try {
    await runJob(job, progress);
  } catch (err) {
    console.error("sinemaRenderWorker failed", { jobId: job.jobId, provider: job.provider, message: String(err?.message || err).slice(0, 200) });
    if (job.provider === "luma" && progress.providerJobId) {
      // Luma has the job: leave it running so render.status keeps polling and copies the output.
      return;
    }
    // Not accepted by a provider: nothing was billed, so refund the estimate.
    await finishJob(job, { status: "failed", failure: "worker_error" }, { refund: !progress.accepted }).catch(() => {});
  }
});

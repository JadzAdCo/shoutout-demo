// BOT-DEE Vision server.
// - POST /api/session-token: mints an Anam session token (custom client-side LLM).
// - POST /api/vision-chat:   streams a Gemini reply that can see the phone camera frame.
// In dev (`npm run dev`) Vite runs as middleware on the same port. With `--prod`
// it serves the built files from dist/ (run `npm run build` first).
import "dotenv/config";
import fs from "node:fs";
import http from "node:http";
import https from "node:https";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import cors from "cors";
import { GoogleGenAI } from "@google/genai";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const isProd = process.argv.includes("--prod") || process.env.NODE_ENV === "production";
const PORT = Number(process.env.PORT) || 3000;

const ANAM_API_URL = "https://api.anam.ai/v1/auth/session-token";
const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";
const MAX_HISTORY = 20; // turns sent to Gemini, newest kept
const SYSTEM_INSTRUCTION =
  "You are a helpful real-time visual assistant speaking through a live video avatar. " +
  "You can see through the user's phone camera via the attached frame. " +
  "Keep responses concise, natural for spoken conversation (1-3 short sentences), " +
  "and avoid markdown or bullet points.";

const ai = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY })
  : null;

const app = express();
app.use(cors());
app.use(express.json({ limit: "6mb" })); // one 640px JPEG is ~50-150 KB; history is small

app.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    anamConfigured: Boolean(process.env.ANAM_API_KEY && process.env.ANAM_AVATAR_ID && process.env.ANAM_VOICE_ID),
    geminiConfigured: Boolean(ai),
    model: GEMINI_MODEL,
  });
});

app.post("/api/session-token", async (_req, res) => {
  const { ANAM_API_KEY, ANAM_AVATAR_ID, ANAM_VOICE_ID } = process.env;
  if (!ANAM_API_KEY || !ANAM_AVATAR_ID || !ANAM_VOICE_ID) {
    return res.status(500).json({ error: "Set ANAM_API_KEY, ANAM_AVATAR_ID and ANAM_VOICE_ID in .env" });
  }
  try {
    const anamRes = await fetch(ANAM_API_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${ANAM_API_KEY}` },
      body: JSON.stringify({
        personaConfig: {
          name: "BOT-DEE Vision",
          avatarId: ANAM_AVATAR_ID,
          voiceId: ANAM_VOICE_ID,
          avatarModel: process.env.ANAM_AVATAR_MODEL || "cara-4.1-express",
          // Anam does speech-to-text, voice and lip-sync; replies come from our Gemini endpoint.
          llmId: "CUSTOMER_CLIENT_V1",
        },
      }),
    });
    const data = await anamRes.json().catch(() => ({}));
    if (!anamRes.ok || !data.sessionToken) {
      console.error("[session-token] Anam error", anamRes.status, data);
      return res.status(502).json({ error: "Anam did not return a session token", status: anamRes.status });
    }
    res.json({ sessionToken: data.sessionToken });
  } catch (err) {
    console.error("[session-token]", err);
    res.status(502).json({ error: "Could not reach Anam" });
  }
});

// Anam history -> Gemini contents. Anam roles are "user" and "persona".
// Consecutive same-role messages are merged, history must start with a user turn,
// and the camera frame goes in the same (last) user turn as the latest prompt.
export function toGeminiContents(messages, imageBase64) {
  const turns = [];
  for (const m of messages.slice(-MAX_HISTORY)) {
    const text = typeof m?.content === "string" ? m.content.trim() : "";
    if (!text) continue;
    const role = m.role === "user" ? "user" : "model";
    const prev = turns[turns.length - 1];
    if (prev && prev.role === role) prev.parts[0].text += `\n${text}`;
    else turns.push({ role, parts: [{ text }] });
  }
  while (turns.length && turns[0].role !== "user") turns.shift();
  const last = turns[turns.length - 1];
  if (!last || last.role !== "user") return null;
  if (imageBase64) {
    last.parts.unshift({ inlineData: { mimeType: "image/jpeg", data: imageBase64 } });
  }
  return turns;
}

app.post("/api/vision-chat", async (req, res) => {
  if (!ai) return res.status(500).json({ error: "Set GEMINI_API_KEY in .env" });

  const { messages, imageBase64 } = req.body || {};
  if (!Array.isArray(messages)) return res.status(400).json({ error: "messages must be an array" });
  if (imageBase64 != null && (typeof imageBase64 !== "string" || !/^[A-Za-z0-9+/=]+$/.test(imageBase64))) {
    return res.status(400).json({ error: "imageBase64 must be raw base64 (no data: prefix)" });
  }
  const contents = toGeminiContents(messages, imageBase64);
  if (!contents) return res.status(400).json({ error: "The last message must be from the user" });

  // Stop paying for tokens if the phone hangs up or the user interrupts.
  const abort = new AbortController();
  res.on("close", () => {
    if (!res.writableEnded) abort.abort();
  });

  try {
    const stream = await ai.models.generateContentStream({
      model: GEMINI_MODEL,
      contents,
      config: {
        systemInstruction: SYSTEM_INSTRUCTION,
        // Thinking adds seconds of silence before the avatar speaks; off for real-time chat.
        thinkingConfig: { thinkingBudget: 0 },
        abortSignal: abort.signal,
      },
    });

    res.status(200);
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("X-Accel-Buffering", "no");
    res.flushHeaders();

    for await (const chunk of stream) {
      if (abort.signal.aborted) break;
      const text = chunk.text;
      if (text) res.write(text);
    }
    res.end();
  } catch (err) {
    if (abort.signal.aborted) return; // client went away; nothing to send
    console.error("[vision-chat]", err?.message || err);
    if (!res.headersSent) res.status(502).json({ error: "Gemini request failed" });
    else res.end();
  }
});

async function attachFrontend() {
  if (isProd) {
    const dist = path.join(__dirname, "dist");
    if (!fs.existsSync(path.join(dist, "index.html"))) {
      console.error("dist/ is missing. Run `npm run build` before `npm start`.");
      process.exit(1);
    }
    app.use(express.static(dist));
    app.get(/^(?!\/api\/).*/, (_req, res) => res.sendFile(path.join(dist, "index.html")));
    return null;
  }
  const { createServer: createViteServer } = await import("vite");
  return createViteServer;
}

function lanUrls(proto) {
  return Object.values(os.networkInterfaces())
    .flat()
    .filter((i) => i && i.family === "IPv4" && !i.internal)
    .map((i) => `${proto}://${i.address}:${PORT}`);
}

async function main() {
  const useHttps = Boolean(process.env.SSL_KEY_FILE && process.env.SSL_CERT_FILE);
  const server = useHttps
    ? https.createServer(
        { key: fs.readFileSync(process.env.SSL_KEY_FILE), cert: fs.readFileSync(process.env.SSL_CERT_FILE) },
        app,
      )
    : http.createServer(app);

  const createViteServer = await attachFrontend();
  if (createViteServer) {
    const vite = await createViteServer({
      root: __dirname,
      server: { middlewareMode: true, ws: { server } },
      appType: "spa",
    });
    app.use(vite.middlewares);
  }

  server.listen(PORT, "0.0.0.0", () => {
    const proto = useHttps ? "https" : "http";
    console.log(`BOT-DEE Vision (${isProd ? "prod" : "dev"}) on ${proto}://localhost:${PORT}`);
    for (const url of lanUrls(proto)) console.log(`  LAN: ${url}`);
    if (!useHttps) console.log("  Phones need HTTPS for the camera: use ngrok or set SSL_KEY_FILE/SSL_CERT_FILE (see README).");
    if (!ai) console.warn("  GEMINI_API_KEY is not set.");
    if (!process.env.ANAM_API_KEY) console.warn("  ANAM_API_KEY is not set.");
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}

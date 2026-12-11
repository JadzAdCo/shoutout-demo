import { createClient, AnamEvent } from "@anam-ai/js-sdk";

const GREETING = "Hi, I'm BOT-DEE. Point your camera at something and ask me about it.";
const MAX_FRAME_WIDTH = 640;
const JPEG_QUALITY = 0.7;

const els = {
  avatar: document.getElementById("avatar-video"),
  placeholder: document.getElementById("avatar-placeholder"),
  camera: document.getElementById("camera-preview"),
  status: document.getElementById("status"),
  caption: document.getElementById("caption"),
  start: document.getElementById("start-btn"),
  flip: document.getElementById("flip-btn"),
  stop: document.getElementById("stop-btn"),
};

let anamClient = null;
let cameraStream = null;
let facingMode = "environment";
let lastProcessedUserId = null;
// The reply in flight: { abort: AbortController, talkStream: TalkMessageStream | null }
let currentTurn = null;
const frameCanvas = document.createElement("canvas");

function setStatus(text) {
  els.status.textContent = text;
}

function setCaption(text) {
  els.caption.textContent = text;
}

// ---------- Camera ----------

async function startCamera(mode) {
  stopCamera();
  cameraStream = await navigator.mediaDevices.getUserMedia({
    video: { facingMode: { ideal: mode }, width: { ideal: 1280 }, height: { ideal: 720 } },
    audio: false, // Anam opens the microphone itself
  });
  facingMode = mode;
  els.camera.srcObject = cameraStream;
  els.camera.hidden = false;
  els.camera.classList.toggle("mirrored", mode === "user");
  await els.camera.play().catch(() => {});
}

function stopCamera() {
  cameraStream?.getTracks().forEach((t) => t.stop());
  cameraStream = null;
  els.camera.srcObject = null;
}

async function flipCamera() {
  els.flip.disabled = true;
  try {
    await startCamera(facingMode === "environment" ? "user" : "environment");
  } catch (err) {
    console.error(err);
    setStatus("Could not switch camera");
    await startCamera(facingMode).catch(() => {});
  } finally {
    els.flip.disabled = !cameraStream;
  }
}

/** Current camera frame as raw base64 JPEG (no data: prefix), or null if no frame yet. */
function captureFrameBase64() {
  const video = els.camera;
  if (!cameraStream || !video.videoWidth || !video.videoHeight) return null;
  const scale = Math.min(1, MAX_FRAME_WIDTH / video.videoWidth);
  frameCanvas.width = Math.round(video.videoWidth * scale);
  frameCanvas.height = Math.round(video.videoHeight * scale);
  // Draw unmirrored so text in the frame stays readable for Gemini.
  frameCanvas.getContext("2d").drawImage(video, 0, 0, frameCanvas.width, frameCanvas.height);
  return frameCanvas.toDataURL("image/jpeg", JPEG_QUALITY).replace(/^data:image\/jpeg;base64,/, "");
}

// ---------- Gemini reply -> Anam voice ----------

function cancelCurrentTurn() {
  if (!currentTurn) return;
  currentTurn.abort.abort();
  currentTurn = null;
}

async function handleUserTurn(messages) {
  cancelCurrentTurn(); // the user spoke again; drop any older reply
  const turn = { abort: new AbortController(), talkStream: null };
  currentTurn = turn;

  const imageBase64 = captureFrameBase64(); // grab the frame right as the user stops talking
  const history = messages.map(({ role, content }) => ({ role, content }));
  const userText = history[history.length - 1]?.content || "";
  setCaption(`You: ${userText}`);
  setStatus(imageBase64 ? "Looking…" : "Thinking (no camera frame)…");

  let spoken = "";
  try {
    const res = await fetch("/api/vision-chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages: history, imageBase64 }),
      signal: turn.abort.signal,
    });
    if (!res.ok || !res.body) throw new Error(`vision-chat ${res.status}`);

    turn.talkStream = anamClient.createTalkMessageStream();
    setStatus("Speaking");
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!turn.talkStream.isActive()) break; // interrupted
      const chunk = decoder.decode(value, { stream: true });
      if (!chunk) continue;
      spoken += chunk;
      setCaption(`BOT-DEE: ${spoken}`);
      await turn.talkStream.streamMessageChunk(chunk, false);
    }
    const tail = decoder.decode();
    if (tail && turn.talkStream.isActive()) await turn.talkStream.streamMessageChunk(tail, false);
    if (turn.talkStream.isActive()) await turn.talkStream.endMessage();
  } catch (err) {
    if (turn.abort.signal.aborted) return; // interrupted or superseded: stay quiet
    console.error("[vision-chat]", err);
    if (!spoken) await speak("Sorry, I couldn't work that out. Could you try again?");
    else if (turn.talkStream?.isActive()) await turn.talkStream.endMessage().catch(() => {});
  } finally {
    if (currentTurn === turn) {
      currentTurn = null;
      setStatus("Listening");
    }
  }
}

async function speak(text) {
  try {
    const stream = anamClient?.createTalkMessageStream();
    if (stream) await stream.streamMessageChunk(text, true);
  } catch (err) {
    console.error("[speak]", err);
  }
}

// ---------- Session ----------

async function startSession() {
  els.start.disabled = true;
  setStatus("Opening camera…");
  try {
    try {
      await startCamera("environment");
    } catch (err) {
      console.warn("Back camera unavailable, trying front", err);
      await startCamera("user");
    }
    els.flip.disabled = false;
    els.stop.disabled = false;

    setStatus("Connecting avatar…");
    const tokenRes = await fetch("/api/session-token", { method: "POST" });
    const tokenBody = await tokenRes.json().catch(() => ({}));
    if (!tokenRes.ok || !tokenBody.sessionToken) {
      throw new Error(tokenBody.error || `session-token ${tokenRes.status}`);
    }

    anamClient = createClient(tokenBody.sessionToken);
    lastProcessedUserId = null;

    anamClient.addListener(AnamEvent.SESSION_READY, () => {
      setStatus("Listening");
      speak(GREETING);
    });
    anamClient.addListener(AnamEvent.VIDEO_PLAY_STARTED, () => {
      els.placeholder.hidden = true;
    });
    anamClient.addListener(AnamEvent.MESSAGE_HISTORY_UPDATED, (messages) => {
      const last = messages[messages.length - 1];
      if (!last || last.role !== "user" || last.id === lastProcessedUserId) return;
      lastProcessedUserId = last.id;
      handleUserTurn(messages);
    });
    anamClient.addListener(AnamEvent.TALK_STREAM_INTERRUPTED, (correlationId) => {
      const stream = currentTurn?.talkStream;
      // Only cancel the reply that was interrupted (not, say, a reply still loading
      // while the greeting gets interrupted).
      if (stream && stream.getCorrelationId() === correlationId) {
        cancelCurrentTurn();
        setStatus("Listening");
      }
    });
    anamClient.addListener(AnamEvent.MIC_PERMISSION_DENIED, () => {
      setStatus("Microphone blocked. Allow it in browser settings.");
    });
    anamClient.addListener(AnamEvent.CONNECTION_CLOSED, () => {
      if (!anamClient) return; // closed by stopSession()
      anamClient = null;
      resetUi("Session ended");
    });

    await anamClient.streamToVideoElement("avatar-video");
  } catch (err) {
    console.error(err);
    await stopSession(`Could not start: ${err.message || err}`);
  }
}

async function stopSession(message = "Stopped") {
  cancelCurrentTurn();
  const client = anamClient;
  anamClient = null;
  if (client) await client.stopStreaming().catch(() => {});
  resetUi(message);
}

function resetUi(message) {
  cancelCurrentTurn();
  stopCamera();
  els.camera.hidden = true;
  els.placeholder.hidden = false;
  els.avatar.srcObject = null;
  els.start.disabled = false;
  els.flip.disabled = true;
  els.stop.disabled = true;
  setCaption("");
  setStatus(message);
}

els.start.addEventListener("click", startSession);
els.flip.addEventListener("click", flipCamera);
els.stop.addEventListener("click", () => stopSession());

if (!window.isSecureContext) {
  setStatus("Open this page over HTTPS (or localhost) so the camera and mic work.");
}

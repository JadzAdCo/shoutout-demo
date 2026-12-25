# ADR 0027 — FLOQR Studio backgrounds and Ask BOT DEE use Gemini; both on by default

- **Status:** Proposed (s3.5.054). Follows s3.5.053 (FLOQR AI on, v2 callables).
- **Date:** 20 Dec 2026
- **Owner:** Don Banyong

## Context
FLOQR Studio's "Design Background with AI" showed a placeholder gradient, and the Ask BOT DEE assistant only did keyword search. `aiGenerateTemplateBackground` answered "notConfigured" and `aiSearch` answered with no results. The owner asked for both to be linked to Gemini (the AI Studio key, already stored as the `GEMINI_API_KEY` Firebase secret) and turned on (owner rule, 20 Dec 2026: features ship on).

## Decision
1. **Studio backgrounds.** `aiGenerateTemplateBackground` sends the patron's prompt, wrapped in fixed rules (no text, logos, real people, nudity, weapons, drugs or gore; calm centre for overlaid text), to the Gemini image model (`gemini-3.1-flash-image`, override `FLOQR_GEMINI_IMAGE_MODEL`). The image is saved to `template-backgrounds/{uid}/{variantId}/ai/` and shown in the locked preview. Only the background changes; the template layout stays locked. Cap: 20 generated backgrounds per user per UTC day, counted from `geminiApiAccessLogs`.
2. **Ask BOT DEE.** The assistant sends the question and up to 60 public candidates (keyword matches first, then other public venues, events and public template variants; private items never) to `aiSearch`. Gemini (`gemini-3.6-flash`) writes a one or two sentence answer and may only pick ids from that list. On any error, or an empty answer, the old local search is used.
3. **Flags.** `FLOQR_AI_STUDIO_ENABLED` and `FLOQR_AI_ASSISTANT_ENABLED` are on.

## Data governance
- **Sent to Gemini:** the Studio prompt; the assistant question and public venue / event / template data. No name, contact details or profile fields are added. Same processor row as before ("Google Gemini (API key)"), not EU-limited; the planned Vertex AI EU move before public launch (ADR 0001 D6) applies.
- **Stored:** no prompts or questions server-side. The assistant no longer writes a chat log (it used to write `aiAssistantMessages` / `aiAssistantSessions` with no retention period). Gemini calls are audited in `geminiApiAccessLogs` (30-day TTL, existing). Generated images live under the existing `template-backgrounds/` Storage path.
- **Changed in s3.5.089 (ADR 0036):** the Ask BOT DEE panel now runs on the chat engine, so its questions are saved in the BOT DEE conversation like chat messages.
- **Waits on the owner / follow-up:** `template-backgrounds/{uid}/` is not yet part of DSAR export and erasure (true before this change for uploaded backgrounds too), and images designed but never saved are not swept.

# ADR 0026 — BOT DEE Outfits: the face changes with the hour, the season and how the patron talks

- **Status:** Accepted (s3.5.045). Stage 1 (admin mapping, picker, patron callable) shipped in s3.5.043. Stage 2 (the live outfit change inside a voice session) is built in s3.5.045 with the owner's OK of Dec 19 2026 to edit the review-locked voice and face files.
- **Date:** 17 Dec 2026
- **Owner:** Don Banyong
- **Diagram:** Lucidchart, to be added with the stage 2 release.

## Context
BOT DEE's face is an Anam avatar (`botDeeFaceSettings/default.avatarId`). The owner wants eight looks: Default, African, Christmas, Professional, Business, Chic, Streetwear and Pajamas. BOT DEE wears one by the patron's hour (Pajamas at midnight), by the season (Christmas), and by how the patron talks: a Nigerian or Pidgin accent gets the African Outfit; Gen Z / Gen Alpha street English gets Streetwear, hat included. When it changes mid-chat BOT DEE excuses himself, changes and comes back.

## Decision
1. **Each outfit is another Anam avatar.** Master Admin → Features Mgmt → BOT DEE → Outfits maps outfit → Anam avatar id. The page lists the Anam avatars with their pictures (Anam `GET /v1/avatars`, fetched by Functions with the Anam key) so the owner sees which face goes with which outfit. An outfit with no avatar, or switched off, is skipped; the Default outfit falls back to the current face avatar, so nothing changes until an avatar is mapped.
2. **Rules** (pure code, `functions/botdee-outfits-core.js`): night (default 22:00 to 05:00 on the patron's clock) → Pajamas; Christmas window (default 1 to 26 Dec) → Christmas; then cues in the patron's recent words: Pidgin markers and the approved Pidgin lexicon → African; the existing slang detector (`botdee-style-core`) at "some slang" → Streetwear; deal talk → Business; work or career talk → Professional; fashion or going-out talk → Chic. Cues beat the clock. A change needs two BOT DEE turns since the last one and a cue outfit lingers eight turns after the cue fades, so the face never flickers.
3. **Patron callable `chooseBotDeeOutfit`** (botDee access) returns the outfit key, whether it changed and the owner's change line. Avatar ids never reach the browser; to switch, the client asks for a new session token with an outfit key and the server maps the key to the avatar.
4. **Stage 2 (needs owner OK, review lock):** `startBotDeeCloneVoice` accepts the patron's local hour and date plus an outfit key and builds the token with that outfit's avatar; `botdee-clone-voice.js` calls `chooseBotDeeOutfit` after each turn, speaks the change line, reconnects with the new outfit (the reconnect path already exists) and shows the portrait during the swap. Each swap opens a new Anam session, so it uses Anam minutes (ADR 0016); the change rules above keep swaps rare.

## Data governance (GDPR and others)
- **Stored:** only `botDeeOutfits/default`: outfit → avatar id, windows, change lines, who saved it. Classified internal, no personal data, Functions-only (rules deny clients), no TTL needed (configuration, not patron data). No new retention group.
- **Not stored, not logged:** the patron's words, local hour and date are read in memory for one decision. The words are already sent to BOT DEE for the same turn. Save is audited with the admin's email and reason, never patron text.
- **Inference:** an outfit choice from a patron's accent or slang is a style choice about BOT DEE, not a profile of the patron. It is never stored, never used for ads or access, and not derived from voice audio, face or camera: only from text already in the chat. No special-category data is inferred. Pidgin/Naija wording is not treated as ethnicity or nationality.
- **EU/UK:** no new processor and no new data leaves the region. The Anam session itself is unchanged (ADR 0011). Record of Processing A20.
- **DSAR / erasure:** nothing per patron to export or erase.
- **Likeness:** each outfit avatar is the owner's own likeness, made by him in Anam Lab; no third person's likeness is used.

## Consequences and open items
- The owner makes the avatars in Anam Lab (Default exists; seven more) and maps them in the tab. Until then BOT DEE looks as today.
- Stage 2 edits review-locked files (`botdee-face-functions.js`, `botdee-face-core.js`, `botdee-clone-voice.js`), with the owner's go-ahead (Dec 19 2026). If the new outfit's avatar cannot connect, the browser returns to the outfit that worked. Room chats never swap. An outfit lookup failure at session start leaves the default face.
- Each outfit swap restarts the Anam session; watch the minutes on the Cloud Usage page.

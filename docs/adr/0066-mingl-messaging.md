# ADR 0066: Mingl messaging, phase 1

Status: proposed (s3.7.012). Owner request, Dec 30 and 31 2026. Test site only until the owner says otherwise.

## Context
The owner wants one place to message in FLOQR, with translation, BOT DEE and an easy way to connect with someone met at a club. Phase 1 covers text. Calls, groups and spoken translation come later.

## Decision
- **Ringl Codes.** Every patron has a free number code such as `482*915#307`. It never expires, and its owner can replace it at any time. A chosen code such as `ringl/Ms./Alina` is a second one; each `/` is a space in speech. Capitals, dots and spaces don't matter. Chosen codes use one alphabet and exclude FLOQR's own names. `ringl/BOT/DEE` belongs to BOT DEE. Chosen codes are open only while the feature is in test, because they will need a subscription.
- **Direct Ringl.** Someone with a code sends a request with a short message. Nothing opens until the receiver accepts. Accepting makes them a Mingl match. A decline isn't told to the sender. A blocked, closed or unknown code all give the same answer, and tries are limited.
- **Translation is off until both people agree** (owner, Dec 31 2026; it replaces the earlier plan for automatic translation). FLOQR offers it when the two people read different languages. Google Gemini then gets only messages sent after both agreed. Either person can turn it off for the chat.
- **BOT DEE is off until both people agree**, in the same way. It reads only messages sent after that, and answers when someone writes to it.
- Each yes is stored on the chat room as `{yes, sinceMs}`, written only by `setMinglHelper`. Both people see every change as a system message.
- **Country.** Neither helper runs when either person lives in the EU, the EEA, the UK or Switzerland, or hasn't given a country, until Gemini's EU address is in use (`euAiReady`).
- **Reports.** A patron can report one message. Staff see that message and the note in Master Admin → Features → Mingl Reports, not the rest of the chat. Each visit and decision goes to the audit log. Reporting works even when the feature is off.
- **Emoji skin tone.** One setting, `languageSettings.emojiSkinTone`, used wherever FLOQR writes an emoji. It is never used for matching or ads.
- **18+ only**, through the existing age gate.

## Data
| Record | Kept |
|---|---|
| `ringlCodes`, `ringlSettings`, `ringlSaved` | Until changed, removed, or the account is deleted |
| `ringlRequests` | 30 days, or when answered |
| `minglReports` | 1 year while open, 180 days after a decision, 90 days after the sender's account is deleted |
| `minglThrottle` | 1 hour to 1 day |

All six are Functions-only. Translations are never stored on the server; they live in the open tab. No IP addresses. My Privacy export and account deletion cover the chats and every record above.

## Known limits
- FLOQR can read chat messages on the server, so no screen calls these chats private. Keys held by patrons are a separate decision and will build on this one.
- Messages have no expiry yet. "30 days, 1 year or Forever" is a later phase.
- The QR code opens with the phone's own camera. There is no scanner inside FLOQR.
- Old translations disappear from the screen when translation is turned off.

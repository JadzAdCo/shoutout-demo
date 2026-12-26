# ADR 0033: BOT DEE tells the founder story once per chat or day

Status: proposed (owner request, Dec 24 2026)
Diagram: Lucidchart, added with the release (see PR #389)

## Context
When a patron asks about FLOQR's founder, BOT DEE shares highlights and then offers the longer story. Today he repeats it every time it is asked, in the same chat or on the same day. The owner wants it told only once per chat or day, and the "already told" fact kept in a Firebase key/value dataset.

## Decision
- One Firestore document per patron: `botDeeFounderTold/{uid}`. The key is the uid; the values are `highlightsAtMs`, `moreAtMs` and `expireAt`.
- A telling counts for 24 hours. That covers "once in a chat" and "once in a day" with one rule, because a chat never outlives the day window.
- Local routes: asked again, BOT DEE answers one short line and does not repeat the highlights or the bio. "Who are you" still answers in one sentence, without the offer to tell the story. The longer story ("yes, tell me more") is told once as well.
- The model path (free-form questions) gets an extra instruction once the story has been told, so it does not repeat it either. It is not marked from that path, only from the local routes.
- Override (s3.6.009): the patron can overrule the gate by asking politely or asking again, for example "please tell me about your founder", "tell me about your founder again", "tell me more again", "one more time". A bare "again" or "please" works right after BOT DEE said he had already told them. The short "already told" line says how to ask. English phrases only for now.
- The model path drops the "already told" instruction on the "tell me more" turn and when the patron overrules (it would have blocked the longer story).
- Voice and text share the same path, so the rule holds in both.
- A failed read counts as "not told yet" (the patron may hear it twice); a failed write is logged and never blocks the answer.

## Data governance
- Purpose: do not repeat a story. Minimal data: uid key and two timestamps. No message text, no IP, no email or phone, no AI call.
- Retention: `expireAt` = 24 hours after the last telling, with a Firestore TTL policy on the `botDeeFounderTold` group (listed on Master Admin → Legal & Retention → Data Retention).
- Residency: US Firestore today, like the rest of BOT DEE state; a two-timestamp record can move to EU Firestore with the patron's other data before public launch.
- Updated in this change: data classification (both copies), `firestore.rules` (Functions-only), `docs/RECORD-OF-PROCESSING.md` (A22 and the TTL list), `docs/wiki/Data-Retention-Setup.md`, `privacy.html` and 11 languages, My Privacy export and erasure (`botdee-privacy.js`), tests.

## Consequences
- A patron who asks twice in a day gets a short "already told you" instead of the story. After 24 hours it can be told again.
- The same patron on two devices shares the record (it follows the account).
- Possible later step: a Master Admin switch for the window length. Not part of this change.

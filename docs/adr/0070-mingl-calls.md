# ADR 0070: Mingl calls for two

Status: proposed (s3.7.018). Owner approval Dec 31 2026 to build on the test site only. Going live needs an independent security review and the owner's yes.

## Context
Two people who matched on Mingl should be able to call each other with sound or video, as privately as they write to each other (ADR 0067).

## Decision
- **Only between two matches, in a private chat.** The server checks the match, the open chat, blocks, age and country each time.
- **The two phones make the key.** It comes from the chat's MLS group (the RFC 9420 exporter) and the call's random number. The number is made by the caller's phone. FLOQR and the call server never get the key. If the group changes during a call, both phones move to the newest key.
- **LiveKit carries the sound and picture.** The test site uses LiveKit's own service. Our own server on Azure comes before the public. The browser locks each frame before it leaves (AES-128-GCM, LiveKit's `livekit-client` 2.26.3). A browser that can't do this can't call, and a track that arrives unlocked ends the call.
- **LiveKit gets no names.** Each call gets a random room and two random seats, with a pass that opens only that room for five minutes.
- **One call per person.** The first phone to answer gets it. Phones say every minute that they are there; a line is free again after two and a half minutes of silence. A call lasts two hours at most.
- **An UnMingl or a block ends the call** at the next check, within about a minute.
- **A decline looks like no answer** to the caller.
- **Nothing is recorded.** The chat keeps one line: the kind of call and its length.

## Data
`minglCalls` and `minglCallLines`, listed with their retention in `docs/RECORD-OF-PROCESSING.md` A40. No IP addresses at FLOQR.

## Known limits
- It rings only while the person has Mingl Chat open. There is no ring on a locked phone from a web page; the missed call shows in the Inbox.
- FLOQR knows who called whom, when and for how long. LiveKit sees IP addresses and traffic sizes.
- The key belongs to the chat's group, so every device of the two people can derive it.
- FLOQR serves the page that does the locking, as in ADR 0067.
- The other person can film or record their own screen.
- Not in Europe or the UAE yet.
- Later: captions with translation, BOT DEE in a call, calls by Ringl Code, groups up to 8.

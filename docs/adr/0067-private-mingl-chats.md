# ADR 0067: Private Mingl chats

Status: proposed (s3.7.013). Owner approval Dec 31 2026 to build on the test site only. Going live needs an independent security review and the owner's yes.

## Context
The owner wants Mingl chats as private as WhatsApp. FLOQR's servers could read every message (ADR 0066, known limits).

## Decision
- **The patrons' phones hold the keys.** Messages are locked on the sender's phone and opened on the receiver's. FLOQR stores locked bytes and public keys.
- **Messaging Layer Security (RFC 9420)**, through the open-source library `ts-mls` 2.0.1, with the browser's own cryptography (X25519, Ed25519, AES-128-GCM). FLOQR writes no cipher of its own. The library has had no formal audit that we know of.
- **One group per chat, and every device is a member.** The server only puts group changes in order. Phones check who is in the group and refuse a device for anyone outside the chat.
- **When a chat turns private.** It happens when a chat is opened or written in and both people have a device that can read it. Until then it is an ordinary chat and isn't marked Private. It never turns back. The database rules then refuse readable messages, picture addresses, emoji effects and list previews. A line in the chat shows where private messages begin; earlier ones stay as they were.
- **New phone.** It joins by itself. Everyone in the chat sees a notice. Messages it can't open are sent again by the sender's phone, only if they were never opened.
- **Backup.** Optional. A locked copy of each message is kept on the server. A passkey, or a printed 160-bit recovery key, opens it. FLOQR can't replace either one.
- **Translation and BOT DEE** stay off until both agree (ADR 0066). The phone then sends the opened words for that one job, and only for messages sent after both agreed. FLOQR stores no readable copy. BOT DEE's answer is locked and sent by the phone of the person who asked.
- **Reports.** The reporter's phone sends the words. Staff see a note that FLOQR can't check them. Who sent the message and when still come from the stored message.
- **Grammar check** isn't used in private chats, because it would send the words to Google Gemini.

## Data
Nine Functions-only collections, listed with their retention in `docs/RECORD-OF-PROCESSING.md` A37. No IP addresses.

## Known limits
- FLOQR still sees who writes to whom, when, the size of a message, and how many devices each person has.
- FLOQR serves the page that does the locking. Someone who controls FLOQR's website could serve a changed page. A phone app would narrow this; WhatsApp in a browser has the same limit.
- FLOQR hands out the public keys. Safety numbers let two people check them; most people won't.
- Clearing the browser's data removes that device's keys. Safari may do so by itself after seven days without a visit, unless FLOQR is on the Home Screen. The backup covers this, so the page offers it.
- A person's own copy of a message, a screenshot or a report isn't prevented.
- Reports of private pictures carry the words only.
- Forwarding a private message into an ordinary chat makes that copy readable there, as in any chat.
- Two people only. Groups and calls come later on the same basis.

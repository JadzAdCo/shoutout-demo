# ADR 0046: Clear the BOT DEE chat with "Clr"

Status: accepted (owner, 27 Dec 2026, s3.6.027)

## Context
The owner wants a BOT DEE command that works like `clear` in a terminal: save the current chat, then start a new one in the same session, after a yes or no. The "New chat" button only emptied the screen; the server keeps one running conversation and only its newest 24 messages.

## Decision
- **Command:** `Clr`, `Clear`, `Cls` in every language, plus each of the 11 languages' own word (`botdee-clear.js`). Whole message only, any capitals, typed or spoken. Words that mean "delete" or "cancel" are left out.
- **Confirm:** BOT DEE asks; Yes / No buttons, typed or spoken answers work. Any other message drops the question and is answered as usual. The command and the answer are handled in the browser: not stored, not sent to the AI.
- **Save and start fresh:** `clearBotDeeChat` does both in one transaction, so a chat is never cleared unless it was saved. It copies the current messages to `botDeeThreads/{uid}/savedChats/{conversationId}`, mints a new conversation, moves `retrievalFromSeq` past the old messages (BOT DEE no longer reads them) and drops unfinished orders. Approved facts and settings stay. A table hold is its own record and runs out by itself.
- **New chat button** (owner, 27 Dec 2026): the same save-and-start-fresh, without the question.
- **Reading a saved chat:** `openBotDeeSavedChat`, from the Chats list. It can be renamed like any chat. The current chat stays the one BOT DEE continues.
- **Group chats:** refused until the patron leaves the room, because the room belongs to everyone in it.

## GDPR
- New personal data: a copy of up to 24 messages per cleared chat. Newest 10 chats, 90 days (`expireAt`, TTL group `savedChats`); an expired chat is hidden at once.
- Owner-read, Functions-write (`firestore.rules`). Included in both exports, "Delete saved history" and account deletion. Never sent to Gemini.
- Same region as the rest of the chat; moves to the EU with it for EU patrons.

## Limits
Messages older than the newest 24 are already gone from the server before Clr runs, so they cannot be saved.

## Diagram
Lucidchart: https://lucid.app/lucidchart/f0d8ccf2-3b9c-4efe-bcc7-485e50de1b2c/edit

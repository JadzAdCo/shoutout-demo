# ADR 0046: Clear the BOT DEE chat with "Clr"

Status: accepted (owner, 27 Dec 2026, s3.6.027; storage corrected in s3.6.028)

## Context
The owner wants a BOT DEE command that works like `clear` in a terminal: save the current chat, then start a new one in the same session, after a yes or no. The "New chat" button only emptied the screen, and the server kept only the newest 24 messages of everything.

**Clearing is not deleting.** A cleared chat goes into the chat history that already exists and follows its retention. s3.6.027 added a 90-day end date and a 10-chat limit without asking the owner; both were wrong and are removed.

## Decision
- **Command:** `Clr`, `Clear`, `Cls` in every language, plus each of the 11 languages' own word (`botdee-clear.js`). Whole message only, any capitals, typed or spoken. Words that mean "delete" or "cancel" are left out.
- **Confirm:** BOT DEE asks; Yes / No buttons, typed or spoken answers work. Any other message drops the question and is answered as usual. The command and the answer are handled in the browser: not stored, not sent to the AI.
- **New chat button:** the same save-and-start-fresh, without the question.
- **Whole chat kept:** messages are no longer trimmed at 24. All stay in `botDeeThreads/{uid}/events`.
- **Save and start fresh:** `clearBotDeeChat`, one transaction. It writes one `savedChats` entry (label, first and last message number), starts a new conversation and moves `retrievalFromSeq` past the old messages, so BOT DEE no longer reads them. No message is copied, moved or deleted. Unfinished orders start over. Approved facts and settings stay.
- **What loads at session start** (owner, 28 Dec 2026): the last 5 days of the current chat, at most 2,000 words, and the names of chats saved in the last 5 days. Older text and names are not sent to the browser until the patron taps **Load more** (above the chat, or at the end of the Chats list). Each tap brings another 5 days or 2,000 words, whichever comes first, whole messages only; the 5 days are counted back from the next older message, so a tap after a quiet spell still shows something. What BOT DEE himself reads (the newest 12 messages) is unchanged.
- **Reading a saved chat:** `openBotDeeSavedChat`, from the Chats list, its newest 5 days or 2,000 words first, then **Load more**. It can be renamed like any chat. The current chat stays the one BOT DEE continues.
- **Group chats:** refused until the patron leaves the room, because the room belongs to everyone in it.
- **Chats cleared under s3.6.027** hold their own copy of up to 24 messages. They stay readable; the deploy removes their end date.

- **No "save this chat" box** (owner, 28 Dec 2026): chats are saved automatically, so the opt-in checkbox in My BOT DEE is gone. Saving that form no longer deletes anything about chats.

## GDPR
- Retention: no end date; until the patron deletes the history ("Delete saved history") or the account. The privacy page says so in 11 languages. Counsel confirms.
- Owner-read, Functions-write (`firestore.rules`). Included in full in both exports, "Delete saved history" and account deletion. Cleared chats are never sent to Gemini again.
- Same region as the rest of the chat; moves to the EU with it for EU patrons.

## Limits
Messages trimmed before s3.6.028 are gone and cannot be brought back.

## Diagram
Lucidchart: https://lucid.app/lucidchart/01e6252c-d751-4340-aff9-e79c977a0008/edit

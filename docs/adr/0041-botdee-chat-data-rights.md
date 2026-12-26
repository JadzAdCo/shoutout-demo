# ADR 0041: Export and delete cover the whole BOT DEE chat

Status: accepted (s3.6.007, owner, Dec 25 2026)

## Context
The BOT DEE export left out the recent messages, "Delete saved history" removed only the opt-in archive, and My Privacy export and account deletion skipped the chat.

## Decision
One module, `functions/botdee-chat-privacy.js`, reads and deletes `botDeeThreads/{uid}`, its subcollections and the patron's `botDeeExecutions` receipts.

- **Export my BOT DEE data** and **Download My Data**: all of it (up to 3000 rows per collection).
- **Delete saved history**: messages, unfinished orders, summaries, archive, web answers, events and receipts. Approved facts, research items and settings stay.
- **Request Data Delete**: everything, including the thread.

## GDPR
Access and portability (Art. 15, 20) and erasure (Art. 17). No new data is collected and retention periods do not change.

## Diagram
Lucidchart: https://lucid.app/lucidchart/34233b98-07d1-4446-9458-31019c667294/edit

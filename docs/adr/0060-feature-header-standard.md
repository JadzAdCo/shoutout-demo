# ADR 0060: One header standard for feature screens

Status: accepted (owner decision, Dec 30 2026, issue 12). Release s3.6.076.

## Decision
Feature screens share one 56 px bar (`floqr-feature-header.js` and `.css`): Back on the left, the feature icon and screen
name centred on one line, at most one action on the right. No big centred logo, no Beta pill on the icon, and the action is
never repeated elsewhere on the screen. The page's own `#floqrGlobalBack` is moved into the bar, so its handlers keep working.

Applied to: Mingl Chat, RydR, BartR (commerce.html), Guest List, ShoutOut, FloqCAST, Si-nema.
Already on the standard and left alone: Translate (`.tr-toprow`) and VIP reserV (`.vip-title-row`).

Actions that point at a screen that exists today: Mingl Chat "Chat" (the chat list on the page), BartR "My BartR"
(patron portal BartR tab), ShoutOut "My ShoutOuts" (patron portal ShoutOuts tab), Si-nema "My tickets" (patron portal Passes tab).
RydR, Guest List and FloqCAST have no existing screen to point at, so their right slot stays empty until the owner chooses one.

## Data and GDPR
Layout only. No data is read, stored or sent, so the data classification, record of processing, DSAR and `privacy.html` do not change.

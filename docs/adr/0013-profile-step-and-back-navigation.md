# ADR 0013 — One "profile finished" rule, a required/optional sign-up profile, and Back that never bounces

- **Status:** Accepted (s3.4.069)
- **Date:** 14 Dec 2026
- **Owner:** Don Banyong
- **Diagram:** Lucidchart, [Profile step and Back navigation (ADR 0013)](https://lucid.app/lucidchart/b543463e-bc78-44d8-b433-3c7848078ac7/edit). The Mermaid source under "Flow" is the same diagram.
- **Related:** `docs/RECORD-OF-PROCESSING.md` A13 · ADR 0001 (Translate) · `floqr-profile-status.js`

## Context

On 13 and 14 Dec 2026 the owner reported that leaving Translate with Back put him on "Create your profile" with his
saved handle already filled in, that Back there "does not work well or invokes something else", and that an old
FloqR welcome page with the old logo flashes first.

Causes found in the code:

1. **Two rules for "profile finished".** Search (`patron-app.js`) treated a saved handle as a finished profile.
   The protected-page guard (`profile-access-guard.js`, on Profile & Settings, Mingl chat, Services, Club Admin and
   others) and Club Profile accepted only `profileCompleted === true`. A patron whose saved profile has a handle but
   no flag (older profiles, edits from Profile & Settings, merged accounts) was sent from Profile & Settings to
   `./?profileRequired=create-profile&returnTo=…`, where Search showed "Create your profile" again.
2. **Back on that page used `history.back()`.** The page before it is the protected page that sent the patron
   there, so Back went to it and it sent the patron straight back.
3. **Save skipped completed profiles** and went on without writing, so edits on that page were lost.
4. **The flash:** for a signed-in patron, Search first paints the Welcome card (only its buttons were hidden) and
   the packaged `images/floqr-color.png` (the old mark) until Site chrome swaps in the current logo.

## Decisions

### D1. One rule, one file
`floqr-profile-status.js` exports `isComplete(profile)`: true when `profileCompleted` is set (true, 1, "1", "true")
or a handle is saved; false for merged accounts. Search, the guard and Club Profile all use it. The guard keeps its
old check only as a fallback if the file fails to load.

### D2. Create your profile has a required section and an optional section
- **Required to create your account:** First name, Last name, Mingl name (with a fixed "@" in front), Email
  (filled from the sign-in account and locked when it has one) and Cell phone (with country for the dial code).
- Since s3.6.045 also **Country of residence**, suggested and then confirmed with a tick (ADR 0054). `isComplete` ignores it, so existing members are asked once on the page they are on and never sent back here.
- One **Save** button, under a note that the required section is enough for the account and that the optional
  details help friends and BOT DEE get to know the patron (fill them before saving or later in Profile & Settings).
- **Optional:** display name, taxi pickup address, age range, gender, height, music, nightlife, food, drinks,
  Instagram, X and the two consent boxes. No second Save (owner UI rule: one command per action per screen).
- Save checks the required fields (`missingRequired`) and always writes; blank fields never overwrite saved values.

### D3. Back on Create your profile never goes back into a bounce
It clears `profileRequired` / `returnTo` from the address and goes to Search when the profile is finished, else to
Welcome (where the patron can sign out). It no longer calls `history.back()`.

### D4. No flash on Search
While a returning patron's session restores, the whole Welcome card is hidden. Images still pointing at
`floqr-color.png` stay hidden until `floqr-chrome-scheme.js` swaps the logo (3-second failsafe).

### D5. Translate: reopen rooms
- A SMARTnotification or reload opens `translate.html?room=…`. The start page stays hidden until the room opens; if
  it can't (ended, expired, or the patron is no longer a member) the page says so instead of silently showing the
  start page.
- The start page lists up to 5 open Phone to phone / Meeting room conversations the patron is a member of, each
  with **Resume**. Access is the existing membership rule on `translateRooms` (readable only by members); no extra
  share token is needed or stored.
- Room chat bubbles copy BOT DEE's bubble shape (square corner, 4 px cyan bar and wedge on the speaker's side).

## Site navigation manners (recommendation, not all built here)

1. **Back returns to where the patron came from**, inside FLOQR, and never to a page that will redirect them again.
2. **Redirects use `location.replace`**, so they leave no history entry Back can land on (the guard already does).
3. **One Back per screen.** The browser's own Back and the page's Back must agree; prefer `history.back()` when the
   previous entry is a FLOQR page that is not a sign-in or guard redirect, else a fixed home (Search).
4. **Deep links open the thing itself** (room, venue, invite), with a clear message when it is gone.
5. **No flash of a screen the patron will not use** (welcome, start page) while sign-in restores.

## Data governance

- No new data type and no new field. First name, last name, email and phone are already stored on `users/{uid}`
  (written by Profile & Settings since earlier releases). They are now asked for at sign-up.
- A patron who signed in by phone OTP may type an email; it is stored in the existing `email` field.
- Purpose, retention, DSAR export and erasure are unchanged: the account record is kept while the account exists
  and deleted on account deletion (receipts handled per ADR 0002).
- The Translate resume list reads only rooms the patron can already read; nothing new is stored.

## Flow

```mermaid
flowchart TD
  A[Protected page, e.g. Profile & Settings] -->|guard: isComplete?| B{Profile finished?}
  B -- yes --> C[Page opens]
  B -- no --> D["Search: Create your profile (location.replace)"]
  D --> E[Required section: first, last, @Mingl name, email, cell phone]
  E -->|Save: all required filled| F[Write users/uid, profileCompleted true]
  F --> G[Return to the protected page or Search]
  D -->|Back| H{Finished?}
  H -- yes --> I[Search]
  H -- no --> J[Welcome]
  K[Translate SMARTnotification] --> L["translate.html?room=id"]
  L --> M{Room open and patron a member?}
  M -- yes --> N[Room]
  M -- no --> O[Start page with a clear message and Resume list]
```

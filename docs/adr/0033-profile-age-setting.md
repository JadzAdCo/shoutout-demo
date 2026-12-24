# ADR 0033: My Profile age setting

Status: proposed (owner request, Dec 24 2026)
Diagram: https://lucid.app/lucidchart/26429bd9-42d7-461b-9a69-5118e58219e5/view

## Context
The age check that gates Translate, BOT DEE portraits and My Likeness (ADR for s3.4.026 and s3.4.083) asks the date of birth in a pop-up the first time a patron opens one of those features. My Profile had only an optional "Age range" list for ad targeting, which the check never reads. A patron blocked by the pop-up (a typo, or an age that fails the country minimum) had nowhere to see what was recorded, and Master Admin has no field for it either.

## Decision
- My Profile gets a compact "Your age" block (`floqr-profile-age.js`, rendered into `#profileAgeBox`). It calls the same two callables as the gate: `getAgeBand` and `setAgeBand`. No new storage and no second copy of the age.
- No age on record: a date-of-birth box and Save. The date goes to `setAgeBand`, which keeps only `ageBand`, `ageYears` (capped at 25) and the stamp, never the date.
- Age on record: read-only "Age on record: N" ("25 or older" at the cap). While the 15-minute correction window is open the box stays, with the deadline. After that it shows the locked note ("Contact FLOQR support to change it"). A patron whose age fails their country's minimum sees that line too.
- `getAgeBand` now also returns the patron's own `ageYears` (lower bound, capped at 25) and `changeUntilMs`. It is only ever answered for the signed-in patron.
- The ad "Age range" list stays, relabelled "Age range for ads (optional)", so two different settings are not both called age.
- This does not unlock anyone: the lock rule is unchanged. A Master Admin "reset age" action is a separate decision.

## Data governance
- Purpose and data: unchanged, the age check (Record of Processing A2). Showing a patron their own stored age is part of the right of access; nothing new is stored, shared or sent to an AI.
- Retention, export and erasure: unchanged (life of the account; in the profile export; cleared on erasure).
- No new processor, no region change.
- Updated in this change: this ADR, tests. Data classification, `privacy.html` and DSAR code are unchanged because no new field or purpose is added.

## Consequences
- Patrons can see why Translate asked or blocked them, and fix a typo within 15 minutes from My Profile too.
- Support still cannot clear a locked age from any screen (open item for the owner).

# ADR 0033: Age confirmation and My Profile year of birth

Status: proposed (owner request, Dec 24 2026)
Diagram: https://lucid.app/lucidchart/26429bd9-42d7-461b-9a69-5118e58219e5/view

## Context
The age check that gates Translate, BOT DEE portraits and My Likeness asked for a full date of birth in a pop-up. A patron who typed it wrong or failed the country minimum was locked out with no way to see what was recorded, and My Profile had no age setting (only an optional "Age range" list for ads). The owner decided (Dec 24 2026): for now a simple confirmation that the patron is of age is enough, as on many US sites; a year of birth is optional in My Profile; a full date of birth is never mandatory.

## Decision
- **Gate:** the pop-up now asks one thing: a checkbox "I confirm that I am N or older" (N = the country's app minimum from Master Admin → Legal & Retention → Age Rules, never below 18), with "Continue", or "I am under N". It calls `setAgeBand({certify: true|false})`.
- **Stored once as a key on the patron's own record** `users/{uid}`: `ageBand: "18+"` (new band: confirmed of age, age in years unknown) plus `ageBandSetAtMs`. A country minimum above 18 stores that age as `ageYears` instead. Once present the gate lets the patron through and never asks again. "Under N" stores `ageBand: "under18"`.
- **No retry after "under N":** a later confirmation is refused (`age_locked`), as is any change of answer. Only FLOQR support can change it (no reset screen exists yet).
- **My Profile → Your age:** shows "Age on record: N or older" (a lower bound, capped at 25) and an optional **year of birth** box (`setAgeBand({birthYear})`). A year only ever raises what is on record. Because a year alone leaves a one-year doubt, the low side is kept: a boundary year (for example 18 years ago) is left to the confirmation, and a year that is clearly under the minimum records "under age" and locks.
- The 21+ items (bookings, passes, 21+ ads) need an age on record, so they open once the patron adds a year of birth. Door ID checks remain the real proof.
- `setAgeBand({birthDate})` still works for older pages. `getAgeBand` returns the patron's own `ageYears`.
- The ad "Age range" list stays, relabelled "Age range for ads (optional)".

## Data governance
- Less data than before: the date of birth is no longer asked at the gate; a year of birth is optional and is converted to a lower-bound age on the server, so neither the date nor the year is stored.
- Purpose, retention, export and erasure are unchanged (Record of Processing A2): life of the account, in the profile export, cleared on erasure. No new field name, no new processor, no region change.
- Updated in this change: this ADR, Record of Processing A2, tests. Data classification, `privacy.html` and DSAR code are unchanged because no new field or purpose is added.

## Consequences
- A self-confirmation is weaker than a date of birth. Counsel should confirm it is enough for the Gemini API's 18+ terms, countries with a higher minimum, and children's privacy rules (COPPA, GDPR Art. 8, UK Children's Code). Owner follow-up.
- A patron who says "under N" or a young year is blocked until support changes it. A Master Admin reset action is a separate decision.

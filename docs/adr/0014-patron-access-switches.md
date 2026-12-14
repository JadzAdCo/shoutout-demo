# ADR 0014 — Patron Access: one switch per feature, off for patrons except Super Admin and granted beta testers

- **Status:** Accepted (s3.4.071)
- **Date:** 14 Dec 2026
- **Owner:** Don Banyong
- **Diagram:** Lucidchart, [Patron Access switches (ADR 0014)](https://lucid.app/lucidchart/9d68bb70-5da0-48a5-8e7f-1a2609992876/edit). The Mermaid source under "Flow" is the same diagram.
- **Supersedes:** PR #202 (s3.4.000, Cursor, 8 Dec 2026), closed unmerged: 7-file conflict with main and an open
  high-severity Bugbot finding.
- **Related:** `docs/FEATURE-WIRING.md` → Patron Access switches · ADR 0013

## Context

Master Admin had two ways to switch features off. **Release Control** (Features Mgmt) sets each of the 18 catalog
features to live, test or off, and off applies to Super Admin too. **Global patron feature gates** (Entity
Management) turned a feature off for everyone except Super Admin, but covered only 5 features (BartR, RydR, Mingl,
BOT DEE, ShoutOut), and test features ignored it. On 14 Dec 2026 the owner asked to rewire it as "the switch":
off for everyone except Super Admin, for every feature.

#202 had tried this, but its form could draw from all-on defaults before the saved settings loaded; one Save would
then write every gate on and re-enable disabled features. Main had a milder form of the same risk (a failed read
quietly fell back to all-on).

## Decisions

1. **One switch per catalog feature.** `PATRON_GATE_KEYS` = the Features Mgmt catalog (18 today). A missing key means
   on, so a new feature starts on. Legacy keys (`floqAi`, `supRstar`, `traditionalTheme`) still read; the canonical
   key wins.
2. **Off means off for every patron except Super Admin and beta testers granted that feature**, live and test
   features alike (owner, 14 Dec 2026: "don't block beta testers"). A grant for one feature doesn't open another. The website hides tiles, profile links and tabs; the server refuses the feature's calls
   in `assertFeatureAccess` (all feature callables) and `assertPatronFeature`, with a 30-second cache.
3. **The panel moves to Master Admin → Features Mgmt → Patron Access** (SOS2FA), and leaves Entity Management, so
   the command appears once (owner UI rule).
4. **No save from defaults.** The switches are drawn only after the saved settings load; while loading or after a
   failed read there are no switches, Save stays off and the error shows. The server refuses a save that does not
   name every switch as true/false, or whose `loadedUpdatedAtMs` is not the current version (two admins can't
   overwrite each other unseen); on that refusal the panel reloads the current switches.

## Data governance

- `platformSettings/patronFeatureGates` holds the switches plus `updatedAtMs` and the staff member who saved
  (unchanged fields). No patron data.
- Every save writes the existing Entity Management audit row (`set_patron_feature_gates`, retained per the audit
  policy). Denied feature calls write the existing `feature.access_denied` audit row, now with `patronSwitch`.
- No change to the record of processing, the privacy notice, DSAR export or erasure.

## Flow

```mermaid
flowchart TD
  A[Master Admin opens Features Mgmt → Patron Access] --> B{Saved switches loaded?}
  B -- no --> C[No switches, Save off, error shown]
  B -- yes --> D[One switch per feature]
  D -->|Save with every switch + loaded version| E{Server: complete and current?}
  E -- no --> F[Refused; panel reloads current switches]
  E -- yes --> G[platformSettings/patronFeatureGates + audit row]
  G --> H[Patron opens Search or a feature]
  H --> I{Super Admin?}
  I -- yes --> J[Release Control decides]
  I -- no --> M{Beta tester granted this feature?}
  M -- yes --> J
  M -- no --> K{Switch on?}
  K -- no --> L[Hidden on the site; server refuses]
  K -- yes --> J
```

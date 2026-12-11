# Notes for Claude working in this repo

## After every merge or deploy: check for publishing / deployment problems (owner rule, Dec 9 2026)

Do not report a release as done until both checks below are clean.

1. **GitHub Actions logs (direct).** For the merge commit on `main`, list the runs and read the failed steps:
   - `gh api "repos/jadzadco/shoutout-demo/actions/runs?head_sha=<sha>"` → expect **Functions CI and Deploy**, **Publish GitHub Pages**, **Sync main into test** = success.
   - On failure: `gh api repos/jadzadco/shoutout-demo/actions/runs/<id>/jobs`, then `…/actions/jobs/<job>/logs` and read the `##[error]` lines.
   - In the deploy job, confirm `Successful create/update operation` for the functions the change touched. An `Error: The specified filters do not match any existing functions` from the **Delete retired …** step is harmless when the function is already gone.
2. **The owner's Gmail (Gmail connector).** Search the last 2 days for bug-fix and deploy mail and read anything new:
   `newer_than:2d (from:notifications@github.com OR from:firebase OR from:google.com OR from:stripe.com OR from:cursor) (failed OR failure OR error OR bugbot OR deploy)`
   - GitHub "Run failed: …" mail for the release commit, Cursor Bugbot review findings on our PRs, Firebase / Google Cloud alerts, Stripe failure notices.
   - Fix what belongs to the release; report the rest to the owner in one line each.

Known fixes:
- **Publish GitHub Pages: "Fetching artifact metadata failed"** is a GitHub-side hiccup. Do **not** "re-run failed jobs" (that leaves two `github-pages` artifacts and fails again). Dispatch a fresh run: `gh api -X POST repos/jadzadco/shoutout-demo/actions/workflows/428696470/dispatches -f ref=main`.
- **Cursor Bugbot findings** arrive as PR review comments: `gh api repos/jadzadco/shoutout-demo/pulls/<n>/comments`. Fix, add a regression test, reply on the thread with the fixing commit.

## Data storage: GDPR and governance first (owner rule, Dec 11 2026)

Every storage decision must account for GDPR and other data-governance and compliance rules. Full checklist: `.cursor/rules/data-governance-retention.mdc`. In short:
- Stated purpose, minimal data, and a retention period enforced by `expireAt` plus a Firestore TTL policy.
- EU patron data stays able to live and be processed in the EU. AI calls on it use an EU endpoint (Vertex AI) before public launch.
- In the same PR, update: the data classification, `docs/RECORD-OF-PROCESSING.md`, `privacy.html` (11 languages), DSAR export and erasure (with tests), the feature's ADR in `docs/adr/`.
- In the release report, say what is in place and what waits on the owner. Never just "compliant".

## Release basics
- Versioning: `.cursor/rules/package-versioning.mdc` (PATCH 001–100, then the minor rolls; next number from `origin/main`).
- Deploy tags go in the squash-merge title: `[firebase-deploy]` plus the subset tags (`[firebase-deploy-botdee]`, `[firebase-deploy-features]`, `[firebase-deploy-smartvisuals]`, …). New callables must be added to the subset lists in `.github/workflows/functions-ci.yml`.
- Merge or deploy only when the owner says so in the conversation.

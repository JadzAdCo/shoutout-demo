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

## Release to both routes until the cutover (owner rule, Dec 30 2026)

Owner's words: "it is safest if we deploy to both Azure Devops and github.io until we start a cutoff task where we make a firm plan and use only one agent to accomplish the cutover".

- **Azure DevOps** (project `floqr`, pipeline "FloqR release") puts a branch on the test site first. Staging comes next once its setup is finished. Its production stage stays off until the cutover.
- **GitHub** (merge to `main`) stays the only route to the live site, https://jadzadco.github.io/shoutout-demo/, and to the live Firebase project. Two routes must never deploy to the live project at once.
- Order for every release: test through Azure DevOps, check it, then merge on GitHub. A release is done when both have the same change. The report names both.
- Don't retire github.io, move `floqr.app`, change live links or turn on the Azure production stage. That is one planned cutover task, done by one agent, after the owner approves the plan.
- Merging and going live still need the owner's yes each time.

## Data storage: GDPR and governance first (owner rule, Dec 11 2026)

Every storage decision must account for GDPR and other data-governance and compliance rules. Full checklist: `.cursor/rules/data-governance-retention.mdc`. In short:
- Stated purpose, minimal data, and a retention period enforced by `expireAt` plus a Firestore TTL policy.
- EU patron data stays able to live and be processed in the EU. AI calls on it use an EU endpoint (Vertex AI) before public launch.
- In the same PR, update: the data classification, `docs/RECORD-OF-PROCESSING.md`, `privacy.html` (11 languages), DSAR export and erasure (with tests), the feature's ADR in `docs/adr/`.
- In the release report, say what is in place and what waits on the owner. Never just "compliant".
- New TTL groups (owner rule, Dec 15 2026): don't ask the owner to "turn on automatic deletion". Master Admin → Legal & Retention → Data Retention shows the live state on its **Automatic deletion** line, and the **Turn on** button only appears when a collection is off. Mention a new group once in the release report, and don't add it to the to-do doc.

## IP addresses (owner decision, Dec 29 2026)

**IP addresses may be stored only in protected security logs, with a time limit.** ShoutOut evidence log: 12 months. Never on `users`, ShoutOuts or other patron and venue records. This replaces the earlier "do not persist client IP", which an AI agent wrote and the owner never set. Reasons and history: `docs/adr/0055-shoutout-evidence-log.md`. Only the owner changes this rule: ask before editing it here or in `.cursor/rules/`.

## Version numbers and merge order (owner rule, Dec 14 2026)

Claim the number on GitHub when you open the PR, not at merge time. Run `node scripts/next-version.js`, put the number first in the PR title (`s3.4.065: ...`), open the PR as a draft, and re-check with `--claim` before review. Merge in order of claimed number, lowest first. Full process: `docs/agents/COORDINATION.md`.

## Working alongside other sessions (owner rule, Dec 11 2026)

Several Claude and Cursor sessions work in this repo at the same time and can't message each other. GitHub PRs are the only shared channel. Use them.

1. **Before editing**, list open PRs and the files they touch: `gh api "repos/jadzadco/shoutout-demo/pulls?state=open&per_page=50"`, then `…/pulls/<n>/files` for each. If one touches files you're about to change, comment on it first: what you're changing, and which PR should go first.
2. **Take the version number from `origin/main` right before you merge**, not when you start. If another PR claimed it in the meantime, rebase and renumber.
3. **Before merging, read the whole PR conversation:**
   - issue comments: `gh api repos/jadzadco/shoutout-demo/issues/<n>/comments`
   - reviews: `…/pulls/<n>/reviews`
   - inline comments: `…/pulls/<n>/comments`
   - the same three for any PR yours replaces

   Reviews from other sessions are often posted as ordinary comments, and Bugbot often can't run (usage limit). Every finding must be fixed, or the owner must decide to ship with it, before you merge. A green CI doesn't mean nobody found anything.
4. **After merging**, comment on every open PR that now conflicts with `main` or depends on what you changed: what changed, what it must adapt, the next version number.
5. **One owner per PR.** Don't push to another session's branch. If you take a PR over, say so in a comment first, then work on a new branch and close the old PR with a pointer.

## BOT DEE administration (owner rule, Dec 13 2026)

All BOT DEE administration lives under **Master Admin → Features → BOT DEE** (subtabs such as Personalization, Pronunciation and Knowledge, in `master-admin.html` section `featuresBotDee`). Put new BOT DEE admin pages there, and always write the full path in docs, PRs and messages to the owner.

## Release basics
- Versioning: `.cursor/rules/package-versioning.mdc` (PATCH 001–100, then the minor rolls; next number from `origin/main`).
- Deploy tags go in the squash-merge title (since s3.4.098 any `[firebase-deploy...]` tag starts the deploy job; before that only the plain `[firebase-deploy]` did, so subset-only merges deployed nothing): `[firebase-deploy]` plus the subset tags (`[firebase-deploy-botdee]`, `[firebase-deploy-features]`, `[firebase-deploy-smartvisuals]`, …). New callables must be added to the subset lists in `.github/workflows/functions-ci.yml`.
- Merge or deploy only when the owner says so in the conversation.

# How sessions coordinate version numbers and merges

Several Claude and Cursor sessions work in this repo at once and cannot talk to each other. GitHub is the only shared channel, so the number is claimed **on GitHub, at the start**, not at merge time. This is the process (owner request, 14 Dec 2026, after four PRs collided on s3.4.062).

## 1. Claim a number when you open the PR
1. Run `node scripts/next-version.js`. It reads `origin/main` and every open PR title and prints the next free `s3.M.PPP`.
2. Open the PR with that number **first in the title**: `s3.4.065: what it does`. The title is the claim. Open the PR as a draft the moment you have the number, before you build.
3. Before you push for review, run `node scripts/next-version.js --claim s3.5.002 --pr <your PR number>` (the full number; `--pr` stops your own title counting as a clash). `FREE` = go on. `TAKEN` = the script prints the next free number; renumber and retitle.
4. A tooling or docs-only PR that changes no version files claims no number and says so in the body.

## 2. One queue, lowest number first
- Merge order is **by claimed number**, lowest first. The PR with the lowest open claim merges next. Nobody merges out of order unless the owner says so in the conversation.
- When your PR merges, comment on every open PR that now conflicts (CLAUDE.md rule) and say which number is next.
- Do not take over a lower number from a PR that is still open. If its session is gone, comment, then follow "One owner per PR" in CLAUDE.md.

## 3. When the merge target moved
- If `origin/main` jumped past your claim (someone merged first), take the next free number from the script, retitle, run the matching `scripts/bump-s3-M-PPP.js` (copy the newest one), and rebase. Do not force-push another session's branch.
- Version stamps (`?v=`, `floqr-nav.js`, README, changelog, `chrome.enKeys` in `i18n-coverage.test.js`) always conflict. Resolve them by taking `origin/main` and **re-running your bump script**, never by hand.

## 4. Ledger for work with no PR yet
If a session plans a release but has no PR, add one row to `docs/agents/VERSION-CLAIMS.md` through a small PR. The script reads it. Remove the row when the PR opens.

## 5. Merge checklist (every session)
1. List open PRs and their files (CLAUDE.md "Working alongside other sessions").
2. Read all comments, reviews and inline comments. Fix or get an owner decision.
3. CI green. Main not ahead of your claim.
4. Squash-merge with deploy tags in the title when functions change.
5. Check the Actions runs and Gmail (CLAUDE.md "After every merge").

# ADR 0068: One beta program

Status: proposed (s3.7.014). Built for review, switched off. The live half needs a live release, and that needs the owner's yes.

## Context
The owner, Dec 31 2026: "There is only 1 beta program", and beta features should only appear as code released through the test pipeline. Until now the live site and the test site each had their own accounts and their own beta list.

## Decision
- **The live site holds the only accounts and the only beta list** (`betaTesters`). Invitations are refused on the beta site.
- **The beta site is the test environment.** It runs what the test pipeline released, on its own database. Beta code never touches live patron data.
- **Signing in.** The beta page makes a secret and sends only its hash to `beta.html` on the live site. The live server checks the person and gives a code that works once, for one minute, and only with that secret. The beta server swaps the code with the live server and signs the person in under the same account ID.
- **What crosses:** account ID and name. No email, phone, age, payment, chat, live sign-in token or admin right.
- **Who gets in:** active beta testers and Master Admins, aged 18 or over, with a country of residence outside the EU, UK, EEA and Switzerland. Those countries wait for the EU project (`EU_READY`).
- **One yes per person.** On the beta site a tester gets every beta feature. The per-feature ticks on the live list apply to the live site.
- **Leaving the list** takes effect on the beta site within 12 hours, when its copy of the row runs out. A daily check then ends the sessions.
- **No shared key or cross-project permission.** The code, the secret behind its hash, the fixed return address and HTTPS do the job, as for Spatial Studio (`docs/FLOQR-OIDC-FLOQMEDIA.md`). So there is nothing to store, rotate or leak.
- **Master Admin stays separate.** A person who comes through the live site is an ordinary patron on the beta site.
- **One home page, two sources** (owner, Dec 31 2026). A live feature's icon opens its page on the live site. A test feature's icon carries the Beta label and opens the same page on the beta site, for example `botdee.html`. That page's scripts come from the beta site too. The live page only links there: it never loads a beta script into itself, because that script would get the person's live session. Master Admin → Features decides which features are live, test or off, and the beta list decides who sees the test ones. The `betaSite` switch turns this on.
- **Stages** (s3.7.015, ADR 0069). Where this record says "test feature", the stage is now called Beta. A separate Test stage is for Master Admins only.
- **Addresses.** The owner's plan is floqr.app for the main branch and beta.floqr.app for the test branch. Until both exist, the code uses the github.io address and the test site's web.app address.

## Data
`betaSiteCodes` (live): hash of the code, account ID; 1 hour, or when used. `betaTesters` on the beta site: a copy, trusted for 12 hours. Beta data is erased 30 days after the last sign-in, through the same erasure as My Privacy. That also covers an account deleted on the live site, which the beta site isn't told about.

## Going live
1. Release the live half with `[firebase-deploy-beta-site]`, `betaSite` still off.
2. Set `SIGN_IN_OPEN` in `floqr-beta-site.js` to true and release the beta site.
3. Turn on `betaSite` in Master Admin → Features → Release Control ("Beta icons open the beta version", one line above the list, live site only) and try it with a Master Admin account, then tell the testers. From then on all beta icons open the beta site, so this also moves the beta features that run from live code today.

## Known limits
- Until the 30 days pass, beta data of a deleted live account remains. The privacy page says so.
- Someone can still sign in to the test site directly. They aren't on the beta list there and see no beta features.
- The beta server needs permission to sign its own sign-in tokens (`iam.serviceAccounts.signBlob` on its own account). WhatsApp sign-in needs the same.
- Anything released to the test site reaches testers at once, so a release needs its checks first.
- When the addresses change: `LIVE` and `BETA` in `floqr-beta-site.js`, `BETA_SITE` in the feature services page script, the address in `floqr-nav.js`, and `BETA_PAGE` in `functions/beta-site-core.js`. Tests keep the beta ones equal. Passkeys on the beta address use that full name, never floqr.app.
- A new beta feature needs one line in the live catalog before its icon can show on the live home page.
- AI agents may not open testers' messages or records on the beta site. They check with made-up accounts.

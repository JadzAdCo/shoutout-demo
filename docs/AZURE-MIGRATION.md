# Moving FLOQR's website to Firebase Hosting, and releases to Azure DevOps

**Decided by the owner, 29 Dec 2026:** FloqR stays on Google, web pages and backend. The pages move from GitHub Pages to **Firebase Hosting**, not to Azure Static Web Apps. Azure DevOps plans and releases the work, Application Insights monitors it, and Terraform manages the cloud resources. The file keeps its old name because other pages link to it.

Why move: GitHub Pages may not host a commercial site, the repository has to become private, and on a free GitHub plan Pages serves only public repositories. **Order matters:** Firebase Hosting, then DNS, then a week of normal use, then Pages off, and only then the private repository. Out of order, the site goes down.

Nothing in part 1 has been run yet. The live site is still GitHub Pages.

**Both routes until the cutover (owner, 30 Dec 2026).** Every FloqR release goes through Azure DevOps and to GitHub Pages (github.io). No one switches either off, or moves the live address, as part of other work. The cutover is its own task, with a firm plan and one agent. Today the Azure DevOps route reaches the test environment; the live site and its functions are released from GitHub. Test comes first, and every merge or go-live still needs the owner's yes.

## What is in the repo

| Piece | File |
|---|---|
| Hosting settings: headers, caching, sites | `firebase.hosting.json`. More addresses can be added to its list; they can share the same files |
| Files that are published (no `functions/`, `scripts/`, `docs/`, notes or project files) | `scripts/stage-hosting-site.js`, about 360 MB |
| Site, stored releases and addresses | `scripts/hosting-site.js`. Keeps the last 5 releases |
| Check after publishing | `scripts/check-hosting-site.js` |
| Start it by hand | Actions → **Firebase Hosting (floqr.app)** |
| Tests | `functions/firebase-hosting.test.js` |

`firebase.json` has no hosting section on purpose, so deploying functions or rules never publishes pages. The entity pages (`firebase.entity.json`) are a separate site.

## Part 1: the website

Each step needs the owner's yes, because each one changes the live Firebase project or the live address. **Steps 6 to 10 belong to the cutover task** and don't start before it.

1. **Create the site.** Run the workflow on `main` with `create`. If the name `floqr-web` is taken, change it in `firebase.hosting.json`.
2. **Publish to the test address.** Run it with `publish`. The pages appear at `https://floqr-web.web.app`, hidden from search engines. Patrons still use GitHub Pages.
3. **Allow the test address** (owner, in the consoles):
   - Firebase → Authentication → Settings → Authorized domains
   - the App Check reCAPTCHA key → allowed domains
   - any Google, Microsoft or Facebook sign-in app that lists website addresses
4. **Let the server accept it.** Add `https://floqr-web.web.app` to `knownOrigins` in `functions/public-origin.js` and deploy the functions that use it. Until then a payment started on the test address returns to GitHub Pages. Do this in code: the release job has no `functions/.env`, so `FLOQR_EXTRA_ORIGINS` and `FLOQR_PUBLIC_ORIGIN` don't reach the live functions from there.
5. **Test there:** every sign-in method, a test payment and its return, VIP passes, Room invites, Translate with the microphone, a venue's embedded calendar and a display board.
6. **Connect the domain.** Run it with `connect-domain`. It prints the DNS records for `floqr.app` and for `www.floqr.app`, which redirects to it.
   - First save a copy of every DNS record at GoDaddy. **Keep the mail records as they are** (MX, SPF, DKIM, DMARC, autodiscover): Microsoft handles email.
   - Add `floqr.app` to the three lists in step 3.
   - Add the records. Allow up to a day for the certificate.
7. **Switch the links.** In one release: make `https://floqr.app` the public address in `functions/public-origin.js`, remove `X-Robots-Tag: noindex` from `floqr-web` in `firebase.hosting.json` (the admin addresses keep it), and have the workflow publish on every push to `main`. From then on emails, passes and payment returns use the new address.
8. **Wait a week,** with GitHub Pages still running. Demo data (`functions/demo-seed-functions.js`, `floqr-temp-qa-showcase.js`, `vip-plans/aurelia.json` and the onboarding scripts) saves full GitHub Pages addresses for images. Move those records before the next step.
9. **Switch GitHub Pages off:** repository → Settings → Pages → Unpublish, and remove `publish-github-pages.yml` and `clear-pages-lock.yml`. Keep the old address in `knownOrigins` for a few weeks, so payments and links already under way still return.
10. **Make the repository private.** Remove personal contact details from the code and history first.

**To undo steps 1 to 7:** put the old DNS records back and revert the step 7 release. GitHub Pages is still running.

**Cost:** 10 GB stored and 10 GB sent a month are free, then $0.026 and $0.15 a GB ([Firebase](https://firebase.google.com/docs/hosting/usage-quotas-pricing)). Five releases are at most about 1.8 GB.

## Admin addresses

**Decided by the owner, 30 Dec 2026:** `admin.floqr.app` and `customer-admin.floqr.app` are wrappers of FloqR's existing admin pages. Sign-in does not change. Test comes first, then staging, then production.

| Address | Site | Opens |
|---|---|---|
| `admin.floqr.app` | `floqr-admin` | `master-admin.html` |
| `customer-admin.floqr.app` | `floqr-customer-admin` | A short start page with links to the Venue Command Center, Services & Service Members, and Promoter Admin |

- Both publish the same files as `floqr.app`. Only the bare address opens a different page. It is a script and not a redirect rule, because signed-out admins are sent to `./?profileRequired=...`, FloqR's own sign-in page, and a redirect rule would loop.
- The addresses don't isolate the admin pages. Server functions and database rules keep checking role and venue.
- Browsers keep sign-in per address, so a person signs in once at each one.
- In the workflow, pick the site with `site`. Then follow steps 1 to 6 for it: the same three lists in step 3, and its addresses in `knownOrigins` in step 4.
- Links that admins copy for patrons and boards (public profile, ShoutOut link, displays, invitations, legal pages) point at the public site, through `FLOQR_PUBLIC_BASE` in the published `firebase-config.js`. It is `https://floqr.app` unless the stage script is run with another `FLOQR_PUBLIC_BASE`, so set it to the test or staging site there. **`floqr.app` must be live before the admin addresses are**, or those links open nothing.

## Part 2: releases, code and monitoring

11. **Azure DevOps.** FloqR's project, boards and release pipeline. One commit goes to **test**, then **staging**, then **production** (owner, 30 Dec 2026), each a separate Firebase project made or connected by Terraform. Test and staging pages use their own project's data, never the live data (`scripts/stage-hosting-site.js --project`). It signs in to Google with a short-lived sign-in in place of the stored `FIREBASE_TOKEN`. The owner approves the step to staging and the step to production.
12. **Rebuild the GitHub jobs still needed:** tests, security-rule tests, the Firebase release with its `[firebase-deploy...]` tags, and maintenance. Turning the GitHub ones off is part of the cutover task, after two clean releases.
13. **Move the code to Azure Repos with its history.** Update what reads GitHub: `scripts/next-version.js`, `CLAUDE.md`, `docs/agents/COORDINATION.md`. Decide first how Claude works on the code, because its cloud sessions reach GitHub only.
14. **Terraform for the Google resources,** starting with a test project. The first run on the live project must show no changes, and any plan that deletes or replaces a database stops.
15. **Monitoring.** Errors and timings go to Application Insights with customer details removed first. The privacy page and `docs/RECORD-OF-PROCESSING.md` are updated before it is switched on.

## Things that do not change
- The OIDC issuer used with FloqMedia (`functions/floqr-oidc-core.js`) stays `https://jadzadco.github.io/shoutout-demo`. It is an identifier, not a link.
- Data residency is set in Firestore and Functions regions. The page files hold no personal data.

## Left over from the Azure website plan
`infra/azure/static-web-app.bicep`, `azure-static-web-apps.yml` and `staticwebapp.config.json` never published anything. Remove them, with their tests, after step 9.

## Trigger (s3.5.038)
`azure-static-web-apps.yml` runs only by hand, and nothing starts it. It stays unused until it is removed.

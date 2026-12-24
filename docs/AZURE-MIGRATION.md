# Moving the FLOQR frontend from GitHub Pages to Azure (s3.4.026)

Why: GitHub Pages may not host a commercial site, the repository has to become private, and on a free GitHub plan Pages only serves public repositories. Order matters: **Azure first, then DNS, then switch Pages off, and only then make the repo private**, or the site goes down.

Scope of this move: the website (HTML, JS, CSS, images). Firebase (Auth, Firestore, Functions, Storage) stays where it is for now. EU/US regional data is a separate step (see the Dec 14 follow-up).

## What is already in the repo

| Piece | File |
|---|---|
| Staging (public files only — no `functions/`, `scripts/`, `.github/`, `.cursor/`, `docs/`, notes, Firebase project files) | `scripts/stage-azure-site.js` (≈355 MB; Standard plan limit 500 MB per environment) |
| Site config (security headers, MIME types, caching, 404) | `staticwebapp.config.json` |
| Deploy on every push: `main` → production, `test` → environment `test` with its own stable URL | `.github/workflows/azure-static-web-apps.yml` (skips the upload until the token secret exists) |
| Azure resource | `infra/azure/static-web-app.bicep` |
| One site address for the server (Stripe returns, passes, invites, scheduling, Stripe Connect) | `functions/public-origin.js` — reads `FLOQR_PUBLIC_ORIGIN` and `FLOQR_EXTRA_ORIGINS`; default stays GitHub Pages |
| Tests | `functions/azure-frontend.test.js` |

## Steps

0. **Decision records first.** Every architecture and software decision (ADR) is a Markdown file under `docs/adr/` in a **private** GitHub repo, changed only by pull request. Do not put ADRs in this repo while it is public. During the Azure move, create the Jadz Azure DevOps project, mirror that repo into Azure Repos, and publish `docs/adr/` as the project's code wiki (Project → Wiki → Publish code as wiki). Azure DevOps only publishes a code wiki from Azure Repos, so the mirror comes first. See ADR-12 in the Jadz Holdings Azure design record.

1. **Create the Static Web App** (Standard plan). Portal: Create resource → Static Web App → plan Standard, region East US 2, deployment source **Other**. Or:
   `az group create -n rg-floqr-web -l eastus2` then
   `az deployment group create -g rg-floqr-web -f infra/azure/static-web-app.bicep -p name=floqr-web`
2. **Add the deploy token to GitHub.** Azure portal → the Static Web App → *Manage deployment token* → copy. GitHub → repo → Settings → Secrets and variables → Actions → New secret `AZURE_STATIC_WEB_APPS_API_TOKEN`.
3. **First deploy.** Run the *Azure Static Web Apps* workflow on `main` (Actions → Run workflow) and push anything to `test`. You get:
   - production: `https://<name>.azurestaticapps.net`
   - test: `https://<name>-test.<region>.azurestaticapps.net`
4. **Let Firebase and partners accept the new addresses** (add each host above, and later the custom domain):
   - Firebase console → Authentication → Settings → **Authorized domains**.
   - App Check / reCAPTCHA key → allowed domains.
   - Google Cloud → APIs & Services → Credentials → the OAuth web client → authorized JavaScript origins and redirect URIs (Google sign-in), and the Microsoft / Facebook app settings if those sign-ins are on.
   - Stripe dashboard: nothing to change for Checkout (return URLs come from the server), but update the Stripe Connect business URL when the domain is final.
5. **Tell the server about the new addresses** — add to `functions/.env` (not a secret), then a full Functions deploy:
   ```
   FLOQR_EXTRA_ORIGINS=https://<name>.azurestaticapps.net,https://<name>-test.<region>.azurestaticapps.net
   ```
   Test checkout, VIP pass links, Room invites and Translate on the Azure host. Pages keeps working the whole time.
6. **Custom domain + cutover.** The site address is the bare domain `https://floqr.app` (owner, Dec 24 2026). Add `floqr.app` under *Custom domains* with its TXT code (free certificate), then point it at the Static Web App with an ALIAS (or ANAME / flattened CNAME) record at `@`. Add `www.floqr.app` too, with a CNAME, and choose *Set default* on `floqr.app` so www redirects to it. Then set
   ```
   FLOQR_PUBLIC_ORIGIN=https://floqr.app
   FLOQR_EXTRA_ORIGINS=https://<name>.azurestaticapps.net,https://<name>-test.<region>.azurestaticapps.net
   ```
   and deploy Functions. From now on emails, passes, invites and payment returns use the new domain. Add the domain to the Firebase authorized domains (step 4).
7. **Switch GitHub Pages off.** Repo → Settings → Pages → unpublish; delete or disable `.github/workflows/publish-github-pages.yml`. Keep the old address in `knownOrigins` (it is built in) for a few weeks so old links and in-flight payments still return.
8. **Make the repository private.** Before doing so: remove real personal contact details from code and history, and turn on secret scanning.

## Things that do not change
- The OIDC issuer used with FloqMedia (`functions/floqr-oidc-core.js`) stays `https://jadzadco.github.io/shoutout-demo`: it is an identifier, not a link. Changing it needs a coordinated change on the FloqMedia side.

## Saved records that still point at Pages
Demo data (`functions/demo-seed-functions.js`, `floqr-temp-qa-showcase.js`, `vip-plans/aurelia.json`, the onboarding scripts) stores full Pages addresses for images and profile links. Re-seed or migrate those records before Pages is switched off (step 7), or the images disappear.

## Later (EU/US data)
The Standard plan serves static files from Azure's global edge; the page files hold no personal data. Patron data residency is handled in Firestore/Functions regions and the Azure Blob likeness vault, not here.


## Trigger (s3.5.038)
`.github/workflows/azure-static-web-apps.yml` runs **only by hand** (Actions → Azure Static Web Apps → Run workflow). Before s3.5.038 it ran on every push to `main` and `test`: it staged the site, loaded the `Azure/static-web-apps-deploy@v1` action and skipped the upload because `AZURE_STATIC_WEB_APPS_API_TOKEN` was not set, so nothing reached Azure. At the cutover (step 6), put `push: branches: [main, test]` back under `on:` in the same PR that sets the token.

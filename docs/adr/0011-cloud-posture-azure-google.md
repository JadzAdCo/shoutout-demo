# ADR 0011: Cloud posture: Google (Firebase, Gemini) and Microsoft Azure

- **Status:** Accepted as a record of the current posture (14 Dec 2026). Changes to it need their own ADR.
- **Amended (owner, 29 Dec 2026):** FloqR's web pages move to Firebase Hosting, not Azure Static Web Apps. Azure is used for planning, releases, code and monitoring. Steps: `docs/AZURE-MIGRATION.md`. Not live yet.
- **Why now:** the owner asked for one document that shows FLOQR's Azure and Google posture and technologies, so launch requirements (UK/EU, US/Canada, other regions) can be compared against it. Until now the facts were spread over `docs/AZURE-MIGRATION.md`, `docs/RECORD-OF-PROCESSING.md`, ADR 0001 (D6) and ADR 0003.

## Current posture

| Layer | Technology | Where | Personal data | Status |
|---|---|---|---|---|
| Website (pages, scripts, images) | GitHub Pages from the public repo `JadzAdCo/shoutout-demo` | GitHub (US) | None in the files | Live; to be retired |
| Website (target) | Firebase Hosting; headers and caching in `firebase.hosting.json` | Google, global edge | None in the files | Set up in code; not published |
| Releases and planning (target) | Azure DevOps, with Terraform | Azure | Commit names and emails | Decided 29 Dec 2026; not in use |
| Monitoring (target) | Azure Application Insights | Azure | Customer details removed before anything is sent | Decided 29 Dec 2026; not built |
| Sign-in | Firebase Authentication (Google, Microsoft, Facebook, SAML, email); OTP by SMS (Twilio) and WhatsApp (Meta) | Google (global service, US) | Email, phone, provider ids | Live; plan: random id only in Firebase, contact details in a regional record |
| Database | Cloud Firestore; `expireAt` + TTL policies on (owner, 13 Dec 2026) | Google `us-central1` | Yes | Live; EU patron data to an EU region before public launch |
| Server code | Cloud Functions for Firebase (Node 22) | Google `us-central1` | Yes | Live |
| File storage | Cloud Storage for Firebase | Google, US | Yes (ShoutOut media) | Live |
| AI | Google Gemini API (API key) for BOT DEE, Translate, discovery | Google, not region-locked | Yes (audio, text, photos, transient) | Live; Vertex AI with an EU endpoint for EU patrons before launch (ADR 0001 D6) |
| Avatar and voice | Anam (BOT DEE avatar, cloned voice) | Vendor (US; EU on enterprise plans) | Owner's likeness; patron audio in session | Live; DPA and location to confirm |
| Payments | Stripe Checkout, Connect | Stripe (US/EU) | Payment references, no card digits | Live |
| Email | SendGrid | US | Email, message metadata (no body in the log) | Live |
| Likeness vault (planned) | Azure Blob Storage, EU + US regions, customer-managed keys | Azure | Voice samples, selfies | Planned (Dec 14 meeting) |
| App protection | Firebase App Check, Firestore security rules with tests | Google | — | Live |

## Diagram

Lucidchart: linked from `docs/adr/README.md`. Mermaid source:

```mermaid
flowchart LR
  P[Patron browser] -->|pages| GH[GitHub Pages - today]
  P -->|pages| FH[Firebase Hosting - target]
  P -->|sign-in| FA[Firebase Auth]
  P -->|realtime data| FS[(Firestore us-central1)]
  P -->|callables| CF[Cloud Functions us-central1]
  CF --> FS
  CF --> ST[(Cloud Storage)]
  CF -->|AI today| GM[Gemini API]
  CF -.->|EU patrons before launch| VX[Vertex AI EU endpoint]
  CF --> SP[Stripe]
  CF --> SG[SendGrid]
  CF --> TW[Twilio / WhatsApp OTP]
  P --> AN[Anam avatar + voice]
  CF -.->|planned| AB[(Azure Blob likeness vault EU + US)]
```

## Decisions recorded

1. **Google stays the application platform for launch.** Firebase and Firestore run the live app; the real-time voice path (mic → Gemini → voice → ear) stays on one cloud for latency.
2. **Firebase Hosting serves the website; Azure runs the work around it** (owner, 29 Dec 2026, replacing Azure Static Web Apps): planning, releases, code and monitoring, and later the likeness vault. Page files carry no personal data, so the global edge is acceptable. Order: Firebase Hosting, then DNS, then switch Pages off, then make the repo private.
3. **Data residency is set in Google, not Azure.** EU patron data moves to an EU Firestore region and EU AI processing (Vertex AI) before public launch; US data stays in the US.
4. **Every vendor that touches personal data is listed** in the record of processing and the public Subprocessor List (legal register).

## Gaps against launch requirements

| Gap | Needed for | Owner |
|---|---|---|
| Vertex AI EU endpoint; EU Firestore region | GDPR, UK GDPR | Claude, scheduled with the EU migration |
| Firebase Hosting cutover, Pages off, repo private | Commercial hosting; protect source | Owner (DNS), then Claude |
| Anam DPA and data location | GDPR Art. 28; BIPA | Owner |
| Canada data: Montreal region or a transfer assessment | Quebec Law 25 | Owner + counsel |
| Biometric consent recorded server-side | BIPA, Quebec, GDPR Art. 9 | Claude + owner |

## Data governance

This ADR records existing processing; it adds no data item, field, retention period or processor.

# Record of processing activities (GDPR Art. 30)

Started 11 Dec 2026 (s3.4.032) under the owner's data-governance rule (`.cursor/rules/data-governance-retention.mdc`). Every feature that stores personal data adds an entry here in the same PR. This is an engineering record, not legal advice; counsel should review it before launch.

## Controller (owner to complete)

| Field | Value |
|---|---|
| Controller legal entity | _Owner to confirm (FLOQR / FloqMedia / Jadz Holdings entity)_ |
| Address | _Owner to confirm_ |
| Privacy contact | _Owner to confirm (published at `https://www.floqr.com/privacy.html` at cutover)_ |
| DPO / EU representative (Art. 27) | _Owner to decide whether required_ |

## Processors

| Processor | Used for | Location today | Plan |
|---|---|---|---|
| Google Firebase / Google Cloud (Auth, Firestore, Functions, Storage) | Whole platform | `us-central1` | EU patron data to EU region (`gdpr-data-residency.mdc`) |
| Google Gemini (API key) | Translate, BOT DEE, discovery | Not limited to the EU | Vertex AI EU endpoint for EU patrons before public launch (ADR 0001 D6) |
| Twilio / Meta WhatsApp | OTP sign-in | US | — |
| SendGrid | System email | US | — |
| Stripe | Payments | US/EU | — |

_The rest of the platform's activities (ShoutOut, Mingl, scheduling, payments, BOT DEE) still need entries: one row group per feature, same columns as below._

## Activities

### A1. Translate (beta) — real-time interpretation between patrons
- **Purpose:** let patrons who don't share a language talk (shared earbuds, phone to phone, meeting rooms).
- **Legal basis:** performance of the service the patron requests (Art. 6(1)(b)). _Counsel to confirm._
- **People:** signed-in patrons aged 18+ who use Translate, and people they invite (Mingl friends).
- **Data:** voice clips (processed in memory, **never stored**); first name; language heard; transcripts and translations (text); room membership and join time; hand/mute flags; per-uid call counter; invite (inviter first name, join link).
- **Not collected:** audio recordings, IP address, email, phone, birth date.
- **Recipients:** other members of the same room (only what is said after they joined); Google (Firebase, Gemini) as processors.
- **Transfers:** to the US today (beta only, testers). EU processing via Vertex AI EU and EU Firestore before public launch.
- **Retention:** 24 hours (rooms, turns, codes, invites), 2 hours (counter), enforced by Firestore TTL on `expireAt`.
- **Security:** Functions-only writes; member-only reads; feature gate; 18+ gate; rate limit. See ADR 0001 D4.
- **Rights:** export and erasure through My Privacy (`privacy-dsar-functions.js` → `translate-privacy.js`).
- **DPIA:** advisable before public launch (voice processing at scale). _Owner + counsel._
- **ADR:** `docs/adr/0001-translate.md`.

### A2. Age check (age gate)
- **Purpose:** keep features restricted to adults (BOT DEE, Translate; 21+ venue features later) away from under-18s.
- **Legal basis:** legal obligation / provider terms (Gemini API is 18+) and legitimate interest in protecting minors. _Counsel to confirm._
- **Data:** age band only (`under18`, `18-20`, `21+`) and when it was set. The birth date is used in memory to compute the band and is never stored.
- **Retention:** life of the account; removed on account deletion.
- **Rights:** included in export (profile); cleared on erasure.

## TTL policies (owner switches these on)

CI doesn't deploy Firestore indexes or TTL policies, because a full index deploy can delete live indexes. Run these once in **Google Cloud Shell** (console.cloud.google.com, top-right terminal icon), project `shoutoutdemo-5b402`. They take effect within about a day and only delete documents that have an `expireAt` timestamp.

```bash
gcloud config set project shoutoutdemo-5b402
for g in translateRooms turns translateRoomCodes translateThrottle inboxNotifications; do
  gcloud firestore fields ttls update expireAt --collection-group="$g" --enable-ttl --async
done
gcloud firestore fields ttls list
```

| Collection group | Why it's safe |
|---|---|
| `translateRooms`, `translateRoomCodes`, `translateThrottle` | Translate-only collections |
| `turns` | BOT DEE rooms also have a `turns` subcollection, but none of those documents carry `expireAt`, so only Translate turns are deleted |
| `inboxNotifications` | Only Translate invites carry `expireAt`; every other inbox row has no such field and is untouched |

Status: **not yet on** (11 Dec 2026). Translate stays Off + Test until it is.

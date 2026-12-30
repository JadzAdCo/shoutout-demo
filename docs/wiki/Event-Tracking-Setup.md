# Event tracking setup (Twilio Segment)

Tracking ships switched off. These steps turn it on. Design: `docs/adr/0054-event-tracking.md`.

## 1. Get a write key
1. In Segment, open **Connections → Sources → Add source** and choose **HTTP API**.
2. Name it `FloqR analytics` and copy its **write key**.

Do not add a destination that receives personal data without a review first.

## 2. Save the key
In Google Cloud Shell:

```bash
gcloud config set project shoutoutdemo-5b402
read -rs KEY && printf '%s' "$KEY" | gcloud secrets versions add SEGMENT_WRITE_KEY --data-file=- && unset KEY
```

Paste the key at the empty prompt and press Enter. It is never shown. Then redeploy with `[firebase-deploy-tracking]`, because functions read a new key only after a deploy.

## 3. Switch it on
Firebase console → Firestore → collection `trackingSettings`, document `global`: set the field `on` (boolean) to `true`.
To stop one event, add its name to an array field `blockedEvents`. To stop everything, set `on` to `false`; it takes up to a minute.

## 4. Check
1. Open Search in a private window. The question appears. Choose **No thanks**: nothing shows in Segment → **Debugger**.
2. Open another private window and choose **I'm 18 or over, allow**: one `Page Viewed` shows, with no name, email or address.
3. Sign in as a member who confirmed the United States: pages are counted without a question. Untick **Analytics consent** in My Privacy: counting stops.
4. Refused events and removed fields are in the function logs (search `tracking:`). The logs name the field, never its value.

## 5. Ad links
A link to floqr.app keeps the ad's own code (`gclid`, `gbraid`, `wbraid`, `fbclid`, `msclkid`, `ttclid`). Links from freeshoutouts.app must pass that part of the address on.

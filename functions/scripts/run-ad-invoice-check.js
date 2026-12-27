/* Runs syncAdInvoices once after an ads deploy and prints its result line (ADR 0043), so the deploy log shows whether
   Stripe reports paid renewals ("instant": on | switched-on | no-endpoint | failed: ...). Uses the deploy's own token.
   Reads no customer data: the line holds counts only. */
"use strict";

const PROJECT = "shoutoutdemo-5b402";
const JOB = "firebase-schedule-syncAdInvoices-us-central1";

async function main() {
  const apiv2 = require("firebase-tools/lib/apiv2");
  apiv2.setRefreshToken(process.env.FIREBASE_TOKEN);
  const headers = {Authorization: `Bearer ${await apiv2.getAccessToken()}`, "Content-Type": "application/json", "x-goog-user-project": PROJECT};
  const post = async (url, body) => {
    const response = await fetch(url, {method: "POST", headers, body: JSON.stringify(body)});
    const answer = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(`${new URL(url).host} ${response.status} ${answer.error?.status || ""}`);
    return answer;
  };
  const since = new Date().toISOString();
  await post(`https://cloudscheduler.googleapis.com/v1/projects/${PROJECT}/locations/us-central1/jobs/${JOB}:run`, {});
  for (let attempt = 0; attempt < 12; attempt += 1) {
    await new Promise(resolve => setTimeout(resolve, 10000));
    const {entries = []} = await post("https://logging.googleapis.com/v2/entries:list", {
      resourceNames: [`projects/${PROJECT}`], pageSize: 20,
      filter: `resource.type="cloud_run_revision" resource.labels.service_name="syncadinvoices" timestamp>="${since}"`
    });
    const lines = entries.map(row => row.textPayload || row.jsonPayload?.message || "");
    const result = lines.find(line => line.startsWith("syncAdInvoices")) || lines.find(line => /error|exception/i.test(line));
    if (result) { console.log(`Invoice check: ${result.split("\n")[0].slice(0, 300)}`); return; }
  }
  throw new Error("the check was started, but no result line appeared in 2 minutes");
}

main().catch(error => {
  console.log(`::warning::Invoice check: ${String(error?.message || error).replace(/ya29\.[\w-]+/g, "[token]")}`);
});

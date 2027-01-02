# ADR 0069: Two access flags, and asking a patron before anyone sees their details

Status: proposed (s3.7.015; step 2 in s3.7.016). Built for review, switched off (`dataAccess`, stage Test). Not live.

## Context
The owner, Dec 31 2026: data gets a flag that keeps AI agents and staff out, as a firm rule with controls. Two flags, one for AI and one for staff. Staff includes Master Admin: "Seeing a user's data will require direct consent from user including during troubleshooting." And: "ensure a request to access data workflow. Users get sent an email or sms for them to accept before data could be access. Check security best practices while building/implementing." Email: "Place email integration just before go-live ... build the system as if it will use twilio to send out email or Microsoft 0365 relay."

## Decision: the flags
- `noAccessByAI` and `noAccessByStaff`, 0 or 1, for every record and field in the data register. They are worked out from the label, so nobody types them. A missing entry counts as 1.
- At 1, an AI agent is always refused. Staff are refused unless the patron said yes. Secrets open for nobody.
- `functions/access-flags.json` holds the released flags. CI stops a release in which one goes from 1 to 0 without a new, dated approval from the owner in that file. Master Admin → Security → Data classification shows them, read-only.

## Decision: the request
1. Master Admin → Security → Data access requests: which kinds of detail, a reason, and a note the patron reads.
2. The patron gets a short email or text, and a FLOQR Inbox row. It says only that there is a request and where to answer. **No link, code, name or reason.**
3. They sign in and answer in My Profile → My Privacy. Every choice starts unticked. No answer in 24 hours means no.
4. After a yes, only the person who asked can open only what was ticked, for 15 minutes at a time and 24 hours at most. Each opening is logged first and told to the patron, who can stop it at any time. The open page checks every 15 seconds and hides the details.

Why this way:
- OWASP, [Transaction Authorization](https://cheatsheetseries.owasp.org/cheatsheets/Transaction_Authorization_Cheat_Sheet.html): show the person what they approve, check on the server, one approval for one operation, a time limit, and a last check before it runs.
- NIST [SP 800-63B-4](https://pages.nist.gov/800-63-4/sp800-63b/authenticators/): email must not be used to prove who someone is, and texts are restricted. So a message only announces. The yes needs a signed-in session.
- Opening needs a Master Admin passkey unlock from the last 15 minutes. That takes the person's finger, face, PIN or key.
- Contacts come from the confirmed sign-in record, not from the profile, which anyone holding the account can edit.
- At most three requests to one patron in seven days, one at a time, and 24 hours' wait after a no.
- Nobody can ask for their own account.

## Decision: the sender
`functions/notice-sender.js` picks the sender per channel: `stand-in` (today, nothing leaves FLOQR and Master Admin sees "not sent"), `twilio` (SendGrid for email, Twilio for texts) or `microsoft365` (Microsoft Graph). Changing it doesn't change the request. For Microsoft 365, limit the app to the one sending mailbox ([application RBAC](https://learn.microsoft.com/en-us/exchange/permissions-exo/application-rbac)).

## Decision: the Test stage
FLOQR is one app. Each feature has a stage, picked from one list in Master Admin → Features → Release Control. The saved switches behind it (`IsFeatureEnabled`, `IsTestFeature`, `IsTestOnly`) are unchanged:

| Stage | Who sees it | Opens |
|---|---|---|
| Off | nobody | nothing |
| Test | Master Admins | the test version, with its own accounts and made-up data |
| Beta | granted beta testers and Master Admins | the beta version |
| Production | every patron | the live version |

`IsTestOnly` = 1 narrows a beta feature to Master Admins. It only counts together with `IsTestFeature`, so older code sees such a feature as beta, never as live.

## Decision: the older Master Admin screens (step 2, s3.7.016)
One switch, `dataAccess`, for all of it. While it is on, at any stage:
- **Rows without personal details.** `adminScreenList` and `adminFindPerson` (`functions/admin-screens-core.js`) copy named fields only, so a field added later stays hidden. A person is a FLOQR handle or a short account ID. An email or number used as a handle doesn't count as one.
- **The database refuses the direct route.** `masterReadsPatronData()` in `firestore.rules` reads the same switch. A venue's own admin keeps the venue's records.
- **Finding someone** needs the full email, number, handle or account ID, which the patron gives. Each search is on record without what was typed.
- **Reports** use totals. A group of fewer than five people is left out.

| Screen | While on |
|---|---|
| Entity Management, assign a club admin, FLOQR Admins | handle or account ID, status and elected roles; enabling, offboarding and assigning work |
| Network dashboard | totals; no list of patrons, no patron pairs, no match estimate per ad |
| Beta testers, audit trail | handle or account ID |
| Merge accounts | handle, and whether both accounts share an email or a number |
| Age reviews | name and email only for a patron who asked for the review |
| Mail and message logs | status, type and masked address; no text |
| Orders, payments, rides | amounts, status and the account ID; no buyer contact |
| Approvals, venues, ads, ShoutOuts | as before |

The ShoutOut evidence log and the checkout IP log keep their own rule (ADR 0055): a reason, and each look on record.

Tests: `functions/admin-screens.test.js`, `rules-tests/firestore-data-access-switch.test.js`. The diagnostics page's check that reads all profiles reports "refused" while the switch is on. That is right.

## Data
`dataAccessRequests` (server only): both account IDs, kinds of detail, reason, note, answer, times. Never the details. One year; after account deletion the note goes at once and the rest within 90 days. In the My Privacy export.

## Before going live
- Connect a sender and send one real message to a FLOQR account.
- Test and stage it with made-up accounts, then the owner's yes.
- Counsel: court orders, safety cases and people who can't sign in. There is no way around the patron's yes in this build.

## Known limits
- Step 2 (below) covers patron records. **Exception, owner's decision of Dec 31 2026:** business contacts stay visible to Master Admin without a request: advertisers, venue and promoter onboarding, club admin assignments and requests to work at a venue. They gave these details for that business, and approvals and invoices need them. Their `noAccessByStaff` flag stays 1, their personal profiles stay locked, and AI agents stay out.
- An AI agent is recognized by how it identifies itself. The passkey is the stronger barrier. Nobody should have an agent working in the browser while details are open.
- Someone can still photograph a screen.
- With SendGrid, FLOQR's mail log keeps the address the notice went to, as for all system mail.
- A patron can't start this themselves yet.

Checked on the test version with a made-up account (Dec 31 2026): the request, the answer and the older screens work with the switch on. Three fixes followed (s3.7.017): unpaid checkouts read through the server list, the demo roster no longer tries a refused read, and new application log entries hold the account ID only, with emails and phone numbers masked in the text.

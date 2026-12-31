# ADR 0069: Two access flags, and asking a patron before anyone sees their details

Status: proposed (s3.7.015). Built for review, switched off (`dataAccess`, stage Test). Not live.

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
FLOQR is one app. Each feature has a stage in Master Admin → Features → Release Control:

| Stage | Who sees it | Opens |
|---|---|---|
| Off | nobody | nothing |
| Test | Master Admins | the test version, with its own accounts and made-up data |
| Beta | granted beta testers and Master Admins | the beta version |
| Production | every patron | the live version |

`IsTestOnly` = 1 narrows a beta feature to Master Admins. It only counts together with `IsTestFeature`, so older code sees such a feature as beta, never as live.

## Data
`dataAccessRequests` (server only): both account IDs, kinds of detail, reason, note, answer, times. Never the details. One year; after account deletion the note goes at once and the rest within 90 days. In the My Privacy export.

## Before going live
- Connect a sender and send one real message to a FLOQR account.
- Test and stage it with made-up accounts, then the owner's yes.
- Counsel: court orders, safety cases and people who can't sign in. There is no way around the patron's yes in this build.

## Known limits
- It covers what is opened through it. Older admin screens move behind it in later releases.
- An AI agent is recognized by how it identifies itself. The passkey is the stronger barrier. Nobody should have an agent working in the browser while details are open.
- Someone can still photograph a screen.
- With SendGrid, FLOQR's mail log keeps the address the notice went to, as for all system mail.
- A patron can't start this themselves yet.

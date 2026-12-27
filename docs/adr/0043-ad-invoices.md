# ADR 0043: Advertising invoices

Status: proposed (s3.6.014). Owner's request: Dec 26 2026.

## Context
Only the first payment of the paid ad form had an invoice. Renewals, advertising subscriptions and Si-nema listings had none. The link in the invoice email did not open the invoice. A refund, a rejection or a pay-later due date never reached the invoice. The collection was labelled wrongly and had no end date, export or erasure, and an owner's browser could read link hashes and phone numbers straight from the database.

## Decision
- **One module, one collection.** `functions/ad-invoices.js` writes, shows, sends and erases `adInvoices/{number}`. An invoice is written once per payment, inside a transaction.
- **First payment:** at checkout fulfilment, also when Stripe repeats the event, so a half-finished first try is completed.
- **Renewals:** Stripe reports a paid renewal (`invoice.paid`) and the invoice is written then. `syncAdInvoices` also asks Stripe every 6 hours, looking back 45 days, for any that were missed. The same job adds `invoice.paid` to our webhook in Stripe if it is not there, and changes nothing else.
- **Status:** paid, due (with the date from the account's net days), refunded, partly refunded, or cancelled. A refund made by hand in Stripe is picked up by `charge.refunded`.
- **Access:** `getAdInvoice` and `listAdInvoices` allow the person billed, admins of that club, Master Admin, and an outside company or texted ad by private link. A club ad poster sees only what they paid for. Every other request gets "Invoice not found". Firestore rules let only Master Admin read directly.
- **Label:** restricted. On the record (`dataClass`), in the data register, in Master Admin and on the invoice itself.
- **Public ads** no longer carry the approving admin's email or the reason for a free ad. Both moved to `adCampaignPrivate`; ads that are already live are cleaned by the hourly job.
- **Sending:** email with PDF, text for ads that came in by text, FLOQR Inbox. The result is stored per channel, and Master Admin can send again.

## Rejected
- Stripe's own hosted invoices: they do not cover pay-later ads, and a club's admins could not see them in FLOQR.
- Only the report from Stripe: a missed event would lose an invoice. Only the 6-hour check: customers would wait for no reason.

## Consequences
- A renewal invoice normally follows the charge within seconds, and within 6 hours if the event is missed or the Stripe key may not change the webhook.
- A PDF uses the built-in PDF font: Greek, Cyrillic and Arabic letters show as "?" there. The email text and the page show them correctly.
- Invoices written since s3.6.017 name the company and its address (stored on the invoice as `issuer`, so a later change of address leaves old invoices as issued). They show no tax number yet. Counsel and the accountant have to say what each launch country needs.

## Data
`docs/RECORD-OF-PROCESSING.md` A27. Kept for the receipt retention period.

## Diagram
Lucidchart, https://lucid.app/lucidchart/17e731e8-d8b9-447a-b590-ba144bfa46a4/view

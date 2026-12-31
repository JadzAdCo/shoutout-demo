# ADR 0071: BOT DEE guest alerts at restaurants (test version)

Status: proposed. The owner, Donald Banyong, asked on Dec 31 2026 to build something that can be tested. Not approved for the live site.

## Context
The idea is that BOT DEE tells a restaurant's guests "your order is ready", "your table is ready" or "a table just opened up", starting with restaurants on Clover. Clover tells an app that an order was created or changed, but its published alerts have no "food is ready" signal, so someone at the restaurant has to tap Ready. We want to try the whole flow before asking a restaurant or Clover for anything.

## Decision
- One page, `guest-alerts.html`, with three views: staff, the restaurant's TV, and the guest's phone.
- Two functions, `guestAlertsStaff` and `guestAlertsGuest`. Both refuse to run unless the project is `floqr-test-…` or the emulator, so merging this can't switch it on for the live site.
- Orders are made up, but they arrive in the message format Clover documents (`merchants` → `O:<order id>`), through the same code a real webhook would use. No Clover account, key or endpoint is involved.
- A second way in reads orders from a made-up shop in Clover's own test system (sandbox): `guestAlertsClover`, asked for by a button on the staff page. It keeps only the order's number. Its key is the secret `CLOVER_TEST_LOGIN` (`<merchant id>:<test API token>`). The function exists only in the test project, so the live project never needs the key.
- The first guest to take an open table gets it. This is decided in a transaction. An offer ends after 5 minutes.
- An alert holds a number and a state. No name, phone number, email, account or IP address. Everything ends after 24 hours.
- A guest follows an alert with a random key in the part of the address after `#`, which browsers don't send to web servers.
- A guest can tap "Call me when it's time". Then the page rings like a phone: Answer, and BOT DEE says who he is (an AI assistant) and speaks the message, with captions. "I'm on my way" shows on the staff page. No phone number is asked for, because the page itself rings, so it has to stay open.
- BOT DEE speaks with the browser's own voice. The owner's licensed voice is not used in the test.
- Pages ask for news every 3 seconds instead of reading the database, so the database rules stay closed.

## Limits of the test
- The guest's page has to stay open. Reaching a locked phone needs texts or web push, and texts need the guest's consent.
- The staff view is in English. The guest's page and the spoken words are in FloqR's 11 languages.
- One test holds up to 200 alerts.

## Before real guests
- Clover: a developer account, a private app, a verified webhook, and reading the order number from the Orders API.
- Restaurant staff sign-in instead of Master Admin only.
- Consent, privacy page, export and erasure steps for any phone number, and an EU database for guests in the EU.
- The owner's yes to go live.

# ADR 0029: BOT DEE offers a Place SMARTview before showing one

Status: accepted (owner decision, Dec 23 2026). Version: s3.5.065.

## Context
BOT DEE attached a full city Place SMARTview whenever a patron mentioned a city. Hearing a city is not a request to see its card.

## Decision
- A bare mention gets a one-line offer: "Want to see a Place SMARTview for {place}?" and no card.
- Direct asks (card, show me, tell me about, things to do, clubs, venues, events, nightlife and so on) still get the card at once.
- The patron answers by tapping **Yes** / **No, thanks**, typing, or speaking, in any of the 11 languages. Yes shows the card; No gets a short acknowledgement and no card.
- Built in, with no Master Admin switch (owner decision).
- Mini cards (people, club and "city or person" choices) are untouched: they already ask or are minis.

## How it works
One final gate (`functions/botdee-offer-first.js`, `applyOfferFirst`) runs just before the reply leaves `bot-dee-functions.js`, so every path that attaches a city card is covered. A pending offer is recognised from BOT DEE's own last reply in the existing thread history.

Diagram (Lucidchart): https://lucid.app/lucidchart/cf6caa11-c862-4db2-a47d-4df3f62669fc/view

## Data governance (GDPR)
- No new data is stored, no new collection, field, log or retention period. The offer text lives only in the existing thread history, under its existing retention (`expireAt` and TTL) and DSAR export and erasure.
- No new processor and no new AI call. Fewer card lookups happen per mention, which reduces processing.
- Record of processing, privacy page and data classification: no change needed.

## Consequences
One extra turn before a card appears on a bare mention. Offer wording is localized through `botdee.offer.*` keys (11 languages).

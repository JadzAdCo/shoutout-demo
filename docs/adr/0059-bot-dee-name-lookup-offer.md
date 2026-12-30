# ADR 0059: BOT DEE searches what FLOQR knows for a typed name, then offers the card

Status: accepted (owner decision, Dec 30 2026, Issue 15). Release s3.6.075.

## Context
A patron who typed only a name ("Decades", "Tell me about Decades nightclub") got a plain Gemini answer with no
SMARTview card, or "No eligible public profile matched." because the message was read as a person search.

## Decision
Before Gemini answers, BOT DEE searches public venues (`clubLocations` that pass `isClubPublic`) and eligible people
(the same `probeEligiblePeopleViews` path, with block and hidden rules) for the typed name.
- One match: "Want to see the SMARTview card for {name}?" with Yes / No, thanks. Yes runs "Show me {name}".
- Several matches: BOT DEE lists them and asks which one.
- None: Gemini answers as before.
Messages with an explicit ask ("Show me ... club", "SMARTview", a city) keep their existing paths.

## Data and GDPR
- Purpose: help a patron find a public record by name. Reads existing public records only.
- Nothing new is stored. The offer is recognised from BOT DEE's own last reply in the thread history, which already
  expires with the thread (same mechanism as the city offer, ADR for offer-first).
- People appear only when the existing eligibility check allows the viewer to see them; no new fields are read.
- No change to the data classification, DSAR export or erasure, or `privacy.html`. Record of processing: no new activity.

## Not covered
Events and service staff who are not patron profiles are not searched yet; they are listed on the follow-up doc.

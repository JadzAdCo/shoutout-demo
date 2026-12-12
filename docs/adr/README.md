# Architecture Decision Records

One file per significant feature or platform decision: `NNNN-short-name.md`. Each ADR records context, decisions, consequences and open items. Any ADR for a feature that stores personal data must also record the storage decision and its compliance reasoning (`.cursor/rules/data-governance-retention.mdc`). Diagrams are drawn in Lucidchart and linked from the ADR, with the Mermaid source kept in the ADR so it can be reviewed in pull requests.

| # | Title | Status | Diagram |
|---|---|---|---|
| [0001](0001-translate.md) | Translate (beta): architecture, data storage and compliance | Accepted (beta, Off + Test) | [Lucidchart](https://lucid.app/lucidchart/5660013c-99d6-48b3-97e7-6e1f96a613bf/edit) |
| [0002](0002-receipt-retention-tokenization.md) | Receipt retention and tokenization on account deletion | Accepted (phase 1 built) | [Lucidchart](https://lucid.app/lucidchart/20a250e0-9f92-43b3-b576-47ef12246efe/edit) |
| [0003](0003-legal-documents.md) | Legal documents and retention settings in Master Admin | Accepted | — |
| [0004](0004-sinema-ad-network-listings.md) | Si-nema ad network listings: strict workflow, payment, review and data storage | Accepted (phase 1, beta) | — |

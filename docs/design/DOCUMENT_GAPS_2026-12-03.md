# Document gaps

Date: 2026-12-03. Decision: EE-298. Builds on EE-218 (the document catalog), EE-282 (documents from records) and EE-284 (function packages).

Torian, 2026-12-03: "if all of this was missing, there is likely also gaps in our documents too." An audit of the catalog against the standard documents each of the 13 functions produces found 33 candidates. This change adds 30 kinds, so the catalog holds 84.

## What a kind is

A kind is a document a business prepares, named by its standard title, laid out after the standard that defines it, and made of records. Each section is bound to a record field, written by a person, or a hole that names the record type that would hold the fact. The four causes, briefly:

- **Material.** The venture's records. A section reads one record type, or is a written passage kept in `documents/<kind>.md`, or a hole.
- **Formal.** The standard layout: the sections and their order, cited in the kind's `purpose`, with the standard as a reference id in `packages/naive/src/records/layers/operations/references/references.json`.
- **Efficient.** The function's agent drafts it with `naive render`, and a person approves each rung.
- **Final.** What the reader can do once they have read it, which is the kind's `purpose`.

The data shape is unchanged. Every new kind uses the fields the catalog schema already has (`id`, `title`, `function`, `purpose`, `audience`, `artifact_kind`, `highest_rung`, `formats`, `why_format`, `words_per_page`, `pages`, `style`, `sections`), so no schema, check or renderer changed.

```mermaid
flowchart LR
  subgraph Records
    R1[governance/board.json]
    R2[it/connections/*.json]
    R3[supply-chain/purchase-orders/*.json]
    R4[foundation/initiatives/*.json]
  end
  subgraph Kinds
    K1[board-minutes]
    K2[disaster-recovery-plan]
    K3[purchase-order]
    K4[project-charter]
  end
  P[documents/kind.md<br/>written passages]
  H[hole: names the record<br/>type that would hold it]
  R1 --> K1
  R2 --> K2
  R3 --> K3
  R4 --> K4
  P --> K1
  H --> K2
  K1 & K2 & K3 & K4 --> M[naive render<br/>reading copy, cited]
  M --> A[person approves<br/>approved_by]
```

## The kinds added

| Function | Kind | Layout after |
|---|---|---|
| external-relationships | `board-minutes` | Robert's Rules of Order Newly Revised, the content of minutes |
| external-relationships | `written-consent` | Delaware General Corporation Law section 141(f) |
| external-relationships | `press-release` | the inverted pyramid of a news release |
| external-relationships | `data-room-index` | the folders of a due diligence request list |
| risk-and-compliance | `code-of-conduct` | US Sentencing Guidelines section 8B2.1 |
| risk-and-compliance | `conflict-of-interest-policy` | IRS Form 1023 sample policy |
| risk-and-compliance | `business-continuity-plan` | ISO 22301:2019 clause 8 |
| risk-and-compliance | `incident-response-plan` | NIST SP 800-61 Revision 2 life cycle |
| risk-and-compliance | `insurance-schedule` | the fields of a certificate of insurance |
| risk-and-compliance | `information-security-policy` | ISO/IEC 27001:2022 clause 5.2 and the Annex A themes A.5 to A.8, by id |
| human-capital | `offer-letter`, `contractor-agreement`, `performance-review`, `compensation-policy`, `onboarding-checklist` | the usual parts of each; onboarding after Bauer's four levels |
| products | `user-research-report` | objective, method, participants, findings, recommendations |
| marketing-and-sales | `campaign-brief`, `case-study`, `content-calendar` | creative brief; challenge, solution, result; editorial calendar |
| supply-chain | `purchase-order`, `supplier-agreement`, `bill-of-materials` | Incoterms 2020 for delivery terms |
| assets | `maintenance-schedule` | planned maintenance, in the spirit of ISO 55000 |
| it | `disaster-recovery-plan` | NIST SP 800-34 information system contingency plan |
| capabilities | `project-charter`, `raci-matrix` | PMBOK Guide artifacts |
| capabilities | `quality-manual` | ISO 9001:2015 clause headings 4 to 10 only |
| strategy | `annual-operating-plan` | objectives, initiatives, budget, headcount, assumptions |
| service-delivery | `statement-of-work` | PMBOK Guide procurement statement of work (not on the audit's list) |
| capabilities | `meeting-minutes` | minutes of a working meeting (not on the audit's list) |

A document a counterparty marks up (written consent, offer letter, contractor agreement, supplier agreement, statement of work) is also made as `docx`, which the catalog's own `editable-by-the-reader` rule names as the one reason to leave Markdown and PDF.

## Dropped as already in the catalog

- **Investor update** is `board-update`, titled "Board and investor update". It reads the goals, the evidence and the open decisions, not the `stakeholder-update` records at `investor-relations/updates/`, which is a gap in that kind and not a new one (not built).
- **Product requirements document** is `software-requirements-spec`. The catalog's rule is one kind per specification level, because one level named two ways is two documents drifting apart.
- **Lease register** is the `leases` section of `asset-register`.
- **Postmortem and lessons learned** are the `postmortems`, `actions` and `lessons` sections of `sop-library`.

The finance statements are left out on purpose: a later unit binds them to typed financial facts (EE-290).

## Holes, and the records that would fill them

Each hole names the record type that would hold its facts. None is built: a board resolution record under `governance/`, a business impact analysis and a disclosure and an insurance policy record under `legal/`, a compensation, contract, people policy and review record under `people/`, a data room record under `investor-relations/`, a campaign and a content plan record under `marketing/`, a supply agreement and a bill of materials record under `supply-chain/`, a maintenance plan record under `assets/`, a recovery objective record under `it/` and a RACI record under `operations/`.

## Fields considered and not added

- **A data room class per kind** (Guide, Assessment, Register, Ledger, Source). Nothing reads it: `data-room-index` lists the venture's rendered artifact records, and an artifact record names its `document_kind`, not a class. A field no code reads is dead weight, so it is not added (not built).
- **Document control** (ISO 9001:2015 clause 7.5.3) already has a home: the artifact record names the kind, the format, the records each copy was built from with their hashes, the output hash and the person in `approved_by`, and every write has a provenance line. No catalog field is needed.
- **Record retention** (ISO 15489-1:2016) has no home. A retention period is a jurisdiction's rule for a kind of record, so it belongs in a records schedule the business keeps under risk and compliance, which no record type holds (not built), and not in a catalog Naive ships for every business.

## Built and not built

Built: the 30 kinds in `packages/naive/src/functions/documents.json`, the 14 references, and a case in `packages/naive/src/checks/check-documents-test.ts` that renders every kind in the catalog from a copy of the coaching example and fails on a kind whose copy lacks the heading of a required section.

Not built: rendering one copy per record (a purchase order or an offer letter renders every matching record, as `client-service-agreement` does today), the record types the holes name, `board-update` reading the stakeholder updates, and a records schedule.

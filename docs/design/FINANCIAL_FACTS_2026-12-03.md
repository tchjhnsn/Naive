---
publish: false
type: design-note
source: hybrid
created: 2026-12-03T18:33:30Z
ai-model: claude
authority: advisory
status: built
tags: [naive, finance, xbrl, us-gaap, ifrs, dimensions, ee-290]
description: "A business's finance values become typed facts in the XBRL model: a concept from a published taxonomy, members on shared dimensions, a period, a unit, a scenario and a source (EE-290)."
---

# Financial facts

Date: 2026-12-03. Decision: EE-290. Builds on EE-283 (each element of a function's documents has one home) and EE-278 (NAICS as data).

Torian on 2026-12-03: "we need to build all of these. use pstack and get it done." The first of the standards Naive lacked was a financial reporting taxonomy with dimensions. This document is that unit.

## What it is

A financial fact is one number a business can stand behind, said in the shape every regulator, auditor and accounting system already reads: XBRL. The four causes:

- Material: a concept from a published taxonomy (US GAAP, SRT, DEI, with the IFRS equivalent where it is clear), a value, a unit (ISO 4217 for money, UCUM for anything else), a precision (XBRL decimals) and a period.
- Formal: a member on each dimension the value is reported against (product, geography, channel and 25 more), shared by all 13 functions, and a scenario: actual, budget, forecast, projection or target.
- Efficient: the finance agent or a person writes it, reading the books, a bank statement, a filing or a plan, and names that source.
- Final: a business's numbers compare with any other business's and with its own past and plans, and a later XBRL filing is a translation rather than a rewrite.

## The data shape

Four record types, two shared by every business and two kept by each business.

| Record type | Where | Holds |
|---|---|---|
| `concept-catalog` | `packages/naive/src/functions/finance/concepts.json` | 53 concepts: 44 published (QName, standard label, period type, balance, data type, IFRS equivalent or null) and 9 `naive:` concepts, each with the published concept it narrows as its `anchor` |
| `dimension-catalog` | `packages/naive/src/functions/dimensions.json` | 28 dimensions: id, name, what it says, the standard behind it, its XBRL axis or null with the axis's label, the standard its members map to (ISO 3166, NAICS, ASC 606) and, for ASC 606, the categories |
| `extension-taxonomy` | `finance/taxonomy.json`, route `finance/taxonomy` | The business's namespace, its members of the shared dimensions (each mapped to a standard category or null) and its extension elements, each with an anchor |
| `financial-facts` | `finance/facts/<id>.json`, route `finance/facts/[id]` | One statement, plan or period: its assumptions and its facts |

One fact, from the coaching example:

```json
{
  "id": "revenue-q4-forecast",
  "concept": "us-gaap:Revenues",
  "value": 34500,
  "unit": "iso4217:USD",
  "decimals": -2,
  "period": { "start": "2026-10-01", "end": "2026-12-31" },
  "dimensions": { "geography": "us" },
  "scenario": "forecast",
  "assumptions": ["client-growth", "january-program"],
  "source": { "kind": "narrative", "cite": "finance/budget/fy2026-base", "quote": "coaching-revenue 10000, 11000 and 13500 for October to December" }
}
```

Period and scenario are fields of the fact, as XBRL keeps the period in the context, so they are never dimension keys. A member is always a member, never a new dimension: a segment, a brand or a named customer is a member of a shared dimension.

The element registries (EE-283) now say which dimensions each element is reported by. Finance gets its own registry, `packages/naive/src/functions/finance/elements.json`: five documents (financial statements, budget, financial projections, use of funds, cash position) and 29 elements. An element whose home is the facts names the concepts and scenarios it covers, so revenue (F1, actual) and the sales forecast (F16, forecast, projection and target) share the record and its field and still each have one home.

```mermaid
flowchart LR
  subgraph Shared["Shared by every business"]
    C["concept-catalog<br/>finance/concepts.json<br/>53 concepts"]
    D["dimension-catalog<br/>functions/dimensions.json<br/>28 dimensions"]
    R["finance/elements.json<br/>29 elements, their concepts,<br/>scenarios and dimensions"]
  end
  subgraph Business["Kept by each business"]
    X["extension-taxonomy<br/>finance/taxonomy.json<br/>members and extensions"]
    F["financial-facts<br/>finance/facts/&lt;id&gt;.json"]
  end
  T["Published taxonomies<br/>US GAAP, SRT, DEI, IFRS"] -->|scripts/import-us-gaap.ts| C
  T -->|axis labels| D
  R -->|names| C
  R -->|names| D
  X -->|member of| D
  X -->|anchor| C
  F -->|concept| C
  F -->|concept| X
  F -->|dimension: member| X
  K["check-financial-facts.ts"] -.checks.-> C & D & X & F
```

## What the check holds

`node packages/naive/src/checks/check-financial-facts.ts [<dir>]` reads the catalogs, every function's registry, NAICS, and each venture's taxonomy and facts. It refuses:

- a catalog source no layer holds, a concept twice, an anchor that is missing or is itself an extension, and two dimensions on one axis;
- a member under a dimension the catalog lacks or under period or scenario, a parent outside the dimension or in a loop, a standard code the dimension does not map to or the standard lacks, and an extension with no anchor (the schema), outside the namespace or anchored to a concept the catalog lacks;
- a fact whose concept is unknown, whose period is not of the concept's type, whose unit does not fit its data type, whose dimension no element of the concept declares (an extension is read through its anchor), whose member the business lacks, whose assumption the file lacks, or that repeats another fact with a different value.

A forecast or projection with no assumption only warns, following AICPA's guidance that prospective statements disclose their assumptions.

## Standards first

Every term is a standard's. The concepts are FASB's and the SEC's, the IFRS equivalents the IFRS Foundation's, dimensions follow XBRL Dimensions 1.0, extensions follow the SEC's Inline XBRL anchoring rule (Release 33-10514), money is ISO 4217, other units UCUM, places ISO 3166, industries NAICS 2022, and revenue categories ASC 606-10-55-91. The ten references sit in the purpose layer's `references.json`. The catalogs store QNames, labels and attributes only, never definition or documentation text.

Nine concepts no published taxonomy has became `naive:` concepts, each anchored: use of proceeds, startup costs, break-even revenue, three margins, customer acquisition cost, customer lifetime value and contribution margin per customer.

## Built

- The four record types, their schemas, generators, generated types, data-model entries and routes.
- `scripts/import-us-gaap.ts`, which writes the concept catalog and the axis labels from the published files and writes the same bytes on a rerun.
- The 28 dimensions, the finance registry and dimensions on the strategy registry, held by `check-elements.ts`.
- `check-financial-facts.ts` with its test, run by `naive check`.
- The coaching example: seven members, one extension element (`steadfast:ProgramRevenue`) and seven facts for the third quarter of 2026.

## Not built

- The chart of accounts and the fiscal calendar, which are sibling units and will read these catalogs; F24 (fiscal year) waits for the fiscal calendar.
- The full ISO 4217 and ISO 3166 code lists: a currency and a country are checked by shape only.
- Enforcing the rules at write time: the router validates the schema, and the cross-file rules run only in the check.
- Writing a filing: an Inline XBRL or xBRL-JSON instance from the facts.
- Moving the budget's lines into facts: the budget record stays the home of F15.
- The document catalog naming the five finance documents as kinds: each has kind null.

---
publish: false
type: design-note
source: hybrid
created: 2026-12-03T21:10:00Z
ai-model: claude
authority: advisory
status: built
tags: [naive, finance, chart-of-accounts, us-gaap, schedule-c, xbrl, ee-291]
description: "The standard chart of accounts Naive ships, five classes and 83 accounts each rolling up to a concept, and each business's own chart of its own codes mapped onto it (EE-291)."
---

# Chart of accounts

Date: 2026-12-03. Decision: EE-291. Builds on EE-290 (financial facts in the XBRL model) and EE-283 (each element of a function's documents has one home).

EE-290 gave a business a way to say one number so that anyone can read it. A fact names a concept of a published taxonomy. But a business does not write facts: it posts entries, to accounts it already has names and numbers for. This unit is the bridge, so that the ledger a business keeps and the facts a statement reports are the same thing seen twice.

## What it is

A chart of accounts is the list of buckets a business posts to, and the chart of accounts is also the claim that each bucket belongs on a particular line of a particular statement. The four causes:

- Material: an account, with a name, the class it belongs to, the account it rolls up into, and the concept it is reported as.
- Formal: five classes, the elements of financial statements, each with a normal balance and a statement; accounts form a tree inside a class; a contra account reduces its parent and so carries the opposite normal balance while keeping its parent's concept.
- Efficient: Naive ships the standard chart, and the finance agent or a person writes the business's own chart, which maps the codes the bookkeeping already used onto it.
- Final: a trial balance rolls up to the facts of EE-290 with no judgment left to make, so the statements, the tax return and any later XBRL filing are all readings of one ledger.

## Which standard, and why

The brief was not to invent a numbering standard. There is no freely usable published standard that numbers the accounts of a commercial business. The familiar 1000s to 7000s layout is a convention of textbooks and bookkeeping software, not a standard anyone publishes. The US Standard General Ledger does number accounts, but it is the federal government's budgetary and proprietary ledger, where 4000 is budgetary rather than revenue, and it would be wrong for a small business. Several national charts exist (France's Plan Comptable Général, Germany's SKR 03 and SKR 04), but each is tied to its own country's law and none is in the public domain in a way Naive can ship.

So Naive ships no account numbers at all. Three published, freely usable sources give the structure instead:

- **FASB Concepts Statement No. 8, Chapter 4, Elements of Financial Statements** gives the five classes. Asset, liability, equity, revenue and expense are defined there, and each definition is the `says` field of its class. This is the same conceptual framework US GAAP itself rests on, so a class and the concepts under it cannot disagree.
- **Schedule C (Form 1040)** gives the income, cost of goods sold and expense accounts, by its own line labels: advertising, car and truck expenses, commissions and fees, contract labor, depletion, depreciation, insurance, interest, legal and professional services, office expense, pension and profit-sharing plans, rent, repairs and maintenance, supplies, taxes and licenses, travel, meals, utilities, wages. Every US sole proprietor already keeps books that answer these lines.
- **Schedule L, Balance Sheets per Books (Forms 1120, 1120-S and 1065)** gives the asset, liability and equity accounts, again by its own line labels: cash, trade notes and accounts receivable with its allowance, inventories, buildings and other depreciable assets with accumulated depreciation, and so on.

The reason to take the accounts from the forms rather than from a textbook is that the forms are the one list a US small business is already obliged to answer. A chart built from them needs no extra work at tax time, and each account names the form and line it came from in its `source`, so the claim is checkable.

The business's own chart keeps its own codes. That too is a standard's model rather than Naive's: **XBRL GL**, the Global Ledger taxonomy, represents an account as the business's own `accountMainID` with a separate mapping to the reporting concept. Naive does the same with `code` and `standard_account`. A business that already numbers 1000 for the operating account keeps 1000.

The four references are in the purpose layer's `references.json` with their research method, `standards`: `fasb-concepts-statement-8`, `irs-schedule-c`, `irs-schedule-l` and `xbrl-gl-taxonomy-framework`.

## The data shape

Two record types: one shared by every business, one kept by each.

| Record type | Where | Holds |
|---|---|---|
| `account-catalog` | `packages/naive/src/functions/finance/accounts.json` | The standard chart: 5 classes (id, normal balance, statement, what it says, its source) and 83 accounts (slug id, name, class, parent, concept, contra, what it says, and the form and line it came from) |
| `chart-of-accounts` | `<venture>/finance/accounts.json`, route `finance/accounts` | A business's own chart: its accounting basis and its accounts, each with its own code, the standard account it answers to, its status, the dimensions it is kept by, and optionally its own concept, class, contra and parent |

One standard account:

```json
{"id": "accumulated-amortization", "name": "Less accumulated amortization", "class": "asset", "parent": "intangible-assets", "concept": "us-gaap:IntangibleAssetsNetExcludingGoodwill", "contra": true, "says": "Every year of amortization charged on those intangibles so far", "source": {"standard": "irs-schedule-l", "locator": "Form 1120, Schedule L, line 13b"}}
```

One of the business's own, from the coaching example:

```json
{
  "code": "4020",
  "name": "12-week program fees",
  "standard_account": "gross-receipts",
  "concept": "steadfast:ProgramRevenue",
  "parent": "4000",
  "status": "active",
  "dimensions": ["product"],
  "source": "finance/taxonomy: the program is reported as Steadfast's own element, anchored to the same US GAAP line"
}
```

The `basis` is cash, accrual or other, which is Schedule C line F. `standard_account` may be null for an account that answers to nothing in the standard chart, and then the account names its own class and concept; the check warns, because nothing then compares it with another business's books.

A contra account is the one place the normal balance is not the class's. It keeps its parent's concept, because the concept is the net line it reduces: accumulated depreciation is reported as `us-gaap:PropertyPlantAndEquipmentNet`, not as a concept of its own. That is what let the standard chart be built without adding a single concept to EE-290's catalog.

```mermaid
flowchart LR
  subgraph Shared["Shared by every business"]
    A["account-catalog<br/>finance/accounts.json<br/>5 classes, 83 accounts"]
    C["concept-catalog<br/>finance/concepts.json"]
    D["dimension-catalog<br/>functions/dimensions.json"]
  end
  subgraph Business["Kept by each business"]
    B["chart-of-accounts<br/>finance/accounts.json<br/>its own codes"]
    X["extension-taxonomy<br/>finance/taxonomy.json"]
    F["financial-facts<br/>finance/facts/&lt;id&gt;.json"]
  end
  S["FASB Concepts Statement No. 8 ch. 4"] -->|classes| A
  L["Schedule C and Schedule L"] -->|accounts| A
  A -->|concept| C
  B -->|standard_account| A
  B -->|concept override| X
  B -->|dimensions| D
  B -.->|rolls up to| F
  K["check-chart-of-accounts.ts"] -.checks.-> A & B
```

## What the check holds

`node packages/naive/src/checks/check-chart-of-accounts.ts [<dir>]` reads the standard chart, the concept catalog, the dimensions and each venture's chart and extension taxonomy. On the standard chart it refuses a class or an account listed twice, a source no layer holds, a class the chart does not declare, a class no account is of, a concept the concept catalog lacks, a concept with no balance, a concept whose balance is not the class's normal balance, a duration concept on the balance sheet or an instant concept on the income statement, a parent the chart does not have, an account that is its own parent, a parent of another class and a loop of parents.

On a business's own chart it refuses a code used twice, a standard account the catalog lacks, a class that differs from the standard account's, an account with no standard account that names no class or no concept, a concept in neither the concept catalog nor the business's extension taxonomy, a concept on the wrong side or of the wrong period type, a dimension the catalog lacks, a dimension a fact keeps in a field of its own (period and scenario), a parent the chart does not have, an account that is its own parent, a parent of another class, a loop of parents, and an active account that rolls up into a closed one. It warns on an account that answers to no standard account.

The rules are pure (`catalogProblems`, `chartProblems`), so the test runs every one of them on records it builds itself, with no venture on disk.

## Built

- The two record types, their schemas, generators, generated types, data-model entries and the `finance/accounts` route.
- The standard chart: 5 classes and 83 accounts rolling up to 30 concepts of EE-290's catalog, with no concept added.
- `check-chart-of-accounts.ts` with its 43-case test, run by `naive check` and by `test.ts`.
- The finance element registry gains two elements: F24 the accounting basis and F31 the chart of accounts, in a sixth document.
- The coaching example: Steadfast's own chart, 20 accounts on a cash basis, one of them reported as its own extension element and one closed.

## Not built

- Account numbers. Naive ships none, for the reason above, and a business brings its own.
- Journal entries and a trial balance. An account is where a posting would go; nothing here posts, and nothing computes a balance.
- Rolling a trial balance up into `financial-facts`. The mapping is complete, so the arithmetic is the next unit's.
- The fiscal calendar, so F24 here is the accounting basis only and the fiscal year is still a hole.
- Enforcing the rules at write time: the router validates the schema, and the cross-file rules run only in the check.
- Classes beyond the five. Gains and losses are posted to revenue and expense accounts, as Schedule C does.
- A chart for anything but a US business. The classes are the conceptual framework's and hold anywhere, but the accounts are from US forms, and an IFRS or other national chart would be a second catalog.

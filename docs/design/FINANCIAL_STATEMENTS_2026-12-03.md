---
publish: false
type: design-note
source: hybrid
created: 2026-12-03T21:14:15Z
ai-model: claude
authority: advisory
status: built
tags: [naive, finance, financial-statements, us-gaap, ifrs, documents, ee-299]
description: "The four standard financial statements as document kinds: a catalog of lines taken from the US GAAP taxonomy's statement presentation, filled from a business's financial facts, with every figure a fact someone reported and every missing figure a hole (EE-299)."
---

# Financial statements

Date: 2026-12-03. Decision: EE-299. Builds on EE-290 (financial facts in the XBRL model), EE-291 (chart of accounts), EE-282 (a document is the surface and records are its parts) and EE-218 (the document catalog and the ladder).

EE-290 gave a business a way to say one number so anyone can read it, and EE-291 gave it a ledger whose accounts roll up to those numbers. But a lender, an investor or a tax preparer does not read facts. They read a balance sheet. EE-290 left "the five finance documents as catalog kinds" as not built, and this is that.

## What it is

Four causes, so the thing is described before it is built.

- **Material.** A business's own `financial-facts` (`finance/facts/<id>.json`) and its `chart-of-accounts` (`finance/accounts.json`, for the basis of accounting). Nothing else.
- **Form.** A statement is a list of lines in a fixed order. Each line has a label, an indent level and the concept it reports. A figure is the one fact that reports that concept with no dimension members, in the scenario asked for and in the one period the statement is drawn for.
- **Agent.** The finance function. `naive render balance-sheet` writes the reading copy; the finance agent reads the facts and the founder approves the copy.
- **End.** A reader who can check every figure. Each statement cites the facts file it was filled from, and a line no fact reports is shown empty and named under Still to prepare, so the reader can tell a zero from a gap.

## Which standard, and why

Standards first (EE-014). Which statements a business presents, what each one reports and the order of the lines are not Naive's to decide.

- The full set is ASC 205-10-45-1A: a balance sheet, an income statement, a statement of cash flows and a statement of changes in equity.
- The balance sheet is classified, current before noncurrent, assets then liabilities then equity (ASC 210).
- The income statement runs revenue, cost of sales, gross profit, operating expenses, operating income, other income and expense, tax, net income (ASC 220).
- The statement of cash flows is the indirect method: net income adjusted to cash, then investing, then financing, then the change in cash and the balance at each end (ASC 230-10-45-28).
- The statement of changes in equity shows the change in each caption from the opening balance to the closing one (ASC 505-10-50-2).
- Each line's concept is a QName of the EE-290 concept catalog, which is the US GAAP Financial Reporting Taxonomy. A line's `role` is the XBRL preferred label role, which is how a total, a deduction and an opening balance are told apart without Naive inventing words for them.
- Each statement names what IFRS calls it (IAS 1, IAS 7), so a business reporting under IFRS reads the same layout under its own names. Where the two orders differ, Naive ships the US GAAP order only.

Only ids, names, period types and Naive's own sentences are stored. No standard's text is copied.

## Nothing is computed

This is the rule the whole unit turns on. A total is a reported fact like any other. Naive never adds a column.

A business that reports a total Naive derived would have two numbers for one line and no way to say which is the books'. So `us-gaap:Assets` is filled by the fact that reports `us-gaap:Assets`, not by summing the asset lines, and a statement whose subtotal nobody reported shows that subtotal empty. The reader sees the hole and knows the books are incomplete, which is true and useful. Guessing would hide it.

Two more rules fall out of the XBRL model:

- **A dimensioned fact is a breakdown of a line, not the line.** Revenue by product does not fill the revenue line. Only a fact with no dimension members does.
- **A period-start or period-end line reads an instant bounding the duration.** The opening and closing cash balances are both `us-gaap:CashAndCashEquivalentsAtCarryingValue`; the role says which instant each reads, so one concept serves both.

## The data shape

Two files and one new section kind.

`packages/naive/src/functions/finance/statements.json`, record type `statement-catalog`:

```json
{
  "decided": "EE-299",
  "statements": [
    {
      "id": "balance-sheet",
      "name": "Balance sheet",
      "ifrs_name": "Statement of financial position",
      "period_type": "instant",
      "says": "What the business owns, what it owes and what is left for its owners, at one date.",
      "presentation": "US GAAP taxonomy, statement of financial position, classified (ASC 210)",
      "sources": ["fasb-accounting-standards-codification", "fasb-us-gaap-taxonomy", "ifrs-ias-1"],
      "lines": [
        {"id": "assets-heading", "label": "Assets", "level": 0, "concept": null},
        {"id": "cash", "label": "Cash and cash equivalents", "level": 2, "concept": "us-gaap:CashAndCashEquivalentsAtCarryingValue"},
        {"id": "assets", "label": "Total assets", "level": 0, "concept": "us-gaap:Assets", "role": "total"}
      ]
    }
  ]
}
```

A document section that lays one out, in `packages/naive/src/functions/documents.json`:

```json
{"id": "balance-sheet", "title": "Balance sheet", "from": "finance/facts/*.json", "as": "statement", "statement": "balance-sheet"}
```

`scenario` beside it draws the same statement at `forecast`, `budget`, `projection` or `target`, which is how `financial-projections` now shows its projected statements instead of holes.

Five document kinds: `balance-sheet`, `income-statement`, `cash-flow-statement`, `statement-of-changes-in-equity`, and `financial-statements`, the four in ASC 205 order with the basis of accounting and a written notes section. Each is a document and never slides, because it is read alone and in order, printed, filed and sent.

## How it fits together

```mermaid
flowchart TD
  ASC["FASB Accounting Standards Codification<br/>205, 210, 220, 230, 505"] --> CAT
  TAX["US GAAP taxonomy<br/>statement presentation"] --> CAT
  IFRS["IAS 1, IAS 7"] --> CAT
  CAT["statements.json<br/>statement-catalog<br/>4 statements, 78 lines"] --> ENG
  CONCEPTS["concepts.json<br/>concept-catalog (EE-290)"] --> CAT
  LEDGER["finance/accounts.json<br/>chart-of-accounts (EE-291)"] -->|basis of accounting| DOC
  FACTS["finance/facts/*.json<br/>financial-facts (EE-290)"] --> ENG
  ENG["engine/statements.ts<br/>pure: period, rows, figures, table"] --> DOC
  DOC["documents.json<br/>5 document kinds"] --> RENDER
  RENDER["naive render balance-sheet"] --> COPY["artifacts/balance-sheet-reading-copy.md<br/>every figure cited, every gap named"]
  CHECK["check-statements.ts"] -.holds.-> CAT
  CHECK -.holds.-> DOC
```

## What the check holds

`node packages/naive/src/checks/check-statements.ts` fails on a statement or a line id listed twice, a source that is not a reference id, a heading that carries a label role, a statement whose every line is a heading, a line whose concept the concept catalog lacks, a line whose concept's period type is not the statement's (a period-start or period-end line reads an instant instead), two lines of one statement reporting the same concept in the same role, and a document section naming a statement the catalog does not have. The rules are pure, so the test runs them on copies with one rule broken each time.

## Built

- `statement-catalog.schema.json`, `packages/naive/src/functions/finance/statements.json` (4 statements, 78 lines), its generator and `check-statements.ts` with its test.
- `packages/naive/src/engine/statements.ts`: the period a statement is drawn for, the fact that fills each line, the figure a reader sees and the Markdown table, all pure, with `statements-test.ts`.
- The `as: "statement"` section kind in `document-catalog.schema.json`, `engine/documents.ts` and `check-documents.ts`.
- Five document kinds, and `financial-projections`' three statement holes turned into statement sections read at `forecast`.
- Finance's document registry (`packages/naive/src/functions/finance/elements.json`): D1 is the `financial-statements` kind, element F32 holds the balance sheet totals, and F5, F10 and F28 gained the concepts the statements read.
- The Steadfast coaching example reports a full quarter, so every statement renders from real records.

## Not built

- Comparative periods. A statement shows one period, so a reader comparing two quarters renders twice.
- Comprehensive income, parentheticals and the segment columns a filing carries.
- An IFRS line order. Each statement names its IFRS title and ships the US GAAP order.
- The direct method of presenting operating cash flows (IAS 7.18(a)).
- Rendering a statement from a trial balance rather than from facts, which waits on journal entries (EE-291).
- Writing an XBRL filing.
- Reading an edited statement back from Obsidian: a figure is a fact, so `naive obsidian --read` refuses the section and names `finance/facts`.

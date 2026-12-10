# patterns

Up: [library](../README.md)

## What this is

The building blocks a maker adopts into a target architecture. A block is a candidate part for one slot of the Venture Anatomy Matrix, and adopting one is a person's decision, never the catalog's.

The pattern library (EE-268). Each file is one catalog of reusable building blocks, record type `pattern-catalog` ([`pattern-catalog.schema.json`](../../src/records/pattern-catalog.schema.json)). TOGAF 10 calls the abstract block an architecture building block and a business's own adopted copy a solution building block, and each catalog names that standard. A block fills one slot of the Venture Anatomy Matrix ([`venture-anatomy.json`](../../src/functions/strategy/venture-anatomy.json)), says in one or two sentences of Naive's own words what it is, names the blocks it requires and the blocks it conflicts with, lists a few companies that use it as evidence (never as patterns) and points to the source's own entry.

## Where things are

| Path | Holds |
|---|---|
| [`st-gallen-business-models.json`](./st-gallen-business-models.json) | The 55 patterns of the St. Gallen Business Model Navigator (Gassmann, Frankenberger and Csik 2014, reference `gassmann-2014-business-model-navigator`). Every block fills the `business-model` sub-matrix, and the twelve that set how money comes in name the aspect `revenue`. Each pointer is the Navigator's page for the pattern. Conflicts are three pairs: flat rate and pay per use (two revenue models for one offering), no frills and ultimate luxury, and target the poor and ultimate luxury. No block requires another. 36 blocks carry one or two instances, each a company the Navigator's page for that pattern names. |

The summaries are Naive's wording, not the book's or the website's, because their text is copyrighted. The pattern names and their order are the Navigator's.

The business model vocabulary ([`packages/naive/src/records/vocab/business-models.json`](../../src/records/vocab/business-models.json)) names this catalog in `catalog` and keeps only its extras (open core, fee for service), so a product's `business_model` takes a block id or an extra, and [`check-ventures.ts`](../../src/checks/check-ventures.ts) reads both.

```mermaid
flowchart LR
  V["vocab/business-models.json<br/>catalog + extras"] -->|names| C["st-gallen-business-models.json<br/>55 blocks"]
  C -->|slot.submatrix| M["Venture Anatomy Matrix<br/>business-model"]
  C -->|source, standard, pointer| R["references.json<br/>gassmann-2014, togaf-10"]
  CV["check-ventures.ts"] -->|reads ids| V
  CV -->|reads ids| C
  CP["check-patterns.ts"] --> C
  CP --> V
  T["a target part adopted from a block<br/>naive target propose"] -->|origin.block| C
  BP["borrowed-parts.ts<br/>naive target recommend"] -->|short list, requires, conflicts| C
  BP -->|candidates on target-borrow-slot| T
```

## Run and test

- `node packages/naive/src/checks/check-patterns.ts [--json]`: checks every catalog here, prints each catalog's block count, and exits 1 on a finding. It fails on a schema error, an id that is not the file name, a block id listed twice, a `requires` or `conflicts` naming a block the catalog lacks or itself, a one-sided conflict, a block requiring one it conflicts with, a slot that is not a sub-matrix id, a source, standard, pointer or instance ref that is not a reference id, and a vocabulary that names a missing catalog or repeats a block id among its extras.
- `node packages/naive/src/checks/check-patterns-test.ts` breaks each rule on copies. `node test.ts` runs both.
- `naive target patterns [<catalog> | <catalog>/<block>] [--json]` ([`patterns.ts`](../../src/engine/patterns.ts)) prints the library, one catalog, or one block with the blocks that require it, and needs no venture. The route `foundation/target/patterns` serves the same answer in any venture, the value naming a catalog or a block. `node packages/naive/src/interfaces/tests/pattern-library-test.ts` tests both.
- `node packages/naive/src/engine/generators/pattern-catalog.ts` drafts one more block for a catalog here (EE-099), checked against the schema.

## How it connects

- Served by: [`patterns.ts`](../../src/engine/patterns.ts), the route `foundation/target/patterns` and `naive target patterns`.
- Read by: [`check-ventures.ts`](../../src/checks/check-ventures.ts) (the St. Gallen block ids are business model values), [`check-patterns.ts`](../../src/checks/check-patterns.ts), and [`target.ts`](../../src/engine/target.ts) with [`check-target.ts`](../../src/checks/check-target.ts): a part of a target architecture adopts a block as `origin: { kind: "adopted", block: "<catalog>/<block>" }`, refused unless the block is here and the part fills the sub-matrix the block names (EE-266); and [`borrowed-parts.ts`](../../src/engine/borrowed-parts.ts) (`naive target recommend`, EE-268), which short-lists the blocks of each empty slot of the business target that agree with its adopted blocks' `requires` and `conflicts`, has the judge rank them against the maker's original parts, and files the picks as candidates a person adopts.
- Checked against: the Venture Anatomy Matrix's sub-matrices and the references in [the purpose layer's references](../../src/records/layers/purpose/references/references.json), where `togaf-10-standard` and `gassmann-2014-business-model-navigator` live.

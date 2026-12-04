# anatomy

Up: [engine](../README.md)

## What this is

The overlap rule for element anatomy (EE-302). One accountable element and one writer hold each record type. A record type overlaps when steps the element graph attaches to more than one element write it. A step is attached to its activity, every ancestor, and its function's category. This folder reads that attachment off the graph. It does not read workflow files.

## Where things are

| Path | Holds |
|---|---|
| [`overlap.ts`](./overlap.ts) | The settle rule, plain, and the command that files what it does not settle |

## Run and test

- `node packages/naive/src/engine/anatomy/overlap.ts <venture dir>` prints each overlap and whether it settled. It writes nothing.
- `node packages/naive/src/engine/anatomy/overlap.ts <venture dir> --json` prints the same report as JSON and writes nothing.
- `node packages/naive/src/engine/anatomy/overlap.ts <venture dir> --propose` files one open decision `overlap-<record type>` for each record type that stays unsettled, through `propose` in [`decisions.ts`](../decisions.ts). A rerun files nothing already filed.
- [`overlap-test.ts`](./overlap-test.ts) checks the settle order and runs `--propose` twice on a copy of the coaching venture. `node test.ts` runs it.

Settlement asks the rules in this order. The first one that holds is the one element, and no decision is filed.

```mermaid
flowchart TD
  overlap["record type written by steps attached to more than one element"] --> writer{"data model writer"}
  writer -->|function| category["keep that function's category"]
  writer -->|person or projection| named["keep that writer"]
  writer -->|any| source{"source map"}
  source -->|one rule and no tie| mapped["settled"]
  source -->|no rule or a tie| fn{"function is a departments id"}
  fn -->|yes| owned["keep that function's category"]
  fn -->|no| file["file overlap-record type"]
```

## How it connects

- Called by: the command above. Nothing else calls it yet.
- Calls: [`element-graph.ts`](../element-graph.ts) for the graph, [`resolve.ts`](../../store/connectors/resolve.ts) for the source map, and [`decisions.ts`](../decisions.ts) to file.
- Records it writes, by route: `decisions/[id]`, and only with `--propose`, and only for a record type nothing settled.

## Not built

- The decision does not change the record type's writer, and the router does not refuse a write because an overlap is open.
- Cells, grade and count are not built.

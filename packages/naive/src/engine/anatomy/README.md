# anatomy

Up: [engine](../README.md)

## What this is

Cells, grade and count for the element anatomy (EE-302, [the design](../../../../../docs/design/ELEMENT_ANATOMY_2026-12-04.md)). A cell is one part of one element on one layer, the framework or a business. `cellOf` decides the state from the profile rule and the members. `frameworkCells` is the framework reader: the members are the element's neighbours on the element graph, along the edges [`anatomy-parts.json`](../../functions/anatomy-parts.json) names. The business layer is not built.

`STATE_ORDER` in [`cells.ts`](./cells.ts) is the order of the applicable states, lowest first: absent, declared, built, verified. `not-applicable` sits outside that order.

```mermaid
flowchart TD
  profiles["profiles, one rule per part, level and performer"] --> cellOf
  members["members"] --> cellOf
  off["switched off"] --> cellOf
  cellOf --> cells["cells"]
  cells --> grade["grade, complete, rollUp"]
  cells --> enumerate["enumerate and count"]
```

`frameworkCells` does not read a workflow file, a role file or a record type of its own. It asks the element graph, which already holds those facts, for the neighbours of one element.

```mermaid
flowchart LR
  parts["anatomy-parts.json, the edges of each part"] --> q["frameworkCells"]
  graph["element graph"] --> q
  profiles["anatomy-profiles.json"] --> q
  q --> cellOf
  cellOf --> show["naive anatomy show"]
```

## Where things are

| Path | Holds |
|---|---|
| [`cells.ts`](./cells.ts) | `ruleFor` returns the one rule, or a `RuleDefect` when a part, level and performer has none or more than one. `cellOf` makes the cell. A rule whose outcome is not `required` makes it `not-applicable` and cites that rule. Otherwise `off` does, by departments or by a decision id. Otherwise no members means `absent`, and any members mean the lowest of their states. `grade` is that lowest applicable state, or `complete` when every cell is `verified` or `not-applicable`, plus a count of every state. `complete` is the same check. `rollUp` keeps a parent complete only when it and every child are, and its grade is the lowest of its own and its children's. |
| [`count.ts`](./count.ts) | `enumerate` lists `{ element, part, layer, member }` for every member of every cell a selector names. The selector may name an element, a category (a level 1 hierarchy id such as `3.0`, matched on the element id's first number), a level, a part, a layer and a state. `count` is the length of that list. `state: "not-applicable"` counts cells and returns one entry per cell with `member: null`. |
| [`cells-test.ts`](./cells-test.ts) | The cell, grade and roll-up tests, over the shipped profiles. |
| [`count-test.ts`](./count-test.ts) | The enumerate tests, one selector field at a time. |
| [`framework.ts`](./framework.ts) | `frameworkCells` returns one framework cell per part. A member is a node of the part's kinds reached from the element along the part's edges. A workflow tied by `belongs-to` or `performs`, and a role tied by `raci`, carry a part edge that does not touch the element. Stakeholders keep consulted and informed only. Identity has no edges, and its member is the element. Every other part with no edges has no members. A member the graph holds is built. Nothing here reads a test or an example as exercising the cell, so built is the ceiling and no cell is verified. `cellOf` grades the members. A part whose framework text starts with `not built`, and whose cell has no members, is listed in `not_built`. Practice and control are those parts. `formatFramework` prints the report. `naive anatomy show <element> [--json]` prints it for the shipped graph, graded as an agent. |
| [`framework-test.ts`](./framework-test.ts) | The query tests, including a copy that drops one edge, and `naive anatomy show 3.5.1.6 --json` against [`../fixtures/anatomy-3.5.1.6.json`](../fixtures/anatomy-3.5.1.6.json). |

## Run and test

- `node packages/naive/src/engine/anatomy/cells-test.ts` runs the cell tests. `node test.ts` runs it.
- `node packages/naive/src/engine/anatomy/count-test.ts` runs the count tests. `node test.ts` runs it.
- `node packages/naive/src/engine/anatomy/framework-test.ts` runs the framework cell tests. `node test.ts` runs it.
- `node packages/naive/src/engine/anatomy/framework.ts show <element> [--json]` prints one element's framework cells. `naive anatomy show <element> [--json]` is the same command.

## How it connects

- Called by [`naive.ts`](../../interfaces/cli/naive.ts), as `naive anatomy show`.
- Calls [`element-graph.ts`](../element-graph.ts) for the graph, and `cellOf` and `grade` in [`cells.ts`](./cells.ts). The profiles and the parts are [`anatomy-profiles.json`](../../functions/anatomy-profiles.json) and [`anatomy-parts.json`](../../functions/anatomy-parts.json). [`check-anatomy.ts`](../../checks/check-anatomy.ts) refuses a part, level and performer that the profiles do not cover once. `ruleId` lives in [`anatomy-profiles.ts`](../generators/anatomy-profiles.ts).
- Records: none. The report is computed and written nowhere.

## Not built

- The business layer, which is where a venture's departments and decisions switch a part off, and `naive anatomy count` and `naive anatomy gaps`.
- Practice and control have no source. Their cells stay absent or not applicable, and the command says not built.
- Verified framework cells. Built is the ceiling, because this reader does not treat a test or an example as exercising a cell.

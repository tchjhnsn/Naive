# anatomy

Up: [engine](../README.md)

## What this is

Pure cells, grade, count and the per-function roll for the element anatomy (EE-302, [the design](../../../../../docs/design/ELEMENT_ANATOMY_2026-12-04.md)). A cell is one part of one element on one layer, the framework or a business. This folder decides the cell's state from the profile rule and the members a caller passes. `functionCells` does that for every element of one function and rolls the grades up the parent links. It reads no file. Nothing in the product calls it yet.

`STATE_ORDER` in [`cells.ts`](./cells.ts) is the order of the applicable states, lowest first: absent, declared, built, verified. `not-applicable` sits outside that order.

```mermaid
flowchart TD
  profiles["profiles, one rule per part, level and performer"] --> cellOf
  members["members"] --> cellOf
  off["switched off"] --> cellOf
  cellOf --> cells["cells"]
  cells --> grade["grade, complete, rollUp"]
  cells --> enumerate["enumerate and count"]
  cells --> functionCells
  functionCells --> rolls["rolls, task then activity then process then group then category"]
```

## Where things are

| Path | Holds |
|---|---|
| [`cells.ts`](./cells.ts) | `ruleFor` returns the one rule, or a `RuleDefect` when a part, level and performer has none or more than one. `cellOf` makes the cell. A rule whose outcome is not `required` makes it `not-applicable` and cites that rule. Otherwise `off` does, by departments or by a decision id. Otherwise no members means `absent`, and any members mean the lowest of their states. `grade` is that lowest applicable state, or `complete` when every cell is `verified` or `not-applicable`, plus a count of every state. `complete` is the same check. `rollUp` keeps a parent complete only when it and every child are, and its grade is the lowest of its own and its children's. |
| [`count.ts`](./count.ts) | `enumerate` lists `{ element, part, layer, member }` for every member of every cell a selector names. The selector may name an element, a category (a level 1 hierarchy id such as `3.0`, matched on the element id's first number), a level, a part, a layer and a state. `count` is the length of that list. `state: "not-applicable"` counts cells and returns one entry per cell with `member: null`. |
| [`function-cells.ts`](./function-cells.ts) | `hierarchyParent` is the parent a hierarchy id names, the same split the element graph uses for a contains edge. `elementsUnder` keeps one category, so `1.0` does not keep `10.0`. `functionCells` builds one cell per part through `cellOf`. A level 4 or level 5 rule whose outcome is inherited is `not-applicable` and cites that rule. Grades roll up the parent links with `rollUp`, so a parent is complete only when its own grade and every child's rolled grade are complete. Rolls are ordered from level 5 to level 1. |
| [`cells-test.ts`](./cells-test.ts) | The cell, grade and roll-up tests, over the shipped profiles. |
| [`count-test.ts`](./count-test.ts) | The enumerate tests, one selector field at a time. |
| [`function-cells-test.ts`](./function-cells-test.ts) | Level 4 and level 5 cells cite the inherited rule, on the shipped profiles and on strategy. A parent whose own cells are complete is not complete when a child is not. |

## Run and test

- `node packages/naive/src/engine/anatomy/cells-test.ts` runs the cell tests. `node test.ts` runs it.
- `node packages/naive/src/engine/anatomy/count-test.ts` runs the count tests. `node test.ts` runs it.
- `node packages/naive/src/engine/anatomy/function-cells-test.ts` runs the per-function tests. `node test.ts` runs it.

## How it connects

- Called by nothing in the product. The tests call it.
- Calls [`cells.ts`](./cells.ts) for `cellOf`, `grade` and `rollUp`, and the `AnatomyProfiles` type in [`records/types/records.d.ts`](../../records/types/records.d.ts). The profiles themselves are [`anatomy-profiles.json`](../../functions/anatomy-profiles.json), and the parts are [`anatomy-parts.json`](../../functions/anatomy-parts.json). [`check-anatomy.ts`](../../checks/check-anatomy.ts) is what refuses a part, level and performer that the profiles do not cover once. `ruleId` lives in [`anatomy-profiles.ts`](../generators/anatomy-profiles.ts). The parent split matches [`element-graph.ts`](../element-graph.ts).
- Records: none. The caller passes the profiles and the members.

## Not built

- The readers that turn an element's graph neighbours into members.
- The business layer, which is where a venture's departments and decisions switch a part off. `functionCells` does not apply that switch.
- `naive anatomy` is not built.

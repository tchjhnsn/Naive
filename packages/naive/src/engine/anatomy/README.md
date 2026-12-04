# anatomy

Up: [engine](../README.md)

## What this is

Pure cells, grade and count for the element anatomy (EE-302, [the design](../../../../../docs/design/ELEMENT_ANATOMY_2026-12-04.md)). A cell is one part of one element on one layer, the framework or a business. This folder decides the cell's state from the profile rule and the members a caller passes. It reads no file and it has no caller.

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

## Where things are

| Path | Holds |
|---|---|
| [`cells.ts`](./cells.ts) | `ruleFor` returns the one rule, or a `RuleDefect` when a part, level and performer has none or more than one. `cellOf` makes the cell. A rule whose outcome is not `required` makes it `not-applicable` and cites that rule. Otherwise `off` does, by departments or by a decision id. Otherwise no members means `absent`, and any members mean the lowest of their states. `grade` is that lowest applicable state, or `complete` when every cell is `verified` or `not-applicable`, plus a count of every state. `complete` is the same check. `rollUp` keeps a parent complete only when it and every child are, and its grade is the lowest of its own and its children's. |
| [`count.ts`](./count.ts) | `enumerate` lists `{ element, part, layer, member }` for every member of every cell a selector names. The selector may name an element, a category (a level 1 hierarchy id such as `3.0`, matched on the element id's first number), a level, a part, a layer and a state. `count` is the length of that list. `state: "not-applicable"` counts cells and returns one entry per cell with `member: null`. |
| [`cells-test.ts`](./cells-test.ts) | The cell, grade and roll-up tests, over the shipped profiles. |
| [`count-test.ts`](./count-test.ts) | The enumerate tests, one selector field at a time. |

## Run and test

- `node packages/naive/src/engine/anatomy/cells-test.ts` runs the cell tests. `node test.ts` runs it.
- `node packages/naive/src/engine/anatomy/count-test.ts` runs the count tests. `node test.ts` runs it.

## How it connects

- Called by nothing.
- Calls the `AnatomyProfiles` type in [`records/types/records.d.ts`](../../records/types/records.d.ts). The profiles themselves are [`anatomy-profiles.json`](../../functions/anatomy-profiles.json), and the parts are [`anatomy-parts.json`](../../functions/anatomy-parts.json). [`check-anatomy.ts`](../../checks/check-anatomy.ts) is what refuses a part, level and performer that the profiles do not cover once. `ruleId` lives in [`anatomy-profiles.ts`](../generators/anatomy-profiles.ts).
- Records: none. The caller passes the profiles and the members.

## Not built

- The readers that return the members.
- The business layer, which is where a venture's departments and decisions switch a part off.
- `naive anatomy` is not built.

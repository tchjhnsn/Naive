# anatomy

Up: [engine](../README.md)

## What this is

Cells, grade and count for the element anatomy (EE-302, [the design](../../../../../docs/design/ELEMENT_ANATOMY_2026-12-04.md)). A cell is one part of one element on one layer, the framework or a business. [`cells.ts`](./cells.ts) decides the state from the profile rule and the members a caller passes, and it reads no file. [`query.ts`](./query.ts) is the framework reader: the members are the element's neighbours in the element graph along the part's edges, and `cellOf` grades them.

`STATE_ORDER` in [`cells.ts`](./cells.ts) is the order of the applicable states, lowest first: absent, declared, built, verified. `not-applicable` sits outside that order.

```mermaid
flowchart TD
  graph["element graph"] --> membersAlong["membersAlong"]
  parts["anatomy-parts.json edges"] --> membersAlong
  membersAlong --> members["members, each built"]
  profiles["profiles, one rule per part, level and performer"] --> cellOf
  members --> cellOf
  off["switched off"] --> cellOf
  cellOf --> cells["cells"]
  cells --> grade["grade, complete, rollUp"]
  cells --> enumerate["enumerate and count"]
  cells --> show["naive anatomy show"]
```

## Where things are

| Path | Holds |
|---|---|
| [`cells.ts`](./cells.ts) | `ruleFor` returns the one rule, or a `RuleDefect` when a part, level and performer has none or more than one. `cellOf` makes the cell. A rule whose outcome is not `required` makes it `not-applicable` and cites that rule. Otherwise `off` does, by departments or by a decision id. Otherwise no members means `absent`, and any members mean the lowest of their states. `grade` is that lowest applicable state, or `complete` when every cell is `verified` or `not-applicable`, plus a count of every state. `complete` is the same check. `rollUp` keeps a parent complete only when it and every child are, and its grade is the lowest of its own and its children's. |
| [`count.ts`](./count.ts) | `enumerate` lists `{ element, part, layer, member }` for every member of every cell a selector names. The selector may name an element, a category (a level 1 hierarchy id such as `3.0`, matched on the element id's first number), a level, a part, a layer and a state. `count` is the length of that list. `state: "not-applicable"` counts cells and returns one entry per cell with `member: null`. |
| [`cells-test.ts`](./cells-test.ts) | The cell, grade and roll-up tests, over the shipped profiles. |
| [`count-test.ts`](./count-test.ts) | The enumerate tests, one selector field at a time. |
| [`query.ts`](./query.ts) | `membersAlong` reads one part's neighbours off the element graph. Identity's member is the element node. A part with no edge has no member. Stakeholders keep the consulted and informed `raci` neighbours. Reads, writes and resolves continue from the workflows attached to the element. A resolved neighbour is `built`. `frameworkShow` runs that for every part and returns `grade`. |
| [`show.ts`](./show.ts) | `naive anatomy show <element> [--performer agent\|person] [--json]`. The performer is the activity kind's, else agent, unless the flag names one. It chooses the profile rule. The report's `ceiling` is `built`, because no test or example exercises a framework cell. |
| [`query-test.ts`](./query-test.ts) | The neighbours on a small graph, a dropped edge, and `naive anatomy show 3.5.1.6 --json` against [`../fixtures/anatomy-3.5.1.6.json`](../fixtures/anatomy-3.5.1.6.json). |

## Run and test

- `node packages/naive/src/engine/anatomy/cells-test.ts` runs the cell tests. `node test.ts` runs it.
- `node packages/naive/src/engine/anatomy/count-test.ts` runs the count tests. `node test.ts` runs it.
- `node packages/naive/src/engine/anatomy/query-test.ts` runs the graph query and `naive anatomy show`. `node test.ts` runs it.

## How it connects

- [`show.ts`](./show.ts) calls [`query.ts`](./query.ts), which calls [`cells.ts`](./cells.ts) and the element graph in [`element-graph.ts`](../element-graph.ts). Nothing else calls `cells.ts`.
- Calls the `AnatomyProfiles` type in [`records/types/records.d.ts`](../../records/types/records.d.ts). The profiles themselves are [`anatomy-profiles.json`](../../functions/anatomy-profiles.json), and the parts are [`anatomy-parts.json`](../../functions/anatomy-parts.json). [`check-anatomy.ts`](../../checks/check-anatomy.ts) is what refuses a part, level and performer that the profiles do not cover once. `ruleId` lives in [`anatomy-profiles.ts`](../generators/anatomy-profiles.ts).
- Records: none. The graph is the source. `cellOf` still takes the members as an argument.

## Not built

- The business layer, which is where a venture's departments and decisions switch a part off. `off` is unused by the framework show.
- A member whose state is `declared` or `verified`. A neighbour that resolved is `built`, and built is the ceiling.
- Practice, control, purpose, service offered, external links, the accountable owner, the orchestrating agent and the performer have no edge, or no source, so those cells stay absent unless the profile says otherwise.
- `rollUp` over a parent's children. `naive anatomy count` and `naive anatomy gaps`.

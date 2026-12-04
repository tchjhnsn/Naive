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
| [`overlap.ts`](./overlap.ts) | The overlap rule: one accountable element and one writer per record type, and one open decision `overlap-<record type>` for each overlap neither the data model nor the source map settles. |
| [`overlap-test.ts`](./overlap-test.ts) | The overlap tests on the coaching example: one decision filed, none on a rerun. |

## The overlap rule

One accountable element and one writer per record type. Other elements are consulted or informed.

[`overlap.ts`](./overlap.ts) reads the element graph. A record type is an overlap when steps attached to more than one element write it. Attachment is the graph's own: the step's activity, its ancestors, and the function's category. The graph stays the only reader of workflows, roles and record types.

The data model settles an overlap when `function` names one of the functions whose steps write the record type, and that function's category is one of the attached elements. That category is the accountable element. A null `function` settles nothing. The `writer` field says who may perform the write. It does not name the element.

The source map settles a record type the data model does not. Resolution is the source-of-truth rule (EE-042). One matching rule wins, a tie settles nothing, and the owner must be one of the writing functions. An owner is a function id, a `<function>-agent` role, or a role whose accountable elements are that one function.

Anything neither settles is one open decision, `overlap-<record type>`, in `decisions/` at the venture root. The decision door files it, which is the door the router uses to propose a decision. The boundary is fail-open, so the question does not hold the rest of the venture. A decision already filed is left as it is, decided or still open.

```
node packages/naive/src/engine/anatomy/overlap.ts <venture dir> [--propose] [--json]
```

`--propose` files. Without it the command only reports. `--json` prints the kept elements, the open record types and the decisions this run filed.

```mermaid
flowchart TD
  g["element graph: attached steps and the record types they write"] --> c["classify"]
  m["data model function"] --> c
  s["source map, one rule and no tie"] --> c
  c --> k["kept: one category element"]
  c --> o["open: overlap-record-type"]
  o --> d["decisions/overlap-record-type.decision.json"]
```

## Run and test

- `node packages/naive/src/engine/anatomy/cells-test.ts` runs the cell tests. `node test.ts` runs it.
- `node packages/naive/src/engine/anatomy/count-test.ts` runs the count tests. `node test.ts` runs it.
- `node packages/naive/src/engine/anatomy/overlap-test.ts` runs the overlap tests. `node test.ts` runs it.

## How it connects

- Called by nothing.
- Calls the `AnatomyProfiles` type in [`records/types/records.d.ts`](../../records/types/records.d.ts). The profiles themselves are [`anatomy-profiles.json`](../../functions/anatomy-profiles.json), and the parts are [`anatomy-parts.json`](../../functions/anatomy-parts.json). [`check-anatomy.ts`](../../checks/check-anatomy.ts) is what refuses a part, level and performer that the profiles do not cover once. `ruleId` lives in [`anatomy-profiles.ts`](../generators/anatomy-profiles.ts).
- Records: none. The caller passes the profiles and the members.

## Not built

- The readers that return the members.
- The business layer, which is where a venture's departments and decisions switch a part off.
- `naive anatomy` is not built.

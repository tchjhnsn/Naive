# anatomy

Up: [engine](../README.md)

## What this is

Cells, grade, count and the per-function roll-up for the element anatomy (EE-302, [the design](../../../../../docs/design/ELEMENT_ANATOMY_2026-12-04.md)). A cell is one part of one element on one layer, the framework or a business. `cellOf` decides the state from the profile rule and the members. `frameworkCells` is the one member source for the framework. The members are the element's neighbours on the element graph, along the edges [`anatomy-parts.json`](../../functions/anatomy-parts.json) names. `function-cells.ts` rolls those cells from the task through the activity to the category. `business.ts` reads the business layer from the venture's records and grades it with the same `cellOf`.

`STATE_ORDER` in [`cells.ts`](./cells.ts) is the order of the applicable states, lowest first: absent, declared, built, verified. `not-applicable` sits outside that order.

```mermaid
flowchart TD
  profiles["profiles, one rule per part, level and performer"] --> cellOf
  members["members from frameworkCells"] --> cellOf
  off["switched off"] --> cellOf
  cellOf --> cells["cells"]
  cells --> grade["grade, complete, rollUp"]
  cells --> enumerate["enumerate and count"]
```

`frameworkCells` does not read a workflow file, a role file or a record type of its own. It reads the neighbours of one element from the element graph, which already holds those facts. The roll-up reads the contains edges for the parent of each element, then calls `rollUp`. It does not read those neighbours again.

```mermaid
flowchart LR
  parts["anatomy-parts.json, the edges of each part"] --> q["frameworkCells"]
  graph["element graph"] --> q
  profiles["anatomy-profiles.json"] --> q
  q --> cellOf
  cellOf --> roll["rollUp, task to category"]
  cellOf --> show["naive anatomy show"]
```

The business layer keeps the graph as the owner of workflows, roles and record types. `frameworkCells` supplies those members. The venture's records set each member's state, read through the module that owns each one. `venture.json` departments, or a person's decided decision, switches a required part off through `cellOf`'s `off`.

| Part | Business source | Member state |
|---|---|---|
| goals-and-requirements | The goals `readGoals` in [`goals.ts`](../goals.ts) reads whose owner answers for the element's function: the function id itself, or a role whose reach in `ownerInputs`'s role table names it. A requirement `readRequirements` reads that is not deleted and that derives from one of those goals by `derivesFrom` in [`tool-recommendations.ts`](../tool-recommendations.ts). | A proposed goal is declared, an active one built, a met one verified. A missed, dropped or superseded goal is no member. A requirement is built. |
| measures | The measures of those goals, as `<goal>/<measure>`. | Verified when the goal's result records the measure, else declared. |
| outcome | The measures of those goals whose id is a measure the graph names for the element. | Verified when the goal's result records it. A measure with no recorded result is no member. |
| accountable-owner | `resolveOwners` in [`element-owners.ts`](../element-owners.ts) over `ownerInputs`. | An explicit owner is verified when a person's provenance line wrote `operations/element-owners.json`, else built. A root, inherited or default owner is declared. |
| roles | The business's own overlay, `governance/roles/<id>/role.json`, extended from the library by `extendRole`: a role the graph already names for the element, or one whose `pcf` names it. | Verified when a person's provenance line wrote the file, else built. |
| decision-classes | The graph's classes that the business's own `governance/decision-rights.json` defines. A class is granted when a live grant (`liveGrant`) in the delegation `readVentureDelegation` reads holds it. | Granted is verified, defined is built. |
| document-kinds | Artifact records `artifacts/*.json` whose `document_kind` is a kind the graph names for the element. | Verified when `approved_by` is set, else built. |
| feeds-and-depends-on | The element and the elements that feed it, each with its state after propagation from `report` in [`element-effects.ts`](../element-effects.ts) at now. | Operating is verified, started built, degraded declared. Absent and retired are no member. |
| workflows | The graph's workflows, each run checked by `verifyRuns` in [`run-proof.ts`](../run-proof.ts). A run line's own `verified` flag is not read. | A run the prover verifies is verified, a done run it does not verify is built, a failed or skipped run is declared. |
| applications-and-tools | `it/connections/` records whose capability cluster names the element's function, read by the connection kind's `statusOf` ([`kinds/connection.ts`](../kinds/connection.ts)). | Declared and failing are declared. Connected is verified when a person wrote it, else built. Revoked, and a word the kind does not know, is no member. |

Identity, performer, workers, orchestrating agent, skills, inputs and outputs, interfaces and record types read `venture.json`, the activity assignments, the workers and provenance, as before.

```mermaid
flowchart TD
  g["element graph"] --> members["frameworkCells members"]
  records["assignments, workers, runs, connections, provenance, goals, owners, role overlays, decision rights, artifacts, element effects"] --> facts["business facts"]
  off["departments or a person's decision"] --> cellOf
  members --> cellOf
  facts --> cellOf
  cellOf --> cells["business cells"]
  cells --> enumerate["enumerate and count"]
  cells --> gaps["gaps, the cells complete rejects"]
  cells --> routes["system/anatomy and system/anatomy/element"]
```

The roll-up walks a task into its activity, then that activity, then its process, its process group and its category. A parent is rolled after its children. It is complete only when its own cells are complete and every child is.

```mermaid
flowchart TD
  task["task, level 5"] --> activity["activity, level 4"]
  activity --> process["process, level 3"]
  process --> group["process group, level 2"]
  group --> category["category, level 1"]
```

## Where things are

| Path | Holds |
|---|---|
| [`cells.ts`](./cells.ts) | `ruleFor` returns the one rule, or a `RuleDefect` when a part, level and performer has none or more than one. `cellOf` makes the cell. A rule whose outcome is not `required` makes it `not-applicable` and cites that rule. Otherwise `off` does, by departments or by a decision id. Otherwise no members means `absent`, and any members mean the lowest of their states. `grade` is that lowest applicable state, or `complete` when every cell is `verified` or `not-applicable`, plus a count of every state. `complete` is the same check. `rollUp` keeps a parent complete only when it and every child are, and its grade is the lowest of its own and its children's. |
| [`count.ts`](./count.ts) | `enumerate` lists `{ element, part, layer, member }` for every member of every cell a selector names. The selector may name an element, a category (a level 1 hierarchy id such as `3.0`, matched on the element id's first number), a level, a part, a layer and a state. `count` is the length of that list. `state: "not-applicable"` counts cells and returns one entry per cell with `member: null`. |
| [`exercised.ts`](./exercised.ts) | What code exercises among the element graph's nodes, as `<kind>:<id>` keys. `exercisedBy` is pure: a record type is exercised when an example venture holds a file its paths name that passes its schema, and a workflow when its module has its own test beside it (`workflows/<id>-test.ts`). `loadExercised` reads the shipped repository through VentureFs. Nothing else counts, and no model is asked. |
| [`framework.ts`](./framework.ts) | `frameworkCells` returns one framework cell per part. A member is a node of the part's kinds reached from the element along the part's edges. A workflow tied by `belongs-to` or `performs`, and a role tied by `raci`, carry a part edge that does not touch the element. Stakeholders keep consulted and informed only. Identity has no edges, and its member is the element. Every other part with no edges has no members. A member the graph holds is built, and it is verified when code exercises it, which [`exercised.ts`](./exercised.ts) reads: a record type an example venture holds a file of that passes its schema, or a workflow whose module has its own test beside it. A control the catalog has not built stays declared, and exercising it does not raise it. `cellOf` grades the members. A part whose framework text starts with `not built`, and whose cell has no members, is listed in `not_built`. Practice and control read their members from the element-anatomy records. `formatFramework` prints the report. `naive anatomy show <element> [--json]` prints it for the shipped graph, graded as an agent. |
| [`framework-test.ts`](./framework-test.ts) | The query tests, including a copy that drops one edge, and `naive anatomy show 3.5.1.6 --json` against [`../fixtures/anatomy-3.5.1.6.json`](../fixtures/anatomy-3.5.1.6.json). |
| [`function-cells.ts`](./function-cells.ts) | `anatomyOf` calls `frameworkCells` for each element of one function. `rollTree` walks task, then activity, then process, then process group, then category, and calls `rollUp`. A level 4 cell whose rule is inherited cites that rule's id. `functionAnatomy` reads the profiles, the parts and the shipped graph through VentureFs. |
| [`function-cells-test.ts`](./function-cells-test.ts) | A level 4 cell cites the inherited rule from the shipped profiles, the cells match `frameworkCells`, and a parent whose child is not complete is not complete. |
| [`business.ts`](./business.ts) | `businessCells` grades one element's business cells. The graph members come from `frameworkCells`. `readFacts` reads the venture's records through the modules that own them, and the pure `membersOf` sets each member's state, as the table above says. `offFor` is departments or a decided decision whose `applies_to` is `{ file: "anatomy", field }` and whose answer is `off`. `countReport` calls `count`. `gapCells` is the cells `complete` rejects, selected the way `enumerate` selects. `naive anatomy count` and `naive anatomy gaps` print them. The routes `system/anatomy` and `system/anatomy/[element]` read the same cells and write nothing. |
| [`business-test.ts`](./business-test.ts) | A switched-off part is not applicable and cites departments or the decision. Each part read from goals, owners, role overlays, decision rights, artifacts, element effects and the run prover is read from a fixture venture in a temp dir, before and after its record, and each connection status is graded by the connection kind's words. Counts on the coaching example match [`../fixtures/anatomy-coaching-count.json`](../fixtures/anatomy-coaching-count.json). |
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
- `node packages/naive/src/engine/anatomy/framework-test.ts` runs the framework cell tests. `node test.ts` runs it.
- `node packages/naive/src/engine/anatomy/function-cells-test.ts` runs the per-function tests. `node test.ts` runs it.
- `node packages/naive/src/engine/anatomy/business-test.ts` runs the business-layer tests. `node test.ts` runs it.
- `node packages/naive/src/engine/anatomy/framework.ts show <element> [--json]` prints one element's framework cells. `naive anatomy show <element> [--json]` is the same command.
- `node packages/naive/src/engine/anatomy/function-cells.ts rollup <function> [--person] [--json]` prints one function's framework cells rolled from the task up to the category: a tree with each element's own grade, its rolled grade, whether it is complete and its cell counts (`formatRollup`, pure). `naive anatomy rollup <function>` is the same command, and `--json` prints `functionAnatomy`'s report.
- `node packages/naive/src/engine/anatomy/business.ts <venture dir> count [--element <id>] [--category <id>] [--level <n>] [--part <id>] [--layer business|framework] [--state <state>] [--json]` counts business cells. `naive anatomy count` is the same command. The selectors are `enumerate`'s.
- `node packages/naive/src/engine/anatomy/business.ts <venture dir> gaps [--element <id>] [--category <id>] [--level <n>] [--part <id>] [--layer business|framework] [--state <state>] [--json]` lists the cells `complete` rejects. `naive anatomy gaps` is the same command.

## How it connects

- Called by [`naive.ts`](../../interfaces/cli/naive.ts), as `naive anatomy show`, `naive anatomy rollup`, `naive anatomy count` and `naive anatomy gaps`, and by [`check-anatomy.ts`](../../checks/check-anatomy.ts) when `--complete` grades each PCF element with `frameworkCells`. The routes `system/anatomy` and `system/anatomy/[element]` run `business.ts` and write nothing.
- `framework.ts` calls [`element-graph.ts`](../element-graph.ts) for the graph, and `cellOf` and `grade` in [`cells.ts`](./cells.ts). `function-cells.ts` calls `frameworkCells` and `rollUp`. It reads the contains edges for the tree and does not read a workflow, a role or a record type.
- The profiles and the parts are [`anatomy-profiles.json`](../../functions/anatomy-profiles.json) and [`anatomy-parts.json`](../../functions/anatomy-parts.json). [`check-anatomy.ts`](../../checks/check-anatomy.ts) refuses a part, level and performer that the profiles do not cover once. `ruleId` lives in [`anatomy-profiles.ts`](../generators/anatomy-profiles.ts).
- Records: none. The report is computed and written nowhere.

## Not built

- Verified skills, measures, decision classes, tools, documents, routes, roles, practices and controls. No code exercises those nodes yet, so they stay built. A control the catalog has not built stays declared.

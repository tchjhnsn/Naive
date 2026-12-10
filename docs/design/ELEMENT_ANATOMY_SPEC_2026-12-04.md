# Element anatomy spec

Dec 4, 2026 · @Torian

## Decision and scope

You chose option A on 2026-12-04. Every element of APQC's framework that Naive carries, 2,017 of them, has all 24 parts. That is 48,408 cells. Each cell is in one of five states, and a cell that is not applicable says why in a reason that code can check. An element is complete when every one of its cells is verified or is not applicable for an allowed reason.

Your comment on the first doc adds three rules this spec builds in. Controls are code, enforced at more than one layer. A digital worker takes on the identity of the element it is deployed for. Code does most of the work, and an agent or a person does only what code cannot.

This spec covers five things: what the parts, cells, states and reasons are; how Naive reads each cell from what it already holds; the count function; the rule for elements that overlap; and how a worker becomes an element. It does not cover writing the content of the seven parts Naive holds nowhere today. That content is filled function by function after the structure lands, strategy first, then finance, then products, in the dependency order you set on 2026-12-02.

The element is a kind in the venture graph (PR 13 of its design). This spec adds the anatomy to that kind. It does not change the element's own statechart, which says whether the element is running. Anatomy says whether it is whole.

## Domain design

### The nouns

- An **element** is one entry of APQC's framework, named by its hierarchy id, such as `3.5.1.6`. It sits at a level from 1 (category) to 5 (task).
- A **part** is one of the 24 kinds of thing an element needs, in eight groups: identity, why, people, agents, work, information, reach and relations.
- A **cell** is one part of one element. It holds the members (the actual skills, workflows, record types and so on), the state, and, when not applicable, the reason.
- A **layer** says whose cell it is. The framework layer is what Naive ships for every business. The business layer is what one business has turned on, built and proven. Every cell is graded on both.
- A **profile** is the rule that says which parts an element needs, given its level and who performs it. Profiles are data, and they are where most reasons come from.

### The five states

| State | Framework layer | Business layer |
| --- | --- | --- |
| absent | nothing names the part for this element | the business has nothing for it |
| declared | a definition names it, but what it names does not resolve | the business turned it on, but nothing exists yet |
| built | what it names exists and passes its checker | the record, worker, connection or file exists |
| verified | a test or an example business exercises it | a proven run, a live record a person stands behind, or an active worker shows it in use |
| not applicable | a profile rule says it is not needed here, with the rule's id | a profile rule or a person's decision says so, with its id |

The states are ordered absent, declared, built, verified. Not applicable sits outside the order and is never counted as missing.

### Why a cell is null

A not-applicable cell carries one reason from a closed list, and the source that settles it:

1. **Inherited.** The part is held by the parent element and applies here unchanged. Example: a level 4 activity's goals are its function's goals. Source: a profile rule.
2. **A person performs it.** The activity's kind is a decision, a value, a commitment or a relationship (EE-179), or the business assigned it to a person, so agent, worker and skill parts do not apply. Source: the activity kind rule or the assignment record.
3. **Not used at this level.** Example: a task (level 5) has no workflow of its own, because a task is counted under its activity (EE-226). Source: a profile rule.
4. **Switched off by the business.** The function is not in the business's departments, or a person decided the part is not needed. Source: `venture.json` or a decision record with its reason.

A null with no reason, or a reason whose source does not resolve, is a defect, and the check names it. Code settles reasons 1 to 3 and the first half of 4. Only a person settles the second half of 4.

### Completeness and grading

An element is complete on a layer when every cell is verified or not applicable. Its grade is the lowest state among its applicable cells, so an element with 23 verified cells and one declared cell is graded declared, with the counts shown beside the grade. A parent is not complete until each of its children is, so completeness rolls up the hierarchy the way the element graph's containment already does.

### Counting

One function enumerates the members of any part of any element, and counting is the length of what it returns. It can be asked by element, by function, by level, by part and by state. For example: how many level 4 activities under strategy have a built workflow; which skills does 3.5.1.6 have; which elements have a declared API that is not present. The same function reads both layers.

### Overlap

Two elements overlap when both would write the same record type or answer for the same decision class.

- Each record type has one accountable element and one writer. The other elements are consulted or informed and reach it through a handoff. This is Naive's one-writer rule applied at the element.
- When work crosses elements, the lead whose portfolio holds them orchestrates. It may merge the roles into a temporary role for that task (EE-235), and only a person makes a merged role durable.
- An overlap that no rule settles is filed as an open decision, the way a source-of-truth tie is (EE-042). Code never picks a winner.

### The worker is the element

A worker deployed for an element takes on its identity. The element's cells are the worker's specification: its record types and routes are the worker's write reach, its skills are what the brief loads, its decision classes are what it may recommend and what it must raise, and its controls are the policy it runs under. Nothing about the worker is set by hand that the element already says. Where the role library and the element disagree, the narrower of the two holds.

### Controls are code

A control is a rule that a check or a sandbox enforces, never a sentence an agent is asked to follow. Three layers enforce it, each catching what the one before misses:

1. **The router.** Write reach, the gate, decision classes, the one-writer rule and the prerequisite lock. Built.
2. **The harness.** Settings that deny direct writes to records and allow only Naive's MCP server. `naive sandbox` prints them today, and installing them is not built.
3. **The operating system sandbox.** A policy generated from the element that limits files, network and processes. Designed in naive#326 and not built.

### Code first

Every step of an element's workflows names its engine (EE-254). The order of preference is code, then a judge question, then an agent generating, then a person. A step moves down that list only when the one above cannot do it, and the anatomy counts how many of an element's steps sit at each engine, so the share done by code is a number you can watch rise.

## System design

&#91;embedded content: element anatomy · inputs, readers, cells, grade, worker, controls\]

Nothing about the anatomy is stored. Each of the 24 readers is an Effect over the venture's files that returns the members of its part for one element, on the framework layer, the business layer, or both. A pure function then turns the members, the element's profile and any decision on record into the cell's state and reason. Grading, rolling up and counting are pure functions over the cells. Because every cell is derived on every read, a cell can never drift from the records it was read from.

In the venture graph, the framework cell belongs to the definition node `def/pcf/<id>` and the business cell to the element node `element/<id>`. Each cell is a derived part node, `element/3.5.1.6#workflows`, in the same way that position and the capability lock are derived kinds in that design. A derived node has no events of its own. The one act in the anatomy is a person switching a part off for a business, which is a decision record, so it lands on the timeline like any other decision.

The existing edges carry most of what the cells read: `feeds` for relations, `accountable` for the owner, `binds` for document kinds, and the workflow reads and writes. One edge is added, `part-of`, from a cell to its element. Its rule raises a note, `incomplete`, and nothing stronger, so adding anatomy changes no verdict anywhere until you decide it should.

## Records, code and checks

### Where each cell is read from

The table names, for every part, what the framework layer reads, what the business layer reads, and the rule that usually makes it null. Seven parts marked *new* have no home in Naive today and get one in `packages/naive/src/functions/<function>/anatomy.json`, one file per function, keyed by hierarchy id.

| Part | Framework layer reads | Business layer reads | Usual null |
| --- | --- | --- | --- |
| Identity | `pcf.json` (id, APQC name, element id) | the function is in `venture.json` departments | never |
| Purpose | *new*, `anatomy.json` | inherited | inherited below level 3 |
| Outcome | *new*, `anatomy.json` | the measure's result on a goal | not at level 5 |
| Goals and requirements | `function.json` goals | goal and requirement records that name the function | inherited below level 1 |
| Measures | workflow `measures`, `function.json` | goal measures with results | inherited below level 3 |
| Accountable owner | `element-owners.ts` default | `operations/element-owners.json` | never |
| Roles | role `pcf` RACI, `pcf-roles.json` | the business's role overlay | inherited below level 3 |
| Performer | `activity-kinds.ts` default | `operations/activity-assignments.json` | not above level 4 |
| Stakeholders | RACI consulted and informed | the same, plus parties named on records | inherited |
| Orchestrating agent | the function agent or lead | an active worker of that role | inherited below level 1 |
| Workers | role with the element in its `pcf` | active workers whose `element` names it | a person performs it |
| Workflows | workflow `process` (level 3), step `activity` (level 4) | runs in `.naive/workflow-runs.jsonl` | not at level 5 |
| Skills | SKILL.md `process_group` | skills the element's worker loads | a person performs it |
| Practices | *new*, `anatomy.json`, naming frameworks and references | inherited | inherited |
| Decision classes | function `decisions.json` | `governance/decision-rights.json`, delegation | inherited below level 2 |
| Controls | gate rules, reach, the element's sandbox policy | the business's gate config and installed policy | never when an agent performs it |
| Inputs and outputs | workflow reads, step writes | provenance lines for those routes | inherited |
| Record types | data model `function`, element graph writes | live records of those types | not at level 5 |
| Document kinds | `documents.json`, `elements.json` | approved artifacts | inherited |
| Interfaces | routes the router serves and MCP tools for its record types | the same, reachable for this business | inherited |
| Applications and tools | `tools.json` | `it/connections/` | inherited |
| Service offered | *new*, `anatomy.json` | inherited | not at level 4 or 5 |
| Feeds and depends on | `element-graph.ts` feeds | `element-effects.ts` state | never |
| External links | *new*, `anatomy.json` (SCOR, ITIL, COBIT, O\*NET ids) | inherited | inherited |

The usual null column is a first draft of the profiles. The profiles file is the source, and this table only shows its likely shape.

Two of these answer your question about APIs directly. *Interfaces* is Naive's own APIs for the element's records, which exist when the router serves the route. *Applications and tools* is the outside services, such as Stripe or QuickBooks, which are present for a business when a connection record exists and has passed its check.

### New data

- `packages/naive/src/functions/anatomy-parts.json`: the 24 parts, their groups, the reader each uses and a one-sentence definition. Record type `anatomy-parts`.
- `packages/naive/src/functions/anatomy-profiles.json`: for each level and performer, each part's rule, one of required, inherited or not at this level. Record type `anatomy-profiles`. Every rule has an id, which a null cell cites.
- `packages/naive/src/functions/<function>/anatomy.json`: the seven new parts, per element. Record type `element-anatomy`. An agent drafts them with provenance, as you set for machine-settled labels on 2026-12-02.
- `worker.schema.json` gains an optional `element`, fixed once the worker is proposed.

### New code

- `packages/naive/src/engine/anatomy/readers.ts`: the 24 readers, each an Effect over `VentureFs` returning members.
- `packages/naive/src/engine/anatomy/cells.ts`, pure: `cellOf(members, profile, decisions)` gives the state and reason, `grade`, `complete` and `rollUp`.
- `packages/naive/src/engine/anatomy/count.ts`, pure: `enumerate(selector, part, layer)` and `count`, where the selector names an element, a function, a level or all of them, and a state may narrow it.
- `naive anatomy show <element> [--venture <dir>]`, `naive anatomy count --part <part> [--function <id>] [--level <n>] [--state <state>]` and `naive anatomy gaps [--complete]`, each with `--json`.
- Routes `operations/anatomy` and `operations/anatomy/[id]`, read only, so an app reads it without the CLI.

### New checks

`node packages/naive/src/checks/check-anatomy.ts [<venture dir>]` always fails on four things: a declared member that does not resolve, a null with no reason, a reason whose rule or decision does not exist, and two elements accountable for one record type with no handoff between them. With `--complete` it also fails on every cell that is not verified or not applicable, so the number of failures is the distance to complete. `naive check` runs it without `--complete`.

## Build plan

Ten pull requests, one item each. Every one ends in a check a verifier can run, and I show you the output in the thread before each one opens. Cursor builds the ones marked Cursor from an issue I write with the files, the tests and the done line. I design, review and merge those, and I build the ones that touch the router or set a rule.

| # | Pull request | What it adds | Proof | Who |
| --- | --- | --- | --- | --- |
| A1 | `docs(design): element anatomy` | this spec as `docs/design/ELEMENT_ANATOMY_2026-12-04.md`, a decision record, `anatomy-parts.json`, `anatomy-profiles.json`, their schemas and a check | the check passes, and it fails on a broken copy | Claude |
| A2 | `feat(anatomy): cells, grade and count` | `cells.ts` and `count.ts`, pure, with no reader yet | unit tests over every state and reason | Cursor |
| A3 | `feat(anatomy): the per-element readers` | readers for the nine parts Naive holds per element | `naive anatomy show 3.5.1.6` on Naive itself, matched to a fixture | Cursor |
| A4 | `feat(anatomy): the per-function readers` | readers for the eight parts held per function, with the inherited rule | the same fixture, with level 4 cells citing the inherited rule | Cursor |
| A5 | `feat(anatomy): homes for the seven new parts` | `element-anatomy` record type, the readers for it, and strategy's file filled | strategy's elements show purpose, outcome, service, practices and links as built | Claude for the type, Cursor for the fill |
| A6 | `feat(anatomy): the business layer and the command` | business readers, `naive anatomy show, count, gaps`, the two routes | run against the coaching example business, with expected counts | Cursor |
| A7 | `feat(checks): check-anatomy` | the check, `--complete`, and its place in `naive check` | each of the four failures shown on a broken copy | Cursor |
| A8 | `feat(anatomy): the overlap rule` | two accountable writers without a handoff fail, and an unsettled overlap files an open decision | a test that files one decision and refiles nothing on a rerun | Claude |
| A9 | `feat(workers): the worker is the element` | `element` on a worker, write reach and brief read from its cells, the narrower of role and element | a worker's write outside its element's record types is refused at the router | Claude |
| A10 | `feat(sandbox): policy from the element` | `naive sandbox --element <id>` prints harness settings narrowed to the element | the printed settings for 3.5.1.6 match a fixture | Cursor |

A1 comes first and A2 next. A3, A4 and A5 then run side by side, and A6 and A7 need all three. A8 and A9 need A6, and A10 needs A9. The `part-of` edge and the cells as derived nodes land inside venture graph PR 13, which already owns the element kind, so this plan adds nothing to that sequence and only gives PR 13 more to carry.

Filling the seven new parts for the other twelve functions follows A5 one function a pull request, finance next and products after it, each built by Cursor.

## Open questions

Each has my recommendation, so you only need to answer where you disagree.

1. **What counts as verified on the framework layer?** Most of the 2,017 elements will never have a worked example. I recommend verified means a test or an example business exercises the member, and where none can, built is the ceiling and the cell says so. Otherwise most of the framework could never be complete.
2. **Who writes purpose, outcome and the other new parts?** I recommend an agent drafts them from APQC's names and the sources in the first doc, with provenance, and you review only where you want to. This follows your rule from 2026-12-02 that machines settle labels for now.
3. **Should an incomplete element hold anything back?** I recommend it reports only, with one exception: a worker cannot be activated for an element whose controls cell is not built, because you said controls must be code.
4. **Are the profiles right?** The usual null column above is my first draft. I recommend I put the full profiles table into A1 and you mark it up there, since it is where most reasons come from.
5. **Do dimensions count toward complete?** I treated dimensions as instances of an element, not a part, so a segment or a product does not add a 25th cell. I recommend keeping it that way, so that the anatomy of an element is the same for every business that runs it.

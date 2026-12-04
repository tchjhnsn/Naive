---
type: design
source: Torian, project thread 2026-12-04 (01:58Z, 02:06Z, 02:21Z, 02:31Z, 02:44Z)
created: 2026-12-04T02:50:00Z
ai-model: claude
tags: [naive, elements, apqc, anatomy, venture-graph]
---

# Element anatomy

Torian, 2026-12-04: what a complete element is "is pivotal to the entire functionality of our system." Every element of APQC's framework that Naive carries is stateful about each of its parts. This design says what the parts are, how a cell's state is read, why a cell may be null, what complete means, how parts are counted, what happens when elements overlap, and how a digital worker becomes an element. The decision is EE-302.

## Decision

Option A, chosen by Torian on 2026-12-04. Every element has all 24 parts, so the 2,017 elements of PCF 8.0 have 48,408 cells. A cell is absent, declared, built, verified or not applicable. A not-applicable cell cites a reason that code can check. An element is complete on a layer when every cell is verified or not applicable for an allowed reason.

## The parts

The 24 parts are data in `packages/naive/src/functions/anatomy-parts.json`, in eight groups.

| Group | Parts |
|---|---|
| Identity | identity, purpose, outcome |
| Why | goals and requirements, measures |
| People | accountable owner, roles, performer, stakeholders |
| Agents | orchestrating agent, workers |
| Work | workflows, skills, practices, decision classes, controls |
| Information | inputs and outputs, record types, document kinds |
| Reach | interfaces, applications and tools, service offered |
| Relations | feeds and depends on, external links |

Each part names where the framework layer and the business layer read it, and the element graph nodes and edges its cell is a query over. Purpose, outcome, practices, service offered and external links, and the skill and control facts no other record holds, are record type `element-anatomy`: one record per element, keyed by hierarchy id, under the function that owns the element. An agent drafts the wording and the provenance cites EE-302. Strategy's category 1.0 and process groups 1.1, 1.2, 1.3 and 1.4 are filled. The other twelve functions are not built. Dimensions (segment, product, geography) are instances of an element and not parts, so the anatomy of an element is the same for every business that runs it.

```mermaid
flowchart LR
  pcf["pcf.json: hierarchy id and name"] --> rec["element-anatomy record under its function"]
  rec --> cells["seven cells: built or absent"]
  onet["onet.json"] --> cells
  skill["SKILL.md file exists"] --> cells
  ctl["control catalog: router built"] --> cells
```

## Cells, layers and states

A cell is one part of one element on one layer. The framework layer is what Naive ships. The business layer is what one business has turned on, built and proven.

| State | Framework layer | Business layer |
|---|---|---|
| absent | nothing names the part for this element | the business has nothing for it |
| declared | a definition names it, and what it names does not resolve | the business turned it on, and nothing exists yet |
| built | what it names exists and passes its checker | the record, worker, connection or file exists |
| verified | a test or an example business exercises it | a proven run, a live record a person stands behind, or an active worker shows it in use |
| not applicable | a profile rule says so, cited by id | a profile rule or a person's decision says so, cited by id |

Where no test or example can exercise a framework cell, built is its ceiling and the cell says so.

## Why a cell is null

A reason comes from a closed list:

1. Inherited: the parent holds the part and it applies unchanged.
2. A person performs it: agent, worker and skill parts do not apply.
3. Not used at this level: for example, a task has no workflow of its own (EE-226).
4. Switched off by the business: the function is not in `venture.json` departments, or a person decided it with a reason.

Reasons 1 to 3 are rules in `packages/naive/src/functions/anatomy-profiles.json`. For each part, level (1 to 5) and performer (agent or person) exactly one rule says the cell is required, inherited, not at this level, or not applicable because a person performs it. A null cell cites the rule's id. The profiles are a first draft for Torian to mark up. Reason 4 is the business's departments or a decision record.

## Completeness, grading and counting

An element's grade on a layer is the lowest state among its applicable cells, with the counts beside it. A parent is complete only when its children are. One function enumerates the members of any part of any element, by element, function, level, part and state, on either layer, and counting is the length of what it returns.

## The shape: one graph, cells as queries

Two shapes were compared under pstack's architect skill. One gave each part its own reader over the venture's files. It would read workflows, roles and record types a second time beside the element graph, so two pieces of code would own the same facts. The chosen shape keeps one owner. `packages/naive/src/engine/element-graph.ts` already holds elements, workflows, routes, record types, documents and roles with contains, performs, writes, reads, raci and produces edges. The anatomy adds the node kinds it lacks (skill, measure, decision class, tool, worker, control, practice) and their edges, and a cell is a query for an element's neighbours along its part's edges. Venture graph PR 14, which builds one edge list, takes these node kinds over, and the element kind of venture graph PR 13 carries the cells as derived part nodes `element/<id>#<part>` with a `part-of` edge that raises only a note.

```mermaid
flowchart TD
  fw["framework sources: pcf.json, roles, workflows, skills, data model, catalogs"] --> g["element graph: one owner of the facts"]
  biz["business records: assignments, workers, runs, connections, provenance"] --> g
  prof["anatomy-profiles.json: one rule per part, level and performer"] --> c
  parts["anatomy-parts.json: 24 parts, each with its edges"] --> c
  g --> c["cells: members, state, reason"]
  c --> grade["grade, roll up, count"]
  c --> w["the worker is the element: reach, skills, classes from its cells"]
  w --> ctl["controls in code: router (built), harness (printed), OS sandbox (designed, naive#326)"]
```

## Overlap

One accountable element and one writer per record type. Other elements are consulted or informed and reach it through a handoff. Work across elements goes to the lead whose portfolio holds them, which may merge roles into a temporary role (EE-235). An overlap no rule settles is filed as an open decision, as a source-of-truth tie is (EE-042).

## The worker is the element

A worker deployed for an element takes its identity. Its write reach is the element's record types and routes, its brief loads the element's skills, it recommends and raises the element's decision classes, and it runs under the element's controls. Where the role and the element disagree, the narrower holds. A worker is not activated for an agent-performed activity whose controls cell is not built.

## Controls are code

A control is enforced, never asked for. The router enforces reach, the gate, decision classes, the one-writer rule and the prerequisite lock, and is built. The harness settings from `naive sandbox` deny direct writes; installing them is not built. An operating system sandbox policy generated from the element is designed in naive#326 and not built. Every step names its engine (EE-254), and the preference is code, then judge, then generate, then person.

## Build plan

| # | Pull request | Proof |
|---|---|---|
| A1 | parts and profiles as data, their schemas and `check-anatomy.ts` | the check passes on the files and fails on each broken copy |
| A2 | pure cells, grade and count | unit tests over every state and reason |
| A3 | the missing node kinds and edges in the element graph, per-element cells as queries | `naive anatomy show 3.5.1.6` matched to a fixture |
| A4 | per-function cells with the inherited rule | level 4 cells cite the inherited rule |
| A5 | the `element-anatomy` record type for the seven new parts, strategy filled | strategy's cells read built |
| A6 | the business layer, `naive anatomy show, count, gaps`, two read routes | counts on the coaching example |
| A7 | `check-anatomy.ts` over cells, `--complete`, in `naive check` | each failure on a broken copy |
| A8 | the overlap rule | one decision filed, none on a rerun |
| A9 | `element` on a worker, reach and brief from its cells | a write outside the element is refused |
| A10 | `naive sandbox --element` | settings match a fixture |

A5 is built for strategy: category 1.0 and process groups 1.1, 1.2, 1.3 and 1.4, record type `element-anatomy`, route `system/element-anatomy`.

The other twelve functions are not built. A2, A3, A4, A6, A7 and A10 are built by Cursor from issues. The other functions' new parts follow A5 in dependency order, finance then products.

## Sources

APQC PCF 8.0 and Open Standards Benchmarking; TOGAF capability maps and ArchiMate relations (gated, rows citing them unconfirmed); BIZBOK; SCOR; ITIL 4; COBIT 2019; ISO/IEC 33020 process capability; RACI; O*NET; BPMN; the A2A AgentCard and the MCP tools specification; agent design guides from OpenAI, Microsoft and Anthropic. The research and the options compared are in the Claude doc "What makes a Naive element complete".

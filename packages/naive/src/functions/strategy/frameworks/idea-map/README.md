---
type: framework
source: hybrid
created: 2026-10-28T19:44:02Z
ai-model: claude-opus-5.5
tags: [everything-ecosystem, purpose, idea-map, idea-graph, routing, kanban, typesafe, jev]
description: "From an idea dump to next steps: how Naive parses the dump (Jev), structures it as an idea graph, routes each idea to its destination in the framework, and shows the destinations and the decision docket as Kanban boards. Version 0.1.0, unevaluated."
---

# From an idea dump to next steps

In the box the idea map sits before the graph: it structures a founder's dump into an idea graph and routes each idea to the destination in the framework it belongs to.

Version 0.1.0, ours and unevaluated (EE-059, EE-060, EE-061). Each step has its own payoff for the founder, so each is worth doing before the next exists.

| Step | File | What the founder gets | Command |
|---|---|---|---|
| Idea dump | `purpose/ideas/dump.md` <!-- claim-ok: a path in the venture --> | Everything out of their head, kept verbatim | (the founder writes it) |
| Idea map | `purpose/ideas/map.mdx` <!-- claim-ok: a path in the venture --> | Their ideas on one canvas, by pillar and department: strengths and gaps at a glance | `purpose/ideas` |
| Idea graph | `purpose/ideas/graph.json` | Structure on the same ideas: what builds on what, what to develop next, what moves in order and what moves on its own | `purpose/ideas/graph` |
| Idea routes | computed, not stored | Next steps: each idea at its destination in the framework, each destination with the one step that moves it | `purpose/ideas/routes` |

The dump and the map stay loose: no decisions. Decisions begin where the routes reach the framework. Time-based roadmaps come later (deferred for the hackathon, 2026-10-28).

## Where things are

| Path | Holds |
|---|---|
| [`ideamap.ts`](./ideamap.ts) | The map: `split` cuts the dump into ideas, `request` builds the one judge request from them, `fromAnswers` turns its answers into tags, and `render`, `parse` and `clean` write and read the `.mdx`. `CONVENTIONS` and `DUMP` and `MAP` are read from here. |
| [`graph.ts`](./graph.ts) | The graph: `build` and `diff` over the ideas, a Merkle DAG whose id hashes an idea's text and the ids it builds on, and `check <ideas folder>` over a folder of idea records. `ORDER` supplies the edges when no judge answers. |
| [`route.ts`](./route.ts) | The routes: each tagged idea at the records it feeds, each destination with its stage and its one next step. |
| [`conventions.json`](./conventions.json) | The conventions as data: the tagging line, the pillars, the departments, the record destinations with the route and decisions each settles, the caps and the guidelines every request carries. |
| [`idea-map.questions.json`](./idea-map.questions.json) | The tagging questions and their line (detector `idea-map-tag`, EE-253). |
| [`idea-graph.questions.json`](./idea-graph.questions.json) | The dependency and concreteness questions and their line (detector `idea-graph`). |
| [`test.ts`](./test.ts) | The tests: ideas stay verbatim, tags stay within the conventions, the `.mdx` round-trips, and the relation table, the schemas and Lean name the same relations. The judge's answers are a fixture, so no request leaves the machine. |

## 1. Parsing the dump (Jev)

The rules travel with every Jev request as `state.guidelines` (`conventions.json` `guidelines`). A request names no model (EE-252): the judge behind `NAIVE_JUDGE_CMD`, or the host's judge hook, picks and pins it. The questions are data (EE-253): `idea-map.questions.json` holds the tagging questions and the 0.8 line (detector `idea-map-tag`), and `idea-graph.questions.json` the dependency and concreteness questions and the 0.5 line (detector `idea-graph`). `packages/naive/src/checks/check-judges.ts` holds each line equal to its detector's; the tagging line is also `threshold` in `conventions.json`.

- **The dump is the founder's, not a prompt.** Every idea stays verbatim. Naive never rewrites, merges or summarises an idea; the `ideas_verbatim` eval checks it.
- **One line or bullet is one idea.** A heading names a section. A hard-wrapped continuation joins its line. A paragraph over 200 characters is split into sentences, grouped under 160, never reworded.
- **Tag by what an idea is mainly about.** Jev answers one typed question per idea, per department, per record ("Is the idea … mainly about …?"). An idea keeps at most two departments and three records, each at or above 0.8, strongest first. Its pillar follows its first department.
- **Existing means the founder's own.** An idea "exists" only if the founder or their team has built, launched or sold it. A competitor's product does not count.
- **Untagged ideas stay loose.** They stay on the map. They are never forced into a record.
- **Without Jev,** an agent tags with the same vocabulary. Unknown tags are dropped.

## 2. Dump to graph

- **An idea builds on another only when it needs that idea's answer first.** Jev answers one question per ordered pair of ideas, with a bar of 0.5. Without Jev, Naive's record order supplies the edges (`ORDER` in `graph.ts`).
- **The graph stays acyclic.** Edges are added strongest first, an edge that would close a cycle is dropped, and only direct dependencies are kept (transitive reduction). A dependency given twice, as when an idea states a `builds-on` that the convention or Jev also gives, is one edge, so the hashes and the root do not change.
- **It is a Merkle DAG.** An idea's hash covers its text and the hashes of what it builds on, so a change upstream changes every hash below it.
- **Signal.** Each idea is weighted by what the phase needs of its records (0.35), how much builds on it (0.25), how concrete it is (0.25) and how much of the dump circles it (0.15).
- **Lanes.** Ideas tied by dependencies form a lane that moves in order. An idea tied to nothing moves on its own.
- **Typed edges.** Every edge carries a `relation`. A dependency is `builds-on`. An idea may also state relations of its own, as an idea record does (`relations: [{ relation, to }]`). An edge reads "the idea at `to` relates to the idea at `from`", so its arrow points at the idea that states the relation, the way a dependency always has. Only `builds_on` edges shape the hashes, depth and lanes. The other relations ride along as stated.

### Typed relations

Idea records (`packages/naive/src/records/founder-idea.schema.json`, at `people/<person-id>/ideas/<id>.json`, EE-114) carry an importance, typed relations and one scope. The closed set lives in `packages/naive/src/terms/relations.ts`, and each relation maps to the standard vocabularies:

| Relation | Between | SKOS | PROV-O | DCMI Terms | AIF | IBIS |
|---|---|---|---|---|---|---|
| `broader` | ideas | `skos:broader` | | | | specializes |
| `narrower` | ideas | `skos:narrower` | | | | generalizes |
| `related` | ideas | `skos:related` | | `dcterms:relation` | | |
| `part-of` | ideas | | | `dcterms:isPartOf` | | |
| `derived-from` | ideas | | `prov:wasDerivedFrom` | `dcterms:source` | | |
| `builds-on` | ideas | | | `dcterms:requires` | | |
| `supports` | ideas | | | | RA-node (inference) | supports |
| `contradicts` | ideas | | | | CA-node (conflict) | objects-to |
| `creates` | idea to scope | | | | | |
| `amends` | idea to scope | | | | | |
| `appends-to` | idea to scope | | | | | |
| `derives-from` | idea to scope | | `prov:wasDerivedFrom` | | | |

`broader`, `narrower`, `related`, `part-of` and `derived-from` are the noun relations of preserved PR 157 (EE-103). An empty cell means the vocabulary has no counterpart.

Every relation check runs through the EE-095 term engine, as the term typed-link (`packages/naive/src/terms/terms.ts`). The term fails on any of four things:

- a name outside the closed set, or one used for the wrong kind of target;
- an idea that relates to itself;
- a target that does not exist (a scope the idea `creates` may be one the catalog does not list yet);
- a cycle through `broader` (with `narrower` read backwards), `part-of` or `builds-on`.

`packages/naive/lean/Naive/Terms.lean` proves three facts about the relation table that reading `narrower` backwards relies on. Inverses come in pairs, a relation and its inverse share one order, and each order is a relation read forward. No Lean theorem covers a graph of links or the cycle search itself. `test.ts` tests those through the check command, and keeps the schemas, the table and Lean naming the same relations.

`node graph.ts check <ideas folder>` checks a folder of idea records and exits 1 on any problem, naming each one. Each record's id must match its file name, so no two records share an id, and a relations entry that is not an object is named. A `<id>.profile.json` beside an idea is that idea's profile (`idea-profile`, EE-279) and not an idea of its own, so check skips it; read as an idea it would carry the idea's own id and be reported as a second record holding it. `build` refuses ideas whose stated relations fail. The term engine loads only when an idea states a relation, so a process that imports `graph.ts` for its constants, such as the router, does not load it. Where the engine cannot load (Node before 22.18, or a copy under `node_modules`), check and build refuse every stated relation.

```mermaid
flowchart LR
  R["idea records: relations and scope"] --> F["facts: ideas, scopes and typed links, by number"]
  T["packages/naive/src/terms/relations.ts: the closed set"] --> TL["term typed-link"]
  F --> TL
  TL -->|"passes"| G["graph.json: typed edges, builds-on shapes the DAG"]
  TL -->|"fails T1 to T4"| X["check exits 1 and names each problem; build throws"]
  L["packages/naive/lean/Naive/Terms.lean"] -->|"inverse and order theorems"| TL
```

## 3. Graph to routes

Every tagged idea goes to the records it feeds. A record is a destination: the problem, who it is for, products, the core promise, vision, the solution, go to market, pricing, the team, alignment and brand. The routing table is `conventions.json` `records`: each entry has a title, the route that writes the record, and the decisions it settles (foundation statements and Naive's product and team questions). Any decision an agent proposed about that record also belongs to it.

`route.ts` reads the record types from the data model through [`packages/naive/src/records`](../../../../records/README.md), and `test.ts` reads the idea and graph schemas the same way.

A destination's stage comes from the framework's own state, never from a guess:

| Stage | When | Next step |
|---|---|---|
| Routed | The destination has ideas, and nothing has been drafted or proposed for it | An agent drafts the record from those ideas. The draft waits for the founder. |
| Drafted | An agent's draft or wording waits for the founder | The founder accepts, confirms or approves it (about a minute) |
| Your decision | A decision only a person can make, with no draft | The founder decides, in their own words |
| Waiting | Another decision holds it, or its phase has not come | Nothing until the holder settles |
| Done | The record is written and nothing about it is open | None |

A destination moves **in order** when it sits on the fail-closed path or its ideas share a lane that builds in order. Its number is its place in Naive's record order. It moves **on its own** when its decisions fail open (the team question) or its ideas stand alone.

## 4. Routes to the decision docket

The docket is every open decision, staged the same way and ranked as before (EE-057).

- **Traced to ideas.** Each decision traces back to the ideas it comes from: its own `ideas` field (decision records, EE-061), the `i-NN` ids its question and answer cite, or else its destination's ideas.
- **Agent proposals must carry `ideas`.** The `decisions_traced` eval checks that every agent proposal cites ideas that exist.

## The boards

`node packages/naive/src/interfaces/demo/board.ts` serves four pages:

- `/map`: the idea map;
- `/graph`: the idea graph;
- `/kanban`: the destinations and the docket as Kanban boards;
- `/`: the decision board.

The map and the graph use React Flow, because their value is structure on a canvas. The Kanban boards are plain columns: a board is a list per stage, and dragging a card would bypass the framework, since cards move only when the founder or an agent does the step.

## Time

Code here reads business time from the one clock, `packages/naive/src/platform/clock.ts` (`now`, `nowMs`, `nowIso`), so `NAIVE_NOW` pins it for a simulation or a test, and reads `wallClock()` only for elapsed time, timeouts, lock staleness and unique names (EE-281). `node packages/naive/src/checks/check-clock.ts` fails on a direct read of the system clock.

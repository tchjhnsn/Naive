# The workspace as GitHub for a business's knowledge work

Status: proposed, for Torian to decide. Written 2026-11-30 from the workspace prototype (site route `/workspace`, PRs #281 to #286) and what Naive already holds.

## 1. The idea

A business keeps its knowledge work the way a software team keeps code: in repositories with history, review, checks and owners. The business is the organization, each function is a repository, and every artifact a person or a digital worker makes is a file in one, with a recorded change for every edit.

Naive already has most of the machinery. What is missing is the product surface over it and a published contract between the two.

| GitHub | What Naive already has | Where |
|---|---|---|
| Organization | Workspace, holding businesses | `naive-workspace.json`, scope `global` (EE-264) |
| Repository | A function's package inside a business, `src/<function>/` in the src layout | `naive upgrade --layout src` (EE-118 step 8) |
| File | A record (JSON, validated by its schema) or a rendered document | 180 `*.schema.json`, `documents.json` |
| Commit and history | A hash-chained provenance line per write, with the bytes in the blob store | `provenance.jsonl`, `check-provenance.ts` (EE-031) |
| Pull request | A held draft, or a decision with candidates that a person merges | gate drafts, `mentura merge`, candidates (EE-211) |
| Branch protection, CODEOWNERS | Gate rules, decision rights, delegation, element owners | `gate.ts`, `check-delegation.ts`, `naive owners` (EE-187) |
| CI checks | `check-*` checkers, run proof, artifact lint | `naive check`, `naive runs verify` (EE-227) |
| Issues | Decisions, bugs, handoffs | `decisions/`, `product/bugs/[id]` |
| Projects | Time boxes, goals, the portfolio | `operations/time-box/[id]` (EE-186), goals (EE-210) |
| Releases | Releases, the frozen static shell | `router/orchestration/releases.ts` |
| Clone, push, pull | Offline sync with a host | `naive sync` (EE-178) |
| Actions | Workflows run by function agents and digital workers | `naive workflow run`, `naive loop` (EE-183, EE-235) |

```mermaid
flowchart LR
  Org[Organization: the business] --> Repo1[Repository: Strategy]
  Org --> Repo2[Repository: Marketing and sales]
  Repo2 --> Rec[Records: data tables]
  Repo2 --> Doc[Documents: rendered from records]
  Rec --> Hist[History: provenance lines]
  Rec --> CR[Change requests: drafts and decisions]
  CR --> Checks[Checks and gate]
  Checks -->|a person merges| Rec
```

## 2. Corrections already made

- People are not digital workers. The People tab lists humans; Digital workers is its own tab (PR #286).

## 3. Enhancements, in the order I would build them

1. **Data tables.** Every collection of records of one type is a table. Columns come from the record type's JSON Schema, so no table is designed by hand: a string is text, an enum is a select, a `$ref` to another record type is a link, a date is a date, an array of refs is a multi-link. Sorting, filtering, grouping and a record detail panel come with it. This is the first build because every other view sits on it.
2. **Saved views.** A view is a saved query over one record type: its filters, sorts, grouping, visible columns and layout. Layouts: table, board (grouped by a select, as the portfolio Kanban already is), gallery, calendar (by a date field) and timeline (start and end dates). Views by phase, which the prototype already has, become saved views over a `phase` field rather than a special case. A view is itself a record, so it has history and owners like everything else.
3. **The artifact catalog from real data.** Each function lists what can be made in it from two sources Naive already keeps: its record types (`data-model.json`, field `function`, 198 entries, each master, reference, transactional or derived) and its document kinds (`documents.json`, 15 kinds, each naming the records its sections read and, with `made_by`, the role that makes it). A digital worker's catalog is the slice its role names in `artifacts` (EE-238). The prototype's hand-written catalogs go away.
4. **Document view.** A document kind renders from records, section by section, each section citing the record and field it came from, with holes shown as holes (EE-218). The view shows the rendered reading copy beside its sources, and the ladder: reading copy, then slides or an interactive page, then live, each rung needing the one below approved.
5. **History and change requests.** Every record and document gets a History tab (its provenance lines, who wrote each version, a diff between any two) and a Changes tab (held drafts and open decisions over it, with candidates side by side). Merging is a person's action, as it is now.
6. **Checks as status.** Each record shows whether its checks pass, the way a commit shows CI status: schema, cross-file rules, artifact lint, run proof.
7. **Charts.** A chart is a saved view plus a chart spec. I would store the spec as Vega-Lite, an open grammar for charts, so it is data and not code.
8. **Function ids from Naive.** The prototype's function list is made up. Naive's 13 functions are in `departments.json` (strategy, products, marketing-and-sales, supply-chain, service-delivery, customer-service, human-capital, it, finance, assets, risk-and-compliance, external-relationships, capabilities). The workspace should use them, which also replaces the separate Marketing and Sales repositories with one, as APQC has it.

## 4. The contract between the back end and the front end

The front end never reads files. It talks to one HTTP API, and the API's contract is generated, not written by hand, so it cannot drift from the records.

**Standards.**

- OpenAPI 3.1 for the HTTP API. OpenAPI 3.1 uses JSON Schema 2020-12, the dialect Naive's record schemas are written in, so each record schema drops into the spec as a component.
- JSON Schema for every record body, as now.
- AsyncAPI 3 for the change feed, so the front end can update live when a worker writes.
- MCP for agents, which Naive already serves; the HTTP API and MCP stay two doors onto the same router.
- RFC 9457 problem details for errors, so a refusal from the gate (and its reason and hint) arrives in one shape.

**What exists.** `packages/naive/src/interfaces/api/server.ts` already serves the router over HTTP: the route table, a venture overview, read and write of any record, a Markdown view, a layout, checks and command routes. It is local only and has no authentication, and every caller is treated as an agent.

**What the workspace needs added**, each generated from the route table and data model:

| Endpoint | Purpose |
|---|---|
| `GET /openapi.json` | The contract itself, generated by a new `naive openapi` command from the route table and schemas |
| `GET /ventures/{v}/types/{recordType}/schema` | Columns for a table, from the record's JSON Schema |
| `GET /ventures/{v}/{collection}?filter=&sort=&page=` | A collection as rows, with paging, for tables and views |
| `GET /ventures/{v}/{route}/history` | Provenance lines for a record, newest first |
| `GET /ventures/{v}/{route}/history/{a}..{b}` | A diff between two versions |
| `GET /ventures/{v}/{route}/changes` | Held drafts and open decisions over a record |
| `GET, PUT /ventures/{v}/views/{id}` | Saved views as records |
| `GET /ventures/{v}/catalog?function=&role=` | What can be made, from the data model and the document catalog |
| `GET /ventures/{v}/events` (server-sent events) | The change feed, described in AsyncAPI |

**Who is acting.** Today the actor comes from a header and the API trusts it. The workspace needs real identity before it leaves one machine: a person signs in, a digital worker acts under its worker record (EE-235), and the router checks reach as it does now. In hosted mode (`NAIVE_RUNTIME=hosted`) the host supplies identity; that host is Mentura's job, not Naive's.

**Type safety on the front end.** `naive typegen` and `record-types.ts` already generate TypeScript types from the schemas. The front end generates its API client from `openapi.json`, and the prototype's mock data is replaced by fixtures from Naive's example ventures, so the UI is built against the same records the API will return.

```mermaid
sequenceDiagram
  participant UI as Workspace UI
  participant API as HTTP API (OpenAPI 3.1)
  participant R as Router
  participant G as Gate and checks
  participant S as Records and provenance
  UI->>API: GET collection with filter and sort
  API->>R: read
  R->>S: records
  S-->>UI: rows, typed by the record schema
  UI->>API: PUT a record as a person or a worker
  API->>R: write with actor
  R->>G: gate, reach, schema
  G-->>R: live, held as a draft, or refused with a reason
  R->>S: write and provenance line
  S-->>UI: change event on the feed
```

## 5. Build plan

Each step is one pull request a verifier can check.

1. `naive openapi`: generate OpenAPI 3.1 from the route table and record schemas, with a test that every route and every schema appears, and serve it at `GET /openapi.json`.
2. Collection reads with filter, sort and paging, and the schema endpoint, with tests against the example ventures.
3. A data table component driven by a record schema, built against fixtures from the example ventures, with the column type mapping above and a record detail panel.
4. Saved views as a record type, with table and board layouts first.
5. The artifact catalog endpoint and the catalog view, replacing the prototype's hand-written catalogs.
6. History and diff endpoints and the History tab.
7. Changes (drafts and decisions) and the Changes tab, with merge left to a person.
8. The change feed over server-sent events, described in AsyncAPI.
9. Document view with sources beside the rendered copy.
10. Gallery, calendar and timeline layouts; charts with Vega-Lite.

```mermaid
flowchart TD
  A[1 OpenAPI contract] --> B[2 Collection reads and schema]
  B --> C[3 Data table component]
  C --> D[4 Saved views]
  B --> E[5 Artifact catalog]
  B --> F[6 History and diff]
  F --> G[7 Change requests]
  B --> H[8 Change feed]
  D --> J[10 More layouts and charts]
  E --> I[9 Document view]
```

## 6. Decisions for Torian

1. **Where the product UI lives.** Naive's AGENTS.md says Mentura's console belongs in everything-ecosystem and Naive names no console module. The prototype sits in Naive's site as a sketch. I recommend the contract work (steps 1, 2, 5, 6, 7, 8) goes in Naive, because it is the framework's API, and the UI (steps 3, 4, 9, 10) goes in the Mentura console, built against the generated client.
2. **Identity before hosting.** The local API trusts a header. I recommend not exposing it beyond one machine until the host supplies identity.
3. **Function ids.** I recommend the workspace switch to Naive's 13 function ids now, before more UI is built on the made-up list.
4. **The first table.** I recommend starting with a record type that has real rows in the example ventures and a clear owner, such as marketing messages or product capabilities, so the table is judged on real data.

## Sources

- OpenAPI Specification 3.1.0, which adopts JSON Schema 2020-12.
- AsyncAPI Specification 3.0.
- RFC 9457, Problem Details for HTTP APIs.
- Vega-Lite, a grammar of interactive graphics.
- Naive: `data-model.json`, `documents.json`, `departments.json`, `interfaces/api/server.ts`, and the decisions named in each row.

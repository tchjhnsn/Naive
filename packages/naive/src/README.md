# src

Up: [naive](../README.md)

## What this is

The box, in code. `records/` defines the node kinds, `engine/` holds the lifecycles on them, `router/` is the one write path, `platform/` the version-controlled store underneath, `phases/` and `functions/` the business and the elements inside it, and `interfaces/` the surfaces that read the graph.

Naive's code in units (EE-118 step 5). Each unit imports only the units below it: core, then records, then terms and store, then platform, then engine, then checks, then router, then interfaces. functions holds the 13 function modules (step 7), and phases the five phase modules (EE-126), which import only core. roles holds the role library, whose `role.ts` programs import core and checks (EE-237). `node scripts/dependency-rules.ts` enforces the order and fails on a new import cycle between units.

## Where things are

| Path | Holds |
|---|---|
| [`checks/`](./checks/README.md) | The checkers and lints run against a workspace or the repository. |
| [`core/`](./core/README.md) | Shared helpers below every other unit: venture paths, provenance, action scope. |
| [`engine/`](./engine/README.md) | What a venture's records mean and do: init-venture, need-now, decisions, upgrades and migrations. |
| [`functions/`](./functions/README.md) | One module per function of a venture, the 13 in `functions/departments.json` (EE-047, EE-115). |
| [`interfaces/`](./interfaces/README.md) | The CLI, MCP server and local API over the router, the skills, harness adapters and the operator console. |
| [`platform/`](./platform/README.md) | The record store, layer A: offline sync's merge, access, the clock, redaction and the store integrity checks. It imports only core, records and store. |
| [`phases/`](./phases/README.md) | One module per lifecycle phase: its stage gate, exit evidence, active workflows and function weights (EE-126). |
| [`records/`](./records/README.md) | The record types, the data model, the resolver and the route table. |
| [`roles/`](./roles/README.md) | The role library: one role per entry, person or agent, with its skill and its check program (EE-229, EE-237). |
| [`router/`](./router/README.md) | The routes' actions, shared by every interface (EE-030, EE-032). |
| [`store/`](./store/README.md) | The connectors a venture's records are read and written through (EE-037). |
| [`terms/`](./terms/README.md) | The EE-095 term engine, the ontology and the operating rules. |

```mermaid
flowchart BT
  core --> records
  core --> phases
  phases --> engine
  records --> terms
  records --> store
  terms --> engine
  store --> platform
  platform --> engine
  store --> engine
  engine --> checks
  checks --> router
  checks --> roles
  router --> interfaces
```

Two folders here are mostly data the units above read: `functions/`, one module per function with its agent, workflows, decision matrix and skills, and `roles/`, one folder per role with its `role.json` and SKILL.md.

# Layer inventory of Naive (evidence for the top-down reorganization)

Read-only inventory of tchjhnsn/Naive at origin/main fa6c4588, taken 2026-11-30. Layers: A record store platform, B Naive framework, C harnesses, D agents (docs/design/TOP_DOWN_REORGANIZATION_2026-11-30.md). Method: `node scripts/dependency-rules.ts --graph` for the unit graph (it reports no cycles), plus a file-level graph built with that script's own import parser (relative imports that resolve to a file; type-only imports excluded). **Every layer label on a single file is a judgment from its header comment and README, not something the repo states.** The wrong-way counts depend on those labels.

## Unit graph

```
frameworks -> src/core (1)
packages/create-venture -> src/core (2)
src/checks -> core 158, engine 109, records 65, store 9, terms 6, phases 2, frameworks 1
src/engine -> core 375, records 90, store 35, phases 9, frameworks 4
src/functions -> engine 24, core 14, records 5, terms 4, store 2, phases 1
src/interfaces -> engine 127, router 100, core 79, store 16, functions 13, records 11, checks 10, frameworks 1
src/phases -> core 2
src/records -> core 4
src/roles -> core 2, checks 1
src/router -> engine 94, core 73, records 17, store 9, checks 1, functions 1, terms 1, frameworks 1
src/store -> core 25, records 3
src/terms -> records 4, core 3
```

`core`, `records` and `store` are already clean at unit level. The rest of layer A is mixed into `engine`, `router` and `checks`, which the unit check cannot see inside.

## Folders by layer

| Path | Layer | Notes |
|---|---|---|
| `agents/` | D | Naive's own roles and the chief of staff |
| `beta/` | C | Plugin beta unlock order |
| `frameworks/` | B | telos, ambition-tier; imported by `router/router.ts` (A) |
| `packages/create-venture/` | C | Imports `core` only |
| `schema/` | A | Re-export of `core/venture-paths.ts` |
| `site/` | C | Docs and marketing; serves the CMS system |
| `packages/naive/lean/` | B | Lean proofs |
| `packages/naive/library/` | B | 30 venture packages (customers, deals, sales, support, finance, money, people, supply-chain and more) and patterns: the closest thing to system starter packs |
| `packages/naive/template/` | B | Venture scaffold |
| `src/core/` | mostly A | Provenance chain, blobs, rechain, sync command, runtime, effect; `guardrails.ts -> judge-questions.ts` is A to B |
| `src/store/` | A | Connectors, `record-write.ts`, `as-of.ts`; clean |
| `src/records/` | mixed | A mechanism (index, validate, routes, types); system content (198 record types); `routes/routes.ts` names 40 command routes and reads B catalogs |
| `src/engine/` | mixed | About 180 files across A, B and C |
| `src/engine/agents/` | D | Plus `roles.ts`, the role library loader, which is B |
| `src/router/` | mixed | The store's write path plus B write rules |
| `src/checks/` | mixed | Store integrity checks and framework rule checks |
| `src/interfaces/` | mixed | `api/` is A (the service boundary), the rest C |
| `src/phases/`, `src/terms/`, `src/functions/`, `src/roles/` | B | The 13 function modules hold most system content |

## Engine files that belong to the store (A)

Sync (`sync`, `sync-apply`, `sync-conflicts`, `sync-credentials`, `merge`); gate (`gate`, `gate-service`, `gate-drafts`, `access`, `naive-config`, `use-model`); freshness and time (`freshness`, `stale`, `caching`, `clock`); hygiene (`redact`, `screen`, `run-chain`); runtime and schema evolution (`effect-pin`, `upgrades`, `upgrade-venture`); container (`structure`, `workspace`). Harness files in engine (C): `adapters`, `beta-gate`, `telemetry`, `trace-cli`, `transcripts`, `start-release`, `release-read`, `venture-program`.

## Checks

Store integrity (A): `check-records`, `check-provenance`, `check-traces`, `check-record-paths`, `check-direct-writes`, `check-write-scope`, `check-private`, `check-sources`, `check-where-used`, `check-config` (which imports 9 B modules). Mixed: `check-data-model`, `check-runs`. Everything else is a framework rule check (B), including the system lints (`lint-finance`, `lint-money`, `lint-customers`, `lint-people`, `check-team`, `check-publication`, `check-brand` and others).

## Wrong-way imports at file level

A to B 57, A to C 3, A to D 2, B to C 8, B to D 44.

- A to C: `engine/upgrades.ts -> engine/adapters.ts`, `engine/workspace.ts -> core/code-over-docs.ts`, `router/router.ts -> engine/beta-gate.ts`.
- A to D: `router/gate-hooks.ts -> engine/agents/reach.ts`, `router/router.ts -> engine/agents/workers.ts`.
- A to B: `router/router.ts` alone has 17 (goals, version-scopes, bets, target, pre-registration, handoff claim and brief, brand, visibility, research programs, venture core, canonical, workspace rules, recipes, decisions, time-box span, check-public, the telos adapter); `router/writes.ts`, `router/package-routes.ts`, `router/gate-hooks.ts`, `orchestration/triggers.ts`, several engine A files (through `decisions`, `packages`, `kits`, `detectors`, `workspace-rules`, `calendar`, `canonical`, the judge protocol) and `checks/check-config.ts` (9).
- B to D: 22 of 44 point at `engine/agents/roles.ts`; the rest are real calls into `function-spec`, `brief`, `run`, `workers`, `reach`, `assignments` and `lead-spec`.

## Coupling that is not an import

- `core/provenance.ts` spawns `router/orchestration/triggers.ts` after every write.
- `core/venture-paths.ts` hardcodes the 13 functions, the package-to-function map, delegation and the template path.
- `records/routes/routes.ts` points at framework command scripts and reads framework catalogs.
- `core/scripts.ts` finds scripts by file name across all units.

## Systems already present in the function modules

| System | Record types | Workflows | Missing |
|---|---|---|---|
| CRM | customer, deal, opportunity, account, competitor, investor | marketing-and-sales 3-5-1, 3-5-2, 3-5-3, weekly pipeline review | party (PR #293), CRM activity |
| KMS | decision, decision-record, design-document, knowledge-sources, glossary, ontology, reference | capabilities 13-5 and 13-6 | knowledge page |
| Project tracker | product-capability, version-scope, bug, goal, requirement, handoff, time-box | capabilities 13-2, weekly product review | epic and story |
| Service desk | support-policy, support-case, bug | customer-service case triage, 6-2-2, 6-2-3 | none |
| HR and applicant tracking | people, team-plan, founder, role, worker | human-capital 7-2, 7-3-1, quarterly team review | candidate |
| CMS | marketing-message, marketing-content, sitemap, brand, design system, publication policy, release | site-copy, site-documents, capabilities 13-6 | none |
| Finance | budget, spend-register, money-account, ownership, fixed-asset, lease | finance 9-*, monthly spend review | invoice, ledger entry |
| Supplier management | supplier, purchase-order | supply-chain 4-2-3, 4-2-4, 4-2-5, monthly supply review | none |
| Token budget | none (workspace prototype only) | none | all of it |

## Biggest obstacles to a separate record store package

1. `router/router.ts` hardcodes framework write rules (17 B edges, plus C and D).
2. Decisions are the store's escalation channel but live in B.
3. The gate's config pulls in B (detectors, workspace rules, prerequisites, reach).
4. The route table and path layer know the framework's modules and constants.
5. A hidden runtime edge: provenance spawns the framework's triggers.
6. A files sit inside mixed folders, so today's check cannot enforce the direction.
7. Moves change `naive-framework/src/<unit>/<file>` import paths for outside callers such as Mentura.
8. Store types and system types share one data model.
9. The cache and write check depend on the judge protocol.
10. The role library loader is misfiled under agents, and B workflow code calls D directly.

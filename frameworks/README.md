# frameworks

Up: [repository](../README.md)

## What this is

A framework for thinking adds no node kind to the venture graph and no record type. It is a way of reading nodes a business already has: each one maps its own vocabulary onto the canonical goal, requirement, exit criterion and constraint records through an adapter.

Frameworks for thinking.

Naive's schema is opinionated and stable. A framework for thinking (the telos, ambition tiers, later OKRs, Lean Canvas, Jobs to Be Done, org-chart models) is a swappable package of questions, vocabulary, a template and an adapter that reads and writes the canonical records. It never changes the schema (Torian, 2026-10-30).

| Path | Holds |
|---|---|
| `<id>/framework.json` | The framework (`packages/naive/src/records/framework.schema.json`): vocabulary, frames, template, skill, adapter, and `maps_to` from each framework field to a canonical route and field |
| `<id>/adapter.ts` | Maps the framework's own vocabulary onto the canonical records: it reads the framework's old record as a fallback before migration, and renders the framework's view from canonical records |

An adapter reads a file only where it must. `telos/adapter.ts` finds and reads an unmigrated `telos.json` and the canonical collections itself. `ambition-tier/adapter.ts` reads nothing: both directions are pure, and the one caller, [`packages/naive/src/engine/canonical.ts`](../packages/naive/src/engine/README.md), hands it the venture record it has already read through `ventureFile`, which is what finds a hidden venture's copy.

Canonical records: `foundation/goals/<id>.json`, `foundation/requirements/<id>.json`, `foundation/exit-criteria/<phase>.json`, `foundation/constraints.json`. Core code reads them through `packages/naive/src/engine/canonical.ts`. `node packages/naive/src/engine/check-frameworks.ts` fails when a `maps_to` targets a non-canonical route, or when core code reads a framework-only field (`telos.json`, `ambition`) outside the adapters, the migration and the fallback.

Skills stay at their layer paths (`packages/naive/src/functions/strategy/skills/telos/`, `packages/naive/src/functions/strategy/skills/ambition-tier/`); the framework names them.

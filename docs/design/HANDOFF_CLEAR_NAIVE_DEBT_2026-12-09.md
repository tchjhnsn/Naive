# Handoff: Clear all of Naive's debt (unit waves)

Source thread: "Clear all of Naive's debt" (stopped by usage limit 2026-12-09 ~02:08Z).

## Goal
Bring every debt ledger to zero, per the debt plan, sections 1, 5 and 8: `checks/effect-foundation.json` empty, `checks/graph-coverage.json` holds only the 25 valid-class entries, `scripts/layer-rules.json`, `platform/direct-writes.json` and `scripts/stack-rules.json` empty, no `.mjs` outside `repos/`, `check-not-built.ts` passes with an empty ledger (or only lines Torian struck).

## Current state
- Merged: V4 not-built check (#453), V3 Effect codemods (#461).
- Open, shards green, final `test` refused by billing: V2 process service #456, V5 propagation, replay and checkpoint cache #462, V1 record transitions block and generic record kind #477.
- Open unit PRs: #504 store (L1 46 to 11; 6 left wait on callers, 5 on the connector contract), #505 terms, roles, phases, frameworks (also fixes ambition tier reading the wrong file on hidden layout).
- Branch `claude/debt-levers-base-1796779382` = main + the three levers, the base the units were built on. Do not open PRs against it; land levers on main first.
- Lost (were only in the dead container, never pushed): unit work on core, records (incl. every record lifecycle as a transitions block), platform, engine subfolders, functions, interfaces, scripts, router, checks. Redo them.
- Decision made by Torian 2026-12-09: Naive's public connector contract moves from Promises to Effect (connectors an app writes become Effect programs; the 5 remaining runs in the filesystem connector go).

## Lesson the thread learned
The ratchet never lets a count rise in a file, so bottom-up conversion stalls where a plain caller sits above. Convert top-down: entry points first (interfaces CLI/MCP/API, scripts), then router and checks, then engine, then core/records/platform, so each converted callee already has an Effect caller.

## Next steps
1. Land #456, #462, #477 on main once CI runs (rerun refused jobs). Then rebase #504 and #505 onto main.
2. Store follow-up: convert the connector contract to Effect (`packages/naive/src/store/connectors/index.ts`, `registerConnector`), removing the last 5 runs.
3. One PR per unit, top-down: interfaces, scripts, router, checks, engine (four parts by folder), functions, core, records, platform, site, create-venture. Use `node scripts/effect-codemods/run.ts --unit <path>`, then fix what it refuses by hand. In records, give every remaining record status a `transitions` block (V1 generator), clearing graph-coverage rows.
4. In each unit also clear L3 (move code to its layer or invert the call with a port), L4 (route writes through the router or `writeRecord`), L5, L6.
5. Ledger rows the unit removes are lowered in the same PR (`--fix`).

## Acceptance
Per PR: ledger counts only go down; `check-effect-foundation.ts`, `scripts/layer-rules.ts`, `platform/check-direct-writes.ts`, `checks/check-graph-coverage.ts`, `check-not-built.ts` and the unit's tests pass. Program done: section 8 of the debt plan holds.

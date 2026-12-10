# Industrial stack: multi-PR plan

The design is [INDUSTRIAL_STACK_2026-12-06.md](INDUSTRIAL_STACK_2026-12-06.md). This plan is the checklist that builds it. Nothing here is built. Execution starts only on Torian's go.

## What changes

Naive gains five node kinds with events (`item-revision`, `work-order`, `nonconformance`, `inspection`, `permit`), one derived kind (`unit`), one port for every outside system of record, and a reader that turns a contradiction into the shipped gap. Vendor adapters land in Mentura's platform library, not here. `machine.ts`, its Lean model and the gap table do not change.

## PR ids in landing order

| Id | Change | Branches from | Waits for |
|---|---|---|---|
| IS-1 | Design, decision EE-313 replacing the "Not now" line | trunk | none |
| IS-2 | Three decision classes | trunk, after #410 and #416 | IS-1 |
| IS-3 | Two gap kinds, six clusters | trunk | IS-1 |
| IS-4 | `item-revision` kind and record | trunk | IS-2 |
| IS-5 | `qualification` record, `inventory-movement` log, MRP function | trunk | IS-4 |
| IS-6 | `work-order` kind | trunk | IS-4, IS-5 |
| IS-7 | `nonconformance` and `inspection` kinds | trunk | IS-6 |
| IS-8 | `permit` kind | trunk | IS-6 |
| IS-9 | `unit` derived kind | trunk | IS-6, IS-7 |
| IS-10 | System port, `manifestProblems`, `actionRefusal`, adapter zero | trunk | IS-3 |
| IS-11 | Contradiction reader on the shipped gap | trunk | IS-10, IS-6 |
| IS-12 | Fixture venture: a small house builder, end to end | trunk | IS-7, IS-8, IS-9, IS-11 |
| R-1 | Procore adapter, read-only (tchjhnsn/reflect) | reflect trunk | IS-10, IS-11 |
| R-2 | Onshape adapter (tchjhnsn/reflect) | reflect trunk | R-1, IS-4 |

```mermaid
flowchart LR
  IS1[IS-1 design] --> IS2[IS-2 classes]
  IS1 --> IS3[IS-3 clusters]
  IS2 --> IS4[IS-4 item-revision]
  IS4 --> IS5[IS-5 qualification, movements, MRP]
  IS4 --> IS6[IS-6 work-order]
  IS5 --> IS6
  IS6 --> IS7[IS-7 nonconformance, inspection]
  IS6 --> IS8[IS-8 permit]
  IS6 --> IS9[IS-9 unit]
  IS7 --> IS9
  IS3 --> IS10[IS-10 port]
  IS10 --> IS11[IS-11 contradiction reader]
  IS6 --> IS11
  IS7 --> IS12[IS-12 fixture venture]
  IS8 --> IS12
  IS9 --> IS12
  IS11 --> IS12
  IS10 --> R1[R-1 Procore]
  IS11 --> R1
  R1 --> R2[R-2 Onshape]
  IS4 --> R2
```

IS-2 and IS-3 are independent of each other. The kind track (IS-4 to IS-9) and the port track (IS-10) run side by side and meet at IS-11. Every kind PR touches its own file under `packages/naive/src/engine/kinds/`, so kind PRs never edit one file, except the two registration lines in `packages/naive/src/engine/agents/workers.ts` and the generated Lean files, which each PR regenerates after rebasing.

Review-gated: IS-1 (Torian approves the design), IS-6 (who may release work is an interaction), IS-11 (what a person is asked and when), IS-12 (the end-to-end story). R-1 and R-2 reach outside systems and wait for his go on credentials.

Every kind PR also adds its nouns through the EE-095 term engine and regenerates `packages/naive/lean/Naive/Generated/GraphTables.lean` and `GraphCases.lean` with `node scripts/graph-lean.ts`.

## IS-1. Design and decision

- [ ] Depends on: nothing.
- [ ] Files: `docs/design/INDUSTRIAL_STACK_2026-12-06.md`, this plan, `docs/decisions/EE-313.json`, `docs/decisions/decisions.json` (generated), `docs/design/BUILD_OR_INTEGRATE_2026-11-30.md` (one row now points to the design).
- [ ] Change: record the build or integrate rule for industrial layers as EE-313.
- [ ] Result: the "Inventory, manufacturing, warehousing: Not now" row names EE-313 and the design.
- [ ] Unit: `node scripts/decisions.ts --check`, `node packages/naive/src/checks/check-docs-claims.ts`.
- [ ] Live: the arena harness passes on the committed design (105 checks, 0 failures today).
- [ ] Perf: not on a hot path.

## IS-2. Decision classes

- [ ] Depends on: IS-1.
- [ ] Depends on also: PR #410 (permission record, EE-308) and PR #416 (decision rights are configuration, EE-309).
- [ ] Files: `packages/naive/src/functions/products/decisions.json`, `packages/naive/src/functions/supply-chain/decisions.json`, `packages/naive/src/functions/risk-and-compliance/decisions.json`, `packages/naive/template/governance/delegation.json`, their README.
- [ ] Change: add `engineering-change`, `quality-disposition` and `release-work`, each a person's, `quality-disposition` never delegated to an agent; the default rows sit in the owning functions' matrices, and a business assigns them to another role only through that role's permission record.
- [ ] Result: `naive` decision tools list the three classes.
- [ ] Unit: `node packages/naive/src/checks/check-delegation.ts packages/naive/template` and the permissions test of #416.
- [ ] Live: file a decision of each class in a copy of the example venture and try to decide it as an agent; each is refused.
- [ ] Perf: not on a hot path.

## IS-3. Gap kinds and clusters

- [ ] Depends on: IS-1.
- [ ] Files: `packages/naive/src/functions/it/capability-clusters.json`, its README.
- [ ] Change: gap kinds `specialist-engine` and `physical-control`; clusters `design-and-engineering`, `machines-and-sensors`, `permits-and-authorities`, `regulated-quality`, `freight-and-carriers`, `field-capture`.
- [ ] Result: a connection may name each new cluster.
- [ ] Unit: `node packages/naive/src/checks/check-connections.ts` and `check-tools.ts`.
- [ ] Live: write one connection per new cluster in a copy of the example venture; the check passes, and a send action with no class fails.
- [ ] Perf: not on a hot path.

## IS-4. `item-revision`

- [ ] Depends on: IS-2.
- [ ] Files: `packages/naive/src/engine/kinds/item-revision.ts` and its test, `packages/naive/src/records/item-revision.schema.json`, `data-model.json`, the route table, `workers.ts` (one register line), generated types and Lean files, the kinds README.
- [ ] Change: the revision with its BOM lines; only the named approver releases or rejects; obsolete only on a decided `engineering-change`.
- [ ] Result: `mentura product/items/<item>/revisions/<rev> write` drafts a revision; an agent's release is held.
- [ ] Unit: the kind test, `node scripts/graph-lean.ts --check`, `lake build`, `check-data-model.ts`.
- [ ] Live: in a copy of the example venture, draft a revision as an agent, release it as the named approver, then try to edit a frozen BOM line; the edit is refused.
- [ ] Perf: not on a hot path.

## IS-5. Qualification, movements and MRP

- [ ] Depends on: IS-4.
- [ ] Files: `qualification.schema.json`, `inventory-movement.schema.json` (a log, transactional), `packages/naive/src/engine/mrp.ts` (pure) and its test, `data-model.json`, route table, READMEs.
- [ ] Change: who is qualified for what; an append-only movement log; balances and MRP as pure functions over it.
- [ ] Result: `naive` reads a balance per item and lot from the log, and MRP proposes work orders and purchase orders as drafts.
- [ ] Unit: MRP cases (shortage, lot sizing, a cycle in the BOM refused).
- [ ] Live: append 50 movements to a copy of the example venture and read the balance; it equals the sum.
- [ ] Perf: metric is appends per second through the router; probe a 10,000-movement script; measure trunk's append rate on an existing log first; fail if the movement log is more than 20 percent slower than trunk's provenance append. (Volume is the design's open risk 2.)

## IS-6. `work-order`

- [ ] Depends on: IS-4, IS-5.
- [ ] Files: `packages/naive/src/engine/kinds/work-order.ts` and test, `work-order.schema.json`, data model, route table, `workers.ts`, generated files, README.
- [ ] Change: release, release-short, resume and cancel are a person's under `release-work`; hold is anyone's; observations only by the projector; guards for a released revision, materials, crew qualification, permit and open stop-work.
- [ ] Result: work cannot reach the floor without a person and every guard but materials, which `release-short` waives with a reason.
- [ ] Unit: the kind test with the arena's authority table, `graph-lean.ts --check`, `lake build`.
- [ ] Live: an agent's release is held; a person's release with an unreleased revision is refused; release-short with no reason is refused.
- [ ] Perf: not on a hot path.

## IS-7. `nonconformance` and `inspection`

- [ ] Depends on: IS-6.
- [ ] Files: two kind files with tests, two schemas, data model, route table, `workers.ts`, generated files, README.
- [ ] Change: disposition only on a decided `quality-disposition`, with a second person for use-as-is and repair; inspection sign-off by the named inspector; a safety incident is a nonconformance of class `safety`.
- [ ] Result: an open stop-work nonconformance holds its work order.
- [ ] Unit: kind tests, Lean checks.
- [ ] Live: raise a nonconformance against a released work order; the order cannot close; disposition as one person for use-as-is is refused.
- [ ] Perf: not on a hot path.

## IS-8. `permit`

- [ ] Depends on: IS-6.
- [ ] Files: kind file and test, schema, data model, route table, `workers.ts`, generated files, README.
- [ ] Change: every move after drafting is the authority's, observed by the projector; filing is an outside action behind `legal-or-terms`; abandon is a person's.
- [ ] Result: a work order that requires a permit is refused release until the permit is issued.
- [ ] Unit: kind test, Lean checks.
- [ ] Live: emit `naive signals emit permit-issued` as a person and watch the work order's guard turn true.
- [ ] Perf: not on a hot path.

## IS-9. `unit`

- [ ] Depends on: IS-6, IS-7.
- [ ] Files: kind file and test (a `DerivedKind`), `unit.schema.json` (identity only), data model, route table, README.
- [ ] Change: a house, a robot or a module whose state is read from its work orders, nonconformances and movements, never stored.
- [ ] Result: `naive` shows a unit as built only when its orders closed and no nonconformance is open.
- [ ] Unit: kind test over fixtures.
- [ ] Live: close the last work order of a unit in the fixture; its state changes with no write to the unit.
- [ ] Perf: metric is derive time per unit; probe 1,000 units; fail above 50 ms per unit (a guess to measure, not a promise).

## IS-10. The system port

- [ ] Depends on: IS-3.
- [ ] Files: `packages/naive/src/platform/ports/system.ts`, `suite.ts`, `manifest.ts` (`manifestProblems`), `action.ts` (`actionRefusal`), `system-adapter.schema.json`, `packages/naive/src/core/runtime.ts` (the `systems` hook), adapter zero (person signals and CSV), `scripts/layers.json`, `scripts/stack-layers.json`, READMEs.
- [ ] Change: one port with observe, read, act and snapshot; an `Approval` only the decision door mints; grants narrow source map to connection to manifest.
- [ ] Result: an action with no decided decision, or a decision whose payload hash differs, is refused.
- [ ] Unit: the suite against the in-memory adapter, `scripts/dependency-rules.ts`, `scripts/layer-rules.ts`, `scripts/stack-rules.ts`.
- [ ] Live: run adapter zero's CSV import of three inspections into a copy of the fixture; each becomes a signal and the projector moves the nodes.
- [ ] Perf: not on a hot path.

## IS-11. Contradiction reader

- [ ] Depends on: IS-10, IS-6.
- [ ] Files: `packages/naive/src/engine/contradictions.ts` and test, README. No change to `gap.ts`.
- [ ] Change: a differing reading of a Naive field becomes `gap/<node>#<field>`; the decision is filed on the second differing reading in a row.
- [ ] Result: a person is asked once, with adopt or assert, and never on the first reading.
- [ ] Unit: the arena's 14 episode cases as a test.
- [ ] Live: feed two differing snapshots of one work order through adapter zero; one decision appears after the second, none after the first.
- [ ] Perf: not on a hot path.

## IS-12. Fixture venture

- [ ] Depends on: IS-7, IS-8, IS-9, IS-11.
- [ ] Files: `packages/naive/src/records/examples/house-builder/` and its README.
- [ ] Change: an invented small Texas house builder.
- [ ] Result: one work order runs from a released revision to closed, with one nonconformance, one inspection and one contradiction, on adapter zero.
- [ ] Unit: `check-ventures.ts`, `validate.ts` on the fixture.
- [ ] Live: replay the story with `naive` commands and compare the final records with the expected set.
- [ ] Perf: not on a hot path.

## R-1 and R-2. First adapters (Mentura's platform library)

- [ ] R-1 Procore, read-only: manifest, signals, `port.ts`, recorded fixtures. Unit: Naive's suite against the fixtures. Live: the IS-12 story on recorded Procore fixtures gives the same records. Needs Torian's go on a Procore developer account.
- [ ] R-2 Onshape: `item-revision.geometry` mastered outside, release observed. Unit: the suite. Live: release a revision in an Onshape test document and watch the node move. Needs his go on credentials.

## What stays unproven

- The premise: no industrial founder has asked for this yet. Interviews with ICON, American Housing Corporation and TerraFirma come before IS-4 is worth building.
- Store volume at factory scale (IS-5's perf box measures it first).
- Vendor API claims marked unconfirmed in the design.
- Whether a person releasing every work order is a bottleneck; releasing a schedule as one act is not designed.
- Whether a nuclear QA program accepts a non-quality tool gating work on quality records (NQA-1 Part II Subpart 2.7).

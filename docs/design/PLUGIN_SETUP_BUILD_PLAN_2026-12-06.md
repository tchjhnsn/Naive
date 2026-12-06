# Build plan: agents, permissions and the business folder on the stateful graph

What changes: every object in [PLUGIN_SETUP_AND_BUSINESS_FOLDER_2026-12-06.md](PLUGIN_SETUP_AND_BUSINESS_FOLDER_2026-12-06.md) becomes a kind on the venture graph machine (`packages/naive/src/platform/graph/machine.ts`), following the statecharts TLC checked in that document's section 10, and the business folder takes the layout Torian approved. Nothing here starts before Torian's go. One item per pull request, against main, each opened as a draft and marked ready once.

Each kind PR has the same shape as the worker kind: a table in `packages/naive/src/engine/kinds/<kind>.ts`, registered in `packages/naive/src/engine/agents/workers.ts`, the door in `packages/naive/src/platform/graph/admit.ts` for its record writes, and `node scripts/graph-lean.ts` regenerating `GraphTables.lean` and `GraphCases.lean` so the kind gets every theorem of `Graph/Machine.lean`. The TLA+ model in `docs/design/statecharts/plugin-setup/<kind>/` is the reference: each invariant there becomes a case or a row rule.

## Landing order and dependencies

```mermaid
flowchart LR
  K1[K1 role kind] --> K2[K2 function agents as roles]
  K2 --> K4[K4 permission record and kind]
  K4 --> K5[K5 decision rights move into permissions]
  K3[K3 decision kind] --> K6[K6 document kind and binds edge]
  K4 --> K7[K7 agent tooling and connection kind]
  L1[L1 hidden store layout] --> L2[L2 folder renderer]
  L2 --> L3[L3 naive new writes rules and sandbox]
  L2 --> L4[L4 read-back on watch and push]
  K7 --> M1[M1 model access kind and port]
```

K1, K3 and L1 branch from main and are independent. The workflow, record and sync link kinds wait for the audit thread's findings, because that audit covers every statechart in the codebase.

## K1. The role kind
- [ ] Depends on: nothing.
- [ ] Files: `packages/naive/src/engine/kinds/role.ts`, `packages/naive/src/records/role.schema.json` (status gains `proposed` and `retired`), `packages/naive/src/engine/agents/workers.ts`, the generated Lean files.
- [ ] Change: roles run on the machine with states proposed, temporary, durable and retired; only a person promotes or retires; retired absorbs.
- [ ] Result: `naive workers promote` moves the role through the kind's table.
- [ ] Verify: `node scripts/graph-lean.ts --check`, `lake build`, `node packages/naive/src/interfaces/tests/workers-test.ts`; an agent's promote is refused.

## K2. Function agents as roles
- [ ] Depends on: K1.
- [ ] Files: 13 `packages/naive/src/roles/<function>-agent/role.json`, `packages/naive/src/roles/product-design-lead/` folded into `products-agent` with `product-manager` kept as an alias, `packages/naive/src/engine/agents/` (`functionAgent` reads the role), `packages/naive/src/engine/element-graph.ts`.
- [ ] Change: one role kind; a function agent is a role node with edges to its workflows, records and document kinds.
- [ ] Result: `naive graph --role products-agent` shows them.
- [ ] Verify: `node packages/naive/src/engine/agents/agents-test.ts`; the brief for each function agent is byte for byte the same; `node packages/naive/src/checks/check-roles.ts` passes.

## K3. The decision kind
- [ ] Depends on: nothing.
- [ ] Files: `packages/naive/src/engine/kinds/decision.ts`, `packages/naive/src/platform/graph/admit.ts`, `packages/naive/src/engine/decisions.ts`.
- [ ] Change: open, decided and withdrawn, with reopen free in Discovery and Validation and an override with a reason after; only a person decides.
- [ ] Result: every `decisions/*` write is admitted through the kind.
- [ ] Verify: `node packages/naive/src/interfaces/tests/decision-candidates-test.ts`, `node packages/naive/src/interfaces/tests/decision-withdraw-test.ts`; rulings are unchanged on the example ventures.

## K4. The permission record and kind
- [ ] Depends on: K2.
- [ ] Files: `packages/naive/src/records/permission.schema.json`, `packages/naive/src/engine/kinds/permission.ts`, `packages/naive/src/engine/agents/reach.ts`, `packages/naive/src/checks/check-delegation.ts`, the data model and route table.
- [ ] Change: one record per role (write reach, grants, decision rights, tooling), owned by IT; drafted, active, widening and superseded; widening files a `security-loosening` decision.
- [ ] Result: `functionWrites` and the delegation check read the record.
- [ ] Verify: `node packages/naive/src/interfaces/tests/agent-reach-test.ts`; a record wider than the delegation is refused; the router's rulings on the example ventures are the same before and after.

## K5. Decision rights move into permissions
- [ ] Depends on: K4.
- [ ] Files: each `packages/naive/src/functions/<id>/decisions.json`, `packages/naive/src/checks/check-functions.ts`, a migration in `packages/naive/src/engine/upgrades.json`.
- [ ] Change: decision matrices keep classes only; who may decide lives in the permission record.
- [ ] Verify: `node packages/naive/src/checks/check-functions-test.ts`, `node packages/naive/src/engine/upgrades-test.ts`.

## K6. The document kind and the binds edge
- [ ] Depends on: K3.
- [ ] Files: `packages/naive/src/engine/kinds/document.ts`, `packages/naive/src/engine/document-sources.ts`, `packages/naive/src/engine/element-graph.ts`, `packages/naive/src/functions/documents.json` (the roadmap's scope section requires a committed scope, the finding in section 10).
- [ ] Change: each rung is a node (missing, drafted, approved, stale, published); a section binds records; a bound record changing marks the rung and every rung above it stale.
- [ ] Verify: `node packages/naive/src/engine/documents-test.ts`, `node packages/naive/src/checks/check-documents-test.ts`; editing a bound record in the example venture marks the rung stale.

## K7. Agent tooling and the connection kind
- [ ] Depends on: K4.
- [ ] Files: the `tooling` field in the permission record, `packages/naive/src/engine/kinds/connection.ts`, `packages/naive/src/checks/check-connections.ts`, `packages/naive/src/engine/agents/brief.ts`, `packages/naive/src/engine/runtime-policy.ts` (joins `providerProfiles`).
- [ ] Change: each role declares required and preferred tools by capability cluster; a connection is declared, connected, failing or revoked.
- [ ] Verify: `node packages/naive/src/engine/runtime-providers-test.ts`; a worker's sandbox policy names only its role's connected tools.

## L1 to L4. The business folder
Section 9 of the spec, rows 1 to 4, unchanged: the hidden store layout, the renderer from the Obsidian mirror, `naive new` writing the rules and sandbox settings, and read-back on watch and before push.

## M1. Model access
- [ ] Depends on: K7 and Torian's answers to the spec's open questions 2 and 3.
- [ ] Change: the model port with our gateway and the business's own key as a kind (unset, gateway, own key, failing).

## What stays unproven
The models are small and check authority and order, not data. Each kind PR proves its table against the code through the generated Lean cases. Perf is not measured in any PR, because none changes a hot path beyond one table lookup per write.

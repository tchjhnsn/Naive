---
type: design
source: arena synthesis of candidates c1, c2 and c3 for the task "Naive's industrial stack design", 2026-12-06
created: 2026-12-06T08:18:32Z
ai-model: claude-opus-5.5
tags: [naive, industrial, erp, venture-graph, node-kinds, ports-and-adapters, EE-300]
---

# Naive's industrial stack: what Naive builds, what it integrates, and the node kinds between them

Status: proposed, for Torian. Written 2026-12-06. It replaces the row "Inventory, manufacturing, warehousing: Not now" in `docs/design/BUILD_OR_INTEGRATE_2026-11-30.md` section 3. It builds on the one machine in `packages/naive/src/platform/graph/machine.ts`, the shipped gap kind in `packages/naive/src/engine/kinds/gap.ts`, the source map in `packages/naive/src/store/connectors/resolve.ts`, the connection record in `packages/naive/src/records/connection.schema.json`, which the connection kind (EE-310, PR #412, open) puts on the machine with the states declared, connected, failing and revoked, the per-role permission record (EE-308, PR #410, open) that now holds decision rights (EE-309, PR #416, open), and the ports of `docs/design/AGENT_STACK_2026-12-01.md` section 14. Nothing here is built.

Revised 2026-12-07 for what landed or opened since: the decision record is EE-313, because EE-305 to EE-312 are taken; a connection is the connection kind, so "connected" below means that kind's state and only a person connects or revokes one; and the new decision classes go into the owning functions' decision matrices, the delegation template and each role's permission record, not into `governance/decision-rights.json`.

## Synthesis note

Torian wants America's industrial startups (house builders such as ICON and American Housing Corporation, earthworks robotics such as TerraFirma, factories and nuclear, many in Texas) to run on Naive the way Tesla and SpaceX run on Warp Drive. Three candidates designed the stack in a design arena. This document is their synthesis.

**Base: c2.** It had the strictest authority. Releasing work, lifting a hold and cancelling released work are a person's acts. No event whose guards encode law or safety is overridable, so releasing short of material is its own event. Observations carry no guards. Only the decision door mints the `Approval` an outside action needs. It also changed the least: `machine.ts`, its system ids, edge kinds, cause kinds and Lean model stay as they are, and BOM and change control fold into the revision and the decision record instead of becoming kinds.

**Cross-judge verdict.** c1 scored 25, c2 25 and c3 22. The tie between c1 and c2 was broken on authority: c2 makes releasing work a person's act and keeps every law and safety guard out of reach of an override, where c1 lets an agent release work and lets a person override a failed release guard. The judge ran on the same vendor as the parent, so the arena's vendor check did not run.

**Grafts, each with its source.**

1. Port location (c1). The port types move from c2's `core/ports/` to `packages/naive/src/platform/ports/`, registered with `registerHook("systems", resolve)`. c2's file imported the generated `Connection` record type, and `core` is first in the unit order of `AGENTS.md` and imports no unit after it. `platform` imports only `core`, `records` and `store` (`imports_only` in `scripts/dependency-rules.json`), so the port sits there.
2. Contradictions (c3 section 2.4, c1 section 4.6). c2's `discrepancy` kind is deleted. Every contradiction is a node of the shipped `gap` kind, unchanged: `gap/<node>#<field>`, whose target is Naive's value and whose baseline is the outside reading. c2's rule that a person hears of a contradiction only after a second differing reading is kept, and it is read from the gap's own `differed` count over one episode (section 4.7).
3. Ownership (c1 section 2.2, c3 section 2.2). An outside system never owns a status. Grants only narrow, from the source map to the connection record to the adapter's manifest, and `manifestProblems` checks it. A regulated product moves the whole record out, merged with c2's rule that such a record admits only observations. Newest-write-wins survivorship is refused for any record type that has a kind. Plan and actual are always separate top-level fields, and an adapter aggregates telemetry and sends only state changes.
4. Actions out (c1 section 4.4). The pure `actionRefusal`, which checks the decision's payload hash, joins c2's branded `Approval`.
5. Observations. Every observation event of every kind is fired by the `projector` system and nobody else. c2's tables already held this, and the harness now checks it for every event. The judge had found that c3 let an agent fire `acknowledge`.
6. Verification (c1's `check/check.mts`, adapted). The harness extracts this document's sketches and runs them through the real `machine.ts`.
7. From the parent's earlier draft of this file, which no candidate had: the build order (section 8) and the fit with the element anatomy (section 5).

**Rejected, and why.**

- c1's `change-order` kind. It is a second approval machine beside the decision door. A change is a decision of class `engineering-change`, and the revision's `change-decided` guard reads it.
- c1's overridable release. `step` passes every failed guard of a row when a person overrides, so overriding a material shortage would also pass a lapsed permit or an open stop-work nonconformance. `release-short` keeps every release guard but the material one.
- c3's single `order` kind for purchases, work, permits and quality closures. It puts a permit the city owns, a purchase the venture commits to and work on the floor in one table, so who may make a move depends on a `type` field and not on the table.
- c3's frozen `master` field with twin events (`release` and `released-elsewhere`). It makes the authority of a move a fact of a node's data instead of its table, so neither the authority table nor the generated Lean cases can say who moves a revision, and it lets an outside system move a status, which rule O1 refuses.

**Convergence.** All three candidates chose one port for every outside system of record, not one per vendor or per layer. All three put vendor adapters in Mentura's platform library (EE-041), with Naive shipping the port, a contract suite and a vendor-free adapter. All three chose Onshape and Procore as the first two adapters. None claims NQA-1: a regulated quality program's records live in its qualified system. Two of three made BOM a part of the revision, MRP a pure function and the unit a derived kind.

**Verification.** The harness (`check.mts`, kept with the arena's outputs and not in the repository) extracts the sketches between this document's markers and runs them through the real `machine.ts`. It passes, 105 checks and 0 failures. `kindProblems` finds nothing in the six kinds of section 3, and no event is overridable. The authority table steps all 43 events through `stepByGuards` for an agent, a person, the named party, the projector, the evidence system and the clock: the 13 acts only a person or a named party makes are held or refused for an agent, and the 14 observations are refused for everyone but the projector. 30 targeted cases step guards and authority. 14 episode cases fold the reader of section 4.7 through the shipped gap table, unchanged: the decision is filed on the second differing reading in a row and never on the first, and an agent's choice is refused. The port's imports stay inside `core`, `records`, `store` and `platform`, `tsc` passes under the repository's `tsconfig.strict.json`, and the work order diagram of section 9 is the one its table generates. Four mutated copies of this document (an observation a person may fire, a decision on the first reading, an agent's release, an overridable short release) each fail it.

## The design in eight sentences

1. Naive builds the records an industrial startup decides on, and it integrates every system whose value is a rail, a network, an authority, an engine or a machine loop.
2. Five new node kinds with events run on the one machine (`item-revision`, `work-order`, `nonconformance`, `permit` and `inspection`), and a sixth, `unit`, is the first `DerivedKind`.
3. BOM, change control, inventory, lots, shipments and contradictions get no kind of their own, because each is a field of a kind, a decision record, a ledger, an outside system's state or the shipped gap.
4. Every outside fact enters as a signal the projector renders, and only the projector fires an observation, so the world moves a node only through a signal and Naive moves the world only through an action a person approved.
5. A field has one owner in the source map, an outside system never owns a status, plan and actual are different fields, and grants narrow from the source map to the connection record to the adapter's manifest.
6. A contradiction between an outside fact and Naive's record is the gap `gap/<node>#<field>` on the gap table that ships, and a person hears of it after the second differing reading in a row.
7. One port in `packages/naive/src/platform/ports/` serves every outside system of record, and vendor adapters live in Mentura's platform library and register through `registerHook("systems")`.
8. `machine.ts`, its edge kinds, cause kinds, system ids and Lean model stay as they are, so registering the kinds gives them every theorem of `packages/naive/lean/Naive/Graph/Machine.lean` through `scripts/graph-lean.ts`.

## 1. The rule and the layer stack

### The rule

`BUILD_OR_INTEGRATE` section 1 says to integrate where the value is a regulated rail or a network and to build where the value is the data model. Industrial work adds three more things a record store cannot be.

**Naive builds a layer when its value is the shape of the records and the rules over them. Naive integrates a layer when its value is one of five things.**

| Gap | What it is | Industrial example |
|---|---|---|
| Rail or network | moving money, people's pay, freight, or reaching a counterparty network | payments, payroll, banking, carriers |
| Regulated authority | law gives the authority to someone outside the venture | a city's permit and inspection, NRC licensing, an NQA-1 quality program, OSHA filing, health records |
| Specialist engine | a computation decades deep with an interface people work in | a CAD geometry kernel, a BIM model, a finite element solver, a CPM scheduler for a large project |
| Physical control | a loop that commands or reads machines, where a late or wrong message can hurt someone | PLCs, robot fleet control, a 3D printer's controller, telematics |
| Capture on site | people must record work where it happens, offline, on a phone | a field app for daily logs, photos and punch lists |

**Thin core** is the middle mark. Naive builds the record and its machine, and an outside tool does the authoring or the capture. The record and its state are Naive's, and the geometry, the photo or the authority's decision is the outside system's.

The founder's constraints are part of the rule. Payments, payroll, banking and health records are always integrated. Regulated quality is never claimed: where a quality program is regulated (NQA-1, ISO 13485, AS9100), the venture's qualified system masters those records whole and Naive only reads them (rule O4). Naive stays headless: a person works through Mentura's screens, a harness or an integrated capture app.

### The layer stack

| Layer | Mark | Naive holds | The outside system holds | Test that decides |
|---|---|---|---|---|
| Engineering and PLM | thin core | items, revisions and their release, as the `item-revision` kind | geometry, drawings and models, pinned by version | specialist engine |
| BOM | build | the lines of an item revision; the manufacturing BOM is a view that adds routing steps | nothing; CAD exports the first draft | data model |
| Change control | build, no new kind | a decision record of class `engineering-change`, and the revision's supersede row | nothing | data model; the decision door already exists |
| MRP and inventory | build | an append-only `inventory-movement` log, balances derived from it, and MRP as one pure function that proposes work orders and purchase orders | warehouse scanning hardware at scale; an incumbent ERP as an import source first | data model, with the "connect first, move later" case of `BUILD_OR_INTEGRATE` section 1 |
| Production and work orders | build | the `work-order` kind, for factory and field work alike | machine counts and states from MES or PLCs, as observations | data model; machine data is physical control |
| Quality, not regulated | build | the `nonconformance` and `inspection` kinds | nothing | data model |
| Quality, regulated | integrate | references, and the gate those records put on work orders | the qualified system masters nonconformances, inspections and dispositions whole | regulated authority |
| Permits and inspections | thin core | the `permit` and `inspection` kinds: which work waits on which permit, what is scheduled | the authority's decision: issued, passed, failed, expired | regulated authority |
| Field and construction | thin core | field work orders, sites, inspections and punch items (a nonconformance class) | the capture app's photos, daily logs and drawing markup | capture on site |
| Procurement | build | `supplier` and `purchase-order`, which exist; the spend-money gate, which exists | payment of the supplier | rail |
| Logistics | integrate | a `shipment` record with no kind: what is shipped, against which order | the carrier's tracking state, as a field the carrier's source masters | network |
| Money | integrate | job cost and WIP views over work orders, movements and purchase orders | the ledger, bank, cards, payments and tax; posted cost per work order | rail |
| People | build records, integrate pay | people, roles, teams and a new `qualification` record (crane operator, welder qualification, OSHA 30) that work order release reads | payroll, benefits and occupational health records | rail; regulated authority for health records |
| Safety (missing layer) | build, filing integrated | incidents as the `nonconformance` kind with class `safety`, the OSHA 300 log as a view | OSHA's electronic submission | data model; regulated authority for the filing |
| Assets and maintenance (missing layer) | thin core | `fixed-asset`, which exists; maintenance orders reuse the work-order table under the assets function later | equipment telematics and hours | physical control for telematics |
| Machines and robots (missing layer) | integrate, always | job progress and faults, as observations aggregated to state changes (rule O2) | every control loop and every raw series | physical control; Naive is never in the loop |
| Scheduling (missing layer) | thin core | the order of work orders and their dependencies | a CPM schedule for a large project | specialist engine, only at project scale |
| Units and traceability (missing layer) | build | the `unit` derived kind and its genealogy, read from the movement log | nothing | data model; this is the graph's own value |
| Document control (missing layer) | build | documents rendered from records, which exist (EE-218) | drawing files in PDM | data model |

Two rows deserve a sentence. **Change control** has no kind because Naive already has the door it needs: a decision record carries candidates, a person chooses one, and `mentura merge` applies it (EE-211). An engineering change order is that decision with class `engineering-change`, whose chosen candidate holds the new revisions, and the revision's `release` guard requires it. A second approval machine would be a second door. **Logistics** has no kind because the carrier owns the shipment's state: a field the carrier's source masters is enough, and a machine over someone else's state would only copy it.

## 2. The ownership model

The question is how Naive and an integrated system share a record without two owners of one field. Naive already has three pieces that answer it, and this design adds five rules.

### What exists

1. **The source map** (EE-042, `resolve.ts`) names one system of record and one owner per record type, attribute and context. `check-sources.ts` refuses ties. An attribute rule masters one top-level field elsewhere, and the router reads and writes that field there.
2. **The where-used list** (`knowledge/where-used.json`, EE-042) names every place that repeats a fact kept once in its system of record. The copy is a child and never writes back. `check-where-used.ts` reports drift.
3. **The connection record** says, in contract 1, which fields the outside system is authoritative for, and `check-connections.ts` refuses a claim the source map does not give to the connection's own source. Contract 6 names the decision class of each action.

### What this design adds

**Rule O1. An outside system never owns a status, and the fields a kind projects are Naive's.** The machine is the only writer of a node's status. A kind's `stored.write` returns the fields the machine decides: the status and its stamps. `check-sources.ts` refuses an attribute rule that names an outside source for one of them, finding them by calling `stored.write` on the kind's initial state and reading its keys, so `machine.ts` needs no new field. An outside system owns attributes, through a source map rule, and facts, which arrive as signals. Its word for a node's state reaches the node only as an observation the projector fires (section 4). So "who owns `permit.status`" has one answer: Naive's machine, moved by the authority's facts.

**Rule O2. Plan and actual are always separate top-level fields.** Every quantity or date that is both planned and observed is two fields: a work order's `planned_qty` and `actual_qty`, its `due` and its `finished_at`. The plan is Naive's. The actual is mastered by whichever system observes it, through an attribute rule, or by Naive when a person reports it. They never collide because they are never one field, and the difference between them is a cause (`overdue`) or a reading for a gap, never a tie. Because a source map attribute is one top-level field, plan and actual are never nested. An adapter for machines or fleets aggregates telemetry and sends only state changes (a cycle complete, a fault, a geofence crossed, a pour finished) as observations. The raw series stays in the outside system, and the observation cites it.

**Rule O3. Grants only narrow.** The source map says what a source may master. The connection record may claim only that, which `check-connections.ts` already checks. The adapter's manifest may claim only what the connection grants, and `manifestProblems` (section 4.3) lists every line that asks for more. A registered adapter is not permission to act, as the connection schema already says.

**Rule O4. A record mastered whole outside admits only observations, and a regulated product moves the whole record out.** A person sets `regime` on an item, and nobody else may. For a regime other than commercial, a check requires a `*` rule, narrowed to that product's context, that gives `nonconformance` and `inspection` to the source the venture names as its qualified system. The door then refuses every act on those nodes with `door-elsewhere`, naming the system, and only the projector's observations move them. Where the qualified system offers only its records' bytes, the `baseline` event every kind takes sets the state to what `stored.read` says of them. A nuclear venture's work orders still wait on those nodes, and no person or agent can disposition one inside Naive. The regime's name joins `marketing/publish-terms`, so no page claims it.

**Rule O5. The newest write never wins over a kind.** `survivorship.winner` may be `most-recent` in the source map today. A check refuses that value for any record type that has a node kind, because the newest write must not win over the machine.

Together the rules place every field in one of four cases.

| Case | Example | Who writes it | How the other side sees it |
|---|---|---|---|
| Naive owns the record | a work order | the router, under the gate and the door | an outside copy is a where-used child; a copy that differs opens a gap (section 4.7) |
| Naive owns the record, one field mastered outside | `item-revision.geometry` in Onshape; `work-order.cost_posted` in the ledger; `work-order.actual_qty` in an MES | the outside system, through its connector | Naive reads it; dependent nodes take causes from it |
| The outside system owns the record | a regulated nonconformance in the qualified system; inventory movements in a WMS at scale | the outside system | Naive's node moves only by observation (O4) |
| A projected field | `status` of any kind | only the machine | never mastered outside (O1) |

### A source map for a Texas house builder

```json
{
  "rules": [
    { "record": "item-revision", "attribute": "*", "phase": "*", "product": "*", "account": "*", "actor": "*", "system_of_record": "venture", "owner": "engineering-lead" },
    { "record": "item-revision", "attribute": "geometry", "phase": "*", "product": "*", "account": "*", "actor": "*", "system_of_record": "onshape", "owner": "engineering-lead" },
    { "record": "work-order", "attribute": "*", "phase": "*", "product": "*", "account": "*", "actor": "*", "system_of_record": "venture", "owner": "site-lead" },
    { "record": "work-order", "attribute": "cost_posted", "phase": "*", "product": "*", "account": "*", "actor": "*", "system_of_record": "quickbooks", "owner": "finance-lead" },
    { "record": "permit", "attribute": "number", "phase": "*", "product": "*", "account": "*", "actor": "*", "system_of_record": "venture", "owner": "compliance-lead", "note": "the authority assigns it; a person or the portal's signal fills it" },
    { "record": "shipment", "attribute": "tracking", "phase": "*", "product": "*", "account": "*", "actor": "*", "system_of_record": "carrier", "owner": "supply-chain-lead" }
  ]
}
```

Procore appears nowhere in these rules. It holds child copies of work orders and inspections, which the where-used list names, and it sends observations. That is the common case for a capture app, and it is why a capture app can be swapped without a migration. A nuclear venture adds one line, `{ "record": "nonconformance", "attribute": "*", "product": "reactor-module", ..., "system_of_record": "qualified-qms" }`, and a matching one for `inspection`, which is rule O4.

## 3. The node kinds

Each kind is a table in the exact shape of `NodeKind` or `DerivedKind` in `machine.ts`, one file per kind under `packages/naive/src/engine/kinds/` (layer B), registered with `register` the way `packages/naive/src/engine/agents/workers.ts` registers the worker and the target part. Each new noun enters `packages/naive/src/terms/ontology.json` through the EE-095 term engine with its standard (EE-014): IEC 62264 (ISA-95) for the work order, ISO 10007 for the revision and the change, ISO 9001:2015 clause 10.2 and ISO 45001:2018 clause 10.2 for the nonconformance and the incident, and the authority's adopted code (IBC and IRC section 105 in most Texas cities) for the permit. That step is not done here.

### Summary

| Kind | Node id | Record | State | Moves only a person or a named party makes |
|---|---|---|---|---|
| `item-revision` | `item-revision/<item>@<rev>` | `item-revision`, `product/items/<item>/revisions/<rev>.json` (products, APQC 2.3) | stored | `release` and `reject`, by the approver the record names; `obsolete`, by a person on an `engineering-change` decision |
| `work-order` | `work-order/<id>` | `work-order`, `supply-chain/work-orders/<id>.json` (supply chain, APQC 4.3.1 and 4.3.2) | stored | `release`, `release-short`, `resume` and `cancel`, by a person |
| `nonconformance` | `nonconformance/<id>` | `nonconformance`, `supply-chain/nonconformances/<id>.json` (APQC 4.3.3) | stored | `disposition`, by a person on a `quality-disposition` decision, with a second person's concurrence for use-as-is and repair; `verify` and `void`, by a person |
| `permit` | `permit/<id>` | `permit`, `legal/permits/<id>.json` (risk and compliance, APQC 11.2) | stored | `abandon`, by a person. Every move after drafting is the authority's, observed. Filing is an outside action behind a `legal-or-terms` decision |
| `inspection` | `inspection/<id>` | `inspection`, `supply-chain/inspections/<id>.json` (APQC 4.3.3) | stored | `sign-off` and `reject`, by the internal inspector the record names |
| `unit` | `unit/<serial>` | `unit`, `supply-chain/units/<serial>.json`, which holds identity only | derived from edges | none |

A contradiction is not on this list. It is a node of the shipped `gap` kind (section 4.7).

Four rules shape every table, and each kind below makes them the same way.

- **Only the projector fires an observation.** Every observation's authority is `{ who: "system", id: "projector" }` with `agent: "refuse"` and `refuse_rule: "wrong-party"`, so an agent and a person are both refused and told to emit a signal. A person in the field reports with `naive signals emit`, and the projector moves the node.
- **Guards sit on acts, never on observations.** The world does not ask permission. An observation the table has no row for is refused at the door, the signal stays in the library, and it becomes a reading for a contradiction gap (section 4.7).
- **An observation's row lists every state the world can reach it from.** Naive may miss an intermediate fact, such as an inspection scheduled by phone. A missed fact must not become a contradiction, so `passed` is reachable from `requested` as well as `scheduled`. Only a fact the world could not produce from Naive's state is a contradiction.
- **No industrial event is `overridable`.** `step` passes every failed guard of the first row when a person overrides, so a permit guard and a material guard cannot share an overridable event. Releasing short of material is therefore its own event, `release-short`, with its own reason.

<!-- kinds:start -->

### Shared helpers

```ts
// packages/naive/src/engine/kinds/industrial.ts (layer B). Design only: not written to the repository.
import type {
	CauseKey, DerivedKind, Effective, EventSpec, FieldPath, Instant, KindId, NodeId, NodeKind, Parsed, Sha,
} from "../../platform/graph/machine.ts";
import { causeKey, parseNodeId } from "../../platform/graph/machine.ts";

export const id = (s: string): KindId => s as KindId;
export const f = (s: string): FieldPath => s as FieldPath;
export const todo = (): never => { throw new Error("not implemented"); };

/** A payload Naive's own commands build is taken as it stands; one from outside is parsed, because its bytes are untrusted. */
export const asIs = <P,>() => (raw: unknown): Parsed<P> => ({ ok: true, value: raw as P });
export const parsed = <P,>() => (_raw: unknown): Parsed<P> => todo();

/** An act: what a person or an agent does. `by` says who may; `agent` says what happens to anyone else. */
export const act = <P,>(spec: Omit<EventSpec<P>, "class" | "parse">): EventSpec<P> => ({ class: "act", parse: asIs<P>(), ...spec });
/** What an outside system, or a person in the field, reported. Only the projector fires it, from a signal. */
export const seen = <P,>(why: string): EventSpec<P> => ({
	class: "observation", by: { who: "system", id: "projector" }, agent: "refuse", refuse_rule: "wrong-party",
	why: `${why}. Report it with naive signals emit, and the projector moves the node.`, parse: parsed<P>(),
});
/** What another node's logged line implies for this one, fired during replay and never logged. */
export const implied = <P,>(why: string): EventSpec<P> =>
	({ class: "reaction", by: { who: "system", id: "evidence" }, agent: "refuse", refuse_rule: "wrong-party", why, parse: asIs<P>() });
/** The clock reaching an instant the state names. */
export const tick = <P,>(why: string): EventSpec<P> =>
	({ class: "timer", by: { who: "system", id: "clock" }, agent: "refuse", refuse_rule: "wrong-party", why, parse: asIs<P>() });

/** The dependencies of one kind, out of those over one edge. */
export const over = (deps: readonly Effective[], kind: string): readonly Effective[] => deps.filter((d) => parseNodeId(d.id)?.kind === kind);
/** A guard's answer: null when it holds, else the sentence. */
export const named = (sentence: string, ok: boolean): string | null => (ok ? null : sentence);
/** The reason a payload carries, when it carries a real one. */
export const reasonIn = (payload: unknown): boolean => {
	const r = (payload as { reason?: unknown } | null)?.reason;
	return typeof r === "string" && r.trim().length >= 10;
};
```

### `work-order`, the most important kind

A work order is where the graph pays. Releasing one reads the revision it builds, the permits its site needs, the qualifications of its crew, the open nonconformances against it and the material the ledger holds. Closing one reads its inspections, its nonconformances, its posted cost and any open decision over it. One table serves a factory production order, a 3D print of a house wall, an earthworks cut and a framing crew's day, through `kind: "production" | "field"`. Plan and actual are separate fields (rule O2).

```ts
// packages/naive/src/engine/kinds/work-order.ts
export type WorkOrderState = "absent" | "planned" | "released" | "running" | "held" | "complete" | "closed" | "cancelled";
export interface WorkOrderData {
	readonly kind: "production" | "field"; readonly item: string; readonly revision: string; readonly site: string | null;
	/** The plan, which is Naive's. */
	readonly planned_qty: number; readonly due: Instant | null;
	/** The actual, mastered by the system that observes the work, or by Naive when a person reports it (rule O2). */
	readonly actual_qty: number; readonly finished_at: Instant | null;
	readonly released_by: string | null; readonly short: string | null; readonly hold: string | null;
}
export type WorkOrderEvents = {
	plan: Pick<WorkOrderData, "kind" | "item" | "revision" | "planned_qty" | "site" | "due">;
	/** `shortages` is attached by the door from the inventory ledger, never taken from the writer. */
	release: { readonly shortages: readonly string[] };
	"release-short": { readonly shortages: readonly string[]; readonly reason: string };
	start: { readonly signal: string }; progress: { readonly actual_qty: number; readonly signal: string };
	complete: { readonly actual_qty: number; readonly finished_at: Instant; readonly signal: string };
	hold: { readonly reason: string }; resume: Record<string, never>; close: Record<string, never>;
	drop: Record<string, never>; cancel: { readonly reason: string }; overdue: Record<string, never>;
};

const STOP: CauseKey = causeKey("held", "stop-work");
const LATE: CauseKey = causeKey("overdue", "due");
const SHORT: CauseKey = causeKey("blocked", "short");
const LIVE: readonly WorkOrderState[] = ["released", "running", "held"];
/** Once released, what the order builds and where never change, and only a person changes how many or by when. */
const FIXED = {
	frozen: [f("id"), f("kind"), f("item"), f("revision"), f("site")],
	person_only: { fields: [f("planned_qty"), f("due")], agent: "hold" as const, refuse_rule: null },
};

export const workOrder: NodeKind<WorkOrderState, WorkOrderData, WorkOrderEvents> = {
	id: id("work-order"),
	source: "events",
	states: {
		absent: { stage: "absent" }, planned: { stage: "proposed" }, released: { stage: "open" },
		running: { stage: "open" }, held: { stage: "open" }, complete: { stage: "done" },
		closed: { stage: "done", absorbing: true }, cancelled: { stage: "gone", absorbing: true },
	},
	initial: { s: "absent", data: {
		kind: "production", item: "", revision: "", site: null, planned_qty: 0, due: null, actual_qty: 0, finished_at: null, released_by: null, short: null, hold: null,
	} },
	events: {
		plan: act({ by: { who: "anyone" }, agent: "hold", refuse_rule: null, why: "anyone may plan a work order, and MRP plans most of them" }),
		release: act({ by: { who: "person" }, agent: "hold", refuse_rule: null, why: "only a person releases work. It commits crew, material and machine time (release-work)" }),
		"release-short": act({ by: { who: "person" }, agent: "hold", refuse_rule: null, why: "only a person releases work short of material, and says why" }),
		start: seen("the floor or the field reports the work started"),
		progress: seen("the floor or the field reports the quantity done"),
		complete: seen("the floor or the field reports the work complete"),
		hold: act({ by: { who: "anyone" }, agent: "hold", refuse_rule: null, why: "anyone may stop work, an agent included" }),
		resume: act({ by: { who: "person" }, agent: "hold", refuse_rule: null, why: "only a person lifts a hold" }),
		close: act({ by: { who: "anyone" }, agent: "hold", refuse_rule: null, why: "anyone may close a work order whose inspections, nonconformances, cost and decisions are settled" }),
		drop: act({ by: { who: "anyone" }, agent: "hold", refuse_rule: null, why: "anyone may drop a planned order nobody released" }),
		cancel: act({ by: { who: "person" }, agent: "hold", refuse_rule: null, why: "only a person cancels released work" }),
		overdue: tick("a work order is late when business time passes its due date"),
	},
	moves: [
		{ from: "absent", on: "plan", to: "planned" },
		{ from: "planned", on: "plan", to: "same" },
		{ from: "planned", on: "release", to: "released", when: ["revision-released", "permits-active", "crew-qualified", "no-stop-nonconformance", "materials-allocated"] },
		{ from: "planned", on: "release-short", to: "released", when: ["revision-released", "permits-active", "crew-qualified", "no-stop-nonconformance", "has-reason"] },
		{ from: "released", on: "start", to: "running" },
		{ from: ["released", "running"], on: "progress", to: "running" },
		{ from: ["released", "running"], on: "complete", to: "complete" },
		{ from: ["released", "running"], on: "hold", to: "held" },
		{ from: "held", on: "resume", to: "released", when: ["permits-active", "no-stop-nonconformance"] },
		{ from: "complete", on: "close", to: "closed", when: ["inspections-passed", "nonconformances-closed", "costs-posted", "no-open-decision"] },
		{ from: "planned", on: "drop", to: "cancelled" },
		{ from: ["released", "held"], on: "cancel", to: "cancelled" },
		{ from: LIVE, on: "overdue", to: "same" },
	],
	guards: {
		"revision-released": (c) => {
			const revs = over(c.depends("instance-of"), "item-revision");
			return named("the revision this order builds is not released", revs.length === 1 && revs[0]!.stage === "done");
		},
		"permits-active": (c) => named(
			"a permit this order's site needs is not issued, or the code says it has lapsed",
			over(c.depends("requires"), "permit").every((p) => p.own.s === "issued" && p.standing !== "down"),
		),
		/** Reads the qualifications of the crew the order names, which the door attaches from the people records. */
		"crew-qualified": () => todo(),
		"no-stop-nonconformance": (c) => named(
			"an open nonconformance against this order stops the work",
			over(c.depends("requires"), "nonconformance").every((n) => n.stage !== "open" || !(n.own.data as { stop?: boolean }).stop),
		),
		"materials-allocated": (c) => named(
			"the ledger is short of material for this order: release it short with a reason, or wait",
			((c.payload as { shortages?: readonly string[] } | null)?.shortages ?? ["unknown"]).length === 0,
		),
		"has-reason": (c) => named("releasing short of material needs a reason", reasonIn(c.payload)),
		"inspections-passed": (c) => named(
			"an inspection this order needs has not passed",
			over(c.depends("requires"), "inspection").every((i) => i.own.s === "passed"),
		),
		"nonconformances-closed": (c) => named(
			"a nonconformance against this order is still open",
			over(c.depends("requires"), "nonconformance").every((n) => n.stage === "done" || n.stage === "gone"),
		),
		/** Reads `cost_posted`, which the ledger's source masters, as the door attaches it. */
		"costs-posted": () => todo(),
		"no-open-decision": (c) => named(
			"a decision over this order is open, a contradiction's included",
			c.depends("decides").every((d) => d.stage === "done" || d.stage === "gone"),
		),
	},
	reduce: () => todo(),
	raises: (event) =>
		event.kind === "hold" ? [{ kind: "held", about: "stop-work", weight: "down" }]
		: event.kind === "overdue" ? [{ kind: "overdue", about: "due", weight: "impaired" }]
		: event.kind === "release-short" ? [{ kind: "blocked", about: "short", weight: "note" }]
		: [],
	clears: (event) => (event.kind === "resume" ? [STOP] : event.kind === "complete" ? [LATE, SHORT] : []),
	timers: (state) =>
		state.data.due !== null && LIVE.includes(state.s) && !state.causes.some((c) => c.key === LATE)
			? [{ at: state.data.due, fire: { kind: "overdue", payload: {} } }]
			: [],
	fields: { released: FIXED, running: FIXED, held: FIXED, complete: FIXED },
	stored: {
		record: "work-order",
		read: () => todo(),
		/** Two acts carry planned to released, so a write names `release` or `release-short` (kindProblems' injectivity rule). */
		intents: () => todo(),
		write: () => todo(),
	},
};
```

What the table says without a line of prose:

- A crew that reports progress on a held order, or completion of an order nobody released, has no row. That is a contradiction, not a move, and section 4.7 handles it.
- `hold` is anyone's, so an agent that reads a sensor fault or a weather alert may stop work at once. Lifting the hold is a person's.
- A released order's item, revision and site are frozen. Building a different revision is a new order, which is how an engineering change reaches the floor.
- `closed` is absorbing and no event reaching it is overridable, so `kindProblems` holds the rule that a person never overrides a guard on a one-way move.

### `item-revision`

A revision is the released definition of a part, an assembly or a plan set. Its BOM is its `lines`. Nobody edits a released revision: the table has no `amend` row from `released`, so the edit is refused for a person too, and the answer is a new revision behind an `engineering-change` decision.

```ts
// packages/naive/src/engine/kinds/item-revision.ts
export type RevisionState = "absent" | "draft" | "in-review" | "released" | "superseded" | "obsolete";
export interface BomLine {
	readonly child: string;
	/** A made part pins a revision. A bought part pins none and names an approved supplier. */
	readonly rev: string | null; readonly qty: number;
	/** A UN/CEFACT Recommendation 20 unit code. */
	readonly unit: string; readonly source: "make" | "buy"; readonly supplier: string | null;
}
export interface RevisionData {
	readonly item: string; readonly rev: string; readonly author: string;
	/** The engineer of record, a person of the venture. */
	readonly approver: string | null; readonly supersedes: string | null; readonly lines: readonly BomLine[];
	/** Mastered by the CAD source (section 2); Naive pins the version it released and keeps no copy. */
	readonly geometry: { readonly source: string; readonly version: Sha } | null;
}
export type RevisionEvents = {
	draft: Pick<RevisionData, "item" | "rev" | "author">; amend: Partial<RevisionData>;
	submit: { readonly approver: string }; reject: { readonly why: string }; release: Record<string, never>;
	supersede: { readonly by: string }; obsolete: { readonly decision: string };
};

export const itemRevision: NodeKind<RevisionState, RevisionData, RevisionEvents> = {
	id: id("item-revision"),
	source: "events",
	states: {
		absent: { stage: "absent" }, draft: { stage: "proposed" }, "in-review": { stage: "proposed" },
		released: { stage: "done" }, superseded: { stage: "gone", absorbing: true },
		obsolete: { stage: "gone", absorbing: true },
	},
	initial: { s: "absent", data: { item: "", rev: "", author: "", approver: null, supersedes: null, lines: [], geometry: null } },
	events: {
		draft: act({ by: { who: "anyone" }, agent: "hold", refuse_rule: null, why: "anyone may draft a revision" }),
		amend: act({ by: { who: "anyone" }, agent: "hold", refuse_rule: null, why: "anyone may edit a draft" }),
		submit: act({ by: { who: "anyone" }, agent: "hold", refuse_rule: null, why: "anyone may submit a draft for review, naming its approver" }),
		reject: act({ by: { who: "party", field: f("approver") }, agent: "refuse", refuse_rule: "wrong-party", why: "only the approver the revision names sends it back" }),
		release: act({ by: { who: "party", field: f("approver") }, agent: "refuse", refuse_rule: "wrong-party", why: "only the approver the revision names releases it" }),
		supersede: implied("a released revision is superseded when a newer revision of its item is released"),
		obsolete: act({ by: { who: "person" }, agent: "refuse", refuse_rule: "door-elsewhere", why: "a person makes a revision obsolete on its engineering-change decision" }),
	},
	moves: [
		{ from: "absent", on: "draft", to: "draft" },
		{ from: "draft", on: "amend", to: "same" },
		{ from: "draft", on: "submit", to: "in-review" },
		{ from: "in-review", on: "reject", to: "draft" },
		{ from: "in-review", on: "release", to: "released", when: ["lines-resolve", "approver-not-author", "change-decided"] },
		{ from: "released", on: "supersede", to: "superseded" },
		{ from: "released", on: "obsolete", to: "obsolete", when: ["change-decided"] },
	],
	guards: {
		/** Every made line's revision is released. A bought line's approved supplier is attached by the door. */
		"lines-resolve": (c) => named(
			"a part this revision is made of is not released",
			over(c.depends("contains"), "item-revision").every((d) => d.stage === "done"),
		),
		"approver-not-author": (c) => named("the author of a revision does not release it", c.actor.id !== c.state.data.author),
		"change-decided": (c) => c.state.data.supersedes === null && c.state.s !== "released" ? null : named(
			"replacing or retiring a released revision needs a decided engineering-change decision",
			over(c.depends("derives"), "decision").some((d) => d.stage === "done"),
		),
	},
	reduce: () => todo(),
	fields: { released: { frozen: [f("item"), f("rev"), f("author"), f("approver"), f("supersedes"), f("lines"), f("geometry")] } },
	stored: { record: "item-revision", read: () => todo(), write: () => todo() },
};
```

When a revision that supersedes another is released, its line implies `supersede` on the old one. Every work order that is an `instance-of` the old revision then takes the `deprecated` cause the `instance-of` edge rule already raises, so the change's reach into open work shows on the graph without a new rule. A release in Onshape is not a release in Naive: it arrives as a signal that moves the pinned `geometry` version, a field Onshape masters, and the named approver still releases the revision here. After that, the action `mark-released` writes Naive's release back to Onshape (section 4.6).

### `nonconformance`

One kind for product, process, punch-list and safety findings. ISO 9001:2015 and ISO 45001:2018 both put nonconformity and corrective action in clause 10.2, and ISO 45001 adds incidents to the same clause. A punch item is a nonconformance of field work. A safety incident's disposition is the OSHA recordability determination under 29 CFR 1904, which is a person's. Under a regulated regime this kind does not run for that product (rule O4).

```ts
// packages/naive/src/engine/kinds/nonconformance.ts
export type NcState = "absent" | "open" | "contained" | "dispositioned" | "closed" | "void";
export type Disposition = "use-as-is" | "rework" | "repair" | "scrap" | "return-to-supplier" | "recordable" | "not-recordable" | "first-aid";
export interface NcData {
	readonly class: "product" | "process" | "punch" | "safety";
	/** True when the finding stops the work it affects. */
	readonly stop: boolean;
	/** The nodes it affects. Each one `requires` this node, so harm flows to them over an edge that exists. */
	readonly affects: readonly NodeId[]; readonly disposition: Disposition | null; readonly decision: string | null;
	readonly decided_by: string | null; readonly concurred_by: string | null;
}
export type NcEvents = {
	report: Pick<NcData, "class" | "stop" | "affects">; contain: { readonly how: string };
	disposition: { readonly decision: string; readonly disposition: Disposition; readonly concurred_by: string | null };
	verify: { readonly evidence: readonly string[] }; void: { readonly reason: string };
};

export const nonconformance: NodeKind<NcState, NcData, NcEvents> = {
	id: id("nonconformance"),
	source: "events",
	states: {
		absent: { stage: "absent" }, open: { stage: "open" }, contained: { stage: "open" },
		dispositioned: { stage: "open" }, closed: { stage: "done", absorbing: true },
		void: { stage: "gone", absorbing: true },
	},
	initial: { s: "absent", data: { class: "product", stop: false, affects: [], disposition: null, decision: null, decided_by: null, concurred_by: null } },
	events: {
		report: act({ by: { who: "anyone" }, agent: "hold", refuse_rule: null, why: "anyone may report a nonconformance or an incident" }),
		contain: act({ by: { who: "anyone" }, agent: "hold", refuse_rule: null, why: "anyone may contain it. Quarantine the material, stop the line or make the site safe" }),
		disposition: act({ by: { who: "person" }, agent: "refuse", refuse_rule: "door-elsewhere", why: "only a person dispositions a nonconformance, on its quality-disposition decision" }),
		verify: act({ by: { who: "person" }, agent: "hold", refuse_rule: null, why: "a person verifies that the disposition was carried out" }),
		void: act({ by: { who: "person" }, agent: "hold", refuse_rule: null, why: "a person voids a report raised in error" }),
	},
	moves: [
		{ from: "absent", on: "report", to: "open" },
		{ from: "open", on: "contain", to: "contained" },
		{ from: "contained", on: "disposition", to: "dispositioned", when: ["concurrence"] },
		{ from: "dispositioned", on: "verify", to: "closed", when: ["verifier-independent", "rework-evidenced"] },
		{ from: ["open", "contained"], on: "void", to: "void" },
	],
	guards: {
		"concurrence": (c) => {
			const p = c.payload as { disposition?: Disposition; concurred_by?: string | null } | null;
			const needs = p?.disposition === "use-as-is" || p?.disposition === "repair";
			return named("use-as-is and repair need the engineer of record's concurrence, from a second person", !needs || (!!p?.concurred_by && p.concurred_by !== c.actor.id));
		},
		"verifier-independent": (c) => named("the person who decided the disposition does not verify it", c.actor.id !== c.state.data.decided_by),
		/** Rework and repair close only on a complete rework order whose inspection passed, read over `requires`. */
		"rework-evidenced": () => todo(),
	},
	reduce: () => todo(),
	fields: { dispositioned: { frozen: [f("disposition"), f("decision"), f("decided_by"), f("concurred_by")] } },
	stored: { record: "nonconformance", read: () => todo(), write: () => todo() },
};
```

### `permit`

The authority owns a permit's state. Naive watches it and holds which work waits on it. So every move after drafting is an observation, and filing, resubmitting, requesting an extension and withdrawing are outside actions behind a decision (section 4.6). The one timer warns and never decides: when the code's lapse rule would void the permit (IBC and IRC section 105.5 voids a permit after 180 days with no work or no inspection, in most adoptions), the permit takes an `expired` cause of weight `down`, which the work order's `permits-active` guard reads. The state `expired` itself comes only from the authority.

```ts
// packages/naive/src/engine/kinds/permit.ts
export type PermitState = "absent" | "drafting" | "submitted" | "corrections" | "issued" | "finaled" | "expired" | "revoked" | "withdrawn";
export interface PermitData {
	/** The authority having jurisdiction, a party of the venture. */
	readonly authority: string; readonly scope: string; readonly number: string | null;
	/** Days without an inspection before the adopted code voids the permit, or null when it never lapses. */
	readonly lapse_days: number | null; readonly lapses_at: Instant | null;
}
export type PermitEvents = {
	draft: Pick<PermitData, "authority" | "scope" | "lapse_days">; abandon: { readonly reason: string };
	submitted: { readonly number: string | null; readonly signal: string }; corrections: { readonly signal: string };
	issued: { readonly number: string; readonly signal: string }; finaled: { readonly signal: string };
	expired: { readonly signal: string }; revoked: { readonly signal: string }; withdrawn: { readonly signal: string };
	inspected: { readonly inspection: string }; lapse: Record<string, never>;
};

const LAPSE: CauseKey = causeKey("expired", "lapse");

export const permit: NodeKind<PermitState, PermitData, PermitEvents> = {
	id: id("permit"),
	source: "events",
	states: {
		absent: { stage: "absent" }, drafting: { stage: "proposed" }, submitted: { stage: "open" },
		corrections: { stage: "open" }, issued: { stage: "open" }, finaled: { stage: "done", absorbing: true },
		expired: { stage: "gone", absorbing: true }, revoked: { stage: "gone", absorbing: true },
		withdrawn: { stage: "gone", absorbing: true },
	},
	initial: { s: "absent", data: { authority: "", scope: "", number: null, lapse_days: null, lapses_at: null } },
	events: {
		draft: act({ by: { who: "anyone" }, agent: "hold", refuse_rule: null, why: "anyone may draft a permit application" }),
		abandon: act({ by: { who: "person" }, agent: "hold", refuse_rule: null, why: "a person abandons a draft nobody filed" }),
		submitted: seen("the authority acknowledged the application"),
		corrections: seen("the authority asked for corrections"),
		issued: seen("the authority issued the permit"),
		finaled: seen("the authority finaled the permit"),
		expired: seen("the authority expired the permit"),
		revoked: seen("the authority revoked the permit"),
		withdrawn: seen("the application was withdrawn at the authority"),
		inspected: implied("a passed inspection on this permit restarts its lapse clock"),
		lapse: tick("the adopted code voids the permit when business time passes its lapse date"),
	},
	moves: [
		{ from: "absent", on: "draft", to: "drafting" },
		{ from: "drafting", on: "abandon", to: "withdrawn" },
		{ from: ["drafting", "corrections"], on: "submitted", to: "submitted" },
		{ from: "submitted", on: "corrections", to: "corrections" },
		{ from: ["drafting", "submitted", "corrections"], on: "issued", to: "issued" },
		{ from: "issued", on: "finaled", to: "finaled" },
		{ from: ["submitted", "corrections", "issued"], on: "expired", to: "expired" },
		{ from: "issued", on: "revoked", to: "revoked" },
		{ from: ["drafting", "submitted", "corrections", "issued"], on: "withdrawn", to: "withdrawn" },
		{ from: "issued", on: "inspected", to: "same" },
		{ from: "issued", on: "lapse", to: "same" },
	],
	reduce: () => todo(),
	raises: (event) => (event.kind === "lapse" ? [{ kind: "expired", about: "lapse", weight: "down" }] : []),
	clears: (event) => (event.kind === "inspected" ? [LAPSE] : []),
	timers: (state) =>
		state.s === "issued" && state.data.lapses_at !== null && !state.causes.some((c) => c.key === LAPSE)
			? [{ at: state.data.lapses_at, fire: { kind: "lapse", payload: {} } }]
			: [],
	stored: { record: "permit", read: () => todo(), write: () => todo() },
};
```

### `inspection`

An inspection is either the authority's, observed, or the venture's own hold point, signed by the inspector the record names. The two paths reach the same states through different events. `kindProblems` counts only acts for its injectivity rule, so `passed` (an observation) and `sign-off` (an act) may share a pair of states.

```ts
// packages/naive/src/engine/kinds/inspection.ts
export type InspectionState = "absent" | "requested" | "scheduled" | "passed" | "failed" | "partial" | "cancelled";
export interface InspectionData {
	readonly type: string; readonly authority: "outside" | "internal"; readonly permit: string | null;
	readonly work_order: string | null;
	/** For an internal inspection, the person who signs it. Never the crew lead of the work it inspects. */
	readonly inspector: string | null; readonly crew_lead: string | null;
}
export type InspectionEvents = {
	request: Pick<InspectionData, "type" | "authority" | "permit" | "work_order" | "inspector">;
	cancel: { readonly reason: string }; scheduled: { readonly at: Instant; readonly signal: string };
	passed: { readonly signal: string }; failed: { readonly signal: string; readonly items: readonly string[] };
	partial: { readonly signal: string }; "sign-off": { readonly evidence: readonly string[] };
	reject: { readonly items: readonly string[] };
};

const OPEN_REQUEST: readonly InspectionState[] = ["requested", "scheduled"];

export const inspection: NodeKind<InspectionState, InspectionData, InspectionEvents> = {
	id: id("inspection"),
	source: "events",
	states: {
		absent: { stage: "absent" }, requested: { stage: "proposed" }, scheduled: { stage: "open" },
		passed: { stage: "done", absorbing: true }, failed: { stage: "open" }, partial: { stage: "open" },
		cancelled: { stage: "gone", absorbing: true },
	},
	initial: { s: "absent", data: { type: "", authority: "outside", permit: null, work_order: null, inspector: null, crew_lead: null } },
	events: {
		request: act({ by: { who: "anyone" }, agent: "hold", refuse_rule: null, why: "anyone may request an inspection; the outside request is an action whose class the venture may tighten" }),
		cancel: act({ by: { who: "anyone" }, agent: "hold", refuse_rule: null, why: "anyone may cancel an inspection that has not happened" }),
		scheduled: seen("the authority scheduled the inspection"),
		passed: seen("the authority passed the inspection"),
		failed: seen("the authority failed the inspection"),
		partial: seen("the authority passed part of the inspection"),
		"sign-off": act({ by: { who: "party", field: f("inspector") }, agent: "refuse", refuse_rule: "wrong-party", why: "only the inspector the record names signs off an internal inspection" }),
		reject: act({ by: { who: "party", field: f("inspector") }, agent: "refuse", refuse_rule: "wrong-party", why: "only the inspector the record names fails an internal inspection" }),
	},
	moves: [
		{ from: ["absent", "failed", "partial"], on: "request", to: "requested" },
		{ from: OPEN_REQUEST, on: "scheduled", to: "scheduled" },
		{ from: ["requested", "scheduled", "partial"], on: "passed", to: "passed" },
		{ from: OPEN_REQUEST, on: "failed", to: "failed" },
		{ from: OPEN_REQUEST, on: "partial", to: "partial" },
		{ from: ["requested", "scheduled", "partial"], on: "sign-off", to: "passed", when: ["internal", "inspector-independent"] },
		{ from: OPEN_REQUEST, on: "reject", to: "failed", when: ["internal"] },
		{ from: ["requested", "scheduled", "failed", "partial"], on: "cancel", to: "cancelled" },
	],
	guards: {
		"internal": (c) => named("an authority's inspection is never signed inside Naive", c.state.data.authority === "internal"),
		"inspector-independent": (c) => named("the crew lead of the work does not inspect it", c.state.data.inspector !== c.state.data.crew_lead),
	},
	reduce: () => todo(),
	stored: { record: "inspection", read: () => todo(), write: () => todo() },
};
```

A `passed` line on an inspection whose `permit` is set implies `inspected` on that permit, which clears the lapse cause. Firing reactions across nodes during one replay over every object is the timeline unit's work and is not built, which `AGENTS.md` already says.

### `unit`, the first derived kind

A unit is one built thing with a serial: a house, a robot, a reactor module. Its record holds identity only. Its state is a pure function of its edges, which makes it the first use of `DerivedKind` and the place where the digital thread reads as one word.

```ts
// packages/naive/src/engine/kinds/unit.ts
export type UnitState = "planned" | "building" | "built" | "certified" | "scrapped";
export interface UnitData {
	readonly open_orders: number; readonly open_findings: number; readonly missing_certificates: readonly NodeId[];
}

/**
 * planned: no work order of the unit has left planned.
 * building: some work order is released, running, held or complete, and not every one is complete or closed.
 * built: every work order it `contains` is complete or closed.
 * certified: built, every inspection and permit it `requires` is passed or finaled (a certificate of occupancy is a
 *   permit's final), and no nonconformance or contradiction gap it `requires` is open.
 * scrapped: a nonconformance against it closed with disposition scrap.
 */
export const unit: DerivedKind<UnitState, UnitData> = {
	id: id("unit"),
	source: "edges",
	states: {
		planned: { stage: "proposed" }, building: { stage: "open" }, built: { stage: "open" },
		certified: { stage: "done" }, scrapped: { stage: "gone" },
	},
	reads: ["contains", "requires"],
	after: [],
	derive: () => todo(),
};

// Registration, as workers.ts registers the worker: one `register` per kind.
export const INDUSTRIAL = [workOrder, itemRevision, nonconformance, permit, inspection] as const;
export const INDUSTRIAL_DERIVED = [unit] as const;
```

<!-- kinds:end -->

### What is not a kind, and why

| Candidate | Why it has no kind |
|---|---|
| BOM | it has no life apart from its revision: it is released, frozen and superseded with it |
| Engineering change order | it is a decision record of class `engineering-change`; the revision's `change-decided` guard reads it over `derives` |
| Inventory, lots and balances | quantities are a ledger: `inventory-movement` is an append-only log (data category transactional), and a balance is a fold over it. Containment of a lot is the nonconformance's `affects` |
| MRP | it is one pure function from demand, revisions, balances, open orders and lead times to proposed work orders and purchase orders. Its output enters as `plan` events and as held purchase-order drafts, because a purchase order is `spend-money` |
| Shipment | the carrier owns its state; a field the carrier's source masters holds it |
| Safety incident | the nonconformance kind with class `safety`, after ISO 45001 clause 10.2 |
| Maintenance order | the work-order table under a second kind id owned by the assets function, once a venture needs it |
| Contradiction, discrepancy, count variance | the shipped `gap` kind, unchanged (section 4.7) |

## 4. Ports and adapters

### 4.1 Where the port lives

`AGENT_STACK` section 14 decided one port per layer Naive does not own, each filled by adapters. Industrial systems of record are the tools layer's systems of record, so they share one port, `SystemPort`.

Its types sit in `packages/naive/src/platform/ports/system.ts`, layer A. The unit order of `AGENTS.md` is `core`, `records`, `phases`, `terms` and `store`, `platform`, `engine` and on, and each unit imports only the units before it. The port needs the generated `Connection` type from `records` and the `SourceMap` type from `store`, so it cannot sit in `core`. `scripts/dependency-rules.json` lets `platform` import only `core`, `records` and `store`, which is exactly what the port needs, and `engine`, where the kinds sit, may import `platform`. `scripts/layers.json` gives every file under `packages/naive/src/platform/` layer A by its longest matching path, so the new folder needs no line of its own.

Registration is one host hook, `registerHook("systems", resolve)` in `packages/naive/src/core/runtime.ts`, beside `judge`, `site`, `trace`, `sandbox`, `git`, `sql` and `agent`. `core` cannot name the port's type, so `Hooks` types the new hook as `(connection: string) => unknown`, the way `AgentSandboxSpec` types its policy as `unknown`, and `systemFor` in `platform/ports/` checks the returned object against the port's shape before anyone calls it. With no resolver, `systemFor` fails closed with `missingHook`, and facts still arrive by hand.

<!-- ports:start -->

### 4.2 The port

```ts
// packages/naive/src/platform/ports/system.ts (layer A). Design only: not written to the repository.
import { Data, type Effect } from "effect";
import type { Connection } from "../../records/types/records.d.ts";
import type { SourceMap } from "../../store/connectors/resolve.ts";
import type { KindId, RegisteredKind, Sha } from "../graph/machine.ts";

declare const brand: unique symbol;
type Brand<T, B extends string> = T & { readonly [brand]: B };

export type ConnectionId = Brand<string, "ConnectionId">; // the name of it/connections/<id>.json
export type ExternalRef = Brand<string, "ExternalRef">; // the outside system's stable id for one thing (contract 5)
export type Cursor = Brand<string, "Cursor">; // where the last observe stopped, kept in .naive/ports/<connection>.json
/** A person's approval of one action with one payload. Only the decision door mints one, so no adapter or agent can. */
export type Approval = Brand<{ readonly decision: string; readonly by: string; readonly class: string; readonly payload_sha: Sha }, "Approval">;

/** One fact the outside system reports, parsed by the adapter from the vendor's JSON at the boundary. */
export interface Observed {
	/** A signal type the adapter's manifest declares. */
	readonly type: string;
	readonly subject: ExternalRef;
	/** When it happened outside, ISO 8601: valid time, which may be long before Naive hears of it. */
	readonly time: string;
	readonly props: Readonly<Record<string, unknown>>;
}
export interface ApprovedAction {
	/** An action id the connection record lists. */
	readonly action: string;
	readonly subject: ExternalRef | null;
	readonly input: Readonly<Record<string, unknown>>;
	/** Null only for an action whose approval class is null. */
	readonly approval: Approval | null;
	/** `<connection>:<decision or node event>:<action>`, so a retry returns the stored receipt (contract 7). */
	readonly key: string;
}
export interface Receipt { readonly key: string; readonly external: ExternalRef | null; readonly replayed: boolean }
/** One subject as the outside system holds it now, for reconciliation. */
export interface Reading { readonly subject: ExternalRef; readonly fields: Readonly<Record<string, unknown>>; readonly state: string | null }

export class Unreachable extends Data.TaggedError("Unreachable")<{ connection: ConnectionId; message: string }> {}
export class Unauthorized extends Data.TaggedError("Unauthorized")<{ connection: ConnectionId; message: string }> {}
export class Rejected extends Data.TaggedError("Rejected")<{ connection: ConnectionId; action: string; message: string }> {}
export class Unparseable extends Data.TaggedError("Unparseable")<{ connection: ConnectionId; at: string; message: string }> {}
export type AdapterError = Unreachable | Unauthorized | Rejected | Unparseable;

/** The one port every outside system of record fills. Four calls, each an Effect that fails closed. */
export interface SystemPort {
	/** What happened since the cursor. A webhook only wakes this call; it never writes a record. */
	readonly observe: (since: Cursor | null) => Effect.Effect<{ readonly facts: readonly Observed[]; readonly next: Cursor }, AdapterError>;
	/** The fields this connection masters for one subject: the source map's attribute reads. */
	readonly read: (subject: ExternalRef, fields: readonly string[]) => Effect.Effect<Readonly<Record<string, unknown>>, AdapterError>;
	/** Do one approved action. Idempotent on its key. Only the action runner calls it, after actionRefusal answered null. */
	readonly act: (action: ApprovedAction) => Effect.Effect<Receipt, AdapterError>;
	/** The current copies of Naive's facts the outside system holds, for the reconciliation of contract 7. */
	readonly snapshot: (subjects: readonly ExternalRef[]) => Effect.Effect<readonly Reading[], AdapterError>;
}

/** The port for one connection, from the host's `systems` hook, checked against this shape. No hook fails closed. */
export declare const systemFor: (connection: ConnectionId) => Effect.Effect<SystemPort, Unreachable>;
```

### 4.3 What an adapter declares

An adapter ships a manifest, record type `system-adapter` (`system-adapter.schema.json`). The name avoids `adapter.schema.json`, which already means a harness or platform adapter.

```ts
export interface SystemAdapterManifest {
	readonly id: string;
	readonly cluster: string; // a capability cluster id (section 5)
	/** The eight-point contract filled for this vendor, less the venture's own values. A venture copies it into it/connections/. */
	readonly connection: Omit<Connection, "id" | "status" | "source" | "external_id">;
	/** The fields it may master: the most it will ask a connection to grant (rule O3). */
	readonly authority: readonly { readonly record: string; readonly attribute: string }[];
	/** The signal types its facts arrive as, each with the rating its facts carry (Admiralty grade, as signals already use). */
	readonly signals: readonly { readonly type: string; readonly version: string; readonly rating: string }[];
	/** How its state words become node events. Every event named is an observation of that kind. */
	readonly states: readonly {
		readonly signal: string; readonly kind: string; readonly where: Readonly<Record<string, string>>; readonly event: string;
		/** How telemetry is cut to state changes (rule O2). Required for a cluster whose gaps include physical-control. */
		readonly aggregate: "state-change-only" | "threshold" | null;
	}[];
	/** What it may do outside. A send, payment or signature names its class, as check-connections.ts already requires. */
	readonly actions: readonly {
		readonly id: string; readonly approval: string | null;
		readonly kind: "send" | "payment" | "signature" | "create" | "update" | "delete" | "other";
		/** The signal type the effect comes back as. Naive believes an action happened only when the outside system says so. */
		readonly returns_as: string | null;
	}[];
	/** The copies of Naive's fields it keeps, which become where-used children and what reconciliation compares. */
	readonly copies: readonly { readonly record: string; readonly fields: readonly string[] }[];
}

/** What a venture grants: its connection record, its source map, the kinds registered, its classes and its cluster's gaps. */
export interface Grant {
	readonly connection: Connection;
	readonly sources: SourceMap;
	readonly kinds: ReadonlyMap<KindId, RegisteredKind>;
	readonly classes: readonly string[]; // the classes in its permission records and function matrices (EE-309)
	readonly gaps: readonly string[]; // the gap kinds of the manifest's cluster, from capability-clusters.json
	/** The fields each kind projects, by record type: the keys `stored.write` returns (rule O1). */
	readonly projected: Readonly<Record<string, readonly string[]>>;
}

/**
 * Every line of a manifest that asks for more than the venture grants, one sentence each. Empty when it fits. Pure.
 * Grants narrow from the source map to the connection record to the manifest (rule O3), so it lists:
 * an `authority` entry the connection's authoritative_for lacks, that the source map does not resolve to the
 * connection's source, or that names a projected field (O1);
 * a `states` entry whose event the kind lacks, or that is not an observation the projector fires;
 * a `states` entry with no `aggregate` when the cluster's gaps include physical-control (O2);
 * an action the connection does not list, whose class differs from the connection's or is not in decision rights,
 * or a send, payment or signature with no class;
 * a `copies` entry naming a field Naive does not own.
 */
export declare const manifestProblems: (manifest: SystemAdapterManifest, grant: Grant) => readonly string[];

/**
 * Why the action runner will not call `act`, or null. Pure. In order: the connection is connected; it lists the
 * action; an action whose class is not null carries an Approval of that class, from a decision a person decided and
 * that is still decided, whose payload hash is the hash of this input; and the capability covering it is unlocked.
 */
export declare const actionRefusal: (input: {
	readonly connection: Connection;
	readonly action: ApprovedAction;
	/** The input's sha256 as canonical JSON, the rule the provenance log hashes a line by. */
	readonly input_sha: Sha;
	readonly decision: { readonly id: string; readonly class: string; readonly status: string; readonly decided_by_person: boolean } | null;
	readonly capability_open: boolean;
}) => string | null;
```

<!-- ports:end -->

`check-adapters.ts` runs `manifestProblems` over every manifest a venture adopts, with the venture's connection record, source map, decision rights and `kinds()`, and fails on any sentence. It also renders each signal type's worked cases, as `check-signals.ts` does today.

### 4.4 Where adapters live

EE-041 splits the offline framework from the platform that reaches vendors, and this design keeps the split.

| Naive ships (framework) | Mentura's platform library ships |
|---|---|
| the port types, `systemFor`, `manifestProblems` and `actionRefusal` in `packages/naive/src/platform/ports/`, and the `systems` hook in `packages/naive/src/core/runtime.ts` | one folder per vendor under `packages/platform/adapters/<vendor>/` in tchjhnsn/reflect: `manifest.json`, `signals/` in the naive-signal-library@1 layout, `port.ts`, recorded fixtures and a README |
| the contract suite `packages/naive/src/platform/ports/suite.ts`, run against recorded fixtures and an in-memory adapter, as `packages/naive/src/store/connectors/suite.ts` is for connectors | the webhook endpoints, signature checks (contract 4) and credentials, by variable name only |
| `system-adapter.schema.json` and `check-adapters.ts` | registration of each adapter with the hook when Mentura hosts the venture |
| adapter zero: a person's signal (`naive signals emit`, which exists) and a CSV import, with no vendor | |
| the action runner, which calls `actionRefusal` and then `act`, and the contradiction reader of section 4.7 | |

Naive's catalogs never name a vendor, as `capability-clusters.json` already says. A venture's connection record names its own system. A venture's own adapter, for its own robots or printers, is the venture's code, registered by its host behind the same port.

### 4.5 The flow in

1. A vendor's webhook reaches Mentura, which checks its signature. The webhook wakes a pull and writes nothing.
2. The pull calls `observe(cursor)`. The adapter parses the vendor's JSON into `Observed` facts, which is the one place outside data is validated, and aggregates telemetry to state changes.
3. Each fact becomes a signal in the connection's library, after the guardrail screen (EE-259). Its id is its content hash and its producer is the connection, so the same fact sent twice is the same signal.
4. Listeners render the signals, and the projector's write meets the door. The door decodes the write into observation events fired by the projector, and the table admits or refuses each one.
5. An admitted event moves the node, and propagation brings its causes to the nodes that depend on it. A refused observation becomes a reading for a contradiction gap (section 4.7).

A listener's criterion already carries a rating floor. A scraped permit feed rated C3 therefore feeds readings that can open a gap, and only the authority's own feed, or a person's signal, moves a permit.

### 4.6 The flow out

1. An agent or a person proposes an action. For an action with an approval class, a decision of that class is filed with the action as a candidate.
2. A person decides. The decision door mints the `Approval`, carrying the decision, the person, the class and the sha256 of the action's input.
3. The action runner asks `actionRefusal`, which refuses unless the connection is connected and lists the action, the Approval's class is the action's, the decision is still decided by a person, its payload hash is this input's, and the capability covering the action is unlocked. A changed payload needs a new decision.
4. The runner calls `act` with the key `<connection>:<decision>:<action>`. A retry returns the stored receipt with `replayed: true`.
5. No node moves on the receipt. The effect returns as the signal `returns_as` names, and that observation moves the node. A permit is `submitted` when the portal or a person says it was filed, not when Naive sent it.

An action whose class is null, such as `mark-released` after a revision's named approver released it, carries no Approval and still passes the other checks. An agent never calls `act`, because `runtime-providers.ts` already gives a worker no network rule for an action that names an approval class.

### 4.7 Contradictions between an outside fact and Naive's record

The ownership model leaves three cases, and only two of them are contradictions.

1. **The outside system owns the field.** There is no contradiction. A WMS that masters movements and reports 40 units on hand is right by definition. The work order that needs 60 meets `materials-allocated` false at release, and propagation carries the consequence.
2. **An outside copy of a Naive field differs.** The copy is a where-used child, and the reconciliation of contract 7 reads it with `snapshot`. The reading is `evidence-differs` on `gap/<node>#<field>`.
3. **An observation has no row from the node's state.** The door refuses it, the signal stays in the library and the projector's cursor moves on. The refusal is `evidence-differs` on `gap/<node>#status`. A crew reporting progress on a held order is this case.

In both cases the gap is the shipped kind, with its table, its Lean theorems and its two choices unchanged. Its target is Naive's value, its baseline is the outside reading, and a reading that matches is `evidence-matches`. Like every gap it is stored nowhere: the reader folds the readings in the signal library and the decision beside them through the real `step` on each call.

The fold covers one **episode**: the readings since the later of Naive's last write of the field and the last reading that matched, that reading included. The shipped `reduce` adds one to `differed` on each `evidence-differs`, and an episode holds no match after its first reading, so `differed` counts the readings in a row that differed. A person hears of a contradiction only when the episode's gap is `open` and `differed` is at least 2, so a webhook that arrives before its pull, or one stray report, never reaches a person.

<!-- reader:start -->

```ts
// packages/naive/src/engine/contradiction.ts (layer B). Design only: not written to the repository.
import type { Actor, EventOf, Instant, NodeState, StepCtx } from "../platform/graph/machine.ts";
import { step } from "../platform/graph/machine.ts";
import { gap, type GapData, type GapEvents, type GapState } from "./kinds/gap.ts";

/** One reading of one field of one node: the outside system's word against Naive's value at that moment. */
export interface FieldReading { readonly signal: string; readonly at: Instant; readonly matches: boolean }
/** A person's answer on the contradiction's decision, once it is decided. */
export interface Answer {
	readonly decision: string;
	readonly choice: "change-the-thing" | "change-the-target";
	readonly reason: string;
	readonly by: Actor;
	readonly at: Instant;
}

const EVIDENCE: Actor = { kind: "system", id: "evidence" };
type Fired = { readonly at: Instant; readonly actor: Actor; readonly event: EventOf<GapEvents> };

/** The gap `gap/<node>#<field>` over its current episode, through the shipped gap table and the real `step`. Pure. */
export function contradictionState(readings: readonly FieldReading[], answer: Answer | null, written: Instant | null, at: Instant): NodeState<GapState, GapData> {
	const fresh = readings.filter((r) => written === null || r.at > written);
	const lastMatch = fresh.reduce((found, r, i) => (r.matches ? i : found), -1);
	const episode = fresh.slice(Math.max(lastMatch, 0));
	const fired: Fired[] = episode.map((r) => ({
		at: r.at, actor: EVIDENCE,
		event: r.matches ? { kind: "evidence-matches", payload: { why: r.signal } } : { kind: "evidence-differs", payload: { why: r.signal } },
	}));
	const start = episode[0]?.at;
	if (answer && start !== undefined && answer.at > start) {
		fired.push({
			at: answer.at, actor: answer.by,
			event: answer.choice === "change-the-thing"
				? { kind: "change-the-thing", payload: { decision: answer.decision } }
				: { kind: "change-the-target", payload: { decision: answer.decision, reason: answer.reason } },
		});
	}
	fired.sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
	let state: NodeState<GapState, GapData> = { s: gap.initial.s, data: gap.initial.data, causes: [] };
	for (const e of fired) {
		const ctx: StepCtx = { actor: e.actor, at, depends: () => [], override: null, party: () => false, admitted: false };
		state = step(gap, state, e.event, ctx).to;
	}
	return state;
}

/** A person hears of a contradiction only when its episode is open and two readings in a row differed. */
export const fileDecision = (s: NodeState<GapState, GapData>): boolean => s.s === "open" && s.data.differed >= 2;
```

<!-- reader:end -->

When `fileDecision` holds, the framework files one open decision, `contradiction-<node key>-<field>` (then `-2` and on once one is decided), class `domain-fact`, drafted by the framework, with the gap's own two choices as EE-211 candidates. It names the node in `applies_to`, so the node takes the `undecided` cause the `decides` edge already raises, and the work order's `no-open-decision` guard keeps it from closing. A rerun files nothing already filed, in any status.

- **change-the-thing**: Naive's record is right. The correction goes out as an action through the adapter, with that action's class and so with an Approval, or a person fixes the count, the machine or the site, or retracts the signal. The gap reaches `met` when the next reading matches.
- **change-the-target**: the outside reading is right, and the person gives a reason, which the gap's `has-reason` guard requires. For a field Naive masters, `mentura merge` patches it. For `status`, which only the machine writes (rule O1), the person fires the acts that make the observation possible in their own name, such as `resume`, each still needing its row, and `naive signals replay` renders the held signal again. Either write starts a new episode, so the absorbing `target_changed` never traps a later reading.

Nothing is overwritten and nothing is dropped. An agent never chooses: a choice by anyone but a person is refused as `door-elsewhere`, as the gap table already says. A stock count is the common case: a count signal that differs twice from the fold of the movement log reaches a person, and the correction is one more movement in that person's name.

## 5. New capability clusters, gap kinds and decision classes

### Gap kinds, added to `capability-clusters.json`

These are the catalog's reasons a cluster exists, not the gap node kind of section 4.7. `specialist-engine` means a computation decades deep, with the interface people work in, that the record store cannot be: a geometry kernel, a BIM model, a solver, a CPM scheduler. `physical-control` means the system commands or reads machines in the physical world, where a late or wrong message can hurt someone; Naive reads what happened, aggregated to state changes, and is never in the loop. Capture on site is the existing `ui-preference` gap joined with `runtime`, so it needs no new gap kind.

### Capability clusters

| id | Functions | Gaps | Why |
|---|---|---|---|
| `design-and-engineering` | products, supply-chain | specialist-engine | geometry, drawings and models live in CAD and PDM; the revision and its release live in Naive |
| `machines-and-sensors` | supply-chain, assets | physical-control, runtime | MES, PLCs, robot fleets and telematics report what machines did |
| `permits-and-authorities` | risk-and-compliance, supply-chain, assets | regulated-authority | the authority decides permits and inspections; Naive files through a person and watches |
| `regulated-quality` | supply-chain, risk-and-compliance | regulated-authority | a qualified system masters regulated quality records whole (rule O4) |
| `freight-and-carriers` | supply-chain | network-or-money-rail | carriers move goods and own tracking |
| `field-capture` | supply-chain, assets, human-capital | ui-preference, runtime | crews record work on site, offline, on a phone |

### Decision classes, added to the function matrices and the permission records

Since EE-309 a decision record keeps only the question and the answer, and who may decide is configuration in the role's permission record at `it/permissions/<role>.json`, read through `rightsOf` in `packages/naive/src/engine/permissions.ts` and held to `rightErrors`. So the default rights of the function agent that raises it live in that function's `decisions.json`, and a business that wants someone else to hold it writes that role's permission record. Widening a record to hold one of these classes is a `security-loosening` decision, which only a person answers.

| id | Description | Owner | Level |
|---|---|---|---|
| `engineering-change` | replacing or retiring a released revision, or a deviation from one | engineering-lead, a person | recommend-approve; escalate for an item marked critical |
| `quality-disposition` | the disposition of a nonconformance, or the recordability of an incident | quality-lead, a person | recommend-approve; never delegated to an agent; use-as-is and repair need a second person's concurrence |
| `release-work` | releasing work to the floor or the field, which commits crew, material and machine time and puts people near hazards | production-lead or site-lead, a person | decide-inform; delegable to a person, never to an agent |

Filing a permit application uses the existing `legal-or-terms`, because the applicant attests to the authority. Booking freight uses `spend-money`. A contradiction uses the existing `domain-fact`. Requesting an inspection has no class by default, because a request can be cancelled, and a venture that pays reinspection fees may tighten it to `release-work`.

### What does not change, and how it fits the element anatomy

No new edge kind, cause kind, system id or event class. `machine.ts`, `admit.ts`, `gap.ts`, the connection kind, `Machine.lean`, `Gaps.lean` and `Causes.lean` stay as they are. The new kinds use `projector` for observations, `evidence` for reactions and `clock` for timers, and they reach other nodes over `instance-of`, `requires`, `contains`, `derives` and `decides`, which `EdgeKind` already lists.

The kinds fill parts `docs/design/ELEMENT_ANATOMY_2026-12-04.md` already names. `record-types` and `decision-classes` gain the five kinds and the three classes. `controls` gets its first source in code, because every person-only act and every party guard here is a control the authority table prints. `applications-and-tools` reads the connections whose manifests pass `manifestProblems`. APQC 4.1.3, 4.3.1 to 4.3.4 and 2.3 already have workflows and skills, and these kinds give their elements records to write.

## 6. Vendors per layer, and the first two adapters

"Public API" here means the vendor publishes documentation for an API a customer can call. No call was made for this design. "Customer only" means the API exists for paying customers or partners and its documentation is not open. "Unconfirmed" marks a claim from memory that a reviewer should check before relying on it.

| Layer | Vendors, with whether each has a public API |
|---|---|
| Engineering and PLM | Onshape: yes, REST with webhooks. Autodesk Platform Services (Fusion, Vault, Revit models, Autodesk Construction Cloud): yes. OpenBOM: yes, unconfirmed. Duro: yes, unconfirmed, and acquired by Altium in 2025 per an earlier scan, also unconfirmed. Arena PLM and Siemens Teamcenter: customer only. SolidWorks PDM: no hosted API, a desktop SDK |
| MRP and inventory | Katana: yes. MRPeasy: yes, unconfirmed. Odoo: yes, external JSON-RPC, and its code is copyleft, so study the data model only. NetSuite (SuiteTalk REST) and Acumatica: customer only |
| Production and MES | First Resonance ION: yes, GraphQL, and its developer portal answered on 2026-12-06. Tulip: yes. MachineMetrics: yes, unconfirmed. Ignition (Inductive Automation): no vendor API; it runs on the venture's own gateway and speaks OPC UA |
| Regulated quality | ETQ Reliance, MasterControl, Intelex: customer only, unconfirmed |
| Permits | Accela Civic Platform: yes, per agency, and each jurisdiction decides whether its instance is open. Shovels: yes, read-only permit data from more than 1,800 jurisdictions, per its listings. Tyler EnerGov: customer only |
| Field and construction | Procore: yes, REST with webhooks. CompanyCam: yes, unconfirmed. Fieldwire: unconfirmed |
| Safety | SafetyCulture: yes. OSHA Injury Tracking Application: yes, for Form 300A submission, unconfirmed |
| Machines and telematics | Samsara: yes. John Deere Operations Center: yes, through its developer program. Caterpillar VisionLink: customer only, through the ISO 15143-3 telematics feed |
| Assets and maintenance | MaintainX, UpKeep: yes |
| Procurement | Ramp, Bill.com: yes. Coupa: customer only |
| Logistics | Flexport, EasyPost, Shippo: yes. project44: customer only |
| Money | Stripe, Plaid, Mercury, QuickBooks Online, Xero, Avalara: yes |
| People | Gusto: yes, with partner approval. Rippling, ADP: customer or partner only |
| Scheduling | Oracle Primavera P6 EPPM: customer only |

### The first two adapters

**Adapter zero is already built.** A person in the field emits a signal with `naive signals emit`, and the projector moves the node. Every jurisdiction without an API, and every crew without an app, starts there.

**1. Procore.** House builders and general contractors in Texas already use it, so a builder adopts Naive without moving its crews. Procore carries inspections, daily logs, observations and punch items, and it sends webhooks. The adapter is read-only at first: it exercises the whole flow in, the projector's observations on `work-order` and `inspection`, the where-used copies, and the contradiction gap of section 4.7, with no action out. That keeps the first adapter's risk to one direction.

**2. Onshape.** Its REST API and webhooks report releases and revisions, so it exercises the other half of the ownership model: a field mastered outside (`item-revision.geometry`), a release by a named party, a BOM imported as a revision's draft `lines`, and the first action out, `mark-released`. TerraFirma's robots and any factory startup design parts in mechanical CAD. Autodesk Platform Services is the third adapter, for builders whose plans live in Revit.

The two together cover both ends of the thread, a definition released and work done against it, and the work order's `revision-released` guard joins them. A permit portal waits until a venture names its jurisdiction, because Accela's API is opened agency by agency.

## 7. What stays unproven

1. **The premise.** No industrial founder has said they want one store over Procore, Onshape and an ERP. Warp Drive works for Tesla and SpaceX because one company wrote it for its own process. That a framework can do the same for many startups is a bet. It needs interviews with ICON, American Housing Corporation and TerraFirma before any kind is built.
2. **Volume and latency.** A factory may write tens of thousands of inventory movements a day, and each router write takes the one timeline lock, appends a provenance line and stores a blob. A webhook wakes a pull, so an observation lands in seconds to minutes: enough for an ERP, too slow for anything near a machine, which is why physical control stays outside. Neither number has been measured, and the movement log may need its own store.
3. **Permissive observation rows.** The rule that a missed fact never becomes a contradiction depends on each from-list matching how a real vendor's states move. Procore's and Accela's state words have not been mapped.
4. **Order of arrival.** Replay runs in transaction order. A report that happened before a hold but arrives after it has no row and becomes a reading for a gap. The two-reading rule damps one stray report, but whether it buries a poorly connected site in decisions is unmeasured.
5. **The person bottleneck.** `release`, `resume` and `cancel` are a person's. A factory that releases hundreds of orders a shift may need a person to release a schedule as one act. That event is not designed.
6. **Regulated quality.** Rule O4 keeps Naive from claiming NQA-1, but a nuclear QA program may still judge whether a non-quality tool may gate work on quality records at all. NQA-1 Part II Subpart 2.7 governs software used in quality work, and no QA lead has read this design.
7. **Stop-work by agents.** `hold` is anyone's. The cost of an agent holding work wrongly is not measured, and a venture may want holds by agents to raise a decision rather than stop the line.
8. **The source map's limits.** Rule O1's check reads the projected fields by calling `stored.write` on the initial state, so a kind whose `write` returns different keys in different states would slip past it. Rules O2 and O3 lean on the limit of one top-level field, so a BOM whose lines are mastered partly in CAD cannot be split by line.
9. **The projector as the one voice of outside facts.** Using `projector` adds no system id, so authority alone cannot tell which connection spoke. The signal's producer does, and whether that is enough for an audit is untested.
10. **What the machine and the host lack.** The door admits only the worker and the target part today. `stored.intents`, timers that fire on their own, `party` (which `admit` answers false for every field), propagation, reactions across nodes in one replay, and the door reading the source map for rule O4 are not built, so the tables are right as tables and do not run in a venture until those units land. `hostHook` answers undefined on a laptop, so a vendor adapter runs only when Mentura hosts the venture, and a laptop venture has adapter zero.
11. **Vendor API claims.** The table is from public documentation and memory. Each "unconfirmed" row needs a check, and none of the APIs has been called.
12. **Field use without Naive's own screen.** Naive is headless. A crew on a slab needs a phone screen, and whether that is Mentura, a capture app or a harness is not designed here.

## 8. Build order

Each unit is one pull request whose check proves it before the next starts.

1. This design and a decision record that changes `BUILD_OR_INTEGRATE` section 3. Check: `check-docs-claims.ts`.
2. The three decision classes: the default rows in each owning function's `decisions.json`, and the permission record rules (after #410 and #416 merge). Check: `check-delegation.ts` and `rightErrors`.
3. The two gap kinds and six clusters. Check: `check-connections.ts` on one connection of each new cluster, and the connection kind's door on each (after #412 merges).
4. `item-revision`, with its record type and BOM lines. Check: its kind test, `node scripts/graph-lean.ts --check` and `lake build`.
5. `work-order`, the `qualification` record its crew guard reads, the `inventory-movement` log and MRP as a pure function. Same checks, and MRP's cases.
6. `nonconformance` and `inspection`, then `permit`. Same checks.
7. The port in `platform/ports/`, `manifestProblems`, `actionRefusal`, the `systems` hook, the contract suite and adapter zero. Check: the suite against the in-memory adapter, `scripts/dependency-rules.ts` and `scripts/layer-rules.ts`.
8. The contradiction reader on the shipped gap. Check: the episode cases of the harness, as a test.
9. The Procore adapter, read-only, in Mentura's platform library, then the Onshape adapter. Check: the suite against recorded fixtures.
10. A fixture venture, a small house builder, runs a work order from a released revision to closed, with one nonconformance, one inspection and one contradiction, on adapter zero and then on recorded Procore fixtures, with the same records.

## 9. Diagrams

### The architecture

```mermaid
flowchart LR
  OUT["Outside systems: CAD and PDM, capture apps, MES and telematics, permit portals, qualified QMS, money and carriers"]
  subgraph PLAT["Mentura platform library"]
    AD["System adapters: manifest, signal types, port"]
    WH["Webhooks and signature checks"]
  end
  subgraph NAIVE["Naive, headless"]
    PORT["platform/ports: SystemPort, systemFor, manifestProblems, actionRefusal, suite"]
    SIG["Signal library and listeners"]
    PROJ["Projector"]
    DOOR["Door: admit"]
    KINDS["Kinds: item-revision, work-order, nonconformance, permit, inspection"]
    UNIT["Derived: unit"]
    GAP["Shipped gap kind: gap/node#field"]
    SM["Source map, where-used, connections"]
    DEC["Decision records"]
    RUN["Action runner"]
  end
  PERSON["Person in the field"]
  OUT --> WH
  WH -->|wakes a pull| AD
  AD -.->|registerHook systems, by the host| PORT
  AD -->|observe| PORT
  PORT -->|facts become signals| SIG
  PERSON -->|naive signals emit| SIG
  SIG --> PROJ
  PROJ -->|observations, projector only| DOOR
  SM -.->|one owner per field| DOOR
  DOOR -->|admitted| KINDS
  DOOR -->|refused observation: evidence-differs| GAP
  PORT -->|snapshot differs: evidence-differs| GAP
  KINDS -->|edges| UNIT
  GAP -->|second differing reading| DEC
  DEC -->|a person decides: Approval| RUN
  RUN -->|actionRefusal, then act| PORT
  PORT --> AD
  AD --> OUT
```

### The work order

The transitions below are generated from the `work-order` table by the harness, so the diagram is the table. Each label names the event, who may fire it, and what an agent's attempt gets.

```mermaid
stateDiagram-v2
  [*] --> planned: plan (anyone)
  planned --> planned: plan (anyone)
  planned --> released: release (person, agent hold) / release-short (person, agent hold)
  released --> running: start (projector) / progress (projector)
  running --> running: progress (projector) / overdue (clock)
  released --> complete: complete (projector)
  running --> complete: complete (projector)
  released --> held: hold (anyone)
  running --> held: hold (anyone)
  held --> released: resume (person, agent hold)
  complete --> closed: close (anyone)
  planned --> cancelled: drop (anyone)
  released --> cancelled: cancel (person, agent hold)
  held --> cancelled: cancel (person, agent hold)
  released --> released: overdue (clock)
  held --> held: overdue (clock)
  closed --> [*]
  cancelled --> [*]
  note right of held
    progress or complete observed here has no row.
    It is a reading for gap/work-order/id#status and moves nothing.
  end note
```

# kinds

Up: [engine](../README.md)

## What this is

The node kinds of the venture graph (EE-300), layer B: one file per kind, each a table the one machine in [`../../platform/graph/machine.ts`](../../platform/graph/README.md) interprets. A kind says which states a thing of its sort has, which events it has, which rows move it, what data it carries and which record projects it; it holds no logic of its own, so every rule a kind states is read by the same `step` and proved once in Lean for every kind.

<<<<<<< HEAD
The worker is the first real kind. It replaced the hand-written statechart that was `engine/agents/worker-state.ts`, with the rules unchanged: the machine is total, ended is absorbing, only a person moves a worker into active, no event changes its writes, and only an active worker has reach. Its frozen fields include `element` (EE-302), the hierarchy id it was deployed for, and the table of states, events and rows is unchanged, so the Lean worker model is unchanged. The target part is the second. Accepting one is a person's act, and an agent is refused at the door. The gap is a kind too, and its table is generated with the others. The route is the first derived kind (EE-305): every runtime view and workflow view names it, and its state comes from the locks and the gate that already act on it.

```mermaid
stateDiagram-v2
  [*] --> locked
  locked --> open: its capability unlocks and its prerequisites go live
  open --> locked: a recycle closes the capability
  open --> held: the gate holds an agent's write
  held --> open: a person accepts or rejects the draft
```
=======
The worker is the first real kind. It replaced the hand-written statechart that was `engine/agents/worker-state.ts`, with the rules unchanged: the machine is total, ended is absorbing, only a person moves a worker into active, no event changes its writes, and only an active worker has reach. Its frozen fields include `element` (EE-302), the hierarchy id it was deployed for, and the table of states, events and rows is unchanged, so the Lean worker model is unchanged. The target part is the second. Accepting one is a person's act, and an agent is refused at the door. The gap is a kind too, and its table is generated with the others. The role is the fourth (EE-229, EE-300): proposed, temporary, durable and retired, after the checked model `Role.tla`. A lead or a person adopts a role for one business as temporary, only a person promotes it to durable or retires it, and retired is absorbing. A record with no status reads as durable, which is how a library role starts.
>>>>>>> 4894eaf (docs(kinds): the role kind in the kinds README and AGENTS.md)

```mermaid
stateDiagram-v2
  [*] --> absent
  absent --> proposed: propose
  proposed --> active: activate (person)
  active --> suspended: suspend
  suspended --> active: resume (person)
  proposed --> ended: end, expire
  active --> ended: end, expire
  suspended --> ended: end, expire
```

A target part, admitted at the same door:

```mermaid
stateDiagram-v2
  [*] --> absent
  absent --> proposed: add
  absent --> accepted: accept (person)
  proposed --> accepted: accept (person)
  accepted --> accepted: accept or amend (person)
  accepted --> absent: remove (person)
```

A role, admitted at the same door:

```mermaid
stateDiagram-v2
  [*] --> absent
  absent --> proposed: propose
  absent --> temporary: adopt
  proposed --> temporary: adopt
  absent --> durable: promote (person)
  temporary --> durable: promote (person)
  temporary --> retired: retire (person)
  durable --> retired: retire (person)
  proposed --> retired: drop (person)
```
## Where things are

| Path | Holds |
|---|---|
| [`worker.ts`](./worker.ts) | The digital worker as a node kind (EE-235, EE-300): its five states, six events and ten rows, the fields a worker's record keeps, the record it shows in, and `transition`, `eventBetween`, `reachOf` and `fieldRules`, the four reads a worker's commands make of the table. |
| [`target-part.ts`](./target-part.ts) | A part of a target architecture (EE-266, EE-300): absent, proposed or accepted. Anyone may add a part nobody has accepted. Accepting, changing or removing a part a person accepted is a person's act and an agent is refused (`door-elsewhere`), with the sentences the router already returned. |
| [`gap.ts`](./gap.ts) | The gap between an accepted target part and its baseline (EE-269, EE-300): unread, met, open, changing_thing and the absorbing target_changed. Evidence is a reaction. The two choices are acts only a person may fire. |
<<<<<<< HEAD
| [`route.ts`](./route.ts) | A route as a derived kind (EE-305): locked, open or held, with no events of its own. Locked while something it `requires` (its capability, a prerequisite) is not done, held while a record it `contains` is a draft the gate holds, and open otherwise; locked beats held. `routeState` is the rule, pure. |
| [`index.ts`](./index.ts) | The one list of kinds (EE-305). `registerKinds` puts every kind in the door's registry, `scripts/graph-lean.ts` reads the kinds with events from it, and `checks/check-graph-coverage.ts` holds the element graph and the record schemas to it. |
| [`route-test.ts`](./route-test.ts) | The route's rule over each state, and that every event is refused. |
=======
| [`role.ts`](./role.ts) | The role (EE-229, EE-300): absent, proposed, temporary, durable and the absorbing retired. Promote is a person's act (`door-elsewhere`, the promote-role decision and `naive workers promote`), retire and drop are a person's too (`person-originates`), and `roleAdmission` turns a write of a business's role record into the one event the table names. |
| [`role-test.ts`](./role-test.ts) | The role kind over every status, event and actor against the invariants of `Role.tla` (only a person makes a role durable, retired stays retired, an agent's promote, retire or drop is refused), and the door on role record writes. |
>>>>>>> 4894eaf (docs(kinds): the role kind in the kinds README and AGENTS.md)
| [`worker-test.ts`](./worker-test.ts) | The folder's test: every status, event and actor through the machine, and the kind itself against `kindProblems`, the stages, the record it reads and writes, and its field rules. |

## Run and test

<<<<<<< HEAD
- `node packages/naive/src/engine/kinds/worker-test.ts` and `node packages/naive/src/engine/kinds/route-test.ts` are this folder's tests; `node test.ts` runs them.
=======
- `node packages/naive/src/engine/kinds/worker-test.ts` and `node packages/naive/src/engine/kinds/role-test.ts` are this folder's tests; `node test.ts` runs them.
>>>>>>> 4894eaf (docs(kinds): the role kind in the kinds README and AGENTS.md)
- `node scripts/graph-lean.ts` writes the Lean table and cases for every registered kind, this one included, and `--check` exits 1 when a committed file is stale. `lake build` in `packages/naive/lean` then checks the Lean machine against the TypeScript one over every state, event, guard reading and actor, and [`Naive/Workers.lean`](../../../lean/Naive/Workers.lean) proves the three properties that are the worker's own.

## How it connects

<<<<<<< HEAD
- Called by: [`../agents/workers.ts`](../agents/README.md) (`movePlan` and `move` walk the table, and `workerWriteRefusal` reads the kind's `fields`) and [`../agents/reach.ts`](../agents/README.md) (`reachOf`). [`scripts/graph-lean.ts`](../../../../../scripts/graph-lean.ts) reads the kinds with events from `index.ts`; a derived kind has no table for the Lean model of the control to check.
=======
- Called by: [`../agents/workers.ts`](../agents/README.md) (`movePlan` and `move` walk the worker table, `workerWriteRefusal` reads the kind's `fields`, and `writeRole` and `promote` ask `roleAdmission`), [`../decisions.ts`](../decisions.ts) (`merge` asks `roleAdmission` before it writes a business's role record) and [`../agents/reach.ts`](../agents/README.md) (`reachOf`). [`scripts/graph-lean.ts`](../../../../../scripts/graph-lean.ts) registers the kind for the Lean generator.
>>>>>>> 4894eaf (docs(kinds): the role kind in the kinds README and AGENTS.md)
- Calls: [`../../platform/graph/machine.ts`](../../platform/graph/machine.ts) alone, so layer B imports layer A and nothing else.
- Records: the worker record (`operations/workers/[id]`) and the role record (`governance/roles/<id>/role.json` in a business), which the kinds name in their `stored`.

## Not built

<<<<<<< HEAD
- Nothing feeds the route its edges at runtime, because the capability and the prerequisite are not kinds and propagation is not built; the router still asks the locks and the gate directly.
- The target part, the gap and the route are built. Every other kind of the venture graph (EE-300, the units after this one) is not built.
=======
- The target part, the gap and the role are built. Every other kind of the venture graph (EE-300, the units after this one) is not built.
>>>>>>> 4894eaf (docs(kinds): the role kind in the kinds README and AGENTS.md)
- The worker kind's `timers`, so nothing fires the expiry on its own; the eleventh unit owns it.
- `stored.intents`, so a write is not yet decoded into events, and `stored.write` projects the status alone while `movePlan` still stamps who activated or ended a worker and when; the tenth unit owns both.
- A command that retires a role or drops a proposal, a guard that only a lead or a person adopts a role (`rolePlan` still decides it), refusing a worker deployed as a retired role, and a Lean file of the role's own properties beside `Naive/Workers.lean`; the generated cases cover its table.
- The guard on `propose` that a deployer deploys only its own role or below, which is `deployPlan`'s rule until the door lands; the seventh unit owns it.

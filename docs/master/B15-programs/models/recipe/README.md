# Recipe model

A TLA+ model of one pattern's recipe on the route `recipes/<pattern>`: who may make a recipe live, what a held tip is, how the holdout check gates an accept, and what the forward monitor may file.
It was written and checked before the recipe node kind, and the kind and the route follow it:

- [`packages/naive/src/engine/kinds/recipe.ts`](../../../../../packages/naive/src/engine/kinds/recipe.ts) is the kind: four states, five events, the table and `recipeStateOf`, the fold that admits what the experiment log says through the machine's `step`.
- [`packages/naive/src/router/recipes.ts`](../../../../../packages/naive/src/router/recipes.ts) is the route. It asks the kind's table before a write lands, before an accept and before the monitor files a rollback question, and its read answers the node's state as `state`.

## Files

| File | Holds |
|---|---|
| [`Recipe.tla`](Recipe.tla) | The model: the live recipe, the held tip, the recipe live before it, the plan's two budgets, the holdout bits, the rollback questions and what the signal pull last rendered. `Fixes` names which of the three repairs the code makes |
| [`Recipe.cfg`](Recipe.cfg) | The code with the kind asked at every ask: three shas, four dev evaluations, two holdout checks, all three repairs |
| [`Chart.cfg`](Chart.cfg) | The same rules with two shas, two dev evaluations, one holdout check and the pull left out, small enough to draw |
| [`ShippedGate.cfg`](ShippedGate.cfg), [`ShippedMask.cfg`](ShippedMask.cfg), [`ShippedRollback.cfg`](ShippedRollback.cfg) | The route before the kind, one repair left out each, so each bug path is found alone |
| [`view.ts`](view.ts) | Plain-English state and arrow labels for the chart |
| [`chart.mmd`](chart.mmd), [`report.md`](report.md) | What the checker wrote |

Run pstack's statechart command (its `pstack/scripts/statechart`, TLC 1.7.4) on `Recipe.tla` once per config, with `--config <file>` and `--view view.ts`.

## The statechart

Drawn from `Chart.cfg`: 230 states and 434 steps, 4 chart states and 7 arrows, with the 186 steps that stay in one state left out.
The arrow from held to rollback-proposed (a person writes the live recipe again while a question names it) needs more budget than the chart has, and the kind has its row.

```mermaid
stateDiagram-v2
  s0: None
  s1: Live
  s2: Held for a person
  s3: Rollback proposed
  [*] --> s0
  [*] --> s1
  s0 --> s2: the evaluator keeps an agent's write, held for a person
  s0 --> s1: a person writes it live
  s1 --> s2: the evaluator keeps an agent's write, held for a person
  s2 --> s1: a person accepts [the holdout check passes], or over a failed one, or writes it live
  s1 --> s3: the monitor files a rollback question
  s3 --> s1: a person answers the rollback question, or writes it live
  s3 --> s2: the evaluator keeps an agent's write, held for a person
```

A call that says person while an agent is acting takes the same arrows as an agent's write.
None is the state before any recipe; nothing is absorbing, because a recipe can always be written again.

## The rules

Each is an invariant TLC checks in every state, except the last, which is a property of every step.

- `OnlyAPersonMakesLive`: a recipe goes live only by a person's own write or a person's accept of a held tip.
- `HeldTipNeverRenders`: the signal pull renders only a recipe a person made live, never a held draft.
- `FailedHoldoutNeedsOverride`: a recipe whose holdout check failed goes live only over it, by a person.
- `OneOpenRollbackPerLive`: at most one open rollback question names a live recipe.
- `BudgetsHold`: dev evaluations and holdout checks never run past the plan's budgets.
- `HeldIsNotLive`: the held tip is never the live recipe, because held means a person still has to accept it.
- `TypeOK`: every variable stays in its range.
- `MonitorNeverChangesLive`: the monitor's step never changes the live recipe, the tip or who made it live.

## What TLC found

| Config | Distinct states | Result |
|---|---|---|
| `Recipe.cfg` | 251,425 | every rule holds |
| `Chart.cfg` | 230 | every rule holds |
| `ShippedGate.cfg` | stopped at the first break | `OnlyAPersonMakesLive` breaks in 1 step, `HeldTipNeverRenders` in 2 |
| `ShippedMask.cfg` | stopped at the first break | `OnlyAPersonMakesLive` breaks in 1 step, `HeldTipNeverRenders` in 2 |
| `ShippedRollback.cfg` | stopped at the first break | `OneOpenRollbackPerLive` breaks in 5 steps |

The three bug paths, each the route before the kind, and the step of [`recipe-accept-test.ts`](../../../../../packages/naive/src/interfaces/tests/recipe-accept-test.ts) that replays it against the route:

1. The gate path. A venture whose gate passes `recipes/**` for agents (a gate rule, or the evidence package left out of `gate.packages`) let an agent's keep land live, and the next pull rendered it. The route now asks the kind's `own-write` as the agent, which holds it whatever the gate says, under the rule `recipe-kind`. Test step: "an agent's keep the gate passed is held for a person by the kind's own-write row".
2. The masked path. A call that says person while `MENTURA_ACTOR`, `MENTURA_MODEL` or another `MENTURA_ACTOR_ID` says an agent is acting was written live as the person's. The write now reads who is acting the way accept already did, so the line names the agent and the keep is held. Test step: "a write as a person while an agent is acting is the agent's".
3. The rollback path. A person writes A live, the monitor files a question on A, a person writes B live and then A again, and the monitor, finding A worse than B, filed a second open question on A, because it only checked the pair of A and the recipe live before it. The kind is rollback-proposed while a question names A, and has no `propose-rollback` row from there, so the monitor now answers the open question and files nothing. Test step: "the monitor finds the regression again and files no second open question for one live recipe".

Each step fails on the route before the kind and passes on the route with it.

## Objects and their node kinds

| Object | Node kind | States in these runs |
|---|---|---|
| One pattern's recipe | `recipe` ([`kinds/recipe.ts`](../../../../../packages/naive/src/engine/kinds/recipe.ts)), folded from the experiment log and the rollback questions on every call, stored nowhere | none, held, live, rollback-proposed |
| The route `recipes/<pattern>` | `route` ([`kinds/route.ts`](../../../../../packages/naive/src/engine/kinds/route.ts)), derived | open, held |
| A rollback question | `decision` ([`kinds/decision.ts`](../../../../../packages/naive/src/engine/kinds/decision.ts)) | absent, open, decided |
| An experiment line's verdict | none: an event, which the recipe kind reads as its `keep` or `own-write`, listed with that reason in [`graph-coverage.json`](../../../../../packages/naive/src/checks/graph-coverage.json) | keep, discard, fail |
| The eval plan, `<pattern>.plan.json` | none: it has no status field, so the coverage check does not count it, and it is frozen once a person writes it; the budgets it sets are counted from the log | |

## Runtime view

Everything below runs on the machine the business folder is on, one process per command, with the candidate recipe run in the sandbox's child process ([`sandbox.ts`](../../../../../packages/naive/src/engine/recipes/sandbox.ts)).
No step calls an outside system, uses a credential or spends money.
Every step names the route `recipes/<pattern>` (drawn as `recipes/pattern`) and the recipe node's state.
The route's state is the route kind's rule. Propagation is built, and nothing emits this route's edges, so nothing computes that state for this route at runtime.

### Scenario 1: an agent improves a recipe and a person accepts it

Trigger: a researcher agent (role `<function>-researcher`) runs the research skill's loop ([`SKILL.md`](../../../../../packages/naive/src/interfaces/skills/research/SKILL.md)), writing to the route with `mentura recipes/<pattern> write --venture <id> --input <file.json>`.
A person accepts with `mentura accept recipes/<pattern> --venture <id> --over-holdout` when they accept over a failed check, and without the flag otherwise.

The loop starts a turn on each write the agent sends, carries the experiment log (the tip and the dev evaluations spent under the plan) between turns, and ends when the plan's dev budget is spent, when the program says to stop or when the person stops the agent.
The loop that runs itself to the budget is Mentura's and not built.

```mermaid
sequenceDiagram
  autonumber
  box Local machine, no outside call
    actor R as Researcher agent
    participant Rt as Route recipes/pattern
    participant G as Gate
    participant E as Evaluator in the sandbox
    participant K as Recipe kind
    actor P as Person
    participant S as Signal pull
  end
  R->>Rt: read
  Rt->>K: fold the log and the open questions
  Rt-->>R: tip, plan, spent, state
  Note over Rt,K: recipe: live. route: open
  loop until the dev budget is spent, or the program or the person stops it
    R->>Rt: write source and base
    Rt->>Rt: lock, then the retry, base and budget checks
    Rt->>G: ask the gate
    G-->>Rt: draft, or pass
    Rt->>E: score: lint, training, dev against the tip
    E-->>Rt: keep, discard or fail
    alt keep
      Rt->>K: own-write, as the agent
      K-->>Rt: held for a person
      Rt->>Rt: write the draft and a provenance line
      Note over Rt,K: recipe: live to held. route: open to held. Held whether the gate said draft or pass
    else discard or fail
      Note over Rt,K: nothing lands. recipe: unchanged
    end
    Rt->>Rt: append the evaluator's experiment line, store the candidate by its sha
  end
  opt the agent asks to accept
    R->>Rt: accept
    Rt->>K: may an agent accept?
    K-->>Rt: refused, person-originates
    Note over Rt,K: recipe: held. Nothing is checked or logged
  end
  P->>Rt: accept
  Rt->>K: may a person accept, and is the recipe held?
  K-->>Rt: yes
  Rt->>E: the one-bit holdout check, or the bit already logged for this tip
  E-->>Rt: pass or fail
  alt pass, or fail accepted over
    Rt->>K: accept
    K-->>Rt: moved
    Rt->>Rt: write the recipe live, remove the draft, append the holdout line
    Note over Rt,K: recipe: held to live. route: held to open
  else fail
    Rt->>Rt: append the holdout line
    Rt-->>P: refused with the bit only, the draft stays
    Note over Rt,K: recipe: held. route: held
  end
  S->>S: render through the live recipe file, never a draft
  Note over S,K: recipe: live
```

Records read: the eval plan (`<pattern>.plan.json`), the experiment log (`<pattern>.experiments.jsonl`), the live recipe (`<pattern>.recipe.ts`) and the frozen eval set under `_eval/`, which only the evaluator reads.
Records written: the experiment and holdout lines, each hash-chained with a provenance line by the evaluator; the candidate's bytes in the blob store; the draft under `_drafts/` with a provenance line naming the agent; and, on an accept, the live recipe with a provenance line naming the person.
Only a person accepts, and only a person's own write lands a recipe live; an agent's keep, and a call as a person while an agent acts, are held.
The failure path is a failed holdout check: the accept is refused with the bit alone and no score, the draft stays, and the person may accept over it, which the holdout line records as `over_holdout`.
End state: the accepted recipe is live and is what the next `naive signals pull` renders through, the draft is gone, and the log holds every experiment and holdout line.

### Scenario 2: the forward check regresses

Trigger: a person runs `mentura recipes/<pattern> monitor --venture <id>`, and every `naive signals pull` that committed runs it for each live recipe.

```mermaid
sequenceDiagram
  autonumber
  box Local machine, no outside call
    actor P as Person
    participant Rt as Route recipes/pattern
    participant E as Evaluator
    participant K as Recipe kind
    participant D as Decision door
  end
  P->>Rt: monitor
  Rt->>Rt: read the plan, the log and the live history
  Rt->>E: score the forward points since the live recipe changed, against the recipe live before it
  E-->>Rt: regressed, or not
  alt not regressed
    Rt-->>P: the scores, nothing written
    Note over Rt,K: recipe: live
  else regressed
    Rt->>K: propose-rollback, as the monitor
    alt no question names the live recipe
      K-->>Rt: moved
      Rt->>D: propose the rollback question, as recipe-monitor
      Note over D,K: decision: absent to open. recipe: live to rollback-proposed. route: open
    else a question naming the live recipe is open or deferred
      K-->>Rt: no row
      Rt-->>P: kept, naming the open question, nothing filed
      Note over Rt,K: recipe: rollback-proposed
    end
  end
  P->>D: answer the question
  Note over D,K: decision: open to decided. recipe: rollback-proposed to live
  opt the person rolls back
    P->>Rt: write the earlier recipe as a person
    Rt->>K: own-write, as a person
    K-->>Rt: moved
    Note over Rt,K: recipe: live, the earlier recipe
  end
```

Records read: the plan, the log, the live recipe, the recipe live before it from the blob store, and the decision records of the rollback questions.
Records written: one decision record, `recipe-rollback-<hash>`, through the decision door ([`decisions.ts`](../../../../../packages/naive/src/engine/decisions.ts)).
The monitor files a question and changes nothing else; only a person answers it, with `mentura decide <id> --by <person> --answer <answer>`, and rolling back is that person's own write to the route.
The failure path is the rollback bug path above: a recipe that goes live a second time keeps the one question already open on it, and the monitor files nothing more.
End state: one open question names the live recipe, or the person has answered it and the recipe they chose is live.

## Built

The route ([`router/recipes.ts`](../../../../../packages/naive/src/router/recipes.ts)), the kind and its test ([`kinds/recipe-test.ts`](../../../../../packages/naive/src/engine/kinds/recipe-test.ts)), the evaluator ([`eval-set.ts`](../../../../../packages/naive/src/engine/recipes/eval-set.ts)), the sandbox, the decision door, and the pull rendering through the live recipe ([`render.ts`](../../../../../packages/naive/src/engine/recipes/render.ts)).
`node packages/daedalus/scripts/graph-lean.ts` writes the kind's table and every case of its `step` into the Lean tables, so the kind gets the theorems of [`Machine.lean`](../../../../../packages/naive/lean/Naive/Graph/Machine.lean) by being registered.

## Not built

- The rollback questions are read as they stand now and folded in after the log, because a decision's filing and answering times are not on the experiment log.
- Nothing fires `decide-rollback`: the decision door answers the question, and a question no longer open or deferred is simply not read.
- The recipe's events on the timeline, and the route kind's state computed at runtime. Propagation is built, and nothing emits this route's edges, so that state is not read from it.
- The unattended research loop with spend limits, which is Mentura's.

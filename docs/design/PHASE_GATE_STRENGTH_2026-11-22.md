# Phase gate strength

Date: 2026-11-22. Decision: EE-156. Status: policies, records and generators built; the scorer is in progress.

## Problem

A phase gate that only asks whether records exist lets a venture leave discovery on a guess. A gate that asks for ten interviews behind every item stops a founder whose best proof is what customers did, or careful desk research. Neither tells the founder how strong the case is.

A password meter solves the same problem for passwords: it rates strength on a short ladder, says what is missing, and leaves the site to decide how strict to be. EE-156 does that for each gate item. Each item has an evidence ladder from very low to high, adapted from GRADE (the GRADE Working Group's method for rating certainty of evidence). A policy gives each item a minimum level and a boundary. Fail-closed refuses the phase change when the item falls short. Fail-open lets it pass and names the shortfall as an open risk.

Interviews are the strongest common proof, but not the only one. Under the grading rules in `packages/naive/src/engine/evidence-grade.ts`, behavior evidence from the target audience with five or more cases starts and stays high, and desk research from three distinct sources reaches moderate, because three consistent sources raise a record one level.

## The ladder

There are four levels: very low, low, moderate and high. An item is measured in one of four ways, set by its `measure.kind` in `packages/naive/src/phases/gate-policies.json`.

- **count**: a counted kind of evidence, such as interviews with the primary customer. One reaches low, five moderate and ten high (`count_levels`). Ten is about Blank's customer discovery guidance; five is the grader's minimum sample.
- **grade**: the GRADE level of the record's cited evidence, from `gradeRecord`. An item starts by kind (behavior high, commitment moderate, stated and desk research low, opinion very low) and drops a level for an adjacent or unknown audience, a sample under five, general answers or evidence older than 18 months. Three supporting sources at low or better raise the record one level.
- **coverage**: the share of open items a plan names (the validation plan).
- **authority**: a person's act. The decision item is high only when a person changes the phase, and never when an agent does.

Before any evidence counts, the record must fill the fields the item `requires`.

## The eight discovery items

| Item | Asks | Proved by | Very low | Low | Moderate | High |
|---|---|---|---|---|---|---|
| customer | Who has the problem, specifically enough to find more of them? | `icp`, counted interviews with the primary customer | A guess at the segment | One interview with someone in it | Five interviews | Ten interviews |
| problem | Is it frequent or painful enough that people already try to solve it? | `validation-problem`, graded | A statement with no evidence | One desk source, or specific interview answers from five in the target | Three distinct sources at low or better that agree (desk research, interviews or both) | Behavior: five or more people in the target seen working around it |
| alternatives | How do they cope today, and why does that fall short? | `validation-solution` alternatives, counted interviews that name current solutions | Alternatives listed from memory | One interview naming one | Five interviews | Ten interviews |
| solution-fit | Does a solution fit well enough to test it with those people? | `validation-solution`, graded | A sketch | A desk comparison, or specific reactions from five | Commitments from five or more in the target (a pilot, a letter of intent) | Behavior: five or more use a prototype or concierge version |
| channel | Has at least one channel produced conversations with them? | `validation-go-to-market` channels, graded | A list of channels | One desk source on where they gather | Three agreeing sources on where they gather, or sign-ups from five in the target | Behavior: five or more conversations produced by one channel |
| economic-signal | Who would pay, and is there a sign that a budget exists? | `validation-pricing` buyer, graded | A price picked | Desk pricing of alternatives, or stated willingness to pay from five | Commitments such as signed letters of intent from five, or three agreeing price sources | Behavior: deposits, preorders or paid pilots from five or more buyers |
| validation-plan | Which assumptions are still open, and how will each be tested? | `validation-plan`, coverage | No plan | Some open items named | Most open items named, each with a test and a date | Every item below high named, each with a test, a passing result decided before the test, and a date |
| decision | Has a person weighed the evidence and chosen to go on? | a person's phase change, authority | None | None | None | A person changed the phase |

The rungs named for each item are examples of what typically reaches that level. The grader decides the level from the cited evidence, not from these words.

## Presets

A venture picks a preset and may tune single items under `phase_gates` in `naive.config.json`. Each cell is the minimum level and the boundary (closed or open).

| Item | lenient | standard | strict |
|---|---|---|---|
| customer | low, closed | moderate, closed | high, closed |
| problem | low, closed | moderate, closed | high, closed |
| alternatives | very low, open | low, closed | moderate, closed |
| solution-fit | very low, open | low, open | moderate, closed |
| channel | very low, open | low, open | moderate, closed |
| economic-signal | very low, open | low, open | moderate, closed |
| validation-plan | very low, open | low, closed | high, closed |
| decision | high, closed | high, closed | high, closed |
| strictness | 21 | 41 | 83 |

## Strictness score

A policy's strictness is a number from 0 to 100. For each item, take its minimum level's index (very low 0, low 1, moderate 2, high 3) over 3, weight it 1 when the item fails closed and 0.25 when it fails open, and average over the items. A tuned policy is labelled with the nearest preset by score. `strictness` in `packages/naive/src/engine/generators/phase-gate-policies.ts` computes it, and the generator test checks that lenient is below standard and standard below strict.

```mermaid
flowchart TD
  I["gate item<br/>from gate-policies.json"] --> R{"record exists and<br/>fills requires?"}
  R -->|no| VL["very low"]
  R -->|yes| K{"measure.kind"}
  K -->|count| C["count the evidence<br/>map by count_levels"]
  K -->|grade| G["gradeRecord on cited evidence<br/>evidence-grade.ts"]
  K -->|coverage| P["share of open items<br/>the validation plan names"]
  K -->|authority| A{"a person changed<br/>the phase?"}
  A -->|yes| H["high"]
  A -->|no| VL
  C --> L["level"]
  G --> L
  P --> L
  L --> M{"level at or above<br/>the policy's min?"}
  M -->|yes| OK["met"]
  M -->|no| B{"boundary"}
  B -->|fail-open| RISK["passes, shortfall<br/>named as an open risk"]
  B -->|fail-closed| BLOCK["short: blocks only<br/>when enforce is true"]
```

## Report-only and enforced

The gate is report-only by default. It scores every item and names what is short, and the phase change goes ahead. A venture opts in to enforcement with `phase_gates.enforce` set to true. Then a phase change is refused while any fail-closed item is short; fail-open items still pass and are named as open risks. The decision item is the person's phase change itself, so it is never what blocks a person.

```mermaid
stateDiagram-v2
  [*] --> Scoring: phase change asked
  Scoring --> Clear: every item met
  Scoring --> OpenRisks: only fail-open items short
  Scoring --> ClosedShort: a fail-closed item short
  ClosedShort --> Refused: enforce true
  ClosedShort --> Reported: enforce false (default)
  Clear --> Advanced
  OpenRisks --> Advanced: shortfalls named as open risks
  Reported --> Advanced: shortfalls named
  Refused --> Scoring: more evidence, or a lower preset
  Advanced --> [*]
```

Every threshold here, the count levels, the presets and the weights in the strictness score, is an unvalidated prior, ours.

## System

- `packages/naive/src/phases/gate-policies.json` holds the items and presets. Its record type is `phase-gate-policies` (operations layer, strategy function, method level), its schema `packages/naive/src/records/phase-gate-policies.schema.json` and its generator `packages/naive/src/engine/generators/phase-gate-policies.ts`, which also checks that every item names a known record type and that every preset covers every item of its phase.
- A venture's validation plan is `validation/plan.json`, record type `validation-plan` (purpose layer, strategy function, venture level, owned by the validation package), schema `packages/naive/src/records/validation-plan.schema.json` and generator `packages/naive/src/engine/generators/validation-plan.ts`. Its `uncovered` lists the scored discovery items the plan does not name.
- The scorer (an engine module with a CLI and the route `system/phase-gate`), the `phase_gates` key in `naive.config.json` and the lifecycle's enforcement are being built separately.

## Runtime view

How a phase change runs, step by step, from the person's command to `venture.json`.
Everything here runs on the laptop, or on the host inside one hosted working copy.

The phase is a node kind on the venture graph's one machine, `phase` in `packages/naive/src/engine/kinds/phase.ts`, translated from `docs/design/models/phase/Phase.tla`.
Its states are the five phases and none is absorbing. Its events are `advance` and `recycle`, and both are a person's acts: an agent's attempt is refused with the rule `person-originates`.
Its guards are `fresh` (the phase the caller read is the phase `venture.json` holds), `to-<phase>` (the target), `gate` (the gate passed, or a person's override), `skip` (an override, to go past the next phase), `reason` (a recycle names why), `named` (a recycle names a person of the venture, as the door read `people/people.json`), `items` (every gate item a recycle names is one the phase it leaves has) and `decided` (a recycle names its decided recycle decision).
`advance` and `recycle` in `packages/naive/src/engine/lifecycle.ts` ask its table before anything is filed, and `changePhase` in `packages/naive/src/engine/freshness.ts` asks it again at the write. Neither keeps a rule of its own.
All three are Effects over `VentureFs`, and the CLI is the only place that runs them.

### State model checked first

`docs/design/models/phase/Phase.tla` models two people running `naive phase` at once, with the gate's evidence coming and going.
Each command reads the business, which is `lifecycle`: the gate, the proof and the gaps. Then it writes, which is `changePhase`: the event line, then `venture.json`.
TLC checked two rules: every move is one phase forward or one phase back, and every move back has a recycle decision for exactly that move.

On the code as it was, TLC broke both. Its shortest path (8 states) is an advance racing a recycle:

1. Person a advances the business from discovery to validation.
2. Person b reads it in validation and decides to recycle it to discovery; the recycle decision is recorded for validation to discovery.
3. Before b's move lands, person a reads it in validation and advances it to beachhead.
4. Person b's move now lands. The old `freshness.phase()` checked only that the business was not already in discovery, so it jumped from beachhead back to discovery, two phases at once, and the recycle decision on record names a different move.

The same gap breaks the second rule alone with two advances: an advance read in discovery lands while the business stands in beachhead and moves it back to validation, logged as an advance, with no recycle decision.

The fix: `changePhase` takes the phase its caller read (the payload's `read`) and asks the kind, whose `fresh` guard refuses when `venture.json` has moved since. A recycle also passes only with its decided decision for exactly that move, which `changePhase` reads from the decision record before it asks (`decided`). `advance` and `recycle` are its only callers. With that rule TLC found no broken rule (`PhaseLock.cfg` as the model then stood, 896 distinct states).
`packages/naive/src/engine/lifecycle-test.ts` replays the two-advance case: on the old code it moves the business from beachhead back to validation, and on the new it is refused.

That model made the check and the write one step, and the code did not: `changePhase` read `venture.json`, asked the kind and then wrote it with nothing held between, so two changes that both passed the check within those few milliseconds could both land.
The model now splits them. `Check` is the read and the `fresh` guard, `Commit` is the event append and the write, and `Lock` says whether `.naive/phase.lock` is held from `Check` to `Commit`.
With `Lock = FALSE` (`Phase.cfg`) TLC breaks OneStepMoves after 86 distinct states, at depth 9. Its shortest path has 8 states:

1. The gate's evidence arrives.
2. Person a starts an advance from discovery.
3. Person b starts an advance from discovery.
4. a's change reads discovery and passes `fresh`.
5. b's change reads discovery and passes `fresh`.
6. b's change lands: discovery to validation.
7. a's change lands on validation, a second advance that moves nothing forward.

With `Lock = TRUE` (`PhaseLock.cfg`) TLC finds no broken rule in 1604 distinct states, at depth 22.
The fix: `changePhase` holds `.naive/phase.lock` with `withLockFileEffect` (`packages/naive/src/core/provenance.ts`) around its whole body, before the timeline lock its writes take inside, so the second change waits, reads the moved phase and is refused by `fresh`.
`packages/naive/src/engine/lifecycle-test.ts` replays the race with an advance and a recycle both read in validation, holding the advance after its read until the recycle is under way: on the code before the lock both landed and the business ended in discovery, two phases back from the beachhead the advance had just written; with the lock one lands and the other is refused by `fresh`.

What the model does not cover. A change waits for the lock at most 15 seconds and is then refused with the rule `one-phase-change`, which the model does not have: it only waits. The model also lets a recycle go back only one phase and has no `--override`, which the kind allows: a recycle may go back several phases, and an advance past the next phase needs an override. An override never passes `fresh`. A hosted run takes the same path: the hosted working copy is designed and not built, and sync keeps `venture.json` out entirely.

### 1. Advance, refused, then passed

```mermaid
sequenceDiagram
  autonumber
  actor P as Person
  participant L as naive phase (lifecycle.ts)
  participant G as phase-gate.ts, phase-proof.ts, gap.ts
  participant F as changePhase (freshness.ts)
  participant S as provenance and venture.json
  P->>L: naive phase validation --by <person>
  L->>L: an agent is refused: only a person changes phase
  L->>G: read the gate, the proof and the gaps
  L->>L: ask the phase kind: advance, to, read, gate passed or not
  alt blocking (exit criterion unmet, enforced fail-closed item, proof missing, gap on a gated part)
    G-->>P: refused, naming each item and what clears it
    P->>L: naive phase --meet <id>, or write the record, or decide the gap
    P->>L: naive phase validation --by <person>
    L->>G: read again
  end
  G-->>L: ready
  L->>F: changePhase(advance, to, read = the phase read)
  F->>F: read venture.json, ask the phase kind again
  alt the business moved since the read (guard fresh)
    F-->>P: refused: run it again from the new phase
  else
    F->>S: append the phase event, then write venture.json
    F->>S: per-phase records marked stale
    F-->>P: moved
  end
```

Built: all of it. An advance that skips a phase also needs `--override`.

### 2. Override

`naive phase <next> --by <person> --override "<why>"` passes every blocking item, the proof and the gaps included. The reason goes into the phase event and the provenance line, so the business never moves with nothing on the record.
Not built: a second person's sign-off on an override, which gate calibration says a harmful product needs.

### 3. Recycle

```mermaid
sequenceDiagram
  autonumber
  actor P as Person
  participant L as naive phase recycle
  participant D as decisions
  participant F as changePhase (freshness.ts)
  P->>L: recycle validation --by <person> --why "<text>" [--items a,b]
  L->>L: ask the phase kind: refuse an agent, no reason, a later phase
  L->>L: refuse an item the phase lacks
  L->>D: file recycle-<n> (drafted by the framework), then decide it as the person
  L->>F: changePhase(recycle, to, read = the phase read, decision = recycle-<n>)
  F->>D: read recycle-<n>: kept only if decided for exactly this move
  F->>F: ask the phase kind again (fresh, reason, named, items, decided)
  alt the move fails
    F-->>P: error, and the decision stays recorded with the business where it was
  else
    F-->>P: moved back, per-phase records stale
  end
```

The decision is filed before the move, so a recycle the move refuses still says what the person decided.
Not built: withdrawing that decision when the move is refused; Stage-Gate's kill and hold.

## Not built

- Research agents that gather desk evidence for the lower rungs, so a founder reaches low or moderate before the first interview.
- Links from each item to the market and industry anatomy matrices.
- Gates for the later phases (validation, beachhead, scale, platform). Only discovery has items.
- `--propose` for fail-open shortfalls: filing each named open risk as an open decision.

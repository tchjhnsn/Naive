/-
  Digital workers (EE-235; docs/design/ROLES_AS_AGENTS_2026-11-28.md, step 7) on the one machine of the venture
  graph (EE-300). A digital worker is one role deployed as a running agent, recorded at
  `operations/workers/<id>.json`.

  The worker's own table is no longer written here. It is `Graph.Generated.worker`, which `scripts/graph-lean.ts`
  writes from `packages/naive/src/engine/kinds/worker.ts`, and `Naive/Generated/GraphCases.lean` checks the Lean
  machine against the TypeScript one over every state, event, guard reading and actor of it. What is left here is
  what is the worker's own: the three properties that shipped, now corollaries of `Naive/Graph/Machine.lean` proved
  once for every kind, and the reach rule, which is not part of the machine.

  Correspondence with the TypeScript:

  * `table` is the worker kind's table as `describe` in `machine.ts` gives it, so a state is its status as a string
    and `absent` is the state before the worker is proposed.
  * `Writes` is the data the machine carries for a worker, its write globs. A glob is a natural number standing for
    the TypeScript string, and a glob is inside another only when they are equal. The TypeScript `narrowWrites`
    also lets `a/x` sit inside `a/*`; that glob containment is not modelled.
  * `keep` is the kind's `reduce` read at the writes: no event of a worker changes them.
  * `reach` is the TypeScript `reachOf`, and `propose` the record a deployment writes: its writes are the asked
    globs that the bound (the role's reach and the deployer's) holds, which `narrowWrites` computes.

  Proved: the table is well formed (`wf`); ended is absorbing, so nothing leaves it whoever fires what
  (`ended_absorbing`, from `absorbing_stays`); only a person moves a worker into active, by activate
  (`only_person_activates`) or by resume (`only_person_resumes`), both from `only_person`; no step changes the
  writes (`step_writes`), so they never widen along a whole run of events (`writes_never_widen`, from
  `never_widens_sound`); what a worker may write is inside its writes (`reach_sub`) and empty unless it is active
  (`reach_inactive`); and a proposed worker's writes are inside the bound it was proposed under (`propose_within`).

  Not restated here: the trace-level `active_needs_person`, which said that a proposed worker active after any run
  of events met an event a person caused. It needs a generic lemma over `replay`, that nothing but a person's event
  reaches a state only a person's acts lead to, and `Naive/Graph/Machine.lean` has none; the single-step property
  it rested on is `only_person_activates` here and a case per state, event and actor in the generated cases.

  Core Lean only, no Mathlib, and no `Concept` definition, so the agreement test asks no admitted term of this file.
-/
import Naive.Generated.GraphTables

namespace Workers

open Graph
open Graph.Generated

/-- [D] The worker kind's table, generated from `packages/naive/src/engine/kinds/worker.ts`. -/
abbrev table : Table := worker

/-- [D] The state nothing leaves, as the table holds it. -/
def ended : StateSpec := { name := "ended", stage := .gone, absorbing := true }

/-- [D] The activate event, which only a person fires. -/
def activate : EventSpec := { kind := "activate", cls := .act, fire := .person, agent := .refuse, overridable := false }

/-- [D] The resume event, which only a person fires. -/
def resume : EventSpec := { kind := "resume", cls := .act, fire := .person, agent := .refuse, overridable := false }

/-- [S] The table is well formed: every row names a state and an event the kind has, and nothing leaves an
    absorbing state. `kindProblems` in the TypeScript checks these and more. -/
theorem wf : table.WF := by
  have h : ∀ r ∈ table.moves, r.to = none ∨ ∃ x ∈ table.states, some x.name = r.to := by decide
  refine ⟨by decide, ?_, by decide, by decide⟩
  intro r hr n hn
  rcases h r hr with hnone | ⟨x, hx, hxn⟩
  · rw [hn] at hnone
    simp at hnone
  · rw [hn] at hxn
    exact ⟨x, hx, Option.some.inj hxn⟩

/-- [S] Ended is absorbing: no event by anyone leaves it, because the table gives it no row. False if any move
    left ended. -/
theorem ended_absorbing (k : String) (a : Act) (g : String → Bool) :
    step table ended.name k a g
      = { to := ended.name, verdict := .refused (if (eventOf table k).isSome then .noRow else .noEvent) } :=
  absorbing_stays table wf ended (by decide) rfl k a g

/-- [S] Only a person activates a worker: an agent's or a system's activate never moves it. False if the table let
    an agent activate one. -/
theorem only_person_activates (s : String) (a : Act) (g : String → Bool) (hq : a.principal ≠ Principal.person) :
    (step table s "activate" a g).verdict ≠ .moved :=
  only_person table s "activate" a g activate (by decide) rfl hq

/-- [S] Only a person resumes a suspended worker, which is the other way into active. -/
theorem only_person_resumes (s : String) (a : Act) (g : String → Bool) (hq : a.principal ≠ Principal.person) :
    (step table s "resume" a g).verdict ≠ .moved :=
  only_person table s "resume" a g resume (by decide) rfl hq

/-- [D] The data the machine carries for a worker: its write globs. -/
abbrev Writes := List Nat

/-- [D] The worker kind's `reduce` read at the writes: no event of a worker changes them. -/
def keep : Writes → String → String → Writes := fun d _ _ => d

/-- [S] A step leaves the writes as they were, whatever the event did. -/
theorem step_writes (g : String → String → Bool) (n : Node Writes) (l : Line) :
    (stepNode table keep g n l).data = n.data := by
  cases hv : (step table n.status l.event l.act (g n.status)).verdict <;>
    simp [stepNode, hv, keep]

/-- [S] Writes never widen: along a whole run of a worker's events, every write glob was a write glob at the
    start. False if any event of the table widened them. -/
theorem writes_never_widen (g : String → String → Bool) (es : List Line) (n : Node Writes) :
    (replay table keep g n es).data ⊆ n.data :=
  never_widens_sound table keep g (fun d => d)
    (fun m l x hx => by rw [step_writes g m l] at hx; exact hx) es n

/-- [D] `reachOf` in worker.ts: what the worker may write, its writes while active and nothing otherwise. -/
def reach (n : Node Writes) : Writes := if n.status = "active" then n.data else []

/-- [S] What a worker may write is inside its writes. -/
theorem reach_sub (n : Node Writes) (x : Nat) (h : x ∈ reach n) : x ∈ n.data := by
  unfold reach at h
  by_cases hp : n.status = "active"
  · simpa [hp] using h
  · simp [hp] at h

/-- [S] A worker that is not active may write nothing. False if a proposed, suspended or ended worker kept reach. -/
theorem reach_inactive (n : Node Writes) (hp : n.status ≠ "active") : reach n = [] := by
  simp [reach, hp]

/-- [D] The node a deployment writes: proposed, with the asked globs that the bound holds. -/
def propose (asked bound : Writes) : Node Writes :=
  { status := "proposed", data := asked.filter (fun g => decide (g ∈ bound)) }

/-- [S] A proposed worker's writes are inside the bound: the role's reach and the deployer's. -/
theorem propose_within (asked bound : Writes) (x : Nat) (h : x ∈ (propose asked bound).data) : x ∈ bound := by
  have h2 : x ∈ asked.filter (fun g => decide (g ∈ bound)) := h
  exact of_decide_eq_true (List.mem_filter.mp h2).2

end Workers

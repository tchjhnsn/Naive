/-
  Subphases (P3 of docs/design/PHASES_SUBPHASES_BUILD_PLAN_2026-11-30.md, after the design in
  docs/design/PHASES_SUBPHASES_AND_PLAYBOOKS_2026-11-30.md). Where a business is inside a phase. This file models the
  pure part of `packages/naive/src/engine/position.ts` and proves its properties for every phase module, every
  verdict map and every split of the walk, not a sample.

  Correspondence with the TypeScript:

  * `Sub` is one entry of a phase module's `subphases`, of what the walk reads: its id, whether it runs in order or
    as a region of a parallel group, whether it carries an entry and an exit checkpoint, whether it is the gate, and
    the capability ids its exit unlocks. Ids are natural numbers here. What a checkpoint asks for is not modelled:
    the EE-217 lock judges that, and the walk reads only the verdict.
  * `Verdicts` is the TypeScript `ReadonlyMap<string, Prerequisites>` read as a partial function from a subphase id
    and a checkpoint kind to met or unmet, so a key the map does not hold is `none`.
  * `verdictOf`, `entered`, `exited`, `groupOf`, `stepsOf`, `stateOf`, `walk`, `nextIn` and `unlockedBy` are the
    TypeScript functions of those names. `walkAux` is the loop inside `walk`, carrying `reached`. `unlockedBy`'s
    `passed` is `positionOf`'s `all.filter((p) => p.step < phase.step)`, which is `passedOf` here.
  * `dedup` is the insertion order of the `Set` the TypeScript collects capabilities into.
  * `stepsOf` cuts the list at each pair of neighbours that are not regions of one group, where the TypeScript
    pushes onto the last step whenever the subphase's group is the group of that step's *first* subphase. The two
    agree: a step is only ever pushed onto when the groups match, so every subphase of a step carries the group of
    its first, and comparing with the neighbour before is comparing with that first. The generated cases check both
    shapes the shipped modules have and two parallel groups in a row.

  Proved. A subphase is active only if its turn has come and its entry checkpoint is met (`active_needs_entry`), and
  it exits only if it entered (`exited_needs_entry`), so an exit met before the entry that was to grade it does not
  exit it; the gate subphase never exits here (`gate_never_exits`). A checkpoint nothing judged blocks
  (`unjudged_blocks`), one the subphase does not carry is met by the structure (`no_checkpoint_met`), and one that
  was judged is the map's own answer (`judged_verdict`). The steps hold every subphase once, in order
  (`stepsOf_flatten`), an in-order subphase is a step of its own (`stepsOf_inOrder`) and consecutive regions of one
  group are one step (`stepsOf_same_group`); nothing after a step starts until every region of that step has exited
  (`walkAux_unreached`, `started_needs_before_exited`, with `walkSubs_split` splitting the real walk), which is the
  join. Position is a function of the module and the verdicts on the module's own checkpoints and nothing else
  (`verdictOf_congr`, `walkSubs_congr`, `unlockedBy_congr`). A passed phase's capabilities are all open
  (`passed_unlocks_open`), a passed phase is always an earlier one (`passed_before`), going back a phase passes no
  more than before (`passed_monotone`), and every open capability comes from a phase before the current one or from
  a subphase of the current phase that the walk says exited (`recycle_closes`), so a recycle counts no later phase
  as passed.

  Not modelled: what a `requires` asks for and how the lock judges it, the `note` and `produced_by` a checkpoint
  carries for a reader, and the phase gate itself, which is a person's decision above this walk.

  Core Lean only, no Mathlib, and no `Concept` definition, so the agreement test asks no admitted term of this file.
  The generated cases in `Naive/Generated/SubphaseCases.lean` check the TypeScript against this model.
-/

namespace Subphases

/-- [D] How a subphase runs: a sequential substate, or an orthogonal region of the named parallel group. -/
inductive Runs where
  | inOrder
  | parallel (group : Nat)
  deriving DecidableEq, Repr

/-- [D] The two checkpoints a subphase may carry. -/
inductive Kind where
  | entry
  | exit
  deriving DecidableEq, Repr

/-- [D] One subphase of a phase module, of what the walk reads. -/
structure Sub where
  id : Nat
  runs : Runs
  /-- It carries an entry checkpoint. Left out when the subphase before it exiting is the whole entry. -/
  entry : Bool
  /-- It carries an exit checkpoint. Every subphase but the gate has one. -/
  exit : Bool
  /-- It is the phase gate, whose exit is the gate above. -/
  gate : Bool
  /-- The capability ids its exit unlocks. -/
  unlocks : List Nat
  deriving DecidableEq, Repr

/-- [D] One phase of the lifecycle: its place in the lifecycle and its subphases. -/
structure Phase where
  step : Nat
  subphases : List Sub
  deriving DecidableEq, Repr

/-- [D] Where a subphase stands. -/
inductive SubState where
  | notStarted
  | blocked
  | active
  | exited
  deriving DecidableEq, Repr

/-- [D] The verdicts map, partial: `none` is a checkpoint the map does not answer for. -/
abbrev Verdicts := Nat → Kind → Option Bool

/-- [D] Whether the subphase carries a checkpoint of this kind. -/
def carries (s : Sub) : Kind → Bool
  | .entry => s.entry
  | .exit => s.exit

/-- [D] `verdictOf` in position.ts: a checkpoint the subphase does not carry is met, because the structure is the
    whole checkpoint then, and one it carries is met only if the map says so, so an unjudged checkpoint blocks. -/
def verdictOf (s : Sub) (k : Kind) (v : Verdicts) : Bool :=
  if carries s k then (v s.id k).getD false else true

/-- [D] `entered` in position.ts. -/
def entered (s : Sub) (v : Verdicts) : Bool := verdictOf s .entry v

/-- [D] `exited` in position.ts: it entered and its exit is met, and the gate subphase never exits here. -/
def exited (s : Sub) (v : Verdicts) : Bool :=
  !s.gate && entered s v && verdictOf s .exit v

/-- [D] `groupOf` in position.ts: the parallel group it is a region of, or none when it runs in order. -/
def groupOf (s : Sub) : Option Nat :=
  match s.runs with
  | .inOrder => none
  | .parallel g => some g

/-- [D] Whether `b` carries on `a`'s step: both are regions of one parallel group. -/
def sameStep (a b : Sub) : Bool :=
  match groupOf a, groupOf b with
  | some g, some h => g == h
  | _, _ => false

/-- [D] `stepsOf` in position.ts: an in-order subphase is a step of its own, and consecutive regions of one parallel
    group are one step, whose join is the in-order subphase after them. -/
def stepsOf : List Sub → List (List Sub)
  | [] => []
  | s :: rest =>
    match stepsOf rest with
    | [] => [[s]]
    | (f :: fs) :: more => if sameStep s f then (s :: f :: fs) :: more else [s] :: (f :: fs) :: more
    | [] :: more => [s] :: [] :: more

/-- [D] The four states, as the walk works them out for one subphase whose turn has or has not come. -/
def stateOf (s : Sub) (reached : Bool) (v : Verdicts) : SubState :=
  if !reached then .notStarted
  else if !entered s v then .blocked
  else if exited s v then .exited
  else .active

/-- [D] Every region of every step has exited. -/
def allExited (steps : List (List Sub)) (v : Verdicts) : Bool :=
  steps.all (fun step => step.all (fun s => exited s v))

/-- [D] The loop inside `walk`: each step's subphases, then the rest with `reached` narrowed by this step's join. -/
def walkAux : List (List Sub) → Bool → Verdicts → List (Sub × SubState)
  | [], _, _ => []
  | step :: more, reached, v =>
    step.map (fun s => (s, stateOf s reached v))
      ++ walkAux more (reached && step.all (fun s => exited s v)) v

/-- [D] `walk` in position.ts, over a phase's subphases: each subphase with where it stands, in walk order. -/
def walkSubs (ss : List Sub) (v : Verdicts) : List (Sub × SubState) := walkAux (stepsOf ss) true v

/-- [D] The walk as the generated cases read it: each subphase's id with where it stands. -/
def walk (ss : List Sub) (v : Verdicts) : List (Nat × SubState) :=
  (walkSubs ss v).map (fun p => (p.1.id, p.2))

/-- [D] `walk`'s `active`: the ids of the subphases running now, several while a parallel group is open. -/
def activeIn (ss : List Sub) (v : Verdicts) : List Nat :=
  (walkSubs ss v).filterMap (fun p => if p.2 == .active then some p.1.id else none)

/-- [D] `walk`'s `at_gate`: the venture stands where a person decides go, recycle or stop. -/
def atGateIn (ss : List Sub) (v : Verdicts) : Bool :=
  (walkSubs ss v).any (fun p => p.1.gate && (p.2 == .active || p.2 == .blocked))

/-- [D] `walk`'s `next`: the checkpoints in the way now, the entry of a blocked subphase and the exit of an
    active one, each only while it is unmet. -/
def nextIn (ss : List Sub) (v : Verdicts) : List (Nat × Kind) :=
  (walkSubs ss v).filterMap (fun p =>
    match p.2 with
    | .blocked => if carries p.1 .entry && !verdictOf p.1 .entry v then some (p.1.id, Kind.entry) else none
    | .active => if carries p.1 .exit && !verdictOf p.1 .exit v then some (p.1.id, Kind.exit) else none
    | _ => none)

/-- [D] The insertion order of the `Set` the TypeScript collects capabilities into: the first of each. -/
def dedup : List Nat → List Nat
  | [] => []
  | c :: cs => c :: (dedup cs).filter (fun x => x != c)

/-- [D] The phases the venture has passed: `all.filter((p) => p.step < phase.step)` in positionOf. -/
def passedOf (all : List Phase) (cur : Phase) : List Phase :=
  all.filter (fun p => p.step < cur.step)

/-- [D] `unlockedBy` in position.ts: every capability of every passed phase, because its gate was the proof, and
    the capabilities of the current phase's subphases the walk says exited. -/
def unlockedBy (passed : List Phase) (cur : List Sub) (v : Verdicts) : List Nat :=
  dedup (passed.flatMap (fun p => p.subphases.flatMap (fun s => s.unlocks))
    ++ (walkSubs cur v).flatMap (fun p => if p.2 == .exited && p.1.exit then p.1.unlocks else []))

/-! ## What the generated cases read -/

/-- [D] A subphase, as the generated cases write one: its id, the parallel group it is a region of (none when it
    runs in order), whether it carries an entry and an exit checkpoint, whether it is the gate, and its unlocks. -/
def subL (id : Nat) (group : Option Nat) (entry exit gate : Bool) (unlocks : List Nat) : Sub :=
  { id, runs := match group with | none => .inOrder | some g => .parallel g, entry, exit, gate, unlocks }

/-- [D] A phase, as the generated cases write one. -/
def phaseL (step : Nat) (subphases : List Sub) : Phase := { step, subphases }

/-- [D] The verdicts map the generated cases write, as a list of judged checkpoints. A checkpoint the rows do not
    name is one the map does not answer for, which is what the TypeScript map missing that key is. -/
def verdictsOf (rows : List (Nat × Kind × Bool)) : Verdicts := fun id k =>
  (rows.find? (fun r => r.1 == id && r.2.1 == k)).map (fun r => r.2.2)

/-- [D] Everything the TypeScript `walk` and `unlockedBy` answer for one phase, as the generated cases compare
    them: where each subphase stands, which are running now, the checkpoints in the way, whether the venture stands
    at its gate, and the capability ids open. -/
def answers (passed : List Phase) (ss : List Sub) (v : Verdicts) :
    List (Nat × SubState) × List Nat × List (Nat × Kind) × Bool × List Nat :=
  (walk ss v, activeIn ss v, nextIn ss v, atGateIn ss v, unlockedBy passed ss v)

/-! ## A subphase is active only if its turn has come and its entry is met -/

/-- [S] A subphase is active only if its turn has come and its entry checkpoint is met. -/
theorem active_needs_entry (s : Sub) (reached : Bool) (v : Verdicts) (h : stateOf s reached v = .active) :
    reached = true ∧ entered s v = true := by
  unfold stateOf at h
  cases reached with
  | false => simp at h
  | true =>
    cases he : entered s v with
    | false => simp [he] at h
    | true => exact ⟨rfl, rfl⟩

/-- [S] A subphase exits only if it entered, so an exit met before the entry that was to grade it does not exit
    it. False if the exit alone were enough. -/
theorem exited_needs_entry (s : Sub) (v : Verdicts) (h : exited s v = true) : entered s v = true := by
  unfold exited at h
  cases he : entered s v with
  | false => simp [he] at h
  | true => rfl

/-- [S] The gate subphase never exits here: its exit is the phase gate above, which a person settles. -/
theorem gate_never_exits (s : Sub) (v : Verdicts) (h : s.gate = true) : exited s v = false := by
  simp [exited, h]

/-- [S] A subphase whose entry is unmet is blocked once its turn has come, never active or exited. -/
theorem unentered_blocked (s : Sub) (v : Verdicts) (h : entered s v = false) : stateOf s true v = .blocked := by
  simp [stateOf, h]

/-! ## A checkpoint nothing judged blocks -/

/-- [S] A checkpoint the subphase carries that the map does not answer for blocks: a position reports no progress
    that nothing judged. False if the default were met. -/
theorem unjudged_blocks (s : Sub) (k : Kind) (v : Verdicts) (hc : carries s k = true) (hv : v s.id k = none) :
    verdictOf s k v = false := by
  simp [verdictOf, hc, hv]

/-- [S] A checkpoint the subphase does not carry is met: the structure is the whole checkpoint then. -/
theorem no_checkpoint_met (s : Sub) (k : Kind) (v : Verdicts) (hc : carries s k = false) :
    verdictOf s k v = true := by
  simp [verdictOf, hc]

/-- [S] A checkpoint the map answers for is the map's own answer, and nothing else. -/
theorem judged_verdict (s : Sub) (k : Kind) (v : Verdicts) (b : Bool) (hc : carries s k = true)
    (hv : v s.id k = some b) : verdictOf s k v = b := by
  simp [verdictOf, hc, hv]

/-- [S] A subphase with an entry nothing judged is blocked once its turn has come, whatever its exit says. -/
theorem unjudged_entry_blocked (s : Sub) (v : Verdicts) (hc : s.entry = true) (hv : v s.id .entry = none) :
    stateOf s true v = .blocked := by
  have : entered s v = false := unjudged_blocks s .entry v (by simpa [carries] using hc) hv
  exact unentered_blocked s v this

/-! ## The steps of a phase -/

/-- [S] A step always starts with the subphase it was opened for. -/
theorem stepsOf_head (s : Sub) (rest : List Sub) : ∃ fs more, stepsOf (s :: rest) = (s :: fs) :: more := by
  rw [stepsOf]
  match h : stepsOf rest with
  | [] => exact ⟨[], [], by simp⟩
  | [] :: more => exact ⟨[], [] :: more, by simp⟩
  | (f :: fs) :: more =>
    by_cases hc : sameStep s f
    · exact ⟨f :: fs, more, by simp [hc]⟩
    · exact ⟨[], (f :: fs) :: more, by simp [hc]⟩

/-- [S] The steps hold every subphase once, in order: nothing is lost, repeated or reordered. -/
theorem stepsOf_flatten (ss : List Sub) : (stepsOf ss).flatten = ss := by
  induction ss with
  | nil => rfl
  | cons s rest ih =>
    rw [stepsOf]
    match h : stepsOf rest with
    | [] => rw [h] at ih; simpa using ih
    | [] :: more => rw [h] at ih; simp_all
    | (f :: fs) :: more =>
      rw [h] at ih
      by_cases hc : sameStep s f
      · simp [hc]; simpa using ih
      · simp [hc]; simpa using ih

/-- [S] An in-order subphase is a step of its own. -/
theorem stepsOf_inOrder (s : Sub) (rest : List Sub) (h : groupOf s = none) :
    stepsOf (s :: rest) = [s] :: stepsOf rest := by
  have hs : ∀ f : Sub, sameStep s f = false := by
    intro f; simp [sameStep, h]
  rw [stepsOf]
  match hr : stepsOf rest with
  | [] => simp
  | [] :: more => simp
  | (f :: fs) :: more => simp [hs f]

/-- [S] Consecutive regions of one parallel group are one step, so the join after them waits on all of them. -/
theorem stepsOf_same_group (s t : Sub) (rest : List Sub) (g : Nat)
    (hs : groupOf s = some g) (ht : groupOf t = some g) :
    ∃ fs more, stepsOf (t :: rest) = (t :: fs) :: more ∧ stepsOf (s :: t :: rest) = (s :: t :: fs) :: more := by
  obtain ⟨fs, more, h⟩ := stepsOf_head t rest
  refine ⟨fs, more, h, ?_⟩
  have hc : sameStep s t = true := by simp [sameStep, hs, ht]
  rw [stepsOf, h]
  simp [hc]

/-! ## The join: nothing after a step starts until every region of that step has exited -/

/-- [S] A subphase whose turn has not come has not started. -/
theorem unreached_not_started (s : Sub) (v : Verdicts) : stateOf s false v = .notStarted := rfl

/-- [S] Once a step holds a region that has not exited, nothing after it has started. -/
theorem walkAux_unreached (steps : List (List Sub)) (v : Verdicts) :
    ∀ p ∈ walkAux steps false v, p.2 = .notStarted := by
  induction steps with
  | nil => intro p hp; simp [walkAux] at hp
  | cons step more ih =>
    intro p hp
    rw [walkAux] at hp
    rcases List.mem_append.1 hp with hl | hr
    · obtain ⟨s, _, hs⟩ := List.mem_map.1 hl
      rw [← hs]
      exact unreached_not_started s v
    · exact ih p (by simpa using hr)

/-- [S] The real walk, split at any step: what has been walked, then the rest, reached only if every region of
    every step before it has exited. -/
theorem walkAux_append (before rest : List (List Sub)) (reached : Bool) (v : Verdicts) :
    walkAux (before ++ rest) reached v
      = walkAux before reached v ++ walkAux rest (reached && allExited before v) v := by
  induction before generalizing reached with
  | nil => simp [walkAux, allExited]
  | cons step more ih =>
    simp only [List.cons_append, walkAux, ih, allExited, List.all_cons, List.append_assoc,
      Bool.and_assoc]

/-- [S] The walk of a phase split at any step boundary. -/
theorem walkSubs_split (ss : List Sub) (v : Verdicts) (before rest : List (List Sub))
    (h : stepsOf ss = before ++ rest) :
    walkSubs ss v = walkAux before true v ++ walkAux rest (allExited before v) v := by
  rw [walkSubs, h, walkAux_append]
  simp

/-- [S] The join. A subphase after a step has started only if every region of every step before it has exited, so a
    parallel group's join opens only when all of its regions have exited. False if one region could be skipped. -/
theorem started_needs_before_exited (before rest : List (List Sub)) (v : Verdicts) (p : Sub × SubState)
    (hp : p ∈ walkAux rest (allExited before v) v) (hs : p.2 ≠ .notStarted) :
    ∀ step ∈ before, ∀ s ∈ step, exited s v = true := by
  have hall : allExited before v = true := by
    cases h : allExited before v with
    | false => exact absurd (walkAux_unreached rest v p (by rwa [h] at hp)) hs
    | true => rfl
  intro step hstep s hsub
  have := List.all_eq_true.1 hall step hstep
  exact List.all_eq_true.1 this s hsub

/-! ## Position is a function of the module and its own verdicts -/

/-- [S] The verdict depends on the map only at this subphase's own checkpoint. -/
theorem verdictOf_congr (s : Sub) (k : Kind) (v w : Verdicts) (h : carries s k = true → v s.id k = w s.id k) :
    verdictOf s k v = verdictOf s k w := by
  unfold verdictOf
  cases hc : carries s k with
  | false => simp
  | true => simp [h hc]

/-- [D] Two maps agree on everything a list of subphases carries. -/
def agreeOn (ss : List Sub) (v w : Verdicts) : Prop :=
  ∀ s ∈ ss, ∀ k, carries s k = true → v s.id k = w s.id k

theorem entered_congr (s : Sub) (v w : Verdicts) (h : ∀ k, carries s k = true → v s.id k = w s.id k) :
    entered s v = entered s w :=
  verdictOf_congr s .entry v w (h .entry)

theorem exited_congr (s : Sub) (v w : Verdicts) (h : ∀ k, carries s k = true → v s.id k = w s.id k) :
    exited s v = exited s w := by
  simp [exited, entered_congr s v w h, verdictOf_congr s .exit v w (h .exit)]

/-- [S] Two checks that agree on a list's members agree on the list. -/
theorem all_congr_mem {l : List Sub} {p q : Sub → Bool} (h : ∀ s ∈ l, p s = q s) : l.all p = l.all q := by
  induction l with
  | nil => rfl
  | cons a as ih =>
    rw [List.all_cons, List.all_cons, h a (List.mem_cons_self ..),
      ih (fun s hs => h s (List.mem_cons_of_mem _ hs))]

theorem stateOf_congr (s : Sub) (reached : Bool) (v w : Verdicts)
    (h : ∀ k, carries s k = true → v s.id k = w s.id k) : stateOf s reached v = stateOf s reached w := by
  simp [stateOf, entered_congr s v w h, exited_congr s v w h]

theorem walkAux_congr (steps : List (List Sub)) (reached : Bool) (v w : Verdicts)
    (h : ∀ step ∈ steps, ∀ s ∈ step, ∀ k, carries s k = true → v s.id k = w s.id k) :
    walkAux steps reached v = walkAux steps reached w := by
  induction steps generalizing reached with
  | nil => rfl
  | cons step more ih =>
    have hstep : ∀ s ∈ step, ∀ k, carries s k = true → v s.id k = w s.id k :=
      h step (List.mem_cons_self ..)
    have hmore : ∀ st ∈ more, ∀ s ∈ st, ∀ k, carries s k = true → v s.id k = w s.id k :=
      fun st hst => h st (List.mem_cons_of_mem _ hst)
    have hex : step.all (fun s => exited s v) = step.all (fun s => exited s w) :=
      all_congr_mem (fun s hsub => exited_congr s v w (hstep s hsub))
    rw [walkAux, walkAux, hex, ih (reached && step.all (fun s => exited s w)) hmore]
    congr 1
    apply List.map_congr_left
    intro s hsub
    rw [stateOf_congr s reached v w (hstep s hsub)]

/-- [S] Position is a function of the phase module and the verdicts on that module's own checkpoints: two maps that
    agree there give the same walk, so nothing outside the module's checkpoints moves a business. -/
theorem walkSubs_congr (ss : List Sub) (v w : Verdicts) (h : agreeOn ss v w) :
    walkSubs ss v = walkSubs ss w := by
  apply walkAux_congr
  intro step hstep s hsub
  exact h s (by rw [← stepsOf_flatten ss]; exact List.mem_flatten.2 ⟨step, hstep, hsub⟩)

/-- [S] And the capabilities open now are a function of the same two things. -/
theorem unlockedBy_congr (passed : List Phase) (cur : List Sub) (v w : Verdicts) (h : agreeOn cur v w) :
    unlockedBy passed cur v = unlockedBy passed cur w := by
  rw [unlockedBy, unlockedBy, walkSubs_congr cur v w h]

/-! ## Passed phases, and a recycle -/

/-- [S] A membership in the deduplicated list is a membership in the list. -/
theorem mem_dedup (c : Nat) (l : List Nat) : c ∈ dedup l ↔ c ∈ l := by
  induction l with
  | nil => simp [dedup]
  | cons a as ih =>
    rw [dedup]
    by_cases hca : c = a
    · simp [hca]
    · simp [List.mem_cons, List.mem_filter, ih, hca]

/-- [S] A passed phase is always an earlier phase than the one the venture stands in. -/
theorem passed_before (all : List Phase) (cur p : Phase) (h : p ∈ passedOf all cur) : p.step < cur.step := by
  have := (List.mem_filter.1 h).2
  simpa using this

/-- [S] Going back a phase passes no more than standing in the later one did, so a recycle never counts a phase it
    goes back past as passed. -/
theorem passed_monotone (all : List Phase) (cur cur' : Phase) (h : cur'.step ≤ cur.step) (p : Phase)
    (hp : p ∈ passedOf all cur') : p ∈ passedOf all cur := by
  refine List.mem_filter.2 ⟨(List.mem_filter.1 hp).1, ?_⟩
  have hlt : p.step < cur'.step := passed_before all cur' p hp
  simpa using Nat.lt_of_lt_of_le hlt h

/-- [S] A passed phase's capabilities are all open, because its gate was the proof. -/
theorem passed_unlocks_open (passed : List Phase) (cur : List Sub) (v : Verdicts) (p : Phase) (s : Sub) (c : Nat)
    (hp : p ∈ passed) (hs : s ∈ p.subphases) (hc : c ∈ s.unlocks) : c ∈ unlockedBy passed cur v := by
  rw [unlockedBy, mem_dedup]
  refine List.mem_append.2 (Or.inl (List.mem_flatMap.2 ⟨p, hp, ?_⟩))
  exact List.mem_flatMap.2 ⟨s, hs, hc⟩

/-- [S] Every open capability comes from a phase the venture passed or from a subphase of the current phase that the
    walk says exited. Nothing else opens one. -/
theorem unlocked_source (passed : List Phase) (cur : List Sub) (v : Verdicts) (c : Nat)
    (h : c ∈ unlockedBy passed cur v) :
    (∃ p ∈ passed, ∃ s ∈ p.subphases, c ∈ s.unlocks)
      ∨ (∃ p ∈ walkSubs cur v, p.2 = .exited ∧ p.1.exit = true ∧ c ∈ p.1.unlocks) := by
  rw [unlockedBy, mem_dedup] at h
  rcases List.mem_append.1 h with hl | hr
  · obtain ⟨p, hp, hin⟩ := List.mem_flatMap.1 hl
    obtain ⟨s, hs, hc⟩ := List.mem_flatMap.1 hin
    exact Or.inl ⟨p, hp, s, hs, hc⟩
  · obtain ⟨p, hp, hin⟩ := List.mem_flatMap.1 hr
    refine Or.inr ⟨p, hp, ?_⟩
    cases hx : (p.2 == SubState.exited && p.1.exit) with
    | false => simp [hx] at hin
    | true =>
      have hs : p.2 = SubState.exited ∧ p.1.exit = true := by
        simpa [Bool.and_eq_true, beq_iff_eq] using hx
      simp [hx] at hin
      exact ⟨hs.1, hs.2, hin⟩

/-- [S] A recycle counts no later phase as passed: every capability open in a phase is one of a phase before it, or
    one the current phase's own walk opened. Moving the venture back closes the rest with no rule of its own. -/
theorem recycle_closes (all : List Phase) (cur : Phase) (v : Verdicts) (c : Nat)
    (h : c ∈ unlockedBy (passedOf all cur) cur.subphases v) :
    (∃ p ∈ all, p.step < cur.step ∧ ∃ s ∈ p.subphases, c ∈ s.unlocks)
      ∨ (∃ p ∈ walkSubs cur.subphases v, p.2 = .exited ∧ p.1.exit = true ∧ c ∈ p.1.unlocks) := by
  rcases unlocked_source _ _ v c h with ⟨p, hp, hs⟩ | hr
  · exact Or.inl ⟨p, (List.mem_filter.1 hp).1, passed_before all cur p hp, hs⟩
  · exact Or.inr hr

end Subphases

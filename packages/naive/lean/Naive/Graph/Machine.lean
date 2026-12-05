/-
  The one machine every stateful node of a venture runs (EE-300, the venture graph). This file models the interpreter
  in `packages/naive/src/platform/graph/machine.ts` and proves its properties for every table, state, event and
  actor, not a sample. A kind added later gets every theorem here by being registered: its table is generated into
  `Naive/Generated/Tables.lean` and every case of its `step` into `Naive/Generated/Cases.lean`, which `lake build`
  checks against this model.

  Correspondence with the TypeScript:

  * `Table` is the TypeScript `MachineTable`, with one `Row` per `from` of a `Move`, so a row's `src` is one state.
    A row's `to` is `none` where the table says `same`.
  * `Act` is the part of an `Actor` authority reads: its principal, which system it is, whether it is the party the
    event's authority names (the door answers that, `StepCtx.party` in the TypeScript) and whether a person gave a
    reason for passing a failed guard (`StepCtx.override`).
  * `g : String → Bool` is the guards of the node's state read by name: a guard holds when it is true. The TypeScript
    guard returns the reason it failed, and a guard the kind does not define fails; the reason is not modelled.
  * `step` is the TypeScript `step` with `admitted` false, which is the door. It models the control: the status it
    reaches and whether the event moved, was held or was refused. `data`, `reduce`, `raises` and the refusal text are
    not modelled, and `Naive/Graph/Causes.lean` models the cause list beside this.
  * `replay` is the TypeScript `replay` over logged events, with `admitted` true, so no event is held or refused on
    authority. Timers the TypeScript fires from the state are modelled as lines of the list with their own time, and
    `upto` is the clock: the lines a read at `on` sees.

  Proved: nothing leaves an absorbing state (`absorbing_stays`), an event the state has no row for is refused for
  every actor, a person included (`no_row_refuses`), and a refused or held event leaves the status as it was
  (`stay_of_not_moved`); only a person fires a person's act, and the event's column says whether anyone else is
  refused or held (`only_person`, `person_holds`); only the party fires a party's act (`party_only`); an event fired
  by the system its authority names is never refused on authority (`system_never_refused`), which is why an
  observation, a timer and a reaction are never refused; a failed guard is passed only by a person with an override
  on an overridable event (`guard_refuses`, `override_needs_person`); replay is a left fold, so a checkpoint of a
  prefix is sound (`replay_append`, `checkpoint_sound`); a read is the same for every clock before the next line
  (`clock_stable`); and a field that never widens in one step never widens along a whole trace
  (`never_widens_sound`).

  Core Lean only, no Mathlib, and no `Concept` definition, so the agreement test asks no admitted term of this file.
-/

namespace Graph

/-- [D] Where a node is in its own life. Its own events give it. -/
inductive Stage where
  | absent
  | proposed
  | «open»
  | done
  | gone
  deriving DecidableEq, Repr

/-- [D] The four classes of event. An act may be refused or held; the other three are fired by a system. -/
inductive EventClass where
  | act
  | observation
  | timer
  | reaction
  deriving DecidableEq, Repr

/-- [D] The three principals authority is written in. A worker is an agent. -/
inductive Principal where
  | person
  | agent
  | system
  deriving DecidableEq, Repr

/-- [D] What an actor who may not fire an event gets. -/
inductive AgentCol where
  | hold
  | refuse
  deriving DecidableEq, Repr

/-- [D] Who may fire an event. `party` is the actor a field of the node's data names. -/
inductive Authority where
  | anyone
  | person
  | party
  | system (name : String)
  deriving DecidableEq, Repr

/-- [D] One event of a kind, as the table holds it. -/
structure EventSpec where
  kind : String
  cls : EventClass
  fire : Authority
  agent : AgentCol
  overridable : Bool
  deriving DecidableEq, Repr

/-- [D] One row of the table. `to` is `none` where the TypeScript says `same`: the status is kept. -/
structure Row where
  src : String
  event : String
  to : Option String
  guards : List String
  deriving DecidableEq, Repr

/-- [D] One state of a kind, with the stage it reads as and whether nothing leaves it. -/
structure StateSpec where
  name : String
  stage : Stage
  absorbing : Bool
  deriving DecidableEq, Repr

/-- [D] A kind's whole table. -/
structure Table where
  states : List StateSpec
  events : List EventSpec
  moves : List Row
  deriving DecidableEq, Repr

/-- [D] The part of an actor authority reads. -/
structure Act where
  principal : Principal
  /-- Which system it is, read only when the principal is a system. -/
  system : String
  /-- Whether it is the party the event's authority names. The door answers this; the machine only asks. -/
  party : Bool
  /-- Whether a person gave a reason for passing a failed guard. -/
  overriding : Bool
  deriving DecidableEq, Repr

/-- [D] Why an event did not move a node. -/
inductive Refusal where
  | noEvent
  | noRow
  | guard
  | authority
  deriving DecidableEq, Repr

/-- [D] What one event did. Held and refused both leave the status as it was. -/
inductive Verdict where
  | moved
  | held
  | refused (why : Refusal)
  deriving DecidableEq, Repr

/-- [D] The status after one event, and what the event did. -/
structure Outcome where
  to : String
  verdict : Verdict
  deriving DecidableEq, Repr

/-- [D] The event of this kind, or none. -/
def eventOf (t : Table) (k : String) : Option EventSpec := t.events.find? (fun e => e.kind == k)

/-- [D] The state of this name, or none. -/
def stateOf (t : Table) (s : String) : Option StateSpec := t.states.find? (fun x => x.name == s)

/-- [D] The rows from this state on this event, in the order the table lists them. -/
def rowsFrom (t : Table) (s k : String) : List Row := t.moves.filter (fun r => r.src == s && r.event == k)

/-- [D] Whether every guard a row names holds. -/
def holdsAll (g : String → Bool) (r : Row) : Bool := r.guards.all g

/-- [D] Whether an actor may fire an event of this authority. -/
def mayFire : Authority → Act → Bool
  | .anyone, _ => true
  | .person, a => a.principal == Principal.person
  | .party, a => a.party
  | .system n, a => a.principal == Principal.system && a.system == n

/-- [D] Where a row goes: its own target, or the status it came from where the table says `same`. -/
def target (s : String) (r : Row) : String := r.to.getD s

/-- [D] The third of the door's three rules: the actor may fire it, else the event's column holds or refuses it. -/
def admitRow (e : EventSpec) (r : Row) (s : String) (a : Act) : Outcome :=
  if mayFire e.fire a then { to := target s r, verdict := .moved }
  else if e.agent == AgentCol.hold then { to := s, verdict := .held }
  else { to := s, verdict := .refused .authority }

/--
  [D] One step of any kind's machine, in the door's three rules: the kind has the event, the state has a row for it
  whose guards hold (or the event is overridable and a person gave a reason), and the actor may fire it. Total: every
  table, state, event and actor gives an outcome.
-/
def step (t : Table) (s k : String) (a : Act) (g : String → Bool) : Outcome :=
  match eventOf t k with
  | none => { to := s, verdict := .refused .noEvent }
  | some e =>
    match rowsFrom t s k with
    | [] => { to := s, verdict := .refused .noRow }
    | r0 :: rest =>
      match (r0 :: rest).find? (holdsAll g) with
      | some r => admitRow e r s a
      | none =>
        if e.overridable && a.overriding && a.principal == Principal.person then admitRow e r0 s a
        else { to := s, verdict := .refused .guard }

/-- [D] A table is well formed: every row names a state and an event the kind has, and nothing leaves an absorbing
    state. `kindProblems` in the TypeScript checks these and more. -/
structure Table.WF (t : Table) : Prop where
  srcKnown : ∀ r ∈ t.moves, ∃ x ∈ t.states, x.name = r.src
  toKnown : ∀ r ∈ t.moves, ∀ n, r.to = some n → ∃ x ∈ t.states, x.name = n
  eventKnown : ∀ r ∈ t.moves, ∃ e ∈ t.events, e.kind = r.event
  absorbingClosed : ∀ r ∈ t.moves, ∀ x ∈ t.states, x.name = r.src → x.absorbing = false

/-- [S] An absorbing state has no row: the table itself is what keeps it absorbing. -/
theorem absorbing_no_rows (t : Table) (h : t.WF) (x : StateSpec) (hx : x ∈ t.states)
    (hab : x.absorbing = true) (k : String) : rowsFrom t x.name k = [] := by
  cases hr : rowsFrom t x.name k with
  | nil => rfl
  | cons r rest =>
    have hmem : r ∈ rowsFrom t x.name k := by rw [hr]; exact List.mem_cons_self
    have h2 := List.mem_filter.mp hmem
    have hsrc : r.src = x.name := by
      have h3 := h2.2
      simp at h3
      exact h3.1
    have h4 := h.absorbingClosed r h2.1 x hx hsrc.symm
    rw [h4] at hab
    exact absurd hab (by decide)

/-- [S] Nothing leaves an absorbing state, whoever fires what: the event is refused for a person too. -/
theorem absorbing_stays (t : Table) (h : t.WF) (x : StateSpec) (hx : x ∈ t.states) (hab : x.absorbing = true)
    (k : String) (a : Act) (g : String → Bool) :
    step t x.name k a g = { to := x.name, verdict := .refused (if (eventOf t k).isSome then .noRow else .noEvent) } := by
  unfold step
  cases he : eventOf t k with
  | none => simp
  | some e => simp [absorbing_no_rows t h x hx hab k]

/--
  [D] The four shapes of one step, as equations the proofs below rewrite with. Each one is the door's rules read in
  order: the kind has no such event, the state has no row for it, the first row whose guards hold is admitted, or
  no row's guards hold and the override decides.
-/
theorem step_no_event (t : Table) (s k : String) (a : Act) (g : String → Bool) (he : eventOf t k = none) :
    step t s k a g = { to := s, verdict := .refused .noEvent } := by
  simp only [step, he]

/-- [D] A state with no row for the event refuses it. -/
theorem step_no_row (t : Table) (s k : String) (a : Act) (g : String → Bool) (e : EventSpec)
    (he : eventOf t k = some e) (hr : rowsFrom t s k = []) :
    step t s k a g = { to := s, verdict := .refused .noRow } := by
  simp only [step, he, hr]

/-- [D] The first row whose guards hold is the row admitted. -/
theorem step_row (t : Table) (s k : String) (a : Act) (g : String → Bool) (e : EventSpec) (r : Row)
    (he : eventOf t k = some e) (hf : (rowsFrom t s k).find? (holdsAll g) = some r) :
    step t s k a g = admitRow e r s a := by
  cases hr : rowsFrom t s k with
  | nil => rw [hr] at hf; simp at hf
  | cons r0 rest =>
    rw [hr] at hf
    simp only [step, he, hr, hf]

/-- [D] With no row whose guards hold, an overridable event and a person's reason admit the first row. -/
theorem step_override (t : Table) (s k : String) (a : Act) (g : String → Bool) (e : EventSpec) (r0 : Row)
    (rest : List Row) (he : eventOf t k = some e) (hr : rowsFrom t s k = r0 :: rest)
    (hf : (rowsFrom t s k).find? (holdsAll g) = none)
    (ho : (e.overridable && a.overriding && a.principal == Principal.person) = true) :
    step t s k a g = admitRow e r0 s a := by
  rw [hr] at hf
  simp [step, he, hr, hf, ho]

/-- [D] With no row whose guards hold and no override, the event is refused on the guard. -/
theorem step_guard (t : Table) (s k : String) (a : Act) (g : String → Bool) (e : EventSpec) (r0 : Row)
    (rest : List Row) (he : eventOf t k = some e) (hr : rowsFrom t s k = r0 :: rest)
    (hf : (rowsFrom t s k).find? (holdsAll g) = none)
    (ho : (e.overridable && a.overriding && a.principal == Principal.person) = false) :
    step t s k a g = { to := s, verdict := .refused .guard } := by
  rw [hr] at hf
  simp [step, he, hr, hf, ho]

/-- [D] An actor who may fire the event moves the node where the row says. -/
theorem admitRow_moves (e : EventSpec) (r : Row) (s : String) (a : Act) (h : mayFire e.fire a = true) :
    admitRow e r s a = { to := target s r, verdict := .moved } := by
  simp [admitRow, h]

/-- [D] An actor who may not fire a holding event is held. -/
theorem admitRow_held (e : EventSpec) (r : Row) (s : String) (a : Act) (h : mayFire e.fire a = false)
    (hh : e.agent = AgentCol.hold) : admitRow e r s a = { to := s, verdict := .held } := by
  simp [admitRow, h, hh]

/-- [D] An actor who may not fire a refusing event is refused on authority. -/
theorem admitRow_refused (e : EventSpec) (r : Row) (s : String) (a : Act) (h : mayFire e.fire a = false)
    (hh : e.agent = AgentCol.refuse) : admitRow e r s a = { to := s, verdict := .refused .authority } := by
  simp [admitRow, h, hh]

/-- [D] An actor who may not fire an event leaves the status as it was. -/
theorem admitRow_stays (e : EventSpec) (r : Row) (s : String) (a : Act) (h : mayFire e.fire a = false) :
    (admitRow e r s a).to = s := by
  cases hh : e.agent with
  | hold => rw [admitRow_held e r s a h hh]
  | refuse => rw [admitRow_refused e r s a h hh]

/-- [D] An actor who may not fire an event does not move the node. -/
theorem admitRow_not_moved (e : EventSpec) (r : Row) (s : String) (a : Act) (h : mayFire e.fire a = false) :
    (admitRow e r s a).verdict ≠ .moved := by
  cases hh : e.agent with
  | hold => rw [admitRow_held e r s a h hh]; simp
  | refuse => rw [admitRow_refused e r s a h hh]; simp

/-- [S] An event the state has no row for is refused, for every actor, a person included. Nobody breaks a machine. -/
theorem no_row_refuses (t : Table) (s k : String) (a : Act) (g : String → Bool) (e : EventSpec)
    (he : eventOf t k = some e) (hr : rowsFrom t s k = []) :
    step t s k a g = { to := s, verdict := .refused .noRow } :=
  step_no_row t s k a g e he hr

/-- [S] Nothing but a move changes the status: a held or refused event leaves it as it was. -/
theorem stay_of_not_moved (t : Table) (s k : String) (a : Act) (g : String → Bool)
    (h : (step t s k a g).verdict ≠ .moved) : (step t s k a g).to = s := by
  cases he : eventOf t k with
  | none => rw [step_no_event t s k a g he]
  | some e =>
    cases hf : (rowsFrom t s k).find? (holdsAll g) with
    | some r =>
      rw [step_row t s k a g e r he hf] at h ⊢
      cases hm : mayFire e.fire a with
      | true => rw [admitRow_moves e r s a hm] at h; exact absurd rfl h
      | false => exact admitRow_stays e r s a hm
    | none =>
      cases hr : rowsFrom t s k with
      | nil => rw [step_no_row t s k a g e he hr]
      | cons r0 rest =>
        cases ho : (e.overridable && a.overriding && a.principal == Principal.person) with
        | true =>
          rw [step_override t s k a g e r0 rest he hr hf ho] at h ⊢
          cases hm : mayFire e.fire a with
          | true => rw [admitRow_moves e r0 s a hm] at h; exact absurd rfl h
          | false => exact admitRow_stays e r0 s a hm
        | false => rw [step_guard t s k a g e r0 rest he hr hf ho]

/-- [S] An actor who may not fire an event does not move the node. -/
theorem not_mayFire_not_moved (t : Table) (s k : String) (a : Act) (g : String → Bool) (e : EventSpec)
    (he : eventOf t k = some e) (hm : mayFire e.fire a = false) : (step t s k a g).verdict ≠ .moved := by
  cases hf : (rowsFrom t s k).find? (holdsAll g) with
  | some r => rw [step_row t s k a g e r he hf]; exact admitRow_not_moved e r s a hm
  | none =>
    cases hr : rowsFrom t s k with
    | nil => rw [step_no_row t s k a g e he hr]; simp
    | cons r0 rest =>
      cases ho : (e.overridable && a.overriding && a.principal == Principal.person) with
      | true => rw [step_override t s k a g e r0 rest he hr hf ho]; exact admitRow_not_moved e r0 s a hm
      | false => rw [step_guard t s k a g e r0 rest he hr hf ho]; simp

/-- [S] Only a person fires a person's act. An agent or a system is refused when the column says refuse. -/
theorem only_person (t : Table) (s k : String) (a : Act) (g : String → Bool) (e : EventSpec)
    (he : eventOf t k = some e) (hp : e.fire = .person) (hq : a.principal ≠ Principal.person) :
    (step t s k a g).verdict ≠ .moved := by
  refine not_mayFire_not_moved t s k a g e he ?_
  simp [mayFire, hp, hq]

/-- [S] Only the party a field names fires a party's act. -/
theorem party_only (t : Table) (s k : String) (a : Act) (g : String → Bool) (e : EventSpec)
    (he : eventOf t k = some e) (hp : e.fire = .party) (hq : a.party = false) :
    (step t s k a g).verdict ≠ .moved := by
  refine not_mayFire_not_moved t s k a g e he ?_
  simp [mayFire, hp, hq]

/-- [S] A person's act whose column says hold is held for an agent, never refused. -/
theorem person_holds (t : Table) (s k : String) (a : Act) (g : String → Bool) (e : EventSpec)
    (he : eventOf t k = some e) (hp : e.fire = .person) (hh : e.agent = AgentCol.hold)
    (hq : a.principal ≠ Principal.person) (r : Row) (hf : (rowsFrom t s k).find? (holdsAll g) = some r) :
    (step t s k a g).verdict = .held := by
  have hm : mayFire e.fire a = false := by simp [mayFire, hp, hq]
  rw [step_row t s k a g e r he hf, admitRow_held e r s a hm hh]

/-- [S] An event fired by the system its authority names is never refused on authority: an observation, a timer and
    a reaction are never refused, because what happened already happened. -/
theorem system_never_refused (t : Table) (s k : String) (a : Act) (g : String → Bool) (e : EventSpec) (n : String)
    (he : eventOf t k = some e) (hp : e.fire = .system n) (hs : a.principal = Principal.system)
    (hn : a.system = n) : (step t s k a g).verdict ≠ .refused .authority := by
  have hm : mayFire e.fire a = true := by simp [mayFire, hp, hs, hn]
  cases hf : (rowsFrom t s k).find? (holdsAll g) with
  | some r => rw [step_row t s k a g e r he hf, admitRow_moves e r s a hm]; simp
  | none =>
    cases hr : rowsFrom t s k with
    | nil => rw [step_no_row t s k a g e he hr]; simp
    | cons r0 rest =>
      cases ho : (e.overridable && a.overriding && a.principal == Principal.person) with
      | true => rw [step_override t s k a g e r0 rest he hr hf ho, admitRow_moves e r0 s a hm]; simp
      | false => rw [step_guard t s k a g e r0 rest he hr hf ho]; simp

/-- [S] A state that has a row for the event, whose guards failed, refuses it, unless the event is overridable and
    a person gave a reason. A state with no row at all is `no_row_refuses` above. -/
theorem guard_refuses (t : Table) (s k : String) (a : Act) (g : String → Bool) (e : EventSpec) (r0 : Row)
    (rest : List Row) (he : eventOf t k = some e) (hr : rowsFrom t s k = r0 :: rest)
    (hf : (rowsFrom t s k).find? (holdsAll g) = none)
    (ho : (e.overridable && a.overriding && a.principal == Principal.person) = false) :
    (step t s k a g).verdict = .refused .guard := by
  rw [step_guard t s k a g e r0 rest he hr hf ho]

/-- [S] An agent never overrides a failed guard, however overridable the event is. -/
theorem override_needs_person (t : Table) (s k : String) (a : Act) (g : String → Bool) (e : EventSpec) (r0 : Row)
    (rest : List Row) (he : eventOf t k = some e) (hr : rowsFrom t s k = r0 :: rest)
    (hf : (rowsFrom t s k).find? (holdsAll g) = none)
    (hq : a.principal ≠ Principal.person) : (step t s k a g).verdict = .refused .guard := by
  refine guard_refuses t s k a g e r0 rest he hr hf ?_
  simp [hq]

/-- [D] A node as replay carries it: its status and its data. -/
structure Node (D : Type) where
  status : String
  data : D

/-- [D] One logged event of one node: what it was, when Naive recorded it, and who fired it. -/
structure Line where
  event : String
  time : Nat
  act : Act
  deriving DecidableEq, Repr

/-- [D] One logged event applied. Replay does not judge authority again, so `party` is what the door answered. -/
def stepNode {D : Type} (t : Table) (reduce : D → String → String → D) (g : String → String → Bool)
    (n : Node D) (l : Line) : Node D :=
  let o := step t n.status l.event l.act (g n.status)
  match o.verdict with
  | .moved => { status := o.to, data := reduce n.data l.event o.to }
  | _ => n

/-- [D] A node's logged events folded in order. -/
def replay {D : Type} (t : Table) (reduce : D → String → String → D) (g : String → String → Bool) :
    Node D → List Line → Node D
  | n, [] => n
  | n, l :: ls => replay t reduce g (stepNode t reduce g n l) ls

/-- [S] Replay is a left fold, so the state after a prefix and then a suffix is the state after both. -/
theorem replay_append {D : Type} (t : Table) (reduce : D → String → String → D) (g : String → String → Bool)
    (xs ys : List Line) (n : Node D) :
    replay t reduce g n (xs ++ ys) = replay t reduce g (replay t reduce g n xs) ys := by
  induction xs generalizing n with
  | nil => rfl
  | cons l ls ih => simp only [List.cons_append, replay, ih]

/-- [S] A checkpoint is sound: the state kept after a prefix gives the same answer as replaying the whole list. -/
theorem checkpoint_sound {D : Type} (t : Table) (reduce : D → String → String → D) (g : String → String → Bool)
    (xs ys : List Line) (n c : Node D) (h : c = replay t reduce g n xs) :
    replay t reduce g n (xs ++ ys) = replay t reduce g c ys := by
  rw [h, replay_append]

/-- [D] The lines a read with the clock at `on` sees: the ones recorded by then. -/
def upto (on : Nat) (es : List Line) : List Line := es.filter (fun l => decide (l.time ≤ on))

/-- [S] Two clocks with no line between them see the same lines. -/
theorem upto_eq (on on' : Nat) (h : on ≤ on') (es : List Line)
    (hgap : ∀ l ∈ es, ¬ (on < l.time ∧ l.time ≤ on')) : upto on es = upto on' es := by
  induction es with
  | nil => rfl
  | cons l ls ih =>
    have hgap' : ∀ x ∈ ls, ¬ (on < x.time ∧ x.time ≤ on') :=
      fun x hx => hgap x (List.mem_cons_of_mem l hx)
    have hih : List.filter (fun x => decide (x.time ≤ on)) ls
        = List.filter (fun x => decide (x.time ≤ on')) ls := ih hgap'
    have hl : decide (l.time ≤ on) = decide (l.time ≤ on') := by
      by_cases hle : l.time ≤ on
      · simp [hle, Nat.le_trans hle h]
      · have h1 : ¬ l.time ≤ on' := fun h2 => hgap l List.mem_cons_self ⟨Nat.not_le.mp hle, h2⟩
        simp [hle, h1]
    simp only [upto, List.filter_cons, hl, hih]

/-- [S] The state a read gives is the same for every clock before the next line: the checkpoint's clock key. -/
theorem clock_stable {D : Type} (t : Table) (reduce : D → String → String → D) (g : String → String → Bool)
    (n : Node D) (es : List Line) (on on' : Nat) (h : on ≤ on')
    (hgap : ∀ l ∈ es, ¬ (on < l.time ∧ l.time ≤ on')) :
    replay t reduce g n (upto on es) = replay t reduce g n (upto on' es) := by
  rw [upto_eq on on' h es hgap]

/-- [S] A field that never widens in one step never widens along a whole trace. -/
theorem never_widens_sound {D : Type} (t : Table) (reduce : D → String → String → D) (g : String → String → Bool)
    (w : D → List Nat) (hstep : ∀ (n : Node D) (l : Line), w (stepNode t reduce g n l).data ⊆ w n.data)
    (es : List Line) (n : Node D) : w (replay t reduce g n es).data ⊆ w n.data := by
  induction es generalizing n with
  | nil => exact fun _ hx => hx
  | cons l ls ih =>
    simp only [replay]
    exact List.Subset.trans (ih (stepNode t reduce g n l)) (hstep n l)

end Graph

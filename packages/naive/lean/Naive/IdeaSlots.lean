/-
  Idea slots (EE-279, EE-300; docs/design/IDEA_GENERATOR_2026-11-30.md, plan item 5). A slot of an idea profile is a
  reading of what a person said about their idea: empty, unconfirmed or confirmed.

  The slot is a node kind of the venture graph, so its machine is the one machine every kind runs
  (`Naive/Graph/Machine.lean`) and its table is generated from the TypeScript kind
  (`packages/naive/src/engine/kinds/idea-slot.ts`) into `Naive/Generated/GraphTables.lean`, with every case of its
  `step` into `Naive/Generated/GraphCases.lean`. This file holds no machine of its own: it keeps the two properties
  the design names for plan item 5, as decided facts of the table and corollaries of the generic theorems.

  Proved here: only a person confirms a slot, as a fact of the table (`only_person_confirms`) and as the refusal an
  agent or a system meets on confirm and set (`agent_never_confirms`); and a reading never overwrites a confirmed slot,
  as a fact of the table (`reading_never_overwrites_confirmed`) and as the refusal every actor meets, a person included
  (`reading_over_confirmed_refused`). The design's "implied never overwrites picked" is the second.

  Core Lean only, no Mathlib, and no `Concept` definition.
-/

import Naive.Generated.GraphTables

namespace IdeaSlots

open Graph

/-- [D] The idea slot kind's table, as `describe` in machine.ts gives it. -/
abbrev slot : Table := Graph.Generated.idea_slot

/--
  [S] Only a person confirms: every row that ends in confirmed is on an event the table says only a person fires.
  False if a reading, or an event anyone could fire, could take a slot to confirmed.
-/
theorem only_person_confirms :
    slot.moves.all (fun r =>
      r.to != some "confirmed" ||
        slot.events.any (fun e => e.kind == r.event && e.fire == Authority.person)) := by decide

/-- [S] So an agent or a system never confirms a slot or states its value: the door refuses it, and the slot stays. -/
theorem agent_never_confirms (s : String) (a : Act) (g : String → Bool) (hq : a.principal ≠ Principal.person) :
    (step slot s "confirm" a g).verdict ≠ .moved ∧ (step slot s "set" a g).verdict ≠ .moved :=
  ⟨only_person slot s "confirm" a g
      { kind := "confirm", cls := .act, fire := .person, agent := .refuse, overridable := false }
      (by decide) rfl hq,
   only_person slot s "set" a g
      { kind := "set", cls := .act, fire := .person, agent := .refuse, overridable := false }
      (by decide) rfl hq⟩

/--
  [S] A reading never overwrites a confirmed slot: the table has no row from confirmed on read. False if a model's
  reading could replace what the person stood behind.
-/
theorem reading_never_overwrites_confirmed :
    slot.moves.all (fun r => r.src != "confirmed" || r.event != "read") := by decide

/-- [S] So a reading over a confirmed slot is refused for every actor, a person included, and the slot stays confirmed. -/
theorem reading_over_confirmed_refused (a : Act) (g : String → Bool) :
    step slot "confirmed" "read" a g = { to := "confirmed", verdict := .refused .noRow } :=
  no_row_refuses slot "confirmed" "read" a g
    { kind := "read", cls := .act, fire := .anyone, agent := .hold, overridable := false }
    (by decide) (by decide)

end IdeaSlots

/-
  Gaps (EE-269, EE-300; docs/design/MAKERS_TARGET_BASELINE_GAP_2026-11-29.md, section 5). A gap is the difference
  between one part of a target architecture and its baseline, read from cited evidence.

  The gap is a node kind of the venture graph now, so its machine is the one machine every kind runs
  (`Naive/Graph/Machine.lean`, modelling `packages/naive/src/platform/graph/machine.ts`) and its table is generated
  from the TypeScript kind (`packages/naive/src/engine/kinds/gap.ts`) into `Naive/Generated/GraphTables.lean`, with
  every case of its `step` into `Naive/Generated/GraphCases.lean`. This file holds no machine of its own: it keeps
  the two properties the gap is named for, each as a corollary of a generic theorem or a decided fact of the table.

  What the generic model already gives the gap, for every state, event and actor: nothing leaves an absorbing state
  (`absorbing_stays`), an event the state has no row for is refused for a person too (`no_row_refuses`), a held or
  refused event leaves the status as it was (`stay_of_not_moved`), only a person fires a person's act
  (`only_person`), an event fired by the system its authority names is never refused on authority
  (`system_never_refused`, which is why a reading is never refused), and a failed guard is passed only by a person
  with an override on an overridable event (`guard_refuses`), which no gap event is.

  Proved here: only a person's decision leaves open, as a fact of the table (`only_person_leaves_open`) and as the
  refusal an agent or a system meets on each of the two choices (`agent_never_decides`); and target_changed is
  absorbing, as a fact of the table (`target_changed_absorbing`).

  Core Lean only, no Mathlib, and no `Concept` definition, so the agreement test asks no admitted term of this file.
-/

import Naive.Generated.GraphTables

namespace Gaps

open Graph

/-- [D] The gap kind's table, as `describe` in machine.ts gives it. -/
abbrev gap : Table := Graph.Generated.gap

/--
  [S] Only a person's decision leaves open: every row that takes an open gap to another status is on an event the
  table says only a person fires. False if a reading, or an event anyone could fire, moved an open gap off open.
-/
theorem only_person_leaves_open :
    gap.moves.all (fun r =>
      r.src != "open" || r.to.isNone ||
        gap.events.any (fun e => e.kind == r.event && e.fire == Authority.person)) := by decide

/-- [S] So an agent or a system never makes either choice: the door refuses it, and the gap stays where it was. -/
theorem agent_never_decides (a : Act) (g : String → Bool) (hq : a.principal ≠ Principal.person) :
    (step gap "open" "change-the-thing" a g).verdict ≠ .moved
      ∧ (step gap "open" "change-the-target" a g).verdict ≠ .moved :=
  ⟨only_person gap "open" "change-the-thing" a g
      { kind := "change-the-thing", cls := .act, fire := .person, agent := .refuse, overridable := false }
      (by decide) rfl hq,
   only_person gap "open" "change-the-target" a g
      { kind := "change-the-target", cls := .act, fire := .person, agent := .refuse, overridable := false }
      (by decide) rfl hq⟩

/--
  [S] target_changed is absorbing: no row of the table comes from it, so by `absorbing_stays` every event is refused
  there, for a person too, and the old part stays superseded. A gap on the new part starts again.
-/
theorem target_changed_absorbing : gap.moves.all (fun r => r.src != "target_changed") := by decide

/-- [S] And the table says so of itself: target_changed is the one state marked absorbing. -/
theorem target_changed_is_the_absorbing_state :
    gap.states.filter (fun s => s.absorbing) = [{ name := "target_changed", stage := .gone, absorbing := true }] := by
  decide

end Gaps

/-
  Gaps (EE-269; docs/design/MAKERS_TARGET_BASELINE_GAP_2026-11-29.md, section 5). A gap is the difference between one
  part of a target architecture and its baseline, read from cited evidence. This file models the statechart in
  `packages/naive/src/engine/gap-state.ts` and proves its properties for every state, event and trace, not a sample.

  Correspondence with the TypeScript:

  * `State` is the TypeScript `GapState`: `met`, `open` (written `«open»`, because `open` is a Lean keyword),
    `changingThing` for `changing_thing` and `targetChanged` for `target_changed`.
  * `Event` is the TypeScript `GapEvent`: `evidenceMatches`, `evidenceDiffers`, `changeThing` with its actor,
    `changeTarget` with its actor and whether the reason says something (`hasReason` in the TypeScript, a Bool here),
    and `superseded`.
  * `transition` is the TypeScript `transition`'s `to`. The TypeScript also returns why it left the state as it was;
    the reason text is not modelled.
  * `run` replays a trace, as the TypeScript `stateOf` does for one decision and the evidence now.

  Proved: only a person's decision leaves open (`only_person_leaves_open`), so along any trace a gap that started
  open and ends elsewhere met a person's decision (`run_leaves_open`); an agent's event never leaves open
  (`agent_never_leaves_open`); changing the target needs a person and a reason (`target_changed_needs_reason`);
  target_changed is absorbing for one event and for a whole trace (`target_changed_absorbing`,
  `run_target_changed`); met leaves only for open, and only on evidence that differs (`met_reopens_only_on_differs`);
  and changing_thing reaches met only on evidence that matches (`changing_thing_met_only_on_match`).

  Core Lean only, no Mathlib, and no `Concept` definition, so the agreement test asks no admitted term of this file.
  The generated cases in `Naive/Generated/GapCases.lean` check the TypeScript table against this one.
-/

namespace Gaps

/-- [D] The four states of a gap. -/
inductive State where
  | met
  | «open»
  | changingThing
  | targetChanged
  deriving DecidableEq, Repr

/-- [D] Who causes a decision event. -/
inductive Actor where
  | person
  | agent
  deriving DecidableEq, Repr

/-- [D] The events. `changeTarget a r` is a change of the target by `a`, with `r` true when the reason says something. -/
inductive Event where
  | evidenceMatches
  | evidenceDiffers
  | changeThing (a : Actor)
  | changeTarget (a : Actor) (reason : Bool)
  | superseded
  deriving DecidableEq, Repr

/-- [D] `transition` in gap-state.ts: the four moves, and the state unchanged for every other event. -/
def transition : State → Event → State
  | .met, .evidenceDiffers => .«open»
  | .«open», .changeThing .person => .changingThing
  | .«open», .changeTarget .person true => .targetChanged
  | .changingThing, .evidenceMatches => .met
  | s, _ => s

/-- [D] A trace of events applied in order. -/
def run : State → List Event → State
  | s, [] => s
  | s, e :: es => run (transition s e) es

/-- [D] A person's decision: change the thing, or change the target with a reason. -/
def decides : Event → Bool
  | .changeThing .person => true
  | .changeTarget .person true => true
  | _ => false

/-- [S] Only a person's decision leaves open. False if evidence, an agent, or a reasonless change moved an open gap. -/
theorem only_person_leaves_open (e : Event) (h : transition .«open» e ≠ .«open») : decides e = true := by
  cases e with
  | evidenceMatches => exact absurd rfl h
  | evidenceDiffers => exact absurd rfl h
  | changeThing a => cases a <;> first | rfl | exact absurd rfl h
  | changeTarget a r => cases a <;> cases r <;> first | rfl | exact absurd rfl h
  | superseded => exact absurd rfl h

/-- [S] An agent's event never leaves open. -/
theorem agent_never_leaves_open (r : Bool) :
    transition .«open» (.changeThing .agent) = .«open» ∧ transition .«open» (.changeTarget .agent r) = .«open» := by
  cases r <;> exact ⟨rfl, rfl⟩

/-- [S] Along any trace, a gap that starts open and ends in another state met a person's decision. -/
theorem run_leaves_open (es : List Event) (h : run .«open» es ≠ .«open») : ∃ e ∈ es, decides e = true := by
  induction es with
  | nil => exact absurd rfl h
  | cons e es ih =>
    by_cases he : decides e = true
    · exact ⟨e, List.Mem.head _, he⟩
    · have hs : transition .«open» e = .«open» := by
        by_cases hx : transition .«open» e = .«open»
        · exact hx
        · exact absurd (only_person_leaves_open e hx) he
      have h' : run .«open» es ≠ .«open» := by
        intro hr
        apply h
        show run (transition .«open» e) es = .«open»
        rw [hs]
        exact hr
      obtain ⟨x, hx, hd⟩ := ih h'
      exact ⟨x, List.Mem.tail _ hx, hd⟩

/-- [S] Changing the target needs a person and a reason: the only event that enters target_changed is a person's
    change of the target with a reason. False if a reasonless or an agent's change were allowed. -/
theorem target_changed_needs_reason (s : State) (e : Event) (hs : s ≠ .targetChanged)
    (h : transition s e = .targetChanged) : e = .changeTarget .person true := by
  cases s with
  | targetChanged => exact absurd rfl hs
  | met => cases e <;> first | (rename_i a; cases a <;> exact absurd h (by decide)) | (rename_i a r; cases a <;> cases r <;> exact absurd h (by decide)) | exact absurd h (by decide)
  | changingThing => cases e <;> first | (rename_i a; cases a <;> exact absurd h (by decide)) | (rename_i a r; cases a <;> cases r <;> exact absurd h (by decide)) | exact absurd h (by decide)
  | «open» =>
    cases e with
    | changeTarget a r => cases a <;> cases r <;> first | rfl | exact absurd h (by decide)
    | changeThing a => cases a <;> exact absurd h (by decide)
    | evidenceMatches => exact absurd h (by decide)
    | evidenceDiffers => exact absurd h (by decide)
    | superseded => exact absurd h (by decide)

/-- [S] target_changed is absorbing: no event leaves it. -/
theorem target_changed_absorbing (e : Event) : transition .targetChanged e = .targetChanged := by
  cases e <;> rfl

/-- [S] Along a whole trace, target_changed stays target_changed. -/
theorem run_target_changed (es : List Event) : run .targetChanged es = .targetChanged := by
  induction es with
  | nil => rfl
  | cons e es ih =>
    show run (transition .targetChanged e) es = .targetChanged
    rw [target_changed_absorbing]
    exact ih

/-- [S] met reopens only on evidence that differs, and then only to open. -/
theorem met_reopens_only_on_differs (e : Event) (h : transition .met e ≠ .met) :
    e = .evidenceDiffers ∧ transition .met e = .«open» := by
  cases e with
  | evidenceDiffers => exact ⟨rfl, rfl⟩
  | evidenceMatches => exact absurd rfl h
  | changeThing a => exact absurd rfl h
  | changeTarget a r => exact absurd rfl h
  | superseded => exact absurd rfl h

/-- [S] changing_thing reaches met only on evidence that matches. -/
theorem changing_thing_met_only_on_match (e : Event) (h : transition .changingThing e = .met) : e = .evidenceMatches := by
  cases e with
  | evidenceMatches => rfl
  | evidenceDiffers => exact absurd h (by decide)
  | changeThing a => cases a <;> exact absurd h (by decide)
  | changeTarget a r => cases a <;> cases r <;> exact absurd h (by decide)
  | superseded => exact absurd h (by decide)

end Gaps

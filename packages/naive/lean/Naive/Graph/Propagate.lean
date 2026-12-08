/-
  Propagation over the venture graph's edges (EE-300 section 6), modelled as what it is: the least fixpoint of a
  round that only ever adds. `packages/naive/src/platform/graph/propagate.ts` recomputes every node from the
  round before until nothing changes, over a graph that has cycles, and this file proves that such a round
  settles, that where it settles is the least fixpoint above where it started, and that nothing a round does can
  be undone.

  It is proved once for every round of that shape rather than for one table of rules, because the shape is what
  the TypeScript's types enforce: a `Raise` line may read the dependency's stage, its pin and its effective
  standing as at least a weight, and nothing else. The stage and the pin are the first stratum's answer, which
  propagation never touches, and a standing only grows as causes are added, so a round is monotone in the
  reading it is given and adds to the reading it produces. `Raise` has no field with which a rule could read
  anything that falls, so no rule of the system can fail the two hypotheses here.

  Correspondence with the TypeScript:

  * `σ` is one whole reading of the graph: every node's causes, standing and level at once. The lattice is
    finite because a cause list holds one entry per key out of a finite universe and a level only falls.
  * `round` is the body of the TypeScript's loop, which reads only the round before (`round` in `propagate`).
  * `Order.measure` is the height climbed: how many causes are raised and how far the levels have fallen. The
    TypeScript's loop bound (`ids.length * (live.length + 8) + 2`) is one such measure.
  * `iter` is the loop, and `settles` is why it leaves it: the TypeScript stops at the first round that changes
    nothing, which `fixed_stays` shows is the same value this file's `iter height` has.
  * `Naive/Elements.lean` proves the same three properties concretely for the element graph's own propagation
    over `feeds`, with the causes, levels and roots spelled out; this file is the general statement the venture
    graph's thirteen edge kinds need, with the lattice abstract.

  Proved: a round that only adds reaches a fixpoint within the height of the lattice (`settles`,
  `propagate_fixpoint`), it stays there (`fixed_stays`, `iter_stable`), the fixpoint is the least one above the
  start, so a round that has settled has added nothing it was not made to add (`propagate_least`), and a reading
  that is already a fixpoint is its own answer (`propagate_of_fixed`).

  Not proved: that recomputing one node at a time, in any order, reaches the same answer as recomputing every
  node each round. `docs/design/models/graph-propagation/Propagate.tla` checks that in TLC over four graphs, one
  of them a cycle through every node, and the TypeScript recomputes every node each round, which is one of those
  orders. That the TypeScript's rules are of the shape this file assumes is read off `Raise`, not proved.

  Core Lean only, no Mathlib, and no `Concept` definition, so the agreement test asks no admitted term of this
  file.
-/

namespace Graph.Propagate

/-- [D] A finite lattice of readings: an order, and a measure of how far up a reading sits. -/
structure Order (σ : Type) where
  /-- `le s t`: `t` carries every cause `s` carries and no higher a level, node by node. -/
  le : σ → σ → Prop
  /-- How high the reading sits: causes raised and levels fallen. -/
  measure : σ → Nat
  /-- The height of the lattice: no reading sits higher. -/
  height : Nat
  le_refl : ∀ s, le s s
  le_trans : ∀ {s t u}, le s t → le t u → le s u
  measure_bound : ∀ s, measure s ≤ height
  /-- A reading strictly above another has a strictly greater measure: the lattice has no infinite climb. -/
  measure_lt : ∀ {s t}, le s t → s ≠ t → measure s < measure t

/-- [D] A round of propagation: one recomputation of every node from the round before. -/
structure Round (σ : Type) where
  O : Order σ
  f : σ → σ
  /-- A round only adds: every cause stays and no level rises. This is `Raise`'s shape. -/
  inflationary : ∀ s, O.le s (f s)
  /-- A round reads only what it is given: a reading further up gives a result further up. -/
  monotone : ∀ {s t}, O.le s t → O.le (f s) (f t)

variable {σ : Type}

/-- [D] The reading after `k` rounds. -/
def iter (R : Round σ) (s : σ) : Nat → σ
  | 0 => s
  | k + 1 => R.f (iter R s k)

/-- [S] Each round is at or above the one before. -/
theorem iter_le_succ (R : Round σ) (s : σ) (k : Nat) : R.O.le (iter R s k) (iter R s (k + 1)) :=
  R.inflationary _

/-- [S] Every round is at or above the start. -/
theorem le_iter (R : Round σ) (s : σ) : ∀ k, R.O.le s (iter R s k)
  | 0 => R.O.le_refl s
  | k + 1 => R.O.le_trans (le_iter R s k) (iter_le_succ R s k)

/-- [S] Once a round changes nothing, no later round changes anything: the loop may stop at the first one. -/
theorem fixed_stays (R : Round σ) (s : σ) (k : Nat) (h : R.f (iter R s k) = iter R s k) :
    ∀ m, iter R s (k + m) = iter R s k
  | 0 => rfl
  | m + 1 => by
    show R.f (iter R s (k + m)) = _
    rw [fixed_stays R s k h m, h]

/-- [S] Either the rounds have settled by `k`, or they have climbed `k` of the lattice's height. -/
theorem progress (R : Round σ) (s : σ) :
    ∀ k, R.f (iter R s k) = iter R s k ∨ k ≤ R.O.measure (iter R s k)
  | 0 => Or.inr (Nat.zero_le _)
  | k + 1 => by
    by_cases hf : R.f (iter R s k) = iter R s k
    · exact Or.inl (by show R.f (R.f (iter R s k)) = R.f (iter R s k); rw [hf, hf])
    · refine Or.inr ?_
      have hlt : R.O.measure (iter R s k) < R.O.measure (iter R s (k + 1)) :=
        R.O.measure_lt (iter_le_succ R s k) (fun h => hf h.symm)
      rcases progress R s k with h | h
      · exact absurd h hf
      · exact Nat.le_trans (Nat.succ_le_succ h) hlt

/-- [S] Propagation settles: after as many rounds as the lattice is high, a round changes nothing. A graph with
    a cycle in it is no exception, because a round reads only the round before. -/
theorem settles (R : Round σ) (s : σ) : R.f (iter R s R.O.height) = iter R s R.O.height := by
  rcases progress R s R.O.height with h | h
  · exact h
  · by_cases hf : R.f (iter R s R.O.height) = iter R s R.O.height
    · exact hf
    · have hlt := R.O.measure_lt (iter_le_succ R s R.O.height) (fun e => hf e.symm)
      have hb := R.O.measure_bound (iter R s (R.O.height + 1))
      omega

/-- [D] What propagation answers: the reading the rounds settle on. -/
def propagate (R : Round σ) (s : σ) : σ := iter R s R.O.height

/-- [S] The answer is a fixpoint: running one more round over it gives it back. -/
theorem propagate_fixpoint (R : Round σ) (s : σ) : R.f (propagate R s) = propagate R s := settles R s

/-- [S] The answer is at or above the start: nothing propagation reports was taken away from the first stratum. -/
theorem le_propagate (R : Round σ) (s : σ) : R.O.le s (propagate R s) := le_iter R s _

/-- [S] Every round stays at or below any fixpoint above the start. -/
theorem iter_le_fixed (R : Round σ) {s t : σ} (hst : R.O.le s t) (ht : R.f t = t) :
    ∀ k, R.O.le (iter R s k) t
  | 0 => hst
  | k + 1 => by
    have := R.monotone (iter_le_fixed R hst ht k)
    rw [ht] at this
    exact this

/-- [S] The answer is the least fixpoint above the start: a round that has settled has raised no cause and
    capped no level that some fixpoint of the rules does not already carry. -/
theorem propagate_least (R : Round σ) {s t : σ} (hst : R.O.le s t) (ht : R.f t = t) :
    R.O.le (propagate R s) t := iter_le_fixed R hst ht _

/-- [S] A reading that is already settled is its own answer: a second read of an unchanged graph moves nothing. -/
theorem propagate_of_fixed (R : Round σ) {s : σ} (h : R.f s = s) : propagate R s = s := by
  show iter R s R.O.height = s
  have : ∀ k, iter R s k = s := by
    intro k
    induction k with
    | zero => rfl
    | succ k ih => show R.f (iter R s k) = s; rw [ih, h]
  exact this _

/-- [S] Two settled readings of the same graph that are each at or below the other are the same reading. -/
theorem iter_stable (R : Round σ) (s : σ) (k m : Nat) (h : R.f (iter R s k) = iter R s k) (hk : k ≤ m) :
    iter R s m = iter R s k := by
  obtain ⟨d, rfl⟩ : ∃ d, m = k + d := ⟨m - k, by omega⟩
  exact fixed_stays R s k h d

end Graph.Propagate

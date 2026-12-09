import Naive.Graph.Machine

/-
  The checkpoint cache (EE-300 section 10), modelled as what makes it sound.

  `packages/naive/src/platform/graph/checkpoints.ts` keeps, per node, the fold of a prefix of that node's
  events, and answers a read from it by folding the rest. Replay is a left fold, so the fold of a prefix is
  always a sound place to resume from: that is `checkpoint_sound` in `Naive/Graph/Machine.lean`, and it holds
  for every table and every pair of lists. What this file adds is the other half of the question. Besides the
  prefix, three things can change the answer a read gives, and each is a key the cache checks before it trusts
  a checkpoint:

  * `machine`, the sha of the kind's table. A kind rebuilt answers differently from the same lines.
  * `head`, the chain head of the prefix. A line rewritten anywhere in the prefix changes its journal's last
    hash, so a sync that rechains a suffix drops exactly the checkpoints whose prefix it moved.
  * `clock`, with `next_timer`. A checkpoint is good from the clock it was folded at until the earliest moment
    the fold declined to act on.

  Each key is a field of `Keys`, and each is load-bearing in the proofs below: `cache_sound` uses `machine_eq`
  and `head_eq`, and `cache_hit` uses `clock_le` and `before_timer` through `window`.

  How timers are modelled: a timer that comes due at a moment is a line of the stream at that moment, which is
  what the TypeScript does to it, stepping it through the same table with the clock as its actor. So `es` is a
  node's logged lines and its due timers in one list, in time order, and `Bounds` says `next_timer` is at or
  before every moment in that stream above the checkpoint's clock. The window then follows: nothing in the
  stream falls between the two clocks, so the two reads see the same lines.

  Not proved here: that the number the TypeScript stores as `next_timer` really is that bound. It is
  `Replayed.owed`, the earliest timer any state along the fold declined to fire, gathered by `note` in
  `machine.ts` from every state the fold passes, including the states between two lines; and a checkpoint
  written from a cached read takes the earlier of what each half of the fold declined. Nor is the order in
  which a timer and a line at the same moment are stepped proved to agree between a cached read and a full
  one. `docs/design/models/graph-propagation/Cache.tla` checks the whole of it in TLC over every interleaving
  of writes, syncs, rebuilds and ticks, at every clock a read may name; `NoHead.cfg`, `NoMachine.cfg` and
  `NoClock.cfg` each give the bug path that dropping one key costs, and those three paths are regression tests
  in `packages/naive/src/platform/graph/checkpoints-test.ts`.

  Core Lean only, no Mathlib, and no `Concept` definition, so the agreement test asks no admitted term of this
  file.
-/

namespace Graph.Cache

open Graph

/-- [D] A checkpoint: the fold of a prefix of one node's events, with the three keys it is good under. -/
structure Checkpoint (D : Type) where
  /-- The sha of the kind's table the prefix was folded with. -/
  machine : Nat
  /-- The chain head of the prefix that was folded in. -/
  head : Nat
  /-- The clock the fold was read at. -/
  clock : Nat
  /-- The earliest moment the fold declined to act on, or none when it declined nothing. -/
  next_timer : Option Nat
  /-- The state the prefix folded to. -/
  state : Node D

/-- [D] Whether a checkpoint may answer a read of this table, this prefix and this clock. The three keys, each
    on its own, as `valid` in `packages/naive/src/platform/graph/checkpoints.ts` checks them. -/
structure Keys {D : Type} (cp : Checkpoint D) (machine head on : Nat) : Prop where
  /-- The kind's table has not been rebuilt. -/
  machine_eq : cp.machine = machine
  /-- The prefix has not been rewritten. -/
  head_eq : cp.head = head
  /-- The read is at or after the clock the checkpoint was folded at. -/
  clock_le : cp.clock ≤ on
  /-- The read is before the earliest moment the fold declined to act on. -/
  before_timer : ∀ x, cp.next_timer = some x → on < x

/-- [D] `next_timer` really bounds the window: nothing in the stream above the checkpoint's clock comes before
    it. A timer due in that stream counts, because a due timer is a line of it. -/
def Bounds {D : Type} (cp : Checkpoint D) (es : List Line) : Prop :=
  ∀ l ∈ es, cp.clock < l.time → ∃ x, cp.next_timer = some x ∧ x ≤ l.time

variable {D : Type}

/-- [S] The clock key is a window: with `next_timer` bounding the stream, nothing in it falls between the clock
    the checkpoint was folded at and the clock the read names. -/
theorem window (cp : Checkpoint D) (es : List Line) (machine head on : Nat)
    (hk : Keys cp machine head on) (hb : Bounds cp es) :
    ∀ l ∈ es, ¬ (cp.clock < l.time ∧ l.time ≤ on) := by
  intro l hl h
  obtain ⟨x, hx, hxl⟩ := hb l hl h.1
  exact absurd (Nat.le_trans hxl h.2) (Nat.not_le.mpr (hk.before_timer x hx))

/-- [S] A cached read is a full replay: with the machine and head keys holding, resuming from the checkpoint
    and folding the lines after it gives the state a replay from the first line gives. -/
theorem cache_sound (tableOf : Nat → Table) (linesOf : Nat → List Line)
    (reduce : D → String → String → D) (g : String → String → Bool)
    (machine head on : Nat) (cp : Checkpoint D) (n : Node D) (ys es : List Line)
    (hk : Keys cp machine head on)
    (hfold : cp.state = replay (tableOf cp.machine) reduce g n (linesOf cp.head))
    (hseen : upto on es = linesOf head ++ ys) :
    replay (tableOf machine) reduce g n (upto on es)
      = replay (tableOf machine) reduce g cp.state ys := by
  rw [hk.machine_eq, hk.head_eq] at hfold
  rw [hseen]
  exact checkpoint_sound _ _ _ _ _ _ _ hfold

/-- [S] A read inside the window needs no fold at all: with nothing recorded and nothing due between the two
    clocks, the checkpoint's own state is the answer. This is where the clock key earns its place. -/
theorem cache_hit (tableOf : Nat → Table) (linesOf : Nat → List Line)
    (reduce : D → String → String → D) (g : String → String → Bool)
    (machine head on : Nat) (cp : Checkpoint D) (n : Node D) (es : List Line)
    (hk : Keys cp machine head on) (hb : Bounds cp es)
    (hhead : linesOf cp.head = upto cp.clock es)
    (hfold : cp.state = replay (tableOf cp.machine) reduce g n (linesOf cp.head)) :
    replay (tableOf machine) reduce g n (upto on es) = cp.state := by
  have hgap := window cp es machine head on hk hb
  have hsame : upto cp.clock es = upto on es := upto_eq cp.clock on hk.clock_le es hgap
  rw [hfold, hk.machine_eq, hhead, hsame]

/-- [S] A checkpoint of the whole stream a read sees answers that read with nothing left to fold: the case
    `cache_sound` reduces to when the suffix is empty. -/
theorem cache_all (tableOf : Nat → Table) (linesOf : Nat → List Line)
    (reduce : D → String → String → D) (g : String → String → Bool)
    (machine head on : Nat) (cp : Checkpoint D) (n : Node D) (es : List Line)
    (hk : Keys cp machine head on)
    (hfold : cp.state = replay (tableOf cp.machine) reduce g n (linesOf cp.head))
    (hseen : upto on es = linesOf head) :
    replay (tableOf machine) reduce g n (upto on es) = cp.state := by
  have h := cache_sound tableOf linesOf reduce g machine head on cp n [] es hk hfold
    (by rw [hseen, List.append_nil])
  simpa [replay] using h

/-- [S] One checkpoint after another: a checkpoint written from a cached read is itself sound, because the fold
    of a prefix of a prefix is the fold of a prefix. -/
theorem cache_chain (t : Table) (reduce : D → String → String → D) (g : String → String → Bool)
    (n : Node D) (xs ys zs : List Line) (a b : Node D)
    (ha : a = replay t reduce g n xs) (hb : b = replay t reduce g a ys) :
    replay t reduce g n (xs ++ ys ++ zs) = replay t reduce g b zs := by
  rw [hb, ha, ← replay_append, ← replay_append, List.append_assoc]

end Graph.Cache

/-
  The cause list a node carries (EE-300, the venture graph). A node's standing is what its edges and its own events
  bring, carried by a set of named causes, and this file models that set as a list sorted by key, which is what makes
  a key unique and the list a value: two replays that raise the same reasons in a different order give the same list,
  so a checkpoint compares equal.

  Correspondence with `raiseCauses` and `clearCauses` in `packages/naive/src/platform/graph/machine.ts`:

  * `Cause.key` is a natural number standing for the TypeScript string key (`<kind>:<about>`), ordered the same way,
    as `Naive/Workers.lean` stands write globs for strings. `kind` and `about` are not modelled apart from the key.
  * `insert` is the TypeScript's insert into a sorted list: before the first greater key, replacing an equal one.
  * `raise` is `raiseCauses`, which inserts each seed in turn, and `clear` is `clearCauses`, a filter.
  * `Ok` is the invariant the TypeScript keeps: every key strictly less than every key after it.

  Proved: raising keeps the list sorted (`raise_sorted`) and so does clearing (`clear_sorted`); a sorted list has no
  key twice (`key_unique`); raising a cause puts it in the list (`insert_mem`) and raising it twice is raising it once
  (`insert_idem`); clearing only removes (`clear_subset`) and removes every key it names (`clear_removes`).

  Core Lean only, no Mathlib, and no `Concept` definition, so the agreement test asks no admitted term of this file.
-/

namespace Graph.Causes

/-- [D] How bad a cause is. -/
inductive Weight where
  | note
  | impaired
  | down
  deriving DecidableEq, Repr

/-- [D] One reason a node is not sound, keyed by a natural number standing for its string key. -/
structure Cause where
  key : Nat
  weight : Weight
  deriving DecidableEq, Repr

/-- [D] The invariant: every key is strictly less than every key after it, so no key is in the list twice. -/
def Ok : List Cause → Prop
  | [] => True
  | c :: rest => (∀ d ∈ rest, c.key < d.key) ∧ Ok rest

/-- [D] One cause into a sorted list: before the first greater key, replacing an equal one. -/
def insert (c : Cause) : List Cause → List Cause
  | [] => [c]
  | a :: rest =>
    if c.key < a.key then c :: a :: rest
    else if c.key = a.key then c :: rest
    else a :: insert c rest

/-- [D] `raiseCauses`: each seed inserted in turn. -/
def raise (cs : List Cause) (seeds : List Cause) : List Cause :=
  seeds.foldl (fun acc c => insert c acc) cs

/-- [D] `clearCauses`: the causes whose keys are not named. -/
def clear (cs : List Cause) (keys : List Nat) : List Cause := cs.filter (fun c => !keys.contains c.key)

/-- [D] Inserting before a greater key puts the cause at the front. -/
theorem insert_lt {c a : Cause} (h : c.key < a.key) (xs : List Cause) :
    insert c (a :: xs) = c :: a :: xs := by
  simp [insert, h]

/-- [D] Inserting on an equal key replaces it. -/
theorem insert_eq {c a : Cause} (h : c.key = a.key) (xs : List Cause) :
    insert c (a :: xs) = c :: xs := by
  simp [insert, h]

/-- [D] Inserting past a smaller key keeps that key in front. -/
theorem insert_gt {c a : Cause} (h1 : ¬ c.key < a.key) (h2 : ¬ c.key = a.key) (xs : List Cause) :
    insert c (a :: xs) = a :: insert c xs := by
  simp [insert, h1, h2]

/-- [D] Inserting a cause that is already at the front changes nothing. -/
theorem insert_self (c : Cause) (xs : List Cause) : insert c (c :: xs) = c :: xs := by
  simp [insert]

/-- [D] Inserting into the empty list gives the one cause. -/
theorem insert_nil (c : Cause) : insert c [] = [c] := rfl

/-- [S] Inserting adds nothing but the cause itself. -/
theorem mem_insert {c d : Cause} : ∀ {cs : List Cause}, d ∈ insert c cs → d = c ∨ d ∈ cs
  | [], h => by
    rw [insert_nil, List.mem_singleton] at h
    exact Or.inl h
  | a :: rest, h => by
    by_cases h1 : c.key < a.key
    · rw [insert_lt h1] at h
      cases h with
      | head => exact Or.inl rfl
      | tail _ h2 => exact Or.inr h2
    · by_cases h2 : c.key = a.key
      · rw [insert_eq h2] at h
        cases h with
        | head => exact Or.inl rfl
        | tail _ h3 => exact Or.inr (List.mem_cons_of_mem a h3)
      · rw [insert_gt h1 h2] at h
        cases h with
        | head => exact Or.inr List.mem_cons_self
        | tail _ h3 =>
          cases mem_insert h3 with
          | inl h4 => exact Or.inl h4
          | inr h4 => exact Or.inr (List.mem_cons_of_mem a h4)

/-- [S] A cause is in the list it was inserted into. -/
theorem insert_mem (c : Cause) : ∀ (cs : List Cause), c ∈ insert c cs
  | [] => by rw [insert_nil]; exact List.mem_cons_self
  | a :: rest => by
    by_cases h1 : c.key < a.key
    · rw [insert_lt h1]; exact List.mem_cons_self
    · by_cases h2 : c.key = a.key
      · rw [insert_eq h2]; exact List.mem_cons_self
      · rw [insert_gt h1 h2]; exact List.mem_cons_of_mem a (insert_mem c rest)

/-- [S] Inserting keeps the list sorted, so every key is still in it once. -/
theorem insert_ok (c : Cause) : ∀ {cs : List Cause}, Ok cs → Ok (insert c cs)
  | [], _ => by
    rw [insert_nil]
    refine ⟨?_, trivial⟩
    intro d hd
    exact absurd hd (by simp)
  | a :: rest, h => by
    by_cases h1 : c.key < a.key
    · rw [insert_lt h1]
      refine ⟨?_, h⟩
      intro d hd
      cases hd with
      | head => exact h1
      | tail _ h2 => exact Nat.lt_trans h1 (h.1 d h2)
    · by_cases h2 : c.key = a.key
      · rw [insert_eq h2]
        refine ⟨?_, h.2⟩
        intro d hd
        rw [h2]
        exact h.1 d hd
      · rw [insert_gt h1 h2]
        have hac : a.key < c.key := Nat.lt_of_le_of_ne (Nat.not_lt.mp h1) (fun hx => h2 hx.symm)
        refine ⟨?_, insert_ok c h.2⟩
        intro d hd
        cases mem_insert hd with
        | inl h3 => rw [h3]; exact hac
        | inr h3 => exact h.1 d h3

/-- [S] Raising every seed keeps the list sorted. -/
theorem raise_sorted : ∀ (seeds : List Cause) {cs : List Cause}, Ok cs → Ok (raise cs seeds)
  | [], _, h => h
  | c :: more, cs, h => by
    simp only [raise, List.foldl_cons]
    exact raise_sorted more (insert_ok c h)

/-- [S] A filter keeps the list sorted. -/
theorem filter_ok (p : Cause → Bool) : ∀ {cs : List Cause}, Ok cs → Ok (cs.filter p)
  | [], _ => trivial
  | a :: rest, h => by
    by_cases hp : p a = true
    · rw [List.filter_cons_of_pos hp]
      refine ⟨?_, filter_ok p h.2⟩
      intro d hd
      exact h.1 d (List.mem_filter.mp hd).1
    · rw [List.filter_cons_of_neg (by simp [hp])]
      exact filter_ok p h.2

/-- [S] Clearing keeps the list sorted. -/
theorem clear_sorted (keys : List Nat) {cs : List Cause} (h : Ok cs) : Ok (clear cs keys) :=
  filter_ok _ h

/-- [S] Clearing only removes: every cause left was there before. -/
theorem clear_subset (cs : List Cause) (keys : List Nat) : clear cs keys ⊆ cs :=
  fun _ h => (List.mem_filter.mp h).1

/-- [S] Clearing removes every key it names. -/
theorem clear_removes (cs : List Cause) (keys : List Nat) (c : Cause) (h : c ∈ clear cs keys) :
    ¬ keys.contains c.key = true := by
  have h2 := (List.mem_filter.mp h).2
  simp at h2
  simp [h2]

/-- [S] A sorted list holds a key once: two causes in it with one key are one cause. -/
theorem key_unique : ∀ (cs : List Cause), Ok cs → ∀ (c d : Cause), c ∈ cs → d ∈ cs → c.key = d.key → c = d := by
  intro cs
  induction cs with
  | nil => intro _ c _ hc _ _; exact absurd hc (by simp)
  | cons a rest ih =>
    intro h c d hc hd hk
    cases hc with
    | head =>
      cases hd with
      | head => rfl
      | tail _ hd2 => exact absurd hk (Nat.ne_of_lt (h.1 d hd2))
    | tail _ hc2 =>
      cases hd with
      | head => exact absurd hk.symm (Nat.ne_of_lt (h.1 c hc2))
      | tail _ hd2 => exact ih h.2 c d hc2 hd2 hk

/-- [S] Raising one cause twice is raising it once: a reason is held once. -/
theorem insert_idem (c : Cause) : ∀ (cs : List Cause), insert c (insert c cs) = insert c cs
  | [] => by rw [insert_nil, insert_self]
  | a :: rest => by
    by_cases h1 : c.key < a.key
    · rw [insert_lt h1, insert_self]
    · by_cases h2 : c.key = a.key
      · rw [insert_eq h2, insert_self]
      · rw [insert_gt h1 h2, insert_gt h1 h2, insert_idem c rest]

end Graph.Causes

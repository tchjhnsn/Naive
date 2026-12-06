---- MODULE Sync ----
\* A working copy linked to the hosted business store (engine/sync.ts).
\* Push sends only when nothing upstream is missing; a same-field conflict becomes a decision.
VARIABLES st
vars == <<st>>
Init == st = "unlinked"
PersonLinks == st = "unlinked" /\ st' = "clean"
LocalEdit == st \in {"clean", "ahead", "behind", "diverged"} /\ st' = (CASE st = "clean" -> "ahead" [] st = "ahead" -> "ahead" [] st = "behind" -> "diverged" [] st = "diverged" -> "diverged")
StoreChanges == st \in {"clean", "ahead"} /\ st' = IF st = "clean" THEN "behind" ELSE "diverged"
Pull == st = "behind" /\ st' = "clean"
PullMerges == st = "diverged" /\ st' = "ahead"
PullConflicts == st = "diverged" /\ st' = "conflicted"
PersonDecidesConflict == st = "conflicted" /\ st' = "ahead"
Push == st = "ahead" /\ st' = "clean"
PersonUnlinks == st \in {"clean"} /\ st' = "unlinked"
Next == PersonLinks \/ LocalEdit \/ StoreChanges \/ Pull \/ PullMerges \/ PullConflicts \/ PersonDecidesConflict \/ Push \/ PersonUnlinks
Spec == Init /\ [][Next]_vars
PushOnlyWhenNothingMissing == [][Push => st = "ahead"]_vars
====

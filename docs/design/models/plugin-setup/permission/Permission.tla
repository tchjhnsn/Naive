---- MODULE Permission ----
EXTENDS Naturals
\* One permission configuration per role: write reach, grants, decision rights, tools.
\* Reach is a number for the model. The founder's delegation is the ceiling.
\* Tightening is a plain write. Widening files a security-loosening decision only a person decides.
CONSTANT Ceiling
VARIABLES st, reach, granted, widenedBy
vars == <<st, reach, granted, widenedBy>>
Init == st = "drafted" /\ reach = 1 /\ granted = 1 /\ widenedBy = "nobody"
PersonActivates == st = "drafted" /\ reach <= Ceiling /\ st' = "active" /\ UNCHANGED <<reach, granted, widenedBy>>
ITTightens == st = "active" /\ reach > 0 /\ reach' = reach - 1 /\ granted' = reach - 1 /\ UNCHANGED <<st, widenedBy>>
ITAsksToWiden == st = "active" /\ reach < Ceiling /\ st' = "widening" /\ UNCHANGED <<reach, granted, widenedBy>>
PersonAllows == st = "widening" /\ st' = "active" /\ reach' = reach + 1 /\ granted' = reach + 1 /\ widenedBy' = "person"
PersonDenies == st = "widening" /\ st' = "active" /\ UNCHANGED <<reach, granted, widenedBy>>
NewVersion == st = "active" /\ st' = "superseded" /\ UNCHANGED <<reach, granted, widenedBy>>
Done == st = "superseded" /\ UNCHANGED vars
Next == PersonActivates \/ ITTightens \/ ITAsksToWiden \/ PersonAllows \/ PersonDenies \/ NewVersion \/ Done
Spec == Init /\ [][Next]_vars
WithinCeiling == reach <= Ceiling
OnlyWhatWasGranted == reach <= granted
====

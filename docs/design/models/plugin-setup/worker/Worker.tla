---- MODULE Worker ----
\* The digital worker kind as built (engine/kinds/worker.ts). Only a person activates or resumes.
\* It writes only while active, inside its role's permission.
VARIABLES st, activatedBy, wrote
vars == <<st, activatedBy, wrote>>
Init == st = "proposed" /\ activatedBy = "nobody" /\ wrote = FALSE
PersonActivates == st = "proposed" /\ st' = "active" /\ activatedBy' = "person" /\ UNCHANGED wrote
Writes == st = "active" /\ wrote' = TRUE /\ UNCHANGED <<st, activatedBy>>
Suspend == st = "active" /\ st' = "suspended" /\ UNCHANGED <<activatedBy, wrote>>
PersonResumes == st = "suspended" /\ st' = "active" /\ UNCHANGED <<activatedBy, wrote>>
EndOrExpire == st \in {"proposed", "active", "suspended"} /\ st' = "ended" /\ UNCHANGED <<activatedBy, wrote>>
Done == st = "ended" /\ UNCHANGED vars
Next == PersonActivates \/ Writes \/ Suspend \/ PersonResumes \/ EndOrExpire \/ Done
Spec == Init /\ [][Next]_vars
ActiveNeedsPerson == st = "active" => activatedBy = "person"
====

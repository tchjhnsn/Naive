---- MODULE Business ----
\* Proposed root kind: the business. Phase moves forward only through its gate (or a person's override with a reason); back only by a person's recycle.
VARIABLES phase, status, gate, lastActor
vars == <<phase, status, gate, lastActor>>
Nxt == [discovery |-> "validation", validation |-> "beachhead", beachhead |-> "none"]
Prv == [discovery |-> "none", validation |-> "discovery", beachhead |-> "validation"]
Init == phase = "discovery" /\ status = "active" /\ gate = "held" /\ lastActor = "none"
EvidenceMeetsGate == status = "active" /\ gate = "held" /\ gate' = "passed" /\ UNCHANGED <<phase, status, lastActor>>
PersonAdvances == status = "active" /\ gate = "passed" /\ Nxt[phase] # "none" /\ phase' = Nxt[phase] /\ gate' = "held" /\ lastActor' = "person" /\ UNCHANGED status
PersonOverrides == status = "active" /\ gate = "held" /\ Nxt[phase] # "none" /\ phase' = Nxt[phase] /\ gate' = "held" /\ lastActor' = "person-override" /\ UNCHANGED status
PersonRecycles == status = "active" /\ Prv[phase] # "none" /\ phase' = Prv[phase] /\ gate' = "held" /\ lastActor' = "person" /\ UNCHANGED status
PersonPauses == status = "active" /\ status' = "paused" /\ lastActor' = "person" /\ UNCHANGED <<phase, gate>>
PersonResumes == status = "paused" /\ status' = "active" /\ lastActor' = "person" /\ UNCHANGED <<phase, gate>>
PersonCloses == status \in {"active","paused"} /\ status' = "closed" /\ lastActor' = "person" /\ UNCHANGED <<phase, gate>>
Done == status = "closed" /\ UNCHANGED vars
Next == EvidenceMeetsGate \/ PersonAdvances \/ PersonOverrides \/ PersonRecycles \/ PersonPauses \/ PersonResumes \/ PersonCloses \/ Done
OnlyPersonMovesPhase == [][phase' # phase => lastActor' \in {"person","person-override"}]_vars
ClosedAbsorbs == [][status = "closed" => status' = "closed"]_vars
NoMoveWhileNotActive == [][(status # "active") => phase' = phase]_vars
Spec == Init /\ [][Next]_vars
====
